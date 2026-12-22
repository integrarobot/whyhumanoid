// Navigation pictograms and the open navigation they sit in (Javier, 1 Dec 2026): tools/icons.mjs, the Other Robots
// landing (tools/other-robots-view.mjs, assets/other-robots.css) and the home page's task and category directories
// (tools/build-site.mjs). Reads the committed build; run node tools/build-pages.mjs and node tools/build-site.mjs first.
//   node --no-warnings --test tools/test-nav-icons.mjs

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CATEGORY_ICONS, FAMILY_ICONS, TASK_ICONS, categoryIcon, familyIcon, taskIcon } from './icons.mjs';
import { FAMILIES, SCENARIO_STATUS, SECTORS, TASKS } from '../server/src/other-robots/atlas.js';
import { CATEGORIES } from '../server/src/access/matrix.js';
import { caseTasksOfModel, homeTasks, otherRobotsModel } from './other-robots-view.mjs';

const root = new URL('../', import.meta.url);
const read = (p) => readFileSync(new URL(p, root), 'utf8');
const json = (p) => JSON.parse(read(p));
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const section = (html, id) => { const m = html.match(new RegExp(`<section[^>]*id="${id}"[\\s\\S]*?</section>`)); assert.ok(m, `section #${id} present`); return m[0]; };
const snap = json('data/other-robots/atlas.json');
const permalinks = json('tools/permalinks.json');
const m = otherRobotsModel(snap, { registry: permalinks.other_robot_atlas ?? {} });
const landing = read('other-robots/index.html');
const home = read('index.html');

test('every task, family and category id has its own icon, and an unknown id throws', () => {
  for (const k of Object.keys(TASKS)) assert.ok(TASK_ICONS[k], `task ${k}`);
  for (const k of Object.keys(FAMILIES)) assert.ok(FAMILY_ICONS[k], `family ${k}`);
  for (const c of CATEGORIES) assert.ok(CATEGORY_ICONS[c.id], `category ${c.id}`);
  for (const table of [TASK_ICONS, FAMILY_ICONS, CATEGORY_ICONS]) assert.equal(new Set(Object.values(table)).size, Object.keys(table).length, 'no two icons in a set are the same drawing');
  assert.throws(() => taskIcon('fly'), /No task icon for "fly"/);
  assert.throws(() => familyIcon('space-robots'), /No family icon/);
  assert.throws(() => categoryIcon('news'), /No category icon/);
});

test('icons are decorative inline SVG: aria-hidden, not focusable, no id, no remote reference, currentColor', () => {
  const all = [...Object.keys(TASKS).map((k) => taskIcon(k)), ...Object.keys(FAMILIES).map((k) => familyIcon(k)), ...CATEGORIES.map((c) => categoryIcon(c.id))];
  for (const s of all) {
    assert.match(s, /^<svg class="nav-ico[^"]*" viewBox="0 0 48 48" [^>]*stroke="currentColor"[^>]*aria-hidden="true" focusable="false">/);
    assert.ok(!/\sid=|<use|href=|url\(|<image|<script|<text/i.test(s), s.slice(0, 80));
    assert.ok(s.endsWith('</svg>'));
  }
});

test('Other Robots landing: an open task strip, no boxed task or family cards', () => {
  const tasks = section(landing, 'tasks');
  assert.ok(!/class="orx-tasks"|class="orx-fams"/.test(landing), 'the earlier boxed grids are gone from the landing');
  assert.match(tasks, /<ul class="orx-taskstrip">/);
  for (const k of m.tasks) {
    // Models count by their own stated tasks or a documented case that names them for the task (16 Dec 2026), the same
    // set the task filter shows; a case task is labelled on the card and never becomes a model task.
    const n = { models: m.models.filter((x) => x.tasks.includes(k) || caseTasksOfModel(snap, x.model_id).includes(k)).length, cases: m.cases.filter((c) => c.task === k).length };
    const words = `${n.models} model${n.models === 1 ? '' : 's'} · ${n.cases} case${n.cases === 1 ? '' : 's'}`;
    assert.ok(tasks.includes(`<a href="?task=${k}#results" data-orf-pick="${k}">${taskIcon(k, { size: 44, cls: 'orx-ti' })}<span class="orx-task-t">${esc(TASKS[k])}</span>`), `task ${k}: link, hook, icon and visible label`);
    assert.ok(tasks.includes(`<span class="orx-task-n">${words}</span>`), `task ${k}: exact counts`);
  }
  // The strip's rules draw no box: no border, top bar or filled background (assets/other-robots.css).
  const css = read('assets/other-robots.css');
  for (const [, sel, body] of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    if (!sel.includes('orx-taskstrip')) continue;
    assert.ok(!/(^|;)\s*(border(-top)?|background(-color)?|box-shadow)\s*:/.test(body), `no box on ${sel.trim()}`);
  }
});

test('Other Robots landing: families as a compact directory with icons, counts and no overview paragraphs', () => {
  const fams = section(landing, 'families');
  assert.match(fams, /<ul class="orx-famdir">/);
  assert.equal((fams.match(/<li>/g) ?? []).length, m.families.length);
  for (const f of m.families) {
    assert.ok(fams.includes(`<a href="${f.path}">${familyIcon(f.id, { size: 36, cls: 'orx-fi' })}`), `${f.id}: link and icon`);
    if (f.overview) assert.ok(!fams.includes(esc(f.overview)), `${f.id}: overview stays on its own page`);
    const n = m.inFamily(f.id);
    assert.ok(fams.includes(`${n.models.length} model${n.models.length === 1 ? '' : 's'} · ${n.cases.length} case`), `${f.id}: counts`);
  }
  // The family page keeps its overview.
  const f0 = m.families.find((f) => f.overview);
  if (f0) assert.ok(read(`${f0.path.slice(1)}index.html`).includes(esc(f0.overview)));
});

test('Other Robots landing: workflows are a numbered list keeping routes and qualifiers', () => {
  const wf = section(landing, 'workflows');
  assert.match(wf, /<ol class="orx-wflist">/);
  assert.ok(wf.includes('A conceptual workflow is an illustration, not a documented deployment'));
  for (const s of m.scenarios) {
    const item = wf.slice(wf.indexOf(`<a href="${s.path}">`));
    assert.ok(wf.includes(`<a href="${s.path}">`), `${s.scenario_id}: route ${s.path}`);
    assert.ok(item.startsWith(`<a href="${s.path}"><span class="orx-wf-k"><span class="orx-chip orx-sc-${s.status}">${esc(SCENARIO_STATUS[s.status])}</span> ${esc(SECTORS[s.sector])}</span><span class="orx-wf-t">${esc(s.title)}</span><span class="orx-wf-d">${esc(s.humanoid_role)}</span>`), `${s.scenario_id}: status, sector, title and text`);
  }
});

test('home: Explore by task reuses the task icons and keeps addresses and counts', () => {
  const sec = section(home, 'explore-by-task');
  assert.match(sec, /<ul class="navstrip">/);
  assert.ok(!sec.includes('catgrid'));
  const tasks = homeTasks(snap).filter((t) => t.models + t.cases > 0);
  assert.equal((sec.match(/<li>/g) ?? []).length, tasks.length);
  for (const t of tasks) {
    assert.ok(sec.includes(`<a href="${t.href}">${taskIcon(t.key, { size: 40 })}<span class="ns-t">${esc(t.label)}</span><span class="ns-d">${esc(t.text)}</span><span class="meta"><b>${t.models}</b> model${t.models === 1 ? '' : 's'} · <b>${t.cases}</b> case${t.cases === 1 ? '' : 's'}</span></a>`), `home task ${t.key}`);
  }
});

test('home: Browse the catalogue is an icon-led directory keeping label, summary, count, freshness, access and address', () => {
  const sec = section(home, 'categories');
  assert.match(sec, /<ul class="navdir">/);
  assert.ok(!sec.includes('catgrid'));
  const items = sec.split(/<li\b[^>]*>/).slice(1);
  assert.equal(items.length, CATEGORIES.length);
  const tabs = new Map(json('data/preview/index.json').tabs.map((t) => [t.id, t]));
  const known = {
    deployments: new Set(json('data/preview/deployments.json').rows.map((r) => r.deployment_id ?? r.record_id)).size,
    reports: json('data/reports/atlas.json').reports.length,
    benchmarks: json('data/benchmarks/atlas.json').counts.resources,
    datasets: json('data/datasets/atlas.json').counts.resources,
  };
  CATEGORIES.forEach((c, i) => {
    const li = items[i];
    assert.ok(li.startsWith(`${categoryIcon(c.id, { size: 32 })}<div class="nd-b"><a href="${c.path}">${esc(c.label)}</a><p>${esc(c.summary)}</p><span class="meta"><b>`), `${c.id}: icon, address, label and summary in order`);
    const count = Number(li.match(/<span class="meta"><b>(\d+)<\/b>/)?.[1]);
    const want = known[c.id] ?? (c.datasets.length && c.datasets.every((d) => tabs.has(d)) ? c.datasets.reduce((n, d) => n + (tabs.get(d).canonical_entries ?? tabs.get(d).entries_total ?? 0), 0) : null);
    if (want !== null) assert.equal(count, want, `${c.id}: live count`);
    else assert.ok(count > 0, `${c.id}: a count`);
    assert.ok(c.access === 'subscription' && !c.open ? li.includes('All listed free · <span class="sub">detail with the subscription</span>') : / · Free<\/span>/.test(li), `${c.id}: access wording`);
    if (c.id !== 'simulators') assert.match(li, /<span class="meta fresh">(records checked up to|data snapshot of|originals checked) [^<]+<\/span>/, `${c.id}: freshness`);
  });
  // The two offers stay above, untouched in kind.
  assert.ok(home.indexOf('id="paths"') < home.indexOf('id="explore-by-task"') && home.indexOf('id="explore-by-task"') < home.indexOf('id="categories"'));
  assert.doesNotMatch(home, /US\$100<\/b> per year/);
  // Each report with its own price (16 Dec 2026): the diagnostic in EUR, the diversification package in EUR.
  assert.match(home, /Robot integration diagnostic<\/b> \(Deployments, EUR 1,000 plus VAT\)/);
  assert.match(home, /Industrial diversification report<\/b> \(Components, EUR 1,000 per company, excluding applicable taxes\)/);
});
