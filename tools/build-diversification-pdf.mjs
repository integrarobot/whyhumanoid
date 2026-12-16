#!/usr/bin/env node
// Render the free casebook "Ten European industrial diversification cases" in English and Spanish from
// tools/diversification/cases.json (WH-DIVERSIFICATION-ES-20261216, draft).
//   node tools/build-diversification-pdf.mjs            build both PDFs (Playwright Chromium)
//   node tools/build-diversification-pdf.mjs --html es  print the Spanish print HTML
//   node tools/build-diversification-pdf.mjs --check    verify page count and source fingerprint, no browser
// Each page must fit its A4 sheet: the build fails if any sheet's content overflows.
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync } from 'node:fs';
import { CASEBOOK_TITLE, casebookPageCount, renderCasebookHtml } from './diversification/casebook-view.mjs';
import { casebookProblems } from './diversification/model.mjs';
import { PDF_PATHS } from './diversification/offer.mjs';

const requireServer = createRequire(new URL('../server/package.json', import.meta.url));
const { PDFDocument } = requireServer('pdf-lib');
const problems = casebookProblems();
if (problems.length) throw new Error(`Casebook source: ${problems.join('; ')}`);

const pages = casebookPageCount();
const stamp = (html) => `Casebook source SHA-256 ${createHash('sha256').update(html).digest('hex')}`;
const file = (lang) => new URL(`..${PDF_PATHS[lang]}`, import.meta.url);
const arg = process.argv;

if (arg.includes('--html')) {
  process.stdout.write(renderCasebookHtml(arg[arg.indexOf('--html') + 1] === 'es' ? 'es' : 'en'));
} else if (arg.includes('--check')) {
  for (const lang of ['en', 'es']) {
    const pdf = await PDFDocument.load(readFileSync(file(lang)), { updateMetadata: false });
    if (pdf.getPageCount() !== pages) throw new Error(`${lang}: ${pdf.getPageCount()} pages, expected ${pages}`);
    if (pdf.getTitle() !== CASEBOOK_TITLE[lang] || pdf.getSubject() !== stamp(renderCasebookHtml(lang))) {
      throw new Error(`${lang}: casebook PDF is stale. Run node tools/build-diversification-pdf.mjs.`);
    }
  }
  console.log(`Both ${pages}-page casebooks match their source.`);
} else {
  const require = createRequire(import.meta.url);
  const playwright = require('playwright');
  const browser = await playwright.chromium.launch();
  try {
    for (const lang of ['en', 'es']) {
      const html = renderCasebookHtml(lang);
      const page = await browser.newPage();
      await page.setContent(html, { waitUntil: 'load' });
      await page.evaluate(() => document.fonts.ready);
      const overflow = await page.$$eval('.sheet', (sheets) => sheets.map((s) => {
        const c = s.querySelector('.content');
        const footer = s.querySelector('.footer').getBoundingClientRect().top;
        return c.getBoundingClientRect().bottom > footer - 2 ? s.id : null;
      }).filter(Boolean));
      if (overflow.length) throw new Error(`${lang}: content overflows on ${overflow.join(', ')}`);
      const printed = await page.pdf({ format: 'A4', printBackground: true, preferCSSPageSize: true });
      await page.close();
      const pdf = await PDFDocument.load(printed, { updateMetadata: false });
      if (pdf.getPageCount() !== pages) throw new Error(`${lang}: printed ${pdf.getPageCount()} pages, expected ${pages}`);
      pdf.setTitle(CASEBOOK_TITLE[lang]);
      pdf.setAuthor('Why Humanoid? · Integrarobot');
      pdf.setSubject(stamp(html));
      pdf.setLanguage(lang === 'es' ? 'es-ES' : 'en-GB');
      const t = new Date('2026-12-16T00:00:00Z');
      pdf.setCreationDate(t);
      pdf.setModificationDate(t);
      writeFileSync(file(lang), await pdf.save());
      console.log(`Generated ${pages} pages at ${PDF_PATHS[lang]}.`);
    }
  } finally {
    await browser.close();
  }
}
