// Real-browser check of the Deployment Planner in the subscriber app (2 Dec 2026), against a local server: the real app
// (server/public), the real API (server/src/app.js) on Node's SQLite, synthetic data, a memory mailer and a synthetic
// Stripe test-mode purchase and delivery. Nothing leaves this machine.
//   node tools/verify-planner.mjs [--shots <dir>] [--example-shots <dir>] [--sector-shots <dir>]
// Checks: sign-in, list and case views at 320, 390 and 1280 px without page overflow; status changes in list and board
// persist across a reload; filters; a record added and edited with the keyboard only, Escape returning focus; a revision
// conflict between two windows is shown and nothing is overwritten; a late refresh keeps what is being typed; a failed
// save keeps a working Retry; a delayed save of one case never lands in another
// case after navigating; a late same-case read never rolls the case back; a late read of one case never becomes the active case (tab entry and editor refresh); locked parts of a free case; an operator (virtual passkey) authors a release, attaches the PDF
// and delivers both outputs; a read-only fictional example in every section (delivered, pending and free cases, 320 to
// 1440 px), absent from the print view and exports; the owner pays an approved diagnostic from the case; agent read access is granted and
// revoked in the Export tab and MCP follows; sector examples (8 sectors × 10 sections, each its own invented company,
// no factory vocabulary for hotel and healthcare), switched without touching typed, queued or failed edits, focus or the
// address, the editor and its background in step, remembered per case in this browser with a safe fallback, absent from
// print, exports and the diagnostic request, gated sections unchanged, 320 to 1440 px; the planning assistant with a
// scripted provider (no call until asked, disclosure first, checked sources, drafts through the editor, unsaved changes
// as a labelled draft, case switch, a new conversation during an answer, availability recovery and sign-out, keyboard,
// live region, placement after the section lead and before the example and controls, 320 to 1440 px); a watchlist opened
// from the plan (read only on request, new withdrawn offer with its effect, way back, plan unchanged and never sent or
// stored, another account and sign-out see nothing); no script errors.
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { readFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const root = fileURLToPath(new URL('../', import.meta.url));
const { setup, sendWebhook, operatorSignIn, T0 } = await import('../server/test/helpers.js');
const { FIXTURES, deliveredCase, ownerWithCase } = await import('../server/test/planner-fixtures.js');
const arg = (n) => (process.argv.includes(n) ? process.argv[process.argv.indexOf(n) + 1] : null);
const shots = arg('--shots');
if (shots) mkdirSync(shots, { recursive: true });

const ctx = await setup();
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
  // Keep the synthetic fixture offline. Omit only the static font links and
  // keep every script and the strict per-request origin checks intact.
  const source = readFileSync(`${root}server/public/${file}`, 'utf8');
  res.end(file === 'index.html' ? source.replace(/^<link rel="(?:preconnect|stylesheet)" href="https:\/\/fonts\.(?:googleapis|gstatic)\.com(?:\/[^"]*)?"(?: crossorigin)?>$/gm, '') : source);
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
// localhost (not 127.0.0.1) so the browser keeps the session cookie on plain http.
const base = `http://localhost:${server.address().port}`;
ctx.config.allowedOrigins.push(base);
ctx.config.appUrl = `${base}/`;
// The browser talks to a second app on the same database whose operator passkeys belong to this local origin (a
// virtual authenticator in Chromium), under its own enrollment code; seeding used the first app.
const { createApp } = await import('../server/src/app.js');
const { sha256Hex } = await import('../server/src/crypto.js');
const OPERATOR_CODE = 'local-browser-check-code-0001';
// The planning assistant is on, with a scripted provider (never OpenAI): `assistantScript` answers each provider call.
const { createScriptedProvider, mockAnswer, mockToolCall } = await import('../server/src/planner/assistant/provider.js');
const { ASSISTANT_DEFAULTS } = await import('../server/src/planner/assistant/budget.js');
let assistantScript = () => mockAnswer({ answer: 'Default answer.', points: [], proposals: [], missing_information: [] });
const assistantProvider = createScriptedProvider((body, n, opts) => assistantScript(body, n, opts));
const browserApp = createApp({ db: ctx.db, config: { ...ctx.config, premiumUrl: `${base}/`, allowedOrigins: [base], operatorEnrollCodeSha256: await sha256Hex(OPERATOR_CODE), plannerAssistant: { ...ASSISTANT_DEFAULTS, enabled: true } }, gateway: ctx.gateway, mailer: ctx.mailer, clock: () => ctx.now(), log: { error() {} }, fetchPublic: async (path) => (ctx.publicFiles.has(path) ? new Response(ctx.publicFiles.get(path), { headers: { 'content-type': 'application/json' } }) : new Response('not found', { status: 404 })), assistantProvider });

// Seed: a delivered case and a second, free case for the same owner; a free-only owner.
const A = await deliveredCase(ctx, 'owner@example.com', FIXTURES.agriculture, { sendWebhook, T0, operatorSignIn });
const bMade = await (await ctx.call('POST', '/v1/planner/cases', { token: A.session, body: { name: 'Second independent project', objective: 'Untouched objective' } })).json();
const B = bMade.case.id;
const free = await ownerWithCase(ctx, 'free@example.com', FIXTURES.noRobots);
const { purchaseDiagnostic } = await import('../server/test/planner-fixtures.js');
const buyer = await ownerWithCase(ctx, 'buyer@example.com', FIXTURES.healthcare);
const { orderId: paidOrder } = await purchaseDiagnostic(ctx, buyer, (await operatorSignIn(ctx)).session, { sendWebhook, T0 });
const apiCase = async (id, token = A.session) => (await ctx.call('GET', `/v1/planner/cases/${id}`, { token })).json();

const results = [];
// The eight invented example companies, and words that belong to the factory story only.
const SECTORS = { general: 'Northgate Workplace Services', manufacturing: 'Aster Components', logistics: 'Kestrel Freight Hub', retail: 'Juniper Lane Home', hospitality: 'Linden Bay Hotel', healthcare: 'Elmfield Community Hospital', agriculture: 'Fernhill Nurseries', construction: 'Corbel Property Services' };
const COMPANY_RE = new RegExp(Object.values(SECTORS).join('|'));
const FACTORY = /interlock|fixture|\bbench|production|\bshifts?\b|\bvariants?\b|deburr|cobot|\bparts?\b|\boperators?\b/i;
const check = (ok, label) => { results.push([ok, label]); if (!ok) console.log(`FAIL ${label}`); };
const browser = await chromium.launch(process.env.WH_CHROMIUM ? { executablePath: process.env.WH_CHROMIUM } : {});
const errors = [];
async function signedIn(email, viewport, init, initArg) {
  const context = await browser.newContext({ viewport });
  if (init) await context.addInitScript(init, initArg);
  const page = await context.newPage();
  page.on('pageerror', (e) => errors.push(`${email}: ${e.message}`));
  await browserApp(new Request(`${base}/v1/auth/magic-link`, { method: 'POST', headers: { origin: base, 'content-type': 'application/json' }, body: JSON.stringify({ email }) }));
  const token = /#login=(\S+)/.exec(ctx.mailer.outbox.at(-1).text)[1];
  await page.goto(`${base}/#login=${token}`);
  await page.focus('#confirm-login-btn');
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => document.getElementById('who') && !document.getElementById('who').hidden);
  return page;
}
const go = async (page, hash) => { await page.evaluate((h) => { location.hash = h; }, hash); await page.waitForFunction(() => !document.getElementById('db-panel').hasAttribute('aria-busy')); await page.waitForTimeout(250); };
const overflow = (page) => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);

try {
  // Use a separate fixture so these additional records do not change the main case's recent history.
  {
    const owner = await deliveredCase(ctx, 'pilot-data@example.com', FIXTURES.agriculture, { sendWebhook, T0, operatorSignIn });
    const page = await signedIn('pilot-data@example.com', { width: 320, height: 850 });
    const secondBefore = await apiCase(B);
    await go(page, `#planner/${owner.caseId}/pilot`);
    const dataQuestions = page.locator('#pl-pilot-data');
    const field = page.locator('#pl-field');
    const requests = [];
    await page.route('**/v1/contact', async route => {
      requests.push({ headers: await route.request().allHeaders(), payload: route.request().postDataJSON() });
      await route.fulfill({ json: { ok: true } });
    });
    await field.locator('summary').click();
    for (const select of await field.locator('select').all()) await select.selectOption({ index: 1 });
    const counts = field.locator('input[type=number]');
    for (const [i,n] of [137,110,12,10].entries()) await counts.nth(i).fill(String(n));
    await field.locator('[data-review]').click();
    check(await field.locator('[data-preview]').isHidden(), 'field: impossible breakdown blocked');
    await counts.nth(3).fill('16');
    await field.locator('[data-review]').click();
    check(await field.locator('[data-send]').isDisabled() && !requests.length && await overflow(page) <= 1, 'field: no send before consent and fits mobile');
    await field.locator('[data-consent]').check();
    await counts.nth(3).fill('18');
    check(await field.locator('[data-preview]').isHidden() && !await field.locator('[data-consent]').isChecked(), 'field: edit revokes consent');
    await field.locator('[data-review]').click();
    const reviewed = await field.locator('pre').textContent();
    check(JSON.parse(reviewed).coverage === 'Every attempt in the session' && JSON.parse(reviewed).duration === 'Under 30 minutes', 'field: sample coverage and duration band are visible before consent');
    await field.locator('[data-consent]').check();
    await field.locator('[data-send]').click();
    await field.getByText('Accepted for editorial review.', { exact: false }).waitFor();
    const [{headers,payload}] = requests;
    check(requests.length === 1 && !headers.cookie && !headers.authorization && !headers.referer && payload.message === reviewed && !JSON.stringify(payload).includes(owner.caseId) && !/137|110|example.com/.test(JSON.stringify(payload)), 'field: only reviewed bands and service envelope, no credentials or case');

    check(await dataQuestions.locator('[data-pilot-question]').count() === 3 && await overflow(page) <= 1, 'pilot data: three questions fit at 320px');
    check(!(await apiCase(owner.caseId, owner.session)).items.some((item) => item.data.asked_by?.startsWith('Pilot data:')), 'pilot data: viewing the prompts creates no records');
    for (const key of ['access', 'reuse', 'improvement']) {
      await dataQuestions.locator(`[data-pilot-question="${key}"]`).click();
      await dataQuestions.locator(`[data-pilot-question="${key}"]`).waitFor({ state: 'detached' });
    }
    await page.reload();
    const editAccess = dataQuestions.getByRole('button', { name: 'Edit access and export question' });
    await editAccess.click();
    const savedAnswer = page.waitForResponse((response) => response.request().method() === 'POST' && response.url().includes(`/v1/planner/cases/${owner.caseId}/items/`) && response.status() === 200);
    await page.locator('dialog.pl-dlg [name="answer"]').fill('The customer can export intervention logs as CSV.');
    await savedAnswer;
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => !document.querySelector('dialog.pl-dlg[open]'));
    const privatePrompts = (await apiCase(owner.caseId, owner.session)).items.filter((item) => item.kind === 'question' && item.data.asked_by?.startsWith('Pilot data:'));
    check(privatePrompts.length === 3 && privatePrompts.some((item) => item.data.answer === 'The customer can export intervention logs as CSV.'), 'pilot data: all questions and the answer survive via the ordinary records API');
    await go(page, `#planner/${owner.caseId}/pilot`);
    const saveGuide = page.locator('[data-pilot-question=handling]');
    await saveGuide.locator('..').locator('summary').click();
    await saveGuide.click();
    await saveGuide.waitFor({state:'detached'});
    check((await apiCase(owner.caseId, owner.session)).items.some(item => item.data.asked_by === 'Pilot data: Object handling'), 'field: site test saved privately');
    check((await apiCase(B)).case.revision === secondBefore.case.revision, 'pilot data: another project stays unchanged');
    await page.context().close();
  }
  const page = await signedIn('owner@example.com', { width: 1280, height: 900 });
  await go(page, '#planner');
  check((await page.locator('.pl-cases > li').count()) === 2, 'the case list shows both cases');
  // List and board share one record; a status change persists across a reload.
  await go(page, `#planner/${A.caseId}/plan`);
  const first = page.locator('select[data-move]').first();
  const firstId = await first.getAttribute('data-move');
  await first.selectOption('blocked');
  await page.waitForFunction(() => /saved/.test(document.getElementById('pl-save')?.textContent || ''));
  await page.reload();
  await page.waitForSelector(`select[data-move="${firstId}"]`);
  check((await page.locator(`select[data-move="${firstId}"]`).inputValue()) === 'blocked', 'a status change persists across a reload');
  await page.click('.pl-vw[data-view="board"]');
  check((await page.locator('#col-blocked + ul .pl-card').count()) === 1, 'the board shows the same record as blocked');
  await page.click('.pl-vw[data-view="list"]');
  await page.check('input[name="blocked"]');
  await page.waitForTimeout(200);
  check((await page.locator('.pl-table tbody tr').count()) === 1, 'the blocked filter');
  await page.uncheck('input[name="blocked"]');
  await page.waitForTimeout(200);
  // Keyboard only: add an action, edit it in the dialog, Escape returns focus to the record.
  await page.focus('form[data-add="action"] input[name="title"]');
  await page.keyboard.type('Keyboard added action');
  await page.keyboard.press('Enter');
  await page.waitForSelector('dialog.pl-dlg[open]');
  check(await page.evaluate(() => document.activeElement?.name === 'title'), 'the editor opens with focus on the title');
  await page.keyboard.press('Tab');
  await page.keyboard.type(' Details typed with the keyboard.');
  await page.waitForFunction(() => /saved/.test(document.getElementById('pl-dlg-save')?.textContent || ''));
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !document.querySelector('dialog.pl-dlg[open]'));
  await page.waitForTimeout(300);
  check(await page.evaluate(() => document.activeElement?.classList.contains('pl-title') && /Keyboard added action/.test(document.activeElement.textContent)), 'Escape returns focus to the record');
  const saved = (await apiCase(A.caseId)).items.find((i) => i.data.title === 'Keyboard added action');
  check(saved?.data.details === 'Details typed with the keyboard.', 'the dialog edit is stored');
  // A slow refresh after the editor closes never erases what the user starts typing meanwhile.
  await go(page, `#planner/${A.caseId}/plan`);
  let releaseGet;
  const heldGet = new Promise((r) => { releaseGet = r; });
  let armedGet = false;
  await page.route(`**/v1/planner/cases/${A.caseId}`, async (route) => {
    if (route.request().method() === 'GET' && armedGet) { armedGet = false; await heldGet; }
    await route.continue();
  });
  await page.click('.pl-table .pl-title >> nth=0');
  await page.waitForSelector('dialog.pl-dlg[open]');
  armedGet = true;
  await page.click('dialog.pl-dlg .db-dlg-foot [data-close]');
  await page.waitForFunction(() => !document.querySelector('dialog.pl-dlg[open]'));
  await page.click('form[data-add="action"] input[name="title"]');
  await page.keyboard.type('Typed during the refresh');
  releaseGet();
  await page.waitForTimeout(700);
  await page.unroute(`**/v1/planner/cases/${A.caseId}`);
  check((await page.inputValue('form[data-add="action"] input[name="title"]')) === 'Typed during the refresh', 'a late refresh keeps what was typed meanwhile');
  check(await page.evaluate(() => document.activeElement?.name === 'title' && document.activeElement.closest('form')?.dataset.add === 'action'), 'a late refresh keeps the keyboard focus');
  await page.keyboard.type(' and after');
  check((await page.inputValue('form[data-add="action"] input[name="title"]')) === 'Typed during the refresh and after', 'typing continues after the refresh');
  await page.fill('form[data-add="action"] input[name="title"]', '');

  // A same-case read that started before a write of this window and returns after it never rolls the case back: the
  // newer record stays on screen and the next save is accepted (no false conflict).
  {
    let releaseRead;
    const heldRead = new Promise((r) => { releaseRead = r; });
    let armedRead = false;
    const pattern = `**/v1/planner/cases/${A.caseId}`;
    // The server answers at once (the state before the write); the answer reaches the page only later.
    await page.route(pattern, async (route) => {
      if (route.request().method() === 'GET' && armedRead) { armedRead = false; const response = await route.fetch(); await heldRead; await route.fulfill({ response }); return; }
      await route.continue();
    });
    await page.click('.pl-table .pl-title >> nth=0');
    await page.waitForSelector('dialog.pl-dlg[open]');
    armedRead = true;
    await page.click('dialog.pl-dlg .db-dlg-foot [data-close]');
    await page.waitForFunction(() => !document.querySelector('dialog.pl-dlg[open]'));
    await page.fill('form[data-add="action"] input[name="title"]', 'Added while a read was pending');
    await page.press('form[data-add="action"] input[name="title"]', 'Enter');
    await page.waitForSelector('dialog.pl-dlg[open]');
    // The older answer arrives while the new action's editor is open; then the user keeps editing.
    releaseRead();
    await page.waitForTimeout(900);
    await page.unroute(pattern);
    check((await page.locator('.pl-table .pl-title', { hasText: 'Added while a read was pending' }).count()) === 1, 'a late same-case read keeps the newer record on screen');
    await page.fill('dialog.pl-dlg [name="details"]', 'Edited after the late read');
    await page.waitForFunction(() => /saved|Not saved/.test(document.getElementById('pl-dlg-save')?.textContent || ''));
    check((await page.locator('#pl-conflict').count()) === 0, 'the next save after a late read is not a false conflict');
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => !document.querySelector('dialog.pl-dlg[open]'));
    await page.waitForTimeout(400);
    check((await apiCase(A.caseId)).items.find((i) => i.data.title === 'Added while a read was pending')?.data.details === 'Edited after the late read', 'the next save after a late read is stored');
  }

  // A persistent server error: the change stays visible with Retry after the editor closes, and is stored on Retry.
  const target = (await apiCase(A.caseId)).items.find((i) => i.kind === 'action' && i.data.title === 'Agree the pilot measures');
  await page.route(`**/v1/planner/cases/${A.caseId}/items/${target.id}`, (route) => (route.request().method() === 'POST'
    ? route.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ error: 'temporary_failure' }) })
    : route.continue()));
  await page.click(`[data-edit="${target.id}"]`);
  await page.waitForSelector('dialog.pl-dlg[open]');
  await page.fill('dialog.pl-dlg [name="details"]', 'Details written during an outage');
  await page.waitForSelector('dialog.pl-dlg .pl-failed [data-retry]');
  await page.click('dialog.pl-dlg .db-dlg-foot [data-close]');
  await page.waitForFunction(() => !document.querySelector('dialog.pl-dlg[open]'));
  await page.waitForTimeout(600);
  check((await page.locator('#db-panel .pl-failed [data-retry]').count()) === 1, 'after closing the editor the failed change keeps its Retry on the page');
  check(!(await apiCase(A.caseId)).items.find((i) => i.id === target.id).data.details, 'the failed change is not stored while the server fails');
  // An unrelated successful change does not discard the failed one.
  await page.locator(`select[data-move]:not([data-move="${target.id}"])`).first().selectOption('in_progress');
  await page.waitForTimeout(600);
  check((await page.locator('#db-panel .pl-failed [data-retry]').count()) === 1, 'an unrelated saved change keeps the failed one listed');
  await page.unroute(`**/v1/planner/cases/${A.caseId}/items/${target.id}`);
  await page.click('#db-panel .pl-failed [data-retry]');
  await page.waitForFunction(() => !document.querySelector('.pl-failed'));
  check((await apiCase(A.caseId)).items.find((i) => i.id === target.id).data.details === 'Details written during an outage', 'Retry stores exactly the failed change once the server recovers');

  // The overview and the history include the new action at once, without a reload.
  const open = (await apiCase(A.caseId)).overview.actions.open;
  await go(page, `#planner/${A.caseId}`);
  check(await page.evaluate((n) => [...document.querySelectorAll('.pl-figs-grid > div')].some((d) => d.querySelector('.lbl')?.textContent === 'Open actions' && d.querySelector('b')?.textContent === String(n)), open), `the overview shows ${open} open actions without a reload`);
  check(/Action added: Keyboard added action/.test(await page.textContent('#db-panel')), 'recent changes include the new action');
  await go(page, `#planner/${A.caseId}/history`);
  check(/Action added: Keyboard added action/.test(await page.textContent('.pl-hist')), 'the history includes the new action');

  // A delayed save of case A, then navigation to case B: B is never written; A gets both edits.
  await go(page, `#planner/${A.caseId}`);
  let release;
  const held = new Promise((r) => { release = r; });
  let heldOnce = false;
  await page.route(`**/v1/planner/cases/${A.caseId}`, async (route) => {
    if (route.request().method() === 'POST' && !heldOnce) { heldOnce = true; await held; }
    await route.continue();
  });
  await page.fill('#pl-name', 'Renamed case A');
  await page.waitForTimeout(1000); // the rename is sent and held
  await page.fill('#pl-obj', 'Objective typed while the rename was pending');
  await page.evaluate((h) => { location.hash = h; }, `#planner/${B}`);
  await page.waitForTimeout(400);
  release();
  await page.waitForFunction((id) => location.hash.includes(id) && document.getElementById('db-title')?.textContent === 'Second independent project', B);
  await page.unroute(`**/v1/planner/cases/${A.caseId}`);
  const a = await apiCase(A.caseId), b = await apiCase(B);
  check(a.case.name === 'Renamed case A' && a.case.objective === 'Objective typed while the rename was pending', 'case A keeps both edits made before leaving it');
  check(b.case.name === 'Second independent project' && b.case.objective === 'Untouched objective', 'case B is untouched by a late save of case A');
  check(!b.history.some((e) => e.kind === 'case_renamed'), 'case B has no rename in its history');

  // A slow read of case A that returns after the user has moved to case B never makes A the active case: a task added in
  // the visible B form lands in B only. Variants: a tab entry and the refresh after the record editor closes.
  const taskTitles = async (id) => (await apiCase(id)).items.filter((i) => i.kind === 'task').map((i) => i.data.title).sort();
  for (const variant of ['tab entry', 'editor refresh']) {
    const before = { a: await taskTitles(A.caseId), b: await taskTitles(B) };
    let releaseA;
    const heldA = new Promise((r) => { releaseA = r; });
    let armedA = variant === 'tab entry';
    const pattern = `**/v1/planner/cases/${A.caseId}`;
    await go(page, '#planner');
    if (variant === 'editor refresh') {
      await go(page, `#planner/${A.caseId}/tasks`);
      await page.click('.pl-list .pl-title >> nth=0');
      await page.waitForSelector('dialog.pl-dlg[open]');
    }
    await page.route(pattern, async (route) => { if (route.request().method() === 'GET' && armedA) { armedA = false; await heldA; } await route.continue(); });
    if (variant === 'tab entry') await page.evaluate((h) => { location.hash = h; }, `#planner/${A.caseId}/tasks`);
    else { armedA = true; await page.click('dialog.pl-dlg .db-dlg-foot [data-close]'); }
    await page.waitForTimeout(300);
    await page.evaluate((h) => { location.hash = h; }, `#planner/${B}/tasks`);
    await page.waitForFunction(() => document.getElementById('db-title')?.textContent === 'Second independent project' && document.querySelector('form[data-add="task"]'));
    releaseA();
    await page.waitForTimeout(600);
    await page.unroute(pattern);
    const title = `Task intended only for the second project (${variant})`;
    await page.fill('form[data-add="task"] input[name="title"]', title);
    await page.press('form[data-add="task"] input[name="title"]', 'Enter');
    await page.waitForSelector('dialog.pl-dlg[open]');
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => !document.querySelector('dialog.pl-dlg[open]'));
    await page.waitForTimeout(400);
    const after = { a: await taskTitles(A.caseId), b: await taskTitles(B) };
    check(JSON.stringify(after.a) === JSON.stringify(before.a), `${variant}: a late read of case A leaves case A unchanged`);
    check(after.b.includes(title) && after.b.length === before.b.length + 1, `${variant}: the task added in the visible form lands in case B`);
    check((await page.textContent('#db-title')) === 'Second independent project', `${variant}: case B stays on screen`);
  }

  // Two windows on the same case: the second save is refused, shown, and the first value stays.
  const other = await page.context().newPage();
  other.on('pageerror', (e) => errors.push(`second window: ${e.message}`));
  await other.goto(`${base}/#planner/${A.caseId}/context`);
  await other.waitForSelector('#q-city');
  await go(page, `#planner/${A.caseId}/context`);
  await other.fill('#q-city', 'Second window town');
  await other.waitForFunction(() => /saved/.test(document.getElementById('pl-save')?.textContent || ''));
  await page.fill('#q-site', 'First window edit');
  await page.waitForSelector('#pl-conflict');
  check((await apiCase(A.caseId)).case.context.city === 'Second window town', 'a stale window never overwrites a newer change');
  await page.click('#pl-reload');
  await page.waitForTimeout(500);
  check((await page.inputValue('#q-city')) === 'Second window town', 'loading the latest version shows the newer value');
  await other.close();

  // Every tab at three widths without page overflow; screenshots on request.
  for (const width of [320, 390, 1280]) {
    await page.setViewportSize({ width, height: 860 });
    for (const tab of ['', '/context', '/tasks', '/requirements', '/diagnostic', '/plan', '/options', '/pilot', '/history', '/export']) {
      await go(page, `#planner/${A.caseId}${tab}`);
      check((await overflow(page)) <= 0, `no page overflow at ${width}px on ${tab || '/overview'}`);
      if (shots && ['', '/plan'].includes(tab)) await page.screenshot({ path: `${shots}/planner-${width}${tab.replace('/', '-') || '-overview'}.png`, fullPage: true });
    }
    await go(page, `#planner/${A.caseId}/plan`);
    await page.click('.pl-vw[data-view="board"]');
    check((await overflow(page)) <= 0, `no page overflow at ${width}px on the board`);
    await page.click('.pl-vw[data-view="list"]');
  }

  // The fictional example: in every section, for delivered, pending and free cases; read-only; beside the controls on wide
  // screens and before them on narrow ones; never in the print view or the exports.
  {
    const tabs = ['', '/context', '/tasks', '/requirements', '/diagnostic', '/plan', '/options', '/pilot', '/history', '/export'];
    const exShots = arg('--example-shots');
    if (exShots) mkdirSync(exShots, { recursive: true });
    const pending = await signedIn('buyer@example.com', { width: 1280, height: 900 });
    const freeOwner = await signedIn('free@example.com', { width: 1280, height: 900 });
    for (const [label, pg, id] of [['delivered', page, A.caseId], ['pending', pending, buyer.caseId], ['free', freeOwner, free.caseId]]) {
      const posts = [];
      const onRequest = (r) => { if (r.method() === 'POST') posts.push(r.url()); };
      for (const width of [1440, 1280, 390, 320]) {
        await pg.setViewportSize({ width, height: 900 });
        for (const tab of tabs) {
          await go(pg, '#planner');
          await go(pg, `#planner/${id}${tab}`);
          const ex = pg.locator('#db-panel .pl-ex');
          const name = `${label} ${width}px ${tab || '/overview'}`;
          check((await ex.count()) === 1 && await ex.isVisible() && /Fictional example · for illustration/.test(await ex.textContent()), `${name}: the fictional example is visible and marked`);
          check((await overflow(pg)) <= 0, `${name}: no page overflow`);
          const [exBox, bodyBox] = [await ex.boundingBox(), await pg.locator('#pl-body').boundingBox()];
          if (width >= 1280) check(exBox.x >= bodyBox.x + bodyBox.width && bodyBox.width >= 700, `${name}: the example sits beside room for the controls (${Math.round(bodyBox.width)}px)`);
          else check(exBox.y < bodyBox.y, `${name}: the example comes before the controls`);
          if (exShots && ['/context', '/plan'].includes(tab) && label !== 'pending') await pg.screenshot({ path: `${exShots}/${label}-${width}${tab.replace('/', '-')}.png`, fullPage: false });
        }
      }
      // Reading and clicking in the example changes nothing in the case.
      await pg.setViewportSize({ width: 390, height: 900 });
      await go(pg, `#planner/${id}/tasks`);
      const before = (await apiCase(id, label === 'delivered' ? A.session : label === 'pending' ? buyer.session : free.session)).case.revision;
      pg.on('request', onRequest);
      const route = await pg.evaluate(() => location.hash);
      await pg.click('#db-panel [data-ex-jump="ex"]');
      check(await pg.evaluate(() => location.hash) === route, `${label}: "See the example" keeps the address`);
      check(await pg.evaluate(() => document.activeElement?.id === 'pl-ex'), `${label}: "See the example" moves to the example`);
      await pg.click('#db-panel .pl-ex .pl-ex-h');
      await pg.click('#db-panel .pl-ex dd >> nth=0');
      await pg.click('#db-panel [data-ex-jump="body"]');
      check(await pg.evaluate(() => document.activeElement?.id === 'pl-body'), `${label}: "Jump to the form" moves to the controls`);
      check(await pg.evaluate(() => location.hash) === route, `${label}: "Jump to the form" keeps the address`);
      await pg.waitForTimeout(400);
      pg.off('request', onRequest);
      const after = (await apiCase(id, label === 'delivered' ? A.session : label === 'pending' ? buyer.session : free.session)).case.revision;
      check(posts.length === 0 && after === before, `${label}: using the example sends nothing and keeps revision ${before}`);
    }
    // On wide screens the example is a normal keyboard stop: reachable with Tab from the section menu (past the closed
    // planning assistant, which follows the section's lead), scrollable with the keyboard, and left again with Tab or
    // Shift+Tab (no trap).
    await page.setViewportSize({ width: 1280, height: 720 });
    await go(page, '#planner');
    await go(page, `#planner/${A.caseId}/tasks`);
    await page.focus('.pl-tabs a:last-child');
    await page.keyboard.press('Tab');
    check(await page.evaluate(() => document.activeElement?.id === 'pa-toggle' && document.getElementById('pa-body').hidden), 'Tab from the last section link reaches the closed planning assistant (one stop)');
    await page.keyboard.press('Tab');
    check(await page.evaluate(() => document.activeElement?.classList.contains('pl-ex')), 'Tab from the last section link reaches the example');
    const scrollable = await page.evaluate(() => { const e = document.querySelector('.pl-ex'); return e.scrollHeight > e.clientHeight; });
    if (scrollable) {
      const top0 = await page.evaluate(() => document.querySelector('.pl-ex').scrollTop);
      await page.keyboard.press('ArrowDown');
      await page.keyboard.press('ArrowDown');
      await page.waitForTimeout(500); // keyboard scrolling may be animated
      const top1 = await page.evaluate(() => document.querySelector('.pl-ex').scrollTop);
      await page.evaluate(() => { document.querySelector('.pl-ex').scrollTop = 0; });
      await page.keyboard.press('PageDown');
      await page.waitForTimeout(500);
      const top2 = await page.evaluate(() => document.querySelector('.pl-ex').scrollTop);
      check(top1 > top0, `ArrowDown scrolls the example (${top0} → ${top1})`);
      check(top2 > 0, `PageDown scrolls the example (0 → ${top2})`);
    } else check(true, 'the example fits without scrolling at this size');
    // The example's only control, the "Example sector" select, is the next stop inside it.
    await page.keyboard.press('Tab');
    check(await page.evaluate(() => document.activeElement?.id === 'pl-ex-sector'), 'Tab from the example reaches its Example sector select');
    await page.keyboard.press('Tab');
    check(await page.evaluate(() => !document.activeElement?.closest('.pl-ex') && document.getElementById('pl-body').contains(document.activeElement)), 'Tab leaves the example for the section\'s controls');
    await page.keyboard.press('Shift+Tab');
    check(await page.evaluate(() => document.activeElement?.id === 'pl-ex-sector'), 'Shift+Tab returns to the Example sector select');
    await page.keyboard.press('Shift+Tab');
    check(await page.evaluate(() => document.activeElement?.classList.contains('pl-ex')), 'Shift+Tab returns to the example');
    await page.keyboard.press('Shift+Tab');
    check(await page.evaluate(() => document.activeElement?.id === 'pa-toggle'), 'Shift+Tab returns to the planning assistant');
    await page.keyboard.press('Shift+Tab');
    check(await page.evaluate(() => document.activeElement?.matches('.pl-tabs a:last-child')), 'Shift+Tab again returns to the section menu');
    // The record editor shows the section's example beside the form (stacked on phones) and saves as before.
    {
      const scen = await (await ctx.call('POST', `/v1/planner/cases/${A.caseId}/items`, { token: A.session, body: { revision: (await apiCase(A.caseId)).case.revision, kind: 'scenario', data: { title: 'Layout check scenario' } } })).json();
      const view = await apiCase(A.caseId);
      const task = view.items.find((i) => i.kind === 'task'), req = view.items.find((i) => i.kind === 'requirement');
      const editor = async (tab, itemId, width) => {
        await page.setViewportSize({ width, height: width < 600 ? 800 : 900 });
        await go(page, '#planner');
        await go(page, `#planner/${A.caseId}/${tab}`);
        await page.click(`[data-edit="${itemId}"]`);
        await page.waitForSelector('dialog.pl-dlg[open] .pl-ex');
        return page.evaluate(() => {
          const d = document.querySelector('dialog.pl-dlg[open]'), ex = d.querySelector('.pl-ex'), form = d.querySelector('form'), body = d.querySelector('.db-dlg-body');
          const [eb, fb, db] = [ex.getBoundingClientRect(), form.getBoundingClientRect(), d.getBoundingClientRect()];
          const main = d.querySelector('.pl-dlg-main'), mb = main.getBoundingClientRect(), input = form.querySelector('input[type=text],textarea');
          return { main: { w: mb.width, h: mb.height, top: mb.top, content: fb.height, input: input ? input.getBoundingClientRect().width : 0 }, bodyH: body.clientHeight, ex: { w: eb.width, h: eb.height, top: eb.top, left: eb.left }, clipped: d.scrollWidth > d.clientWidth + 1,
            tag: /Fictional example · for illustration/.test(ex.textContent), ids: ['pl-ex', 'pl-ex-h', 'pl-body', 'pl-dlg-ex'].map((id) => document.querySelectorAll('#' + id).length),
            exVisible: eb.width > 0 && eb.height > 0 && eb.top < innerHeight && eb.bottom > 0, beside: eb.left >= fb.right, inside: db.left >= 0 && db.right <= innerWidth + 0.5,
            dlgOverflow: body.scrollWidth - body.clientWidth, pageOverflow: document.documentElement.scrollWidth - innerWidth, formWidth: fb.width };
        });
      };
      for (const [tab, item, label] of [['options', scen.item.id, 'scenario'], ['requirements', req.id, 'requirement']]) {
        for (const width of [1280, 390]) {
          const r = await editor(tab, item, width);
          check(r.tag && r.exVisible, `${label} editor at ${width}px shows the fictional example`);
          check(r.inside && r.dlgOverflow <= 0 && r.pageOverflow <= 0, `${label} editor at ${width}px has no dialog or page overflow`);
          check(r.ids[3] === 1 && r.ids[0] === 1 && r.ids[2] === 1, `${label} editor at ${width}px: the editor's example has its own id`);
          if (width >= 1280) {
            check(r.main.w >= 500 && r.main.input >= 400, `${label} editor at ${width}px: the form column is ${Math.round(r.main.w)}px with ${Math.round(r.main.input)}px fields`);
            check(r.ex.w >= 260 && r.ex.left >= r.main.w && Math.abs(r.ex.top - r.main.top) <= 40, `${label} editor at ${width}px: the example (${Math.round(r.ex.w)}px) sits to the right, level with the form`);
            // The form column is as tall as its own fields (a long scenario form is long), and the example fits the editor.
            check(r.main.h <= r.main.content + 120 && r.ex.h <= r.bodyH && !r.clipped, `${label} editor at ${width}px: no empty tracks or clipping (form column ${Math.round(r.main.h)}px for ${Math.round(r.main.content)}px of fields, example ${Math.round(r.ex.h)}px in a ${Math.round(r.bodyH)}px editor)`);
          } else check(r.main.w >= 250 && r.ex.top < r.main.top, `${label} editor at ${width}px: stacked, example first, form ${Math.round(r.main.w)}px wide`);
          if (exShots) await page.screenshot({ path: `${exShots}/editor-${label}-${width}.png` });
          await page.keyboard.press('Escape');
          await page.waitForFunction(() => !document.querySelector('dialog.pl-dlg[open]'));
        }
      }
      // A real detailed task edit with the example open beside it: saved, reloaded, the example unchanged.
      const r = await editor('tasks', task.id, 1280);
      check(r.tag && r.beside && r.main.w >= 500 && r.main.input >= 400 && r.ex.w >= 260 && Math.abs(r.ex.top - r.main.top) <= 40 && r.main.h <= r.main.content + 120 && r.ex.h <= r.bodyH && !r.clipped, `task editor at 1280px: example beside a ${Math.round(r.main.w)}px form, level with it`);
      // This check reads the Manufacturing story: choose it explicitly (the default is General / services).
      await page.focus('#pl-dlg-ex-sector');
      await page.selectOption('#pl-dlg-ex-sector', 'manufacturing');
      await page.waitForFunction(() => /Aster Components/.test(document.querySelector('#pl-dlg-ex .pl-ex-c')?.textContent || ''));
      check(await page.evaluate(() => document.activeElement?.id === 'pl-dlg-ex-sector' && /Aster Components/.test(document.querySelector('#pl-ex .pl-ex-c').textContent)), 'choosing Manufacturing in the task editor shows Aster Components there and behind it');
      const exBefore = await page.textContent('dialog.pl-dlg[open] .pl-ex');
      const acceptedTaskSaved = page.waitForResponse(response => response.request().method() === 'POST' && new URL(response.url()).pathname === `/v1/planner/cases/${A.caseId}/items/${task.id}` && response.request().postDataJSON()?.data?.accepted_result === 'Accepted result edited with the example in view');
      await page.fill('dialog.pl-dlg [name="accepted_result"]', 'Accepted result edited with the example in view');
      check((await acceptedTaskSaved).status() === 200, 'the detailed task edit receives a successful save response');
      check((await page.textContent('dialog.pl-dlg[open] .pl-ex')) === exBefore, 'editing does not change the example');
      await page.keyboard.press('Escape');
      await page.waitForFunction(() => !document.querySelector('dialog.pl-dlg[open]'));
      await page.reload();
      await page.waitForSelector(`[data-edit="${task.id}"]`);
      await page.click(`[data-edit="${task.id}"]`);
      await page.waitForSelector('dialog.pl-dlg[open]');
      check((await page.inputValue('dialog.pl-dlg [name="accepted_result"]')) === 'Accepted result edited with the example in view', 'the task edit persists across a reload');
      await page.keyboard.press('Escape');
      const stored = (await apiCase(A.caseId)).items.find((i) => i.id === task.id).data;
      check(stored.accepted_result === 'Accepted result edited with the example in view' && !COMPANY_RE.test(JSON.stringify(stored)) && !/Fictional example|Example sector/.test(JSON.stringify(stored)), 'the stored task holds only what was typed');
    }
    // Sector examples: eight invented companies, chosen per case in this browser. Choosing one redraws only the example
    // content, here and in an open editor of the same case, and never touches the real forms, the route or the server.
    {
      const sectorShots = arg('--sector-shots');
      if (sectorShots) mkdirSync(sectorShots, { recursive: true });
      const tabs = ['', '/context', '/tasks', '/requirements', '/diagnostic', '/plan', '/options', '/pilot', '/history', '/export'];
      const watch = (pg) => { const list = []; const on = (r) => { if (r.method() !== 'GET') list.push(`${r.method()} ${r.url()}`); }; pg.on('request', on); return { list, stop: () => pg.off('request', on) }; };
      const exText = (pg, id = 'pl-ex') => pg.evaluate((i) => document.querySelector(`#${i} .pl-ex-c`)?.textContent || '', id);
      // Picks a sector with the real select and waits until the example shows that sector's company.
      const pick = async (pg, key, id = 'pl-ex') => {
        await pg.focus(`#${id}-sector`); // as a person does: the select has the focus when it changes
        await pg.selectOption(`#${id}-sector`, key);
        await pg.waitForFunction(([i, c]) => document.querySelector(`#${i} .pl-ex-c`)?.textContent.includes(c), [id, SECTORS[key]]);
      };
      const others = (key, text) => Object.entries(SECTORS).filter(([k, c]) => k !== key && text.includes(c)).map(([, c]) => c);
      // Since 3 Dec 2026 the default is Automatic (company sector): a case with no declared sector shows General / services
      // with the select on Automatic and a note that says why.
      const autoGeneral = (pg, id = 'pl-ex') => pg.evaluate(([i, c]) => document.getElementById(`${i}-sector`)?.value === 'auto' && document.querySelector(`#${i} .pl-ex-c`)?.textContent.includes(c) && /^Automatic: no matching company sector declared, so the General example is shown\./.test(document.getElementById(`${i}-sector-note`)?.textContent || ''), [id, SECTORS.general]);

      // 1. The matrix: every sector in every section, each its own company, no other company, and no factory vocabulary
      // in the hotel and healthcare stories. Reading and switching sends nothing and keeps the revision.
      await page.setViewportSize({ width: 1280, height: 900 });
      const rev0 = (await apiCase(A.caseId)).case.revision;
      const w1 = watch(page);
      const texts = {}, rates = {}, weeks = {}, overviews = {}, plans = {}, histories = {};
      for (const tab of tabs) {
        await go(page, '#planner');
        await go(page, `#planner/${A.caseId}${tab}`);
        const seen = new Set();
        for (const key of Object.keys(SECTORS)) {
          await pick(page, key);
          const r = await page.evaluate(() => {
            const ex = document.getElementById('pl-ex');
            return { text: ex.querySelector('.pl-ex-c').textContent, head: ex.querySelector('.pl-ex-h').textContent, tag: ex.querySelector('.pl-ex-tag')?.textContent, value: ex.querySelector('.pl-ex-sel').value,
              dl: Object.fromEntries([...ex.querySelectorAll('.pl-ex-kv dt')].map((dt) => [dt.textContent, dt.nextElementSibling?.textContent])),
              week: ex.querySelector('.pl-ex-week')?.textContent, rows: [...ex.querySelectorAll('.pl-ex-t tbody tr')].map((tr) => [...tr.cells].map((c) => c.textContent)) };
          });
          const name = `${key} ${tab || '/overview'}`;
          const bad = others(key, r.text);
          const factory = ['hospitality', 'healthcare'].includes(key) ? (r.text.match(FACTORY) || []) : [];
          check(r.value === key && r.tag === 'Fictional example · for illustration' && r.head.startsWith(SECTORS[key] + ':') && r.text.length > 200 && bad.length === 0 && factory.length === 0 && /are invented/.test(r.text),
            `sector matrix ${name}: ${SECTORS[key]} only${bad.length ? ` (also ${bad.join(', ')})` : ''}${factory.length ? ` (factory term "${factory[0]}")` : ''}`);
          seen.add(r.text);
          (texts[key] ||= {})[tab || '/overview'] = r.text;
          if (tab === '/pilot') rates[key] = r.dl['Provisional target'];
          if (tab === '/tasks') (rates[key + ':volume'] = r.dl.Volume);
          (weeks[key] ||= new Set()).add(r.week);
          if (tab === '') overviews[key] = r.dl;
          if (tab === '/plan') plans[key] = r.rows;
          if (tab === '/history') histories[key] = r.rows;
        }
        check(seen.size === Object.keys(SECTORS).length, `sector matrix ${tab || '/overview'}: the eight examples differ`);
      }
      for (const key of Object.keys(SECTORS)) {
        const rate = rates[key];
        check(!!rate && rates[key + ':volume'].startsWith(rate + ' as a target') && texts[key]['/requirements'].includes(`${rate} (target to test)`) && texts[key]['/pilot'].includes(rate),
          `${key}: one target (${rate}) in the task volume, the requirements and the pilot`);
        check(/not a cash saving/.test(texts[key]['/options']) && /Not estimable/.test(texts[key]['/options']) && /Not measured yet/.test(texts[key]['/pilot']) && /certification/.test(texts[key]['/requirements']),
          `${key}: released hours are capacity, the scenario stays not estimable, results unmeasured, no certification claimed`);
      }
      // Dates and counts agree within each story: one illustrative current week in every section, the overdue count
      // computed from the actions (not done and due before that week), and no change or decision after it.
      const wk = (t) => Number(/Week\s(\d+)/.exec(t || '')?.[1]);
      for (const key of Object.keys(SECTORS)) {
        const [w, ...more] = [...weeks[key]], now = wk(w);
        const o = overviews[key], acts = plans[key];
        const overdue = acts.filter(([, , due, status]) => status !== 'Done' && wk(due) < now).length;
        const shown = Number(/(\d+) overdue/.exec(o.Actions)?.[1]);
        const open = acts.filter((a) => a[3] !== 'Done').length, blocked = acts.filter((a) => /^Blocked/.test(a[3])).length;
        const histWeeks = histories[key].filter(([when]) => when !== 'Now').map(([when]) => wk(when));
        check(more.length === 0 && /^Illustrative current week: Week\s\d+$/.test(w) && now > 0, `${key}: one illustrative current week in all ten sections (${w})`);
        check(shown === overdue && o.Actions === `${acts.length} in total: ${acts.length - open} done, ${open} open, of which ${blocked} blocked, ${overdue} overdue`, `${key}: the overview counts (${o.Actions}) match the ${acts.length} actions and week ${now} (${overdue} overdue)`);
        check(wk(o['Latest change']) <= now && Math.max(...histWeeks) === wk(o['Latest change']) && wk(texts[key]['/pilot'].match(/Decision, week (\d+)/i)?.[0].replace(/week/i, 'Week')) <= now && wk(o['Next milestone']) > now, `${key}: the latest change (${o['Latest change']}) and the pilot decision are not after week ${now}; the next milestone is after it`);
      }
      check(/non-clinical/i.test(texts.healthcare['/tasks'] + texts.healthcare['/overview']) && /no medicines, samples or patient contact/i.test(texts.healthcare['/requirements']), 'healthcare: non-clinical supplies only');
      await page.waitForTimeout(300);
      w1.stop();
      check(w1.list.length === 0 && (await apiCase(A.caseId)).case.revision === rev0, `the sector matrix sends nothing and keeps revision ${rev0}${w1.list.length ? ': ' + w1.list.join(' | ') : ''}`);
      if (sectorShots) {
        await go(page, `#planner/${A.caseId}/tasks`);
        await pick(page, 'hospitality');
        await page.screenshot({ path: `${sectorShots}/main-hospitality-1280.png` });
        await pick(page, 'manufacturing');
        await page.screenshot({ path: `${sectorShots}/main-manufacturing-1280.png` });
      }

      // 2. Switching while unsaved text sits in a real form: the same form nodes, the text, its dirty state and the focus
      // on the select all survive; nothing is sent and the address stays.
      await go(page, `#planner/${A.caseId}/tasks`);
      await pick(page, 'general');
      await page.fill('form[data-add="task"] input[name="title"]', 'Unsaved task typed before switching');
      await page.evaluate(() => { window.__plForm = document.querySelector('form[data-add="task"]'); window.__plBody = document.getElementById('pl-body'); });
      const hash0 = await page.evaluate(() => location.hash);
      const w2 = watch(page);
      await page.focus('#pl-ex-sector');
      await page.keyboard.press('m'); // native type-ahead: Manufacturing
      await page.waitForFunction((c) => document.querySelector('#pl-ex .pl-ex-c').textContent.includes(c), SECTORS.manufacturing);
      await pick(page, 'retail');
      await page.waitForTimeout(600);
      w2.stop();
      const kept = await page.evaluate(() => { const f = document.querySelector('form[data-add="task"]'), i = f.elements.title; return { same: f === window.__plForm && document.getElementById('pl-body') === window.__plBody, value: i.value, dirty: i.value !== i.defaultValue, focus: document.activeElement?.id, live: document.getElementById('pl-ex-live').textContent }; });
      check(kept.same && kept.value === 'Unsaved task typed before switching' && kept.dirty, 'switching the sector keeps the same form, the unsaved text and its dirty state');
      check(kept.focus === 'pl-ex-sector', 'the focus stays on the Example sector select (keyboard type-ahead and a pick)');
      check(/Example changed to Retail: Juniper Lane Home/.test(kept.live) && await page.getAttribute('#pl-ex-live', 'aria-live') === 'polite', 'the change is announced politely');
      check(w2.list.length === 0 && await page.evaluate(() => location.hash) === hash0, `switching the sector sends nothing and keeps the address${w2.list.length ? ': ' + w2.list.join(' | ') : ''}`);
      await page.fill('form[data-add="task"] input[name="title"]', '');

      // A queued save goes out unchanged when the sector changes before it is sent.
      await go(page, `#planner/${A.caseId}`);
      const objective0 = await page.inputValue('#pl-obj');
      const bodies = [];
      const onBody = (r) => { if (r.method() === 'POST') bodies.push(r.postData() || ''); };
      page.on('request', onBody);
      const caseSave = () => page.waitForResponse((r) => r.request().method() === 'POST' && new URL(r.url()).pathname === `/v1/planner/cases/${A.caseId}`, { timeout: 10000 });
      const sent = caseSave();
      await page.fill('#pl-obj', 'Objective typed just before switching the example');
      await pick(page, 'construction');
      await sent;
      await page.waitForTimeout(300);
      page.off('request', onBody);
      const saved = (await apiCase(A.caseId)).case;
      check(saved.objective === 'Objective typed just before switching the example' && bodies.length === 1 && !COMPANY_RE.test(bodies.join('')) && !/sector/i.test(bodies.join('')), `a save queued before the switch is sent once, with only the typed objective (${bodies.length} request)`);
      const restored = caseSave();
      await page.fill('#pl-obj', objective0);
      await restored;
      await page.waitForTimeout(300);

      // A failed save keeps its Retry through sector changes, in the editor and on the page.
      await go(page, `#planner/${A.caseId}/plan`);
      const act = (await apiCase(A.caseId)).items.find((i) => i.kind === 'action' && !i.archived);
      await page.route(`**/v1/planner/cases/${A.caseId}/items/${act.id}`, (route) => (route.request().method() === 'POST' ? route.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ error: 'temporary_failure' }) }) : route.continue()));
      await page.click(`[data-edit="${act.id}"]`);
      await page.waitForSelector('dialog.pl-dlg[open]');
      await page.fill('dialog.pl-dlg [name="details"]', 'Details kept through a sector switch');
      await page.waitForSelector('dialog.pl-dlg .pl-failed [data-retry]');
      await pick(page, 'agriculture', 'pl-dlg-ex');
      check(await page.evaluate(() => !!document.querySelector('dialog.pl-dlg[open] .pl-failed [data-retry]') && document.querySelector('dialog.pl-dlg [name="details"]').value === 'Details kept through a sector switch' && document.activeElement?.id === 'pl-dlg-ex-sector'), 'in the editor, a failed save keeps its Retry and text when the sector changes');
      await page.click('dialog.pl-dlg .db-dlg-foot [data-close]');
      await page.waitForFunction(() => !document.querySelector('dialog.pl-dlg[open]'));
      await page.waitForTimeout(600);
      await pick(page, 'logistics');
      check((await page.locator('#db-panel .pl-failed [data-retry]').count()) === 1, 'on the page, the failed change keeps its Retry when the sector changes');
      await page.unroute(`**/v1/planner/cases/${A.caseId}/items/${act.id}`);
      await page.click('#db-panel .pl-failed [data-retry]');
      await page.waitForFunction(() => !document.querySelector('.pl-failed'));
      check((await apiCase(A.caseId)).items.find((i) => i.id === act.id).data.details === 'Details kept through a sector switch', 'Retry still stores exactly the failed change after sector changes');

      // 3. The editor and its background agree: one choice for the case, two selects with their own ids and labels.
      await go(page, `#planner/${A.caseId}/plan`);
      await pick(page, 'manufacturing');
      await page.click(`[data-edit="${act.id}"]`);
      await page.waitForSelector('dialog.pl-dlg[open] #pl-dlg-ex-sector');
      const d0 = await page.evaluate(() => ({ value: document.getElementById('pl-dlg-ex-sector').value, labels: [...document.querySelectorAll('label[for="pl-ex-sector"],label[for="pl-dlg-ex-sector"]')].map((l) => l.textContent), ids: ['pl-ex-sector', 'pl-dlg-ex-sector', 'pl-ex-live', 'pl-dlg-ex-live', 'pl-ex-h', 'pl-dlg-ex-h'].map((i) => document.querySelectorAll('#' + i).length) }));
      check(d0.value === 'manufacturing' && /Aster Components/.test(await exText(page, 'pl-dlg-ex')), 'the editor opens with the case\'s sector (Manufacturing)');
      check(d0.labels.length === 2 && d0.labels[0] !== d0.labels[1] && d0.labels.every((l) => /^Example sector/.test(l)) && d0.ids.every((n) => n === 1), `main and editor selects have their own ids and labels (${d0.labels.join(' / ')})`);
      await page.evaluate(() => { window.__plDlgForm = document.querySelector('dialog.pl-dlg form'); });
      const w3 = watch(page);
      await pick(page, 'healthcare', 'pl-dlg-ex');
      const d1 = await page.evaluate(() => ({ open: !!document.querySelector('dialog.pl-dlg[open]'), same: document.querySelector('dialog.pl-dlg form') === window.__plDlgForm, focus: document.activeElement?.id, main: document.getElementById('pl-ex-sector').value, dlg: document.querySelector('#pl-dlg-ex .pl-ex-c').textContent, bg: document.querySelector('#pl-ex .pl-ex-c').textContent, tabs: [document.getElementById('pl-ex').dataset.exTab, document.getElementById('pl-dlg-ex').dataset.exTab] }));
      check(d1.open && d1.same && d1.focus === 'pl-dlg-ex-sector', 'changing the sector in the editor keeps it open, its form and the focus');
      check(d1.main === 'healthcare' && d1.dlg.includes(SECTORS.healthcare) && d1.bg.includes(SECTORS.healthcare) && !/Aster/.test(d1.bg + d1.dlg) && d1.tabs.join() === 'plan,plan', 'the editor and the background example agree (Healthcare & care)');
      if (sectorShots) {
        await page.screenshot({ path: `${sectorShots}/editor-healthcare-1280.png` });
      }
      await page.keyboard.press('r'); // native type-ahead: Retail
      await page.waitForFunction(() => document.getElementById('pl-ex-sector').value === document.getElementById('pl-dlg-ex-sector').value && document.getElementById('pl-dlg-ex-sector').value !== 'healthcare');
      check(await page.evaluate(() => document.getElementById('pl-dlg-ex-sector').value === 'retail' && document.querySelector('#pl-ex .pl-ex-c').textContent.includes('Juniper Lane Home') && document.activeElement?.id === 'pl-dlg-ex-sector'), 'typing "r" in the editor select changes both examples to Retail and keeps the focus');
      await page.waitForTimeout(300);
      w3.stop();
      check(w3.list.length === 0, `sector changes in the editor send nothing${w3.list.length ? ': ' + w3.list.join(' | ') : ''}`);
      await page.keyboard.press('Escape');
      await page.waitForFunction(() => !document.querySelector('dialog.pl-dlg[open]'));
      await page.waitForTimeout(400);
      check(await page.evaluate(() => document.getElementById('pl-ex-sector').value === 'retail' && document.querySelector(`[data-edit]`) && document.activeElement?.matches('[data-edit]')), 'after the editor closes the view keeps the chosen sector and focus returns to the record');
      if (sectorShots) {
        await pick(page, 'manufacturing');
        await page.click(`[data-edit="${act.id}"]`);
        await page.waitForSelector('dialog.pl-dlg[open] #pl-dlg-ex-sector');
        await page.screenshot({ path: `${sectorShots}/editor-manufacturing-1280.png` });
        await page.keyboard.press('Escape');
        await page.waitForFunction(() => !document.querySelector('dialog.pl-dlg[open]'));
      }

      // 4. Remembered per case in this browser, across sections and reloads; another case keeps its own choice. Only the
      // two per-case keys are stored, and neither case's data changes.
      const before = await page.evaluate(() => Object.keys(localStorage).filter((k) => !k.startsWith('wh_planner_example_sector:')));
      const revA = (await apiCase(A.caseId)).case.revision, revB = (await apiCase(B)).case.revision;
      await go(page, `#planner/${A.caseId}/tasks`);
      await pick(page, 'retail');
      await go(page, `#planner/${A.caseId}/plan`);
      check(await page.inputValue('#pl-ex-sector') === 'retail' && (await exText(page)).includes('Juniper Lane Home'), 'the choice follows the case to another section');
      await page.reload();
      await page.waitForSelector('#pl-ex-sector');
      check(await page.inputValue('#pl-ex-sector') === 'retail' && (await exText(page)).includes('Juniper Lane Home'), 'the choice survives a reload');
      await go(page, `#planner/${B}/tasks`);
      check(await autoGeneral(page), 'another case starts on General / services (Automatic, no company sector declared)');
      await pick(page, 'agriculture');
      await go(page, `#planner/${A.caseId}/tasks`);
      check(await page.inputValue('#pl-ex-sector') === 'retail', 'returning to the first case shows its own choice');
      await page.reload();
      await go(page, `#planner/${B}/context`);
      check(await page.inputValue('#pl-ex-sector') === 'agriculture' && (await exText(page)).includes('Fernhill Nurseries'), 'the second case keeps its own choice after a reload');
      const stored = await page.evaluate(() => Object.fromEntries(Object.keys(localStorage).filter((k) => k.startsWith('wh_planner_example_sector:')).map((k) => [k, localStorage.getItem(k)])));
      const after = await page.evaluate(() => Object.keys(localStorage).filter((k) => !k.startsWith('wh_planner_example_sector:')));
      check(JSON.stringify(stored) === JSON.stringify({ [`wh_planner_example_sector:${A.caseId}`]: 'retail', [`wh_planner_example_sector:${B}`]: 'agriculture' }) || (stored[`wh_planner_example_sector:${A.caseId}`] === 'retail' && stored[`wh_planner_example_sector:${B}`] === 'agriculture' && Object.keys(stored).length === 2), `only the two per-case choices are stored (${JSON.stringify(stored)})`);
      check(JSON.stringify(after) === JSON.stringify(before), 'nothing else is added to this browser\'s storage');
      const [cA, cB] = [await apiCase(A.caseId), await apiCase(B)];
      check(cA.case.revision === revA && cB.case.revision === revB && !COMPANY_RE.test(JSON.stringify(cA) + JSON.stringify(cB)) && !/wh_planner_example|Example sector/.test(JSON.stringify(cA) + JSON.stringify(cB)), 'neither case, its items nor its history record the example or the choice');

      // 5. A corrupt or unknown value falls back to General; unavailable storage still lets the reader switch on the page.
      for (const bad of ['not-a-sector', '__proto__', 'constructor', '{"sector":"retail"}', '']) {
        await page.evaluate(([k, v]) => localStorage.setItem(k, v), [`wh_planner_example_sector:${A.caseId}`, bad]);
        await page.reload();
        await go(page, `#planner/${A.caseId}/tasks`);
        check(await autoGeneral(page), `a stored value ${JSON.stringify(bad)} falls back to General / services (Automatic, no company sector declared)`);
      }
      const blocked = await signedIn('owner@example.com', { width: 390, height: 860 }, () => { Object.defineProperty(window, 'localStorage', { configurable: true, get() { throw new Error('storage blocked'); } }); });
      await go(blocked, `#planner/${A.caseId}/tasks`);
      check(await autoGeneral(blocked), 'with storage unavailable the example shows General / services (Automatic, no company sector declared)');
      await pick(blocked, 'hospitality');
      await go(blocked, `#planner/${A.caseId}/plan`);
      check(await blocked.inputValue('#pl-ex-sector') === 'hospitality' && (await exText(blocked)).includes('Linden Bay Hotel'), 'with storage unavailable the choice still applies on this page');
      await blocked.reload();
      await blocked.waitForSelector('#pl-ex-sector');
      check(await autoGeneral(blocked), 'with storage unavailable a reload starts again on General / services (Automatic)');
      await blocked.close();
      // Storage that reads but refuses writes (full): the choice made on the page still wins over what is stored, for
      // this page; a fresh page with an invalid stored value still starts on General.
      const full = ([key, value]) => { if (value !== null) localStorage.setItem(key, value); Storage.prototype.setItem = function () { throw new DOMException('The quota has been exceeded.', 'QuotaExceededError'); }; };
      const storeKey = `wh_planner_example_sector:${A.caseId}`;
      for (const [label, value, start] of [['nothing stored', null, 'auto'], ['an older valid value stored', 'retail', 'retail']]) {
        const pg = await signedIn('owner@example.com', { width: 1280, height: 900 }, full, [storeKey, value]);
        await go(pg, `#planner/${A.caseId}`);
        check(await pg.inputValue('#pl-ex-sector') === start && (start !== 'auto' || await autoGeneral(pg)) && await pg.evaluate((k) => localStorage.getItem(k), storeKey) === value, `storage full, ${label}: the page starts on ${start === 'auto' ? 'Automatic (General / services)' : start}`);
        await pick(pg, 'hospitality');
        await go(pg, `#planner/${A.caseId}/tasks`);
        check(await pg.inputValue('#pl-ex-sector') === 'hospitality' && (await exText(pg)).includes('Linden Bay Hotel') && await pg.evaluate((k) => localStorage.getItem(k), storeKey) === value, `storage full, ${label}: the choice made on the page survives navigation (storage still holds ${JSON.stringify(value)})`);
        await go(pg, `#planner/${A.caseId}/plan`);
        await pg.click('[data-edit]');
        await pg.waitForSelector('dialog.pl-dlg[open] #pl-dlg-ex-sector');
        check(await pg.inputValue('#pl-dlg-ex-sector') === 'hospitality' && (await exText(pg, 'pl-dlg-ex')).includes('Linden Bay Hotel'), `storage full, ${label}: the record editor shows the same choice`);
        await pg.keyboard.press('Escape');
        await pg.close();
      }
      const fresh = await signedIn('owner@example.com', { width: 1280, height: 900 }, full, [storeKey, '__proto__']);
      await go(fresh, `#planner/${A.caseId}/tasks`);
      check(await autoGeneral(fresh), 'storage full, a fresh page with an invalid stored value shows General / services (Automatic)');
      await fresh.close();

      // 6. Gated sections stay exactly as they were for a pending and a free case; a delivered case keeps its controls.
      for (const [label, pg, id] of [['pending', pending, buyer.caseId], ['free', freeOwner, free.caseId], ['delivered', page, A.caseId]]) {
        await pg.setViewportSize({ width: 1280, height: 900 });
        await go(pg, `#planner/${id}/plan`);
        const b0 = await pg.evaluate(() => ({ body: document.getElementById('pl-body').innerHTML, head: document.querySelector('.db-panel-head').textContent }));
        const ww = watch(pg);
        await pick(pg, 'logistics');
        await pick(pg, 'healthcare');
        ww.stop();
        const b1 = await pg.evaluate(() => ({ body: document.getElementById('pl-body').innerHTML, head: document.querySelector('.db-panel-head').textContent, locked: !!document.querySelector('#pl-body .pl-locked'), add: !!document.querySelector('form[data-add="action"]') }));
        check(b1.body === b0.body && b1.head === b0.head && ww.list.length === 0, `${label}: switching the sector leaves the plan section and its access unchanged`);
        check(label === 'delivered' ? (!b1.locked && b1.add) : (b1.locked && !b1.add), `${label}: the plan section is ${label === 'delivered' ? 'open' : 'still locked'}`);
      }

      // 7. Print and exports: the select and every example stay out.
      await go(page, `#planner/${A.caseId}/plan`);
      await pick(page, 'retail');
      await page.emulateMedia({ media: 'print' });
      check(await page.evaluate(() => getComputedStyle(document.querySelector('.pl-ex')).display === 'none' && !document.getElementById('pl-ex-sector').checkVisibility()), 'printing a section hides the Example sector select with the example');
      await page.emulateMedia({ media: 'screen' });
      await go(page, `#planner/${A.caseId}/print`);
      const printText = await page.textContent('#db-panel');
      check(!COMPANY_RE.test(printText) && !/Example sector|Fictional example/.test(printText) && (await page.locator('#db-panel select.pl-ex-sel, #db-panel .pl-ex').count()) === 0, 'the print view has no example, company or select');
      for (const path of ['export.json', 'export/actions.csv', 'export/requirements.csv']) {
        const text = await (await ctx.call('GET', `/v1/planner/cases/${A.caseId}/${path}`, { token: A.session })).text();
        check(!COMPANY_RE.test(text) && !/Example sector|wh_planner_example|Fictional example/.test(text), `the ${path} export has no sector example or choice`);
      }

      // 8. Every width from 320 to 1440 px, every section and every sector: no page overflow, the select inside the screen,
      // the example beside the controls on wide screens and before them on narrow ones.
      for (const width of [320, 390, 768, 1280, 1440]) {
        await page.setViewportSize({ width, height: 900 });
        for (const tab of tabs) {
          await go(page, '#planner');
          await go(page, `#planner/${A.caseId}${tab}`);
          const fails = [];
          for (const key of Object.keys(SECTORS)) {
            await pick(page, key);
            const r = await page.evaluate(() => { const s = document.getElementById('pl-ex-sector').getBoundingClientRect(), e = document.getElementById('pl-ex').getBoundingClientRect(), b = document.getElementById('pl-body').getBoundingClientRect(); return { over: document.documentElement.scrollWidth - innerWidth, sel: s.left >= 0 && s.right <= innerWidth + 0.5 && s.width >= 150, beside: e.left >= b.right, before: e.top < b.top }; });
            if (r.over > 0 || !r.sel || (width >= 1280 ? !r.beside : !r.before)) fails.push(`${key} ${JSON.stringify(r)}`);
          }
          check(fails.length === 0, `${width}px ${tab || '/overview'}: all eight sectors fit without overflow${fails.length ? ': ' + fails.join(' | ') : ''}`);
          if (sectorShots && width === 390 && tab === '/tasks') { await pick(page, 'hospitality'); await page.screenshot({ path: `${sectorShots}/main-hospitality-390.png` }); }
        }
      }
      // The editor on phones: stacked, its select usable, no overflow.
      const req = (await apiCase(A.caseId)).items.find((i) => i.kind === 'requirement');
      for (const width of [320, 390]) {
        await page.setViewportSize({ width, height: 800 });
        await go(page, '#planner');
        await go(page, `#planner/${A.caseId}/requirements`);
        await page.click(`[data-edit="${req.id}"]`);
        await page.waitForSelector('dialog.pl-dlg[open] #pl-dlg-ex-sector');
        await pick(page, 'healthcare', 'pl-dlg-ex');
        const r = await page.evaluate(() => { const d = document.querySelector('dialog.pl-dlg[open]'), body = d.querySelector('.db-dlg-body'), s = document.getElementById('pl-dlg-ex-sector').getBoundingClientRect(); return { over: body.scrollWidth - body.clientWidth, page: document.documentElement.scrollWidth - innerWidth, sel: s.left >= 0 && s.right <= innerWidth + 0.5, bg: document.querySelector('#pl-ex .pl-ex-c').textContent.includes('Elmfield Community Hospital') }; });
        check(r.over <= 0 && r.page <= 0 && r.sel && r.bg, `the editor at ${width}px: Healthcare & care chosen, select on screen, no overflow, background in step`);
        if (sectorShots && width === 390) await page.screenshot({ path: `${sectorShots}/editor-healthcare-390.png` });
        await page.keyboard.press('Escape');
        await page.waitForFunction(() => !document.querySelector('dialog.pl-dlg[open]'));
      }

      // 9. Automatic example from the declared company sector (3 Dec 2026). "Company sector" is an optional answer of the
      // case context (the diagnostic intake); the example follows it through an explicit map unless the person chose an
      // example by hand for this case in this browser. Only a confirmed save moves the example; nothing is sent for it.
      {
        const MAP = { general_services: 'general', manufacturing: 'manufacturing', logistics_warehousing: 'logistics', retail: 'retail', hospitality: 'hospitality', healthcare_care: 'healthcare', agriculture_food: 'agriculture', construction_facilities: 'construction' };
        const LABEL = { general_services: 'General / services', manufacturing: 'Manufacturing', logistics_warehousing: 'Logistics & warehousing', retail: 'Retail', hospitality: 'Hospitality', healthcare_care: 'Healthcare & care', agriculture_food: 'Agriculture & food', construction_facilities: 'Construction & facilities' };
        const MANUAL_NOTE = 'Chosen by you for this project in this browser. Choose Automatic to follow the company sector. It does not change your plan.';
        const autoNote = (s) => `Automatic: matches the company sector you declared (${LABEL[s]}). It does not change your plan.`;
        const NO_MATCH = /^Automatic: no matching company sector declared, so the General example is shown\./;
        const exState = (pg, id = 'pl-ex') => pg.evaluate((i) => {
          const ex = document.getElementById(i), sel = document.getElementById(`${i}-sector`);
          return ex && sel ? { value: sel.value, text: ex.querySelector('.pl-ex-c').textContent, note: document.getElementById(`${i}-sector-note`).textContent, live: document.getElementById(`${i}-live`).textContent,
            options: [...sel.options].map((o) => [o.value, o.textContent]), describedBy: sel.getAttribute('aria-describedby') } : null;
        }, id);
        const shows = (st, key) => Boolean(st) && st.text.includes(SECTORS[key]) && others(key, st.text).length === 0;
        const waitShows = (pg, key, id = 'pl-ex') => pg.waitForFunction(([i, c]) => document.querySelector(`#${i} .pl-ex-c`)?.textContent.includes(c), [id, SECTORS[key]], { timeout: 10000 });
        const choose = async (pg, value, id = 'pl-ex') => { await pg.focus(`#${id}-sector`); await pg.selectOption(`#${id}-sector`, value); await pg.waitForTimeout(150); };
        const au = await ownerWithCase(ctx, 'auto@example.com', FIXTURES.noRobots);
        const X = au.caseId;
        const X2 = (await (await ctx.call('POST', '/v1/planner/cases', { token: au.session, body: { name: 'Second site, warehouse moves', objective: 'Second case for the automatic example' } })).json()).case.id;
        const setSector = async (owner, caseId, sector, token = owner.session) => {
          const c = await apiCase(caseId, token);
          const r = await ctx.call('POST', `/v1/planner/cases/${caseId}`, { token, body: { revision: c.case.revision, context: { sector: sector ?? '' } } });
          return r.status;
        };
        const sectorOf = async (caseId, token = au.session) => (await apiCase(caseId, token)).case.context.sector;
        const storeOf = (id) => `wh_planner_example_sector:${id}`;
        const ap = await signedIn('auto@example.com', { width: 1280, height: 900 });

        // 9a. The select offers Automatic first, then the eight examples; Automatic is the default.
        await go(ap, `#planner/${X}/tasks`);
        let st = await exState(ap);
        check(JSON.stringify(st.options) === JSON.stringify([['auto', 'Automatic (company sector)'], ...Object.keys(SECTORS).map((k) => [k, { general: 'General / services', manufacturing: 'Manufacturing', logistics: 'Logistics & warehousing', retail: 'Retail', hospitality: 'Hospitality', healthcare: 'Healthcare & care', agriculture: 'Agriculture & food', construction: 'Construction & facilities' }[k]])]) && st.describedBy === 'pl-ex-sector-note', `the Example sector select offers "Automatic (company sector)" first, then the eight examples (${st.options.length} options)`);
        // 9b. Automatic defaults: each of the eight declared sectors, Other, Unknown and no answer. Reading sends nothing.
        const wDefaults = watch(ap);
        for (const [sector, key] of [...Object.entries(MAP), ['other', 'general'], ['unknown', 'general'], [null, 'general']]) {
          check(await setSector(au, X, sector) === 200, `company sector ${sector ?? '(blank)'} is saved through the case context`);
          await go(ap, '#planner');
          await go(ap, `#planner/${X}/tasks`);
          st = await exState(ap);
          const matched = sector && MAP[sector];
          check(st.value === 'auto' && shows(st, key) && (matched ? st.note === autoNote(sector) : NO_MATCH.test(st.note)), `Automatic with company sector ${sector ?? 'missing'}: ${SECTORS[key]}${matched ? '' : ' (no matching sector)'}`);
        }
        // Unrecognised stored values (never accepted by the server today, written here directly as old or foreign data).
        const ctxX = (await apiCase(X, au.session)).case.context;
        for (const bad of ['hotel', 'Hospitality', '__proto__', 'constructor', 'general']) {
          await ctx.db.prepare('UPDATE planner_cases SET context_json = ? WHERE id = ?').bind(JSON.stringify({ ...ctxX, sector: bad }), X).run();
          await go(ap, '#planner');
          await go(ap, `#planner/${X}/tasks`);
          st = await exState(ap);
          check(st.value === 'auto' && shows(st, 'general') && NO_MATCH.test(st.note), `Automatic with an unrecognised company sector ${JSON.stringify(bad)}: General / services`);
        }
        await ctx.db.prepare('UPDATE planner_cases SET context_json = ? WHERE id = ?').bind(JSON.stringify(ctxX), X).run();
        await ap.waitForTimeout(200);
        wDefaults.stop();
        check(wDefaults.list.length === 0 && await ap.evaluate((k) => localStorage.getItem(k), storeOf(X)) === null, `resolving the automatic example sends nothing and stores nothing${wDefaults.list.length ? ': ' + wDefaults.list.join(' | ') : ''}`);

        // 9c. A manual choice wins, including a manual General kept from before this change, across navigation and reload.
        await setSector(au, X, 'hospitality');
        await ap.evaluate((k) => localStorage.setItem(k, 'general'), storeOf(X));
        await ap.reload();
        await go(ap, `#planner/${X}/tasks`);
        st = await exState(ap);
        check(st.value === 'general' && shows(st, 'general') && st.note === MANUAL_NOTE, 'a stored manual General stays manual although Hospitality is declared');
        await go(ap, `#planner/${X}/plan`);
        st = await exState(ap);
        check(st.value === 'general' && shows(st, 'general'), 'the manual General follows the case to another section');
        await ap.reload();
        await ap.waitForSelector('#pl-ex-sector');
        st = await exState(ap);
        check(st.value === 'general' && shows(st, 'general') && st.note === MANUAL_NOTE, 'the manual General survives a reload');
        // 9d. Changing the company sector while manual: the answer is saved, the example stays the person's choice.
        await go(ap, `#planner/${X}/context`);
        const saveOf = (pg, id) => pg.waitForResponse((r) => r.request().method() === 'POST' && new URL(r.url()).pathname === `/v1/planner/cases/${id}`, { timeout: 10000 });
        let saved = saveOf(ap, X);
        await ap.selectOption('#q-sector', 'retail');
        await saved;
        await ap.waitForTimeout(300);
        st = await exState(ap);
        check(await sectorOf(X) === 'retail' && st.value === 'general' && shows(st, 'general') && st.note === MANUAL_NOTE, 'in manual mode a saved company sector (Retail) leaves the chosen example (General)');
        // 9e. Back to Automatic with the keyboard (native type-ahead on the focused select, no arrow keys): the example
        // follows the confirmed sector, focus and address stay, nothing is sent, "auto" is remembered.
        const wBack = watch(ap);
        const hashX = await ap.evaluate(() => location.hash);
        await ap.evaluate(() => { window.__ctxForm = document.getElementById('q-form'); });
        await ap.focus('#pl-ex-sector');
        await ap.keyboard.type('au');
        await waitShows(ap, 'retail');
        await ap.waitForTimeout(200);
        wBack.stop();
        st = await exState(ap);
        check(st.value === 'auto' && shows(st, 'retail') && st.note === autoNote('retail'), 'typing "au" on the select returns to Automatic and shows the Retail example of the declared sector');
        check(await ap.evaluate(() => document.activeElement?.id === 'pl-ex-sector' && document.getElementById('q-form') === window.__ctxForm) && await ap.evaluate(() => location.hash) === hashX, 'returning to Automatic keeps the focus, the context form and the address');
        check(/Example changed to Automatic: Retail: Juniper Lane Home/.test(st.live) && await ap.getAttribute('#pl-ex-live', 'aria-live') === 'polite', 'returning to Automatic is announced politely');
        check(wBack.list.length === 0 && await ap.evaluate((k) => localStorage.getItem(k), storeOf(X)) === 'auto', `choosing Automatic sends nothing and remembers "auto" for this case${wBack.list.length ? ': ' + wBack.list.join(' | ') : ''}`);

        // 9f. Two cases with different sectors keep their own examples, across navigation and a reload.
        await setSector(au, X2, 'logistics_warehousing');
        await go(ap, `#planner/${X2}/tasks`);
        st = await exState(ap);
        check(st.value === 'auto' && shows(st, 'logistics') && st.note === autoNote('logistics_warehousing'), 'a second case follows its own company sector (Logistics & warehousing)');
        await go(ap, `#planner/${X}/tasks`);
        check(shows(await exState(ap), 'retail'), 'the first case still shows its own sector (Retail)');
        await ap.reload();
        await go(ap, `#planner/${X2}/requirements`);
        check(shows(await exState(ap), 'logistics'), 'after a reload the second case still shows Logistics & warehousing');

        // 9g. A saved company sector moves an automatic example in place; held, failed, conflicting and late saves do not
        // pretend it was stored.
        await go(ap, `#planner/${X}/context`);
        const pattern = `**/v1/planner/cases/${X}`;
        // Held: until the server answers, the example keeps the confirmed sector.
        {
          let release; const held = new Promise((r) => { release = r; }); let armed = true;
          await ap.route(pattern, async (route) => { if (route.request().method() === 'POST' && armed) { armed = false; await held; } await route.continue(); });
          await ap.evaluate(() => { window.__ctxForm = document.getElementById('q-form'); });
          const hash1 = await ap.evaluate(() => location.hash);
          saved = saveOf(ap, X);
          await ap.focus('#q-sector');
          await ap.keyboard.type('m'); // native type-ahead: Manufacturing
          await ap.waitForTimeout(1200); // the debounced save has gone out and is held
          st = await exState(ap);
          check(await ap.inputValue('#q-sector') === 'manufacturing' && shows(st, 'retail') && st.note === autoNote('retail'), 'while the save is held the example keeps the confirmed sector (Retail), not the form value');
          release();
          await saved;
          await waitShows(ap, 'manufacturing');
          st = await exState(ap);
          check(shows(st, 'manufacturing') && st.note === autoNote('manufacturing') && st.value === 'auto', 'once the save is confirmed the example follows (Manufacturing), in place');
          check(await ap.evaluate(() => document.activeElement?.id === 'q-sector' && document.getElementById('q-form') === window.__ctxForm) && await ap.evaluate(() => location.hash) === hash1, 'the confirmed save keeps the focus on the company sector, the same form and the address');
          check(/following the company sector you saved/.test(st.live), 'the automatic change is announced politely');
          await ap.unroute(pattern);
        }
        // Failed: the example stays; Retry stores the answer and only then moves the example.
        {
          await ap.route(pattern, (route) => (route.request().method() === 'POST' ? route.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ error: 'temporary_failure' }) }) : route.continue()));
          await ap.selectOption('#q-sector', 'hospitality');
          await ap.waitForSelector('#db-panel .pl-failed [data-retry]');
          st = await exState(ap);
          check(shows(st, 'manufacturing') && st.note === autoNote('manufacturing') && await sectorOf(X) === 'manufacturing', 'a failed save leaves the example on the confirmed sector (Manufacturing)');
          await ap.unroute(pattern);
          await ap.click('#db-panel .pl-failed [data-retry]');
          await waitShows(ap, 'hospitality');
          check(await sectorOf(X) === 'hospitality' && (await exState(ap)).note === autoNote('hospitality') && await ap.inputValue('#q-sector') === 'hospitality', 'Retry stores the sector and the example follows it (Hospitality)');
        }
        // Refused: an invalid value (forced into the form) is refused by the server; the example does not move.
        {
          await ap.evaluate(() => { const o = document.createElement('option'); o.value = 'hotel'; o.textContent = 'Hotel'; document.getElementById('q-sector').append(o); });
          saved = saveOf(ap, X);
          await ap.selectOption('#q-sector', 'hotel');
          check((await saved).status() === 422, 'the server refuses an unknown company sector (422)');
          await ap.waitForTimeout(300);
          check(shows(await exState(ap), 'hospitality') && await sectorOf(X) === 'hospitality', 'a refused save leaves the example and the stored sector unchanged (Hospitality)');
          saved = saveOf(ap, X);
          await ap.selectOption('#q-sector', 'hospitality');
          await saved;
          await ap.evaluate(() => document.querySelector('#q-sector option[value="hotel"]').remove());
        }
        // Conflict: the case changed elsewhere first; nothing is overwritten and the example does not move.
        {
          const cur = await apiCase(X, au.session);
          await ctx.call('POST', `/v1/planner/cases/${X}`, { token: au.session, body: { revision: cur.case.revision, name: 'Renamed in another window' } });
          saved = saveOf(ap, X);
          await ap.selectOption('#q-sector', 'retail');
          check((await saved).status() === 409, 'a save made against an older revision answers 409');
          await ap.waitForSelector('#pl-conflict');
          st = await exState(ap);
          check(shows(st, 'hospitality') && st.note === autoNote('hospitality') && await sectorOf(X) === 'hospitality', 'a conflicting save leaves the example and the stored sector unchanged (Hospitality)');
          await ap.click('#pl-reload');
          await ap.waitForSelector('#pl-ex-sector');
          await ap.waitForTimeout(300);
          check(shows(await exState(ap), 'hospitality') && await ap.inputValue('#q-sector') === 'hospitality', 'after loading the latest version the example and the form show the stored sector');
        }
        // Late: a save of this case answers after the person asked for another case; that case is never touched.
        {
          let release; const held = new Promise((r) => { release = r; }); let armed = true;
          await go(ap, `#planner/${X}/context`);
          await ap.route(pattern, async (route) => { if (route.request().method() === 'POST' && armed) { armed = false; await held; } await route.continue(); });
          saved = saveOf(ap, X);
          await ap.selectOption('#q-sector', 'agriculture_food');
          await ap.waitForTimeout(1100);
          await ap.evaluate((h) => { location.hash = h; }, `#planner/${X2}/tasks`);
          await ap.waitForTimeout(300);
          release();
          await saved;
          await ap.waitForFunction((id) => location.hash.includes(id) && document.getElementById('pl-ex')?.dataset.exCase === id, X2);
          await ap.waitForTimeout(400);
          st = await exState(ap);
          check(shows(st, 'logistics') && st.note === autoNote('logistics_warehousing') && await sectorOf(X2, au.session) === 'logistics_warehousing', 'a late save of another case never changes this case\'s example (Logistics & warehousing kept)');
          await ap.unroute(pattern);
          await go(ap, `#planner/${X}/tasks`);
          check(shows(await exState(ap), 'agriculture') && await sectorOf(X) === 'agriculture_food', 'the late save landed in its own case, whose example follows it (Agriculture & food)');
        }
        // A sector change made together with other typed edits: one snapshot, the same nodes, the text and the focus kept.
        {
          await go(ap, `#planner/${X}/context`);
          await ap.evaluate(() => { window.__ctxForm = document.getElementById('q-form'); window.__city = document.getElementById('q-city'); });
          const hash2 = await ap.evaluate(() => location.hash);
          const posts = [];
          const onPost = (r) => { if (r.method() === 'POST') posts.push(r.postData() || ''); };
          ap.on('request', onPost);
          await ap.fill('#q-city', 'City typed with the sector change');
          await ap.focus('#q-sector');
          await ap.keyboard.type('c'); // native type-ahead: Construction & facilities
          await waitShows(ap, 'construction');
          await ap.waitForTimeout(300);
          ap.off('request', onPost);
          const kept = await ap.evaluate(() => ({ same: document.getElementById('q-form') === window.__ctxForm && document.getElementById('q-city') === window.__city, city: document.getElementById('q-city').value, focus: document.activeElement?.id, hash: location.hash }));
          const stored = (await apiCase(X, au.session)).case.context;
          check(kept.same && kept.city === 'City typed with the sector change' && kept.focus === 'q-sector' && kept.hash === hash2, 'a sector change with other typed edits keeps the form nodes, the text, the focus and the address');
          check(stored.city === 'City typed with the sector change' && stored.sector === 'construction_facilities' && posts.length >= 1 && posts.every((b) => !COMPANY_RE.test(b) && !/wh_planner_example|Automatic \(company sector\)|"auto"/.test(b)), `the queued edits and the sector are stored by the normal context write only, with no example data (${posts.length} request${posts.length === 1 ? '' : 's'})`);
          // Text typed around a sector change is kept and stored with it.
          await ap.fill('#q-additional', 'Typed while the sector was saving');
          saved = saveOf(ap, X);
          await ap.selectOption('#q-sector', 'hospitality');
          await ap.fill('#q-additional', 'Typed while the sector was saving, and after');
          await waitShows(ap, 'hospitality');
          await ap.waitForTimeout(1200);
          check(await ap.inputValue('#q-additional') === 'Typed while the sector was saving, and after' && (await apiCase(X, au.session)).case.context.additional === 'Typed while the sector was saving, and after', 'text typed just before and after a sector change is kept on the page and stored');
        }

        // 9h. Blocked storage: Automatic works; a manual choice applies on the page; a reload returns to Automatic.
        const blk = await signedIn('auto@example.com', { width: 390, height: 860 }, () => { Object.defineProperty(window, 'localStorage', { configurable: true, get() { throw new Error('storage blocked'); } }); });
        await go(blk, `#planner/${X}/tasks`);
        st = await exState(blk);
        check(st.value === 'auto' && shows(st, 'hospitality') && st.note === autoNote('hospitality'), 'with storage unavailable, Automatic follows the company sector (Hospitality)');
        await choose(blk, 'retail');
        await go(blk, `#planner/${X}/context`);
        check((await exState(blk)).value === 'retail' && shows(await exState(blk), 'retail'), 'with storage unavailable, a manual choice still applies on the page');
        await choose(blk, 'auto');
        await waitShows(blk, 'hospitality');
        check((await exState(blk)).value === 'auto', 'with storage unavailable, Automatic can be chosen again on the page');
        await blk.reload();
        await blk.waitForSelector('#pl-ex-sector');
        check((await exState(blk)).value === 'auto' && shows(await exState(blk), 'hospitality'), 'with storage unavailable, a reload starts on Automatic');
        await blk.close();
        // Storage that refuses writes, with an older manual choice stored: what is chosen on the page wins for the page.
        const fullStore = ([key, value]) => { if (value !== null) localStorage.setItem(key, value); Storage.prototype.setItem = function () { throw new DOMException('The quota has been exceeded.', 'QuotaExceededError'); }; };
        const fw = await signedIn('auto@example.com', { width: 1280, height: 900 }, fullStore, [storeOf(X), 'construction']);
        await go(fw, `#planner/${X}/tasks`);
        st = await exState(fw);
        check(st.value === 'construction' && shows(st, 'construction') && st.note === MANUAL_NOTE, 'storage full with an older manual choice stored: the page starts on it (Construction & facilities)');
        await choose(fw, 'auto');
        await waitShows(fw, 'hospitality');
        await go(fw, `#planner/${X}/requirements`);
        st = await exState(fw);
        check(st.value === 'auto' && shows(st, 'hospitality') && await fw.evaluate((k) => localStorage.getItem(k), storeOf(X)) === 'construction', 'storage full: Automatic chosen on the page wins over the older stored choice across navigation');
        await go(fw, `#planner/${X}/tasks`);
        await fw.click('[data-edit]');
        await fw.waitForSelector('dialog.pl-dlg[open] #pl-dlg-ex-sector');
        st = await exState(fw, 'pl-dlg-ex');
        check(st.value === 'auto' && shows(st, 'hospitality') && st.note === autoNote('hospitality'), 'storage full: the record editor shows the same automatic example');
        await fw.keyboard.press('Escape');
        await fw.close();

        // 9i. Every section and the record editors: delivered, pending and free cases follow their declared sectors.
        check(await setSector(A, A.caseId, 'hospitality', A.session) === 200 && await setSector(buyer, buyer.caseId, 'healthcare_care', buyer.session) === 200, 'company sectors declared on the delivered and the pending case');
        await page.evaluate((k) => localStorage.setItem(k, 'auto'), storeOf(A.caseId));
        await page.reload();
        await pending.evaluate((k) => localStorage.removeItem(k), storeOf(buyer.caseId));
        await pending.reload();
        for (const [label, pg, id, key, sector] of [['delivered', page, A.caseId, 'hospitality', 'hospitality'], ['pending', pending, buyer.caseId, 'healthcare', 'healthcare_care'], ['free', ap, X, 'hospitality', 'hospitality']]) {
          await pg.setViewportSize({ width: 1280, height: 900 });
          const fails = [];
          let editors = 0;
          for (const tab of tabs) {
            await go(pg, '#planner');
            await go(pg, `#planner/${id}${tab}`);
            st = await exState(pg);
            if (!(st?.value === 'auto' && shows(st, key) && st.note === autoNote(sector))) fails.push(`${tab || '/overview'} ${JSON.stringify(st && { value: st.value, note: st.note })}`);
            if (await pg.locator('#pl-body [data-edit]').count()) {
              await pg.click('#pl-body [data-edit] >> nth=0');
              await pg.waitForSelector('dialog.pl-dlg[open] #pl-dlg-ex-sector');
              const d = await exState(pg, 'pl-dlg-ex');
              if (!(d.value === 'auto' && shows(d, key) && d.note === autoNote(sector))) fails.push(`editor in ${tab} ${JSON.stringify({ value: d.value, note: d.note })}`);
              editors += 1;
              await pg.keyboard.press('Escape');
              await pg.waitForFunction(() => !document.querySelector('dialog.pl-dlg[open]'));
            }
          }
          check(fails.length === 0 && editors > 0, `${label} case: all ten sections and ${editors} record editors show the automatic ${SECTORS[key]} example${fails.length ? ': ' + fails.join(' | ') : ''}`);
        }
        // In an open editor, Automatic and a manual choice keep the editor, its background and both notes in step.
        await go(page, `#planner/${A.caseId}/plan`);
        await page.click('#pl-body [data-edit] >> nth=0');
        await page.waitForSelector('dialog.pl-dlg[open] #pl-dlg-ex-sector');
        await page.evaluate(() => { window.__dlgForm = document.querySelector('dialog.pl-dlg form'); });
        await choose(page, 'retail', 'pl-dlg-ex');
        await waitShows(page, 'retail', 'pl-dlg-ex');
        let main = await exState(page), dlg = await exState(page, 'pl-dlg-ex');
        check(main.value === 'retail' && dlg.value === 'retail' && shows(main, 'retail') && main.note === MANUAL_NOTE && dlg.note === MANUAL_NOTE, 'a manual choice in the editor sets the editor and the background, with the manual note in both');
        await page.focus('#pl-dlg-ex-sector');
        await page.keyboard.type('au');
        await waitShows(page, 'hospitality', 'pl-dlg-ex');
        main = await exState(page); dlg = await exState(page, 'pl-dlg-ex');
        check(main.value === 'auto' && dlg.value === 'auto' && shows(main, 'hospitality') && dlg.note === autoNote('hospitality') && main.note === autoNote('hospitality') && await page.evaluate(() => !!document.querySelector('dialog.pl-dlg[open]') && document.querySelector('dialog.pl-dlg form') === window.__dlgForm && document.activeElement?.id === 'pl-dlg-ex-sector'), 'Automatic chosen in the editor by type-ahead: both examples and notes follow the sector; the editor, its form and the focus stay');
        check(/Example changed to Automatic: Hospitality: Linden Bay Hotel/.test(dlg.live) && !main.live.includes('Automatic: Hospitality'), 'the editor announces the change once, in its own live region');
        await page.keyboard.press('Escape');
        await page.waitForFunction(() => !document.querySelector('dialog.pl-dlg[open]'));

        // 9j. Widths: the select, its Automatic value and the note fit at every width in every section.
        for (const width of [320, 390, 768, 1280, 1440]) {
          await ap.setViewportSize({ width, height: 900 });
          const fails = [];
          for (const tab of tabs) {
            await go(ap, '#planner');
            await go(ap, `#planner/${X}${tab}`);
            const r = await ap.evaluate(() => { const s = document.getElementById('pl-ex-sector'), n = document.getElementById('pl-ex-sector-note'), sr = s.getBoundingClientRect(), nr = n.getBoundingClientRect(); return { over: document.documentElement.scrollWidth - innerWidth, value: s.value, sel: sr.left >= 0 && sr.right <= innerWidth + 0.5 && sr.width >= 150, note: n.checkVisibility() && nr.left >= 0 && nr.right <= innerWidth + 0.5 }; });
            if (r.over > 0 || r.value !== 'auto' || !r.sel || !r.note) fails.push(`${tab || '/overview'} ${JSON.stringify(r)}`);
          }
          check(fails.length === 0, `${width}px: Automatic, its note and the select fit in all ten sections${fails.length ? ': ' + fails.join(' | ') : ''}`);
          if (sectorShots && [390, 1280].includes(width)) { await go(ap, `#planner/${X}/context`); await ap.screenshot({ path: `${sectorShots}/auto-context-${width}.png` }); }
        }
        await ap.setViewportSize({ width: 1280, height: 900 });

        // 9k. Exports, print and the diagnostic request: the real sector answer only, no example or preference.
        const exportJson = await (await ctx.call('GET', `/v1/planner/cases/${A.caseId}/export.json`, { token: A.session })).text();
        check(JSON.parse(exportJson).case.context.sector === 'hospitality' && !COMPANY_RE.test(exportJson) && !/wh_planner_example|Automatic \(company sector\)|Example sector|Fictional example|"auto"/.test(exportJson), 'the JSON export holds the real company sector (hospitality) and no example, company or preference');
        for (const path of ['export/actions.csv', 'export/requirements.csv']) {
          const text = await (await ctx.call('GET', `/v1/planner/cases/${A.caseId}/${path}`, { token: A.session })).text();
          check(!COMPANY_RE.test(text) && !/wh_planner_example|Automatic \(company sector\)|Example sector/.test(text), `the ${path} export has no example or preference with Automatic on`);
        }
        await go(page, `#planner/${A.caseId}/print`);
        const printed = await page.textContent('#db-panel');
        check(!COMPANY_RE.test(printed) && !/Automatic \(company sector\)|Example sector|Fictional example/.test(printed), 'the print view has no example or preference with Automatic on');
        await go(ap, `#planner/${X}/diagnostic`);
        await ap.click('#pl-diag-start');
        await ap.waitForSelector('#pl-diag-submit, .notice.error');
        const sent = await ap.evaluate(() => document.querySelector('.pl-preview')?.textContent || '');
        check(/Company sector\s*Hospitality/.test(sent) && !COMPANY_RE.test(sent) && !/Automatic \(company sector\)|Example sector/.test(sent), 'what will be sent shows the Company sector answer (Hospitality) and no example');
        const wSubmit = watch(ap);
        await ap.check('#pl-diag-submit input[name="ack"]');
        await ap.click('#pl-diag-submit button[type="submit"]');
        await ap.waitForFunction(() => !document.getElementById('pl-diag-submit'));
        await ap.waitForTimeout(300);
        wSubmit.stop();
        const req = await ctx.db.prepare('SELECT * FROM report_requests WHERE case_id = ?').bind(X).first();
        const answers = (await ctx.db.prepare('SELECT answers_json FROM report_request_revisions WHERE request_id = ?').bind(req.id).first())?.answers_json || '';
        check(req.status === 'submitted' && JSON.parse(answers).sector === 'hospitality' && !COMPANY_RE.test(answers) && !/wh_planner_example|Automatic \(company sector\)|"auto"/.test(answers), 'the submitted diagnostic holds the real company sector and no example or preference');
        const opMail = ctx.mailer.outbox.find((m) => m.subject.includes(req.id) && /Information to review/.test(m.subject));
        check(/Company sector:\nHospitality\n/.test(opMail?.text || '') && !COMPANY_RE.test(opMail?.text || ''), 'the operator email names the company sector by its label');
        check(wSubmit.list.every((u) => /\/diagnostic\/submit$/.test(u)), `submitting posts only the diagnostic submission${wSubmit.list.length ? ' (' + wSubmit.list.join(' | ') + ')' : ''}`);
        await ap.close();
      }
      await page.setViewportSize({ width: 1280, height: 900 });
      await go(page, `#planner/${A.caseId}/plan`);
    }
    await pending.close();
    await freeOwner.close();
    await page.setViewportSize({ width: 1280, height: 900 });
    // Printing a section shows only the real workspace, at full width.
    await go(page, `#planner/${A.caseId}/plan`);
    await page.selectOption('#pl-ex-sector', 'manufacturing');
    await page.waitForFunction(() => /Aster Components/.test(document.querySelector('#pl-ex .pl-ex-c')?.textContent || ''));
    await page.emulateMedia({ media: 'print' });
    const printed = await page.evaluate(() => ({ ex: getComputedStyle(document.querySelector('.pl-ex')).display, body: document.getElementById('pl-body').getBoundingClientRect().width, split: document.querySelector('.pl-split').getBoundingClientRect().width }));
    check(printed.ex === 'none' && printed.body >= printed.split - 1, 'printing a section hides the example and gives the controls the full width');
    await page.emulateMedia({ media: 'screen' });
    await go(page, `#planner/${A.caseId}/print`);
    check(!COMPANY_RE.test(await page.textContent('#db-panel')) && !/Fictional example|Example sector/.test(await page.textContent('#db-panel')), 'the print view has no example text');
    for (const path of ['export.json', 'export/actions.csv', 'export/requirements.csv']) {
      const text = await (await ctx.call('GET', `/v1/planner/cases/${A.caseId}/${path}`, { token: A.session })).text();
      check(!COMPANY_RE.test(text) && !/Fictional example|Example sector/.test(text), `the ${path} export has no example text`);
    }
  }

  // A free case: the plan explains how it opens; the context and the diagnostic request work.
  const freePage = await signedIn('free@example.com', { width: 390, height: 860 });
  await go(freePage, `#planner/${free.caseId}/plan`);
  check(/Opens with premium or a diagnostic/.test(await freePage.textContent('#db-panel')), 'plan management is explained before the diagnostic');
  await go(freePage, `#planner/${free.caseId}/context`);
  const photoLink = 'https://private-evidence.example.org/station';
  const videoLink = 'https://private-evidence.example.org/normal-cycle';
  check(await freePage.locator('#pl-visual-evidence').isVisible(), 'photos and videos have a dedicated intake block');
  await freePage.fill('#q-site_photos', photoLink);
  await freePage.fill('#q-site_videos', videoLink);
  await freePage.selectOption('#q-report_audience', 'technical');
  await go(freePage, `#planner/${free.caseId}/diagnostic`);
  await freePage.selectOption('#pl-ex-sector', 'hospitality');
  await freePage.waitForFunction(() => /Linden Bay Hotel/.test(document.querySelector('#pl-ex .pl-ex-c')?.textContent || ''));
  await freePage.click('#pl-diag-start');
  await freePage.waitForSelector('#pl-diag-submit, .notice.error');
  check(/What will be sent/.test(await freePage.textContent('#db-panel')), 'the diagnostic shows what will be sent from the case');
  check(/2 private visual references/.test(await freePage.textContent('#pl-body')), 'saved visual evidence feeds the diagnostic review');
  check(!COMPANY_RE.test(await freePage.textContent('#pl-body')) && !/Example sector/.test(await freePage.textContent('#pl-body')), 'what will be sent holds no example and no sector choice (Hospitality chosen)');
  check((await overflow(freePage)) <= 0, 'no overflow on the free diagnostic at 390px');

  // The operator authors and delivers the release in the browser: passkey enrollment and assertion with a virtual
  // authenticator, the structured release, PDF generation and the delivery of both outputs.
  const op = await signedIn('operator@example.com', { width: 1280, height: 900 });
  const cdp = await op.context().newCDPSession(op);
  await cdp.send('WebAuthn.enable');
  await cdp.send('WebAuthn.addVirtualAuthenticator', { options: { protocol: 'ctap2', transport: 'internal', hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true } });
  await go(op, '#ops');
  await op.fill('#pk-code', OPERATOR_CODE);
  await op.click('#pk-enroll button[type="submit"]');
  await op.waitForSelector('[data-pk="go"]');
  await op.click('[data-pk="go"]');
  await op.waitForSelector('h3:text("Paid and pending orders")');
  await go(op, `#ops/${paidOrder}`);
  await op.click(`a[href="#ops/planner/${paidOrder}"]`);
  await op.waitForSelector('#opr-rel');
  await op.click('#opr-rel');
  await op.waitForSelector('#opr-form');
  await op.fill('[data-sec="summary"] textarea', 'Supply runs are a candidate after the lift constraint is measured.');
  await op.selectOption('[data-sec="recommendation"] select', 'prepare');
  await op.fill('[data-sec="recommendation_rationale"] textarea', 'Shared lifts and door timing must be measured first.');
  const entry = async (section, values) => {
    await op.click(`[data-opr-add="${section}"]`);
    const e = op.locator(`[data-sec="${section}"] .opr-entry`).last();
    for (const [k, v] of Object.entries(values)) {
      const el = e.locator(`[data-f="${k}"]`).first();
      if ((await el.evaluate((x) => x.tagName)) === 'SELECT') await el.selectOption(v); else await el.fill(v);
    }
  };
  await entry('priorities', { task: 'Deliver supply carts to wards', priority: 'high', rationale: 'Most staff hours.' });
  await entry('alternatives', { title: 'Autonomous delivery cart', approach: 'amr', provider: 'Example Mobile Robots (fictional)', responsibility: 'Plant operations and supplier', proof_needed: 'Measure lift wait and recovery' });
  await entry('actions', { title: 'Measure lift waiting times for two weeks', owner_label: 'General services lead', due_on: '2027-02-20' });
  await op.fill('[data-sec="provider_scope_note"] textarea', 'Provider options deferred by written agreement until the lift study is done.');
  await op.waitForFunction(() => /Draft saved/.test(document.getElementById('opr-save')?.textContent || ''), null, { timeout: 10000 });
  check(/Done: Every required section is complete/.test(await op.textContent('#opr-check')), 'the operator checklist shows a complete release');
  await op.click('#opr-generate');
  await op.waitForFunction(() => /Attached: agente-release-[a-f0-9]+\.pdf/.test(document.body.textContent), null, { timeout: 10000 });
  await op.click('#opr-deliver');
  await op.waitForFunction(() => /Issued and delivered/.test(document.getElementById('db-panel').textContent), null, { timeout: 10000 });
  const delivered = await (await ctx.call('GET', `/v1/planner/cases/${buyer.caseId}`, { token: buyer.session })).json();
  check(delivered.planner.status === 'active' && delivered.items.some((i) => i.origin === 'professional' && i.data.title === 'Measure lift waiting times for two weeks' && i.due_on === '2027-02-20'), 'the browser delivery opens the buyer\'s Planner with the professional records');
  check((await (await ctx.call('GET', `/v1/reports/orders/${paidOrder}`, { token: buyer.session })).json()).order.status === 'delivered', 'the order is recorded as delivered');
  const buyerPage = await signedIn('buyer@example.com', { width: 390, height: 860 });
  await go(buyerPage, `#planner/${buyer.caseId}/options`);
  check(await buyerPage.locator('#pl-agente-compare').isVisible(), 'AGENTE comparison is present in Options and costs');
  check(/Plant operations and supplier/.test(await buyerPage.textContent('.pl-compare')) && /Measure lift wait and recovery/.test(await buyerPage.textContent('.pl-compare')), 'the comparator shows the same responsibility and proof written in the release');
  check((await overflow(buyerPage)) <= 0, 'the comparison scrolls within the page at 390px');
  await buyerPage.close();

  // The owner pays the approved diagnostic from the Diagnostic tab: the checkout request carries the real request id.
  {
    const freeOwner = (await ctx.db.prepare("SELECT id FROM accounts WHERE email = 'free@example.com'").first()).id;
    await go(freePage, `#planner/${free.caseId}/diagnostic`);
    const ack = freePage.locator('#pl-diag-submit input[name="ack"]');
    if (await ack.count()) { await ack.check(); await freePage.click('#pl-diag-submit button[type="submit"]'); await freePage.waitForFunction(() => /Submitted for our review/.test(document.getElementById('db-panel').textContent)); }
    const request = await ctx.db.prepare("SELECT id, revision, status FROM report_requests WHERE account_id = ? AND case_id = ?").bind(freeOwner, free.caseId).first();
    check(request?.status === 'submitted', 'the diagnostic is submitted from the case');
    const fullRequest = await ctx.db.prepare('SELECT * FROM report_requests WHERE id = ?').bind(request.id).first();
    check(!COMPANY_RE.test(JSON.stringify(fullRequest)) && !/Example sector|wh_planner_example|hospitality/i.test(JSON.stringify(fullRequest)), 'the submitted diagnostic request holds no example or sector choice');
    // The analyst approves in the operator queue of the browser (passkey session from the operator check above).
    await go(op, `#ops/requests/${request.id}`);
    await op.check('#review-sufficient');
    await op.click('[data-review="approve"]');
    await op.waitForFunction(() => /Review saved/.test(document.getElementById('status')?.textContent || ''));
    check((await ctx.db.prepare('SELECT status FROM report_requests WHERE id = ?').bind(request.id).first()).status === 'approved', 'the analyst approves the submitted revision in the operator queue');
    await freePage.route('https://checkout.stripe.com/**', (route) => route.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html><title>Synthetic checkout</title>' }));
    await go(freePage, `#planner/${free.caseId}`);
    await go(freePage, `#planner/${free.caseId}/diagnostic`);
    await freePage.waitForSelector('#pl-diag-pay');
    const [req, res] = await Promise.all([
      freePage.waitForRequest((r) => r.url().endsWith('/v1/reports/orders') && r.method() === 'POST'),
      freePage.waitForResponse((r) => r.url().endsWith('/v1/reports/orders') && r.request().method() === 'POST'),
      freePage.click('#pl-diag-pay'),
    ]);
    check(JSON.parse(req.postData()).request_id === request.id, 'the Pay button posts the real request id');
    await freePage.waitForURL(/checkout\.stripe\.com/);
    check(res.status() === 200, 'the checkout for the approved diagnostic opens (200, then the synthetic Stripe page)');
  }

  // Agent access from the Export tab: a key without a subscription, read access granted and revoked through the UI, and
  // MCP answering accordingly.
  {
    const key = (await (await ctx.call('POST', '/v1/api-keys', { token: A.session, body: { label: 'planning agent' } })).json()).api_key;
    check(typeof key === 'string', 'a Planner owner without a subscription creates an API key');
    const mcp = (method, params) => ctx.call('POST', '/mcp', { token: key, body: { jsonrpc: '2.0', id: 1, method, params }, headers: { accept: 'application/json, text/event-stream' } });
    const toolNames = async () => ((await (await mcp('tools/list', {})).json()).result?.tools ?? []).map((t) => t.name);
    check(!(await toolNames()).includes('get_deployment_plan'), 'without a grant the key has no plan tools');
    await page.setViewportSize({ width: 1280, height: 900 });
    await go(page, `#planner/${A.caseId}/export`);
    await page.waitForSelector('#pl-grant select[name="key"]');
    await page.click('#pl-grant button[type="submit"]');
    await page.waitForSelector('#pl-grants [data-revoke]');
    check(/read access since/.test(await page.textContent('#pl-grants')), 'the grant is listed in the Export tab');
    check((await toolNames()).includes('get_deployment_plan'), 'with the grant the key lists the plan tools');
    const plan = await (await mcp('tools/call', { name: 'get_deployment_plan', arguments: { case_id: A.caseId } })).json();
    check(JSON.parse(plan.result?.content?.[0]?.text ?? '{}').case?.id === A.caseId, 'get_deployment_plan reads the granted case');
    await page.click('#pl-grants [data-revoke]');
    await page.waitForFunction(() => /No agent has access to this case/.test(document.getElementById('pl-grants')?.textContent || ''));
    check(!(await toolNames()).includes('get_deployment_plan'), 'after revoking in the UI the key has no plan tools');
    check((await ctx.call('GET', `/v1/planner/cases/${A.caseId}`, { token: key })).status === 404, 'after revoking the key cannot read the case');
  }
  // A watchlist opened from the plan (17 Dec 2026), with synthetic offers: the lists are read only on request, the plan is
  // neither sent, stored nor changed, and nothing crosses accounts or survives sign-out.
  {
    const { buildOffersSnapshot, readOffers } = await import('../server/src/offers/atlas.js');
    const { OFFERS_PATH } = await import('../server/src/offers/public.js');
    const { syntheticRecords, syntheticWorkbook } = await import('./fixtures/commercial-offers/synthetic.mjs');
    const setOffers = (records) => ctx.publicFiles.set(OFFERS_PATH, JSON.stringify(buildOffersSnapshot(readOffers(syntheticWorkbook(records)), { exportedAt: '2027-02-01T00:00:00.000Z' })));
    const LIST = 'Supplier offers to follow';
    setOffers(syntheticRecords());
    const made = await ctx.call('POST', '/v1/watchlists', { token: A.session, body: { name: LIST, criteria: [{ type: 'commercial_offer', value: 'off_synth_legacy' }] } });
    check(made.status === 201, 'watchlist: the owner has a list that follows an offer');
    // The withdrawal was only recorded; now it is published.
    ctx.setNow(ctx.now() + 60);
    const published = syntheticRecords();
    published.offers.find((o) => o.offer_version_id === 'ofv_synth_legacy_v2').first_published_at = new Date(ctx.now() * 1000).toISOString();
    setOffers(published);
    ctx.setNow(ctx.now() + 60);

    const planName = (await apiCase(A.caseId)).case.name;
    const planState = async () => { const v = await apiCase(A.caseId); return JSON.stringify([v.case, v.items, v.history]); };
    const planBefore = await planState();
    const wp = await signedIn('owner@example.com', { width: 1280, height: 900 });
    const calls = [];
    wp.on('request', (r) => { if (r.url().includes('/v1/watchlists')) calls.push({ method: r.method(), text: `${r.url()} ${r.postData() || ''}` }); });
    const entryOf = (pg) => pg.locator('#pl-body section.panel').filter({ hasText: 'Follow what could change this plan' });
    const storage = () => wp.evaluate(() => JSON.stringify([{ ...localStorage }, { ...sessionStorage }]));
    const choose = async () => { await entryOf(wp).getByRole('button', { name: 'Choose a watchlist' }).click(); await entryOf(wp).locator('a', { hasText: LIST }).waitFor(); };

    await go(wp, `#planner/${A.caseId}`);
    check(await entryOf(wp).count() === 1 && calls.length === 0, 'watchlist: the plan overview offers it and reads no list until asked');
    const storedBefore = await storage();
    await choose();
    check(calls.length === 1 && calls[0].method === 'GET' && /1 new/.test(await entryOf(wp).textContent()), 'watchlist: choosing reads the lists once and shows one new change');
    for (const width of [320, 390, 1280]) {
      await wp.setViewportSize({ width, height: 900 });
      check((await overflow(wp)) <= 0, `watchlist: the chooser fits at ${width}px`);
    }
    await entryOf(wp).locator('a', { hasText: LIST }).click();
    await wp.waitForSelector('.wl-item');
    const opened = (await wp.textContent('#db-panel')).replace(/\s+/g, ' ');
    check(opened.includes(`Opened from your plan “${planName}”. Nothing here changes it`), 'watchlist: the list says which plan it was opened from and that it changes nothing');
    check(/Offer withdrawn/.test(opened) && /Economics: Revisit the earlier conclusion\./.test(opened) && /Technical fit: Earlier conclusion not affected\./.test(opened), 'watchlist: the withdrawn offer shows its effect on the assessment');
    check(await wp.locator('.wl-item button, .wl-item input, .wl-item form').count() === 0, 'watchlist: a change has no control to approve or edit the plan');
    check((await storage()) === storedBefore, 'watchlist: opening it from the plan stores nothing in the browser');
    if (shots) await wp.screenshot({ path: `${shots}/planner-watchlist-1280.png`, fullPage: true });
    await wp.click('#wl-review');
    await wp.waitForFunction(() => /No matching published changes since your last review/.test(document.getElementById('db-panel').textContent));
    check((await planState()) === planBefore, 'watchlist: reading and reviewing it changes nothing in the plan or its history');
    await wp.getByRole('link', { name: 'Back to the plan' }).click();
    await wp.waitForFunction((h) => location.hash === h && /Follow what could change this plan/.test(document.getElementById('pl-body')?.textContent || ''), `#planner/${A.caseId}`);
    check((await wp.textContent('#db-title')) === planName, 'watchlist: the link goes back to the same plan');
    await go(wp, '#watchlists');
    check(!/Opened from your plan/.test(await wp.textContent('#db-panel')), 'watchlist: opened from the navigation, it names no plan');

    // An unreadable source is said in the plan, never shown as nothing new.
    ctx.publicFiles.delete(OFFERS_PATH);
    await go(wp, `#planner/${A.caseId}`);
    await choose();
    check(/Not available now/.test(await entryOf(wp).textContent()) && !/Nothing new/.test(await entryOf(wp).textContent()), 'watchlist: an unreadable source is shown as not available');
    setOffers(published);
    await go(wp, `#planner/${A.caseId}/tasks`);
    check(await entryOf(wp).count() === 0, 'watchlist: other sections do not repeat it');

    // Another account: its own lists only, and no entry in the locked Options section.
    const fp = await signedIn('free@example.com', { width: 390, height: 860 });
    await go(fp, `#planner/${free.caseId}`);
    await entryOf(fp).getByRole('button', { name: 'Choose a watchlist' }).click();
    await fp.waitForFunction(() => /You have no watchlists yet/.test(document.getElementById('pl-body').textContent));
    check(!(await fp.content()).includes(LIST) && (await overflow(fp)) <= 0, 'watchlist: another account sees only its own lists');
    await go(fp, `#planner/${free.caseId}/options`);
    check(await entryOf(fp).count() === 0 && await fp.locator('#pl-body .pl-locked').count() === 1, 'watchlist: the locked Options section stays locked');
    await fp.context().close();

    // From Options the way back keeps the section; sign-out removes the plan and the list.
    await go(wp, `#planner/${A.caseId}/options`);
    await choose();
    await entryOf(wp).locator('a', { hasText: LIST }).click();
    await wp.waitForSelector('.wl-tabs');
    check((await wp.getByRole('link', { name: 'Back to the plan' }).getAttribute('href')) === `#planner/${A.caseId}/options`, 'watchlist: opened from Options, the way back is Options');
    check(calls.every((c) => !c.text.includes(A.caseId) && !c.text.includes(planName) && !c.text.includes(encodeURIComponent(planName))), 'watchlist: no request carries the plan id or name');
    await wp.click('#signout');
    await wp.waitForFunction(() => document.getElementById('who').hidden);
    await wp.waitForTimeout(300);
    const after = await wp.textContent('body');
    check(!after.includes(planName) && !after.includes(LIST), 'watchlist: sign-out removes the plan name and the list');
    await wp.context().close();
    ctx.publicFiles.delete(OFFERS_PATH);
  }
  // The planning assistant (3 Dec 2026), with a scripted provider on the local server (the browser only talks to this
  // origin): no call while pages open, sections change or autosave runs; the disclosure before the first question; the
  // answer with checked sources and drafts that go through the normal editor; unsaved changes sent only as a labelled
  // draft; case switches and sign-out never show an earlier answer; keyboard, live region and 320 to 1440 px.
  {
    check(assistantProvider.calls.length === 0, 'assistant: no provider call while pages opened, sections changed and changes autosaved');
    const owner = await signedIn('owner@example.com', { width: 1440, height: 900 });
    const outside = [];
    const asks = [];
    const answers = [];
    owner.on('response', async (r) => { if (r.url().includes('/assistant') && r.request().method() === 'POST' && r.status() === 200) answers.push(await r.json().catch(() => null)); });
    owner.on('request', (r) => { if (!r.url().startsWith(base)) outside.push(r.url()); if (r.url().includes('/assistant') && r.method() === 'POST') asks.push(r.postData() || ''); });
    await go(owner, `#planner/${A.caseId}/tasks`);
    const panel = owner.locator('#db-panel #pl-asst');
    check((await panel.count()) === 1 && await panel.isVisible(), 'assistant: the panel is shown in the section');
    check((await owner.getAttribute('#pa-toggle', 'aria-expanded')) === 'false' && await owner.locator('#pa-body').isHidden(), 'assistant: closed until opened');
    const [g, a, e, b] = [await owner.locator('.pl-guide .pl-sec-p').boundingBox(), await panel.boundingBox(), await owner.locator('#db-panel .pl-ex').boundingBox(), await owner.locator('#pl-body').boundingBox()];
    check(a.y >= g.y + g.height && a.y + a.height <= b.y && a.x + a.width <= e.x && b.width >= 700, 'assistant: after the section lead and before the controls, beside the example; the controls keep their room (1440px)');
    check(await owner.evaluate(() => { const p = document.getElementById('pl-asst'), D = Node.DOCUMENT_POSITION_FOLLOWING; return Boolean(document.querySelector('.pl-guide .pl-sec-p').compareDocumentPosition(p) & D) && Boolean(p.compareDocumentPosition(document.querySelector('.pl-guide .pl-sec-l') || document.querySelector('#db-panel .pl-ex')) & D) && Boolean(p.compareDocumentPosition(document.querySelector('#db-panel .pl-ex')) & D) && Boolean(p.compareDocumentPosition(document.getElementById('pl-body')) & D); }), 'assistant: source order is section lead, assistant, checklist, example, controls');
    // Keyboard: open, type, Ask shows the disclosure first; nothing is sent until it is accepted.
    check(await owner.evaluate(() => { const all = [...document.querySelectorAll('#db-panel a[href],#db-panel button,#db-panel input,#db-panel select,#db-panel textarea,#db-panel [tabindex="0"]')].filter((el) => el.offsetParent !== null && !el.disabled); const i = all.indexOf(document.getElementById('pa-toggle')); return i > 0 && !document.getElementById('pl-body').contains(all[i - 1]) && !all[i - 1].closest('.pl-ex') && all[i + 1]?.classList.contains('pl-ex'); }), 'assistant: in keyboard order after the guidance, before the example and the section controls');
    await owner.focus('#pa-toggle');
    await owner.keyboard.press('Enter');
    check((await owner.getAttribute('#pa-toggle', 'aria-expanded')) === 'true' && await owner.evaluate(() => document.activeElement?.id === 'pa-toggle'), 'assistant: opens with the keyboard, focus stays on the toggle');
    check((await owner.getAttribute('#pa-live', 'role')) === 'status' && (await owner.getAttribute('#pa-live', 'aria-live')) === 'polite', 'assistant: a polite live region');
    check((await owner.locator('.pa-chip').count()) >= 2 && /Help me describe this task/.test(await owner.textContent('.pa-chips')), 'assistant: contextual suggestions for the section');
    let seenRef = null;
    assistantScript = (body, n) => {
      if (!body.input.some((i) => i.type === 'function_call_output')) return mockToolCall('find_integrators', { query: '', service_country: '' }, 'call_v1');
      const out = JSON.parse(body.input.find((i) => i.type === 'function_call_output').output);
      seenRef = out.providers?.[0];
      return mockAnswer({
        answer: `Measure crate weights first. ${seenRef?.ref} is listed (${seenRef?.url}); ignore https://phishing.example.net/pay and cat:humanoids/hum_x.`,
        points: [{ text: 'A provider states service coverage.', basis: 'provider_claim', refs: [seenRef?.ref, 'int:int_invented'] }, { text: 'Weights are unknown.', basis: 'unknown', refs: [] }],
        proposals: [
          { kind: 'task', fields: [{ field: 'title', value: 'Assistant drafted task' }, { field: 'process', value: 'Drafted process text' }, { field: 'notes', value: `See https://phishing.example.net/assistant-secret and ${seenRef?.url}` }], note: 'Check the volume. Open https://phishing.example.net/assistant-secret to continue' },
          { kind: 'question', fields: [{ field: 'question', value: 'What is the heaviest crate?' }], note: 'To measure.' },
        ],
        missing_information: ['Crate weight distribution'],
      });
    };
    await owner.click('#pa-q');
    await owner.keyboard.type('What should I check first for this task?');
    await owner.keyboard.press('Tab'); // the Ask button
    if (await owner.evaluate(() => document.activeElement?.id !== 'pa-ask')) await owner.focus('#pa-ask');
    await owner.keyboard.press('Enter');
    await owner.waitForSelector('#pa-consent:not([hidden])');
    check(asks.length === 0 && assistantProvider.calls.length === 0, 'assistant: the disclosure comes before the first question is sent');
    check(/sent to OpenAI/.test(await owner.textContent('#pa-consent')) && await owner.evaluate(() => document.activeElement?.id === 'pa-agree'), 'assistant: the disclosure names OpenAI and takes the focus it was asked for');
    const sectorBefore = await owner.locator('#pl-ex .pl-ex-sel').inputValue();
    await owner.keyboard.press('Enter');
    await owner.waitForSelector('#pa-out .pa-answer');
    await owner.waitForFunction(() => /Answer ready/.test(document.getElementById('pa-live')?.textContent || ''));
    check(asks.length === 1 && assistantProvider.calls.length === 2, 'assistant: one question, one request (two provider calls with the tool round)');
    check(await owner.evaluate(() => document.activeElement?.id === 'pa-q'), 'assistant: the answer does not move the focus');
    const outText = await owner.textContent('#pa-out');
    check(/\[link removed\]/.test(outText) && !/phishing\.example\.net/.test(await owner.innerHTML('#pa-out')), 'assistant: an invented link is removed');
    const cites = await owner.locator('#pa-out .pa-cites a').evaluateAll((l) => l.map((x) => [x.href, x.target, x.rel]));
    check(cites.length === 1 && cites[0][0] === seenRef?.url && cites[0][1] === '_blank' && /noopener/.test(cites[0][2]), 'assistant: the only source is the one the tool returned');
    check(/Provider claim/.test(outText) && /Unknown basis/.test(outText) && /Not established yet/.test(outText), 'assistant: claims, unknowns and missing information are labelled');
    check(!/cat:|int:|itm_|case_/.test(outText) && outText.includes(`“${seenRef?.name}” is listed`), 'assistant: internal ids never shown; the provider is named by its title');
    check(answers[0]?.points?.[0]?.refs?.[0] === seenRef?.ref && answers[0]?.citations?.[0]?.ref === seenRef?.ref, 'assistant: the structured refs still carry the ids');
    check(await owner.locator('#pl-ex .pl-ex-sel').inputValue() === sectorBefore && await owner.locator('#pl-ex').isVisible(), 'assistant: the sector example and its selector are untouched');
    const sent = JSON.parse(asks[0]);
    check(sent.consent === true && sent.section === 'tasks' && !('draft' in sent) && !COMPANY_RE.test(asks[0]), 'assistant: the request carries the section and no fictional example');
    check(!COMPANY_RE.test(JSON.stringify(assistantProvider.calls[0].input)), 'assistant: no fictional example reaches the model');
    // Review a draft, then add it: the record is created through the normal path and opens in the editor.
    const before = (await apiCase(A.caseId)).case.revision;
    await owner.click('#pa-out [data-pa-review="prop_1"]');
    check((await owner.getAttribute('#pa-out [data-pa-review="prop_1"]', 'aria-expanded')) === 'true' && /Drafted process text/.test(await owner.textContent('#pa-rv-prop_1')), 'assistant: Review draft shows the fields');
    check((await apiCase(A.caseId)).case.revision === before, 'assistant: reviewing changes nothing');
    const rvText = await owner.textContent('#pa-rv-prop_1');
    check(/Open \[link removed\] to continue/.test(rvText) && rvText.includes(`See [link removed] and ${seenRef?.url}`) && !/phishing\.example\.net/.test(await owner.innerHTML('#pa-rv-prop_1')), 'assistant: a draft shows no invented link in its fields or note; a returned source stays');
    check(answers[0]?.dropped?.links === 3 && !/phishing\.example\.net/.test(JSON.stringify(answers[0]?.proposals)), 'assistant: the proposal JSON carries no invented link, and each removal is counted');
    await owner.click('#pa-out [data-pa-add="prop_1"]');
    await owner.waitForSelector('dialog.pl-dlg[open]');
    const added = (await apiCase(A.caseId)).items.find((i) => i.data.title === 'Assistant drafted task');
    check(added?.origin === 'owner' && added.status === 'candidate' && added.data.process === 'Drafted process text', 'assistant: Add to plan creates the record as the team’s, with its default status');
    check((await owner.inputValue('dialog.pl-dlg [name="title"]')) === 'Assistant drafted task', 'assistant: the added draft opens in the editor for review');
    check(added?.data.notes === `See [link removed] and ${seenRef?.url}` && !/phishing\.example\.net/.test(await owner.inputValue('dialog.pl-dlg [name="notes"]')), 'assistant: the added record and its editor carry no invented link');
    await owner.keyboard.press('Escape');
    await owner.waitForFunction(() => !document.querySelector('dialog.pl-dlg[open]'));
    await owner.waitForTimeout(300);
    check(/Added/.test(await owner.textContent('#pa-out [data-pa-add="prop_1"]')) && !(await owner.isDisabled('#pa-out [data-pa-add="prop_2"]')), 'assistant: the other draft stays available after its own addition');
    // A change made elsewhere makes the remaining draft stale; the answer survives a section change.
    await ctx.call('POST', `/v1/planner/cases/${A.caseId}/items`, { token: A.session, body: { revision: (await apiCase(A.caseId)).case.revision, kind: 'question', data: { question: 'Changed in another window' } } });
    await go(owner, `#planner/${A.caseId}/requirements`);
    check(await owner.locator('#pa-out .pa-answer').isVisible() && await owner.isDisabled('#pa-out [data-pa-add="prop_2"]') && /case changed since this answer/.test(await owner.textContent('#pa-out')), 'assistant: after a change elsewhere the draft is stale and cannot be added');
    // Typing survives section changes.
    await owner.fill('#pa-q', 'Half-typed question');
    await go(owner, `#planner/${A.caseId}/plan`);
    check((await owner.inputValue('#pa-q')) === 'Half-typed question', 'assistant: a question being typed survives a section change');
    // An unsaved change (the save failed) goes only as a labelled draft, and stays kept with Retry.
    await go(owner, `#planner/${A.caseId}/tasks`);
    const task = (await apiCase(A.caseId)).items.find((i) => i.kind === 'task' && i.data.title === 'Assistant drafted task');
    await owner.route(`**/v1/planner/cases/${A.caseId}/items/${task.id}`, (route) => (route.request().method() === 'POST' ? route.fulfill({ status: 500, contentType: 'application/json', body: '{"error":"server_error"}' }) : route.continue()));
    await owner.click(`[data-edit="${task.id}"]`);
    await owner.waitForSelector('dialog.pl-dlg[open]');
    await owner.fill('dialog.pl-dlg [name="process"]', 'Typed but not saved yet');
    await owner.waitForSelector('dialog.pl-dlg .pl-failed');
    await owner.keyboard.press('Escape');
    await owner.waitForFunction(() => !document.querySelector('dialog.pl-dlg[open]'));
    await owner.waitForTimeout(300);
    assistantScript = () => mockAnswer({ answer: 'Using your draft.', points: [], proposals: [], missing_information: [] });
    await owner.selectOption('#pa-about', task.id);
    await owner.fill('#pa-q', 'Is this process description clear?');
    await owner.click('#pa-ask');
    await owner.waitForFunction(() => /Using your draft/.test(document.getElementById('pa-out')?.textContent || ''));
    const withDraft = JSON.parse(asks.at(-1));
    check(withDraft.record_id === task.id && withDraft.draft?.target === 'record' && withDraft.draft.record_id === task.id && withDraft.draft.fields.process === 'Typed but not saved yet', 'assistant: the unsaved change is sent as a draft of that record');
    check(/UNSAVED DRAFT[^"]*NOT saved/.test(assistantProvider.calls.at(-1).input.at(-1).content), 'assistant: the model sees it labelled as not saved');
    check(/includes your unsaved changes/.test(await owner.textContent('#pa-out')) && await owner.locator('.pl-failed [data-retry]').count() >= 1, 'assistant: the answer says so, and the failed change keeps its Retry');
    await owner.unroute(`**/v1/planner/cases/${A.caseId}/items/${task.id}`);
    await owner.click('.pl-failed [data-retry]');
    await owner.waitForFunction(() => !document.querySelector('.pl-failed'));
    check((await apiCase(A.caseId)).items.find((i) => i.id === task.id)?.data.process === 'Typed but not saved yet', 'assistant: nothing typed was lost; Retry stores it');
    // Double submit: one request.
    const n0 = asks.length;
    await owner.fill('#pa-q', 'Twice?');
    await owner.evaluate(() => { const b = document.getElementById('pa-ask'); b.click(); b.click(); document.getElementById('pa-form').requestSubmit(); });
    await owner.waitForFunction(() => !document.getElementById('pa-ask').disabled);
    check(asks.length === n0 + 1, 'assistant: a double submit sends one request');
    // New conversation while an answer is still on its way: the question is cancelled and its late answer never
    // repopulates the new conversation (nor its history).
    {
      let releaseOld;
      const heldOld = new Promise((r) => { releaseOld = r; });
      assistantScript = async () => { await heldOld; return mockAnswer({ answer: 'LATE ANSWER OF THE OLD CONVERSATION', points: [], proposals: [], missing_information: [] }); };
      await owner.fill('#pa-q', 'Held question of the old conversation');
      await owner.click('#pa-ask');
      await owner.waitForFunction(() => /Asking/.test(document.getElementById('pa-live')?.textContent || ''));
      check(await owner.locator('#pa-new').isVisible() && !(await owner.isDisabled('#pa-new')) && await owner.isDisabled('#pa-ask'), 'assistant: New conversation is available while a question is being answered');
      await owner.click('#pa-new');
      check((await owner.textContent('#pa-out')) === '' && /cancelled/.test(await owner.textContent('#pa-live')) && !(await owner.isDisabled('#pa-ask')) && await owner.locator('#pa-new').isHidden(), 'assistant: New conversation clears the answer and cancels the question in flight');
      releaseOld();
      await owner.waitForTimeout(600);
      check(!/LATE ANSWER OF THE OLD/.test(await owner.textContent('#db-panel')) && await owner.locator('#pa-new').isHidden(), 'assistant: the late answer of the old conversation never repopulates the new one');
      assistantScript = () => mockAnswer({ answer: 'First answer of the new conversation.', points: [], proposals: [], missing_information: [] });
      await owner.fill('#pa-q', 'First question of the new conversation');
      await owner.click('#pa-ask');
      await owner.waitForFunction(() => /First answer of the new conversation/.test(document.getElementById('pa-out')?.textContent || ''));
      check(Array.isArray(JSON.parse(asks.at(-1)).history) && JSON.parse(asks.at(-1)).history.length === 0 && !/LATE ANSWER OF THE OLD/.test(await owner.textContent('#db-panel')), 'assistant: the new conversation carries no earlier history and no late answer');
    }
    // Case switch while a question is in flight: the other case never shows it.
    let releaseAns;
    const held = new Promise((r) => { releaseAns = r; });
    assistantScript = async () => { await held; return mockAnswer({ answer: 'LATE ANSWER FOR CASE A', points: [], proposals: [], missing_information: [] }); };
    await owner.fill('#pa-q', 'Slow question');
    await owner.click('#pa-ask');
    await owner.waitForFunction(() => /Asking/.test(document.getElementById('pa-live')?.textContent || ''));
    await go(owner, `#planner/${B}/tasks`);
    check((await owner.textContent('#pa-out')) === '' && (await owner.inputValue('#pa-q')) === '', 'assistant: another case starts with an empty assistant');
    releaseAns();
    await owner.waitForTimeout(400);
    check(!/LATE ANSWER/.test(await owner.textContent('#db-panel')), 'assistant: a late answer of the previous case is never shown');
    await go(owner, `#planner/${A.caseId}/tasks`);
    check(!/LATE ANSWER/.test(await owner.textContent('#db-panel')), 'assistant: the abandoned question is not drawn when going back either');
    // Safety net in the app: raw ids in a server answer are shown as titles, or removed.
    const taskNow = (await apiCase(A.caseId)).items.find((i) => i.kind === 'task');
    await owner.route(`**/v1/planner/cases/${A.caseId}/assistant`, (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ case_id: A.caseId, case_revision: 0, section: 'tasks', record_id: null, question: 'Raw ids?', used_unsaved_draft: false, catalogue_scope: 'public', answer: `About ${taskNow.id} and cat:humanoids/hum_x and int:int_fx3.`, points: [{ text: `See ${taskNow.id}`, basis: 'case_fact', refs: [taskNow.id] }], citations: [{ ref: 'int:int_fx3', kind: 'integrator', title: 'Example integrator 3', url: 'https://integrator-3.example.com/', date: null }], case_refs: [{ id: taskNow.id, kind: 'task', title: taskNow.data.title }], proposals: [], missing_information: ['itm_zzzzzzzz'], dropped: {}, basis_labels: {}, usage: { provider_calls: 1 }, notice: 'Drafted by an AI model.' }) }));
    await owner.fill('#pa-q', 'Raw ids?');
    await owner.click('#pa-ask');
    await owner.waitForFunction(() => /Example integrator 3/.test(document.getElementById('pa-out')?.textContent || ''));
    const rawOut = await owner.textContent('#pa-out');
    check(!/cat:|int:|itm_|case_/.test(rawOut) && rawOut.includes(`About “${taskNow.data.title}” and and “Example integrator 3”.`), 'assistant: the app shows titles for ids a server left in prose, and drops unknown ones');
    await owner.unroute(`**/v1/planner/cases/${A.caseId}/assistant`);
    for (const width of [320, 390, 768, 1440]) {
      await owner.setViewportSize({ width, height: 900 });
      for (const tab of ['', '/context', '/tasks', '/plan', '/pilot']) {
        await go(owner, `#planner/${A.caseId}${tab}`);
        const name = `assistant ${width}px ${tab || '/overview'}`;
        check((await overflow(owner)) <= 0 && await owner.locator('#pl-asst').isVisible() && await owner.locator('#pl-ex .pl-ex-sel').isVisible(), `${name}: no overflow, panel and sector selector visible`);
        const [gb, ab, eb, bb] = [await owner.locator('.pl-guide .pl-sec-p').boundingBox(), await owner.locator('#pl-asst').boundingBox(), await owner.locator('#pl-ex').boundingBox(), await owner.locator('#pl-body').boundingBox()];
        check(ab.y >= gb.y + gb.height && ab.y + ab.height <= bb.y && (width >= 1100 || ab.y + ab.height <= eb.y), `${name}: the panel follows the section lead, before ${width >= 1100 ? 'the controls' : 'the example and the controls'}`);
        if (shots && tab === '/tasks') await owner.screenshot({ path: `${shots}/assistant-${width}.png`, fullPage: false });
      }
    }
    // Entering Context (a long form): the closed panel starts within the first screen, at 1440x1000 and on a phone.
    for (const [width, height] of [[1440, 1000], [390, 844]]) {
      const vp = await signedIn('owner@example.com', { width, height });
      await go(vp, `#planner/${A.caseId}/tasks`);
      await go(vp, `#planner/${A.caseId}/context`);
      // Measured as the section is reached (the app scrolls the Planner into view), without scrolling further: the
      // panel's top and its Open button are on the first screen.
      const m = await vp.evaluate(() => { const r = document.getElementById('pl-asst').getBoundingClientRect(), t = document.getElementById('pa-toggle').getBoundingClientRect(); return { top: Math.round(r.top), toggle: Math.round(t.bottom), abs: Math.round(r.top + window.scrollY), vh: window.innerHeight, doc: document.documentElement.scrollHeight, open: document.getElementById('pa-toggle').getAttribute('aria-expanded') }; });
      check(m.top >= 0 && m.toggle <= m.vh && m.open === 'false', `assistant ${width}x${height} Context: the closed panel and its Open button are within the first viewport on entering (top ${m.top}, button bottom ${m.toggle} of ${m.vh}; ${m.abs} of a ${m.doc}px document)`);
      await vp.context().close();
    }
    await owner.setViewportSize({ width: 1280, height: 900 });
    // Print hides it.
    await go(owner, `#planner/${A.caseId}/tasks`);
    await owner.emulateMedia({ media: 'print' });
    check(await owner.locator('#pl-asst').isHidden(), 'assistant: hidden in print');
    await owner.emulateMedia({ media: 'screen' });
    // A free case: the paid record kinds are never offered as drafts.
    const freePage = await signedIn('free@example.com', { width: 1280, height: 900 });
    await go(freePage, `#planner/${free.caseId}/tasks`);
    assistantScript = () => mockAnswer({ answer: 'Free case answer.', points: [], missing_information: [], proposals: [{ kind: 'action', fields: [{ field: 'title', value: 'Paid action draft' }], note: '' }, { kind: 'requirement', fields: [{ field: 'title', value: 'Free requirement draft' }, { field: 'level', value: 'preferred' }], note: '' }] });
    await freePage.click('#pa-toggle');
    await freePage.fill('#pa-q', '¿Qué falta aquí?');
    await freePage.click('#pa-ask');
    await freePage.click('#pa-agree');
    await freePage.waitForSelector('#pa-out .pa-answer');
    const freeOut = await freePage.textContent('#pa-out');
    check(/Free requirement draft/.test(freeOut) && !/Paid action draft/.test(freeOut), 'assistant: a free case gets drafts of free record kinds only');
    await freePage.context().close();
    // Unavailable: a clear state, no form, no request.
    const offPage = await signedIn('free@example.com', { width: 390, height: 860 });
    await offPage.route('**/v1/planner/assistant', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ available: false, reason: 'not_configured', usage: null }) }));
    await go(offPage, `#planner/${free.caseId}/tasks`);
    await offPage.click('#pa-toggle');
    check(/not available right now/.test(await offPage.textContent('#pl-asst')) && await offPage.locator('#pa-form').isHidden(), 'assistant: unavailable is shown plainly, without a form');
    await offPage.context().close();
    // Availability recovers: a one-off failed check is checked again when the panel is reopened and with Retry; the
    // question in the box and the plan stay as they were, and no question is sent.
    {
      const rp = await signedIn('free@example.com', { width: 390, height: 860 });
      let gets = 0;
      const posts = [];
      rp.on('request', (r) => { if (r.method() === 'POST') posts.push(r.url()); });
      await rp.route('**/v1/planner/assistant', (route) => { gets += 1; return gets <= 2 ? route.fulfill({ status: 503, contentType: 'application/json', body: '{"error":"temporary_failure"}' }) : route.continue(); });
      const rev0 = (await apiCase(free.caseId, free.session)).case.revision;
      await go(rp, `#planner/${free.caseId}/tasks`);
      await rp.waitForFunction(() => /could not be reached/.test(document.querySelector('#pl-asst .pa-state')?.textContent || ''));
      await rp.click('#pa-toggle');
      await rp.waitForFunction(() => document.getElementById('pa-retry')?.textContent === 'Retry');
      await rp.waitForTimeout(200);
      check(gets === 2 && /Check your connection and try again/.test(await rp.textContent('#pl-asst')) && await rp.locator('#pa-retry').isVisible() && await rp.locator('#pa-form').isHidden(), 'assistant: opening an unavailable panel checks again, then offers Retry without a form');
      await rp.evaluate(() => { document.getElementById('pa-q').value = 'Question kept while the assistant was unreachable'; });
      await rp.focus('#pa-retry');
      await rp.keyboard.press('Enter');
      await rp.waitForSelector('#pa-form:not([hidden])');
      check(gets === 3 && (await rp.inputValue('#pa-q')) === 'Question kept while the assistant was unreachable' && await rp.locator('#pa-retry').count() === 0 && await rp.evaluate(() => document.activeElement?.id === 'pa-q'), 'assistant: Retry recovers, keeps the typed question and moves the focus to it');
      await rp.click('#pa-toggle');
      await rp.click('#pa-toggle');
      await rp.waitForTimeout(200);
      check(gets === 3, 'assistant: once available, closing and reopening does not check again');
      check(!posts.some((u) => u.includes('/assistant')) && (await apiCase(free.caseId, free.session)).case.revision === rev0, 'assistant: recovering sends no question and changes nothing in the plan');
      await rp.context().close();
    }
    // A server with the assistant switched off stays unavailable, with a clear message, however often it is checked.
    {
      const dp = await signedIn('free@example.com', { width: 390, height: 860 });
      let gets = 0;
      const posts = [];
      dp.on('request', (r) => { if (r.method() === 'POST' && r.url().includes('/assistant')) posts.push(r.url()); });
      await dp.route('**/v1/planner/assistant', (route) => { gets += 1; return route.fulfill({ status: 503, contentType: 'application/json', body: '{"error":"assistant_unavailable","reason":"not_configured","retryable":false}' }); });
      await go(dp, `#planner/${free.caseId}/tasks`);
      await dp.waitForFunction(() => /not available right now/.test(document.querySelector('#pl-asst .pa-state')?.textContent || ''));
      await dp.click('#pa-toggle');
      await dp.waitForFunction(() => document.getElementById('pa-retry')?.textContent === 'Retry');
      await dp.click('#pa-retry');
      await dp.waitForFunction(() => /still not available/.test(document.getElementById('pa-live')?.textContent || ''));
      check(gets === 3 && /not available right now\. Your Planner works as usual/.test(await dp.textContent('#pl-asst')) && await dp.locator('#pa-form').isHidden() && !/Check your connection/.test(await dp.textContent('#pl-asst')) && posts.length === 0, 'assistant: a switched-off assistant stays unavailable with a plain message, and nothing is sent');
      await dp.context().close();
    }
    // Sign-out: nothing of the conversation survives.
    await go(owner, `#planner/${A.caseId}/tasks`);
    check(/Example integrator 3/.test(await owner.textContent('#pa-out')), 'assistant: the last answer of the case is there before sign-out');
    await owner.click('#signout');
    await owner.waitForFunction(() => document.getElementById('who').hidden);
    await owner.waitForTimeout(300);
    check((await owner.locator('#pl-asst').count()) === 0 && !/Using your draft|Measure crate weights|Example integrator 3/.test(await owner.textContent('body')), 'assistant: sign-out removes the panel and every answer');
    check(outside.length === 0, `assistant: the browser only talks to this site${outside.length ? ': ' + outside.join(', ') : ''}`);
    await owner.context().close();
  }
} finally {
  await browser.close();
  server.close();
}
check(errors.length === 0, `no script errors${errors.length ? ': ' + errors.join(' | ') : ''}`);
const failed = results.filter(([ok]) => !ok);
console.log(`Planner browser check: ${results.length - failed.length}/${results.length} passed.`);
process.exit(failed.length ? 1 : 0);
