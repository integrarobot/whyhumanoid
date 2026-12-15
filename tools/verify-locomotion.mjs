// Real browser, deployed CSP, native MuJoCo WASM and the actual exported policy weights.
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { readFileSync, writeFileSync, mkdirSync, existsSync, statSync } from 'node:fs';
import { extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
const { chromium } = createRequire(import.meta.url)('playwright');
const arg = (n) => process.argv.includes(n) ? process.argv[process.argv.indexOf(n) + 1] : null;
const root = fileURLToPath(new URL('../', import.meta.url)), shots = arg('--shots');
if (shots) mkdirSync(shots, { recursive: true });
const checks = [], errors = [], runs = [];
function check(value, label) { checks.push({ passed: !!value, label }); if (!value) console.log(`FAIL ${label}`); }
let server, base = arg('--base');
if (!base) {
  const csp = JSON.parse(readFileSync(join(root, 'ops/security/csp-policy.json'))).simulators.policy;
  server = createServer((req, res) => {
    let path = resolve(root, '.' + decodeURIComponent(new URL(req.url, 'http://local.invalid').pathname));
    if (!path.startsWith(root) || !existsSync(path)) { res.writeHead(404); res.end(); return; }
    if (statSync(path).isDirectory()) path = join(path, 'index.html');
    if (!existsSync(path)) { res.writeHead(404); res.end(); return; }
    const type = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.wasm': 'application/wasm', '.woff2': 'font/woff2', '.svg':'image/svg+xml', '.png':'image/png', '.ico':'image/x-icon' }[extname(path)] ?? 'application/octet-stream';
    res.writeHead(200, { 'content-type': type, 'content-security-policy': csp }); res.end(readFileSync(path));
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r)); base = `http://127.0.0.1:${server.address().port}`;
}
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
let p;
const advance = async (p, ticks) => {
  for (let done = 0; done < ticks; done += 25) await p.evaluate((count) => {
    const lab = document.querySelector('[data-locomotion-lab]').locomotionLab;
    lab.advance(count);
  }, Math.min(25, ticks - done));
};
try {
  p = await browser.newPage({ viewport: { width: 1440, height: 1100 }, acceptDownloads: true });
  p.on('pageerror', (e) => errors.push(e.message));
  let releaseInitialLoad;
  const initialLoadGate = new Promise((resolve) => { releaseInitialLoad = resolve; });
  await p.route('**/simulators/assets/robot-labs/asimov-1/manifest.json', async (route) => { await initialLoadGate; await route.continue(); }, { times: 1 });
  await p.goto(`${base}/simulators/labs/asimov-1/`, { waitUntil: 'domcontentloaded' });
  await p.waitForFunction(() => document.querySelector('[data-locomotion-lab]').dataset.state === 'loading');
  await p.waitForFunction(() => Array.from(document.querySelectorAll('header img')).every((img) => img.complete && img.naturalWidth > 0));
  check(await p.locator('header img').count() > 0, 'Shared Why Humanoid logo loads with the existing site identity');
  check(await p.locator('[data-loco-loading]').isVisible() && await p.locator('[data-loco-progress-bar]').isVisible() && await p.locator('[data-loco-preview]').getAttribute('aria-busy') === 'true', 'Opening the page starts loading automatically with visible progress inside the viewport');
  check(await p.locator('[data-loco-run]').isDisabled() && await p.locator('[data-loco-policy]').isDisabled() && await p.locator('[data-loco-friction]').isDisabled(), 'Loading locks execution and settings until the selected model is ready');
  if (shots) await p.locator('[data-loco-preview]').screenshot({ path: join(shots, 'loading.png') });
  releaseInitialLoad();
  await p.waitForFunction(() => ['ready', 'error'].includes(document.querySelector('[data-locomotion-lab]').dataset.state), null, { timeout: 180000 });
  if (await p.locator('[data-locomotion-lab]').getAttribute('data-state') === 'error') throw new Error(await p.locator('[data-loco-status]').textContent());
  check(await p.locator('[data-loco-viewport] canvas').isVisible() && await p.locator('[data-loco-loading]').isHidden() && !await p.locator('[data-loco-run]').isDisabled(), 'Asimov is visible and ready without pressing a load button');
  await p.waitForTimeout(100);
  check(await p.locator('[data-loco-time]').textContent() === '0.00 s' && await p.locator('[data-loco-run]').getAttribute('aria-pressed') === 'false', 'Automatic preview leaves physics paused until Run policy is pressed');
  if (shots) await p.locator('[data-loco-preview]').screenshot({ path: join(shots, 'automatic-preview.png') });
  check(await p.locator('#source-guide tbody tr').count() === 8, 'The static guide covers hardware, models, five policies, training, viewer, benchmark, USD and SDK');
  for (const policy of ['whole-body', 'legs-only']) {
    if (policy !== 'whole-body') {
      await p.locator('#swb-asimov-settings-tab').click();
      await p.selectOption('[data-loco-policy]', policy);
      await p.locator('[data-loco-load]').click();
    }
    await p.waitForFunction(() => ['ready', 'error'].includes(document.querySelector('[data-locomotion-lab]').dataset.state), null, { timeout: 180000 });
    if (await p.locator('[data-locomotion-lab]').getAttribute('data-state') === 'error') throw new Error(await p.locator('[data-loco-status]').textContent());
    check(await p.locator('[data-loco-viewport] canvas').count() === 1, `${policy}: one rendered source robot viewport`);
    console.log(`Loaded ${policy}`);
    await advance(p, 100);
    let record = await p.evaluate(() => document.querySelector('[data-locomotion-lab]').locomotionLab.getRecord());
    check(!record.outcome.stoppedAfterFall && record.frames.at(-1).time >= 1.99, `${policy}: fresh standing dynamics remain upright for 2 s`);
    check(Math.abs(record.robot.massKg - 32.2249129654972) < 1e-5, `${policy}: model mass differs explicitly from the nominal hardware mass`);
    await p.locator('[data-sim-workbench=asimov] [data-swb-action=reset]').click();
    await p.locator('#swb-asimov-task-tab').click();
    await p.locator('[data-command="0.3,0,0"]').click();
    await advance(p, 250);
    record = await p.evaluate(() => document.querySelector('[data-locomotion-lab]').locomotionLab.getRecord());
    const end = record.frames.at(-1);
    check(!record.outcome.stoppedAfterFall && end.basePosition[0] > .8, `${policy}: the learned policy moves the free base forward over 5 s`);
    check(record.frames.every((f) => f.torques.every((v, i) => Math.abs(v) <= record.policy.config.effortLimits[i] + 1e-5)), `${policy}: every sampled torque respects its training effort limit`);
    check(record.policy.inputs === (policy === 'whole-body' ? 78 : 45) && record.policy.actions === (policy === 'whole-body' ? 23 : 12), `${policy}: the active observation and action interfaces are recorded`);
    runs.push({ policy, duration: end.time, position: end.basePosition, tiltDeg: end.tiltDeg, fallen: record.outcome.stoppedAfterFall });
    await p.locator('#swb-asimov-push-tab').click();await p.locator('[data-loco-push]').click(); await advance(p, 25);
    record = await p.evaluate(() => document.querySelector('[data-locomotion-lab]').locomotionLab.getRecord());
    check(record.events.some((e) => e.type === 'push' && e.impulseNs === 10.5 && e.body === 'pelvis_link'), `${policy}: an actual timed pelvis push and its impulse enter the export`);
  }
  const download = p.waitForEvent('download'); await p.locator('[data-sim-workbench=asimov] [data-swb-action=export]').click();
  const saved = await download, record = JSON.parse(readFileSync(await saved.path()));
  check(record.engine.name === 'MuJoCo' && record.frames.length > 200 && record.assetManifest.files.length > 25 && record.policy.revision && !record.outcome.hardwareValidated, 'Downloaded experiment contains measured states, engine, exact policy/model provenance and scope');
  await p.locator('[data-sim-workbench=asimov] [data-swb-action=reset]').click(); await p.locator('[data-sim-workbench=asimov] [data-swb-action=play]').click();
  await p.waitForFunction(() => parseFloat(document.querySelector('[data-loco-time]').textContent) > .1);
  await p.locator('[data-sim-workbench=asimov] [data-swb-action=play]').click();
  const paused = await p.locator('[data-loco-time]').textContent(); await p.waitForTimeout(100);
  check(await p.locator('[data-loco-time]').textContent() === paused, 'Pause stops physics without changing measured time');
  await p.locator('[data-loco-friction]').evaluate((e) => { e.value = '.2'; e.dispatchEvent(new Event('input', { bubbles: true })); });
  check(await p.locator('[data-loco-run]').isDisabled() && !await p.locator('[data-loco-export]').isDisabled(), 'Changed conditions require a new model load while the original experiment stays exportable');
  for (const width of [320, 390, 768, 1440]) {
    await p.setViewportSize({ width, height: 1000 });
    check(await p.evaluate(() => document.documentElement.scrollWidth === document.documentElement.clientWidth), `${width}px: no horizontal page overflow`);
    await p.evaluate(() => window.scrollTo(0, 0));
    if (shots) {
      await p.screenshot({ path: join(shots, `asimov-${width}.png`) });
      await p.locator('[data-locomotion-lab]').screenshot({ path: join(shots, `lab-${width}.png`) });
      await p.locator('#source-guide').screenshot({ path: join(shots, `sources-${width}.png`) });
    }
  }
  await p.goto(`${base}/simulators/`, { waitUntil: 'domcontentloaded' });
  check(await p.locator('#robot-labs a[href="/simulators/labs/asimov-1/"]').count() >= 1, 'Simulators exposes the executable robot experiment');
  await p.close();
  const nojs = await browser.newPage({ javaScriptEnabled: false });
  await nojs.goto(`${base}/simulators/labs/asimov-1/`, { waitUntil: 'domcontentloaded' });
  check(await nojs.locator('#source-guide a').count() >= 15 && await nojs.locator('noscript').isVisible(), 'Sources, configuration limits and fallback remain usable without JavaScript'); await nojs.close();
  const nogl = await browser.newPage();
  await nogl.addInitScript(() => { const original = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function(type, ...args) { return type.startsWith('webgl') && !window.allowTestWebGL ? null : original.call(this, type, ...args); }; });
  await nogl.goto(`${base}/simulators/labs/asimov-1/`, { waitUntil: 'domcontentloaded' });
  await nogl.waitForFunction(() => document.querySelector('[data-locomotion-lab]').dataset.state === 'error', null, { timeout: 180000 });
  check(await nogl.locator('[data-loco-run]').isDisabled() && await nogl.locator('[data-loco-retry]').isVisible() && await nogl.locator('[data-loco-loading-title]').textContent() === 'Asimov could not be displayed' && await nogl.locator('[data-loco-preview]').getAttribute('aria-busy') === 'false', 'Missing WebGL shows an error and retry directly inside the viewport');
  await nogl.evaluate(() => { window.allowTestWebGL = true; }); await nogl.locator('[data-loco-retry]').click();
  await nogl.waitForFunction(() => ['ready', 'error'].includes(document.querySelector('[data-locomotion-lab]').dataset.state), null, { timeout: 180000 });
  check(await nogl.locator('[data-locomotion-lab]').getAttribute('data-state') === 'ready' && await nogl.locator('[data-loco-viewport] canvas').isVisible() && await nogl.locator('[data-loco-loading]').isHidden(), 'Retry recovers a failed automatic load and displays Asimov'); await nogl.close();
  check(errors.length === 0, 'No uncaught JavaScript or CSP execution errors');
} catch (error) {
  errors.push(error.stack ?? error.message); check(false, error.message);
  if (shots && p && !p.isClosed()) {
    try { await p.screenshot({path:join(shots,'failure.png'),fullPage:true,timeout:15000}); } catch {}
  }
}
finally { await browser.close(); if (server) await new Promise((r) => server.close(r)); }
const result = { checkedAt: new Date().toISOString(), base, checks, errors, runs, passed: checks.every((c) => c.passed) };
if (arg('--out')) writeFileSync(arg('--out'), JSON.stringify(result, null, 2) + '\n');
console.log(JSON.stringify({ passed: result.passed, checks: checks.length, failed: checks.filter((c) => !c.passed), errors, runs }));
if (!result.passed) process.exitCode = 1;
