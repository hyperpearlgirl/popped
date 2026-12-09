import { test } from 'node:test';
import assert from 'node:assert/strict';

import { discoverUsReleases } from '../scripts/lib/sources.mjs';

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
