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
// A soft round glow; its color comes from the design kit (design-kit.css), e.g. glow(900, 420, -260, '--intro-glow').
const glow = (size, left, top, color, stop = 70) =>
  `<div class="glow" style="width:${size}px;height:${size}px;left:${left}px;top:${top}px;background:radial-gradient(circle, var(${color}) 0%, transparent ${stop}%)"></div>`;
const foot = '<div class="foot"><span>Popped</span></div>';
// The owner's four-point sparkle (from her Figma cards), drawn at any size and color.
const STAR = 'M52.7087 182.588C44.4112 107.463 30.5039 95.0766 0 91.2942C33.2384 87.0549 43.0383 62.745 52.7087 0C58.807 62.4292 67.639 87.4266 105.417 91.2942C66.2997 96.7414 54.7736 116.789 52.7087 182.588Z';
const star = (left, top, w, h, color) =>
  `<svg class="star" style="left:${left}px;top:${top}px" width="${w}" height="${h}" viewBox="0 0 105.417 182.588" preserveAspectRatio="none" aria-hidden="true"><path d="${STAR}" style="fill:var(${color})"/></svg>`;
// Her pair of sparkles (a big one and a small one below it to the right), 134 × 223; placed by CSS.
const sparkles = (big, small) =>
  `<svg class="sparkles" width="134" height="223" viewBox="0 0 134 223" aria-hidden="true"><path d="${STAR}" style="fill:var(${big})"/><path d="${STAR}" style="fill:var(${small})" transform="translate(79 116) scale(0.5217 0.586)"/></svg>`;

// The largest font size (at most `max`) at which the widest word of `text` fits in `width` px.
// Measured with the card font, so the fonts must be loaded first (app.js waits for them).
let measureCtx = null;
export function fitSize(text, font, max, width) {
  measureCtx ??= document.createElement('canvas').getContext('2d');
  measureCtx.font = font;
  const widest = Math.max(...String(text).split(/\s+/).map((w) => measureCtx.measureText(w).width));
  return widest > width ? Math.floor((max * width) / widest) : max;
}

function el(cls, html) {
  const d = document.createElement('div');
  d.className = `pc ${cls}`;
  d.innerHTML = html;
  return d;
}

// ---------- 1 · Title (cover) ----------
// Built from her Figma card 1 (Dec 20): the popcorn guy dances on screen; saved cards use the still.
function titleCard(recap, { animated = true } = {}) {
  return el('pc-title', `
    ${glow(1000, 40, 490, '--title-glow-center')}${glow(900, -420, 1380, '--title-glow-corner')}
    ${star(86, 172, 36, 68, '--title-star-1')}${star(120, 220, 76, 134, '--title-star-2')}${star(210, 216, 32, 62, '--title-star-3')}
    ${star(854, 508, 84, 140, '--title-star-4')}${star(928, 622, 42, 72, '--title-star-5')}
    <h1 class="accent">Your<br>${esc(recap.year)}</h1>
    <img class="guy" src="${A(animated ? 'popcorn-guy.webp' : 'popcorn-guy-still.webp')}" alt="">
    <span class="wordmark">Popped</span>`);
}

// ---------- 2 · Intro (Your 2026 Popped!) ----------
function intro(recap) {
  const o = recap.cards.intro;
  const stat = (n, label, icon) => `<div class="stat"><div><span class="num">${esc(n)}</span><span class="label">${label}</span></div><span class="icon ${icon}"><img src="${A(`icon-${icon}.svg`)}" alt=""></span></div>`;
  return el('pc-intro', `
    ${glow(900, 420, -260, '--intro-glow')}
    <img class="spill-top" src="${A('popcorn-spill-top.webp')}" alt="">
    <img class="spill-bottom" src="${A('popcorn-spill-bottom.webp')}" alt="">
    ${sparkles('--intro-star-big', '--intro-star-small')}
    <h1 class="accent">The year flew by...</h1>
    <div class="stats">
      ${stat(o.totalMovies, o.totalMovies === 1 ? 'movie' : 'movies', 'ticket')}
      ${stat(o.totalHours, 'hours watched', 'hourglass')}
      ${stat(o.theaterCount, o.theaterCount === 1 ? 'theater' : 'theaters', 'pin')}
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
    ${glow(1000, 415, -262, '--calendar-glow')}
    <img class="popcorn" src="${A('popcorn-calendar-top.webp')}" alt="">
    ${sparkles('--calendar-star-big', '--calendar-star-small')}
    <div class="body">
      <div class="stack"><span class="label">Busiest month</span><span class="big">${esc(busiest)}</span></div>
      <div class="months">${months}</div>
      <div class="stack fav"><span class="label">Favorite day</span><span class="big">${esc(fav)}</span></div>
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
    ${glow(1100, -500, 900, '--streaks-glow')}
    <img class="popcorn" src="${A('popcorn-streaks.webp')}" alt="">
    <img class="flames" src="${A('flames.webp')}" alt="">
    <h1 class="title">Streaks</h1>
    <div class="body">
      ${box('Most movies in one week', m.mostInOneWeek?.count ?? 0)}
      ${box('Longest run of weeks in a row', m.longestStreakWeeks ?? 0)}
      ${m.aListBigWeeks != null ? box('Weeks with 4+ movies', m.aListBigWeeks, 'A-List') : ''}
    </div>
    ${foot}`);
}

// The award certificate behind 5b's text (colors in the design kit, --cert-*): an orange mat,
// a patterned border between ruled lines, stars in the corners, and a gold seal with ribbons.
function certificate() {
  const W = 878, H = 1196, cx = W / 2, cy = H - 250;
  const frame = (i, w) => `<rect x="${i}" y="${i}" width="${W - 2 * i}" height="${H - 2 * i}" fill="none" stroke-width="${w}" style="stroke:var(--cert-line)"/>`;
  const band = `M36 36H${W - 36}V${H - 36}H36Z M84 84V${H - 84}H${W - 84}V84Z`;
  const corner = (x, y) => `<path d="${STAR}" transform="translate(${x - 17} ${y - 30}) scale(0.32 0.33)" style="fill:var(--cert-line)"/>`;
  const pts = [];
  for (let k = 0; k < 64; k++) {
    const r = k % 2 ? 112 : 128, a = (Math.PI * k) / 32;
    pts.push(`${(cx + r * Math.sin(a)).toFixed(1)},${(cy - r * Math.cos(a)).toFixed(1)}`);
  }
  const tail = (dir) => `<path d="M${cx + dir * 30} ${cy + 60} L${cx + dir * 95} ${cy + 230} L${cx + dir * 62} ${cy + 205} L${cx + dir * 40} ${cy + 245} L${cx - dir * 20} ${cy + 80} Z" style="fill:var(--cert-ribbon)"/>`;
  return `<svg class="cert" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" aria-hidden="true">
    <defs>
      <pattern id="cert-guilloche" width="24" height="24" patternUnits="userSpaceOnUse">
        <circle cx="12" cy="12" r="15" fill="none" stroke-width="1.6" style="stroke:var(--cert-pattern)"/>
        <circle cx="0" cy="0" r="15" fill="none" stroke-width="1.6" style="stroke:var(--cert-pattern)"/>
      </pattern>
      <linearGradient id="cert-gold" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" style="stop-color:var(--cert-seal-light)"/><stop offset="0.55" style="stop-color:var(--cert-seal-dark)"/><stop offset="1" style="stop-color:var(--cert-seal-light)"/>
      </linearGradient>
    </defs>
    <rect width="${W}" height="${H}" rx="8" style="fill:var(--cert-mat)"/>
    <rect x="36" y="36" width="${W - 72}" height="${H - 72}" style="fill:var(--cert-paper)"/>
    <path d="${band}" fill="url(#cert-guilloche)" fill-rule="evenodd"/>
    ${frame(22, 4)}${frame(36, 3)}${frame(84, 3)}${frame(96, 1.5)}
    ${corner(130, 130)}${corner(W - 130, 130)}${corner(130, H - 130)}${corner(W - 130, H - 130)}
    ${tail(-1)}${tail(1)}
    <polygon points="${pts.join(' ')}" fill="url(#cert-gold)" stroke-width="3" style="stroke:var(--cert-seal-edge)"/>
    <circle cx="${cx}" cy="${cy}" r="88" fill="none" stroke-width="3" style="stroke:var(--cert-seal-edge)"/>
    <circle cx="${cx}" cy="${cy}" r="76" fill="none" stroke-width="2" stroke-dasharray="4 6" style="stroke:var(--cert-seal-edge)"/>
    <path d="${STAR}" transform="translate(${cx - 32} ${cy - 56}) scale(0.61 0.61)" style="fill:var(--cert-seal-edge)"/>
  </svg>`;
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
  const blobs = pts.map((p) => `<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="${(30 + 70 * Math.sqrt(p.visits / maxV)).toFixed(1)}" style="fill:var(--map-blob)"/>`).join('');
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
    labels.push(`<rect x="${(spot.x - 6).toFixed(1)}" y="${(spot.y - 1).toFixed(1)}" width="${w + 12}" height="${h + 4}" rx="8" style="fill:var(--map-label-back)"/>`);
    labels.push(`<text x="${spot.x.toFixed(1)}" y="${(spot.y + 23).toFixed(1)}" font-family="IBM Plex Mono, monospace" font-size="25" font-weight="${p.home ? 600 : 500}" style="fill:var(--map-label)">${esc(text)}</text>`);
  }
  const dots = pts.map((p) => p.home
    ? `<image href="${A('bucket-full.webp')}" x="${(p.x - 22).toFixed(1)}" y="${(p.y - 30).toFixed(1)}" width="44" height="53"/>`
    : `<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="9" stroke-width="3" style="fill:var(--map-dot);stroke:var(--map-land)"/>`).join('');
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
      ${glow(1200, -60, 420, '--fan-glow', 65)}
      <h1 class="title">Your Theater</h1>
      <img class="pin" src="${A('icon-pin.svg')}" alt="">
      ${certificate()}
      <div class="on-cert">
        <span class="num fan">#1 Fan</span>
        <span class="name">${esc(t.home.name)}</span>
        <div class="rule"></div>
        <span class="visits">${esc(t.home.visits)} ${t.home.visits === 1 ? 'visit' : 'visits'}</span>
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
    ${glow(1000, 300, 280, '--theaters-glow', 65)}
    <img class="popcorn" src="${A('popcorn-theaters.webp')}" alt="">
    <img class="pin p1" src="${A('icon-pin.svg')}" alt=""><img class="pin p2" src="${A('icon-pin.svg')}" alt=""><img class="pin p3" src="${A('icon-pin.svg')}" alt="">
    <div class="body">
      <h1 class="title">Your Theaters</h1>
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
    ${glow(900, 520, 1100, '--faves-glow')}
    ${star(785, 285, 55, 115, '--faves-star-1')}${star(815, 330, 110, 195, '--faves-star-2')}${star(915, 330, 60, 110, '--faves-star-3')}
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
    ${glow(1000, -380, -300, '--genres-glow')}
    ${sparkles('--genres-star-big', '--genres-star-small')}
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
    ${glow(900, 500, -320, '--special-glow')}
    ${sparkles('--special-star-big', '--special-star-small')}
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
  // The type name shrinks until its widest word fits the card (Accessibility, biblioteca, Company);
  // 3+ badges get smaller text so nothing overlaps.
  const nameSize = fitSize(y.type.name, "800 128px Syne", 128, 900);
  // The picture sits in the space between the text and the badges and shrinks to fit, so long
  // names and texts never run into it.
  return el(`pc-types${y.badges.length >= 3 ? ' many' : ''}`, `
    ${glow(900, -300, -200, '--types-glow-top')}${glow(800, 520, 1150, '--types-glow-bottom')}
    <div class="stack">
      <div class="top">
        <h1 class="title">${esc(recap.name ? `${recap.name}'s Profile` : 'Your Profile' /* DRAFT fallback */)}</h1>
        <span class="accent" style="font-size:${nameSize}px">${esc(y.type.name)}</span>
        <p>${esc(y.type.text)}</p>
      </div>
      <div class="art">${recap.typeArt
        // One picture per type (web/type-art/<type id>.svg); the placeholders are meant to be replaced.
        ? `<img class="type-art" src="type-art/${y.type.id ?? typeSlug(y.type.name)}.svg" alt="">`
        : `<img class="guy" src="${A(animated ? 'popcorn-guy.webp' : 'popcorn-guy-still.webp')}" alt="">`}</div>
      ${badges}
    </div>
    ${foot}`);
}

// Each card's fixed number (owner, Dec 10): used in saved file names, so a card keeps its
// number even when another card is left out (e.g. no Special card).
export const CARD_NUMBERS = { title: '01', intro: '02', calendar: '03', streaks: '04', theaters: '05a', 'theater-fan': '05b', faves: '06', genres: '07', special: '08', types: '09' };

// All cards in order. `animated` makes the popcorn guy move (on screen only; saved cards are still images).
export function cardViews(recap, { animated = true } = {}) {
  const out = [
    { id: 'title', make: (opts = { animated }) => titleCard(recap, opts) },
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
