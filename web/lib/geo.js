import { normalizeName } from './text.js';

export function milesBetween(a, b) {
  const R = 3958.8;
  const rad = (d) => (d * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLon = rad(b.lon - a.lon);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

// Ticket theater names vary ("AMC Burbank 16", "Burbank 16", "AMC BURBANK 16").
// Compare with "amc" and "theatre(s)" removed, plus the brand words AMC has dropped or added
// over the years when they lead the name ("AMC Loews Lincoln Square 13", "AMC CLASSIC
// Kennewick 12", "AMC Showplace New Lenox 14", "AMC Star Holland 8").
const LEADING_BRAND_WORDS = /^(?:(?:classic|loews|showplace|star)\s+)+/;

export function theaterKey(name) {
  return normalizeName(name)
    .replace(/\bamc\b/g, '')
    .replace(/\b(theatres?|theaters?|cinemas?|dine in)\b/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(LEADING_BRAND_WORDS, '');
}

export function buildTheaterIndex(theaters) {
  const map = new Map();
  for (const t of theaters) {
    for (const n of [t.name, ...(t.aliases ?? [])]) map.set(theaterKey(n), t);
  }
  return map;
}

export function findTheater(index, name) {
  return index.get(theaterKey(name)) ?? null;
}

export function sameTheater(a, b) {
  return theaterKey(a) === theaterKey(b);
}
