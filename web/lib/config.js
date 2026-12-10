// All the settings the owner is likely to change live in this file.

export const RECAP_YEAR = 2026;

// Shown on the review screen below this many movies.
export const MIN_MOVIES_FOR_BEST_RESULTS = 12;

// Browser-only TMDB key for live lookups of films not in the data file
// (re-releases, older films). This key is visible to anyone who reads the
// site's code. Use a separate key from the one in GitHub secrets.
export const TMDB_BROWSER_KEY = '478c47937904706d66aa9053e7cb64ce';
// OMDb key for the browser: used only when TMDB finds nothing (TV screenings, small films).
// Anyone can see it, like the TMDB key above. Empty = OMDb is skipped. Free keys allow
// 1,000 lookups a day for everyone combined; each user's results are saved, so a film is
// looked up once per person.
export const OMDB_BROWSER_KEY = '';

// Each type gets its own picture on the profile card (web/type-art/<type>.svg, placeholders
// for now). Off: the live site shows the dancing popcorn guy for every type. Local previews
// (Figma Make, npm run dev) always show the type pictures so they can be designed.
export const TYPE_ART = false;

// Google Apps Script web app URL for missing-movie and missing-theater reports.
// Leave empty to turn reports off.
export const REPORT_URL = '';

export const MAP_THEATERS = 5; // the home theater plus the 4 closest others the user went to
export const FAR_THEATER_MIN_MILES = 25;

// Moviegoer type thresholds. Adjust after real people use it.
export const THRESHOLDS = {
  aListLegendWeeks: 8,          // weeks with 4+ movies (A-List only)
  aListWeekMovies: 4,
  firstInLinePct: 0.40,         // share of films seen early or opening weekend
  a24Viewings: 10,
  withCompanyPct: 0.50,
  ringleaderTimes: 3,           // user placed 3x as many Entourage orders as anyone else (and 3+ orders)
  repeatFilms: 2,               // films seen 3+ times
  repeatTimes: 3,
  unseens: 3,
  nolanViewings: 3,
  bookFilms: 4,
  subtitledFilms: 5,
  privateRentals: 1,
  burbankViewings: 5,           // Burbank Trinity badge: viewings across the three
  homeTheaterPct: 0.70,
  summerPct: 0.50,              // must be over this
  familyRatedPct: 0.60,
  accessibilityViewings: 3,
  passportFilms: 3,
};

export const BURBANK_THEATERS = [
  'AMC Burbank 16',
  'AMC Burbank Town Center 6',
  'AMC Burbank Town Center 8',
];

export const KIPS_BAY_THEATER = 'AMC Kips Bay 15';

export const NOLAN = 'Christopher Nolan';

// The Odyssey (Christopher Nolan, US release July 17, 2026), for the As Nolan Intended badge.
export const ODYSSEY = { tmdbId: 1368337, title: 'The Odyssey', releaseDate: '2026-07-17' };

// AMC theaters that showed The Odyssey in true IMAX 70mm film (IMAX's list of 25 US theaters,
// July 2026; these are the only AMCs, confirmed by the owner Dec 9). Odyssey tickets here get a
// pre-checked "IMAX 70mm" box on the review screen that people can uncheck; no other theater counts.
export const IMAX_70MM_THEATERS = [
  'AMC Lincoln Square 13',
  'AMC Metreon 16',
  'AMC Rivercenter 11',
  'Universal Cinema AMC at CityWalk Hollywood',
];
// The one that gets "As Nolan Truly Intended" (owner, Dec 9).
export const ODYSSEY_TRULY_THEATER = 'Universal Cinema AMC at CityWalk Hollywood';

// Fall 2026 AMC & Focus Features Passport.
export const PASSPORT = {
  required: [
    { title: 'The Uprising', releaseDate: '2026-09-11' },
    { title: 'Sense and Sensibility', releaseDate: '2026-10-16' },
    { title: 'Elsinore', releaseDate: '2026-11-20' },
  ],
  bonus: { title: 'Werwulf', releaseDate: '2026-12-25' },
  // Hand-edited guess. After this date the "go see Werwulf" text changes.
  bonusLastDayInTheaters: '2027-02-15',
};

// Ticket title words that mark a special screening, and the type they map to.
export const SPECIAL_SCREENING_TYPES = [
  'Screen Unseen',
  'Scream Unseen',
  'Early Access',
  'Fan Event',
  'Fan Faves',
  'Sneak Peek',
  'Q&A',
  'Marathon',
  'Double Feature',
  'Private rental',
  'TV episode',
  'Other',
];
