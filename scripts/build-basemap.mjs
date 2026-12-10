// Builds the very simple map drawn under the Hot Spots theaters (web/data/basemap/).
// Run by hand when needed (the map data rarely changes):  node scripts/build-basemap.mjs
//
// Source: Natural Earth 1:10m (public domain): land, lakes, state lines, and roads.
// Output:
//   web/data/basemap/us.json          whole-country view (land, lakes, state lines), heavily simplified
//   web/data/basemap/t_<lon>_<lat>.json  2° × 2° tiles near AMC theaters, adding highways
// Coordinates are whole numbers: thousandths of a degree from the tile's corner
// (the US file uses tenths from 0,0), to keep the files small.

import fs from 'node:fs/promises';
import path from 'node:path';

const NE = 'https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/';
const CACHE = process.env.BASEMAP_CACHE ?? 'data/cache/naturalearth';
const OUT = 'web/data/basemap';
const TILE = 2;
const NEAR = 2; // tiles around each theater's tile

async function load(name) {
  const file = path.join(CACHE, `${name}.geojson`);
  try {
    return JSON.parse(await fs.readFile(file, 'utf8'));
  } catch {
    console.log(`Downloading ${name}…`);
    const res = await fetch(NE + `${name}.geojson`);
    if (!res.ok) throw new Error(`${name}: HTTP ${res.status}`);
    const text = await res.text();
    await fs.mkdir(CACHE, { recursive: true });
    await fs.writeFile(file, text);
    return JSON.parse(text);
  }
}

// ---------- geometry helpers ----------
const rings = (g) => (g.type === 'Polygon' ? g.coordinates : g.type === 'MultiPolygon' ? g.coordinates.flat() : []);
const lines = (g) => (g.type === 'LineString' ? [g.coordinates] : g.type === 'MultiLineString' ? g.coordinates : []);

function bboxOf(pts) {
  let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const [x, y] of pts) { if (x < x0) x0 = x; if (y < y0) y0 = y; if (x > x1) x1 = x; if (y > y1) y1 = y; }
  return [x0, y0, x1, y1];
}
const overlaps = (a, b) => a[0] <= b[2] && a[2] >= b[0] && a[1] <= b[3] && a[3] >= b[1];

// Douglas–Peucker
function simplify(pts, tol) {
  if (pts.length < 3) return pts;
  const keep = new Uint8Array(pts.length);
  keep[0] = keep[pts.length - 1] = 1;
  const stack = [[0, pts.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop();
    const [ax, ay] = pts[a], [bx, by] = pts[b];
    const dx = bx - ax, dy = by - ay, len = Math.hypot(dx, dy);
    let max = 0, idx = -1;
    for (let i = a + 1; i < b; i++) {
      // A closed ring starts and ends on the same point: measure from that point instead.
      const d = len ? Math.abs(dy * (pts[i][0] - ax) - dx * (pts[i][1] - ay)) / len : Math.hypot(pts[i][0] - ax, pts[i][1] - ay);
      if (d > max) { max = d; idx = i; }
    }
    if (max > tol) { keep[idx] = 1; stack.push([a, idx], [idx, b]); }
  }
  return pts.filter((_, i) => keep[i]);
}

// Sutherland–Hodgman: clip a ring to a box. Good enough for filled shapes.
function clipRing(ring, [x0, y0, x1, y1]) {
  const edges = [
    (p) => p[0] >= x0, (p) => p[0] <= x1, (p) => p[1] >= y0, (p) => p[1] <= y1,
  ];
  const cross = [
    (a, b) => [x0, a[1] + ((b[1] - a[1]) * (x0 - a[0])) / (b[0] - a[0])],
    (a, b) => [x1, a[1] + ((b[1] - a[1]) * (x1 - a[0])) / (b[0] - a[0])],
    (a, b) => [a[0] + ((b[0] - a[0]) * (y0 - a[1])) / (b[1] - a[1]), y0],
    (a, b) => [a[0] + ((b[0] - a[0]) * (y1 - a[1])) / (b[1] - a[1]), y1],
  ];
  let out = ring;
  for (let e = 0; e < 4 && out.length; e++) {
    const input = out;
    out = [];
    for (let i = 0; i < input.length; i++) {
      const cur = input[i], prev = input[(i + input.length - 1) % input.length];
      const ci = edges[e](cur), pi = edges[e](prev);
      if (ci) { if (!pi) out.push(cross[e](prev, cur)); out.push(cur); }
      else if (pi) out.push(cross[e](prev, cur));
    }
  }
  return out;
}

// Clip a line to a box, splitting it where it leaves.
function clipLine(line, box) {
  const inside = (p) => p[0] >= box[0] && p[0] <= box[2] && p[1] >= box[1] && p[1] <= box[3];
  const parts = [];
  let cur = [];
  for (let i = 0; i < line.length; i++) {
    const p = line[i];
    if (inside(p)) {
      if (!cur.length && i > 0) cur.push(line[i - 1]); // keep the segment coming in
      cur.push(p);
    } else if (cur.length) {
      cur.push(p); // and the one going out (drawn past the edge, hidden by the frame)
      parts.push(cur);
      cur = [];
    } else if (i > 0 && overlaps(bboxOf([line[i - 1], p]), box)) {
      parts.push([line[i - 1], p]); // a segment that crosses the box without a point in it
    }
  }
  if (cur.length > 1) parts.push(cur);
  return parts;
}

// Whole numbers, delta-encoded: [x0, y0, dx1, dy1, …]
function encode(pts, ox, oy, scale) {
  const out = [];
  let px = 0, py = 0, first = true;
  for (const [x, y] of pts) {
    const qx = Math.round((x - ox) * scale), qy = Math.round((y - oy) * scale);
    if (!first && qx === px && qy === py) continue;
    out.push(first ? qx : qx - px, first ? qy : qy - py);
    px = qx; py = qy; first = false;
  }
  return out;
}

// ---------- build ----------
const [land, lakes, states, roads] = await Promise.all([
  load('ne_10m_land'),
  load('ne_10m_lakes'),
  load('ne_10m_admin_1_states_provinces_lines'),
  load('ne_10m_roads'),
]);
const theaters = JSON.parse(await fs.readFile('web/data/theaters.json', 'utf8'));
const theaterList = Array.isArray(theaters) ? theaters : theaters.theaters;

const withBox = (list) => list.map((pts) => ({ pts, box: bboxOf(pts) }));
const landRings = withBox(land.features.flatMap((f) => rings(f.geometry)));
const lakeRings = withBox(lakes.features.filter((f) => (f.properties.scalerank ?? 0) <= 9).flatMap((f) => rings(f.geometry)));
const stateFeatures = states.features.filter((f) => ['USA', 'CAN', 'MEX'].includes(f.properties.ADM0_A3));
const stateLines = withBox(stateFeatures.flatMap((f) => lines(f.geometry)));
const usStateLines = withBox(stateFeatures.filter((f) => f.properties.ADM0_A3 === 'USA').flatMap((f) => lines(f.geometry)));
const roadKind = (p) => (['Major Highway', 'Beltway', 'Bypass'].includes(p.type) ? 1 : p.type === 'Secondary Highway' ? 2 : 0);
const roadLines = roads.features
  .filter((f) => ['USA', 'CAN', 'MEX'].includes(f.properties.sov_a3) && roadKind(f.properties))
  .flatMap((f) => lines(f.geometry).map((pts) => ({ pts, box: bboxOf(pts), kind: roadKind(f.properties) })));

await fs.rm(OUT, { recursive: true, force: true });
await fs.mkdir(OUT, { recursive: true });

// Whole-country view: tenths of a degree, simplified to ~8 km, small islands and lakes left out.
{
  const box = [-180, 15, -60, 72];
  const tol = 0.08;
  const polys = (list, minArea) => list.filter((r) => overlaps(r.box, box)).map((r) => simplify(r.pts, tol)).filter((p) => p.length >= 4 && bboxArea(p) > minArea).map((p) => encode(p, 0, 0, 10));
  const out = {
    scale: 10, origin: [0, 0],
    land: polys(landRings, 0.1),
    water: polys(lakeRings, 0.3),
    borders: usStateLines.filter((r) => overlaps(r.box, box)).map((r) => encode(simplify(r.pts, tol), 0, 0, 10)).filter((p) => p.length >= 4),
    roads: [],
  };
  await fs.writeFile(path.join(OUT, 'us.json'), JSON.stringify(out));
}
function bboxArea(p) { const b = bboxOf(p); return (b[2] - b[0]) * (b[3] - b[1]); }

// Detail tiles near theaters: thousandths of a degree, simplified to ~150 m.
const tiles = new Set();
for (const t of theaterList) {
  if (t.lat == null) continue;
  const tx = Math.floor(t.lon / TILE), ty = Math.floor(t.lat / TILE);
  for (let dx = -NEAR; dx <= NEAR; dx++) for (let dy = -NEAR; dy <= NEAR; dy++) tiles.add(`${tx + dx},${ty + dy}`);
}
let bytes = 0;
for (const key of tiles) {
  const [tx, ty] = key.split(',').map(Number);
  const x0 = tx * TILE, y0 = ty * TILE;
  const box = [x0, y0, x0 + TILE, y0 + TILE];
  const pad = [x0 - 0.01, y0 - 0.01, x0 + TILE + 0.01, y0 + TILE + 0.01];
  const tol = 0.0015;
  const enc = (p) => encode(p, x0, y0, 1000);
  const polys = (list) => list
    .filter((r) => overlaps(r.box, box))
    .map((r) => clipRing(simplify(r.pts, tol), pad))
    .filter((p) => p.length >= 3)
    .map(enc);
  const lns = (list, minLen = 2) => list
    .filter((r) => overlaps(r.box, box))
    .flatMap((r) => clipLine(simplify(r.pts, tol), box).map((pts) => ({ pts, kind: r.kind })))
    .filter((r) => r.pts.length >= minLen);
  const out = {
    scale: 1000, origin: [x0, y0],
    land: polys(landRings),
    water: polys(lakeRings),
    borders: lns(stateLines).map((r) => enc(r.pts)),
    roads: lns(roadLines).map((r) => [r.kind, ...enc(r.pts)]),
  };
  if (!out.land.length && !out.roads.length) continue; // open ocean
  const text = JSON.stringify(out);
  bytes += text.length;
  await fs.writeFile(path.join(OUT, `t_${tx}_${ty}.json`), text);
}
console.log(`${tiles.size} tiles considered, ${(await fs.readdir(OUT)).length} files, ${(bytes / 1024).toFixed(0)} KB of tiles`);
