import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseAmcLines } from '../web/lib/parsers/amc.js';
import { itemsToLines } from '../web/lib/pdf.js';

// Made-up text in the general shape of a ticket list. Replace with real OCR output
// from sample screenshots once they arrive.
test('reads tickets from list-style text', () => {
  const lines = [
    'Orders',
    'Past',
    'Elsinore',
    'Sat, Nov 21, 2026 · 7:00 PM',
    'AMC Burbank 16',
    '2 Tickets · A-List',
    'View Details',
    'Screen Unseen',
    'Mon, Oct 12, 2026 · 7:00 PM',
    'AMC Burbank Town Center 8',
    '1 Ticket',
    'Mission: Impossible – The Final',
    'Reckoning IMAX',
    'Dec 20 · 6:45 PM',
    'AMC Kips Bay 15',
    'Entourage',
    'Wicked: For Good',
    'Nov 30, 2026 7:15pm',
    'AMC Burbank 16',
    'Refunded',
  ];
  const rows = parseAmcLines(lines, { today: '2026-12-08' });
  assert.equal(rows.length, 4);
  assert.deepEqual(
    rows.map((r) => [r.rawTitle, r.date, r.time, r.theater, r.ticketCount]),
    [
      ['Elsinore', '2026-11-21', '19:00', 'AMC Burbank 16', 2],
      ['Screen Unseen', '2026-10-12', '19:00', 'AMC Burbank Town Center 8', 1],
      ['Mission: Impossible – The Final Reckoning IMAX', '2025-12-20', '18:45', 'AMC Kips Bay 15', null],
      ['Wicked: For Good', '2026-11-30', '19:15', 'AMC Burbank 16', null],
    ],
  );
  assert.equal(rows[0].aList, true);
  assert.equal(rows[2].entourage, true);
  assert.equal(rows[3].refunded, true);
});

test('pdf text pieces become lines', () => {
  const items = [
    { str: 'Elsinore', transform: [1, 0, 0, 1, 50, 700] },
    { str: '7:00 PM', transform: [1, 0, 0, 1, 200, 680] },
    { str: 'Nov 21, 2026', transform: [1, 0, 0, 1, 50, 681] },
  ];
  assert.deepEqual(itemsToLines(items), ['Elsinore', 'Nov 21, 2026 7:00 PM']);
});
