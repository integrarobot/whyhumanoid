// Real-browser check of the battery supply chain pilot (9 Dec 2026), locally or in production.
//   node tools/verify-battery.mjs                          serves this checkout on 127.0.0.1
//   node tools/verify-battery.mjs --base https://whyhumanoid.com [--shots <dir>]
// Four widths without horizontal overflow; unique DOM ids; the two scopes never share a node, so every card sits in its
// own branch map only; every card brings its one detail heading into the viewport above the sticky header, with focus,
// its source revisions, the branch rights note and every condition of its links; deep links to the design roots, the
// identified catalogue constituent, a node and relations; keyboard selection with a live status; reset; no implied
// connectors; without JavaScript every detail is readable and the reset and hints are not rendered. Entry links from
// the Energy block and the anatomy energy area, and explained back links on the anchor and context passports.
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
const page = `${base}/components/battery-supply-chain/`;
const snapshot = JSON.parse(readFileSync(join(root, 'data/components/battery-supply-chain.json'), 'utf8'));
const branchOf = new Map(snapshot.nodes.map((n) => [n.node_id, n.branch_id]));
const rightsOf = new Map(snapshot.branches.map((b) => [b.branch_id, b.rights_note]));
const anchors = snapshot.nodes.filter((n) => n.node_type === 'component_reference');
const results = [];
const check = (ok, label) => { results.push([ok, label]); if (!ok) console.log(`FAIL ${label}`); };
const browser = await chromium.launch(server || !process.env.HTTPS_PROXY ? {} : { proxy: { server: process.env.HTTPS_PROXY } });

const inView = (p, id) => p.evaluate((x) => {
  const d = document.getElementById(x);
  if (!d || !d.classList.contains('is-on')) return false;
  const r = d.getBoundingClientRect();
  return r.top < innerHeight - 40 && r.bottom > 40 && r.height > 0;
}, id);
// The selected detail heading itself is in the viewport and not covered by the sticky site header: a long detail
// whose lower part merely intersects the viewport does not count.
const headingInView = (p, id) => p.evaluate((x) => {
  const d = document.getElementById(x);
  const h = d?.querySelector('h4');
  if (!h || !d.classList.contains('is-on')) return false;
  const r = h.getBoundingClientRect();
  if (!(r.height > 0 && r.top >= 0 && r.bottom <= innerHeight)) return false;
  const hit = document.elementFromPoint(Math.min(r.left + 8, innerWidth - 1), r.top + r.height / 2);
  return !!hit && h.contains(hit);
}, id);
// The selected detail shows its source revisions, its branch rights note and every condition of its links.
const conds = new Map();
for (const r of snapshot.relations) if (r.condition) for (const n of [r.from_node_id, r.to_node_id]) conds.set(n, [...(conds.get(n) ?? []), r.condition]);
const revs = new Map(snapshot.nodes.map((n) => [n.node_id, n.sources.map((x) => x.revision)]));
const readable = (p, id) => p.evaluate(({ x, rv, cd, rn }) => {
  const d = document.getElementById(x);
  const seen = (el) => !!el && el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden';
  const srcs = [...d.querySelectorAll('.asc-srcs li')].filter(seen).map((li) => li.textContent);
  const conditions = [...d.querySelectorAll('.tsc-cond')].filter(seen).map((c) => c.textContent);
  const rights = d.querySelector('.tsc-licence');
  return seen(rights) && rights.textContent === rn && rv.every((r) => srcs.some((t) => t.includes(r))) && cd.every((c) => conditions.some((t) => t.includes(c)));
}, { x: id, rv: revs.get(id), cd: conds.get(id) ?? [], rn: rightsOf.get(branchOf.get(id)) });
const onIds = (p) => p.evaluate(() => [...document.querySelectorAll('.asc-detail.is-on')].map((d) => d.id));

for (const width of [320, 390, 768, 1440]) {
  const ctx = await browser.newContext({ viewport: { width, height: 900 } });
  const p = await ctx.newPage();
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  await p.goto(page, { waitUntil: 'load' });
  check(await p.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), `${width}px: no horizontal overflow`);
  if (width === 1440) {
    const dup = await p.evaluate(() => { const ids = [...document.querySelectorAll('[id]')].map((e) => e.id); return ids.filter((x, i) => ids.indexOf(x) !== i); });
    check(dup.length === 0, `unique DOM ids (${dup.slice(0, 3).join(', ')})`);
    check(await p.evaluate(() => document.querySelectorAll('.asc-detail').length) === snapshot.nodes.length, `${snapshot.nodes.length} node details, one each`);
    const connectors = await p.evaluate(() => [...document.querySelectorAll('.asc-map li')].filter((li) => !['none', ''].includes(getComputedStyle(li, '::after').content)).length);
    check(connectors === 0, 'no connector drawn between adjacent cards');
    // Two scopes that never mix: each node has one card, in its own branch map, and its detail in that branch.
    const place = await p.evaluate(() => [...document.querySelectorAll('.asc-branch')].flatMap((s) => [...s.querySelectorAll('a[data-asc-node]')].map((a) => [s.id, a.dataset.ascNode, !!s.querySelector(`.asc-detail[id="${a.dataset.ascNode}"]`)])));
    const misplaced = place.filter(([b, id, here]) => branchOf.get(id) !== b || !here).map(([b, id]) => `${b}/${id}`);
    check(place.length === snapshot.nodes.length && misplaced.length === 0 && new Set(place.map((x) => x[1])).size === snapshot.nodes.length, `each of ${snapshot.nodes.length} nodes has one card and its detail in its own scope (${misplaced.slice(0, 3).join(', ')})`);
  }
  // Every card, from both branches, brings its one detail heading into view with focus.
  const cards = await p.evaluate(() => [...document.querySelectorAll('.asc-branch')].flatMap((s) => [...s.querySelectorAll('a[data-asc-node]')].map((a) => [s.id, a.dataset.ascNode])));
  let bad = [];
  for (const [branch, id] of cards) {
    await p.evaluate(() => scrollTo(0, 0));
    await p.click(`#${branch}-map a[data-asc-node="${id}"]`);
    if (!(await inView(p, id)) || !(await headingInView(p, id)) || !(await readable(p, id)) || (await onIds(p)).join() !== id || await p.evaluate((x) => !document.getElementById(x).contains(document.activeElement), id)) bad.push(`${branch}/${id}`);
  }
  check(bad.length === 0, `${width}px: each of ${cards.length} cards shows its detail heading in view with focus (${bad.slice(0, 3).join(', ')})`);
  // Deep links: each design root, the identified catalogue constituent and the last node open their one detail.
  for (const id of [...snapshot.branches.map((b) => b.entry_node_id), ...anchors.map((n) => n.node_id), snapshot.nodes.at(-1).node_id]) {
    await p.goto(`${page}#${id}`, { waitUntil: 'load' });
    check((await onIds(p)).join() === id && await headingInView(p, id), `${width}px: deep link #${id} shows its heading`);
  }
  const rel = snapshot.relations[0];
  await p.goto(`${page}#${rel.relation_id}`, { waitUntil: 'load' });
  check((await onIds(p)).length === 1 && await p.evaluate((x) => { const r = document.getElementById(x).getBoundingClientRect(); return r.top < innerHeight && r.bottom > 0; }, rel.relation_id), `${width}px: deep link #${rel.relation_id} opens its node and shows the relation`);
  // A relation with its condition is readable once its node is open.
  const cond = snapshot.relations.find((r) => r.condition);
  await p.goto(`${page}#${cond.relation_id}`, { waitUntil: 'load' });
  check(await p.evaluate((x) => { const li = document.getElementById(x); const c = li?.querySelector('.tsc-cond'); return !!c && c.getBoundingClientRect().height > 0; }, cond.relation_id), `${width}px: the condition of ${cond.relation_id} is shown`);
  if (shots) await p.screenshot({ path: join(shots, `battery-${width}.png`) });
  // Keyboard and reset.
  await p.goto(page, { waitUntil: 'load' });
  const first = snapshot.nodes.find((n) => n.node_id === snapshot.branches[0].entry_node_id)?.node_id ?? cards[0][1];
  await p.focus(`#${snapshot.branches[0].branch_id}-map a[data-asc-node="${first}"]`);
  await p.keyboard.press('Enter');
  const k = await p.evaluate(() => ({ hash: location.hash, tag: document.activeElement.tagName, status: document.querySelector('[data-asc-status]')?.textContent ?? '' }));
  check(k.hash === `#${first}` && k.tag === 'H4' && k.status.startsWith('Selected:'), `${width}px: keyboard selection moves focus and announces it`);
  check(await p.isVisible('[data-asc-reset]'), `${width}px: reset is shown with JavaScript`);
  await p.click('[data-asc-reset]');
  check((await onIds(p)).length === 0 && await p.evaluate(() => location.hash === ''), `${width}px: reset clears the selection and the hash`);
  check(errors.length === 0, `${width}px: no page errors (${errors.slice(0, 2).join(' | ')})`);
  await ctx.close();
}

// Without JavaScript: every detail is rendered; the reset and the hints are not.
for (const width of [390, 1440]) {
  const ctx = await browser.newContext({ viewport: { width, height: 900 }, javaScriptEnabled: false });
  const p = await ctx.newPage();
  await p.goto(page, { waitUntil: 'load' });
  const nj = await p.evaluate(() => ({
    shown: [...document.querySelectorAll('.asc-detail')].filter((d) => getComputedStyle(d).display !== 'none' && d.getBoundingClientRect().height > 0).length,
    reset: document.querySelector('[data-asc-reset]').getClientRects().length,
    tools: getComputedStyle(document.querySelector('[data-asc-tools]')).display,
    hints: [...document.querySelectorAll('[data-asc-hint]')].filter((h) => h.getClientRects().length).length,
    overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth,
  }));
  const njRead = await p.evaluate(({ c, l }) => {
    const text = document.body.innerText;
    return { conds: c.filter((x) => !text.includes(x)).length, lic: l.filter((x) => !text.includes(x)).length, licRows: [...document.querySelectorAll('.tsc-licence')].filter((d) => d.getClientRects().length).length };
  }, { c: snapshot.relations.filter((r) => r.condition).map((r) => r.condition), l: snapshot.branches.flatMap((b) => [b.rights_note, b.knowledge_gap, b.not_universal]) });
  check(njRead.conds === 0 && njRead.lic === 0 && njRead.licRows === snapshot.nodes.length, `no JavaScript ${width}px: every condition, rights note, gap and boundary is readable, with a rights row in each of ${snapshot.nodes.length} details`);
  check(nj.shown === snapshot.nodes.length, `no JavaScript ${width}px: all ${snapshot.nodes.length} details are readable (${nj.shown})`);
  check(nj.reset === 0 && nj.tools === 'none', `no JavaScript ${width}px: the reset is not rendered (${nj.tools})`);
  check(nj.hints === 0, `no JavaScript ${width}px: no selection hint is rendered`);
  check(!nj.overflow, `no JavaScript ${width}px: no horizontal overflow`);
  await ctx.close();
}

// Entry links from Components (the Energy block and the anatomy energy area) and passport back links: an identified
// constituent links to its node in the reference design, a context product to its branch only, each with its role.
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const p = await ctx.newPage();
  await p.goto(`${base}/components/`, { waitUntil: 'load' });
  const where = await p.evaluate(() => [...document.querySelectorAll('a[href^="/components/battery-supply-chain/"]')].map((a) => a.closest('#sc-energy') ? 'energy' : a.closest('.an-asc') ? 'anatomy' : 'other'));
  for (const k of ['energy', 'anatomy']) check(where.includes(k), `/components/ links to the battery page from ${k}`);
  const targets = [];
  for (const b of snapshot.branches) {
    for (const id of b.anchor_component_ids) targets.push([id, anchors.find((n) => n.branch_id === b.branch_id && n.component_ids[0] === id).node_id, 'identified constituent']);
    for (const id of b.context_component_ids) targets.push([id, b.branch_id, 'context only']);
  }
  for (const [id, target, role] of targets) {
    await p.goto(`${base}/components/${id.toLowerCase()}/`, { waitUntil: 'load' });
    const href = `/components/battery-supply-chain/#${target}`;
    const ok = await p.evaluate(({ h, r }) => { const a = document.querySelector(`.asc-backlink a[href="${h}"]`); return !!a && a.closest('.asc-backlink').textContent.includes(`(${r})`); }, { h: href, r: role });
    check(ok, `${id} passport links back to #${target} as ${role}`);
    if (!ok) continue;
    await p.click(`.asc-backlink a[href="${href}"]`);
    await p.waitForLoadState('load');
    check(await p.evaluate((x) => { const r = document.getElementById(x).getBoundingClientRect(); return r.top < innerHeight && r.bottom > 0; }, target), `back link from ${id} lands on #${target}`);
  }
  await ctx.close();
}

await browser.close();
if (server) server.close();
const failed = results.filter(([ok]) => !ok).length;
console.log(`Battery supply chain verification ${failed ? 'FAILED' : 'passed'}: ${results.length - failed}/${results.length} checks at ${base}.`);
process.exit(failed ? 1 : 0);
