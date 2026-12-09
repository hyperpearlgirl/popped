// Date helpers. All dates are plain 'YYYY-MM-DD' strings in local calendar terms,
// so time zones never shift a showing to another day.

const MONTHS = {
  jan: 1, january: 1, feb: 2, february: 2, mar: 3, march: 3, apr: 4, april: 4,
  may: 5, jun: 6, june: 6, jul: 7, july: 7, aug: 8, august: 8,
  sep: 9, sept: 9, september: 9, oct: 10, october: 10, nov: 11, november: 11,
  dec: 12, december: 12,
};

export const pad = (n) => String(n).padStart(2, '0');
export const ymd = (y, m, d) => `${y}-${pad(m)}-${pad(d)}`;

function toUtc(dateStr) {
  const [y, m, d] = dateStr.split('-').map(Number);
  return Date.UTC(y, m - 1, d);
}

function fromUtc(ms) {
  const d = new Date(ms);
  return ymd(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate());
}

export function addDays(dateStr, n) {
  return fromUtc(toUtc(dateStr) + n * 86400000);
}

export function daysBetween(a, b) {
  return Math.round((toUtc(b) - toUtc(a)) / 86400000);
}

// 0 = Sunday ... 6 = Saturday
export function weekday(dateStr) {
  return new Date(toUtc(dateStr)).getUTCDay();
}

export const WEEKDAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
export const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

export const monthOf = (dateStr) => Number(dateStr.slice(5, 7));
export const yearOf = (dateStr) => Number(dateStr.slice(0, 4));

// A-List weeks run Friday through Thursday. Returns the Friday that starts the week.
export function aListWeekStart(dateStr) {
  const back = (weekday(dateStr) - 5 + 7) % 7;
  return addDays(dateStr, -back);
}

// Opening weekend: the day before the US release date through the first Sunday on or after it.
export function openingWindow(releaseDate) {
  const start = addDays(releaseDate, -1);
  const toSunday = (7 - weekday(releaseDate)) % 7;
  return { start, end: addDays(releaseDate, toSunday) };
}

export function todayLocal() {
  const d = new Date();
  return ymd(d.getFullYear(), d.getMonth() + 1, d.getDate());
}

// The two recap periods the user can pick on the review screen.
//   'calendar': January 1 through December 31 of the recap year (the default).
//   'decToNov': December 1 of the year before through November 30 of the recap year.
export const PERIOD_MODES = ['calendar', 'decToNov'];

export function recapPeriod(recapYear, mode = 'calendar') {
  if (mode === 'decToNov') {
    return { mode, start: ymd(recapYear - 1, 12, 1), end: ymd(recapYear, 11, 30) };
  }
  return { mode: 'calendar', start: ymd(recapYear, 1, 1), end: ymd(recapYear, 12, 31) };
}

// Parse the date formats seen on tickets and in the Screen Unseen posts:
// "Dec 7 2026", "Dec 7, 2026", "Sept 13 2026", "January 05 2026", "Sat, Dec 6, 2026",
// "12/06/2026", "12/6/26", "2026-12-06". If the year is missing, `guessYear(month, day)` picks one.
export function parseLooseDate(text, guessYear) {
  const s = String(text);
  let m = s.match(/\b(20\d\d)-(\d\d)-(\d\d)\b/);
  if (m) return ymd(+m[1], +m[2], +m[3]);
  m = s.match(/\b(\d{1,2})\/(\d{1,2})\/(\d{2,4})\b/);
  if (m) {
    const y = m[3].length === 2 ? 2000 + +m[3] : +m[3];
    return valid(y, +m[1], +m[2]);
  }
  m = s.match(/\b(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\.?\s*(\d{1,2})(?:st|nd|rd|th)?,?\s*(20\d\d)?\b/i);
  if (m) {
    const month = MONTHS[m[1].toLowerCase()];
    const day = +m[2];
    const year = m[3] ? +m[3] : guessYear ? guessYear(month, day) : null;
    if (!year) return null;
    return valid(year, month, day);
  }
  return null;
}

function valid(y, m, d) {
  if (m < 1 || m > 12 || d < 1 || d > 31) return null;
  const s = ymd(y, m, d);
  return fromUtc(toUtc(s)) === s ? s : null;
}

// For tickets with no year: the latest date with that month/day that isn't after `today`.
export function yearGuesser(today) {
  const ty = yearOf(today);
  return (month, day) => (ymd(ty, month, day) <= today ? ty : ty - 1);
}

// "7:30 PM", "7:30pm", "19:30" → "19:30"
export function parseTime(text) {
  const m = String(text).match(/\b(\d{1,2}):(\d{2})\s*([ap])\.?\s*m\.?\b/i);
  if (m) {
    let h = +m[1] % 12;
    if (m[3].toLowerCase() === 'p') h += 12;
    return `${pad(h)}:${m[2]}`;
  }
  const n = String(text).match(/\b([01]?\d|2[0-3]):([0-5]\d)\b/);
  return n ? `${pad(+n[1])}:${n[2]}` : null;
}
