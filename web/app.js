// Popped app: upload → review → recap.

import { RECAP_YEAR, MIN_MOVIES_FOR_BEST_RESULTS, SPECIAL_SCREENING_TYPES, TYPE_ART } from './lib/config.js';
import { TYPES, FALLBACK } from './lib/types.js';
import { todayLocal, parseLooseDate, MONTH_NAMES, recapPeriod, PERIOD_MODES } from './lib/dates.js';
import { parseAmcLines } from './lib/parsers/amc.js';
import { looksLikeAmcWebHtml, parseAmcWebHtml, rowsToLines } from './lib/parsers/amc-web.js';
import { looksLikeAmcApp, parseAmcApp } from './lib/parsers/amc-app.js';
import { mergeTickets, detectAList, orderNames, myOrderName } from './lib/tickets.js';
import { buildFilmIndex, matchViewing, findFilmByTitle } from './lib/match.js';
import { buildTheaterIndex } from './lib/geo.js';
import { buildRecap } from './lib/recap.js';
import { GENRES } from './lib/genres.js';
import { matchBrands } from './lib/brands.js';
import { prefillFromText } from './lib/prefill.js';
import { load, save, clearAll } from './lib/storage.js';
import { sendReport } from './lib/report.js';
import { liveLookup, liveLookupAvailable } from './lib/live.js';
import { cardContents } from './lib/cards.js';
import { cardViews, CARD_NUMBERS } from './lib/card-views.js';
import { isOdyssey, odysseyIn70mm, at70mmTheater } from './lib/badges.js';
import { samplesEnabled, sampleTickets, applySampleExtremes } from './lib/samples.js';
import { loadBasemap, mapView } from './lib/basemap.js';
import { cardToFile } from './lib/card-export.js';

const today = todayLocal();
const $ = (sel) => document.querySelector(sel);

// Builds DOM safely: strings become text, never HTML.
function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props ?? {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'class') el.className = v;
    else if (k in el && typeof v !== 'string') el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of children.flat()) if (c != null && c !== false) el.append(c instanceof Node ? c : String(c));
  return el;
}

const state = {
  rows: [],          // raw ticket rows from uploads
  edits: {},         // per viewing: exclude, notAccurate, withCompany, specialType, skipDetails, searchTitle
  manualFilms: {},   // per viewing: film record the user typed in
  settings: { period: 'calendar', name: '', aList: false, aListTouched: false },
  readLog: [],       // what OCR/PDF read, for checking the parser
};
let data = null;     // films, screen unseen, theaters, brands
let viewings = [];
let matches = {};

// ---------- data ----------
async function loadData() {
  const get = (p, fallback) => fetch(p).then((r) => (r.ok ? r.json() : fallback)).catch(() => fallback);
  const [films, unseen, theaters, brands] = await Promise.all([
    get('data/films.json', { films: [] }),
    get('data/screen-unseen.json', []),
    get('data/theaters.json', { theaters: [] }),
    get('data/brands.json', { distributors: [], producers: [] }),
  ]);
  data = {
    index: buildFilmIndex(films.films ?? []),
    unseen,
    theaterIndex: buildTheaterIndex(theaters.theaters ?? []),
    brands,
    builtAt: films.builtAt,
    films: films.films ?? [],          // for the design samples
    theaterList: theaters.theaters ?? [],
  };
}

async function persist() {
  if (state.sample) return; // design samples are never saved over real tickets
  await save('state', { rows: state.rows, edits: state.edits, manualFilms: state.manualFilms, settings: state.settings });
}

// ---------- matching ----------
async function rematch() {
  viewings = mergeTickets(state.rows, today);
  if (!state.settings.aListTouched) state.settings.aList = detectAList(viewings);
  const next = {};
  const status = $('#match-status');
  let done = 0;
  for (const v of viewings) {
    next[v.key] = await matchOne(v);
    done++;
    if (status && done % 10 === 0) status.textContent = `Matching ${done} of ${viewings.length}…`;
  }
  matches = next;
  if (status) status.textContent = '';
}

async function matchOne(v) {
  const manual = state.manualFilms[v.key];
  if (manual) return { status: 'entered by you', films: [manual] };
  const search = state.edits[v.key]?.searchTitle;
  if (search) {
    const film = findFilmByTitle(data.index, search, v.date) ?? (await liveLookup(search, v.date, data.brands));
    return { status: film ? 'matched' : 'not found', films: [film] };
  }
  const m = matchViewing(v, data.index, data.unseen);
  if (m.status === 'not found' && liveLookupAvailable()) {
    const titles = v.unseen ? [m.lookupTitle] : v.parts;
    const films = [];
    for (let i = 0; i < titles.length; i++) films.push(m.films[i] ?? (await liveLookup(titles[i], v.date, data.brands)));
    return { ...m, films, status: films.every(Boolean) ? 'matched' : 'not found' };
  }
  return m;
}

// ---------- upload ----------
async function handleFiles(files) {
  const log = $('#upload-log');
  show('upload');
  for (const file of files) {
    const line = h('li', {}, `${file.name}: reading…`);
    log.append(line);
    try {
      let lines;
      let rows = null;
      if (file.type === 'text/html' || /\.html?$/i.test(file.name)) {
        // A saved copy of the AMC website's ticket history page.
        const html = await file.text();
        if (!looksLikeAmcWebHtml(html)) throw new Error("this doesn't look like the AMC ticket history page");
        rows = parseAmcWebHtml(html, { source: file.name });
        lines = rowsToLines(rows);
      } else if (file.type === 'application/pdf' || /\.pdf$/i.test(file.name)) {
        const { readPdf } = await import('./lib/pdf.js');
        lines = await readPdf(file);
      } else {
        const { readImage, readAppScreenshot } = await import('./lib/ocr.js');
        const onProgress = (m) => { if (m.status === 'recognizing text') line.textContent = `${file.name}: reading… ${Math.round(m.progress * 100)}%`; };
        // First try the AMC app's ticket list layout; if that finds nothing, read the whole image.
        const app = await readAppScreenshot(file, { onProgress });
        if (app && looksLikeAmcApp(app.lines)) {
          rows = parseAmcApp(app, { source: file.name });
          lines = app.lines.map((l) => l.text);
        }
        if (!rows?.length) {
          lines = await readImage(file, { onProgress });
          rows = null;
        }
      }
      rows ??= parseAmcLines(lines, { today, source: file.name });
      state.rows.push(...rows);
      state.readLog.push({ file: file.name, lines, found: rows.length });
      line.textContent = `${file.name}: found ${rows.length} ${rows.length === 1 ? 'ticket' : 'tickets'}`;
    } catch (err) {
      console.error(err);
      line.textContent = `${file.name}: couldn't read this file (${err.message})`;
    }
  }
  await rematch();
  await persist();
  renderReadLog();
  renderReview();
  show('review');
}

function renderReadLog() {
  const box = $('#read-log');
  box.replaceChildren(
    ...state.readLog.map((r) =>
      h('details', {}, h('summary', {}, `${r.file} (${r.found} found)`), h('pre', {}, r.lines.join('\n'))),
    ),
  );
}

// ---------- review ----------
// DRAFT copy for the two recap period choices. The owner will replace this wording.
function periodLabel(mode) {
  return mode === 'decToNov'
    ? `December ${RECAP_YEAR - 1} through November ${RECAP_YEAR}`
    : `January through December ${RECAP_YEAR}`;
}

const STATUS_ORDER = { 'not found': 0, 'unseen unknown': 0, matched: 1, 'entered by you': 1 };

function renderReview() {
  const list = $('#review-list');
  const period = recapPeriod(RECAP_YEAR, state.settings.period);
  const inPeriod = viewings.filter((v) => v.date >= period.start && v.date <= period.end);
  const counted = inPeriod.filter((v) => !v.upcoming && !v.refunded && !state.edits[v.key]?.exclude);
  const movies = counted.reduce((n, v) => n + v.parts.length, 0);

  $('#review-summary').textContent = `${movies} ${movies === 1 ? 'movie' : 'movies'} in ${periodLabel(period.mode)}.`;
  $('#low-count').hidden = movies >= MIN_MOVIES_FOR_BEST_RESULTS;
  $('#alist').checked = state.settings.aList;
  if (document.activeElement !== $('#name')) $('#name').value = state.settings.name ?? '';
  renderOrderName();
  for (const mode of PERIOD_MODES) {
    document.querySelector(`input[name=period][value=${mode}]`).checked = period.mode === mode;
    $(`#period-${mode}-label`).textContent = periodLabel(mode);
  }

  const sorted = [...inPeriod].sort((a, b) => {
    const sa = problem(a) ? 0 : 1;
    const sb = problem(b) ? 0 : 1;
    return sa - sb || b.date.localeCompare(a.date);
  });
  list.replaceChildren(...sorted.map(reviewRow));
  if (!sorted.length) list.append(h('p', { class: 'muted' }, 'No tickets from this period yet. Upload more screenshots or PDFs.'));
}

// "Which name is yours on Entourage orders?" (for The Ringleader). Until the user picks,
// the name whose first name matches the name field is preselected.
function renderOrderName() {
  const names = orderNames(viewings);
  $('#order-name-box').hidden = !names.length;
  if (!names.length) return;
  const mine = myOrderName(viewings, state.settings);
  $('#order-name').replaceChildren(
    h('option', { value: '', selected: !mine }, 'None of these'), // DRAFT
    ...names.map((n) => h('option', { value: n.name, selected: n.name === mine }, `${n.name} (${n.count})`)),
  );
}

function problem(v) {
  const m = matches[v.key];
  const e = state.edits[v.key] ?? {};
  if (e.exclude || e.skipDetails || v.upcoming || v.refunded) return false;
  return !m || m.status === 'not found' || m.status === 'unseen unknown';
}

function reviewRow(v) {
  const e = (state.edits[v.key] ??= {});
  const m = matches[v.key] ?? { status: 'not found', films: [] };
  const statusText = v.upcoming ? 'upcoming' : v.refunded ? 'refunded' : e.skipDetails ? 'details skipped' : m.status;
  const filmNames = (m.films ?? []).filter(Boolean).map((f) => `${f.title} (${(f.releaseDate ?? '').slice(0, 4)})`).join(' + ');

  const update = async (patch) => {
    Object.assign(e, patch);
    await persist();
    renderReview();
  };

  const row = h('li', { class: `row ${problem(v) ? 'problem' : ''} ${e.exclude ? 'excluded' : ''}` },
    h('div', { class: 'row-head' },
      h('strong', {}, v.title || v.rawTitle),
      h('span', { class: `badge s-${statusText.replace(/\s+/g, '-')}` }, statusText),
    ),
    h('div', { class: 'muted small' }, [formatDate(v.date), formatTime(v.time), v.theater, `${v.ticketCount} ${v.ticketCount === 1 ? 'ticket' : 'tickets'}`].filter(Boolean).join(' · ')),
    filmNames ? h('div', { class: 'small' }, `→ ${filmNames}`) : null,
    h('div', { class: 'row-controls' },
      h('label', {}, h('input', { type: 'checkbox', checked: e.withCompany ?? v.withCompany, onchange: (ev) => update({ withCompany: ev.target.checked }) }), ' Seen with friends'),
      // Only on The Odyssey at the four AMC IMAX 70mm theaters: checked, and people can untick it. DRAFT label.
      (m.films ?? []).some((f) => isOdyssey(f)) && at70mmTheater(v, data.theaterIndex)
        ? h('label', {}, h('input', { type: 'checkbox', checked: odysseyIn70mm(v, data.theaterIndex, e), onchange: (ev) => update({ imax70: ev.target.checked }) }), ' IMAX 70mm')
        : null,
      h('label', {}, 'Special: ', specialSelect(e.specialType !== undefined ? e.specialType : v.specialType, (val) => update({ specialType: val || null }))),
      h('label', {}, h('input', { type: 'checkbox', checked: !!e.exclude, onchange: (ev) => update({ exclude: ev.target.checked }) }), " Don't include"),
      h('label', {}, h('input', { type: 'checkbox', checked: !!e.notAccurate, onchange: (ev) => update({ notAccurate: ev.target.checked }) }), ' Not accurate'),
    ),
  );
  if ((problem(v) || e.notAccurate) && !e.exclude) row.append(fixOptions(v, m, e, update));
  return row;
}

function specialSelect(value, onChange) {
  const sel = h('select', { onchange: (ev) => onChange(ev.target.value) }, h('option', { value: '' }, 'None'));
  for (const t of SPECIAL_SCREENING_TYPES) sel.append(h('option', { value: t, selected: t === value }, t));
  return sel;
}

function formatTime(t) {
  if (!t) return null;
  const [hh, mm] = t.split(':').map(Number);
  return `${hh % 12 || 12}:${String(mm).padStart(2, '0')} ${hh < 12 ? 'AM' : 'PM'}`;
}

function formatDate(d) {
  const [y, m, day] = d.split('-').map(Number);
  return `${MONTH_NAMES[m - 1].slice(0, 3)} ${day}, ${y}`;
}

// Options for unmatched (or "not accurate") rows.
function fixOptions(v, m, e, update) {
  const unknownUnseen = m.status === 'unseen unknown';
  const box = h('div', { class: 'fix' });
  if (unknownUnseen) box.append(h('p', { class: 'small' }, `What did you see? This ${v.unseen === 'scream' ? 'Scream' : 'Screen'} Unseen isn't in the list yet.`));

  // 1. Fix the text & search
  const input = h('input', { type: 'text', value: e.searchTitle ?? (unknownUnseen ? '' : v.title), placeholder: 'Movie title' });
  box.append(h('div', { class: 'fix-option' },
    h('strong', {}, '1. Fix the text and search'),
    h('div', { class: 'inline' }, input, h('button', { onclick: async () => { e.searchTitle = input.value.trim(); matches[v.key] = await matchOne(v); await update({}); } }, 'Search')),
  ));

  // 2. Skip details
  if (!e.notAccurate) {
    box.append(h('div', { class: 'fix-option' },
      h('strong', {}, '2. Skip details of the movie'),
      h('p', { class: 'small muted' }, 'Still counts toward total movies, dates, theaters, and special screenings.'),
      h('button', { onclick: async () => {
        sendReport({ kind: 'movie', title: v.title || v.rawTitle, date: v.date, theater: v.theater });
        await update({ skipDetails: true });
      } }, 'Skip details'),
    ));
  }

  // 3. Input it yourself
  box.append(h('details', { class: 'fix-option', open: !!state.manualFilms[v.key] },
    h('summary', {}, h('strong', {}, `${e.notAccurate ? '2' : '3'}. Input it yourself`)),
    manualForm(v, e, update),
  ));
  return box;
}

function manualForm(v, e, update) {
  const existing = state.manualFilms[v.key] ?? {};
  const title = h('input', { type: 'text', value: existing.title ?? e.searchTitle ?? v.title ?? '', placeholder: 'Title' });
  const runtime = h('input', { type: 'number', min: '1', value: existing.runtime ?? '', placeholder: 'Minutes' });
  const release = h('input', { type: 'date', value: existing.releaseDate ?? '' });
  const directors = h('input', { type: 'text', value: (existing.directors ?? []).join(', '), placeholder: 'Director(s), comma-separated' });
  const cast = h('input', { type: 'text', value: (existing.cast ?? []).join(', '), placeholder: 'Top-billed cast, comma-separated' });
  const companies = h('input', { type: 'text', value: (existing.companies ?? []).join(', '), placeholder: 'Production companies and distributor' });
  const tomato = h('input', { type: 'number', min: '0', max: '100', value: existing.tomatometer ?? '', placeholder: '%' });
  const audience = h('input', { type: 'number', min: '0', max: '100', value: existing.audienceScore ?? '', placeholder: '%' });
  const genreBoxes = GENRES.map((g) => h('label', { class: 'chip' }, h('input', { type: 'checkbox', value: g.name, checked: (existing.genres ?? []).includes(g.name) }), ` ${g.name}`));
  const msg = h('p', { class: 'small muted' });

  const q = () => encodeURIComponent(title.value.trim());
  const shots = h('input', { type: 'file', accept: 'image/*', multiple: true, onchange: async (ev) => {
    msg.textContent = 'Reading screenshots…';
    const { readImage } = await import('./lib/ocr.js');
    const lines = [];
    for (const f of ev.target.files) lines.push(...(await readImage(f)));
    const p = prefillFromText(lines);
    if (p.runtime) runtime.value = p.runtime;
    if (p.directors) directors.value = p.directors.join(', ');
    if (p.cast) cast.value = p.cast.join(', ');
    if (p.companies) companies.value = p.companies.join(', ');
    if (p.tomatometer != null) tomato.value = p.tomatometer;
    if (p.audienceScore != null) audience.value = p.audienceScore;
    if (p.releaseText) { const d = parseLooseDate(p.releaseText); if (d) release.value = d; }
    msg.textContent = 'Filled in what we could read. Check every field before saving.';
  } });

  const list = (s) => s.split(',').map((x) => x.trim()).filter(Boolean);
  const saveBtn = h('button', { class: 'primary', onclick: async () => {
    if (!title.value.trim()) { msg.textContent = 'Enter a title first.'; return; }
    const comp = list(companies.value);
    const film = {
      id: `user:${v.key}`,
      title: title.value.trim(),
      releaseDate: release.value || null,
      runtime: Number(runtime.value) || null,
      directors: list(directors.value),
      cast: list(cast.value).slice(0, 10),
      companies: comp,
      brands: matchBrands(data.brands, comp, comp),
      genres: genreBoxes.map((l) => l.querySelector('input')).filter((i) => i.checked).map((i) => i.value),
      tomatometer: tomato.value === '' ? null : Number(tomato.value),
      audienceScore: audience.value === '' ? null : Number(audience.value),
      userEntered: true,
    };
    state.manualFilms[v.key] = film;
    matches[v.key] = { status: 'entered by you', films: [film] };
    // "Not accurate" corrections stay on this device; other entries are reported.
    if (!e.notAccurate) {
      const { id, userEntered, ...details } = film;
      sendReport({ kind: 'user-entered', title: film.title, date: v.date, theater: v.theater, details });
    }
    await update({});
  } }, 'Save');

  return h('div', { class: 'manual' },
    h('div', { class: 'inline small' },
      h('a', { href: `https://en.wikipedia.org/w/index.php?search=${q()}+film`, target: '_blank', rel: 'noopener', onclick: (ev) => { ev.currentTarget.href = `https://en.wikipedia.org/w/index.php?search=${q()}+film`; } }, 'Search Wikipedia'),
      // Google search for "Title" AMC (DRAFT link label).
      h('a', { href: `https://www.google.com/search?q=%22${q()}%22+AMC`, target: '_blank', rel: 'noopener', onclick: (ev) => { ev.currentTarget.href = `https://www.google.com/search?q=%22${q()}%22+AMC`; } }, 'Search Google'),
      h('a', { href: `https://www.rottentomatoes.com/search?search=${q()}`, target: '_blank', rel: 'noopener', onclick: (ev) => { ev.currentTarget.href = `https://www.rottentomatoes.com/search?search=${q()}`; } }, 'Search Rotten Tomatoes'),
    ),
    h('label', { class: 'small' }, 'Upload screenshots of those pages to fill this in: ', shots),
    msg,
    field('Title', title), field('Runtime (minutes)', runtime), field('US release date', release),
    field('Director', directors), field('Cast', cast), field('Companies', companies),
    field('Tomatometer', tomato), field('Audience score', audience),
    h('div', { class: 'chips' }, genreBoxes),
    saveBtn,
  );
}

const field = (label, input) => h('label', { class: 'field' }, h('span', {}, label), input);

// ---------- recap ----------
async function generate() {
  const recap = buildRecap({
    viewings,
    edits: state.edits,
    matches,
    settings: { ...state.settings, recapYear: RECAP_YEAR },
    theaterIndex: data.theaterIndex,
    today,
  });
  for (const name of recap.cards.theaters.missingTheaters) sendReport({ kind: 'theater', theater: name });
  // The simple map under Hot Spots (a few small files for the area around the home theater).
  const map = recap.cards.theaters.map;
  if (map) map.base = await loadBasemap(mapView(map));
  if (state.sample) applySampleExtremes(recap, state.sample);
  recap.typeArt = TYPE_ART || samplesEnabled();
  if (state.sampleType) {
    // Design check: show this type on the profile card (its real text if the tickets give one).
    const t = [...recap.cards.types.allTypes, FALLBACK].find((x) => x.name === state.sampleType);
    recap.cards.types.type = { id: t?.id, name: state.sampleType, text: t?.text || `Sample text for ${state.sampleType}.` /* DRAFT */ };
  }
  // The profile card sizes the type name by measuring it, so its font has to be loaded.
  await document.fonts.load('800 128px Syne').catch(() => {});
  const views = cardViews(recap);
  // Plain-text version of each card, read out by screen readers.
  const text = new Map(cardContents(recap).map((c) => [c.id, [c.title, ...c.rows.map((r) => r.filter(Boolean).join(': ')), c.note ?? ''].filter(Boolean).join('. ')]));
  text.set('title', `Popped ${RECAP_YEAR}`);
  const wrap = $('#cards');
  wrap.replaceChildren(...views.map((v) => cardPreview(v, text.get(v.id) ?? '')));
  $('#save-all').onclick = () => shareCards(views);
  show('recap');
  fitCards();
  window.scrollTo(0, 0);
}

// Cards are 1080 × 1920; scale each to the width of its frame.
function fitCards() {
  for (const frame of document.querySelectorAll('.card-frame')) {
    const card = frame.firstElementChild;
    if (card) card.style.transform = `scale(${frame.clientWidth / 1080})`;
  }
}
window.addEventListener('resize', fitCards);
new ResizeObserver(fitCards).observe(document.body);

function cardPreview(view, label) {
  const frame = h('div', { class: 'card-frame', role: 'img', 'aria-label': label });
  frame.append(view.make());
  const btn = h('button', { class: 'ghost' }, 'Save image');
  btn.onclick = () => shareCards([view], btn);
  return h('section', { class: 'card' }, frame, btn);
}

// e.g. popped-2026-01-title.png, popped-2026-05a-theaters.png (numbers and slugs: CARD_NUMBERS in card-views.js).
const fileName = (view) => `popped-${RECAP_YEAR}-${CARD_NUMBERS[view.id]}-${view.id}.png`;

async function shareCards(views, btn = $('#save-all')) {
  const label = btn.textContent;
  btn.disabled = true;
  btn.textContent = 'Saving…'; // DRAFT
  try {
    const files = [];
    for (const v of views) files.push(await cardToFile(v, fileName(v)));
    if (navigator.canShare?.({ files })) {
      try { await navigator.share({ files, title: `My ${RECAP_YEAR} Popped` }); return; } catch (err) { if (err.name === 'AbortError') return; }
    }
    for (const f of files) {
      const a = h('a', { href: URL.createObjectURL(f), download: f.name });
      document.body.append(a);
      a.click();
      a.remove();
    }
  } catch (err) {
    console.error(err);
    window.alert("Couldn't save the image. Check your connection and try again."); // DRAFT
  } finally {
    btn.disabled = false;
    btn.textContent = label;
  }
}



// ---------- design samples ----------
// Shortest or longest text on every card, built from real film and theater data. Nothing
// is saved; reload the page to get back to real tickets.
async function loadSample(kind) {
  // ?theaters=theaters or ?theaters=theater-fan picks which card 5 the sample shows (see samples.js).
  const theaterCard = new URLSearchParams(location.search).get('theaters') ?? undefined;
  const { rows, settings } = sampleTickets(kind, { films: data.films, theaters: data.theaterList, year: RECAP_YEAR, today, theaterCard });
  Object.assign(state, { sample: kind, rows, edits: {}, manualFilms: {}, settings: { ...state.settings, ...settings, orderName: undefined } });
  $('#name').value = settings.name;
  await rematch();
  renderReview();
  await generate();
}

// ---------- screens ----------
function show(id) {
  for (const s of document.querySelectorAll('main > section')) s.hidden = s.id !== id;
}

async function init() {
  $('#year').textContent = RECAP_YEAR;
  await loadData();
  if (!data.builtAt) $('#data-note').hidden = false;
  const saved = await load('state');
  if (saved) Object.assign(state, saved, { readLog: [] });

  const pick = $('#files');
  pick.addEventListener('change', () => handleFiles([...pick.files]).finally(() => { pick.value = ''; }));
  $('#more-files').addEventListener('change', (ev) => handleFiles([...ev.target.files]).finally(() => { ev.target.value = ''; }));
  $('#name').addEventListener('input', async (ev) => { state.settings.name = ev.target.value; await persist(); renderOrderName(); });
  $('#order-name').addEventListener('change', async (ev) => { state.settings.orderName = ev.target.value; await persist(); });
  $('#alist').addEventListener('change', async (ev) => { state.settings.aList = ev.target.checked; state.settings.aListTouched = true; await persist(); });
  for (const input of document.querySelectorAll('input[name=period]')) {
    input.addEventListener('change', async (ev) => { state.settings.period = ev.target.value; await persist(); renderReview(); });
  }
  $('#generate').addEventListener('click', generate);
  $('#back').addEventListener('click', () => show('review'));
  $('#start-over').addEventListener('click', async () => {
    if (!window.confirm('Remove all your uploaded tickets and corrections from this browser?')) return;
    await clearAll();
    location.reload();
  });

  if (samplesEnabled()) {
    $('#samples').hidden = false;
    $('#type-picker').hidden = false;
    $('#sample-type').append(...[...TYPES, FALLBACK].map((t) => h('option', { value: t.name }, t.name)));
    $('#sample-type').addEventListener('change', (ev) => { state.sampleType = ev.target.value; generate(); });
    for (const b of document.querySelectorAll('[data-sample]')) b.addEventListener('click', () => loadSample(b.dataset.sample));
    const pick = new URLSearchParams(location.search).get('sample');
    if (pick === 'short' || pick === 'long') return loadSample(pick);
  }

  if (state.rows.length) {
    await rematch();
    renderReview();
    show('review');
  } else show('start');
}

init();
