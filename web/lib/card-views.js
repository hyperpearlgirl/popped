// The cards as page elements, in the "Design D" look (styles in cards.css).
// Each card is built at 1080 × 1920; the recap screen scales it down, and saving
// captures it at full size (card-export.js). cardContents() in cards.js stays the plain
// list of what each card says (used for the image descriptions).
//
// Wording marked DRAFT below is mine, not the owner's.

import { genrePlural } from './genres.js';
import { typeSlug } from './types.js';
import { MAP_W, MAP_H, mapView, project, basemapSvg } from './basemap.js';

const A = (f) => `assets/${f}`;
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const pct = (x) => `${Math.round(x * 100)}%`;
const shortDate = (d) => new Date(d + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
const glow = (size, left, top, rgb, alpha, stop = 70) =>
  `<div class="glow" style="width:${size}px;height:${size}px;left:${left}px;top:${top}px;background:radial-gradient(circle, rgba(${rgb}, ${alpha}) 0%, rgba(${rgb}, 0) ${stop}%)"></div>`;
const foot = '<div class="foot"><span>Popped</span></div>';
const PINK = '255, 143, 199';
const CYAN = '76, 201, 240';

function el(cls, html) {
  const d = document.createElement('div');
  d.className = `pc ${cls}`;
  d.innerHTML = html;
  return d;
}

// ---------- 1 · Title (cover) ----------
function titleCard() {
  return el('pc-title', `<img src="${A('cover.jpg')}" alt="">`);
}

// ---------- 2 · Intro (Your 2026 Popped!) ----------
function intro(recap) {
  const o = recap.cards.intro;
  const stat = (n, label, icon) => `<div class="stat"><div><span class="num">${esc(n)}</span><span class="label">${label}</span></div><img src="${A(icon)}" alt=""></div>`;
  return el('pc-intro', `
    ${glow(900, 420, -260, PINK, 0.55)}${glow(700, -260, 1180, CYAN, 0.45)}
    <img class="spill-top" src="${A('popcorn-spill-top.webp')}" alt="">
    <img class="spill-bottom" src="${A('popcorn-spill-bottom.webp')}" alt="">
    <h1 class="title">Your ${esc(recap.year)} Popped!</h1>
    <div class="stats">
      ${stat(o.totalMovies, o.totalMovies === 1 ? 'movie' : 'movies', 'icon-ticket.webp')}
      ${stat(o.totalHours, 'hours watched', 'icon-hourglass.webp')}
      ${stat(o.theaterCount, o.theaterCount === 1 ? 'theater' : 'theaters', 'icon-pin.webp')}
    </div>
    ${foot}`);
}

// ---------- 3 · Calendar (Kernels of Truth) ----------
function calendar(recap) {
  const md = recap.cards.calendar;
  const top = md.busiestMonth?.month;
  const months = md.months.map((m) => {
    const s = m.count ? Math.round(80 + 70 * m.size) : 56;
    const cls = m.count ? (m.month === top ? 'month top' : 'month') : 'month none';
    return `<div class="${cls}"><img src="${A('kernel.webp')}" alt="" style="width:${s}px;height:${s}px"><span>${esc(m.month.slice(0, 3))}</span></div>`;
  }).join('');
  const days = md.weekdays.map((d) => {
    const cut = Math.round((1 - d.shade) * 1000) / 10;
    return `<div class="day"><div class="tile"><div class="bucket"><img class="empty" src="${A('bucket-full.webp')}" alt="">` +
      (d.shade > 0 ? `<img src="${A('bucket-full.webp')}" alt="" style="clip-path: inset(${cut}% 0 0 0)">` : '') +
      `</div></div><span>${esc(d.day.slice(0, 1))}</span></div>`;
  }).join('');
  const busiest = md.busiestMonth ? `${md.busiestMonth.month} (${md.busiestMonth.count} ${md.busiestMonth.count === 1 ? 'movie' : 'movies'})` : '—';
  const fav = md.favoriteDay ? `${md.favoriteDay.day}s (${md.favoriteDay.count})` : '—';
  return el('pc-calendar', `
    ${glow(1000, 460, -560, '6, 214, 160', 0.3)}
    <img class="sparkle" src="${A('sparkle.webp')}" alt="">
    <div class="body">
      <div class="stack"><span class="label">Busiest month</span><span class="big">${esc(busiest)}</span></div>
      <div class="months">${months}</div>
      <div class="stack"><span class="label">Favorite day</span><span class="big">${esc(fav)}</span></div>
      <div class="days">${days}</div>
      <p class="caption">Fuller bucket = more movies that day</p>
    </div>
    ${foot}`);
}

// ---------- 4 · Streaks ----------
function streaks(recap) {
  const m = recap.cards.streaks;
  const box = (what, n, chip = '') =>
    `<div class="box"><div>${chip ? `<span class="label chip">${chip}</span>` : ''}<span class="what">${what}</span></div><span class="num">${esc(n)}</span></div>`;
  return el('pc-streaks', `
    ${glow(1100, -500, 900, '255, 186, 120', 0.45)}
    <img class="star" src="${A('starburst.webp')}" alt="">
    <h1 class="title">Streaks</h1>
    <div class="body">
      ${box('Most movies in one week', m.mostInOneWeek?.count ?? 0)}
      ${box('Longest run of weeks in a row', m.longestStreakWeeks ?? 0)}
      ${m.aListBigWeeks != null ? box('Weeks with 4+ movies', m.aListBigWeeks, 'A-List') : ''}
    </div>
    ${foot}`);
}

// ---------- 5a · Theaters (Your Theaters, map) and 5b · Theater Fan (#1 Fan, one theater) ----------
const shortTheater = (name) => String(name).replace(/^AMC\s+(DINE-IN\s+)?/i, '');

// The map: home theater in the middle, dots for the 4 closest other theaters, zoomed to fit,
// over a very simple map (land, water, state lines, highways; see basemap.js).
function mapSvg(map, home) {
  const W = MAP_W, H = MAP_H;
  const view = mapView(map);
  const pts = map.theaters.map((t) => {
    const [x, y] = project(view, t.location.lon, t.location.lat);
    return { ...t, x, y, home: t.name === home.name };
  });
  const maxV = Math.max(1, ...pts.map((p) => p.visits));
  const blobs = pts.map((p) => `<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="${(30 + 70 * Math.sqrt(p.visits / maxV)).toFixed(1)}" fill="#FF8FC7" fill-opacity="0.35"/>`).join('');
  // Labels: try right, left, above, below; skip a label that would overlap another.
  const boxes = [];
  const hit = (b) => b.x < 8 || b.y < 8 || b.x + b.w > W - 8 || b.y + b.h > H - 64 || boxes.some((o) => b.x < o.x + o.w && b.x + b.w > o.x && b.y < o.y + o.h && b.y + b.h > o.y);
  const labels = [];
  for (const p of pts) boxes.push(p.home ? { x: p.x - 24, y: p.y - 32, w: 48, h: 58 } : { x: p.x - 11, y: p.y - 11, w: 22, h: 22 });
  for (const p of [...pts].sort((a, b) => (b.home - a.home) || (b.visits - a.visits))) {
    const short = shortTheater(p.name);
    const name = short.length > 22 ? `${short.slice(0, 21).trimEnd()}…` : short;
    const text = name.toUpperCase();
    const w = text.length * 15 + 4, h = 30;
    const tries = [[p.x + 18, p.y - h / 2], [p.x - 18 - w, p.y - h / 2], [p.x - w / 2, p.y - 22 - h], [p.x - w / 2, p.y + 22]];
    if (p.home) tries.unshift([p.x - w / 2, p.y + 44]);
    const options = tries.map(([x, y]) => ({ x, y, w, h }));
    // The home theater always gets its label; others are skipped if there's no room.
    const spot = options.find((b) => !hit(b)) ?? (p.home ? options[0] : null);
    if (!spot) continue;
    boxes.push(spot);
    // A light backing keeps labels readable over roads and water.
    labels.push(`<rect x="${(spot.x - 6).toFixed(1)}" y="${(spot.y - 1).toFixed(1)}" width="${w + 12}" height="${h + 4}" rx="8" fill="#FFF3DB" fill-opacity="0.85"/>`);
    labels.push(`<text x="${spot.x.toFixed(1)}" y="${(spot.y + 23).toFixed(1)}" font-family="IBM Plex Mono, monospace" font-size="25" font-weight="${p.home ? 600 : 500}" fill="#1B1240">${esc(text)}</text>`);
  }
  const dots = pts.map((p) => p.home
    ? `<image href="${A('bucket-full.webp')}" x="${(p.x - 22).toFixed(1)}" y="${(p.y - 30).toFixed(1)}" width="44" height="53"/>`
    : `<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="9" fill="#F72585" stroke="#FFF3DB" stroke-width="3"/>`).join('');
  return `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
    ${basemapSvg(view, map.base)}
    ${blobs}
    ${dots}${labels.join('')}
  </svg>`;
}

function theater(recap) {
  const t = recap.cards.theaters;
  if (t.oneTheater && t.home) {
    return el('pc-theater-fan', `
      ${glow(1200, -60, 420, CYAN, 0.3, 65)}
      <h1 class="title">Your Theaters</h1>
      <img class="cert" src="${A('certificate-blank.webp')}" alt="">
      <div class="on-cert">
        <span class="accent">#1 Fan</span>
        <span class="name">${esc(t.home.name)}</span>
        <div class="rule"></div>
        <span class="num">${esc(t.home.visits)} ${t.home.visits === 1 ? 'visit' : 'visits'}</span>
      </div>
      ${foot}`);
  }
  const rows = t.top3.map((x, i) =>
    `<div class="row"><span class="num">${i + 1}</span><span class="name">${esc(x.name)}</span><span class="visits">${esc(x.visits)} ${x.visits === 1 ? 'visit' : 'visits'}</span></div>`).join('');
  const map = t.map
    ? `<div class="map">${mapSvg(t.map, t.home)}${t.map.fartherCount ? `<div class="pill">+${t.map.fartherCount} farther away</div>` : ''}</div>`
    : '';
  const far = t.farthest
    ? `<div class="far"><span class="label">Farthest from home</span><span class="name">${esc(t.farthest.name)} · ${esc(t.farthest.miles.toLocaleString('en-US'))} miles</span></div>`
    : '';
  return el('pc-theaters', `
    ${glow(1000, 300, 280, '247, 37, 133', 0.38, 65)}
    <div class="body">
      <div class="head"><h1 class="title">Your Theaters</h1><img src="${A('icon-pin.webp')}" alt=""></div>
      ${map}
      <div class="rows">${rows}</div>
      ${far}
    </div>
    ${foot}`);
}

// ---------- 6 · Faves (Your Faves) ----------
function faves(recap) {
  const f = recap.cards.faves;
  const mw = f.mostWatched[0];
  const chips = (list, dark = false) => `<div class="chips${dark ? ' dark' : ''}">${list.map((x) => `<span>${esc(x.name)}</span>`).join('')}</div>`;
  const group = (label, list, dark) => (list.length ? `<div class="group"><span class="label">${label}</span>${chips(list, dark)}</div>` : '');
  const most = mw
    ? `<div class="most"><span class="label">Most-watched</span><span class="film">${esc(f.mostWatched.map((x) => x.film.title).join(' · '))}</span><span class="name times">${esc(mw.times)} times</span></div>`
    : '';
  const any = mw || f.directors.length || f.actors.length || f.brands.length;
  const score = (n, label) => (n != null ? `<div><span class="num">${esc(n)}%</span><span>${label}</span></div>` : '');
  const sc = recap.cards.faves.scores ?? {};
  const scores = sc.tomatometer != null || sc.audienceScore != null
    ? `<div class="scores">${score(sc.tomatometer, 'average Tomatometer')}${score(sc.audienceScore, 'average audience score')}</div>`
    : '';
  return el('pc-faves', `
    ${glow(900, 520, 1100, '255, 255, 255', 0.55)}
    <img class="salt" src="${A('salt-shaker.webp')}" alt="">
    <div class="body">
      <h1 class="title">Your Faves</h1>
      ${most}
      ${group('Top directors', f.directors)}
      ${group('Top actors', f.actors)}
      ${group('Top brands', f.brands, true)}
      ${any ? '' : '<p class="empty">Nothing hit 3 viewings yet.</p>' /* DRAFT */}
      ${scores}
    </div>
    ${foot}`);
}

// ---------- 7 · Genres ----------
function genres(recap) {
  const g = recap.cards.genres;
  const max = Math.max(0.0001, ...g.breakdown.map((b) => b.pct));
  const bars = g.breakdown.slice(0, 5).map((b) =>
    `<div class="bar"><div class="label"><span>${esc(b.genre)}</span><span>${pct(b.pct)}</span></div><div class="track"><div style="width:${Math.round((b.pct / max) * 100)}%"></div></div></div>`).join('');
  const lead = g.top
    ? `<div class="lead"><span class="accent">${esc(g.top.line)}</span><div class="row"><span class="num">${pct(g.top.pct)}</span><p>of the movies you saw were ${esc(genrePlural(g.top.genre))}.</p></div></div>`
    : '';
  return el('pc-genres', `
    ${glow(1000, -380, -300, CYAN, 0.22)}
    <img class="sparkle" src="${A('sparkle.webp')}" alt="">
    <div class="body">
      <h1 class="title">Genres</h1>
      ${lead}
      <div class="bars">${bars}</div>
    </div>
    ${foot}`);
}

// ---------- 8 · Special (Special Showings) ----------
function special(recap) {
  const s = recap.cards.special;
  const types = s.byType.slice(0, 4);
  const boxes = types.map((x) => `<div><span class="num">${esc(x.count)}</span><span class="label">${esc(x.type)}</span></div>`).join('');
  const shown = s.list.slice(0, 6);
  const more = s.list.length - shown.length;
  const rows = shown.map((x) => `<div><span class="name">${esc(x.title)}</span><span class="meta">${esc(x.type)} · ${esc(shortDate(x.date))}</span></div>`).join('') +
    (more > 0 ? `<div><span class="meta">+${more} more</span></div>` /* DRAFT */ : '');
  return el('pc-special', `
    ${glow(900, 500, -320, '255, 255, 255', 0.6)}
    <img class="bucket" src="${A('bucket-full.webp')}" alt="">
    <div class="body">
      <div class="head"><h1 class="title" style="white-space:nowrap">Special<br>Showings</h1></div>
      <div class="boxes" style="grid-template-columns: repeat(${Math.max(1, types.length)}, minmax(0, 1fr))">${boxes}</div>
      <div class="list">${rows}</div>
    </div>
    ${foot}`);
}

// ---------- 9 · Types ([Name]'s Profile) ----------
function types(recap, { animated }) {
  const y = recap.cards.types;
  const badges = y.badges.length ? `<div class="badges">${y.badges.map((b) => `<span>${esc(b.label)}</span>`).join('')}</div>` : '';
  // Long single words (¿Dónde está la biblioteca?) and 3+ badges get smaller text so nothing overlaps.
  const longWord = Math.max(...y.type.name.split(/\s+/).map((w) => w.length)) >= 10;
  return el(`pc-types${y.badges.length >= 3 ? ' many' : ''}`, `
    ${glow(900, -300, -200, PINK, 0.25)}${glow(800, 520, 1150, CYAN, 0.4)}
    <div class="top">
      <h1 class="title">${esc(recap.name ? `${recap.name}'s Profile` : 'Your Profile' /* DRAFT fallback */)}</h1>
      <span class="accent${longWord ? ' long' : ''}">${esc(y.type.name)}</span>
      <p>${esc(y.type.text)}</p>
    </div>
    ${recap.typeArt
      // One picture per type (web/type-art/<type id>.svg); the placeholders are meant to be replaced.
      ? `<img class="type-art" src="type-art/${y.type.id ?? typeSlug(y.type.name)}.svg" alt="">`
      : `<img class="guy" src="${A(animated ? 'popcorn-guy.webp' : 'popcorn-guy-still.webp')}" alt="">`}
    ${badges}
    ${foot}`);
}

// Each card's fixed number (owner, Dec 10): used in saved file names, so a card keeps its
// number even when another card is left out (e.g. no Special card).
export const CARD_NUMBERS = { title: '01', intro: '02', calendar: '03', streaks: '04', theaters: '05a', 'theater-fan': '05b', faves: '06', genres: '07', special: '08', types: '09' };

// All cards in order. `animated` makes the popcorn guy move (on screen only; saved cards are still images).
export function cardViews(recap, { animated = true } = {}) {
  const out = [
    { id: 'title', make: () => titleCard() },
    { id: 'intro', make: () => intro(recap) },
    { id: 'calendar', make: () => calendar(recap) },
    { id: 'streaks', make: () => streaks(recap) },
    { id: recap.cards.theaters.oneTheater && recap.cards.theaters.home ? 'theater-fan' : 'theaters', make: () => theater(recap) },
    { id: 'faves', make: () => faves(recap) },
    { id: 'genres', make: () => genres(recap) },
    ...(recap.cards.special.show ? [{ id: 'special', make: () => special(recap) }] : []),
    { id: 'types', make: (opts = { animated }) => types(recap, opts) },
  ];
  return out;
}
