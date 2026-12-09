// PLACEHOLDER card layouts. These show the right content in a plain style so the
// whole flow (stats → images → share) works now. The owner's designs replace drawCard()
// once they're ready; cardContents() stays as the list of what each card shows.

import { genreLine, genrePlural } from './genres.js';

const pct = (x) => `${Math.round(x * 100)}%`;
const shortDate = (d) => new Date(d + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' });

// Returns the cards to show, in order, each as { id, title, rows: [[label, value]], months?, weekdays?, note? }.
export function cardContents(recap) {
  const c = recap.cards;
  const out = [];

  out.push({
    id: 'overview',
    title: `Your ${recap.year} Popped! 🍿`,
    rows: [
      ['Movies', String(c.overview.totalMovies)],
      ['Hours watched', String(c.overview.totalHours)],
      ['Theaters', String(c.overview.theaterCount)],
    ],
  });

  const md = c.monthsAndDays;
  out.push({
    id: 'kernels',
    title: 'Kernels of Truth',
    months: md.months,
    weekdays: md.weekdays,
    rows: [
      ['Busiest month', md.busiestMonth ? `${md.busiestMonth.month} (${md.busiestMonth.count} movies)` : '—'],
      ['Favorite day', md.favoriteDay ? `${md.favoriteDay.day}s (${md.favoriteDay.count})` : '—'],
    ],
  });

  const m = c.makingTheMost;
  out.push({
    id: 'most',
    title: 'Got your fill?',
    rows: [
      ['Most movies in one week', m.mostInOneWeek ? String(m.mostInOneWeek.count) : '0'],
      ['Longest streak (weeks)', String(m.longestStreakWeeks)],
      ...(m.aListBigWeeks != null ? [['Weeks with 4+ movies', String(m.aListBigWeeks)]] : []),
    ],
  });

  const t = c.theaters;
  out.push({
    id: 'theaters',
    title: 'Hot Spots',
    rows: t.oneTheater
      ? [[t.home?.name ?? '', `${t.home?.visits ?? 0} visits`]]
      : [
          ...t.top3.map((x, i) => [`${i + 1}. ${x.name}`, `${x.visits} visits`]),
          ...(t.farthest ? [['Farthest from home', `${t.farthest.name}, ${t.farthest.miles} mi`]] : []),
          ...(t.map?.fartherCount ? [['Off the map', `+${t.map.fartherCount} farther away`]] : []),
        ],
    note: t.oneTheater ? '#1 Fan graphic goes here (needs design).' : 'Map goes here (needs design).',
  });

  const f = c.faves;
  const faveRows = [];
  for (const mw of f.mostWatched) faveRows.push(['Most-watched', `${mw.film.title} · ${mw.times}×`]);
  for (const [label, list] of [['Directors', f.directors], ['Actors', f.actors], ['Brands', f.brands]]) {
    if (list.length) faveRows.push([label, list.map((x) => x.name).join(', ')]);
  }
  out.push({ id: 'faves', title: 'Flavacol Profile', rows: faveRows.length ? faveRows : [['', 'Nothing hit 3 films yet']] });

  const g = c.genres;
  out.push({
    id: 'genres',
    title: 'Your Taste',
    rows: g.breakdown.map((b) => [b.genre, pct(b.pct)]),
    note: g.top ? `${g.top.line} ${pct(g.top.pct)} of the movies you saw were ${genrePlural(g.top.genre)}.` : '',
  });

  if (c.special.show) {
    out.push({
      id: 'special',
      title: 'Did you use the free refill?',
      rows: [
        ...c.special.byType.map((x) => [x.type, String(x.count)]),
        ...c.special.list.slice(0, 8).map((x) => [x.title, `${x.type} · ${shortDate(x.date)}`]),
      ],
    });
  }

  const y = c.yourType;
  out.push({
    id: 'type',
    // The owner's title is "[Name]'s Profile". DRAFT: the no-name version.
    title: recap.name ? `${recap.name}'s Profile` : 'Your Profile',
    rows: [
      [y.type.name, ''],
      ['Avg Tomatometer', y.scores.tomatometer != null ? `${y.scores.tomatometer}%` : '—'],
      ['Avg audience score', y.scores.audienceScore != null ? `${y.scores.audienceScore}%` : '—'],
      ...(y.badges.length ? [['Badges', y.badges.map((b) => b.label).join(' · ')]] : []),
    ],
    note: y.type.text,
  });

  return out;
}

export { genreLine };

// ---- Placeholder image (1080×1920) ----

function wrap(ctx, text, maxWidth) {
  const words = String(text).split(/\s+/);
  const lines = [];
  let line = '';
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > maxWidth && line) { lines.push(line); line = w; }
    else line = test;
  }
  if (line) lines.push(line);
  return lines;
}

export function drawCard(card, { siteAddress = '' } = {}) {
  const W = 1080;
  const H = 1920;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#161616';
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#ffffff';
  ctx.textBaseline = 'top';
  let y = 160;
  ctx.font = 'bold 88px system-ui, sans-serif';
  for (const l of wrap(ctx, card.title, W - 160)) { ctx.fillText(l, 80, y); y += 104; }
  y += 40;

  if (card.months) {
    // 2×6 month grid; each month's square grows with its movie count.
    const cell = Math.floor((W - 160) / 6);
    ctx.textAlign = 'center';
    card.months.forEach((m, i) => {
      const cx = 80 + (i % 6) * cell + cell / 2;
      const cy = y + Math.floor(i / 6) * (cell + 40) + cell / 2;
      const side = m.count ? (0.3 + 0.7 * m.size) * (cell - 16) : 6;
      ctx.fillStyle = '#ffd60a';
      ctx.fillRect(cx - side / 2, cy - side / 2, side, side);
      ctx.fillStyle = '#bbbbbb';
      ctx.font = '28px system-ui, sans-serif';
      ctx.fillText(m.month.slice(0, 3), cx, cy + cell / 2 + 4);
    });
    ctx.textAlign = 'left';
    y += 2 * (cell + 40) + 20;
  }
  if (card.weekdays) {
    // One bucket per weekday: faded box, filled from the bottom by average (busiest day = full).
    const cell = Math.floor((W - 160) / 7);
    card.weekdays.forEach((d, i) => {
      const x = 80 + i * cell;
      const side = cell - 8;
      ctx.fillStyle = 'rgba(255, 214, 10, 0.3)';
      ctx.fillRect(x + 4, y, side, side);
      const filled = Math.round(side * d.shade);
      ctx.fillStyle = 'rgb(255, 214, 10)';
      ctx.fillRect(x + 4, y + side - filled, side, filled);
      ctx.fillStyle = '#bbbbbb';
      ctx.font = '28px system-ui, sans-serif';
      ctx.fillText(d.day.slice(0, 3), x + cell / 2, y + cell + 4);
    });
    ctx.textAlign = 'left';
    y += cell + 60;
  }

  for (const [label, value] of card.rows) {
    ctx.fillStyle = '#bbbbbb';
    ctx.font = '44px system-ui, sans-serif';
    const labelLines = label ? wrap(ctx, label, W - 160) : [];
    for (const l of labelLines) { ctx.fillText(l, 80, y); y += 54; }
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 64px system-ui, sans-serif';
    for (const l of value ? wrap(ctx, value, W - 160) : []) { ctx.fillText(l, 80, y); y += 76; }
    y += 30;
    if (y > H - 320) break;
  }
  if (card.note) {
    ctx.fillStyle = '#ffd60a';
    ctx.font = '48px system-ui, sans-serif';
    for (const l of wrap(ctx, card.note, W - 160)) { if (y > H - 200) break; ctx.fillText(l, 80, y); y += 62; }
  }
  ctx.fillStyle = '#888888';
  ctx.font = '36px system-ui, sans-serif';
  ctx.fillText(`Popped${siteAddress ? ' · ' + siteAddress : ''}`, 80, H - 120);
  return canvas;
}

export function canvasToFile(canvas, name) {
  return new Promise((resolve) => canvas.toBlob((b) => resolve(new File([b], name, { type: 'image/png' })), 'image/png'));
}
