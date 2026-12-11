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

test('The Ringleader: 3x as many Entourage orders as anyone else', async () => {
  const { buildRecap } = await import('../web/lib/recap.js');
  const { myOrderName } = await import('../web/lib/tickets.js');
  const row = (n, by) => ({ rawTitle: `Film ${n}`, date: `2026-03-${String(n).padStart(2, '0')}`, time: '19:00', theater: 'AMC Example Plaza 12', entourage: true, aList: true, orderedBy: by, source: 'x.png' });
  const make = (pat, sam, kim = 0) => {
    const rows = [];
    let n = 1;
    for (let i = 0; i < pat; i++) rows.push(row(n++, 'Pat Example'));
    for (let i = 0; i < sam; i++) rows.push(row(n++, 'Sam Sample'));
    for (let i = 0; i < kim; i++) rows.push(row(n++, 'Kim Test'));
    return mergeTickets(rows, '2026-12-09');
  };
  const ring = (viewings, settings) => buildRecap({ viewings, settings, today: '2026-12-09' }).cards.types.allTypes.find((t) => t.id === 'the-ringleader');
  assert.equal(myOrderName(make(4, 1), { name: 'pat' }), 'Pat Example');
  assert.equal(myOrderName(make(4, 1), { name: 'Pat', orderName: '' }), null); // picked "None of these"
  assert.equal(ring(make(6, 2, 1), { name: 'Pat' }).qualifies, true); // 6 vs 2
  assert.equal(ring(make(5, 2), { name: 'Pat' }).qualifies, false); // 5 vs 2
  assert.equal(ring(make(3, 0), { name: 'Pat' }).qualifies, true); // nobody else, 3 orders
  assert.equal(ring(make(2, 0), { name: 'Pat' }).qualifies, false); // nobody else, only 2
  assert.equal(ring(make(6, 2), {}).qualifies, false); // unknown who the user is
});

test("The Ringleader beats It's Better with Friends; otherwise it becomes a badge", async () => {
  const { buildRecap } = await import('../web/lib/recap.js');
  const { earnedBadges } = await import('../web/lib/badges.js');
  const rows = [];
  for (let n = 1; n <= 8; n++) rows.push({ rawTitle: `Film ${n}`, date: `2026-03-${String(n).padStart(2, '0')}`, time: '19:00', theater: 'AMC Example Plaza 12', entourage: true, aList: true, orderedBy: n <= 6 ? 'Pat Example' : 'Sam Sample', source: 'x.png' });
  const recap = buildRecap({ viewings: mergeTickets(rows, '2026-12-09'), settings: { name: 'Pat' }, today: '2026-12-09' });
  // Friends scores 2 (100% ÷ 50%), Ringleader 1 (6 ÷ 3×2): Ringleader still wins.
  assert.equal(recap.cards.types.type.id, 'the-ringleader');
  assert.ok(!recap.cards.types.badges.some((b) => b.id === 'ringleader'));
  const allTypes = [{ id: 'the-ringleader', name: 'The Ringleader', qualifies: true }];
  assert.ok(earnedBadges({ entries: [], type: { id: 'hags', name: 'HAGS' }, allTypes }).some((b) => b.id === 'ringleader'));
  assert.ok(!earnedBadges({ entries: [], type: { id: 'the-ringleader', name: 'The Ringleader' }, allTypes }).some((b) => b.id === 'ringleader'));
});

test('Flavacol Profile counts every viewing, so a film seen twice counts twice', async () => {
  const { faves } = await import('../web/lib/stats.js');
  const film = (id, director) => ({ id, title: `F${id}`, directors: [director], cast: [], brands: [] });
  const a = film(1, 'Dee Rector');
  const b = film(2, 'Dee Rector');
  const entries = [a, a, b].map((f, i) => ({ film: f, date: `2026-01-0${i + 1}`, viewing: { key: String(i) } }));
  assert.deepEqual(faves(entries).directors.map((d) => [d.name, d.count]), [['Dee Rector', 3]]);
});
