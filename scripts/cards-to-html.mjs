// Design hand-off to Figma: renders the short and long sample cards and the 17 type cards
// in headless Chrome and writes self-contained HTML (fonts, graphics and type pictures
// inlined; partly filled buckets pre-cropped) for Figma's html_to_figma import, one
// file per batch: samples.html (20 cards: short and long, 10 each, with both card 5s) and types.html (17 cards).
// Needs: the site running (`npm run serve`), web/assets/ copied from popped-assets, and
// Playwright with Chrome. Usage: PLAYWRIGHT=<path to playwright index.mjs> node scripts/cards-to-html.mjs [outDir]
// Type-card texts below fill each type's template (types.js) at the number that just earns it (DRAFT numbers).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const { chromium } = await import(process.env.PLAYWRIGHT ?? 'playwright');
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'web');
const OUT = process.argv[2] ?? 'figma-out';
const SITE = process.env.SITE ?? 'http://localhost:8080';
fs.mkdirSync(OUT, { recursive: true });

const b64 = (f) => fs.readFileSync(path.join(ROOT, f)).toString('base64');
const fontCss = fs.readFileSync(path.join(ROOT, 'fonts.css'), 'utf8')
  .replace(/url\('fonts\/([^']+)'\)/g, (_, f) => `url('data:font/woff2;base64,${b64('fonts/' + f)}')`);
const cardCss = fs.readFileSync(path.join(ROOT, 'cards.css'), 'utf8');

const browser = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox'] });
const page = await browser.newPage({ viewport: { width: 1200, height: 2000 } });
page.on('pageerror', (e) => console.error('PAGE ERROR', e.message));

// In-page: turn each card into standalone markup.
async function grab(selector, names) {
  return page.evaluate(async ({ selector, names }) => {
    const toPng = async (src, w, h, cutTop = 0) => {
      const img = new Image();
      img.src = src;
      await img.decode();
      const W = w || img.naturalWidth, H = h || img.naturalHeight;
      const c = document.createElement('canvas');
      c.width = W; c.height = H;
      const g = c.getContext('2d');
      // object-fit: contain
      const s = Math.min(W / img.naturalWidth, H / img.naturalHeight);
      const dw = img.naturalWidth * s, dh = img.naturalHeight * s;
      g.drawImage(img, (W - dw) / 2, (H - dh) / 2, dw, dh);
      if (cutTop) g.clearRect(0, 0, W, H * cutTop);
      return c.toDataURL('image/png');
    };
    const cards = [...document.querySelectorAll(selector)];
    const out = [];
    for (const [i, card] of cards.entries()) {
      const clone = card.cloneNode(true);
      clone.style.transform = '';
      clone.dataset.name = names[i] ?? `card-${i}`;
      const live = [...card.querySelectorAll('img')];
      const copies = [...clone.querySelectorAll('img')];
      for (const [k, im] of copies.entries()) {
        const src = live[k].currentSrc || live[k].src;
        if (/\.svg($|\?)/.test(src)) {
          // Put the type picture in as real SVG so it stays editable.
          const txt = await (await fetch(src)).text();
          const holder = document.createElement('div');
          holder.innerHTML = txt.replace(/<\?xml[^>]*>/, '');
          const svg = holder.querySelector('svg');
          svg.setAttribute('class', im.getAttribute('class') || '');
          svg.setAttribute('width', '700'); svg.setAttribute('height', '640');
          im.replaceWith(svg);
          continue;
        }
        const clip = im.style.clipPath.match(/inset\(([\d.]+)%/);
        if (clip) {
          // The partly filled buckets: crop in the picture itself (Figma ignores clip-path).
          const box = live[k].parentElement;
          im.src = await toPng(src, box.offsetWidth * 2, box.offsetHeight * 2, parseFloat(clip[1]) / 100);
          im.style.clipPath = '';
        } else {
          im.src = await toPng(src);
        }
      }
      for (const im of clone.querySelectorAll('image')) {
        const href = im.getAttribute('href');
        im.setAttribute('href', await toPng(new URL(href, location.href).href));
      }
      out.push(clone.outerHTML);
    }
    return out;
  }, { selector, names });
}

// Card slugs and numbers (owner, Dec 10).
const CARD_NAMES = { title: '1 Title', intro: '2 Intro', calendar: '3 Calendar', streaks: '4 Streaks', theaters: '5a Theaters', 'theater-fan': '5b Theater Fan', faves: '6 Faves', genres: '7 Genres', special: '8 Special', types: '9 Types' };

async function loadSample(kind, extra = '') {
  await page.goto(`${SITE}/?sample=${kind}${extra}`);
  await page.waitForSelector('#recap:not([hidden]) .card-frame .pc', { timeout: 60000 });
  await page.waitForTimeout(1500);
}

const TYPE_TEXT = {
  'A-List Legend': 'You saw 4+ movies in 8 different weeks. We salute you.',
  'First in Line': 'You saw 12 movies early or on opening weekend.',
  'A24 Cult Member': 'You saw 10 A24 screenings this year.',
  "It's Better with Friends": 'You saw 50% of your movies as part of an entourage (or bought extra tickets).',
  'The Ringleader': 'You placed 6 Entourage orders, 3x as many as anyone else.',
  'I Like What I Like': 'You saw 2 movies 3 or more times.',
  'The Gambler': 'You saw 3 Screen Unseen movies.',
  'The Way Nolan Intended': 'You saw 3 Christopher Nolan screenings.',
  'Better than the Book': 'You saw 4 movies based on books.',
  '¿Dónde está la biblioteca?': 'You saw 5 movies with subtitles.',
  'No Plebeians, thanks': 'You rented out an entire theater once.',
  "There's No Place Like Home": 'You saw 70% of your movies at AMC Burbank 16.',
  'HAGS': '60% of your movies were in May, June, July, and August.',
  'Keeping it Clean': '60% of your movies were rated G or PG.',
  'Accessibility Rocks!': 'You saw 3 sensory-friendly or open caption screenings.',
  'I Want That Giftcard': "You've earned $50 to spend at the Focus Features shop. Get that extra $50 by seeing Robert Eggers' lighthearted Christmas film, Werwulf.",
  'Ya Basic': 'You come to AMC theaters to laugh, to cry. Somehow, heartbreak feels good in a place like this.',
};
const docs = {};
for (const kind of ['short', 'long']) {
  await loadSample(kind);
  const ids = await page.$$eval('.card-frame .pc', (els) => els.map((e) => [...e.classList].find((c) => c.startsWith('pc-'))));
  const map = { 'pc-title': 'title', 'pc-intro': 'intro', 'pc-calendar': 'calendar', 'pc-streaks': 'streaks', 'pc-theaters': 'theaters', 'pc-theater-fan': 'theater-fan', 'pc-faves': 'faves', 'pc-genres': 'genres', 'pc-special': 'special', 'pc-types': 'types' };
  const names = ids.map((c) => `${kind === 'short' ? 'Short' : 'Long'} · ${CARD_NAMES[map[c]]}`);
  docs[kind] = await grab('.card-frame .pc', names);
  console.log(kind, names.join(' | '));
}

// The other card 5 for each sample: 5a Theaters with short text, 5b Theater Fan with long text.
await loadSample('short', '&theaters=theaters');
docs.short.push(...await grab('.card-frame .pc-theaters', ['Short · 5a Theaters']));
await loadSample('long', '&theaters=theater-fan');
docs.long.push(...await grab('.card-frame .pc-theater-fan', ['Long · 5b Theater Fan']));

// The 17 type cards, on the short sample (name "Al", no badges).
await loadSample('short');
const types = await page.$$eval('#sample-type option', (o) => o.map((x) => x.value).filter(Boolean));
docs.types = [];
const texts = [];
for (const t of types) {
  await page.selectOption('#sample-type', t);
  await page.waitForFunction((t) => document.querySelector('.pc-types .accent')?.textContent === t, t, { timeout: 30000 });
  await page.waitForTimeout(300);
  let [h] = await grab('.card-frame .pc-types', [`Type · ${t}`]);
  // Each type's own text, filled in at the number that just earns it (same wording as types.js).
  const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/'/g, '&#39;');
  if (!(t in TYPE_TEXT)) throw new Error('no text for ' + t);
  h = h.replace(/<p>[^<]*<\/p>/, `<p>${esc(TYPE_TEXT[t])}</p>`);
  texts.push([t, TYPE_TEXT[t]]);
  docs.types.push(h);
}
console.log(texts.map((x) => x.join(' — ')).join('\n'));

const wrap = (cards) => `<!DOCTYPE html><html><head><meta charset="utf-8"><style>
${fontCss}
${cardCss}
body { margin: 0; background: #E9E6F0; display: flex; flex-wrap: wrap; gap: 200px; padding: 200px; width: ${9 * 1080 + 10 * 200}px; }
</style></head><body>
${cards.join('\n')}
</body></html>`;

fs.writeFileSync(`${OUT}/samples.html`, wrap([...docs.short, ...docs.long]));
fs.writeFileSync(`${OUT}/types.html`, wrap(docs.types));
for (const f of ['samples.html', 'types.html']) console.log(f, (fs.statSync(`${OUT}/${f}`).size / 1e6).toFixed(2), 'MB');
await browser.close();
