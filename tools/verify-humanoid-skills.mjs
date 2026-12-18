// Browser checks for the Humanoid Skills Lab (WH-HSL-20261218), against the published CSP.
//   node tools/verify-humanoid-skills.mjs [--base <url>] [--out <dir>] [--full]
// Default: cold load, recorded comparison, four widths, keyboard, reduced motion, no JavaScript, no WebGL,
// missing preset and model, a cancelled fresh run and a cancelled batch (never counted), export/import parity,
// tampered and stale files, old anchors, workbench shell. --full adds one complete fresh run in the browser and
// checks that its export reads back and that its outcome equals a Node run of the same inputs is left to the
// engine tests (tools/test-humanoid-skills-engine.mjs).
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { readFileSync, createReadStream, existsSync, statSync, mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';
import * as core from '../simulators/assets/humanoid-skills-core.js';

const repo = fileURLToPath(new URL('../', import.meta.url)).replace(/\/$/, '');
const arg = (name) => (process.argv.includes(name) ? process.argv[process.argv.indexOf(name) + 1] : null);
const out = arg('--out') || join(tmpdir(), 'whyhumanoid-humanoid-skills-check');
mkdirSync(out, { recursive: true });
const { chromium } = createRequire(join(repo, 'tools/package.json'))('playwright');
const policy = JSON.parse(readFileSync(join(repo, 'ops/security/csp-policy.json'))).simulators.policy;
const mime = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.wasm': 'application/wasm', '.xml': 'text/xml', '.svg': 'image/svg+xml', '.png': 'image/png', '.txt': 'text/plain' };
const server = createServer((req, res) => {
  let p = resolve(repo, `.${decodeURIComponent(new URL(req.url, 'http://local.invalid').pathname)}`);
  if (!p.startsWith(`${repo}/`) || !existsSync(p)) { res.writeHead(404).end(); return; }
  if (statSync(p).isDirectory()) p = join(p, 'index.html');
  if (!existsSync(p)) { res.writeHead(404).end(); return; }
  res.writeHead(200, { 'content-type': mime[extname(p)] || 'application/octet-stream', 'content-security-policy': policy });
  createReadStream(p).pipe(res);
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const base = arg('--base') || `http://127.0.0.1:${server.address().port}`;
const LAB = '/simulators/labs/humanoid-skills/';
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const checks = [], errors = [];
const check = (ok, label, detail) => { checks.push({ passed: !!ok, label, detail }); console.log(ok ? 'PASS' : 'FAIL', label, detail === undefined ? '' : JSON.stringify(detail)); };
const provenance = JSON.parse(readFileSync(join(repo, 'simulators/assets/humanoid-skills/provenance.json'), 'utf8'));
const expected = { modelSha256: provenance.modelSha256, policySha256: provenance.policySha256, engineSha256: provenance.engineSha256, codeSha256: provenance.codeSha256, engineVersion: core.ENGINE_VERSION };

async function open({ width = 1280, height = 900, js = true, reduced = 'no-preference', webgl = true, route } = {}) {
  const context = await browser.newContext({ viewport: { width, height }, javaScriptEnabled: js, reducedMotion: reduced, acceptDownloads: true });
  const page = await context.newPage();
  page.setDefaultTimeout(30000);
  page.on('pageerror', (e) => errors.push({ width, message: e.message }));
  await page.route(/^https?:\/\/(?!127\.0\.0\.1)/, (r) => r.abort());
  if (route) await route(page);
  if (!webgl) await page.addInitScript(() => { const get = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (type, ...rest) { return /webgl/.test(type) ? null : get.call(this, type, ...rest); }; });
  await page.goto(base + LAB);
  return { page, context };
}
const status = (page) => page.locator('[data-hsl-status]').textContent();
async function waitStatus(page, re, ms = 60000) {
  const end = Date.now() + ms;
  while (Date.now() < end) { const s = await status(page); if (re.test(s)) return s; await page.waitForTimeout(250); }
  return status(page);
}
const tab = (page, name) => page.locator('[data-sim-workbench="skills"] [role=tab]', { hasText: new RegExp(`^${name}$`) }).click();

// 1. Cold load and the recorded comparison.
{
  const t0 = Date.now();
  const { page, context } = await open();
  const s = await waitStatus(page, /Recorded comparison ready|cannot|could not/i);
  check(/Recorded comparison ready/.test(s), 'cold load: recorded comparison ready', { ms: Date.now() - t0, status: s });
  check(/X -5 cm/.test(await page.locator('[data-hsl-label="a"]').textContent()) && /X 0 cm/.test(await page.locator('[data-hsl-label="b"]').textContent()), 'recorded X −5 cm in A and X 0 cm in B');
  check(await page.locator('[data-sim-workbench="skills"]').count() === 1, 'workbench shell present');
  const tabs = await page.locator('[data-sim-workbench="skills"] [role=tab]').allTextContents();
  check(['Compare', 'Fresh run', 'Target', 'Batch', 'Push', 'Results', 'Files', 'Info'].every((t) => tabs.includes(t)), 'all eight tabs', tabs);
  await page.locator('[data-hsl-big-play]').click();
  await page.waitForTimeout(1500);
  const t1 = parseFloat(await page.locator('[data-hsl-time]').textContent());
  check(t1 > 0.5, 'Play the recorded comparison advances the common clock', { t: t1 });
  const wbPlay = page.locator('[data-sim-workbench="skills"] [data-swb-action="play"]');
  check(await wbPlay.textContent() === 'Pause', 'transport shows Pause while replaying', await wbPlay.textContent());
  await wbPlay.click();
  const paused = parseFloat(await page.locator('[data-hsl-time]').textContent()); await page.waitForTimeout(600);
  check(parseFloat(await page.locator('[data-hsl-time]').textContent()) === paused && await wbPlay.textContent() === 'Replay', 'transport Replay toggles pause and is labelled Replay, not Run', await wbPlay.textContent());
  check(await page.locator('[data-hsl-run]').textContent() === 'Run simulation', 'fresh physics keeps its own Run simulation button');
  // Timeline scrubbing on the visible slider (after the workbench moved it into its transport).
  const now = async () => parseFloat(await page.locator('[data-hsl-time]').textContent());
  const wbReset = page.locator('[data-sim-workbench="skills"] [data-swb-action="reset"]'), wbStep = page.locator('[data-sim-workbench="skills"] [data-swb-action="step"]');
  await wbReset.click(); await wbStep.click();
  check(Math.abs(await now() - 0.02) < 1e-6, 'Step moves to 0.02 s', await now());
  const slider = page.locator('[data-sim-workbench="skills"] [data-hsl-timeline]');
  check(await slider.isVisible(), 'the timeline slider is visible in the workbench transport');
  const box = await slider.boundingBox(); await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  const mid = await now(); check(mid > 3 && mid < 7, 'clicking mid-slider scrubs to the middle', mid);
  await slider.focus(); await page.keyboard.press('ArrowRight');
  check(Math.abs(await now() - mid - 0.02) < 0.006, 'ArrowRight on the slider moves 20 ms', { mid, now: await now() });
  await page.keyboard.press('End'); check(Math.abs(await now() - 9.88) < 0.006, 'End on the slider moves to the last frame', await now());
  await page.keyboard.press('Home'); check(await now() === 0, 'Home on the slider moves to 0', await now());
  await tab(page, 'Compare'); await page.locator('[data-hsl-release="a"]').click();
  const relA = parseFloat(await page.locator('[data-hsl-time]').textContent());
  check(relA > 4 && relA < 9, 'Jump to release A moves the clock to the release', { t: relA });
  await tab(page, 'Results');
  const text = await page.locator('[data-hsl-criteria]').textContent();
  check(/Run A[\s\S]*Delivery passed/.test(text.replace(/\s+/g, ' ')) && /Run B[\s\S]*Delivery failed/.test(text.replace(/\s+/g, ' ')), 'Results separate pickup and delivery; A delivered, B not');
  const jumps = page.locator('[data-hsl-criteria] [data-hsl-jump]');
  check(await jumps.count() > 0, 'failed criteria carry a jump to their time');
  if (await jumps.count()) { const want = Number(await jumps.first().getAttribute('data-hsl-jump')); await jumps.first().click(); const now = parseFloat(await page.locator('[data-hsl-time]').textContent()); check(Math.abs(now - want) <= 0.011, 'jump lands on the failure time', { want, now }); }
  // Keyboard on the stage, after Reset: each key is handled once.
  await wbReset.click(); await page.locator('[data-hsl-stage]').focus();
  await page.keyboard.press('ArrowRight'); const k1 = await now();
  check(Math.abs(k1 - 0.02) < 1e-6, 'after Reset, one ArrowRight on the view advances exactly 20 ms', k1);
  await page.keyboard.press('ArrowLeft'); check(await now() === 0, 'ArrowLeft steps back 20 ms', await now());
  // Under load the per-frame time cap slows playback, so wait (up to 5 s) for the clock to pass k1 rather than
  // demanding a speed. Strict on behaviour: still playing after it advanced, then one Space pauses and the clock holds.
  await page.keyboard.press('Space');
  const advanced = await page.waitForFunction((k) => parseFloat(document.querySelector('[data-hsl-time]').textContent) > k + 0.02, k1, { timeout: 5000 }).then(() => true, () => false);
  const playingNow = await page.evaluate(() => document.querySelector('[data-skills-lab]').simulatorController.running); const k2 = await now();
  await page.keyboard.press('Space'); await page.waitForTimeout(300);
  const stopped = await page.evaluate(() => !document.querySelector('[data-skills-lab]').simulatorController.running); const k3 = await now(); await page.waitForTimeout(600);
  check(advanced && playingNow && k2 > k1 && stopped && await now() === k3, 'Space plays once (not play-then-pause) and Space again pauses', { advanced, playingNow, k1, k2, k3, stopped });
  // Export, readback, import, tamper and stale.
  await tab(page, 'Files');
  const [download] = await Promise.all([page.waitForEvent('download'), page.locator('[data-hsl-download="a"]').click()]);
  const file = join(out, 'run-a.json'); await download.saveAs(file);
  let ok = true; try { core.readExport(readFileSync(file, 'utf8'), { provenance: expected }); } catch (e) { ok = e.message; }
  check(ok === true, 'exported run A reads back with the page provenance', ok);
  const exported = JSON.parse(readFileSync(file, 'utf8'));
  const tampered = structuredClone(exported); tampered.run.outcome.delivery.passed = !tampered.run.outcome.delivery.passed; writeFileSync(join(out, 'tampered.json'), JSON.stringify(tampered));
  const stale = core.sealExport({ ...structuredClone(exported), provenance: { ...exported.provenance, codeSha256: '0'.repeat(64) } }); writeFileSync(join(out, 'stale.json'), JSON.stringify(stale));
  const input = page.locator('[data-hsl-load]');
  const fileStatus = page.locator('[data-hsl-file-status]');
  const load = async (path) => { const before = await fileStatus.textContent(); await page.evaluate(() => { document.querySelector('[data-hsl-file-status]').textContent = ''; }); await input.setInputFiles(path); await page.waitForFunction(() => document.querySelector('[data-hsl-file-status]').textContent.length > 0); return [before, await fileStatus.textContent()][1]; };
  { const m = await load(file); check(/loaded into Run B/.test(m), 'its own export loads back into Run B', m); }
  { const sel = await page.evaluate(() => { const s = document.querySelector('[data-hsl-pick="b"]'); return { option: s.selectedOptions[0]?.textContent, label: document.querySelector('[data-hsl-label="b"]').textContent }; }); check(sel.label === `B · ${sel.option}`, 'selector B names the loaded file shown in B', sel); }
  { const m = await load(join(out, 'tampered.json')); check(/Not loaded/.test(m), 'a tampered file is refused', m); }
  { const m = await load(join(out, 'stale.json')); check(/Not loaded: .*stale/.test(m), 'a file from other code is refused as stale', m); }
  // Fresh run cancelled early: reported, never scored.
  await tab(page, 'Fresh run'); await page.locator('[data-hsl-run]').click();
  await waitStatus(page, /./, 1); await page.waitForFunction(() => /steps/.test(document.querySelector('[data-hsl-progress-text]').textContent), null, { timeout: 60000 });
  await page.locator('[data-hsl-cancel]').click();
  const cs = await waitStatus(page, /Fresh run (cancelled|complete|error)/, 60000);
  check(/Fresh run cancelled/.test(cs) && /not scored/.test(cs), 'a cancelled fresh run is reported and not scored', cs);
  // Batch cancelled: rows count as cancelled, never as results.
  await tab(page, 'Batch'); await page.locator('[data-hsl-count]').fill('2'); await page.locator('[data-hsl-sample]').click();
  check(await page.locator('[data-hsl-batch-table] tbody tr').count() === 2, 'Show sampled inputs lists the seeded inputs before running');
  await page.locator('[data-hsl-batch-run]').click(); await page.waitForTimeout(2500); await page.locator('[data-hsl-batch-cancel]').click();
  await page.waitForFunction(() => /Cancelled/.test(document.querySelector('[data-hsl-batch-status]').textContent), null, { timeout: 60000 });
  const summary = (await page.locator('[data-hsl-batch-summary]').textContent()).replace(/\s+/g, ' ');
  check(/0 of 2 runs completed, 2 cancelled, 2 still to run\. This batch is not complete\./.test(summary) && /count only the 0 completed runs/.test(summary) && !/finished/.test(summary), 'a cancelled two-run batch says 0 completed, 2 cancelled, 2 still to run, not complete', summary);
  check(!(await page.locator('[data-hsl-batch-resume]').isDisabled()), 'Resume is offered after a cancel');
  await tab(page, 'Files');
  const [bd] = await Promise.all([page.waitForEvent('download'), page.locator('[data-hsl-download="batch"]').click()]);
  const bfile = join(out, 'batch-cancelled.json'); await bd.saveAs(bfile);
  const bmsg = await fileStatus.textContent();
  check(/^Partial batch exported and checked\. 0 of 2 runs completed, 2 cancelled, 2 still to run\. This batch is not complete\./.test(bmsg), 'partial export message counts cancelled runs as still to run', bmsg);
  const bjson = JSON.parse(readFileSync(bfile, 'utf8'));
  check(bjson.finishedAt === null && bjson.counts.allRun === false && bjson.counts.finished === 0 && bjson.counts.toRun === 2, 'the exported file does not declare the cancelled batch finished', { finishedAt: bjson.finishedAt, counts: bjson.counts });
  await page.reload(); await waitStatus(page, /Recorded comparison ready/i); await tab(page, 'Files');
  { const m = await load(bfile); check(/^Batch loaded and checked\. 0 of 2 runs completed, 2 cancelled, 2 still to run\. This batch is not complete\. Resume runs the rest with its original seed, inputs and target\./.test(m), 'after reloading the file the same plain counts are shown', m); }
  // Change the visible seed and target, then resume: the file's seed, inputs and target must be kept.
  await tab(page, 'Batch'); await page.locator('[data-hsl-seed]').fill('999'); await tab(page, 'Target'); await page.locator('[data-hsl-in="target.centerXm"]').fill('-0.9');
  await tab(page, 'Batch'); check(!(await page.locator('[data-hsl-batch-resume]').isDisabled()), 'Resume is offered after loading a partial batch');
  await page.locator('[data-hsl-batch-resume]').click(); await page.waitForTimeout(2000); await page.locator('[data-hsl-batch-cancel]').click();
  await page.waitForFunction(() => /Cancelled/.test(document.querySelector('[data-hsl-batch-status]').textContent), null, { timeout: 60000 });
  await tab(page, 'Files');
  const [bd2] = await Promise.all([page.waitForEvent('download'), page.locator('[data-hsl-download="batch"]').click()]);
  const b2 = join(out, 'batch-resumed.json'); await bd2.saveAs(b2); const r2 = JSON.parse(readFileSync(b2, 'utf8'));
  check(r2.seed === bjson.seed && JSON.stringify(r2.target) === JSON.stringify(bjson.target) && JSON.stringify(r2.ranges) === JSON.stringify(bjson.ranges) && JSON.stringify(r2.rows.map((r) => r.inputs)) === JSON.stringify(bjson.rows.map((r) => r.inputs)), 'a resumed batch keeps the original seed, inputs and target', { seed: [bjson.seed, r2.seed], target: [bjson.target.centerXm, r2.target.centerXm] });
  await page.screenshot({ path: join(out, 'lab-1280.png') });
  await context.close();
}

// 2. Widths: no horizontal scroll, the view and the transport stay usable.
for (const width of [320, 390, 1280, 1440]) {
  const { page, context } = await open({ width, height: 860 });
  await waitStatus(page, /Recorded comparison ready|cannot/i);
  const m = await page.evaluate(() => ({ overflow: document.documentElement.scrollWidth > innerWidth + 1, stage: document.querySelector('[data-hsl-stage]').getBoundingClientRect().height, run: document.querySelector('[data-sim-workbench="skills"] [data-swb-action="play"]').getBoundingClientRect().width }));
  check(!m.overflow && m.stage >= (width > 700 ? 420 : 500) && m.run > 20, `${width} px: no horizontal scroll, view and transport visible`, m);
  await page.screenshot({ path: join(out, `lab-${width}.png`) });
  await context.close();
}

// 3. Reduced motion: nothing plays on its own and the box is checked.
{
  const { page, context } = await open({ reduced: 'reduce' });
  await waitStatus(page, /Recorded comparison ready/i); await page.waitForTimeout(1500);
  check(parseFloat(await page.locator('[data-hsl-time]').textContent()) === 0 && await page.locator('[data-hsl-reduced]').isChecked(), 'reduced motion: no autoplay, option checked');
  await context.close();
}

// 4. No JavaScript: the recorded results are in the HTML.
{
  const { page, context } = await open({ js: false });
  const rows = await page.locator('#recorded-results table tbody tr').count();
  check(rows === 5 && await page.locator('#recorded-results svg').count() === 2, 'no JavaScript: five recorded rows and two figures', { rows });
  check(await page.locator('a[href="/simulators/#task-lab"]').count() > 0, 'return path to the physical pickup task');
  await context.close();
}

// 5. No WebGL: the 3D view says so; the recorded results and criteria remain.
{
  const { page, context } = await open({ webgl: false });
  await waitStatus(page, /Recorded comparison ready|cannot/i);
  const msg = page.locator('[data-hsl-message]');
  check(/3D view unavailable/.test(await msg.textContent()) && await msg.isVisible(), 'no WebGL: the notice is visible after the recorded comparison loads');
  const geo = await page.evaluate(() => { const r = (s) => document.querySelector(s).getBoundingClientRect(); const m = r('[data-hsl-message]'), stage = r('[data-hsl-stage]'); const ctrls = [...document.querySelectorAll('[data-sim-workbench="skills"] button, [data-sim-workbench="skills"] input, [data-sim-workbench="skills"] select, [data-hsl-big-play]')].filter((n) => n.getClientRects().length && !n.closest('[data-hsl-message]')).map((n) => n.getBoundingClientRect()); return { inside: m.top >= stage.top - 1 && m.bottom <= stage.bottom + 1, overlaps: ctrls.filter((c) => c.left < m.right && c.right > m.left && c.top < m.bottom && c.bottom > m.top).length, hint: document.querySelector('[data-sim-workbench="skills"] .swb-mouse-hint')?.textContent ?? null }; });
  check(geo.inside && geo.overlaps === 0, 'no WebGL: the notice sits inside the view, clear of every control', geo);
  check(!/Preparing the view/.test(geo.hint ?? ''), 'no WebGL: the workbench does not say it is preparing the view', geo.hint);
  await page.screenshot({ path: join(out, 'no-webgl-1280.png') });
  await tab(page, 'Results');
  check(/Pickup passed/.test(await page.locator('[data-hsl-criteria]').textContent()), 'no WebGL: criteria still shown');
  await context.close();
}

// 6. Missing preset and missing model fail closed.
{
  const { page, context } = await open({ route: (p) => p.route('**/preset-x-offsets.json', (r) => r.fulfill({ status: 404, body: '' })) });
  const s = await waitStatus(page, /could not be loaded|Recorded comparison ready/i);
  check(/could not be loaded/.test(s) && (await page.locator('[data-hsl-pick="a"] option').count()) === 0, 'missing preset: no recorded runs are shown', s);
  await context.close();
}
{
  const { page, context } = await open({ route: (p) => p.route('**/ground_box.xml', (r) => r.fulfill({ status: 404, body: '' })) });
  const ps = await waitStatus(page, /Replay poses could not be rebuilt|replay worker failed|Recorded comparison ready/i);
  await page.waitForTimeout(500);
  check(/could not be rebuilt|worker failed/.test(await status(page)) && await page.locator('[data-hsl-message]').isVisible(), 'missing model: the replay pose error stays visible and is not replaced by a ready status', await status(page));
  await tab(page, 'Fresh run'); await page.locator('[data-hsl-run]').click();
  const s = await waitStatus(page, /Fresh run (error|complete|cancelled)/, 90000);
  check(/Fresh run error/.test(s) && /could not be loaded/.test(s), 'missing model: a fresh run reports the error and is not scored', s);
  await context.close();
}

// 7. Old navigation and entry points.
{
  const { page, context } = await open();
  for (const [path, sel] of [['/simulators/', '#task-lab'], ['/simulators/', '#robot-labs'], ['/simulators/', '#workcell-planning'], ['/simulators/', 'a[href="/simulators/labs/humanoid-skills/"]'], ['/simulators/labs/humanoid-workcell/', '[data-sim-workbench="g1"]'], ['/simulators/labs/asimov-1/', '[data-sim-workbench="asimov"]']]) {
    await page.goto(base + path); await page.waitForTimeout(400);
    check(await page.locator(sel).count() > 0, `${path} keeps ${sel}`);
  }
  const order = await page.goto(base + '/simulators/').then(() => page.evaluate(() => ['workcell-planning', 'robot-labs', 'skills-lab'].map((id) => document.getElementById(id)?.compareDocumentPosition(document.body) ?? -1).length && [...document.querySelectorAll('#workcell-planning, #robot-labs, #skills-lab')].map((n) => n.id)));
  check(JSON.stringify(order) === JSON.stringify(['workcell-planning', 'robot-labs', 'skills-lab']), 'landing keeps G1 workcell first, Asimov second, then the skills lab', order);
  check(await page.locator('[data-physical-lab] a[href="/simulators/labs/humanoid-skills/"]').count() === 1, 'the physical pickup task links to the skills lab');
  await context.close();
}

// 8. Optional: one complete fresh run in the browser.
if (process.argv.includes('--full')) {
  const { page, context } = await open();
  await waitStatus(page, /Recorded comparison ready/i); await tab(page, 'Fresh run');
  const t0 = Date.now(); await page.locator('[data-hsl-run]').click();
  const s = await waitStatus(page, /Fresh run (complete|error|cancelled)/, 600000);
  check(/Fresh run complete/.test(s), 'a full fresh run completes and is scored', { s, ms: Date.now() - t0 });
  await tab(page, 'Files');
  const [download] = await Promise.all([page.waitForEvent('download'), page.locator('[data-hsl-download="b"]').click()]);
  const file = join(out, 'fresh-b.json'); await download.saveAs(file);
  let ok = true; try { core.readExport(readFileSync(file, 'utf8'), { provenance: expected }); } catch (e) { ok = e.message; }
  check(ok === true, 'the fresh run export reads back', ok);
  await context.close();
}

check(errors.length === 0, 'no page errors', errors);
writeFileSync(join(out, 'checks.json'), `${JSON.stringify({ base, checks, errors }, null, 1)}\n`);
await browser.close(); server.close();
const failed = checks.filter((c) => !c.passed);
console.log(`${checks.length - failed.length}/${checks.length} checks passed; evidence in ${out}`);
process.exit(failed.length ? 1 : 0);
