import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { JSDOM } from 'jsdom';
import { companySearchDocuments, publicModel } from './build-pages.mjs';
import { buildApp } from './build-app.mjs';

const root = new URL('../', import.meta.url);
const model = publicModel();


test('search snapshot is exactly the current public company model and every route exists', () => {
  const snapshot = JSON.parse(readFileSync(new URL('data/companies/search.json', root), 'utf8'));
  assert.deepEqual(snapshot.documents, companySearchDocuments(model));
  assert.equal(snapshot.documents.length, model.companies.length);
  assert.equal(new Set(snapshot.documents.map(d => d.row_id)).size, snapshot.documents.length);
  for (const d of snapshot.documents) assert(existsSync(new URL(d.link.slice(1) + 'index.html', root)), d.link);
});

test('current app uses the search API as its one source of results', () => {
  const html = buildApp()['index.html'];
  const doc = new JSDOM(html).window.document;
  const data = JSON.parse(doc.querySelector('#wh-pages').textContent);
  assert(!data.company_profiles);
  assert(!doc.querySelector('script[src*="company-search.js"]'));
});

test('real app rendering leads with the main profile for visitors and subscribers; record filters and pagination remain intact', async () => {
  for (const full of [false, true]) for (const query of ['q=nvidia', 'q=NVDA', 'q=nvidia&page=2', 'q=nvidia&category=stocks', 'q=nvidia&category=companies', 'q=nvidia&tags=type:listed_company', 'q=NVIDIA+Isaac+Sim']) {
    const calls = [];
    const dom = new JSDOM(buildApp()['index.html'], { url: `https://whyhumanoid.com/app/#search?${query}`, runScripts: 'outside-only', pretendToBeVisual: true });
    const w = dom.window;
    w.HTMLElement.prototype.scrollIntoView = () => {};
    w.scrollTo = () => {};
    w.fetch = async (url) => {
      const u = new URL(url, w.location.href); calls.push(u);
      let status = 200, body;
      if (u.pathname === '/v1/datasets') body = {datasets: []};
      else if (u.pathname === '/v1/billing/plan') { status = 503; body = {}; }
      else if (u.pathname === '/v1/me') { status = full ? 200 : 401; body = full ? {email:'fictional@example.com',access:{active:true}} : {}; }
      else if (u.pathname === '/v1/search') {
      const primary = !query.includes('category=stocks') && !query.includes('Isaac') && !query.includes('page=2');
      body = {scope:full?'full':'preview',total:405,page:Number(u.searchParams.get('page')),pages:21,page_size:20,active:[],category:u.searchParams.get('category'),facets:[],categories:[],results:[...(primary ? [{category:'companies',category_title:'Companies',id:'lst_nvidia',title:'NVIDIA',link:'/companies/nvidia/'}] : []),{category:'stocks',category_title:'Investment: listed companies',id:'fx',title:'NVIDIA (NVDA)',link:'stocks/fx'}]};
      }
      else throw new Error('Unexpected request: ' + url);
      return {status,json:async()=>body};
    };
    try {
      w.eval(readFileSync(new URL('app/premium.js', root), 'utf8'));
      for (let i=0; i<100 && !w.document.querySelector('#db-panel .gs-title'); i++) await new Promise(r=>setTimeout(r,5));
      const primary = w.document.querySelector('#db-panel .gs-title');
      const filtered = /category=stocks|page=2|Isaac/.test(query);
      assert.equal(primary?.getAttribute('href'), filtered ? '#stocks/fx' : 'https://whyhumanoid.com/companies/nvidia/', `${full}: ${query}`);
      assert.equal(w.document.querySelectorAll('#gs-head').length,1);
      assert.equal(w.document.querySelector('.gs-pager button')?.disabled, !query.includes('page=2'));
      assert(calls.some(u=>u.pathname==='/v1/search' && u.searchParams.get('q')===new URLSearchParams(query).get('q')));
      assert.equal(w.document.querySelectorAll('#db-panel .gs-res').length,1);
      assert.equal(w.document.querySelector('[aria-label="Company profiles"]'),null);
      if (!filtered) assert.equal(w.document.querySelector('#db-panel .gs-res .lbl').textContent,'Companies');
    } finally { w.close(); }
  }
});

test('anonymous customer labels route to cases without creating a company identity', () => {
  for (const [slug, target] of [
    ['not-disclosed-european-lighting-manufacturer', 'kairos-lighting-001'],
    ['not-disclosed-conveyor-automation-technologies-customer', 'otto1500-ca-001'],
  ]) {
    assert(!model.companies.some(c => c.slug === slug));
    const page = readFileSync(new URL('../companies/' + slug + '/index.html', import.meta.url), 'utf8');
    assert(page.includes('url=/deployments/' + target + '/'));
  }
});
