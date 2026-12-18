// The Robot integration diagnostic requested from a Planner case: one shared intake, the unchanged review and approval
// flow, payment of the approved revision only, and the pending Planner right linked once per order (synthetic data).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setupLegacyDiagnostic as setup, signIn, sendWebhook, operatorSignIn, T0 } from './helpers.js';
import { FIXTURES, ownerWithCase, getCase, write } from './planner-fixtures.js';

const diag = (ctx, o, path = '', body) => ctx.call(body === undefined && path === '' ? 'GET' : 'POST', `/v1/planner/cases/${o.caseId}/diagnostic${path}`, { token: o.session, body });
const start = (ctx, o) => ctx.call('POST', `/v1/planner/cases/${o.caseId}/diagnostic`, { token: o.session, body: {} });
const submit = (ctx, o, extra = {}) => ctx.call('POST', `/v1/planner/cases/${o.caseId}/diagnostic/submit`, { token: o.session, body: { revision: o.revision, acknowledgement: true, ...extra } });
const review = (ctx, op, requestId, body) => ctx.call('POST', `/v1/ops/requests/${requestId}/review`, { token: op, body: { action: 'approve', sufficient: true, ...body } });
const refresh = async (ctx, o) => { o.revision = (await getCase(ctx, o)).body.case.revision; return o; };
const paidEvent = (session, id) => ({ id, object: 'event', type: 'checkout.session.completed', created: T0, livemode: false, data: { object: { ...session, status: 'complete', payment_status: 'paid', payment_intent: 'pi_planner_fixture' } } });

test('one shared intake: the request is derived from the case, submitted, approved, paid once, and the Planner right is pending', async () => {
  const ctx = await setup();
  const o = await ownerWithCase(ctx, 'buyer@example.com', FIXTURES.agriculture);
  let r = await write(ctx, o, '/items', { kind: 'requirement', data: { title: 'No fruit damage', level: 'mandatory', unknowns: 'Damage threshold not measured', fit: 'unknown' } });
  assert.equal(r.status, 201);
  const started = await start(ctx, o);
  assert.equal(started.status, 200);
  const d = await started.json();
  assert.equal(d.request.status, 'draft');
  assert.equal(d.request.case_id, o.caseId);
  assert.deepEqual(d.problems, []);
  assert.match(d.derived.tasks[0], /Move full crates to pallets/);
  assert.match(d.derived.tasks[0], /900 crates per shift/);
  assert.match(d.derived.additional, /No fruit damage \(Mandatory, unknown\)/);
  const requestId = d.request.id;
  // No second editable form: the request routes refuse to edit or submit a case-linked request.
  assert.equal((await ctx.call('POST', `/v1/reports/requests/${requestId}/draft`, { token: o.session, body: { answers: { company_name: 'Elsewhere' } } })).status, 409);
  const legacySubmit = await ctx.call('POST', `/v1/reports/requests/${requestId}/submit`, { token: o.session, body: { answers: d.derived } });
  assert.equal((await legacySubmit.json()).error, 'managed_in_planner');
  // The submission names the case revision the owner reviewed, and the authorisation.
  assert.equal((await submit(ctx, o, { revision: o.revision - 1 })).status, 409);
  assert.equal((await submit(ctx, o, { acknowledgement: false })).status, 422);
  r = await submit(ctx, o);
  assert.equal(r.status, 200);
  const sub = await r.json();
  assert.equal(sub.request.status, 'submitted');
  assert.equal(sub.case_revision, o.revision);
  assert.ok(ctx.mailer.outbox.some((m) => m.to === 'javier@integrarobot.com' && m.subject.includes(requestId)), 'the existing operator email');
  await refresh(ctx, o);
  assert.equal((await getCase(ctx, o)).body.case.phase, 'diagnostic_requested');
  // The analyst approves exactly the submitted revision (unchanged review flow, operator passkey).
  const op = (await operatorSignIn(ctx)).session;
  assert.equal((await review(ctx, op, requestId, { revision: 1 })).status, 200);
  await refresh(ctx, o);
  // Edits after approval do not change the approved scope; they are flagged.
  r = await write(ctx, o, '', { context: { workflow: 'A completely different workflow written after approval.' } });
  assert.equal(r.status, 200);
  let v = (await getCase(ctx, o)).body;
  assert.ok(v.review.some((f) => f.kind === 'scope_frozen'));
  assert.ok(v.history.some((e) => e.kind === 'diagnostic_approve' && e.actor === 'operator'));
  // Payment of the approved revision: the order carries the approved answers, not the later edit.
  const pay = await (await ctx.call('POST', '/v1/reports/orders', { token: o.session, body: { service: 'humanoid-adoption-assessment', request_id: requestId } })).json();
  assert.ok(pay.url);
  const session = [...ctx.reportSessions.values()][0];
  ctx.setNow(T0 + 100);
  assert.equal((await (await sendWebhook(ctx, paidEvent(session, 'evt_planner_paid'))).json()).outcome, 'order_paid');
  // Repeated and replayed events never duplicate the right or move the deadline.
  ctx.setNow(T0 + 500);
  await sendWebhook(ctx, paidEvent(session, 'evt_planner_paid_again'));
  await sendWebhook(ctx, paidEvent(session, 'evt_planner_paid'));
  assert.equal((await ctx.call('POST', `/v1/reports/orders/${pay.order_id}/reconcile`, { token: o.session })).status, 200);
  const order = (await (await ctx.call('GET', `/v1/reports/orders/${pay.order_id}`, { token: o.session })).json()).order;
  assert.equal(order.status, 'awaiting_report');
  assert.equal(order.due_at, T0 + 100 + 24 * 3600);
  assert.equal(order.answers.workflow, FIXTURES.agriculture.context.workflow);
  const rights = (await ctx.db.prepare('SELECT * FROM planner_entitlements WHERE case_id = ?').bind(o.caseId).all()).results;
  assert.equal(rights.length, 1);
  assert.deepEqual([rights[0].status, rights[0].order_id, rights[0].source, rights[0].account_id], ['pending', pay.order_id, 'diagnostic_order', o.accountId]);
  v = (await getCase(ctx, o)).body;
  assert.equal(v.planner.status, 'pending');
  assert.equal(v.case.phase, 'diagnostic_in_progress');
  assert.equal(v.diagnostic.order.id, pay.order_id);
  assert.equal(v.history.filter((e) => e.kind === 'diagnostic_paid').length, 1);
  // Pending is not active: plan records stay closed until delivery.
  await refresh(ctx, o);
  assert.equal((await write(ctx, o, '/items', { kind: 'action', data: { title: 'Too early' } })).status, 403);
});

test('a request for more information becomes a question in the case; the answer travels with the resubmission', async () => {
  const ctx = await setup();
  const o = await ownerWithCase(ctx, 'more-info@example.com', FIXTURES.healthcare);
  const requestId = (await (await start(ctx, o)).json()).request.id;
  assert.equal((await submit(ctx, o)).status, 200);
  const op = (await operatorSignIn(ctx)).session;
  const rv = await review(ctx, op, requestId, { action: 'needs_information', revision: 1, note: 'How many lifts are shared with visitors?' });
  assert.equal(rv.status, 200, await rv.clone().text());
  await refresh(ctx, o);
  const v = (await getCase(ctx, o)).body;
  const q = v.items.find((i) => i.kind === 'question');
  assert.deepEqual([q.status, q.origin, q.data.question], ['open', 'operator', 'How many lifts are shared with visitors?']);
  let r = await write(ctx, o, `/items/${q.id}`, { status: 'answered', data: { ...q.data, answer: 'Two lifts, both shared.' } });
  assert.equal(r.status, 200);
  const d = await (await diag(ctx, o)).json();
  assert.match(d.derived.additional, /Q: How many lifts are shared with visitors\?\n {2}A: Two lifts, both shared\./);
  r = await submit(ctx, o);
  assert.equal(r.status, 200);
  const revisions = (await ctx.db.prepare('SELECT revision, answers_json FROM report_request_revisions WHERE request_id = ? ORDER BY revision').bind(requestId).all()).results;
  assert.equal(revisions.length, 2);
  assert.match(JSON.parse(revisions[1].answers_json).additional, /Two lifts, both shared/);
  assert.doesNotMatch(JSON.parse(revisions[0].answers_json).additional ?? '', /Two lifts/);
});

test('an earlier unlinked draft is linked to the case without losing its answers; one open request per account stays the rule', async () => {
  const ctx = await setup();
  const owner = await signIn(ctx, 'earlier@example.com');
  const req = (await (await ctx.call('POST', '/v1/reports/requests', { token: owner.session, body: { service: 'humanoid-adoption-assessment' } })).json()).request;
  assert.equal((await ctx.call('POST', `/v1/reports/requests/${req.id}/draft`, { token: owner.session, body: { answers: { company_name: 'Earlier Draft Co (fictional)', tasks: ['Sort returned parcels\nBy size and destination'] } } })).status, 200);
  const made = await (await ctx.call('POST', '/v1/planner/cases', { token: owner.session, body: { name: 'Returns sorting' } })).json();
  const o = { ...owner, caseId: made.case.id, revision: made.case.revision };
  const linked = await (await start(ctx, o)).json();
  assert.equal(linked.request.id, req.id);
  const v = (await getCase(ctx, o)).body;
  assert.equal(v.case.context.company_name, 'Earlier Draft Co (fictional)');
  assert.deepEqual(v.items.filter((i) => i.kind === 'task').map((i) => i.data.title), ['Sort returned parcels']);
  assert.equal((await ctx.call('POST', `/v1/reports/requests/${req.id}/draft`, { token: owner.session, body: { answers: {} } })).status, 409);
  // Required intake answers still missing are listed, and submission is refused until they are given.
  assert.ok(linked.problems.some((p) => p.field === 'workflow' && p.problem === 'required'));
  await refresh(ctx, o);
  assert.equal((await submit(ctx, o)).status, 422);
  // A second case cannot open a second diagnostic while this one is open.
  const second = await (await ctx.call('POST', '/v1/planner/cases', { token: owner.session, body: { name: 'Another idea' } })).json();
  const r = await start(ctx, { ...owner, caseId: second.case.id });
  assert.equal(r.status, 409);
  assert.deepEqual(await r.json(), { error: 'diagnostic_open_for_other_case', case_id: o.caseId });
  // Another account sees none of it.
  const other = await signIn(ctx, 'stranger@example.com');
  assert.equal((await ctx.call('GET', `/v1/planner/cases/${o.caseId}/diagnostic`, { token: other.session })).status, 404);
  assert.equal((await ctx.call('GET', `/v1/reports/requests/${req.id}`, { token: other.session })).status, 404);
});

test('a request already under review cannot be taken over by a case; the diversification request flow is untouched', async () => {
  const ctx = await setup();
  const owner = await signIn(ctx, 'review@example.com');
  const req = (await (await ctx.call('POST', '/v1/reports/requests', { token: owner.session, body: { service: 'humanoid-adoption-assessment' } })).json()).request;
  const { intakeQuestionnaireFor } = await import('../src/orders/questionnaire.js');
  const answers = Object.fromEntries(intakeQuestionnaireFor('humanoid-adoption-assessment').fields.filter((f) => f.required).map((f) => [f.id, f.kind === 'ack' ? true : f.kind === 'select' ? f.options[0][0] : f.kind === 'tasks' ? ['A synthetic task'] : 'Unknown']));
  assert.equal((await ctx.call('POST', `/v1/reports/requests/${req.id}/submit`, { token: owner.session, body: { answers } })).status, 200);
  const made = await (await ctx.call('POST', '/v1/planner/cases', { token: owner.session, body: { name: 'Later case' } })).json();
  const r = await start(ctx, { ...owner, caseId: made.case.id });
  assert.equal(r.status, 409);
  assert.equal((await r.json()).error, 'request_in_review');
  const div = await ctx.call('POST', '/v1/reports/requests', { token: owner.session, body: { service: 'component-manufacturing-study' } });
  assert.equal(div.status, 200);
  assert.equal((await div.json()).request.case_id, null);
});

test('a system write (the analyst review) retries on a concurrent owner write and records its own revision', async () => {
  const ctx = await setup();
  const o = await ownerWithCase(ctx, 'system-write@example.com', FIXTURES.noRobots);
  const requestId = (await (await start(ctx, o)).json()).request.id;
  assert.equal((await submit(ctx, o)).status, 200);
  await refresh(ctx, o);
  const op = (await operatorSignIn(ctx)).session;
  // Just before the review's case transaction, the owner writes: the review's first attempt finds a new revision.
  const batch = ctx.db.batch.bind(ctx.db);
  let armed = false, fired = false, ownerWrite;
  ctx.db.batch = async (statements) => {
    if (armed) { armed = false; ownerWrite = await write(ctx, o, '/items', { kind: 'task', data: { title: 'Label printing' } }); }
    return batch(statements);
  };
  const realCommitSpy = ctx.db.prepare.bind(ctx.db);
  ctx.db.prepare = (sql) => { if (!fired && /INSERT INTO planner_items .*'question'/s.test(sql)) { armed = true; fired = true; } return realCommitSpy(sql); };
  const rv = await review(ctx, op, requestId, { action: 'needs_information', revision: 1, note: 'Which carriers collect the parcels?' });
  ctx.db.prepare = realCommitSpy;
  assert.equal(rv.status, 200);
  assert.equal(ownerWrite.status, 201);
  const v = (await getCase(ctx, o)).body;
  assert.equal(v.items.filter((i) => i.kind === 'question').length, 1);
  const revs = v.history.map((e) => e.revision);
  assert.equal(new Set(revs).size, revs.length, 'every write has its own revision');
  assert.equal(Math.max(...revs), v.case.revision);
  assert.ok(v.history.find((e) => e.kind === 'diagnostic_needs_information').revision > v.history.find((e) => e.kind === 'task_added' && /Label printing/.test(e.summary)).revision);
});

test('an edit in the same second as the submission is still flagged as outside the frozen scope', async () => {
  const ctx = await setup();
  const o = await ownerWithCase(ctx, 'same-second@example.com', FIXTURES.agriculture);
  await start(ctx, o);
  assert.equal((await submit(ctx, o)).status, 200);
  await refresh(ctx, o);
  assert.deepEqual((await getCase(ctx, o)).body.review, []);
  // Same clock second (T0): the budget changes right after submission.
  const r = await write(ctx, o, '', { context: { budget: 'Up to 50,000 per year' } });
  assert.equal(r.status, 200);
  const flags = (await getCase(ctx, o)).body.review;
  assert.deepEqual(flags.map((f) => f.kind), ['scope_frozen']);
  assert.match(flags[0].message, /^1 change /);
  // Removing a task counts as a change to the inputs as well.
  const task = (await getCase(ctx, o)).body.items.find((i) => i.kind === 'task');
  assert.equal((await write(ctx, o, `/items/${task.id}/delete`, {})).status, 200);
  assert.match((await getCase(ctx, o)).body.review[0].message, /^2 changes /);
});

test('submission is one transaction with the case guard: a concurrent case edit leaves no transition and no email; a retry succeeds', async () => {
  const ctx = await setup();
  const o = await ownerWithCase(ctx, 'atomic-submit@example.com', FIXTURES.agriculture);
  const requestId = (await (await start(ctx, o)).json()).request.id;
  await refresh(ctx, o);
  const mails = async () => Number((await ctx.db.prepare('SELECT COUNT(*) AS n FROM notification_outbox WHERE order_id = ?').bind(requestId).first()).n);
  // Just before the submission's transaction, the owner edits the context in another window.
  const batch = ctx.db.batch.bind(ctx.db);
  let armed = true;
  ctx.db.batch = async (statements) => {
    if (armed && statements.length > 3) {
      armed = false;
      const r = await ctx.call('POST', `/v1/planner/cases/${o.caseId}`, { token: o.session, body: { revision: o.revision, context: { budget: 'Edited in another window' } } });
      assert.equal(r.status, 200);
    }
    return batch(statements);
  };
  const lost = await submit(ctx, o);
  assert.equal(lost.status, 409);
  assert.equal((await lost.json()).revision, o.revision + 1);
  const req = await ctx.db.prepare('SELECT status, revision, case_revision FROM report_requests WHERE id = ?').bind(requestId).first();
  assert.deepEqual({ ...req }, { status: 'draft', revision: 0, case_revision: null });
  assert.equal(await mails(), 0);
  assert.equal(Number((await ctx.db.prepare('SELECT COUNT(*) AS n FROM report_request_revisions WHERE request_id = ?').bind(requestId).first()).n), 0);
  ctx.db.batch = batch;
  await refresh(ctx, o);
  const ok = await submit(ctx, o);
  assert.equal(ok.status, 200);
  const body = await ok.json();
  const after = await ctx.db.prepare('SELECT status, revision, case_revision, submitted_json FROM report_requests WHERE id = ?').bind(requestId).first();
  assert.deepEqual([after.status, after.revision, after.case_revision], ['submitted', 1, o.revision]);
  assert.equal(JSON.parse(after.submitted_json).budget, 'Edited in another window');
  assert.equal(body.case_revision, o.revision);
  assert.equal(await mails(), 2);
  assert.equal((await getCase(ctx, o)).body.history.filter((e) => e.kind === 'diagnostic_submitted').length, 1);
});

test('a replayed paid event never moves the case back into diagnosis; a missing right is repaired once', async () => {
  const ctx = await setup();
  const { purchaseDiagnostic } = await import('./planner-fixtures.js');
  const o = await ownerWithCase(ctx, 'replay@example.com', FIXTURES.healthcare);
  const op = (await operatorSignIn(ctx)).session;
  const { orderId } = await purchaseDiagnostic(ctx, o, op, { sendWebhook, T0 });
  const session = [...ctx.reportSessions.values()].find((s) => s.metadata.wh_order_id === orderId);
  const due = (await ctx.db.prepare('SELECT due_at FROM report_orders WHERE id = ?').bind(orderId).first()).due_at;
  assert.equal((await getCase(ctx, o)).body.case.phase, 'diagnostic_in_progress');
  // The owner pauses the case; a new signed event for the same Checkout changes nothing.
  await refresh(ctx, o);
  assert.equal((await write(ctx, o, '', { phase: 'paused' })).status, 200);
  const before = (await getCase(ctx, o)).body;
  ctx.setNow(T0 + 3600);
  await sendWebhook(ctx, paidEvent(session, 'evt_replay_new_id'));
  assert.equal((await ctx.call('POST', `/v1/reports/orders/${orderId}/reconcile`, { token: o.session })).status, 200);
  const after = (await getCase(ctx, o)).body;
  assert.deepEqual([after.case.phase, after.case.revision, after.history.length], ['paused', before.case.revision, before.history.length]);
  // The right goes missing (synthetic repair case): the next event restores it once, still without touching the phase.
  await ctx.db.prepare('DELETE FROM planner_entitlements WHERE order_id = ?').bind(orderId).run();
  await sendWebhook(ctx, paidEvent(session, 'evt_replay_repair'));
  await sendWebhook(ctx, paidEvent(session, 'evt_replay_repair_again'));
  const rights = (await ctx.db.prepare('SELECT status FROM planner_entitlements WHERE order_id = ?').bind(orderId).all()).results;
  assert.deepEqual(rights.map((r) => r.status), ['pending']);
  const repaired = (await getCase(ctx, o)).body;
  assert.equal(repaired.case.phase, 'paused');
  assert.equal(repaired.history.filter((e) => e.kind === 'diagnostic_paid').length, 1);
  assert.equal((await ctx.db.prepare('SELECT due_at FROM report_orders WHERE id = ?').bind(orderId).first()).due_at, due);
});
