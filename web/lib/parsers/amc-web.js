// Reads the AMC website's ticket history page (amctheatres.com/my-amc/tickets), either
// saved as a web page (.htm/.html) or printed to PDF.
//
// Each ticket on that page is: title, theater, date and time, then "View Ticket"
// (and "Request Refund" for upcoming ones). The page lists 10 past tickets at a time;
// people save or print each page. Upcoming tickets repeat at the top of every page.
//
// The page shows no ticket counts, A-List, or Entourage labels. Two tickets for the same
// showing appear as two separate entries, which mergeTickets() counts as 2 tickets.

import { parseLooseDate, parseTime } from '../dates.js';

// ---- Saved web page (.htm/.html) ----

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };

function decode(s) {
  return String(s)
    .replace(/<[^>]+>/g, '')
    .replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => {
      if (e[0] === '#') return String.fromCodePoint(e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10));
      return ENTITIES[e.toLowerCase()] ?? m;
    })
    .replace(/\s+/g, ' ')
    .trim();
}

// One ticket: <h3><a …>Title</a></h3> <h4>Theater</h4> <li>Date</li> <li><span>Time</span></li> … <a href="/my-amc/tickets/ID">View Ticket</a>
const TICKET = /<h3\b[^>]*>\s*<a\b[^>]*>([\s\S]*?)<\/a>\s*<\/h3>[\s\S]*?<h4\b[^>]*>([\s\S]*?)<\/h4>\s*<ul\b[^>]*>\s*<li\b[^>]*>([\s\S]*?)<\/li>\s*<li\b[^>]*>([\s\S]*?)<\/li>[\s\S]*?<a\b[^>]*href="\/my-amc\/tickets\/([^"?#]+)"[^>]*>\s*View Ticket\s*<\/a>/gi;

export function looksLikeAmcWebHtml(html) {
  return /my-amc\/tickets/i.test(html) && />\s*View Ticket\s*</i.test(html);
}

export function parseAmcWebHtml(html, { source = 'upload' } = {}) {
  const rows = [];
  for (const m of String(html).matchAll(TICKET)) {
    const rawTitle = decode(m[1]);
    const theater = decode(m[2]);
    const date = parseLooseDate(decode(m[3]));
    const time = parseTime(decode(m[4]));
    if (!rawTitle || !date) continue;
    rows.push({ rawTitle, date, time, theater, ticketCount: 1, ticketId: m[5], aList: false, entourage: false, refunded: false, source });
  }
  return rows;
}

// The same tickets as text lines, for the "What was read from each file" box.
export function rowsToLines(rows) {
  return rows.map((r) => `${r.rawTitle} · ${r.theater} · ${r.date} ${r.time ?? ''}`.trim());
}

// ---- Printed to PDF (or any text with the same layout) ----

const LINE_NOISE = [
  /^AMC Stubs\b/i,                               // page header
  /^\d+ of \d+\b/,                               // "2 of 6 12/9/2026, 2:00 AM" page footer
  /^https?:\/\//i,
  /^Past Events\b/i,
  /^Upcoming( Events)?\b/i,
  /^Transaction details are only available/i,
  /^AMC mobile app within the past/i,
  /^Request Refund$/i,
  /^Past (30|60|90) days$|^Past year$/i,
];

export function looksLikeAmcWebLines(lines) {
  return lines.some((l) => /^\s*View Ticket\s*$/i.test(l));
}

// lines: text lines top to bottom. Each ticket ends at a "View Ticket" line; the date line,
// theater, and title come just before it (a long title can wrap onto two lines).
export function parseAmcWebLines(lines, { source = 'upload' } = {}) {
  const clean = lines.map((l) => String(l).replace(/\s+/g, ' ').trim()).filter(Boolean);
  const rows = [];
  let block = [];
  for (const line of clean) {
    if (/^View Ticket$/i.test(line)) {
      const row = blockToRow(block, source);
      if (row) rows.push(row);
      block = [];
      continue;
    }
    if (LINE_NOISE.some((re) => re.test(line))) { block = []; continue; }
    block.push(line);
  }
  return rows;
}

function blockToRow(block, source) {
  // Find the date line from the end: "Nov 28, 2026 6:00 P M".
  let i = block.length - 1;
  while (i >= 0 && !parseLooseDate(block[i])) i--;
  if (i < 2) return null;
  const date = parseLooseDate(block[i]);
  const time = parseTime(block[i]);
  const theater = block[i - 1];
  const rawTitle = block.slice(0, i - 1).join(' ').trim();
  if (!rawTitle || !date) return null;
  return { rawTitle, date, time, theater, ticketCount: 1, aList: false, entourage: false, refunded: false, source };
}
