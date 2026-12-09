// Turns ticket rows read from uploads into viewings, and viewings into the
// per-movie entries that every stat is computed from.

import { normalizeTitle, normalizeName } from './text.js';
import { parseTicketTitle } from './titles.js';

// A raw ticket row (from any upload module) looks like:
// { rawTitle, date: 'YYYY-MM-DD', time: 'HH:MM'|null, theater, ticketCount: number|null,
//   aList: bool, entourage: bool, refunded: bool, source: string }

export function viewingKey(t) {
  const { title } = parseTicketTitle(t.rawTitle);
  return [normalizeTitle(title), t.date, t.time ?? '', normalizeName(t.theater ?? '')].join('|');
}

// Same movie + theater + showtime = one viewing. Rows repeated across overlapping
// screenshots merge here. Ticket counts take the largest seen (not the sum), because
// a repeated row and a second order can't be told apart.
export function mergeTickets(rows, today) {
  const map = new Map();
  for (const r of rows) {
    if (!r?.date || !r?.rawTitle) continue;
    const key = viewingKey(r);
    const prev = map.get(key);
    if (!prev) {
      const parsed = parseTicketTitle(r.rawTitle);
      map.set(key, {
        key,
        rawTitle: r.rawTitle,
        title: parsed.title,
        parts: parsed.parts,
        tags: parsed.tags,
        date: r.date,
        time: r.time ?? null,
        theater: r.theater ?? '',
        ticketCount: r.ticketCount ?? 1,
        aList: !!r.aList,
        entourage: !!r.entourage,
        refunded: !!r.refunded,
        sources: [r.source ?? 'upload'],
      });
    } else {
      prev.ticketCount = Math.max(prev.ticketCount, r.ticketCount ?? 1);
      prev.aList ||= !!r.aList;
      prev.entourage ||= !!r.entourage;
      prev.refunded ||= !!r.refunded;
      if (!prev.sources.includes(r.source)) prev.sources.push(r.source ?? 'upload');
    }
  }
  return [...map.values()]
    .map((v) => ({
      ...v,
      withCompany: v.ticketCount >= 2 || v.entourage,
      upcoming: v.date > today,
      specialType: firstSpecial(v.tags),
      unseen: v.tags.special.includes('Scream Unseen') ? 'scream' : v.tags.special.includes('Screen Unseen') ? 'screen' : null,
    }))
    .sort((a, b) => (a.date + (a.time ?? '')).localeCompare(b.date + (b.time ?? '')));
}

function firstSpecial(tags) {
  return tags.special[0] ?? null;
}

// Auto-check the A-List box if any ticket says A-List or Entourage.
export function detectAList(viewings) {
  return viewings.some((v) => v.aList || v.entourage);
}

// edits: { [viewingKey]: { exclude, withCompany, specialType, skipDetails } }
// matches: { [viewingKey]: { films: [film|null per part] } }
// Returns one entry per movie seen. A double feature gives two entries.
export function buildEntries(viewings, { edits = {}, matches = {}, period }) {
  const entries = [];
  for (const v of viewings) {
    const e = edits[v.key] ?? {};
    if (e.exclude || v.refunded || v.upcoming) continue;
    if (period && (v.date < period.start || v.date > period.end)) continue;
    const withCompany = e.withCompany ?? v.withCompany;
    const specialType = e.specialType !== undefined ? e.specialType : v.specialType;
    const m = matches[v.key];
    const films = m?.films?.length ? m.films : v.parts.map(() => null);
    films.forEach((film, i) => {
      entries.push({
        viewing: v,
        part: i,
        film: e.skipDetails ? null : film ?? null,
        date: v.date,
        theater: v.theater,
        withCompany,
        specialType,
        unseen: specialType === 'Scream Unseen' ? 'scream' : specialType === 'Screen Unseen' ? 'screen' : null,
        tags: v.tags,
      });
    });
  }
  return entries;
}
