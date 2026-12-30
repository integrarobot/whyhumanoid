// Real-browser check of the conceptual task replay (24 Dec 2026), against a local server: the real app (server/public), the
// real API (server/src/app.js) on Node's SQLite, the real /simulators/ assets, synthetic data and a synthetic delivery.
// Nothing leaves this machine.
//   node tools/verify-task-replay.mjs [--shots <dir>]
// Checks: the Diagnostic tab links the frozen scene of the issued release; the replay opens with the release id, terms,
// ledger and physical tests; play, pause and restart; the local editor (conflict blocks playback, reset restores it,
// nothing is sent); English and Spanish; the synthetic examples (humanoid with its verified model, cobot station); 390
// and 1280 px without page overflow; no WebGL; another account, a case without its delivered diagnostic and a signed-out
// visitor see nothing of the scene; teardown when leaving; no script errors.
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { readFileSync, mkdirSync, existsSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { extname, normalize } from 'node:path';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const root = fileURLToPath(new URL('../', import.meta.url));
const { setupLegacyDiagnostic: setup, sendWebhook, operatorSignIn, T0 } = await import('../server/test/helpers.js');
const { FIXTURES, RELEASE_CONTENT, ownerWithCase, purchaseDiagnostic } = await import('../server/test/planner-fixtures.js');
const { EXAMPLES } = await import('../simulators/assets/task-replay/model.mjs');
const arg = (n) => (process.argv.includes(n) ? process.argv[process.argv.indexOf(n) + 1] : null);
const shots = arg('--shots');
if (shots) mkdirSync(shots, { recursive: true });

const TYPES = { '.js': 'text/javascript', '.mjs': 'text/javascript', '.glb': 'model/gltf-binary', '.jpg': 'image/jpeg', '.txt': 'text/plain; charset=utf-8', '.json': 'application/json' };
const ctx = await setup();
const glbRequests = [];
const server = createServer(async (req, res) => {
  const url = new URL(req.url, base);
  const chunks = [];
  for await (const c of req) chunks.push(c);
  if (url.pathname.startsWith('/v1/')) {
    const r = await browserApp(new Request(url, { method: req.method, headers: req.headers, body: ['GET', 'HEAD'].includes(req.method) ? undefined : Buffer.concat(chunks) }));
    res.writeHead(r.status, { ...Object.fromEntries([...r.headers].filter(([k]) => k !== 'set-cookie')), ...(r.headers.getSetCookie().length ? { 'set-cookie': r.headers.getSetCookie() } : {}) });
    res.end(Buffer.from(await r.arrayBuffer()));
    return;
  }
  if (url.pathname.startsWith('/simulators/assets/')) {
    const rel = normalize(url.pathname.slice(1));
    const file = `${root}${rel}`;
    if (!rel.startsWith('simulators/assets/') || !existsSync(file) || !statSync(file).isFile()) { res.writeHead(404); res.end(); return; }
    if (rel.endsWith('.glb')) glbRequests.push(rel);
    res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream' });
    res.end(readFileSync(file));
    return;
  }
  const file = url.pathname === '/' ? 'index.html' : url.pathname.slice(1);
  if (!['index.html', 'premium.js'].includes(file)) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'content-type': file.endsWith('.js') ? 'text/javascript' : 'text/html; charset=utf-8' });
  const source = readFileSync(`${root}server/public/${file}`, 'utf8');
  res.end(file === 'index.html' ? source.replace(/^<link rel="(?:preconnect|stylesheet)" href="https:\/\/fonts\.(?:googleapis|gstatic)\.com(?:\/[^"]*)?"(?: crossorigin)?>$/gm, '') : source);
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const base = `http://localhost:${server.address().port}`;
ctx.config.allowedOrigins.push(base);
ctx.config.appUrl = `${base}/`;
const { createApp } = await import('../server/src/app.js');
const browserApp = createApp({ db: ctx.db, config: { ...ctx.config, premiumUrl: `${base}/`, allowedOrigins: [base] }, gateway: ctx.gateway, mailer: ctx.mailer });

// Seed: a delivered diagnostic whose release carries a cobot station scene bound to its task and option (synthetic).
// Review R1: bound by release key, exact title and exact configuration; the area is a (synthetic) measured value so that a
// local edit can be seen turning it into a local hypothesis.
const CONFIG = 'Six-axis cobot with vacuum gripper (synthetic configuration)';
const SCENE = { ...structuredClone(EXAMPLES.station), task: { key: 'priorities[0]', title: 'Move full crates to pallets' }, option: { key: 'alternatives[0]', title: 'Palletising cobot cell', configuration: CONFIG } };
SCENE.measurements.area = { basis: 'measured', source: 'Synthetic site survey (test fixture)' };
const { task_replay_absence: _absence, ...BASE_CONTENT } = RELEASE_CONTENT;
const CONTENT = { ...BASE_CONTENT, alternatives: [{ ...BASE_CONTENT.alternatives[0], configuration: CONFIG }, ...BASE_CONTENT.alternatives.slice(1)] };
const A = await ownerWithCase(ctx, 'replay-owner@example.com', FIXTURES.agriculture);
const op = (await operatorSignIn(ctx)).session;
const { orderId } = await purchaseDiagnostic(ctx, A, op, { sendWebhook, T0 });
const rel = (await (await ctx.call('POST', `/v1/ops/planner/orders/${orderId}/release`, { token: op, body: {} })).json()).release;
const saved = await (await ctx.call('POST', `/v1/ops/planner/releases/${rel.id}`, { token: op, body: { draft_revision: rel.draft_revision, content: { ...CONTENT, task_replay: SCENE } } })).json();
const pdf = await (await ctx.call('POST', `/v1/ops/planner/releases/${rel.id}/generate-pdf`, { token: op, body: { draft_revision: saved.draft_revision } })).json();
const delivered = await ctx.call('POST', `/v1/ops/planner/releases/${rel.id}/deliver`, { token: op, body: { content_sha256: saved.content_sha256, pdf_sha256: pdf.pdf.sha256, delivery_note: 'PDF emailed (test).' } });
if (delivered.status !== 200) throw new Error(`delivery failed ${delivered.status} ${await delivered.text()}`);
const second = (await (await ctx.call('POST', '/v1/planner/cases', { token: A.session, body: { name: 'Second project', objective: 'No diagnostic yet' } })).json()).case.id;
await ownerWithCase(ctx, 'replay-other@example.com', FIXTURES.agriculture);

const results = [];
const check = (ok, label) => { results.push([ok, label]); console.log(`${ok ? 'ok  ' : 'FAIL'} ${label}`); };
const browser = await chromium.launch(process.env.WH_CHROMIUM ? { executablePath: process.env.WH_CHROMIUM } : {});
const errors = [];
async function signedIn(email, viewport, { scale = 1, init } = {}) {
  const context = await browser.newContext({ viewport, deviceScaleFactor: scale });
  if (init) await context.addInitScript(init);
  const page = await context.newPage();
  page.on('pageerror', (e) => errors.push(`${email}: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error' && !/favicon|Failed to load resource|Error creating WebGL context/.test(m.text())) errors.push(`${email} console: ${m.text()}`); });
  if (!email) return page;
  await browserApp(new Request(`${base}/v1/auth/magic-link`, { method: 'POST', headers: { origin: base, 'content-type': 'application/json' }, body: JSON.stringify({ email }) }));
  const token = /#login=(\S+)/.exec(ctx.mailer.outbox.at(-1).text)[1];
  await page.goto(`${base}/#login=${token}`);
  await page.focus('#confirm-login-btn');
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => document.getElementById('who') && !document.getElementById('who').hidden);
  return page;
}
const go = async (page, hash) => { await page.evaluate((h) => { location.hash = h; }, hash); await page.waitForFunction(() => !document.getElementById('db-panel').hasAttribute('aria-busy')); await page.waitForTimeout(300); };
const overflow = (page) => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
const time = (page) => page.evaluate(() => Number(document.querySelector('.tr')?.dataset.time ?? NaN));
const openEditor = async (page) => { if (await page.locator('.tr-editor').getAttribute('open') === null) await page.locator('.tr-editor summary').click(); };
const replayHash = `planner/${A.caseId}/replay/${rel.id}`;

try {
  for (const [w, h] of [[1280, 900], [390, 844]]) {
    const page = await signedIn('replay-owner@example.com', { width: w, height: h }, { scale: shots ? 2 : 1 });
    await go(page, `planner/${A.caseId}/diagnostic`);
    const link = page.locator(`#pl-replay-links a[href="#${replayHash}"]`);
    check(await link.count() === 1, `${w}px: the Diagnostic tab links the frozen scene of the issued release`);
    await link.click();
    await page.waitForSelector('.tr canvas, .tr .notice');
    await page.waitForTimeout(400);
    const text = await page.locator('#pl-replay').innerText();
    check(await page.locator('[data-cargo]').count()===0, `${w}px: no catalog on issued scenes`);
    const raw = await page.locator('#pl-replay').textContent();
    check(raw.includes(`release ${rel.id}`) && raw.includes('Your Planner edits do not change it'), `${w}px: frozen with release ${rel.id}`);
    check(text.includes('not a physical simulation') && text.includes('no cycle time'), `${w}px: conceptual terms shown`);
    check(text.includes(SCENE.task.title) && text.includes(SCENE.option.title) && text.includes(CONFIG) && text.includes('Collaborative robot arm'), `${w}px: bound to the exact task, option and configuration`);
    check(/Hypothesis/.test(text) && text.includes('Physical tests still needed') && text.includes('Measure reach and payload'), `${w}px: evidence ledger and physical tests`);
    check(await page.locator('.tr svg[role="img"]').count() === 1, `${w}px: 2D plan present`);
    check(await overflow(page) <= 0, `${w}px: no page overflow (${await overflow(page)})`);
    await page.click('.tr [data-play]');
    await page.waitForTimeout(2600);
    const t1 = await time(page);
    check(t1 > 2 && (await page.locator('.tr-step').innerText()).startsWith('Moving'), `${w}px: playback runs (t=${t1})`);
    if (w === 1280 && shots) { await page.locator('.tr h3').first().scrollIntoViewIfNeeded(); await page.screenshot({ path: `${shots}/replay-frozen-1280.png`, fullPage: true }); }
    await page.click('.tr [data-pause]');
    const p1 = await time(page); await page.waitForTimeout(800); const p2 = await time(page);
    check(Math.abs(p2 - p1) < 0.05, `${w}px: pause holds the time (${p1} → ${p2})`);
    await page.click('.tr [data-restart]');
    await page.waitForTimeout(150);
    check(await time(page) < 0.6, `${w}px: restart returns to the start`);
    // Local editor: a reach that excludes the stations blocks playback; reset restores the report version.
    const posts = [];
    page.on('request', (r) => { if (r.method() !== 'GET') posts.push(r.url()); });
    await page.locator('.tr-editor summary').click();
    await page.fill('[data-p="envelope.reach"]', '0.5');
    await page.waitForTimeout(700);
    check(await page.locator('.tr [data-play]').isDisabled() && (await page.locator('.tr-conflicts').innerText()).includes('outside the stated reach'), `${w}px: editor change creates a conflict and blocks playback`);
    check((await page.locator('.tr-origin').textContent()).includes('in this browser only'), `${w}px: edited variant labelled as local`);
    await page.locator('.tr-editor summary').isVisible() || await page.locator('.tr-editor summary').click();
    await page.click('[data-reset]');
    await page.waitForTimeout(300);
    check(!(await page.locator('.tr [data-play]').isDisabled()), `${w}px: reset restores the report version`);
    // P0-3: editing a measured dimension makes it a local hypothesis; the report's measurement is shown apart, unchanged.
    const areaRow = () => page.locator('.tr-ledger tr[data-group="area"]');
    check((await areaRow().locator('[data-class]').textContent()) === 'Evidence' && await page.locator('.tr-ledger [data-frozen]').count() === 0, `${w}px: the frozen measured area is site evidence`);
    await openEditor(page);
    await page.fill('[data-p="area.length"]', '4.5');
    await page.waitForTimeout(700);
    check((await areaRow().locator('[data-class]').textContent()) === 'Local hypothesis' && (await areaRow().locator('[data-frozen]').textContent()).includes('Synthetic site survey'), `${w}px: an edited measured value becomes a local hypothesis, the frozen measurement kept apart`);
    check((await page.locator('.tr-ledger tr[data-group="envelope"] [data-class]').textContent()) === 'Hypothesis', `${w}px: unchanged groups keep their own class`);
    check(await page.locator('.tr-editor [data-p$=".basis"], .tr-editor [data-p$=".source"]').count() === 0, `${w}px: the local editor cannot set a basis or source`);
    await page.click('[data-reset]'); await page.waitForTimeout(300);
    // P1-5: a reset right after an edit, before the pending update fires, keeps the report version.
    await openEditor(page);
    await page.fill('[data-p="envelope.reach"]', '0.5');
    await page.click('[data-reset]');
    await page.waitForTimeout(700);
    check(!(await page.locator('.tr [data-play]').isDisabled()) && await page.locator('.tr-conflicts').count() === 0 && !(await page.locator('.tr-origin').textContent()).includes('in this browser only'), `${w}px: a reset immediately after an edit is not undone by a pending update`);
    check(posts.length === 0, `${w}px: the editor sends nothing (${posts.length} requests)`);
    await page.click('.tr [data-lang="es"]');
    check((await page.locator('.tr h3').first().innerText()) === 'Simulación conceptual de la tarea' && (await page.locator('.tr').getAttribute('lang')) === 'es', `${w}px: Spanish`);
    if (w === 390 && shots) await page.screenshot({ path: `${shots}/replay-frozen-390-es.png`, fullPage: true });
    // Example: humanoid mobile transfer with the verified visual model, and the cobot station.
    const requestsBefore = glbRequests.filter(p => p.includes('/cargo/')).length;
    await go(page, `planner/${A.caseId}/diagnostic`);
    await page.locator('#pl-replay-links a[href$="/example"]').click();
    await page.locator('.tr [data-lang="es"]').click();
    await page.waitForSelector('.tr canvas');
    check(glbRequests.filter(p => p.includes('/cargo/')).length === requestsBefore, `${w}px: cargo not loaded until selected`);
    async function loadCargo(name) {
      await page.selectOption('[data-package]', name);
      await page.waitForSelector(`[data-loaded="${name}"]`, {timeout:8000});
      await page.waitForTimeout(400);
      check(await overflow(page)<=0 && await page.locator('[data-close]').isChecked(), `${w}px: ${name} visible, close-up enabled`);
    }
    async function capture(name) {
      if (!shots) return;
      await page.evaluate(()=>window.scrollTo(0,0)); await page.waitForTimeout(400);
      const clip=await page.evaluate(()=>{
        const r=document.querySelector('[data-cargo]').getBoundingClientRect();
        return {x:r.left+scrollX,y:r.top+scrollY,width:r.width,height:document.querySelector('.tr-step').getBoundingClientRect().bottom-r.top+12};
      });
      await page.screenshot({path:`${shots}/${name}-${w}.png`,clip,fullPage:true});
    }
    await loadCargo('crate');
    check((await page.innerText('[data-message]')).includes('402 × 601 × 227'), `${w}px: original tote scale`);
    check((await page.innerText('[data-message]')).includes('Faltan medidas reales') && (await page.innerText('[data-message]')).includes('Prueba el agarre y la retención'), `${w}px: missing site data and the next physical test are stated`);
    check((await page.innerText('[data-physics]')).includes('no se usan ni se validan') && (await page.innerText('[data-physics]')).includes('Sin simulación en Isaac'), `${w}px: visual GLB kept apart from the physical USD`);
    check(await page.locator('[data-cargo] a[href$="/cargo/LICENSE.txt"]').count() === 1 && (await page.getAttribute('[data-cargo] [data-source]', 'href')).endsWith('/c87614185fef57102b9c9dc1d44b5fa7a2a5d844/storage_crate_plasticBlack_a01'), `${w}px: attribution, licence and pinned source`);
    await page.click('[data-play]');
    await page.waitForFunction(()=>Number(document.querySelector('.tr').dataset.time)>2.4);
    await page.click('[data-pause]');
    await capture('transfer');
    await page.click('[data-cargo] summary');
    const mm=page.locator('[data-mm]');
    await mm.nth(0).fill('470');
    check((await page.innerText('[data-message]')).includes('Introduce las tres'), `${w}px: incomplete dimensions fall back`);
    await mm.nth(1).fill('600');await mm.nth(2).fill('300');
    check((await page.innerText('[data-message]')).includes('470 × 600 × 300'), `${w}px: visual resize`);
    await page.click('[data-natural]');
    await page.selectOption('[data-package]','');
    check(await page.locator('[data-detail]').isHidden(), `${w}px: proxy restored`);
    await page.waitForTimeout(1500);
    check((await page.locator('.tr').textContent()).includes('Ejemplo sintético'), `${w}px: synthetic example labelled`);
    check(glbRequests.includes('simulators/assets/models/eve_r3/eve_r3.glb') && (await page.locator('.tr a[href$="eve_r3/LICENSE.txt"]').count()) === 1, `${w}px: verified EVE R3 model with its licence`);
    if (w === 1280 && shots) { await page.click('.tr [data-play]'); await page.waitForTimeout(4000); await page.locator('.tr-stage').screenshot({ path: `${shots}/replay-example-transfer-1280.png` }); }
    await page.click('[data-ex="station"]');
    if(await page.getAttribute('.tr','lang')!=='es') await page.click('.tr [data-lang=es]');
    await page.waitForTimeout(300);
    check((await page.locator('.tr').innerText()).includes('Brazo colaborativo'), `${w}px: second robot class from the same viewer`);
    check(await overflow(page) <= 0, `${w}px: example without page overflow`);
    await loadCargo('box');
    check((await page.innerText('[data-message]')).includes('413 × 414 × 418'), `${w}px: carton dimensions`);
    await capture('station');
    await page.selectOption('[data-package]','');
    await page.route('**/cargo/crate.glb',r=>r.abort());
    await page.selectOption('[data-package]','crate');
    await page.waitForFunction(()=>document.querySelector('[data-message]').textContent.includes('conserva el bloque'));
    await page.unroute('**/cargo/crate.glb');
    check(await page.locator('[data-close]').isDisabled(), `${w}px: GLB error uses proxy`);
    // P1-5: replacing the scene right after an edit drops the pending update.
    await openEditor(page);
    await page.fill('[data-p="envelope.reach"]', '0.3');
    await page.click('[data-ex="transfer"]');
    if(await page.getAttribute('.tr','lang')!=='es') await page.click('.tr [data-lang=es]');
    await page.waitForTimeout(700);
    check((await page.locator('.tr').textContent()).includes('Ejemplo sintético') && !(await page.locator('.tr-origin').textContent()).includes('solo en este navegador') && await page.locator('.tr-conflicts').count() === 0, `${w}px: replacing the scene right after an edit is not overwritten by the pending update`);
    await page.click('[data-ex="station"]'); await page.waitForTimeout(300);
    // Teardown: leaving the view, even right after an edit, stops the loop, drops the pending update and removes the canvas.
    await openEditor(page);
    await page.fill('[data-p="envelope.reach"]', '0.3');
    await go(page, `planner/${A.caseId}/diagnostic`);
    await page.waitForTimeout(500);
    check(await page.locator('canvas').count() === 0 && await page.locator('.tr').count() === 0, `${w}px: viewer torn down when leaving, pending update dropped`);
    // A case of the same owner without its delivered diagnostic.
    await go(page, `planner/${second}/replay/${rel.id}`);
    const fallback = await page.locator('#pl-replay').innerText();
    check(fallback.includes('opens with the delivered diagnostic') || fallback.includes('not in this case'), `${w}px: other case of the owner gets the fallback`);
    check(!fallback.includes(SCENE.option.title), `${w}px: fallback shows nothing of the scene`);
    await page.context().close();
  }
  // No WebGL: the 2D plan and every text remain; playback controls are disabled.
  {
    const page = await signedIn('replay-owner@example.com', { width: 1280, height: 900 }, { init: () => { const g = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (k, ...a) { return /webgl/.test(k) ? null : g.call(this, k, ...a); }; } });
    await go(page, replayHash);
    await page.waitForSelector('.tr .notice');
    const text = await page.locator('.tr').innerText();
    check(text.includes('3D view unavailable') && await page.locator('.tr svg[role="img"]').count() === 1 && await page.locator('.tr [data-play]').isDisabled(), 'no WebGL: 2D plan, texts and disabled playback');
    await page.context().close();
  }
  // Another account and a signed-out visitor.
  {
    const page = await signedIn('replay-other@example.com', { width: 1280, height: 900 });
    await go(page, replayHash);
    const text = await page.locator('#db-panel').innerText();
    check(!text.includes(SCENE.option.title) && await page.locator('.tr').count() === 0, 'another account sees nothing of the scene');
    await page.context().close();
    const anon = await signedIn(null, { width: 1280, height: 900 });
    await anon.goto(`${base}/#${replayHash}`);
    await anon.waitForTimeout(1500);
    check(!(await anon.locator('body').innerText()).includes(SCENE.option.title) && await anon.locator('.tr').count() === 0, 'signed-out visitor sees nothing of the scene');
    await anon.context().close();
  }
  check(errors.length === 0, `no script errors${errors.length ? ': ' + errors.join(' | ') : ''}`);
} finally {
  await browser.close();
  server.close();
}
const failed = results.filter(([ok]) => !ok).length;
console.log(`${results.length - failed}/${results.length} checks passed`);
process.exit(failed ? 1 : 0);
