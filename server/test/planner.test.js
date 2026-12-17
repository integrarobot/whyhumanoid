// Deployment Planner: cases and their records through the real routes (synthetic fixtures only). Two owners, the same
// generic model for unrelated contexts, revision conflicts, free and entitled records, history and soft deletion.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setup, signIn, T0 } from './helpers.js';
import { FIXTURES, ownerWithCase, getCase, write } from './planner-fixtures.js';

// Stands in for a delivered diagnostic in this file only (planner-delivery.test.js runs the real purchase and delivery).
async function activate(ctx, owner) {
  await ctx.db.prepare("INSERT INTO planner_entitlements (id, case_id, account_id, order_id, source, status, created_at, activated_at) VALUES (?, ?, ?, ?, 'diagnostic_order', 'active', ?, ?)")
    .bind(`pe_${owner.caseId}`, owner.caseId, owner.accountId, `ord_fixture_${owner.caseId}`, T0, T0).run();
}

test('a case is private to its owner: create, read, edit, list; another account and visitors get nothing', async () => {
  const ctx = await setup();
  const a = await ownerWithCase(ctx, 'owner-a@example.com');
  const b = await signIn(ctx, 'owner-b@example.com');
  const view = (await getCase(ctx, a)).body;
  assert.equal(view.case.name, FIXTURES.agriculture.name);
  assert.equal(view.case.context.company_name, FIXTURES.agriculture.context.company_name);
  assert.equal(view.items.filter((i) => i.kind === 'task').length, 1);
  assert.equal(view.planner.status, 'none');
  for (const [method, path, body] of [
    ['GET', `/v1/planner/cases/${a.caseId}`],
    ['POST', `/v1/planner/cases/${a.caseId}`, { revision: a.revision, name: 'Taken over' }],
    ['POST', `/v1/planner/cases/${a.caseId}/items`, { revision: a.revision, kind: 'task', data: { title: 'Injected' } }],
    ['POST', `/v1/planner/cases/${a.caseId}/items/${a.tasks[0].id}`, { revision: a.revision, data: { title: 'Changed' } }],
    ['POST', `/v1/planner/cases/${a.caseId}/items/${a.tasks[0].id}/delete`, { revision: a.revision }],
  ]) {
    const r = await ctx.call(method, path, { token: b.session, body });
    assert.equal(r.status, 404, `${method} ${path} by another account`);
    assert.equal((await r.json()).error, 'case_not_found');
    assert.equal((await ctx.call(method, path, { body })).status, 401, `${method} ${path} without a session`);
  }
  assert.deepEqual((await (await ctx.call('GET', '/v1/planner/cases', { token: b.session })).json()).cases, []);
  const listA = (await (await ctx.call('GET', '/v1/planner/cases', { token: a.session })).json()).cases;
  assert.equal(listA.length, 1);
  assert.equal(listA[0].name, FIXTURES.agriculture.name);
  assert.ok(listA[0].recent_changes.length > 0);
  // Nothing changed for owner A.
  const again = (await getCase(ctx, a)).body;
  assert.equal(again.case.name, FIXTURES.agriculture.name);
  assert.equal(again.items.find((i) => i.kind === 'task').data.title, FIXTURES.agriculture.tasks[0].title);
});

test('the same generic model holds unrelated contexts, Spanish text and a company with no robots', async () => {
  const ctx = await setup();
  for (const [key, fixture] of Object.entries(FIXTURES)) {
    const o = await ownerWithCase(ctx, `${key.toLowerCase()}@example.com`, fixture);
    const v = (await getCase(ctx, o)).body;
    assert.deepEqual(v.case.context, Object.fromEntries(Object.entries(fixture.context).map(([k, x]) => [k, x.trim()])), key);
    assert.deepEqual(v.items.find((i) => i.kind === 'task').data.characteristics, fixture.tasks[0].characteristics, key);
  }
  // The model the app renders is the one the server validates: no sector-specific field anywhere.
  const model = await (await ctx.call('GET', '/v1/planner/model')).json();
  assert.ok(model.kinds.task.fields.some((f) => f.id === 'characteristics'));
  assert.ok(model.context_fields.some((f) => f.id === 'existing_systems'));
  assert.equal(model.context_fields.some((f) => f.id === 'tasks' || f.id === 'acknowledgement'), false);
});

test('context and records are validated by the server; unknown fields and over-long text are refused, never truncated', async () => {
  const ctx = await setup();
  const o = await ownerWithCase(ctx, 'validate@example.com');
  let r = await write(ctx, o, '', { context: { company_name: 'x'.repeat(201) } });
  assert.equal(r.status, 422);
  assert.deepEqual(r.body.problems, [{ field: 'company_name', problem: 'too_long' }]);
  r = await write(ctx, o, '', { context: { invented_field: 'value' } });
  assert.equal(r.status, 422);
  r = await write(ctx, o, '/items', { kind: 'requirement', data: { title: 'Food-safe contact surfaces', level: 'sometimes' } });
  assert.equal(r.status, 422);
  assert.deepEqual(r.body.problems, [{ field: 'level', problem: 'not_an_option' }]);
  r = await write(ctx, o, '/items', { kind: 'task', data: { title: 'T', secret_field: 'x' } });
  assert.equal(r.status, 422);
  assert.equal(r.body.problems[0].problem, 'unknown_field');
  r = await write(ctx, o, '/items', { kind: 'option', data: { title: 'Vendor page', source_urls: 'http://insecure.example.com/' } });
  assert.equal(r.status, 403, 'options belong to the entitled plan');
  // A clearing edit removes a context value; the rest stays.
  r = await write(ctx, o, '', { context: { city: 'Example Town' } });
  assert.equal(r.status, 200);
  r = await write(ctx, o, '', { context: { city: '' } });
  const v = (await getCase(ctx, o)).body;
  assert.equal(v.case.context.city, undefined);
  assert.equal(v.case.context.company_name, FIXTURES.agriculture.context.company_name);
});

test('requirements record evidence and unknowns; unknowns are counted, never treated as a block', async () => {
  const ctx = await setup();
  const o = await ownerWithCase(ctx, 'req@example.com', FIXTURES.healthcare);
  let r = await write(ctx, o, '/items', { kind: 'requirement', data: { title: 'Use the shared lifts without blocking them', level: 'mandatory', source: 'Facility rules', provenance: 'regulation', unknowns: 'Lift door timing not measured', fit: 'unknown', task_ref: o.tasks[0].id } });
  assert.equal(r.status, 201, JSON.stringify(r.body));
  const req = r.body.item;
  r = await write(ctx, o, '/items', { kind: 'requirement', data: { title: 'Quiet at night', level: 'preferred', fit: 'compatible' } });
  assert.equal(r.status, 201);
  r = await write(ctx, o, '/items', { kind: 'requirement', data: { title: 'Bad reference', level: 'preferred', task_ref: req.id } });
  assert.equal(r.status, 422, 'a task reference must point at a task of this case');
  const v = (await getCase(ctx, o)).body;
  assert.equal(v.overview.requirement_unknowns, 1);
  assert.equal(v.items.find((i) => i.id === req.id).data.task_ref, o.tasks[0].id);
});

test('plan records need the Planner: before it, actions are refused; with it, list and board share one record', async () => {
  const ctx = await setup();
  const o = await ownerWithCase(ctx, 'plan@example.com');
  let r = await write(ctx, o, '/items', { kind: 'action', data: { title: 'Measure crate weights' }, due_on: '2027-01-15' });
  assert.equal(r.status, 403);
  assert.equal(r.body.error, 'planner_entitlement_required');
  await activate(ctx, o);
  r = await write(ctx, o, '/items', { kind: 'action', data: { title: 'Measure crate weights', owner_label: 'Shed supervisor', priority: 'high', task_ref: o.tasks[0].id }, due_on: '2027-01-15' });
  assert.equal(r.status, 201, JSON.stringify(r.body));
  const a1 = r.body.item;
  assert.equal(a1.status, 'todo');
  r = await write(ctx, o, '/items', { kind: 'action', data: { title: 'Ask two vendors for a site visit', depends_on: a1.id }, due_on: '2026-11-20' });
  const a2 = r.body.item;
  r = await write(ctx, o, '/items', { kind: 'milestone', data: { title: 'Pilot decision' }, due_on: '2027-03-01' });
  assert.equal(r.status, 201);
  // Moving work between columns is an edit of the same record (the board and the list read the same status).
  for (const status of ['in_progress', 'blocked', 'done', 'todo']) {
    r = await write(ctx, o, `/items/${a1.id}`, { status });
    assert.equal(r.status, 200);
    assert.equal(r.body.item.status, status);
    assert.equal((await getCase(ctx, o)).body.items.find((i) => i.id === a1.id).status, status);
  }
  assert.equal((await write(ctx, o, `/items/${a1.id}`, { status: 'archived' })).status, 400);
  r = await write(ctx, o, `/items/${a1.id}`, { status: 'blocked', data: { title: 'Measure crate weights', blocked_reason: 'Scale not available' } });
  assert.equal(r.status, 200);
  const v = (await getCase(ctx, o)).body;
  assert.equal(v.today, '2027-01-15');
  // T0 is 2027-01-15: the action due 2026-11-20 is overdue; the blocked one is blocked, not overdue (due today).
  assert.deepEqual({ overdue: v.overview.actions.overdue, blocked: v.overview.actions.blocked, open: v.overview.actions.open }, { overdue: 1, blocked: 1, open: 2 });
  assert.equal(v.overview.next_milestone.title, 'Pilot decision');
  // Completing an action is not readiness or a deployment: done is just the action's status.
  r = await write(ctx, o, `/items/${a2.id}`, { status: 'done' });
  assert.equal((await getCase(ctx, o)).body.overview.actions.overdue, 0);
  // Self-dependency is refused; a removed record disappears from reads and stays in history.
  assert.equal((await write(ctx, o, `/items/${a1.id}`, { data: { title: 'Loop', depends_on: a1.id } })).status, 422);
  r = await write(ctx, o, `/items/${a2.id}/delete`, {});
  assert.equal(r.status, 200);
  const after = (await getCase(ctx, o)).body;
  assert.equal(after.items.some((i) => i.id === a2.id), false);
  assert.ok(after.history.some((e) => e.kind === 'action_removed' && e.item_id === a2.id));
  assert.ok(after.history.some((e) => e.kind === 'action_updated' && /To do → In progress/.test(e.summary)));
  assert.equal((await write(ctx, o, `/items/${a2.id}`, { status: 'todo' })).status, 404);
});

test('a stale revision changes nothing and answers 409 with the current revision; concurrent writers cannot both win', async () => {
  const ctx = await setup();
  const o = await ownerWithCase(ctx, 'conflict@example.com');
  const stale = o.revision;
  let r = await write(ctx, o, `/items/${o.tasks[0].id}`, { data: { ...o.tasks[0].data, title: 'Tab one edit' } });
  assert.equal(r.status, 200);
  const res = await ctx.call('POST', `/v1/planner/cases/${o.caseId}/items/${o.tasks[0].id}`, { token: o.session, body: { revision: stale, data: { title: 'Tab two edit' } } });
  assert.equal(res.status, 409);
  const body = await res.json();
  assert.equal(body.error, 'revision_conflict');
  assert.equal(body.revision, o.revision);
  assert.equal((await getCase(ctx, o)).body.items.find((i) => i.kind === 'task').data.title, 'Tab one edit');
  // Two writes sent at once against the same revision: exactly one is stored.
  const base = o.revision;
  const both = await Promise.all(['First', 'Second'].map((title) => ctx.call('POST', `/v1/planner/cases/${o.caseId}/items`, { token: o.session, body: { revision: base, kind: 'task', data: { title } } })));
  assert.deepEqual(both.map((x) => x.status).sort(), [201, 409]);
  const titles = (await getCase(ctx, o)).body.items.filter((i) => i.kind === 'task').map((i) => i.data.title);
  assert.equal(titles.filter((t) => t === 'First' || t === 'Second').length, 1);
  assert.equal((await ctx.call('POST', `/v1/planner/cases/${o.caseId}`, { token: o.session, body: { name: 'No revision' } })).status, 400);
});

test('archiving hides nothing from the owner but stops edits until restored; phases the owner may set', async () => {
  const ctx = await setup();
  const o = await ownerWithCase(ctx, 'archive@example.com');
  assert.equal((await write(ctx, o, '', { phase: 'diagnostic_in_progress' })).status, 400, 'diagnostic phases are set by the diagnostic flow');
  assert.equal((await write(ctx, o, '', { phase: 'paused' })).status, 200);
  assert.equal((await write(ctx, o, '/archive', {})).status, 200);
  const r = await write(ctx, o, '/items', { kind: 'task', data: { title: 'After archive' } });
  assert.equal(r.status, 409);
  assert.equal(r.body.error, 'case_archived');
  assert.equal((await getCase(ctx, o)).body.case.archived, true);
  assert.equal((await write(ctx, o, '/archive', { restore: true })).status, 200);
  assert.equal((await write(ctx, o, '/items', { kind: 'task', data: { title: 'After restore' } })).status, 201);
});

test('writes need the browser session: an API key changes nothing and cannot read an ungranted case', async () => {
  const ctx = await setup();
  const o = await ownerWithCase(ctx, 'keys@example.com');
  await ctx.db.prepare("INSERT INTO entitlements (account_id, product, source, status, current_period_end, last_event_created, updated_at) VALUES (?, 'premium', 'stripe', 'active', ?, ?, ?)").bind(o.accountId, T0 + 86400 * 30, T0, T0).run();
  const key = (await (await ctx.call('POST', '/v1/api-keys', { token: o.session, body: { label: 'agent' } })).json()).api_key;
  const r = await ctx.call('POST', `/v1/planner/cases/${o.caseId}/items`, { token: key, body: { revision: o.revision, kind: 'task', data: { title: 'From an agent' } } });
  assert.equal(r.status, 403);
  assert.equal((await r.json()).error, 'session_required');
  assert.equal((await ctx.call('GET', `/v1/planner/cases/${o.caseId}`, { token: key })).status, 404, 'a catalogue key without a grant sees no case');
});

// A one-shot hook around the database transaction: run `between` just before or just after the next transaction.
function interleave(ctx, when, between) {
  const batch = ctx.db.batch.bind(ctx.db);
  let armed = true;
  ctx.db.batch = async (statements) => {
    if (!armed) return batch(statements);
    armed = false;
    if (when === 'before') await between();
    const results = await batch(statements);
    if (when === 'after') await between();
    return results;
  };
}

test('each write answers with the revision it produced, even when another write lands before its response', async () => {
  const ctx = await setup();
  const o = await ownerWithCase(ctx, 'interleave@example.com');
  const base = o.revision;
  let second;
  interleave(ctx, 'after', async () => {
    second = await ctx.call('POST', `/v1/planner/cases/${o.caseId}`, { token: o.session, body: { revision: base + 1, context: { budget: 'Second writer' } } });
  });
  const first = await ctx.call('POST', `/v1/planner/cases/${o.caseId}`, { token: o.session, body: { revision: base, context: { budget: 'First writer' } } });
  const a = await first.json(), b = await second.json();
  assert.deepEqual([first.status, a.revision], [200, base + 1]);
  assert.deepEqual([second.status, b.revision], [200, base + 2]);
  // The first writer's revision is now stale: resubmitting with it is refused, not silently accepted.
  const stale = await ctx.call('POST', `/v1/planner/cases/${o.caseId}`, { token: o.session, body: { revision: a.revision, context: { budget: 'Stale state' } } });
  assert.equal(stale.status, 409);
  assert.equal((await stale.json()).revision, base + 2);
  const v = (await getCase(ctx, o)).body;
  assert.equal(v.case.context.budget, 'Second writer');
  const revs = v.history.filter((e) => e.kind === 'context_changed').map((e) => e.revision).sort((x, y) => x - y);
  assert.deepEqual(revs.slice(-2), [base + 1, base + 2]);
});

test('the integration diagnostic offer names both outputs; the other services and the shared payment note are unchanged', async () => {
  const ctx = await setup();
  const { services, before_payment: before, limits } = await (await ctx.call('GET', '/v1/reports/services')).json();
  const byId = Object.fromEntries(services.map((s) => [s.id, s]));
  assert.equal(byId['humanoid-adoption-assessment'].limits, 'Delivered as a private PDF report together with your private Deployment Planner, populated from the same professional release. No subscription needed.');
  assert.equal(byId['component-manufacturing-study'].limits, 'A private PDF report.');
  assert.equal(limits, 'A private PDF report.');
  assert.match(before, /^US\$1,000 · one-off payment · no subscription required\. First submit your company information for review/);
  assert.deepEqual(services.map((s) => [s.id, s.unit_amount, s.currency]), [['humanoid-adoption-assessment', 100000, 'USD'], ['component-manufacturing-study', 100000, 'EUR'], ['investment-thesis', 10000, 'USD']]);
  assert.match(byId['component-manufacturing-study'].before_payment, /^EUR 1,000 per company, excluding applicable taxes · one-off payment.*within 7 days of receiving your completed questionnaire\.$/);
});
