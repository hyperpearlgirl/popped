// Live TMDB lookups from the browser for films not in the data file (re-releases,
// older films). No scores. Results are saved so each film is looked up once.

import { TMDB_BROWSER_KEY } from './config.js';
import { tmdbToFilm, TMDB_APPEND } from './tmdb.js';
import { normalizeTitle } from './text.js';
import { daysBetween } from './dates.js';
import { load, save } from './storage.js';

const API = 'https://api.themoviedb.org/3';

async function get(path, params) {
  const u = new URL(API + path);
  u.searchParams.set('api_key', TMDB_BROWSER_KEY);
  for (const [k, v] of Object.entries(params)) u.searchParams.set(k, v);
  const res = await fetch(u);
  if (!res.ok) throw new Error(`TMDB ${res.status}`);
  return res.json();
}

export const liveLookupAvailable = () => !!TMDB_BROWSER_KEY;

// Returns a film record or null.
export async function liveLookup(title, ticketDate, brandList) {
  if (!TMDB_BROWSER_KEY || !title) return null;
  const cacheKey = `live:${normalizeTitle(title)}|${ticketDate.slice(0, 7)}`;
  const cached = await load(cacheKey);
  if (cached !== undefined) return cached;
  let film = null;
  try {
    const { results = [] } = await get('/search/movie', { query: title, include_adult: 'false' });
    const fits = results
      .filter((m) => m.release_date && daysBetween(ticketDate, m.release_date) <= 90)
      .sort((a, b) => {
        const exactA = normalizeTitle(a.title) === normalizeTitle(title) ? 0 : 1;
        const exactB = normalizeTitle(b.title) === normalizeTitle(title) ? 0 : 1;
        return exactA - exactB || (b.popularity ?? 0) - (a.popularity ?? 0);
      });
    if (fits[0] && normalizeTitle(fits[0].title) === normalizeTitle(title)) {
      const details = await get(`/movie/${fits[0].id}`, { append_to_response: TMDB_APPEND });
      film = { ...tmdbToFilm(details, { brandList }), live: true };
    }
  } catch (err) {
    console.warn('Live lookup failed', title, err);
    return null; // don't cache failures
  }
  await save(cacheKey, film);
  return film;
}
