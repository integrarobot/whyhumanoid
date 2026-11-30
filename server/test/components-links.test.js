// Component classification and component-robot relations (30 Nov 2026, server/src/components/links.js). Synthetic rows
// only: none of these fixtures is a real workbook row, and none reaches a published file.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { T0, createTestDb, fixtureWorkbook, setup } from './helpers.js';
import { runImport } from '../src/import/run.js';
import { runScopedImport, validScopedDatasets } from '../src/import/scoped.js';
import { CLASSIFICATION_HEADERS, CLASSIFICATION_TAB, RELATION_HEADERS, RELATIONS_TAB, classificationProblems, linkProblems, relationProblems, relationSources } from '../src/components/links.js';
import { parseSpecs } from '../src/components/catalogue.js';
import { robotSlug } from '../src/relations/graph.js';
import { publicValues } from '../src/access/fields.js';

const catalogue = [
  { id: 1, Lab: 'Example Labs 1', Robot: 'Strider 5 (in development)' },
  { id: 2, Lab: 'Example Labs 2', Robot: 'Lifter' },
].map((r) => ({ ...r, lab: r.Lab, robot: r.Robot, slug: robotSlug(r.id, r.Lab, r.Robot) }));
const config = { aliases: { makers: {}, robots: {} }, catalogue };
const EMAG = 'https://www.emag.com/blog/en/humanoid-robots-why-actuators-are-the-mechanical-bottleneck/';

const cls = (over = {}) => ({ component_id: 'CMP-TST-001', product_type: 'integrated_actuator', transmission_mechanism: 'planetary_gear', output_motion: 'rotary', transmission_stages: 'unknown', source_url: 'https://maker.example.com/a', source_locator: 'Specifications table', checked_at: '2026-11-30', ...over });
const rel = (over = {}) => ({ relation_id: 'CRR-001', component_id: 'CMP-TST-001', robot_model_id: '1', robot_version: '', configuration_kind: 'research_custom', joint_or_subsystem: 'custom head / perception', evidence_status: 'documented_use', transmission_mechanism: '', source_url: 'https://lab.example.org/project/', source_locator: 'Real-World Evaluation, hardware', evidence_date: '', checked_at: '2026-11-30', limitations: 'A research team modification on one robot.', ...over });
const row = (headers, o) => headers.map((h) => o[h] ?? '');
const withLinks = (values, { classification = [cls()], relations = [rel()] } = {}) => ({
  ...values,
  ...(classification ? { [CLASSIFICATION_TAB]: [[...CLASSIFICATION_HEADERS], ...classification.map((o) => row(CLASSIFICATION_HEADERS, o))] } : {}),
  ...(relations ? { [RELATIONS_TAB]: [[...RELATION_HEADERS], ...relations.map((o) => row(RELATION_HEADERS, o))] } : {}),
});
const productsOf = (values) => new Map(values.Components.slice(1, 13).map((r) => [r[31], { component_id: r[31], name: r[1], group: r[2], main_source_url: r[29], sources: r[35] }]));
const robots = new Map(catalogue.map((c) => [String(c.id), c]));
const rowsOf = async (db, dataset, visibility = 'customer') => ((await db.prepare('SELECT row_id, data, preview_data FROM premium_rows WHERE dataset = ? AND visibility = ? ORDER BY position').bind(dataset, visibility).all()).results ?? []);

test('classification: the facets, ordered stages, unknown apart from not applicable, and the catalogue it points to', () => {
  const products = productsOf(fixtureWorkbook());
  assert.deepEqual(classificationProblems([cls(), cls({ component_id: 'CMP-TST-002', product_type: 'reducer', transmission_mechanism: 'cycloidal', transmission_stages: '["spur_gear","cycloidal"]' }), cls({ component_id: 'CMP-TST-003', product_type: 'reducer_component_set', transmission_mechanism: 'strain_wave', transmission_stages: '' })], products), []);
  const bad = (o, re) => assert.match(classificationProblems([cls(o)], products).join('\n'), re, JSON.stringify(o));
  bad({ product_type: 'constructor' }, /product_type "constructor"/);
  bad({ transmission_mechanism: 'toString' }, /transmission_mechanism "toString"/);
  bad({ transmission_mechanism: 'inverted_roller_screw' }, /not in the vocabulary/);
  bad({ output_motion: 'spiral' }, /output_motion/);
  bad({ transmission_mechanism: 'strain_wave', transmission_stages: '["spur_gear","cycloidal"]' }, /dominant mechanism strain_wave is not one of its stages/);
  bad({ transmission_stages: '["spur_gear","unknown"]' }, /not a mechanism/);
  bad({ transmission_stages: 'spur then cycloid' }, /neither unknown/);
  bad({ component_id: 'CMP-TST-999' }, /no such product/);
  bad({ product_type: 'screw', transmission_mechanism: 'planetary_gear' }, /a screw drive takes a screw mechanism/);
  assert.deepEqual(classificationProblems([cls({ product_type: 'screw', transmission_mechanism: 'inverted_planetary_roller_screw', output_motion: 'linear' })], products), []);
  bad({ source_url: 'http://maker.example.com/a' }, /source_url/);
  bad({ checked_at: '30/11/2026' }, /checked_at/);
  assert.match(classificationProblems([cls(), cls()], products).join('\n'), /one row per component/);
  assert.match(classificationProblems([cls({ component_id: 'CMP-SWT-001' })], new Map([['CMP-SWT-001', { group: 'Software (simulator)' }]])).join('\n'), /related software/);
});

test('relations: documented use needs a named part, robot and specific evidence; overviews and listings are refused', () => {
  const products = productsOf(fixtureWorkbook());
  assert.deepEqual(relationProblems([rel()], products, robots), []);
  const bad = (o, re) => assert.match(relationProblems([rel(o)], products, robots).join('\n'), re, JSON.stringify(o));
  // An Optimus or any robot implication from the EMAG classification article, or from the part's own listing, is refused.
  bad({ source_url: EMAG, source_locator: 'Actuator types' }, /technology overview, not evidence/);
  bad({ source_url: 'https://sensor-1.example.com/', source_locator: 'Product page' }, /own product or listing page/);
  bad({ component_id: '' }, /names a catalogue part/);
  bad({ component_id: 'CMP-TST-404' }, /no such product/);
  bad({ robot_model_id: '99' }, /no robot 99/);
  bad({ robot_model_id: 'G1' }, /catalogue id/);
  bad({ configuration_kind: '' }, /configuration kind/);
  bad({ relation_id: 'rel-1' }, /CRR-000/);
  bad({ evidence_date: 'March 2026' }, /evidence_date/);
  bad({ source_locator: '' }, /pair line by line/);
  // Other EMAG pages are not on the reviewed list.
  assert.doesNotMatch(relationProblems([rel({ source_url: 'https://www.emag.com/blog/en/another-article/' })], products, robots).join('\n'), /technology overview/);
  // Several sources on one edge, aligned line by line, blank lines included.
  assert.deepEqual(relationSources(rel({ source_url: 'https://a.example.org/\n\nhttps://b.example.org/', source_locator: 'Sec. 2\n\nFig. 3' })), [{ url: 'https://a.example.org/', locator: 'Sec. 2' }, { url: 'https://b.example.org/', locator: 'Fig. 3' }]);
  assert.deepEqual(relationProblems([rel({ source_url: 'https://a.example.org/\n\nhttps://b.example.org/', source_locator: 'Sec. 2\n\nFig. 3' })], products, robots), []);
  bad({ source_url: 'https://a.example.org/\n\nhttps://b.example.org/', source_locator: 'Sec. 2\nFig. 3' }, /pair line by line/);
  // The same edge twice is one relationship with both sources.
  assert.match(relationProblems([rel(), rel({ relation_id: 'CRR-002', source_url: 'https://other.example.org/' })], products, robots).join('\n'), /the same relationship as CRR-001/);
  // Mechanism only: a technology on a robot, never a commercial part; two technologies on one robot are two edges.
  const mech = (id, m) => rel({ relation_id: id, component_id: '', evidence_status: 'mechanism_only', transmission_mechanism: m, configuration_kind: '' });
  assert.deepEqual(relationProblems([mech('CRR-010', 'planetary_gear'), mech('CRR-011', 'cycloidal')], products, robots), []);
  assert.match(relationProblems([mech('CRR-010', 'planetary_gear'), mech('CRR-011', 'planetary_gear')], products, robots).join('\n'), /the same relationship/);
  assert.match(relationProblems([{ ...mech('CRR-010', 'planetary_gear'), component_id: 'CMP-TST-001' }], products, robots).join('\n'), /must not name a commercial part/);
  assert.match(relationProblems([mech('CRR-010', 'unknown')], products, robots).join('\n'), /names the technology/);
  // Unverified and internal rows are kept in the workbook only: their evidence is not checked further.
  assert.deepEqual(relationProblems([rel({ evidence_status: 'unverified', source_url: EMAG })], products, robots), []);
});

test('specification lines: seven fields stay valid; variant and qualifier are optional, repeated peak included', () => {
  const base = 'momentary_torque | 1029 | N·m | | https://maker.example.com/rv | p. 12 | 2026-11-30';
  assert.deepEqual(parseSpecs(base).problems, []);
  assert.deepEqual(parseSpecs(`${base} | base model | momentary`).specs[0], { metric: 'momentary_torque', value: '1029', unit: 'N·m', conditions: null, source_url: 'https://maker.example.com/rv', locator: 'p. 12', checked_at: '2026-11-30', variant: 'base model', qualifier: 'momentary' });
  assert.deepEqual(parseSpecs(`${base} | ratio 101 | `).specs[0].qualifier, null);
  assert.deepEqual(parseSpecs(`${base} |  | repeated_peak`).problems, []);
  assert.match(parseSpecs(`${base} | base model | burst`).problems.join(), /qualifier "burst"/);
  assert.match(parseSpecs(`${base} |  | `).problems.join(), /neither a variant nor a qualifier/);
  assert.match(parseSpecs(`${base} | x`).problems.join(), /8 fields, not 7 or 9/);
});

test('full import: optional tabs absent from the workbook keep what D1 holds; present, they are imported and checked', async () => {
  const db = createTestDb();
  const withTabs = withLinks(fixtureWorkbook(), { relations: [rel(), rel({ relation_id: 'CRR-002', robot_model_id: '2', evidence_status: 'unverified', limitations: 'internal lead, not public' })] });
  const first = await runImport(db, withTabs, T0, { relationsConfig: config });
  assert.equal(first.ok, true, first.error);
  assert.equal(first.counts['component-classification'], 1);
  assert.equal(first.counts['component-robot-relations'], 1);
  assert.equal(first.counts['component-robot-relations_internal'], 1);
  // A workbook without the optional tabs (an older export) imports, and keeps the classification and relations.
  const second = await runImport(db, fixtureWorkbook(), T0 + 60, { relationsConfig: config });
  assert.equal(second.ok, true, second.error);
  assert.equal((await rowsOf(db, 'component-classification')).length, 1);
  assert.equal((await rowsOf(db, 'component-robot-relations')).length, 1);
  // A dangling classification stops the import, like header drift.
  const dangling = await runImport(db, withLinks(fixtureWorkbook(), { classification: [cls({ component_id: 'CMP-TST-404' })] }), T0 + 120, { relationsConfig: config });
  assert.equal(dangling.ok, false);
  assert.match(dangling.error, /Components links: .*no such product/);
  // The search index never lists classification or relation rows.
  const docs = await db.prepare("SELECT COUNT(*) AS n FROM search_docs WHERE dataset IN ('component-classification', 'component-robot-relations')").first();
  assert.equal(docs.n, 0);
});

test('scoped: the link tabs import alone; an id-scoped Components import adds or replaces only the listed products', async () => {
  const db = createTestDb();
  // D1 holds a product the workbook no longer has (as PX-6AX today) and lacks products the workbook added (the batch).
  const workbook = fixtureWorkbook();
  const d1Only = workbook.Components[12];
  assert.equal(d1Only[31], 'CMP-TST-012');
  assert.equal((await runImport(db, workbook, T0, { relationsConfig: config })).ok, true);
  const current = fixtureWorkbook();
  current.Components.splice(12, 1); // CMP-TST-012 removed from the workbook
  const extra = [...current.Components[1]];
  extra[31] = 'CMP-TST-050'; extra[1] = 'Example batch product';
  const listed = [...current.Components[1]];
  listed[31] = 'CMP-TST-051'; listed[1] = 'Example screw family';
  current.Components.splice(12, 0, extra, listed);
  current.Components[2] = current.Components[2].map((v, i) => (i === 27 ? 'Edited advantages of product 2' : v));
  const before = await rowsOf(db, 'hardware');

  // A plain Components scope would remove the D1-only product and add the batch: the id-scoped one does neither.
  const plain = await runScopedImport(db, withLinks(current), T0 + 60, { datasets: ['hardware'], relationsConfig: config, dryRun: true });
  assert.equal(plain.changes.hardware.removed, 1);
  const dry = await runScopedImport(db, withLinks(current, { classification: [cls({ component_id: 'CMP-TST-051', product_type: 'screw', transmission_mechanism: 'inverted_planetary_roller_screw', output_motion: 'linear' })] }), T0 + 60, { datasets: ['hardware', 'component-classification', 'component-robot-relations'], componentIds: ['CMP-TST-051', 'CMP-TST-002'], relationsConfig: config, dryRun: true });
  assert.equal(dry.ok, true, dry.error);
  assert.deepEqual(dry.changes.hardware, { added: 1, changed: 1, removed: 0, unchanged: before.length - 1 });
  assert.deepEqual(dry.component_ids, ['CMP-TST-051', 'CMP-TST-002']);
  assert.deepEqual(await rowsOf(db, 'hardware'), before, 'a dry run writes nothing');

  const real = await runScopedImport(db, withLinks(current, { classification: [cls({ component_id: 'CMP-TST-051', product_type: 'screw', transmission_mechanism: 'inverted_planetary_roller_screw', output_motion: 'linear' })] }), T0 + 60, { datasets: ['hardware', 'component-classification', 'component-robot-relations'], componentIds: ['CMP-TST-051', 'CMP-TST-002'], relationsConfig: config });
  assert.equal(real.ok, true, real.error);
  const after = await rowsOf(db, 'hardware');
  const ids = after.map((r) => r.row_id);
  assert.ok(ids.includes('CMP-TST-012'), 'the D1-only product survives');
  assert.ok(!ids.includes('CMP-TST-050'), 'the unlisted batch product is not added');
  assert.ok(ids.includes('CMP-TST-051'), 'the listed new product arrives with its classification');
  assert.match(after.find((r) => r.row_id === 'CMP-TST-002').data, /Edited advantages of product 2/);
  for (const r of before.filter((x) => x.row_id !== 'CMP-TST-002')) assert.deepEqual(after.find((x) => x.row_id === r.row_id), r);
  assert.deepEqual((await rowsOf(db, 'component-classification')).map((r) => JSON.parse(r.preview_data)), [{ component_id: 'CMP-TST-051', product_type: 'screw', transmission_mechanism: 'inverted_planetary_roller_screw', output_motion: 'linear' }]);

  // An id not in the workbook, or a classification for a product neither D1 nor the import holds, changes nothing.
  assert.match((await runScopedImport(db, withLinks(current), T0 + 120, { datasets: ['hardware'], componentIds: ['CMP-TST-077'], relationsConfig: config })).error, /CMP-TST-077 not in the workbook/);
  assert.match((await runScopedImport(db, withLinks(current, { classification: [cls({ component_id: 'CMP-TST-050' })] }), T0 + 120, { datasets: ['component-classification'], relationsConfig: config })).error, /no such product/);
  assert.deepEqual(await rowsOf(db, 'hardware'), after);
  // Id lists only with the product table, never with the whole tab or alone.
  assert.equal(validScopedDatasets(['hardware', 'component-software'], ['CMP-TST-001']), false);
  assert.equal(validScopedDatasets(['component-classification'], ['CMP-TST-001']), false);
  assert.equal(validScopedDatasets(['hardware'], ['CMP-TST-001', 'CMP-TST-001']), false);
  assert.equal(validScopedDatasets(['hardware'], ['cmp-tst-001']), false);
});

test('scoped: other scoped imports leave classification and relations as they are; a Components import may not orphan them', async () => {
  const db = createTestDb();
  assert.equal((await runImport(db, withLinks(fixtureWorkbook()), T0, { relationsConfig: config })).ok, true);
  const links = async () => [await rowsOf(db, 'component-classification'), await rowsOf(db, 'component-robot-relations')];
  const before = await links();
  for (const datasets of [['stocks'], ['humanoids'], ['integrators'], ['deployments', 'entities', 'evidence-links']]) {
    const r = await runScopedImport(db, fixtureWorkbook(), T0 + 60, { datasets, relationsConfig: config });
    assert.equal(r.ok, true, `${datasets}: ${r.error}`);
    assert.deepEqual(await links(), before, `${datasets} keeps the link rows`);
  }
  // A Components import (whole tab) that drops a classified product stops before writing.
  const dropped = fixtureWorkbook();
  dropped.Components.splice(1, 1);
  const r = await runScopedImport(db, dropped, T0 + 120, { datasets: ['hardware', 'component-software'], relationsConfig: config });
  assert.equal(r.ok, false);
  assert.match(r.error, /Components links: .*CMP-TST-001.*no such product/);
  assert.deepEqual(await links(), before);
});

test('API and MCP: the same documented relations for everyone; the classification at its public fields until the subscription', async () => {
  const ctx = await setup({ workbook: withLinks(fixtureWorkbook(), { classification: [cls({ transmission_stages: '["planetary_gear"]' })], relations: [rel(), rel({ relation_id: 'CRR-002', robot_model_id: '2', evidence_status: 'internal', limitations: 'internal note' })] }) });
  // setup imports without a relations config; import again with it, as the workflow does.
  assert.equal((await runImport(ctx.db, withLinks(fixtureWorkbook(), { classification: [cls({ transmission_stages: '["planetary_gear"]' })], relations: [rel(), rel({ relation_id: 'CRR-002', robot_model_id: '2', evidence_status: 'internal', limitations: 'internal note' })] }), T0, { relationsConfig: config })).ok, true);
  const preview = await (await ctx.call('GET', '/v1/relations/preview')).json();
  assert.equal(preview.component_robot.relations.length, 1);
  const r = preview.component_robot.relations[0];
  assert.deepEqual([r.relation_id, r.component_id, r.robot_model_id, r.evidence_status, r.robot_version, r.configuration_kind], ['CRR-001', 'CMP-TST-001', '1', 'documented_use', null, 'research_custom']);
  assert.deepEqual(r.sources, [{ url: 'https://lab.example.org/project/', locator: 'Real-World Evaluation, hardware' }]);
  assert.equal(r.robot_name, 'Example Labs 1 Strider 5 (in development)');
  assert.doesNotMatch(JSON.stringify(preview), /internal note|CRR-002/);
  // Classification: public facets for everyone, stages and source only with the subscription (401 without a credential).
  const pub = await (await ctx.call('GET', '/v1/datasets/component-classification/preview')).json();
  assert.deepEqual(pub.rows.map((x) => Object.keys(x).filter((k) => !k.startsWith('_') && k !== 'id').sort()), [['component_id', 'output_motion', 'product_type', 'transmission_mechanism']]);
  assert.doesNotMatch(JSON.stringify(pub), /planetary_gear"\]|maker\.example\.com|Specifications table/);
  assert.equal((await ctx.call('GET', '/v1/datasets/component-classification')).status, 401);
  // MCP get_relations, anonymous: the same relation, same ids and evidence.
  const fetchImpl = async (url, init = {}) => ctx.call(init.method ?? 'GET', new URL(url).pathname, { body: init.body, headers: Object.fromEntries(new Headers(init.headers).entries()) });
  const client = new Client({ name: 'test-agent', version: '1.0.0' });
  await client.connect(new StreamableHTTPClientTransport(new URL('https://api.test/mcp'), { fetch: fetchImpl }));
  const mcp = JSON.parse((await client.callTool({ name: 'get_relations', arguments: {} })).content[0].text);
  assert.deepEqual(mcp.component_robot.relations, preview.component_robot.relations);
});

test('hardware rows carry the three public facets in the API preview and MCP get_rows alike, nothing else of the classification', async () => {
  const values = withLinks(fixtureWorkbook(), { classification: [cls({ transmission_stages: '["planetary_gear"]', checked_at: '2026-11-29' })], relations: [] });
  const ctx = await setup({ workbook: values });
  const preview = await (await ctx.call('GET', '/v1/datasets/hardware/preview')).json();
  const row = preview.rows.find((r) => r.component_id === 'CMP-TST-001');
  assert.deepEqual([row.product_type, row.transmission_mechanism, row.output_motion], ['integrated_actuator', 'planetary_gear', 'rotary']);
  for (const k of ['transmission_stages', 'source_url', 'source_locator']) assert.ok(!(k in row), `${k} is not on a hardware row`);
  assert.notEqual(row.checked_at, '2026-11-29', 'the classification check date never replaces the product row\'s own');
  const other = preview.rows.find((r) => r.component_id === 'CMP-TST-002');
  assert.ok(!('product_type' in other), 'an unclassified product gets no facet');
  // The paged public rows and MCP get_rows hold the same row.
  const paged = await (await ctx.call('GET', '/v1/datasets/hardware?limit=50')).status;
  assert.equal(paged, 401, 'Components rows in full stay behind the subscription');
  const fetchImpl = async (url, init = {}) => ctx.call(init.method ?? 'GET', new URL(url).pathname, { body: init.body, headers: Object.fromEntries(new Headers(init.headers).entries()) });
  const client = new Client({ name: 'test-agent', version: '1.0.0' });
  await client.connect(new StreamableHTTPClientTransport(new URL('https://api.test/mcp'), { fetch: fetchImpl }));
  const mcp = JSON.parse((await client.callTool({ name: 'get_rows', arguments: { table: 'hardware', limit: 50 } })).content[0].text);
  const mrow = mcp.rows.find((r) => r.component_id === 'CMP-TST-001');
  assert.deepEqual(mrow, row);
  assert.doesNotMatch(JSON.stringify(mcp), /planetary_gear"\]|Specifications table|maker\.example\.com\/a/);
  // Related software is untouched.
  const soft = await (await ctx.call('GET', '/v1/datasets/component-software/preview')).json();
  assert.ok(soft.rows.every((r) => !('product_type' in r)));
  // The metadata says the same as the rows: the three derived facets are public hardware fields wherever the contract
  // is published (preview, MCP get_rows, /v1/access, the dataset list); related software and the paid stages are not.
  const FACETS = ['product_type', 'transmission_mechanism', 'output_motion'];
  const matrix = await (await ctx.call('GET', '/v1/access')).json();
  const { datasets } = await (await ctx.call('GET', '/v1/datasets')).json();
  const listed = (id) => datasets.find((d) => d.id === id).access.public_fields;
  for (const [where, fields] of [['preview', preview.public_fields], ['MCP get_rows', mcp.public_fields], ['/v1/access', matrix.datasets.hardware.public_fields], ['/v1/datasets', listed('hardware')]]) {
    for (const f of FACETS) assert.ok(fields.includes(f), `${where}: ${f} is a public hardware field`);
    for (const f of ['transmission_stages', 'source_url', 'source_locator']) assert.ok(!fields.includes(f), `${where}: ${f} stays paid`);
    for (const k of Object.keys(row)) assert.ok(k === 'id' || fields.includes(k), `${where}: row field ${k} is declared public`);
  }
  for (const fields of [soft.public_fields, matrix.datasets['component-software'].public_fields, listed('component-software')]) for (const f of FACETS) assert.ok(!fields.includes(f), `component-software: ${f} is not public`);
});

test('derived facets come only from the classification, never from a hardware row that happens to hold the same column', () => {
  const data = { component_id: 'CMP-TST-001', name: 'Example', group: 'Commercial', product_type: 'reducer', transmission_mechanism: 'cycloidal', output_motion: 'rotary' };
  const pub = publicValues('hardware', data);
  assert.equal(pub.name, 'Example');
  for (const f of ['product_type', 'transmission_mechanism', 'output_motion']) assert.ok(!(f in pub), f);
  assert.deepEqual(publicValues('component-classification', data), { component_id: 'CMP-TST-001', product_type: 'reducer', transmission_mechanism: 'cycloidal', output_motion: 'rotary' });
});

test('id scope fails closed: the product table with a link tab needs a non-empty id list; an explicit null is refused', async () => {
  for (const ids of [null, undefined]) {
    assert.equal(validScopedDatasets(['hardware', 'component-classification', 'component-robot-relations'], ids), false);
    assert.equal(validScopedDatasets(['hardware', 'component-classification'], ids), false);
  }
  assert.equal(validScopedDatasets(['hardware', 'component-classification'], []), false);
  assert.equal(validScopedDatasets(['hardware', 'component-classification', 'component-robot-relations'], ['CMP-TST-001']), true);
  assert.equal(validScopedDatasets(['hardware', 'component-software']), true, 'the whole-tab Components scope keeps its behaviour');
  assert.equal(validScopedDatasets(['component-classification', 'component-robot-relations']), true);
  const db = createTestDb();
  assert.equal((await runImport(db, withLinks(fixtureWorkbook()), T0, { relationsConfig: config })).ok, true);
  const before = await rowsOf(db, 'hardware');
  const r = await runScopedImport(db, withLinks(fixtureWorkbook()), T0 + 60, { datasets: ['hardware', 'component-classification', 'component-robot-relations'], relationsConfig: config });
  assert.equal(r.error, 'invalid_scope');
  assert.deepEqual(await rowsOf(db, 'hardware'), before);
  // The admin route refuses an explicit null or a malformed list before any import runs.
  const calls = [];
  const { createApp } = await import('../src/app.js');
  const app = createApp({ db, config: { allowedOrigins: [], adminToken: 'admin-fixture' }, gateway: {}, mailer: {}, importNow: async (...a) => { calls.push(a); return { ok: true }; }, clock: () => T0, log: { error() {}, warn() {} } });
  for (const component_ids of [null, [], [''], 'CMP-TST-001', [3]]) {
    const res = await app(new Request('https://api.test/v1/admin/import', { method: 'POST', headers: { 'x-admin-token': 'admin-fixture', 'content-type': 'application/json' }, body: JSON.stringify({ datasets: ['hardware', 'component-classification', 'component-robot-relations'], component_ids }) }));
    assert.equal(res.status, 400, JSON.stringify(component_ids));
  }
  assert.equal(calls.length, 0);
});
