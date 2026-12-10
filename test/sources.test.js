import { test } from 'node:test';
import assert from 'node:assert/strict';

import { discoverUsReleases, parseRtPage } from '../scripts/lib/sources.mjs';

test('film build keeps only the most popular releases each month', async () => {
  const realFetch = globalThis.fetch;
  const pagesAsked = [];
  // Fake TMDB: every month has 10 pages of 20 films, ids unique per month and page.
  globalThis.fetch = async (url) => {
    const u = new URL(url);
    const page = Number(u.searchParams.get('page'));
    const month = u.searchParams.get('release_date.gte').slice(0, 7);
    pagesAsked.push(`${month}#${page}`);
    const results = Array.from({ length: 20 }, (_, i) => ({ id: `${month}-${page}-${i}` }));
    return new Response(JSON.stringify({ results, total_pages: 10 }), { status: 200 });
  };
  try {
    const ids = await discoverUsReleases('k', '2026-01-01', '2026-02-28', { perMonth: 50, log: () => {} });
    assert.equal(ids.length, 100); // 50 per month, two months
    assert.deepEqual(pagesAsked, ['2026-01#1', '2026-01#2', '2026-01#3', '2026-02#1', '2026-02#2', '2026-02#3']);
    assert.ok(ids.includes('2026-01-3-9') && !ids.includes('2026-01-3-10'));
  } finally {
    globalThis.fetch = realFetch;
  }
});

test('Rotten Tomatoes page: Tomatometer and audience score', () => {
  // Made-up page in the shape Rotten Tomatoes uses: a Movie block with a Tomatometer rating.
  const ld = { '@type': 'Movie', name: 'Sample Film', dateCreated: '2026-05-01', genre: ['Drama'], aggregateRating: { '@type': 'AggregateRating', name: 'Tomatometer', ratingValue: '87' } };
  const html = `<script type="application/ld+json">${JSON.stringify(ld)}</script><script>{"audienceScore":{"score":"74"}}</script>`;
  const rt = parseRtPage(html);
  assert.equal(rt.tomatometer, 87);
  assert.equal(rt.audienceScore, 74);
  // Fallback: no rating block, score only in the scorecard data.
  const rt2 = parseRtPage(`<script>{"criticsScore":{"certified":true,"score":"91"},"audienceScore":{"score":"80"}}</script>`);
  assert.equal(rt2.tomatometer, 91);
  assert.equal(rt2.audienceScore, 80);
  // Dec 2026 page shape: scores as "scorePercent".
  const rt4 = parseRtPage(`<script>{"criticsScore":{"certified":true,"scorePercent":"88%","title":"Tomatometer"},"audienceScore":{"averageRating":"4.6","scorePercent":"92%","title":"Popcornmeter"}}</script>`);
  assert.equal(rt4.tomatometer, 88);
  assert.equal(rt4.audienceScore, 92);
  // A film with no reviews yet.
  const rt3 = parseRtPage(`<script type="application/ld+json">${JSON.stringify({ '@type': 'Movie', name: 'New Film' })}</script>`);
  assert.equal(rt3.tomatometer, null);
});
