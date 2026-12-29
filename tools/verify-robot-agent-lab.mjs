// Browser checks for Robot Agent Lab (WH-RAL-20261229), served with the published Simulators CSP.
//   node tools/verify-robot-agent-lab.mjs [--base <url>] [--out <dir>]
// Cold load from the recorded fixture without starting a worker, scrub and step, decisive window, one fresh run
// (worker and Rapier requested), stale inputs, a scored session with hidden friction, cancel, four widths,
// keyboard, reduced motion, no JavaScript, missing fixture and failed engine load.
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { readFileSync, createReadStream, existsSync, statSync, mkdirSync } from 'node:fs';
import { join, resolve, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';

const repo = fileURLToPath(new URL('../', import.meta.url)).replace(/\/$/, '');
const arg = (name) => (process.argv.includes(name) ? process.argv[process.argv.indexOf(name) + 1] : null);
const out = arg('--out') || join(tmpdir(), 'whyhumanoid-robot-agent-lab-check');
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
const LAB = '/simulators/labs/robot-agent-lab/';
const browser = await chromium.launch();
const checks = [], errors = [];
const check = (ok, label, detail) => { checks.push({ passed: !!ok, label, detail }); console.log(ok ? 'PASS' : 'FAIL', label, detail === undefined ? '' : JSON.stringify(detail)); };

async function open({ width = 1280, height = 900, js = true, reduced = 'no-preference', route, hash = '' } = {}) {
  const context = await browser.newContext({ viewport: { width, height }, javaScriptEnabled: js, reducedMotion: reduced, acceptDownloads: true });
  const page = await context.newPage();
  page.setDefaultTimeout(30000);
  page.on('pageerror', (e) => errors.push({ width, message: e.message }));
  const requests = [];
  page.on('request', (r) => requests.push(new URL(r.url()).pathname));
  await page.route(/^https?:\/\/(?!127\.0\.0\.1)/, (r) => r.abort());
  if (route) await route(page);
  // Count workers the page creates: replay must create none.
  await page.addInitScript(() => { const W = window.Worker; window.__workers = 0; window.Worker = class extends W { constructor(...a) { super(...a); window.__workers++; } }; });
  await page.goto(base + LAB + hash);
  return { page, context, requests };
}
const text = (page, s) => page.locator(s).first().textContent();
async function waitText(page, s, re, ms = 60000) {
  const end = Date.now() + ms;
  while (Date.now() < end) { const t = await text(page, s); if (re.test(t)) return t; await page.waitForTimeout(150); }
  return text(page, s);
}
const tab = (page, name) => page.locator('[data-sim-workbench="agent"] [role=tab]', { hasText: new RegExp(`^${name}$`) }).click();

// 1. Cold load: recorded runs, no worker, no Rapier download.
{
  const { page, context, requests } = await open();
  await page.waitForSelector('[data-workbench-ready]');
  const status = await waitText(page, '[data-ral-status]', /Recorded 11 N and 12 N/);
  check(/Recorded 11 N and 12 N/.test(status), 'cold load shows the recorded comparison', status);
  check(/^Recorded simulation/.test(await text(page, '[data-ral-mode]')), 'explicit Recorded simulation label');
  const readout = await text(page, '[data-ral-readout]');
  check(/148\.01 mm/.test(readout) && /179\.22 mm/.test(readout) && /Not held from 2\.500 s/.test(readout) && /Held/.test(readout), 'readout: minimum lift, verdicts and first failing instant', readout.slice(0, 160));
  check(/≥ 160 mm/.test(readout) && /0\.01 N/.test(readout), 'readout states the requirement');
  check(await page.evaluate(() => window.__workers) === 0 && !requests.some((p) => /rapier\.mjs|grip-worker/.test(p)), 'replay starts no worker and downloads no engine', requests.filter((p) => /rapier|worker/.test(p)));
  // Scrub, step and the decisive window on the common clock.
  await page.locator('[data-ral-timeline]').fill('300');
  check(/1\.250 s simulated · sample 300/.test(await text(page, '[data-ral-time]')), 'scrub moves both runs to one sample', await text(page, '[data-ral-time]'));
  await page.getByRole('button', { name: /^Step/ }).click();
  check(/sample 301 /.test(await text(page, '[data-ral-time]')), 'step advances one sample');
  await page.getByRole('button', { name: 'Decisive window' }).click();
  check(/2\.500 s simulated · sample 600/.test(await text(page, '[data-ral-time]')), 'decisive window jumps to 2.5 s');
  // Play from the start, then pause: wall-clock playback never changes the measurements.
  await page.getByRole('button', { name: 'Reset' }).click();
  await page.getByRole('button', { name: 'Run', exact: true }).click();
  await page.waitForTimeout(700);
  const t1 = await text(page, '[data-ral-time]');
  check(/^(0\.[3-9]|1\.)/.test(t1), 'Run plays the recording in simulated time', t1);
  await page.getByRole('button', { name: 'Pause' }).click().catch(() => {});
  check(await page.evaluate(() => window.__workers) === 0, 'playing a recording starts no worker');
  await page.screenshot({ path: join(out, 'first-screen-1280.png') });

  // 2. Fresh run invokes the engine in a worker and labels itself.
  await tab(page, 'Explore');
  await page.locator('[data-ral-force="a"]').fill('10');
  check(/Inputs changed/.test(await text(page, '[data-ral-explore-note]')), 'changed input marks the shown run as stale');
  check(await page.locator('[data-ral-downloads] button', { hasText: 'Exploration JSON' }).isDisabled(), 'stale result cannot be exported');
  await page.locator('[data-ral-force="a"]').fill('11');
  await page.locator('[data-ral-force="b"]').fill('13');
  await page.getByRole('button', { name: 'Run fresh' }).click();
  const fresh = await waitText(page, '[data-ral-status]', /^Fresh:/, 90000);
  check(/11 N not held, 13 N held/.test(fresh), 'fresh run computes 11 N and 13 N', fresh);
  check(/^Fresh simulation/.test(await text(page, '[data-ral-mode]')), 'explicit Fresh simulation label');
  check(await page.evaluate(() => window.__workers) === 1 && requests.some((p) => p.endsWith('/rapier/rapier.mjs')), 'fresh run starts one worker and loads Rapier', requests.filter((p) => /rapier|worker/.test(p)));
  check(/engine wall time \d+ ms/.test(await text(page, '[data-ral-explore-note]')), 'measured wall time is reported separately from simulated time');
  check(/179\.39 mm/.test(await text(page, '[data-ral-readout]')), '13 N minimum lift matches the Node sweep (179.39 mm)');
  const [dl] = await Promise.all([page.waitForEvent('download'), (await tab(page, 'Files'), page.locator('[data-ral-downloads] button', { hasText: 'Exploration JSON' }).click())]);
  const exported = JSON.parse(readFileSync(await dl.path(), 'utf8'));
  check(exported.source === 'fresh' && exported.runs.map((r) => r.action.forceN).join() === '11,13' && exported.engine.build.includes('05daf753f9af'), 'exploration export reads back with source, forces and engine build');

  // 3. Scored session: same start, hidden friction, three attempts, reveal at the end.
  await tab(page, 'Try');
  for (const [k, f] of [8, 16, 12].entries()) {
    await page.locator('[data-ral-try-force]').fill(String(f));
    await page.getByRole('button', { name: 'Submit attempt' }).click();
    await waitText(page, '[data-ral-try-status]', new RegExp(`^(Attempt ${k + 1}|Session ended)`), 60000);
    if (k < 2) check(!/0\.23/.test(await text(page, '[data-ral-try-status]')), `friction stays hidden after attempt ${k + 1}`);
  }
  const end = await text(page, '[data-ral-try-status]');
  check(/after 3 attempts/.test(end) && /Lowest successful force you tried: 12 N/.test(end) && /friction was 0\.23/.test(end), 'session runs the full budget, keeps the lowest hold and reveals friction', end);
  check(await page.getByRole('button', { name: 'Submit attempt' }).isDisabled(), 'no attempts after the session ends');
  const log = await text(page, '[data-ral-log]');
  check(/Session 1/.test(log) && /Session 2/.test(log) && /Not held/.test(log), 'failed attempts stay in the action log');
  // Cancel a running attempt with New session: the late result never appears.
  await page.getByRole('button', { name: 'New session' }).click();
  await page.locator('[data-ral-try-force]').fill('12');
  await page.getByRole('button', { name: 'Submit attempt' }).click();
  await page.getByRole('button', { name: 'New session' }).click();
  await page.waitForTimeout(2500);
  const after = await text(page, '[data-ral-try-status]');
  check(/^New scored session/.test(after) && !/Session 1/.test(await text(page, '[data-ral-log]')), 'a cancelled attempt never overwrites the new session', after);
  await page.selectOption('[data-ral-case]', 'seeded');
  check(/new hidden case/.test(await text(page, '[data-ral-try-status]')) && !/seed \d/.test(await text(page, '[data-ral-try-status]')), 'a new hidden case does not show its seed before the end');
  await context.close();
}

// 4. Widths, overflow and the deep link to Try.
for (const width of [320, 390, 1280, 1440]) {
  const { page, context } = await open({ width, height: width < 700 ? 844 : 900, hash: width === 390 ? '#try' : '' });
  await page.waitForSelector('[data-workbench-ready]');
  await waitText(page, '[data-ral-status]', /Recorded/);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  check(overflow <= 0, `no horizontal overflow at ${width}px`, overflow);
  const small = await page.evaluate(() => [...document.querySelectorAll('[data-agent-lab] button, .ral-section button, [data-agent-lab] input, [data-agent-lab] select')].filter((e) => e.offsetParent).map((e) => e.getBoundingClientRect()).filter((r) => r.height < 24).length);
  check(small === 0, `touch targets at least 24 px tall at ${width}px`, small);
  if (width === 390) check(await page.evaluate(() => document.querySelector('[data-sim-workbench]')?.dataset.panel) === 'try', '#try opens the scored session panel');
  await page.screenshot({ path: join(out, `lab-${width}.png`), fullPage: false });
  await context.close();
}

// 5. Keyboard and reduced motion.
{
  const { page, context } = await open({ reduced: 'reduce' });
  await page.waitForSelector('[data-workbench-ready]');
  await waitText(page, '[data-ral-status]', /Recorded/);
  await page.waitForFunction(() => !document.querySelector('[data-sim-workbench="agent"] .swb-play')?.disabled);
  await page.keyboard.press('Tab');
  await page.getByRole('button', { name: 'Run', exact: true }).focus();
  check(await page.evaluate(() => getComputedStyle(document.activeElement).outlineStyle !== 'none' || document.activeElement.matches(':focus-visible')), 'focus is visible on the Run button');
  await page.keyboard.press('Enter');
  await page.waitForTimeout(300);
  check(/3\.000 s simulated/.test(await text(page, '[data-ral-time]')) && /Reduced motion/.test(await text(page, '[data-ral-status]')), 'reduced motion jumps to the end instead of animating');
  await page.locator('[data-ral-timeline]').focus();
  await page.keyboard.press('ArrowLeft');
  check(/sample 719/.test(await text(page, '[data-ral-time]')), 'timeline responds to the keyboard');
  await context.close();
}

// 6. Without JavaScript the measured example, the decisions and the method remain.
{
  const { page, context } = await open({ js: false });
  const body = await page.locator('main').textContent();
  check(/148\.01 mm/.test(body) && /179\.22 mm/.test(body) && /Codex/.test(body) && /Method and limits/.test(body) && /needs JavaScript/.test(body), 'no JavaScript: measured example, decision log and method');
  await context.close();
}

// 7. Missing fixture and failed engine load are reported honestly.
{
  const { page, context } = await open({ route: (p) => p.route('**/fixtures/grip-reference.json', (r) => r.fulfill({ status: 404, body: '' })) });
  await page.waitForSelector('[data-workbench-ready]');
  const s = await waitText(page, '[data-ral-status]', /could not load/);
  check(/could not load \(HTTP 404\)/.test(s) && /measured example below/.test(s), 'missing recording: honest reason, static example remains', s);
  await context.close();
}
{
  const { page, context } = await open({ route: (p) => p.route('**/rapier/rapier.mjs', (r) => r.fulfill({ status: 404, body: '' })) });
  await page.waitForSelector('[data-workbench-ready]');
  await waitText(page, '[data-ral-status]', /Recorded/);
  await tab(page, 'Explore');
  await page.getByRole('button', { name: 'Run fresh' }).click();
  const s = await waitText(page, '[data-ral-status]', /unavailable/, 40000);
  check(/Live physics unavailable/.test(s) && await page.getByRole('button', { name: 'Run fresh' }).isDisabled() && /^Recorded simulation/.test(await text(page, '[data-ral-mode]')), 'failed engine load: live controls off, recorded runs kept', s);
  await context.close();
}

await browser.close(); server.close();
check(errors.length === 0, 'no page errors', errors);
const failed = checks.filter((c) => !c.passed);
console.log(`\n${checks.length - failed.length}/${checks.length} checks passed. Screenshots: ${out}`);
process.exit(failed.length ? 1 : 0);
