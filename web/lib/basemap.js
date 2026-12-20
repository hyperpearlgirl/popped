// The Hot Spots map: where it's centered, how far it's zoomed, and the very simple map
// underneath (land, water, state lines, highways from Natural Earth; see scripts/build-basemap.mjs).

export const MAP_W = 900;
export const MAP_H = 600;
const PAD_X = 80; // room for the dots and their labels at the edges
const PAD_Y = 70;
const MIN_HALF_MILES = 1.5; // never zoom in closer than about 3 miles across
const MILES_PER_LAT = 69.17;

// Centered on the home theater, zoomed so every theater on the map fits.
export function mapView(map) {
  const c = map.center;
  const lonMiles = MILES_PER_LAT * Math.cos((c.lat * Math.PI) / 180);
  let maxX = MIN_HALF_MILES * (MAP_W / MAP_H), maxY = MIN_HALF_MILES;
  for (const t of map.theaters) {
    maxX = Math.max(maxX, Math.abs((t.location.lon - c.lon) * lonMiles));
    maxY = Math.max(maxY, Math.abs((t.location.lat - c.lat) * MILES_PER_LAT));
  }
  const pxPerMile = Math.min((MAP_W / 2 - PAD_X) / maxX, (MAP_H / 2 - PAD_Y) / maxY);
  const halfLon = MAP_W / 2 / pxPerMile / lonMiles;
  const halfLat = MAP_H / 2 / pxPerMile / MILES_PER_LAT;
  return {
    center: c, lonMiles, pxPerMile,
    bounds: [c.lon - halfLon, c.lat - halfLat, c.lon + halfLon, c.lat + halfLat],
  };
}

export function project(view, lon, lat) {
  return [
    MAP_W / 2 + (lon - view.center.lon) * view.lonMiles * view.pxPerMile,
    MAP_H / 2 - (lat - view.center.lat) * MILES_PER_LAT * view.pxPerMile,
  ];
}

// ---------- loading ----------
const TILE = 2;
const cache = new Map();
const getJson = (url) => {
  if (!cache.has(url)) cache.set(url, fetch(url).then((r) => (r.ok ? r.json() : null)).catch(() => null));
  return cache.get(url);
};

function decode(arr, [ox, oy], scale) {
  const pts = [];
  let x = 0, y = 0;
  for (let i = 0; i + 1 < arr.length; i += 2) {
    x += arr[i]; y += arr[i + 1];
    pts.push([ox + x / scale, oy + y / scale]);
  }
  return pts;
}

function decodeFile(f) {
  if (!f) return null;
  return {
    land: f.land.map((a) => decode(a, f.origin, f.scale)),
    water: f.water.map((a) => decode(a, f.origin, f.scale)),
    borders: f.borders.map((a) => decode(a, f.origin, f.scale)),
    roads: f.roads.map(([kind, ...a]) => ({ kind, pts: decode(a, f.origin, f.scale) })),
  };
}

// Loads what's under the map view: detail tiles for a city-sized view, the whole-country
// file for anything wider. Returns null if nothing could be loaded (the map then shows
// the theaters on a plain panel).
export async function loadBasemap(view, base = 'data/basemap/') {
  const [x0, y0, x1, y1] = view.bounds;
  const tx0 = Math.floor(x0 / TILE), tx1 = Math.floor(x1 / TILE);
  const ty0 = Math.floor(y0 / TILE), ty1 = Math.floor(y1 / TILE);
  const files = (tx1 - tx0 + 1) * (ty1 - ty0 + 1) <= 6
    ? (await Promise.all(range(tx0, tx1).flatMap((tx) => range(ty0, ty1).map((ty) => getJson(`${base}t_${tx}_${ty}.json`))))).filter(Boolean)
    : [];
  const parts = (files.length ? files : [await getJson(`${base}us.json`)]).map(decodeFile).filter(Boolean);
  if (!parts.length) return null;
  return {
    land: parts.flatMap((p) => p.land),
    water: parts.flatMap((p) => p.water),
    borders: parts.flatMap((p) => p.borders),
    roads: parts.flatMap((p) => p.roads),
  };
}
const range = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);

// ---------- drawing ----------
// Map colors come from the design kit (design-kit.css).
const COLORS = { water: 'var(--sky)', land: 'var(--cream)', border: 'var(--navy)', major: 'var(--pink)', minor: 'color-mix(in srgb, var(--pink) 50%, var(--cream))' };

function pathOf(view, pts, close) {
  if (pts.length < 2) return '';
  let d = '';
  for (let i = 0; i < pts.length; i++) {
    const [x, y] = project(view, pts[i][0], pts[i][1]);
    d += `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`;
  }
  return close ? `${d}Z` : d;
}

export function basemapSvg(view, base) {
  if (!base) return `<rect width="${MAP_W}" height="${MAP_H}" style="fill:${COLORS.land}"/>`;
  const inView = (pts) => {
    const [x0, y0, x1, y1] = view.bounds;
    return pts.some(([x, y]) => x >= x0 - 0.5 && x <= x1 + 0.5 && y >= y0 - 0.5 && y <= y1 + 0.5);
  };
  const land = base.land.filter(inView).map((p) => pathOf(view, p, true)).join('');
  const water = base.water.filter(inView).map((p) => pathOf(view, p, true)).join('');
  const borders = base.borders.filter(inView).map((p) => pathOf(view, p)).join('');
  const roads = (kind) => base.roads.filter((r) => r.kind === kind && inView(r.pts)).map((r) => pathOf(view, r.pts)).join('');
  return `<rect width="${MAP_W}" height="${MAP_H}" style="fill:${COLORS.water}"/>
    <path d="${land}" style="fill:${COLORS.land}"/>
    <path d="${water}" style="fill:${COLORS.water}"/>
    <path d="${roads(2)}" fill="none" style="stroke:${COLORS.minor}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="${roads(1)}" fill="none" style="stroke:${COLORS.major}" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="${borders}" fill="none" style="stroke:${COLORS.border}" stroke-opacity="0.3" stroke-width="2.5" stroke-dasharray="10 9"/>`;
}
