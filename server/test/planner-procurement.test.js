import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { setup } from './helpers.js';
import { issueCredential } from '../src/auth.js';
import { ownerWithCase, write, getCase } from './planner-fixtures.js';
import { seedProcurement, saveProcurement, testProtocol } from './planner-procurement-fixtures.js';
import { PROCUREMENT_SCHEMA, runProcurementSchema } from '../src/planner/procurement/schema.js';
import { configFromEnv } from '../src/worker.js';

const email = 'procurement-owner@example.com';
async function fixture() { const ctx = await setup({ plannerProcurementEnabled: true, internalAccessEmails: [email] }); const owner = await ownerWithCase(ctx, email); return { ctx, owner, ...await seedProcurement(ctx, owner) }; }
const path = owner => `/v1/planner/cases/${owner.caseId}/procurement`;
const view = async (ctx, owner) => (await (await ctx.call('GET', path(owner), { token: owner.session })).json()).workspace;
const doneTest = data => ({ ...data, status: 'accepted', result: 'Representative fictional run: no damage, target met.', result_value: 610, result_source: 'Fictional test log, run 4', tested_by: 'Test engineer (fictional role)', tested_on: '2026-12-02', accepted_by: 'Operations lead (fictional role)', accepted_on: '2026-12-03' });

test('procurement schema is additive, fixed and idempotent; dry run cannot write', async () => {
  const ctx = await setup();
  await ctx.db.prepare('DROP TABLE planner_procurement').run();
  const sql = readFileSync(new URL('../migrations/0016_planner_procurement.sql', import.meta.url), 'utf8').replace(/--[^\n]*/g, '').trim().replace(/;$/, '');
  assert.equal(sql, PROCUREMENT_SCHEMA[0].sql);
  assert.equal((await runProcurementSchema(ctx.db, { dryRun: true, now: ctx.now() })).objects[0].status, 'planned');
  assert.equal(await ctx.db.prepare("SELECT name FROM sqlite_master WHERE name='planner_procurement'").first(), null);
  assert.equal((await runProcurementSchema(ctx.db, { now: ctx.now() })).objects[0].status, 'created');
  assert.equal((await runProcurementSchema(ctx.db, { now: ctx.now() })).objects[0].status, 'existed');
  assert.equal(configFromEnv({}).plannerProcurementEnabled, false);
  assert.equal(configFromEnv({ PLANNER_PROCUREMENT_ENABLED: 'true' }).plannerProcurementEnabled, true);
  assert.equal((await ctx.call('POST', '/v1/admin/schema/planner-procurement', { body: { operation: 'schema-0016' } })).status, 401);
});

test('owner and entitlement checks precede private reads, writes and downloads; API keys cannot mutate', async () => {
  const { ctx, owner, versions } = await fixture();
  const other = await ownerWithCase(ctx, 'other-procurement@example.com');
  const key = await issueCredential(ctx.db, owner.accountId, 'api_key', ctx.now(), { label: 'No private grant' });
  for (const suffix of ['', '/matrix.csv', `/versions/${versions[0].id}.md`]) {
    assert.equal((await ctx.call('GET', path(owner) + suffix)).status, 401);
    assert.equal((await ctx.call('GET', path(owner) + suffix, { token: other.session })).status, 404);
    assert.equal((await ctx.call('GET', path(owner) + suffix, { token: key.token })).status, 403);
  }
  assert.equal((await ctx.call('GET', path(other), { token: other.session })).status, 403);
  const r = await ctx.call('GET', path(owner), { token: owner.session });
  assert.equal(r.status, 200); assert.match(r.headers.get('cache-control'), /private, no-store/);
  const disabled = await setup(); const free = await ownerWithCase(disabled, 'free@example.com');
  assert.equal((await getCase(disabled, free)).body.procurement, undefined);
  assert.equal((await (await ctx.call('GET', '/v1/planner/model')).json()).procurement_enabled, true);
});

test('supplier export is an explicit allowlist, immutable, versioned and never sends mail', async () => {
  const { ctx, owner, versions, requests, requirement } = await fixture();
  const mailCount = ctx.mailer.outbox.length;
  const download = () => ctx.call('GET', path(owner) + `/versions/${versions[0].id}.md`, { token: owner.session });
  const original = await (await download()).text();
  assert.match(original, /Example Supplier A/); assert.match(original, /600 accepted trays/);
  assert.ok(!original.includes('Example Supplier B')); assert.ok(!original.includes('PRIVATE COMMERCIAL NOTE')); assert.ok(!original.includes('INTERNAL REQUIREMENT NOTE'));
  assert.ok(!original.includes('100000')); assert.ok(!original.includes('representative test not performed'));
  const json = await (await ctx.call('GET', path(owner) + `/versions/${versions[0].id}.json`, { token: owner.session })).json();
  assert.equal(json.snapshot.test_protocols[0].result, undefined); assert.equal(json.source_digest, undefined);
  const repeat = await saveProcurement(ctx, owner, 'requests', null, { id: requests[0].id, operation: 'freeze', authorised_to_share: true });
  assert.equal(repeat.body.unchanged, true); assert.equal((await view(ctx, owner)).versions.length, 2);
  const denied = await saveProcurement(ctx, owner, 'requests', null, { id: requests[0].id, operation: 'freeze' }); assert.equal(denied.status, 422);
  await write(ctx, owner, `/items/${requirement.id}`, { data: { ...requirement.data, title: 'Revised requirement: 750 accepted trays/hour' } });
  const w = await view(ctx, owner); assert.ok(w.versions.every(v => v.stale)); assert.equal(w.tests[0].stale, true);
  assert.equal(await (await download()).text(), original, 'previous request bytes stay unchanged');
  assert.equal(ctx.mailer.outbox.length, mailCount);
});

test('matrix keeps cheaper exclusions, bundled costs, ranges, zero, unknowns and price bases distinct', async () => {
  const { ctx, owner, offers, line } = await fixture();
  let w = await view(ctx, owner);
  assert.equal(w.matrix.offers[0].scope_complete, true);
  assert.equal(w.matrix.offers[1].scope_complete, false);
  assert.ok(w.matrix.offers[1].gaps.some(g => g.includes('excluded')));
  assert.equal(w.matrix.same_stated_price_basis, false);
  assert.ok(w.matrix.offers.every(c => c.total_customer_cost === null));
  const bad = await saveProcurement(ctx, owner, 'responses', { offer_ref: offers[0].id, line_ref: line.id, inclusion: 'included', pricing: 'bundled', amount: 10, currency: 'EUR', source: 'Fictional p.2' });
  assert.equal(bad.status, 422); assert.ok(bad.body.problems.some(p => p.problem === 'bundled_price_counted_in_offer'));
  const unknown = await saveProcurement(ctx, owner, 'offers', { ...offers[0].data, title: 'Unknown price', version_label: 'UNKNOWN', amount: null }); assert.equal(unknown.status, 200);
  const zero = await saveProcurement(ctx, owner, 'offers', { ...offers[0].data, title: 'Explicit zero', version_label: 'ZERO', amount: 0 }); assert.equal(zero.status, 200);
  const range = await saveProcurement(ctx, owner, 'offers', { ...offers[0].data, title: 'Range estimate', version_label: 'RANGE', price_type: 'order_of_magnitude', amount: 200, amount_max: 300 }); assert.equal(range.status, 200);
  w = await view(ctx, owner);
  assert.equal(w.offers.find(o => o.id === unknown.body.record.id).data.amount, undefined);
  assert.equal(w.offers.find(o => o.id === zero.body.record.id).data.amount, 0);
  assert.equal(w.offers.find(o => o.id === range.body.record.id).data.amount_max, 300);
  for (const override of [{ amount: -1 }, { amount_max: 2 }, { currency: '€' }, { valid_until: '2026-01-01' }]) assert.equal((await saveProcurement(ctx, owner, 'offers', { ...offers[0].data, ...override })).status, 422);
});

test('scope responses must be unique, same-case and reviewed again after scope or quotation changes', async () => {
  const { ctx, owner, offers, line, responses } = await fixture();
  assert.equal((await saveProcurement(ctx, owner, 'responses', responses[0].data)).status, 422);
  const foreign = await ownerWithCase(ctx, email);
  const r = await write(ctx, foreign, '/items', { kind: 'requirement', data: { title: 'Other project', level: 'mandatory' } });
  assert.equal((await saveProcurement(ctx, owner, 'tests', testProtocol(r.body.item.id))).status, 422);
  await saveProcurement(ctx, owner, 'lines', { ...line.data, description: 'Revised separation scope' }, { id: line.id });
  let w = await view(ctx, owner); assert.equal(w.responses[0].stale, true); assert.equal(w.matrix.offers[0].scope_complete, false);
  await saveProcurement(ctx, owner, 'responses', responses[0].data, { id: responses[0].id });
  assert.equal((await view(ctx, owner)).responses[0].stale, false);
  await saveProcurement(ctx, owner, 'offers', { ...offers[0].data, amount: 120000, version_label: 'FICT-002' }, { id: offers[0].id });
  w = await view(ctx, owner); assert.equal(w.responses[0].stale, true); assert.equal(w.offer_history[0].data.amount, 100000);
  assert.equal((await saveProcurement(ctx, owner, 'lines', null, { id: line.id, operation: 'archive' })).status, 422);
});

test('declarations do not validate requirements; acceptance needs evidence and unmet numerical targets cannot pass', async () => {
  const { ctx, owner, test: planned, requirement } = await fixture();
  const claim = await saveProcurement(ctx, owner, 'tests', { ...planned.data, status: 'vendor_claim', result: 'Supplier says this is achievable', result_source: 'Fictional supplier email' }, { id: planned.id });
  assert.equal(claim.status, 200);
  assert.equal((await getCase(ctx, owner)).body.items.find(i => i.id === requirement.id).status, 'open');
  const accepted = doneTest(planned.data);
  assert.equal((await saveProcurement(ctx, owner, 'tests', { ...accepted, result_source: '' }, { id: planned.id })).status, 422);
  assert.equal((await saveProcurement(ctx, owner, 'tests', { ...accepted, accepted_by: '' }, { id: planned.id })).status, 422);
  assert.equal((await saveProcurement(ctx, owner, 'tests', { ...accepted, result_value: 599 }, { id: planned.id })).status, 422);
  assert.equal((await saveProcurement(ctx, owner, 'tests', accepted, { id: planned.id })).status, 200);
  assert.equal((await getCase(ctx, owner)).body.items.find(i => i.id === requirement.id).status, 'open');
  assert.equal((await saveProcurement(ctx, owner, 'tests', { ...accepted, result_value: 620 }, { id: planned.id })).status, 409);
  await write(ctx, owner, `/items/${requirement.id}`, { data: { ...requirement.data, title: '750 accepted trays/hour sustained' } });
  assert.equal((await view(ctx, owner)).tests[0].stale, true);
  const another = await saveProcurement(ctx, owner, 'tests', testProtocol(requirement.id)); assert.equal(another.status, 200);
  assert.equal((await view(ctx, owner)).tests.find(t => t.id === another.body.record.id).stale, false);
});

test('concurrency, archived cases and invalid records cannot overwrite state or create history', async () => {
  const { ctx, owner, line } = await fixture();
  const before = (await getCase(ctx, owner)).body;
  assert.equal((await saveProcurement(ctx, owner, 'lines', { title: 'Stale', level: 'mandatory' }, { revision: owner.revision - 1 })).status, 409);
  assert.equal((await saveProcurement(ctx, owner, 'lines', { title: 'Unexpected', level: 'mandatory', injected: true })).status, 422);
  assert.equal((await saveProcurement(ctx, owner, '__proto__', { title: 'Unexpected' })).status, 400);
  const after = (await getCase(ctx, owner)).body;
  assert.equal(before.case.revision, after.case.revision); assert.equal(before.history.length, after.history.length);
  const exportResult = await (await ctx.call('GET', `/v1/planner/cases/${owner.caseId}/export.json`, { token: owner.session })).json();
  assert.equal(exportResult.procurement.lines[0].id, line.id);
  await write(ctx, owner, '/archive', {});
  assert.equal((await saveProcurement(ctx, owner, 'lines', { title: 'After archive', level: 'mandatory' })).status, 409);
});

test('matrix CSV is formula-safe and labels gaps without manufacturing a total', async () => {
  const { ctx, owner, line } = await fixture();
  await saveProcurement(ctx, owner, 'lines', { ...line.data, title: '=HYPERLINK("https://example.com")' }, { id: line.id });
  const r = await ctx.call('GET', path(owner) + '/matrix.csv', { token: owner.session });
  assert.equal(r.status, 200); assert.match(r.headers.get('cache-control'), /no-store/);
  const csv = await r.text(); assert.ok(csv.includes("\"'=HYPERLINK")); assert.match(csv, /counted once/); assert.match(csv, /excluded/); assert.match(csv, /No ranking/);
});
