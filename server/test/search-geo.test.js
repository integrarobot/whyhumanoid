// Geographic search (1 Dec 2026): regions in English and Spanish over recorded geography only (company country,
// deployment country, provider service coverage, report geography), UN M49 regions and the 27-member EU kept apart.
// Synthetic names only (example.com, fx_ values, invented companies); Reports come from the real public atlas.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { DATASETS_BY_ID } from '../src/datasets.js';
import { upsertStripeEntitlement } from '../src/entitlements.js';
import { parseQuery } from '../src/search/index.js';
import { COUNTRY_GEO, GEO_ALIASES, TERRITORY_GEO, countriesIn, integratorInRegion, reportRegions } from '../src/search/geo.js';
import { COUNTRY_KEYS, COUNTRY_SLUGS } from '../src/search/vocabulary.js';
import { TERRITORIES, NO_TERRITORY } from '../src/integrators/catalogue.js';
import atlas from '../../data/reports/atlas.json' with { type: 'json' };
import { fixtureWorkbook, setup, signIn, T0 } from './helpers.js';

// Humanoids: Country as recorded, with Europe words planted in prose and URLs of non-European rows.
const HQ = { 1: 'Germany', 2: 'United Kingdom', 3: 'Norway', 4: 'Switzerland', 5: 'Spain', 6: 'USA', 7: 'China', 8: 'USA / UK', 9: 'Not disclosed', 10: 'Japan', 11: 'Australia', 12: 'Brazil' };
const PROSE = { 6: 'European customers in Germany and France; sold across Europe', 7: 'Sold in Europe through partners' };
function workbook() {
  const values = fixtureWorkbook({ rowsPerTab: 12 });
  const h = DATASETS_BY_ID.get('humanoids');
  values[h.tab] = [h.headers, ...Object.keys(HQ).map((i) => h.headers.map((f) => (f === 'Lab' ? `Geo Labs ${i}` : f === 'Robot' ? `Geo Robot ${i}` : f === 'Country' ? HQ[i] : f === 'Web' ? `https://example.com/europes-first-${i}` : f === 'Buyer checks' ? (PROSE[i] ?? `fx checks ${i}`) : `fx ${f} ${i}`)))];
  const d = DATASETS_BY_ID.get('deployments');
  const DEP = (i) => ({
    record_id: `fx_geo_${i}`, organization_name: `Geocorp ${i}`, organization_role: 'customer_operator', manufacturer: 'Example Labs', robot_model: 'Strider',
    // 1: US company, site in Spain. 2: German company, site in the US. 3: US company, US site, Europe only in prose and source title.
    organization_country: { 1: 'USA', 2: 'Germany', 3: 'USA' }[i], country: { 1: 'Spain', 2: 'United States', 3: 'United States' }[i],
    sector: 'ecommerce_logistics', task_category: 'material_handling', operational_status: 'pilot', site_name: `Site ${i}`,
    task_description: i === 3 ? 'Europe expansion planned for the European market' : 'Move totes', source_title: i === 3 ? 'Europe launch news' : 'Pilot news', evidence_level: 'E2',
  });
  values[d.tab] = [d.headers, ...[1, 2, 3].map((i) => d.headers.map((f) => DEP(i)[f] ?? `fx_${f}_${i}`))];
  return values;
}
// Set comparisons must include every page: the real Reports atlas can exceed the 20-result page size.
// Ranking may legitimately differ between query spellings; geographic membership must not.
async function allSearch(ctx, qs, options = {}) {
  const params = new URLSearchParams(qs);
  params.set('page', '1');
  const response = await ctx.call('GET', `/v1/search?${params}`, options);
  assert.equal(response.status, 200);
  const first = await response.json();
  const results = [...first.results];
  for (let page = 2; page <= first.pages; page += 1) {
    params.set('page', String(page));
    const response = await ctx.call('GET', `/v1/search?${params}`, options);
    assert.equal(response.status, 200);
    const next = await response.json();
    assert.equal(next.page, page);
    assert.equal(next.total, first.total);
    results.push(...next.results);
  }
  assert.equal(results.length, first.total);
  assert.equal(new Set(results.map(r => `${r.category}:${r.id}`)).size, first.total);
  return { ...first, results };
}
async function subscriber(ctx) {
  const { session, accountId } = await signIn(ctx);
  await upsertStripeEntitlement(ctx.db, { accountId, subscriptionId: 'sub_geo', status: 'active', currentPeriodEnd: T0 + 365 * 86400, cancelAtPeriodEnd: false, eventCreated: T0, now: T0 });
  return session;
}
const ids = (body, cat) => body.results.filter((r) => !cat || r.category === cat).map((r) => `${r.category}:${r.title}`).sort();
const robots = (body) => body.results.filter((r) => r.category === 'humanoids').map((r) => r.title.replace(/ by .*/, '')).sort();

test('the convention covers every vocabulary country and service territory; aliases parse in both languages', () => {
  for (const slug of COUNTRY_SLUGS) assert.ok(COUNTRY_GEO[slug], `country ${slug} has an explicit region`);
  for (const t of [...TERRITORIES, NO_TERRITORY]) assert.ok(TERRITORY_GEO[t.id], `territory ${t.id} has an explicit region (or none)`);
  const geo = (q) => parseQuery(q).filter((t) => t.geo).map((t) => t.geo);
  for (const q of ['europe', 'Europa', 'European', 'europeo', 'europea', 'europeos', 'europeas']) assert.deepEqual(geo(q), ['europe'], q);
  for (const q of ['EU', 'UE', 'European Union', 'Unión Europea', 'EU27']) assert.deepEqual(geo(q), ['eu'], q);
  for (const q of ['North America', 'Norteamérica', 'América del Norte']) assert.deepEqual(geo(q), ['north_america'], q);
  for (const q of ['South America', 'Sudamérica', 'América del Sur']) assert.deepEqual(geo(q), ['south_america'], q);
  for (const [q, r] of [['Asia', 'asia'], ['asiáticos', 'asia'], ['África', 'africa'], ['Africa', 'africa'], ['Oceanía', 'oceania'], ['Americas', 'americas'], ['América', 'americas']]) assert.deepEqual(geo(q), [r], q);
  assert.deepEqual(parseQuery('humanoides europeos').map((t) => t.geo ?? t.word), ['europe', 'humanoides']);
  assert.ok(!parseQuery('germany')[0].geo && !parseQuery('alemania')[0].geo, 'country searches keep their text behaviour');
  // Europe and the EU: the UK, Norway, Switzerland and Russia are European and not EU members; Türkiye and Israel are Asia.
  for (const c of ['united_kingdom', 'norway', 'switzerland', 'russia']) { assert.ok(countriesIn('europe').includes(c)); assert.ok(!countriesIn('eu').includes(c)); }
  for (const c of ['turkiye', 'israel']) { assert.ok(countriesIn('asia').includes(c)); assert.ok(!countriesIn('europe').includes(c)); }
  assert.ok(!TERRITORY_GEO.europe.includes('eu'), 'coverage stated as Europe is not the EU');
  assert.ok(GEO_ALIASES.size > 30);
});

test('Europe in every alias finds the same recorded identities; prose, URLs and customers never make a row European', async () => {
  const ctx = await setup({ workbook: workbook() });
  const get = (q, token) => allSearch(ctx, `q=${encodeURIComponent(q)}`, { token });
  const base = await get('europe');
  for (const q of ['Europa', 'European', 'europeo', 'europea', 'europeos', 'europeas']) assert.deepEqual(ids(await get(q)), ids(base), q);
  // Germany, UK, Norway, Switzerland, Spain and the USA / UK row; not the US or Chinese rows whose prose says Europe.
  assert.deepEqual(robots(base), ['Geo Robot 1', 'Geo Robot 2', 'Geo Robot 3', 'Geo Robot 4', 'Geo Robot 5', 'Geo Robot 8']);
  // Deployments: the Spanish site (deployment country) and the German company (company country), never the US case whose
  // task description and source title mention Europe.
  assert.deepEqual(base.results.filter((r) => r.category === 'deployments').map((r) => r.title.split(' · ')[0]).sort(), ['Geocorp 1', 'Geocorp 2']);
  // Integrators: the odd fixture rows state coverage "Spain; Portugal"; their location never counts.
  assert.deepEqual(base.results.filter((r) => r.category === 'integrators').length, 6);
  // Each result says which recorded field matched, kept apart.
  const g1 = base.results.find((r) => r.title.startsWith('Geo Robot 1 '));
  assert.deepEqual(g1.geography, [{ basis: 'Company country', value: 'Germany', region: 'Europe' }]);
  assert.equal(g1.snippet.label, 'Company country');
  const dep1 = base.results.find((r) => r.title.startsWith('Geocorp 1'));
  assert.deepEqual(dep1.geography.map((x) => `${x.basis}: ${x.value}`), ['Deployment country: Spain']);
  const dep2 = base.results.find((r) => r.title.startsWith('Geocorp 2'));
  assert.deepEqual(dep2.geography.map((x) => `${x.basis}: ${x.value}`), ['Company country: Germany']);
  assert.ok(base.results.filter((r) => r.category === 'integrators').every((r) => r.geography.every((x) => x.basis.startsWith('Service coverage'))));
  assert.ok(base.regions?.[0]?.label === 'Europe');
  // Counts: every category count adds up to the total; facets come from the matched set.
  assert.equal(base.categories.reduce((n, c) => n + c.count, 0), base.total);
});

test('the European Union is not geographic Europe; other regions and multiword aliases', async () => {
  const ctx = await setup({ workbook: workbook() });
  const get = q => allSearch(ctx, `q=${encodeURIComponent(q)}`);
  const eu = await get('European Union');
  assert.deepEqual(robots(eu), ['Geo Robot 1', 'Geo Robot 5'], 'the UK, Norway, Switzerland and USA / UK are out of the EU');
  for (const q of ['UE', 'Unión Europea', 'EU']) assert.deepEqual(ids(await get(q)), ids(eu), q);
  assert.deepEqual(robots(await get('Asia')), ['Geo Robot 10', 'Geo Robot 7']);
  assert.deepEqual(robots(await get('Oceanía')), ['Geo Robot 11']);
  for (const q of ['South America', 'Sudamérica', 'América del Sur']) assert.deepEqual(robots(await get(q)), ['Geo Robot 12'], q);
  for (const q of ['North America', 'Norteamérica', 'América del Norte']) assert.deepEqual(robots(await get(q)), ['Geo Robot 6', 'Geo Robot 8'], q);
  assert.deepEqual(robots(await get('Americas')), ['Geo Robot 12', 'Geo Robot 6', 'Geo Robot 8']);
  assert.deepEqual(robots(await get('África')), []);
  // Unknown countries match no region.
  for (const q of ['europe', 'asia', 'americas', 'oceania']) assert.ok(!robots(await get(q)).includes('Geo Robot 9'), q);
});

test('compound searches are AND; country searches still work in both languages; filters and pages hold', async () => {
  const ctx = await setup({ workbook: workbook() });
  const get = async (qs) => (await ctx.call('GET', `/v1/search?${qs}`)).json();
  const getAll = qs => allSearch(ctx, qs);
  const europe = new Set(ids(await getAll('q=europe')));
  const hum = await getAll(`q=${encodeURIComponent('humanoides europeos')}`);
  assert.ok(hum.total > 0 && ids(hum).every((x) => europe.has(x)), 'humanoides europeos is a subset of Europe');
  assert.ok(robots(hum).length === 6);
  const log = await getAll('q=logistics+Europe');
  assert.deepEqual(log.results.map((r) => r.title.split(' · ')[0]).filter((t) => t.startsWith('Geocorp')).sort(), ['Geocorp 1', 'Geocorp 2']);
  assert.ok(ids(log).every((x) => europe.has(x)));
  // Old country searches: English and Spanish names find the same rows as before (text and tags).
  assert.deepEqual(ids(await getAll('q=germany')), ids(await getAll('q=alemania')));
  assert.ok(robots(await get('q=germany')).includes('Geo Robot 1'));
  assert.ok(robots(await get('q=espa%C3%B1a')).includes('Geo Robot 5'));
  // Category and tag filters combine with the region.
  const cat = await get('q=europa&category=humanoids');
  assert.deepEqual(robots(cat), ['Geo Robot 1', 'Geo Robot 2', 'Geo Robot 3', 'Geo Robot 4', 'Geo Robot 5', 'Geo Robot 8']);
  assert.ok(cat.results.every((r) => r.category === 'humanoids'));
  const tagged = await get('q=europe&tags=hq:germany');
  assert.ok(tagged.results.length && tagged.results.every((r) => r.tags.some((t) => t.id === 'hq:germany')));
  const p1 = await get('q=europe&page=1');
  assert.equal(p1.results.length, Math.min(20, p1.total));
  if (p1.pages > 1) assert.equal((await get('q=europe&page=2')).page, 2);
});

test('public and subscriber scopes stay apart: no paid value in a geographic result; MCP returns the same', async () => {
  const ctx = await setup({ workbook: workbook() });
  const pub = await allSearch(ctx, 'q=europe');
  assert.equal(pub.scope, 'preview');
  // Paid values never appear: the task description and sites as text, the evidence level as a whole value or field
  // (a substring test for "E2" would also match random generated identifiers).
  assert.doesNotMatch(JSON.stringify(pub), /Europe expansion planned|Site 1|Site 2/);
  assert.doesNotMatch(JSON.stringify(pub), /"E2"|"evidence_level"/);
  const session = await subscriber(ctx);
  const full = await allSearch(ctx, 'q=europe', { token: session });
  assert.equal(full.scope, 'full');
  assert.deepEqual(ids(full, 'humanoids'), ids(pub, 'humanoids'));
  assert.ok(!full.results.some((r) => r.title.startsWith('Geocorp 3')), 'the subscriber scope does not read prose either');
  const fetchImpl = async (url, init = {}) => ctx.call(init.method ?? 'GET', new URL(url).pathname, { body: init.body, headers: Object.fromEntries(new Headers(init.headers).entries()) });
  const client = new Client({ name: 'geo-test', version: '1.0.0' });
  await client.connect(new StreamableHTTPClientTransport(new URL('https://api.test/mcp'), { fetch: fetchImpl }));
  try {
    const first = JSON.parse((await client.callTool({ name: 'search_catalogue', arguments: { query: 'Europa', page: 1 } })).content[0].text);
    const results = [...first.results];
    assert.ok(first.pages <= 50, 'fixture stays within the MCP pagination bound');
    for (let page = 2; page <= first.pages; page += 1) {
      const next = JSON.parse((await client.callTool({ name: 'search_catalogue', arguments: { query: 'Europa', page } })).content[0].text);
      assert.equal(next.page, page);
      assert.equal(next.total, first.total);
      results.push(...next.results);
    }
    assert.equal(first.total, pub.total);
    assert.equal(results.length, first.total);
    assert.deepEqual(ids({ results }), ids(pub));
  } finally { await client.close(); }
});

test('Reports: a finding matches by its geography field; Global matches no region', async () => {
  const ctx = await setup({ workbook: workbook() });
  const get = async (q) => (await ctx.call('GET', `/v1/search?q=${encodeURIComponent(q)}&category=reports`)).json();
  const verified = atlas.findings.filter((f) => f.check?.status === 'verified');
  const expect = (region) => verified.filter((f) => reportRegions(f.geography, COUNTRY_KEYS).includes(region)).length;
  const eu = await get('Europe');
  assert.equal(eu.total, expect('europe'));
  assert.ok(eu.results.every((r) => r.geography?.[0]?.basis === 'Report geography' && !/^Global$/.test(r.geography[0].value)));
  assert.equal((await get('Asia')).total, expect('asia'));
  assert.ok(expect('asia') > 0 && expect('north_america') > 0);
  assert.deepEqual(reportRegions('Global', COUNTRY_KEYS), []);
  assert.deepEqual(reportRegions('China vs United States', COUNTRY_KEYS).sort(), ['americas', 'asia', 'north_america', 'northern_america']);
});

test('recorded Americas and EU abbreviations match; Mexico belongs to North America, not Northern America', () => {
  for (const value of ['Americas', 'América']) assert.deepEqual(reportRegions(value, COUNTRY_KEYS), ['americas'], value);
  for (const value of ['EU', 'UE']) assert.deepEqual(reportRegions(value, COUNTRY_KEYS), ['eu'], value);
  assert.deepEqual(parseQuery('Northern America').map(t => t.geo), ['northern_america']);
  assert.ok(integratorInRegion({ service_coverage: 'Mexico' }, 'north_america'));
  assert.ok(integratorInRegion({ service_coverage: 'Mexico' }, 'latin_america'));
  assert.ok(!integratorInRegion({ service_coverage: 'Mexico' }, 'northern_america'));
});
