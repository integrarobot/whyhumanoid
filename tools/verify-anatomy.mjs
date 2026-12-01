// Real-browser check of the anatomy section of Components (1 Dec 2026), locally or in production.
//   node tools/verify-anatomy.mjs                          serves this checkout on 127.0.0.1
//   node tools/verify-anatomy.mjs --base https://whyhumanoid.com [--shots <dir>]
// Geometry, not text: every check reads the scene through window.__whAnatomy (camera position, world positions,
// visibility, opacity, highlight, joint angle) or compares canvas pixels. The body is the Calvin exterior
// (assets/anatomy-calvin.js): motion is anchored on the left shoulder, manipulation on the left hand. Covers selection by button, click, tap and
// keyboard, orbit, zoom, presets and reset, casing, explosion, joint mode and motion, mode switches, reduced motion,
// no JavaScript, blocked WebGL and a lost context, four widths without overflow, direct #anatomy and #explore loads,
// links in both directions (Components, Wiki, robot pages, the robot -> Orbita -> robot journey) and smoke checks of
// ROI, Safety and Simulators.
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { readFileSync, existsSync, statSync, mkdirSync } from 'node:fs';
import { extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const arg = (n) => (process.argv.includes(n) ? process.argv[process.argv.indexOf(n) + 1] : null);
const root = fileURLToPath(new URL('../', import.meta.url));
const shots = arg('--shots');
if (shots) mkdirSync(shots, { recursive: true });
let base = arg('--base');
let server = null;
if (!base) {
  const types = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.mjs': 'text/javascript', '.svg': 'image/svg+xml', '.json': 'application/json', '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2' };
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
const check = (ok, label) => { results.push([ok, label]); if (!ok) console.log(`FAIL ${label}`); };
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'], ...(server || !process.env.HTTPS_PROXY ? {} : { proxy: { server: process.env.HTTPS_PROXY } }) });
const PATH = '/components/';
const ready = (p) => p.waitForFunction(() => window.__whAnatomy && (window.__whAnatomy.ready || window.__whAnatomy.fallback), null, { timeout: 20000 });
const A = (p, expr) => p.evaluate(expr);
const probe = (p, name) => p.evaluate((n) => window.__whAnatomy.probe(n), name);
const cam = (p) => p.evaluate(() => window.__whAnatomy.camera());
const st = (p) => p.evaluate(() => window.__whAnatomy.state());
const settle = (p, ms = 900) => p.waitForTimeout(ms);
const canvasShot = async (p) => p.locator('[data-an-canvas]').screenshot();
const differs = (a, b) => Buffer.compare(a, b) !== 0;

// 1. Widths: load, 3D ready, no overflow, no errors; screenshots of both modes.
for (const width of [320, 390, 768, 1440]) {
  const ctx = await browser.newContext({ viewport: { width, height: 900 } });
  const p = await ctx.newPage();
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  const res = await p.goto(`${base}${PATH}#anatomy`, { waitUntil: 'load' });
  check(res.status() === 200, `${width}: 200`);
  await ready(p);
  check(await A(p, () => window.__whAnatomy.ready === true), `${width}: 3D view ready`);
  const over = await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  check(over <= 0, `${width}: no horizontal overflow (${over}px)`);
  check(await p.locator('#anatomy').boundingBox().then((b) => b && b.y < 900 && b.y > -200), `${width}: #anatomy loads in view`);
  if (shots) {
    await settle(p);
    await p.locator('#anatomy').screenshot({ path: join(shots, `anatomy-body-${width}.png`) });
    await p.locator('[data-an-mode="joint"]').click(); await settle(p);
    await p.locator('#anatomy').screenshot({ path: join(shots, `anatomy-joint-${width}.png`) });
  }
  check(errors.length === 0, `${width}: no script errors ${errors.join('; ')}`);
  await ctx.close();
}

// 1b. Framing: in both views, casing on and off, assembled and fully exploded, the three presets and reset, everything
// drawn fits in the canvas (projected bounds of the geometry and no drawn pixel on the canvas border) and fills it usefully.
for (const width of [320, 390, 768, 1440]) {
  const ctx = await browser.newContext({ viewport: { width, height: 1000 }, reducedMotion: 'reduce' });
  const p = await ctx.newPage();
  await p.goto(`${base}${PATH}#anatomy`, { waitUntil: 'load' }); await ready(p);
  for (const mode of ['body', 'joint']) {
    await p.locator(`[data-an-mode="${mode}"]`).click(); await p.locator('[data-an-reset]').click();
    for (const casing of [true, false]) {
      if ((await st(p)).casing !== casing) await p.locator('[data-an-casing]').click();
      for (const explode of ['0', '100']) {
        await p.locator('[data-an-explode]').fill(explode);
        for (const preset of ['three', 'front', 'side']) {
          await p.locator(`[data-an-view-preset="${preset}"]`).click(); await p.waitForTimeout(80);
          const b = await A(p, () => window.__whAnatomy.bounds());
          const edge = await A(p, () => window.__whAnatomy.edgePixels());
          const inside = b.minX >= -1 && b.minY >= -1 && b.maxX <= b.w + 1 && b.maxY <= b.h + 1;
          const useful = (b.maxX - b.minX) / b.w > 0.45 || (b.maxY - b.minY) / b.h > 0.6;
          check(inside && edge === 0 && useful, `${width} ${mode} casing ${casing ? 'on' : 'off'} explode ${explode} ${preset}: fits (x ${b.minX.toFixed(0)}-${b.maxX.toFixed(0)} of ${b.w}, y ${b.minY.toFixed(0)}-${b.maxY.toFixed(0)} of ${b.h}, edge pixels ${edge})`);
        }
      }
    }
    await p.locator('[data-an-reset]').click(); await p.waitForTimeout(80);
    const b = await A(p, () => window.__whAnatomy.bounds());
    check(b.minX >= -1 && b.maxX <= b.w + 1 && b.minY >= -1 && b.maxY <= b.h + 1 && (await A(p, () => window.__whAnatomy.edgePixels())) === 0, `${width} ${mode}: reset fits`);
    if (shots && [390, 1440].includes(width)) {
      await p.locator('[data-an-explode]').fill('100'); await p.locator('[data-an-casing]').click(); await p.waitForTimeout(80);
      await p.locator('[data-an-view]').screenshot({ path: join(shots, `anatomy-${mode}-exploded-${width}.png`) });
      await p.locator('[data-an-reset]').click();
    }
  }
  await ctx.close();
}

// 1b'. Joint motion stays framed over a full output turn (the output link sweeps from up to down and around), at mobile
// width, in the Side and 3/4 presets, assembled and exploded: actual pose bounds and drawn border pixels, sampled.
{
  const ctx = await browser.newContext({ viewport: { width: 390, height: 1000 }, reducedMotion: 'reduce' });
  const p = await ctx.newPage();
  await p.goto(`${base}${PATH}#anatomy`, { waitUntil: 'load' }); await ready(p);
  await p.locator('[data-an-mode="joint"]').click(); await p.locator('[data-an-reset]').click();
  await p.locator('[data-an-view]').scrollIntoViewIfNeeded();
  for (const explode of ['0', '100']) {
    await p.locator('[data-an-explode]').fill(explode);
    for (const preset of ['side', 'three']) {
      await p.locator(`[data-an-view-preset="${preset}"]`).click(); await p.waitForTimeout(80);
      const cam0 = await cam(p);
      await p.locator('[data-an-view]').scrollIntoViewIfNeeded();
      await p.locator('[data-an-play]').click();
      let worst = 0; let out = 0; let moved = false; const a0 = await A(p, () => window.__whAnatomy.angle());
      for (let i = 0; i < 12; i += 1) {
        await p.waitForTimeout(1000);
        const b = await A(p, () => window.__whAnatomy.bounds({ pose: true }));
        const edge = await A(p, () => window.__whAnatomy.edgePixels());
        worst = Math.max(worst, edge);
        if (!(b.minX >= -1 && b.minY >= -1 && b.maxX <= b.w + 1 && b.maxY <= b.h + 1)) out += 1;
      }
      const a1 = await A(p, () => window.__whAnatomy.angle());
      moved = a1 - a0 > 2 * Math.PI * 4; // the output turns a quarter of the motor: more than one full output turn
      const cam1 = await cam(p);
      await p.locator('[data-an-play]').click();
      check(moved, `joint ${preset} explode ${explode}: the motion ran a full output turn (motor ${(a1 - a0).toFixed(1)} rad)`);
      check(out === 0 && worst === 0, `joint ${preset} explode ${explode}: framed for the whole turn (${out} samples out of bounds, max ${worst} border pixels)`);
      check(Math.abs(cam1.x - cam0.x) < 1e-6 && Math.abs(cam1.radius - cam0.radius) < 1e-6, `joint ${preset} explode ${explode}: the camera stays still while the motion plays`);
      if (shots && explode === '0' && preset === 'side') await p.locator('[data-an-view]').screenshot({ path: join(shots, `anatomy-joint-motion-390.png`) });
      await p.locator('[data-an-reset]').click(); await p.locator('[data-an-explode]').fill(explode);
    }
  }
  await ctx.close();
}

// 1c. Every region by a real click, assembled and exploded, in both views (casing on), and the shoulder case.
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 }, reducedMotion: 'reduce' });
  const p = await ctx.newPage();
  await p.goto(`${base}${PATH}#anatomy`, { waitUntil: 'load' }); await ready(p);
  // Motion is anchored on the left shoulder joint (Calvin has no neck): read its anchor, select Perception, click it.
  await p.locator('.hx-b[data-mode="body"][data-area="motion"]').click(); await p.waitForTimeout(80);
  const m = await A(p, () => window.__whAnatomy.screen('motion'));
  await p.locator('.hx-b[data-mode="body"][data-area="perception"]').click(); await p.waitForTimeout(80);
  await p.mouse.click(m.x, m.y); await p.waitForTimeout(80);
  check((await st(p)).body === 'motion', 'clicking the motion anchor at the shoulder selects motion, not perception');
  for (const mode of ['body', 'joint']) {
    await p.locator(`[data-an-mode="${mode}"]`).click(); await p.locator('[data-an-reset]').click();
    const areas = mode === 'body' ? ['perception', 'manipulation', 'motion', 'compute', 'energy'] : ['motor', 'reducer', 'output', 'encoder'];
    for (const explode of ['0', '100']) {
      await p.locator('[data-an-explode]').fill(explode); await p.waitForTimeout(80);
      for (const area of areas) {
        // Start from another selection so the click has to change it.
        const other = areas.find((x) => x !== area);
        await p.locator(`.hx-b[data-mode="${mode}"][data-area="${other}"]`).click(); await p.waitForTimeout(60);
        const pt = await A(p, `window.__whAnatomy.screen(${JSON.stringify(area)})`);
        await p.mouse.click(pt.x, pt.y); await p.waitForTimeout(80);
        const s1 = await st(p);
        check(s1[mode] === area && (await p.locator('[data-an-label]').textContent()) === (await p.locator(`.hx-b[data-mode="${mode}"][data-area="${area}"] .hx-bl`).textContent()), `${mode} explode ${explode}: clicking the ${area} region selects it and labels it`);
      }
    }
  }
  await ctx.close();
}

// 2. Interactions with geometry checks (desktop).
{
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const p = await ctx.newPage();
  const errors = []; p.on('pageerror', (e) => errors.push(e.message));
  await p.goto(`${base}${PATH}#explore`, { waitUntil: 'load' });
  await ready(p); await settle(p);
  check(await p.locator('#explore').count() === 1 && await p.locator('#explore #anatomy').count() === 1, '#explore keeps the section and holds #anatomy');
  check(await p.locator('nav.views a[href="#anatomy"]').count() === 1 && await p.locator('nav.views a[href="#explore"]').count() === 1, 'page navigation names Anatomy and keeps Explore');
  const c0 = await cam(p);
  // Presets.
  await p.locator('[data-an-view-preset="front"]').click(); await settle(p);
  const cf = await cam(p);
  check(Math.abs(cf.x) < 0.05 && cf.z > 2.8, `front preset puts the camera in front (x ${cf.x.toFixed(2)}, z ${cf.z.toFixed(2)})`);
  check(Math.abs(cf.y - 1.71 / 2) < 0.06, `the body's front preset is level, like the 2D drawing (camera height ${cf.y.toFixed(2)})`);
  await p.locator('[data-an-view-preset="side"]').click(); await settle(p);
  const cs = await cam(p);
  check(cs.x > 2.8 && Math.abs(cs.z) < 0.1, `side preset puts the camera at the side (x ${cs.x.toFixed(2)})`);
  // Zoom.
  const r0 = (await cam(p)).radius;
  await p.locator('[data-an-zoom="1"]').click(); await settle(p);
  check((await cam(p)).radius < r0 - 0.2, 'zoom in moves the camera closer');
  // Orbit by dragging.
  const box = await p.locator('[data-an-canvas]').boundingBox();
  const before = await cam(p);
  await p.mouse.move(box.x + box.width / 2, box.y + box.height / 2); await p.mouse.down(); await p.mouse.move(box.x + box.width / 2 + 160, box.y + box.height / 2 + 30, { steps: 8 }); await p.mouse.up(); await settle(p, 300);
  const after = await cam(p);
  check(Math.hypot(after.x - before.x, after.z - before.z) > 0.5, 'dragging orbits the camera');
  check((await st(p)).body === 'perception', 'a drag does not change the selection');
  // First load: the exposed sensor is selected and the Calvin casing stays solid around it.
  check((await probe(p, 'torsoShell')).opacity === 1 && (await probe(p, 'lowerShell')).opacity === 1 && (await probe(p, 'torsoCover')).visible && (await probe(p, 'sensorModule')).emissive > 0.3, 'perception selected: the sensor glows and the torso casing stays solid');
  check(await probe(p, 'neck') === null && await probe(p, 'headShell') === null, 'no neck or head in the scene');
  // Reset.
  await p.locator('[data-an-reset]').click(); await settle(p);
  const cr = await cam(p);
  check(Math.abs(cr.x - c0.x) < 0.02 && Math.abs(cr.z - c0.z) < 0.02 && Math.abs(cr.radius - c0.radius) < 0.02, 'reset restores the default view');
  // Selection by button, with highlight, panel and label.
  await p.locator('.hx-b[data-mode="body"][data-area="compute"]').click(); await settle(p, 300);
  check((await probe(p, 'computeModule')).emissive > 0.3 && (await probe(p, 'sensorModule')).emissive === 0, 'the compute button highlights the compute module only');
  check(await p.locator('#hx-p-compute').isVisible() && !(await p.locator('#hx-p-energy').isVisible()), 'the compute panel shows alone');
  check((await p.locator('[data-an-label]').textContent()) === 'Onboard compute' && await p.locator('[data-an-label]').isVisible(), 'the label names the selected module');
  check((await probe(p, 'torsoShell')).opacity < 0.5 && (await probe(p, 'torsoShell')).visible, 'casing on: the torso turns see-through over a selected inner module');
  // Selection by click on the 3D region.
  for (const area of ['energy', 'manipulation', 'perception']) {
    await p.locator('[data-an-view-preset="front"]').click(); await settle(p);
    const pt = await A(p, `window.__whAnatomy.screen(${JSON.stringify(area)})`);
    await p.mouse.click(pt.x, pt.y); await settle(p, 300);
    check((await st(p)).body === area, `clicking the ${area} region selects it`);
  }
  // Casing and explosion move and hide real geometry.
  await p.locator('[data-an-reset]').click(); await settle(p);
  const img0 = await canvasShot(p);
  await p.locator('[data-an-casing]').click(); await settle(p, 300);
  check(!(await probe(p, 'torsoShell')).visible && !(await probe(p, 'lowerShell')).visible && !(await probe(p, 'torsoCover')).visible && (await probe(p, 'sensorModule')).visible && (await probe(p, 'computeModule')).visible && (await p.locator('[data-an-casing]').getAttribute('aria-pressed')) === 'false', 'casing off hides the Calvin casing and shows the illustrative modules');
  check(differs(img0, await canvasShot(p)), 'casing off changes the picture');
  const cover0 = await probe(p, 'torsoCover'); const comp0 = await probe(p, 'computeModule');
  await p.locator('[data-an-casing]').click();
  await p.locator('[data-an-explode]').fill('100'); await settle(p);
  const cover1 = await probe(p, 'torsoCover'); const comp1 = await probe(p, 'computeModule'); const hand1 = await probe(p, 'handLeft');
  check(cover1.z - cover0.z > 0.4 && comp1.z - comp0.z > 0.2, 'explode moves the cover and the modules outwards');
  check(hand1.visible && comp1.visible, 'exploded modules stay visible');
  // Joint mode.
  await p.locator('.hx-b[data-mode="body"][data-area="manipulation"]').click();
  await p.locator('[data-an-mode="joint"]').click(); await settle(p);
  const sj = await st(p);
  check(sj.mode === 'joint' && sj.joint === 'motor' && (await probe(p, 'stator')).visible && !(await probe(p, 'torsoShell')).visible, 'joint mode shows the joint and hides the body');
  check(await p.locator('#hx-p-motor').isVisible() && !(await p.locator('#hx-p-manipulation').isVisible()) && (await p.locator('[data-an-label]').textContent()) === 'Motor', 'joint mode: motor panel and label, no stale body label');
  check(await p.locator('[data-an-play]').isVisible() && (await p.locator('[data-an-play]').getAttribute('aria-pressed')) === 'false', 'joint motion starts stopped');
  // Joint motion.
  const fl0 = await probe(p, 'flange'); const ro0 = await probe(p, 'rotor');
  await p.locator('[data-an-play]').click(); await p.waitForTimeout(900);
  const a1 = await A(p, () => window.__whAnatomy.angle());
  const fl1 = await probe(p, 'flange'); const ro1 = await probe(p, 'rotor');
  check(a1 > 0.5 && ro1.rotation !== ro0.rotation && fl1.rotation !== fl0.rotation, 'play turns the rotor and the output');
  check(Math.abs(fl1.rotation - fl0.rotation) < Math.abs(ro1.rotation - ro0.rotation), 'the output turns slower than the motor (reduction shown, no figure stated)');
  check(Math.abs((await probe(p, 'encoderSpin')).rotation - ro1.rotation) < 0.3, 'the encoder disc turns with the motor shaft');
  await p.locator('[data-an-play]').click(); const a2 = await A(p, () => window.__whAnatomy.angle()); await p.waitForTimeout(400);
  check(Math.abs((await A(p, () => window.__whAnatomy.angle())) - a2) < 1e-6, 'pause stops the motion');
  // Joint parts: casing, explosion, selection by tap and keyboard.
  await p.locator('[data-an-explode]').fill('0'); await settle(p);
  const hf0 = await probe(p, 'housingFrontMesh');
  check(hf0.visible && hf0.opacity < 0.5, 'joint casing on is see-through over the selected part');
  await p.locator('[data-an-explode]').fill('100'); await settle(p);
  const enc = await probe(p, 'encoderDisc'); const out = await probe(p, 'flangePlate'); const hf1 = await probe(p, 'housingFrontMesh');
  check(out.x - enc.x > 0.8 && Math.abs(hf1.z - hf0.z) > 0.2, 'exploded joint separates parts along the axis and opens the housing');
  await p.locator('[data-an-view-preset="three"]').click(); await settle(p);
  for (const part of ['reducer', 'output', 'encoder']) {
    const pt = await A(p, `window.__whAnatomy.screen(${JSON.stringify(part)})`);
    await p.mouse.click(pt.x, pt.y); await settle(p, 300);
    check((await st(p)).joint === part, `clicking the ${part} selects it`);
  }
  await p.locator('.hx-b[data-mode="joint"][data-area="motor"]').focus(); await p.keyboard.press('Enter'); await settle(p, 200);
  check((await st(p)).joint === 'motor' && (await probe(p, 'stator')).emissive > 0.3, 'keyboard Enter on a part button selects it');
  await p.locator('.hx-b[data-mode="joint"][data-area="encoder"]').focus(); await p.keyboard.press('Space'); await settle(p, 200);
  check(/information path/.test(await p.locator('#hx-p-encoder').textContent()), 'the encoder panel explains feedback as an information path');
  // Reset in joint mode and the way back.
  await p.locator('[data-an-play]').click(); await p.locator('[data-an-reset]').click(); await settle(p);
  const sr = await st(p);
  check(sr.mode === 'joint' && sr.joint === 'motor' && sr.casing && sr.explode === 0 && !sr.playing && (await A(p, () => window.__whAnatomy.angle())) === 0, 'reset restores selection, casing, explosion and motion');
  await p.locator('[data-an-mode="body"]').click(); await settle(p);
  check((await st(p)).body === 'manipulation' && (await p.locator('[data-an-label]').textContent()) === 'Manipulation and touch', 'back to the body keeps its own selection and label');
  // Pixels change between modes.
  const bodyImg = await canvasShot(p); await p.locator('[data-an-mode="joint"]').click(); await settle(p);
  check(differs(bodyImg, await canvasShot(p)), 'joint mode changes the picture');
  // Renders on demand: idle frames stop.
  const n0 = await A(p, () => window.__whAnatomy.renders()); await p.waitForTimeout(800);
  check((await A(p, () => window.__whAnatomy.renders())) - n0 <= 1, 'no continuous rendering while static');
  check(errors.length === 0, `interactions: no script errors ${errors.join('; ')}`);
  // Lost context: honest fallback, controls still work.
  await A(p, () => { const gl = document.querySelector('[data-an-canvas]').getContext('webgl2'); gl.getExtension('WEBGL_lose_context').loseContext(); });
  await p.waitForTimeout(300);
  check(/lost/.test(await p.locator('[data-an-status]').textContent()) && await p.locator('[data-an-static]').isVisible(), 'a lost context shows the 2D drawing and says so');
  await ctx.close();
}

// 3. Touch: a tap selects, the canvas lets vertical swipes scroll the page.
{
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const p = await ctx.newPage();
  await p.goto(`${base}${PATH}#anatomy`, { waitUntil: 'load' }); await ready(p); await settle(p);
  await p.locator('[data-an-view-preset="front"]').click(); await settle(p);
  const pt = await A(p, () => window.__whAnatomy.screen('energy'));
  await p.touchscreen.tap(pt.x, pt.y); await settle(p, 300);
  check((await st(p)).body === 'energy', 'touch: a tap selects the energy region');
  check(await p.locator('[data-an-canvas]').evaluate((c) => getComputedStyle(c).touchAction) === 'pan-y', 'touch: vertical swipes keep scrolling the page');
  await ctx.close();
}

// 4. Reduced motion: presets apply without a transition.
{
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, reducedMotion: 'reduce' });
  const p = await ctx.newPage();
  await p.goto(`${base}${PATH}#anatomy`, { waitUntil: 'load' }); await ready(p);
  await p.locator('[data-an-view-preset="side"]').click(); await p.waitForTimeout(60);
  check((await cam(p)).x > 2.8, 'reduced motion: the side view applies at once');
  await ctx.close();
}

// 5. Blocked WebGL: 2D fallback with every control working.
{
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  await ctx.addInitScript(() => { const g = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (t, ...r) { return /webgl/.test(t) ? null : g.call(this, t, ...r); }; });
  const p = await ctx.newPage();
  const errors = []; p.on('pageerror', (e) => errors.push(e.message));
  await p.goto(`${base}${PATH}#anatomy`, { waitUntil: 'load' }); await ready(p);
  check(/unavailable/.test(await p.locator('[data-an-status]').textContent()) && await p.locator('[data-an-static]').isVisible() && !(await p.locator('[data-an-view]').isVisible()), 'blocked WebGL: says 3D is unavailable and shows the 2D drawing');
  await p.locator('.hx-b[data-mode="body"][data-area="energy"]').click();
  check(await p.locator('#hx-p-energy').isVisible() && !(await p.locator('#hx-p-perception').isVisible()), 'blocked WebGL: area buttons still switch panels');
  await p.locator('[data-an-static-mode="body"] .hx-z[data-area="compute"]').click();
  check(await p.locator('#hx-p-compute').isVisible(), 'blocked WebGL: the 2D zones select');
  await p.locator('[data-an-mode="joint"]').click();
  check(await p.locator('[data-an-static-mode="joint"]').isVisible() && await p.locator('#hx-p-motor').isVisible(), 'blocked WebGL: joint mode shows the 2D joint');
  check(errors.length === 0, `blocked WebGL: no script errors ${errors.join('; ')}`);
  await ctx.close();
}

// 6. Without JavaScript: drawings, every panel, links and examples readable.
{
  const ctx = await browser.newContext({ viewport: { width: 390, height: 900 }, javaScriptEnabled: false });
  const p = await ctx.newPage();
  await p.goto(`${base}${PATH}`, { waitUntil: 'load' });
  check(await p.locator('.hx-p:visible').count() === 9, 'no JavaScript: all five areas and four joint parts are readable');
  check(await p.locator('[data-an-static-mode="body"] svg').isVisible() && await p.locator('[data-an-static-mode="joint"] svg').isVisible(), 'no JavaScript: both drawings show');
  check(!(await p.locator('[data-an-view]').isVisible()) && !(await p.locator('[data-an-tools]').isVisible()), 'no JavaScript: no empty canvas or dead controls');
  check(await p.locator('#anatomy-examples li a[href*="#RHF-"]').count() >= 10 && await p.locator('#anatomy-examples a[href="/components/cmp-act-004/"]').count() === 1, 'no JavaScript: documented examples link facts and parts');
  check(/^Exterior based on our illustration of Wandercraft's Calvin \(Calvin-40 profile\)\. Internal modules and the enlarged joint are illustrative, not documented Calvin hardware\./.test(await p.locator('.an-cap').textContent()) && await p.locator('.an-cap a[href^="/humanoids/wandercraft-calvin"]').count() === 1, 'no JavaScript: the Calvin caption and profile link are present');
  await ctx.close();
}

// 7. Links both ways and the journeys.
{
  const ctx = await browser.newContext();
  const p = await ctx.newPage();
  await p.goto(`${base}${PATH}`, { waitUntil: 'domcontentloaded' });
  const hrefs = [...new Set(await p.locator('#explore a[href^="/"]').evaluateAll((a) => a.map((x) => x.getAttribute('href'))))];
  const bad = [];
  for (const h of hrefs) { const r = await ctx.request.get(base + h.replace(/#.*$/, '')); if (r.status() !== 200) bad.push(`${h} ${r.status()}`); }
  check(bad.length === 0, `${hrefs.length} links of the section answer 200 ${bad.join(', ')}`);
  check(hrefs.some((h) => h.startsWith('/wiki/')) && hrefs.some((h) => /\?fam=reducer#catalogue/.test(h)), 'the section links the Wiki and the filtered catalogue');
  for (const slug of ['rotary-actuator', 'strain-wave-gearing', 'computer-vision']) {
    await p.goto(`${base}/wiki/${slug}/`, { waitUntil: 'domcontentloaded' });
    check(await p.locator('.wiki-anatomy a[href="/components/#anatomy"]').count() === 1, `/wiki/${slug}/ links back to the anatomy`);
  }
  const pages = JSON.parse(readFileSync(join(root, 'data/pages.json'), 'utf8')).robots;
  for (const id of ['67', '6']) {
    await p.goto(base + pages[id], { waitUntil: 'domcontentloaded' });
    check(await p.locator('#hardware a[href="/components/#anatomy"]').count() === 1 && /internal parts are generic teaching drawings and do not show this robot's internals/.test(await p.locator('#hardware').textContent()), `${pages[id]}: Internal hardware links the anatomy without claiming this robot's internals`);
    check(await p.locator('#hardware').count() === 1 && await p.locator('#components').count() <= 1, `${pages[id]}: #hardware and #components anchors kept`);
  }
  await p.goto(base + pages['67'], { waitUntil: 'domcontentloaded' });
  check(await p.locator('#RHF-010 a[href="/components/cmp-act-004/"]').count() === 1, 'Reachy 2: the fact links Orbita 3D');
  await p.goto(`${base}/components/cmp-act-004/`, { waitUntil: 'domcontentloaded' });
  check(await p.locator(`a[href="${pages['67']}#RHF-010"]`).count() === 1, 'Orbita 3D links back to the Reachy 2 fact');
  // Smoke: ROI, Safety, Simulators.
  for (const [path, sel] of [['/deployments/', '#economics'], ['/deployments/safety/', 'h1'], ['/simulators/', 'h1']]) {
    const r = await p.goto(base + path, { waitUntil: 'domcontentloaded' });
    check(r.status() === 200 && await p.locator(sel).count() > 0, `smoke ${path}`);
  }
  await ctx.close();
}

await browser.close();
if (server) server.close();
const failed = results.filter(([ok]) => !ok).length;
console.log(`Anatomy verification ${failed ? 'FAILED' : 'passed'}: ${results.length - failed}/${results.length} checks at ${base}.`);
process.exit(failed ? 1 : 0);
