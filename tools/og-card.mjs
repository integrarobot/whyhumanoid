#!/usr/bin/env node
// Renders the Open Graph card from its editable SVG source (tools/og-card/whyhumanoid-og-v2.svg) with the site's
// own fonts, pinned in tools/package.json, in Chromium at 1200 x 630.
//
//   node tools/og-card.mjs           write assets/og/whyhumanoid-og-v2.png
//   node tools/og-card.mjs --check   source mark equals the approved logo; committed PNG is 1200 x 630 and matches a fresh render
//
// Needs `npm ci` in tools/ (fonts) and the preinstalled Playwright Chromium, as the other browser tools do.
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { SOCIAL_IMAGE } from './social-view.mjs';

const root = new URL('../', import.meta.url);
const SOURCE = 'tools/og-card/whyhumanoid-og-v2.svg';
const OUTPUT = SOCIAL_IMAGE.url.replace('https://whyhumanoid.com/', '');
const LOGO = 'assets/whyhumanoid-logo.svg';
const read = (p, enc) => readFileSync(new URL(p, root), enc);

// The drawing inside the approved logo (background, body and eyes), exactly as committed.
export function logoDrawing() {
  const logo = read(LOGO, 'utf8');
  const m = logo.match(/<\/desc>\n([\s\S]*?)\n<\/svg>\s*$/);
  if (!m) throw new Error(`${LOGO}: drawing not found`);
  return m[1];
}

export function checkSource(svg = read(SOURCE, 'utf8')) {
  const block = svg.match(/<svg id="logo" x="[\d.]+" y="[\d.]+" width="([\d.]+)" height="([\d.]+)" viewBox="58 18 160 160">\n([\s\S]*?)\n<\/svg>/);
  if (!block) throw new Error(`${SOURCE}: logo block not found`);
  if (block[1] !== block[2]) throw new Error(`${SOURCE}: logo is not square`);
  if (block[3] !== logoDrawing()) throw new Error(`${SOURCE}: logo differs from ${LOGO}`);
  const canvas = svg.match(/^<svg [^>]*width="(\d+)" height="(\d+)" viewBox="0 0 (\d+) (\d+)"/);
  if (!canvas || +canvas[1] !== SOCIAL_IMAGE.width || +canvas[2] !== SOCIAL_IMAGE.height || canvas[3] !== canvas[1] || canvas[4] !== canvas[2]) throw new Error(`${SOURCE}: canvas is not ${SOCIAL_IMAGE.width} x ${SOCIAL_IMAGE.height}`);
  return svg;
}

const FONT_FILES = [
  ['Instrument Sans', 'normal', '400 700', '@fontsource-variable/instrument-sans/files/instrument-sans-latin-standard-normal.woff2'],
  ['Instrument Serif', 'italic', '400', '@fontsource/instrument-serif/files/instrument-serif-latin-400-italic.woff2'],
  ['JetBrains Mono', 'normal', '100 800', '@fontsource-variable/jetbrains-mono/files/jetbrains-mono-latin-wght-normal.woff2'],
];
function fontFaces() {
  return FONT_FILES.map(([family, style, weight, file]) => {
    let data;
    try { data = read(`tools/node_modules/${file}`).toString('base64'); } catch { throw new Error(`Font ${file} missing: run npm ci in tools/`); }
    return `@font-face{font-family:'${family}';font-style:${style};font-weight:${weight};src:url(data:font/woff2;base64,${data}) format('woff2')}`;
  }).join('\n');
}

export async function renderCard() {
  const svg = checkSource();
  const { chromium } = createRequire(import.meta.url)('playwright');
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: SOCIAL_IMAGE.width, height: SOCIAL_IMAGE.height }, deviceScaleFactor: 1 });
    await page.setContent(`<!doctype html><meta charset="utf-8"><style>${fontFaces()}\nhtml,body{margin:0;background:#0B0C0E}svg{display:block}</style>${svg}`);
    const loaded = await page.evaluate(async () => { await document.fonts.ready; return [...document.fonts].map((f) => `${f.family}:${f.status}`); });
    if (loaded.length !== FONT_FILES.length || loaded.some((s) => !s.endsWith(':loaded'))) throw new Error(`Fonts not loaded: ${loaded.join(', ')}`);
    return await page.screenshot({ type: 'png', clip: { x: 0, y: 0, width: SOCIAL_IMAGE.width, height: SOCIAL_IMAGE.height } });
  } finally { await browser.close(); }
}

const pngSize = (buf) => (buf.toString('ascii', 1, 4) === 'PNG' ? [buf.readUInt32BE(16), buf.readUInt32BE(20)] : null);

async function compare(a, b) {
  const { chromium } = createRequire(import.meta.url)('playwright');
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    return await page.evaluate(async ([a, b, w, h]) => {
      const px = async (s) => { const i = new Image(); await new Promise((ok, no) => { i.onload = ok; i.onerror = no; i.src = `data:image/png;base64,${s}`; }); const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); x.drawImage(i, 0, 0); return x.getImageData(0, 0, w, h).data; };
      const A = await px(a), B = await px(b); let sum = 0, strong = 0;
      for (let k = 0; k < A.length; k += 4) { const d = Math.max(Math.abs(A[k] - B[k]), Math.abs(A[k + 1] - B[k + 1]), Math.abs(A[k + 2] - B[k + 2])); sum += d; if (d > 96) strong += 1; }
      return { mean: sum / (w * h), strong };
    }, [a.toString('base64'), b.toString('base64'), SOCIAL_IMAGE.width, SOCIAL_IMAGE.height]);
  } finally { await browser.close(); }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  const png = await renderCard();
  if (process.argv.includes('--check')) {
    const committed = read(OUTPUT);
    const size = pngSize(committed);
    if (!size || size[0] !== SOCIAL_IMAGE.width || size[1] !== SOCIAL_IMAGE.height) throw new Error(`${OUTPUT} is not a ${SOCIAL_IMAGE.width} x ${SOCIAL_IMAGE.height} PNG`);
    // Anti-aliasing can differ slightly between Chromium builds; layout, text or colour changes cannot pass.
    const d = await compare(committed, png);
    if (d.mean > 0.5 || d.strong > 200) throw new Error(`${OUTPUT} is not current with ${SOURCE} (mean ${d.mean.toFixed(3)}, strong ${d.strong}); run node tools/og-card.mjs`);
    console.log(`${OUTPUT} is current with ${SOURCE}: logo equals ${LOGO}, ${size.join(' x ')}, mean pixel difference ${d.mean.toFixed(3)}`);
  } else {
    writeFileSync(new URL(OUTPUT, root), png);
    console.log(`Wrote ${OUTPUT} (${png.length} bytes) from ${SOURCE}`);
  }
}
