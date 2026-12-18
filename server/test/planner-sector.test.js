// Company sector (3 Dec 2026): one optional, explicit answer of the Robot integration diagnostic intake, shared by the
// standalone request and the Planner case context. Validated by the server, carried through the case, the diagnostic
// derivation, the frozen submission and the owner's export; absent from every other form. Synthetic data only.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { setupLegacyDiagnostic as setup, signIn, operatorSignIn, sendWebhook, T0 } from './helpers.js';
import { FIXTURES, ownerWithCase, getCase, write, deliveredCase } from './planner-fixtures.js';
import { COMPANY_SECTORS, INTAKE_VERSION, QUESTIONNAIRE_VERSION, intakeQuestionnaireFor, validateIntakeAnswers, validateAnswers } from '../src/orders/questionnaire.js';

const SECTORS = ['general_services', 'manufacturing', 'logistics_warehousing', 'retail', 'hospitality', 'healthcare_care', 'agriculture_food', 'construction_facilities', 'other', 'unknown'];
const sha = (t) => createHash('sha256').update(t).digest('hex');

// SHA-256 of the bodies served by main 6dd3190a (before this change), read through the real routes.
const MAIN = {
  // Changed deliberately on 16 and 17 Dec 2026: only the diversification entry (EUR 1,000 excluding applicable taxes,
  // 7 days from the completed questionnaire, invoice and bank transfer, prepayment intake disabled); see planner.test.js and diversification-gate.test.js.
  '/v1/reports/services': '36bd8cbc808dbe6abff271f52b1c5e132eadbc237504bada15cd82ac237bdfc6',
  '/v1/reports/questionnaire/component-manufacturing-study?intake=1': '1a64caa00ff4369bd51e5019b3ed311ec9c4735c3526d1dd7656ef8891a0680f',
  '/v1/reports/questionnaire/component-manufacturing-study': '14e2d67929f019e0ae6473e3eec7ed21ff6131183df364c725263777284f99a3',
  '/v1/reports/questionnaire/investment-thesis': '1a66df121dd9cca9113c00dad3cef5ee7351e3c3c761afb82f4071df6f8f7cc5',
  '/v1/reports/questionnaire/humanoid-adoption-assessment': '348077a20362e1a922164ce27ce99f4c56754e5810a86a4a497c5932d7399661',
};
const MAIN_INTEGRATION_INTAKE = 'e18aaa10289825f7b47e522d401bca1212d2fe031b926d0d8c7436fa4aa672aa';

test('the other forms, the transfer offer and the plan match their snapshots; the integration intake adds the sector, report audience and visual evidence', async () => {
  const ctx = await setup();
  for (const [path, hash] of Object.entries(MAIN)) {
    const r = await ctx.call('GET', path);
    assert.equal(r.status, 200, path);
    assert.equal(sha(await r.text()), hash, `${path} is byte-identical to main`);
  }
  assert.equal((await ctx.call('GET', '/v1/reports/questionnaire/investment-thesis?intake=1')).status, 404, 'the thesis still has no intake');
  const served = await (await ctx.call('GET', '/v1/reports/questionnaire/humanoid-adoption-assessment?intake=1')).json();
  assert.equal(served.version, INTAKE_VERSION);
  assert.equal(INTAKE_VERSION, '2026-12-01.1', 'the intake version is unchanged');
  assert.equal(QUESTIONNAIRE_VERSION, '2026-11-25.1', 'the paid legacy questionnaire version is unchanged');
  const ids = served.fields.map((f) => f.id);
  assert.equal(ids.indexOf('sector'), ids.indexOf('activity') + 1, 'grouped with the company details, after the main activity');
  const field = served.fields.find((f) => f.id === 'sector');
  assert.deepEqual({ label: field.label, kind: field.kind, required: field.required, section: field.section }, { label: 'Company sector', kind: 'select', required: false, section: 'Company and decision' });
  assert.deepEqual(field.options.map(([k]) => k), SECTORS);
  assert.deepEqual(COMPANY_SECTORS.map(([k]) => k), SECTORS);
  // Without the added intake fields, the served definition matches the original hash.
  const added = new Set(['sector', 'report_audience', 'site_photos', 'site_videos', 'visual_evidence_notes','uploaded_media_manifest','planning_role','planning_organisation','project_lead']);
  assert.equal(sha(JSON.stringify({ ...served, fields: served.fields.filter((f) => !added.has(f.id)) })), MAIN_INTEGRATION_INTAKE);
  for (const service of ['component-manufacturing-study']) assert.equal(intakeQuestionnaireFor(service).fields.some((f) => f.id === 'sector'), false);
  // The Planner model offers it in the case context (the same definition).
  const model = await (await ctx.call('GET', '/v1/planner/model')).json();
  assert.deepEqual(model.context_fields.find((f) => f.id === 'sector'), field);
});

test('validation: blank or one of the ten values; anything else is refused; earlier answers without it stay valid', () => {
  const base = Object.fromEntries(intakeQuestionnaireFor('humanoid-adoption-assessment').fields.filter((f) => f.required).map((f) => [f.id, f.kind === 'ack' ? true : f.kind === 'select' ? f.options[0][0] : f.kind === 'tasks' ? ['A task'] : 'Synthetic answer']));
  assert.equal(validateIntakeAnswers('humanoid-adoption-assessment', base, { final: true }).error, undefined, 'a complete answer set without the sector is valid');
  for (const v of SECTORS) assert.equal(validateIntakeAnswers('humanoid-adoption-assessment', { ...base, sector: v }, { final: true }).answers.sector, v);
  for (const v of ['', null, undefined]) {
    const r = validateIntakeAnswers('humanoid-adoption-assessment', { ...base, sector: v }, { final: true });
    assert.equal(r.error, undefined);
    assert.equal('sector' in r.answers, false, `${JSON.stringify(v)} is no answer`);
  }
  for (const v of ['Hospitality', 'hotel', 'general', 'HOSPITALITY', ' retail', ['retail'], 7, true, { sector: 'retail' }, '__proto__']) {
    const r = validateIntakeAnswers('humanoid-adoption-assessment', { ...base, sector: v }, { final: false });
    assert.deepEqual(r.problems, [{ field: 'sector', problem: 'not_an_option' }], JSON.stringify(v));
  }
  // The diversification intake and every legacy questionnaire do not know the field: it is dropped, never stored.
  assert.equal('sector' in validateIntakeAnswers('component-manufacturing-study', { sector: 'retail' }).answers, false);
  for (const s of ['humanoid-adoption-assessment', 'component-manufacturing-study']) assert.equal('sector' in validateAnswers(s, { sector: 'retail' }).answers, false);
});

test('the Planner context stores the sector, answers with the stored context, refuses an invalid value and keeps old cases valid', async () => {
  const ctx = await setup();
  // An existing case built without the field (as every case before this change).
  const o = await ownerWithCase(ctx, 'sector-owner@example.com', FIXTURES.healthcare);
  const before = (await getCase(ctx, o)).body;
  assert.equal('sector' in before.case.context, false);
  // Old cases stay valid: an unrelated edit is accepted with no sector.
  let r = await write(ctx, o, '', { context: { ...before.case.context, city: 'Example City' } });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal('sector' in r.body.context, false);
  // Adding it later, through the same context write.
  r = await write(ctx, o, '', { context: { ...before.case.context, city: 'Example City', sector: 'healthcare_care' } });
  assert.equal(r.status, 200);
  assert.equal(r.body.context.sector, 'healthcare_care', 'the response carries the stored context');
  let v = (await getCase(ctx, o)).body;
  assert.equal(v.case.context.sector, 'healthcare_care');
  assert.match(v.history[0].summary, /Context changed: Company sector/);
  // A partial write merges with what is stored, and the response says what was kept.
  r = await write(ctx, o, '', { context: { city: 'Other City' } });
  assert.equal(r.body.context.sector, 'healthcare_care');
  // Repeating the same value changes nothing and still names the stored context.
  const rev = o.revision;
  r = await write(ctx, o, '', { context: { sector: 'healthcare_care' } });
  assert.equal(r.body.unchanged, true);
  assert.equal(r.body.revision, rev);
  assert.equal(r.body.context.sector, 'healthcare_care');
  // Invalid values are refused and nothing changes.
  for (const bad of ['hotel', 'Hospitality', 42, ['retail']]) {
    r = await write(ctx, o, '', { context: { sector: bad } });
    assert.equal(r.status, 422, JSON.stringify(bad));
    assert.deepEqual(r.body.problems, [{ field: 'sector', problem: 'not_an_option' }]);
  }
  v = (await getCase(ctx, o)).body;
  assert.equal(v.case.context.sector, 'healthcare_care');
  assert.equal(v.case.revision, o.revision);
  // A stale revision changes nothing.
  r = await ctx.call('POST', `/v1/planner/cases/${o.caseId}`, { token: o.session, body: { revision: o.revision - 1, context: { sector: 'retail' } } });
  assert.equal(r.status, 409);
  assert.equal((await getCase(ctx, o)).body.case.context.sector, 'healthcare_care');
  // Blank clears it.
  r = await write(ctx, o, '', { context: { sector: '' } });
  assert.equal(r.status, 200);
  assert.equal('sector' in r.body.context, false);
  assert.equal('sector' in (await getCase(ctx, o)).body.case.context, false);
  // Another owner's case is untouched by all of this.
  const other = await ownerWithCase(ctx, 'sector-other@example.com', FIXTURES.agriculture);
  assert.equal('sector' in (await getCase(ctx, other)).body.case.context, false);
});

test('the standalone request accepts the sector, and the operator email names it', async () => {
  const ctx = await setup();
  const buyer = await signIn(ctx, 'sector-request@example.com');
  const q = (await (await ctx.call('POST', '/v1/reports/requests', { token: buyer.session, body: { service: 'humanoid-adoption-assessment' } })).json()).request;
  const answers = Object.fromEntries(intakeQuestionnaireFor('humanoid-adoption-assessment').fields.filter((f) => f.required).map((f) => [f.id, f.kind === 'ack' ? true : f.kind === 'select' ? f.options[0][0] : f.kind === 'tasks' ? ['A task'] : 'Synthetic answer']));
  let r = await ctx.call('POST', `/v1/reports/requests/${q.id}/draft`, { token: buyer.session, body: { answers: { ...answers, sector: 'not-a-sector' } } });
  assert.deepEqual(await r.json(), { saved: false, problems: [{ field: 'sector', problem: 'not_an_option' }] });
  r = await ctx.call('POST', `/v1/reports/requests/${q.id}/draft`, { token: buyer.session, body: { answers: { ...answers, sector: 'hospitality' } } });
  assert.equal((await r.json()).saved, true);
  assert.equal(JSON.parse((await ctx.db.prepare('SELECT draft_json FROM report_requests WHERE id = ?').bind(q.id).first()).draft_json).sector, 'hospitality');
  r = await ctx.call('POST', `/v1/reports/requests/${q.id}/submit`, { token: buyer.session, body: { answers: { ...answers, sector: 'hospitality' } } });
  assert.equal(r.status, 200);
  const stored = await ctx.db.prepare('SELECT answers_json, form_version FROM report_request_revisions WHERE request_id = ?').bind(q.id).first();
  assert.equal(JSON.parse(stored.answers_json).sector, 'hospitality');
  assert.equal(stored.form_version, INTAKE_VERSION);
  const mail = ctx.mailer.outbox.find((m) => m.to === 'javier@integrarobot.com' && m.subject.includes(q.id));
  assert.match(mail.text, /Company sector:\nHospitality\n/);
});

test('a case with a sector: diagnostic derivation, frozen submission and order carry it; the export holds the real answer', async () => {
  const ctx = await setup();
  const fixture = { ...FIXTURES.agriculture, context: { ...FIXTURES.agriculture.context, sector: 'agriculture_food' } };
  const o = await deliveredCase(ctx, 'sector-delivered@example.com', fixture, { sendWebhook, T0, operatorSignIn });
  const request = await ctx.db.prepare('SELECT * FROM report_requests WHERE case_id = ?').bind(o.caseId).first();
  const frozen = await ctx.db.prepare('SELECT answers_json FROM report_request_revisions WHERE request_id = ?').bind(request.id).first();
  assert.equal(JSON.parse(frozen.answers_json).sector, 'agriculture_food', 'the submitted revision holds the sector');
  const order = (await (await ctx.call('GET', `/v1/reports/orders/${o.orderId}`, { token: o.session })).json()).order;
  assert.equal(order.answers.sector, 'agriculture_food');
  const mail = ctx.mailer.outbox.find((m) => m.to === 'javier@integrarobot.com' && m.subject.includes(request.id));
  assert.match(mail.text, /Company sector:\nAgriculture & food\n/);
  // A later change of the case never rewrites the frozen revision.
  const r = await write(ctx, o, '', { context: { sector: 'retail' } });
  assert.equal(r.status, 200);
  assert.equal(JSON.parse((await ctx.db.prepare('SELECT answers_json FROM report_request_revisions WHERE request_id = ?').bind(request.id).first()).answers_json).sector, 'agriculture_food');
  assert.equal((await (await ctx.call('GET', `/v1/reports/orders/${o.orderId}`, { token: o.session })).json()).order.answers.sector, 'agriculture_food');
  // The owner's JSON export holds the real, current answer in the case context.
  const exported = await (await ctx.call('GET', `/v1/planner/cases/${o.caseId}/export.json`, { token: o.session })).json();
  assert.equal(exported.case.context.sector, 'retail');
});

test('a free case: the diagnostic derives the sector from the context; without one, nothing is added', async () => {
  const ctx = await setup();
  const o = await ownerWithCase(ctx, 'sector-free@example.com', FIXTURES.noRobots);
  let d = await (await ctx.call('POST', `/v1/planner/cases/${o.caseId}/diagnostic`, { token: o.session, body: {} })).json();
  assert.equal('sector' in d.derived, false);
  assert.deepEqual(d.problems, []);
  o.revision = (await getCase(ctx, o)).body.case.revision;
  await write(ctx, o, '', { context: { sector: 'retail' } });
  d = await (await ctx.call('GET', `/v1/planner/cases/${o.caseId}/diagnostic`, { token: o.session })).json();
  assert.equal(d.derived.sector, 'retail');
  assert.deepEqual(d.problems, []);
});
