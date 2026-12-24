// Conceptual task replay in the Robot integration diagnostic (24 Dec 2026): the scene is validated with the shared contract,
// bound to one task priority and one alternative of the release, frozen when the release is issued, linked privately
// from the PDF and readable only by the owner of the case with its delivered diagnostic. Real routes; synthetic data only.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PDFDict, PDFDocument, PDFName } from 'pdf-lib';
import { setupLegacyDiagnostic as setup, signIn, sendWebhook, operatorSignIn, T0 } from './helpers.js';
import { FIXTURES, RELEASE_CONTENT, ownerWithCase, getCase, purchaseDiagnostic } from './planner-fixtures.js';
import { EXAMPLES, replayUrl } from '../../simulators/assets/task-replay/model.mjs';
import { renderAgenteReport } from '../src/planner/agente-report.js';
import { palletisingDemo } from '../../tools/planner-demo.mjs';

// A fixed cobot station bound to the fixture's task priority and cobot alternative (synthetic geometry).
const SCENE = { ...structuredClone(EXAMPLES.station), task: 'Move full crates to pallets', option: 'Palletising cobot cell' };
const ops = (ctx, op, method, path, body) => ctx.call(method, path, { token: op, body });
const links = (pdf) => pdf.getPages().flatMap((p) => p.node.Annots()?.asArray() ?? []).map((ref) => pdf.context.lookup(ref, PDFDict).lookup(PDFName.of('A'))?.lookup(PDFName.of('URI'))?.decodeText()).filter(Boolean);

async function releaseWith(ctx, op, orderId, content) {
  const rel = (await (await ops(ctx, op, 'POST', `/v1/ops/planner/orders/${orderId}/release`, {})).json()).release;
  const r = await ops(ctx, op, 'POST', `/v1/ops/planner/releases/${rel.id}`, { draft_revision: rel.draft_revision, content });
  return { rel, status: r.status, body: await r.json() };
}

test('a release scene is validated, bound to its task and option, frozen at delivery and linked privately from the PDF', async () => {
  const ctx = await setup();
  const a = await ownerWithCase(ctx, 'replay-owner@example.com', FIXTURES.agriculture);
  const op = (await operatorSignIn(ctx)).session;
  const { orderId } = await purchaseDiagnostic(ctx, a, op, { sendWebhook, T0 });

  // Invalid values are refused, never clamped; an invented field (a cycle time) is refused as unknown.
  const bad = await releaseWith(ctx, op, orderId, { ...RELEASE_CONTENT, task_replay: { ...SCENE, cycle_time_s: 9, envelope: { reach: 9, clearance: 0.1 } } });
  assert.equal(bad.body.saved, false);
  assert.deepEqual(bad.body.problems.map((p) => `${p.field}:${p.problem}`).sort(), ['task_replay.cycle_time_s:unknown_field', 'task_replay.envelope.reach:out_of_range']);

  // A scene that names another task or an option of another robot class saves as a draft but cannot be delivered.
  const rel = bad.rel;
  let s = await ops(ctx, op, 'POST', `/v1/ops/planner/releases/${rel.id}`, { draft_revision: rel.draft_revision, content: { ...RELEASE_CONTENT, task_replay: { ...SCENE, task: 'Sort fruit by size', robot_class: 'industrial_robot' } } });
  let saved = await s.json();
  assert.equal(saved.saved, true); assert.equal(saved.complete, false);
  assert.deepEqual(saved.problems.map((p) => p.problem).sort(), ['does_not_match_the_option_approach', 'not_a_task_of_this_release']);
  s = await ops(ctx, op, 'POST', `/v1/ops/planner/releases/${rel.id}`, { draft_revision: saved.draft_revision, content: { ...RELEASE_CONTENT, task_replay: SCENE } });
  saved = await s.json();
  assert.equal(saved.complete, true, JSON.stringify(saved.problems));
  const pdf = await (await ops(ctx, op, 'POST', `/v1/ops/planner/releases/${rel.id}/generate-pdf`, { draft_revision: saved.draft_revision })).json();
  const d = await ops(ctx, op, 'POST', `/v1/ops/planner/releases/${rel.id}/deliver`, { content_sha256: saved.content_sha256, pdf_sha256: pdf.pdf.sha256, delivery_note: 'PDF emailed (test).' });
  assert.equal(d.status, 200, await d.clone().text());

  // The owner reads the frozen scene; the case view flags the release.
  const own = await ctx.call('GET', `/v1/planner/cases/${a.caseId}/releases/${rel.id}`, { token: a.session });
  assert.equal(own.status, 200);
  const frozen = (await own.json()).release.content.task_replay;
  assert.equal(frozen.task, SCENE.task); assert.equal(frozen.option, SCENE.option); assert.deepEqual(frozen.envelope, SCENE.envelope);
  const view = (await getCase(ctx, a)).body;
  assert.equal(view.releases.find((r) => r.id === rel.id).has_task_replay, true);

  // Frozen: the issued release refuses further drafts and the database refuses direct changes.
  const again = await ops(ctx, op, 'POST', `/v1/ops/planner/releases/${rel.id}`, { draft_revision: saved.draft_revision, content: { ...RELEASE_CONTENT, task_replay: { ...SCENE, notes: 'changed' } } });
  assert.notEqual(again.status, 200);
  await assert.rejects(ctx.db.prepare("UPDATE planner_releases SET content_json = '{}' WHERE id = ?").bind(rel.id).run(), /planner_release_issued/);
  // Owner edits of the seeded option do not change the frozen scene.
  const option = view.items.find((i) => i.kind === 'option' && i.data.title === SCENE.option);
  const edit = await ctx.call('POST', `/v1/planner/cases/${a.caseId}/items/${option.id}`, { token: a.session, body: { revision: view.case.revision, data: { ...option.data, title: 'Renamed by the owner' } } });
  assert.equal(edit.status, 200, await edit.clone().text());
  const after = (await (await ctx.call('GET', `/v1/planner/cases/${a.caseId}/releases/${rel.id}`, { token: a.session })).json()).release.content.task_replay;
  assert.deepEqual(after, frozen);

  // The PDF links once to the private replay of this release, and still to the case.
  const bytes = new Uint8Array(await (await ctx.call('GET', `/v1/planner/cases/${a.caseId}/releases/${rel.id}/pdf`, { token: a.session })).arrayBuffer());
  const uris = links(await PDFDocument.load(bytes));
  assert.equal(uris.filter((u) => u === replayUrl(a.caseId, rel.id, 'en')).length >= 1, true);
  assert.ok(uris.includes(`https://whyhumanoid.com/app/#planner/${a.caseId}/diagnostic`));
  assert.ok(uris.every((u) => !/[?&](length|width|x|z)=/.test(u)), 'no geometry in any link');

  // Negative access: another account, a signed-out request, and a case of the same owner without a delivered diagnostic.
  const b = await ownerWithCase(ctx, 'replay-other@example.com', FIXTURES.agriculture);
  for (const path of [`/v1/planner/cases/${a.caseId}/releases/${rel.id}`, `/v1/planner/cases/${b.caseId}/releases/${rel.id}`, `/v1/planner/cases/${a.caseId}/releases/${rel.id}/pdf`]) {
    const r = await ctx.call('GET', path, { token: b.session });
    assert.ok([403, 404].includes(r.status), `${path} ${r.status}`);
    assert.doesNotMatch(await r.text(), /task_replay|Palletising cobot cell/);
  }
  const anon = await ctx.call('GET', `/v1/planner/cases/${a.caseId}/releases/${rel.id}`);
  assert.equal(anon.status, 401);
  const second = await ctx.call('POST', '/v1/planner/cases', { token: a.session, body: { name: 'Second case', objective: 'No diagnostic yet' } });
  const secondId = (await second.json()).case.id;
  const other = await ctx.call('GET', `/v1/planner/cases/${secondId}/releases/${rel.id}`, { token: a.session });
  assert.ok([403, 404].includes(other.status));
  assert.doesNotMatch(await other.text(), /task_replay/);
});

test('the PDF chapter is written in the report language with its private link; without a scene nothing is added', async () => {
  const { scope, content } = structuredClone(palletisingDemo);
  const scene = { ...structuredClone(EXAMPLES.transfer), task: content.priorities[0].task, option: content.alternatives[0].title };
  const count = async (language, withScene) => {
    const pdf = await PDFDocument.load(await renderAgenteReport({ scope: { ...scope, answers: { ...scope.answers, report_language: language } }, content: withScene ? { ...content, task_replay: scene } : content, caseId: 'case_synthetic', releaseId: 'rel_synthetic', date: '2026-12-24' }));
    return { pages: pdf.getPageCount(), uris: links(pdf) };
  };
  const en = await count('en', true), es = await count('es', true), none = await count('en', false);
  assert.ok(en.uris.includes(replayUrl('case_synthetic', 'rel_synthetic', 'en')));
  assert.ok(es.uris.includes(replayUrl('case_synthetic', 'rel_synthetic', 'es')));
  assert.ok(!none.uris.some((u) => u.includes('/replay/')));
  assert.ok(en.pages > none.pages);
});
