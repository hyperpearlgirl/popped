// Popped genres, their card lines, and how Rotten Tomatoes and TMDB genres map to them.

export const GENRES = [
  { name: 'Action', line: '💥💥💥', rt: ['Action'], tmdb: ['Action'] },
  { name: 'Adventure', line: 'Are you ready for this?', rt: ['Adventure'], tmdb: ['Adventure'] },
  { name: 'Animation', line: "That's all, folks!", rt: ['Animation'], tmdb: ['Animation'] },
  { name: 'Anime', line: 'コレハニホンゴノランダムナブンデス。', rt: ['Anime'], tmdb: [] },
  { name: 'Comedy', line: 'Yeah, yeah, laugh it up.', rt: ['Comedy'], tmdb: ['Comedy'] },
  { name: 'Crime', line: 'Do you have an alibi?', rt: ['Crime'], tmdb: ['Crime'] },
  { name: 'Documentary', line: 'You can handle the truth!', rt: ['Documentary'], tmdb: ['Documentary'] },
  { name: 'Drama', line: 'Somehow, heartbreak feels good in a place like this.', rt: ['Drama'], tmdb: ['Drama'] },
  { name: 'Faith & Spiritual', line: '🙏 Amen.', rt: ['Faith & Spiritual'], tmdb: [] },
  { name: 'Fantasy', line: 'We come to this place for magic.', rt: ['Fantasy'], tmdb: ['Fantasy'] },
  { name: 'Holiday', line: 'Ho ho ho!', rt: ['Holiday'], tmdb: [] },
  { name: 'Horror', line: 'You seem well-adjusted.', rt: ['Horror'], tmdb: ['Horror'] },
  { name: 'Kids & Family', line: 'Aww, how sweet!', rt: ['Kids & Family'], tmdb: ['Family'] },
  { name: 'LGBTQ+', line: '🌈', rt: ['LGBTQ+'], tmdb: [] },
  { name: 'Music & Musical', line: 'Sound you can feel.', rt: ['Music', 'Musical'], tmdb: ['Music'] },
  { name: 'Mystery & Thriller', line: "They'll keep you guessing.", rt: ['Mystery & Thriller'], tmdb: ['Mystery', 'Thriller'] },
  { name: 'Romance', line: 'Love 💕 is in the air', rt: ['Romance'], tmdb: ['Romance'] },
  { name: 'Sci-Fi', line: "Going somewhere you've never been before?", rt: ['Sci-Fi'], tmdb: ['Science Fiction'] },
  { name: 'Sports', line: 'One, two, hike!', rt: ['Sports'], tmdb: [] },
  { name: 'War', line: 'Hi Dad.', rt: ['War'], tmdb: ['War'] },
  { name: 'Western', line: 'Yee-haw 🤠', rt: ['Western'], tmdb: ['Western'] },
];

// Tags that are ignored. If nothing else is left, the film counts as Drama.
const FALLS_BACK_TO_DRAMA = ['Biography', 'History'];

const byName = new Map(GENRES.map((g) => [g.name, g]));
const fromRt = new Map(GENRES.flatMap((g) => g.rt.map((r) => [r.toLowerCase(), g.name])));
const fromTmdb = new Map(GENRES.flatMap((g) => g.tmdb.map((t) => [t.toLowerCase(), g.name])));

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
