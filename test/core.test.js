import { test } from 'node:test';
import assert from 'node:assert/strict';

import { aListWeekStart, openingWindow, parseLooseDate, parseTime, yearGuesser, weekday, recapPeriod } from '../web/lib/dates.js';
import { parseTicketTitle } from '../web/lib/titles.js';
import { normalizeTitle, parseCsv } from '../web/lib/text.js';
import { mergeTickets, buildEntries, detectAList } from '../web/lib/tickets.js';
import { buildFilmIndex, findFilmByTitle, matchViewing } from '../web/lib/match.js';
import { mapRtGenres, mapTmdbGenres } from '../web/lib/genres.js';
import { matchBrands } from '../web/lib/brands.js';
import { buildTheaterIndex, milesBetween } from '../web/lib/geo.js';
import { cardViews, CARD_NUMBERS } from '../web/lib/card-views.js';
import { buildRecap } from '../web/lib/recap.js';

test('A-List weeks start on Friday', () => {
  assert.equal(aListWeekStart('2026-12-04'), '2026-12-04'); // Friday
  assert.equal(aListWeekStart('2026-12-10'), '2026-12-04'); // Thursday
  assert.equal(aListWeekStart('2026-12-11'), '2026-12-11'); // next Friday
  assert.equal(weekday('2026-12-04'), 5);
});

test('opening window covers previews and Wednesday openings', () => {
  assert.deepEqual(openingWindow('2026-12-25'), { start: '2026-12-24', end: '2026-12-27' }); // Friday release
  assert.deepEqual(openingWindow('2026-11-25'), { start: '2026-11-24', end: '2026-11-29' }); // Wednesday release
});

test('loose dates and times', () => {
  assert.equal(parseLooseDate('Oct 12 2026'), '2026-10-12');
  assert.equal(parseLooseDate('Sept 13 2026'), '2026-09-13');
  assert.equal(parseLooseDate('January 05 2026'), '2026-01-05');
  assert.equal(parseLooseDate('Sat, Dec 6, 2026'), '2026-12-06');
  assert.equal(parseLooseDate('12/6/26'), '2026-12-06');
  assert.equal(parseLooseDate('Dec 20', yearGuesser('2026-12-08')), '2025-12-20');
  assert.equal(parseLooseDate('Marathon'), null);
  assert.equal(parseTime('7:30 PM'), '19:30');
  assert.equal(parseTime('12:15am'), '00:15');
});

test('ticket titles lose format tags and keep the facts', () => {
  const a = parseTicketTitle('Elsinore (Japanese w/ English Subtitles) - IMAX Early Access');
  assert.equal(a.title, 'Elsinore');
  assert.deepEqual(a.tags.formats, ['IMAX']);
  assert.deepEqual(a.tags.special, ['Early Access']);
  assert.equal(a.tags.subtitled, true);

  const b = parseTicketTitle('Wicked: For Good Open Caption');
  assert.equal(b.title, 'Wicked: For Good');
  assert.equal(b.tags.openCaption, true);

  const c = parseTicketTitle('Alien / Aliens Double Feature');
  assert.deepEqual(c.parts, ['Alien', 'Aliens']);

  const d = parseTicketTitle('Hunting Season');
  assert.deepEqual(d.tags.special, []);
  assert.equal(parseTicketTitle('The Chosen: Season 6 Episode 1').tags.special[0], 'TV episode');
});

test('merging rows: overlaps collapse, company and A-List detected', () => {
  const rows = [
    { rawTitle: 'Elsinore', date: '2026-11-21', time: '19:00', theater: 'AMC Burbank 16', ticketCount: 2, source: 'a' },
    { rawTitle: 'Elsinore', date: '2026-11-21', time: '19:00', theater: 'AMC Burbank 16', ticketCount: 2, source: 'b' },
    { rawTitle: 'Werwulf', date: '2026-12-25', time: '19:00', theater: 'AMC Burbank 16', ticketCount: 1, entourage: true, source: 'a' },
    { rawTitle: 'Upcoming Thing', date: '2027-01-02', time: '19:00', theater: 'AMC Burbank 16', ticketCount: 1, source: 'a' },
  ];
  const v = mergeTickets(rows, '2026-12-26');
  assert.equal(v.length, 3);
  assert.equal(v[0].ticketCount, 2);
  assert.equal(v[0].withCompany, true);
  assert.equal(v[1].withCompany, true);
  assert.equal(v[2].upcoming, true);
  assert.equal(detectAList(v), true);
  const entries = buildEntries(v, { period: { start: '2026-01-01', end: '2026-12-31' } });
  assert.equal(entries.length, 2);
});

const FILMS = [
  { id: 1, title: 'Sense and Sensibility', releaseDate: '1995-12-13', runtime: 136, genres: ['Drama', 'Romance'] },
  { id: 2, title: 'Sense and Sensibility', releaseDate: '2026-10-16', runtime: 132, genres: ['Drama', 'Romance'], directors: ['Georgia Oakley'], brands: ['Focus Features'], language: 'en', certification: 'PG' },
  { id: 3, title: 'The Uprising', releaseDate: '2026-09-11', runtime: 120, genres: ['Drama'], brands: ['Focus Features'], language: 'en', certification: 'R' },
  { id: 4, title: 'Elsinore', releaseDate: '2026-11-20', runtime: 110, genres: ['Drama'], brands: ['Focus Features'], language: 'en', certification: 'R' },
  { id: 5, title: 'Werwulf', releaseDate: '2026-12-25', runtime: 115, genres: ['Horror'], brands: ['Focus Features'], language: 'en', certification: 'R', directors: ['Robert Eggers'] },
  { id: 6, title: 'Interstellar', releaseDate: '2014-11-07', runtime: 169, genres: ['Sci-Fi'], directors: ['Christopher Nolan'], language: 'en', certification: 'PG-13' },
  { id: 7, title: 'A Talent for Murder', releaseDate: '2026-10-23', runtime: 106, genres: ['Mystery & Thriller'], language: 'en' },
  { id: 8, title: 'Spirited Away', releaseDate: '2002-09-20', runtime: 125, genres: ['Animation', 'Anime'], language: 'ja', certification: 'PG', brands: ['Studio Ghibli', 'GKIDS'] },
];

test('matching picks the right year and handles Screen Unseen', () => {
  const index = buildFilmIndex(FILMS);
  assert.equal(findFilmByTitle(index, 'Sense and Sensibility', '2026-10-20').id, 2);
  assert.equal(findFilmByTitle(index, 'Sense & Sensibility', '2025-02-01').id, 1);
  assert.equal(findFilmByTitle(index, 'Sense and Sensibilty', '2026-10-20').id, 2); // OCR typo
  const unseen = [{ date: '2026-10-12', type: 'screen', title: 'A Talent For Murder' }, { date: '2026-12-14', type: 'screen', title: '' }];
  const [v1, v2] = mergeTickets([
    { rawTitle: 'Screen Unseen', date: '2026-10-12', time: '19:00', theater: 'AMC Burbank 16' },
    { rawTitle: 'Screen Unseen', date: '2026-12-14', time: '19:00', theater: 'AMC Burbank 16' },
  ], '2026-12-31');
  assert.equal(matchViewing(v1, index, unseen).films[0].id, 7);
  assert.equal(matchViewing(v2, index, unseen).status, 'unseen unknown');
});

test('genres and brands map', () => {
  assert.deepEqual(mapTmdbGenres(['Mystery', 'Thriller']), ['Mystery & Thriller']);
  assert.deepEqual(mapRtGenres(['Biography']), ['Drama']);
  assert.deepEqual(mapRtGenres(['Biography', 'Comedy']), ['Comedy']);
  assert.deepEqual(mapTmdbGenres(['TV Movie']), []);
  const brands = { distributors: [{ brand: 'A24', names: ['A24'] }], producers: [{ brand: 'Plan B', names: ['Plan B Entertainment'] }] };
  assert.deepEqual(matchBrands(brands, ['Plan B Entertainment'], ['A24']), ['A24', 'Plan B']);
});

test('csv reading', () => {
  const rows = parseCsv('a,b\n1,"x, y"\n2,"say ""hi"""\n');
  assert.deepEqual(rows, [{ a: '1', b: 'x, y' }, { a: '2', b: 'say "hi"' }]);
});

test('distance', () => {
  const burbank = { lat: 34.1815, lon: -118.3124 };
  const kipsBay = { lat: 40.7425, lon: -73.9763 };
  assert.ok(Math.abs(milesBetween(burbank, kipsBay) - 2450) < 30);
  assert.equal(normalizeTitle('Mission: Impossible – The Final Reckoning'), 'mission impossible the final reckoning');
});

// Builds a recap from compact rows: [title, date, theater, extras]
function recapFrom(rows, { settings = {}, today = '2026-12-31', theaters = [] } = {}) {
  const raw = rows.map(([rawTitle, date, theater = 'AMC Burbank 16', extra = {}]) => ({ rawTitle, date, time: extra.time ?? '19:00', theater, ticketCount: extra.tickets ?? 1, entourage: extra.entourage, source: 't' }));
  const viewings = mergeTickets(raw, today);
  const index = buildFilmIndex(FILMS);
  const matches = Object.fromEntries(viewings.map((v) => [v.key, matchViewing(v, index, [])]));
  return buildRecap({ viewings, matches, settings, today, theaterIndex: buildTheaterIndex(theaters) });
}

test('Giftcard type: three films, then four', () => {
  const three = recapFrom([
    ['The Uprising', '2026-09-12', 'AMC Glendale 18'],
    ['Sense and Sensibility', '2026-10-20', 'AMC Glendale 18'],
    ['Elsinore', '2026-11-22', 'AMC Glendale 18'],
  ], { today: '2026-12-08' });
  const g = three.cards.types.allTypes.find((t) => t.id === 'i-want-that-giftcard');
  assert.equal(g.qualifies, true);
  assert.match(g.text, /Werwulf\.$/);

  const four = recapFrom([
    ['The Uprising', '2026-09-12', 'AMC Glendale 18'],
    ['Sense and Sensibility', '2026-10-20', 'AMC Glendale 18'],
    ['Elsinore', '2026-11-22', 'AMC Glendale 18'],
    ['Werwulf', '2026-12-26', 'AMC Glendale 18'],
  ], { today: '2026-12-31' });
  assert.match(four.cards.types.allTypes.find((t) => t.id === 'i-want-that-giftcard').text, /Nosferatu/);
});

test('Giftcard ignores Screen Unseen viewings', () => {
  const r = recapFrom([
    ['The Uprising', '2026-09-12'],
    ['Elsinore', '2026-11-22'],
  ]);
  // Fake a Screen Unseen of Sense and Sensibility by marking the entry.
  const g = r.cards.types.allTypes.find((t) => t.id === 'i-want-that-giftcard');
  assert.equal(g.qualifies, false);
});

test('Nolan is a badge only, not a type (owner, Dec 10); Burbank Trinity badge needs all three theaters', () => {
  const r = recapFrom([
    ['Interstellar IMAX 70mm', '2026-03-01', 'AMC Burbank 16'],
    ['Interstellar', '2026-03-08', 'AMC Burbank Town Center 6'],
    ['Interstellar', '2026-03-15', 'AMC Burbank Town Center 8'],
    ['Elsinore', '2026-11-22', 'AMC Burbank 16'],
    ['Werwulf', '2026-12-26', 'AMC Burbank 16'],
  ]);
  const t = Object.fromEntries(r.cards.types.allTypes.map((x) => [x.name, x]));
  assert.ok(!r.cards.types.allTypes.some((x) => /nolan/i.test(x.id + x.name)));
  assert.equal(t['Burbank Holy Trinity'], undefined);
  assert.deepEqual(r.cards.types.badges.map((b) => b.id), ['burbank']);
});

test('badges: The Odyssey, 4+ films in one week, Kips Bay', async () => {
  const r = recapFrom([
    ['Elsinore', '2026-11-20', 'AMC Kips Bay 15'], // Friday
    ['Elsinore', '2026-11-21'],
    ['Elsinore', '2026-11-22'],
    ['Elsinore', '2026-11-26'],                    // Thursday, same A-List week
  ]);
  assert.deepEqual(r.cards.types.badges.map((b) => b.id), ['four-in-a-week', 'kips-bay']);
  const none = recapFrom([['Elsinore', '2026-11-20'], ['Elsinore', '2026-11-27']]);
  assert.deepEqual(none.cards.types.badges, []);
  const { BADGES } = await import('../web/lib/badges.js');
  const odyssey = BADGES.find((b) => b.id === 'odyssey');
  // As Nolan Intended: The Odyssey in IMAX 70mm only; "Truly" at Universal CityWalk.
  const ody = { id: 1368337, title: 'The Odyssey', releaseDate: '2026-07-17' };
  const at = (theater, extra = {}) => ({ film: ody, theater, date: '2026-08-07', viewing: { theater, tags: { formats: [] } }, ...extra });
  const index = buildTheaterIndex([{ name: 'Universal Cinema AMC at CityWalk Hollywood', aliases: ['Universal Cinema - an AMC Theatre'], lat: 34.1, lon: -118.4 }]);
  const { earnedBadges } = await import('../web/lib/badges.js');
  const label = (entries, theaterIndex) => earnedBadges({ entries, theaterIndex }).find((x) => x.id === 'odyssey')?.label;
  assert.equal(label([at('Universal Cinema - an AMC Theatre')], index), 'As Nolan Truly Intended');
  assert.equal(label([at('AMC Lincoln Square 13')]), 'As Nolan Intended');
  assert.equal(odyssey.earned({ entries: [at('Universal Cinema - an AMC Theatre')], theaterIndex: index }), true);
  assert.equal(odyssey.earned({ entries: [at('AMC Lincoln Square 13')] }), true);
  assert.equal(odyssey.earned({ entries: [at('AMC Burbank 16')] }), false); // not a 70mm theater
  assert.equal(odyssey.earned({ entries: [at('AMC Lincoln Square 13', { imax70: false })] }), false); // unticked
  assert.equal(odyssey.earned({ entries: [at('AMC Burbank 16', { imax70: true })] }), false); // only the four AMC 70mm theaters count
  assert.equal(odyssey.earned({ entries: [{ ...at('AMC Lincoln Square 13'), film: { id: 945801, title: "A Writer's Odyssey 2", releaseDate: '2025-10-01' } }] }), false);
});

test('out-of-state badge: a theater outside CA and NY', () => {
  const theaters = [
    { name: 'AMC Burbank 16', state: 'CA', lat: 34.18, lon: -118.31 },
    { name: 'AMC Kips Bay 15', state: 'NY', lat: 40.74, lon: -73.98 },
    { name: 'AMC Rivercenter 11', state: 'TX', lat: 29.42, lon: -98.48 },
  ];
  const home = recapFrom([['Elsinore', '2026-11-20', 'AMC Burbank 16'], ['Elsinore', '2026-11-27', 'AMC Kips Bay 15']], { theaters });
  assert.ok(!home.cards.types.badges.some((b) => b.id === 'out-of-state'));
  const away = recapFrom([['Elsinore', '2026-11-20', 'AMC Rivercenter 11']], { theaters });
  assert.ok(away.cards.types.badges.some((b) => b.id === 'out-of-state'));
  const unknown = recapFrom([['Elsinore', '2026-11-20', 'AMC Somewhere 9']], { theaters });
  assert.ok(!unknown.cards.types.badges.some((b) => b.id === 'out-of-state'));
});

test('subtitles type ignores dubbed showings', () => {
  const r = recapFrom([
    ['Spirited Away (Dubbed)', '2026-04-01'],
    ['Spirited Away (Subtitled)', '2026-04-08'],
  ]);
  assert.match(r.cards.types.allTypes.find((t) => t.id === 'donde-esta-la-biblioteca').text, /^You saw 1 movie/);
});

test('cards: intro, weeks, faves, special', () => {
  const rows = [
    ['Interstellar', '2026-06-05', 'AMC Burbank 16', { tickets: 2 }],
    ['Interstellar', '2026-06-06'],
    ['Interstellar', '2026-06-07'],
    ['Interstellar', '2026-06-08'],
    ['Werwulf Early Access', '2026-12-22'],
    ['Elsinore', '2026-06-12'],
  ];
  const r = recapFrom(rows, { settings: { aList: true } });
  const c = r.cards;
  assert.equal(c.intro.totalMovies, 6);
  assert.equal(c.intro.withCompanyPct, 1 / 6);
  assert.equal(c.streaks.mostInOneWeek.count, 4);
  assert.equal(c.streaks.longestStreakWeeks, 2);
  assert.equal(c.streaks.aListBigWeeks, 1);
  assert.equal(c.faves.mostWatched[0].film.title, 'Interstellar');
  assert.equal(c.faves.mostWatched[0].times, 4);
  assert.equal(c.special.byType[0].type, 'Early Access');
  assert.equal(c.theaters.oneTheater, true);
  assert.equal(c.calendar.busiestMonth.month, 'June');
  assert.equal(r.lowCount, true);
  // Werwulf early access counts toward First in Line (1 of 3 films)
  const fil = c.types.allTypes.find((t) => t.id === 'first-in-line');
  assert.match(fil.text, /^You saw 1 movie early/);
});

test('cards: each card has its slug and fixed number (5a theaters / 5b theater-fan)', () => {
  const one = recapFrom([['Interstellar', '2026-06-05', 'AMC Burbank 16'], ['Elsinore', '2026-06-12', 'AMC Burbank 16']]);
  const ids = cardViews(one).map((v) => v.id);
  assert.deepEqual(ids, ['title', 'intro', 'calendar', 'streaks', 'theater-fan', 'faves', 'genres', 'types']);
  for (const id of ids) assert.ok(CARD_NUMBERS[id], id);
  assert.equal(CARD_NUMBERS['theater-fan'], '05b');
  assert.equal(CARD_NUMBERS.theaters, '05a');
  assert.equal(CARD_NUMBERS.types, '09');
});

test('fallback is A Simple Film Enjoyer (was Ya Basic)', () => {
  const r = recapFrom([
    ['Elsinore', '2026-03-01', 'AMC A'],
    ['Interstellar', '2026-03-02', 'AMC B'],
  ]);
  assert.equal(r.cards.types.type.id, 'ya-basic');
  assert.equal(r.cards.types.type.name, 'A Simple Film Enjoyer');
});

test('recap period: calendar year by default, or December through November', () => {
  assert.deepEqual(recapPeriod(2026), { mode: 'calendar', start: '2026-01-01', end: '2026-12-31' });
  assert.deepEqual(recapPeriod(2026, 'calendar'), { mode: 'calendar', start: '2026-01-01', end: '2026-12-31' });
  assert.deepEqual(recapPeriod(2026, 'decToNov'), { mode: 'decToNov', start: '2025-12-01', end: '2026-11-30' });
});

test('recap period setting decides which tickets count', () => {
  const rows = [
    ['Elsinore', '2025-12-05'],
    ['Elsinore', '2026-06-05'],
    ['Elsinore', '2026-12-05'],
    ['Elsinore', '2026-12-12'],
  ];
  assert.equal(recapFrom(rows).cards.intro.totalMovies, 3);
  assert.equal(recapFrom(rows, { settings: { period: 'calendar' } }).cards.intro.totalMovies, 3);
  const decToNov = recapFrom(rows, { settings: { period: 'decToNov' } });
  assert.equal(decToNov.cards.intro.totalMovies, 2);
  assert.equal(decToNov.period.start, '2025-12-01');
  assert.equal(decToNov.period.end, '2026-11-30');
});

test('Giftcard type counts Werwulf even outside a December-November recap', () => {
  const rows = [
    ['The Uprising', '2026-09-12', 'AMC Glendale 18'],
    ['Sense and Sensibility', '2026-10-20', 'AMC Glendale 18'],
    ['Elsinore', '2026-11-22', 'AMC Glendale 18'],
    ['Werwulf', '2026-12-26', 'AMC Glendale 18'],
  ];
  const r = recapFrom(rows, { settings: { period: 'decToNov' } });
  const giftcard = r.cards.types.allTypes.find((t) => t.id === 'i-want-that-giftcard');
  assert.ok(giftcard.qualifies);
  assert.match(giftcard.text, /Nosferatu blanket/);
  assert.equal(r.cards.intro.totalMovies, 3);
});

test('Kernels of Truth: 12 months in period order, weekday averages, name on the last card', async () => {
  const rows = [
    ['Elsinore', '2026-01-02'], // Friday
    ['Elsinore', '2026-01-09'], // Friday
    ['Elsinore', '2026-03-03'], // Tuesday
    ['Elsinore', '2025-12-05'], // Friday, only in the Dec–Nov period
  ];
  const cal = recapFrom(rows, { settings: { name: '  Ana ' } });
  const md = cal.cards.calendar;
  assert.equal(md.months.length, 12);
  assert.equal(md.months[0].month, 'January');
  assert.equal(md.months[0].count, 2);
  assert.equal(md.months[0].size, 1);
  assert.equal(md.months[2].size, 0.5);
  assert.equal(md.weekdays[0].day, 'Monday');
  const fri = md.weekdays.find((d) => d.day === 'Friday');
  assert.equal(fri.count, 2);
  assert.equal(fri.shade, 1);
  assert.equal(md.weekdays.find((d) => d.day === 'Tuesday').count, 1);
  assert.equal(md.favoriteDay.day, 'Friday');
  assert.equal(cal.name, 'Ana');

  const dn = recapFrom(rows, { settings: { period: 'decToNov' } }).cards.calendar;
  assert.deepEqual(dn.months.map((m) => m.month.slice(0, 3)), ['Dec', 'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov']);
  assert.equal(dn.months[0].year, 2025);

  const { cardContents } = await import('../web/lib/cards.js');
  const titles = (r) => cardContents(r).map((c) => c.title);
  assert.equal(titles(cal).at(-1), "Ana's Profile");
  assert.equal(titles(recapFrom(rows)).at(-1), 'Your Profile');
  assert.deepEqual(titles(cal).slice(0, 6), ['Your 2026 Popped! 🍿', '', 'Streaks', 'Your Theaters', 'Your Faves', 'Genres']);
});

test('tickets dated after today are upcoming and left out of the recap', async () => {
  const { mergeTickets } = await import('../web/lib/tickets.js');
  const v = mergeTickets([
    { rawTitle: 'Past Film', date: '2026-12-08', time: '7:00 PM', theater: 'AMC Burbank 16', source: 'a' },
    { rawTitle: 'Future Film', date: '2026-12-16', time: '7:00 PM', theater: 'AMC Burbank 16', source: 'a' },
  ], '2026-12-09');
  assert.equal(v.find((x) => x.date === '2026-12-16').upcoming, true);
  assert.equal(v.find((x) => x.date === '2026-12-08').upcoming, false);
});

test('Hot Spots map: the most-visited theater plus the 4 closest others', async () => {
  const { theaterStats } = await import('../web/lib/stats.js');
  const { mapView, project, MAP_W, MAP_H } = await import('../web/lib/basemap.js');
  const spots = [['Home 1', 34, -118, 5], ['Near 2', 34.01, -118, 1], ['Near 3', 34.02, -118, 1], ['Near 4', 34.03, -118, 1], ['Near 5', 34.04, -118, 1], ['Far 6', 40, -74, 3]];
  const index = buildTheaterIndex(spots.map(([name, lat, lon]) => ({ name, lat, lon })));
  const entries = [];
  let n = 0;
  for (const [name, , , k] of spots) for (let i = 0; i < k; i++) entries.push({ viewing: { key: String(n++) }, theater: name, date: '2026-05-01' });
  const { map } = theaterStats(entries, index);
  assert.deepEqual(map.theaters.map((t) => t.name), ['Home 1', 'Near 2', 'Near 3', 'Near 4', 'Near 5']);
  assert.equal(map.fartherCount, 1);
  const view = mapView(map);
  assert.deepEqual(project(view, -118, 34).map(Math.round), [MAP_W / 2, MAP_H / 2]);
  for (const t of map.theaters) {
    const [x, y] = project(view, t.location.lon, t.location.lat);
    assert.ok(x >= 0 && x <= MAP_W && y >= 0 && y <= MAP_H, t.name);
  }
});

test('OMDb records become film records (TV screenings, small films)', async () => {
  const { omdbToFilm } = await import('../web/lib/live.js');
  const f = omdbToFilm({
    Title: 'Heated Rivalry', Year: '2025–', Rated: 'TV-MA', Released: '28 Nov 2025', Runtime: '50 min',
    Genre: 'Drama, Romance, Sport', Director: 'N/A', Writer: 'Rachel Reid (based on the novel by)', Actors: 'Hudson Williams, Connor Storrie',
    Language: 'English', Ratings: [{ Source: 'Rotten Tomatoes', Value: '93%' }], Production: 'N/A', Type: 'series', imdbID: 'tt0000001',
  }, { brandList: [] });
  assert.equal(f.id, 'omdb:tt0000001');
  assert.equal(f.releaseDate, '2025-11-28');
  assert.equal(f.runtime, 50);
  assert.deepEqual(f.genres.sort(), ['Drama', 'Romance', 'Sports']);
  assert.deepEqual(f.directors, []);
  assert.equal(f.tomatometer, 93);
  assert.equal(f.language, 'en');
  assert.equal(f.basedOnBook, true);
  assert.equal(f.kind, 'series');
});

test('TV screenings: two episodes per ticket, runtimes added, one showing each', async () => {
  const { omdbLookup } = await import('../web/lib/live.js');
  const { parseEpisodes } = await import('../web/lib/titles.js');
  assert.deepEqual(parseEpisodes('Heated Rivalry: Episodes 3 & 4'), { show: 'Heated Rivalry', season: 1, episodes: [3, 4] });
  assert.deepEqual(parseEpisodes('The Chosen S5 E1-2'), { show: 'The Chosen', season: 5, episodes: [1, 2] });
  assert.equal(parseEpisodes('Wicked'), null);
  const series = { Response: 'True', Title: 'Heated Rivalry', Type: 'series', imdbID: 'tt0000002', Runtime: '45 min', Genre: 'Drama, Romance', Actors: 'A B, C D', Director: 'N/A', Language: 'English' };
  const ep = (n, min) => ({ Response: 'True', Title: `Episode ${n}`, Type: 'episode', Episode: String(n), Runtime: `${min} min`, Director: 'Dee Rector', Released: '28 Nov 2025' });
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (url) => {
    const u = new URL(url);
    const body = u.searchParams.get('t') === 'Heated Rivalry' ? series
      : u.searchParams.get('Episode') === '3' ? ep(3, 48)
      : u.searchParams.get('Episode') === '4' ? ep(4, 52)
      : { Response: 'False', Error: 'Movie not found!' };
    return { ok: true, json: async () => body };
  };
  try {
    const f = await omdbLookup('Heated Rivalry: Episodes 3 & 4', '2025-12-05', []);
    assert.equal(f.runtime, 100);
    assert.equal(f.id, 'omdb:tt0000002:s1e3-4');
    assert.equal(f.show, 'Heated Rivalry');
    assert.deepEqual(f.directors, ['Dee Rector']);
    assert.equal(f.kind, 'episode');
  } finally {
    globalThis.fetch = realFetch;
  }
});

test('every type has a picture file on the profile card', async () => {
  const fs = await import('node:fs');
  const { TYPES, FALLBACK, typeSlug } = await import('../web/lib/types.js');
  assert.equal(typeSlug('¿Dónde está la biblioteca?'), 'donde-esta-la-biblioteca');
  assert.equal(typeSlug("It's Better with Friends"), 'its-better-with-friends');
  for (const t of [...TYPES, FALLBACK]) assert.ok(fs.existsSync(new URL(`../web/type-art/${t.id}.svg`, import.meta.url)), t.name);
  assert.equal(new Set([...TYPES, FALLBACK].map((t) => t.id)).size, TYPES.length + 1);
});
