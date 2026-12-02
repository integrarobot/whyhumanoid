// Real-browser check of the Robot model explorer on /simulators/ (1 Dec 2026), locally or in production.
//   node tools/verify-robot-model-explorer.mjs                         serves this checkout on 127.0.0.1
//   node tools/verify-robot-model-explorer.mjs --base https://whyhumanoid.com
//   add --live to also drive CodePawl's real hosted viewer (needs Hugging Face and its CDNs), --shots <dir> for screenshots
// First-party checks run against a stub of the viewer host (routed in the browser), so they need no network. The
// explorer is shown directly (Javier, 1 Dec 2026): the iframe loads without a click as the block nears the viewport,
// with Unitree H2 by default (Javier, 1 Dec 2026) and the exact model for an allowlisted ?model= id. Covered: no initial gate, no
// page jump or focus move, the deadline starting only when loading starts (a visitor who stays at the top past it and
// then scrolls still gets the viewer), model changes, Hide and Show, failures (abort, HTTP 503, no answer) with the
// unavailable state and Try again, a late probe that never revives a removed frame, no-JS reading, robot page entry
// points, no horizontal overflow at four widths and the existing MuJoCo experiments. The live part checks the real
// viewer inside the iframe: rendered geometry (non-blank canvas pixels), orbit and zoom, a joint slider and Reset Rest,
// play and pause, the 24-slider panel reachable by scrolling inside the frame, and the frame's own layout width.
// Viewport emulation in headless desktop Chromium (SwiftShader) does not show phone GPU performance.
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { readFileSync, existsSync, statSync, mkdirSync } from 'node:fs';
import { extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const arg = (n) => (process.argv.includes(n) ? process.argv[process.argv.indexOf(n) + 1] : null);
const root = fileURLToPath(new URL('../', import.meta.url));
const live = process.argv.includes('--live');
const shots = arg('--shots');
if (shots) mkdirSync(shots, { recursive: true });
const data = JSON.parse(readFileSync(new URL('robot-model-explorer.json', import.meta.url), 'utf8'));
const VIEWER = data.viewer.url;
const VIEWER_HOST = new URL(VIEWER).host;
let base = arg('--base');
let server = null;
if (!base) {
  const types = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.mjs': 'text/javascript', '.svg': 'image/svg+xml', '.json': 'application/json', '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2', '.wasm': 'application/wasm', '.xml': 'application/xml' };
  server = createServer((req, res) => {
    let p = join(root, decodeURIComponent(new URL(req.url, 'http://x').pathname));
    if (existsSync(p) && statSync(p).isDirectory()) p = join(p, 'index.html');
    if (!existsSync(p)) { res.writeHead(404); res.end('not found'); return; }
    res.writeHead(200, { 'content-type': types[extname(p)] ?? 'application/octet-stream' });
    res.end(readFileSync(p));
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${server.address().port}`;
}
base = base.replace(/\/$/, '');
const results = [];
const notes = [];
const check = (ok, label) => { results.push([ok, label]); if (!ok) console.log(`FAIL ${label}`); };
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'], ...(process.env.HTTPS_PROXY ? { proxy: { server: process.env.HTTPS_PROXY, bypass: '127.0.0.1,localhost' } } : {}) });
const WIDTHS = [[320, 780], [390, 844], [768, 1024], [1440, 1000]];
const SEL = { hide: '[data-rme-hide]', show: '[data-rme-show]', retry: '[data-rme-retry]', select: '[data-rme-select]', msg: '[data-rme-msg]', stage: '[data-rme-stage]', frame: '[data-rme-frame] iframe' };
const STUB = '<!doctype html><title>Stub viewer</title><body style="margin:0;background:#000;color:#fff">Stub viewer <span id="h"></span><script>document.getElementById("h").textContent=location.hash</script>';
const overflow = (p) => p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
const state = (p) => p.locator('[data-rme]').getAttribute('data-rme-state');
const newContext = (width, height, extra = {}) => browser.newContext({ viewport: { width, height }, deviceScaleFactor: shots ? 2 : 1, hasTouch: width < 768, ...extra });
// Every request to the viewer host is counted; mode 'stub' | 'abort' | 'fail' | 'hang' | 'live'.
async function watch(ctx, mode) {
  const seen = [];
  await ctx.route((url) => url.host === VIEWER_HOST, async (route) => {
    seen.push(route.request().url());
    if (mode === 'live') return route.continue();
    if (mode === 'abort') return route.abort('connectionrefused');
    if (mode === 'fail') return route.fulfill({ status: 503, headers: { 'access-control-allow-origin': '*', 'content-type': 'text/plain' }, body: 'unavailable' });
    if (mode === 'hang') return new Promise(() => {});
    // The document loads at once, the reachability probe answers 200 only after the 20 s timeout.
    if (mode === 'lateprobe' && route.request().resourceType() === 'fetch') {
      await new Promise((r) => setTimeout(r, 23000));
      return route.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*', 'content-type': 'text/html' }, body: STUB }).catch(() => {});
    }
    return route.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*', 'content-type': 'text/html; charset=utf-8' }, body: STUB });
  });
  return seen;
}

const opened = (p, t = 15000) => p.waitForFunction(() => document.querySelector('[data-rme]').dataset.rmeState === 'opened', null, { timeout: t }).catch(() => {});
const frameSrc = (p) => p.locator(SEL.frame).getAttribute('src');

// 1. Each width, stub viewer: shown directly, default H2 and exact deep links, model change, Browse all, Hide and Show,
// no page jump or focus move, no overflow (also with the credits table open).
for (const [width, height] of WIDTHS) {
  const ctx = await newContext(width, height);
  const seen = await watch(ctx, 'stub');
  const p = await ctx.newPage();
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  // Default entry at the top of the page: nothing moves, the viewer starts when the visitor reaches the block.
  const res = await p.goto(`${base}/simulators/`, { waitUntil: 'load' });
  check(res.status() === 200, `${width}: 200`);
  await p.waitForTimeout(800);
  check(await p.evaluate(() => window.scrollY) === 0, `${width}: the page does not jump to the explorer`);
  check(await p.evaluate(() => document.activeElement === document.body), `${width}: no focus moved on load`);
  check(await p.locator('[data-rme-open]').count() === 0, `${width}: no Open 3D explorer gate`);
  check(await p.locator(SEL.stage).isVisible(), `${width}: the explorer stage is expanded`);
  check(await p.locator(SEL.hide).isVisible() && await p.locator(SEL.show).isHidden(), `${width}: Hide shown, Show not needed on entry`);
  await p.locator('#robot-explorer').scrollIntoViewIfNeeded();
  await opened(p);
  check(await state(p) === 'opened', `${width}: viewer loads with no click when the block is reached`);
  check(await frameSrc(p) === `${VIEWER}#unitree_h2`, `${width}: default is Unitree H2 (#unitree_h2)`);
  check(await p.locator(SEL.select).inputValue() === 'unitree_h2', `${width}: selector shows Unitree H2 on entry`);
  check(await p.frameLocator(SEL.frame).locator('#h').textContent().catch(() => null) === '#unitree_h2', `${width}: the viewer document sees #unitree_h2`);
  check(await p.locator('[data-rme-full]').first().getAttribute('href') === `${VIEWER}#unitree_h2`, `${width}: new-tab link opens H2 on entry`);
  check(await p.locator('[data-rme-hint]').isHidden(), `${width}: no hint on plain entry`);
  check(/Robot model explorer: Unitree H2/.test(await p.locator(SEL.frame).getAttribute('title') ?? ''), `${width}: meaningful iframe title`);
  check(await p.locator(SEL.frame).getAttribute('sandbox') === 'allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox allow-downloads', `${width}: sandbox attribute`);
  const fb = await p.locator(SEL.frame).boundingBox();
  check(fb && fb.height >= Math.min(width < 768 ? 0.69 * height : 640, 900) - 1, `${width}: frame is tall enough (${fb && Math.round(fb.height)}px)`);
  check(fb && fb.x >= 0 && fb.x + fb.width <= width + 0.5, `${width}: iframe fits the viewport`);
  check(/Explorer page opened for Unitree H2\. If no model appears, open it on Hugging Face\./.test(await p.locator(SEL.msg).textContent()), `${width}: honest opened message`);
  check(await p.locator(`a[href="${data.viewer.space}"]`).first().isVisible(), `${width}: Open on Hugging Face link visible`);
  check(await overflow(p) <= 0, `${width}: no page horizontal overflow with the explorer shown`);
  await p.locator('.rme-list summary').click();
  check(await p.evaluate(() => document.documentElement.scrollWidth === innerWidth), `${width}: credits table expanded without page overflow`);
  // Selecting a model updates the visible viewer.
  await p.locator(SEL.select).selectOption('unitree_r1');
  await p.waitForFunction(() => document.querySelector('[data-rme-frame] iframe')?.src.endsWith('#unitree_r1'), null, { timeout: 5000 }).catch(() => {});
  await opened(p);
  check(await frameSrc(p) === `${VIEWER}#unitree_r1`, `${width}: selection updates the frame to #unitree_r1`);
  check(await p.frameLocator(SEL.frame).locator('#h').textContent().catch(() => null) === '#unitree_r1', `${width}: the viewer document sees #unitree_r1`);
  check(await p.locator('[data-rme-full]').first().getAttribute('href') === `${VIEWER}#unitree_r1`, `${width}: new-tab link follows the selection`);
  // Browse all still opens the collection, then back to R1.
  await p.locator(SEL.select).selectOption('');
  await p.waitForFunction((v) => document.querySelector('[data-rme-frame] iframe')?.src === v, VIEWER, { timeout: 5000 }).catch(() => {});
  await opened(p);
  check(await frameSrc(p) === VIEWER && /all models/.test(await p.locator(SEL.msg).textContent()), `${width}: Browse all shows the full collection`);
  await p.locator(SEL.select).selectOption('unitree_r1');
  await p.waitForFunction(() => document.querySelector('[data-rme-frame] iframe')?.src.endsWith('#unitree_r1'), null, { timeout: 5000 }).catch(() => {});
  await opened(p);
  // Hide unloads; Show is needed only after Hide.
  await p.locator(SEL.hide).click();
  check(await p.locator('iframe').count() === 0, `${width}: Hide removes the iframe`);
  check(await p.locator(SEL.show).isVisible() && await p.evaluate(() => document.activeElement?.hasAttribute('data-rme-show')), `${width}: Show appears after Hide and takes focus`);
  await p.locator(SEL.show).click();
  await opened(p);
  check(await frameSrc(p) === `${VIEWER}#unitree_r1`, `${width}: Show reloads the selected model`);
  check(errors.length === 0, `${width}: no script errors ${errors.join('; ')}`);
  await ctx.close();

  // Exact deep links load by themselves (the anchor is a native navigation), and the page then stays where it is.
  for (const id of ['unitree_h2', 'unitree_r1']) {
    const c2 = await newContext(width, height);
    await watch(c2, 'stub');
    const q = await c2.newPage();
    await q.goto(`${base}/simulators/?model=${id}#robot-explorer`, { waitUntil: 'load' });
    await opened(q);
    const y0 = await q.evaluate(() => window.scrollY);
    await q.waitForTimeout(600);
    check(await state(q) === 'opened' && await frameSrc(q) === `${VIEWER}#${id}`, `${width}: ?model=${id} loads #${id} with no click`);
    check(await q.locator(SEL.select).inputValue() === id, `${width}: ?model=${id} selects it`);
    check(await q.evaluate(() => window.scrollY) === y0 && await q.evaluate(() => document.activeElement === document.body), `${width}: ?model=${id} no scroll or focus change after load`);
    check(await overflow(q) <= 0, `${width}: ?model=${id} no overflow`);
    await c2.close();
  }
}

// 1a. /simulators/#robot-explorer (no query) is the same default entry: H2, no click, no hint.
for (const [width, height] of [[390, 844], [1440, 1000]]) {
  const ctx = await newContext(width, height);
  await watch(ctx, 'stub');
  const p = await ctx.newPage();
  await p.goto(`${base}/simulators/#robot-explorer`, { waitUntil: 'load' });
  await opened(p);
  const y0 = await p.evaluate(() => window.scrollY);
  await p.waitForTimeout(600);
  check(await state(p) === 'opened' && await frameSrc(p) === `${VIEWER}#unitree_h2` && await p.locator(SEL.select).inputValue() === 'unitree_h2', `${width}: #robot-explorer opens H2 with no click`);
  check(await p.locator('[data-rme-hint]').isHidden(), `${width}: #robot-explorer no hint`);
  check(await p.evaluate(() => window.scrollY) === y0 && await p.evaluate(() => document.activeElement === document.body), `${width}: #robot-explorer no scroll or focus change after load`);
  await ctx.close();
}

// 1b. A visitor who stays at the top past the 20 s deadline, then scrolls, still gets the viewer: the deadline starts
// only when loading starts, never at page start.
{
  const ctx = await newContext(390, 844);
  const seen = await watch(ctx, 'stub');
  const p = await ctx.newPage();
  await p.goto(`${base}/simulators/`, { waitUntil: 'load' });
  await p.waitForTimeout(22000);
  check(await state(p) === 'waiting' && await p.locator('iframe').count() === 0 && seen.length === 0, `stay at top 22 s: still waiting, no frame, no viewer request (${await state(p)}, ${seen.length})`);
  await p.mouse.wheel(0, 100000);
  await p.locator('#robot-explorer').scrollIntoViewIfNeeded();
  await opened(p);
  check(await state(p) === 'opened' && await frameSrc(p) === `${VIEWER}#unitree_h2`, 'then scrolling to the block loads the viewer on H2');
  await ctx.close();
}

// 2. Allowlist: an unknown id never reaches the viewer URL.
{
  const ctx = await newContext(390, 844);
  const seen = await watch(ctx, 'stub');
  const p = await ctx.newPage();
  await p.goto(`${base}/simulators/?model=${encodeURIComponent('x"><script>alert(1)</script>')}#robot-explorer`, { waitUntil: 'load' });
  await opened(p);
  check(await p.locator(SEL.select).inputValue() === 'unitree_h2', 'unknown model: the default H2 is selected');
  check(await p.locator('[data-rme-hint]').isVisible() && await p.locator('[data-rme-hint]').textContent() === 'That model is not in the explorer list. Showing Unitree H2.', 'unknown model: hint names what is shown');
  check(await frameSrc(p) === `${VIEWER}#unitree_h2`, 'unknown model: H2 opens, the id never reaches the viewer');
  check(seen.every((u) => u === VIEWER || u === `${VIEWER}index.html`), `unknown model: no other viewer URL requested (${[...new Set(seen)].join(', ')})`);
  await ctx.close();
}

// 3. Third-party failure: abort, 503 and no answer give the unavailable state and Try again, never the opened message.
for (const mode of ['abort', 'fail', 'hang']) {
  const ctx = await newContext(390, 844);
  await watch(ctx, mode);
  const p = await ctx.newPage();
  await p.goto(`${base}/simulators/?model=unitree_h2#robot-explorer`, { waitUntil: 'load' });
  const states = [];
  const t0 = Date.now();
  while (Date.now() - t0 < 25000) {
    states.push(await state(p));
    if (states.at(-1) === 'unavailable') break;
    await p.waitForTimeout(250);
  }
  check(states.at(-1) === 'unavailable', `${mode}: unavailable state shown (${states.at(-1)})`);
  check(!states.includes('opened'), `${mode}: never reported as opened`);
  check(/could not be reached/.test(await p.locator(SEL.msg).textContent()), `${mode}: unavailable message`);
  check(await p.locator('iframe').count() === 0, `${mode}: failed iframe removed`);
  check(await p.locator(SEL.retry).isVisible() && await p.locator(SEL.hide).isHidden(), `${mode}: Try again offered`);
  check(await p.locator(`a[href="${data.viewer.space}"]`).first().isVisible(), `${mode}: Hugging Face link still available`);
  if (mode === 'abort') {
    await ctx.unroute(() => true);
    await watch(ctx, 'stub');
    await p.locator(SEL.retry).click();
    await opened(p);
    check(await state(p) === 'opened' && await frameSrc(p) === `${VIEWER}#unitree_h2`, 'abort: Try again loads the viewer once it is back');
  }
  await ctx.close();
}

// 3b. Regression: a probe that answers after the timeout can never revive the removed frame or claim success.
{
  const ctx = await newContext(390, 844);
  await watch(ctx, 'lateprobe');
  const p = await ctx.newPage();
  await p.goto(`${base}/simulators/?model=unitree_h2#robot-explorer`, { waitUntil: 'load' });
  await p.waitForFunction(() => document.querySelector('[data-rme]').dataset.rmeState === 'unavailable', null, { timeout: 23000 }).catch(() => {});
  check(await state(p) === 'unavailable' && await p.locator('iframe').count() === 0, 'late probe: timeout gives unavailable with 0 frames');
  await p.waitForTimeout(5000);
  check(await state(p) === 'unavailable', `late probe: state stays unavailable after the late 200 (${await state(p)})`);
  check(await p.locator('iframe').count() === 0, 'late probe: no frame comes back');
  check(!/opened/.test(await p.locator(SEL.msg).textContent()), 'late probe: no opened message');
  await ctx.close();
}

// 4. Without JavaScript: the card, the facts and the external links remain; no controls that cannot work.
{
  const ctx = await browser.newContext({ viewport: { width: 320, height: 780 }, javaScriptEnabled: false });
  const seen = await watch(ctx, 'stub');
  const p = await ctx.newPage();
  await p.goto(`${base}/simulators/#robot-explorer`, { waitUntil: 'load' });
  check(await p.locator('#robot-explorer h2').textContent() === 'Robot model explorer', 'no JS: heading readable');
  check(await p.locator(`#robot-explorer a[href="${data.viewer.space}"]`).first().isVisible(), 'no JS: Hugging Face link visible');
  check(await p.locator(`#robot-explorer a[href="${VIEWER}#unitree_h2"]`).first().isVisible(), 'no JS: viewer link visible and opens H2');
  check(await p.locator(SEL.stage).isHidden() && await p.locator(SEL.select).isHidden(), 'no JS: controls that need JavaScript hidden');
  check(await p.locator('#robot-explorer .rme-facts li').count() === 5, 'no JS: the five facts are readable');
  check(seen.length === 0 && await overflow(p) <= 0, 'no JS: no viewer request and no overflow');
  await ctx.close();
}

// 5. Robot pages: exactly matched models only, and the link opens that model.
{
  const pages = JSON.parse(readFileSync(new URL('../data/pages.json', import.meta.url), 'utf8')).robots;
  const ctx = await newContext(390, 844);
  await watch(ctx, 'stub');
  const p = await ctx.newPage();
  for (const [id, rid] of [['unitree_h2', '139'], ['unitree_r1', '141']]) {
    await p.goto(base + pages[rid], { waitUntil: 'domcontentloaded' });
    const link = p.locator(`#model-3d a[href="/simulators/?model=${id}#robot-explorer"]`);
    check(await link.count() === 1, `${pages[rid]}: links the ${id} model`);
    check(await overflow(p) <= 0, `${pages[rid]}: no overflow`);
    await link.click();
    await p.waitForURL(/\/simulators\//);
    await opened(p);
    check(await p.locator(SEL.select).inputValue() === id && await frameSrc(p) === `${VIEWER}#${id}`, `${pages[rid]} -> explorer opens ${id} with no click`);
  }
  for (const rid of ['140', '93', '138', '51', '156', '34', '1']) {
    await p.goto(base + pages[rid], { waitUntil: 'domcontentloaded' });
    check(await p.locator('#model-3d').count() === 0 && await p.locator('a[href*="?model="]').count() === 0, `${pages[rid]}: no explorer link`);
  }
  await ctx.close();
}

// 6. Existing experiments and links on /simulators/ still work (MuJoCo runs locally).
{
  const ctx = await newContext(1440, 1000);
  await watch(ctx, 'stub');
  const p = await ctx.newPage();
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  await p.goto(`${base}/simulators/`, { waitUntil: 'load' });
  for (const id of ['humanoid', 'experiment', 'comparison', 'newton', 'robot-explorer', 'engines', 'method']) check(await p.locator(`#${id}`).count() === 1, `simulators: #${id} present`);
  const order = await p.evaluate(() => [...document.querySelectorAll('main section[id]')].map((s) => s.id));
  check(order.indexOf('robot-explorer') > order.indexOf('method') && order.indexOf('robot-explorer') > order.indexOf('engines'), `simulators: explorer follows the lab explanations (${order.join(',')})`);
  await p.locator('.secondary-labs > summary').click();
  await p.waitForFunction(() => document.querySelector('#humanoid-view canvas') && document.querySelector('#viewport canvas'));
  await p.locator('#run').click();
  await p.waitForFunction(() => !/^0\.000/.test(document.querySelector('#metric-time')?.textContent ?? ''), null, { timeout: 30000 }).catch(() => {});
  check(!/^0\.000/.test(await p.locator('#metric-time').textContent()), 'MuJoCo friction experiment runs');
  await p.locator('#humanoid-run').click();
  await p.waitForFunction(() => !/^0\.00 s/.test(document.querySelector('#humanoid-time')?.textContent ?? ''), null, { timeout: 30000 }).catch(() => {});
  check(!/^0\.00 s/.test(await p.locator('#humanoid-time').textContent()), 'MuJoCo Calvin experiment runs');
  for (const href of ['/simulators/labs/native/?engine=genesis', '/simulators/mujoco/', '/simulators/labs/reachy/']) {
    const r = await p.request.get(base + href);
    check(r.status() === 200 && await p.locator(`a[href="${href}"]`).count() > 0, `simulators: link ${href} works`);
  }
  check(errors.length === 0, `simulators: no script errors ${errors.join('; ')}`);
  await ctx.close();
}

// 7. Live third-party viewer (opt-in): geometry, orbit, zoom, joints, reset, play, panel reachability, layout.
if (live) {
  const pixelStats = async (p, png) => p.evaluate(async (b64) => {
    const img = new Image(); img.src = `data:image/png;base64,${b64}`; await img.decode();
    const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
    const g = c.getContext('2d'); g.drawImage(img, 0, 0);
    const d = g.getImageData(0, 0, c.width, c.height).data;
    const bg = [d[0], d[1], d[2]];
    let differ = 0;
    for (let i = 0; i < d.length; i += 4) if (Math.abs(d[i] - bg[0]) + Math.abs(d[i + 1] - bg[1]) + Math.abs(d[i + 2] - bg[2]) > 30) differ++;
    return { share: differ / (d.length / 4), w: c.width, h: c.height };
  }, png.toString('base64'));
  const changed = (a, b) => Buffer.compare(a, b) !== 0;
  for (const [width, height] of WIDTHS) {
    const ctx = await newContext(width, height, { deviceScaleFactor: 2 });
    const seen = await watch(ctx, 'live');
    const p = await ctx.newPage();
    const errors = [];
    p.on('pageerror', (e) => errors.push(e.message));
    await p.goto(`${base}/simulators/?model=unitree_h2#robot-explorer`, { waitUntil: 'load' });
    await p.waitForTimeout(500);
    await p.waitForFunction(() => document.querySelector('[data-rme]').dataset.rmeState === 'opened', null, { timeout: 45000 }).catch(() => {});
    check(await state(p) === 'opened', `live ${width}: opened`);
    const f = p.frameLocator(SEL.frame);
    const title = await f.locator('#spec-title').textContent({ timeout: 45000 }).catch(() => null);
    check(title === 'Unitree H2', `live ${width}: deep link opens Unitree H2 (${title})`);
    await f.locator('#joints-list input[type="range"]').nth(23).waitFor({ state: 'attached', timeout: 45000 }).catch(() => {});
    check(await f.locator('#joints-list input[type="range"]').count() === 24, `live ${width}: 24 joint sliders for 31 moving joints`);
    await p.waitForTimeout(4000);
    const canvas = f.locator('#view');
    await canvas.scrollIntoViewIfNeeded().catch(() => {});
    const shot0 = await canvas.screenshot({ animations: 'disabled' });
    const stats = await pixelStats(p, shot0);
    check(stats.share > 0.02, `live ${width}: geometry renders (${(stats.share * 100).toFixed(1)}% non-background pixels)`);
    await p.waitForTimeout(700);
    const still = !changed(shot0, await canvas.screenshot({ animations: 'disabled' }));
    notes.push(`live ${width}: canvas ${still ? 'still' : 'moving'} without input`);
    const frameDoc = await p.frames().find((fr) => fr.url().startsWith(VIEWER))?.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: innerWidth }));
    notes.push(`live ${width}: viewer document ${frameDoc?.sw}px wide in a ${frameDoc?.iw}px frame`);
    check(await overflow(p) <= 0, `live ${width}: no page horizontal overflow with the real viewer`);
    // Orbit (drag) and zoom (wheel) on the viewer canvas.
    const cb = await canvas.boundingBox();
    const cx = cb.x + cb.width / 2, cy = cb.y + Math.min(cb.height, height - cb.y) / 2;
    await p.mouse.move(cx, cy); await p.mouse.down(); await p.mouse.move(cx + 80, cy + 10, { steps: 8 }); await p.mouse.up();
    await p.waitForTimeout(600);
    const shot1 = await canvas.screenshot({ animations: 'disabled' });
    check(changed(shot0, shot1), `live ${width}: orbit drag changes the view`);
    await p.mouse.move(cx, cy); await p.mouse.wheel(0, -400);
    await p.waitForTimeout(600);
    const shot2 = await canvas.screenshot({ animations: 'disabled' });
    check(changed(shot1, shot2), `live ${width}: wheel zoom changes the view`);
    // A joint slider by keyboard, then Reset Rest; the last slider is reachable by scrolling inside the frame.
    const slider = f.locator('#joints-list input[type="range"]').first();
    await slider.scrollIntoViewIfNeeded();
    const v0 = await slider.inputValue();
    await slider.focus();
    for (let i = 0; i < 15; i++) await p.keyboard.press('ArrowRight');
    await p.waitForTimeout(300);
    const v1 = await slider.inputValue();
    check(v1 !== v0, `live ${width}: slider moves (${v0} -> ${v1})`);
    await canvas.scrollIntoViewIfNeeded().catch(() => {});
    const shot3 = await canvas.screenshot({ animations: 'disabled' });
    check(changed(shot2, shot3), `live ${width}: joint change visible in the canvas`);
    const last = f.locator('#joints-list input[type="range"]').nth(23);
    await last.scrollIntoViewIfNeeded();
    const lb = await last.boundingBox(), fb = await p.locator(SEL.frame).boundingBox();
    check(lb && fb && lb.y >= fb.y - 1 && lb.y + lb.height <= fb.y + fb.height + 1 && lb.width > 40, `live ${width}: slider 24 reachable by scrolling inside the frame`);
    const reset = f.locator('#btn-reset-joints');
    await reset.scrollIntoViewIfNeeded();
    const rb = await reset.boundingBox();
    check(rb && rb.x >= 0 && rb.x + rb.width <= width + 1, `live ${width}: Reset Rest reachable (${rb && Math.round(rb.x + rb.width)}px)`);
    await reset.click();
    await p.waitForTimeout(300);
    check(await slider.inputValue() === v0, `live ${width}: Reset Rest restores the slider (${await slider.inputValue()})`);
    const play = f.locator('#btn-play');
    await play.scrollIntoViewIfNeeded();
    const playText = (await play.textContent()).trim();
    await play.click();
    await p.waitForTimeout(500);
    const playing = (await play.textContent()).trim();
    await canvas.scrollIntoViewIfNeeded().catch(() => {});
    const a1 = await canvas.screenshot({ animations: 'disabled' }); await p.waitForTimeout(700);
    const a2 = await canvas.screenshot({ animations: 'disabled' });
    check(playing !== playText || changed(a1, a2), `live ${width}: play starts the animation (${playText} -> ${playing})`);
    await play.scrollIntoViewIfNeeded();
    await play.click();
    await p.waitForTimeout(300);
    check((await play.textContent()).trim() === playText, `live ${width}: pause returns the control (${(await play.textContent()).trim()})`);
    if (shots) {
      await canvas.scrollIntoViewIfNeeded().catch(() => {});
      await p.locator(SEL.stage).scrollIntoViewIfNeeded();
      await p.screenshot({ path: join(shots, `explorer-open-${width}.png`) });
    }
    if (width === 1440) {
      for (const [id, name] of [['unitree_r1', 'Unitree R1'], ['unitree_h1_2', 'Unitree H1-2']]) {
        await p.locator(SEL.select).selectOption(id);
        await p.waitForFunction(() => document.querySelector('[data-rme]').dataset.rmeState === 'opened', null, { timeout: 45000 }).catch(() => {});
        const t = await p.frameLocator(SEL.frame).locator('#spec-title').textContent({ timeout: 45000 }).catch(() => null);
        check(t === name, `live: ${id} opens ${name} (${t})`);
      }
    }
    await p.locator(SEL.hide).click();
    check(await p.locator('iframe').count() === 0, `live ${width}: hidden and unloaded`);
    check(errors.length === 0, `live ${width}: no first-party script errors ${errors.join('; ')}`);
    await ctx.close();
  }
}

await browser.close();
if (server) server.close();
for (const n of notes) console.log(`note ${n}`);
const failed = results.filter(([ok]) => !ok).length;
console.log(`Robot model explorer verification ${failed ? 'FAILED' : 'passed'}: ${results.length - failed}/${results.length} checks at ${base}${live ? ' (with the live viewer)' : ''}. Headless emulation does not measure phone GPU performance.`);
process.exit(failed ? 1 : 0);
