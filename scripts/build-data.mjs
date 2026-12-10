// Weekly data build. Writes web/data/films.json and the other files the site downloads.
//
// Needs these environment variables (stored as GitHub secrets):
//   TMDB_API_KEY   required
//   OMDB_API_KEY   optional; a backup Tomatometer source (Rotten Tomatoes pages come first)
//   RT_SCRAPE=0    optional; turns off Rotten Tomatoes scraping
//
// Results are cached in data/cache/films.json so each run only fetches what's new
// or likely to have changed.

import { RECAP_YEAR } from '../web/lib/config.js';
import { tmdbToFilm } from '../web/lib/tmdb.js';
import { matchBrands, applyBrandOverride } from '../web/lib/brands.js';
import { readJson, writeJson, readText, compact } from './lib/files.mjs';
import { discoverUsReleases, tmdbDetails, wikidataDistributors, omdbTomatometer, rottenTomatoes } from './lib/sources.mjs';
import { readUnseenCsv, unseenJson } from './lib/screen-unseen.mjs';

const TMDB_KEY = process.env.TMDB_API_KEY;
const OMDB_KEY = process.env.OMDB_API_KEY;
const RT_ON = process.env.RT_SCRAPE !== '0';
const OMDB_DAILY_BUDGET = 900;
// Bump when parseRtPage changes, so every saved Rotten Tomatoes page is read again.
const RT_READER_VERSION = 3;
// Bump when the page lookup changes, so films that were never found are tried again.
const RT_MISS_ROUND = 2;
// How many of each month's most popular US releases to include. Raise it to cover more films;
// the first run after raising it takes longer.
const FILMS_PER_MONTH = Number(process.env.FILMS_PER_MONTH || 80);

const DAY = 86400000;
const now = Date.now();
const today = new Date().toISOString().slice(0, 10);
const ageDays = (iso) => (iso ? (now - Date.parse(iso)) / DAY : Infinity);
const daysSinceRelease = (rd) => (rd ? (now - Date.parse(rd + 'T00:00:00Z')) / DAY : Infinity);

// The workflow stops at 240 minutes. Stop the slow steps (OMDb, Rotten Tomatoes) before then
// so the files still get written and committed; the next run picks up where this one stopped.
const STARTED = Date.now();
const BUDGET_MS = Number(process.env.BUILD_BUDGET_MINUTES || 180) * 60 * 1000;
const outOfTime = () => Date.now() - STARTED > BUDGET_MS;

async function main() {
  if (!TMDB_KEY) throw new Error('TMDB_API_KEY is not set.');
  const from = `${RECAP_YEAR - 1}-09-01`;
  const to = `${RECAP_YEAR}-12-31`;

  const brandList = await readJson('data/brands.json');
  const brandOverrides = (await readJson('data/overrides/brand-overrides.json', { films: {} })).films;
  const manual = (await readJson('data/overrides/manual-films.json', { films: {} })).films;
  const cache = await readJson('data/cache/films.json', {});
  const unseenRows = readUnseenCsv(await readText('data/screen-unseen.csv'));

  console.log(`Finding the ${FILMS_PER_MONTH} most popular US releases per month, ${from} to ${to}…`);
  const ids = new Set((await discoverUsReleases(TMDB_KEY, from, to, { perMonth: FILMS_PER_MONTH })).map(String));
  // Also include films named in the Screen Unseen list and the manual file.
  for (const r of unseenRows) if (r.tmdb_id) ids.add(String(r.tmdb_id));
  for (const id of Object.keys(manual)) ids.add(String(id));
  console.log(`${ids.size} films.`);

  // 1. TMDB details. Refresh recent and upcoming films; keep older ones for 180 days.
  let fetched = 0;
  for (const id of ids) {
    const c = cache[id];
    const recent = daysSinceRelease(c?.film?.releaseDate) < 60;
    if (c?.film && !(recent && ageDays(c.tmdbAt) > 6) && ageDays(c.tmdbAt) < 180) continue;
    try {
      const details = await tmdbDetails(TMDB_KEY, id);
      cache[id] = { ...c, film: tmdbToFilm(details), tmdbAt: new Date().toISOString() };
      fetched++;
    } catch (err) {
      console.warn(`TMDB ${id}: ${err.message}`);
    }
  }
  console.log(`TMDB: fetched ${fetched}.`);

  // 2. Wikidata US distributors, refreshed monthly.
  const needDist = [...ids].filter((id) => cache[id] && ageDays(cache[id].wikidataAt) > 30);
  if (needDist.length) {
    try {
      const dist = await wikidataDistributors(needDist);
      for (const [id, names] of dist) {
        if (!cache[id]) continue;
        cache[id].distributors = names;
        cache[id].wikidataAt = new Date().toISOString();
      }
      console.log(`Wikidata: checked ${needDist.length}.`);
    } catch (err) {
      console.warn(`Wikidata failed, keeping old distributors: ${err.message}`);
    }
  }

  // 3. OMDb Tomatometer. Scores settle after release, so refresh weekly for 120 days.
  if (OMDB_KEY) {
    let calls = 0;
    const order = [...ids].sort((a, b) => (cache[b]?.film?.releaseDate ?? '').localeCompare(cache[a]?.film?.releaseDate ?? ''));
    for (const id of order) {
      const c = cache[id];
      if (!c?.film?.imdbId || c.film.releaseDate > today) continue;
      const fresh = daysSinceRelease(c.film.releaseDate) < 120 ? ageDays(c.omdbAt) < 6 : c.omdbAt;
      if (fresh) continue;
      if (calls >= OMDB_DAILY_BUDGET) break;
      if (outOfTime()) { console.warn('OMDb: out of time, stopping early. The next run continues.'); break; }
      try {
        c.tomatometer = await omdbTomatometer(OMDB_KEY, c.film.imdbId);
        c.omdbAt = new Date().toISOString();
        calls++;
      } catch (err) {
        console.warn(`OMDb ${id}: ${err.message}`);
        if (/401|limit/i.test(err.message)) break;
      }
    }
    console.log(`OMDb: ${calls} calls.`);
  } else console.log('OMDb: no key, skipping.');

  // 4. Rotten Tomatoes Tomatometer, audience score and genres (best effort).
  if (RT_ON) {
    let ok = 0;
    let tried = 0;
    let failsInARow = 0;
    for (const id of ids) {
      const c = cache[id];
      if (!c?.film?.releaseDate || c.film.releaseDate > today) continue;
      // Pages read by an older version of the page reader get one more visit.
      const stale = c.rt && c.rtReader !== RT_READER_VERSION;
      // A page that wasn't found (a blocked request, or a different web address) is tried
      // again after 30 days, and once more now for films that were never retried.
      const retryMiss = !c.rt && (c.rtMissRetried !== RT_MISS_ROUND || ageDays(c.rtAt) > 30);
      const fresh = daysSinceRelease(c.film.releaseDate) < 120 ? ageDays(c.rtAt) < 6 : c.rtAt;
      if (fresh && !stale && !retryMiss) continue;
      if (outOfTime()) { console.warn('Rotten Tomatoes: out of time, stopping early. The next run continues.'); break; }
      tried++;
      // Retries of earlier misses don't count toward the "nothing works" stop below.
      const countMiss = () => { if (!retryMiss) failsInARow++; };
      try {
        const rt = await rottenTomatoes(c.film.title, Number(c.film.releaseDate.slice(0, 4)));
        c.rtAt = new Date().toISOString();
        if (rt) { c.rt = rt; c.rtReader = RT_READER_VERSION; ok++; failsInARow = 0; } else { c.rtMissRetried = RT_MISS_ROUND; countMiss(); }
      } catch (err) {
        countMiss();
      }
      // If nothing works, Rotten Tomatoes probably changed its pages. Stop and keep going without it.
      if (failsInARow >= 25 && ok === 0) {
        console.warn('Rotten Tomatoes: 25 misses in a row with no hits. Skipping the rest; check scripts/lib/sources.mjs.');
        break;
      }
    }
    console.log(`Rotten Tomatoes: ${ok} of ${tried} found.`);
  }

  // 5. Assemble the films file.
  const films = [];
  for (const id of ids) {
    const c = cache[id];
    if (!c?.film) continue;
    const f = { ...c.film, distributors: c.distributors ?? [] };
    f.brands = applyBrandOverride(matchBrands(brandList, f.companies, f.distributors), brandOverrides[id]);
    // Tomatometer: Rotten Tomatoes' own page first, OMDb as a backup.
    const tomatometer = c.rt?.tomatometer ?? c.tomatometer;
    if (tomatometer != null) f.tomatometer = tomatometer;
    if (c.rt?.audienceScore != null) f.audienceScore = c.rt.audienceScore;
    if (c.rt?.genres?.length) { f.genres = c.rt.genres; f.genreSource = 'rt'; }
    Object.assign(f, manual[id] ?? {});
    films.push(f);
  }
  // Manual films that TMDB doesn't know at all (no cache entry).
  for (const [id, m] of Object.entries(manual)) if (!cache[id]) films.push({ id: Number(id) || id, ...m });

  const out = films
    .map(({ companies, distributors, imdbId, genreSource, needsCheck, note, ...rest }) => compact(rest))
    .sort((a, b) => String(a.releaseDate).localeCompare(String(b.releaseDate)));

  await writeJson('data/cache/films.json', cache, { pretty: false });
  await writeJson('web/data/films.json', { builtAt: new Date().toISOString(), recapYear: RECAP_YEAR, films: out }, { pretty: false });
  await writeJson('web/data/brands.json', brandList);
  await writeJson('web/data/screen-unseen.json', unseenJson(unseenRows));
  console.log(`Wrote ${out.length} films.`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
