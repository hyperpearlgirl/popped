// Saves Popped's state in the browser (IndexedDB). Nothing is sent anywhere.

const DB = 'popped';
const STORE = 'kv';

function open() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function tx(mode, fn) {
  const db = await open();
  return new Promise((resolve, reject) => {
    const t = db.transaction(STORE, mode);
    const result = fn(t.objectStore(STORE));
    t.oncomplete = () => resolve(result?.result);
    t.onerror = () => reject(t.error);
  });
}

export async function load(key, fallback) {
  try {
    const v = await tx('readonly', (s) => s.get(key));
    return v ?? fallback;
  } catch {
    return fallback;
  }
}

export async function save(key, value) {
  try {
    await tx('readwrite', (s) => s.put(value, key));
  } catch (err) {
    console.warn('Could not save', key, err);
  }
}

export async function clearAll() {
  try {
    await tx('readwrite', (s) => s.clear());
  } catch { /* nothing saved */ }
}
