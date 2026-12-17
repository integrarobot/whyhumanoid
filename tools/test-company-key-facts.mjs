import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';
import { publicModel, companyFacts, keyFacts } from './build-pages.mjs';

const root = new URL('../', import.meta.url), model = publicModel();
const page = c => new JSDOM(readFileSync(new URL(c.path.slice(1) + 'index.html', root), 'utf8'));

test('NVIDIA summary reuses listing and sourced robotics research, keeping one chart in the header', () => {
  const dom = page(model.companies.find(c => c.path === '/companies/nvidia/'));
  try {
    const doc = dom.window.document, facts = doc.querySelector('.co-facts');
    for (const value of ['United States', 'NVDA · Nasdaq', 'Computing / software / simulation', 'Computing, simulation and robot-learning platforms', 'Jetson', 'Isaac, GR00T and Cosmos']) assert(facts.textContent.includes(value), value);
    assert(facts.querySelector('a[href="https://investor.nvidia.com/"]'));
    assert(facts.querySelector('a[href="#nv-source-robotics"]'));
    assert(facts.querySelector('a[href="#nv-sources"]'));
    assert.equal(doc.querySelectorAll('[data-tv-widget="advanced-chart"]').length, 1);
    assert(doc.querySelector('.co-head.with-chart #quote'));
  } finally { dom.window.close(); }
});

test('every canonical company has a meaningful summary; links and data resolve without empty sections or lists', () => {
  for (const c of model.companies) {
    const dom = page(c);
    try {
      const doc = dom.window.document, section = doc.querySelector('.co-facts section');
      assert(section, c.path);
      if (c.path !== '/companies/kepler/') assert.equal(doc.querySelector('#assembly-demonstration'), null, c.path);
      assert(section.querySelector('dt, a[href]'), c.path);
      for (const dl of section.querySelectorAll('dl')) assert(dl.querySelector('dt') && dl.querySelector('dd')?.textContent.trim(), c.path);
      for (const dd of section.querySelectorAll('dd')) assert(dd.textContent.trim(), c.path);
      for (const a of section.querySelectorAll('a[href^="#"]')) assert(doc.getElementById(a.hash.slice(1)), c.path + a.hash);
      for (const url of new Set(c.companyUrls ?? [])) assert([...doc.querySelectorAll('.co-facts a, #company-sources a')].some(a => a.getAttribute('href') === url), c.path + url);
      if (c.listings?.some(l => l.ticker)) assert(section.textContent.includes('Stock listing'), c.path);
      if (c.components?.length) assert(section.textContent.includes('Component catalogue'), c.path);
    } finally { dom.window.close(); }
  }
});

test('missing information stays missing and provider limitations are not promoted to established facts', () => {
  const base = { path: '/companies/fictional/', robotList: [], listings: [] };
  assert.deepEqual(companyFacts(base), []);
  assert.equal(keyFacts([], []), '');
  assert(!keyFacts([], ['<a href="https://example.com/">Website</a>']).includes('<dl'));
  const provider = {...base, integrator: {fields: { roles: 'Unconfirmed', evidenced_location: 'Not established', service_coverage: 'Global coverage not established' }, unknown: ['roles', 'service_coverage']}};
  assert.deepEqual(companyFacts(provider), []);
  const actual = model.companies.find(c => c.integrator?.display_name === '1xDynamics');
  assert(actual);
  const values = companyFacts(actual);
  assert(values.some(([k,v]) => k === 'Stated service coverage' && v.includes('broader site coverage not established')));
  assert(values.some(([k,v]) => k === 'Provider roles as stated' && v.includes('support in development')));
});

test('reviewed engineering company identity has its own sourced profile without invented products or deployments', () => {
  const c = model.companies.find(c => c.id === 'org_hardin_robotics_partners');
  assert(c);
  assert.equal(c.path, '/companies/hardin-robotics-partners/');
  assert.equal(c.robotList.length, 0);
  assert.equal(c.components?.length ?? 0, 0);
  assert.equal(c.as_organisation?.records ?? 0, 0);
  assert.equal(c.as_maker?.records ?? 0, 0);
  const dom = page(c);
  try {
    const doc = dom.window.document, text = doc.body.textContent;
    assert(text.includes('engineering and manufacturing partner network'));
    assert(doc.querySelector('a[href="https://hardinrobotics.com/"]'));
    assert(text.includes('2026-12-10'));
    assert(!text.includes('No complete robot, component SKU'));
    assert(!/javier@|identity_scope|source_rows/.test(text));
  } finally { dom.window.close(); }
});

test('Kepler assembly evidence stays separate from the SAIC-GM deployment', () => {
  const dom = page(model.companies.find(c => c.path === '/companies/kepler/'));
  try {
    const doc = dom.window.document;
    const demo = doc.querySelector('#assembly-demonstration');
    assert.match(demo.textContent, /Kepler reports integrating GPT-6\.3 Astra/);
    assert.match(demo.textContent, /did not identify the exact robot version/);
    assert.match(demo.textContent, /No customer site was identified/);
    assert(demo.querySelector('a[href*="7539259030532370432"]'));
    assert.doesNotMatch(demo.textContent, /SAIC-GM/);
    const family = readFileSync(new URL('humanoids/kepler-forerunner-k2-215/index.html', root), 'utf8');
    assert.match(family, /Kepler reports integrating GPT-6\.3 Astra[^<]*did not identify the exact robot version/);
    assert.doesNotMatch(doc.querySelector('#deployment-records').textContent, /Astra/);
  } finally { dom.window.close(); }
});
