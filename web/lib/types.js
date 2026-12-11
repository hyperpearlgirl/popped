// Moviegoer types. Each type's score is (the user's number ÷ its threshold); a type
// qualifies at a score of 1 or more (or above 1 where the rule says "over").
// The highest score wins; ties go to the type listed first. A Simple Film Enjoyer (was Ya Basic) is the fallback.
// Names are the owner's copy (renamed Dec 10) and can change; code and picture files use the fixed `id`.

import { THRESHOLDS as T, PASSPORT } from './config.js';
import { openingWindow, daysBetween, monthOf } from './dates.js';
import { theaterKey } from './geo.js';
import { normalizeTitle } from './text.js';
import { filmsSeen, weekCounts } from './stats.js';

const pct = (x) => `${Math.round(x * 100)}%`;
const plural = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`;
const share = (part, whole) => (whole ? part / whole : 0);

// A film counts as "early or opening weekend" if any viewing was before release
// (early access, Screen Unseen) or during the opening window.
function seenEarly(f) {
  const rd = f.film.releaseDate;
  if (!rd) return false;
  const { start, end } = openingWindow(rd);
  return f.entries.some((e) => {
    if (e.date >= start && e.date <= end) return true;
    return e.date < start && daysBetween(e.date, rd) <= 90;
  });
}

function passportFilm(films, cfg) {
  const key = normalizeTitle(cfg.title);
  const year = cfg.releaseDate.slice(0, 4);
  return films.find((f) => normalizeTitle(f.film.title) === key && (f.film.releaseDate ?? '').slice(0, 4) === year);
}

export const TYPES = [
  {
    id: 'a-list-legend',
    name: 'An A-List Legend',
    compute({ entries, aList }) {
      if (!aList) return null;
      const n = [...weekCounts(entries).values()].filter((c) => c >= T.aListWeekMovies).length;
      return { score: n / T.aListLegendWeeks, text: `You saw 4+ movies in ${n} different weeks. We salute you.` };
    },
  },
  {
    id: 'first-in-line',
    name: 'First in Line Fan',
    compute({ films }) {
      const dated = films.filter((f) => f.film.releaseDate);
      const early = dated.filter(seenEarly).length;
      const p = share(early, dated.length);
      return { score: p / T.firstInLinePct, text: `You saw ${plural(early, 'movie')} early or on opening weekend.` };
    },
  },
  {
    id: 'a24-cult-member',
    name: 'A24 Cult Member',
    compute({ entries }) {
      const n = entries.filter((e) => e.film?.brands?.includes('A24')).length;
      return { score: n / T.a24Viewings, text: `You saw ${plural(n, 'A24 screening')} this year.` };
    },
  },
  {
    id: 'its-better-with-friends',
    name: 'Better with Company',
    compute({ entries }) {
      const p = share(entries.filter((e) => e.withCompany).length, entries.length);
      return { score: p / T.withCompanyPct, text: `You saw ${pct(p)} of your movies as part of an entourage (or bought extra tickets).` };
    },
  },
  {
    id: 'the-ringleader',
    name: 'The Ringleader',
    compute({ entries, orderName }) {
      // Entourage orders in the recap period, one per showing; a double feature is one order.
      const orders = [...new Map(entries.filter((e) => e.viewing.entourage && e.viewing.orderedBy).map((e) => [e.viewing.key, e.viewing])).values()];
      if (!orderName) return { score: 0 };
      const counts = new Map();
      for (const v of orders) counts.set(v.orderedBy, (counts.get(v.orderedBy) ?? 0) + 1);
      const mine = counts.get(orderName) ?? 0;
      const topOther = Math.max(0, ...[...counts].filter(([n]) => n !== orderName).map(([, c]) => c));
      // 3x as many orders as whoever placed the next most. With nobody else, 3+ orders.
      const score = mine / (T.ringleaderTimes * Math.max(topOther, 1));
      // DRAFT text
      const text = topOther
        ? `You placed ${plural(mine, 'Entourage order')}, ${Math.floor((mine / topOther) * 10) / 10}x as many as anyone else.`
        : `You placed all ${plural(mine, 'Entourage order')}.`;
      return { score, text };
    },
  },
  {
    id: 'i-like-what-i-like',
    name: 'I Like What I Like, Man',
    compute({ films }) {
      const n = films.filter((f) => f.count >= T.repeatTimes).length;
      return { score: n / T.repeatFilms, text: `You saw ${plural(n, 'movie')} 3 or more times.` };
    },
  },
  {
    id: 'the-gambler',
    name: 'The Gambler',
    compute({ entries }) {
      const screen = entries.filter((e) => e.unseen === 'screen').length;
      const scream = entries.filter((e) => e.unseen === 'scream').length;
      const n = screen + scream;
      const label = screen && scream ? 'Screen and Scream Unseen' : scream ? 'Scream Unseen' : 'Screen Unseen';
      return { score: n / T.unseens, text: `You saw ${n} ${label} ${n === 1 ? 'movie' : 'movies'}.` };
    },
  },
  {
    id: 'better-than-the-book',
    name: 'Better than the Book',
    compute({ films }) {
      const n = films.filter((f) => f.film.basedOnBook).length;
      return { score: n / T.bookFilms, text: `You saw ${plural(n, 'movie')} based on books.` };
    },
  },
  {
    id: 'donde-esta-la-biblioteca',
    name: '¿Dónde está la biblioteca?',
    compute({ films }) {
      const n = films.filter((f) =>
        f.entries.some((e) => e.tags?.subtitled || (f.film.language && f.film.language !== 'en' && !e.tags?.dubbed)),
      ).length;
      return { score: n / T.subtitledFilms, text: `You saw ${plural(n, 'movie')} with subtitles.` };
    },
  },
  {
    id: 'no-plebeians-thanks',
    name: 'Free From the Riffraff',
    compute({ entries }) {
      const n = new Set(entries.filter((e) => e.specialType === 'Private rental').map((e) => e.viewing.key)).size;
      return { score: n / T.privateRentals, text: `You rented out an entire theater ${n === 1 ? 'once' : `${n} times`}.` };
    },
  },
  {
    id: 'theres-no-place-like-home',
    name: 'No Place Like Home',
    compute({ entries, theaters }) {
      const home = theaters?.home;
      if (!home) return { score: 0 };
      const n = entries.filter((e) => theaterKey(e.theater) === theaterKey(home.name)).length;
      const p = share(n, entries.length);
      return { score: p / T.homeTheaterPct, text: `You saw ${pct(p)} of your movies at ${home.name}.` };
    },
  },
  {
    id: 'hags',
    name: 'HAGS',
    strictlyOver: true,
    compute({ entries }) {
      const p = share(entries.filter((e) => [5, 6, 7, 8].includes(monthOf(e.date))).length, entries.length);
      return { score: p / T.summerPct, text: `${pct(p)} of your movies were in May, June, July, and August.` };
    },
  },
  {
    id: 'keeping-it-clean',
    name: 'Keeping it Clean',
    compute({ entries }) {
      const rated = entries.filter((e) => e.film?.certification && !['NR', 'Not Rated'].includes(e.film.certification));
      const p = share(rated.filter((e) => ['G', 'PG'].includes(e.film.certification)).length, rated.length);
      return { score: p / T.familyRatedPct, text: `${pct(p)} of your movies were rated G or PG.` };
    },
  },
  {
    id: 'accessibility-rocks',
    name: 'Accessibility Queen',
    compute({ entries }) {
      const n = new Set(entries.filter((e) => e.tags?.openCaption || e.tags?.sensory).map((e) => e.viewing.key)).size;
      return { score: n / T.accessibilityViewings, text: `You saw ${n} sensory-friendly or open caption screenings.` };
    },
  },
  {
    id: 'i-want-that-giftcard',
    name: 'Focused on that Credit',
    compute({ entries, allEntries, today }) {
      // Uses every ticket, not just the recap period (see recap.js).
      // Screen Unseen viewings didn't count toward the Passport.
      const films = filmsSeen((allEntries ?? entries).filter((e) => !e.unseen));
      if (!PASSPORT.required.every((cfg) => passportFilm(films, cfg))) return { score: 0 };
      const sawBonus = !!passportFilm(films, PASSPORT.bonus);
      if (sawBonus) {
        return {
          score: 4 / T.passportFilms,
          text: 'Get that Nosferatu blanket! You earned that $100 to the Focus Features store. After all, you survived The Uprising.',
        };
      }
      const stillPlaying = today <= PASSPORT.bonusLastDayInTheaters;
      return {
        score: 3 / T.passportFilms,
        text: stillPlaying
          ? "You've earned $50 to spend at the Focus Features shop. Get that extra $50 by seeing Robert Eggers' lighthearted Christmas film, Werwulf."
          : "You've earned $50 to spend at the Focus Features shop. So close. Werwulf got away.",
      };
    },
  },
];

// File-name form of a type's name: "¿Dónde está la biblioteca?" → "donde-esta-la-biblioteca".
export function typeSlug(name) {
  return String(name).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/['’]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

export const FALLBACK = {
  id: 'ya-basic',
  name: 'A Simple Film Enjoyer',
  text: 'You come to AMC theaters to laugh, to cry. Somehow, heartbreak feels good in a place like this.',
};

// ctx: { entries, aList, theaters (from theaterStats), today }
export function scoreTypes(ctx) {
  const films = filmsSeen(ctx.entries);
  const full = { ...ctx, films };
  return TYPES.map((t, order) => {
    const r = t.compute(full) ?? { score: 0 };
    const score = Number.isFinite(r.score) ? r.score : 0;
    const qualifies = t.strictlyOver ? score > 1 : score >= 1;
    return { id: t.id, name: t.name, order, score, qualifies, text: r.text ?? '' };
  });
}

export function pickType(ctx) {
  const scored = scoreTypes(ctx);
  let contenders = scored.filter((s) => s.qualifies);
  // The Ringleader beats Better with Company (was It's Better with Friends) when both qualify (owner, Dec 9):
  // it takes Friends' place, with whichever score is higher.
  const ring = contenders.find((s) => s.id === 'the-ringleader');
  const friends = contenders.find((s) => s.id === 'its-better-with-friends');
  if (ring && friends) {
    contenders = contenders.filter((s) => s !== friends && s !== ring).concat({ ...ring, score: Math.max(ring.score, friends.score), order: friends.order });
  }
  const winners = contenders.sort((a, b) => b.score - a.score || a.order - b.order);
  return { type: winners[0] ?? { ...FALLBACK, fallback: true }, all: scored };
}
