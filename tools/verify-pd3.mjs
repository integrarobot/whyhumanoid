// Real-browser check of WH-PD3-20261207 (7 Dec 2026) against a local server: the real app (server/public), the real API
// (server/src/app.js) on Node's SQLite, and the fictional fixtures of server/test/pd3-fixtures.js. Nothing leaves this
// machine and no real project, customer or supplier data is used.
//   node tools/verify-pd3.mjs [--shots <dir>]
// Checks, at 320, 390 and 1440 px without page overflow and with no script errors:
// - Deployments case view: a subscriber sees the operational scope by step; a signed-in non-subscriber and a visitor see
//   only that it exists and the free comparison link, never a subscriber-only value.
// - The deep link #planner/compare/<case>: a visitor is asked to sign in and returns to the comparison after signing in.
// - Task editor: a work-scope step added and edited with the keyboard, saved, summarised (no percentages), and kept when
//   another field of the task is edited.
// - Comparison tab: task and option chosen, dimensions with their states, an assessment saved, a suggestion confirmed as
//   an open question (only after confirmation), the saved comparison marked stale after a work-scope change.
// - Scenario editor: the analysis shown, the breakdown applied once, a proposal previewed (nothing written) and accepted
//   as a new draft scenario while the reviewed scenario stays unchanged.
// - Rolling release: with the previous Worker's model descriptor, an existing scenario and task open and save without a
//   script error, no PD3 editor is drawn, and the stored PD3 fields are kept.
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { readFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const root = fileURLToPath(new URL('../', import.meta.url));
const { setup, sendWebhook, subscriptionEvent, T0 } = await import('../server/test/helpers.js');
const { ownerWithCase } = await import('../server/test/planner-fixtures.js');
const { testProtocol } = await import('../server/test/planner-procurement-fixtures.js');
const { BREAKDOWN, MARK, TARGET, scenarioFile, workbook } = await import('../server/test/pd3-fixtures.js');
const arg = (n) => (process.argv.includes(n) ? process.argv[process.argv.indexOf(n) + 1] : null);
const shots = arg('--shots');
if (shots) mkdirSync(shots, { recursive: true });

const ctx = await setup({ workbook: workbook(), plannerProcurementEnabled: true });
let browserApp;
const server = createServer(async (req, res) => {
  const url = new URL(req.url, base);
  const chunks = [];
  for await (const c of req) chunks.push(c);
  if (url.pathname.startsWith('/v1/')) {
    const r = await browserApp(new Request(url, { method: req.method, headers: req.headers, body: ['GET', 'HEAD'].includes(req.method) ? undefined : Buffer.concat(chunks) }));
    res.writeHead(r.status, { ...Object.fromEntries([...r.headers].filter(([k]) => k !== 'set-cookie')), ...(r.headers.getSetCookie().length ? { 'set-cookie': r.headers.getSetCookie() } : {}) });
    res.end(Buffer.from(await r.arrayBuffer()));
    return;
  }
  const file = url.pathname === '/' ? 'index.html' : url.pathname.slice(1);
  if (!['index.html', 'premium.js'].includes(file)) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'content-type': file.endsWith('.js') ? 'text/javascript' : 'text/html; charset=utf-8' });
  res.end(readFileSync(`${root}server/public/${file}`));
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const base = `http://localhost:${server.address().port}`;
const { createApp } = await import('../server/src/app.js');
browserApp = createApp({ db: ctx.db, config: { ...ctx.config, premiumUrl: `${base}/`, appUrl: `${base}/`, allowedOrigins: [base] }, gateway: ctx.gateway, mailer: ctx.mailer, clock: () => ctx.now(), log: { error() {} }, fetchPublic: async () => new Response('not found', { status: 404 }) });

// Fictional accounts: a subscriber with a case, and a Planner owner without the subscription.
const sub = await ownerWithCase(ctx, 'pd3-browser-sub@example.com');
await sendWebhook(ctx, subscriptionEvent({ accountId: sub.accountId, periodEnd: T0 + 86400 * 30 }));
const free = await ownerWithCase(ctx, 'pd3-browser-free@example.com');
const call = async (o, method, path, body) => {
  const cur = await (await ctx.call('GET', `/v1/planner/cases/${o.caseId}`, { token: o.session })).json();
  const r = await ctx.call(method, `/v1/planner/cases/${o.caseId}${path}`, { token: o.session, body: { revision: cur.case.revision, ...body } });
  return { status: r.status, body: await r.json() };
};
const apiCase = async (o) => (await ctx.call('GET', `/v1/planner/cases/${o.caseId}`, { token: o.session })).json();
const task = sub.tasks[0];
const option = (await call(sub, 'POST', '/items', { kind: 'option', data: { title: 'Strider pilot', selection_scope: 'named_configuration', configuration: 'Example Robotics Strider S3 with crate gripper' } })).body.item;
const noApply = { ...BREAKDOWN() }; delete noApply.applied_value;
const scenario = (await call(sub, 'POST', '/items', { kind: 'scenario', status: 'reviewed', data: { title: 'Cell A (fictional)', task_ref: task.id, option_ref: option.id, economics: scenarioFile(), intervention: { breakdown: noApply, target: TARGET } } })).body.item;

// Two more fictional scenarios: B, to check that one editor action affects only the scenario on screen, and C with an
// unknown operating cost, whose target is neither met nor unmet.
const scenB = (await call(sub, 'POST', '/items', { kind: 'scenario', data: { title: 'Cell B (fictional)', task_ref: task.id, economics: scenarioFile(), intervention: { breakdown: noApply, target: TARGET } } })).body.item;
const unknownFile = scenarioFile(); unknownFile.scenarios[0].operation.maintenance.value = null;
const scenC = (await call(sub, 'POST', '/items', { kind: 'scenario', data: { title: 'Cell C unknown maintenance (fictional)', task_ref: task.id, economics: unknownFile, intervention: { breakdown: noApply, target: TARGET } } })).body.item;
// D and a failed acceptance test of the same task: 8 interventions per 100 accepted units against at most 5. Negative pilot
// evidence is still a measured rate, usable with its failed outcome shown, and the test and requirement stay unchanged.
const scenD = (await call(sub, 'POST', '/items', { kind: 'scenario', data: { title: 'Cell D failed pilot test (fictional)', task_ref: task.id, economics: scenarioFile(), intervention: { breakdown: noApply, target: TARGET } } })).body.item;
const failReq = (await call(sub, 'POST', '/items', { kind: 'requirement', data: { title: 'Interventions within the agreed rate (fictional)', level: 'mandatory', task_ref: task.id } })).body.item;
const failTest = (await call(sub, 'POST', '/procurement', { collection: 'tests', data: { ...testProtocol(failReq.id), title: 'Intervention rate over five shifts (fictional)', unit: 'events/100 accepted units', comparison: 'at_most', target: 5, status: 'failed', result: 'Eight interventions per 100 accepted units (fictional).', result_value: 8, result_source: 'Fictional pilot log, sheet 3', tested_by: 'Shift lead (fictional)', tested_on: '2026-12-05' } })).body.record;

const results = [];
const check = (ok, label) => { results.push([ok, label]); if (!ok) console.log(`FAIL ${label}`); };
const browser = await chromium.launch();
const errors = [];
async function signedIn(email, viewport, hash = '', prepare = null) {
  const context = await browser.newContext({ viewport });
  if (prepare) await prepare(context);
  const page = await context.newPage();
  page.on('pageerror', (e) => errors.push(`${email}: ${e.message}`));
  page.on('dialog', (d) => d.accept());
  const ml = await browserApp(new Request(`${base}/v1/auth/magic-link`, { method: 'POST', headers: { origin: base, 'content-type': 'application/json' }, body: JSON.stringify({ email }) }));
  if (ml.status >= 300) throw new Error(`magic link ${ml.status}: ${await ml.text()}`);
  const token = /#login=(\S+)/.exec(ctx.mailer.outbox.at(-1).text)[1];
  if (hash) { await page.goto(`${base}/${hash}`); await page.waitForTimeout(300); await page.goto('about:blank'); }
  await page.goto(`${base}/#login=${token}`);
  await page.focus('#confirm-login-btn');
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => document.getElementById('who') && !document.getElementById('who').hidden, null, { timeout: 8000 }).catch(async (e) => { console.log('SIGNIN', email, (await page.textContent('body')).replace(/\s+/g, ' ').slice(0, 600), ctx.mailer.outbox.at(-1).text.slice(0, 300)); throw e; });
  return page;
}
const settle = (page) => page.waitForFunction(() => !document.getElementById('db-panel').hasAttribute('aria-busy')).then(() => page.waitForTimeout(250));
const go = async (page, hash) => { await page.evaluate((h) => { location.hash = h; }, hash); await settle(page); };
const overflow = (page) => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
const saved = (page) => page.waitForFunction(() => /saved/i.test(document.querySelector('#pl-dlg-save, #pl-save')?.textContent || ''));
const shot = async (page, name) => { if (shots) await page.screenshot({ path: `${shots}/${name}.png`, fullPage: false }); };
// Polls a server-side condition (a debounced save) for up to 8 s; returns its value or null.
const until = async (fn) => { for (let i = 0; i < 40; i += 1) { const v = await fn(); if (v) return v; await new Promise((r) => setTimeout(r, 200)); } return null; };
const leak = (text) => new RegExp(MARK).test(text);

try {
  // 1. Deployments case view and the deep link, as a visitor, a non-subscriber and a subscriber.
  {
    const context = await browser.newContext({ viewport: { width: 390, height: 860 } });
    const page = await context.newPage();
    page.on('pageerror', (e) => errors.push(`visitor: ${e.message}`));
    await page.goto(`${base}/#case/dep_fxalpha`);
    await settle(page);
    const body = await page.textContent('#db-panel');
    check(/Operational scope/.test(body) && body.includes(`${MARK}_SUBTASK`) && !body.includes(`${MARK}_DRAFT`) && await page.locator('a[href="#planner/compare/dep_fxalpha"]').count() === 1, 'visitor: the case view says the scope exists, links the free comparison, shows no subscriber value');
    await go(page, '#planner/compare/dep_fxalpha');
    check(/Sign in with your email to compare/.test(await page.textContent('#db-panel')), 'visitor: the deep link asks to sign in');
    await context.close();
  }
  {
    const page = await signedIn('pd3-browser-free@example.com', { width: 320, height: 800 });
    await go(page, '#case/dep_fxalpha');
    const body = await page.textContent('#db-panel');
    check(/Operational scope/.test(body) && body.includes(`${MARK}_SUBTASK`) && !body.includes(`${MARK}_DRAFT`) && await overflow(page) <= 1, 'non-subscriber: reviewed steps shown, drafts excluded, no overflow at 320px');
    await go(page, `#planner/${free.caseId}/compare?task=${free.tasks[0].id}&dep=dep_fxalpha`);
    const cmp = await page.textContent('#db-panel');
    check(/complete evidence/.test(cmp) && !cmp.includes(`${MARK}_DRAFT`) && await overflow(page) <= 1, 'non-subscriber: the comparison uses public evidence only, at 320px');
    await page.context().close();
  }
  // Sign-in return: a visitor opens the deep link, signs in, and lands on the comparison chooser.
  {
    const page = await signedIn('pd3-browser-sub@example.com', { width: 390, height: 860 }, '#planner/compare/dep_fxalpha');
    await go(page, '#planner');
    check(/Compare dep_fxalpha with your project/.test(await page.textContent('#db-panel')), 'sign-in return: the comparison chooser opens after signing in');
    await page.context().close();
  }

  const page = await signedIn('pd3-browser-sub@example.com', { width: 1440, height: 900 });
  // 2. Subscriber case view: the scope by step, attributed, drafts excluded.
  await go(page, '#case/dep_fxalpha');
  {
    const body = await page.textContent('#db-panel');
    check(body.includes(`${MARK}_SUBTASK`) && body.includes('Differing statements') && !body.includes(`${MARK}_DRAFT`) && /Not documented/.test(body), 'subscriber: the scope by step, differing statements kept, draft rows excluded, missing steps not documented');
    await page.click('a[href="#planner/compare/dep_fxalpha"]');
    await settle(page);
    await page.click(`a[href="#planner/${sub.caseId}/compare?dep=dep_fxalpha"]`);
    await settle(page);
    check(await page.locator('#pd-cmp-pick [name="dep"]').inputValue() === 'dep_fxalpha', 'deep link: the case identifier is carried into the comparison form');
  }
  // 3. Task editor: a work-scope step with the keyboard; kept when the title changes.
  await go(page, `#planner/${sub.caseId}/tasks`);
  await page.locator(`[data-edit="${task.id}"]`).focus();
  await page.keyboard.press('Enter');
  await page.waitForSelector('dialog.pl-dlg[open]');
  await page.locator('dialog.pl-dlg [data-rows-add]').first().focus();
  await page.keyboard.press('Enter');
  const row = page.locator('dialog.pl-dlg .pl-scope-row').last();
  check(await page.evaluate(() => document.activeElement?.dataset?.s === 'step'), 'task editor: adding a step moves focus to it');
  await row.locator('[data-s="step"]').selectOption('recovery');
  await row.locator('[data-s="description"]').fill('Clear a dropped crate (fictional)');
  await row.locator('[data-s="responsibility"]').selectOption('unknown');
  await saved(page);
  const row2 = await (async () => { await page.locator('dialog.pl-dlg [data-rows-add]').first().click(); return page.locator('dialog.pl-dlg .pl-scope-row').last(); })();
  await row2.locator('[data-s="description"]').fill('Lift crates onto the pallet (fictional)');
  await row2.locator('[data-s="responsibility"]').selectOption('robot');
  await row2.locator('[data-s="covered_by"]').selectOption(option.id);
  await page.waitForTimeout(1200);
  await saved(page);
  let t = (await apiCase(sub)).items.find((i) => i.id === task.id);
  check(t.data.work_scope?.length === 2 && t.data.work_scope[0].responsibility === 'unknown', 'task editor: the steps are saved, unknown stays unknown');
  const out = await page.textContent('dialog.pl-dlg .pl-task-out');
  check(/Retained human work/.test(out) && /Not established/.test(out) && /automates only part of the job/.test(out) && !/\d\s*%/.test(out), 'task editor: the summary shows who does what and partial coverage, without percentages');
  await page.fill('dialog.pl-dlg [name="title"]', 'Move full crates to pallets (fictional)');
  await page.waitForTimeout(1200);
  await saved(page);
  t = (await apiCase(sub)).items.find((i) => i.id === task.id);
  check(t.data.title === 'Move full crates to pallets (fictional)' && t.data.work_scope?.length === 2, 'task editor: editing another field keeps the work scope');
  await shot(page, 'task-editor-1440');
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !document.querySelector('dialog.pl-dlg[open]'));
  check(await page.evaluate((id) => document.activeElement?.dataset?.edit === id, task.id), 'task editor: Escape returns focus to the task');

  // 4. Comparison tab.
  await go(page, `#planner/${sub.caseId}/compare?task=${task.id}&option=${option.id}&dep=dep_fxalpha`);
  {
    const body = await page.textContent('#db-panel .pd-cmp');
    check(/complete evidence/.test(body) && /Partial applicability/.test(body) && /Version differs or is not stated/.test(body) && !/score/i.test(body), 'comparison: subscriber evidence, partial applicability, robot version difference, no score');
    const robotSide = await page.textContent('#db-panel .pd-dim[data-dim="robot"]');
    check(robotSide.includes('Example Robotics Strider S3 with crate gripper') && !/Your project\s*Not stated/.test(robotSide), 'comparison: the robot dimension shows the selected option\'s configuration as the project side');
    await page.selectOption('[data-assess="material_input"]', 'different');
    await page.fill('[data-assess-note="material_input"]', 'Our crates are wet (fictional)');
    await page.click('[data-cmp-save]');
    await settle(page);
    await page.waitForSelector('[data-sug="material_input"][data-type="question"]');
    t = (await apiCase(sub)).items.find((i) => i.id === task.id);
    const c = t.evidence_comparisons?.[0];
    check(c && c.assessments.material_input.value === 'different' && c.state === 'current' && !('_ev' in c), 'comparison: saved with the attributed assessment, current, no fingerprints in the case view');
    const before = (await apiCase(sub)).items.filter((i) => i.kind === 'question').length;
    await page.click('[data-sug="material_input"][data-type="question"]');
    await settle(page);
    const qs = (await apiCase(sub)).items.filter((i) => i.kind === 'question');
    check(qs.length === before + 1 && qs.some((q) => q.status === 'open' && /comparison with published case dep_fxalpha/i.test(q.data.asked_by || '')), 'comparison: a confirmed suggestion becomes one open question');
    await shot(page, 'compare-1440');
    for (const width of [320, 390]) {
      await page.setViewportSize({ width, height: 860 });
      await page.waitForTimeout(200);
      check(await overflow(page) <= 1, `comparison: no page overflow at ${width}px`);
      await shot(page, `compare-${width}`);
    }
    await page.setViewportSize({ width: 1440, height: 900 });
  }
  // A work-scope change makes the saved comparison stale.
  {
    const cur = (await apiCase(sub)).items.find((i) => i.id === task.id);
    const w = await call(sub, 'POST', `/items/${task.id}`, { data: { ...cur.data, work_scope: cur.data.work_scope.map((e, i) => (i === 0 ? { ...e, effort_value: 3, effort_unit: 'min_per_event' } : e)) } });
    check(w.status === 200, 'comparison: the work-scope change is saved');
    await go(page, `#planner/${sub.caseId}/tasks`);
    await go(page, `#planner/${sub.caseId}/compare?task=${task.id}&option=${option.id}&dep=dep_fxalpha`);
    check(/needs refresh \(project changed\)/i.test(await page.textContent('#db-panel')), 'comparison: a work-scope change marks the saved comparison for refresh');
  }

  // 5. Scenario editor: analysis, apply once, proposal preview and acceptance.
  await go(page, `#planner/${sub.caseId}/options`);
  await page.click(`[data-edit="${scenario.id}"]`);
  await page.waitForSelector('dialog.pl-dlg[open] .pl-iv-out');
  {
    const out = await page.textContent('dialog.pl-dlg .pl-iv-out');
    check(/Conditional scenario/.test(out) && /not used until you apply it|differs from the aggregate/.test(out) && /Installation \(once, not recurring\)/.test(out) && /Necessary condition only/.test(out), 'scenario: analysis labelled conditional; breakdown not applied; installation apart; load is a necessary condition only');
    await page.click('[data-apply-bd]');
    await page.waitForFunction(() => /The support input of the scenario is the breakdown total, applied once/.test(document.querySelector('dialog.pl-dlg .pl-iv-out')?.textContent || ''));
    const s1 = (await apiCase(sub)).items.find((i) => i.id === scenario.id);
    check(Math.abs(s1.data.economics.scenarios[0].support.hours_per_unit.value - 0.02) < 1e-9 && s1.data.intervention.breakdown.applied_value !== undefined, 'scenario: the breakdown is applied once to the aggregate support input');
    const formSupport = await page.locator('dialog.pl-dlg [data-econ="scenarios.0.support.hours_per_unit"][data-part="value"]').inputValue();
    check(Math.abs(Number(formSupport) - 0.02) < 1e-9, 'scenario: the editor shows the applied value, so a later edit never reverts it');
    await page.locator('dialog.pl-dlg .pl-prop summary').click();
    await page.selectOption('dialog.pl-dlg .pl-obs-row [data-o="parameter"]', 'breakdown.int.events_per_100_accepted');
    await page.fill('dialog.pl-dlg .pl-obs-row [data-o="value"]', '8');
    await page.fill('dialog.pl-dlg .pl-obs-row [data-o="label"]', 'Pilot day 1 tally (fictional)');
    const revBefore = (await apiCase(sub)).case.revision;
    await page.click('dialog.pl-dlg .pl-prop-form button[type="submit"]');
    await page.waitForSelector('dialog.pl-dlg [data-prop-accept]');
    check((await apiCase(sub)).case.revision === revBefore && /4 → 8/.test(await page.textContent('dialog.pl-dlg .pl-prop-out')), 'scenario: the proposal preview shows the mapping and writes nothing');
    await shot(page, 'scenario-1440');
    await page.click('dialog.pl-dlg [data-prop-accept]');
    await page.waitForFunction((id) => document.querySelector('dialog.pl-dlg[open] #pl-dlg-title') && !document.querySelector(`dialog.pl-dlg[open] [data-apply-bd]`) && /Created from a proposal/.test(document.querySelector('dialog.pl-dlg[open]')?.textContent || ''), scenario.id);
    const items = (await apiCase(sub)).items.filter((i) => i.kind === 'scenario');
    const kept = items.find((i) => i.id === scenario.id), derived = items.filter((i) => i.provenance?.derived_from === scenario.id), next = derived[0];
    check(derived.length === 1 && kept.status === 'reviewed' && kept.data.intervention.breakdown.components.find((c) => c.id === 'int').events_per_100_accepted === 4 && next.status === 'draft' && next.provenance?.derived_from === scenario.id, 'scenario: accepting creates a new draft with provenance; the reviewed scenario is unchanged');
    for (const width of [320, 390]) {
      await page.setViewportSize({ width, height: 860 });
      await page.waitForTimeout(200);
      check(await page.evaluate(() => { const d = document.querySelector('dialog.pl-dlg[open] .db-dlg-body'); return d && d.scrollWidth <= d.clientWidth + 1; }), `scenario editor: no horizontal overflow at ${width}px`);
    }
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => !document.querySelector('dialog.pl-dlg[open]'));
    await page.setViewportSize({ width: 1440, height: 900 });
  }

  // 6. One editor, several scenarios: an action affects exactly the scenario on screen, late answers are dropped, and a
  // proposal is accepted only as previewed.
  {
    const posts = [];
    page.on('request', (r) => { if (r.method() === 'POST' && /\/scenarios\/itm_[^/]+\/proposal/.test(r.url())) posts.push(new URL(r.url()).pathname); });
    const open = async (id) => { await go(page, `#planner/${sub.caseId}/options`); await page.click(`[data-edit="${id}"]`); await page.waitForSelector('dialog.pl-dlg[open] .pl-prop'); await page.locator('dialog.pl-dlg .pl-prop summary').click(); };
    const close = async () => { await page.keyboard.press('Escape'); await page.waitForFunction(() => !document.querySelector('dialog.pl-dlg[open]')); };
    const fillObs = async (value) => {
      await page.selectOption('dialog.pl-dlg .pl-obs-row [data-o="parameter"]', 'breakdown.int.minutes_per_event');
      await page.fill('dialog.pl-dlg .pl-obs-row [data-o="value"]', String(value));
      await page.fill('dialog.pl-dlg .pl-obs-row [data-o="label"]', 'Pilot timing (fictional)');
    };
    // A delayed preview of A must never land in B's editor.
    await open(scenario.id);
    await fillObs(15);
    let release;
    const held = new Promise((r) => { release = r; });
    await page.route('**/proposal', async (route) => { await held; await route.continue(); });
    await page.click('dialog.pl-dlg .pl-prop-form button[type="submit"]');
    await page.waitForTimeout(150);
    await close();
    await open(scenB.id);
    release();
    await page.waitForTimeout(600);
    await page.unroute('**/proposal');
    check(!(await page.locator('dialog.pl-dlg [data-prop-accept]').count()) && !/15/.test(await page.textContent('dialog.pl-dlg .pl-prop-out')), 'editor: a late preview of another scenario is never shown in this one');
    for (let i = 0; i < 2; i += 1) { await close(); await open(i ? scenB.id : scenario.id); }
    posts.length = 0;
    await fillObs(30);
    await page.click('dialog.pl-dlg .pl-prop-form button[type="submit"]');
    await page.waitForSelector('dialog.pl-dlg [data-prop-accept]');
    check(posts.length === 1 && posts[0].endsWith(`/scenarios/${scenB.id}/proposal`), `editor: after several openings one preview is one request for the scenario on screen (${posts.join(', ')})`);
    check(/9 → 30/.test(await page.textContent('dialog.pl-dlg .pl-prop-out')), 'editor: the preview shows the mapping 9 → 30 min/event');
    // Change the value after the preview: the old button is withdrawn; nothing unpreviewed can be created.
    await page.fill('dialog.pl-dlg .pl-obs-row [data-o="value"]', '45');
    check(await page.locator('dialog.pl-dlg [data-prop-accept]').count() === 0 && /Preview again/.test(await page.textContent('dialog.pl-dlg .pl-prop-out')), 'editor: editing an observation after the preview withdraws the create button');
    await page.click('dialog.pl-dlg .pl-prop-form button[type="submit"]');
    await page.waitForSelector('dialog.pl-dlg [data-prop-accept]');
    check(/9 → 45/.test(await page.textContent('dialog.pl-dlg .pl-prop-out')), 'editor: a new preview shows the new mapping');
    posts.length = 0;
    const countBefore = (await apiCase(sub)).items.filter((i) => i.kind === 'scenario').length;
    await page.locator('dialog.pl-dlg [data-prop-accept]').dblclick();
    await page.waitForFunction(() => /Created from a proposal/.test(document.querySelector('dialog.pl-dlg[open]')?.textContent || ''));
    const after = (await apiCase(sub)).items.filter((i) => i.kind === 'scenario');
    const made = after.filter((i) => i.provenance?.derived_from === scenB.id);
    check(after.length === countBefore + 1 && made.length === 1 && made[0].data.intervention.breakdown.components.find((c) => c.id === 'int').minutes_per_event === 45 && posts.filter((x) => x.endsWith('/accept')).length === 1 && posts.every((x) => x.includes(scenB.id)), 'editor: a double click creates exactly one draft, from the previewed values, for the scenario on screen');
    const a = (await apiCase(sub)).items.find((i) => i.id === scenario.id);
    check(a.data.intervention.breakdown.components.find((c) => c.id === 'int').minutes_per_event === 9 && !after.some((i) => i.provenance?.derived_from === scenario.id && i.data.intervention.breakdown.components.find((c) => c.id === 'int').minutes_per_event !== 9), 'editor: scenario A was never touched by B\'s actions');
    await close();
    // Unknown is neither met nor unmet.
    await go(page, `#planner/${sub.caseId}/options`);
    await page.click(`[data-edit="${scenC.id}"]`);
    await page.waitForSelector('dialog.pl-dlg[open] .pl-iv-out');
    const txt = await page.textContent('dialog.pl-dlg .pl-iv-out');
    check(/Not estimable in this scenario/.test(txt) && !/not met|\(met\)/.test(txt), 'scenario: an unknown target outcome is shown as not estimable, never as met or not met');
    await close();
    // A failed acceptance test is offered as a source, mapped as measured with its failed outcome, and left unchanged.
    const caseBefore = await apiCase(sub);
    const testBefore = JSON.stringify(caseBefore.procurement.tests.find((x) => x.id === failTest.id));
    const reqBefore = JSON.stringify(caseBefore.items.find((x) => x.id === failReq.id));
    await open(scenD.id);
    const srcText = await page.locator('dialog.pl-dlg .pl-obs-row [data-o="source"]').textContent();
    check(/Failed test: Intervention rate over five shifts \(fictional\) = 8/.test(srcText), 'proposal: a failed test with an observed value is offered as a source, labelled failed');
    await page.selectOption('dialog.pl-dlg .pl-obs-row [data-o="parameter"]', 'breakdown.int.events_per_100_accepted');
    await page.fill('dialog.pl-dlg .pl-obs-row [data-o="value"]', '8');
    await page.selectOption('dialog.pl-dlg .pl-obs-row [data-o="source"]', `procurement_test:${failTest.id}`);
    await page.click('dialog.pl-dlg .pl-prop-form button[type="submit"]');
    await page.waitForSelector('dialog.pl-dlg [data-prop-accept]');
    const prev = await page.textContent('dialog.pl-dlg .pl-prop-out');
    check(/4 → 8/.test(prev) && /Measured/i.test(prev) && /test failed \(acceptance: at most 5\)/.test(prev) && /requirement stays unmet/.test(prev), 'proposal: the failed test maps as measured and its failed outcome is shown in the review');
    await page.click('dialog.pl-dlg [data-prop-accept]');
    await page.waitForFunction(() => /Created from a proposal/.test(document.querySelector('dialog.pl-dlg[open]')?.textContent || ''));
    check(/test failed \(acceptance: at most 5\)/.test(await page.textContent('dialog.pl-dlg[open]')), 'proposal: the new draft keeps the failed outcome in its provenance');
    const caseAfter = await apiCase(sub);
    check(JSON.stringify(caseAfter.procurement.tests.find((x) => x.id === failTest.id)) === testBefore && JSON.stringify(caseAfter.items.find((x) => x.id === failReq.id)) === reqBefore, 'proposal: the failed test and its requirement are unchanged (not accepted, not validated)');
    await close();
  }
  await page.context().close();

  // 7. Rolling release: the new app with the model descriptor of the previous Worker (no work_scope on tasks, no
  // intervention, task_ref or option_ref on scenarios). An existing economic scenario opens and saves without a script
  // error, offers no proposal editor, and keeps the stored PD3 fields it does not draw.
  {
    const errBefore = errors.length;
    const legacy = await signedIn('pd3-browser-sub@example.com', { width: 1280, height: 900 }, '', (context) => context.route('**/v1/planner/model', async (route) => {
      const r = await route.fetch();
      const m = await r.json();
      m.kinds.task.fields = m.kinds.task.fields.filter((f) => f.id !== 'work_scope');
      m.kinds.scenario.fields = m.kinds.scenario.fields.filter((f) => !['intervention', 'task_ref', 'option_ref'].includes(f.id));
      await route.fulfill({ response: r, json: m });
    }));
    await go(legacy, `#planner/${sub.caseId}/options`);
    const stored = (await apiCase(sub)).items.find((i) => i.id === scenB.id);
    await legacy.click(`[data-edit="${scenB.id}"]`);
    const opened = await legacy.waitForSelector('dialog.pl-dlg[open] form', { timeout: 5000 }).then(() => true, () => false);
    check(opened && errors.length === errBefore, `legacy model: an existing economic scenario opens without a script error${errors.length > errBefore ? ': ' + errors.slice(errBefore).join(' | ') : ''}`);
    check(await legacy.locator('dialog.pl-dlg .pl-prop').count() === 0 && await legacy.locator('dialog.pl-dlg [data-intervention]').count() === 0, 'legacy model: no proposal or intervention editor is drawn from an assumed schema');
    await legacy.fill('dialog.pl-dlg [name="title"]', 'Cell B renamed under the previous model (fictional)');
    const after = await until(async () => { const x = (await apiCase(sub)).items.find((i) => i.id === scenB.id); return x.data.title.includes('previous model') && x; });
    check(after && after.data.title === 'Cell B renamed under the previous model (fictional)' && JSON.stringify(after.data.intervention) === JSON.stringify(stored.data.intervention) && after.data.task_ref === stored.data.task_ref && JSON.stringify(after.data.economics) === JSON.stringify(stored.data.economics), 'legacy model: editing keeps the stored intervention, task link and economics');
    await legacy.keyboard.press('Escape');
    await go(legacy, `#planner/${sub.caseId}/tasks`);
    const storedTask = (await apiCase(sub)).items.find((i) => i.id === task.id);
    await legacy.click(`[data-edit="${task.id}"]`);
    await legacy.waitForSelector('dialog.pl-dlg[open] form');
    await legacy.fill('dialog.pl-dlg [name="title"]', 'Move full crates to pallets, previous model (fictional)');
    const t2 = await until(async () => { const x = (await apiCase(sub)).items.find((i) => i.id === task.id); return x.data.title.includes('previous model') && x; });
    check(t2 && JSON.stringify(t2.data.work_scope) === JSON.stringify(storedTask.data.work_scope) && t2.data.work_scope?.length === 2 && errors.length === errBefore, 'legacy model: editing a task keeps its stored work scope, with no script error');
    await legacy.context().close();
  }
} finally {
  await browser.close();
  server.close();
}
check(errors.length === 0, `no script errors${errors.length ? ': ' + errors.join(' | ') : ''}`);
const failed = results.filter(([ok]) => !ok);
console.log(`PD3 browser check: ${results.length - failed.length}/${results.length} passed.`);
process.exit(failed.length ? 1 : 0);
