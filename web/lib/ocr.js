// Screenshot reading with Tesseract.js. Tesseract (about 2–3 MB, plus the English
// data file) is only downloaded the first time someone uploads an image.

const TESSERACT_URL = 'https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js';
const MAX_WIDTH = 1200;

let workerPromise = null;

function loadScript(src) {
  return new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = src;
    s.onload = resolve;
    s.onerror = () => reject(new Error(`Couldn't load ${src}`));
    document.head.appendChild(s);
  });
}

async function getWorker(onProgress) {
  if (!workerPromise) {
    workerPromise = (async () => {
      if (!window.Tesseract) await loadScript(TESSERACT_URL);
      return window.Tesseract.createWorker('eng', 1, {
        logger: (m) => onProgress?.(m),
      });
    })();
  }
  return workerPromise;
}

// Shrink, convert to grayscale, and raise contrast. Smaller images read faster, and
// gray text on colored backgrounds reads better.
// crop: optional { left, top, right, bottom } as fractions of the image (0–1), used once
// we know where the poster thumbnails sit in each AMC layout.
export async function prepareImage(file, crop) {
  const bitmap = await createImageBitmap(file);
  const sx = crop ? Math.round(bitmap.width * crop.left) : 0;
  const sy = crop ? Math.round(bitmap.height * crop.top) : 0;
  const sw = crop ? Math.round(bitmap.width * (crop.right - crop.left)) : bitmap.width;
  const sh = crop ? Math.round(bitmap.height * (crop.bottom - crop.top)) : bitmap.height;
  const scale = Math.min(1, MAX_WIDTH / sw);
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(sw * scale);
  canvas.height = Math.round(sh * scale);
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(bitmap, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);
  const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const d = img.data;
  // Dark-mode screenshots (light text on dark) read better inverted.
  let sum = 0;
  for (let i = 0; i < d.length; i += 4) sum += 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
  const invert = sum / (d.length / 4) < 110;
  for (let i = 0; i < d.length; i += 4) {
    let g = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
    if (invert) g = 255 - g;
    g = g < 140 ? Math.max(0, g * 0.6) : Math.min(255, g * 1.2);
    d[i] = d[i + 1] = d[i + 2] = g;
  }
  ctx.putImageData(img, 0, 0);
  return canvas;
}

// Returns the text lines of an image, top to bottom.
export async function readImage(file, { onProgress, crop } = {}) {
  const worker = await getWorker(onProgress);
  const canvas = await prepareImage(file, crop);
  const { data } = await worker.recognize(canvas);
  return data.text.split('\n').map((l) => l.trim()).filter(Boolean);
}
