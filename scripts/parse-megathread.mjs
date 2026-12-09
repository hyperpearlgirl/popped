// Reads megathread text (from the MEGATHREAD_TEXT environment variable, a file path
// argument, or standard input) and merges new Screen Unseen entries into
// data/screen-unseen.csv. Prints a summary for the pull request.

import { readFile } from 'node:fs/promises';
import { readText, writeText, writeJson } from './lib/files.mjs';
import { readUnseenCsv, writeUnseenCsv, parseMegathread, mergeUnseen, unseenJson } from './lib/screen-unseen.mjs';
import { RECAP_YEAR } from '../web/lib/config.js';

async function input() {
  if (process.env.MEGATHREAD_TEXT) return process.env.MEGATHREAD_TEXT;
  if (process.argv[2]) return readFile(process.argv[2], 'utf8');
  let s = '';
  for await (const chunk of process.stdin) s += chunk;
  return s;
}

const text = await input();
const incoming = parseMegathread(text, { defaultYear: RECAP_YEAR });
if (!incoming.length) {
  console.log('No Screen Unseen entries found in that text.');
  process.exit(1);
}
const existing = readUnseenCsv(await readText('data/screen-unseen.csv'));
const { rows, changes } = mergeUnseen(existing, incoming);
await writeText('data/screen-unseen.csv', writeUnseenCsv(rows));
await writeJson('web/data/screen-unseen.json', unseenJson(rows));

const summary = changes.length ? changes.map((c) => `- ${c}`).join('\n') : 'No changes.';
console.log(`Read ${incoming.length} entries.\n${summary}`);
if (process.env.GITHUB_OUTPUT) {
  const { appendFile } = await import('node:fs/promises');
  await appendFile(process.env.GITHUB_OUTPUT, `changed=${changes.length > 0}\nsummary<<EOF\n${summary}\nEOF\n`);
}
