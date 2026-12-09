// PLACEHOLDER card layouts. These show the right content in a plain style so the
// whole flow (stats → images → share) works now. The owner's designs replace drawCard()
// once they're ready; cardContents() stays as the list of what each card shows.

import { genreLine } from './genres.js';

const pct = (x) => `${Math.round(x * 100)}%`;
const shortDate = (d) => new Date(d + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' });

// Returns the cards to show, in order, each as { id, title, rows: [[label, value]], heat?, note? }.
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
      ['Seen with company', pct(c.overview.withCompanyPct)],
    ],
  });

  out.push({
    id: 'heatmap',
    title: 'Heat map',
    heat: c.heatMap,
    rows: [
      ['Busiest month', c.heatMap.busiestMonth ? `${c.heatMap.busiestMonth.month} (${c.heatMap.busiestMonth.count})` : '—'],
      ['Favorite day', c.heatMap.favoriteDay ? `${c.heatMap.favoriteDay.day} (${c.heatMap.favoriteDay.count})` : '—'],
    ],
  });

  const m = c.makingTheMost;
  out.push({
    id: 'most',
    title: 'Making the most of it',
    rows: [
      ['Most movies in one week', m.mostInOneWeek ? String(m.mostInOneWeek.count) : '0'],
      ['Longest streak (weeks)', String(m.longestStreakWeeks)],
      ...(m.aListBigWeeks != null ? [['Weeks with 4+ movies', String(m.aListBigWeeks)]] : []),
    ],
  });

  const t = c.theaters;
  out.push({
    id: 'theaters',
    title: t.oneTheater ? '#1 Fan' : 'Your theaters',
    rows: t.oneTheater
      ? [[t.home?.name ?? '', `${t.home?.visits ?? 0} visits`]]
      : [
          ...t.top3.map((x, i) => [`${i + 1}. ${x.name}`, `${x.visits} visits`]),
          ...(t.farthest ? [['Farthest from home', `${t.farthest.name}, ${t.farthest.miles} mi`]] : []),
          ...(t.map?.fartherCount ? [['Off the map', `+${t.map.fartherCount} farther away`]] : []),
        ],
    note: t.oneTheater ? '' : 'Map goes here (needs design).',
  });

  const f = c.faves;
  const faveRows = [];
  for (const mw of f.mostWatched) faveRows.push(['Most-watched', `${mw.film.title} · ${mw.times}×`]);
  for (const [label, list] of [['Directors', f.directors], ['Actors', f.actors], ['Brands', f.brands]]) {
    if (list.length) faveRows.push([label, list.map((x) => x.name).join(', ')]);
  }
  out.push({ id: 'faves', title: 'Your faves', rows: faveRows.length ? faveRows : [['', 'Nothing hit 3 films yet']] });

  const g = c.genres;
  out.push({
    id: 'genres',
    title: 'Your genres',
    rows: g.breakdown.map((b) => [b.genre, pct(b.pct)]),
    note: g.top ? `${g.top.line} ${pct(g.top.pct)} of your movies were ${g.top.genre}.` : '',
  });

  if (c.special.show) {
    out.push({
      id: 'special',
      title: 'Special showings',
      rows: [
        ...c.special.byType.map((x) => [x.type, String(x.count)]),
        ...c.special.list.slice(0, 8).map((x) => [x.title, `${x.type} · ${shortDate(x.date)}`]),
      ],
    });
  }

  const y = c.yourType;
  out.push({
    id: 'type',
    title: 'Your type',
    rows: [
      [y.type.name, ''],
      ['Avg Tomatometer', y.scores.tomatometer != null ? `${y.scores.tomatometer}%` : '—'],
      ['Avg audience score', y.scores.audienceScore != null ? `${y.scores.audienceScore}%` : '—'],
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

  if (card.heat) {
    const weeks = card.heat.weeks;
    const size = Math.floor((W - 160) / weeks.length);
    const max = card.heat.maxPerDay || 1;
    weeks.forEach((wk, i) => wk.forEach((d, j) => {
      if (d.count == null) return;
      const a = d.count ? 0.25 + 0.75 * (d.count / max) : 0.08;
      ctx.fillStyle = `rgba(255, 214, 10, ${a})`;
      ctx.fillRect(80 + i * size, y + j * size, size - 2, size - 2);
    }));
    y += 7 * size + 60;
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
