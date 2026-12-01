#!/usr/bin/env node
// Deployment case history in the app, in a real browser at phone width (1 Dec 2026). Read-only and offline: it serves
// server/public/index.html with a synthetic API (fx_ ids, example values) and drives the system Chrome through the
// DevTools protocol, without extra packages. At 320 x 640 it checks the What changed filter form (each label above its
// control, controls at least 44 px tall, no horizontal overflow) and that the case and milestone headings sit below the
// sticky header after navigation. Run: node tools/verify-history-mobile.mjs   (CHROME=<path> to choose the browser)
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const CHROME = process.env.CHROME || ['/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser'].find((p) => { try { readFileSync(p); return true; } catch { return false; } });
if (!CHROME) { console.error('No Chrome found: set CHROME=<path>.'); process.exit(1); }
const html = readFileSync(new URL('../server/public/index.html', import.meta.url), 'utf8');
const js = readFileSync(new URL('../server/public/premium.js', import.meta.url), 'utf8');

// Synthetic API: two milestones of one case, many records so the page is long enough to scroll.
const pub = (i, o) => ({ id: `du_f0000000000${i}`, update_id: `du_f0000000000${i}`, deployment_id: 'fx_dep_1', change_types: [i === 1 ? 'additional_evidence' : 'reported_results'], record_ids: [`fx_record_id_${i}`], source_publication_dates: [i === 1 ? '2025' : '2025-06-01'], origin: o, first_published_at: o === 'product_update' ? '2026-12-03T09:00:00.000Z' : null });
const rows = Array.from({ length: 30 }, (_, i) => ({ id: `fx_row_${i}`, record_id: `fx_record_id_${i}`, deployment_id: i < 2 ? 'fx_dep_1' : `fx_dep_${i}`, organization_name: `Fx Org ${i}`, manufacturer: 'FxLab', robot_model: 'FxBot', source_publisher: 'Example News', publication_date: '2025' }));
const MOCK = `<script>
(() => {
  const rows = ${JSON.stringify(rows)};
  const updates = [${JSON.stringify(pub(2, 'product_update'))}, ${JSON.stringify(pub(1, 'historical_backfill'))}];
  const reply = (body, status = 200) => Promise.resolve({ status, json: async () => body });
  window.fetch = (url) => {
    const path = String(url).replace(/^https?:\\/\\/[^/]+/, '');
    if (path === '/v1/datasets') return reply({ datasets: [{ id: 'deployments', title: 'Deployments', description: 'fx' }, { id: 'deployment-updates', title: 'Deployments: case history updates', description: 'fx' }] });
    if (path === '/v1/billing/plan') return reply({ plan: { price: 'US$100 per year' }, checkout_available: true });
    if (path.startsWith('/v1/datasets/deployments/preview')) return reply({ rows, total_rows: rows.length, preview_rows: 'all', public_fields: Object.keys(rows[0]), dataset: { id: 'deployments' } });
    if (path.startsWith('/v1/datasets/deployment-updates')) {
      const p = new URLSearchParams(path.split('?')[1] || '');
      const latest = { established: false, candidates: [updates[1], updates[0]] };
      return reply({ rows: updates, total: 2, limit: 25, offset: 0, filters: Object.fromEntries(p), ...(p.get('deployment_id') ? { case: { deployment_id: 'fx_dep_1', coverage: { key: 'reviewed', label: 'History reviewed (2 milestones)' }, latest } } : {}) });
    }
    if (path.startsWith('/v1/relations')) return reply({ scope: 'preview', robots: [], companies: [], records: [], coverage: {} });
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
  await cdp('Emulation.setDeviceMetricsOverride', { width: 320, height: 640, deviceScaleFactor: 2, mobile: true });
  await cdp('Page.navigate', { url: `${BASE}#deployment-updates` });
  await wait(1500);
  const form = await evaluate(`(() => {
    const out = { labels: [], overflow: document.documentElement.scrollWidth - innerWidth };
    for (const l of document.querySelectorAll('#upd-f label:not(.upd-check)')) {
      const t = l.querySelector('.lbl').getBoundingClientRect(), c = l.querySelector('input, select').getBoundingClientRect();
      out.labels.push({ name: l.querySelector('input, select').name, above: t.bottom <= c.top + 1, height: Math.round(c.height), inside: c.left >= 0 && c.right <= innerWidth });
    }
    const chk = document.querySelector('#upd-f .upd-check').getBoundingClientRect();
    out.check = Math.round(chk.height);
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
  // Navigation from far down the page: the case heading and the milestone sit below the sticky header.
  const visible = (sel) => evaluate(`(() => { const h = document.querySelector('header').getBoundingClientRect().bottom; const r = document.querySelector(${JSON.stringify(sel)})?.getBoundingClientRect(); return r ? { top: Math.round(r.top), header: Math.round(h), inView: r.top >= h - 1 && r.top < innerHeight } : null; })()`);
  await evaluate('scrollTo(0, document.documentElement.scrollHeight)');
  await evaluate("location.hash = '#case/fx_dep_1'");
  await wait(1000);
  const head = await visible('#db-title');
  check(head?.inView, `navigation: the case heading is hidden (${JSON.stringify(head)})`);
  await evaluate('scrollTo(0, 0)');
  await evaluate("location.hash = '#case/fx_dep_1/du_f00000000001'");
  await wait(1000);
  const ms = await visible('#m-du_f00000000001');
  check(ms?.inView, `navigation: the milestone is hidden under the header (${JSON.stringify(ms)})`);
  check(await evaluate("document.activeElement?.id === 'm-du_f00000000001' && document.activeElement.classList.contains('upd-hl')"), 'navigation: the milestone is not highlighted and focused');
  // A reload of a milestone link (a new tab works the same way).
  await cdp('Page.reload', {});
  await wait(1500);
  const again = await visible('#m-du_f00000000001');
  check(again?.inView && await evaluate("document.getElementById('m-du_f00000000001').classList.contains('upd-hl')"), `reload: the milestone is not shown and highlighted (${JSON.stringify(again)})`);
  check(await evaluate('document.documentElement.scrollWidth - innerWidth') <= 1, 'case view: horizontal overflow at 320px');
} finally {
  ws.close();
  chrome.kill();
  server.close();
  await wait(300);
  rmSync(profile, { recursive: true, force: true });
}
if (failures.length) {
  console.error(`History app check at 320px FAILED:\n- ${failures.join('\n- ')}`);
  process.exit(1);
}
console.log('History app check at 320px passed: every filter label sits above its control, controls and actions are at least 44 px, no horizontal overflow, dark controls; case and milestone headings stay below the sticky header after navigation and on reload.');
process.exit(0);
