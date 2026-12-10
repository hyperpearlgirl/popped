import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readUnseenCsv, writeUnseenCsv, unseenJson } from '../scripts/lib/screen-unseen.mjs';

test('Screen Unseen CSV becomes the site list; unrevealed titles stay hidden', () => {
  const csv = writeUnseenCsv([
    { number: '108', date: '2026-12-14', type: 'screen', title: 'Secret Film', rating: 'R', status: 'unrevealed', tmdb_id: '' },
    { number: '107', date: '2026-12-07', type: 'screen', title: 'Ink', rating: 'R', runtime_reported_min: '118', status: 'confirmed', tmdb_id: '55' },
  ]);
  const json = unseenJson(readUnseenCsv(csv));
  assert.equal(json[0].number, 107);
  assert.equal(json[0].tmdbId, 55);
  assert.equal(json[0].runtime, 118);
  assert.equal(json[1].title, '');
});
