// Popped genres, their card lines, and how Rotten Tomatoes and TMDB genres map to them.

export const GENRES = [
  { name: 'Action', plural: 'action films', line: '💥💥💥', rt: ['Action'], tmdb: ['Action'] },
  { name: 'Adventure', plural: 'adventure films', line: 'Are you ready for this?', rt: ['Adventure'], tmdb: ['Adventure'] },
  { name: 'Animation', plural: 'animated films', line: "That's all, folks!", rt: ['Animation'], tmdb: ['Animation'] },
  { name: 'Anime', plural: 'anime', line: 'コレハニホンゴノランダムナブンデス。', rt: ['Anime'], tmdb: [] },
  { name: 'Comedy', plural: 'comedies', line: 'Yeah, yeah, laugh it up.', rt: ['Comedy'], tmdb: ['Comedy'] },
  { name: 'Crime', plural: 'crime films', line: 'Do you have an alibi?', rt: ['Crime'], tmdb: ['Crime'] },
  { name: 'Documentary', plural: 'documentaries', line: 'You can handle the truth!', rt: ['Documentary'], tmdb: ['Documentary'] },
  { name: 'Drama', plural: 'dramas', line: 'Somehow, heartbreak feels good in a place like this.', rt: ['Drama'], tmdb: ['Drama'] },
  { name: 'Faith & Spiritual', plural: 'faith and spiritual films', line: '🙏 Amen.', rt: ['Faith & Spiritual'], tmdb: [] },
  { name: 'Fantasy', plural: 'fantasy films', line: 'We come to this place for magic.', rt: ['Fantasy'], tmdb: ['Fantasy'] },
  { name: 'Holiday', plural: 'holiday films', line: 'Ho ho ho!', rt: ['Holiday'], tmdb: [] },
  { name: 'Horror', plural: 'horror films', line: 'You seem well-adjusted.', rt: ['Horror'], tmdb: ['Horror'] },
  { name: 'Kids & Family', plural: 'kids and family films', line: 'Aww, how sweet!', rt: ['Kids & Family'], tmdb: ['Family'] },
  { name: 'LGBTQ+', plural: 'LGBTQ+ films', line: '🌈', rt: ['LGBTQ+'], tmdb: [] },
  { name: 'Music & Musical', plural: 'musicals and music films', line: 'Sound you can feel.', rt: ['Music', 'Musical'], tmdb: ['Music'] },
  { name: 'Mystery & Thriller', plural: 'mysteries and thrillers', line: "They'll keep you guessing.", rt: ['Mystery & Thriller'], tmdb: ['Mystery', 'Thriller'] },
  { name: 'Romance', plural: 'romances', line: 'Love 💕 is in the air', rt: ['Romance'], tmdb: ['Romance'] },
  { name: 'Sci-Fi', plural: 'sci-fi films', line: "Going somewhere you've never been before?", rt: ['Sci-Fi'], tmdb: ['Science Fiction'] },
  { name: 'Sports', plural: 'sports films', line: 'One, two, hike!', rt: ['Sports'], tmdb: [] },
  { name: 'War', plural: 'war films', line: 'Hi Dad.', rt: ['War'], tmdb: ['War'] },
  { name: 'Western', plural: 'westerns', line: 'Yee-haw 🤠', rt: ['Western'], tmdb: ['Western'] },
];

// Tags that are ignored. If nothing else is left, the film counts as Drama.
const FALLS_BACK_TO_DRAMA = ['Biography', 'History'];

const byName = new Map(GENRES.map((g) => [g.name, g]));
const fromRt = new Map(GENRES.flatMap((g) => g.rt.map((r) => [r.toLowerCase(), g.name])));
const fromTmdb = new Map(GENRES.flatMap((g) => g.tmdb.map((t) => [t.toLowerCase(), g.name])));

// Plural forms for "##% of the movies you saw were [plural]." Only westerns, dramas,
// and comedies are the owner's wording; the rest are draft.
export function genrePlural(name) {
  return byName.get(name)?.plural ?? String(name).toLowerCase();
}

export function genreLine(name) {
  return byName.get(name)?.line ?? '';
}

function mapWith(table, sourceGenres) {
  const out = new Set();
  let sawFallback = false;
  for (const raw of sourceGenres ?? []) {
    const key = String(raw).trim().toLowerCase();
    if (table.has(key)) out.add(table.get(key));
    else if (FALLS_BACK_TO_DRAMA.some((f) => f.toLowerCase() === key)) sawFallback = true;
  }
  if (out.size === 0 && sawFallback) out.add('Drama');
  return [...out];
}

export const mapRtGenres = (g) => mapWith(fromRt, g);
export const mapTmdbGenres = (g) => mapWith(fromTmdb, g);

// OMDb uses IMDb's genre names ("Sci-Fi", "Family", "Sport", "Mystery", …).
const OMDB_TO_RT = { family: 'Kids & Family', sport: 'Sports', mystery: 'Mystery & Thriller', thriller: 'Mystery & Thriller' };
export const mapOmdbGenres = (g) => mapWith(fromRt, (g ?? []).map((x) => OMDB_TO_RT[String(x).trim().toLowerCase()] ?? x));
