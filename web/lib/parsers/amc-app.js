// Reads the AMC app's ticket list (My AMC → Tickets) from OCR of a phone screenshot.
//
// Each ticket card, top to bottom (the poster on the left is cropped off before OCR):
//   Title (1–3 lines, bold)
//   Theater name                               >   (the chevron often reads as 5, S, N or >)
//   Mon D, YYYY | h:mmpm
//   A-List Entourage Order                         (optional)
//   Name of whoever placed the Entourage order     (optional)
// Cards at the top and bottom of a screenshot are often cut off. A card is only kept when
// its theater and date are both visible; overlapping screenshots fill in the rest.
//
// Input: OCR lines as [{ text, words: [{ text, x0, x1 }] }] plus the image width,
// so the chevron at the far right can be told apart from a theater number.

const MONTHS = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
const DATE_TIME = /\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s*(\d{1,2})\s*[,.]?\s*(20\d{2})\D{0,4}?(\d{1,2})\s*[:.]\s*(\d{2})\s*([ap])\s*\.?\s*m/i;
const ENTOURAGE = /entour|ent\w{2,6}ge|\bord[ae]r\b|a-?\s?l[il1]st/i;
const HEADER = /^(past\s+events|past\s+year|upcoming|tickets|rewards|my amc|scan|transaction details|.*only available for tickets|.*mobile app within)|^(20\d\d|past|year)\b.{0,12}\bv$/i;
const THEATER = /^(amc\b|universal cinema|.*\b(theatre|theater|cinema|cinemas)\b)/i;
const PERSON = /^[A-Z][a-z'’-]+(?:\s+[A-Z][a-z'’-]+){1,3}$/;

const pad = (n) => String(n).padStart(2, '0');

// "Pat Example SAN" → "Pat Example": keeps only name-shaped words (a capital, then some
// lowercase), which drops the junk OCR adds at a cut-off edge.
const NAME_WORD = /^[A-ZÀ-Ý][A-Za-zÀ-ÿ'’-]*[a-zà-ÿ][A-Za-zÀ-ÿ'’-]*$/;
function cleanName(text) {
  const words = text.split(' ').filter((w) => NAME_WORD.test(w));
  // AMC shows first and last name; a lone word is usually a misread cut-off line.
  return words.length >= 2 ? words.join(' ') : null;
}

export function parseAppDateTime(text) {
  const m = String(text).match(DATE_TIME);
  if (!m) return null;
  const month = MONTHS[m[1].toLowerCase()];
  const day = Number(m[2]);
  const year = Number(m[3]);
  let hour = Number(m[4]);
  // "| 8:00pm" sometimes reads as "18:00pm": the bar became a 1.
  if (hour > 12 && hour < 20) hour -= 10;
  if (hour < 1 || hour > 12 || day < 1 || day > 31) return null;
  let h24 = hour % 12;
  if (m[6].toLowerCase() === 'p') h24 += 12;
  return { date: `${year}-${pad(month)}-${pad(day)}`, time: `${pad(h24)}:${m[5]}` };
}

// Drops the chevron and other stray marks at the far right, plus the SCAN button.
function cleanLine(line, width) {
  let words = (line.words ?? []).filter((w) => !/^scan$/i.test(w.text));
  if (words.length > 1 && width) {
    const last = words[words.length - 1];
    if (last.x0 > width * 0.8 && /^[>»5SN$,.°ie]{1,3}$/i.test(last.text)) words = words.slice(0, -1);
  }
  const text = (words.length ? words.map((w) => w.text).join(' ') : line.text)
    .replace(/\s+(>|»|SN|°+)$/i, '')
    .replace(/[,.>»]+$/, '')
    .replace(/\s+/g, ' ')
    .trim();
  return text;
}

const isMark = (t) => !t || /^[\W_]{1,3}$/.test(t) || /^[>»5SN]{1,2}$/.test(t);

export function looksLikeAmcApp(lines) {
  const texts = lines.map((l) => (typeof l === 'string' ? l : l.text));
  return texts.filter((t) => parseAppDateTime(t)).length > 0 && texts.some((t) => THEATER.test(t.trim()));
}

export function parseAmcApp(ocr, { source = 'upload' } = {}) {
  const width = ocr.width ?? 0;
  const lines = ocr.lines.map((l) => cleanLine(l, width)).filter((t) => !isMark(t));
  const kind = lines.map((t) => {
    if (parseAppDateTime(t)) return 'date';
    if (ENTOURAGE.test(t) && t.length < 40) return 'entourage';
    if (HEADER.test(t)) return 'header';
    return 'text';
  });
  // The theater is the line right above the date. (Titles can start with "AMC" too,
  // e.g. "AMC Screen Unseen:", so only that line is checked.)
  for (let i = 1; i < lines.length; i++) {
    if (kind[i] === 'date' && kind[i - 1] === 'text' && THEATER.test(lines[i - 1])) kind[i - 1] = 'theater';
  }
  // The line after an Entourage label is the buyer's name, not a title.
  for (let i = 1; i < lines.length; i++) if (kind[i - 1] === 'entourage' && kind[i] === 'text') kind[i] = 'name';

  const rows = [];
  for (let i = 0; i < lines.length; i++) {
    if (kind[i] !== 'date') continue;
    const t = i - 1;
    if (t < 0 || kind[t] !== 'theater') continue; // theater cut off above
    // Title: the text lines right above the theater, back to the previous card.
    let start = t;
    while (start - 1 >= 0 && kind[start - 1] === 'text' && t - (start - 1) <= 4) start--;
    let titleLines = lines.slice(start, t);
    // At the very top of a screenshot, a leftover buyer name can sit above the next title.
    if (start === 0 && titleLines.length > 1 && PERSON.test(titleLines[0])) titleLines = titleLines.slice(1);
    if (!titleLines.length) continue; // title cut off above
    const { date, time } = parseAppDateTime(lines[i]);
    const ent = kind[i + 1] === 'entourage' ? i + 1 : kind[i + 2] === 'entourage' ? i + 2 : -1;
    const entourage = ent >= 0;
    // Whoever placed the Entourage order (used by The Ringleader).
    const orderedBy = entourage && kind[ent + 1] === 'name' ? cleanName(lines[ent + 1]) : null;
    rows.push({
      rawTitle: titleLines.join(' ').replace(/\s*&\s*(\d)/, ' & $1'),
      date,
      time,
      theater: lines[t],
      ticketCount: null,
      aList: entourage,
      entourage,
      orderedBy,
      refunded: false,
      source,
    });
  }
  return rows;
}
