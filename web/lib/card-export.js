// Saves a card as a 1080 × 1920 PNG. The card is built fresh off screen at full size
// (with the still popcorn guy), then captured with modern-screenshot, which is loaded
// from jsDelivr only when someone saves.

const SCREENSHOT_URL = 'https://cdn.jsdelivr.net/npm/modern-screenshot@4.7.0/+esm';
let libPromise = null;
const lib = () => (libPromise ??= import(SCREENSHOT_URL));

function host() {
  let h = document.getElementById('card-export-host');
  if (!h) {
    h = document.createElement('div');
    h.id = 'card-export-host';
    h.setAttribute('aria-hidden', 'true');
    h.style.cssText = 'position:fixed;left:-20000px;top:0;width:1080px;height:1920px;overflow:hidden;pointer-events:none';
    document.body.append(h);
  }
  return h;
}

async function ready(node) {
  await document.fonts.ready;
  await Promise.all([...node.querySelectorAll('img')].map((img) => (img.complete ? img.decode?.().catch(() => {}) : new Promise((r) => { img.onload = img.onerror = r; }))));
}

export async function cardToFile(view, name) {
  const { domToBlob } = await lib();
  const node = view.make({ animated: false });
  host().append(node);
  try {
    await ready(node);
    const blob = await domToBlob(node, { width: 1080, height: 1920, scale: 1, type: 'image/png' });
    return new File([blob], name, { type: 'image/png' });
  } finally {
    node.remove();
  }
}
