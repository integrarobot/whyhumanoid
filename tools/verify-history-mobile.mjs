#!/usr/bin/env node
// Deployment case history in the app, in a real browser at phone width (1 Dec 2026). Read-only and offline: it serves
// server/public/index.html with a synthetic API (fx_ ids, example values) and drives the system Chrome through the
// DevTools protocol, without extra packages. At 320 x 640 it checks the What changed filter form (each label above its
// control, controls at least 44 px tall, no horizontal overflow); at 320, 390, 768 and 1440 px, as a subscriber, that the
// explorer and case headings and a late milestone sit below the sticky header after navigation, the explorer's case
// history link, the in-case permalink and a reload. Run: node tools/verify-history-mobile.mjs   (CHROME=<path> to choose the browser)
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const CHROME = process.env.CHROME || ['/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser'].find((p) => { try { readFileSync(p); return true; } catch { return false; } });
if (!CHROME) { console.error('No Chrome found: set CHROME=<path>.'); process.exit(1); }
const html = readFileSync(new URL('../server/public/index.html', import.meta.url), 'utf8');
const js = readFileSync(new URL('../server/public/premium.js', import.meta.url), 'utf8');

// Synthetic API: one case with six milestones whose subscriber summaries and limitations have realistic lengths, so the
// last milestone sits far down the page; thirty Deployments records. Signed in as a subscriber when the page stores a
// session (the stub's cookie jar), else a visitor.
const LONG = (i) => `Synthetic summary ${i}. ` + 'The operator reported a further stage of the pilot, with the same robot model, at the same site, and the source describes the scope of the work in general terms without figures. '.repeat(5);
const LIMIT = 'Synthetic limitations: the source is the vendor; no customer confirmation; the number of robots is not stated; planned expansion is stated as planned. '.repeat(3);
const updates = Array.from({ length: 6 }, (_, i) => ({ id: `du_f0000000000${i + 1}`, update_id: `du_f0000000000${i + 1}`, deployment_id: 'fx_dep_1', change_types: [i % 2 ? 'reported_results' : 'additional_evidence'], record_ids: [`fx_record_id_${i}`], source_publication_dates: [`2025-0${i + 1}-15`], origin: i === 5 ? 'product_update' : 'historical_backfill', first_published_at: i === 5 ? '2026-12-03T09:00:00.000Z' : null }));
const full = updates.map((u, i) => ({ ...u, summary: LONG(i + 1), limitations: LIMIT, previous_record_ids: i ? [`fx_record_id_${i - 1}`] : [], event_date: null, event_date_basis: 'not_established_for_this_group', order: 'clear' }));
const rows = Array.from({ length: 30 }, (_, i) => ({ id: `fx_row_${i}`, record_id: `fx_record_id_${i}`, deployment_id: i < 6 ? 'fx_dep_1' : `fx_dep_${i}`, organization_name: `Fx Org ${i}`, manufacturer: 'FxLab', robot_model: 'FxBot', source_publisher: 'Example News', publication_date: '2025' }));
const MOCK = `<script>
(() => {
  const rows = ${JSON.stringify(rows)};
  const pub = ${JSON.stringify(updates)};
  const full = ${JSON.stringify(full)};
  // The session is an HttpOnly cookie the page cannot read (security CY-06); the test marks the stub's cookie jar here.
  const sub = () => Boolean(localStorage.getItem('wh_test_cookie_jar'));
  const reply = (body, status = 200) => Promise.resolve({ status, json: async () => body });
  window.fetch = (url, opts = {}) => {
    const path = String(url).replace(/^https?:\\/\\/[^/]+/, '');
    if (path === '/v1/datasets') return reply({ datasets: [{ id: 'deployments', title: 'Deployments', description: 'fx' }, { id: 'deployment-updates', title: 'Deployments: case history updates', description: 'fx' }] });
    if (path === '/v1/billing/plan') return reply({ plan: { price: 'US$100 per year' }, checkout_available: true });
    if (path === '/v1/me') return sub() ? reply({ email: 'a@example.com', access: { active: true, status: 'active', current_period_end: 1893456000 }, checkout_available: true, billing_portal: true }) : reply({ error: 'authentication_required' }, 401);
    if (path.startsWith('/v1/datasets/deployments/preview')) return reply({ rows, total_rows: rows.length, preview_rows: 'all', public_fields: Object.keys(rows[0]), dataset: { id: 'deployments' } });
    if (path.startsWith('/v1/datasets/deployments?')) return reply({ rows, total: rows.length, dataset: { id: 'deployments' } });
    if (path.startsWith('/v1/datasets/deployment-updates')) {
      const p = new URLSearchParams(path.split('?')[1] || '');
      const isFull = !path.includes('/preview');
      const list = isFull ? full : pub;
      const one = p.get('deployment_id');
      return reply({ rows: [...list].reverse(), total: list.length, limit: 25, offset: 0, filters: Object.fromEntries(p),
        ...(one ? { case: { deployment_id: one, coverage: { key: 'reviewed', label: 'History reviewed (6 milestones)' }, latest: { established: true, candidates: [pub[5]] } } } : {}),
        ...(isFull && one ? { history: { milestones: full, undated: [], latest: { established: true, update_ids: [pub[5].update_id] }, order: 'By source publication interval, then update_id.' } } : {}) });
    }
    if (path.startsWith('/v1/relations')) return reply({ scope: sub() ? 'full' : 'preview', robots: [], companies: [], records: [], coverage: {} });
    return reply({ rows: [], total_rows: 0 });
  };
})();
</script>`;
const page = html.replace(/<script[^>]*src="[^"]*premium.js"[^>]*><\/script>/, `${MOCK}<script src="/premium.js"></script>`);
const server = createServer((req, res) => {
  if (req.url.startsWith('/premium.js')) return res.writeHead(200, { 'content-type': 'text/javascript' }).end(js);
  if (req.url === '/' || req.url.startsWith('/?')) return res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }).end(page);
  return res.writeHead(404).end();
});
await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
const BASE = `http://127.0.0.1:${server.address().port}/`;

// A minimal DevTools protocol client.
const profile = mkdtempSync(join(tmpdir(), 'wh-chrome-'));
const chrome = spawn(CHROME, ['--headless=new', '--no-sandbox', '--disable-gpu', '--no-first-run', `--user-data-dir=${profile}`, '--remote-debugging-port=0', 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
const wsUrl = await new Promise((ok, ko) => {
  let buf = '';
  chrome.stderr.on('data', (d) => { buf += d; const m = /DevTools listening on (ws:\/\/\S+)/.exec(buf); if (m) ok(m[1]); });
  chrome.on('exit', () => ko(new Error(`Chrome exited: ${buf.slice(0, 400)}`)));
  setTimeout(() => ko(new Error('Chrome did not start')), 20000);
});
const ws = new WebSocket(wsUrl);
await new Promise((ok) => ws.addEventListener('open', ok, { once: true }));
let seq = 0;
const pending = new Map();
ws.addEventListener('message', (e) => { const m = JSON.parse(e.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } });
const send = (method, params = {}, sessionId) => new Promise((ok, ko) => { const id = ++seq; pending.set(id, (m) => (m.error ? ko(new Error(`${method}: ${m.error.message}`)) : ok(m.result))); ws.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) })); });
const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
const cdp = (m, p) => send(m, p, sessionId);
const evaluate = async (expr) => (await cdp('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true })).result.value;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const failures = [];
const check = (ok, msg) => { if (!ok) failures.push(msg); };
try {
  const visible = (sel) => evaluate(`(() => { const h = document.querySelector('header').getBoundingClientRect().bottom; const r = document.querySelector(${JSON.stringify(sel)})?.getBoundingClientRect(); return r ? { top: Math.round(r.top), header: Math.round(h), inView: r.top >= h - 1 && r.top < innerHeight - 20 } : null; })()`);
  const settle = () => wait(900);
  const LAST = 'du_f00000000006';
  const go = async (url) => { await cdp('Page.navigate', { url }); await wait(1500); };
  await cdp('Emulation.setDeviceMetricsOverride', { width: 320, height: 640, deviceScaleFactor: 2, mobile: true });
  // Visitor: the filter form at 320 px.
  await go(`${BASE}#deployment-updates`);
  // The first load can take longer than the fixed wait on a busy machine: wait for the form itself, up to 15 s.
  for (let i = 0; i < 60 && !(await evaluate("Boolean(document.querySelector('#upd-f select'))")); i += 1) await wait(250);
  const form = await evaluate(`(() => {
    const out = { labels: [], overflow: document.documentElement.scrollWidth - innerWidth };
    for (const l of document.querySelectorAll('#upd-f label:not(.upd-check)')) {
      const t = l.querySelector('.lbl').getBoundingClientRect(), c = l.querySelector('input, select').getBoundingClientRect();
      out.labels.push({ name: l.querySelector('input, select').name, above: t.bottom <= c.top + 1, height: Math.round(c.height), inside: c.left >= 0 && c.right <= innerWidth });
    }
    out.check = Math.round(document.querySelector('#upd-f .upd-check').getBoundingClientRect().height);
    out.buttons = [...document.querySelectorAll('#upd-f .upd-act > *')].map((x) => Math.round(x.getBoundingClientRect().height));
    out.scheme = getComputedStyle(document.querySelector('#upd-f select')).colorScheme;
    return out;
  })()`);
  check(form.labels.length === 9, `form: ${form.labels.length} labelled controls, expected 9`);
  for (const l of form.labels) {
    check(l.above, `form: the label of ${l.name} is not above its control`);
    check(l.height >= 44, `form: ${l.name} is ${l.height}px tall, below 44`);
    check(l.inside, `form: ${l.name} overflows the screen`);
  }
  check(form.check >= 44, `form: the checkbox row is ${form.check}px tall`);
  check(form.buttons.every((h) => h >= 44), `form: an action is below 44px (${form.buttons.join(', ')})`);
  check(form.overflow <= 1, `form: horizontal overflow of ${form.overflow}px`);
  check(/dark/.test(form.scheme), `form: controls are not in the dark colour scheme (${form.scheme})`);
  // Subscriber, at four widths: headings and a late milestone (after five long summaries) below the sticky header.
  await evaluate("localStorage.setItem('wh_test_cookie_jar', '1')");
  for (const [w, h] of [[320, 640], [390, 844], [768, 1024], [1440, 900]]) {
    const at = `${w}px`;
    await cdp('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: w < 700 });
    await go(`${BASE}#deployments`);
    await evaluate('scrollTo(0, document.documentElement.scrollHeight)');
    await evaluate("location.hash = '#deployment-updates'");
    await settle();
    check((await visible('#db-title'))?.inView, `${at}: the explorer heading is hidden after navigation (${JSON.stringify(await visible('#db-title'))})`);
    // The explorer's "Case history" link of the last milestone.
    await evaluate(`document.querySelector('a.db-open[href="#case/fx_dep_1/${LAST}"]').click()`);
    await settle();
    const fromExplorer = await visible(`#m-${LAST}`);
    check(fromExplorer?.inView, `${at}: the milestone is not visible after the explorer link (${JSON.stringify(fromExplorer)})`);
    check(await evaluate(`document.activeElement?.id === 'm-${LAST}' && document.activeElement.classList.contains('upd-hl')`), `${at}: the milestone is not highlighted and focused`);
    // The permalink inside the case, from the top of the page.
    await evaluate("location.hash = '#case/fx_dep_1'");
    await settle();
    check((await visible('#db-title'))?.inView, `${at}: the case heading is hidden after navigation (${JSON.stringify(await visible('#db-title'))})`);
    await evaluate('scrollTo(0, 0)');
    await evaluate(`document.querySelector('#m-${LAST} a.upd-perma').click()`);
    await settle();
    const fromPerma = await visible(`#m-${LAST}`);
    check(fromPerma?.inView, `${at}: the milestone is not visible after its permalink (${JSON.stringify(fromPerma)})`);
    // A reload of the milestone address (a new tab works the same way).
    await cdp('Page.reload', {});
    await wait(1800);
    const reloaded = await visible(`#m-${LAST}`);
    check(reloaded?.inView && await evaluate(`document.getElementById('m-${LAST}').classList.contains('upd-hl')`), `${at}: the milestone is not visible and highlighted after reload (${JSON.stringify(reloaded)})`);
    check(await evaluate('document.documentElement.scrollWidth - innerWidth') <= 1, `${at}: horizontal overflow in the case view`);
  }
} finally {
  ws.close();
  chrome.kill();
  server.close();
  await wait(300);
  rmSync(profile, { recursive: true, force: true });
}
if (failures.length) {
  console.error(`History app check FAILED:\n- ${failures.join('\n- ')}`);
  process.exit(1);
}
console.log('History app check passed: at 320 px every filter label sits above its control, controls and actions are at least 44 px, dark, no horizontal overflow; at 320, 390, 768 and 1440 px the explorer and case headings and a late milestone (after five long summaries) sit below the sticky header after navigation, the explorer link, the permalink and a reload.');
process.exit(0);
