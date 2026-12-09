import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseMegathread, mergeUnseen, unseenJson } from '../scripts/lib/screen-unseen.mjs';

const POST = `
**Screen Unseen list**

99.A Talent For Murder -R - Bleecker Street - Oct 12 2026
1h50m
100.Crawlers - R -Roadside - Oct 12 2026
Scream Unseen
1h 32m
95.Shaun The Sheep: The Beast Of Mossy Bottom - PG - GKIDS - Sept 13 2026
66.Primate - R - Paramount - January 05 2026
Scream Unseen
107.Rated R - 1h58m - Dec 7 2026
108.Rated PG-13 - 2h 9m - Dec 14 2026
`;

test('parses megathread entries', () => {
  const e = parseMegathread(POST);
  assert.equal(e.length, 6);
  const [a, b, c, d, f, g] = e;
  assert.deepEqual([a.title, a.rating, a.distributor, a.date, a.type, a.runtime_reported_min], ['A Talent For Murder', 'R', 'Bleecker Street', '2026-10-12', 'screen', '110']);
  assert.deepEqual([b.title, b.distributor, b.type, b.runtime_reported_min], ['Crawlers', 'Roadside', 'scream', '92']);
  assert.deepEqual([c.title, c.rating, c.date], ['Shaun The Sheep: The Beast Of Mossy Bottom', 'PG', '2026-09-13']);
  assert.deepEqual([d.title, d.date, d.type], ['Primate', '2026-01-05', 'scream']);
  assert.deepEqual([f.status, f.rating, f.date, f.runtime_reported_min], ['unrevealed', 'R', '2026-12-07', '118']);
  assert.deepEqual([g.status, g.rating], ['unrevealed', 'PG-13']);
});

test('merge reveals, adds, and flags conflicts', () => {
  const existing = [
    { number: '107', date: '2026-12-07', type: 'screen', title: '', status: 'unrevealed', tmdb_id: '', notes: '' },
    { number: '99', date: '2026-10-12', type: 'screen', title: 'A Talent For Murder', status: 'revealed', tmdb_id: '55', notes: '' },
  ];
  const incoming = [
    { number: '107', date: '2026-12-07', type: 'screen', title: 'Ink', rating: 'R', status: 'revealed', tmdb_id: '' },
    { number: '99', date: '2026-10-12', type: 'screen', title: 'Something Else', status: 'revealed' },
    { number: '110', date: '2026-12-28', type: 'screen', title: '', status: 'unrevealed' },
  ];
  const { rows, changes } = mergeUnseen(existing, incoming);
  assert.equal(rows.find((r) => r.number === '107').title, 'Ink');
  assert.equal(rows.find((r) => r.number === '99').status, 'needs check');
  assert.equal(rows.length, 3);
  assert.equal(changes.length, 3);
  assert.equal(unseenJson(rows)[0].tmdbId, 55);
});
