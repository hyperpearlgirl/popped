import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
export const path = (...p) => resolve(ROOT, ...p);

export async function readJson(p, fallback) {
  try {
    return JSON.parse(await readFile(path(p), 'utf8'));
  } catch (err) {
    if (fallback !== undefined && err.code === 'ENOENT') return fallback;
    throw err;
  }
}

export async function writeJson(p, data, { pretty = true } = {}) {
  await mkdir(dirname(path(p)), { recursive: true });
  await writeFile(path(p), JSON.stringify(data, null, pretty ? 2 : 0) + '\n');
}

export async function readText(p, fallback) {
  try {
    return await readFile(path(p), 'utf8');
  } catch (err) {
    if (fallback !== undefined && err.code === 'ENOENT') return fallback;
    throw err;
  }
}

export async function writeText(p, text) {
  await mkdir(dirname(path(p)), { recursive: true });
  await writeFile(path(p), text);
}

// Drop null, undefined, empty arrays, and false so the browser download stays small.
export function compact(obj) {
  return Object.fromEntries(
    Object.entries(obj).filter(([, v]) => v != null && v !== false && !(Array.isArray(v) && v.length === 0)),
  );
}
