// fetch with retries and a polite delay between calls to the same host.

const lastCall = new Map();
export const USER_AGENT = 'PoppedDataBuild/0.1 (https://github.com/hyperpearlgirl/popped)';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function fetchWithRetry(url, { minGapMs = 50, retries = 3, headers = {}, ...opts } = {}) {
  const host = new URL(url).host;
  for (let attempt = 0; ; attempt++) {
    const wait = (lastCall.get(host) ?? 0) + minGapMs - Date.now();
    if (wait > 0) await sleep(wait);
    lastCall.set(host, Date.now());
    let res;
    try {
      res = await fetch(url, { ...opts, headers: { 'User-Agent': USER_AGENT, ...headers } });
    } catch (err) {
      if (attempt >= retries) throw err;
      await sleep(1000 * 2 ** attempt);
      continue;
    }
    if (res.status === 429 || res.status >= 500) {
      if (attempt >= retries) return res;
      const after = Number(res.headers.get('retry-after')) || 2 ** attempt;
      await sleep(after * 1000);
      continue;
    }
    return res;
  }
}

export async function fetchJson(url, opts) {
  const res = await fetchWithRetry(url, opts);
  if (!res.ok) throw new Error(`${res.status} ${res.statusText} for ${url.replace(/api_key=[^&]+|apikey=[^&]+/g, 'KEY')}`);
  return res.json();
}
