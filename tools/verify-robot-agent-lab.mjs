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
const require = createRequire(import.meta.url);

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
  check(/148\.01 mm/.test(body) && /179\.22 mm/.test(body) && /Codex/.test(body) && /Method and limits/.test(body) && /needs JavaScript/.test(body) && /Interval search/.test(body) && /Claude/.test(body) && /Offline bridge/.test(body), 'no JavaScript: measured example, decision logs, suite results, bridge and method');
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

// 8. Compare, Create and Evaluate: suite batch with cancel, verified imports, editor revisions, brief and handoff.
{
  const { page, context, requests } = await open();
  await page.waitForSelector('[data-workbench-ready]');
  await waitText(page, '[data-ral-status]', /Recorded/);
  check(!requests.some((r) => r.endsWith('grip-suite-v1.json')) && await page.evaluate(() => window.__workers) === 0, 'nothing heavy on load: no suite file, no worker');
  const nav = await page.$$eval('.ral-paths a', (as) => as.map((a) => a.getAttribute('href')));
  check(nav.join() === '#watch,#try,#compare,#delivery,#dispatch,#create,#evaluate,#bridge,#method' && (await page.$$eval(nav.join(','), (els) => els.length)) === 9, 'path links reach every section', nav);
  // Watch: Claude's live episode is a step-through option, failures included.
  await page.selectOption('[data-watch-ep]', 'claude');
  check(/12 N per jaw/.test(await text(page, '[data-watch-card]')) && /✗/.test(await text(page, '[data-watch-card]')), "Claude's first decision and its failure are shown");

  // Compare: start, cancel, no late overwrite; then a full run that matches the recording.
  await page.locator('#compare').scrollIntoViewIfNeeded();
  await page.getByRole('button', { name: 'Run 30 cases' }).click();
  await waitText(page, '[data-suite-status]', /trials ·/, 60000);
  await page.getByRole('button', { name: 'Cancel', exact: true }).click();
  const cancelled = await text(page, '[data-suite-status]');
  await page.waitForTimeout(2500);
  check(/^Cancelled at \d+ of \d+ trials/.test(cancelled) && (await text(page, '[data-suite-status]')) === cancelled && !(await page.locator('[data-suite-files] button').count()), 'suite cancel stops the worker and nothing late overwrites it', cancelled);
  const t0 = Date.now();
  await page.getByRole('button', { name: 'Run 30 cases' }).click();
  const done = await waitText(page, '[data-suite-status]', /^Done in/, 240000);
  check(/30 of 30 cases match the recorded results exactly/.test(done) && /Feasible 15, infeasible 15, incomplete pairs 0/.test(done), 'browser suite run reproduces all 30 recorded cases', { done, wallS: (Date.now() - t0) / 1000 });
  check(await page.evaluate(() => window.__workers) >= 2, 'the suite ran in a worker');
  let [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Suite results JSON' }).click()]);
  const fresh = JSON.parse(readFileSync(await dl.path(), 'utf8'));
  const rec = JSON.parse(readFileSync(join(repo, 'simulators/assets/robot-agent-lab/fixtures/grip-suite-v1.json'), 'utf8'));
  check(JSON.stringify(fresh.summary) === JSON.stringify(rec.summary) && fresh.engine.build === rec.engine.build, 'suite export reads back with the recorded summary and engine build');
  [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Suite CSV' }).click()]);
  const csvText = readFileSync(await dl.path(), 'utf8');
  check(csvText.split('\r\n').length === 32 && csvText.startsWith('"case","stratum","mass_kg"'), 'suite CSV has a header and 30 rows');

  // Imports: a complete pair, an incomplete pair, a malformed file and a tampered verdict.
  const fx = JSON.parse(readFileSync(join(repo, 'simulators/assets/robot-agent-lab/fixtures/grip-reference.json'), 'utf8'));
  const tmp = (name, body) => { const f = join(out, name); require('node:fs').writeFileSync(f, body); return f; };
  const tampered = structuredClone(fx.episodes.fixed); tampered.attempts[0].verdict.pass = true;
  const fa = [tmp('a-codex.json', JSON.stringify(fx.episodes.codex)), tmp('a-bad.json', '{"schema":'), tmp('a-tampered.json', JSON.stringify(tampered))];
  const fb = [tmp('b-interval.json', JSON.stringify(fx.episodes.interval)), join(repo, 'simulators/assets/robot-agent-lab/fixtures/grip-claude-bridge.json')];
  await page.setInputFiles('[data-imp-a]', fa); await page.setInputFiles('[data-imp-b]', fb);
  await page.getByRole('button', { name: 'Verify and compare' }).click();
  const imp = await waitText(page, '[data-imp-out]', /Paired by task revision/, 60000);
  check(/1 complete, 1 incomplete/.test(imp) && /a-bad\.json\s*invalid/.test(imp) && /a-tampered\.json\s*invalid/.test(imp) && /b-interval\.json\s*completed/.test(imp), 'import verifies each file, rejects malformed and tampered ones and keeps incomplete pairs', imp.slice(0, 400));

  // Create: validated edits, new revision, fresh run tied to it, stale after a change, save and reload.
  const status = () => text(page, '[data-editor-status]');
  const r0 = (await status()).match(/task_[0-9a-f]{16}/)?.[0];
  await page.locator('[data-editor] [name=massKg]').fill('5');
  check(/Not a valid task: Cube mass/.test(await status()) && await page.getByRole('button', { name: 'Save task JSON' }).isDisabled(), 'out-of-range input is rejected with its unit and range');
  await page.locator('[data-editor] [name=massKg]').fill('0.6');
  const r1 = (await status()).match(/task_[0-9a-f]{16}/)?.[0];
  check(r0 && r1 && r0 !== r1, 'a changed input makes a new revision', { r0, r1 });
  check(/"friction": 0\.23/.test(await text(page, '[data-editor-preview]')) && /hiddenUntilTheEnd/.test(await text(page, '[data-editor-preview]')), 'preview shows the exact test and what stays hidden');
  await page.getByRole('button', { name: 'Run fixed 10 N and interval search' }).click();
  await waitText(page, '[data-editor-results]', new RegExp(`Fresh results for revision ${r1}`), 60000);
  await page.locator('[data-editor] [name=liftMm]').fill('150');
  check(await page.locator('[data-editor-results].ral-stale').count() === 1 && /stale/.test(await status()) && await page.locator('[data-editor-files] button').first().isDisabled(), 'a changed rule marks earlier results stale and disables their export');
  [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Save task JSON' }).click()]);
  const saved = readFileSync(await dl.path(), 'utf8');
  const r2 = JSON.parse(saved).id;
  await page.getByRole('button', { name: 'Reference case', exact: true }).click();
  await page.setInputFiles('[data-editor-load]', await dl.path());
  await waitText(page, '[data-editor-status]', /^Loaded/, 10000);
  check(new RegExp(`Loaded revision ${r2}`).test(await status()) && (await page.locator('[data-editor] [name=liftMm]').inputValue()) === '150', 'a saved task reloads to the same revision', await status());
  const edited = JSON.parse(saved); edited.acceptance.liftMm = 140;
  await page.setInputFiles('[data-editor-load]', tmp('edited-task.json', JSON.stringify(edited)));
  await waitText(page, '[data-editor-status]', /^Not loaded/, 10000);
  check(/Not loaded: .*new revision/.test(await status()), 'a task edited outside the editor is rejected as stale', await status());

  // Evaluate: brief, plain-text fallback when copying is refused, copy when allowed, downloads read back.
  await page.locator('#evaluate').scrollIntoViewIfNeeded();
  const brief = () => page.locator('[data-brief-text]').inputValue();
  check(/Purpose:/.test(await brief()) && /Questions for a physical pilot/.test(await brief()) && /Attempt 3: 12 N/.test(await brief()), 'the brief covers purpose, evidence and pilot questions');
  await page.selectOption('[data-brief-source]', 'suite');
  await page.waitForFunction(() => /cases 30/.test(document.querySelector('[data-brief-text]').value));
  check(true, 'suite evidence attaches its denominators');
  await page.evaluate(() => { Object.defineProperty(navigator, 'clipboard', { value: { writeText: () => Promise.reject(new Error('denied')) }, configurable: true }); });
  await page.getByRole('button', { name: 'Copy for Planner' }).click();
  check(/did not allow copying/.test(await text(page, '[data-brief-status]')) && await page.evaluate(() => { const t = document.querySelector('[data-brief-text]'); return document.activeElement === t && t.selectionEnd - t.selectionStart === t.value.length; }), 'copy refused: the plain text is selected as a fallback');
  await page.evaluate(() => { window.__copied = null; Object.defineProperty(navigator, 'clipboard', { value: { writeText: (t) => { window.__copied = t; return Promise.resolve(); } }, configurable: true }); });
  await page.getByRole('button', { name: 'Copy for Planner' }).click();
  check((await page.evaluate(() => window.__copied)) === await brief() && /Copied/.test(await text(page, '[data-brief-status]')), 'copy for Planner copies the exact brief text');
  [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download brief' }).click()]);
  check(readFileSync(await dl.path(), 'utf8') === await brief(), 'brief download reads back identical to the text');
  [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download structured results' }).click()]);
  const st = JSON.parse(readFileSync(await dl.path(), 'utf8'));
  check(st.kind === 'supplier-brief' && st.denominators.cases === 30 && st.physicalPilotQuestions.length >= 5, 'structured results read back');
  const links = await page.$$eval('#evaluate a', (as) => as.map((a) => a.getAttribute('href')));
  check(['/deployment-planner/', '/planner/', '/benchmarks/#atlas-method'].every((h) => links.includes(h)), 'links to the Planner entry and the Benchmarks method', links);
  check(!requests.some((r) => /\/v1\/|planner\/api|\/app\//.test(r)), 'nothing was sent to Planner or the API');
  // A finished session becomes available as evidence.
  await tab(page, 'Try');
  await page.locator('[data-ral-try-force]').fill('12');
  await page.getByRole('button', { name: 'Submit attempt' }).click();
  await waitText(page, '[data-ral-try-status]', /^Attempt 1/, 60000);
  await page.getByRole('button', { name: 'Finish session' }).click();
  await page.selectOption('[data-brief-source]', 'session');
  await page.waitForFunction(() => /attempts 1, holds 1/.test(document.querySelector('[data-brief-text]').value));
  check(true, 'your finished session can be attached to the brief');
  const firstSession = await brief();
  await page.getByRole('button', { name: 'New session' }).click();
  await page.locator('[data-ral-try-force]').fill('8');
  await page.getByRole('button', { name: 'Submit attempt' }).click();
  await waitText(page, '[data-ral-try-status]', /^Attempt 1/, 60000);
  await page.getByRole('button', { name: 'Finish session' }).click();
  check(firstSession !== await brief() && /Attempt 1: 8 N/.test(await brief()), 'a second finished session updates the selected brief');
  await page.selectOption('[data-brief-source]', 'g1');
  await page.waitForFunction(() => /inspectors 2, correct 1/.test(document.querySelector('[data-brief-text]').value));
  check(/false acceptance/.test(await brief()) && /graded separately from this outcome/.test(await brief()) && /delivery zone defined on the floor/.test(await brief()), 'G1 brief keeps the report apart from the robot outcome and asks pilot questions');
  await page.selectOption('[data-brief-source]', 'dispatch');
  await page.waitForFunction(() => /strategies 2, attempts 3, succeeded 1/.test(document.querySelector('[data-brief-text]').value));
  check(/invented timings/i.test(await brief()) && /36 s blocked/.test(await brief()), 'dispatch brief keeps counts apart and states the invented timings');
  await page.locator('#compare').screenshot({ path: join(out, 'compare-1280.png') });
  await page.locator('#create').screenshot({ path: join(out, 'create-1280.png') });
  await page.locator('#evaluate').screenshot({ path: join(out, 'evaluate-1280.png') });
  await context.close();
}

// The active selection, never an older response, owns the brief and its export controls.
{
  const { page, context } = await open({ hash: '#evaluate' });
  await page.waitForSelector('[data-brief-source]');
  const checks = await page.evaluate(async () => {
    const $ = (s) => document.querySelector(s), sel = $('[data-brief-source]'), brief = $('[data-brief-text]');
    const buttons = [...document.querySelectorAll('[data-brief-copy], [data-brief-json], [data-brief-txt]')];
    const locked = () => buttons.length === 3 && buttons.every(b => b.disabled) && !brief.value;
    const select = (v) => { sel.value = v; sel.dispatchEvent(new Event('change')); };
    const next = () => new Promise(resolve => setTimeout(resolve, 0));
    const nativeFetch = window.fetch, NativeWorker = window.Worker;
    const path = '/simulators/assets/robot-agent-lab/fixtures/';
    const g1 = await (await nativeFetch(path + 'g1-decisions.json')).json();
    const dispatch = await (await nativeFetch(path + 'dispatch-reference.json')).json();
    const suite = await (await nativeFetch(path + 'grip-suite-v1.json')).json();
    const ok = data => ({ok:true, json:async () => data});
    const pending = [], workers = [], results = {};
    window.fetch = url => String(url).includes('/fixtures/') ? new Promise(resolve => pending.push(resolve)) : nativeFetch(url);
    try {
      select('g1');
      results.emptyDuringLoad = locked();
      select('dispatch'); pending.pop()(ok(dispatch)); await next();
      const last = brief.value;
      pending.shift()(ok(g1)); await next();
      results.ignoreLateSuccess = /36 s blocked/.test(last) && last === brief.value && buttons.every(b => !b.disabled);
      select('claude'); select('dispatch');
      pending.shift()({ok:false, status:404}); await next();
      results.ignoreLateError = last === brief.value && buttons.every(b => !b.disabled);
      select('claude'); pending.shift()({ok:false, status:404}); await next();
      results.blockAfterError = locked() && /404/.test($('[data-brief-status]').textContent);
      select('editor');
      const mass = $('[data-editor] [name=massKg]');
      const change = value => { mass.value = value; mass.dispatchEvent(new Event('input',{bubbles:true})); };
      change('0.75'); const valid = brief.value;
      change(''); results.noStaleEditorBrief = !!valid && locked();
      change('0.6'); results.restoreValidEditor = !!brief.value && brief.value !== valid && buttons.every(b => !b.disabled);
      // A late comparison must not terminate the next worker.
      window.Worker = class { constructor(){ workers.push(this); } postMessage(){} terminate(){ this.stopped = true; } };
      $('[data-suite-run]').click();
      const old = workers[0].onmessage({data:{results:suite,wallMs:100}});
      $('[data-suite-cancel]').click(); $('[data-suite-run]').click();
      pending.shift()(ok(suite)); await old;
      results.preserveNewRun = !workers[1].stopped && $('[data-suite-run]').disabled && !$('[data-suite-files] button');
      $('[data-suite-cancel]').click(); pending.shift()(ok(suite));
    } finally { window.fetch = nativeFetch; window.Worker = NativeWorker; }
    return results;
  });
  for (const [label, passed] of Object.entries(checks)) check(passed, 'selection and cancellation: ' + label);
  await context.close();
}

// 9. Tasks B and C: G1 inspection and pallet dispatch, static and in the browser; the G1 template's fresh MuJoCo run.
{
  const { page, context, requests } = await open({ hash: '#delivery' });
  await page.waitForSelector('[data-g1-case]');
  const stat = await text(page, '#delivery');
  check(/-0\.0674 m/.test(stat) && /Only the original passes/.test(stat) && /no language model made any of these decisions/.test(stat), 'delivery section: paired runs, margin and the batch wording', stat.match(/-0\.0674 m[^.]*\./)?.[0]);
  check(await page.locator('#delivery svg.ral-topview').count() === 1, 'zone and footprint drawn');
  check(!requests.some((p) => /mujoco|humanoid-skills\/worker/.test(p)) && await page.evaluate(() => window.__workers) === 0, 'no MuJoCo download or worker on load', requests.filter((p) => /mujoco|worker/.test(p)));
  await page.selectOption('[data-g1-case]', 'g1-paired-shifted');
  await page.getByRole('button', { name: 'Start inspection' }).click();
  const before = await page.evaluate(() => document.querySelector('[data-g1-log]').textContent);
  check(/peak rise/i.test(before) && !/delivered|inZone|passed/i.test(before), 'only pickup measurements before any request, no pass flags', before.slice(0, 160));
  check(await page.getByRole('button', { name: 'Measure the footprint' }).count() === 0, 'footprint cannot be requested before the final pose');
  await page.getByRole('button', { name: 'Reveal the release' }).click();
  await page.getByRole('button', { name: 'Reveal the final pose' }).click();
  await page.getByRole('button', { name: 'Measure the footprint' }).click();
  const mid = await page.evaluate(() => document.querySelector('[data-g1-log]').textContent);
  check(/smallest margin -0\.0674 m/.test(mid) && !/not delivered/.test(mid), 'footprint evidence arrives; verdict still hidden', mid.match(/smallest margin[^)]*\)/)?.[0]);
  await page.getByRole('button', { name: 'Report: accept' }).click();
  const after = await waitText(page, '[data-g1-status]', /^Episode/);
  check(/false acceptance/.test(after) && /not delivered \(delivery inZone at 9\.4 s\)/.test(await text(page, '[data-g1-log]')), 'report then verdict: a false acceptance is recorded as such', after);
  let [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download episode JSON' }).click()]);
  const ep = JSON.parse(readFileSync(await dl.path(), 'utf8'));
  check(ep.kind === 'episode' && ep.adapter.id === 'g1-delivery' && ep.attempts.length === 3 && ep.report.decision === 'accept', 'G1 episode downloads with every request');
  await page.getByRole('button', { name: 'Clear inspection' }).click();
  check(/Not started/.test(await text(page, '[data-g1-status]')) && (await page.locator('[data-g1-log] li').count()) === 0, 'reset clears the inspection');
  // Dispatch.
  await page.goto(base + LAB + '#dispatch');
  await page.waitForSelector('[data-dx-cycle]');
  const dstat = await text(page, '#dispatch');
  check(/Faster stacking completes more pallets but none more reach dispatch/.test(dstat) && /met from 10 to 24 s/.test(dstat), 'dispatch section: presets and the answer range');
  await page.locator('[data-dx-cycle]').fill('42'); await page.getByRole('button', { name: 'Run attempt' }).click();
  await page.locator('[data-dx-cycle]').fill('25'); await page.getByRole('button', { name: 'Run attempt' }).click();
  const two = await text(page, '[data-dx-out]');
  check(/Attempt 1: 42 s\. 3 completed, 1 in transit, 0 waiting at the position, 2 delivered; blocked 36 s from 48 s/.test(two) && /Attempt 2: 25 s\. .*blocked 3 s/.test(two), 'completed, in transit, waiting, delivered and blocked shown separately', two.slice(0, 200));
  check(await page.locator('[data-dx-out] svg.ral-strip').count() === 2, 'one time strip per attempt');
  await page.locator('[data-dx-cycle]').fill('99'); await page.getByRole('button', { name: 'Run attempt' }).click();
  check(/between 10 and 80 s/.test(await text(page, '[data-dx-status]')) && await page.locator('[data-dx-cycle]').getAttribute('aria-invalid') === 'true', 'out-of-range cycle rejected without spending an attempt');
  await page.locator('[data-dx-cycle]').fill('24'); await page.getByRole('button', { name: 'Run attempt' }).click();
  check(/Session ended: met on attempt 3/.test(await text(page, '[data-dx-status]')), 'third attempt meets the target and ends the session');
  await page.locator('#dispatch').screenshot({ path: join(out, 'dispatch-1280.png') });
  await page.locator('#delivery').screenshot({ path: join(out, 'delivery-1280.png') });
  // Templates.
  await page.goto(base + LAB + '#create');
  await page.waitForSelector('[data-tpl]');
  const st0 = await text(page, '[data-tpl-status]');
  check(/Task revision task_/.test(st0), 'dispatch template valid by default', st0);
  await page.getByRole('button', { name: 'Run fixed baseline and queue observation' }).click();
  await waitText(page, '[data-tpl-results]', /Queue-observation rule/);
  check(/Fixed baseline: 42 s → 2 delivered, 36 s blocked ✗/.test(await text(page, '[data-tpl-results]')) && /24 s → 4 delivered, 0 s blocked ✓/.test(await text(page, '[data-tpl-results]')), 'dispatch template runs both rules', await text(page, '[data-tpl-results]'));
  await page.locator('[data-tpl-form] input[name=secondsPerBox]').fill('5');
  check(/stale/.test(await text(page, '[data-tpl-status]')) && await page.locator('[data-tpl-results].ral-stale').count() === 1 && await page.getByRole('button', { name: 'Download both episodes' }).isDisabled(), 'a changed rule makes a new revision and marks results stale');
  await page.locator('[data-tpl-form] input[name=secondsPerBox]').fill('40');
  check(/Not a valid task: Seconds per box must be a whole number from 2 to 12/.test(await text(page, '[data-tpl-status]')), 'out-of-range template value rejected');
  await page.selectOption('[data-tpl]', 'g1');
  const g0 = await text(page, '[data-tpl-status]');
  check(/Test revision g1spec_/.test(g0) && /A recorded run exists/.test(g0), 'G1 template: the default zone matches a recorded run', g0);
  await page.getByRole('button', { name: 'Run fresh MuJoCo and both inspectors' }).click();
  await waitText(page, '[data-tpl-results]', /Evidence-aware rule/);
  check(/correct acceptance/.test(await text(page, '[data-tpl-results]')) && await page.evaluate(() => window.__workers) === 0, 'recorded G1 case scored without starting MuJoCo');
  await page.locator('[data-tpl-form] input[name=centerXm]').fill('-0.9');
  check(/No recorded run/.test(await text(page, '[data-tpl-status]')) && /stale/.test(await text(page, '[data-tpl-status]')), 'a new zone needs a fresh run; old results are stale');
  const t0 = Date.now();
  await page.getByRole('button', { name: 'Run fresh MuJoCo and both inspectors' }).click();
  await waitText(page, '[data-tpl-status]', /Fresh run:|Stopped|unavailable|Unscored/, 240000);
  const fresh = await text(page, '[data-tpl-status]');
  check(/Fresh run:/.test(fresh) && await page.evaluate(() => window.__workers) === 1 && requests.some((p) => /humanoid-skills\/worker\.js/.test(p)), 'fresh G1 run in the browser through the Humanoid Skills worker', { fresh, wallS: Math.round((Date.now() - t0) / 1000) });
  check(/Full-step evaluator: (delivered|not delivered)/.test(await text(page, '[data-tpl-results]')), 'fresh G1 run graded by the full-step evaluator', (await text(page, '[data-tpl-results]')).slice(0, 220));
  // Cancel a fresh run.
  await page.locator('[data-tpl-form] input[name=centerXm]').fill('-0.95');
  await page.getByRole('button', { name: 'Run fresh MuJoCo and both inspectors' }).click();
  await page.waitForTimeout(1500);
  await page.getByRole('button', { name: 'Cancel run' }).click();
  await page.waitForTimeout(500);
  check(/Cancelled/.test(await text(page, '[data-tpl-status]')), 'a fresh G1 run can be cancelled; nothing partial is kept');
  await page.locator('#create').screenshot({ path: join(out, 'create-templates-1280.png') });
  await context.close();
}
// 10. Tasks B and C without JavaScript, and with the G1 fixture missing.
{
  const { page, context } = await open({ js: false, hash: '#delivery' });
  const t = await page.locator('#delivery').textContent();
  check(/-0\.0674 m/.test(t) && /Pickup-only rule/.test(t) && await page.locator('#dispatch table').count() >= 3, 'tasks B and C readable without JavaScript');
  await context.close();
}
{
  const { page, context } = await open({ hash: '#delivery', route: (p) => p.route(/g1-delivery\.json/, (r) => r.fulfill({ status: 404, body: '' })) });
  await page.waitForSelector('[data-ral-delivery-live]:not([hidden])');
  check(/could not load \(HTTP 404\)/.test(await text(page, '[data-ral-delivery-live]')) && /-0\.0674 m/.test(await text(page, '#delivery')), 'missing G1 runs: honest reason, static tables remain');
  await context.close();
}

// 11. Direct links and browser history: each path keeps a stable address, back and forward restore it, and a started
// inspection survives moving between paths in the same page.
{
  const { page, context } = await open({ hash: '#delivery' });
  await page.waitForSelector('[data-g1-case]');
  await page.getByRole('button', { name: 'Start inspection' }).click();
  await page.click('a[href="#dispatch"]');
  check(await page.evaluate(() => location.hash) === '#dispatch', 'a path link changes the address');
  await page.goBack();
  check(await page.evaluate(() => location.hash) === '#delivery' && /evidence requests left/.test(await text(page, '[data-g1-status]')), 'back returns to the previous path and keeps the inspection', await text(page, '[data-g1-status]'));
  await page.goForward();
  check(await page.evaluate(() => location.hash) === '#dispatch', 'forward restores the next path');
  await context.close();
}

await browser.close(); server.close();
check(errors.length === 0, 'no page errors', errors);
const failed = checks.filter((c) => !c.passed);
console.log(`\n${checks.length - failed.length}/${checks.length} checks passed. Screenshots: ${out}`);
process.exit(failed.length ? 1 : 0);
