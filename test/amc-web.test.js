import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { parseAmcWebHtml, looksLikeAmcWebHtml, parseAmcWebLines } from '../web/lib/parsers/amc-web.js';
import { parseAmcLines } from '../web/lib/parsers/amc.js';
import { mergeTickets } from '../web/lib/tickets.js';

const html = readFileSync(new URL('./fixtures/amc-web-tickets.html', import.meta.url), 'utf8');

test('saved AMC ticket page: every ticket with title, theater, date, time, and ticket ID', () => {
  assert.ok(looksLikeAmcWebHtml(html));
  const rows = parseAmcWebHtml(html, { source: 'page1.htm' });
  assert.deepEqual(rows.map((r) => [r.rawTitle, r.theater, r.date, r.time, r.ticketId]), [
    ['Werwulf', 'AMC The Grove 14', '2026-12-26', '19:00', 'AAA111'],
    ['Werwulf', 'AMC The Grove 14', '2026-12-26', '19:00', 'AAA222'],
    ['Elsinore', 'AMC Burbank 16', '2026-11-21', '19:00', 'BBB111'],
    ['AMC Screen Unseen: August 10', 'AMC Burbank Town Center 8', '2026-08-10', '19:00', 'BBB222'],
    ['Exit 8 Special Q&A with Director Genki Kawamura', 'Universal Cinema - an AMC Theatre', '2026-04-11', '10:15', 'BBB333'],
  ]);
});

test('two tickets for one showing count as 2; the same page saved twice does not double', () => {
  const rows = [...parseAmcWebHtml(html, { source: 'page1.htm' }), ...parseAmcWebHtml(html, { source: 'page2.htm' })];
  const v = mergeTickets(rows, '2026-12-09');
  assert.equal(v.length, 4);
  const werwulf = v.find((x) => x.title === 'Werwulf');
  assert.equal(werwulf.ticketCount, 2);
  assert.equal(werwulf.withCompany, true);
  assert.equal(werwulf.upcoming, true);
  const elsinore = v.find((x) => x.title === 'Elsinore');
  assert.equal(elsinore.ticketCount, 1);
  assert.equal(elsinore.withCompany, false);
  assert.equal(v.find((x) => x.unseen === 'screen').title, 'Screen Unseen');
  const exit8 = v.find((x) => x.title === 'Exit 8');
  assert.equal(exit8.specialType, 'Q&A');
});

// Lines as pdf.js gives them for the same page printed to PDF.
const PDF_LINES = [
  'AMC Stubs - View your purchased movie tickets https://www.amctheatres.com/my-amc/tickets?past-events-range=1y',
  'Werwulf', 'AMC The Grove 14', 'Dec 26, 2026 7:00 P M', 'View Ticket', 'Request Refund',
  'Past Events Past year',
  'Transaction details are only available for tickets purchased on AMCTheatres.com or the',
  'AMC mobile app within the past two calendar years.',
  'The Lord of the Rings: The Fellowship of the Ring', '(Extended Edition) Marathon', 'AMC Burbank 16', 'Sep 27, 2026 11:00 A M', 'View Ticket',
  'Heated Rivalry: Episode 1 & 2', 'Universal Cinema - an AMC Theatre', 'Nov 7, 2026 11:00 A M', 'View Ticket',
  'Heated Rivalry: Episode 1 & 2', 'Universal Cinema - an AMC Theatre', 'Nov 7, 2026 11:00 A M', 'View Ticket',
  '2 of 6 12/9/2026, 2:00 AM',
];

test('AMC ticket page printed to PDF: page headers and footers are skipped, wrapped titles joined', () => {
  const rows = parseAmcLines(PDF_LINES, { today: '2026-12-09', source: 'tickets.pdf' });
  assert.deepEqual(rows.map((r) => [r.rawTitle, r.theater, r.date, r.time]), [
    ['Werwulf', 'AMC The Grove 14', '2026-12-26', '19:00'],
    ['The Lord of the Rings: The Fellowship of the Ring (Extended Edition) Marathon', 'AMC Burbank 16', '2026-09-27', '11:00'],
    ['Heated Rivalry: Episode 1 & 2', 'Universal Cinema - an AMC Theatre', '2026-11-07', '11:00'],
    ['Heated Rivalry: Episode 1 & 2', 'Universal Cinema - an AMC Theatre', '2026-11-07', '11:00'],
  ]);
  const v = mergeTickets(rows, '2026-12-09');
  // Repeated in one file = two tickets. The same file read twice still counts 2, not 4.
  assert.equal(v.find((x) => x.date === '2026-11-07').ticketCount, 2);
  const twice = mergeTickets([...rows, ...parseAmcWebLines(PDF_LINES, { source: 'copy.pdf' })], '2026-12-09');
  assert.equal(twice.find((x) => x.date === '2026-11-07').ticketCount, 2);
});
