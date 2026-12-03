#!/usr/bin/env node
// Real local app and API, fictional supplier documents only. No external model, supplier or payment calls.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setup } from '../server/test/helpers.js';
import { ownerWithCase } from '../server/test/planner-fixtures.js';
import { seedProcurement } from '../server/test/planner-procurement-fixtures.js';
const require = createRequire(import.meta.url), { chromium } = require('playwright');
const root = fileURLToPath(new URL('../', import.meta.url));
const out = process.argv.includes('--out') ? process.argv[process.argv.indexOf('--out') + 1] : join(tmpdir(), 'planner-procurement-browser');
mkdirSync(out, { recursive: true });
const email = 'procurement-browser@example.com';
const ctx = await setup({ plannerProcurementEnabled: true, internalAccessEmails: [email] });
const owner = await ownerWithCase(ctx, email), seeded = await seedProcurement(ctx, owner);
const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url, base), chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    if (url.pathname.startsWith('/v1/')) {
      const r = await ctx.app(new Request(url, { method: req.method, headers: req.headers, body: ['GET', 'HEAD'].includes(req.method) ? undefined : Buffer.concat(chunks) }));
      res.writeHead(r.status, { ...Object.fromEntries([...r.headers].filter(([k]) => k !== 'set-cookie')), ...(r.headers.getSetCookie().length ? { 'set-cookie': r.headers.getSetCookie() } : {}) }); res.end(Buffer.from(await r.arrayBuffer())); return;
    }
    const file = url.pathname === '/' ? 'index.html' : url.pathname.slice(1);
    if (!['index.html', 'premium.js'].includes(file)) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { 'content-type': file.endsWith('.js') ? 'text/javascript' : 'text/html; charset=utf-8' }); res.end(readFileSync(root + 'server/public/' + file));
  } catch (e) { res.writeHead(500); res.end(String(e)); }
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const base = `http://localhost:${server.address().port}`;
ctx.config.allowedOrigins.push(base); ctx.config.appUrl = base + '/';
const browser = await chromium.launch(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE } : {});
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
const errors = [], results = [];
page.on('pageerror', e => errors.push(e.message));
const check = (v, text) => { assert.ok(v, text); results.push(text); };
async function workspace() { return (await (await ctx.call('GET', `/v1/planner/cases/${owner.caseId}/procurement`, { token: owner.session })).json()).workspace; }
async function save() { await page.locator('#pc-editor button[type=submit]').click(); await page.locator('#pc-editor').waitFor({ state: 'detached' }); }
try {
  await ctx.app(new Request(base + '/v1/auth/magic-link', { method: 'POST', headers: { origin: base, 'content-type': 'application/json' }, body: JSON.stringify({ email }) }));
  const token = /#login=(\S+)/.exec(ctx.mailer.outbox.at(-1).text)[1];
  await page.goto(`${base}/#login=${token}`); await page.locator('#confirm-login-btn').click(); await page.locator('#who').waitFor({ state: 'visible' });
  await page.goto(`${base}/#planner/${owner.caseId}/suppliers`);
  await page.getByRole('heading', { name: 'Offer matrix', exact: true }).waitFor();
  check(await page.getByText('Tray separation: excluded', { exact: true }).isVisible(), 'cheaper excluded scope remains a comparison gap');
  check(await page.getByText('Part of the headline price; counted once').isVisible(), 'bundled price is not added twice');
  for (const width of [1440, 390, 320]) {
    await page.setViewportSize({ width, height: 1000 });
    check(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `no page overflow at ${width}px`);
    await page.screenshot({ path: `${out}/suppliers-${width}.png`, fullPage: true });
  }
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.getByRole('button', { name: 'New scope line', exact: true }).click();
  await page.getByLabel('Title *', { exact: true }).fill('Training and documentation');
  await page.getByLabel('Required scope', { exact: true }).fill('Operating and recovery instructions, and operator training.');
  await page.getByLabel('Level *', { exact: true }).selectOption('mandatory');
  await save();
  check((await workspace()).lines.some(l => l.data.title === 'Training and documentation'), 'scope line created through the browser');
  await page.reload(); await page.getByRole('heading', { name: 'Offer matrix', exact: true }).waitFor();
  check(await page.getByRole('button', { name: 'Training and documentation', exact: true }).isVisible(), 'scope survives browser reload');
  await page.getByRole('button', { name: 'Preview supplier content', exact: true }).first().click();
  await page.getByRole('heading', { name: 'Exact supplier content' }).waitFor();
  const preview = await page.locator('#pc-preview pre').innerText();
  check(preview.includes('Example Supplier A') && !preview.includes('Example Supplier B') && !preview.includes('INTERNAL REQUIREMENT NOTE') && !preview.includes('PRIVATE COMMERCIAL NOTE'), 'supplier preview excludes competitor quotes and internal evidence notes');
  await page.locator('#pc-prepare input[type=checkbox]').check();
  await page.getByRole('button', { name: 'Prepare request version' }).click();
  await page.locator('#pc-prepare').waitFor({ state: 'detached' });
  const dl = page.waitForEvent('download'); await page.getByRole('button', { name: 'Download request', exact: true }).first().click(); const downloaded = await dl;
  await downloaded.saveAs(`${out}/fictional-supplier-request.md`);
  check(readFileSync(`${out}/fictional-supplier-request.md`, 'utf8').includes('600 accepted trays'), 'versioned request download contains the selected requirements');
  const cell = page.locator(`[data-pc-cell-offer="${seeded.offers[1].id}"]`).first(); await cell.click();
  await page.getByLabel('Included in the supplier scope? *', { exact: true }).selectOption('optional');
  await page.getByLabel('Treatment of this line price *', { exact: true }).selectOption('additional');
  await page.getByLabel('Separate line price (leave blank if unknown)', { exact: true }).fill('1200');
  await page.getByLabel('Separate line currency', { exact: true }).fill('EUR');
  await save();
  check((await workspace()).responses.some(r => r.data.offer_ref === seeded.offers[1].id && r.data.inclusion === 'optional' && r.data.amount === 1200), 'scope response stores optional status and separate charge');
  await page.getByRole('button', { name: 'Sustained accepted output', exact: true }).click();
  await page.getByLabel('Evidence / result state *', { exact: true }).selectOption('vendor_claim');
  await page.getByLabel('Result and limitations', { exact: true }).fill('The fictional supplier says this is achievable. No trial yet.');
  await page.getByLabel('Evidence source and locator', { exact: true }).fill('Fictional supplier email, paragraph 2.');
  await save();
  check((await workspace()).tests[0].data.status === 'vendor_claim', 'supplier declaration is distinct from a performed test');
  const requirement = await ctx.db.prepare('SELECT status FROM planner_items WHERE id = ?').bind(seeded.requirement.id).first();
  check(requirement.status === 'open', 'supplier declaration never validates the requirement');
  await page.getByRole('button', { name: 'Training and documentation', exact: true }).click();
  await page.getByLabel('Required scope', { exact: true }).fill('UNSAVED OLD EDIT: must not overwrite current data.');
  owner.revision = (await (await ctx.call('GET', `/v1/planner/cases/${owner.caseId}`, { token: owner.session })).json()).case.revision;
  const { saveProcurement } = await import('../server/test/planner-procurement-fixtures.js');
  const offer = (await workspace()).offers[0];
  assert.equal((await saveProcurement(ctx, owner, 'offers', { ...offer.data, version_label: 'FICT-CONCURRENT' }, { id: offer.id })).status, 200);
  // A separate control refreshes the case while the older editor remains open. Its original revision must survive.
  await page.getByRole('button', { name: 'Preview supplier content', exact: true }).first().click();
  await page.locator('#pc-prepare input[type=checkbox]').check();
  await page.getByRole('button', { name: 'Prepare request version' }).click();
  await page.locator('#pc-prepare').waitFor({ state: 'detached' });
  await page.locator('#pc-editor button[type=submit]').click();
  await page.locator('#pl-conflict').waitFor({ state: 'visible' });
  check(!(await workspace()).lines.some(l => l.data.description?.includes('UNSAVED OLD EDIT')), 'a refreshed page never rebases an old supplier editor silently');
  check(await page.locator('#pc-editor').isVisible(), 'conflicting supplier edit remains available to copy');
  await page.getByRole('button', { name: 'Load the latest version', exact: true }).click();
  await page.locator('#pc-editor').waitFor({ state: 'detached' });
  let releasePreview, previewStarted;
  const heldPreview = new Promise(r => { releasePreview = r; });
  const started = new Promise(r => { previewStarted = r; });
  const previewPattern = `**/v1/planner/cases/${owner.caseId}/procurement/requests/*/preview`;
  await page.route(previewPattern, async route => { const response = await route.fetch(); previewStarted(); await heldPreview; await route.fulfill({ response }); });
  await page.getByRole('button', { name: 'Preview supplier content', exact: true }).first().click();
  await started;
  await page.locator(`a[href="#planner/${owner.caseId}/requirements"]`).click();
  await page.locator('form[data-add="requirement"]').waitFor();
  releasePreview();
  await page.waitForTimeout(100);
  await page.unroute(previewPattern);
  check(await page.locator('form[data-add="requirement"]').isVisible() && await page.locator('#pc-preview').count() === 0, 'a late supplier preview never draws into another section');
  await page.goto(`${base}/#planner/${owner.caseId}/suppliers`);
  await page.getByRole('heading', { name: 'Offer matrix', exact: true }).waitFor();
  await page.screenshot({ path: `${out}/suppliers-final.png`, fullPage: true });
  await page.getByRole('button', { name: 'New scope line', exact: true }).click();
  await page.getByLabel('Title *', { exact: true }).fill('UNSAVED PRIVATE DRAFT');
  page.once('dialog', d => d.accept());
  await page.locator('#signout').click();
  await page.locator('#confirm-login-btn').waitFor({ state: 'hidden' });
  await ctx.app(new Request(base + '/v1/auth/magic-link', { method: 'POST', headers: { origin: base, 'content-type': 'application/json' }, body: JSON.stringify({ email }) }));
  const relogin = /#login=(\S+)/.exec(ctx.mailer.outbox.at(-1).text)[1];
  await page.goto(`${base}/?login-check=1#login=${relogin}`); await page.locator('#confirm-login-btn').click(); await page.locator('#who').waitFor({ state: 'visible' });
  await page.goto(`${base}/#planner/${owner.caseId}/suppliers`); await page.getByRole('heading', { name: 'Offer matrix', exact: true }).waitFor();
  check(await page.locator('#pc-editor').count() === 0 && !(await page.textContent('#db-panel')).includes('UNSAVED PRIVATE DRAFT'), 'private supplier drafts are discarded on sign-out');
  check(errors.length === 0, 'no browser script errors');
  writeFileSync(`${out}/result.json`, JSON.stringify({ ok: true, checks: results.length, results, errors }, null, 2));
  console.log(JSON.stringify({ ok: true, checks: results.length, out }));
} finally { await browser.close(); await new Promise(r => server.close(r)); ctx.db.close?.(); }
