// Real-browser checks for the Simulators ecosystem views: the chooser, the layer comparison, the pathways, the recipes and
// the recorded manipulation lab, under the published CSP, at phone, tablet and desktop widths, by keyboard and without JavaScript.
// node tools/verify-simulators-ecosystem.mjs [--base <url>] [--executable <chromium>]
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { readFileSync, createReadStream, existsSync, statSync } from 'node:fs';
import { join, resolve, extname } from 'node:path';
import { fileURLToPath } from 'node:url';

const repo = fileURLToPath(new URL('../', import.meta.url)).replace(/\/$/, '');
const arg = (name) => (process.argv.includes(name) ? process.argv[process.argv.indexOf(name) + 1] : null);
const { chromium } = createRequire(join(repo, 'tools/package.json'))('playwright');
const policy = JSON.parse(readFileSync(join(repo, 'ops/security/csp-policy.json'))).simulators.policy;
const atlas = JSON.parse(readFileSync(join(repo, 'data/simulators/atlas.json')));
const mime = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.wasm': 'application/wasm', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png', '.woff2': 'font/woff2' };
const server = createServer((req, res) => {
  let p = resolve(repo, '.' + decodeURIComponent(new URL(req.url, 'http://local.invalid').pathname));
  if (!p.startsWith(repo + '/') || !existsSync(p)) { res.writeHead(404).end(); return; }
  if (statSync(p).isDirectory()) p = join(p, 'index.html');
  res.writeHead(200, { 'content-type': mime[extname(p)] || 'application/octet-stream', 'content-security-policy': policy });
  createReadStream(p).pipe(res);
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const base = arg('--base') ?? `http://127.0.0.1:${server.address().port}`;
const browser = await chromium.launch(arg('--executable') ? { executablePath: arg('--executable') } : {});
const checks = [];
const check = (ok, label, detail) => { checks.push({ ok: !!ok, label }); console.log(ok ? 'PASS' : 'FAIL', label, detail === undefined ? '' : JSON.stringify(detail)); };
const errorsOf = (page) => { const errors = []; page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (m.type() === 'error' && !/cloudflareinsights|Failed to load resource/.test(m.text())) errors.push(m.text()); }); return errors; };
const noOverflow = (page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);

try {
  for (const [width, height] of [[320, 640], [390, 844], [768, 1024], [1280, 720], [1366, 768], [1440, 900]]) {
    const page = await browser.newPage({ viewport: { width, height } });
    const errors = errorsOf(page);
    await page.goto(`${base}/simulators/?setup_goal=manipulation&setup_robot=arm&setup_device=laptop&setup_os=linux#find-your-setup`);
    await page.waitForFunction(() => document.querySelector('[data-chooser-summary]')?.textContent.trim().length > 0);
    const groups = await page.evaluate(() => Object.fromEntries([...document.querySelectorAll('[data-chooser-group]')].map((g) => [g.dataset.chooserGroup, g.querySelectorAll('li').length])));
    check(groups.now > 0 && groups.install > 0, `${width}px: chooser answers an arm manipulation question from the URL`, groups);
    const manip = await page.locator('[data-chooser-group="now"] a[href^="/simulators/labs/manipulation-runs/"]').count();
    check(manip > 0, `${width}px: the recorded manipulation lab is offered for arm manipulation on a laptop`);
    const g1 = await page.evaluate(() => { const r = document.querySelector('[data-sim-workbench=g1]')?.getBoundingClientRect(); const a = document.querySelector('#robot-labs')?.getBoundingClientRect(); return r && a && r.top < a.top; });
    check(g1, `${width}px: G1 stays before Asimov`);
    check(await noOverflow(page), `${width}px: landing has no horizontal overflow`);
    for (const path of ['/simulators/compare/', '/simulators/pathways/', `/simulators/pathways/${atlas.ecosystem.workflows[0].id}/`, '/simulators/recipes/', '/simulators/labs/manipulation-runs/']) {
      await page.goto(base + path);
      check(await noOverflow(page), `${width}px: ${path} has no horizontal overflow`);
    }
    check(errors.length === 0, `${width}px: no script or CSP errors`, errors.slice(0, 3));
    await page.close();
  }

  // Phone: browser labs first; anything that needs a computer is explained, not hidden.
  {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    await page.goto(`${base}/simulators/?setup_goal=learned-prediction&setup_robot=any&setup_device=phone&setup_os=linux#find-your-setup`);
    await page.waitForFunction(() => document.querySelector('[data-chooser-summary]')?.textContent.trim().length > 0);
    const blocked = await page.locator('[data-chooser-group="blocked"] li').allTextContents();
    check(blocked.length > 0 && blocked.every((t) => /needs|not documented/.test(t)), 'phone: blocked routes name the unmet requirement', blocked.length);
    await page.close();
  }

  // Keyboard: the chooser form and the layer comparison work without a pointer.
  {
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    const errors = errorsOf(page);
    await page.goto(`${base}/simulators/#find-your-setup`);
    await page.locator('[data-chooser] [name="goal"]').focus();
    await page.keyboard.press('ArrowDown');
    await page.waitForTimeout(200);
    check(new URL(page.url()).searchParams.has('setup_goal'), 'keyboard: changing the goal updates the shareable URL');
    await page.goto(`${base}/simulators/compare/`);
    const pairs = [['sim_isaac_lab', 'sim_isaac_sim', /Complementary layers/], ['sim_robosuite', 'sim_maniskill', /Candidate alternatives/], ['sim_robocasa', 'sim_robosuite', /Complementary layers/], ['sim_mujoco_menagerie', 'sim_gym_pybullet_drones', /Different jobs|Different roles/]];
    for (const [a, b, expected] of pairs) {
      await page.locator('[data-layers] [name="a"]').selectOption(a);
      await page.locator('[data-layers] [name="b"]').focus();
      await page.locator('[data-layers] [name="b"]').selectOption(b);
      const verdict = await page.locator('[data-layers-verdict]').textContent();
      check(expected.test(verdict), `compare: ${a} and ${b}`, verdict.slice(0, 120));
      check(!/\b(better|winner|best|score)\b/i.test(verdict), `compare: ${a} and ${b} names no winner`);
    }
    check(errors.length === 0, 'compare and chooser: no script or CSP errors', errors.slice(0, 3));
    await page.close();
  }

  // Recorded manipulation lab: each framework replays its own recording and says so.
  {
    const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
    const errors = errorsOf(page);
    for (const producer of ['robosuite', 'maniskill']) {
      await page.goto(`${base}/simulators/labs/manipulation-runs/?producer=${producer}&seed=2`);
      await page.waitForFunction(() => !document.querySelector('#play').disabled);
      const status = await page.locator('#status').textContent();
      check(/Recorded output/.test(status) && /held|still passes/.test(status), `${producer}: seed 2 nominal is labelled recorded and held to the end`, status);
      check((await page.locator('#runs tr').count()) === 6, `${producer}: six recorded runs listed`);
      await page.locator('#time').focus();
      await page.keyboard.press('End');
      const record = await page.evaluate(() => document.querySelector('#scene')?.simulatorController?.getRecord?.());
      check(record?.mode === 'Recorded engine output; no fresh physics' && record.run.successAtEnd === true, `${producer}: controller record states recorded output`, record?.mode);
      await page.goto(`${base}/simulators/labs/manipulation-runs/?producer=${producer}&seed=1&grasp=high`);
      await page.waitForFunction(() => !document.querySelector('#play').disabled);
      check(/never passes/.test(await page.locator('#status').textContent()), `${producer}: the high grasp is shown as a failure`);
    }
    check(errors.length === 0, 'manipulation lab: no script or CSP errors', errors.slice(0, 3));
    await page.close();
  }

  // SIM-R05: route notes, version-scoped platform caveats and tested-versus-documented support reach the chooser.
  {
    const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
    await page.goto(`${base}/simulators/?setup_goal=manipulation&setup_robot=arm&setup_device=laptop&setup_os=macos#find-your-setup`);
    const reasons = await page.locator('[data-chooser-results] .eco-option', { hasText: 'ManiSkill: official setup' }).first().locator('[data-chooser-reasons]').textContent();
    check(/documented by the project; not tested here/.test(reasons) && /macOS: .*ManiSkill documentation/.test(reasons), 'R05: ManiSkill on macOS shows its documented status and the versioned caveat', reasons);
    await page.goto(`${base}/simulators/?setup_goal=aerial&setup_robot=any&setup_device=laptop&setup_os=linux#find-your-setup`);
    const drones = await page.locator('[data-chooser-results] [data-chooser-reasons]').allTextContents();
    check(drones.some((t) => /tested here on Linux/.test(t)), 'R05: a tested recipe says which system it was tested on', drones.slice(0, 2));
    const statics = await page.locator('[data-chooser-all] .eco-caveat a[href^="https://"]').count();
    check(statics >= 1, 'R05: caveats carry their source link without JavaScript too', statics);
    await page.close();
  }

  // SIM-R02: a failed switch empties the old state, an initial failure offers recovery, stale responses are ignored.
  {
    const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
    const lab = `${base}/simulators/labs/manipulation-runs/`;
    const state = () => page.evaluate(() => ({
      status: document.querySelector('#status').textContent, retry: !document.querySelector('#retry').hidden,
      disabled: ['seed', 'grasp', 'play', 'time'].every((id) => document.querySelector(`#${id}`).disabled),
      record: document.querySelector('#scene')?.simulatorController?.getRecord?.() ?? null,
      provenance: document.querySelector('#provenance').textContent, rows: document.querySelectorAll('#runs tr').length,
      seeds: document.querySelector('#seed').options.length,
    }));
    // SIM-R09: the shared workbench Export. Its handler is also forced, to prove the guard and not only the disabled state.
    const exportOutcome = async () => {
      await page.waitForTimeout(450);
      const button = page.locator('[data-swb-action="export"]');
      const disabled = await button.isDisabled();
      const download = page.waitForEvent('download', { timeout: 1500 }).catch(() => null);
      await button.evaluate((b) => { b.disabled = false; b.click(); });
      const file = await download;
      const json = file ? JSON.parse(readFileSync(await file.path(), 'utf8')) : undefined;
      return { disabled, downloaded: Boolean(file), json };
    };
    const validExport = (o, producer) => !o.disabled && o.downloaded && o.json?.selectedProducer === producer && o.json.mode === 'Recorded engine output; no fresh physics' && Array.isArray(o.json.frames) && o.json.frames.length > 0;
    await page.route('**/maniskill/pickcube-runs.json', (route) => route.abort());
    await page.goto(`${lab}?producer=robosuite&seed=1`);
    await page.waitForFunction(() => !document.querySelector('#play').disabled);
    let o = await exportOutcome();
    check(validExport(o, 'robosuite'), 'R09: on load, Export downloads a valid robosuite record', { disabled: o.disabled, downloaded: o.downloaded });
    await page.locator('#producer').selectOption('maniskill');
    await page.waitForFunction(() => /unavailable/.test(document.querySelector('#status').textContent));
    let s = await state();
    check(s.disabled && s.record === null && !s.provenance && s.rows === 0 && s.seeds === 0 && s.retry, 'R02: a failed switch empties data, state and controls and offers a retry', s);
    await page.locator('#seed').dispatchEvent('change');
    s = await state();
    check(s.record === null && /unavailable/.test(s.status), 'R02: nothing from the previous framework comes back after the failure', s.status);
    o = await exportOutcome();
    check(o.disabled && !o.downloaded && !(await page.locator('#download').getAttribute('href')), 'R09: after a failed switch, Export is disabled, its handler writes no file and the link has no stale address', o);
    await page.goto(`${lab}?producer=maniskill&seed=2`);
    await page.waitForFunction(() => /unavailable/.test(document.querySelector('#status').textContent));
    s = await state();
    check(s.disabled && s.record === null && s.retry, 'R02: an initial failure leaves the lab empty and recoverable', s);
    o = await exportOutcome();
    check(o.disabled && !o.downloaded, 'R09: after an initial failure, Export is disabled and writes no file', o);
    await page.unroute('**/maniskill/pickcube-runs.json');
    await page.locator('#retry').click();
    await page.waitForFunction(() => !document.querySelector('#play').disabled);
    s = await state();
    check(/ManiSkill/.test(s.provenance) && /SAPIEN/.test(s.provenance) && s.record?.selectedProducer === 'maniskill' && s.record.run.seed === 2 && !s.retry, 'R02: Try again recovers the requested framework and seed', s.provenance);
    o = await exportOutcome();
    check(validExport(o, 'maniskill') && o.json.run.seed === 2, 'R09: after recovery, Export downloads the valid ManiSkill record', { disabled: o.disabled, downloaded: o.downloaded });
    // Slow robosuite, then switch quickly back to ManiSkill: the late response must not overwrite the current choice.
    await page.goto(`${lab}?producer=maniskill`);
    await page.waitForFunction(() => !document.querySelector('#play').disabled);
    let release;
    const held = new Promise((r) => { release = r; });
    await page.route('**/robosuite/lift-runs.json', async (route) => { await held; await route.continue(); });
    await page.locator('#producer').selectOption('robosuite');
    await page.locator('#producer').selectOption('maniskill');
    await page.waitForFunction(() => !document.querySelector('#play').disabled);
    release();
    await page.waitForTimeout(500);
    s = await state();
    check(s.record?.selectedProducer === 'maniskill' && /ManiSkill/.test(s.provenance), 'R02: a late response from an earlier choice is ignored', s.provenance);
    o = await exportOutcome();
    check(validExport(o, 'maniskill'), 'R09: after a late response, Export still downloads the current ManiSkill record', { disabled: o.disabled, downloaded: o.downloaded });
    await page.unroute('**/robosuite/lift-runs.json');
    await page.locator('#seed').selectOption('3');
    await page.locator('#grasp').selectOption('0.05');
    const url = new URL(page.url());
    check(url.searchParams.get('producer') === 'maniskill' && url.searchParams.get('seed') === '3' && url.searchParams.get('grasp') === 'high', 'R02: framework, seed and grasp are kept in the shareable URL', url.search);
    await page.close();
  }

  // SIM-R07: every dedicated lab ends with its pathway and the next step, derived from the shared records.
  {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    for (const name of ['uaibot', 'bambot', 'reachy', 'rwm-lite', 'native', 'asimov-1', 'humanoid-workcell', 'palletizing-flow', 'manipulation-runs']) {
      await page.goto(`${base}/simulators/labs/${name}/`, { waitUntil: 'domcontentloaded' });
      const box = page.locator('[data-eco-continue]');
      const links = await box.locator('a[href]').evaluateAll((as) => as.map((a) => a.getAttribute('href')));
      check((await box.count()) === 1 && links.some((h) => h.startsWith('/simulators/pathways/')) && links.length >= 3, `R07: ${name} offers its continuation`, links.slice(0, 4));
    }
    const uai = await page.goto(`${base}/simulators/labs/uaibot/`).then(() => page.locator('[data-eco-continue]').textContent());
    check(/BamBot/.test(uai) && /motion/i.test(uai) && /education|contact/i.test(uai), 'R07: UAIbot leads to BamBot, from geometry to motion, within its pathway', uai.slice(0, 160));
    await page.goto(`${base}/simulators/`, { waitUntil: 'domcontentloaded' });
    for (const id of ['workcell-planning', 'robot-labs', 'humanoid', 'experiment', 'newton']) check((await page.locator(`#${id} [data-eco-continue]`).count()) === 1, `R07: the ${id} section on Simulators offers its continuation`);
    await page.close();
  }

  // Without JavaScript every experience, pathway and recipe stays readable.
  {
    const context = await browser.newContext({ javaScriptEnabled: false });
    const page = await context.newPage();
    await page.goto(`${base}/simulators/`);
    check((await page.locator('[data-chooser-all] [data-chooser-item]').count()) === atlas.ecosystem.experiences.length && await page.locator('[data-chooser-all]').isVisible(), 'no JavaScript: the chooser lists every experience');
    await page.goto(`${base}/simulators/recipes/`);
    check((await page.locator('.eco-recipe').count()) === atlas.ecosystem.recipes.length, 'no JavaScript: every recipe is on the page');
    await page.goto(`${base}/simulators/pathways/`);
    check((await page.locator(`main a[href^="/simulators/pathways/"]`).count()) >= atlas.ecosystem.workflows.length, 'no JavaScript: every pathway is linked');
    await context.close();
  }
} finally {
  await browser.close();
  server.close();
}
const failed = checks.filter((c) => !c.ok);
console.log(JSON.stringify({ passed: failed.length === 0, checks: checks.length, failed: failed.map((c) => c.label) }, null, 2));
process.exit(failed.length ? 1 : 0);
