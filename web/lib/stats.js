// Computes everything the eight cards show, from the per-movie entries.

import { aListWeekStart, addDays, daysBetween, monthOf, weekday, WEEKDAY_NAMES, MONTH_NAMES } from './dates.js';
import { theaterKey, findTheater, milesBetween } from './geo.js';
import { genreLine } from './genres.js';
import { MAP_THEATERS, FAR_THEATER_MIN_MILES, THRESHOLDS } from './config.js';

// Sort by count (high first), then most recently seen.
const byCountThenRecent = (a, b) => b.count - a.count || b.lastSeen.localeCompare(a.lastSeen);

function tally(items, keyFn, dateFn) {
  const map = new Map();
  for (const it of items) {
    const keys = [].concat(keyFn(it) ?? []);
    for (const k of keys) {
      if (k == null || k === '') continue;
      const cur = map.get(k) ?? { key: k, count: 0, lastSeen: '' };
      cur.count++;
      const d = dateFn(it);
      if (d > cur.lastSeen) cur.lastSeen = d;
      map.set(k, cur);
    }
  }
  return [...map.values()].sort(byCountThenRecent);
}

// Distinct films seen, with how many times and when last seen.
export function filmsSeen(entries) {
  const map = new Map();
  for (const e of entries) {
    if (!e.film) continue;
    const id = String(e.film.id);
    const cur = map.get(id) ?? { film: e.film, count: 0, lastSeen: '', entries: [] };
    cur.count++;
    cur.entries.push(e);
    if (e.date > cur.lastSeen) cur.lastSeen = e.date;
    map.set(id, cur);
  }
  return [...map.values()];
}

const round1 = (x) => Math.round(x * 10) / 10;

// ---- Card 1 ----
export function overview(entries) {
  const total = entries.length;
  const minutes = entries.reduce((s, e) => s + (e.film?.runtime ?? 0), 0);
  const theaters = new Set(entries.map((e) => theaterKey(e.theater)).filter(Boolean));
  const withCompany = entries.filter((e) => e.withCompany).length;
  return {
    totalMovies: total,
    totalHours: Math.round(minutes / 60),
    theaterCount: theaters.size,
    withCompanyPct: total ? withCompany / total : 0,
  };
}

// ---- Card 2: Kernels of Truth ----
// Weekdays for the Kernels of Truth grid, Monday first (the owner's design).
const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0];

// months: the 12 months of the recap period in order, each with its movie count and its size
// relative to the busiest month (0–1), for the 2×6 month grid.
// weekdays: one per day of the week, with total movies and the average per that weekday
// (movies ÷ how many of that weekday fell in the period, up to today), shaded relative to the top average.
export function monthsAndDays(entries, period, today = period.end) {
  const monthCounts = new Map();
  const dayCounts = new Map();
  for (const e of entries) {
    const m = e.date.slice(0, 7);
    monthCounts.set(m, (monthCounts.get(m) ?? 0) + 1);
    dayCounts.set(weekday(e.date), (dayCounts.get(weekday(e.date)) ?? 0) + 1);
  }

  const months = [];
  for (let d = period.start; d <= period.end && months.length < 12; ) {
    const key = d.slice(0, 7);
    months.push({ key, month: MONTH_NAMES[monthOf(d) - 1], year: Number(d.slice(0, 4)), count: monthCounts.get(key) ?? 0 });
    const [y, mo] = [Number(d.slice(0, 4)), monthOf(d)];
    d = mo === 12 ? `${y + 1}-01-01` : `${y}-${String(mo + 1).padStart(2, '0')}-01`;
  }
  const maxMonth = Math.max(0, ...months.map((m) => m.count));
  for (const m of months) m.size = maxMonth ? m.count / maxMonth : 0;

  const last = today < period.end ? today : period.end;
  const daysInPeriod = new Map();
  for (let d = period.start; d <= last; d = addDays(d, 1)) daysInPeriod.set(weekday(d), (daysInPeriod.get(weekday(d)) ?? 0) + 1);
  const weekdays = WEEK_ORDER.map((i) => {
    const count = dayCounts.get(i) ?? 0;
    const days = daysInPeriod.get(i) ?? 0;
    return { day: WEEKDAY_NAMES[i], count, days, average: days ? count / days : 0 };
  });
  const maxAvg = Math.max(0, ...weekdays.map((w) => w.average));
  for (const w of weekdays) w.shade = maxAvg ? w.average / maxAvg : 0;

  const busiest = tally(entries, (e) => e.date.slice(0, 7), (e) => e.date)[0];
  const fav = tally(entries, (e) => weekday(e.date), (e) => e.date)[0];
  return {
    months,
    weekdays,
    busiestMonth: busiest ? { month: MONTH_NAMES[monthOf(busiest.key + '-01') - 1], year: Number(busiest.key.slice(0, 4)), count: busiest.count } : null,
    favoriteDay: fav ? { day: WEEKDAY_NAMES[fav.key], count: fav.count } : null,
  };
}

// ---- Card 3 ----
export function weekCounts(entries) {
  const map = new Map();
  for (const e of entries) {
    const w = aListWeekStart(e.date);
    map.set(w, (map.get(w) ?? 0) + 1);
  }
  return map;
}

export function makingTheMost(entries, { aList }) {
  const weeks = weekCounts(entries);
  let best = null;
  for (const [start, count] of weeks) {
    if (!best || count > best.count || (count === best.count && start > best.weekStart)) best = { weekStart: start, count };
  }
  const starts = [...weeks.keys()].sort();
  let longest = 0;
  let run = 0;
  let prev = null;
  for (const s of starts) {
    run = prev && daysBetween(prev, s) === 7 ? run + 1 : 1;
    longest = Math.max(longest, run);
    prev = s;
  }
  const bigWeeks = [...weeks.values()].filter((c) => c >= THRESHOLDS.aListWeekMovies).length;
  return {
    mostInOneWeek: best,
    longestStreakWeeks: longest,
    aListBigWeeks: aList ? bigWeeks : null,
  };
}

// ---- Card 4 ----
export function theaterStats(entries, theaterIndex) {
  // Visits are per viewing (a double feature is one visit).
  const seen = new Set();
  const visits = [];
  for (const e of entries) {
    if (seen.has(e.viewing.key)) continue;
    seen.add(e.viewing.key);
    visits.push(e);
  }
  const counts = tally(visits, (e) => theaterKey(e.theater), (e) => e.date);
  const displayName = new Map();
  for (const e of visits) {
    const k = theaterKey(e.theater);
    const known = findTheater(theaterIndex, e.theater);
    if (!displayName.has(k)) displayName.set(k, known?.name ?? e.theater);
  }
  const ranked = counts.map((c) => {
    const name = displayName.get(c.key);
    const t = findTheater(theaterIndex, name);
    return { name, visits: c.count, lastSeen: c.lastSeen, location: t && t.lat != null ? { lat: t.lat, lon: t.lon } : null };
  });
  const home = ranked[0] ?? null;
  const missing = ranked.filter((r) => !r.location).map((r) => r.name);
  let farthest = null;
  let onMap = [];
  let fartherCount = 0;
  if (home?.location) {
    // The map: the most-visited theater in the middle, plus the 4 theaters the user went to
    // that are closest to it (owner, Dec 9).
    const others = [];
    for (const r of ranked) {
      if (!r.location || r === home) continue;
      const miles = milesBetween(home.location, r.location);
      others.push({ ...r, miles });
      if (miles >= FAR_THEATER_MIN_MILES && (!farthest || miles > farthest.miles)) farthest = { name: r.name, miles: Math.round(miles) };
    }
    others.sort((a, b) => a.miles - b.miles);
    onMap = [{ ...home, miles: 0 }, ...others.slice(0, MAP_THEATERS - 1)];
    fartherCount = Math.max(0, others.length - (MAP_THEATERS - 1));
  }
  return {
    home,
    top3: ranked.slice(0, 3),
    oneTheater: ranked.length === 1,
    map: home?.location ? { center: home.location, theaters: onMap, fartherCount } : null,
    farthest,
    missingTheaters: missing,
    all: ranked,
  };
}

// ---- Card 5 ----
// Counts viewings, not films: a film seen twice counts twice (owner, Dec 9).
function topPeople(films, pick) {
  const map = new Map();
  for (const f of films) {
    for (const name of new Set(pick(f.film) ?? [])) {
      const cur = map.get(name) ?? { name, count: 0, lastSeen: '' };
      cur.count += f.count;
      if (f.lastSeen > cur.lastSeen) cur.lastSeen = f.lastSeen;
      map.set(name, cur);
    }
  }
  return [...map.values()].filter((x) => x.count >= 3).sort(byCountThenRecent).slice(0, 3);
}

export function faves(entries) {
  const films = filmsSeen(entries);
  const repeat = films.filter((f) => f.count >= 3).sort(byCountThenRecent);
  let mostWatched = [];
  if (repeat.length) {
    const top = repeat[0].count;
    mostWatched = repeat.filter((f) => f.count === top).slice(0, 3).map((f) => ({ film: f.film, times: f.count }));
  }
  return {
    mostWatched,
    directors: topPeople(films, (f) => f.directors),
    actors: topPeople(films, (f) => (f.cast ?? []).slice(0, 10)),
    brands: topPeople(films, (f) => f.brands),
  };
}

// ---- Card 6 ----
export function genreStats(entries) {
  const films = filmsSeen(entries).filter((f) => f.film.genres?.length);
  const n = films.length;
  const counts = tally(films, (f) => f.film.genres, (f) => f.lastSeen);
  const breakdown = counts.slice(0, 5).map((c) => ({ genre: c.key, pct: n ? c.count / n : 0, films: c.count }));
  const top = breakdown[0] ?? null;
  return {
    filmsWithGenres: n,
    top: top ? { ...top, line: genreLine(top.genre) } : null,
    breakdown,
  };
}

// ---- Card 7 ----
export function specialShowings(entries) {
  const seen = new Set();
  const list = [];
  for (const e of entries) {
    if (!e.specialType || seen.has(e.viewing.key)) continue;
    seen.add(e.viewing.key);
    list.push({ title: e.film?.title ?? e.viewing.title, type: e.specialType, date: e.date });
  }
  const byType = tally(list, (x) => x.type, (x) => x.date).map((t) => ({ type: t.key, count: t.count }));
  return { show: list.length > 0, byType, list };
}

// ---- Card 5 (average scores, shown with the faves) ----
export function averageScores(entries) {
  const films = filmsSeen(entries);
  const avg = (key) => {
    const vals = films.map((f) => f.film[key]).filter((v) => typeof v === 'number');
    return vals.length ? Math.round(vals.reduce((a, b) => a + b, 0) / vals.length) : null;
  };
  return { tomatometer: avg('tomatometer'), audienceScore: avg('audienceScore') };
}

export { round1 };
