// Real-browser check of the task-led Other Robots section (1 Dec 2026), locally or in production.
//   node tools/verify-other-robots.mjs                         serves this checkout on 127.0.0.1
//   node tools/verify-other-robots.mjs --base https://whyhumanoid.com [--shots <dir>]
// At 320, 390, 768 and 1440 px: the landing, archive, six families, the model directory, cases, providers, every model
// page, every workflow and legacy entry pages load with no overflow and no script error. With JavaScript: each task
// filter shows exactly the models, cases and providers of the snapshot for that task, a task + family combination
// without results shows the empty state, reset restores everything, ?task= in the address opens filtered, Back
// restores, and the home page's Explore by task links open the filtered results. Without JavaScript: every record is
// listed and the filter bar stays hidden. Every internal link of the section answers 200, every legacy address
// (tools/permalinks.json) answers, conceptual workflows say so, a case without an exact model says so.
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { readFileSync, existsSync, statSync, mkdirSync } from 'node:fs';
import { extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { otherRobotsModel, otherRobotsPaths, OR_PATH, OR_PATHS, RESERVED_SLUGS } from './other-robots-view.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const arg = (n) => (process.argv.includes(n) ? process.argv[process.argv.indexOf(n) + 1] : null);
const root = fileURLToPath(new URL('../', import.meta.url));
const shots = arg('--shots');
if (shots) mkdirSync(shots, { recursive: true });
let base = arg('--base');
let server = null;
if (!base) {
  const types = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.json': 'application/json', '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2' };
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
const browser = await chromium.launch(server || !process.env.HTTPS_PROXY ? {} : { proxy: { server: process.env.HTTPS_PROXY } });

const snap = JSON.parse(readFileSync(join(root, 'data/other-robots/atlas.json'), 'utf8'));
const permalinks = JSON.parse(readFileSync(join(root, 'tools/permalinks.json'), 'utf8'));
const m = otherRobotsModel(snap, { registry: permalinks.other_robot_atlas ?? {} });
const sectionPaths = [OR_PATH, ...otherRobotsPaths(m)];
const legacySample = ['/other-robots/bambot/', '/other-robots/matic/', ...m.models.filter((x) => x.legacyEntry).slice(0, 2).map((x) => `/other-robots/${x.legacy_name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}/`)];

// Layout at four widths.
for (const width of [320, 390, 768, 1440]) {
  const ctx = await browser.newContext({ viewport: { width, height: 900 } });
  const p = await ctx.newPage();
  for (const path of [...sectionPaths, ...legacySample.slice(0, 2)]) {
    const errors = [];
    p.removeAllListeners('pageerror');
    p.on('pageerror', (e) => errors.push(e.message));
    const res = await p.goto(base + path, { waitUntil: 'load' });
    check(res.status() === 200, `${width} ${path}: 200`);
    const over = await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    check(over <= 0, `${width} ${path}: no horizontal overflow (${over}px)`);
    check(errors.length === 0, `${width} ${path}: no JavaScript errors ${errors.join('; ')}`);
  }
  if (shots && [390, 1440].includes(width)) {
    for (const [name, path] of [['landing', OR_PATH], ['task-clean', `${OR_PATH}?task=clean#results`], ['family', m.families[0].path], ['cases', OR_PATHS.cases], ['workflow', m.scenarios[0].path], ['model', m.models.find((x) => x.kind === 'page').path], ['home', '/#explore-by-task']]) {
      await p.goto(base + path, { waitUntil: 'load' });
      await p.waitForTimeout(250);
      await p.screenshot({ path: join(shots, `${name}-${width}.png`), fullPage: name !== 'home' });
    }
  }
  await ctx.close();
}

// Filters with JavaScript, against the snapshot.
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const p = await ctx.newPage();
  await p.goto(base + OR_PATH, { waitUntil: 'load' });
  const visible = (g) => p.locator(`#results [data-orf-group="${g}"] [data-orf-item]:not([hidden])`).count();
  check(await p.locator('#results [data-orf-bar]').isVisible(), 'filter bar shown with JavaScript');
  check(await visible('models') === m.models.length && await visible('cases') === m.cases.length && await visible('providers') === m.providers.length, 'everything listed before a task is chosen');
  const openGroups = () => p.locator('#results details[data-orf-disclose][open]').count();
  check(await p.locator('#results details[data-orf-disclose]').count() === 3 && await openGroups() === 0, 'landing: the three result groups start closed (compact overview)');
  // Keyboard opens a group natively.
  await p.locator('#results details[data-orf-group="models"] > summary').focus();
  await p.keyboard.press('Enter');
  check(await p.locator('#results details[data-orf-group="models"]').evaluate((d) => d.open), 'keyboard: Enter on a group summary opens it');
  await p.keyboard.press('Enter');
  check(JSON.stringify(await p.locator('[data-orf-pick]').evaluateAll((a) => a.map((x) => x.getAttribute('data-orf-pick')))) === JSON.stringify(m.tasks), `landing: the task tiles are the published tasks (${m.tasks.join(', ')})`);
  for (const t of m.tasks) {
    await p.locator(`[data-orf-pick="${t}"]`).click();
    // Check the actual model links, including case-only tasks solely from exact model references.
    const named = new Set(snap.cases.filter(c => c.task === t).flatMap(c => c.model_ids ?? []));
    const expected = m.models.filter(x => x.tasks.includes(t) || named.has(x.model_id)).map(x => x.path).sort();
    const links = await p.locator('#results [data-orf-group="models"] [data-orf-item]:not([hidden]) h3 a').evaluateAll(nodes => nodes.map(n => n.getAttribute('href')).sort());
    check(JSON.stringify(links) === JSON.stringify(expected), `task ${t}: only listed and exact-case models`);
    const want = { models: expected.length, cases: m.cases.filter((c) => c.task === t).length, providers: m.providers.filter((x) => m.tasksOfProvider(x).includes(t)).length };
    const got = { models: await visible('models'), cases: await visible('cases'), providers: await visible('providers') };
    check(JSON.stringify(want) === JSON.stringify(got), `task ${t}: ${JSON.stringify(got)} shown, ${JSON.stringify(want)} in the snapshot`);
    check(new URL(p.url()).searchParams.get('task') === t, `task ${t}: kept in the address`);
    check(await openGroups() === 3, `task ${t}: the three result groups open`);
    for (const g of ['models', 'cases', 'providers']) check(await p.locator(`#results [data-orf-group="${g}"] [data-orf-empty]`).isVisible() === (want[g] === 0), `task ${t} ${g}: empty state ${want[g] === 0 ? 'shown' : 'hidden'}`);
  }
  // A task + family pair with no model shows the empty state; reset restores everything.
  const pair = (() => { for (const t of m.tasks) for (const f of m.families) if (!m.models.some((x) => x.tasks.includes(t) && x.families.includes(f.id))) return [t, f.id]; return null; })();
  if (pair) {
    await p.selectOption('#results [data-orf-task]', pair[0]);
    await p.selectOption('#results [data-orf-family]', pair[1]);
    check(await visible('models') === 0 && await p.locator('#results [data-orf-group="models"] [data-orf-empty]').isVisible(), `empty state for ${pair.join(' + ')}`);
    check(/0 results|result/.test(await p.locator('#results [data-orf-status]').innerText()), 'status line announces the count');
  }
  await p.locator('#results [data-orf-reset]').click();
  check(await visible('models') === m.models.length && !new URL(p.url()).searchParams.get('task'), 'reset restores every record and clears the address');
  check(await openGroups() === 0, 'reset closes the groups again');
  check(await p.evaluate(() => document.activeElement?.matches('[data-orf-task]')), 'reset returns focus to the task filter');
  // Keyboard on the native select, portable across headless platforms (Codex, 1 Dec 2026: on macOS headless Chrome the
  // native popup ignores ArrowDown/Enter): focus, type the first letter, Tab to commit; assert value, address and counts.
  await p.locator('#results [data-orf-task]').focus();
  await p.keyboard.type('t');
  await p.keyboard.press('Tab');
  await p.waitForTimeout(100);
  check(await p.locator('#results [data-orf-task]').inputValue() === 'transport' && new URL(p.url()).searchParams.get('task') === 'transport', 'keyboard: focus, "t" and Tab select Transport and update the address');
  check(await visible('models') === m.models.filter((x) => x.tasks.includes('transport')).length && await openGroups() === 3, 'keyboard: the selection filters and opens the results');
  await p.locator('#results [data-orf-reset]').click();
  // Direct address and Back.
  await p.goto(`${base}${OR_PATH}?task=inspect#results`, { waitUntil: 'load' });
  check(await visible('models') === m.models.filter((x) => x.tasks.includes('inspect')).length && await openGroups() === 3, 'a ?task= address opens filtered and expanded');
  await p.locator('[data-orf-pick="deliver"]').click();
  await p.goBack();
  await p.waitForTimeout(150);
  check(await p.locator('#results [data-orf-task]').inputValue() === 'inspect', 'Back restores the previous task');
  // Home: Explore by task opens the filtered results.
  await p.goto(`${base}/`, { waitUntil: 'load' });
  const homeLinks = await p.locator('#explore-by-task a[href^="/other-robots/?task="]').evaluateAll((a) => a.map((x) => x.getAttribute('href')));
  // The home tiles are the published tasks with a model or a case (build-site), in vocabulary order; the six earlier
  // task addresses stay as they were.
  const homeWant = m.tasks.filter((t) => m.models.some((x) => x.tasks.includes(t)) || m.cases.some((c) => c.task === t)).map((t) => `/other-robots/?task=${t}#results`);
  check(JSON.stringify(homeLinks) === JSON.stringify(homeWant), `home Explore by task has the ${homeWant.length} published task links (${homeLinks.length} shown)`);
  for (const t of ['transport', 'manipulate', 'clean', 'inspect', 'deliver', 'learn']) if (m.models.some((x) => x.tasks.includes(t)) || m.cases.some((c) => c.task === t)) check(homeLinks.includes(`/other-robots/?task=${t}#results`), `home keeps the ${t} task address`);
  for (const h of homeLinks) {
    const t = new URL(h, base).searchParams.get('task');
    const n = m.models.filter((x) => x.tasks.includes(t)).length + m.cases.filter((c) => c.task === t).length;
    check(n > 0, `home task ${t} leads to records (no dead task button)`);
  }
  if (homeLinks[0]) {
    await p.locator(`#explore-by-task a[href="${homeLinks[0]}"]`).click();
    await p.waitForLoadState('load');
    const t = new URL(homeLinks[0], base).searchParams.get('task');
    check(await p.locator('#results [data-orf-task]').inputValue() === t, `home link opens the results filtered by ${t}`);
  }
  // A family page filters its own models by task and keeps a route back.
  const fam = m.families.find((f) => m.inFamily(f.id).models.length > 1);
  await p.goto(base + fam.path, { waitUntil: 'load' });
  check(await p.locator(`#models [data-orf-item]`).count() === m.inFamily(fam.id).models.length, `${fam.id}: every family model listed`);
  check(await p.locator(`a[href="${OR_PATH}"]`).count() > 0, `${fam.id}: route back to Other Robots`);
  await ctx.close();
}

// Without JavaScript every record reads in full.
{
  const ctx = await browser.newContext({ viewport: { width: 390, height: 900 }, javaScriptEnabled: false });
  const p = await ctx.newPage();
  await p.goto(`${base}${OR_PATH}?task=clean#results`, { waitUntil: 'load' });
  check(!(await p.locator('#results [data-orf-bar]').isVisible()), 'no JavaScript: filter bar hidden');
  check(await p.locator('#results [data-orf-item]').count() === m.models.length + m.cases.length + m.providers.length, 'no JavaScript: every model, case and provider in the page');
  await p.locator('#results details[data-orf-group="cases"] > summary').click();
  check(await p.locator('#results details[data-orf-group="cases"] [data-orf-item]').first().isVisible(), 'no JavaScript: a result group opens natively');
  await p.goto(base + OR_PATHS.cases, { waitUntil: 'load' });
  for (const c of m.cases) {
    const text = (await p.locator(`[id="${c.case_id}"]`).textContent()).replace(/\s+/g, " ");
    const status = (await p.locator(`[id="${c.case_id}"] .orx-card-k .orx-chip`).first().textContent()).trim();
    const visibleId = p.locator(`[id="${c.case_id}"] .orx-case-id`);
    check(await visibleId.count() === 1 && await visibleId.isVisible() && await visibleId.innerText() === c.case_id, `${c.case_id}: readable stable ID without JavaScript`);
    check(text.includes(snap.cases.find((x) => x.case_id === c.case_id).title), `${c.case_id}: listed without JavaScript`);
    check(/^(announced|pilot|operation reported|research|unconfirmed)$/i.test(status), `${c.case_id}: status visible`);
    // Test the displayed status, not a substring of sourced prose such as "in operational unloading".
    check(!/\bin operation\b/i.test(status), `${c.case_id}: no present-tense status`);
    if (c.reported_date) check(/reported /.test(text), `${c.case_id}: reported date visible`);
    if (!(c.model_ids ?? []).length) check(/Exact model or generation not linked in this atlas/.test(text), `${c.case_id}: unlinked exact model stated`);
    if (c.existing_deployment_url) check(await p.locator(`[id="${c.case_id}"] a[href="${c.existing_deployment_url}"]`).count() === 1, `${c.case_id}: links its Deployments case`);
  }
  // Family names keep their ampersand (Codex, 1 Dec 2026: a double-escaped list showed '&amp;').
  // and no record identifier (OR-…, in any case) leaks into the prose (Codex, 1 Dec 2026).
  for (const path of [OR_PATH, OR_PATHS.cases, OR_PATHS.providers, OR_PATHS.models, ...m.families.map((f) => f.path), ...m.models.filter((x) => x.kind === 'page').map((x) => x.path), ...m.scenarios.map((x) => x.path)]) {
    await p.goto(base + path, { waitUntil: 'load' });
    const t = await p.locator('main').textContent();
    check(!t.includes('&amp;') && !/&[a-z]+;|&#\d+;/.test(t), `${path}: no escaped entity shown as text`);
    check(!/\bOR-[A-Za-z]-[A-Za-z0-9]/.test(t), `${path}: no raw record identifier in the text${(t.match(/\bOR-[A-Za-z]-[A-Za-z0-9-]+/) ?? [''])[0]}`);
  }
  await p.goto(base + OR_PATHS.cases, { waitUntil: 'load' });
  const unknownCase = m.cases.find((c) => !(c.model_ids ?? []).length && c.all_families.some((f) => /&/.test(snap.families.find((x) => x.family_id === f)?.title ?? '')));
  if (unknownCase) check((await p.locator(`[id="${unknownCase.case_id}"]`).textContent()).includes('Transport & Logistics Robots') || /&/.test(await p.locator(`[id="${unknownCase.case_id}"]`).textContent()), `${unknownCase.case_id}: family name shows '&'`);
  for (const s of m.scenarios) {
    await p.goto(base + s.path, { waitUntil: 'load' });
    if (s.status === 'conceptual') check(/Conceptual workflow/.test(await p.locator('main').innerText()), `${s.scenario_id}: labelled conceptual`);
  }
  await p.goto(base + OR_PATHS.archive, { waitUntil: 'load' });
  check(await p.locator('table.dir tbody tr').count() === snapLegacyTotal(), 'archive lists every legacy entry');
  await ctx.close();
}
function snapLegacyTotal() { return JSON.parse(readFileSync(join(root, 'data/preview/other-robots.json'), 'utf8')).rows.length; }

// Enriched legacy entry pages (1 Dec 2026): read in full without JavaScript at phone width, no overflow, no raw record id.
{
  const { readdirSync } = await import('node:fs');
  const enriched = readdirSync(join(root, 'other-robots')).filter((d) => !RESERVED_SLUGS.includes(d)).map((d) => `/other-robots/${d}/`)
    .filter((path) => existsSync(join(root, path, 'index.html')) && /id="(researched-models|model-profile)"/.test(readFileSync(join(root, path, 'index.html'), 'utf8')));
  check(enriched.length > 0, `enriched legacy pages found (${enriched.length})`);
  const ctx = await browser.newContext({ viewport: { width: 390, height: 900 }, javaScriptEnabled: false });
  const p = await ctx.newPage();
  for (const path of enriched) {
    const res = await p.goto(base + path, { waitUntil: 'load' });
    check(res.status() === 200, `${path}: 200`);
    const sec = p.locator('#researched-models, #model-profile').first();
    check(await sec.isVisible(), `${path}: model content visible without JavaScript`);
    const t = await p.locator('main').textContent();
    check(!/\bOR-[A-Za-z]-[A-Za-z0-9]/.test(t), `${path}: no raw record identifier in the text`);
    check(!t.includes('&amp;') && !/&[a-z]+;|&#\d+;/.test(t), `${path}: no escaped entity shown as text`);
    const over = await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    check(over <= 0, `${path}: no horizontal overflow at 390 (${over}px)`);
    for (const href of await p.locator('#researched-models h3 a').evaluateAll((as) => as.map((a) => a.getAttribute('href')))) {
      const r = await p.request.get(base + href);
      check(r.status() === 200, `${path}: model link ${href} answers`);
    }
  }
  await ctx.close();
}

// Every reviewed relation renders on its origin record (Codex, 1 Dec 2026), or is that record's canonical link already.
{
  const ctx = await browser.newContext({ javaScriptEnabled: false });
  const p = await ctx.newPage();
  const origin = (id) => {
    if (m.modelsById.has(id)) { const x = m.modelsById.get(id); return [x.path, x.kind === 'legacy' ? '#model-profile' : 'main']; }
    if (id.startsWith('OR-C-')) return [OR_PATHS.cases, `[id="${id}"]`];
    if (id.startsWith('OR-P-')) return [OR_PATHS.providers, `[id="${id}"]`];
    if (id.startsWith('OR-S-')) return [m.byId.get(id).path, 'main'];
    return [m.byId.get(id).path, 'main'];
  };
  for (const l of snap.links) {
    const [path, scope] = origin(l.from_id);
    await p.goto(base + path, { waitUntil: 'domcontentloaded' });
    const target = m.byId.get(l.to_id_or_url)?.path ?? l.to_id_or_url;
    const hrefs = await p.locator(`${scope} a`).evaluateAll((a) => a.map((x) => x.getAttribute('href')));
    check(hrefs.includes(target), `${l.link_id}: ${l.from_id} shows ${target}`);
  }
  // A case's canonical Deployments link appears once.
  await p.goto(base + OR_PATHS.cases, { waitUntil: 'domcontentloaded' });
  for (const c of m.cases.filter((x) => x.existing_deployment_url)) check(await p.locator(`[id="${c.case_id}"] a[href="${c.existing_deployment_url}"]`).count() === 1, `${c.case_id}: one canonical Deployments link`);
  await ctx.close();
}

// Every internal link of the section answers, and every legacy address too.
{
  const ctx = await browser.newContext();
  const p = await ctx.newPage();
  const links = new Set();
  for (const path of sectionPaths) {
    await p.goto(base + path, { waitUntil: 'domcontentloaded' });
    for (const h of await p.locator('main a[href^="/"]').evaluateAll((a) => a.map((x) => x.getAttribute('href')))) links.add(h.replace(/#.*$/, '').replace(/\?.*$/, ''));
  }
  const legacy = Object.values(permalinks.other_robots).flat().map((s) => `/other-robots/${s}/`);
  let bad = [];
  for (const h of [...links, ...legacy]) { const r = await ctx.request.get(base + h); if (r.status() !== 200) bad.push(`${h} ${r.status()}`); }
  check(bad.length === 0, `${links.size} internal links and ${legacy.length} legacy addresses answer 200 ${bad.slice(0, 5).join(', ')}`);
  await ctx.close();
}

await browser.close();
if (server) server.close();
const failed = results.filter(([ok]) => !ok).length;
console.log(`Other Robots verification ${failed ? 'FAILED' : 'passed'}: ${results.length - failed}/${results.length} checks at ${base}.`);
process.exit(failed ? 1 : 0);
