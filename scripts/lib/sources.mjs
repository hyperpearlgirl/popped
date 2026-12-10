// Data sources for the weekly build: TMDB, Wikidata, OMDb, Rotten Tomatoes.

import { fetchJson, fetchWithRetry } from './http.mjs';
import { TMDB_APPEND } from '../../web/lib/tmdb.js';
import { mapRtGenres } from '../../web/lib/genres.js';
import { normalizeTitle } from '../../web/lib/text.js';

// ---------- TMDB ----------
const TMDB = 'https://api.themoviedb.org/3';

function tmdbUrl(path, params, key) {
  const u = new URL(TMDB + path);
  u.searchParams.set('api_key', key);
  for (const [k, v] of Object.entries(params ?? {})) u.searchParams.set(k, v);
  return u.toString();
}

// US theatrical and limited releases with a US release date in [from, to].
// Asks one month at a time to stay under TMDB's 500-page limit.
// Returns the most popular US theatrical releases in each month from `from` to `to`.
// `perMonth` caps how many per month (TMDB pages hold 20 each). Less popular films that
// people do see are still found by the site's live TMDB lookup, just without scores.
export async function discoverUsReleases(key, from, to, { perMonth = 80, log = console.log } = {}) {
  const ids = new Set();
  let monthStart = from;
  while (monthStart <= to) {
    const d = new Date(monthStart + 'T00:00:00Z');
    const monthEnd = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).toISOString().slice(0, 10);
    const end = monthEnd < to ? monthEnd : to;
    const maxPages = Math.ceil(perMonth / 20);
    for (let page = 1; page <= maxPages; page++) {
      const data = await fetchJson(tmdbUrl('/discover/movie', {
        region: 'US',
        with_release_type: '2|3',
        'release_date.gte': monthStart,
        'release_date.lte': end,
        include_adult: 'false',
        sort_by: 'popularity.desc',
        page,
      }, key));
      const before = (page - 1) * 20;
      for (const [i, m] of (data.results ?? []).entries()) if (before + i < perMonth) ids.add(m.id);
      if (page >= (data.total_pages ?? 1)) break;
    }
    log(`  ${monthStart.slice(0, 7)}: ${ids.size} films so far`);
    monthStart = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1)).toISOString().slice(0, 10);
  }
  return [...ids];
}

export function tmdbDetails(key, id) {
  return fetchJson(tmdbUrl(`/movie/${id}`, { append_to_response: TMDB_APPEND }, key));
}

export async function tmdbSearch(key, title, year) {
  const data = await fetchJson(tmdbUrl('/search/movie', { query: title, include_adult: 'false', region: 'US', ...(year ? { year } : {}) }, key));
  return data.results ?? [];
}

// ---------- Wikidata (US distributors) ----------
const WIKIDATA_SPARQL = 'https://query.wikidata.org/sparql';

// Returns Map(tmdbId → [distributor names]). Keeps distributors with no country
// qualifier or with the United States (Q30) as country/jurisdiction.
export async function wikidataDistributors(tmdbIds) {
  const out = new Map();
  for (let i = 0; i < tmdbIds.length; i += 150) {
    const batch = tmdbIds.slice(i, i + 150);
    const query = `
SELECT ?tmdb ?distLabel ?country ?jur WHERE {
  VALUES ?tmdb { ${batch.map((id) => `"${id}"`).join(' ')} }
  ?film wdt:P4947 ?tmdb .
  ?film p:P750 ?st . ?st ps:P750 ?dist .
  OPTIONAL { ?st pq:P17 ?country }
  OPTIONAL { ?st pq:P1001 ?jur }
  SERVICE wikibase:label { bd:serviceParam wikibase:language "en". }
}`;
    const url = `${WIKIDATA_SPARQL}?format=json&query=${encodeURIComponent(query)}`;
    const data = await fetchJson(url, { minGapMs: 1000, headers: { Accept: 'application/sparql-results+json' } });
    for (const id of batch) if (!out.has(String(id))) out.set(String(id), []);
    for (const b of data.results.bindings) {
      const place = b.country?.value ?? b.jur?.value;
      if (place && !place.endsWith('/Q30')) continue;
      const list = out.get(b.tmdb.value);
      const name = b.distLabel?.value;
      if (name && !list.includes(name)) list.push(name);
    }
  }
  return out;
}

// ---------- OMDb (Tomatometer) ----------
export async function omdbTomatometer(key, imdbId) {
  const data = await fetchJson(`https://www.omdbapi.com/?i=${encodeURIComponent(imdbId)}&apikey=${key}`, { minGapMs: 100 });
  const rt = (data.Ratings ?? []).find((r) => r.Source === 'Rotten Tomatoes');
  return rt ? Number.parseInt(rt.Value, 10) : null;
}

// ---------- Rotten Tomatoes (audience score + genres) ----------
// Best effort. Rotten Tomatoes has no public API, and its pages change. If this stops
// working, the build keeps going with OMDb's Tomatometer (if any) and TMDB genres.
function rtSlug(title) {
  return normalizeTitle(title).replace(/ /g, '_');
}

export async function rottenTomatoes(title, year) {
  const slug = rtSlug(title);
  const paths = [`${slug}_${year}`, slug];
  // Some pages drop a leading "The" ("/m/sound_of_music").
  if (slug.startsWith('the_')) paths.push(`${slug.slice(4)}_${year}`, slug.slice(4));
  let fallback = null;
  for (const path of paths) {
    const res = await fetchWithRetry(`https://www.rottentomatoes.com/m/${path}`, { minGapMs: 1500, retries: 1 });
    if (!res.ok) continue;
    const html = await res.text();
    const parsed = parseRtPage(html);
    if (!parsed) continue;
    // Make sure it's the right film: same title, release year within one year.
    // Pages for films that share a title add the year to the name: "Sinners (2025)".
    const pageName = parsed.name?.replace(/\s*\(\d{4}\)\s*$/, '');
    if (pageName && normalizeTitle(pageName) !== normalizeTitle(title)) continue;
    if (parsed.year && Math.abs(parsed.year - year) > 1) continue;
    // A page with no year and no scores is often a different film with the same title
    // ("/m/sinners"); keep looking, and use it only if nothing better turns up.
    if (!parsed.year && parsed.tomatometer == null && parsed.audienceScore == null) { fallback ??= parsed; continue; }
    return parsed;
  }
  return fallback;
}

export function parseRtPage(html) {
  const ld = [...html.matchAll(/<script[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)]
    .map((m) => { try { return JSON.parse(m[1]); } catch { return null; } })
    .find((j) => j && (j['@type'] === 'Movie' || j['@type']?.includes?.('Movie')));
  // Dec 2026 pages: "audienceScore":{..."scorePercent":"92%"...} (the Popcornmeter). Older pages used "score".
  const audience =
    html.match(/"audienceScore"\s*:\s*\{[^}]*?"scorePercent"\s*:\s*"(\d{1,3})%"/)?.[1] ??
    html.match(/"audienceScore"\s*:\s*\{[^}]*?"score"\s*:\s*"?(\d{1,3})"?/)?.[1] ??
    html.match(/audiencescore="(\d{1,3})"/i)?.[1] ??
    null;
  // Tomatometer: the page's own rating block (named "Tomatometer"), then the scorecard data.
  const rating = ld?.aggregateRating;
  const critics =
    (rating && /tomatometer/i.test(rating.name ?? '') && rating.ratingValue != null ? String(rating.ratingValue) : null) ??
    html.match(/"criticsScore"\s*:\s*\{[^}]*?"scorePercent"\s*:\s*"(\d{1,3})%"/)?.[1] ??
    html.match(/"criticsScore"\s*:\s*\{[^}]*?"score"\s*:\s*"?(\d{1,3})"?/)?.[1] ??
    html.match(/tomatometerscore="(\d{1,3})"/i)?.[1] ??
    null;
  const genres = ld?.genre ? [].concat(ld.genre) : [];
  if (!ld && audience == null && critics == null) return null;
  const pct = (v) => (v != null && /^\d{1,3}$/.test(String(v)) && Number(v) <= 100 ? Number(v) : null);
  return {
    name: ld?.name ?? null,
    year: ld?.dateCreated ? Number(String(ld.dateCreated).slice(0, 4)) : null,
    tomatometer: pct(critics),
    audienceScore: pct(audience),
    genres: mapRtGenres(genres),
    rawGenres: genres,
  };
}
