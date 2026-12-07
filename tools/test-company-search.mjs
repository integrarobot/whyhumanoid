import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { JSDOM } from 'jsdom';
import { companySearchProfiles, publicModel } from './build-pages.mjs';
import { buildApp } from './build-app.mjs';

const root = new URL('../', import.meta.url);
const context = {};
runInNewContext(readFileSync(new URL('assets/company-search.js', root), 'utf8'), context);
const { match } = context.WHCompanySearch;
const model = publicModel();
const profiles = companySearchProfiles(model);

test('all published company profiles are discoverable at their actual canonical route', () => {
  assert.equal(profiles.length, model.companies.length);
  assert.equal(new Set(profiles.map(p => p.path)).size, profiles.length);
  for (const p of profiles) {
    assert(existsSync(new URL(p.path.slice(1) + 'index.html', root)), p.path);
    assert(match(profiles, p.name).some(m => m.path === p.path), p.name);
    assert.deepEqual(Object.keys(p).sort(), ['id', 'name', 'names', 'path', 'tickers']);
  }
});

test('company identity ranks first by exact name or ticker, then name prefixes; product queries remain products', () => {
  for (const q of ['nvidia', 'NVIDIA', 'NVDA', '  nViDiA  ', 'nvid']) assert.equal(match(profiles, q)[0].path, '/companies/nvidia/', q);
  for (const [q, path] of [['Tesla', 'tesla'], ['Agility', 'agility-robotics'], ['Unitree', 'unitree'], ['ABB', 'abb']]) assert.equal(match(profiles, q)[0].path, `/companies/${path}/`);
  for (const q of ['', 'n', 'NVIDIA Isaac Sim', 'Jetson Orin', 'logistics Germany', 'zzzzabsent']) assert.equal(match(profiles, q).length, 0, q);
  const synthetic = [{name:'Café Robotics',names:['CafeBot'],path:'/companies/cafe/'},{name:'CafeBot Systems',path:'/companies/cafebot/'}];
  assert.equal(match(synthetic, 'cafebot')[0].path, '/companies/cafe/');
  assert.equal(match(synthetic, 'cafe robotics')[0].path, '/companies/cafe/');
});

test('the app loads the matcher before search and embeds exactly the published public identities', () => {
  const html = buildApp()['index.html'];
  const doc = new JSDOM(html).window.document;
  const data = JSON.parse(doc.querySelector('#wh-pages').textContent);
  assert.deepEqual(data.company_profiles, profiles);
  const scripts = [...doc.querySelectorAll('script[src]')].map(s => s.src);
  assert(scripts.findIndex(s => s.includes('/assets/company-search.js?v=')) < scripts.findIndex(s => s.includes('premium.js?v=')));
});

test('real app rendering leads with the main profile for visitors and subscribers; record filters and pagination remain intact', async () => {
  for (const full of [false, true]) for (const query of ['q=nvidia', 'q=NVDA', 'q=nvidia&page=2', 'q=nvidia&category=stocks', 'q=nvidia&tags=type:listed_company', 'q=NVIDIA+Isaac+Sim']) {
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
      else if (u.pathname === '/v1/search') body = {scope:full?'full':'preview',total:405,page:Number(u.searchParams.get('page')),pages:21,page_size:20,active:[],category:u.searchParams.get('category'),facets:[],categories:[],results:[{category:'stocks',category_title:'Investment: listed companies',id:'fx',title:'NVIDIA (NVDA)',link:'stocks/fx'}]};
      else throw new Error('Unexpected request: ' + url);
      return {status,json:async()=>body};
    };
    try {
      w.eval(readFileSync(new URL('assets/company-search.js', root), 'utf8'));
      w.eval(readFileSync(new URL('app/premium.js', root), 'utf8'));
      for (let i=0; i<100 && !w.document.querySelector('#db-panel .gs-title'); i++) await new Promise(r=>setTimeout(r,5));
      const primary = w.document.querySelector('#db-panel .gs-title');
      const filtered = /category=|tags=|Isaac/.test(query);
      assert.equal(primary?.getAttribute('href'), filtered ? '#stocks/fx' : '/companies/nvidia/', `${full}: ${query}`);
      assert.equal(w.document.querySelectorAll('#gs-head').length,1);
      assert.equal(w.document.querySelector('.gs-pager button')?.disabled, !query.includes('page=2'));
      assert(calls.some(u=>u.pathname==='/v1/search' && u.searchParams.get('q')===new URLSearchParams(query).get('q')));
      if (!filtered) assert.match(w.document.querySelector('#db-panel').textContent,/405 catalogue results/);
    } finally { w.close(); }
  }
});
