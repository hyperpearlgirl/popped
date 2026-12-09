import { normalizeName } from './text.js';

// brandList: the contents of data/brands.json.
// Returns the brand names found among a film's companies and US distributors.
export function matchBrands(brandList, companies = [], distributors = []) {
  const have = new Set([...companies, ...distributors].map(normalizeName));
  const out = [];
  for (const group of [brandList.distributors ?? [], brandList.producers ?? []]) {
    for (const b of group) {
      if (b.names.some((n) => have.has(normalizeName(n)))) out.push(b.brand);
    }
  }
  return [...new Set(out)];
}

export function applyBrandOverride(brands, override) {
  if (!override) return brands;
  const set = new Set(brands);
  for (const b of override.remove ?? []) set.delete(b);
  for (const b of override.add ?? []) set.add(b);
  return [...set];
}
