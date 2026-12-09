// Reads new missing-movie reports from the Google Apps Script, looks each one up on
// TMDB, and updates the override files. The GitHub Action then opens a pull request
// with the summary written to reports-pr-body.md.
//
// Env: REPORTS_URL, REPORTS_TOKEN, TMDB_API_KEY

import { readJson, writeJson, writeText } from './lib/files.mjs';
import { fetchJson } from './lib/http.mjs';
import { tmdbSearch } from './lib/sources.mjs';
import { normalizeTitle } from '../web/lib/text.js';
import { daysBetween } from '../web/lib/dates.js';
import { parseTicketTitle } from '../web/lib/titles.js';
import { theaterKey } from '../web/lib/geo.js';

const { REPORTS_URL, REPORTS_TOKEN, TMDB_API_KEY } = process.env;
if (!REPORTS_URL || !REPORTS_TOKEN || !TMDB_API_KEY) {
  console.log('REPORTS_URL, REPORTS_TOKEN, or TMDB_API_KEY is not set. Nothing to do.');
  process.exit(0);
}

const state = await readJson('data/reports-state.json', { lastId: 0 });
const url = `${REPORTS_URL}?action=list&since=${state.lastId}&token=${encodeURIComponent(REPORTS_TOKEN)}`;
const res = await fetchJson(url);
if (!res.ok) throw new Error(`Reports script said: ${res.error}`);
const rows = res.rows ?? [];
console.log(`${rows.length} new reports.`);
if (!rows.length) process.exit(0);

const manualFile = await readJson('data/overrides/manual-films.json', { films: {} });
const theatersFile = await readJson('data/theaters-manual.json', { theaters: [] });

const added = [];
const userEntered = [];
const unmatched = [];
const theaters = [];

for (const r of rows) {
  if (r.kind === 'theater') {
    const k = theaterKey(r.theater);
    if (!theatersFile.theaters.some((t) => theaterKey(t.name) === k)) {
      theatersFile.theaters.push({ name: r.theater, lat: null, lon: null, aliases: [], needsCheck: true });
      theaters.push(r.theater);
    }
    continue;
  }

  const { title } = parseTicketTitle(r.title);
  const year = Number(r.date.slice(0, 4));
  let best = null;
  try {
    const results = [];
    for (const y of [year, year - 1, undefined]) results.push(...(await tmdbSearch(TMDB_API_KEY, title, y)));
    const exact = results.filter((m) => normalizeTitle(m.title) === normalizeTitle(title) && m.release_date && daysBetween(r.date, m.release_date) <= 90);
    exact.sort((a, b) => b.release_date.localeCompare(a.release_date));
    best = exact[0] ?? null;
  } catch (err) {
    console.warn(`TMDB search failed for "${title}": ${err.message}`);
  }

  if (r.kind === 'user-entered') {
    const key = best ? String(best.id) : `manual-${normalizeTitle(title).replace(/ /g, '-')}-${year}`;
    const existing = manualFile.films[key] ?? {};
    manualFile.films[key] = {
      ...existing,
      ...(best ? {} : { title }),
      ...(r.details ?? {}),
      needsCheck: true,
      note: 'user-entered, needs verification',
      aliases: [...new Set([...(existing.aliases ?? []), title])],
    };
    userEntered.push({ title, date: r.date, key, tmdb: best });
    continue;
  }

  if (best) {
    const key = String(best.id);
    const existing = manualFile.films[key] ?? {};
    const aliases = new Set(existing.aliases ?? []);
    if (normalizeTitle(best.title) !== normalizeTitle(title)) aliases.add(title);
    manualFile.films[key] = { ...existing, needsCheck: existing.needsCheck ?? true, ...(aliases.size ? { aliases: [...aliases] } : {}) };
    added.push({ title, date: r.date, tmdb: best });
  } else {
    unmatched.push({ title, date: r.date, theater: r.theater });
  }
}

state.lastId = Math.max(state.lastId, ...rows.map((r) => r.id));
await writeJson('data/overrides/manual-films.json', manualFile);
await writeJson('data/theaters-manual.json', theatersFile);
await writeJson('data/reports-state.json', state);

const link = (m) => `[${m.title} (${(m.release_date ?? '').slice(0, 4)})](https://www.themoviedb.org/movie/${m.id})`;
const body = [
  `Reports ${rows[0].id}–${state.lastId}. Merge after checking. Then remove \`needsCheck\` from entries you've confirmed.`,
  added.length ? `\n### Added to the data file (${added.length})\n${added.map((a) => `- "${a.title}" seen ${a.date} → ${link(a.tmdb)}`).join('\n')}` : '',
  userEntered.length ? `\n### User-entered, needs verification (${userEntered.length})\n${userEntered.map((u) => `- "${u.title}" seen ${u.date} → ${u.tmdb ? link(u.tmdb) : `\`${u.key}\` (not on TMDB)`}`).join('\n')}` : '',
  unmatched.length ? `\n### Needs manual check (${unmatched.length})\nNo TMDB match. Add these to \`data/overrides/manual-films.json\` by hand if they're real.\n${unmatched.map((u) => `- "${u.title}" seen ${u.date} at ${u.theater || 'unknown theater'}`).join('\n')}` : '',
  theaters.length ? `\n### Theaters missing coordinates (${theaters.length})\nAdded to \`data/theaters-manual.json\` with no location. Fill in lat/lon.\n${theaters.map((t) => `- ${t}`).join('\n')}` : '',
].join('\n');
await writeText('reports-pr-body.md', body + '\n');
console.log(body);
