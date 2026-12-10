import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseAmcApp, parseAppDateTime, looksLikeAmcApp } from '../web/lib/parsers/amc-app.js';
import { mergeTickets } from '../web/lib/tickets.js';

// Made-up OCR output in the shape of the AMC app's ticket list (poster column cropped off).
// Words at x0 ≥ 680 sit where the chevron is on a 773-wide crop.
const W = 773;
const line = (text) => ({ text, words: text.split(' ').map((t, i, a) => ({ text: t, x0: i === a.length - 1 && /^[>5SN]$/.test(t) ? 690 : 20 + i * 90, x1: 0 })) });
const shot = (texts) => ({ width: W, lines: texts.map(line) });

const SHOT_1 = shot([
  'Jan 3, 2026 | 7:00pm', // card cut off at the top: no theater above, skipped
  'A-List Entourage Order',
  'Pat Example',
  'Past Year v',
  'The Long',
  'Weekend',
  'AMC Example Plaza 12 5',
  'Feb 14,2026 | 18:30pm', // "|" read as "1"
  'A-List Entourage Order',
  'Pat Example',
  'AMC Screen Unseen:',
  'August 10',
  'AMC Example Plaza 12 >',
  'Aug 10,2026 [7:00pm',
  'Two Copies',
  'Universal Cinema - an AMC Theatre,',
  'Mar 1, 2026 | 11:00am SCAN',
  'Two Copies',
  'AMC Example Plaza 12 N',
  'Mar 1, 2026 | 11:00am',
  'Cut Off At The Bottom',
  'AMC Example Plaza 12',
]);

const SHOT_2 = shot([
  'Sam Sample', // a leftover name above the first title
  'Two Copies',
  'AMC Example Plaza 12 N',
  'Mar 1, 2026 | 11:00am',
  'A-List Entourage Order',
  'Sam Sample',
]);

test('app date lines, including common misreads', () => {
  assert.deepEqual(parseAppDateTime('Nov 18,2026 | 6:50pm'), { date: '2026-11-18', time: '18:50' });
  assert.deepEqual(parseAppDateTime('Apr 12,2026 [12:30pm'), { date: '2026-04-12', time: '12:30' });
  assert.deepEqual(parseAppDateTime('Feb 14,2026 | 18:30pm'), { date: '2026-02-14', time: '20:30' });
  assert.deepEqual(parseAppDateTime('Dec 9, 2025 | 12:05am'), { date: '2025-12-09', time: '00:05' });
  assert.equal(parseAppDateTime('Wuthering Heights'), null);
});

test('reads titles, theaters, dates and Entourage orders from the app list', () => {
  assert.ok(looksLikeAmcApp(SHOT_1.lines));
  const rows = parseAmcApp(SHOT_1, { source: 'a.png' });
  assert.deepEqual(
    rows.map((r) => [r.rawTitle, r.theater, r.date, r.time, r.entourage]),
    [
      ['The Long Weekend', 'AMC Example Plaza 12', '2026-02-14', '20:30', true],
      ['AMC Screen Unseen: August 10', 'AMC Example Plaza 12', '2026-08-10', '19:00', false],
      ['Two Copies', 'Universal Cinema - an AMC Theatre', '2026-03-01', '11:00', false],
      ['Two Copies', 'AMC Example Plaza 12', '2026-03-01', '11:00', false],
    ],
  );
});

test('the same card in two screenshots merges; a leftover name is not part of the title', () => {
  const rows2 = parseAmcApp(SHOT_2, { source: 'b.png' });
  assert.equal(rows2.length, 1);
  assert.equal(rows2[0].rawTitle, 'Two Copies');
  const viewings = mergeTickets([...parseAmcApp(SHOT_1, { source: 'a.png' }), ...rows2], '2026-12-09');
  const plaza = viewings.find((v) => v.title === 'Two Copies' && v.theater === 'AMC Example Plaza 12');
  assert.equal(plaza.ticketCount, 1);
  assert.equal(plaza.entourage, true); // seen only in the second screenshot
});

test('Entourage orders keep the name of whoever placed them', () => {
  const rows = parseAmcApp(shot([
    'Some Film', 'AMC Example Plaza 12 >', 'May 2, 2026 | 7:00pm', 'A-List Entourage Order', 'Pat Example SAN',
    'Other Film', 'AMC Example Plaza 12 >', 'May 3, 2026 | 7:00pm', 'A-List Entourage Order', 'oo LL IS',
  ]));
  assert.deepEqual(rows.map((r) => r.orderedBy), ['Pat Example', null]);
});

test('The Ringleader: 80%+ of Entourage orders placed by the user', async () => {
  const { buildRecap } = await import('../web/lib/recap.js');
  const { myOrderName } = await import('../web/lib/tickets.js');
  const row = (n, by) => ({ rawTitle: `Film ${n}`, date: `2026-03-${String(n).padStart(2, '0')}`, time: '19:00', theater: 'AMC Example Plaza 12', entourage: true, aList: true, orderedBy: by, source: 'x.png' });
  const rows = [1, 2, 3, 4].map((n) => row(n, 'Pat Example')).concat(row(5, 'Sam Sample'));
  const viewings = mergeTickets(rows, '2026-12-09');
  assert.equal(myOrderName(viewings, { name: 'pat' }), 'Pat Example');
  assert.equal(myOrderName(viewings, { name: 'Pat', orderName: '' }), null); // picked "None of these"
  const ring = (settings) => buildRecap({ viewings, settings, today: '2026-12-09' }).cards.yourType.allTypes.find((t) => t.name === 'The Ringleader');
  assert.equal(ring({ name: 'Pat' }).qualifies, true); // 4 of 5 = 80%
  assert.equal(ring({ orderName: 'Sam Sample' }).qualifies, false);
  assert.equal(ring({}).qualifies, false); // unknown who the user is
});
