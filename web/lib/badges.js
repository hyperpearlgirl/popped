// Badges shown on the last card, alongside the moviegoer type. Each badge is earned or not;
// every badge earned is shown. Labels are the owner's wording.

import { THRESHOLDS as T, BURBANK_THEATERS, KIPS_BAY_THEATER, ODYSSEY, IMAX_70MM_THEATERS } from './config.js';
import { theaterKey, findTheater } from './geo.js';
import { normalizeTitle } from './text.js';
import { weekCounts } from './stats.js';

const HOME_STATES = ['CA', 'NY'];

export function isOdyssey(film) {
  if (!film) return false;
  if (film.id != null && Number(film.id) === ODYSSEY.tmdbId) return true;
  return normalizeTitle(film.title) === normalizeTitle(ODYSSEY.title) && (film.releaseDate ?? '').slice(0, 4) === ODYSSEY.releaseDate.slice(0, 4);
}

// Was this Odyssey viewing in IMAX 70mm? The review-screen box wins; otherwise yes if the
// ticket says IMAX 70mm or the theater is one of the AMC IMAX 70mm theaters.
export function odysseyIn70mm(viewing, theaterIndex, edit = {}) {
  if (edit.imax70 !== undefined) return !!edit.imax70;
  if (viewing.tags?.formats?.includes('IMAX 70mm')) return true;
  const name = (theaterIndex && findTheater(theaterIndex, viewing.theater)?.name) ?? viewing.theater;
  return IMAX_70MM_THEATERS.some((t) => theaterKey(t) === theaterKey(name));
}

export const BADGES = [
  {
    id: 'burbank',
    label: 'Burbank Trinity',
    // All three Burbank AMCs, and 5+ viewings across them.
    earned({ entries }) {
      const keys = BURBANK_THEATERS.map(theaterKey);
      const at = entries.filter((e) => keys.includes(theaterKey(e.theater)));
      return new Set(at.map((e) => theaterKey(e.theater))).size === keys.length && at.length >= T.burbankViewings;
    },
  },
  {
    id: 'odyssey',
    label: 'As Nolan Truly Intended',
    // Saw The Odyssey in true IMAX 70mm (owner, Dec 9).
    earned({ entries, theaterIndex }) {
      return entries.some((e) => isOdyssey(e.film) && odysseyIn70mm(e.viewing, theaterIndex, { imax70: e.imax70 }));
    },
  },
  {
    id: 'four-in-a-week',
    label: 'Saw 4+ films in one week',
    // Any A-List week (Friday–Thursday), even once. Not limited to A-List members.
    earned({ entries }) {
      return [...weekCounts(entries).values()].some((n) => n >= 4);
    },
  },
  {
    id: 'out-of-state',
    // DRAFT label. The owner's rule: saw a movie in any state other than California or New York.
    label: 'Saw a movie outside CA and NY',
    // Needs the theater's state from theaters.json; theaters it can't place don't count.
    earned({ entries, theaterIndex }) {
      if (!theaterIndex) return false;
      return entries.some((e) => {
        const state = findTheater(theaterIndex, e.theater)?.state;
        return state && !HOME_STATES.includes(state);
      });
    },
  },
  {
    id: 'ringleader',
    label: 'The Ringleader',
    // Qualified for The Ringleader type but another type won (owner, Dec 9).
    earned({ type, allTypes }) {
      return !!allTypes?.find((t) => t.name === 'The Ringleader')?.qualifies && type?.name !== 'The Ringleader';
    },
  },
  {
    id: 'kips-bay',
    label: 'Went to the Kips Bay AMC before it closed',
    earned({ entries }) {
      return entries.some((e) => theaterKey(e.theater) === theaterKey(KIPS_BAY_THEATER));
    },
  },
];

export function earnedBadges(ctx) {
  return BADGES.filter((b) => b.earned(ctx)).map(({ id, label }) => ({ id, label }));
}
