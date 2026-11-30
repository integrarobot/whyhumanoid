#!/usr/bin/env node
// Software in a real browser (30 Nov 2026), against a local copy or production:
//
//   node tools/verify-software.mjs --base https://whyhumanoid.com
//
// /software/ without JavaScript (every entry, task, profile and the comparison in the HTML) and with it (filters one by
// one and combined, search, task links, reset, empty state, address state, back button, keyboard focus); the ten profile
// pages and the comparison; no horizontal scroll at 320, 390 and 1366 px. Prints one line per failed check.

import { createRequire } from 'node:module';

const { chromium } = createRequire(import.meta.url)('playwright');
const arg = (n, d = null) => (process.argv.includes(n) ? process.argv[process.argv.indexOf(n) + 1] : d);
const BASE = arg('--base', 'http://127.0.0.1:8765').replace(/\/$/, '');
let passed = 0;
const failed = [];
const check = (ok, label) => { if (ok) passed += 1; else failed.push(label); };

const browser = await chromium.launch();
// The atlas is read through the browser, which uses the environment's proxy like the pages do.
const atlas = await (async () => { const ctx = await browser.newContext(); const p = await ctx.newPage(); const r = await p.goto(`${BASE}/data/software/atlas.json?v=${Date.now()}`); const j = await r.json(); await ctx.close(); return j; })();
const canon = atlas.entries.filter((e) => e.canonical);
const tasksOf = (e) => new Set([...e.task_ids, ...e.profile_task_ids]);
const key = (name) => name.replace(/\s+/g, '_');
// Distinct entries (identities) with at least one row matching every active filter; robot and evidence together must
// hold for one and the same documented relation.
const expect = (f) => new Set(atlas.entries.filter((e) => (!f.task || (f.task === 'none' ? e.no_task : tasksOf(e).has(f.task)))
  && (!f.type || e.resource_type === f.type || e.profile_type === f.type)
  && (!f.access || (f.access === 'not-reviewed' ? !e.access_tags.length : e.access_tags.includes(f.access)))
  && (!f.robot || e.robots.some((r) => key(r.robot) === f.robot))
  && (!f.evidence || e.robots.some((r) => r.classes.includes(f.evidence)))
  && (!(f.robot && f.evidence) || e.robots.some((r) => key(r.robot) === f.robot && r.classes.includes(f.evidence)))).map((e) => e.identity)).size;
const v = `v=${Date.now()}`;

// 1. No JavaScript: the whole content is in the HTML; the filter form stays hidden.
{
  const ctx = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 390, height: 844 } });
  const p = await ctx.newPage();
  await p.goto(`${BASE}/software/?${v}`);
  check(await p.locator('tr[data-key]').count() === atlas.entries.length, `no-JS: ${atlas.entries.length} entry rows`);
  check(!(await p.locator('#sf').isVisible()), 'no-JS: filter form hidden');
  check(await p.locator('.sw-task').count() === atlas.tasks.length + 2, 'no-JS: task cards');
  check(await p.locator('.sw-pc').count() === atlas.profiles.length, 'no-JS: profile cards');
  for (const pr of atlas.profiles) {
    await p.goto(`${BASE}/software/${pr.id}/?${v}`);
    const text = await p.locator('main').innerText();
    check(text.includes(pr.facts.limitations[0].text) && text.includes(pr.version_scope), `no-JS profile ${pr.id}: limits and scope`);
    check(await p.locator('.sw-sources li').count() === pr.sources.length, `no-JS profile ${pr.id}: sources`);
  }
  for (const c of atlas.comparisons) {
    await p.goto(`${BASE}/software/compare/${c.id}/?${v}`);
    check(await p.locator('.sw-ct tbody tr').count() === c.rows.length, `no-JS comparison ${c.id}: rows`);
  }
  await ctx.close();
}
// 2. With JavaScript, phone and desktop.
for (const [w, h] of [[320, 700], [390, 844], [1366, 900]]) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h } });
  const p = await ctx.newPage();
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  const ov = async (label) => check(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${w}px ${label}: no horizontal scroll`);
  const count = async () => p.evaluate(() => new Set([...document.querySelectorAll('tr[data-key]')].filter((r) => !r.hidden).map((r) => r.dataset.identity)).size);
  const set = async (f) => {
    await p.goto(`${BASE}/software/?${new URLSearchParams(f)}#explore`);
    await p.waitForSelector('#sf:not([hidden])');
  };
  await p.goto(`${BASE}/software/?${v}`);
  await p.waitForSelector('#sf:not([hidden])');
  await ov('category');
  check(await count() === canon.length, `${w}px: all ${canon.length} entries shown`);
  check((await p.textContent('#sf-count')).trim() === `${canon.length} entries`, `${w}px: count text`);
  for (const f of [{ task: 'simulation' }, { task: 'none' }, { type: 'model' }, { type: 'unknown' }, { access: 'model-weights' }, { access: 'not-reviewed' }, { robot: 'Unitree_G1' }, { evidence: 'demo' },
    { task: 'simulation', type: 'simulator' }, { task: 'robot-learning', access: 'model-weights' }, { robot: 'Unitree_G1', evidence: 'virtual' },
    // Robot and evidence must hold for the same relation (Codex review): each of these is empty.
    { robot: 'Unitree_H1-2', evidence: 'demo' }, { robot: 'DROID_platform', evidence: 'demo' }, { robot: 'SO-101', evidence: 'virtual' }]) {
    await set(f);
    check(await count() === expect(f), `${w}px filter ${JSON.stringify(f)}: ${expect(f)} expected, ${await count()} shown`);
  }
  for (const f of [{ robot: 'Unitree_H1-2', evidence: 'demo' }, { robot: 'DROID_platform', evidence: 'demo' }, { robot: 'SO-101', evidence: 'virtual' }]) check(expect(f) === 0, `cross pair ${JSON.stringify(f)} is empty in the atlas`);
  // A secondary list membership on its own: one entry on screen, counted once.
  await set({ type: 'unknown', q: 'Lightwheel' });
  check(await count() === 1 && (await p.textContent('#sf-count')).trim() === `Showing 1 of ${canon.length} entries`, `${w}px Lightwheel world-model membership counted once`);
  // All entries from a filtered view clears every filter.
  await set({ task: 'simulation', type: 'simulator' });
  await p.click('.sw-task-all a');
  await p.waitForTimeout(150);
  check(await count() === canon.length && !new URL(p.url()).search, `${w}px "All entries" clears the filters`);
  // Search and a combination with no result: the empty state and its reset.
  await set({ q: 'genesis' });
  const g = await p.evaluate(() => [...document.querySelectorAll('tr[data-key]')].filter((r) => !r.hidden).map((r) => r.querySelector('td a')?.textContent));
  check(g.includes('Genesis') && g.includes('Genesis AI'), `${w}px search "genesis": the simulator and the company, kept apart`);
  await set({ task: 'fleet-operations', robot: 'Unitree_G1' });
  check(await p.locator('#sf-empty').isVisible(), `${w}px empty state`);
  await p.click('#sf-empty [data-sf-clear]');
  await p.waitForFunction(() => document.getElementById('sf-empty').hidden, null, { timeout: 3000 }).catch(() => {});
  check(await count() === canon.length && !(await p.locator('#sf-empty').isVisible()), `${w}px reset from the empty state`);
  check(!new URL(p.url()).search, `${w}px reset clears the address`);
  // Task link filters in place; the back button restores.
  await p.goto(`${BASE}/software/?${v}`);
  await p.waitForSelector('#sf:not([hidden])');
  await p.click('.sw-task a[href="?task=simulation#explore"]');
  check(await count() === expect({ task: 'simulation' }) && (await p.inputValue('#sf-task')) === 'simulation', `${w}px task link filters`);
  await p.goBack();
  await p.waitForTimeout(150);
  check(await count() === canon.length, `${w}px back restores all entries`);
  // Keyboard: a select reached by Tab shows a visible focus ring.
  await p.focus('#sf-q');
  await p.keyboard.press('Tab');
  const focus = await p.evaluate(() => ({ id: document.activeElement.id, outline: getComputedStyle(document.activeElement).outlineStyle }));
  check(focus.id === 'sf-task' && focus.outline !== 'none', `${w}px keyboard focus on the task select (${JSON.stringify(focus)})`);
  for (const pr of atlas.profiles) {
    await p.goto(`${BASE}/software/${pr.id}/?${v}`);
    await ov(`profile ${pr.id}`);
  }
  await p.goto(`${BASE}/software/compare/isaac-sim-vs-genesis/?${v}`);
  await ov('comparison');
  check(!errors.length, `${w}px page errors: ${errors.join('; ')}`);
  await ctx.close();
}
await browser.close();
console.log(`Software browser checks: ${passed} passed, ${failed.length} failed.`);
for (const f of failed) console.log(`FAILED ${f}`);
process.exit(failed.length ? 1 : 0);
