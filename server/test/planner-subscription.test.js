import test from 'node:test';
import assert from 'node:assert/strict';
import { setup, sendWebhook, subscriptionEvent, T0 } from './helpers.js';
import { ownerWithCase, write, getCase } from './planner-fixtures.js';

test('subscription opens only the account owner Planner cases; expiry closes paid editing without deleting data', async () => {
  const ctx = await setup();
  const owner = await ownerWithCase(ctx, 'subscriber@example.com');
  const other = await ownerWithCase(ctx, 'other@example.com');
  const action = { kind: 'action', data: { title: 'Review requirements' } };
  assert.equal((await write(ctx, owner, '/items', action)).status, 403);
  await sendWebhook(ctx, subscriptionEvent({ accountId: owner.accountId, periodEnd: T0 + 300 }));
  const created = await write(ctx, owner, '/items', action);
  assert.equal(created.status, 201);
  const opened = (await getCase(ctx, owner)).body;
  assert.equal(opened.planner.active, true);
  assert.equal(opened.planner.source, 'subscription');
  assert.equal(opened.planner.term, 'fixed');
  const list = await (await ctx.call('GET', '/v1/planner/cases', { token: owner.session })).json();
  assert.equal(list.cases.find(c => c.id === owner.caseId).planner, 'active');
  assert.equal((await write(ctx, other, '/items', action)).status, 403);
  assert.equal((await ctx.call('GET', '/v1/planner/cases/' + owner.caseId, { token: other.session })).status, 404);
  ctx.setNow(T0 + 301);
  assert.equal((await getCase(ctx, owner)).body.planner.active, false);
  assert.equal((await write(ctx, owner, '/items', action)).status, 403);
  const stored = await ctx.db.prepare("SELECT COUNT(*) AS n FROM planner_items WHERE case_id = ? AND kind = 'action' AND deleted_at IS NULL").bind(owner.caseId).first();
  assert.equal(stored.n, 1);
});
