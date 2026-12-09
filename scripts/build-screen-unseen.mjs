// Turns data/screen-unseen.csv into web/data/screen-unseen.json.
// With TMDB_API_KEY set, also fills in missing TMDB IDs (by title and date) and
// marks those rows "needs check" so the owner can confirm them in the pull request.

import { readText, writeText, writeJson } from './lib/files.mjs';
import { readUnseenCsv, writeUnseenCsv, unseenJson } from './lib/screen-unseen.mjs';
import { tmdbSearch } from './lib/sources.mjs';
import { normalizeTitle } from '../web/lib/text.js';
import { daysBetween } from '../web/lib/dates.js';

const KEY = process.env.TMDB_API_KEY;

const rows = readUnseenCsv(await readText('data/screen-unseen.csv'));

if (KEY) {
  let filled = 0;
  for (const r of rows) {
    if (r.tmdb_id || !r.title || r.status === 'unrevealed') continue;
    const year = Number(r.date.slice(0, 4));
    const results = [...(await tmdbSearch(KEY, r.title, year)), ...(await tmdbSearch(KEY, r.title, year + 1))];
    const best = results
      .filter((m) => normalizeTitle(m.title) === normalizeTitle(r.title) && m.release_date)
      .sort((a, b) => Math.abs(daysBetween(r.date, a.release_date)) - Math.abs(daysBetween(r.date, b.release_date)))[0];
    if (best) {
      r.tmdb_id = String(best.id);
      r.notes = [r.notes, 'TMDB ID found by title search; check it'].filter(Boolean).join('; ');
      if (r.status === 'revealed') r.status = 'needs check';
      filled++;
    }
  }
  console.log(`Filled ${filled} TMDB IDs.`);
  await writeText('data/screen-unseen.csv', writeUnseenCsv(rows));
}

await writeJson('web/data/screen-unseen.json', unseenJson(rows));
console.log(`Wrote ${rows.length} Screen Unseen entries.`);
