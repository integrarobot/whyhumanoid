// D1 calls per request on the Planner's hot paths. Workers on the Free plan allow 50 queries per invocation (a batch is
// one): the case list at the maximum number of cases, a large case and its views must stay far below that, in a
// constant number of calls whatever the size.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setup, T0 } from './helpers.js';
import { FIXTURES, ownerWithCase, write } from './planner-fixtures.js';
import { MAX_CASES_PER_ACCOUNT } from '../src/planner/model.js';

const LIMIT = 50;
// Counts first/all/run on prepared statements and each batch, for the next request only.
function counting(ctx) {
  const prepare = ctx.db.prepare, batch = ctx.db.batch.bind(ctx.db);
  const state = { n: 0 };
  const wrap = (s) => ({ bind: (...a) => wrap(s.bind(...a)), first: () => { state.n += 1; return s.first(); }, all: () => { state.n += 1; return s.all(); }, run: () => { state.n += 1; return s.run(); }, runSync: () => s.runSync() });
  ctx.db.prepare = (sql) => wrap(prepare(sql));
  ctx.db.batch = (list) => { state.n += 1; return batch(list); };
  return async (method, path, opts) => { state.n = 0; const r = await ctx.call(method, path, opts); return { r, calls: state.n }; };
}

test(`the case list stays within ${LIMIT} D1 calls with ${MAX_CASES_PER_ACCOUNT} cases, and does not grow with them`, async () => {
  const ctx = await setup();
  const o = await ownerWithCase(ctx, 'many@example.com', FIXTURES.noRobots);
  const call = counting(ctx);
  const { calls: one } = await call('GET', '/v1/planner/cases', { token: o.session });
  for (let i = 1; i < MAX_CASES_PER_ACCOUNT; i += 1) {
    const r = await ctx.call('POST', '/v1/planner/cases', { token: o.session, body: { name: `Synthetic case ${i}` } });
    assert.equal(r.status, 201);
  }
  assert.equal((await ctx.call('POST', '/v1/planner/cases', { token: o.session, body: { name: 'One too many' } })).status, 409);
  const { r, calls } = await call('GET', '/v1/planner/cases', { token: o.session });
  assert.equal(r.status, 200);
  assert.equal((await r.json()).cases.length, MAX_CASES_PER_ACCOUNT);
  assert.ok(calls <= LIMIT, `${calls} D1 calls`);
  assert.equal(calls, one, 'constant, whatever the number of cases');
});

test('a large case: its view, diagnostic view and a write stay within a small constant number of D1 calls', async () => {
  const ctx = await setup();
  const o = await ownerWithCase(ctx, 'large@example.com', FIXTURES.agriculture);
  await ctx.db.prepare("INSERT INTO planner_entitlements (id, case_id, account_id, order_id, source, status, created_at, activated_at) VALUES ('pe_large', ?, ?, 'ord_large_fixture', 'diagnostic_order', 'active', ?, ?)").bind(o.caseId, o.accountId, T0, T0).run();
  for (let i = 0; i < 120; i += 1) assert.equal((await write(ctx, o, '/items', { kind: 'action', data: { title: `Action ${i}`, owner_label: 'Team' }, due_on: '2027-02-01', status: i % 4 ? 'todo' : 'blocked' })).status, 201);
  for (let i = 0; i < 60; i += 1) assert.equal((await write(ctx, o, '/items', { kind: i % 2 ? 'requirement' : 'milestone', data: i % 2 ? { title: `Requirement ${i}`, level: 'preferred' } : { title: `Milestone ${i}` }, ...(i % 2 ? {} : { due_on: '2027-03-01' }) })).status, 201);
  const call = counting(ctx);
  const view = await call('GET', `/v1/planner/cases/${o.caseId}`, { token: o.session });
  assert.equal(view.r.status, 200);
  assert.ok(view.calls <= 15, `case view: ${view.calls} D1 calls`);
  const list = await call('GET', '/v1/planner/cases', { token: o.session });
  assert.ok(list.calls <= 10, `case list: ${list.calls}`);
  const diag = await call('GET', `/v1/planner/cases/${o.caseId}/diagnostic`, { token: o.session });
  assert.equal(diag.r.status, 200);
  assert.ok(diag.calls <= 15, `diagnostic view: ${diag.calls}`);
  const w = await call('POST', `/v1/planner/cases/${o.caseId}/items`, { token: o.session, body: { revision: o.revision, kind: 'action', data: { title: 'One more' } } });
  assert.equal(w.r.status, 201);
  assert.ok(w.calls <= 15, `write: ${w.calls}`);
});
