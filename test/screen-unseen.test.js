import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readUnseenCsv, unseenJson } from '../scripts/lib/screen-unseen.mjs';

test('Screen Unseen CSV becomes the site list; unrevealed titles stay hidden', () => {
  const csv = [
    'number,date,type,title,rating,distributor,runtime_reported_min,runtime_actual_min,status,tmdb_id,notes',
    '108,2026-12-14,screen,Secret Film,R,,,,unrevealed,,',
    '107,2026-12-07,screen,Ink,R,Netflix,118,,confirmed,55,',
  ].join('\n');
  const json = unseenJson(readUnseenCsv(csv));
  assert.equal(json[0].number, 107);
  assert.equal(json[0].tmdbId, 55);
  assert.equal(json[0].runtime, 118);
  assert.equal(json[1].title, '');
});
