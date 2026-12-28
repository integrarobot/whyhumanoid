// Robotics challenges (WH-CHALLENGES-20261228) in a real browser under the published Simulators CSP: deep links and
// navigation, the Predict → Test → Explain → Take away flow with wrong and corrected answers, alternate solutions,
// stale, invalid and missing evidence, reset, keyboard, reduced motion, no WebGL, no JavaScript, downloads parsed and
// compared with the page, three widths, and the labs used without the fragment.
//   node tools/verify-challenges.mjs [--base <url>] [--shots <dir>] [--only delivery,gripper,dispatch] [--full]
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';
import { CHALLENGES } from '../simulators/assets/challenges/content.js';

const { chromium } = createRequire(new URL('./package.json', import.meta.url))('playwright');
const arg = (n) => (process.argv.includes(n) ? process.argv[process.argv.indexOf(n) + 1] : null);
const root = fileURLToPath(new URL('../', import.meta.url));
const shots = arg('--shots') ?? join(tmpdir(), 'whyhumanoid-challenges-check');
mkdirSync(shots, { recursive: true });
const only = arg('--only')?.split(',') ?? CHALLENGES.map((c) => c.id);
const full = process.argv.includes('--full');
const GL = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'];
let passed = 0;
const failures = [];
const check = (ok, label, detail) => { if (ok) { passed += 1; console.log(`PASS ${label}`); } else { failures.push(label); console.log(`FAIL ${label}${detail === undefined ? '' : ` ${JSON.stringify(detail)}`}`); } };

let server;
let base = arg('--base')?.replace(/\/$/, '');
if (!base) {
  const policy = JSON.parse(readFileSync(join(root, 'ops/security/csp-policy.json'), 'utf8'));
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png', '.wasm': 'application/wasm', '.xml': 'text/xml' };
  server = createServer((req, res) => {
    const { pathname } = new URL(req.url, 'http://local.invalid');
    let path = resolve(root, `.${decodeURIComponent(pathname)}`);
    if (path.startsWith(root) && existsSync(path) && statSync(path).isDirectory()) path = join(path, 'index.html');
    if (!path.startsWith(root) || !existsSync(path)) { res.writeHead(404); res.end(); return; }
    const csp = pathname.startsWith('/simulators/') ? policy.simulators.policy : policy.general;
    res.writeHead(200, { 'content-type': types[extname(path)] ?? 'application/octet-stream', 'content-security-policy': csp });
    res.end(readFileSync(path));
  });
  await new Promise((done) => { server.listen(0, '127.0.0.1', done); });
  base = `http://127.0.0.1:${server.address().port}`;
}

const browser = await chromium.launch({ args: GL });
async function open(path, { width = 1280, height = 800, reducedMotion = 'no-preference', js = true, launch = null, route = null } = {}) {
  const ctx = await (launch ?? browser).newContext({ viewport: { width, height }, reducedMotion, javaScriptEnabled: js, acceptDownloads: true });
  const page = await ctx.newPage();
  const problems = [];
  page.on('pageerror', (e) => problems.push(e.message));
  page.on('console', (m) => { if (/Content.Security.Policy/i.test(m.text())) problems.push(m.text()); });
  page.on('response', (r) => { if (r.url().startsWith(base) && r.status() >= 400 && !/favicon/.test(r.url())) problems.push(`${r.status()} ${r.url()}`); });
  await page.route(/cloudflareinsights/, (r) => r.abort());
  if (route) await route(page);
  await page.goto(base + path, { waitUntil: 'load' });
  return { page, ctx, problems };
}
const ready = (page) => page.waitForFunction(() => document.getElementById('challenge')?.dataset.chlReady === 'true' && document.querySelector('[data-sim-workbench]'), null, { timeout: 60000 });
const panel = (page) => page.evaluate(() => document.querySelector('[data-sim-workbench]')?.dataset.panel);
const flow = (page) => page.evaluate(() => document.getElementById('challenge').challengeState());
async function download(page, selector) {
  const [d] = await Promise.all([page.waitForEvent('download'), page.click(selector)]);
  const chunks = []; for await (const c of await d.createReadStream()) chunks.push(c);
  return { name: d.suggestedFilename(), text: Buffer.concat(chunks).toString('utf8') };
}
const parseCsv = (text) => text.trim().split('\n').map((l) => l.split(','));
async function predict(page, value) { await page.check(`[data-chl-stage="predict"] input[value="${value}"]`); await page.click('[data-chl-predict]'); }
async function answer(page, value) { await page.check(`input[name$="-answer"][value="${value}"]`); await page.click('[data-chl-check-answer]'); return page.textContent('[data-chl-answer-feedback]'); }
async function layout(page, label) {
  const box = await page.evaluate(() => {
    const r = (s) => document.querySelector(s)?.getBoundingClientRect();
    const scene = r('.swb-scene'), transport = r('.swb-transport'), shell = r('[data-sim-workbench]');
    const centre = scene && document.elementFromPoint(scene.left + scene.width / 2, scene.top + scene.height / 2);
    return { vw: innerWidth, vh: innerHeight, scene: scene && { top: scene.top, bottom: scene.bottom, height: scene.height, width: scene.width }, transportBottom: transport?.bottom, shellRight: shell?.right, overflowX: document.documentElement.scrollWidth > innerWidth + 1, sceneFree: Boolean(centre?.closest('.swb-scene')), fixed: [...document.querySelectorAll('.chl *')].some((n) => getComputedStyle(n).position === 'fixed') };
  });
  check(!box.overflowX, `${label}: no horizontal overflow`, box);
  check(box.sceneFree && !box.fixed, `${label}: the challenge never covers the scene`, box);
  if (box.vw >= 1000) check(box.scene.top >= 0 && box.transportBottom <= box.vh, `${label}: scene and transport usable without scrolling`, box);
  return box;
}

// ---------------------------------------------------------------- Challenge 1: delivery (G1)
async function delivery() {
  const PATH = '/simulators/labs/humanoid-skills/';
  const waitSlots = (page) => page.waitForFunction(() => document.querySelector('[data-skills-lab]')?.simulatorController?.getSlot?.('a')?.outcome, null, { timeout: 90000 });

  // Without the fragment: the first experience is unchanged.
  {
    const { page, ctx, problems } = await open(PATH);
    await ready(page); await waitSlots(page);
    check(await panel(page) === 'compare', 'delivery: without #challenge the Compare tab opens first', await panel(page));
    const tabs = await page.$$eval('[data-sim-workbench] [role=tab]', (t) => t.map((x) => x.textContent));
    check(tabs.at(-1) === 'Challenge' && tabs[0] === 'Compare', 'delivery: one Challenge tab, after the existing tabs', tabs);
    check(await page.evaluate(() => document.activeElement === document.body), 'delivery: no focus moved without the fragment');
    check(await page.evaluate(() => scrollY) === 0, 'delivery: the page does not scroll without the fragment');
    const slot = await page.evaluate(() => { const s = document.querySelector('[data-skills-lab]').simulatorController.getSlot('a'); return { id: s.id, frozen: Object.isFrozen(s) && Object.isFrozen(s.outcome) && Object.isFrozen(s.inputs) }; });
    check(slot.id === 'preset:-5' && slot.frozen, 'delivery: getSlot returns a frozen copy of slot A', slot);
    check(await page.evaluate(() => { const s = document.querySelector('[data-skills-lab]').simulatorController.getSlot('b'); try { s.outcome.pickup.passed = false; } catch {} return document.querySelector('[data-skills-lab]').simulatorController.getSlot('b').outcome.pickup.passed; }), 'delivery: writing to the copy cannot change the lab');
    // The guide link opens the tab; Back returns to the previous anchor; Forward reopens the challenge.
    await page.click('#guide-skills a[href="#challenge"]');
    await page.waitForFunction(() => document.querySelector('[data-sim-workbench]').dataset.panel === 'challenge');
    check(await page.evaluate(() => document.activeElement?.id) === 'challenge-title', 'delivery: "Try the challenge" opens the tab and focuses the question');
    await page.evaluate(() => { location.hash = '#guide-skills'; });
    check(await page.evaluate(() => (() => { const t = document.getElementById('guide-skills').getBoundingClientRect().top; return t >= -2 && t < 280; })()), 'delivery: links to other anchors still scroll to them');
    await page.goBack(); await page.waitForTimeout(300);
    check(await page.evaluate(() => location.hash) === '#challenge' && await panel(page) === 'challenge', 'delivery: Back returns to the challenge');
    check(problems.length === 0, 'delivery: no page errors without the fragment', problems);
    await ctx.close();
  }

  // Deep link, wrong prediction, retries, alternate solutions, downloads, threshold, reset.
  for (const [w, h] of [[1280, 800], [1440, 900], [390, 844]]) {
    const { page, ctx, problems } = await open(`${PATH}#challenge`, { width: w, height: h });
    await ready(page); await waitSlots(page); await page.waitForTimeout(400);
    check(await panel(page) === 'challenge', `delivery@${w}: #challenge opens the Challenge tab`);
    check(await page.evaluate(() => document.activeElement?.id) === 'challenge-title', `delivery@${w}: the question heading has focus`);
    await layout(page, `delivery@${w}`);
    await page.screenshot({ path: join(shots, `delivery-predict-${w}.png`) });
    if (w !== 1280) { check(problems.length === 0, `delivery@${w}: no page errors`, problems); await ctx.close(); continue; }
    // Nothing is revealed before a prediction.
    check(!(await page.isVisible('[data-chl-stage="test"]')) && !(await page.isVisible('.chl-evidence')), 'delivery: the comparison stays hidden until a prediction');
    check(await page.isDisabled('[data-chl-predict]'), 'delivery: a prediction needs a choice');
    check(await page.isDisabled('[data-chl-goto="test"]'), 'delivery: later steps are locked before predicting');
    await predict(page, '80-93');
    const s0 = await flow(page);
    check(s0.flow.stage === 'test' && !s0.flow.completed, 'delivery: a guess alone never completes the challenge', s0.flow);
    check(await page.isDisabled('[data-chl-to-explain]'), 'delivery: Explain stays locked until comparison and task');
    const countText = async () => page.textContent('.chl-count');
    check(/Pickups: 93 of 100 attempts/.test(await countText()), 'delivery: pickup view counts 93 of 100', await countText());
    check(await page.$$eval('.chl-marks .chl-mark-cell', (c) => c.length) === 100, 'delivery: 100 marks');
    check(!(await page.isVisible('[data-chl-breakdown]')), 'delivery: breakdown waits for the delivery view');
    await page.click('[data-chl-mode="delivery"]');
    check(/Accepted deliveries: 34 of 100 attempts/.test(await countText()), 'delivery: delivery view counts 34 of 100 on the same marks', await countText());
    check(await page.$$eval('.chl-mark-cell[data-pass="true"]', (c) => c.length) === 34, 'delivery: 34 filled marks in the delivery view');
    const bd = await page.textContent('[data-chl-breakdown]');
    check(/7 missed pickups \+ 59 pickups without an accepted delivery \+ 34 accepted deliveries = 100/.test(bd), 'delivery: mutually exclusive outcomes 7 + 59 + 34', bd.slice(0, 200));
    check(/\[−10, −5\) cm 25 of 26; \[−5, 0\) cm 9 of 22; \[0, 5\) cm 0 of 31; \[5, 10\] cm 0 of 21/.test(bd) && /also varied/.test(bd), 'delivery: X breakdown with the other varied inputs named');
    check(await page.isVisible('.chl-evidence'), 'delivery: recorded tables appear with the breakdown');
    check(await page.isDisabled('[data-chl-check]'), 'delivery: the pair check waits for two choices');
    // A failed pair is a valid experiment; it earns a hint and allows retries.
    await page.selectOption('[data-chl-pick="a"]', 'preset:-10'); await page.selectOption('[data-chl-pick="b"]', 'preset:-5');
    check(await page.evaluate(() => document.querySelector('[data-hsl-pick="b"]').value) === 'preset:-5', 'delivery: the challenge picker drives the lab A/B picker');
    check(!(await page.isVisible('[data-chl-hint]')), 'delivery: no hint before an attempt');
    await page.click('[data-chl-check]');
    check(/Not this pair/.test(await page.textContent('[data-chl-pair-feedback]')) && await page.isVisible('[data-chl-hint]'), 'delivery: two deliveries fail and show the hint');
    check(/−5 cm and X 0 cm/.test(await page.textContent('[data-chl-hint]')) && /0° in one run and 90°/.test(await page.textContent('[data-chl-hint]')), 'delivery: hint names −5/0 cm and 0°/90°');
    check(!(await flow(page)).pair, 'delivery: a failed pair is not recorded as a solution');
    await page.selectOption('[data-chl-pick="a"]', 'preset:5'); await page.selectOption('[data-chl-pick="b"]', 'preset:10');
    await page.click('[data-chl-check]');
    check(/Neither delivery/.test(await page.textContent('[data-chl-pair-feedback]')), 'delivery: two rejected deliveries fail');
    // Alternate solution, reversed order: B delivers, A does not.
    await page.selectOption('[data-chl-pick="a"]', 'preset:10'); await page.selectOption('[data-chl-pick="b"]', 'preset:-10');
    await page.click('[data-chl-check]');
    const s1 = await flow(page);
    check(/Pair found/.test(await page.textContent('[data-chl-pair-feedback]')) && s1.pair?.b.delivered && !s1.pair.a.delivered, 'delivery: an alternate pair in reversed order passes', s1.pair && [s1.pair.a.id, s1.pair.b.id]);
    check(s1.pair.a.finalTiltDeg === 90 && s1.pair.b.finalTiltDeg === 0, 'delivery: release and final tilt read from the records', [s1.pair.a.finalTiltDeg, s1.pair.b.finalTiltDeg]);
    const slotText = await page.textContent('[data-chl-current]');
    check(/release at \d/.test(slotText) && /final tilt 90\.0°/.test(slotText), 'delivery: the visitor can read release and final tilt', slotText.slice(0, 160));
    // A run loaded from a file stays usable in the lab but never counts here, even with matching inputs.
    {
      const presetFile = JSON.parse(readFileSync(join(root, 'simulators/assets/humanoid-skills/preset-x-offsets.json'), 'utf8')).runs.find((r) => r.run.inputs.offsetXcm === 0);
      const file = join(shots, 'preset-x0-as-file.json'); writeFileSync(file, JSON.stringify(presetFile));
      await page.evaluate(() => document.querySelector('[data-sim-workbench]').simulatorWorkbench.showPanel('files'));
      await page.setInputFiles('[data-hsl-load]', file);
      await page.waitForFunction(() => document.querySelector('[data-skills-lab]').simulatorController.getSlot('b')?.kind === 'file', null, { timeout: 30000 });
      await page.evaluate(() => document.querySelector('[data-sim-workbench]').simulatorWorkbench.showPanel('challenge'));
      await page.selectOption('[data-chl-pick="a"]', 'preset:-5');
      const fileId = await page.evaluate(() => document.querySelector('[data-hsl-pick="b"]').value);
      await page.selectOption('[data-chl-pick="b"]', fileId);
      await page.click('[data-chl-check]');
      const fb = await page.textContent('[data-chl-pair-feedback]');
      check(/Cannot check this pair/.test(fb) && /loaded from a file/.test(fb) && /stays available in the lab/.test(fb), 'delivery: a file-loaded run is refused with a reason and stays in the lab', fb.slice(0, 200));
      check((await flow(page)).pair?.b.id === 'preset:-10' && (await flow(page)).attempts === 2, 'delivery: a refused source keeps the earlier valid pair and adds no attempt', [(await flow(page)).pair?.b.id, (await flow(page)).attempts]);
      await page.selectOption('[data-chl-pick="a"]', 'preset:10'); await page.selectOption('[data-chl-pick="b"]', 'preset:-10');
    }
    // Changing to an invalid pair keeps the earlier valid one.
    await page.selectOption('[data-chl-pick="b"]', 'preset:10');
    await page.click('[data-chl-check]');
    check(/earlier valid pair is kept/.test(await page.textContent('[data-chl-pair-feedback]')) && (await flow(page)).pair?.b.id === 'preset:-10', 'delivery: a later failed check keeps the earlier valid pair');
    await page.click('[data-chl-to-explain]');
    check(/did not match/.test(await page.textContent('[data-chl-reveal]')) && /34 accepted deliveries out of 100 attempts/.test(await page.textContent('[data-chl-reveal]')), 'delivery: a wrong prediction is fine and the measured result is shown');
    const wrong = await answer(page, 'of-pickups');
    check(/Not quite/.test(wrong) && !(await flow(page)).flow.completed && !(await page.isVisible('[data-chl-to-takeaway]')), 'delivery: a wrong interpretation does not complete');
    const pickWrong = await answer(page, 'pickups');
    check(/more than 30 cm and held with hand contact for more than 2 s/.test(pickWrong) && !/floor/.test(pickWrong), 'delivery: pickup feedback states the real pickup rule', pickWrong.slice(0, 160));
    const right = await answer(page, 'deliveries');
    check(/Correct/.test(right) && /93 pickups answers "how often was the box lifted and held\?"/.test(right) && /34 out of 93/.test(right), 'delivery: the right answer explains why 93 and 34 of 93 differ', right.slice(0, 200));
    const reveal = await page.textContent('[data-chl-reveal]');
    check(/3 rose more than 30 cm but were not held there with hand contact for more than 2 s, and 4 never rose more than 30 cm/.test(reveal), 'delivery: the reveal separates the 7 missed pickups from the 59 pickup-only attempts', reveal.slice(-260));
    const s2 = await flow(page);
    check(s2.flow.completed, 'delivery: comparison + task + interpretation completes');
    await page.click('[data-chl-to-takeaway]');
    await page.screenshot({ path: join(shots, 'delivery-takeaway-1280.png') });
    const gap = () => page.textContent('[data-chl-gap]');
    check(/Gap: 56/.test(await gap()), 'delivery: at 90 the gap is 56', await gap());
    await page.fill('[data-chl-threshold]', '34');
    check(/is met/.test(await gap()), 'delivery: at 34 the illustrative threshold is met');
    // A valid value, then invalid edits, then a correction: the brief is blocked while invalid, never using the old value.
    for (const bad of ['0', '', '12.5', '101']) {
      await page.fill('[data-chl-threshold]', bad);
      const blocked = await page.evaluate(() => ({ disabled: document.querySelector('[data-chl-brief]').disabled, note: document.querySelector('[data-chl-blocked]').hidden ? '' : document.querySelector('[data-chl-blocked]').textContent, invalid: document.querySelector('[data-chl-threshold]').getAttribute('aria-invalid'), described: document.querySelector('[data-chl-brief]').getAttribute('aria-describedby') }));
      check(/whole number from 1 to 100/.test(await gap()) && blocked.disabled && /unavailable/.test(blocked.note) && blocked.invalid === 'true' && blocked.described, `delivery: threshold "${bad}" blocks the brief with inline feedback`, blocked);
      check(await page.isEnabled('[data-chl-download="csv"]'), `delivery: the CSV stays available with threshold "${bad}"`);
    }
    await page.fill('[data-chl-threshold]', '90');
    check(await page.isEnabled('[data-chl-brief]') && await page.isHidden('[data-chl-blocked]') && (await page.getAttribute('[data-chl-threshold]', 'aria-invalid')) === null, 'delivery: a corrected threshold restores the brief');
    const brief = await download(page, '[data-chl-brief]');
    const shownCount = (await page.textContent('[data-chl-summary]')).match(/(\d+) accepted deliveries out of (\d+) attempts/);
    check(brief.name === 'whyhumanoid-challenge-delivery-brief.txt' && brief.text.includes(`Accepted deliveries: ${shownCount[1]} of ${shownCount[2]} attempts`), 'delivery: the brief matches the on-screen count');
    for (const needle of ['Lab: https://whyhumanoid.com/simulators/labs/humanoid-skills/#challenge', 'batch seed 20261218', 'scoring humanoid-skills-core/1.0.0', 'Data mode: Recorded MuJoCo', 'Pickups: 93 of 100 attempts', 'Accepted deliveries among pickups: 34 of 93', 'Minimum accepted deliveries: 90 out of 100. Gap: 56.', 'Editable assumptions', 'Pickup: The box rises more than 30 cm above its starting height with hand contact for more than 2 continuous seconds', 'Missed pickups: 3 rose more than 30 cm but were not held there', '4 never rose more than 30 cm', '59 of 59 ended tilted more than 10° after release; 15 also ended outside the zone', 'Limitations', 'Next physical test', 'retries', 'per scheduled hour', 'A: recorded · X 10 cm', 'final tilt 90.00°']) check(brief.text.includes(needle), `delivery: brief has "${needle}"`);
    check(!/ops\/|undefined|NaN|\{[a-z]+\}|leave the floor|left the floor/.test(brief.text), 'delivery: brief has no paths, placeholders, missing values or "left the floor" wording');
    writeFileSync(join(shots, brief.name), brief.text);
    const csvFile = await download(page, '[data-chl-download="csv"]');
    const rows = parseCsv(csvFile.text);
    const data = await page.evaluate(() => JSON.parse(document.querySelector('[data-chl-data]').textContent));
    check(rows[0].join() === 'trial_id,x_cm,y_cm,mass_kg,friction,pickup,delivery,final_tilt_deg,peak_rise_m,longest_hold_s' && rows.length === 101, 'delivery: CSV has a header and 100 rows');
    const t021 = rows.find((r) => r[0] === 'T021');
    check(t021[5] === 'fail' && t021[8] === '0.4974' && t021[9] === '0.387', 'delivery: CSV keeps peak rise and hold (T021 missed after rising 0.4974 m)', t021);
    check(rows.slice(1).filter((r) => r[6] === 'accepted').length === 34 && rows.slice(1).filter((r) => r[5] === 'pass').length === 93, 'delivery: CSV counts match the page');
    check(rows.slice(1).every((r, i) => r[0] === data.rows[i].id && Number(r[1]) === data.rows[i].x && Number(r[7]) === data.rows[i].tilt), 'delivery: CSV rows equal the validated records');
    const tableRows = await page.$$eval('.chl-rows tbody tr', (t) => t.map((r) => [...r.children].map((c) => c.textContent)));
    check(tableRows.every((r, i) => r[0] === rows[i + 1][0] && (r[5] === 'Pass') === (rows[i + 1][5] === 'pass')), 'delivery: CSV rows equal the on-page table');
    writeFileSync(join(shots, csvFile.name), csvFile.text);
    // Try again resets only the exercise.
    const before = await page.evaluate(() => ['a', 'b'].map((k) => document.querySelector('[data-skills-lab]').simulatorController.getSlot(k).id));
    await page.click('[data-chl-again]');
    const s3 = await flow(page);
    const after = await page.evaluate(() => ['a', 'b'].map((k) => document.querySelector('[data-skills-lab]').simulatorController.getSlot(k).id));
    check(s3.flow.stage === 'predict' && !s3.pair && s3.flow.prediction === null && !s3.flow.correct, 'delivery: Try again resets the exercise', s3.flow);
    check(before.join() === after.join(), 'delivery: Try again leaves the loaded runs alone', [before, after]);
    check(await page.evaluate(() => document.activeElement?.closest('[data-chl-stage="predict"]') != null), 'delivery: focus returns to the first step');
    // Keyboard only: choose "I'm not sure" and lock it in.
    await page.focus('[data-chl-stage="predict"] input[value="under-50"]');
    await page.keyboard.press('ArrowDown'); await page.keyboard.press('ArrowDown'); await page.keyboard.press('ArrowDown');
    check(await page.evaluate(() => document.activeElement.value) === 'unsure', 'delivery: arrow keys move through the choices');
    await page.keyboard.press('Tab'); await page.keyboard.press('Enter');
    check((await flow(page)).flow.prediction?.id === 'unsure', "delivery: \"I'm not sure\" is accepted from the keyboard");
    await page.keyboard.press('Shift+Tab');
    await page.click('[data-chl-explore]', { trial: true }).catch(() => {});
    // Explore freely keeps progress.
    await page.click('[data-chl-goto="predict"]');
    check(await page.isEnabled('[data-chl-goto="test"]'), 'delivery: reached steps stay reachable');
    check(problems.length === 0, 'delivery@1280: no page errors', problems);
    await ctx.close();
  }

  // Stale and cancelled evidence: a fresh run in progress blocks the check; a cancelled run is a calculation problem.
  if (full) {
    const { page, ctx, problems } = await open(`${PATH}#challenge`);
    await ready(page); await waitSlots(page);
    await predict(page, '50-79');
    await page.selectOption('[data-chl-pick="a"]', 'preset:-5'); await page.selectOption('[data-chl-pick="b"]', 'preset:0');
    await page.evaluate(() => document.querySelector('[data-sim-workbench]').simulatorWorkbench.showPanel('fresh'));
    await page.click('[data-hsl-run]');
    await page.evaluate(() => document.querySelector('[data-sim-workbench]').simulatorWorkbench.showPanel('challenge'));
    await page.waitForFunction(() => document.querySelector('[data-chl-pick="b"]').disabled, null, { timeout: 30000 });
    check(/computing a fresh run/.test(await page.textContent('[data-chl-busy="b"]')), 'delivery: a running fresh run disables B with an explanation');
    await page.click('[data-chl-check]');
    check(/Not ready/.test(await page.textContent('[data-chl-pair-feedback]')) && !(await flow(page)).pair && (await flow(page)).attempts === 0, 'delivery: a computing run never counts as an attempt');
    await page.evaluate(() => document.querySelector('[data-sim-workbench]').simulatorWorkbench.showPanel('fresh'));
    await page.click('[data-hsl-cancel]');
    await page.waitForFunction(() => document.querySelector('[data-skills-lab]').simulatorController.getSlot('b')?.outcome?.status === 'cancelled', null, { timeout: 60000 });
    await page.evaluate(() => document.querySelector('[data-sim-workbench]').simulatorWorkbench.showPanel('challenge'));
    await page.click('[data-chl-check]');
    check(/calculation problem/.test(await page.textContent('[data-chl-pair-feedback]')) && !(await flow(page)).pair && (await flow(page)).attempts === 0, 'delivery: a cancelled run is refused as a calculation problem, not a failed delivery');
    check(problems.length === 0, 'delivery: no page errors with a cancelled fresh run', problems);
    await ctx.close();
  }

  // Missing data: the challenge says what failed and routes back to the lab.
  {
    const { page, ctx } = await open(`${PATH}#challenge`, { route: (p) => p.route(/\/labs\/humanoid-skills\/(#.*)?$/, async (r) => { const res = await r.fetch(); const body = (await res.text()).replace(/<script type="application\/json" data-chl-data>[\s\S]*?<\/script>/, ''); r.fulfill({ response: res, body }); }) });
    await ready(page);
    await predict(page, 'under-50');
    check(/cannot be checked/.test(await page.textContent('[data-chl-error]')) && await page.isVisible('[data-chl-error-explore]'), 'delivery: missing data is reported with a route back to the lab');
    check(!(await flow(page)).flow.completed, 'delivery: missing data never completes');
    await ctx.close();
  }

  // No WebGL: the challenge works on numbers alone.
  {
    const noGl = await chromium.launch({ args: ['--disable-webgl', '--disable-3d-apis'] });
    const { page, ctx } = await open(`${PATH}#challenge`, { launch: noGl });
    await ready(page); await waitSlots(page);
    await predict(page, 'under-50'); await page.click('[data-chl-mode="delivery"]');
    await page.selectOption('[data-chl-pick="a"]', 'preset:-5'); await page.selectOption('[data-chl-pick="b"]', 'preset:0');
    await page.click('[data-chl-check]');
    check((await flow(page)).pair != null, 'delivery: without WebGL the pair is still checked from the records');
    await ctx.close(); await noGl.close();
  }

  // Reduced motion: same flow, no animation dependency.
  {
    const { page, ctx, problems } = await open(`${PATH}#challenge`, { reducedMotion: 'reduce' });
    await ready(page); await waitSlots(page);
    await predict(page, 'under-50');
    check((await flow(page)).flow.stage === 'test' && problems.length === 0, 'delivery: reduced motion keeps the flow', problems);
    await ctx.close();
  }

  // No JavaScript: question, manual steps, evidence limits and the recorded tables.
  {
    const { page, ctx } = await open(`${PATH}#challenge`, { js: false });
    const text = await page.textContent('#challenge');
    check(text.includes('How many deliveries would the packing station accept?') && text.includes('Do it by hand') && text.includes('Evidence limits') && text.includes('Next physical test'), 'delivery: without JavaScript the question, steps and limits are readable');
    check(/Accepted delivery\s*34 of 100/.test(text), 'delivery: without JavaScript the recorded outcome table is readable');
    check(await page.evaluate(() => document.getElementById('challenge').getBoundingClientRect().top < innerHeight), 'delivery: without JavaScript the fragment scrolls to the challenge');
    await page.screenshot({ path: join(shots, 'delivery-nojs-1280.png') });
    await ctx.close();
  }
}

// ---------------------------------------------------------------- Challenge 2: gripper (Rapier)
async function gripper() {
  const PATH = '/simulators/labs/rapier/';
  const labReady = (page) => page.waitForFunction(() => document.querySelector('[data-browser-lab="rapier"]')?.simulatorController?.getRecord?.(), null, { timeout: 60000 });
  const setFriction = (page, v, { release = true } = {}) => page.evaluate(([value, rel]) => { const p = document.querySelector('[data-chl-friction]'); p.value = String(value); p.dispatchEvent(new Event('input')); if (rel) p.dispatchEvent(new Event('change')); }, [v, release]);
  {
    const { page, ctx, problems } = await open(PATH);
    await ready(page); await labReady(page);
    check(await panel(page) === 'task', 'gripper: without #challenge the Task tab opens first', await panel(page));
    const tabs = await page.$$eval('[data-sim-workbench] [role=tab]', (t) => t.map((x) => x.textContent));
    check(tabs.at(-1) === 'Challenge' && tabs[0] === 'Task', 'gripper: one Challenge tab after the existing tabs', tabs);
    check(await page.evaluate(() => document.activeElement === document.body && scrollY === 0), 'gripper: no focus or scroll change without the fragment');
    check(problems.length === 0, 'gripper: no page errors without the fragment', problems);
    await ctx.close();
  }
  for (const [w, h] of [[1280, 800], [1440, 900], [390, 844]]) {
    const { page, ctx, problems } = await open(`${PATH}#challenge`, { width: w, height: h });
    await ready(page); await labReady(page); await page.waitForTimeout(300);
    check(await panel(page) === 'challenge' && await page.evaluate(() => document.activeElement?.id) === 'challenge-title', `gripper@${w}: #challenge opens the tab and focuses the question`);
    await layout(page, `gripper@${w}`);
    await page.screenshot({ path: join(shots, `gripper-predict-${w}.png`) });
    if (w !== 1280) { check(problems.length === 0, `gripper@${w}: no page errors`, problems); await ctx.close(); continue; }
    check(await page.evaluate(() => { const e = document.querySelector('[data-chl-evidence]'); return !e || e.closest('[hidden]') || !e.offsetParent; }), 'gripper: the reference table is not visible before the prediction');
    // Lab use before the prediction is not counted.
    await page.click('[data-preset="1"]', { force: true }).catch(() => {});
    await predict(page, 'about-180');
    let st = await flow(page);
    check(!st.trials.slippery && st.flow.stage === 'test' && !st.flow.completed, 'gripper: trials before the prediction are not counted; a guess never completes');
    check(await page.isDisabled('[data-chl-to-explain]'), 'gripper: Explain locked until comparison and task');
    await page.click('[data-chl-run="firm"]');
    await page.waitForFunction(() => document.getElementById('challenge').challengeState().trials.firm);
    await page.click('[data-chl-run="slippery"]');
    await page.waitForFunction(() => document.getElementById('challenge').challengeState().trials.slippery);
    st = await flow(page);
    const f = st.trials.firm, sl = st.trials.slippery;
    check(f.held && f.cubeLiftMm > 160 && !sl.held && Math.abs(sl.cubeLiftMm) < 1, 'gripper: firm holds and slippery does not, from the engine records', [f.cubeLiftMm, sl.cubeLiftMm]);
    check([f.fingerRiseLeftMm, f.fingerRiseRightMm, sl.fingerRiseLeftMm, sl.fingerRiseRightMm].every((v) => Math.abs(v - 180) < 1), 'gripper: both fingers rise about 180 mm in both trials', [f.fingerRiseLeftMm, sl.fingerRiseLeftMm]);
    check(f.params.mass === 0.5 && f.params.force === 10 && f.params.offset === 0 && f.params.friction === 0.65 && sl.params.friction === 0.08, 'gripper: only friction differs between the two conditions', [f.params, sl.params]);
    const tbl = await page.textContent('[data-chl-table]');
    check(/≈0 mm, slight settling/.test(tbl) && /Not held/.test(tbl) && /179\.5 mm/.test(tbl), 'gripper: slippery lift shown as ≈0 mm, slight settling', tbl.slice(0, 300));
    check(await page.isDisabled('[data-chl-to-explain]'), 'gripper: the comparison alone does not unlock Explain');
    check(await page.isVisible('[data-chl-reference] summary') && await page.evaluate(() => { const t = document.querySelector('[data-chl-evidence]'); return t.scrollWidth <= t.closest('.chl').clientWidth + 1 || getComputedStyle(t).overflowX === 'auto'; }), 'gripper: the reference appears after the comparison and never overflows the panel');
    // A failed attempt (valid experiment) gives the hint.
    await setFriction(page, 0.2); await page.waitForFunction(() => document.getElementById('challenge').challengeState().note?.kind === 'attempt');
    check(await page.isVisible('[data-chl-hint]') && (await flow(page)).attempts === 1 && !(await flow(page)).solution, 'gripper: friction 0.20 is not held, counts as an attempt and shows the hint');
    // Changing the load leaves the task unsolved and offers the reset.
    await page.evaluate(() => { const m = document.querySelector('[data-browser-lab="rapier"] input[name="mass"]'); m.value = '1'; m.dispatchEvent(new Event('input')); m.dispatchEvent(new Event('change')); });
    await page.waitForFunction(() => document.getElementById('challenge').challengeState().note?.kind === 'changed');
    check(/changed mass/.test(await page.textContent('[data-chl-task-feedback]')) && await page.evaluate(() => document.querySelector('[data-chl-back]').classList.contains('chl-primary')) && !(await flow(page)).solution, 'gripper: a changed load leaves the task unsolved and highlights the reset');
    await page.click('[data-chl-back]');
    await page.waitForFunction(() => document.querySelector('[data-browser-lab="rapier"] input[name="mass"]').value === '0.5' && document.getElementById('challenge').challengeState().note?.kind === 'condition');
    // Friction above the limit does not count even if held.
    await setFriction(page, 0.5); await page.waitForFunction(() => document.getElementById('challenge').challengeState().note?.kind === 'over');
    check(!(await flow(page)).solution, 'gripper: a hold above friction 0.35 does not solve the task');
    // A stale edit is never used.
    await setFriction(page, 0.3, { release: false });
    await page.waitForFunction(() => document.getElementById('challenge').challengeState().note?.kind === 'stale');
    check(!(await flow(page)).solution && /Waiting/.test(await page.textContent('[data-chl-task-feedback]')), 'gripper: an edited, uncalculated setting is stale and not used');
    await page.evaluate(() => document.querySelector('[data-chl-friction]').dispatchEvent(new Event('change')));
    await page.waitForFunction(() => document.getElementById('challenge').challengeState().solution);
    st = await flow(page);
    check(st.solution.params.friction === 0.3 && st.solution.held && st.solution.cubeLiftMm > 160, 'gripper: friction 0.30 restores the hold', st.solution.cubeLiftMm);
    // Any valid solution: 0.26 also passes and replaces it.
    await setFriction(page, 0.26); await page.waitForFunction(() => document.getElementById('challenge').challengeState().solution?.params.friction === 0.26);
    check((await flow(page)).solution.held, 'gripper: an alternate friction (0.26) also passes');
    await page.click('[data-chl-to-explain]');
    check(/did not match/.test(await page.textContent('[data-chl-reveal]')) && /≈0 mm, slight settling/.test(await page.textContent('[data-chl-reveal]')), 'gripper: wrong prediction revealed with the measured lift');
    check(/Not quite/.test(await answer(page, 'finger')) && !(await flow(page)).flow.completed, 'gripper: "finger rise" is not accepted');
    const ok = await answer(page, 'lift-contact');
    check(/Correct/.test(ok) && (await flow(page)).flow.completed, 'gripper: cube lift plus sustained contact completes the challenge', ok.slice(0, 160));
    await page.click('[data-chl-to-takeaway]');
    await page.screenshot({ path: join(shots, 'gripper-takeaway-1280.png') });
    const brief = await download(page, '[data-chl-brief]');
    st = await flow(page);
    const r3 = (v) => v.toFixed(3).replace(/^-/, '−');
    for (const needle of ['Lab: https://whyhumanoid.com/simulators/labs/rapier/#challenge', 'Rapier 3D 0.21.0', 'Slippery: mass 0.5 kg, friction 0.08, force 10 N per finger, offset 0 mm', 'Your solution: mass 0.5 kg, friction 0.26', `cube lift at end ${r3(st.trials.slippery.cubeLiftMm)} mm (signed)`, `cube lift at end ${r3(st.trials.firm.cubeLiftMm)} mm`, 'Next physical test', 'Limitations']) check(brief.text.includes(needle), `gripper: brief has "${needle}"`);
    check(st.trials.slippery.cubeLiftMm < 0 && brief.text.includes('−0.0'), 'gripper: the brief keeps the signed slippery lift');
    check(!/undefined|NaN|\{[a-z]+\}/.test(brief.text), 'gripper: brief has no placeholders or missing values');
    writeFileSync(join(shots, brief.name), brief.text);
    const csvFile = await download(page, '[data-chl-download="csv"]');
    const rows = parseCsv(csvFile.text);
    check(rows.length === 4 && rows[0][0] === 'trial' && rows.map((r) => r[0]).slice(1).join() === 'firm_grip,slippery,your_solution', 'gripper: CSV has both conditions and the solution');
    check(Number(rows[2][7]) === st.trials.slippery.cubeLiftMm && Number(rows[3][2]) === 0.26 && rows[3][10] === 'held' && rows[2][10] === 'not_held', 'gripper: CSV values equal the on-screen records', rows[2]);
    writeFileSync(join(shots, csvFile.name), csvFile.text);
    const before = await page.evaluate(() => document.querySelector('[data-browser-lab="rapier"] input[name="friction"]').value);
    await page.click('[data-chl-again]');
    st = await flow(page);
    check(st.flow.stage === 'predict' && !st.solution && !st.trials.firm && await page.evaluate(() => document.querySelector('[data-browser-lab="rapier"] input[name="friction"]').value) === before, 'gripper: Try again resets the exercise only, not the lab settings');
    check(problems.length === 0, 'gripper@1280: no page errors', problems);
    await ctx.close();
  }
  {
    const noGl = await chromium.launch({ args: ['--disable-webgl', '--disable-3d-apis'] });
    const { page, ctx } = await open(`${PATH}#challenge`, { launch: noGl });
    await ready(page); await labReady(page);
    await predict(page, 'unsure');
    await page.click('[data-chl-run="slippery"]');
    await page.waitForFunction(() => document.getElementById('challenge').challengeState().trials.slippery);
    check(true, 'gripper: without WebGL the 2D fallback still calculates and records a trial');
    await ctx.close(); await noGl.close();
  }
  {
    const { page, ctx } = await open(`${PATH}#challenge`, { route: (p) => p.route(/vendor\/rapier\//, (r) => r.abort()) });
    await ready(page); await predict(page, 'about-0');
    await page.click('[data-chl-run="slippery"]');
    await page.waitForFunction(() => !document.querySelector('[data-chl-error]').hidden, null, { timeout: 30000 }).catch(() => {});
    const err = await page.textContent('[data-chl-error]');
    check(/Rapier could not start/.test(err) && await page.isVisible('[data-chl-error-explore]'), 'gripper: an engine that cannot start is reported with a route back', err.slice(0, 160));
    await ctx.close();
  }
  {
    const { page, ctx, problems } = await open(`${PATH}#challenge`, { reducedMotion: 'reduce' });
    await ready(page); await labReady(page); await predict(page, 'about-0');
    await page.click('[data-chl-run="firm"]'); await page.waitForFunction(() => document.getElementById('challenge').challengeState().trials.firm);
    check(problems.length === 0, 'gripper: reduced motion keeps the flow', problems);
    await ctx.close();
  }
  {
    const { page, ctx } = await open(`${PATH}#challenge`, { js: false });
    const text = await page.textContent('#challenge');
    check(text.includes('how far does the cube rise on a slippery surface?') && text.includes('Do it by hand') && text.includes('Evidence limits') && /≈0 mm, slight settling/.test(text) && /Not held/.test(text), 'gripper: without JavaScript the question, steps, limits and reference table are readable');
    await page.screenshot({ path: join(shots, 'gripper-nojs-1280.png') });
    await ctx.close();
  }
}

// ---------------------------------------------------------------- Challenge 3: dispatch (palletizing flow)
async function dispatch() {
  const PATH = '/simulators/labs/palletizing-flow/';
  const labReady = (page) => page.waitForFunction(() => document.querySelector('[data-palletizing-lab]')?.simulatorController?.getRecord?.(), null, { timeout: 30000 });
  const amr = (page, v) => page.evaluate((value) => { const p = document.querySelector('[data-chl-amr]'); p.value = String(value); p.dispatchEvent(new Event('input')); }, v);
  const note = (page, kind) => page.waitForFunction((k) => document.getElementById('challenge').challengeState().note?.kind === k, kind, { timeout: 10000 });
  {
    const { page, ctx, problems } = await open(PATH);
    await ready(page); await labReady(page);
    check(await panel(page) === 'task', 'dispatch: without #challenge the Task tab opens first', await panel(page));
    check(await page.evaluate(() => document.activeElement === document.body && scrollY === 0), 'dispatch: no focus or scroll change without the fragment');
    const rec = await page.evaluate(() => document.querySelector('[data-palletizing-lab]').simulatorController.getRecord().scenario.delivered);
    check(rec === 2 && problems.length === 0, 'dispatch: the lab still opens on its Baseline without the fragment', [rec, problems]);
    await ctx.close();
  }
  for (const [w, h] of [[1280, 800], [1440, 900], [390, 844]]) {
    const { page, ctx, problems } = await open(`${PATH}#challenge`, { width: w, height: h });
    await ready(page); await labReady(page); await page.waitForTimeout(300);
    check(await panel(page) === 'challenge' && await page.evaluate(() => document.activeElement?.id) === 'challenge-title', `dispatch@${w}: #challenge opens the tab and focuses the question`);
    await layout(page, `dispatch@${w}`);
    await page.screenshot({ path: join(shots, `dispatch-predict-${w}.png`) });
    if (w !== 1280) { check(problems.length === 0, `dispatch@${w}: no page errors`, problems); await ctx.close(); continue; }
    check(await page.evaluate(() => [...document.querySelectorAll('[data-chl-stage="predict"] details summary')].map((x) => x.textContent).join('|')) === 'What are an AMR and blocked time?' && /autonomous mobile robot/.test(await page.textContent('[data-chl-stage="predict"] details')), 'dispatch: AMR and blocked time are defined before the prediction');
    await page.click('[data-preset="move"]', { force: true }).catch(() => {});
    await predict(page, 'stack');
    let st = await flow(page);
    check(!st.runs.move && st.flow.stage === 'test', 'dispatch: lab use before the prediction is not counted');
    for (const id of ['baseline', 'stack', 'move']) { await page.click(`[data-chl-run="${id}"]`); await page.waitForFunction((k) => document.getElementById('challenge').challengeState().runs[k], id); }
    st = await flow(page);
    const t = (k) => [st.runs[k].full, st.runs[k].delivered, st.runs[k].blockedS];
    check(JSON.stringify([t('baseline'), t('stack'), t('move')]) === '[[3,2,36],[4,2,72],[5,4,0]]', 'dispatch: the three options give 3/2/36, 4/2/72 and 5/4/0', [t('baseline'), t('stack'), t('move')]);
    check(!st.solution && await page.isDisabled('[data-chl-to-explain]'), 'dispatch: running the Move preset is a comparison, not the task');
    // Stepping to a blocked interval.
    await page.click('[data-chl-blocked-at="stack"]');
    await page.waitForFunction(() => /^24 \/ 120 s · Full pallet waiting/.test(document.getElementById('scene-stage').textContent));
    check(true, 'dispatch: "first blocked second" steps the lab to 24 s with a full pallet waiting');
    // Playback speed never changes the record.
    const before = await page.evaluate(() => { const c = document.querySelector('[data-palletizing-lab]').simulatorController; const r = c.getRecord().scenario; return [r.full, r.delivered, r.waiting]; });
    await page.evaluate(() => { const c = document.querySelector('[data-palletizing-lab]').simulatorController; c.setSpeed(2); c.play(); });
    await page.waitForTimeout(1500);
    const during = await page.evaluate(() => { const c = document.querySelector('[data-palletizing-lab]').simulatorController; const r = c.getRecord(); c.pause(); return [r.scenario.full, r.scenario.delivered, r.scenario.waiting, r.atSeconds]; });
    check(JSON.stringify(before) === JSON.stringify(during.slice(0, 3)) && during[3] > 24, 'dispatch: playback at 2× moves the view, not the 120 s record', [before, during]);
    await page.evaluate(() => document.querySelector('[data-palletizing-lab]').simulatorController.setSpeed(1));
    // The task.
    await page.evaluate(() => { const s = document.getElementById('stack'); s.value = '4'; s.dispatchEvent(new Event('input')); });
    await note(page, 'changed');
    check(await page.isVisible('[data-chl-stack-note]') && !(await flow(page)).solution, 'dispatch: a changed stacking time does not answer the task');
    await page.click('[data-chl-back]'); await page.waitForFunction(() => document.getElementById('stack').value === '6');
    await amr(page, 30); await note(page, 'attempt');
    const fo = await page.textContent('[data-chl-task-feedback]');
    check(/4 pallets were filled but only 3 reached dispatch/.test(fo) && /Full pallets are not deliveries/.test(fo) && await page.isVisible('[data-chl-hint]'), 'dispatch: 30 s fills 4 pallets but delivers 3: rejected, with the hint', fo.slice(0, 160));
    await amr(page, 25); await page.waitForFunction(() => /waited 3 s/.test(document.querySelector('[data-chl-task-feedback]').textContent));
    check((await flow(page)).attempts === 2 && !(await flow(page)).solution, 'dispatch: 25 s delivers 4 but blocks 3 s: rejected');
    await amr(page, 20); await note(page, 'solved');
    check((await flow(page)).solution.amrCycleS === 20, 'dispatch: a 20 s AMR cycle meets the target');
    await amr(page, 12); await page.waitForFunction(() => document.getElementById('challenge').challengeState().solution?.amrCycleS === 12);
    check((await flow(page)).solution.delivered >= 4, 'dispatch: an alternate cycle (12 s) also passes');
    await amr(page, 40); await note(page, 'attempt');
    check((await flow(page)).solution.amrCycleS === 12 && /earlier valid solution is kept/.test(await page.textContent('[data-chl-task-feedback]')), 'dispatch: a later failing setting keeps the earlier valid solution');
    await amr(page, 12); await note(page, 'solved');
    await page.click('[data-chl-to-explain]');
    const rev = await page.textContent('[data-chl-reveal]');
    check(/did not match/.test(rev) && /blocked time rose from 36 s to 72 s/.test(rev), 'dispatch: wrong prediction revealed with the blocked-time rise', rev.slice(0, 200));
    check(/not noise/.test(await answer(page, 'more-full')) && !(await flow(page)).flow.completed, 'dispatch: "more full pallets" is not accepted');
    const ok = await answer(page, 'waits-for-amr');
    check(/Correct/.test(ok) && /\+36 s/.test(ok) && (await flow(page)).flow.completed, 'dispatch: "waits for the AMR" completes, citing +36 s', ok.slice(0, 200));
    await page.click('[data-chl-to-takeaway]');
    await page.screenshot({ path: join(shots, 'dispatch-takeaway-1280.png') });
    const brief = await download(page, '[data-chl-brief]');
    for (const needle of ['Lab: https://whyhumanoid.com/simulators/labs/palletizing-flow/#challenge', 'Illustrative process model with invented timings', 'Target (editable assumption, not a recommendation): at least 4 pallets', 'Only pallets that arrive at dispatch within 120 seconds count', 'Baseline: 3 full pallets, 2 pallets at dispatch out of 3 filled, 36 s blocked out of 120 s (first blocked at 48 s)', 'Stack faster: 4 full pallets, 2 pallets at dispatch out of 4 filled, 72 s blocked', 'Move pallets faster: 5 full pallets, 4 pallets at dispatch out of 5 filled, 0 s blocked', 'Your AMR cycle: stacking 6 s per box, AMR cycle 12 s', 'Next physical test', 'field sheet']) check(brief.text.includes(needle), `dispatch: brief has "${needle}"`);
    check(!/undefined|NaN|\{[a-z]+\}|LOXXESS performance|ROI of/.test(brief.text), 'dispatch: brief has no placeholders or performance claims');
    writeFileSync(join(shots, brief.name), brief.text);
    const sc = parseCsv((await download(page, '[data-chl-download="csv"]')).text);
    check(sc.length === 5 && sc.slice(1).map((r) => r.slice(5, 8).join('/')).join(' ') === '3/2/36 4/2/72 5/4/0 5/4/0' && sc[4][0] === 'your_amr_cycle' && sc[4][2] === '12', 'dispatch: scenarios CSV equals the screen', sc.map((r) => r.join()).join(' | '));
    const field = await download(page, '[data-chl-download="field"]');
    check(/^pallet_no,first_box_time,pallet_full_time,amr_pickup_time,dispatch_arrival_time,full_pallet_wait_s/.test(field.text) && parseCsv(field.text).length === 13, 'dispatch: the field sheet has one blank row per pallet');
    writeFileSync(join(shots, field.name), field.text);
    const amrBefore = await page.evaluate(() => document.getElementById('move').value);
    await page.click('[data-chl-again]');
    st = await flow(page);
    check(st.flow.stage === 'predict' && !st.solution && !st.runs.baseline && await page.evaluate(() => document.getElementById('move').value) === amrBefore, 'dispatch: Try again resets the exercise only, not the lab');
    check(problems.length === 0, 'dispatch@1280: no page errors', problems);
    await ctx.close();
  }
  {
    const { page, ctx, problems } = await open(`${PATH}#challenge`, { reducedMotion: 'reduce' });
    await ready(page); await labReady(page); await predict(page, 'move');
    for (const id of ['baseline', 'stack', 'move']) { await page.click(`[data-chl-run="${id}"]`); await page.waitForFunction((k) => document.getElementById('challenge').challengeState().runs[k], id); }
    check(await page.textContent('#replay') === 'Step 10 seconds' && problems.length === 0, 'dispatch: reduced motion keeps the flow and the lab steps instead of animating', problems);
    await ctx.close();
  }
  {
    const { page, ctx } = await open(`${PATH}#challenge`, { js: false });
    const text = await page.textContent('#challenge');
    check(text.includes('Which gets more pallets to dispatch in 120 seconds?') && text.includes('Do it by hand') && text.includes('Evidence limits') && /Stack faster\s*3 s\s*42 s\s*4\s*2\s*72 s/.test(text), 'dispatch: without JavaScript the question, steps, limits and reference table are readable');
    await page.screenshot({ path: join(shots, 'dispatch-nojs-1280.png') });
    await ctx.close();
  }
}

// ---------------------------------------------------------------- Landing
async function landing() {
  for (const w of [1280, 390]) {
    const { page, ctx, problems } = await open('/simulators/', { width: w, height: 900, route: (p) => p.route(/\.(glb|wasm|onnx|mjb|stl|obj)(\?|$)/, (r) => r.abort()) });
    const requested = [];
    page.on('request', (r) => requested.push(r.url()));
    await page.click('nav.simulator-jumps a[href="#challenges"]');
    check(await page.evaluate(() => (() => { const t = document.getElementById('challenges').getBoundingClientRect().top; return t >= -2 && t < 280; })()), `landing@${w}: the Challenges link reaches the list`);
    const links = await page.$$eval('#challenges li a', (a) => a.map((x) => x.getAttribute('href')));
    check(links.length === CHALLENGES.length && links.every((h) => h.endsWith('/#challenge')), `landing@${w}: each challenge links to its lab with #challenge`, links);
    check(!requested.some((u) => /challenges\/|batches|preset-x-offsets/.test(u)), `landing@${w}: no challenge code, model or recording is fetched`, requested.filter((u) => /challenges/.test(u)));
    await page.screenshot({ path: join(shots, `landing-challenges-${w}.png`) });
    check(problems.filter((p) => !/\.(glb|wasm|onnx|mjb|stl|obj)/.test(p)).length === 0, `landing@${w}: no page errors`, problems);
    await ctx.close();
  }
}

try {
  await landing();
  if (only.includes('delivery') && CHALLENGES.some((c) => c.id === 'delivery')) await delivery();
  if (only.includes('gripper') && CHALLENGES.some((c) => c.id === 'gripper')) await gripper();
  if (only.includes('dispatch') && CHALLENGES.some((c) => c.id === 'dispatch')) await dispatch();
} finally {
  await browser.close();
  server?.close();
}
console.log(`${passed}/${passed + failures.length} challenge checks passed; evidence in ${shots}`);
if (failures.length) { console.log(failures.map((f) => `- ${f}`).join('\n')); process.exitCode = 1; }
