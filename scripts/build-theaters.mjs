// Builds web/data/theaters.json. Run by hand (GitHub Actions → "Build theater locations"
// → Run workflow); theaters rarely change.
//   1. data/amc-theaters-list.csv: AMC's own theater list (from github.com/stiles/locations,
//      MIT License, collected 2024-03-17). The main source.
//   2. OpenStreetMap (Overpass API): adds AMCs the list doesn't have, like newer theaters.
//      Credit: © OpenStreetMap contributors (ODbL). Set SKIP_OSM=1 to leave it out.
//   3. data/theaters-manual.json: hand fixes, which win over both.

import { fetchJson } from './lib/http.mjs';
import { readJson, readText, writeJson } from './lib/files.mjs';
import { theatersFromList, theatersFromOsm, mergeTheaters } from './lib/theaters.mjs';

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

const list = theatersFromList(await readText('data/amc-theaters-list.csv'));
console.log(`AMC list: ${list.length} theaters.`);

let osm = [];
if (process.env.SKIP_OSM) console.log('OpenStreetMap: skipped.');
else {
  try {
    osm = theatersFromOsm(await overpass(QUERY));
    console.log(`OpenStreetMap: ${osm.length} AMC theaters.`);
  } catch (err) {
    console.warn(`OpenStreetMap failed, using the AMC list only. ${err.message}`);
  }
}

const manual = (await readJson('data/theaters-manual.json')).theaters;
const { theaters, osmAdded } = mergeTheaters({ list, osm, manual });
console.log(`OpenStreetMap added ${osmAdded} theaters the AMC list didn't have.`);

const missing = theaters.filter((t) => t.lat == null).map((t) => t.name);
if (missing.length) console.log(`Still missing coordinates: ${missing.join(', ')}`);

const credit = ['Theater list from AMC via github.com/stiles/locations (MIT License).'];
if (osmAdded) credit.push('© OpenStreetMap contributors');
// The site only needs the name, other names, state, and location (4 decimals ≈ 11 m).
const r4 = (x) => (x == null ? null : Math.round(x * 1e4) / 1e4);
const slim = theaters.map(({ name, aliases, state, lat, lon, closed }) => ({ name, aliases, state, lat: r4(lat), lon: r4(lon), closed }));
await writeJson('web/data/theaters.json', { credit: credit.join(' '), theaters: slim }, { pretty: false });
console.log(`Wrote ${theaters.length} theaters.`);
