// Headless check of the Blog and News search (26 Nov 2026). Run from tools/: node verify-editorial.mjs
// Builds the list pages from the synthetic fixture package (in memory, never written) with the real stylesheets and
// assets/editorial.js in JSDOM. Without JavaScript the search form stays hidden and every entry is listed; with it
// the form appears, filters entries and hides empty month groups.
import { JSDOM } from 'jsdom';
import { readFileSync } from 'node:fs';
import { planIngest } from './editorial.mjs';
import { editorialPages } from './editorial-view.mjs';
import { itemId, itemTextSha } from './editorial-model.mjs';
import { confirmBody, renderDailySignup } from './daily-signup-view.mjs';
import { CONSENT_VERSION } from '../server/src/newsletter/consent.js';

const root = new URL('../', import.meta.url);
const read = (p) => readFileSync(new URL(p, root), 'utf8');
const failures = [];
const ok = (c, m) => { if (!c) failures.push(m); };

const pkg = JSON.parse(read('tools/fixtures/editorial/package.synthetic.json'));
pkg.editions[1].translation = { ...pkg.editions[1].translation, status: 'reviewed', reviewed_by: 'Synthetic reviewer', reviewed_on: '2026-11-23', review_evidence: 'SYNTHETIC FIXTURE' };
const empty = { config: { published: false, embargo_until: '2026-11-27', scope: { years: [2025, 2026] } }, inventory: { source: {}, pagination: { pages: [], exhausted: false }, complete: false, completeness: null, editions: [] }, editions: new Map(), originals: new Map() };
const { problems, next } = planIngest(empty, pkg);
if (problems.length) throw new Error(problems.join('\n'));
const css = `${read('assets/pages.css')}\n${read('assets/editorial.css')}`;
const page = ({ body }) => `<!doctype html><html><head><style>${css}</style></head><body><main>${body}</main></body></html>`;
// Every News item page needs a reviewed headline (editorial/news-headlines.json); the fixture gets synthetic ones.
const headlines = { version: 1, review: { written_by: 'Synthetic', reviewed_by: 'Synthetic', reviewed_on: '2026-11-26', method: 'SYNTHETIC FIXTURE' }, headlines: Object.fromEntries([...next.editions].flatMap(([id, e]) => e.more_news.items.map((it) => [itemId(id, it.position), { headline: `Synthetic headline ${it.position}`, body_sha256: itemTextSha(it) }]))) };
const pages = editorialPages({ ...next, headlines }, { page, crumbs: () => '', assetVersion: () => 'x', today: '2026-11-26' });
const script = read('assets/editorial.js');

for (const [file, entries] of [['blog/index.html', 2], ['news/index.html', 3]]) {
  const html = pages.get(file);
  const off = new JSDOM(html).window;
  const form = off.document.querySelector('.ed-search');
  ok(form && form.hidden, `${file}: the form is emitted hidden`);
  ok(off.getComputedStyle(form).display === 'none', `${file}: without JavaScript the hidden form is not displayed (got ${off.getComputedStyle(form).display})`);
  ok(off.document.querySelectorAll('[data-ed-text]').length === entries, `${file}: every entry listed without JavaScript`);

  const on = new JSDOM(html, { runScripts: 'outside-only', url: 'https://whyhumanoid.com/' }).window;
  on.eval(script);
  const f = on.document.querySelector('.ed-search');
  ok(!f.hidden && on.getComputedStyle(f).display === 'grid', `${file}: with JavaScript the form is shown`);
  const input = f.querySelector('input');
  input.value = 'second';
  input.dispatchEvent(new on.Event('input'));
  const visible = [...on.document.querySelectorAll('[data-ed-text]')].filter((el) => on.getComputedStyle(el).display !== 'none');
  const expected = 1;
  ok(visible.length === expected, `${file}: "second" leaves ${expected} entries, found ${visible.length}`);
  ok(f.querySelector('.ed-count').textContent === `${expected} ${expected === 1 ? 'match' : 'matches'}`, `${file}: the count says ${expected}`);
  const hiddenGroups = [...on.document.querySelectorAll('[data-ed-group]')].filter((g) => g.hasAttribute('data-ed-hidden')).length;
  ok(hiddenGroups > 0, `${file}: months without a match are hidden`);
  input.value = '';
  input.dispatchEvent(new on.Event('input'));
  ok([...on.document.querySelectorAll('[data-ed-text]')].every((el) => !el.hasAttribute('data-ed-hidden')), `${file}: clearing the search shows everything again`);
}

// Why Humanoid? Daily (2 Dec 2026): the signup and confirmation scripts in JSDOM, with a stubbed API. The signup posts
// JSON to the same origin, announces each state and keeps the typed address on failure; the confirmation page strips
// the token from the address bar at once, posts it only on the button, and reports the server's answer.
const tick = () => new Promise((r) => setTimeout(r, 0));
const settle = async () => { for (let i = 0; i < 5; i++) await tick(); };
{
  const html = page({ body: renderDailySignup() });
  const answers = [{ status: 500, body: {} }, { status: 202, body: { ok: true, status: 'check_inbox' } }];
  const sent = [];
  const w = new JSDOM(html, { runScripts: 'outside-only', url: 'https://whyhumanoid.com/news/' }).window;
  w.fetch = async (url, init) => { sent.push({ url, init }); const a = answers.shift(); return { status: a.status, ok: a.status < 300, json: async () => a.body }; };
  w.eval(read('assets/daily-signup.js'));
  const form = w.document.getElementById('ds-form');
  const status = w.document.getElementById('ds-status');
  const submit = () => form.dispatchEvent(new w.Event('submit', { cancelable: true }));
  w.document.getElementById('ds-email').value = 'reader@example.com';
  submit();
  await settle();
  ok(sent.length === 0, 'signup: nothing is sent without the consent box');
  w.document.getElementById('ds-consent').checked = true;
  submit();
  ok(status.dataset.state === 'pending' && /Sending/.test(status.textContent), 'signup: the sending state is announced');
  await settle();
  ok(sent.length === 1 && sent[0].url === '/v1/newsletter/subscribe' && sent[0].init.headers['content-type'] === 'application/json', 'signup: JSON to the same-origin endpoint');
  const body = JSON.parse(sent[0].init.body);
  ok(body.email === 'reader@example.com' && body.consent === true && body.consent_version === CONSENT_VERSION && body.website === '', 'signup: the body carries the address, the consent and its version');
  ok(status.dataset.state === 'error' && w.document.getElementById('ds-email').value === 'reader@example.com', 'signup: on failure the error is announced and the address kept');
  ok(!w.document.getElementById('ds-submit').disabled, 'signup: the button is usable again after a failure');
  submit();
  await settle();
  ok(status.dataset.state === 'success' && /Check your inbox/.test(status.textContent), 'signup: success asks the reader to check the inbox');
  ok(status.getAttribute('role') === 'status' && status.getAttribute('aria-live') === 'polite', 'signup: the status is a polite live region');
}
for (const [hash, answer, expectState, expectText] of [
  ['#t=nl_' + 'A'.repeat(43), { status: 200, body: { ok: true, status: 'confirmed', message: 'Your subscription is confirmed. Synthetic.' } }, 'success', /Synthetic/],
  ['#t=nl_' + 'B'.repeat(43), { status: 400, body: { error: 'link_invalid_or_expired' } }, 'error', /expired or is not valid/],
  ['#t=nl_' + 'C'.repeat(43), { status: 200, body: { ok: true, status: 'already_confirmed', message: 'This subscription is already confirmed. No further action is needed.' } }, 'success', /already confirmed/],
]) {
  const sent = [];
  const w = new JSDOM(page({ body: confirmBody() }), { runScripts: 'outside-only', url: `https://whyhumanoid.com/news/confirm/${hash}` }).window;
  w.fetch = async (url, init) => { sent.push({ url, init }); return { status: answer.status, ok: answer.status < 300, json: async () => answer.body }; };
  w.eval(read('assets/daily-confirm.js'));
  ok(w.location.hash === '' && w.location.href === 'https://whyhumanoid.com/news/confirm/', 'confirm: the token is removed from the address bar at once');
  ok(sent.length === 0, 'confirm: opening the page confirms nothing');
  const button = w.document.getElementById('dc-confirm');
  ok(!button.disabled, 'confirm: the button is enabled with a token');
  button.click();
  await settle();
  ok(sent.length === 1 && sent[0].url === '/v1/newsletter/confirm' && JSON.parse(sent[0].init.body).token === hash.slice(3), 'confirm: the token is posted once, as JSON');
  const status = w.document.getElementById('dc-status');
  ok(status.dataset.state === expectState && expectText.test(status.textContent), `confirm: ${expectState} is reported (${status.textContent})`);
  ok(button.hidden, 'confirm: the button is hidden once the link is used');
}
{
  // A lost answer: the page says it cannot tell, and the button stays usable for a safe second press.
  const w = new JSDOM(page({ body: confirmBody() }), { runScripts: 'outside-only', url: `https://whyhumanoid.com/news/confirm/#t=nl_${'D'.repeat(43)}` }).window;
  w.fetch = async () => { throw new w.DOMException('timed out', 'TimeoutError'); };
  w.eval(read('assets/daily-confirm.js'));
  const button = w.document.getElementById('dc-confirm');
  button.click();
  await settle();
  ok(!button.hidden && !button.disabled && /cannot tell whether your subscription was confirmed/.test(w.document.getElementById('dc-status').textContent), 'confirm: a lost answer is reported truthfully and the button can be pressed again');
}
{
  const w = new JSDOM(page({ body: confirmBody() }), { runScripts: 'outside-only', url: 'https://whyhumanoid.com/news/confirm/' }).window;
  w.eval(read('assets/daily-confirm.js'));
  ok(w.document.getElementById('dc-confirm').hidden && /needs the link from your confirmation email/.test(w.document.getElementById('dc-status').textContent), 'confirm: without a token the page explains what to do');
}

if (failures.length) { console.error(`Editorial search check FAILED:\n- ${failures.join('\n- ')}`); process.exit(1); }
console.log('Editorial search check passed: hidden and listed without JavaScript; shown, filtering and counting with it, on the Blog and News lists of the synthetic fixture. Daily signup and confirmation scripts passed in JSDOM.');
