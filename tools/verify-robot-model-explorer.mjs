// Real-browser check of the Robot model explorer on /simulators/ (1 Dec 2026), locally or in production.
//   node tools/verify-robot-model-explorer.mjs                         serves this checkout on 127.0.0.1
//   node tools/verify-robot-model-explorer.mjs --base https://whyhumanoid.com
//   add --live to also drive CodePawl's real hosted viewer (needs Hugging Face and its CDNs), --shots <dir> for screenshots
// First-party checks run against a stub of the viewer host (routed in the browser), so they need no network: zero viewer
// requests before the click, iframe insertion, removal and reopen, focus restore, deep links against the allowlist,
// simulated failures (abort, HTTP 503, no answer) that show the unavailable state and never a success message, no-JS
// reading, robot page entry points and smoke checks of the existing MuJoCo experiments. The live part checks the real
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
const SEL = { open: '[data-rme-open]', close: '[data-rme-close]', select: '[data-rme-select]', msg: '[data-rme-msg]', stage: '[data-rme-stage]', frame: '[data-rme-frame] iframe' };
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

// 1. Each width, stub viewer: nothing before the click, open, deep link hash, close, focus, reopen, change model.
for (const [width, height] of WIDTHS) {
  const ctx = await newContext(width, height);
  const seen = await watch(ctx, 'stub');
  const p = await ctx.newPage();
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  const res = await p.goto(`${base}/simulators/?model=unitree_h2#robot-explorer`, { waitUntil: 'load' });
  check(res.status() === 200, `${width}: 200`);
  await p.waitForTimeout(600);
  check(seen.length === 0, `${width}: zero viewer requests before the click (${seen.length})`);
  check(await p.locator('iframe').count() === 0, `${width}: no iframe before the click`);
  check(await p.locator(SEL.select).inputValue() === 'unitree_h2', `${width}: ?model=unitree_h2 preselects Unitree H2`);
  check(await p.locator('[data-rme-full]').first().getAttribute('href') === `${VIEWER}#unitree_h2`, `${width}: new-tab link carries the hash`);
  check(await p.locator(`a[href="${data.viewer.space}"]`).isVisible(), `${width}: Open on Hugging Face link visible`);
  check(await p.locator(SEL.open).isVisible() && await p.locator(SEL.open).textContent() === 'Open 3D explorer', `${width}: Open 3D explorer button visible`);
  check(await overflow(p) <= 0, `${width}: no page horizontal overflow before opening`);
  const gap = await p.evaluate(() => document.querySelector('[data-rme-open]').getBoundingClientRect().top - document.querySelector('#robot-explorer').getBoundingClientRect().top);
  check(gap < 560, `${width}: Open 3D explorer sits right after the introduction (${Math.round(gap)}px into the section)`);
  check(/does not calculate balance, forces or physical contacts/.test(await p.locator('.rme-lede').textContent()) && await p.locator('.rme-lede').isVisible(), `${width}: the no-physics distinction is visible next to the action`);
  await p.locator('.rme-list summary').click();
  check(await p.evaluate(() => document.documentElement.scrollWidth === innerWidth), `${width}: credits table expanded without page overflow`);
  check(await p.locator('.rme-list tbody tr').count() === data.models.length, `${width}: credits table lists ${data.models.length} models`);
  await p.locator(SEL.open).click();
  await p.waitForFunction(() => document.querySelector('[data-rme]').dataset.rmeState === 'opened', null, { timeout: 15000 }).catch(() => {});
  check(await state(p) === 'opened', `${width}: state opened after the click`);
  check(seen.length > 0, `${width}: viewer requested only after the click`);
  const frame = p.locator(SEL.frame);
  check(await frame.count() === 1, `${width}: one iframe inserted`);
  check(await frame.getAttribute('src') === `${VIEWER}#unitree_h2`, `${width}: iframe src is the viewer with #unitree_h2`);
  check(/Robot model explorer: Unitree H2/.test(await frame.getAttribute('title') ?? ''), `${width}: meaningful iframe title`);
  check(await frame.getAttribute('sandbox') === 'allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox allow-downloads', `${width}: sandbox attribute`);
  check(await frame.getAttribute('referrerpolicy') === 'no-referrer', `${width}: referrer policy`);
  const hash = await p.frameLocator(SEL.frame).locator('#h').textContent().catch(() => null);
  check(hash === '#unitree_h2', `${width}: the viewer document sees #unitree_h2 (${hash})`);
  const msg = await p.locator(SEL.msg).textContent();
  check(/Explorer page opened for Unitree H2\. If no model appears, open it on Hugging Face\./.test(msg), `${width}: honest opened message`);
  check(!/loaded successfully|model works|works on/i.test(msg), `${width}: no success claim`);
  const box = await frame.boundingBox();
  check(box && box.x >= 0 && box.x + box.width <= width + 0.5, `${width}: iframe fits the viewport (${box && Math.round(box.x + box.width)})`);
  check(await overflow(p) <= 0, `${width}: no page horizontal overflow with the explorer open`);
  const closeBox = await p.locator(SEL.close).boundingBox();
  check(closeBox && closeBox.x >= 0 && closeBox.x + closeBox.width <= width && closeBox.height >= 40, `${width}: Close button reachable and large enough`);
  // Change of model while open reloads the frame with the new hash (the viewer reads the hash once).
  await p.locator(SEL.select).selectOption('unitree_r1');
  await p.waitForFunction(() => document.querySelector('[data-rme-frame] iframe')?.src.endsWith('#unitree_r1'), null, { timeout: 5000 }).catch(() => {});
  check((await p.locator(SEL.frame).getAttribute('src'))?.endsWith('#unitree_r1'), `${width}: changing the model reloads with #unitree_r1`);
  await p.locator(SEL.close).click();
  check(await p.locator('iframe').count() === 0, `${width}: Close removes the iframe`);
  check(await p.locator(SEL.stage).isHidden(), `${width}: stage hidden after close`);
  check(await p.evaluate(() => document.activeElement?.hasAttribute('data-rme-open')), `${width}: focus returns to the open button`);
  check(await p.locator(SEL.open).getAttribute('aria-expanded') === 'false', `${width}: aria-expanded false after close`);
  const before = seen.length;
  await p.keyboard.press('Enter');
  await p.waitForFunction(() => document.querySelector('[data-rme]').dataset.rmeState === 'opened', null, { timeout: 15000 }).catch(() => {});
  check(await p.locator(SEL.frame).count() === 1 && seen.length > before, `${width}: reopen with the keyboard works`);
  await p.locator(SEL.close).click();
  check(errors.length === 0, `${width}: no script errors ${errors.join('; ')}`);
  await ctx.close();
}

// 2. Allowlist: an unknown id never reaches the viewer URL.
{
  const ctx = await newContext(390, 844);
  const seen = await watch(ctx, 'stub');
  const p = await ctx.newPage();
  await p.goto(`${base}/simulators/?model=${encodeURIComponent('x"><script>alert(1)</script>')}#robot-explorer`, { waitUntil: 'load' });
  check(await p.locator(SEL.select).inputValue() === '', 'unknown model: nothing preselected');
  check(await p.locator('[data-rme-hint]').isVisible(), 'unknown model: hint shown');
  await p.locator(SEL.open).click();
  await p.waitForFunction(() => document.querySelector('[data-rme]').dataset.rmeState === 'opened', null, { timeout: 15000 }).catch(() => {});
  check(await p.locator(SEL.frame).getAttribute('src') === VIEWER, 'unknown model: the iframe opens the plain viewer URL');
  check(seen.every((u) => u === VIEWER || u === `${VIEWER}index.html`), `unknown model: no other viewer URL requested (${[...new Set(seen)].join(', ')})`);
  await ctx.close();
}

// 3. Third-party failure: abort, 503 and no answer give the unavailable state, never the opened message.
for (const mode of ['abort', 'fail', 'hang']) {
  const ctx = await newContext(390, 844);
  await watch(ctx, mode);
  const p = await ctx.newPage();
  await p.goto(`${base}/simulators/?model=unitree_h2#robot-explorer`, { waitUntil: 'load' });
  await p.locator(SEL.open).click();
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
  check(await p.locator(`a[href="${data.viewer.space}"]`).isVisible(), `${mode}: Hugging Face link still available`);
  await ctx.close();
}

// 3b. Regression: a probe that answers after the timeout can never revive the removed frame or claim success.
{
  const ctx = await newContext(390, 844);
  await watch(ctx, 'lateprobe');
  const p = await ctx.newPage();
  await p.goto(`${base}/simulators/?model=unitree_h2#robot-explorer`, { waitUntil: 'load' });
  await p.locator(SEL.open).click();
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
  check(await p.locator(`#robot-explorer a[href="${VIEWER}"]`).first().isVisible(), 'no JS: viewer link visible');
  check(await p.locator(SEL.open).isHidden(), 'no JS: open button hidden');
  check(await p.locator('#robot-explorer .rme-facts li').count() === 5, 'no JS: the five facts are readable');
  check(seen.length === 0 && await overflow(p) <= 0, 'no JS: no viewer request and no overflow');
  await ctx.close();
}

// 5. Robot pages: exactly matched models only, and the link lands on the preselected model.
{
  const pages = JSON.parse(readFileSync(new URL('../data/pages.json', import.meta.url), 'utf8')).robots;
  const ctx = await newContext(390, 844);
  const seen = await watch(ctx, 'stub');
  const p = await ctx.newPage();
  for (const [id, rid] of [['unitree_h2', '139'], ['unitree_r1', '141']]) {
    await p.goto(base + pages[rid], { waitUntil: 'domcontentloaded' });
    const link = p.locator(`#model-3d a[href="/simulators/?model=${id}#robot-explorer"]`);
    check(await link.count() === 1, `${pages[rid]}: links the ${id} model`);
    check(await overflow(p) <= 0, `${pages[rid]}: no overflow`);
    await link.click();
    await p.waitForURL(/\/simulators\//);
    check(await p.locator(SEL.select).inputValue() === id, `${pages[rid]} -> explorer preselects ${id}`);
  }
  for (const rid of ['140', '93', '138', '51', '156', '34', '1']) {
    await p.goto(base + pages[rid], { waitUntil: 'domcontentloaded' });
    check(await p.locator('#model-3d').count() === 0 && await p.locator('a[href*="?model="]').count() === 0, `${pages[rid]}: no explorer link`);
  }
  check(seen.length === 0, 'robot pages: no viewer request without a click');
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
  check(order.indexOf('robot-explorer') === order.indexOf('engines') - 1, `simulators: explorer sits before the engine library (${order.join(',')})`);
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
    check(seen.length === 0, `live ${width}: zero viewer requests before the click`);
    await p.locator(SEL.open).click();
    await p.waitForFunction(() => document.querySelector('[data-rme]').dataset.rmeState === 'opened', null, { timeout: 45000 }).catch(() => {});
    check(await state(p) === 'opened', `live ${width}: opened`);
    const f = p.frameLocator(SEL.frame);
    // The viewer fills #spec-title once its inspector opens: wait for text, not for the empty element.
    const title = await f.locator('#spec-title').filter({ hasText: /\S/ }).textContent({ timeout: 45000 }).catch(() => null);
    check(title === 'Unitree H2', `live ${width}: deep link opens Unitree H2 (${title})`);
    await f.locator('#joints-list input[type="range"]').nth(23).waitFor({ state: 'attached', timeout: 45000 }).catch(() => {});
    check(await f.locator('#joints-list input[type="range"]').count() === 24, `live ${width}: 24 joint sliders for 31 moving joints`);
    await p.waitForTimeout(4000);
    const canvas = f.locator('#view');
    // The viewer starts with its turntable and joint animation on (aria-pressed="true"): stop both, so every later
    // change in the canvas comes from the input under test.
    const pressed = async (sel) => (await f.locator(sel).getAttribute('aria-pressed')) === 'true';
    const initially = { spin: await pressed('#btn-spin'), play: await pressed('#btn-play') };
    notes.push(`live ${width}: turntable ${initially.spin ? 'on' : 'off'} and animation ${initially.play ? 'playing' : 'paused'} on open`);
    for (const sel of ['#btn-spin', '#btn-play']) if (await pressed(sel)) { await f.locator(sel).scrollIntoViewIfNeeded(); await f.locator(sel).click(); }
    check(!(await pressed('#btn-spin')) && !(await pressed('#btn-play')), `live ${width}: turntable and animation stopped for the input checks`);
    await p.waitForTimeout(800);
    await canvas.scrollIntoViewIfNeeded().catch(() => {});
    const shot0 = await canvas.screenshot({ animations: 'disabled' });
    const stats = await pixelStats(p, shot0);
    check(stats.share > 0.02, `live ${width}: geometry renders (${(stats.share * 100).toFixed(1)}% non-background pixels)`);
    await p.waitForTimeout(700);
    const still = !changed(shot0, await canvas.screenshot({ animations: 'disabled' }));
    check(still, `live ${width}: canvas still without input (so the next changes come from the input)`);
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
    await play.click();
    await p.waitForTimeout(400);
    const playing = await pressed('#btn-play');
    await canvas.scrollIntoViewIfNeeded().catch(() => {});
    const a1 = await canvas.screenshot({ animations: 'disabled' }); await p.waitForTimeout(700);
    const a2 = await canvas.screenshot({ animations: 'disabled' });
    check(playing && changed(a1, a2), `live ${width}: Play Joints runs the supplied animation (pressed ${playing}, canvas changes ${changed(a1, a2)})`);
    await play.scrollIntoViewIfNeeded();
    await play.click();
    await p.waitForTimeout(400);
    await canvas.scrollIntoViewIfNeeded().catch(() => {});
    const b1 = await canvas.screenshot({ animations: 'disabled' }); await p.waitForTimeout(700);
    const b2 = await canvas.screenshot({ animations: 'disabled' });
    check(!(await pressed('#btn-play')) && !changed(b1, b2), `live ${width}: pause stops it`);
    if (shots) {
      await canvas.scrollIntoViewIfNeeded().catch(() => {});
      await p.locator(SEL.stage).scrollIntoViewIfNeeded();
      await p.screenshot({ path: join(shots, `explorer-open-${width}.png`) });
    }
    if (width === 1440) {
      for (const [id, name] of [['unitree_r1', 'Unitree R1'], ['unitree_h1_2', 'Unitree H1-2']]) {
        await p.locator(SEL.select).selectOption(id);
        await p.waitForFunction(() => document.querySelector('[data-rme]').dataset.rmeState === 'opened', null, { timeout: 45000 }).catch(() => {});
        const t = await p.frameLocator(SEL.frame).locator('#spec-title').filter({ hasText: /\S/ }).textContent({ timeout: 45000 }).catch(() => null);
        check(t === name, `live: ${id} opens ${name} (${t})`);
      }
    }
    await p.locator(SEL.close).click();
    check(await p.locator('iframe').count() === 0, `live ${width}: closed and unloaded`);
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
