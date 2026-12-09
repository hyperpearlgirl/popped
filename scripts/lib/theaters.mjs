// Helpers for building web/data/theaters.json. See scripts/build-theaters.mjs.

import { parseCsv } from '../../web/lib/text.js';
import { theaterKey, milesBetween } from '../../web/lib/geo.js';

// A few names in the AMC list have directions after a comma:
// "AMC Burbank 16, On First Between Magnolia and Orange Grove" → "AMC Burbank 16".
export function cleanTheaterName(name) {
  return String(name).split(',')[0].replace(/\s+/g, ' ').trim();
}

const round5 = (n) => Number(Number(n).toFixed(5));

// Reads the AMC list CSV (columns: theater_name, city, state, latitude, longitude, ...).
export function theatersFromList(csvText) {
  const out = [];
  for (const r of parseCsv(csvText)) {
    const name = cleanTheaterName(r.theater_name);
    const lat = parseFloat(r.latitude);
    const lon = parseFloat(r.longitude);
    if (!name || !Number.isFinite(lat) || !Number.isFinite(lon)) continue;
    out.push({ name, city: r.city || undefined, state: r.state || undefined, lat: round5(lat), lon: round5(lon), source: 'amc-list' });
  }
  return out;
}

// Reads Overpass results into theater records.
export function theatersFromOsm(data) {
  const out = [];
  for (const el of data?.elements ?? []) {
    const name = el.tags?.name;
    const lat = el.lat ?? el.center?.lat;
    const lon = el.lon ?? el.center?.lon;
    if (!name || lat == null || lon == null) continue;
    // Skip entries with no real theater name ("AMC Classic", "AMC Dine-In"): tickets always name the theater.
    if (!/\d/.test(name)) continue;
    out.push({ name: /^amc\b/i.test(name) ? name : `AMC ${name}`, lat: round5(lat), lon: round5(lon), source: 'osm' });
  }
  return out;
}

// Within this distance, an OpenStreetMap theater is taken to be one the list already has
// (often under an older name, like "Grapevine Mills 30" for "Grapevine Mills 24").
const SAME_PLACE_MILES = 0.6;

// Combines the sources. The AMC list comes first. OpenStreetMap only adds theaters the list
// doesn't have: same name, or a theater within SAME_PLACE_MILES, counts as already there. The
// hand-edited file goes on top and wins for whatever fields it sets.
export function mergeTheaters({ list = [], osm = [], manual = [] }) {
  const byKey = new Map();
  for (const t of list) byKey.set(theaterKey(t.name), { ...t });
  let osmAdded = 0;
  for (const t of osm) {
    const k = theaterKey(t.name);
    if (byKey.has(k)) continue;
    const near = [...byKey.values()].some((b) => b.lat != null && milesBetween(b, t) < SAME_PLACE_MILES);
    if (near) continue;
    byKey.set(k, { ...t });
    osmAdded++;
  }
  for (const m of manual) {
    const k = theaterKey(m.name);
    const base = byKey.get(k) ?? {};
    const t = { ...base, name: m.name };
    if (m.lat != null && m.lon != null) { t.lat = m.lat; t.lon = m.lon; t.source = 'manual'; }
    if (t.lat == null) { t.lat = null; t.lon = null; t.source = 'manual'; }
    if (m.aliases?.length) t.aliases = [...new Set([...(base.aliases ?? []), ...m.aliases])];
    if (m.closed) t.closed = m.closed;
    byKey.set(k, t);
  }
  const theaters = [...byKey.values()].sort((a, b) => a.name.localeCompare(b.name));
  return { theaters, osmAdded };
}
