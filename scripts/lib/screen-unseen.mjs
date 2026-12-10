// Screen Unseen list: the CSV in data/ (edited by hand) and the JSON the site downloads.

import { parseCsv, toCsv } from '../../web/lib/text.js';

export const CSV_COLUMNS = ['number', 'date', 'type', 'title', 'rating', 'distributor', 'runtime_reported_min', 'runtime_actual_min', 'status', 'tmdb_id', 'notes'];

export const readUnseenCsv = (text) => parseCsv(text);
export const writeUnseenCsv = (rows) => toCsv(sortRows(rows), CSV_COLUMNS);

function sortRows(rows) {
  return [...rows].sort((a, b) => a.date.localeCompare(b.date) || a.type.localeCompare(b.type) || Number(a.number) - Number(b.number));
}

// What the site downloads.
export function unseenJson(rows) {
  return sortRows(rows).map((r) => ({
    number: Number(r.number) || null,
    date: r.date,
    type: r.type,
    title: r.status === 'unrevealed' ? '' : r.title,
    rating: r.rating || null,
    runtime: Number(r.runtime_actual_min || r.runtime_reported_min) || null,
    tmdbId: r.tmdb_id ? Number(r.tmdb_id) : null,
  }));
}
