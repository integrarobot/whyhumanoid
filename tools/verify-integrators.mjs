#!/usr/bin/env node
// Integrators in a real browser (24 Nov 2026), against a local copy or production:
//
//   node tools/verify-integrators.mjs --base https://whyhumanoid.com [--api https://<worker>]
//
// Anonymous access; filters (each one, combinations, search, clear, empty state, address state, back button); the
// comparison table following the filters; keyboard reach; no horizontal scroll at 320/375/390/430 px; every profile
// page and every earlier address; with --api, the backend serving the same providers and 26 fields (a site release
// is not proof that the Worker and its data import are fresh). Prints one line per failed check.
// Since 1 Dec 2026 also: task and delivery filters and regions from the linked evidence, the comparison of up to three
// providers (add, fourth refused, remove, clear, address state, keyboard, mobile layout) and the page without JavaScript.

import { createRequire } from 'node:module';

// Playwright from the environment (NODE_PATH), as tools/verify-staging.mjs loads it.
const { chromium } = createRequire(import.meta.url)('playwright');

const arg = (n, d = null) => (process.argv.includes(n) ? process.argv[process.argv.indexOf(n) + 1] : d);
const BASE = arg('--base', 'http://127.0.0.1:8799').replace(/\/$/, '');
const API = arg('--api');
let passed = 0;
const failed = [];
const check = (ok, label) => { if (ok) passed += 1; else failed.push(label); };

const atlas = await (await fetch(`${BASE}/data/integrators/atlas.json`)).json();
const N = atlas.providers.length;
const expect = (f) => atlas.providers.filter((p) => (!f.counted || p.status === 'humanoid') && Object.entries(f).every(([k, v]) => {
  if (k === 'counted' || k === 'q') return true;
  if (k === 'evidence') return p.group === v;
  const t = p.tags;
  const caps = p.capabilities ?? [];
  if (k === 'territory') return [...t.territories.filter((x) => !(x === 'not-established' && (t.capability_territories ?? []).length)), ...(t.capability_territories ?? []), ...(t.regions ?? [])].includes(v);
  if (k === 'platform') return [...t.platforms, ...(t.capability_platforms ?? [])].includes(v);
  if (k === 'service') return [...t.services, ...caps.flatMap((c) => c.services ?? [])].includes(v);
  if (k === 'task') return [...(t.tasks ?? []), ...(t.tasks_planned ?? []), ...(t.tasks_offered ?? [])].includes(v);
  if (k === 'delivery') return (t.delivery ?? []).includes(v);
  return t[{ role: 'roles', sector: 'sectors' }[k]].includes(v);
})).length;

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
const res = await page.goto(`${BASE}/integrators/`, { waitUntil: 'load' });
check(res.status() === 200, '/integrators/ answers 200 without an account');
check(await page.isVisible('#if'), 'the filter form shows once the script runs');
const countText = () => page.textContent('#if-count');
const visible = () => page.$$eval('.ip[data-id]', (els) => els.filter((e) => !e.hidden).length);
const visibleRows = () => page.$$eval('.cmp-t tr[data-id]', (els) => els.filter((e) => !e.hidden).length);
check((await countText()).trim() === `${N} providers`, `count shows ${N} providers`);
check(await visible() === N, 'every provider card is shown');

const apply = async (f) => {
  await page.click('#if-clear');
  for (const [k, v] of Object.entries(f)) {
    if (k === 'q') await page.fill('#if-q', v);
    else if (k === 'counted') await page.check('#if-counted');
    else await page.selectOption(`#if-${k}`, v);
  }
  await page.waitForTimeout(250);
};
const combos = [
  { role: 'integration' }, { role: 'training' }, { service: 'teleoperation' }, { platform: 'unitree-g1' },
  { platform: 'agility', territory: 'north-america' }, { sector: 'manufacturing', territory: 'spain' },
  { evidence: 'corroborated_project' }, { evidence: 'simulation' }, { counted: true }, { counted: true, role: 'software' },
  { service: 'safety', platform: 'unitree' },
  ...(atlas.counts.capabilities ? [{ delivery: 'oem' }, { delivery: 'lead' }, { task: 'tote_handling' }, { territory: 'r-china' }, { territory: 'r-usa', delivery: 'oem' }, { territory: 'r-europe', counted: true }] : []),
];
for (const f of combos) {
  await apply(f);
  const want = expect(f);
  const got = await visible();
  check(got === want, `filter ${JSON.stringify(f)}: ${got} shown, ${want} expected`);
  check(await visibleRows() === want, `comparison table follows ${JSON.stringify(f)}`);
  check((await countText()).includes(`Showing ${want} of ${N}`), `count text for ${JSON.stringify(f)}`);
}
await apply({ evidence: 'simulation' });
check(await page.isHidden('ul[data-list="counted"]') && await page.isVisible('#p-ca3'), 'CA3 alone, under "not counted"');
await apply({ q: 'Seseña' });
const ses = await page.$$eval('.ip[data-id]', (els) => els.filter((e) => !e.hidden).map((e) => e.dataset.id).sort());
check(JSON.stringify(ses) === JSON.stringify(['int_bleu', 'int_innov8']), `search "Seseña" finds Bleu and Innov8 (${ses})`);
await apply({ q: 'synergy tech' });
check((await visible()) === 1 && await page.isVisible('#p-syntech'), 'search by canonical name');

// Empty state and clear.
await apply({ platform: 'nao', territory: 'japan' });
check(await visible() === 0 && await page.isVisible('#if-empty'), 'empty state when nothing matches');
await page.click('#if-empty button');
await page.waitForTimeout(200);
check(await visible() === N && await page.isHidden('#if-empty'), 'clear from the empty state shows everything');

// Address state, reload and back.
await apply({ role: 'support' });
await page.selectOption('#if-territory', 'japan');
await page.waitForTimeout(200);
const url = page.url();
check(/role=support/.test(url) && /territory=japan/.test(url), 'filters live in the address');
await page.reload({ waitUntil: 'load' });
check(await page.inputValue('#if-role') === 'support' && await page.inputValue('#if-territory') === 'japan', 'a reload keeps the filters');
check(await visible() === expect({ role: 'support', territory: 'japan' }), 'a reload shows the same providers');
await page.goBack();
await page.waitForTimeout(250);
check(await page.inputValue('#if-territory') === '', 'back restores the previous filters');

// Keyboard: every control reachable in order.
await page.goto(`${BASE}/integrators/`, { waitUntil: 'load' });
await page.focus('#if-q');
const order = [];
const expectedFocus = ['if-q', 'if-role', 'if-service', ...(atlas.counts.capabilities ? ['if-task', 'if-delivery'] : []), 'if-platform', 'if-sector', 'if-territory', 'if-evidence', 'if-intel', ...(atlas.projects.some(p=>p.dossier)?['if-pcountry','if-psite','if-pstage']:[]), 'if-counted', 'if-clear'];
for (let i = 0; i < expectedFocus.length; i += 1) { order.push(await page.evaluate(() => document.activeElement?.id || document.activeElement?.name)); await page.keyboard.press('Tab'); }
check(expectedFocus.every((id,i)=>order[i]===id), `keyboard reaches every control (${order.join(', ')})`);

// Compare up to three.
await page.goto(`${BASE}/integrators/`, { waitUntil: 'load' });
const boxes = await page.$$('.ip-cmp-in');
check(boxes.length === N && await boxes[0].isVisible(), 'every card has a visible Compare box once the script runs');
const ids4 = await page.$$eval('.ip-cmp-in', (els) => els.slice(0, 4).map((e) => e.value));
for (const id of ids4.slice(0, 3)) await page.check(`.ip-cmp-in[value="${id}"]`);
const heads = () => page.$$eval('#cmp-out .cmp-sel thead th', (t) => t.length);
check(await heads() === 4, 'three providers compared side by side');
check(await page.$$eval('#cmp-out .cmp-sel tbody tr', (t) => t.length) === 14, 'fourteen criteria rows including people and public experience');
check(/No score and no ranking/.test(await page.textContent('#cmp-out')), 'the comparison says it has no score');
await page.click(`.ip-cmp-in[value="${ids4[3]}"]`);
check(!(await page.isChecked(`.ip-cmp-in[value="${ids4[3]}"]`)), 'a fourth provider is refused');
await page.waitForTimeout(100);
check(/up to 3/.test(await page.textContent('#cmp-status')), 'the refusal is announced');
check(new URL(page.url()).searchParams.get('cmp') === ids4.slice(0, 3).join(','), 'the selection lives in the address');
await page.reload({ waitUntil: 'load' });
check(await heads() === 4, 'a reload keeps the comparison');
await page.focus('.cmp-rm');
await page.keyboard.press('Enter');
check(await heads() === 3, 'Remove works from the keyboard');
check(await page.evaluate(() => ['cmp-rm', 'ip-cmp-in'].some((c) => document.activeElement?.classList.contains(c))), 'focus stays on a comparison control after removing');
await page.click('#cmp-clear');
check(await page.$$eval('#cmp-out .cmp-sel', (t) => t.length) === 0 && !new URL(page.url()).searchParams.get('cmp'), 'Clear comparison empties it and the address');
check(errors.length === 0, `no script errors with the comparison (${errors.join('; ')})`);
// Phone: the comparison stacks by criterion, no horizontal scroll.
const mob = await browser.newPage({ viewport: { width: 375, height: 800 } });
await mob.goto(`${BASE}/integrators/?cmp=${ids4.slice(0, 3).join(',')}#compare-selected`, { waitUntil: 'load' });
check(await mob.$eval('#cmp-out .cmp-sel thead', (t) => getComputedStyle(t).display === 'none'), 'on a phone the comparison stacks by criterion');
check(await mob.evaluate(() => document.documentElement.scrollWidth - window.innerWidth) <= 0, 'comparison at 375px: no horizontal scroll');
await mob.close();
// Without JavaScript: every provider readable, the comparison note shown, no inert controls.
const ctx = await browser.newContext({ javaScriptEnabled: false });
const nojs = await ctx.newPage();
await nojs.goto(`${BASE}/integrators/`, { waitUntil: 'load' });
check(await nojs.$$eval('.ip[data-id]', (e) => e.length) === N && await nojs.isVisible('#cmp-empty') && await nojs.isHidden('#cmp-tray') && await nojs.isHidden('.ip-cmp'), 'without JavaScript: every provider, the comparison note, no inert controls');
await ctx.close();
check(errors.length === 0, `no script errors (${errors.join('; ')})`);

// Narrow screens: no horizontal page scroll.
for (const w of [320, 375, 390, 430]) {
  for (const path of ['/integrators/', '/companies/innov8-robotics/', '/companies/ca3/']) {
    const m = await browser.newPage({ viewport: { width: w, height: 800 } });
    await m.goto(`${BASE}${path}`, { waitUntil: 'load' });
    const over = await m.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    check(over <= 0, `${path} at ${w}px: no horizontal scroll (${over}px)`);
    await m.close();
  }
}
// Reload a shared URL and check both the provider and its matching dossier.
const projectPage = await browser.newPage({ viewport: { width: 320, height: 700 } });
for (const [pcountry, psite, pstage, id, expected] of [
  ['hungary', 'Kecskemet', 'trial', 'proj_apptronik_mercedes_kitting', true],
  ['germany', 'Kecskemét', 'trial', 'proj_apptronik_mercedes_kitting', false],
  ['germany', 'Sindelfingen', 'trial', 'proj_apptronik_mercedes_kitting', true],
  ['hungary', 'Sindelfingen', 'trial', 'proj_apptronik_mercedes_kitting', false],
  ['germany', '', 'pilot', 'proj_apptronik_mercedes_kitting', false],
  ['spain', 'Sesena', 'trial', 'novares-sesena', true],
  ['spain', 'Lens', 'trial', 'novares-sesena', false],
  ['spain', 'Navarra', '', 'txistu', false],
  ['', 'Polo IRIS', '', 'txistu', false],
]) {
  const query = new URLSearchParams({ pcountry, psite, pstage });
  await projectPage.goto(`${BASE}/integrators/?${query}`);
  for (const [key, value] of query) check(await projectPage.inputValue('#if-' + key) === value, `restore ${key} for ${query}`);
  const link = projectPage.locator(`[data-pjm] a[href="#project-${id}"]`).first();
  check(await link.count() && await link.isVisible() === expected, `matching dossier ${id} for ${query}`);
  check(await link.locator('xpath=ancestor::*[@data-sites][1]').isVisible() === expected, `provider for ${query}`);
}
await projectPage.close();

await browser.close();

// Every profile and every earlier address, anonymously.
const category = await (await fetch(`${BASE}/integrators/`)).text();
for (const p of atlas.providers) {
  const anchor = `p-${p.id.replace(/^int_/, '').replace(/_/g, '-')}`;
  const path = category.match(new RegExp(`id="${anchor}"[\\s\\S]*?<h3><a href="(/companies/[^"]+/)">`))?.[1];
  check(Boolean(path), `${p.id} linked from /integrators/`);
  if (!path) continue;
  const r = await fetch(`${BASE}${path}`);
  const html = await r.text();
  check(r.status === 200 && html.includes('Integrator profile') && html.includes(p.display_name.replace(/&/g, '&amp;')), `${p.id}: profile at ${path}`);
}
for (const slug of ['syntech', 'mine', 'bravo', 'intec', 'bumerania', 'amerevo', 'rh-bots']) {
  const r = await fetch(`${BASE}/companies/${slug}/`);
  check(r.status === 200 && (await r.text()).includes('Integrator profile'), `earlier address /companies/${slug}/ still serves its profile`);
}

// Backend freshness, separately from the site.
if (API) {
  const prev = await (await fetch(`${API}/v1/datasets/integrators/preview`)).json();
  check(prev.total_rows === N && prev.rows?.length === N, `API serves ${N} providers to visitors (${prev.total_rows})`);
  check(Object.keys(prev.rows?.[0] ?? {}).filter((k) => !k.startsWith('_') && k !== 'id').length >= 26, 'API rows carry the 26 fields');
  const ids = new Set((prev.rows ?? []).map((r) => r.provider_id));
  check(atlas.providers.every((p) => ids.has(p.id)), 'API provider ids match the site');
  const full = await fetch(`${API}/v1/datasets/integrators`);
  check(full.status === 200, 'API full rows are free without a session');
  const s = await (await fetch(`${API}/v1/search?q=${encodeURIComponent('Synergy Tech')}`)).json();
  check((s.results ?? []).some((x) => x.category === 'integrators' && /Synergy Tech/.test(x.title)), 'API search finds Synergy Tech by its canonical name');
}

if (failed.length) {
  console.error(`Integrators check FAILED (${failed.length} of ${passed + failed.length}):\n- ${failed.join('\n- ')}`);
  process.exit(1);
}
console.log(`Integrators check passed: ${passed} checks (${BASE}${API ? `, API ${API}` : ''}).`);
