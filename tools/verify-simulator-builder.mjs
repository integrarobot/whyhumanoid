// Robot Simulator Builder page in a real browser: published CSP, download, widths, keyboard. Run: node tools/verify-simulator-builder.mjs [--base https://whyhumanoid.com] [--out folder]
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, statSync } from 'node:fs';
import { extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
const repo = fileURLToPath(new URL('../', import.meta.url)).replace(/\/$/, ''), arg = (n) => (process.argv.includes(n) ? process.argv[process.argv.indexOf(n) + 1] : null), out = arg('--out');
const { chromium } = createRequire(join(repo, 'tools/package.json'))('playwright');
const policy = JSON.parse(readFileSync(join(repo, 'ops/security/csp-policy.json'))).simulators.policy, release = JSON.parse(readFileSync(join(repo, 'tools/simulators/builder/releases.json'))).releases[0];
const types = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.mjs': 'text/javascript', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.zip': 'application/zip', '.woff2': 'font/woff2', '.json': 'application/json' };
const server = createServer((req, res) => { let p = resolve(repo, `.${new URL(req.url, 'http://local.invalid').pathname}`); if (!p.startsWith(repo) || !existsSync(p)) return void res.writeHead(404).end(); if (statSync(p).isDirectory()) p = join(p, 'index.html'); if (!existsSync(p)) return void res.writeHead(404).end(); res.writeHead(200, { 'content-type': types[extname(p)] ?? 'application/octet-stream', 'content-security-policy': policy }); res.end(readFileSync(p)); });
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const base = arg('--base') ?? `http://127.0.0.1:${server.address().port}`, browser = await chromium.launch(), errors = []; let failed = 0;
const check = (ok, label, detail) => { if (!ok) failed++; console.log(ok ? 'PASS' : 'FAIL', label, detail === undefined ? '' : JSON.stringify(detail)); };
if (out) mkdirSync(out, { recursive: true });
try {
  const page = await browser.newPage({ acceptDownloads: true, viewport: { width: 1280, height: 800 } });
  page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (m.type() === 'error' && /Content.Security.Policy|builder/i.test(m.text())) errors.push(m.text()); });
  await page.goto(`${base}/simulators/builder/`, { waitUntil: 'load' });
  check(await page.locator('h1').innerText() === 'Create your own robot simulator', 'the page opens with its title');
  const event = page.waitForEvent('download'); await page.locator('.builder-hero [data-builder-download]').focus(); await page.keyboard.press('Enter');
  const bytes = readFileSync(await (await event).path());
  check(bytes.length === release.bytes && createHash('sha256').update(bytes).digest('hex') === release.sha256, 'the keyboard starts the download and its SHA-256 is the published one', { bytes: bytes.length });
  for (const width of [320, 375, 768, 1280, 1920]) {
    await page.setViewportSize({ width, height: 900 });
    for (const img of await page.locator('article img').all()) await img.scrollIntoViewIfNeeded();
    await page.waitForFunction(() => [...document.querySelectorAll('article img')].every((i) => i.complete && i.naturalWidth));
    const state = await page.evaluate(() => ({ overflow: document.documentElement.scrollWidth - innerWidth, small: [...document.querySelectorAll('article .builder-actions a, article li > a, article .builder-hash > a')].filter((a) => a.getBoundingClientRect().height < 24).map((a) => a.textContent) }));
    check(state.overflow <= 0 && !state.small.length, `${width} px: no sideways scroll, images loaded, links of 24 px or more`, state);
    if (out && [375, 1280].includes(width)) await page.screenshot({ path: join(out, `builder-${width}.png`), fullPage: true });
  }
  await page.setViewportSize({ width: 320, height: 800 });
  const table = page.locator('.builder-table').first(); await table.focus(); check(await table.evaluate((e) => document.activeElement === e), 'a wide table can be reached with the keyboard');
  await page.setViewportSize({ width: 1280, height: 800 }); await page.goto(`${base}/simulators/`, { waitUntil: 'load' });
  await page.locator('.simulator-jumps a[href="#create-your-own"]').click();
  check(await page.locator('#create-your-own').evaluate((e) => { const r = e.getBoundingClientRect(); return r.top < innerHeight && r.bottom > 0; }), 'the Simulators menu leads to the entry');
  if (out) await page.locator('#create-your-own').screenshot({ path: join(out, 'landing-entry.png') });
  await page.locator('#create-your-own a[href="/simulators/builder/"]').click(); await page.waitForURL('**/simulators/builder/'); check(true, 'the entry leads to the page');
  check(!errors.length, 'no page errors', errors);
} catch (e) { check(false, 'the check finished', e.message); } finally { await browser.close(); await new Promise((r) => server.close(r)); }
process.exit(failed ? 1 : 0);
