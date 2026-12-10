// Live lookups from the browser for films not in the data file (re-releases, older films,
// TV screenings). TMDB first (no scores); if it finds nothing, OMDb (owner, Dec 10), which
// also knows TV shows and episodes and has the Tomatometer. Results are saved so each
// title is looked up once.

import { TMDB_BROWSER_KEY, OMDB_BROWSER_KEY } from './config.js';
import { mapOmdbGenres } from './genres.js';
import { parseEpisodes } from './titles.js';
import { matchBrands } from './brands.js';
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

export const liveLookupAvailable = () => !!(TMDB_BROWSER_KEY || OMDB_BROWSER_KEY);

// Returns a film record or null.
export async function liveLookup(title, ticketDate, brandList) {
  if (!liveLookupAvailable() || !title) return null;
  // "live2": lookups saved before the OMDb fallback existed are tried again.
  const cacheKey = `live2:${normalizeTitle(title)}|${ticketDate.slice(0, 7)}`;
  const cached = await load(cacheKey);
  if (cached !== undefined) return cached;
  let film = null;
  try {
    let tmdbFailed = false;
    if (TMDB_BROWSER_KEY) {
      try {
        film = await tmdbLookup(title, ticketDate, brandList);
      } catch (err) {
        tmdbFailed = true; // still try OMDb, but don't save a miss
        console.warn('TMDB lookup failed', title, err);
      }
    }
    if (!film && OMDB_BROWSER_KEY) film = await omdbLookup(title, ticketDate, brandList);
    if (!film && tmdbFailed) return null;
  } catch (err) {
    console.warn('Live lookup failed', title, err);
    return null; // don't cache failures
  }
  await save(cacheKey, film);
  return film;
}

async function tmdbLookup(title, ticketDate, brandList) {
  let film = null;
  {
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
  }
  return film;
}

// ---------- OMDb ----------
async function omdb(params) {
  const u = new URL('https://www.omdbapi.com/');
  u.searchParams.set('apikey', OMDB_BROWSER_KEY);
  for (const [k, v] of Object.entries(params)) u.searchParams.set(k, v);
  const res = await fetch(u);
  if (!res.ok) throw new Error(`OMDb ${res.status}`);
  const data = await res.json();
  if (data.Response === 'False') {
    // "Movie not found!" is an answer; a used-up daily limit or bad key is a failure (not saved).
    if (/not found/i.test(data.Error ?? '')) return null;
    throw new Error(`OMDb: ${data.Error}`);
  }
  return data;
}

const na = (v) => (v && v !== 'N/A' ? v : null);
const list = (v) => (na(v) ? v.split(',').map((x) => x.trim()).filter(Boolean) : []);

// Turns an OMDb record into the same shape as a TMDB film.
export function omdbToFilm(d, { brandList } = {}) {
  const released = na(d.Released) ? new Date(`${d.Released} UTC`) : null;
  const rt = (d.Ratings ?? []).find((r) => r.Source === 'Rotten Tomatoes');
  const companies = list(d.Production);
  return {
    id: `omdb:${d.imdbID}`,
    title: d.Title,
    releaseDate: released && !Number.isNaN(+released) ? released.toISOString().slice(0, 10) : (na(d.Year) ? `${String(d.Year).slice(0, 4)}-01-01` : null),
    runtime: Number.parseInt(d.Runtime, 10) || null,
    genres: mapOmdbGenres(list(d.Genre)),
    directors: list(d.Director),
    cast: list(d.Actors),
    companies,
    distributors: [],
    brands: brandList ? matchBrands(brandList, companies, []) : [],
    language: list(d.Language)[0] === 'English' ? 'en' : list(d.Language).length ? 'other' : null,
    certification: na(d.Rated),
    basedOnBook: /\b(novel|book)\b/i.test(d.Writer ?? ''),
    tomatometer: rt ? Number.parseInt(rt.Value, 10) || null : null,
    audienceScore: null,
    kind: d.Type, // movie, series, or episode
    live: true,
  };
}

// TV screenings: one ticket often covers two episodes ("Heated Rivalry: Episodes 1 & 2").
// The show comes from the series record; the runtime is the episodes' runtimes added up, and
// each screening gets its own id, so three screenings of one show count as three showings,
// not one film seen three times.
async function omdbEpisodes(ep, title, brandList) {
  const series = await omdb({ t: ep.show, type: 'series' });
  if (!series || normalizeTitle(series.Title) !== normalizeTitle(ep.show)) return null;
  const episodes = (await Promise.all(ep.episodes.map((n) => omdb({ i: series.imdbID, Season: ep.season, Episode: n }).catch(() => null)))).filter(Boolean);
  const base = omdbToFilm(series, { brandList });
  const perEpisode = base.runtime;
  const runtime = ep.episodes.reduce((sum, n, i) => {
    const e = episodes.find((x) => Number(x.Episode) === n);
    return sum + (Number.parseInt(e?.Runtime, 10) || perEpisode || 0);
  }, 0);
  const first = episodes[0];
  const released = first && na(first.Released) ? new Date(`${first.Released} UTC`) : null;
  return {
    ...base,
    id: `${base.id}:s${ep.season}e${ep.episodes.join('-')}`,
    title,
    show: series.Title,
    season: ep.season,
    episodes: ep.episodes,
    runtime: runtime || null,
    releaseDate: released && !Number.isNaN(+released) ? released.toISOString().slice(0, 10) : base.releaseDate,
    directors: [...new Set(episodes.flatMap((e) => list(e.Director)))],
    kind: 'episode',
  };
}

// Exact title first (any type: movie, series, episode), then the part before a colon.
export async function omdbLookup(title, ticketDate, brandList) {
  const ep = parseEpisodes(title);
  if (ep) {
    const film = await omdbEpisodes(ep, title, brandList);
    if (film) return film;
  }
  const tries = [title];
  const colon = title.indexOf(':');
  if (colon > 2) tries.push(title.slice(0, colon).trim());
  for (const t of tries) {
    const d = await omdb({ t, plot: 'short' });
    if (d && normalizeTitle(d.Title) === normalizeTitle(t)) return omdbToFilm(d, { brandList });
  }
  return null;
}
