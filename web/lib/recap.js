// Puts the pieces together: viewings + user edits + matches → data for all eight cards.

import { RECAP_YEAR, MIN_MOVIES_FOR_BEST_RESULTS } from './config.js';
import { recapPeriod } from './dates.js';
import { buildEntries, myOrderName } from './tickets.js';
import { overview, monthsAndDays, makingTheMost, theaterStats, faves, genreStats, specialShowings, averageScores } from './stats.js';
import { pickType } from './types.js';
import { earnedBadges } from './badges.js';

export function buildRecap({ viewings, edits = {}, matches = {}, settings = {}, theaterIndex = new Map(), today }) {
  const period = recapPeriod(settings.recapYear ?? RECAP_YEAR, settings.period);
  const entries = buildEntries(viewings, { edits, matches, period });
  const aList = !!settings.aList;
  const theaters = theaterStats(entries, theaterIndex);
  // The Giftcard type looks at every ticket, not just the recap period, so Werwulf
  // (Dec 25) still counts for people who picked December through November.
  const allEntries = buildEntries(viewings, { edits, matches });
  const { type, all } = pickType({ entries, allEntries, aList, theaters, today, orderName: myOrderName(viewings, settings) });
  return {
    period,
    year: settings.recapYear ?? RECAP_YEAR,
    name: String(settings.name ?? '').trim(),
    lowCount: entries.length < MIN_MOVIES_FOR_BEST_RESULTS,
    cards: {
      overview: overview(entries),
      monthsAndDays: monthsAndDays(entries, period, today),
      makingTheMost: makingTheMost(entries, { aList }),
      theaters,
      faves: { ...faves(entries), scores: averageScores(entries) },
      genres: genreStats(entries),
      special: specialShowings(entries),
      yourType: { type, allTypes: all, badges: earnedBadges({ entries, theaterIndex, type, allTypes: all }) },
    },
    entries,
  };
}
