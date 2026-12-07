#!/usr/bin/env node
// Browser check of Planner acceptance-trial drafts (WH-EVAL3, 7 Dec 2026), with a local app on synthetic Planner data
// and the committed public evaluated-configurations snapshot (changed only in memory for the "changed" status).
// Checks: the Atlas link #planner/acceptance/<result> chooses a case; the result id is prefilled; a draft starts with a
// frozen reference and empty owner fields; percentage and mean-score values are formatted by unit and measure kind;
// suggestions carry their provenance and no threshold; the owner's threshold saves; a changed published result shows
// as changed; the export downloads; nothing private reaches the URL; no horizontal scroll at 390 px; no script errors.
// Usage: node tools/verify-acceptance.mjs [--shots <dir>]
import { createServer } from 'node:http';
import { readFileSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const root = fileURLToPath(new URL('../', import.meta.url));
const { setup, sendWebhook, subscriptionEvent } = await import('../server/test/helpers.js');
const { FIXTURES, ownerWithCase } = await import('../server/test/planner-fixtures.js');
const { CONFIGURATIONS_PATH } = await import('../server/src/benchmarks/public.js');
const arg = (n) => (process.argv.includes(n) ? process.argv[process.argv.indexOf(n) + 1] : null);
const shots = arg('--shots');
if (shots) mkdirSync(shots, { recursive: true });

const snapshot = JSON.parse(readFileSync(`${root}data/benchmarks/configurations.json`, 'utf8'));
const SET_A = 'res-set-bottle-astra-20261125-success';
const RC_C = 'res-robodojo-rc-tier1-astra-codex-20261122-mean';
const PRIVATE = 'PRIVATE_THRESHOLD_NOTE_7f3a';

const ctx = await setup({ plannerIntakeEnabled: true });
ctx.publicFiles.set(CONFIGURATIONS_PATH, JSON.stringify(snapshot));
const o = await ownerWithCase(ctx, 'trials@example.com', FIXTURES.healthcare);
await sendWebhook(ctx, subscriptionEvent({ accountId: o.accountId }));
// A second task, for the percentage mean-score result.
{
  const rev = (await (await ctx.call('GET', `/v1/planner/cases/${o.caseId}`, { token: o.session })).json()).case.revision;
  const r = await (await ctx.call('POST', `/v1/planner/cases/${o.caseId}/items`, { token: o.session, body: { revision: rev, kind: 'task', data: { title: 'Synthetic second task' } } })).json();
  o.tasks[1] = r.item ?? { id: r.id };
}
const { createApp } = await import('../server/src/app.js');
let base;
const server = createServer(async (req, res) => {
  const url = new URL(req.url, base);
  const chunks = [];
  for await (const c of req) chunks.push(c);
  if (url.pathname.startsWith('/v1/')) {
    const r = await app(new Request(url, { method: req.method, headers: req.headers, body: ['GET', 'HEAD'].includes(req.method) ? undefined : Buffer.concat(chunks) }));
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
base = `http://localhost:${server.address().port}`;
ctx.config.allowedOrigins.push(base);
ctx.config.appUrl = `${base}/`;
const fetchPublic = async (path) => (ctx.publicFiles.has(path) ? new Response(ctx.publicFiles.get(path), { status: 200, headers: { 'content-type': 'application/json' } }) : new Response('not found', { status: 404 }));
const app = createApp({ db: ctx.db, config: { ...ctx.config, premiumUrl: `${base}/`, allowedOrigins: [base] }, gateway: ctx.gateway, mailer: ctx.mailer, clock: () => ctx.now(), log: { error() {} }, fetchPublic });

const results = [];
const check = (ok, label) => { results.push([ok, label]); if (!ok) console.log(`FAIL ${label}`); };
const errors = [];
const browser = await chromium.launch(process.env.WH_CHROMIUM ? { executablePath: process.env.WH_CHROMIUM } : {});
const idle = (page) => page.waitForFunction(() => !document.getElementById('db-panel').hasAttribute('aria-busy')).then(() => page.waitForTimeout(300));
try {
  for (const viewport of [{ width: 1280, height: 900 }, { width: 390, height: 844 }]) {
    const w = viewport.width;
    const context = await browser.newContext({ viewport, acceptDownloads: true });
    const page = await context.newPage();
    page.on('pageerror', (e) => errors.push(`${w}: ${e.message}`));
    const urls = [];
    page.on('request', (r) => urls.push(r.url()));
    await app(new Request(`${base}/v1/auth/magic-link`, { method: 'POST', headers: { origin: base, 'content-type': 'application/json' }, body: JSON.stringify({ email: 'trials@example.com' }) }));
    const token = /#login=(\S+)/.exec(ctx.mailer.outbox.at(-1).text)[1];
    await page.goto(`${base}/#login=${token}`);
    await page.click('#confirm-login-btn');
    await page.waitForFunction(() => document.getElementById('who') && !document.getElementById('who').hidden);

    // The Atlas link chooses a case; nothing is created yet.
    await page.evaluate((r) => { location.hash = `planner/acceptance/${r}`; }, SET_A);
    await idle(page);
    check(/Plan an acceptance trial from res-set-bottle/.test(await page.textContent('#db-title')), `${w}: the Atlas link opens the case chooser`);
    await page.click(`#db-panel a[href^="#planner/${o.caseId}/acceptance"]`);
    await idle(page);
    check((await page.inputValue('#pat-new input[name=result]')) === SET_A, `${w}: the result id is prefilled from the link`);
    check(/never accepts|does not transfer/.test(await page.textContent('.pl-guide')), `${w}: the tab says a draft accepts nothing`);
    await page.selectOption('#pat-new select[name=task]', o.tasks[0].id);
    await page.click('#pat-new button[type=submit]');
    await page.waitForSelector('[data-pat]');
    await idle(page);
    const card = page.locator('[data-pat]').first();
    const text = await card.textContent();
    check(/Reference unchanged/.test(text), `${w}: a new draft shows the reference unchanged`);
    check(/: 0 of 6 episodes/.test(text), `${w}: a full-success count is written as "x of n episodes"`);
    check((await card.locator('input[name=title]').inputValue()) === '' && (await card.locator('input[name=value]').inputValue()) === '', `${w}: owner fields start empty; no threshold is suggested`);
    await card.locator('details summary').click();
    check(/From res-set-bottle/.test(await card.locator('details').textContent()) && /None is a threshold/.test(await card.locator('details').textContent()), `${w}: suggestions carry their provenance and are not thresholds`);
    // The owner's threshold and a private note save; the URL never carries them.
    await card.locator('input[name=title]').fill('Ward bottle trial');
    await card.locator('select[name=comparator]').selectOption('at_least');
    await card.locator('input[name=value]').fill('90');
    await card.locator('input[name=unit]').fill('%');
    await card.locator('textarea[name=notes]').fill(PRIVATE);
    // The structured plan fields of the brief, each with its prompt.
    for (const name of ['required_output', 'objects_variations', 'action_sequence', 'human_preparation', 'allowed_interventions', 'recovery', 'damage_rejection_criteria', 'unanswered_questions']) {
      check((await card.locator(`textarea[name=${name}]`).count()) === 1, `${w}: plan field ${name} is present`);
    }
    check(/Still open: Required output/.test(await card.textContent()), `${w}: open plan fields are listed`);
    await card.locator('textarea[name=required_output]').fill('Bottle capped and upright on the tray.');
    await card.locator('textarea[name=action_sequence]').fill('Pick, place, cap, release.');
    await card.locator('input[name=target_time_value]').fill('45');
    await card.locator('select[name=target_time_unit]').selectOption('seconds');
    await card.locator('button[type=submit]').click();
    await page.waitForFunction(() => /Saved/.test(document.querySelector('[data-pat-msg]')?.textContent || ''));
    const saved = await (await ctx.call('GET', `/v1/planner/cases/${o.caseId}/acceptance-trials`, { token: o.session })).json();
    check(saved.trials[0].data.threshold?.value === 90 && saved.trials[0].data.notes === PRIVATE, `${w}: the owner's threshold and notes save`);
    check(saved.trials[0].data.required_output === 'Bottle capped and upright on the tray.' && saved.trials[0].data.target_time?.value === 45 && saved.trials[0].data.target_time?.unit === 'seconds', `${w}: structured fields and target time save`);
    // The task changes after the draft: a visible warning, no silent rebind; the explicit acknowledgement refreezes it.
    {
      const item = (await (await ctx.call('GET', `/v1/planner/cases/${o.caseId}`, { token: o.session })).json());
      const r = await ctx.call('POST', `/v1/planner/cases/${o.caseId}/items/${o.tasks[0].id}`, { token: o.session, body: { revision: item.case.revision, data: { ...item.items.find((i) => i.id === o.tasks[0].id).data, accepted_result: `Changed acceptance rule ${w}` } } });
      check(r.status === 200, `${w}: synthetic task edit ${r.status} ${r.status === 200 ? "" : (await r.text()).slice(0, 200)}`);
      await page.evaluate(() => { location.hash = location.hash.split('?')[0] + '?t=' + Date.now(); });
      await idle(page);
      const c0 = page.locator('[data-pat]', { hasText: 'Ward bottle trial' });
      check(/Task changed since this draft was planned/.test(await c0.textContent()) && /accepted result/.test(await c0.textContent()), `${w}: a changed task shows a warning with the changed fields`);
      await c0.locator('[data-pat-ack]').click();
      await page.waitForFunction(() => !document.querySelector('[data-pat-ack]'));
      await idle(page);
      check(!/Task changed since/.test(await page.locator('[data-pat]', { hasText: 'Ward bottle trial' }).textContent()), `${w}: the acknowledgement clears the warning`);
    }
    check(!urls.some((u) => u.includes(PRIVATE) || /threshold/.test(new URL(u).search)) && !page.url().includes(PRIVATE), `${w}: no private value in any URL`);
    // A second task from the mean-score result: no "of n" wording for a mean score.
    {
      await page.selectOption('#pat-new select[name=task]', o.tasks[1].id);
      await page.fill('#pat-new input[name=result]', RC_C);
      await page.click('#pat-new button[type=submit]');
      await page.waitForFunction(() => document.querySelectorAll('[data-pat]').length === 2);
      await idle(page);
      const second = await page.locator('[data-pat]', { hasText: 'Synthetic second task' }).textContent();
      check(/\d+(\.\d+)?%/.test(second) && !/ of \d+ ?%/.test(second) && /\(n = \d+\)/.test(second), `${w}: a percentage mean score is a percentage with its n, never "x of n %"`);
    }
    // The published result changes (in memory): the card says so with the field.
    const changed = structuredClone(snapshot);
    const res = changed.results.find((r) => r.id === SET_A) ?? null;
    if (res) {
      res.limitations += ' Synthetic correction.';
      ctx.publicFiles.set(CONFIGURATIONS_PATH, JSON.stringify(changed));
      await page.evaluate(() => { location.hash = location.hash.split('?')[0] + '?r=1'; });
      await idle(page);
      const first = await page.locator('[data-pat]', { hasText: 'Ward bottle trial' }).textContent();
      check(/Published result changed/.test(first) && /Changed: [^.]*limitations/.test(first), `${w}: a changed published result shows as changed with the field`);
      ctx.publicFiles.set(CONFIGURATIONS_PATH, JSON.stringify(snapshot));
    } else check(false, `${w}: the snapshot exposes the result to change`);
    // A removed task: the draft stays readable and removable, but not editable.
    {
      let rev = (await (await ctx.call('GET', `/v1/planner/cases/${o.caseId}`, { token: o.session })).json()).case.revision;
      const made = await (await ctx.call('POST', `/v1/planner/cases/${o.caseId}/items`, { token: o.session, body: { revision: rev, kind: 'task', data: { title: `Doomed task ${w}` } } })).json();
      const draft = await (await ctx.call('POST', `/v1/planner/cases/${o.caseId}/acceptance-trials`, { token: o.session, body: { revision: made.revision, task_item_id: made.item.id, result_id: SET_A, data: { recovery: 'Kept value' } } })).json();
      await ctx.call('POST', `/v1/planner/cases/${o.caseId}/items/${made.item.id}/delete`, { token: o.session, body: { revision: draft.revision } });
      await page.evaluate(() => { location.hash = location.hash.split('?')[0] + '?d=' + Date.now(); });
      await idle(page);
      const c1 = page.locator(`[data-pat="${draft.trial.id}"]`);
      check(/Task removed/.test(await c1.textContent()) && (await c1.locator('button[type=submit]').count()) === 0 && (await c1.locator('textarea[name=recovery]').isDisabled()) && (await c1.locator('textarea[name=recovery]').inputValue()) === 'Kept value', `${w}: a removed task's draft is read-only and keeps its values`);
    }
    // Export.
    const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#pat-export')]);
    check(/acceptance-trial-drafts\.json/.test(dl.suggestedFilename()), `${w}: the drafts download as JSON`);
    check((await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)) <= 0, `${w}: no horizontal scroll`);
    if (shots) await page.screenshot({ path: `${shots}/acceptance-${w}.png`, fullPage: true });
    // Clean up for the next viewport: remove the drafts through the page.
    page.on('dialog', (d) => d.accept());
    while (await page.locator('[data-pat-del]').count()) {
      const n = await page.locator('[data-pat-del]').count();
      await page.locator('[data-pat-del]').first().click();
      await page.waitForFunction((k) => document.querySelectorAll('[data-pat-del]').length < k, n);
      await idle(page);
    }
    check((await page.locator('[data-pat]').count()) === 0, `${w}: drafts are removed`);
    await context.close();
  }

  // A visitor who is not signed in follows the Atlas link, asks for a sign-in email and opens it in a new tab: the
  // confirmation returns to the same result's case chooser, then the case's acceptance tab with the result prefilled.
  for (const viewport of [{ width: 1280, height: 900 }, { width: 390, height: 844 }]) {
    const w = `anonymous ${viewport.width}`;
    const context = await browser.newContext({ viewport });
    const page = await context.newPage();
    page.on('pageerror', (e) => errors.push(`${w}: ${e.message}`));
    await page.goto(`${base}/#planner/acceptance/${SET_A}`);
    await idle(page);
    check(/plan an acceptance trial from the published result res-set-bottle/.test(await page.textContent('#db-panel')), `${w}: the Atlas link asks a visitor to sign in`);
    const sent = ctx.mailer.outbox.length;
    await page.fill('#email', 'trials@example.com');
    const [answer] = await Promise.all([page.waitForResponse((r) => r.url().endsWith('/v1/auth/magic-link')), page.click('#signin-form button[type=submit]')]);
    check(answer.status() === 202 && ctx.mailer.outbox.length === sent + 1, `${w}: the sign-in email is sent (${answer.status()})`);
    const link = /(\S*#login=\S+)/.exec(ctx.mailer.outbox.at(-1).text)[1];
    const tab = await context.newPage();
    tab.on('pageerror', (e) => errors.push(`${w} tab: ${e.message}`));
    await tab.goto(link);
    await tab.waitForSelector('#confirm-login-btn', { state: 'visible' });
    check(new URL(tab.url()).hash === `#planner/acceptance/${SET_A}`, `${w}: the email tab returns to the chosen result (${new URL(tab.url()).hash})`);
    await tab.click('#confirm-login-btn');
    await tab.waitForFunction(() => document.getElementById('who') && !document.getElementById('who').hidden);
    await idle(tab);
    check(/Plan an acceptance trial from res-set-bottle/.test(await tab.textContent('#db-title')), `${w}: after confirmation the case chooser for the result opens`);
    check(await tab.evaluate(() => localStorage.getItem('wh_report_login_return') === null), `${w}: the return destination is used once`);
    await tab.click(`#db-panel a[href="#planner/${o.caseId}/acceptance?result=${SET_A}"]`);
    await idle(tab);
    check((await tab.inputValue('#pat-new input[name=result]')) === SET_A, `${w}: the result is prefilled in the chosen case`);
    await tab.selectOption('#pat-new select[name=task]', o.tasks[0].id);
    await tab.click('#pat-new button[type=submit]');
    await tab.waitForSelector('[data-pat]');
    const list = await (await ctx.call('GET', `/v1/planner/cases/${o.caseId}/acceptance-trials`, { token: o.session })).json();
    const made = list.trials.find((t) => t.task_item_id === o.tasks[0].id);
    check(made?.evidence?.reference?.result_id === SET_A, `${w}: the draft is created from the selected result`);
    if (made) { const d = await ctx.call('POST', `/v1/planner/cases/${o.caseId}/acceptance-trials/${made.id}/delete`, { token: o.session, body: { revision: list.revision ?? (await (await ctx.call('GET', `/v1/planner/cases/${o.caseId}`, { token: o.session })).json()).case.revision } }); check(d.status === 200, `${w}: the synthetic draft is removed (${d.status})`); }
    // An expired or altered destination is ignored: the confirmation lands on the default view.
    for (const [label, saved] of [['expired', { hash: `#planner/acceptance/${SET_A}`, expires: Date.now() - 1000 }], ['altered', { hash: `#planner/${o.caseId}/acceptance?result=${SET_A}&next=https://example.com/`, expires: Date.now() + 60000 }]]) {
      await tab.evaluate((v) => localStorage.setItem('wh_report_login_return', JSON.stringify(v)), saved);
      await app(new Request(`${base}/v1/auth/magic-link`, { method: 'POST', headers: { origin: base, 'content-type': 'application/json' }, body: JSON.stringify({ email: 'trials@example.com' }) }));
      const again = /(\S*#login=\S+)/.exec(ctx.mailer.outbox.at(-1).text)[1];
      const t2 = await context.newPage();
      await t2.goto(again);
      await t2.waitForSelector('#confirm-login-btn', { state: 'visible' });
      check(!new URL(t2.url()).hash.includes('acceptance'), `${w}: an ${label} return destination is not followed (${new URL(t2.url()).hash})`);
      await t2.close();
    }
    await context.close();
  }
} finally {
  await browser.close();
  server.close();
}
check(errors.length === 0, `no script errors${errors.length ? ': ' + errors.join(' | ') : ''}`);
const failed = results.filter(([ok]) => !ok);
console.log(`Acceptance-trial browser check: ${results.length - failed.length}/${results.length} passed.`);
process.exit(failed.length ? 1 : 0);
