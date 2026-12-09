// Builds web/data/theaters.json from OpenStreetMap (via the Overpass API), with
// data/theaters-manual.json added on top. Run by hand (GitHub Actions → "Build
// theater locations" → Run workflow); theaters rarely change.
// Credit: © OpenStreetMap contributors (ODbL).

import { fetchJson } from './lib/http.mjs';
import { readJson, writeJson } from './lib/files.mjs';
import { theaterKey } from '../web/lib/geo.js';

const QUERY = `
[out:json][timeout:180];
area["ISO3166-1"="US"][admin_level=2]->.us;
(
  nwr["amenity"="cinema"]["brand"~"^AMC",i](area.us);
  nwr["amenity"="cinema"]["name"~"^AMC",i](area.us);
);
out center tags;`;

// The free Overpass servers are often busy (502/504), so try each in turn,
// going around the list up to 3 times with a longer wait each round.
const SERVERS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
  'https://overpass.private.coffee/api/interpreter',
];

async function overpass(query) {
  const errors = [];
  for (let round = 0; round < 3; round++) {
    for (const url of SERVERS) {
      try {
        const data = await fetchJson(url, { method: 'POST', body: new URLSearchParams({ data: query }), minGapMs: 0, retries: 1 });
        console.log(`Got theaters from ${new URL(url).host}.`);
        return data;
      } catch (err) {
        errors.push(err.message);
        console.log(`${new URL(url).host} failed: ${err.message}`);
      }
    }
    await new Promise((r) => setTimeout(r, 30000 * (round + 1)));
  }
  throw new Error(`Every Overpass server failed:\n${errors.join('\n')}`);
}

const data = await overpass(QUERY);

const byKey = new Map();
for (const el of data.elements ?? []) {
  const name = el.tags?.name;
  const lat = el.lat ?? el.center?.lat;
  const lon = el.lon ?? el.center?.lon;
  if (!name || lat == null) continue;
  const fullName = /^amc\b/i.test(name) ? name : `AMC ${name}`;
  byKey.set(theaterKey(fullName), { name: fullName, lat: Number(lat.toFixed(5)), lon: Number(lon.toFixed(5)), source: 'osm' });
}
console.log(`OpenStreetMap: ${byKey.size} AMC theaters.`);

const manual = (await readJson('data/theaters-manual.json')).theaters;
for (const t of manual) {
  const k = theaterKey(t.name);
  const osm = byKey.get(k);
  byKey.set(k, {
    ...osm,
    name: t.name,
    lat: t.lat ?? osm?.lat ?? null,
    lon: t.lon ?? osm?.lon ?? null,
    aliases: t.aliases ?? [],
    ...(t.closed ? { closed: t.closed } : {}),
    source: t.lat != null ? 'manual' : osm ? 'osm' : 'manual',
  });
}

const theaters = [...byKey.values()].sort((a, b) => a.name.localeCompare(b.name));
const missing = theaters.filter((t) => t.lat == null).map((t) => t.name);
if (missing.length) console.log(`Still missing coordinates: ${missing.join(', ')}`);
await writeJson('web/data/theaters.json', { credit: '© OpenStreetMap contributors', theaters });
console.log(`Wrote ${theaters.length} theaters.`);
