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
// screenshots or pages merge here.
// Ticket count:
//   - Rows with a ticketId (saved web pages): each different ID is a ticket, so two
//     entries for one showing count as 2, and the same ticket saved twice counts once.
//   - Other rows: within one file, repeated rows for one showing are separate tickets
//     (the website lists each ticket on its own); across files, take the largest count,
//     since the same ticket can show up in two overlapping files.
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
        orderedBy: r.orderedBy ?? null,
        refunded: !!r.refunded,
        sources: [r.source ?? 'upload'],
        _ids: new Set(r.ticketId ? [r.ticketId] : []),
        _perSource: new Map(r.ticketId ? [] : [[r.source ?? 'upload', r.ticketCount ?? 1]]),
      });
    } else {
      if (r.ticketId) prev._ids.add(r.ticketId);
      else {
        const s = r.source ?? 'upload';
        // Within one file, a repeated row with no count is a second ticket; a stated count is taken as is.
        const add = r.ticketCount ?? 1;
        prev._perSource.set(s, prev._perSource.has(s) ? prev._perSource.get(s) + add : add);
      }
      prev.ticketCount = Math.max(prev._ids.size, ...prev._perSource.values(), 1);
      prev.aList ||= !!r.aList;
      prev.entourage ||= !!r.entourage;
      prev.orderedBy ||= r.orderedBy ?? null;
      prev.refunded ||= !!r.refunded;
      if (!prev.sources.includes(r.source)) prev.sources.push(r.source ?? 'upload');
    }
  }
  return [...map.values()]
    .map(({ _ids, _perSource, ...v }) => ({ ...v, ticketCount: Math.max(v.ticketCount, _ids.size, ...(_perSource.size ? _perSource.values() : [1])) }))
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

// The names on Entourage orders, most orders first: [{ name, count }].
export function orderNames(viewings) {
  const counts = new Map();
  for (const v of viewings) if (v.entourage && v.orderedBy) counts.set(v.orderedBy, (counts.get(v.orderedBy) ?? 0) + 1);
  return [...counts].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
}

// Which order name is the user's: their pick on the review screen, or else the order
// name whose first name matches the name they typed. null if unknown.
export function myOrderName(viewings, settings = {}) {
  const names = orderNames(viewings).map((n) => n.name);
  if (settings.orderName !== undefined) return names.includes(settings.orderName) ? settings.orderName : null;
  const first = String(settings.name ?? '').trim().split(/\s+/)[0]?.toLowerCase();
  if (!first) return null;
  const hits = names.filter((n) => n.split(' ')[0].toLowerCase() === first);
  return hits.length === 1 ? hits[0] : null;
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
    const imax70 = e.imax70; // The Odyssey in IMAX 70mm, if the user ticked or unticked the box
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
        imax70,
        specialType,
        unseen: specialType === 'Scream Unseen' ? 'scream' : specialType === 'Screen Unseen' ? 'screen' : null,
        tags: v.tags,
      });
    });
  }
  return entries;
}
