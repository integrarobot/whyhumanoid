#!/usr/bin/env node
// Render the ten A4 company sheets (WH-DIVERSIFICATION-ES-20261216, draft) to PDF and PNG.
//   node tools/build-diversification-sheets.mjs --out <dir> [--lang es|en] [--only 1,2]
// Writes <out>/<lang>/NN-slug.pdf and .png (A4 at 150 dpi-equivalent, deviceScaleFactor 2) and, without --only,
// <out>/<lang>/all.pdf. Fails if any sheet's content reaches the footer or any logo fails to load.
import { createRequire } from 'node:module';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { loadSheets, renderSheetsHtml, slug } from './diversification/sheets-view.mjs';

const arg = (k, d) => (process.argv.includes(k) ? process.argv[process.argv.indexOf(k) + 1] : d);
const out = arg('--out');
if (!out) throw new Error('--out <dir> is required');
const langs = arg('--lang') ? [arg('--lang')] : ['es', 'en'];
const only = arg('--only') ? arg('--only').split(',').map(Number) : null;
const playwright = createRequire(import.meta.url)('playwright');
const { PDFDocument } = createRequire(new URL('../server/package.json', import.meta.url))('pdf-lib');

const browser = await playwright.chromium.launch(process.env.PW_CHROMIUM ? { executablePath: process.env.PW_CHROMIUM } : {});
try {
  for (const lang of langs) {
    const dir = `${out}/${lang}`;
    mkdirSync(dir, { recursive: true });
    const cases = loadSheets(lang).filter((c) => !only || only.includes(c.numero));
    const page = await browser.newPage({ viewport: { width: 794, height: 1123 }, deviceScaleFactor: 2 });
    for (const c of cases) {
      await page.setContent(renderSheetsHtml(lang, [c.numero]), { waitUntil: 'load' });
      await page.evaluate(() => document.fonts.ready);
      const check = await page.evaluate(() => {
        const s = document.querySelector('.sheet');
        const foot = s.querySelector('.foot').getBoundingClientRect().top;
        const last = s.querySelector('.sources').getBoundingClientRect().bottom;
        const logo = s.querySelector('.logo');
        return { gap: foot - last, logo: logo.tagName !== 'IMG' ? 'missing' : logo.complete && logo.naturalWidth > 0, w: logo.getBoundingClientRect().width,
          h: logo.getBoundingClientRect().height };
      });
      if (check.gap < 2) throw new Error(`${lang} ${c.numero}: content reaches the footer (${check.gap}px)`);
      if (check.logo === 'missing') console.warn(`${lang} ${c.numero}: LOGO PENDING`);
      else if (!check.logo) throw new Error(`${lang} ${c.numero}: logo did not load`);
      const name = `${String(c.numero).padStart(2, '0')}-${slug(c.empresa)}`;
      await page.screenshot({ path: `${dir}/${name}.png`, fullPage: false });
      writeFileSync(`${dir}/${name}.pdf`, await page.pdf({ format: 'A4', printBackground: true, preferCSSPageSize: true }));
      console.log(`${lang} ${name}: free space ${Math.round(check.gap)}px, logo ${Math.round(check.w)}x${Math.round(check.h)}px`);
    }
    await page.close();
    if (!only) {
      const merged = await PDFDocument.create();
      for (const c of cases) {
        const src = await PDFDocument.load(readFileSync(`${dir}/${String(c.numero).padStart(2, '0')}-${slug(c.empresa)}.pdf`));
        for (const p of await merged.copyPages(src, src.getPageIndices())) merged.addPage(p);
      }
      merged.setTitle(lang === 'es' ? 'Diez casos europeos de diversificación industrial' : 'Ten European industrial diversification cases');
      merged.setAuthor('Why Humanoid? · Integrarobot');
      writeFileSync(`${dir}/all.pdf`, await merged.save());
      console.log(`${lang}: ${merged.getPageCount()} pages in all.pdf`);
    }
  }
} finally {
  await browser.close();
}
