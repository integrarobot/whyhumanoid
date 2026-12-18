// The professional release of a purchased diagnostic: operator authoring, the PDF, delivery of both outputs together,
// recoverable failures, idempotent retries, the populated Planner used without a catalogue subscription, the immutable
// release and its comparison with working edits, and earlier buyers. Real routes; synthetic data only.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setupLegacyDiagnostic as setup, signIn, sendWebhook, operatorSignIn, T0 } from './helpers.js';
import { FIXTURES, RELEASE_CONTENT, ownerWithCase, getCase, write, purchaseDiagnostic, syntheticPdf, toBase64, sha256 } from './planner-fixtures.js';
import { PDFArray, PDFDict, PDFDocument, PDFName, PDFString } from 'pdf-lib';
import { caseContext, checkDraft } from '../src/planner/assistant/context.js';

const ops = (ctx, op, method, path, body) => ctx.call(method, path, { token: op, body });
async function draftRelease(ctx, op, orderId, content = RELEASE_CONTENT) {
  const made = await ops(ctx, op, 'POST', `/v1/ops/planner/orders/${orderId}/release`, {});
  assert.equal(made.status, 200, await made.clone().text());
  const rel = (await made.json()).release;
  const saved = await ops(ctx, op, 'POST', `/v1/ops/planner/releases/${rel.id}`, { draft_revision: rel.draft_revision, content });
  assert.equal(saved.status, 200, await saved.clone().text());
  return { ...rel, ...(await saved.json()) };
}
async function attachPdf(ctx, op, rel, bytes = syntheticPdf()) {
  const generated = Boolean(rel.scope?.answers?.report_audience);
  const r = await ops(ctx, op, 'POST', `/v1/ops/planner/releases/${rel.id}/${generated ? 'generate-pdf' : 'pdf'}`, generated
    ? { draft_revision: rel.draft_revision }
    : { draft_revision: rel.draft_revision, name: 'diagnostic-example.pdf', data_base64: toBase64(bytes) });
  assert.equal(r.status, 200, await r.clone().text());
  const b = await r.json();
  return { ...rel, draft_revision: b.draft_revision, pdf: b.pdf, bytes };
}
const deliver = (ctx, op, rel, extra = {}) => ops(ctx, op, 'POST', `/v1/ops/planner/releases/${rel.id}/deliver`, { content_sha256: rel.content_sha256, pdf_sha256: rel.pdf?.sha256, delivery_note: 'PDF emailed to the buyer on 15 Jan 2027.', ...extra });
const orderRow = (ctx, id) => ctx.db.prepare('SELECT status, due_at, delivered_at, delivery_note FROM report_orders WHERE id = ?').bind(id).first();

async function purchased(email = 'buyer@example.com', fixture = FIXTURES.agriculture) {
  const ctx = await setup();
  const o = await ownerWithCase(ctx, email, fixture);
  const op = (await operatorSignIn(ctx)).session;
  const { orderId, requestId } = await purchaseDiagnostic(ctx, o, op, { sendWebhook, T0 });
  return { ctx, o, op, orderId, requestId };
}

test('AGENTE freezes authorised photos, video and audience in scope and generates the report from that release', async () => {
  const ctx = await setup();
  const o = await ownerWithCase(ctx, 'agente-buyer@example.com', FIXTURES.agriculture);
  const op = (await operatorSignIn(ctx)).session;
  const photo = 'https://files.example.org/private-photo?access=case-review';
  const video = 'https://files.example.org/private-cycle';
  assert.equal((await write(ctx, o, '', { context: { site_photos: 'javascript:example' } })).status, 422);
  const input = { report_audience: 'executive', site_photos: photo, site_videos: video, visual_evidence_notes: 'At 0:30 the operator repositions the empty crate.' };
  assert.equal((await write(ctx, o, '', { context: input })).status, 200);
  const current = (await getCase(ctx, o)).body;
  assert.ok(!JSON.stringify(caseContext(current, { section: 'context' })).includes(photo));
  assert.equal(checkDraft(current, { target: 'context', fields: { site_photos: photo } }), null);
  const { orderId } = await purchaseDiagnostic(ctx, o, op, { sendWebhook, T0 });
  assert.ok(ctx.mailer.outbox.every((m) => !m.text.includes(photo) && !m.text.includes(video)));
  o.revision = (await getCase(ctx, o)).body.case.revision;
  assert.equal((await write(ctx, o, '', { context: { report_audience: 'technical', site_photos: null } })).status, 200);
  let release = await draftRelease(ctx, op, orderId);
  assert.equal(release.scope.answers.report_audience, 'executive');
  assert.equal(release.scope.answers.site_photos, photo);
  assert.ok(release.problems.some((p) => p.field === 'business_summary'));
  const url = `/v1/ops/planner/releases/${release.id}`;
  assert.equal((await ops(ctx, op, 'POST', url + '/generate-pdf', { draft_revision: release.draft_revision })).status, 422);
  assert.equal((await ops(ctx, op, 'POST', url + '/pdf', { draft_revision: release.draft_revision, name: 'other.pdf', data_base64: toBase64(syntheticPdf()) })).status, 409);
  const content = {
    ...RELEASE_CONTENT,
    business_summary: 'First measure the lost time and fix the current handoff.',
    visual_findings: 'The submitted clip illustrates a handoff. Its duration does not establish a typical cycle time.',
    alternatives: RELEASE_CONTENT.alternatives.map((option) => ({ ...option, responsibility: 'Plant operations and supplier' })),
  };
  const saved = await (await ops(ctx, op, 'POST', url, { draft_revision: release.draft_revision, content })).json();
  release = await attachPdf(ctx, op, { ...release, ...saved });
  const pdfResponse = await ops(ctx, op, 'GET', url + '/pdf');
  const bytes = new Uint8Array(await pdfResponse.arrayBuffer());
  assert.match(release.pdf.name, /^agente-release-[a-f0-9]{64}\.pdf$/);
  assert.equal(await sha256(bytes), release.pdf.sha256);
  const pdf = await PDFDocument.load(bytes);
  const links = pdf.getPage(0).node.Annots().asArray().map((ref) => pdf.context.lookup(ref, PDFDict));
  assert.equal(links.length, 2);
  assert.equal(links[0].lookup(PDFName.of('Subtype'), PDFName).decodeText(), 'Link');
  const destinations = links.map(link => link.lookup(PDFName.of('A'), PDFDict).lookup(PDFName.of('URI'), PDFString).decodeText());
  assert.deepEqual(destinations, ['https://whyhumanoid.com/deployments/#agente', `https://whyhumanoid.com/app/#planner/${o.caseId}/diagnostic`]);
  const contentsLinks = pdf.getPage(1).node.Annots().asArray().map(ref => pdf.context.lookup(ref, PDFDict));
  assert.ok(contentsLinks.length > 8);
  assert.equal(contentsLinks[0].lookup(PDFName.of('Dest'), PDFArray).get(0), pdf.getPage(2).ref);
  assert.equal((await deliver(ctx, op, release, { delivery_note: '' })).status, 200);
  assert.ok((await getCase(ctx, o)).body.items.some((i) => i.kind === 'option' && i.data.responsibility === 'Plant operations and supplier'));
});

test('an operator delivers the PDF and the populated Planner together; the buyer manages the plan without a subscription', async () => {
  const { ctx, o, op, orderId } = await purchased();
  // Only an operator with a passkey reaches the release; the buyer, even subscribed, gets 403.
  assert.equal((await ctx.call('GET', `/v1/ops/planner/orders/${orderId}`, { token: o.session })).status, 403);
  const view = await (await ops(ctx, op, 'GET', `/v1/ops/planner/orders/${orderId}`)).json();
  assert.equal(view.case.case.id, o.caseId);
  assert.equal(view.right.status, 'pending');
  let rel = await draftRelease(ctx, op, orderId, { summary: 'Started.' });
  assert.equal(rel.complete, false);
  // Delivering an incomplete release, or one without its PDF, is refused; the order stays open for a retry.
  let r = await deliver(ctx, op, rel);
  assert.equal(r.status, 422);
  assert.ok((await r.json()).problems.some((p) => p.field === 'actions' && p.problem === 'required'));
  // Fewer than three providers needs a written scope agreement; nothing is invented to reach three.
  const { provider_scope_note: _note, ...noNote } = RELEASE_CONTENT;
  let saved = await ops(ctx, op, 'POST', `/v1/ops/planner/releases/${rel.id}`, { draft_revision: rel.draft_revision, content: noNote });
  let sb = await saved.json();
  assert.ok(sb.problems.some((p) => p.field === 'provider_scope_note'));
  saved = await ops(ctx, op, 'POST', `/v1/ops/planner/releases/${rel.id}`, { draft_revision: sb.draft_revision, content: RELEASE_CONTENT });
  sb = await saved.json();
  assert.deepEqual([sb.complete, sb.problems], [true, []]);
  rel = { ...rel, ...sb };
  r = await deliver(ctx, op, rel);
  assert.equal(r.status, 409);
  assert.equal((await r.json()).error, 'release_pdf_missing');
  assert.equal((await orderRow(ctx, orderId)).status, 'awaiting_report');
  assert.equal((await getCase(ctx, o)).body.planner.status, 'pending');
  rel = await attachPdf(ctx, op, rel);
  // The operator confirms the exact content and PDF reviewed: a stale hash is refused.
  r = await deliver(ctx, op, rel, { content_sha256: 'f'.repeat(64) });
  assert.equal(r.status, 409);
  assert.equal((await r.json()).error, 'release_changed');
  assert.equal((await deliver(ctx, op, rel, { delivery_note: 'x'.repeat(2001) })).status, 400);
  r = await deliver(ctx, op, rel);
  assert.equal(r.status, 200, await r.clone().text());
  assert.equal((await r.json()).already, false);
  const order = await orderRow(ctx, orderId);
  assert.equal(order.status, 'delivered');
  assert.match(order.delivery_note, new RegExp(`Planner release ${rel.id}`));
  assert.equal(order.due_at, T0 + 24 * 3600, 'the deadline never moves');
  // Retries and repeated deliveries change nothing.
  const itemsBefore = (await getCase(ctx, o)).body.items.length;
  const again = await deliver(ctx, op, rel);
  assert.equal((await again.json()).already, true);
  assert.equal((await getCase(ctx, o)).body.items.length, itemsBefore);
  assert.equal(Number((await ctx.db.prepare("SELECT COUNT(*) AS n FROM notification_outbox WHERE order_id = ? AND kind = 'planner_ready'").bind(orderId).first()).n), 1);
  assert.ok(ctx.mailer.outbox.some((m) => m.subject === 'Your Robot integration diagnostic and Planner are ready' && m.text.includes(`#planner/${o.caseId}`)));
  // The populated Planner: professional records, an active right, the planning phase; no catalogue subscription.
  const me = await (await ctx.call('GET', '/v1/me', { token: o.session })).json();
  assert.equal(me.access.active, false);
  let v = (await getCase(ctx, o)).body;
  o.revision = v.case.revision;
  assert.deepEqual([v.planner.status, v.case.phase], ['active', 'planning']);
  const pro = v.items.filter((i) => i.origin === 'professional');
  assert.deepEqual(pro.map((i) => i.kind).sort(), ['action', 'action', 'action', 'decision', 'milestone', 'option', 'option', 'option', 'option', 'pilot', 'requirement']);
  const act = pro.find((i) => i.kind === 'action' && i.data.title === 'Request two site visits');
  assert.deepEqual([act.status, act.due_on, act.data.owner_label], ['todo', '2027-02-01', 'Operations lead']);
  assert.equal(pro.find((i) => i.kind === 'option' && i.data.title === 'Palletising cobot cell').data.quote_amount, 85000);
  // The buyer manages the plan: edits, own actions, own candidates (labelled owner), status changes.
  assert.equal((await write(ctx, o, `/items/${act.id}`, { status: 'in_progress', data: { ...act.data, owner_label: 'Shed supervisor' } })).status, 200);
  assert.equal((await write(ctx, o, '/items', { kind: 'option', data: { title: 'Second-hand palletiser', quote_amount: 30000, quote_currency: 'EUR', quote_basis: 'vendor_claim' } })).status, 201);
  assert.equal((await write(ctx, o, '/items', { kind: 'action', data: { title: 'Ask the bank about leasing' }, due_on: '2027-03-01' })).status, 201);
  v = (await getCase(ctx, o)).body;
  assert.equal(v.items.find((i) => i.data.title === 'Second-hand palletiser').origin, 'owner');
  // The release stays as issued: readable and downloadable by its owner, compared with the working records.
  const relId = v.releases[0].id;
  const rr = await (await ctx.call('GET', `/v1/planner/cases/${o.caseId}/releases/${relId}`, { token: o.session })).json();
  assert.equal(rr.release.content.pilot.scope, RELEASE_CONTENT.pilot.scope);
  assert.equal(rr.release.content.actions[0].owner_label, 'Operations lead', 'the issued release keeps the original');
  const pdf = await ctx.call('GET', `/v1/planner/cases/${o.caseId}/releases/${relId}/pdf`, { token: o.session });
  assert.equal(pdf.status, 200);
  assert.equal(pdf.headers.get('content-type'), 'application/pdf');
  assert.equal(pdf.headers.get('cache-control'), 'private, no-store');
  const got = new Uint8Array(await pdf.arrayBuffer());
  assert.equal(await sha256(got), rel.pdf.sha256);
  const cmp = await (await ctx.call('GET', `/v1/planner/cases/${o.caseId}/releases/${relId}/compare`, { token: o.session })).json();
  assert.deepEqual(cmp.counts, { unchanged: 10, progressed: 0, edited: 1, removed: 0, added: 2 });
  assert.equal(cmp.records.find((x) => x.id === act.id).original.data.owner_label, 'Operations lead');
  // The issued release cannot be changed through any route or directly in the database.
  assert.equal((await ops(ctx, op, 'POST', `/v1/ops/planner/releases/${relId}`, { draft_revision: rel.draft_revision, content: RELEASE_CONTENT })).status, 409);
  await assert.rejects(ctx.db.prepare("UPDATE planner_releases SET content_json = '{}' WHERE id = ?").bind(relId).run(), /planner_release_issued/);
  // Another account sees none of it.
  const other = await signIn(ctx, 'other@example.com');
  for (const p of [`/v1/planner/cases/${o.caseId}/releases/${relId}`, `/v1/planner/cases/${o.caseId}/releases/${relId}/pdf`, `/v1/planner/cases/${o.caseId}/releases/${relId}/compare`]) assert.equal((await ctx.call('GET', p, { token: other.session })).status, 404, p);
  // A replayed payment after delivery changes nothing.
  const session = [...ctx.reportSessions.values()].find((s) => s.metadata.wh_order_id === orderId);
  const pre = (await getCase(ctx, o)).body;
  await sendWebhook(ctx, { id: 'evt_after_delivery', object: 'event', type: 'checkout.session.completed', created: T0, livemode: false, data: { object: { ...session, status: 'complete', payment_status: 'paid', payment_intent: 'pi_fixture' } } });
  const post = (await getCase(ctx, o)).body;
  assert.deepEqual([post.case.phase, post.case.revision, post.history.length, (await orderRow(ctx, orderId)).status], [pre.case.phase, pre.case.revision, pre.history.length, 'delivered']);
});

test('edits in the same second as the issue are flagged: an input change, an owner edit and a deletion of seeded records', async () => {
  const { ctx, o, op, orderId } = await purchased('same-second-issue@example.com');
  const rel = await attachPdf(ctx, op, await draftRelease(ctx, op, orderId));
  assert.equal((await deliver(ctx, op, rel)).status, 200);
  let v = (await getCase(ctx, o)).body;
  o.revision = v.case.revision;
  assert.deepEqual(v.review.filter((f) => f.kind !== 'scope_frozen'), []);
  const seeded = v.items.filter((i) => i.origin === 'professional');
  const req = seeded.find((i) => i.kind === 'requirement');
  const ms = seeded.find((i) => i.kind === 'milestone');
  assert.equal((await write(ctx, o, `/items/${req.id}`, { data: { ...req.data, unknowns: 'Measured: under 2 per 1,000 crates' } })).status, 200);
  assert.equal((await write(ctx, o, `/items/${ms.id}/delete`, {})).status, 200);
  assert.equal((await write(ctx, o, '', { context: { budget: 'Changed right after delivery' } })).status, 200);
  v = (await getCase(ctx, o)).body;
  const kinds = v.review.map((f) => f.kind);
  assert.ok(kinds.includes('inputs_changed_after_release'), JSON.stringify(v.review));
  assert.match(v.review.find((f) => f.kind === 'professional_records_edited').message, /^2 records /);
  const cmp = await (await ctx.call('GET', `/v1/planner/cases/${o.caseId}/releases/${v.releases[0].id}/compare`, { token: o.session })).json();
  assert.equal(cmp.counts.removed, 1);
  assert.equal(cmp.counts.edited, 1);
});

test('a failed delivery is recoverable: nothing is issued, seeded or activated, and the retry completes once', async () => {
  const { ctx, o, op, orderId } = await purchased('retry@example.com', FIXTURES.healthcare);
  const rel = await attachPdf(ctx, op, await draftRelease(ctx, op, orderId));
  const batch = ctx.db.batch.bind(ctx.db);
  let fail = true;
  ctx.db.batch = async (statements) => {
    if (fail && statements.length > 8) { fail = false; return batch([...statements, ctx.db.prepare("SELECT RAISE(ABORT, 'synthetic failure')")]); }
    return batch(statements);
  };
  const r = await deliver(ctx, op, rel);
  assert.equal(r.status, 409);
  assert.equal((await r.json()).error, 'delivery_incomplete_retry');
  assert.equal((await orderRow(ctx, orderId)).status, 'awaiting_report');
  const st = await ctx.db.prepare('SELECT r.status AS rel, e.status AS right FROM planner_releases r JOIN planner_entitlements e ON e.order_id = r.order_id WHERE r.id = ?').bind(rel.id).first();
  assert.deepEqual({ ...st }, { rel: 'draft', right: 'pending' });
  assert.equal((await getCase(ctx, o)).body.items.filter((i) => i.origin === 'professional').length, 0);
  const ok = await deliver(ctx, op, rel);
  assert.equal(ok.status, 200);
  assert.equal((await orderRow(ctx, orderId)).status, 'delivered');
  assert.equal((await getCase(ctx, o)).body.planner.status, 'active');
});

test('the approved scope must match the paid order; a release cannot be delivered against another revision', async () => {
  const { ctx, op, orderId } = await purchased('scope@example.com');
  const rel = await attachPdf(ctx, op, await draftRelease(ctx, op, orderId));
  await ctx.db.prepare('UPDATE planner_releases SET approved_revision = 99 WHERE id = ?').bind(rel.id).run();
  const r = await deliver(ctx, op, rel);
  assert.equal(r.status, 409);
  assert.equal((await r.json()).error, 'scope_mismatch');
  assert.equal((await orderRow(ctx, orderId)).status, 'awaiting_report');
});

test('an earlier delivered buyer gets the Planner by a reviewed migration: no second payment, the order and its deadline unchanged', async () => {
  const ctx = await setup();
  const op = (await operatorSignIn(ctx)).session;
  // An earlier buyer: a legacy order already delivered (synthetic historical record), no request, no case.
  const buyer = await signIn(ctx, 'earlier-buyer@example.com');
  const legacy = { company_name: 'Earlier Buyer Co (fictional)', decision: 'Whether to automate inspection rounds.', tasks: ['Walk the site and read gauges'], workflow: 'A technician walks a fixed route twice a day.' };
  await ctx.db.prepare(`INSERT INTO report_orders (id, account_id, service, status, mode, price_id, amount, currency, created_at, paid_at, submitted_json, submitted_at, due_at, delivered_at, delivery_note, updated_at)
      VALUES ('ord_legacy_fixture', ?, 'humanoid-adoption-assessment', 'delivered', 'test', 'price_report_integration_fixture', 100000, 'usd', ?, ?, ?, ?, ?, ?, 'PDF emailed (historical record)', ?)`)
    .bind(buyer.accountId, T0 - 90 * 86400, T0 - 90 * 86400, JSON.stringify(legacy), T0 - 89 * 86400, T0 - 88 * 86400, T0 - 88 * 86400, T0 - 88 * 86400).run();
  const before = await orderRow(ctx, 'ord_legacy_fixture');
  const made = await (await ops(ctx, op, 'POST', '/v1/ops/planner/orders/ord_legacy_fixture/case', {})).json();
  assert.equal(made.source, 'migration');
  assert.equal((await ops(ctx, op, 'POST', '/v1/ops/planner/orders/ord_legacy_fixture/case', {})).status, 409);
  const o = { ...buyer, caseId: made.case_id };
  let v = (await getCase(ctx, o)).body;
  assert.equal(v.case.context.company_name, 'Earlier Buyer Co (fictional)');
  assert.deepEqual(v.items.filter((i) => i.kind === 'task').map((i) => i.data.title), ['Walk the site and read gauges']);
  assert.equal(v.planner.status, 'pending');
  const rel = await attachPdf(ctx, op, await draftRelease(ctx, op, 'ord_legacy_fixture'));
  assert.equal((await deliver(ctx, op, rel, { delivery_note: 'Planner moved over from the PDF delivered earlier; no new payment.' })).status, 200);
  assert.deepEqual({ ...(await orderRow(ctx, 'ord_legacy_fixture')) }, { ...before }, 'the earlier order, its deadline and its delivery record are unchanged');
  v = (await getCase(ctx, o)).body;
  assert.equal(v.planner.status, 'active');
  assert.equal(Number((await ctx.db.prepare('SELECT COUNT(*) AS n FROM report_orders WHERE account_id = ?').bind(buyer.accountId).first()).n), 1, 'no second order or payment');
  assert.equal(ctx.reportSessions.size, 0);
});

test('a paid request made outside the Planner: the operator creates its case from the approved answers and delivers in a bounded number of D1 calls', async () => {
  const ctx = await setup();
  const op = (await operatorSignIn(ctx)).session;
  const buyer = await signIn(ctx, 'outside@example.com');
  const { intakeQuestionnaireFor } = await import('../src/orders/questionnaire.js');
  const answers = Object.fromEntries(intakeQuestionnaireFor('humanoid-adoption-assessment').fields.filter((f) => f.required).map((f) => [f.id, f.kind === 'ack' ? true : f.kind === 'select' ? f.options[0][0] : f.kind === 'tasks' ? ['Fold and stack linen'] : f.id === 'company_name' ? 'Outside Co (fictional)' : 'Unknown']));
  const req = (await (await ctx.call('POST', '/v1/reports/requests', { token: buyer.session, body: { service: 'humanoid-adoption-assessment' } })).json()).request;
  assert.equal((await ctx.call('POST', `/v1/reports/requests/${req.id}/submit`, { token: buyer.session, body: { answers } })).status, 200);
  assert.equal((await ops(ctx, op, 'POST', `/v1/ops/requests/${req.id}/review`, { action: 'approve', sufficient: true, revision: 1 })).status, 200);
  const pay = await (await ctx.call('POST', '/v1/reports/orders', { token: buyer.session, body: { service: 'humanoid-adoption-assessment', request_id: req.id } })).json();
  const session = [...ctx.reportSessions.values()][0];
  await sendWebhook(ctx, { id: 'evt_outside_paid', object: 'event', type: 'checkout.session.completed', created: T0, livemode: false, data: { object: { ...session, status: 'complete', payment_status: 'paid', payment_intent: 'pi_x' } } });
  assert.equal(Number((await ctx.db.prepare('SELECT COUNT(*) AS n FROM planner_entitlements').first()).n), 0, 'no case, so no right yet');
  const made = await (await ops(ctx, op, 'POST', `/v1/ops/planner/orders/${pay.order_id}/case`, {})).json();
  assert.equal(made.source, 'diagnostic_order');
  const o = { ...buyer, caseId: made.case_id };
  assert.equal((await getCase(ctx, o)).body.case.context.company_name, 'Outside Co (fictional)');
  const rel = await attachPdf(ctx, op, await draftRelease(ctx, op, pay.order_id));
  // Delivery reads and writes in a small constant number of D1 calls; the seeding is one transaction.
  const prepare = ctx.db.prepare, batch = ctx.db.batch.bind(ctx.db);
  let calls = 0;
  const wrap = (s) => ({ bind: (...a) => wrap(s.bind(...a)), first: () => { calls += 1; return s.first(); }, all: () => { calls += 1; return s.all(); }, run: () => { calls += 1; return s.run(); }, runSync: () => s.runSync() });
  ctx.db.prepare = (sql) => wrap(prepare(sql));
  ctx.db.batch = (list) => { calls += 1; return batch(list); };
  const r = await deliver(ctx, op, rel);
  ctx.db.prepare = prepare; ctx.db.batch = batch;
  assert.equal(r.status, 200);
  assert.ok(calls <= 30, `delivery: ${calls} D1 calls`);
  assert.equal((await orderRow(ctx, pay.order_id)).status, 'delivered');
  assert.equal((await getCase(ctx, o)).body.planner.status, 'active');
});

test('a draft changed between the checks and the delivery transaction leaves everything unchanged; a paused case stays paused', async () => {
  const { ctx, o, op, orderId } = await purchased('stale-draft@example.com', FIXTURES.noRobots);
  let rel = await attachPdf(ctx, op, await draftRelease(ctx, op, orderId));
  // The owner pauses the case.
  assert.equal((await write(ctx, o, '', { phase: 'paused' })).status, 200);
  const before = (await getCase(ctx, o)).body;
  // Just before the delivery transaction, a second operator save changes the draft.
  const batch = ctx.db.batch.bind(ctx.db);
  let armed = true;
  ctx.db.batch = async (statements) => {
    if (armed && statements.length > 8) {
      armed = false;
      const s = await ops(ctx, op, 'POST', `/v1/ops/planner/releases/${rel.id}`, { draft_revision: rel.draft_revision, content: { ...RELEASE_CONTENT, summary: 'Changed by a second operator.' } });
      assert.equal(s.status, 200);
    }
    return batch(statements);
  };
  const r = await deliver(ctx, op, rel);
  assert.equal(r.status, 409);
  assert.equal((await r.json()).error, 'release_changed');
  const after = (await getCase(ctx, o)).body;
  assert.deepEqual([after.case.phase, after.case.revision, after.history.length, after.planner.status, after.items.length], [before.case.phase, before.case.revision, before.history.length, 'pending', before.items.length]);
  assert.equal((await ctx.db.prepare('SELECT status FROM planner_releases WHERE id = ?').bind(rel.id).first()).status, 'draft');
  assert.equal((await orderRow(ctx, orderId)).status, 'awaiting_report');
  assert.equal(Number((await ctx.db.prepare("SELECT COUNT(*) AS n FROM notification_outbox WHERE kind = 'planner_ready'").first()).n), 0);
  // A clean retry on the current draft succeeds, and the intentionally paused case stays paused.
  const view = await (await ops(ctx, op, 'GET', `/v1/ops/planner/orders/${orderId}`)).json();
  rel = { ...rel, draft_revision: view.release.draft_revision, content_sha256: view.check.content_sha256 };
  const stalePdf = await deliver(ctx, op, rel);
  assert.equal(stalePdf.status, 409);
  assert.equal((await stalePdf.json()).error, 'generated_pdf_stale');
  rel = await attachPdf(ctx, op, rel);
  const ok = await deliver(ctx, op, rel);
  assert.equal(ok.status, 200, await ok.clone().text());
  const done = (await getCase(ctx, o)).body;
  assert.deepEqual([done.case.phase, done.planner.status], ['paused', 'active']);
  assert.equal(done.history.filter((e) => e.kind === 'release_delivered').length, 1);
  assert.equal((await orderRow(ctx, orderId)).status, 'delivered');
});

test('two operators creating the case of the same order at once: one case, one right, one set of tasks; the loser gets the winner', async () => {
  for (const path of ['legacy', 'request']) {
    const ctx = await setup();
    const op = (await operatorSignIn(ctx)).session;
    const buyer = await signIn(ctx, `race-${path}@example.com`);
    let orderId;
    if (path === 'legacy') {
      orderId = 'ord_legacy_race';
      await ctx.db.prepare(`INSERT INTO report_orders (id, account_id, service, status, mode, price_id, amount, currency, created_at, paid_at, submitted_json, submitted_at, due_at, delivered_at, delivery_note, updated_at)
          VALUES (?, ?, 'humanoid-adoption-assessment', 'delivered', 'test', 'price_report_integration_fixture', 100000, 'usd', ?, ?, ?, ?, ?, ?, 'PDF emailed (historical record)', ?)`)
        .bind(orderId, buyer.accountId, T0 - 9e5, T0 - 9e5, JSON.stringify({ company_name: 'Race Co (fictional)', tasks: ['Check stock levels'] }), T0 - 8e5, T0 - 7e5, T0 - 7e5, T0 - 7e5).run();
    } else {
      const { intakeQuestionnaireFor } = await import('../src/orders/questionnaire.js');
      const answers = Object.fromEntries(intakeQuestionnaireFor('humanoid-adoption-assessment').fields.filter((f) => f.required).map((f) => [f.id, f.kind === 'ack' ? true : f.kind === 'select' ? f.options[0][0] : f.kind === 'tasks' ? ['Check stock levels'] : 'Unknown']));
      const req = (await (await ctx.call('POST', '/v1/reports/requests', { token: buyer.session, body: { service: 'humanoid-adoption-assessment' } })).json()).request;
      await ctx.call('POST', `/v1/reports/requests/${req.id}/submit`, { token: buyer.session, body: { answers } });
      await ops(ctx, op, 'POST', `/v1/ops/requests/${req.id}/review`, { action: 'approve', sufficient: true, revision: 1 });
      orderId = (await (await ctx.call('POST', '/v1/reports/orders', { token: buyer.session, body: { service: 'humanoid-adoption-assessment', request_id: req.id } })).json()).order_id;
      const s = [...ctx.reportSessions.values()][0];
      await sendWebhook(ctx, { id: 'evt_race', object: 'event', type: 'checkout.session.completed', created: T0, livemode: false, data: { object: { ...s, status: 'complete', payment_status: 'paid', payment_intent: 'pi_r' } } });
    }
    // The second operator's request runs just before the first one's transaction.
    const batch = ctx.db.batch.bind(ctx.db);
    let inner = null, armed = true;
    ctx.db.batch = async (statements) => {
      if (armed) { armed = false; inner = await ops(ctx, op, 'POST', `/v1/ops/planner/orders/${orderId}/case`, {}); }
      return batch(statements);
    };
    const outer = await ops(ctx, op, 'POST', `/v1/ops/planner/orders/${orderId}/case`, {});
    ctx.db.batch = batch;
    assert.equal(inner.status, 201, path);
    const winner = (await inner.json()).case_id;
    assert.equal(outer.status, 409, path);
    assert.deepEqual(await outer.json(), { error: 'case_exists', case_id: winner });
    const count = async (sql, ...a) => Number((await ctx.db.prepare(sql).bind(...a).first()).n);
    assert.equal(await count('SELECT COUNT(*) AS n FROM planner_cases WHERE account_id = ?', buyer.accountId), 1, path);
    assert.equal(await count('SELECT COUNT(*) AS n FROM planner_entitlements WHERE order_id = ? AND case_id = ?', orderId, winner), 1);
    assert.equal(await count("SELECT COUNT(*) AS n FROM planner_items WHERE kind = 'task'"), 1);
    assert.equal(await count("SELECT COUNT(*) AS n FROM planner_events WHERE kind = 'case_created'"), 1);
    if (path === 'request') assert.equal((await ctx.db.prepare('SELECT case_id FROM report_requests').first()).case_id, winner);
  }
});

test('the PDF-only delivery record cannot deliver an integration diagnostic; diversification and thesis records still work', async () => {
  // A diagnostic bought from a Planner case.
  const { ctx, o, op, orderId } = await purchased('bypass@example.com');
  const old = (body) => ops(ctx, op, 'POST', `/v1/ops/orders/${orderId}`, body);
  let r = await old({ status: 'delivered', note: 'Synthetic PDF email record' });
  assert.equal(r.status, 409);
  assert.deepEqual(await r.json(), { error: 'use_planner_release', path: `#ops/planner/${orderId}` });
  assert.equal((await old({ status: 'in_progress', note: 'Started' })).status, 200, 'work states and notes still work');
  assert.equal((await old({ status: 'note', note: 'Analyst note' })).status, 200);
  assert.equal((await orderRow(ctx, orderId)).status, 'in_progress');
  assert.equal(Number((await ctx.db.prepare('SELECT COUNT(*) AS n FROM planner_releases').first()).n), 0);
  assert.equal((await ctx.db.prepare('SELECT status FROM planner_entitlements WHERE order_id = ?').bind(orderId).first()).status, 'pending');
  // The bundle delivery remains the way to deliver it.
  const rel = await attachPdf(ctx, op, await draftRelease(ctx, op, orderId));
  assert.equal((await deliver(ctx, op, rel)).status, 200);
  assert.equal((await getCase(ctx, o)).body.planner.status, 'active');

  // A paid request that did not start in the Planner: refused the same way.
  const buyer = await signIn(ctx, 'not-from-planner@example.com');
  const { intakeQuestionnaireFor } = await import('../src/orders/questionnaire.js');
  const answers = Object.fromEntries(intakeQuestionnaireFor('humanoid-adoption-assessment').fields.filter((f) => f.required).map((f) => [f.id, f.kind === 'ack' ? true : f.kind === 'select' ? f.options[0][0] : f.kind === 'tasks' ? ['A synthetic task'] : 'Unknown']));
  const req = (await (await ctx.call('POST', '/v1/reports/requests', { token: buyer.session, body: { service: 'humanoid-adoption-assessment' } })).json()).request;
  await ctx.call('POST', `/v1/reports/requests/${req.id}/submit`, { token: buyer.session, body: { answers } });
  await ops(ctx, op, 'POST', `/v1/ops/requests/${req.id}/review`, { action: 'approve', sufficient: true, revision: 1 });
  const pay = await (await ctx.call('POST', '/v1/reports/orders', { token: buyer.session, body: { service: 'humanoid-adoption-assessment', request_id: req.id } })).json();
  const s = [...ctx.reportSessions.values()].find((x) => x.metadata.wh_order_id === pay.order_id);
  await sendWebhook(ctx, { id: 'evt_bypass_outside', object: 'event', type: 'checkout.session.completed', created: T0, livemode: false, data: { object: { ...s, status: 'complete', payment_status: 'paid', payment_intent: 'pi_b' } } });
  r = await ops(ctx, op, 'POST', `/v1/ops/orders/${pay.order_id}`, { status: 'delivered', note: 'Synthetic PDF email record' });
  assert.equal(r.status, 409);
  assert.equal((await r.json()).error, 'use_planner_release');
  assert.equal((await orderRow(ctx, pay.order_id)).status, 'awaiting_report');

  // An already delivered historical diagnostic order stays exactly as it is.
  await ctx.db.prepare(`INSERT INTO report_orders (id, account_id, service, status, mode, price_id, amount, currency, created_at, paid_at, submitted_json, submitted_at, due_at, delivered_at, delivery_note, updated_at)
      VALUES ('ord_history_fixture', ?, 'humanoid-adoption-assessment', 'delivered', 'test', 'price_report_integration_fixture', 100000, 'usd', ?, ?, '{}', ?, ?, ?, 'PDF emailed (historical record)', ?)`)
    .bind(buyer.accountId, T0 - 9e5, T0 - 9e5, T0 - 8e5, T0 - 7e5, T0 - 7e5, T0 - 7e5).run();
  const before = { ...(await ctx.db.prepare("SELECT * FROM report_orders WHERE id = 'ord_history_fixture'").first()) };
  assert.equal((await ops(ctx, op, 'POST', '/v1/ops/orders/ord_history_fixture', { status: 'delivered', note: 'Again' })).status, 409);
  assert.deepEqual({ ...(await ctx.db.prepare("SELECT * FROM report_orders WHERE id = 'ord_history_fixture'").first()) }, before);
});

test('the investment thesis keeps its PDF-only delivery record', async () => {
  const service = 'investment-thesis';
  const ctx = await setup({ investmentThesisCheckoutEnabled: true, reportPriceIds: { 'humanoid-adoption-assessment': 'price_report_integration_fixture', 'component-manufacturing-study': 'price_report_diversification_fixture', [service]: 'price_thesis_fixture' } });
  const buyer = await signIn(ctx, 'thesis@example.com');
  const created = await (await ctx.call('POST', '/v1/reports/orders', { token: buyer.session, body: { service } })).json();
  const s = [...ctx.reportSessions.values()].find((x) => x.metadata.wh_order_id === created.order_id);
  await sendWebhook(ctx, { id: 'evt_thesis_paid', object: 'event', type: 'checkout.session.completed', created: T0, livemode: false, data: { object: { ...s, status: 'complete', payment_status: 'paid', payment_intent: 'pi_t' } } });
  await ctx.call('POST', `/v1/reports/orders/${created.order_id}/submit`, { token: buyer.session, body: { answers: { company_name: 'Example Listed Co (fictional)', security: 'NASDAQ:EXMP', report_language: 'en', acknowledgement: true } } });
  const op = (await operatorSignIn(ctx)).session;
  const r = await ops(ctx, op, 'POST', `/v1/ops/orders/${created.order_id}`, { status: 'delivered', note: 'PDF emailed (synthetic)' });
  assert.equal(r.status, 200);
  assert.equal((await r.json()).order.status, 'delivered');
});
