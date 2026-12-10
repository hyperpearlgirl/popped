// Cleans ticket titles and records the tags found in them.
// Example: "Elsinore (Japanese w/ English Subtitles) - IMAX Early Access"
//   → title "Elsinore", formats ["IMAX"], special ["Early Access"], subtitled true

const FORMAT_TAGS = [
  ['IMAX 70mm', /\bimax\s*70\s*mm\b/i],
  ['IMAX', /\bimax(?:\s+with\s+laser)?\b/i],
  ['Dolby Cinema', /\bdolby(?:\s+cinema)?\b/i],
  ['PRIME', /\bPRIME(?:\s+at\s+AMC)?\b/],
  ['Laser at AMC', /\blaser\s+at\s+amc\b/i],
  ['RealD 3D', /\breal\s*d\s*3d\b/i],
  ['3D', /\b3d\b/i],
  ['70mm', /\b70\s*mm\b/i],
  ['35mm', /\b35\s*mm\b/i],
  ['ScreenX', /\bscreen\s*x\b/i],
  ['4DX', /\b4dx\b/i],
  ['D-BOX', /\bd-?box\b/i],
  ['XL at AMC', /\bxl\s+at\s+amc\b/i],
  ['Dine-In', /\bdine[-\s]?in\b/i],
];

const SPECIAL_TAGS = [
  ['Screen Unseen', /\bscreen\s+unseen\b/i],
  ['Scream Unseen', /\bscream\s+unseen\b/i],
  ['Early Access', /\bearly\s+access\b/i],
  ['Fan Event', /\bfan\s+events?\b/i],
  ['Fan Faves', /\bfan\s+fav(?:e|ourite|orite)s?\b/i],
  ['Sneak Peek', /\bsneak\s+peeks?\b/i],
  ['Q&A', /\bq\s*(?:&|and)\s*a\b/i],
  ['Marathon', /\bmarathon\b/i],
  ['Double Feature', /\bdouble\s+feature\b/i],
  ['Private rental', /\bprivate\s+(?:theat(?:re|er)\s+)?rental\b/i],
  ['TV episode', /\b(?:episodes?|season|eps?\.?)\s*\d+\b|\bS\d+\s*E\d+\b/i],
];

// Special screenings whose ticket title may describe the event after the film's name.
const EVENT_TYPES = ['Q&A', 'Fan Event', 'Sneak Peek', 'Fan Faves'];

const ACCESS_TAGS = {
  openCaption: /\bopen\s+caption(?:ed|s)?\b|\(oc\)/i,
  sensory: /\bsensory[-\s]friendly(?:\s+films?)?\b/i,
};

const LANGUAGE_TAGS = {
  subtitled: /\b(?:subtitled|subtitles|subbed|w\/\s*english\s+subtitles|with\s+english\s+subtitles)\b|\(subs?\)/i,
  dubbed: /\b(?:dubbed|english\s+dub|dub)\b/i,
};

// Words left behind once tags are removed: "(Japanese w/ English Subtitles)" → "(Japanese)".
const LANGUAGE_NAMES = /\((?:\s*(?:japanese|korean|spanish|french|hindi|telugu|tamil|mandarin|cantonese|chinese|german|italian|portuguese|english|original\s+language|og)\s*)\)/gi;

export function parseTicketTitle(raw) {
  let title = String(raw ?? '');
  const tags = { formats: [], special: [], subtitled: false, dubbed: false, openCaption: false, sensory: false };

  const take = (re) => {
    const hit = re.test(title);
    if (hit) title = title.replace(new RegExp(re.source, re.flags.includes('g') ? re.flags : re.flags + 'g'), ' ');
    return hit;
  };

  for (const [name, re] of SPECIAL_TAGS) {
    // "Season" and "Episode" are part of a TV title, so record them without removing.
    if (name === 'TV episode') { if (re.test(title)) tags.special.push(name); continue; }
    if (take(re)) tags.special.push(name);
  }
  for (const [name, re] of FORMAT_TAGS) if (take(re)) tags.formats.push(name);
  tags.openCaption = take(ACCESS_TAGS.openCaption);
  tags.sensory = take(ACCESS_TAGS.sensory);
  tags.subtitled = take(LANGUAGE_TAGS.subtitled);
  tags.dubbed = take(LANGUAGE_TAGS.dubbed);

  // Event wording after the film's name: "Exit 8 Special Q&A with Director Genki Kawamura" → "Exit 8".
  if (tags.special.some((t) => EVENT_TYPES.includes(t))) title = title.replace(/\s+(?:special\b.*|with\s+.*)$/i, ' ');
  // Anniversary re-releases: "Mars Attacks! - 30th Anniversary" → "Mars Attacks!".
  title = title.replace(/\s*[-–—:]?\s*\b\d+(?:st|nd|rd|th)\s+anniversary(?:\s+(?:re-?release|edition|screening))?\b/gi, ' ');
  // "AMC Screen Unseen: August 10": the film is unknown; it's matched by date instead.
  if (tags.special.includes('Screen Unseen') || tags.special.includes('Scream Unseen')) {
    title = /^\s*(?:amc\b)?[\s:,-]*(?:(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+\d{1,2}(?:,?\s*\d{4})?)?\s*$/i.test(title)
      ? (tags.special.includes('Scream Unseen') ? 'Scream Unseen' : 'Screen Unseen')
      : title;
  }

  title = title
    .replace(LANGUAGE_NAMES, ' ')
    .replace(/\bw\/\s*$/i, ' ')
    .replace(/\(\s*\)|\[\s*\]/g, ' ')
    .replace(/\s*[-–—:|•]\s*(?=[-–—:|•]|$)/g, ' ')
    .replace(/^\s*[-–—:|•]\s*/, '')
    .replace(/\s+/g, ' ')
    .trim();

  // Double features: "Alien / Aliens Double Feature" → ["Alien", "Aliens"]
  let parts = [title];
  if (tags.special.includes('Double Feature') || tags.special.includes('Marathon')) {
    const split = title.split(/\s*(?:\/|\+|\|)\s*/).map((p) => p.trim()).filter(Boolean);
    if (split.length > 1) parts = split;
  }

  return { title, parts, tags };
}

// TV screenings often show two episodes at once: "Heated Rivalry: Episodes 1 & 2",
// "Show S2 E3-4", "Show Season 2 Episode 5 + 6". Returns { show, season, episodes } or null.
export function parseEpisodes(title) {
  const s = String(title);
  let m = s.match(/^(.*?)[\s:–—-]*\bS(\d+)\s*E(\d+)(?:\s*(?:-|–|&|\+|and|,)\s*E?(\d+))?/i);
  let show, season = 1, first, second;
  if (m) {
    [, show, season, first, second] = m;
  } else {
    m = s.match(/^(.*?)[\s:–—-]*(?:\bseason\s*(\d+)[\s:,–—-]*)?\b(?:episodes?|eps?\.?)\s*(\d+)(?:\s*(?:-|–|&|\+|and|,)\s*(\d+))?/i);
    if (!m) return null;
    [, show, season = 1, first, second] = m;
  }
  show = show.replace(/[\s:–—-]+$/, '').trim();
  if (!show) return null;
  const a = Number(first), b = second ? Number(second) : a;
  const episodes = [];
  for (let n = Math.min(a, b); n <= Math.max(a, b) && episodes.length < 6; n++) episodes.push(n);
  return { show, season: Number(season), episodes };
}
