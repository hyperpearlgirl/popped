// What each card says, as plain text: the screen-reader description of each card and a
// check on the stats. The designed cards themselves are in card-views.js and cards.css.

import { genreLine, genrePlural } from './genres.js';

const pct = (x) => `${Math.round(x * 100)}%`;
const shortDate = (d) => new Date(d + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' });

// Returns the cards to show, in order, each as { id, title, rows: [[label, value]], months?, weekdays?, note? }.
export function cardContents(recap) {
  const c = recap.cards;
  const out = [];

  out.push({
    id: 'intro',
    title: `Your ${recap.year} Popped! 🍿`,
    rows: [
      ['Movies', String(c.intro.totalMovies)],
      ['Hours watched', String(c.intro.totalHours)],
      ['Theaters', String(c.intro.theaterCount)],
    ],
  });

  const md = c.calendar;
  out.push({
    id: 'calendar',
    title: '', // no title on this card (owner, Dec 9)
    months: md.months,
    weekdays: md.weekdays,
    rows: [
      ['Busiest month', md.busiestMonth ? `${md.busiestMonth.month} (${md.busiestMonth.count} movies)` : '—'],
      ['Favorite day', md.favoriteDay ? `${md.favoriteDay.day}s (${md.favoriteDay.count})` : '—'],
    ],
  });

  const m = c.streaks;
  out.push({
    id: 'streaks',
    title: 'Streaks',
    rows: [
      ['Most movies in one week', m.mostInOneWeek ? String(m.mostInOneWeek.count) : '0'],
      ['Longest streak (weeks)', String(m.longestStreakWeeks)],
      ...(m.aListBigWeeks != null ? [['Weeks with 4+ movies', String(m.aListBigWeeks)]] : []),
    ],
  });

  const t = c.theaters;
  out.push({
    id: t.oneTheater && t.home ? 'theater-fan' : 'theaters',
    title: 'Your Theaters',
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
  if (!faveRows.length) faveRows.push(['', 'Nothing hit 3 viewings yet']);
  if (f.scores?.tomatometer != null) faveRows.push(['Avg Tomatometer', `${f.scores.tomatometer}%`]);
  if (f.scores?.audienceScore != null) faveRows.push(['Avg audience score', `${f.scores.audienceScore}%`]);
  out.push({ id: 'faves', title: 'Your Faves', rows: faveRows });

  const g = c.genres;
  out.push({
    id: 'genres',
    title: 'Genres',
    rows: g.breakdown.map((b) => [b.genre, pct(b.pct)]),
    note: g.top ? `${g.top.line} ${pct(g.top.pct)} of the movies you saw were ${genrePlural(g.top.genre)}.` : '',
  });

  if (c.special.show) {
    out.push({
      id: 'special',
      title: 'Special Showings',
      rows: [
        ...c.special.byType.map((x) => [x.type, String(x.count)]),
        ...c.special.list.slice(0, 8).map((x) => [x.title, `${x.type} · ${shortDate(x.date)}`]),
      ],
    });
  }

  const y = c.types;
  out.push({
    id: 'types',
    // The owner's title is "[Name]'s Profile". DRAFT: the no-name version.
    title: recap.name ? `${recap.name}'s Profile` : 'Your Profile',
    rows: [
      [y.type.name, ''],
      ...(y.badges.length ? [['Badges', y.badges.map((b) => b.label).join(' · ')]] : []),
    ],
    note: y.type.text,
  });

  return out;
}

export { genreLine };
