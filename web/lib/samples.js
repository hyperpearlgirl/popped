// Sample recaps for checking designs: one with the shortest text the cards can get and one
// with the longest. Shown only on a local preview (localhost, e.g. Figma Make or
// `npm run dev`) or with ?samples in the address. Nothing is saved, so real uploads stay put.
//
// Tickets are made from the real film and theater data, so every card is built by the
// same code as for real users; then the few things tickets can't force (the name, the
// type, the badges) are set to their shortest or longest.

import { milesBetween } from './geo.js';

const SPECIALS = [' Fan Event', ' Early Access', ' Q&A', ' Sneak Peek', ' Fan Faves'];
const iso = (d) => d.toISOString().slice(0, 10);

export function samplesEnabled(loc = globalThis.location) {
  if (!loc) return false;
  return /^(localhost|127\.0\.0\.1|\[::1\]|0\.0\.0\.0)$/.test(loc.hostname) || new URLSearchParams(loc.search).has('samples');
}

// films: the films.json list; theaters: the theaters.json list; year: the recap year.
// theaterCard: which card 5 to show. By default the short sample gets 5b Theater Fan (one
// theater) and the long one 5a Theaters (the map); 'theaters' gives the short sample the two
// shortest-named theaters near each other, and 'theater-fan' puts the whole long sample at
// the longest-named theater, so both cards can be checked with short and long text.
export function sampleTickets(kind, { films, theaters, year, today, theaterCard }) {
  const inYear = films.filter((f) => f.releaseDate?.startsWith(String(year)) && f.releaseDate <= today && f.runtime);
  const byLength = [...inYear].sort((a, b) => a.title.length - b.title.length || a.title.localeCompare(b.title));
  const placed = theaters.filter((t) => t.lat != null && !t.closed);
  const rows = [];
  const row = (film, theater, date, extra = '') => rows.push({
    rawTitle: film.title + extra, date, time: '19:00', theater: theater.name,
    ticketCount: 1, aList: false, entourage: false, refunded: false, source: `sample-${kind}`,
  });

  if (kind === 'short') {
    // 3 movies with the shortest titles, at the theater with the shortest name; the first is
    // a Q&A (the shortest special showing label) so the Special card shows up too.
    const byName = [...placed].sort((a, b) => a.name.length - b.name.length || a.name.localeCompare(b.name));
    let spots = [byName[0]];
    if (theaterCard === 'theaters') {
      const pair = byName.flatMap((a, i) => byName.slice(i + 1, i + 60).map((b) => [a, b]))
        .find(([a, b]) => milesBetween({ lat: a.lat, lon: a.lon }, { lat: b.lat, lon: b.lon }) < 25 && milesBetween({ lat: a.lat, lon: a.lon }, { lat: b.lat, lon: b.lon }) >= 0.05);
      if (pair) spots = [pair[0], pair[1], pair[0]];
    }
    byLength.slice(0, 3).forEach((f, i) => row(f, spots[i % spots.length], laterOf(f.releaseDate, `${year}-0${3 + i * 3}-14`, today), i === 0 ? ' Q&A' : ''));
    return { rows, settings: { name: 'Al', period: 'calendar', aList: false, aListTouched: true } };
  }

  // Long: the 30 longest titles, each seen twice, spread over the longest-named theaters
  // near Universal CityWalk, with every kind of special showing.
  const home = placed.find((t) => /citywalk/i.test(t.name)) ?? placed[0];
  const near = placed
    .filter((t) => t !== home && milesBetween({ lat: home.lat, lon: home.lon }, { lat: t.lat, lon: t.lon }) < 40)
    .sort((a, b) => b.name.length - a.name.length)
    // Skip old-name copies of the same building (they sit at the same spot).
    .filter((t, i, all) => !all.slice(0, i).some((o) => milesBetween({ lat: o.lat, lon: o.lon }, { lat: t.lat, lon: t.lon }) < 0.05)
      && milesBetween({ lat: home.lat, lon: home.lon }, { lat: t.lat, lon: t.lon }) >= 0.05)
    .slice(0, 7);
  const longest = [...placed].sort((a, b) => b.name.length - a.name.length)[0];
  const spots = theaterCard === 'theater-fan' ? [longest] : [home, home, home, ...near];
  byLength.slice(-30).reverse().forEach((f, i) => {
    const d1 = laterOf(f.releaseDate, f.releaseDate, today);
    row(f, spots[i % spots.length], d1, i < SPECIALS.length ? SPECIALS[i] : '');
    const second = new Date(`${d1}T12:00:00Z`);
    second.setUTCDate(second.getUTCDate() + 6);
    if (iso(second) <= today) row(f, spots[(i + 3) % spots.length], iso(second));
  });
  return { rows, settings: { name: 'Maximiliana-Josephine', period: 'calendar', aList: true, aListTouched: true } };
}

const laterOf = (a, b, today) => {
  const d = a > b ? a : b;
  return d > today ? today : d;
};

// What tickets can't force: the shortest or longest type and badges.
export function applySampleExtremes(recap, kind) {
  const y = recap.cards.types;
  if (kind === 'short') {
    y.type = { id: 'hags', name: 'HAGS', text: 'Hi.' };
    y.badges = [];
  } else {
    // The type with the longest text, shown with its own text (owner, Dec 10: a name and text
    // from different types made no sense). Every type with every name length is in Figma.
    y.type = {
      id: 'i-want-that-giftcard',
      name: 'Focused on that Credit',
      text: "You've earned $50 to spend at the Focus Features shop. Get that extra $50 by seeing Robert Eggers' lighthearted Christmas film, Werwulf.",
    };
    y.badges = [
      { id: 'burbank', label: 'Burbank Trinity' },
      { id: 'odyssey', label: 'As Nolan Truly Intended' },
      { id: 'week', label: 'Saw 4+ films in one week' },
      { id: 'out-of-state', label: 'Saw a movie outside CA and NY' },
      { id: 'ringleader', label: 'The Ringleader' },
      { id: 'kips-bay', label: 'Went to the Kips Bay AMC before it closed' },
    ];
  }
  return recap;
}
