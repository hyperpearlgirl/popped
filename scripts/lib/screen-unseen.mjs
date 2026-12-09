// Screen Unseen list: the CSV in data/, the JSON the site downloads, and the parser
// for the weekly r/AMCsAList megathread text.

import { parseCsv, toCsv } from '../../web/lib/text.js';
import { parseLooseDate } from '../../web/lib/dates.js';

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

const RATINGS = 'NC-17|PG-13|PG|G|R|NR|Not Rated|Unrated';
const runtimeRe = /\b(\d)\s*h(?:rs?|ours?)?\s*(\d{1,2})\s*m(?:in(?:s|utes)?)?\b/i;

function minutes(text) {
  const m = String(text).match(runtimeRe);
  return m ? String(Number(m[1]) * 60 + Number(m[2])) : '';
}

// Parses the running list in a megathread post. Handles: entries updated after the
// screening, two screenings on one date (Screen vs. Scream), "Sept"/"January 05" style
// dates, missing spaces around dashes, and unrevealed entries ("107.Rated R - 1h58m - Dec 7 2026").
// Matching is on the title–rating–distributor–date pattern; the numbers are only kept for reference.
export function parseMegathread(text, { defaultYear } = {}) {
  const lines = String(text).replace(/\r/g, '').split('\n');
  const entries = [];
  let cur = null;
  const guessYear = defaultYear ? () => defaultYear : undefined;

  for (const raw of lines) {
    const line = raw.replace(/[*_~`>]/g, '').replace(/\s+/g, ' ').trim();
    if (!line) continue;
    const start = line.match(/^#?\s*(\d{1,4})\s*[.)]\s*(.+)$/);
    const date = start ? parseLooseDate(start[2].split(/\s-\s|-(?=\s*[A-Z][a-z]{2,8}\.? ?\d)/).pop(), guessYear) ?? parseLooseDate(start[2], guessYear) : null;
    if (start && date) {
      cur = parseEntry(start[1], start[2], date);
      entries.push(cur);
      continue;
    }
    if (!cur) continue;
    // Lines under an entry: runtime, Scream Unseen tag.
    if (/scream\s*unseen/i.test(line)) cur.type = 'scream';
    if (!cur.runtime_reported_min) {
      const mins = minutes(line);
      if (mins) cur.runtime_reported_min = mins;
    }
  }
  return entries;
}

function parseEntry(number, body, date) {
  const entry = { number, date, type: 'screen', title: '', rating: '', distributor: '', runtime_reported_min: '', runtime_actual_min: '', status: 'revealed', tmdb_id: '', notes: '' };
  if (/scream\s*unseen/i.test(body)) entry.type = 'scream';
  // Remove the date from the end.
  const noDate = body.replace(/\s*-?\s*(?:(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.?\s*\d{1,2}(?:st|nd|rd|th)?,?\s*(?:20\d\d)?|\d{1,2}\/\d{1,2}(?:\/\d{2,4})?)\s*$/i, '').trim();
  const mins = minutes(noDate);
  if (mins) entry.runtime_reported_min = mins;

  const unrevealed = noDate.match(new RegExp(`^rated\\s*(${RATINGS})\\b`, 'i'));
  if (unrevealed) {
    entry.rating = unrevealed[1].toUpperCase();
    entry.status = 'unrevealed';
    return entry;
  }
  // "Title -R - Distributor" with flexible spaces around the dashes.
  const m = noDate.match(new RegExp(`^(.*?)\\s*-\\s*(${RATINGS})\\s*(?:-\\s*(.*?))?\\s*(?:-\\s*\\d\\s*h.*)?\\s*-?\\s*$`, 'i'));
  if (m) {
    entry.title = m[1].trim();
    entry.rating = m[2].toUpperCase();
    entry.distributor = (m[3] ?? '').replace(runtimeRe, '').replace(/\s*-\s*$/, '').trim();
  } else {
    entry.title = noDate.replace(runtimeRe, '').replace(/\s*-\s*$/, '').trim();
    entry.status = 'needs check';
    entry.notes = 'could not split title, rating, and distributor';
  }
  return entry;
}

// Merge new entries into existing rows by date + type. New info fills in or replaces
// an unrevealed entry; existing revealed entries are only changed if the title differs,
// in which case the row is marked for a check.
export function mergeUnseen(existing, incoming) {
  const rows = existing.map((r) => ({ ...r }));
  const changes = [];
  for (const n of incoming) {
    const i = rows.findIndex((r) => r.date === n.date && r.type === n.type);
    if (i === -1) {
      rows.push(n);
      changes.push(`added #${n.number} ${n.date} ${n.type}: ${n.title || '(unrevealed)'}`);
      continue;
    }
    const r = rows[i];
    if (n.status === 'unrevealed') continue;
    if (r.status === 'unrevealed' || !r.title) {
      rows[i] = { ...r, ...n, runtime_actual_min: r.runtime_actual_min || n.runtime_actual_min, tmdb_id: r.tmdb_id };
      changes.push(`revealed #${n.number} ${n.date} ${n.type}: ${n.title}`);
    } else if (r.title.toLowerCase() !== n.title.toLowerCase()) {
      rows[i] = { ...r, status: 'needs check', notes: [r.notes, `megathread now says "${n.title}"`].filter(Boolean).join('; ') };
      changes.push(`conflict #${n.number} ${n.date} ${n.type}: "${r.title}" vs "${n.title}"`);
    }
  }
  return { rows, changes };
}
