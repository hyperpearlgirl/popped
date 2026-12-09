// Converts a TMDB movie details response (with credits, release_dates, keywords
// and external_ids appended) into a Popped film record. Shared by the weekly data
// build and the browser's live lookups.

import { mapTmdbGenres } from './genres.js';
import { matchBrands } from './brands.js';

export const TMDB_APPEND = 'credits,release_dates,keywords,external_ids';
const BOOK_KEYWORD_IDS = new Set([818]); // "based on novel or book"
const BOOK_KEYWORD_NAMES = ['based on novel or book', 'based on novel', 'based on book', 'based on short story', 'based on young adult novel'];

// US theatrical date: earliest type 3 (theatrical) release, else type 2 (limited), else the
// main release date.
export function usTheatricalDate(details) {
  const us = details.release_dates?.results?.find((r) => r.iso_3166_1 === 'US');
  const dates = us?.release_dates ?? [];
  const pick = (type) => dates.filter((d) => d.type === type).map((d) => d.release_date.slice(0, 10)).sort()[0];
  return pick(3) ?? pick(2) ?? (details.release_date || null);
}

export function usCertification(details) {
  const us = details.release_dates?.results?.find((r) => r.iso_3166_1 === 'US');
  const certs = (us?.release_dates ?? []).map((d) => d.certification).filter(Boolean);
  return certs[0] ?? null;
}

export function isBasedOnBook(details) {
  const kws = details.keywords?.keywords ?? details.keywords?.results ?? [];
  return kws.some((k) => BOOK_KEYWORD_IDS.has(k.id) || BOOK_KEYWORD_NAMES.includes(String(k.name).toLowerCase()));
}

export function tmdbToFilm(details, { brandList, distributors = [] } = {}) {
  const companies = (details.production_companies ?? []).map((c) => c.name);
  const cast = (details.credits?.cast ?? [])
    .slice()
    .sort((a, b) => (a.order ?? 99) - (b.order ?? 99))
    .slice(0, 10)
    .map((c) => c.name);
  const directors = (details.credits?.crew ?? []).filter((c) => c.job === 'Director').map((c) => c.name);
  return {
    id: details.id,
    title: details.title,
    originalTitle: details.original_title !== details.title ? details.original_title : undefined,
    releaseDate: usTheatricalDate(details),
    runtime: details.runtime || null,
    genres: mapTmdbGenres((details.genres ?? []).map((g) => g.name)),
    genreSource: 'tmdb',
    directors,
    cast,
    companies,
    distributors,
    brands: brandList ? matchBrands(brandList, companies, distributors) : [],
    language: details.original_language ?? null,
    certification: usCertification(details),
    basedOnBook: isBasedOnBook(details),
    imdbId: details.external_ids?.imdb_id ?? details.imdb_id ?? null,
    poster: details.poster_path ?? null,
    tomatometer: null,
    audienceScore: null,
  };
}
