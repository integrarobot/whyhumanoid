// One search from the home page to its hits (17 Dec 2026): the home form opens the app's search, and the app shows a lone
// Software hit with its catalogue description, read by exact id, as text, and never over a newer search.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';
import { buildApp } from './build-app.mjs';

const root = new URL('../', import.meta.url);
const ID = 'sw_f04QrQCpcHix66su';
const DESCRIPTION = 'Company developing <img src=x onerror=alert(1)> data infrastructure & tools.';
const hit = (title, id) => ({ category: 'software', category_title: 'Software', id, title, link: `software/${id}`, snippet: { label: 'url', text: '…home/20261209071256/en/LatentWorlds-Raises', marks: [[27, 39]] } });
const until = async (f) => { for (let i = 0; i < 200 && !f(); i++) await new Promise((r) => setTimeout(r, 5)); return f(); };

function open(url, { hits = { LatentWorlds: [hit('LatentWorlds', ID)] }, rows = [{ id: `${ID}x`, description: 'Near id' }, { id: ID, description: DESCRIPTION }], hold = {} } = {}) {
  const dom = new JSDOM(buildApp()['index.html'], { url, runScripts: 'outside-only', pretendToBeVisual: true });
  const w = dom.window, calls = [];
  w.HTMLElement.prototype.scrollIntoView = () => {};
  w.scrollTo = () => {};
  w.fetch = async (path) => {
    const u = new URL(path, w.location.href);
    calls.push(u);
    const q = u.searchParams.get('q');
    if (hold[q ?? u.pathname]) await hold[q ?? u.pathname];
    const results = hits[q] ?? [];
    const [status, body] = u.pathname === '/v1/datasets' ? [200, { datasets: [] }]
      : u.pathname === '/v1/me' ? [401, {}]
      : u.pathname === '/v1/search' ? [200, { scope: 'preview', total: results.length, page: 1, pages: 1, page_size: 20, active: [], category: null, facets: [], categories: [], results }]
      : u.pathname === '/v1/datasets/software/preview' ? (rows ? [200, { rows, total_rows: rows.length }] : [503, {}])
      : [503, {}];
    return { status, json: async () => body };
  };
  w.eval(readFileSync(new URL('app/premium.js', root), 'utf8'));
  return { w, d: w.document, calls };
}

test('the home form is the only search in the hero and opens /app/?q=', () => {
  const d = new JSDOM(readFileSync(new URL('index.html', root), 'utf8').replace(/<script[\s\S]*?<\/script>/g, '')).window.document;
  const form = d.querySelector('.hero form[role="search"]');
  assert.equal(form.getAttribute('action'), '/app/');
  assert.equal(form.getAttribute('method'), 'get');
  assert.equal(form.querySelector('input[type="search"]').name, 'q');
  assert.equal(form.querySelector('button.primary[type="submit"]').textContent, 'Search');
  assert.equal(d.querySelectorAll('.hero a[href^="/app/#search"]').length, 0);
});

for (const url of ['https://whyhumanoid.com/app/?q=LatentWorlds', 'https://whyhumanoid.com/app/#search?q=LatentWorlds']) {
  test(`a lone Software hit shows its description as text: ${new URL(url).search || new URL(url).hash}`, async () => {
    const { w, d, calls } = open(url);
    try {
      assert(await until(() => d.querySelector('.gs-res .gs-desc')));
      assert.equal(d.querySelector('.gs-desc').textContent, DESCRIPTION);
      assert.equal(d.querySelector('.gs-desc').children.length, 0);
      assert.equal(d.querySelector('.gs-snip'), null);
      assert.equal(d.querySelector('.gs-title').getAttribute('href'), `#software/${ID}`);
      assert.equal(w.location.hash, '#search?q=LatentWorlds');
      assert.equal(d.querySelector('#gs-q').value, 'LatentWorlds');
      assert.equal(d.querySelector('#gs-head').textContent, '1 result for “LatentWorlds”');
      assert.equal(calls.filter((u) => u.pathname === '/v1/search').length, 1);
    } finally { w.close(); }
  });
}

test('without an exact id, or without the public data, the snippet stays', async () => {
  for (const rows of [[{ id: `${ID}x`, description: 'Near id' }], null]) {
    const { w, d, calls } = open('https://whyhumanoid.com/app/#search?q=LatentWorlds', { rows });
    try {
      assert(await until(() => calls.some((u) => u.pathname === '/v1/datasets/software/preview')));
      await new Promise((r) => setTimeout(r, 30));
      assert(d.querySelector('.gs-snip'));
      assert.equal(d.querySelector('.gs-desc'), null);
    } finally { w.close(); }
  }
});

test('a late description never lands on a newer search, nor a late answer on one served from memory', async () => {
  let releaseRows, releaseSlow;
  const hold = { '/v1/datasets/software/preview': new Promise((r) => { releaseRows = r; }), slow: new Promise((r) => { releaseSlow = r; }) };
  const other = { ...hit('Other', 'x'), category: 'humanoids', link: 'humanoids/x' };
  const { w, d } = open('https://whyhumanoid.com/app/#search?q=LatentWorlds', { hold, hits: { LatentWorlds: [hit('LatentWorlds', ID)], other: [other], slow: [{ ...other, title: 'Slow' }] } });
  const title = () => d.querySelector('.gs-title')?.textContent;
  const search = (q) => { d.querySelector('#gs-q').value = q; d.querySelector('#gs-form').dispatchEvent(new w.Event('submit', { cancelable: true })); };
  try {
    assert(await until(() => title() === 'LatentWorlds'));
    search('other');
    assert(await until(() => title() === 'Other'));
    releaseRows();
    await new Promise((r) => setTimeout(r, 30));
    assert.equal(d.querySelector('.gs-desc'), null);
    search('slow');
    search('other'); // kept in memory
    releaseSlow();
    await new Promise((r) => setTimeout(r, 30));
    assert.equal(title(), 'Other');
  } finally { w.close(); }
});

test('one match needs no directory or filters and keeps the full source URL behind its domain', async () => {
  const url = 'https://www.example.org/articles/robot-data?one=1&two=2';
  const { w, d } = open('https://whyhumanoid.com/app/#search?q=LatentWorlds', {
    rows: [{ id: ID, description: 'Public description. Source: ' + url + ' (reviewed 2026-12-10).' }]
  });
  try {
    const source = await until(() => d.querySelector('.gs-desc a'));
    assert.equal(source.href, url);
    assert.equal(source.textContent, 'example.org');
    assert.equal(d.querySelector('.gs-filters'), null);
    assert.equal(d.querySelector('#db-index').closest('details').open, false);
  } finally { w.close(); }
});
