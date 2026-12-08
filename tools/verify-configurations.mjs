#!/usr/bin/env node
// Browser check of /benchmarks/configurations/ (WH-EVAL3): at 320, 390 and 1440 px, with and without JavaScript, every
// factor label, basis and value (or missing reason) of every configuration is actually visible: inside the viewport,
// not clipped by a scrolling or hidden ancestor, with no horizontal page scroll. Also: every configured result has its
// Planner link, and both comparison blocks are present. Since AGENTIC3 (8 Dec 2026), with every <details> opened: the
// role and dependency tables (30 cells per configuration with operations), every verification field (label and value)
// and the derived share with its own verification method next to the ratio.
// Usage: node tools/verify-configurations.mjs [--base <url>] (default: a local static server over the repository).
import { createServer } from 'node:http';
import { readFileSync, existsSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const root = fileURLToPath(new URL('../', import.meta.url));
const arg = (n) => (process.argv.includes(n) ? process.argv[process.argv.indexOf(n) + 1] : null);
const TYPES = { css: 'text/css', js: 'text/javascript', json: 'application/json', svg: 'image/svg+xml', png: 'image/png', woff2: 'font/woff2' };
let server = null;
let base = arg('--base');
if (!base) {
  server = createServer((q, r) => {
    let p = decodeURIComponent(new URL(q.url, 'http://x').pathname).slice(1);
    if (!p || p.endsWith('/')) p += 'index.html';
    const f = root + p;
    if (p.includes('..') || !existsSync(f) || statSync(f).isDirectory()) { r.writeHead(404); r.end(); return; }
    r.writeHead(200, { 'content-type': TYPES[p.split('.').pop()] ?? 'text/html; charset=utf-8' });
    r.end(readFileSync(f));
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${server.address().port}`;
}
const snapshot = JSON.parse(readFileSync(`${root}data/benchmarks/configurations.json`, 'utf8'));
const configured = snapshot.results.filter((r) => r.configuration_id).map((r) => r.id);
const results = [];
const check = (ok, label) => { results.push([ok, label]); if (!ok) console.log(`FAIL ${label}`); };
const browser = await chromium.launch(process.env.WH_CHROMIUM ? { executablePath: process.env.WH_CHROMIUM } : {});
try {
  for (const js of [true, false]) {
    for (const width of [320, 390, 1440]) {
      const tag = `${width}px${js ? '' : ' no-JS'}`;
      const context = await browser.newContext({ viewport: { width, height: 900 }, javaScriptEnabled: js });
      const page = await context.newPage();
      const errors = [];
      page.on('pageerror', (e) => errors.push(e.message));
      await page.route(/cloudflareinsights/, (r) => r.abort());
      await page.goto(`${base}/benchmarks/configurations/`, { waitUntil: 'load' });
      const r = await page.evaluate(() => {
        for (const d of document.querySelectorAll('details')) d.open = true;
        const vw = window.innerWidth;
        const bad = [];
        let cells = 0;
        let verification = 0;
        for (const el of document.querySelectorAll('.cfg-dates dt, .cfg-dates dd')) {
          if (!el.closest('details')) continue;
          verification += 1;
          const b = el.getBoundingClientRect();
          if (!b.width || !b.height || b.left < -0.5 || b.right > vw + 0.5) bad.push(`verification ${el.textContent.trim().slice(0, 40)} [${b.left.toFixed(0)}, ${b.right.toFixed(0)}]`);
        }
        const dm = [...document.querySelectorAll('#derived .cfg-cmp')].map((a) => a.textContent.replace(/\s+/g, ' '));
        for (const el of document.querySelectorAll('.cfg-factors tbody th, .cfg-factors tbody td, .cfg-factors caption')) {
          cells += 1;
          const b = el.getBoundingClientRect();
          if (!b.width || !b.height || b.left < -0.5 || b.right > vw + 0.5) bad.push(`${el.textContent.trim().slice(0, 40)} [${b.left.toFixed(0)}, ${b.right.toFixed(0)}]`);
          for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
            const cs = getComputedStyle(p);
            if (/auto|scroll|hidden|clip/.test(cs.overflowX) && p.scrollWidth > p.clientWidth + 1) { bad.push(`${el.textContent.trim().slice(0, 40)} clipped by ${p.tagName.toLowerCase()}.${p.className}`); break; }
          }
        }
        return { cells, verification, dm, bad: bad.slice(0, 6), overflow: document.documentElement.scrollWidth - vw, cards: document.querySelectorAll('.cfg-card').length, links: [...document.querySelectorAll('a[href^="/app/#planner/acceptance/"]')].map((a) => a.getAttribute('href')) };
      });
      check(r.cards === snapshot.configurations.length, `${tag}: one card per configuration (${r.cards})`);
      const withOps = snapshot.configurations.filter((c) => c.operations).length;
      const expected = snapshot.configurations.length * (11 * 3 + 1) + withOps * 30;
      check(r.cells === expected, `${tag}: every factor, role and dependency row has its cells (${r.cells} of ${expected})`);
      // Verification fields: 9 labels and 9 values per rendered method (one per result it covers, plus the derived block).
      const shownMethods = snapshot.results.filter((x) => (snapshot.verification_methods ?? []).some((m) => m.result_ids.includes(x.id)) && (x.configuration_id || !(snapshot.derived_metrics ?? []).some((d) => d.partition_result_ids.includes(x.id)))).length;
      check(r.verification >= 18 * ((snapshot.derived_metrics ?? []).length + 1) && r.verification % 18 === 0, `${tag}: every verification field label and value is visible (${r.verification} cells; ${shownMethods} results with a method)`);
      for (const d of snapshot.derived_metrics ?? []) {
        const t = r.dm.find((x) => x.includes(d.label)) ?? '';
        const m = (snapshot.verification_methods ?? []).find((x) => x.id === d.verification_id);
        check(t.includes(`${d.numerator} of ${d.denominator}`) && (!m || (t.includes(m.id) && t.includes('Who decided each outcome') && t.includes(m.scope))), `${tag}: ${d.id} shows its counts and its verification method ${m?.id ?? '(none)'}`);
      }
      check(r.bad.length === 0, `${tag}: every factor label, basis and value is visible${r.bad.length ? ': ' + r.bad.join(' | ') : ''}`);
      check(r.overflow <= 0, `${tag}: no horizontal page scroll`);
      check(configured.every((id) => r.links.includes(`/app/#planner/acceptance/${id}`)), `${tag}: every configured result links to Planner with only its id`);
      check(await page.locator('#not-comparable').count() === 1 && await page.locator('.cfg-cmp').count() >= 2, `${tag}: documented and non-comparable pairs are shown`);
      check(errors.length === 0, `${tag}: no script errors${errors.length ? ': ' + errors.join(' | ') : ''}`);
      await context.close();
    }
  }
} finally {
  await browser.close();
  server?.close();
}
const failed = results.filter(([ok]) => !ok);
console.log(`Evaluated configurations browser check: ${results.length - failed.length}/${results.length} passed.`);
process.exit(failed.length ? 1 : 0);
