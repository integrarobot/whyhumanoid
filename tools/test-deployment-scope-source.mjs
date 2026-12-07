// Deployment Scope source links (compatibility amendment of 7 Dec 2026, ops/deployments/scope-contract.md): a genuine
// public source served only over plain HTTP is labelled "Source (HTTP)" in both subscriber renderers, keeps escaping and
// noopener, and an HTTPS source renders exactly as before. Every case, record and statement here is fictional.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';
import { buildApp } from './build-app.mjs';
import { SCOPE_HEADERS, parseScopeRow, scopeProblems, scopeView } from '../server/src/deployments/scope.js';

const root = new URL('../', import.meta.url);
const DEP = 'dep_fxscope';
const HTTPS = 'https://news.example.com/fx-scope-1';
const HTTP = 'http://legacy.example.org/fx-scope-2?a=1&b="x"';
const recs = [{ record_id: 'rec_fxscope1', deployment_id: DEP, source_url: HTTPS }, { record_id: 'rec_fxscope2', deployment_id: DEP, source_url: HTTP }];
const row = (o) => parseScopeRow(Object.fromEntries(SCOPE_HEADERS.map((h) => [h, { deployment_id: DEP, conditions: '', source_locator: 'para 2', attribution: 'customer', limitations: 'Fictional limitation.', review_state: 'reviewed', reviewed_on: '2026-12-07', ...o }[h] ?? ''])));
const rows = [
  row({ scope_id: 'dos_00000000ab01', element: 'robot_subtask', responsibility: 'robot', statement: 'FX_HTTPS_STATEMENT', record_ids: '["rec_fxscope1"]', source_url: HTTPS }),
  row({ scope_id: 'dos_00000000ab02', element: 'supervision', responsibility: 'human', statement: 'FX_HTTP_STATEMENT', record_ids: '["rec_fxscope2"]', source_url: HTTP }),
];

test('the synthetic rows are valid under the amended contract', () => {
  assert.deepEqual(scopeProblems(rows, recs, { exportedOn: '2026-12-07' }), []);
});

test('Deployments case view: HTTP source labelled "Source (HTTP)", HTTPS unchanged, escaped, noopener', async () => {
  const view = { ...scopeView(DEP, rows), access: 'subscriber' };
  const dom = new JSDOM(buildApp()['index.html'], { url: `https://whyhumanoid.com/app/#case/${DEP}`, runScripts: 'outside-only', pretendToBeVisual: true });
  const w = dom.window;
  w.HTMLElement.prototype.scrollIntoView = () => {};
  w.scrollTo = () => {};
  w.fetch = async (url) => {
    const u = new URL(url, w.location.href);
    let status = 200, body = {};
    if (u.pathname === '/v1/datasets') body = { datasets: [] };
    else if (u.pathname === '/v1/me') body = { email: 'fictional@example.com', access: { active: true } };
    else if (u.pathname === `/v1/deployments/${DEP}/scope`) body = view;
    else if (u.pathname === '/v1/datasets/deployment-updates') body = { case: {}, rows: [] };
    else status = 404;
    return { status, json: async () => body };
  };
  try {
    w.eval(readFileSync(new URL('app/premium.js', root), 'utf8'));
    for (let i = 0; i < 200 && !/FX_HTTP_STATEMENT/.test(w.document.querySelector('#db-panel')?.textContent || ''); i++) await new Promise((r) => setTimeout(r, 5));
    const links = [...w.document.querySelectorAll('#db-panel a[target="_blank"]')].filter((a) => /^Source/.test(a.textContent));
    const byHref = Object.fromEntries(links.map((a) => [a.getAttribute('href'), a]));
    assert.equal(links.length, 2);
    assert.equal(byHref[HTTPS]?.textContent, 'Source');
    assert.equal(byHref[HTTP]?.textContent, 'Source (HTTP)', 'the exact cited HTTP address, never rewritten to https');
    for (const a of links) assert.equal(a.getAttribute('rel'), 'noopener noreferrer');
    const html = w.document.querySelector('#db-panel').innerHTML;
    assert.match(html, /href="http:\/\/legacy\.example\.org\/fx-scope-2\?a=1&amp;b=&quot;x&quot;"/, 'attribute escaped');
    assert.doesNotMatch(w.document.querySelector('#db-panel').textContent, /verified source|checked source/i);
  } finally { w.close(); }
});

test('both operational-scope renderers use the one labelled link; no unlabelled scope source remains', () => {
  for (const f of ['server/public/premium.js', 'app/premium.js']) {
    const src = readFileSync(new URL(f, root), 'utf8');
    assert.equal((src.match(/\$\{pdScopeSource\(e\.source_url\)\}/g) || []).length, 2, `${f}: Deployments case view and Planner comparison`);
    assert.doesNotMatch(src, /href="\$\{esc\(e\.source_url\)\}"/, `${f}: a scope source link without the HTTP label`);
    assert.match(src, /function pdScopeSource\(u\) \{ return `<a href="\$\{esc\(u\)\}" target="_blank" rel="noopener noreferrer">/);
  }
});
