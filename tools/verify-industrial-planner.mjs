// Real-browser check of the Industrial Diversification Planner in the subscriber app (21 Dec 2026): the real app page
// (app/) and the real API (server/src/app.js) on Node's SQLite, a scripted assistant and synthetic data. Nothing leaves
// this machine: any request to another origin fails the check. It drives a local Chrome over its debugging protocol.
//   CHROME=<path> node --no-warnings tools/verify-industrial-planner.mjs [--shots <dir>]
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { setup, sendWebhook, subscriptionEvent } from '../server/test/helpers.js';
import { createApp } from '../server/src/app.js';
import { createScriptedProvider, mockAnswer } from '../server/src/planner/assistant/provider.js';
import { ASSISTANT_DEFAULTS } from '../server/src/planner/assistant/budget.js';

const root = fileURLToPath(new URL('../', import.meta.url));
const arg = (n) => (process.argv.includes(n) ? process.argv[process.argv.indexOf(n) + 1] : null);
const shots = arg('--shots'); if (shots) mkdirSync(shots, { recursive: true });
const chrome = process.env.CHROME || ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium'].find(existsSync);
assert.ok(chrome, 'set CHROME to a Chrome or Chromium binary');

const ctx = await setup();
const answer = () => mockAnswer({
  answer: 'Ask the buyer for the drawing of itm_card_1.', points: [{ text: 'The drawing is not recorded.', basis: 'case_fact', refs: ['itm_card_1'] }], missing_information: ['Drawing revision'],
  proposals: [{ kind: 'unknown', card: 'itm_card_1', fields: [{ field: 'question', value: 'Which drawing revision applies?' }], note: 'Check with the buyer.' }],
});
const provider = createScriptedProvider(answer);
let app = null, offline = false;
const TYPES = { html: 'text/html; charset=utf-8', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml' };
const server = createServer(async (req, res) => {
  const url = new URL(req.url, base), chunks = []; for await (const c of req) chunks.push(c);
  if (url.pathname.startsWith('/v1/')) {
    if (offline) { res.destroy(); return; }
    const r = await app(new Request(url, { method: req.method, headers: req.headers, body: ['GET', 'HEAD'].includes(req.method) ? undefined : Buffer.concat(chunks) }));
    res.writeHead(r.status, { ...Object.fromEntries([...r.headers].filter(([k]) => k !== 'set-cookie')), ...(r.headers.getSetCookie().length ? { 'set-cookie': r.headers.getSetCookie() } : {}) });
    return res.end(Buffer.from(await r.arrayBuffer()));
  }
  const p = url.pathname === '/app/' ? 'app/index.html' : url.pathname.slice(1);
  if (!/^(app\/(index\.html|premium\.js)|assets\/[a-z0-9/-]+\.(js|css|svg))$/.test(p) || !existsSync(root + p)) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'content-type': TYPES[p.split('.').pop()] });
  // The page as published, with its own CSP; only the remote font links are left out.
  res.end(p.endsWith('.html') ? readFileSync(root + p, 'utf8').replace(/<link rel="(?:preconnect|stylesheet)" href="https:\/\/fonts\.[^>]*>/g, '') : readFileSync(root + p));
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const base = `http://localhost:${server.address().port}`;
app = createApp({ db: ctx.db, config: { ...ctx.config, appUrl: `${base}/app/`, premiumUrl: `${base}/app/`, allowedOrigins: [base], plannerAssistant: { ...ASSISTANT_DEFAULTS, enabled: true } }, gateway: ctx.gateway, mailer: ctx.mailer, assistantProvider: provider, now: ctx.now });

const tmp = mkdtempSync(path.join(tmpdir(), 'idp-'));
const proc = spawn(chrome, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${tmp}/profile`, '--no-first-run', '--disable-background-networking', '--window-size=1440,1000', ...(process.env.CI ? ['--no-sandbox'] : []), 'about:blank'], { stdio: 'ignore' });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const errors = [], foreign = [], pending = new Map(); let ws, n = 0;
const send = (method, params = {}) => new Promise((ok, no) => { const id = (n += 1); pending.set(id, [ok, no]); ws.send(JSON.stringify({ id, method, params })); });
const js = async (expression) => { const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true, userGesture: true }); if (r.exceptionDetails) throw new Error(`${expression.slice(0, 120)}: ${r.exceptionDetails.exception?.description ?? r.exceptionDetails.text}`); return r.result.value; };
const text = (sel) => js(`document.querySelector(${JSON.stringify(sel)})?.innerText ?? ''`);
async function until(expr, what) { for (let i = 0; i < 80; i += 1) { if (await js(expr).catch(() => false)) return; await wait(75); } throw new Error(`Timed out: ${what ?? expr}. Page: ${(await text('#db-panel')).slice(0, 400)}`); }
const has = (s, sel = '#db-panel') => until(`document.querySelector(${JSON.stringify(sel)})?.innerText.toLowerCase().includes(${JSON.stringify(s.toLowerCase())})`, `“${s}” in ${sel}`);
const go = async (h, expect) => { await js(`location.hash=${JSON.stringify(h)}`); await has(expect); };
const click = (sel) => js(`(()=>{const e=document.querySelector(${JSON.stringify(sel)});if(!e)throw new Error('missing '+${JSON.stringify(sel)});e.click()})()`);
const set = (sel, v) => js(`(()=>{const e=document.querySelector(${JSON.stringify(sel)});if(!e)throw new Error('missing '+${JSON.stringify(sel)});e.focus();e.value=${JSON.stringify(v)};e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}))})()`);
const shot = async (name) => { if (shots) writeFileSync(path.join(shots, `${name}.png`), Buffer.from((await send('Page.captureScreenshot', { format: 'png' })).data, 'base64')); };
const reload = async (expect) => { await send('Page.reload'); await wait(300); await has(expect); };
const price = '[data-path="opportunities.0.econ.price.value"]';
let step = 'start';
try {
  const portFile = path.join(tmp, 'profile/DevToolsActivePort'); for (let i = 0; i < 400 && !existsSync(portFile); i += 1) await wait(100);
  const port = readFileSync(portFile, 'utf8').split('\n')[0], target = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((t) => t.type === 'page');
  ws = new WebSocket(target.webSocketDebuggerUrl); await new Promise((r) => { ws.onopen = r; });
  ws.onmessage = (m) => {
    const d = JSON.parse(m.data);
    if (d.id) { const [ok, no] = pending.get(d.id); pending.delete(d.id); if (d.error) no(new Error(d.error.message)); else ok(d.result); }
    else if (d.method === 'Runtime.exceptionThrown') errors.push(d.params.exceptionDetails.exception?.description ?? d.params.exceptionDetails.text);
    else if (d.method === 'Log.entryAdded' && d.params.entry.level === 'error' && !/Failed to load resource/.test(d.params.entry.text)) errors.push(d.params.entry.text);
    else if (d.method === 'Network.requestWillBeSent' && !d.params.request.url.startsWith(base) && !/^(data|blob|about):/.test(d.params.request.url)) foreign.push(d.params.request.url);
    else if (d.method === 'Page.javascriptDialogOpening') send('Page.handleJavaScriptDialog', { accept: true });
  };
  for (const x of ['Page', 'Runtime', 'Log', 'Network']) await send(`${x}.enable`);
  await send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: tmp });

  step = 'examples without an account';
  await send('Page.navigate', { url: `${base}/app/#industrial` });
  await has('Two example plants'); await has('deliver within 7 days'); await has('EUR 1,000');
  assert.equal(await js('document.querySelector("#nav-planner").getAttribute("aria-current")'), 'page');
  assert.match(await js('document.title'), /Industrial Diversification Planner/); await shot('01-home');
  await go('#industrial/example-machining', 'Splined shaft'); await has('Changes here are not saved'); await shot('02-priorities');
  await go('#industrial/example-machining/cards/mec-eje', '12.6 months'); await shot('03-card');
  await set(price, '-4'); await has('Not saved', '.err'); await has('12.6 months', '#idp-live');
  await set(price, '12,5'); await has('for example 1,250.5', '.err');
  await set(price, '22'); await has('Review the terms', '#idp-live'); assert.equal(await js('document.querySelectorAll(".err").length'), 0);
  await go('#industrial/example-machining/plan', 'Renegotiate the terms of Splined shaft'); await shot('04-plan');
  await click('[data-lang=es]'); await has('Renegociar las condiciones de'); assert.equal(await js('document.querySelector(".idp").lang'), 'es');
  await go('#industrial/example-plastics/priorities', 'Guía de cables'); await click('[data-lang=en]'); await has('Cable guide for a joint');

  step = 'sign in from an example and keep it';
  await js('document.querySelector("#email").value="plant@example.com";document.querySelector("#signin-form").requestSubmit()'); await has('Check your email', '#status');
  const loginToken = /#login=(\S+)/.exec(ctx.mailer.outbox.at(-1).text)[1];
  await send('Page.navigate', { url: 'about:blank' }); await send('Page.navigate', { url: `${base}/app/#login=${loginToken}` });
  await until('!document.querySelector("#confirm-login").hidden', 'sign-in confirmation'); await click('#confirm-login-btn');
  await until('location.hash.startsWith("#industrial/example-plastics")', 'return to the example after sign-in'); await has('Copy to my plans');
  await click('[data-act=keep]'); await until('/^#industrial\\/idp_/.test(location.hash)', 'copy opens as a plan'); await has('Example Plastics');
  const id = (await js('location.hash')).split('/')[1];

  step = 'free account: cards open, figures locked, nothing lost';
  await go(`#industrial/${id}/priorities`, 'Opens with an active Planner'); await has('No new data subscriptions are on sale'); await shot('05-locked');
  await go(`#industrial/${id}/cards/pla-guia`, 'Terms, costs and investment'); assert.equal(await js(`Boolean(document.querySelector('${price}'))`), false);
  await set('[data-path="opportunities.0.subsystem"]', 'Elbow cabling'); await has('Saved in your account', '#idp-save');
  await reload('Terms, costs and investment'); assert.equal(await js('document.querySelector(\'[data-path="opportunities.0.subsystem"]\').value'), 'Elbow cabling');
  const { account_id: accountId } = await ctx.db.prepare('SELECT account_id FROM planner_cases WHERE id = ?').bind(id).first();
  assert.equal((await sendWebhook(ctx, subscriptionEvent({ accountId }))).status, 200);
  await reload('Cash cost per hour'); await until(`document.querySelector('${price}').value !== ''`, 'stored price shown with the Planner open');

  step = 'version, change, comparison and report';
  await go(`#industrial/${id}/versions`, 'No versions yet'); await click('[data-act=issue]'); await js('document.querySelector(".idp-dlg [name=label]").value="First <b>delivery</b>"'); await click('.idp-dlg [data-v=yes]'); await has('Version 1, First <b>delivery</b>');
  await go(`#industrial/${id}/cards/pla-guia`, 'Terms, costs'); await set('[data-path="opportunities.0.econ.buyer_tooling.value"]', '50'); await has('Prepare the quotation', '#idp-live'); await has('Saved in your account', '#idp-save');
  await js('location.hash="#industrial/"+location.hash.split("/")[1]+"/versions"'); await has('Compare with now'); await click('.idp .pl-list a[href*="/versions/idv_"]'); await has('Tooling paid by the buyer'); await has('Resolve the blockers → Prepare the quotation'); await shot('06-compare');
  await js('history.back()'); await has('Read report'); await click('.idp .pl-list a[href*="/report/"]'); await has('Version 1, First <b>delivery</b>'); await has('36.4 months', '.rep'); await shot('07-report');
  // Author text: saved with the draft, shown at once, absent from the issued version.
  await go(`#industrial/${id}/report`, 'Your text for the report'); await js('document.querySelector("[data-sec=report]").open=true'); await set('[data-path="report.summary"]', 'Quote the cable guide first.');
  await has('Quote the cable guide first.', '#idp-doc .memo'); await has('Saved in your account', '#idp-save'); await reload('Quote the cable guide first.');
  assert.ok(await js('document.querySelectorAll("#idp-doc figure svg[role=img]").length===2'), 'charts');
  // On paper: A4, the workspace hidden, nothing wider than the page and no blank page.
  await send('Emulation.setEmulatedMedia', { media: 'print' }); await send('Emulation.setDeviceMetricsOverride', { width: 673, height: 1000, deviceScaleFactor: 1, mobile: false });
  assert.equal(await js('[...document.querySelectorAll("body *")].filter(e=>e.offsetParent&&!e.closest(".rep")&&!e.querySelector(".rep")&&e.innerText?.trim()).length'), 0, 'only the report is printed');
  assert.equal(await js('[...document.querySelectorAll(".rep section *")].filter(e=>e.getBoundingClientRect().right>document.querySelector(".rep").getBoundingClientRect().right+1).length'), 0, 'print overflow');
  assert.ok(await js('document.querySelector(".rep .cover svg").getBoundingClientRect().height>0&&document.querySelector(".rep .cover").offsetHeight>980'), 'the cover is printed as a full page');
  await send('Emulation.setEmulatedMedia', { media: '' }); await send('Emulation.clearDeviceMetricsOverride');
  const pdf = Buffer.from((await send('Page.printToPDF', { preferCSSPageSize: true, printBackground: true })).data, 'base64').toString('latin1'), pages = pdf.match(/\/Type\s*\/Page\b/g)?.length ?? 0;
  assert.ok(pages >= 6 && pages <= 20, `PDF pages: ${pages}`); assert.match(pdf, /\/MediaBox\s*\[0 0 59[45][.\d]* 84[12]/);
  if (shots) writeFileSync(path.join(shots, 'report.pdf'), Buffer.from((await send('Page.printToPDF', { preferCSSPageSize: true, printBackground: true })).data, 'base64'));

  step = 'files';
  await go(`#industrial/${id}/priorities`, 'Export plan file'); await click('[data-act=export]'); let file = null;
  for (let i = 0; i < 60 && !file; i += 1) { await wait(100); file = readdirSync(tmp).find((f) => /^industrial-plan-.*\.json$/.test(f)); }
  assert.equal(JSON.parse(readFileSync(path.join(tmp, file), 'utf8')).project.snapshots.length, 1);
  await go('#industrial', 'Your plans'); const input = await send('Runtime.evaluate', { expression: 'document.getElementById("idp-file")' });
  await send('DOM.setFileInputFiles', { files: [path.join(tmp, file)], objectId: input.result.objectId }); await until(`/^#industrial\\/idp_/.test(location.hash) && !location.hash.includes('${id}')`, 'file opens as a new plan'); await has('Example Plastics');

  step = 'assistant: consent first, draft added by the owner';
  await go(`#industrial/${id}/assistant/pla-guia`, 'are sent to OpenAI'); await set('#idp-q', 'What is missing?'); await click('[data-act=ask]'); await has('Tick the notice', '#idp-asst-say'); assert.equal(provider.calls.length, 0);
  await click('#idp-consent'); await click('[data-act=ask]'); await has('Ask the buyer for the drawing of “Cable guide for a joint”'); assert.equal(provider.calls.length, 1); await shot('08-assistant');
  await click('[data-act=apply]'); await has('Added', '.pa-answer'); await has('Saved in your account', '#idp-save');
  await go(`#industrial/${id}/cards/pla-guia`, 'Unknowns and next test'); assert.ok(await js('[...document.querySelectorAll("[data-path*=unknowns] ")].some(e=>e.value==="Which drawing revision applies?")'));

  step = 'conflict between two windows keeps both';
  await ctx.db.prepare('UPDATE planner_cases SET revision = revision + 1 WHERE id = ?').bind(id).run();
  await set('[data-path="opportunities.0.material"]', 'PA12'); await has('This plan changed in another window', '.idp-dlg'); await click('.idp-dlg [data-v=copy]');
  await until(`/^#industrial\\/idp_/.test(location.hash) && !location.hash.includes('${id}')`, 'conflict copy'); await has('(copy)');
  const copy = (await js('location.hash')).split('/')[1]; await go(`#industrial/${copy}/cards/pla-guia`, 'The part'); assert.equal(await js('document.querySelector(\'[data-path="opportunities.0.material"]\').value'), 'PA12');

  step = 'no connection: the change stays and is sent later';
  offline = true; await set('[data-path="opportunities.0.material"]', 'PA6'); await has('trying again', '#idp-save');
  await go(`#industrial/${copy}/plant`, 'Plant name'); offline = false; await go(`#industrial/${copy}/cards/pla-guia`, 'The part');
  assert.equal(await js('document.querySelector(\'[data-path="opportunities.0.material"]\').value'), 'PA6'); await until('!window.IDPApp.busy()', 'pending change sent');

  step = 'hostile text stays text'; await set('[data-path="opportunities.0.title"]', '<img src=x onerror="window.pwned=1">'); await until('!window.IDPApp.busy()'); await go(`#industrial/${copy}/priorities`, 'Weights'); await go(`#industrial/${copy}/report`, '90-day plan'); assert.equal(await js('window.pwned'), undefined);

  step = 'both planners in the navigation'; await go('#planner', 'Deployment Planner'); await has('No cases yet'); await shot('09-planner'); await click('.pl-tabs a[href="#industrial"]'); await has('Your plans');

  step = 'narrow screens';
  for (const width of [320, 390]) {
    await send('Emulation.setDeviceMetricsOverride', { width, height: 844, deviceScaleFactor: 1, mobile: true });
    for (const [h, t] of [['#industrial', 'Two example plants'], ...[['priorities', 'Weights'], ['plant', 'Plant name'], ['cards/pla-guia', 'The part'], ['plan', 'Plan start'], ['versions', 'Issue a version'], ['report', '90-day plan'], ['tracking', 'Preparation recorded'], ['assistant', 'OpenAI']].map(([x, y]) => [`#industrial/${id}/${x}`, y])]) {
      await go(h, t); assert.ok(await js('document.documentElement.scrollWidth<=innerWidth'), `overflow at ${width} in ${h}: ${await js('[...document.querySelectorAll("#db-panel *")].filter(e=>e.getBoundingClientRect().right>innerWidth+1).slice(0,4).map(e=>e.tagName+"."+e.className).join(" ")')}`);
      if (width === 390 && /industrial$|cards|plan$/.test(h)) await shot(`10-phone-${h.split('/').slice(2).join('-') || 'home'}`);
    }
  }

  step = 'sign-out leaves nothing of the account'; await send('Emulation.clearDeviceMetricsOverride'); await click('#signout'); await until('!document.querySelector("#nav-signin").hidden', 'signed out'); await go('#industrial', 'Sign in with your email'); assert.doesNotMatch(await text('#db-panel'), /Your plans|\(copy\)/);
  await js(`location.hash='#industrial/${id}/plant'`); await has('Sign in with your email');
  assert.deepEqual(errors, [], 'script or CSP errors'); assert.deepEqual(foreign, [], 'requests to other origins');
  console.log('verify-industrial-planner: all checks passed');
} catch (e) { console.error(`FAILED at: ${step}\n`, e.message, errors); await shot('failure').catch(() => {}); process.exitCode = 1; }
finally { proc.kill(); server.close(); server.closeAllConnections(); await wait(300); rmSync(tmp, { recursive: true, force: true }); }
process.exit(process.exitCode ?? 0);
