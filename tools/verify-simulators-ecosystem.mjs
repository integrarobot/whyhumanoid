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
    const pairs = [['sim_isaac_lab', 'sim_isaac_sim', /Complementary layers/], ['sim_robosuite', 'sim_maniskill', /alternatives|Different roles/], ['sim_mujoco_menagerie', 'sim_gym_pybullet_drones', /Different jobs|Different roles/]];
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
