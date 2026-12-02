#!/usr/bin/env node
// Why Humanoid? Daily signup in a real browser (2 Dec 2026), against a local copy (served by this script) or production:
//
//   node tools/verify-daily-signup.mjs                                  local copy of the repository
//   node tools/verify-daily-signup.mjs --base https://whyhumanoid.com   production, read-only
//   add --shots <dir> to save screenshots (2x)
//
// Every request to /v1/ is intercepted (page.route): nothing reaches the Worker, no email is sent and no subscription is
// recorded. Checks, on the home page at 1440 x 900 and 390 x 844, with JavaScript on and off: one form, its native
// same-origin post, the unchecked required consent and the hidden honeypot; no duplicate IDs and no horizontal overflow;
// on the desktop the whole form beside the introduction and inside the first screen; on the phone the form right after
// the introduction and before search; the Tab order (email, consent, Subscribe, the sample link, the privacy link, then
// search); an intercepted 202 shows the success state, an intercepted error keeps the typed address; without JavaScript
// the browser posts the form itself. /news/ keeps its own form, script and behaviour. Prints one line per failed check.
import { createServer } from 'node:http';
import { readFileSync, existsSync, statSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CONSENT_TEXT, CONSENT_VERSION, SUBSCRIBE_API_PATH } from '../server/src/newsletter/consent.js';

const { chromium } = createRequire(import.meta.url)('playwright');
const root = fileURLToPath(new URL('../', import.meta.url));
const arg = (n, d = null) => (process.argv.includes(n) ? process.argv[process.argv.indexOf(n) + 1] : d);
const SHOTS = arg('--shots');
if (SHOTS) mkdirSync(SHOTS, { recursive: true });

let server = null;
let BASE = arg('--base');
if (!BASE) {
  const types = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.jpg': 'image/jpeg' };
  server = createServer((req, res) => {
    const p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (p.includes('..') || p.startsWith('/v1/')) { res.writeHead(p.startsWith('/v1/') ? 501 : 400); return res.end(); }
    let f = join(root, p);
    if (existsSync(f) && statSync(f).isDirectory()) f = join(f, 'index.html');
    if (!existsSync(f)) { res.writeHead(404); return res.end('not found'); }
    res.writeHead(200, { 'content-type': types[extname(f)] ?? 'application/octet-stream' });
    res.end(readFileSync(f));
  });
  await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
  BASE = `http://127.0.0.1:${server.address().port}`;
}
BASE = BASE.replace(/\/$/, '');

const failures = [];
let passed = 0;
const check = (ok, msg) => { if (ok) passed += 1; else { failures.push(msg); console.log(`FAIL ${msg}`); } };

const browser = await chromium.launch();
const errors = [];
// Every /v1/ request is answered here. `reply` decides the response; each request is recorded.
async function open(path, { width, height, js = true, reply = null, scale = 1 }) {
  const phone = width <= 430;
  const ctx = await browser.newContext({ viewport: { width, height }, javaScriptEnabled: js, deviceScaleFactor: scale, hasTouch: phone, isMobile: phone });
  const page = await ctx.newPage();
  const posts = [];
  // Other /v1/ reads of the page (the visit counter on the Worker host) are refused and not recorded.
  await page.route('**/v1/**', async (route) => {
    const req = route.request();
    if (new URL(req.url()).pathname !== SUBSCRIBE_API_PATH) return route.abort('blockedbyclient');
    posts.push({ url: req.url(), method: req.method(), type: req.headers()['content-type'] ?? '', body: req.postData() ?? '' });
    if (reply) return reply(route);
    return route.fulfill({ status: 503, contentType: 'application/json', body: '{"error":"intercepted"}' });
  });
  page.on('pageerror', (e) => errors.push(`${path}: ${e.message}`));
  await page.goto(BASE + path, { waitUntil: 'load' });
  return { page, ctx, posts };
}

const structure = (page) => page.evaluate(({ action }) => {
  const forms = [...document.querySelectorAll('form')].filter((f) => f.querySelector('input[name="consent"]'));
  const ids = [...document.querySelectorAll('[id]')].map((e) => e.id);
  const dup = ids.filter((id, i) => ids.indexOf(id) !== i);
  const f = document.getElementById('ds-form');
  const consent = document.getElementById('ds-consent');
  const trap = document.querySelector('.ds-trap input[name="website"]');
  const tb = trap?.closest('.ds-trap').getBoundingClientRect();
  return {
    forms: forms.length,
    dup: [...new Set(dup)],
    action: f?.getAttribute('action') === action && f?.method === 'post',
    consent: !!consent && consent.required && !consent.checked && !consent.defaultChecked,
    label: document.querySelector('label[for="ds-consent"]')?.textContent,
    version: f?.querySelector('input[name="consent_version"]')?.value,
    email: document.getElementById('ds-email')?.required && document.getElementById('ds-email')?.type === 'email',
    trap: !!trap && trap.tabIndex === -1 && trap.closest('[aria-hidden="true"]') !== null && tb.width <= 1 && tb.height <= 1,
    overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
  };
}, { action: SUBSCRIBE_API_PATH });

function checkStructure(s, tag) {
  check(s.forms === 1, `${tag}: exactly one signup form (${s.forms})`);
  check(s.dup.length === 0, `${tag}: no duplicate IDs (${s.dup.join(', ')})`);
  check(s.action, `${tag}: the form posts to ${SUBSCRIBE_API_PATH}`);
  check(s.consent, `${tag}: consent required and unchecked`);
  check(s.label === CONSENT_TEXT, `${tag}: consent label is the recorded text`);
  check(s.version === CONSENT_VERSION, `${tag}: consent version ${CONSENT_VERSION}`);
  check(s.email, `${tag}: required email field`);
  check(s.trap, `${tag}: honeypot hidden, out of the Tab order and from assistive technology`);
  check(s.overflow <= 0, `${tag}: no horizontal overflow (${s.overflow} px)`);
}

const box = (page, sel) => page.evaluate((s) => { const r = document.querySelector(s)?.getBoundingClientRect(); return r && { top: r.top + scrollY, bottom: r.bottom + scrollY, left: r.left, right: r.right }; }, sel);
const focusId = (page) => page.evaluate(() => { const a = document.activeElement; return a.id || (a.classList.contains('ds-sample') ? 'sample' : a.getAttribute('href') === '/privacy/' ? 'privacy' : `${a.tagName}:${a.getAttribute('href') ?? ''}`); });

const VIEWS = [['desktop', 1440, 900], ['mobile', 390, 844]];
for (const [name, width, height] of VIEWS) {
  for (const js of [true, false]) {
    const tag = `home ${name} ${js ? 'JS' : 'no-JS'}`;
    const { page, ctx } = await open('/', { width, height, js, scale: SHOTS && js ? 2 : 1 });
    await page.waitForTimeout(400);
    checkStructure(await structure(page), tag);
    const intro = await box(page, '.hero-text');
    const lede = await box(page, '.hero .lede');
    const ds = await box(page, '#daily-signup');
    const submit = await box(page, '#ds-submit');
    const search = await box(page, '.hero .search');
    check(await page.evaluate(() => (() => { let n = document.querySelector('.hero-text').nextElementSibling; while (n && /^(LINK|SCRIPT|STYLE)$/.test(n.tagName)) n = n.nextElementSibling; return n?.id === 'daily-signup'; })()), `${tag}: the form follows the introduction in the document`);
    check(await page.evaluate(() => !!(document.getElementById('daily-signup').compareDocumentPosition(document.getElementById('q')) & Node.DOCUMENT_POSITION_FOLLOWING)), `${tag}: search comes after the form in the document`);
    if (name === 'desktop') {
      check(ds.left >= intro.right, `${tag}: the form sits beside the introduction`);
      check(ds.top < lede.bottom && submit.bottom <= height, `${tag}: the whole form, Subscribe included, is in the first screen (${Math.round(submit.bottom)} of ${height})`);
      check(search.top >= lede.bottom, `${tag}: search stays below the introduction`);
    } else {
      check(ds.top >= lede.bottom && ds.top - lede.bottom <= 60, `${tag}: the form starts right after the introduction (${Math.round(ds.top - lede.bottom)} px gap)`);
      check(ds.bottom <= search.top, `${tag}: the form ends before search`);
      check((await box(page, '#ds-email')).bottom <= height, `${tag}: the email field is in the first screen`);
    }
    // Tab order from the introduction: start the sequential navigation at the heading.
    await page.click('.hero h1', { position: { x: 5, y: 5 } });
    const order = [];
    for (let i = 0; i < 6; i += 1) { await page.keyboard.press('Tab'); order.push(await focusId(page)); }
    check(JSON.stringify(order) === JSON.stringify(['ds-email', 'ds-consent', 'ds-submit', 'sample', 'privacy', 'q']), `${tag}: Tab order email, consent, Subscribe, sample, privacy, search (${order.join(', ')})`);
    check(await page.getAttribute('.ds-sample', 'href') === '/news/#daily-briefing', `${tag}: See a sample links to the sample on /news/`);
    if (SHOTS && js) {
      if (name === 'desktop') await page.screenshot({ path: join(SHOTS, 'home-desktop-1440.png') });
      else {
        await page.evaluate(() => scrollTo(0, 0));
        await page.screenshot({ path: join(SHOTS, 'home-mobile-390-top.png') });
        await page.evaluate(() => { const r = document.getElementById('daily-signup').getBoundingClientRect(); scrollTo(0, r.top + scrollY - 70); });
        await page.waitForTimeout(150);
        await page.screenshot({ path: join(SHOTS, 'home-mobile-390-form.png') });
        await page.evaluate(() => { const r = document.getElementById('daily-signup').getBoundingClientRect(); scrollTo(0, r.bottom + scrollY - 260); });
        await page.waitForTimeout(150);
        await page.screenshot({ path: join(SHOTS, 'home-mobile-390-after-form.png') });
      }
    }
    await ctx.close();
  }
}

// Behaviour with JavaScript, on the home page and on /news/: success, a server error and a network failure.
const json = (status, body) => (route) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
for (const path of ['/', '/news/']) {
  for (const [name, width, height] of VIEWS) {
    const tag = `${path} ${name}`;
    {
      const { page, ctx, posts } = await open(path, { width, height, reply: json(202, { ok: true }) });
      if (path === '/news/') checkStructure(await structure(page), `${tag} JS`);
      await page.click('#ds-submit');
      check(posts.length === 0, `${tag}: nothing is sent without an address and consent`);
      await page.fill('#ds-email', 'reader@example.test');
      await page.click('#ds-submit');
      check(posts.length === 0, `${tag}: nothing is sent without consent`);
      await page.check('#ds-consent');
      await page.click('#ds-submit');
      await page.waitForFunction(() => document.getElementById('ds-status').dataset.state === 'success', null, { timeout: 5000 }).catch(() => {});
      const st = await page.evaluate(() => ({ state: document.getElementById('ds-status').dataset.state, text: document.getElementById('ds-status').textContent, email: document.getElementById('ds-email').value, consent: document.getElementById('ds-consent').checked, focus: document.activeElement.id }));
      check(st.state === 'success' && /^Check your inbox/.test(st.text), `${tag}: an intercepted 202 shows the success state (${st.state}: ${st.text})`);
      check(st.email === '' && !st.consent && st.focus === 'ds-status', `${tag}: after success the field and the box are cleared and focus moves to the message`);
      const body = posts[0] ? JSON.parse(posts[0].body) : {};
      check(posts.length === 1 && posts[0].method === 'POST' && new URL(posts[0].url).pathname === SUBSCRIBE_API_PATH && /application\/json/.test(posts[0].type), `${tag}: one same-origin JSON POST`);
      check(body.email === 'reader@example.test' && body.consent === true && body.consent_version === CONSENT_VERSION && body.website === '', `${tag}: the request carries the address, consent, version and an empty honeypot`);
      if (SHOTS && path === '/' && name === 'desktop') await page.locator('#daily-signup').screenshot({ path: join(SHOTS, 'home-desktop-success.png') });
      await ctx.close();
    }
    for (const [label, reply] of [['invalid address', json(400, { error: 'invalid_email' })], ['server error', json(500, {})], ['network failure', (route) => route.abort('failed')]]) {
      const { page, ctx } = await open(path, { width, height, reply });
      await page.fill('#ds-email', 'kept@example.test');
      await page.check('#ds-consent');
      await page.click('#ds-submit');
      await page.waitForFunction(() => document.getElementById('ds-status').dataset.state === 'error', null, { timeout: 5000 }).catch(() => {});
      const st = await page.evaluate(() => ({ state: document.getElementById('ds-status').dataset.state, email: document.getElementById('ds-email').value, disabled: document.getElementById('ds-submit').disabled }));
      check(st.state === 'error' && st.email === 'kept@example.test' && !st.disabled, `${tag}: ${label} shows an error and keeps the typed address`);
      if (SHOTS && path === '/' && name === 'mobile' && label === 'invalid address') await page.locator('#daily-signup').screenshot({ path: join(SHOTS, 'home-mobile-error.png') });
      await ctx.close();
    }
    // The honeypot path: a filled trap is sent as is, and the server decides (here, an intercepted 202).
    {
      const { page, ctx, posts } = await open(path, { width, height, reply: json(202, { ok: true }) });
      await page.fill('#ds-email', 'bot@example.test');
      await page.check('#ds-consent');
      await page.evaluate(() => { document.getElementById('ds-website').value = 'spam'; });
      await page.click('#ds-submit');
      await page.waitForTimeout(300);
      check(posts.length === 1 && JSON.parse(posts[0].body).website === 'spam', `${tag}: the honeypot value travels for the server to discard`);
      await ctx.close();
    }
  }
}

// Without JavaScript the browser posts the same form natively (intercepted, answered with a stand-in page).
for (const path of ['/', '/news/']) {
  const { page, ctx, posts } = await open(path, { width: 390, height: 844, js: false, reply: (route) => route.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html><title>intercepted</title><p>intercepted</p>' }) });
  await page.fill('#ds-email', 'native@example.test');
  await page.click('#ds-submit');
  check(posts.length === 0, `${path} no-JS: the browser requires the consent box before posting`);
  await page.check('#ds-consent');
  await Promise.all([page.waitForURL('**/v1/newsletter/subscribe', { timeout: 5000 }).catch(() => {}), page.click('#ds-submit')]);
  const form = new URLSearchParams(posts[0]?.body ?? '');
  check(posts.length === 1 && posts[0].method === 'POST' && /application\/x-www-form-urlencoded/.test(posts[0].type) && new URL(posts[0].url).pathname === SUBSCRIBE_API_PATH, `${path} no-JS: native same-origin form POST`);
  check(form.get('email') === 'native@example.test' && form.get('consent') === 'yes' && form.get('consent_version') === CONSENT_VERSION && form.get('website') === '', `${path} no-JS: the posted fields`);
  await ctx.close();
}

await browser.close();
server?.close();
check(errors.length === 0, `no script errors (${errors.join(' | ')})`);
console.log(`${passed} passed, ${failures.length} failed`);
process.exitCode = failures.length ? 1 : 0;
