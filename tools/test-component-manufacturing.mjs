// Components manufacturing evidence: validation and static rendering, with synthetic in-memory fixtures only.
// Run: node --no-warnings --test tools/test-component-manufacturing.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  manufacturingProblems, manufacturingModel, renderManufacturingSection, renderProductManufacturing,
  renderSameMakerLinks, sameMakerGroups, safeHttps, isKnownName, KEYS,
} from './component-manufacturing.mjs';

const TODAY = '2026-12-18';
const pathOf = (id) => `/components/${String(id).toLowerCase()}/`;
const products = [
  { component_id: 'CMP-T001', name: 'Test Motor A' },
  { component_id: 'CMP-T002', name: 'Test Motor B' },
  { component_id: 'CMP-T003', name: 'Test Reducer' },
  { component_id: 'CMP-T004', name: 'Test Encoder' },
  { component_id: 'CMP-T005', name: 'Orphan Part' },
];
const src = (n = 1) => [{ url: `https://example.com/source-${n}`, label: `Example source ${n}` }];
const profile = (over = {}) => ({ maker: 'Example Motors', ids: ['CMP-T001'], scope: 'model', location: 'Plant in Example City', process: 'Winding and assembly', capacity: '', checks: 'Ask which plant ships this part number.', reviewed: TODAY, sources: src(), ...over });
const fixture = () => [
  profile(),
  profile({ ids: ['CMP-T002', 'CMP-T003'], scope: 'family', location: 'Example Country', process: 'Machining', capacity: 'Not stated by source', sources: src(2) }),
  profile({ maker: 'Other Encoders', ids: ['CMP-T004'], scope: 'company', location: 'Example Country', process: '', capacity: '', checks: 'Confirm the production site.', sources: src(3) }),
];
const problems = (data) => manufacturingProblems(data, products, { today: TODAY });

test('a valid fixture passes', () => {
  assert.deepEqual(problems(fixture()), []);
  assert.deepEqual(KEYS, ['maker', 'ids', 'scope', 'location', 'process', 'capacity', 'checks', 'reviewed', 'sources']);
});

test('rejects non-arrays, unknown and missing fields', () => {
  assert.match(problems({})[0], /JSON array/);
  assert.ok(problems([{ ...profile(), extra: 1 }]).some((e) => /unknown field extra/.test(e)));
  const { checks, ...noChecks } = profile();
  assert.ok(problems([noChecks]).some((e) => /missing checks/.test(e)));
  assert.ok(problems([null]).some((e) => /must be an object/.test(e)));
});

test('ids must be exact public hardware products, mapped once', () => {
  assert.ok(problems([profile({ ids: ['CMP-X999'] })]).some((e) => /not a public hardware product/.test(e)));
  assert.ok(problems([profile({ ids: ['cmp-t001'] })]).some((e) => /not a public hardware product/.test(e)));
  assert.ok(problems([profile({ ids: [' CMP-T001'] })]).some((e) => /exact component id/.test(e)));
  assert.ok(problems([profile({ ids: [] })]).some((e) => /non-empty list/.test(e)));
  assert.ok(problems([profile({ scope: 'family', ids: ['CMP-T002', 'CMP-T002'] })]).some((e) => /duplicate id/.test(e)));
  assert.ok(problems([profile(), profile({ scope: 'company', ids: ['CMP-T001'] })]).some((e) => /already mapped by profile 1/.test(e)));
});

test('scope is closed and an exact model names one part', () => {
  assert.ok(problems([profile({ scope: 'factory' })]).some((e) => /scope must be/.test(e)));
  assert.ok(problems([profile({ ids: ['CMP-T001', 'CMP-T002'] })]).some((e) => /exactly one component id/.test(e)));
});

test('dates, maker and text fields', () => {
  for (const reviewed of ['2026-02-30', '18/12/2026', '2026-12-1', '', 20261218]) assert.ok(problems([profile({ reviewed })]).some((e) => /calendar date/.test(e)), String(reviewed));
  assert.ok(problems([profile({ reviewed: '2026-12-19' })]).some((e) => /in the future/.test(e)));
  assert.ok(problems([profile({ maker: '' })]).some((e) => /maker/.test(e)));
  assert.ok(problems([profile({ maker: 'Unknown' })]).some((e) => /not an unknown/.test(e)));
  assert.ok(problems([profile({ location: '', process: '', capacity: '' })]).some((e) => /must state something/.test(e)));
  assert.ok(problems([profile({ checks: ' ' })]).some((e) => /what to confirm/.test(e)));
  assert.ok(problems([profile({ capacity: 'x'.repeat(401) })]).some((e) => /longer than/.test(e)));
  assert.ok(problems([profile({ process: 3 })]).some((e) => /process must be a string/.test(e)));
  assert.ok(problems([profile({ checks: 'Write to sales@example.com' })]).some((e) => /contact data/.test(e)));
});

test('sources are safe public https', () => {
  const bad = ['http://example.com/a', 'https://user:pw@example.com/a', 'javascript:alert(1)', new URL('/spreadsheets/d/x', 'https://docs.google.com').href, 'https://example.com/a b', 'ftp://example.com', ''];
  for (const url of bad) {
    assert.equal(safeHttps(url), false, url);
    assert.ok(problems([profile({ sources: [{ url, label: 'S' }] })]).some((e) => /public https/.test(e)), url);
  }
  assert.equal(safeHttps('https://example.com/path?x=1'), true);
  assert.ok(problems([profile({ sources: [] })]).some((e) => /sources required/.test(e)));
  assert.ok(problems([profile({ sources: [{ url: 'https://example.com/a', label: '' }] })]).some((e) => /label required/.test(e)));
  assert.ok(problems([profile({ sources: [{ url: 'https://example.com/a', label: 'A', note: 'x' }] })]).some((e) => /unknown source field note/.test(e)));
  assert.ok(problems([profile({ sources: [...src(), ...src()] })]).some((e) => /duplicate source/.test(e)));
});

test('main section: compact, labelled scopes, no-JS groups, product links', () => {
  const m = manufacturingModel(fixture(), products);
  assert.equal(m.productCount, 4);
  assert.deepEqual(m.counts, { model: 1, family: 1, company: 1 });
  assert.deepEqual(m.makers, ['Example Motors', 'Other Encoders']);
  const html = renderManufacturingSection(m, { pathOf });
  assert.match(html, /<section class="atlas-sec cmf" id="manufacturing"/);
  assert.match(html, /3 profiles cover 4 products from 2 makers/);
  assert.equal((html.match(/<details class="cmf-maker"/g) ?? []).length, 2);
  assert.doesNotMatch(html, /<details[^>]* open/);
  assert.match(html, /<form class="cmf-filter" id="cmf-filter" hidden/);
  assert.match(html, /<script src="\/assets\/component-manufacturing\.js" defer><\/script>/);
  assert.doesNotMatch(html, /<script>(?!<)/);
  assert.doesNotMatch(html, /style="/);
  for (const label of ['Exact model', 'Family context', 'Company context']) assert.match(html, new RegExp(label));
  assert.match(html, /Check the plant for your order/);
  assert.match(html, /Location and scope/);
  assert.match(html, /href="\/components\/cmp-t002\/">Test Motor B<\/a>/);
  assert.match(html, /<time datetime="2026-12-18">/);
  assert.match(html, /rel="noopener noreferrer"/);
  assert.match(html, /<span class="na">Not stated<\/span>/);
  assert.doesNotMatch(html, /—/);
  // Filter values are the stated texts, deduplicated but never merged.
  assert.deepEqual(m.locations, ['Example Country', 'Plant in Example City']);
  assert.match(html, /name="term"/);
  assert.match(html, /data-term="Example Country Machining/);
});

test('everything from the data is escaped', () => {
  const evil = [profile({ maker: 'A <script>alert(1)</script> & "B"', location: '<img src=x onerror=1>', sources: [{ url: 'https://example.com/?q="><script>', label: '<b>x</b>' }] })];
  assert.deepEqual(problems(evil), []);
  const m = manufacturingModel(evil, products);
  const html = renderManufacturingSection(m, { pathOf }) + renderProductManufacturing(m, 'CMP-T001', { pathOf });
  assert.doesNotMatch(html, /<script>alert|<img src=x|<b>x<\/b>|"><script>/);
  assert.match(html, /A &lt;script&gt;alert\(1\)&lt;\/script&gt; &amp; &quot;B&quot;/);
});

test('product page: exact details, context labelled, nothing for unmapped ids', () => {
  const m = manufacturingModel(fixture(), products);
  const exact = renderProductManufacturing(m, 'CMP-T001', { pathOf });
  assert.match(exact, /id="sec-manufacturing"/);
  assert.match(exact, /addresses this exact part number/);
  assert.match(exact, /Plant in Example City/);
  const fam = renderProductManufacturing(m, 'CMP-T002', { pathOf });
  assert.match(fam, /Product family context for Example Motors\. It does not say where this part number is made/);
  assert.match(fam, /<details class="cmf-more"><summary>Same profile covers 1 other product/);
  assert.match(fam, /href="\/components\/cmp-t003\/"/);
  assert.match(renderProductManufacturing(m, 'CMP-T004', { pathOf }), /Company context for Other Encoders/);
  assert.equal(renderProductManufacturing(m, 'CMP-T005', { pathOf }), '');
  assert.equal(renderProductManufacturing(null, 'CMP-T001', { pathOf }), '');
});

test('absent data renders nothing', () => {
  assert.equal(renderManufacturingSection(null, { pathOf }), '');
  assert.equal(renderManufacturingSection(manufacturingModel([], products), { pathOf }), '');
});

test('same maker links: exact names, distinct roles, unknowns excluded', () => {
  const makers = {
    'CMP-T001': [{ name: 'Example Motors', role: 'Manufacturer' }, { name: 'Unknown', role: 'Distributor' }],
    'CMP-T002': [{ name: 'Example Motors', role: 'Manufacturer' }],
    'CMP-T003': [{ name: 'Example Motors', role: 'Design' }],
    'CMP-T004': [{ name: 'Example Motors GmbH', role: 'Manufacturer' }, { name: 'Unknown', role: 'Distributor' }],
    'CMP-T005': [{ name: 'Not disclosed', role: 'Manufacturer' }],
  };
  const g = sameMakerGroups(makers, products, 'CMP-T001');
  assert.equal(g.length, 1);
  assert.equal(g[0].name, 'Example Motors');
  assert.deepEqual(g[0].roles.map((r) => [r.role, r.same, r.products.map((p) => p.component_id)]), [['Manufacturer', true, ['CMP-T002']], ['Design', false, ['CMP-T003']]]);
  const html = renderSameMakerLinks(makers, products, 'CMP-T001', { pathOf, companyPath: (n) => (n === 'Example Motors' ? '/companies/example-motors/' : null) });
  assert.match(html, /id="sec-same-maker"/);
  assert.match(html, /<details class="cmf-more"><summary>Example Motors/);
  assert.match(html, /Same role: Manufacturer/);
  assert.match(html, /Different role: Design/);
  assert.doesNotMatch(html, /CMP-T004|cmp-t004|Unknown/);
  assert.match(html, /href="\/companies\/example-motors\/"/);
  assert.equal(renderSameMakerLinks(makers, products, 'CMP-T005', { pathOf }), '');
  assert.equal(renderSameMakerLinks(makers, products, 'CMP-T004', { pathOf }), '');
  assert.equal(isKnownName('Not stated'), false);
  assert.equal(isKnownName('Example Motors'), true);
});

test('qualification covers every class and only links suppliers with a reviewed ID', async () => {
  const {sourcingSection} = await import('./component-sourcing.mjs');
  const {COMPONENT_CLASSES} = await import('../server/src/components/catalogue.js');
  const company = {supplier_id:'csp_motor_co', name:'Motor & Co',component_ids:['CMP-DRV-999']};
  const r = {name:'<test>',component_id:'CMP-DRV-999',group:'Commercial'};
  for(const component_class of Object.keys(COMPONENT_CLASSES)) {
    const html = sourcingSection({...r,component_class},{suppliers:[company]});
    assert.match(html,/&lt;test&gt;/);
    assert.match(html,/suppliers\/#motor-co/);
  }
  const lab=sourcingSection({...r,component_id:'CMP-TAC-100',component_class:'tactile_sensor',group:'Research / open hardware'},{suppliers:[company]});
  assert.match(lab,/Reproduction checks/);
  assert.doesNotMatch(lab,/quote|suppliers\//);
});

test('rejects a mismatched manufacturer and invalid scope names', () => {
  const match = [{ ...products[0], manufacturer: 'Different manufacturer' }];
  assert.ok(manufacturingProblems([profile()], match, {today:TODAY}).some(x => x.includes('maker mismatch')));
  assert.ok(problems([profile({scope:'constructor'})]).some(x => x.includes('scope must be')));
});

test('each comparison requires all referenced products, a single reading and the correct units', async () => {
  const {jointComparisons} = await import('./component-sourcing.mjs');
  const {componentsCore} = await import('./export-components.mjs');
  const W=componentsCore();
  const specs=(v)=>['inner_diameter | '+v+' | mm','outer_diameter | 105 | mm','width | 20 | mm']
    .map(x=>x+' | standard | https://example.com/data | row 1 | 2026-12-01').join('\n');
  const a={component_id:'CMP-BRG-053',name:'Test A',technical_specifications:specs(47)};
  const b={component_id:'CMP-BRG-002',name:'Test B',technical_specifications:specs(51)};
  assert.equal(jointComparisons([a],W),'');
  assert.match(jointComparisons([a,b],W),/47 mm \/ 105 mm \/ 20 mm/);
  assert.equal(jointComparisons([a,{...b,technical_specifications:specs(51).replace('mm','cm')}],W),'');
  assert.equal(jointComparisons([a,{...b,technical_specifications:specs(51)+'\n'+specs(52)}],W),'');
});
