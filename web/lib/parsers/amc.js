// Reads AMC ticket rows out of text lines (from OCR or a PDF).
//
// FIRST DRAFT: written before seeing real AMC screenshots. It looks for the usual
// pieces of a ticket (title, date, showtime, theater, ticket count, A-List/Entourage
// labels) in whatever order they come. Once sample screenshots arrive, add a
// layout-specific reader for the app list view and the website grid view here.

import { parseLooseDate, parseTime, yearGuesser } from '../dates.js';
import { looksLikeAmcWebLines, parseAmcWebLines } from './amc-web.js';

const SEPARATORS = /\s*[·•|]\s*|\s{3,}/;

const NOISE = [
  /^(view|see)\s+(details|order|receipt|tickets?)$/i,
  /^(orders?|order history|purchase history|my tickets|tickets|past|upcoming|history|receipt|details|manage|share|directions|add to wallet|get directions|seats?:?)$/i,
  /^(home|movies|theatres|theaters|food\s*&\s*drinks|on demand|stubs|account|sign out|menu)$/i,
  /^order\s*(#|no\.?|number)/i,
  /^\$?\d+\.\d\d$/, // prices
  /^seat(s)?\s*[a-z]?\d+/i,
  /^(auditorium|aud\.?|theatre|theater)\s*\d+$/i,
  /^[\W_]+$/,
];

const RATING = /^(g|pg|pg-13|r|nc-17|nr|not rated)$/i;

function classify(seg, guessYear) {
  const out = {};
  const s = seg.trim();
  if (!s || s.length < 2) return { noise: true };
  if (NOISE.some((re) => re.test(s)) || RATING.test(s)) return { noise: true };

  const date = parseLooseDate(s, guessYear);
  if (date) out.date = date;
  const time = parseTime(s);
  if (time) out.time = time;
  const count = s.match(/\b(\d{1,2})\s*(?:x\s*)?(?:tickets?|seats?|adults?|guests?|admissions?)\b/i);
  if (count) out.ticketCount = Number(count[1]);
  if (/\ba-?\s?list\b/i.test(s)) out.aList = true;
  if (/\bentourage\b/i.test(s)) out.entourage = true;
  if (/\b(refund(ed)?|cancel(l)?ed)\b/i.test(s)) out.refunded = true;
  if (/^amc\b/i.test(s) && !/unseen|fan\s|event|early access|sneak/i.test(s)) out.theater = cleanTheater(s);

  // Anything else long enough is probably a title.
  const leftover = s
    .replace(/\b(?:mon|tue|wed|thu|fri|sat|sun)[a-z]*\.?,?/gi, '')
    .replace(/\b\d{1,2}:\d{2}\s*(?:[ap]\.?m\.?)?/gi, '')
    .trim();
  if (!out.date && !out.time && !out.theater && out.ticketCount == null && !out.aList && !out.entourage && !out.refunded && /[a-z]{2}/i.test(leftover)) {
    out.title = s;
  }
  return out;
}

function cleanTheater(s) {
  return s.replace(/\s*[-–,]\s*(\d+\s*(mi|miles)|[A-Z][a-z]+,\s*[A-Z]{2}).*$/, '').trim();
}

// lines: array of strings. Returns raw ticket rows.
export function parseAmcLines(lines, { today, source = 'upload' } = {}) {
  // The website's ticket history page (printed to PDF) has its own reader.
  if (looksLikeAmcWebLines(lines)) return parseAmcWebLines(lines, { source });

  const guessYear = yearGuesser(today);
  const segments = lines.flatMap((l) => String(l).split(SEPARATORS)).map((s) => s.trim()).filter(Boolean);

  const rows = [];
  let cur = null;
  const finish = () => {
    if (cur?.rawTitle && cur.date) rows.push({ ...cur, source });
    cur = null;
  };

  for (const seg of segments) {
    const c = classify(seg, guessYear);
    if (c.noise) continue;
    if (c.title) {
      if (cur && cur.date) finish();
      if (!cur) cur = { rawTitle: c.title, date: null, time: null, theater: '', ticketCount: null, aList: false, entourage: false, refunded: false };
      else if (!cur.date) cur.rawTitle = cur.rawTitle ? `${cur.rawTitle} ${c.title}` : c.title; // title wrapped onto two lines
      continue;
    }
    if (!cur) continue;
    if (c.date && !cur.date) cur.date = c.date;
    if (c.time && !cur.time) cur.time = c.time;
    if (c.theater && !cur.theater) cur.theater = c.theater;
    if (c.ticketCount != null) cur.ticketCount = c.ticketCount;
    if (c.aList) cur.aList = true;
    if (c.entourage) cur.entourage = true;
    if (c.refunded) cur.refunded = true;
  }
  finish();
  return rows;
}
