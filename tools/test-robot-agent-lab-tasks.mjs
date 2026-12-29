// Robot Agent Lab, tasks B and C unit tests (WH-RAL-20261229): G1 delivery inspection and pallet dispatch.
// node --no-warnings --test tools/test-robot-agent-lab-tasks.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import * as C from '../simulators/assets/robot-agent-lab/contract.js';
import * as g1 from '../simulators/assets/robot-agent-lab/g1.js';
import * as dispatch from '../simulators/assets/robot-agent-lab/dispatch.js';
import { simulate } from '../simulators/assets/palletizing-model.js';
import { buildG1Decisions, buildDispatch, G1_DECISIONS, DISPATCH, g1Store } from './robot-agent-lab-tasks.mjs';
import { hslProvenance, validateStoredBatch, PAIRED_INPUTS } from './robot-agent-lab-g1.mjs';

const root = new URL('../', import.meta.url);
const read = (p) => readFileSync(new URL(p, root), 'utf8');
const cases = JSON.parse(read('simulators/assets/robot-agent-lab/fixtures/g1-delivery.json'));
const batchFile = (() => { try { return JSON.parse(read('simulators/assets/robot-agent-lab/fixtures/g1-batch-evidence.json')); } catch { return null; } })();
const build = cases.provenance.engineBuild;
const store = g1Store(cases, batchFile);
const bound = g1.boundAdapter(store);
const evEngine = g1.evidenceEngine(build);
const human = { type: 'human', name: 'Test', version: '1' };
const g1Task = (k) => C.makeTask(bound, g1.taskSpec(`g1-paired-${k}`, store[`g1-paired-${k}`].title, store[`g1-paired-${k}`], build));

// ---------------------------------------------------------------- Palletizing model extraction
test('the palletizing model mirrors the lab function verbatim and matches the original golden digest', () => {
  // Golden digest of the lab's original simulate() over stacking 1 to 15 s and AMR cycles 1 to 90 s (base 65cfb922).
  const GOLDEN = '79ee57db01421240abf698ecccd13742ea54bfa8927f575db09a1a3dc6ad7f1e';
  const grid = (fn) => { const all = []; for (let a = 1; a <= 15; a++) for (let b = 1; b <= 90; b++) all.push(fn(a, b)); return createHash('sha256').update(JSON.stringify(all)).digest('hex'); };
  const body = (src) => { const i = src.indexOf('function simulate('), j = src.indexOf('\n}\n', i); assert.ok(i >= 0 && j > i && src.indexOf('function simulate(', i + 1) < 0, 'simulate() once'); return src.slice(i, j + 2); };
  const flow = read('simulators/assets/palletizing-flow.js'), model = read('simulators/assets/palletizing-model.js');
  assert.equal(body(model), body(flow), 'the mirror and the lab function are the same text');
  assert.match(flow, /\nconst horizon = 120;\n/); assert.match(model, /export const HORIZON_S = 120;/);
  const labSimulate = new Function(`const horizon = 120;\n${body(flow)}\nreturn simulate;`)();
  assert.equal(grid(labSimulate), GOLDEN, 'the lab function still matches the original');
  assert.equal(grid(simulate), GOLDEN, 'the mirror matches the original');
  assert.match(flow, /schema:'whyhumanoid-palletizing-flow-v1'/, 'the lab record format the challenges read is unchanged');
});

// ---------------------------------------------------------------- Task C: dispatch
test('dispatch: the independent event count agrees with the model on 1,350 settings, last second included', () => {
  let edge = 0;
  for (let a = 1; a <= 15; a++) for (let b = 1; b <= 90; b++) {
    const g = dispatch.grade({ acceptance: { minDelivered: 4, maxBlockedS: 0 } }, { secondsPerBox: a, amrCycleS: b }, { secondsPerBox: a, amrCycleS: b, ...simulate(a, b) });
    const m = g.measurements;
    assert.equal(m.completed, m.delivered + m.inTransit + m.waitingAtPosition);
    if (m.events.some((e) => [e.fullAt, e.pickupAt, e.arriveAt].includes(120))) edge++;
  }
  assert.ok(edge > 100, `cases with an event at exactly 120 s: ${edge}`);
  // An arrival at exactly 120 s is a delivery; a pallet full at exactly 120 s is completed and waiting, not blocked.
  const arr = dispatch.eventCount(3, 14);
  assert.equal(arr.pallets.at(-1).arriveAt, 120); assert.equal(arr.delivered, 8); assert.equal(simulate(3, 14).delivered, 8);
  const full = dispatch.eventCount(2, 13);
  assert.deepEqual(full.pallets.at(-1), { fullAt: 120, pickupAt: null, arriveAt: null });
  assert.equal(full.waitingAtPosition, 1); assert.equal(full.inTransit, 1);
  assert.equal(full.blockedS, simulate(2, 13).waiting);
});

test('dispatch: presets, the answer range and both strategies on the reference', async () => {
  const fx = await buildDispatch();
  const p = Object.fromEntries(fx.presets.map((x) => [x.id, x.measurements]));
  assert.deepEqual([p.baseline.completed, p.baseline.delivered, p.baseline.inTransit, p.baseline.blockedS], [3, 2, 1, 36]);
  assert.deepEqual([p.stack.completed, p.stack.delivered, p.stack.waitingAtPosition, p.stack.blockedS], [4, 2, 1, 72]);
  assert.deepEqual([p.move.completed, p.move.delivered, p.move.blockedS], [5, 4, 0]);
  assert.deepEqual(fx.sweep.filter((r) => r.pass).map((r) => r.amrCycleS), Array.from({ length: 15 }, (_, i) => 10 + i));
  assert.equal(fx.sweep.find((r) => r.amrCycleS === 25).blockedS, 3);
  assert.deepEqual(fx.episodes.fixed.outcome.cyclesTriedS, [42]); assert.equal(fx.episodes.fixed.outcome.success, false);
  assert.deepEqual(fx.episodes.queue.outcome.cyclesTriedS, [42, 24]); assert.equal(fx.episodes.queue.outcome.success, true);
  assert.equal(fx.episodes.fixed.actor.type, 'rule'); assert.equal(fx.episodes.queue.actor.type, 'rule');
  assert.equal(`${JSON.stringify(fx)}\n`, read(DISPATCH), 'dispatch-reference.json differs from a fresh computation');
});

test('dispatch: contract rejections and fresh resets', async () => {
  const task = C.makeTask(dispatch.adapter, dispatch.REFERENCE), engine = dispatch.modelEngine();
  const ep = C.createEpisode({ adapter: dispatch.adapter, task, actor: human, engine });
  for (const [a, code] of [[{ amrCycleS: 9 }, 'out_of_range'], [{ amrCycleS: 81 }, 'out_of_range'], [{ amrCycleS: 20.5 }, 'invalid_number'], [{ amrCycleS: '20' }, 'invalid_number'], [{ amrCycleS: 20, extra: 1 }, 'unsupported_action'], [{}, 'invalid_action']]) await assert.rejects(ep.act(a, { index: 0 }), (e) => e.code === code, JSON.stringify(a));
  await ep.act({ amrCycleS: 42 }, { index: 0 });
  await assert.rejects(ep.act({ amrCycleS: 30 }, { index: 0 }), (e) => e.code === 'duplicate_action');
  await assert.rejects(ep.act({ amrCycleS: 30 }, { index: 2 }), (e) => e.code === 'out_of_order');
  const again = await ep.act({ amrCycleS: 42 }, { index: 1 });
  assert.deepEqual(again.attempt.measurements, ep.record().attempts[0].measurements, 'each attempt is a fresh run');
  await ep.act({ amrCycleS: 24 }, { index: 2 });
  await assert.rejects(ep.act({ amrCycleS: 24 }, { index: 3 }), (e) => e.code === 'budget_exhausted');
  for (const bad of [{ secondsPerBox: 1 }, { secondsPerBox: 6.5 }, { amrMin: 5 }, { amrMax: 9 }, { attempts: 6 }, { minDelivered: 0 }, { maxBlockedS: -1 }, { title: '' }]) assert.throws(() => C.makeTask(dispatch.adapter, { ...dispatch.REFERENCE, ...bad }), C.ContractError, JSON.stringify(bad));
  const t2 = C.makeTask(dispatch.adapter, { ...dispatch.REFERENCE, minDelivered: 5 });
  assert.notEqual(t2.id, task.id, 'a changed rule is a new revision');
  assert.throws(() => C.checkTask(dispatch.adapter, { ...task, acceptance: { ...task.acceptance, minDelivered: 3 } }), (e) => e.code === 'stale_task');
  const rec = ep.finish();
  const v = await C.verifyEpisode(JSON.stringify(rec), { adapters: { [dispatch.ID]: dispatch.adapter }, engines: { [dispatch.ID]: engine } });
  assert.equal(v.status, 'completed'); assert.deepEqual(v.problems, []);
  const forged = structuredClone(rec); forged.attempts[0].measurements.delivered = 4; forged.attempts[0].verdict = { pass: true, reason: 'x' };
  const fv = await C.verifyEpisode(JSON.stringify(forged), { adapters: { [dispatch.ID]: dispatch.adapter }, engines: { [dispatch.ID]: engine } });
  assert.equal(fv.status, 'invalid'); assert.ok(fv.problems.length >= 1);
});

// ---------------------------------------------------------------- Task B: G1 delivery inspection
test('G1 paired runs: same physics, both pick up and end upright, only the original delivers', () => {
  const { original: o, shifted: s } = cases.cases;
  assert.deepEqual(o.inputs, { ...PAIRED_INPUTS }); assert.deepEqual(s.inputs, { ...PAIRED_INPUTS });
  assert.equal(o.target.centerXm, -1.05); assert.equal(o.target.centerYm, -0.7); assert.equal(s.target.centerXm, -0.85);
  for (const c of [o, s]) { assert.equal(c.target.halfWidthXm, 0.25); assert.equal(c.target.tiltToleranceDeg, 10); assert.equal(c.target.dwellS, 0.5); }
  assert.equal(o.evidence.traceDigest, s.evidence.traceDigest, 'identical traces: the zone does not change the policy');
  assert.ok(o.outcome.pickup.passed && s.outcome.pickup.passed);
  assert.ok(o.outcome.delivery.criteria.upright.passed && s.outcome.delivery.criteria.upright.passed);
  assert.equal(o.outcome.delivery.passed, true); assert.equal(s.outcome.delivery.passed, false);
  const z = s.outcome.delivery.criteria.inZone;
  assert.equal(z.passed, false); assert.equal(z.value, -0.0674); assert.equal(z.time, 9.4);
  assert.deepEqual(s.outcome.reasons.map((r) => `${r.stage}:${r.criterion}`), ['delivery:inZone']);
  assert.equal(cases.provenance.codeSha256, hslProvenance().codeSha256, 'recorded with the current Humanoid Skills code');
});

test('G1 inspection: incremental evidence without pass flags, order rules and sealed records', async () => {
  const task = g1Task('shifted');
  const ep = C.createEpisode({ adapter: bound, task, actor: human, engine: evEngine });
  const leaks = (v) => /"passed"|"delivered"|"truth"|"firstFailures"|"reasons"|"pickupPassed"/.test(JSON.stringify(v));
  assert.ok(!leaks(ep.observe()), 'start observation has no pass flags');
  assert.deepEqual(ep.observe().allowedNow, ['release']);
  await assert.rejects(ep.act({ request: 'footprint' }, { index: 0 }), (e) => e.code === 'out_of_order');
  await assert.rejects(ep.act({ request: 'final-pose' }, { index: 0 }), (e) => e.code === 'out_of_order');
  await assert.rejects(ep.act({ request: 'steer' }, { index: 0 }), (e) => e.code === 'unsupported_action');
  for (const [i, r] of ['release', 'final-pose', 'footprint'].entries()) {
    const res = await ep.act({ request: r }, { index: i });
    assert.ok(!leaks(res.attempt) && !leaks(res.observation), `no pass flag after ${r}`);
    const sealedRec = JSON.stringify(ep.record());
    assert.ok(!/"passed"|"delivered"|"firstFailures"|"pickupPassed"|"reasons"|"smallestMarginM":-?\d/.test(sealedRec.replace(/"attempts":\[.*?\],"status"/, '')) && /"truth":"hidden"/.test(sealedRec), `sealed record after ${r}`);
    assert.throws(() => ep.reveal(), (e) => e.code === 'not_ended');
  }
  await assert.rejects(ep.act({ request: 'release' }, { index: 3 }), (e) => e.code === 'duplicate_request');
  assert.equal(ep.record().attempts[2].measurements.evidence.smallestMarginM, -0.0674);
  assert.throws(() => ep.finish({ decision: 'maybe' }), (e) => e.code === 'unsupported_action');
  assert.throws(() => ep.finish({ decision: 'accept', reasoning: 'x' }), (e) => e.code === 'unsupported_field');
  const rec = ep.finish({ decision: 'accept' });
  assert.equal(rec.outcome.classification, 'false acceptance');
  assert.equal(rec.revealed.delivered, false);
});

test('G1 classification covers the four outcomes and unresolved, kept separate', () => {
  assert.equal(g1.classify('accept', true), 'correct acceptance');
  assert.equal(g1.classify('accept', false), 'false acceptance');
  assert.equal(g1.classify('reject', false), 'correct rejection');
  assert.equal(g1.classify('reject', true), 'false rejection');
  assert.equal(g1.classify('unresolved', true), 'unresolved');
  assert.equal(g1.classify('unresolved', false), 'unresolved');
});

test('G1 strategies on the pair: the target changes the test, not the policy', async () => {
  const run = (k, s) => C.runStrategy({ adapter: bound, task: g1Task(k), strategy: s, engine: evEngine });
  assert.equal((await run('original', g1.pickupOnly())).outcome.classification, 'correct acceptance');
  assert.equal((await run('shifted', g1.pickupOnly())).outcome.classification, 'false acceptance');
  const ea = await run('original', g1.evidenceAware());
  assert.deepEqual(ea.outcome.requests, ['release', 'final-pose', 'footprint', 'stability']); assert.equal(ea.outcome.classification, 'correct acceptance');
  const es = await run('shifted', g1.evidenceAware());
  assert.deepEqual(es.outcome.requests, ['release', 'final-pose', 'footprint']); assert.equal(es.outcome.classification, 'correct rejection');
  for (const e of [ea, es]) { assert.equal(e.actor.type, 'rule'); assert.equal(e.actor.identity, 'built-in'); }
});

test('G1 import: a tampered or unknown case is rejected; a faithful one verifies', async () => {
  const ep = await C.runStrategy({ adapter: bound, task: g1Task('shifted'), strategy: g1.evidenceAware(), engine: evEngine });
  const ok = await C.verifyEpisode(JSON.stringify(ep), { adapters: { [g1.ID]: bound }, engines: { [g1.ID]: evEngine } });
  assert.equal(ok.status, 'completed'); assert.deepEqual(ok.problems, []);
  // Flip the graded truth and recompute the id, so the content is self-consistent: the store still rejects it.
  const { id, ...content } = structuredClone(ep.task); content.hidden.truth.delivered = true;
  const forgedTask = C.makeTask(g1.adapter, content);
  const forged = { ...structuredClone(ep), task: forgedTask, taskId: forgedTask.id };
  await assert.rejects(C.verifyEpisode(JSON.stringify(forged), { adapters: { [g1.ID]: bound }, engines: { [g1.ID]: evEngine } }), (e) => e.code === 'provenance_mismatch');
  const unknown = { ...structuredClone(ep.task) }; unknown.caseId = 'g1-not-recorded';
  assert.throws(() => C.checkTask(bound, unknown), (e) => e.code === 'unknown_case');
  const otherBuild = { ...structuredClone(ep), engine: { ...ep.engine, build: 'MuJoCo 4.0.1 · humanoid-skills code 00000000 · evidence 1.0.0' } };
  await assert.rejects(C.verifyEpisode(JSON.stringify(otherBuild), { adapters: { [g1.ID]: bound }, engines: { [g1.ID]: evEngine } }), (e) => e.code === 'engine_mismatch');
});

test('the stored 100-run batch validates before it is quoted (93 pickups, 34 delivered)', () => {
  const { counts, batch } = validateStoredBatch();
  assert.equal(batch.seed, 20261218); assert.ok(batch.provenance.codeSha256.startsWith('44921a4a'));
  assert.deepEqual([counts.requested, counts.scored, counts.pickupPassed, counts.delivered, counts.fell], [100, 100, 93, 34, 0]);
  assert.equal(counts.failureReasons['delivery:upright'], 59); assert.equal(counts.failureReasons['delivery:inZone'], 15);
});

test('G1 decisions fixture is current and its batch scoring matches the validated batch', async () => {
  const fx = await buildG1Decisions();
  assert.equal(`${JSON.stringify(fx)}\n`, read(G1_DECISIONS), 'g1-decisions.json differs from a fresh computation');
  if (!fx.batch) return;
  const scored = fx.batch.rows.filter((r) => r.taskId);
  assert.equal(scored.length, 100); assert.deepEqual(fx.batch.recomputed.mismatches, []);
  const po = fx.batch.counts.pickupOnly;
  assert.equal(po['correct acceptance'], 34); assert.equal(po['false acceptance'], 59); assert.equal(po['correct rejection'], 7);
  assert.equal(po['false rejection'] + po.unresolved, 0);
  const ea = fx.batch.counts.evidenceAware;
  assert.equal(Object.values(ea).reduce((a, b) => a + b, 0), 100);
});

test('Humanoid Skills files are unchanged and HSL modules are imported, not copied', () => {
  hslProvenance();
  for (const f of ['g1-evidence.js', 'g1.js', 'tasks.js']) assert.ok(!/function createEvaluator|function footprintInZone/.test(read(`simulators/assets/robot-agent-lab/${f}`)), `${f} re-implements the grader`);
});

test('task B and C pages carry no banned wording', async () => {
  const { renderStatic } = await import('./robot-agent-lab-view.mjs');
  const html = renderStatic();
  for (const w of [/—/, /crucial/i, /guarantee/i, /certif/i, /\broi\b/i, /\bproven\b/i, /llm mistake/i]) assert.ok(!w.test(html), String(w));
  assert.match(html, /no language model made any of these decisions|batch inspection is not available/);
  assert.ok(!/ops\//.test(html.replace(/node --no-warnings tools\/[^<]*/g, '')), 'no ops/ paths in reader text');
});

test('supplier briefs for tasks B and C carry configuration, denominators, failures, limits and pilot questions', async () => {
  const { buildBrief } = await import('../simulators/assets/robot-agent-lab/brief.js');
  const g = JSON.parse(read(G1_DECISIONS)).paired.shifted.episodes;
  const gb = buildBrief(g.pickupOnly.task, { kind: 'episodes', episodes: [g.pickupOnly, g.evidenceAware] });
  assert.deepEqual(gb.structured.denominators, { recordedRuns: 1, inspectors: 2, correct: 1 });
  assert.match(gb.text, /false acceptance/); assert.match(gb.text, /graded separately from this outcome/);
  assert.equal(gb.structured.taskRevision, g.pickupOnly.task.id);
  const d = JSON.parse(read(DISPATCH));
  const db = buildBrief(d.task, { kind: 'episodes', episodes: [d.episodes.fixed, d.episodes.queue] });
  assert.deepEqual(db.structured.denominators, { strategies: 2, attempts: 3, succeeded: 1 });
  assert.match(db.text, /36 s blocked/); assert.match(db.text, /met the rule in 2 attempts/); assert.match(db.text, /in 1 attempt\./);
  // An episode from another task revision is never attached to this brief.
  const other = { ...d.episodes.queue, taskId: 'task_0000000000000000' };
  assert.equal(buildBrief(d.task, { kind: 'episodes', episodes: [other] }).structured.denominators.strategies, 0);
  for (const b of [gb, db]) { assert.ok(b.structured.physicalPilotQuestions.length >= 5); assert.ok(!/—|crucial|guarantee|certif|proven/i.test(b.text)); }
});
