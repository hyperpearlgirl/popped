// Matches viewings to films in the data file and to the Screen Unseen list.

import { normalizeTitle } from './text.js';
import { daysBetween } from './dates.js';

// How long before a film's US release a ticket can be (early access, Screen Unseen).
const MAX_DAYS_EARLY = 90;

export function buildFilmIndex(films) {
  const byId = new Map();
  const byTitle = new Map();
  const add = (key, film) => {
    if (!key) return;
    if (!byTitle.has(key)) byTitle.set(key, []);
    if (!byTitle.get(key).includes(film)) byTitle.get(key).push(film);
  };
  for (const f of films) {
    byId.set(String(f.id), f);
    for (const t of [f.title, f.originalTitle, ...(f.aliases ?? [])]) {
      const k = normalizeTitle(t);
      add(k, f);
      add(k.replace(/^the /, ''), f);
    }
  }
  return { byId, byTitle, films };
}

// Pick the candidate whose release date fits the ticket date best: released before
// the ticket (or up to 90 days after, for early screenings), most recent first.
function bestByDate(candidates, date) {
  const fits = candidates.filter((f) => f.releaseDate && daysBetween(date, f.releaseDate) <= MAX_DAYS_EARLY);
  fits.sort((a, b) => b.releaseDate.localeCompare(a.releaseDate));
  return fits[0] ?? null;
}

function bigrams(s) {
  const out = new Map();
  for (let i = 0; i < s.length - 1; i++) {
    const g = s.slice(i, i + 2);
    out.set(g, (out.get(g) ?? 0) + 1);
  }
  return out;
}

export function similarity(a, b) {
  if (a === b) return 1;
  if (a.length < 2 || b.length < 2) return 0;
  const A = bigrams(a);
  const B = bigrams(b);
  let shared = 0;
  for (const [g, n] of A) shared += Math.min(n, B.get(g) ?? 0);
  return (2 * shared) / (a.length - 1 + b.length - 1);
}

export function findFilmByTitle(index, title, date) {
  const key = normalizeTitle(title);
  if (!key) return null;
  const exact = index.byTitle.get(key) ?? index.byTitle.get(key.replace(/^the /, ''));
  if (exact?.length) {
    const hit = bestByDate(exact, date);
    if (hit) return hit;
  }
  // Ticket titles are sometimes shortened ("Mission: Impossible – The Final..."), carry a
  // franchise name TMDB leaves off ("Star Wars: The Mandalorian and Grogu" vs "The Mandalorian
  // and Grogu"), or OCR drops a letter. Try a prefix or suffix match, then a close spelling match.
  const near = [];
  for (const [k, films] of index.byTitle) {
    const fits = k.startsWith(key) || key.startsWith(k) || key.endsWith(' ' + k);
    if (k.length >= 6 && fits && Math.min(k.length, key.length) >= 0.6 * Math.max(k.length, key.length)) near.push(...films);
    else if (similarity(k, key) >= 0.88) near.push(...films);
  }
  return bestByDate([...new Set(near)], date);
}

// screenUnseen: entries from web/data/screen-unseen.json.
export function findUnseen(screenUnseen, date, type) {
  return screenUnseen.find((e) => e.date === date && e.type === type) ?? null;
}

// Returns { status, films, unseenEntry }
// status: 'matched' | 'not found' | 'unseen unknown'
export function matchViewing(viewing, index, screenUnseen = []) {
  if (viewing.unseen) {
    const entry = findUnseen(screenUnseen, viewing.date, viewing.unseen);
    if (!entry || !entry.title) return { status: 'unseen unknown', films: [null], unseenEntry: entry };
    const film = (entry.tmdbId && index.byId.get(String(entry.tmdbId))) || findFilmByTitle(index, entry.title, viewing.date);
    return { status: film ? 'matched' : 'not found', films: [film ?? null], unseenEntry: entry, lookupTitle: entry.title };
  }
  const films = viewing.parts.map((p) => findFilmByTitle(index, p, viewing.date));
  return { status: films.every(Boolean) ? 'matched' : 'not found', films };
}
