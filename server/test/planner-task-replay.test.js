// Conceptual task replay in the Robot integration diagnostic (24 Dec 2026, review R1): every new release carries a scene
// or a justified absence; the scene binds by release key, exact title and exact configuration, never ambiguously; it is
// frozen when the release is issued, linked privately from the PDF and readable only by the owner of the case with its
// delivered diagnostic. Earlier releases keep their rules. Real routes; synthetic data only.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PDFDict, PDFDocument, PDFName } from 'pdf-lib';
import { setupLegacyDiagnostic as setup, sendWebhook, operatorSignIn, T0 } from './helpers.js';
import { FIXTURES, RELEASE_CONTENT, ownerWithCase, getCase, purchaseDiagnostic } from './planner-fixtures.js';
import { AUTOMATED_ABSENCE, EXAMPLES, replayUrl } from '../../simulators/assets/task-replay/model.mjs';
import { absenceChapter, renderAgenteReport, replayChapter } from '../src/planner/agente-report.js';
import { TASK_REPLAY_REQUIRED_FROM, validateRelease } from '../src/planner/release.js';
import { withReplayAbsence } from '../src/reports/automation.js';
import { releaseOutputSchema } from '../src/reports/output-schema.js';
import { palletisingDemo } from '../../tools/planner-demo.mjs';

const CONFIG = 'Six-axis cobot with vacuum gripper (synthetic configuration)';
const { task_replay_absence: ABSENCE, ...BASE } = RELEASE_CONTENT;
const CONTENT = { ...BASE, alternatives: [{ ...BASE.alternatives[0], configuration: CONFIG }, ...BASE.alternatives.slice(1)] };
// A fixed cobot station bound to the fixture's task priority and cobot alternative (synthetic geometry).
const SCENE = { ...structuredClone(EXAMPLES.station), task: { key: 'priorities[0]', title: 'Move full crates to pallets' }, option: { key: 'alternatives[0]', title: 'Palletising cobot cell', configuration: CONFIG } };
const ops = (ctx, op, method, path, body) => ctx.call(method, path, { token: op, body });
const links = (pdf) => pdf.getPages().flatMap((p) => p.node.Annots()?.asArray() ?? []).map((ref) => pdf.context.lookup(ref, PDFDict).lookup(PDFName.of('A'))?.lookup(PDFName.of('URI'))?.decodeText()).filter(Boolean);
const codes = (problems) => (problems ?? []).map((p) => p.problem).sort();

async function purchased(email) {
  const ctx = await setup();
  const a = await ownerWithCase(ctx, email, FIXTURES.agriculture);
  const op = (await operatorSignIn(ctx)).session;
  const { orderId } = await purchaseDiagnostic(ctx, a, op, { sendWebhook, T0 });
  const rel = (await (await ops(ctx, op, 'POST', `/v1/ops/planner/orders/${orderId}/release`, {})).json()).release;
  let revision = rel.draft_revision;
  const save = async (content) => { const r = await ops(ctx, op, 'POST', `/v1/ops/planner/releases/${rel.id}`, { draft_revision: revision, content }); const b = await r.json(); if (b.draft_revision) revision = b.draft_revision; return b; };
  const deliver = async (saved) => {
    const pdf = await (await ops(ctx, op, 'POST', `/v1/ops/planner/releases/${rel.id}/generate-pdf`, { draft_revision: revision })).json();
    return ops(ctx, op, 'POST', `/v1/ops/planner/releases/${rel.id}/deliver`, { content_sha256: saved.content_sha256, pdf_sha256: pdf.pdf?.sha256, delivery_note: 'PDF emailed (test).' });
  };
  return { ctx, a, op, rel, save, deliver };
}

test('a new release needs a scene or a justified absence, never both and never neither', async () => {
  const { ctx, rel, save, deliver } = await purchased('replay-required@example.com');
  assert.ok((await ctx.db.prepare('SELECT created_at FROM planner_releases WHERE id = ?').bind(rel.id).first()).created_at >= TASK_REPLAY_REQUIRED_FROM);
  let s = await save(CONTENT);
  assert.equal(s.complete, false);
  assert.ok(codes(s.problems).includes('required_scene_or_justified_absence'));
  const d = await deliver(s);
  assert.equal((await d.json()).delivered, false, 'neither: delivery refused');
  s = await save({ ...CONTENT, task_replay: SCENE, task_replay_absence: ABSENCE });
  assert.equal(s.saved, false);
  assert.deepEqual(codes(s.problems), ['scene_and_absence_both_present']);
  for (const [absence, problem] of [[{ reason: 'Too short', pending_measurements: ['Area'] }, 'required_at_least_20_characters'], [{ reason: ABSENCE.reason, pending_measurements: [] }, 'list_of_1_to_20_texts'], [{ ...ABSENCE, extra: 1 }, 'unknown_field']]) {
    s = await save({ ...CONTENT, task_replay_absence: absence });
    assert.equal(s.saved, false); assert.ok(codes(s.problems).includes(problem), problem);
  }
  // Review R2: an empty or blank value is never a justified absence, through the route or the isolated final validator.
  for (const empty of ['', '   ']) {
    s = await save({ ...CONTENT, task_replay_absence: empty });
    assert.ok(s.saved === false || s.complete === false, JSON.stringify(empty));
    assert.equal((await deliver(s)).status === 200, false);
    const v = validateRelease({ ...CONTENT, task_replay_absence: empty }, { final: true, requireReplay: true });
    assert.equal(v.error, 'invalid_release'); assert.ok(codes(v.problems).includes('required_scene_or_justified_absence'));
  }
  for (const empty of [{}, null]) assert.ok(codes(validateRelease({ ...CONTENT, task_replay_absence: empty }, { final: true, requireReplay: true }).problems).includes('required_scene_or_justified_absence'));
  assert.ok(codes(validateRelease({ ...CONTENT, task_replay: '' }, { final: true, requireReplay: true }).problems).includes('required_scene_or_justified_absence'));
  s = await save({ ...CONTENT, task_replay_absence: ABSENCE });
  assert.equal(s.complete, true, JSON.stringify(s.problems));
  assert.equal((await deliver(s)).status, 200);
});

test('releases created before the rule and issued releases keep their rules', async () => {
  const { ctx, a, op, rel, save, deliver } = await purchased('replay-earlier@example.com');
  await ctx.db.prepare('UPDATE planner_releases SET created_at = ? WHERE id = ?').bind(TASK_REPLAY_REQUIRED_FROM - 1, rel.id).run();
  const s = await save(CONTENT);
  assert.equal(s.complete, true, JSON.stringify(s.problems));
  assert.equal((await deliver(s)).status, 200);
  const bytes = new Uint8Array(await (await ctx.call('GET', `/v1/planner/cases/${a.caseId}/releases/${rel.id}/pdf`, { token: a.session })).arrayBuffer());
  assert.ok(!links(await PDFDocument.load(bytes)).some((u) => u.includes('/replay/')));
  const view = await (await ops(ctx, op, 'GET', `/v1/ops/planner/orders/${(await ctx.db.prepare('SELECT order_id FROM planner_releases WHERE id = ?').bind(rel.id).first()).order_id}`)).json();
  assert.ok(!JSON.stringify(view).includes('required_scene_or_justified_absence'));
  // An issued release is never re-checked against the new rule.
  assert.equal(validateRelease(CONTENT, { final: true }).error, undefined);
});

test('binding: release key, exact title and exact configuration; ambiguity and mismatches are refused', async () => {
  const { save } = await purchased('replay-binding@example.com');
  const cases = [
    [{ ...SCENE, task: 'Move full crates to pallets' }, null, 'required_in_scene'],
    [{ ...SCENE, task: { key: 'priorities[3]', title: SCENE.task.title } }, null, 'not_a_task_of_this_release'],
    [{ ...SCENE, task: { key: 'priorities[0]', title: 'Move full crates' } }, null, 'does_not_match_the_task_at_this_key'],
    [{ ...SCENE, option: { ...SCENE.option, key: 'alternatives[1]' } }, null, 'does_not_match_the_alternative_at_this_key'],
    [{ ...SCENE, option: { ...SCENE.option, configuration: 'Another configuration' } }, null, 'does_not_match_the_alternative_configuration'],
    [SCENE, { alternatives: BASE.alternatives }, 'alternative_has_no_exact_configuration'],
    [SCENE, { priorities: [...CONTENT.priorities, { task: '  move FULL crates to pallets ', priority: 'low', rationale: 'Duplicate (synthetic).' }] }, 'ambiguous_task_title_in_release'],
    [SCENE, { alternatives: [...CONTENT.alternatives, { title: 'Palletising cobot cell', approach: 'cobot', configuration: CONFIG, constraints: 'Duplicate (synthetic).', quote_basis: 'unknown' }] }, 'ambiguous_alternative_title_in_release'],
    [{ ...SCENE, robot_class: 'industrial_robot' }, null, 'does_not_match_the_option_approach'],
  ];
  for (const [scene, patch, problem] of cases) {
    const s = await save({ ...CONTENT, ...(patch ?? {}), task_replay: scene });
    assert.ok(codes(s.problems).includes(problem), `${problem}: got ${codes(s.problems)}`);
    assert.ok(s.saved === false || s.complete === false, problem);
  }
  const ok = await save({ ...CONTENT, task_replay: SCENE });
  assert.equal(ok.complete, true, JSON.stringify(ok.problems));
});

test('a bound scene is frozen at delivery, linked privately from the PDF and private to the owner', async () => {
  const { ctx, a, op, rel, save, deliver } = await purchased('replay-owner@example.com');
  const bad = await save({ ...CONTENT, task_replay: { ...SCENE, cycle_time_s: 9 } });
  assert.equal(bad.saved, false); assert.deepEqual(codes(bad.problems), ['unknown_field']);
  const saved = await save({ ...CONTENT, task_replay: SCENE });
  assert.equal(saved.complete, true, JSON.stringify(saved.problems));
  const d = await deliver(saved);
  assert.equal(d.status, 200, await d.clone().text());

  const own = await ctx.call('GET', `/v1/planner/cases/${a.caseId}/releases/${rel.id}`, { token: a.session });
  assert.equal(own.status, 200);
  const frozen = (await own.json()).release.content.task_replay;
  assert.deepEqual(frozen.task, SCENE.task); assert.deepEqual(frozen.option, SCENE.option);
  const view = (await getCase(ctx, a)).body;
  assert.equal(view.releases.find((r) => r.id === rel.id).has_task_replay, true);

  const again = await ops(ctx, op, 'POST', `/v1/ops/planner/releases/${rel.id}`, { draft_revision: saved.draft_revision, content: { ...CONTENT, task_replay: { ...SCENE, notes: 'changed' } } });
  assert.notEqual(again.status, 200);
  await assert.rejects(ctx.db.prepare("UPDATE planner_releases SET content_json = '{}' WHERE id = ?").bind(rel.id).run(), /planner_release_issued/);
  const option = view.items.find((i) => i.kind === 'option' && i.data.title === SCENE.option.title);
  const edit = await ctx.call('POST', `/v1/planner/cases/${a.caseId}/items/${option.id}`, { token: a.session, body: { revision: view.case.revision, data: { ...option.data, title: 'Renamed by the owner', configuration: 'Changed by the owner' } } });
  assert.equal(edit.status, 200, await edit.clone().text());
  const after = (await (await ctx.call('GET', `/v1/planner/cases/${a.caseId}/releases/${rel.id}`, { token: a.session })).json()).release.content.task_replay;
  assert.deepEqual(after, frozen);

  const bytes = new Uint8Array(await (await ctx.call('GET', `/v1/planner/cases/${a.caseId}/releases/${rel.id}/pdf`, { token: a.session })).arrayBuffer());
  const uris = links(await PDFDocument.load(bytes));
  assert.ok(uris.includes(replayUrl(a.caseId, rel.id, 'en')));
  assert.ok(uris.includes(`https://whyhumanoid.com/app/#planner/${a.caseId}/diagnostic`));
  assert.ok(uris.every((u) => !/[?&](length|width|x|z|reach)=/.test(u)), 'no geometry in any link');

  const b = await ownerWithCase(ctx, 'replay-other@example.com', FIXTURES.agriculture);
  for (const path of [`/v1/planner/cases/${a.caseId}/releases/${rel.id}`, `/v1/planner/cases/${b.caseId}/releases/${rel.id}`, `/v1/planner/cases/${a.caseId}/releases/${rel.id}/pdf`]) {
    const r = await ctx.call('GET', path, { token: b.session });
    assert.ok([403, 404].includes(r.status), `${path} ${r.status}`);
    assert.doesNotMatch(await r.text(), /task_replay|Palletising cobot cell/);
  }
  assert.equal((await ctx.call('GET', `/v1/planner/cases/${a.caseId}/releases/${rel.id}`)).status, 401);
  const secondId = (await (await ctx.call('POST', '/v1/planner/cases', { token: a.session, body: { name: 'Second case', objective: 'No diagnostic yet' } })).json()).case.id;
  const other = await ctx.call('GET', `/v1/planner/cases/${secondId}/releases/${rel.id}`, { token: a.session });
  assert.ok([403, 404].includes(other.status));
  assert.doesNotMatch(await other.text(), /task_replay/);
});

test('the autonomous flow never writes a scene: it states the justified absence, and the model is never asked for either', () => {
  const generated = withReplayAbsence({ ...CONTENT, task_replay: SCENE });
  assert.equal(generated.task_replay, undefined);
  assert.deepEqual(generated.task_replay_absence, AUTOMATED_ABSENCE);
  assert.equal(validateRelease(generated, { final: true, requireReplay: true }).error, undefined);
  const schema = releaseOutputSchema({});
  assert.ok(!('task_replay' in schema.properties) && !('task_replay_absence' in (schema.properties ?? {})));
});

test('PDF chapters in English and Spanish: scene with its private link, or the justified absence; nothing without either', async () => {
  const { scope, content } = structuredClone(palletisingDemo);
  const scene = { ...structuredClone(EXAMPLES.transfer), task: { key: 'priorities[0]', title: content.priorities[0].task } };
  const render = async (language, extra) => {
    const pdf = await PDFDocument.load(await renderAgenteReport({ scope: { ...scope, answers: { ...scope.answers, report_language: language } }, content: { ...content, ...extra }, caseId: 'case_synthetic', releaseId: 'rel_synthetic', date: '2026-12-24' }));
    return { pages: pdf.getPageCount(), uris: links(pdf) };
  };
  const en = await render('en', { task_replay: scene }), es = await render('es', { task_replay: scene }), none = await render('en', {}), absent = await render('es', { task_replay_absence: AUTOMATED_ABSENCE });
  assert.ok(en.uris.includes(replayUrl('case_synthetic', 'rel_synthetic', 'en')));
  assert.ok(es.uris.includes(replayUrl('case_synthetic', 'rel_synthetic', 'es')));
  assert.ok(!none.uris.some((u) => u.includes('/replay/')) && !absent.uris.some((u) => u.includes('/replay/')));
  assert.ok(en.pages > none.pages && absent.pages >= none.pages);
  const chES = absenceChapter(AUTOMATED_ABSENCE, 'es'), chEN = absenceChapter(AUTOMATED_ABSENCE, 'en');
  assert.equal(chES.title, 'Simulación conceptual de la tarea: no incluida'); assert.equal(chEN.title, 'Conceptual task simulation: not included');
  assert.match(chES.items[1][1], /^1\. Floor area/);
  const sc = replayChapter(scene, { caseId: 'case_synthetic', releaseId: 'rel_synthetic', language: 'es' });
  assert.ok(sc.items.some((i) => Array.isArray(i) && i[0] === 'Configuración' && i[1] === scene.option.configuration));
  assert.doesNotMatch(JSON.stringify([chES, chEN, sc]), /—|crucial/i);
});
