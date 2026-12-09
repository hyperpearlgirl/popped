// Puts the pieces together: viewings + user edits + matches → data for all eight cards.

import { RECAP_YEAR, MIN_MOVIES_FOR_BEST_RESULTS } from './config.js';
import { recapPeriod } from './dates.js';
import { buildEntries } from './tickets.js';
import { overview, heatMap, makingTheMost, theaterStats, faves, genreStats, specialShowings, averageScores } from './stats.js';
import { pickType } from './types.js';

export function buildRecap({ viewings, edits = {}, matches = {}, settings = {}, theaterIndex = new Map(), today }) {
  const period = recapPeriod(settings.recapYear ?? RECAP_YEAR, !!settings.includePrevDecember);
  const entries = buildEntries(viewings, { edits, matches, period });
  const aList = !!settings.aList;
  const theaters = theaterStats(entries, theaterIndex);
  const { type, all } = pickType({ entries, aList, theaters, today });
  return {
    period,
    year: settings.recapYear ?? RECAP_YEAR,
    lowCount: entries.length < MIN_MOVIES_FOR_BEST_RESULTS,
    cards: {
      overview: overview(entries),
      heatMap: heatMap(entries, period),
      makingTheMost: makingTheMost(entries, { aList }),
      theaters,
      faves: faves(entries),
      genres: genreStats(entries),
      special: specialShowings(entries),
      yourType: { type, scores: averageScores(entries), allTypes: all },
    },
    entries,
  };
}
