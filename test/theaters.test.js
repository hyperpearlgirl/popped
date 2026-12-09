import { test } from 'node:test';
import assert from 'node:assert/strict';

import { cleanTheaterName, theatersFromList, mergeTheaters } from '../scripts/lib/theaters.mjs';

test('theater names lose the directions after a comma', () => {
  assert.equal(cleanTheaterName('AMC Burbank 16, On First Between Magnolia and Orange Grove'), 'AMC Burbank 16');
  assert.equal(cleanTheaterName('AMC Kips Bay 15'), 'AMC Kips Bay 15');
});

test('theater sources merge: AMC list first, OpenStreetMap fills gaps, hand edits win', () => {
  const list = theatersFromList(
    'theater_name,city,state,latitude,longitude\n' +
    '"AMC Burbank 16, On First Between Magnolia and Orange Grove",Burbank,CA,34.181696,-118.311654\n' +
    'AMC Kips Bay 15,New York,NY,40.742973,-73.977009\n',
  );
  const osm = [
    { name: 'AMC DINE-IN Burbank 16', lat: 34.1818, lon: -118.3117, source: 'osm' }, // same theater, other name
    { name: 'AMC Brand New 10', lat: 36.1, lon: -115.1, source: 'osm' },             // not in the list
    { name: 'AMC Burbank Town Center 8', lat: 34.18329, lon: -118.31202, source: 'osm' }, // 0.1 mi from Burbank 16, a different theater
  ];
  const manual = [
    { name: 'AMC Kips Bay 15', aliases: ['Kips Bay 15'], closed: '2026' },
    { name: 'AMC Hand Added 4', lat: 40, lon: -74 },
  ];
  const { theaters, osmAdded } = mergeTheaters({ list, osm, manual });
  assert.equal(osmAdded, 2);
  assert.deepEqual(theaters.map((t) => t.name), ['AMC Brand New 10', 'AMC Burbank 16', 'AMC Burbank Town Center 8', 'AMC Hand Added 4', 'AMC Kips Bay 15']);
  const kips = theaters.find((t) => t.name === 'AMC Kips Bay 15');
  assert.equal(kips.lat, 40.74297);
  assert.equal(kips.closed, '2026');
  assert.deepEqual(kips.aliases, ['Kips Bay 15']);
  assert.equal(theaters.find((t) => t.name === 'AMC Burbank 16').source, 'amc-list');
});

test('OpenStreetMap entries without a real theater name are skipped', async () => {
  const { theatersFromOsm } = await import('../scripts/lib/theaters.mjs');
  const got = theatersFromOsm({ elements: [
    { tags: { name: 'AMC Classic' }, lat: 41, lon: -91 },
    { tags: { name: 'AMC Dine-In' }, lat: 33, lon: -84 },
    { tags: { name: 'AMC CLASSIC Bismarck 8' }, lat: 46.8, lon: -100.8 },
  ] });
  assert.deepEqual(got.map((t) => t.name), ['AMC CLASSIC Bismarck 8']);
});

test('theater names match across old brand words, but neighbors stay separate', async () => {
  const { theaterKey } = await import('../web/lib/geo.js');
  assert.equal(theaterKey('AMC Loews Theatres - Boston Common 19'), theaterKey('AMC Boston Common 19'));
  assert.equal(theaterKey('AMC CLASSIC Kennewick 12'), theaterKey('AMC Kennewick 12'));
  assert.equal(theaterKey('AMC Showplace New Lenox 14'), theaterKey('AMC New Lenox 14'));
  assert.equal(theaterKey('AMC Star Holland 8'), theaterKey('AMC Holland 8'));
  assert.equal(theaterKey('AMC Desert Star 15'), 'desert star 15');
  assert.notEqual(theaterKey('AMC Burbank Town Center 6'), theaterKey('AMC Burbank Town Center 8'));
  assert.notEqual(theaterKey('AMC Burbank 16'), theaterKey('AMC Burbank Town Center 8'));
});
