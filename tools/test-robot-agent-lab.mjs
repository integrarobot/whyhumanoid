// Robot Agent Lab unit tests (WH-RAL-20261229): shared contract, grip adapter, recorded fixture and replay.
// node --no-warnings --test tools/test-robot-agent-lab.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import * as C from '../simulators/assets/robot-agent-lab/contract.js';
import * as grip from '../simulators/assets/robot-agent-lab/grip.js';
import { compact, expand } from '../simulators/assets/robot-agent-lab/replay.js';
import { buildGripFixture, gripEngine, fixedClock, serialise, GRIP_FIXTURE } from './robot-agent-lab.mjs';

const root = new URL('../', import.meta.url);
const read = (p) => readFileSync(new URL(p, root), 'utf8');
const engine = await gripEngine();
const task = C.makeTask(grip.adapter, grip.REFERENCE);
const human = { type: 'human', name: 'Test', version: '1' };
const near = (a, b, tol, label) => assert.ok(Math.abs(a - b) <= tol, `${label}: ${a} vs ${b} (tolerance ${tol})`);

// A counting engine: proves when physics runs and lets tests delay or fail a trial.
function countingEngine(base = engine) {
  const e = { calls: 0, describe: () => base.describe(), async run(inputs, opts) { e.calls++; return base.run(inputs, opts); } };
  return e;
}

test('the pinned physics module is the one the engine build names', () => {
  const sha = createHash('sha256').update(read('simulators/assets/rapier/physics.js')).digest('hex');
  assert.ok(sha.startsWith(grip.ENGINE.physicsSha256), `physics.js sha256 ${sha.slice(0, 12)} differs from ${grip.ENGINE.physicsSha256}`);
  assert.equal(engine.describe().build, grip.ENGINE_BUILD);
});

test('recorded fixture equals a fresh computation, byte for byte', async () => {
  assert.equal(read(GRIP_FIXTURE), serialise(await buildGripFixture(engine)));
});

test('reference values reproduce the brief within 0.1 mm', async () => {
  const fx = JSON.parse(read(GRIP_FIXTURE));
  const [a11, b12] = fx.comparison;
  near(a11.measurements.minLiftMm, 148.01, 0.1, '11 N min lift');
  assert.equal(a11.verdict.pass, false);
  assert.ok(Math.min(...a11.measurements.minContactN) > 0.01, '11 N keeps contact');
  near(b12.measurements.minLiftMm, 179.22, 0.1, '12 N min lift');
  assert.equal(b12.verdict.pass, true);
  const codex = fx.episodes.codex;
  assert.deepEqual(codex.attempts.map((x) => x.action.forceN), [8, 16, 12]);
  [-0.07, 179.64, 179.22].forEach((v, i) => near(codex.attempts[i].measurements.minLiftMm, v, 0.1, `Codex attempt ${i + 1}`));
  assert.deepEqual(codex.attempts.map((x) => x.verdict.pass), [false, true, true]);
  assert.equal(codex.outcome.bestSuccessfulForceN, 12);
  assert.equal(codex.actor.identity, 'self-reported');
  assert.deepEqual(fx.sweep.rows.filter((r) => r.pass).map((r) => r.forceN), [12, 13, 14, 15, 16]);
  assert.deepEqual(fx.episodes.interval.attempts.map((x) => x.action.forceN), [8, 16, 12]);
  assert.deepEqual(fx.episodes.fixed.attempts.map((x) => x.action.forceN), [10]);
});

test('grading uses every sample of the final 0.5 s with exact thresholds', async () => {
  const inputs = grip.inputs(task, { forceN: 12 });
  const record = await engine.run(inputs);
  assert.equal(record.frames.length, 721);
  const g = grip.grade(task, inputs, record);
  assert.equal(g.measurements.windowStartS, 2.5);
  assert.equal(task.acceptance.windowSamples, 121);
  // Synthetic edits under a custom rule (the lab rule would also cross-check the engine's held flag).
  const custom = C.makeTask(grip.adapter, { ...grip.REFERENCE, liftMm: 170 });
  const edit = (fn) => { const r = structuredClone(record); fn(r.frames); return grip.grade(custom, inputs, r); };
  // Exactly the lift threshold passes; just below fails at that very sample.
  const atLimit = edit((f) => { f[650].lift = 170; });
  assert.equal(atLimit.verdict.pass, true);
  const below = edit((f) => { f[650].lift = 170 - 1e-9; });
  assert.equal(below.verdict.pass, false);
  assert.equal(below.measurements.firstFailure.sample, 650);
  // The very first window sample counts, and the sample before it does not.
  assert.equal(edit((f) => { f[599].lift = 0; }).verdict.pass, true);
  assert.equal(edit((f) => { f[600].lift = 0; }).measurements.firstFailure.sample, 600);
  // Contact must be strictly greater than 0.01 N on both jaws.
  const contact = edit((f) => { f[700].contacts[1] = 0.01; });
  assert.equal(contact.verdict.pass, false);
  assert.match(contact.measurements.firstFailure.reason, /contact/i);
  assert.equal(edit((f) => { f[700].contacts[1] = 0.0100001; }).verdict.pass, true);
});

test('records with missing samples, bad values or other inputs are rejected', async () => {
  const inputs = grip.inputs(task, { forceN: 12 });
  const record = await engine.run(inputs);
  const bad = (fn) => { const r = structuredClone(record); fn(r); return () => grip.grade(task, inputs, r); };
  assert.throws(bad((r) => r.frames.splice(400, 1)), /sample/i);
  assert.throws(bad((r) => r.frames.pop()), /sample/i);
  assert.throws(bad((r) => { r.frames[10].lift = NaN; }));
  assert.throws(bad((r) => { r.frames[10].contacts = [1]; }));
  assert.throws(bad((r) => { r.params.friction = 0.5; }), (e) => e.code === 'provenance_mismatch');
  assert.throws(bad((r) => { r.held = !r.held; }), /inconsistent|held/i);
});

test('actions: invalid numbers, ranges, fields, duplicates, order and budget', async () => {
  const e = countingEngine();
  const ep = C.createEpisode({ adapter: grip.adapter, task, actor: human, engine: e });
  const code = (c) => (err) => err.code === c;
  await assert.rejects(ep.act({ forceN: 12.5 }), code('invalid_number'));
  await assert.rejects(ep.act({ forceN: '12' }), code('invalid_number'));
  await assert.rejects(ep.act({ forceN: Infinity }), code('invalid_number'));
  await assert.rejects(ep.act({ forceN: 0 }), code('out_of_range'));
  await assert.rejects(ep.act({ forceN: 17 }), code('out_of_range'));
  await assert.rejects(ep.act({ forceN: 12, friction: 0.9 }), code('unsupported_action'));
  await assert.rejects(ep.act({}), code('invalid_action'));
  await assert.rejects(ep.act({ forceN: 12 }, { index: 1 }), code('out_of_order'));
  assert.equal(e.calls, 0, 'rejected actions never reach the engine');
  await ep.act({ forceN: 8 }, { index: 0 });
  await assert.rejects(ep.act({ forceN: 9 }, { index: 0 }), code('duplicate_action'));
  await ep.act({ forceN: 16 }, { index: 1 });
  await ep.act({ forceN: 12 }, { index: 2 });
  await assert.rejects(ep.act({ forceN: 13 }), code('budget_exhausted'));
  assert.equal(e.calls, 3);
});

test('hidden friction stays out of observations and records until the episode ends', async () => {
  const ep = C.createEpisode({ adapter: grip.adapter, task, actor: human, engine });
  const obs = JSON.stringify(ep.observe());
  assert.ok(!obs.includes('0.23') && !/friction"\s*:/.test(obs), 'observation carries no friction value');
  const { observation } = await ep.act({ forceN: 8 }, { index: 0 });
  assert.ok(!JSON.stringify(observation).includes('"friction":'), 'later observation carries no friction');
  assert.ok(!JSON.stringify(ep.record()).includes('"friction":0.23'), 'record before the end hides inputs');
  assert.throws(() => ep.reveal(), (e) => e.code === 'not_ended');
  const done = ep.finish();
  assert.equal(done.status, 'completed');
  assert.equal(done.revealed.friction, 0.23);
  assert.equal(done.attempts[0].inputs.friction, 0.23);
  assert.throws(() => ep.observe(), (e) => e.code === 'episode_ended');
});

test('cancel stops a trial and a late result never overwrites state', async () => {
  let release;
  const slow = { describe: () => engine.describe(), run: (inputs, { signal }) => new Promise((res, rej) => {
    release = async () => res(await engine.run(inputs));
    signal.addEventListener?.('abort', () => rej(Object.assign(new Error('aborted'), { name: 'AbortError' })));
  }) };
  const ep = C.createEpisode({ adapter: grip.adapter, task, actor: human, engine: slow });
  const pending = ep.act({ forceN: 12 }, { index: 0 });
  ep.cancel();
  await assert.rejects(pending, (e) => e.code === 'interrupted');
  const rec = ep.finish();
  assert.equal(rec.status, 'interrupted');
  assert.equal(rec.attempts.length, 0);
  // An engine that ignores the abort signal and answers late is still discarded.
  const deaf = { describe: () => engine.describe(), run: (inputs) => new Promise((res) => { release = async () => res(await engine.run(inputs)); }) };
  const ep2 = C.createEpisode({ adapter: grip.adapter, task, actor: human, engine: deaf });
  const late = ep2.act({ forceN: 12 }, { index: 0 });
  ep2.cancel();
  await release();
  await assert.rejects(late, (e) => e.code === 'interrupted');
  assert.equal(ep2.finish().attempts.length, 0);
});

test('a changed rule or input makes a new task revision and stale tasks are rejected', () => {
  const t2 = C.makeTask(grip.adapter, { ...grip.REFERENCE, liftMm: 150 });
  assert.notEqual(t2.id, task.id);
  assert.notEqual(C.makeTask(grip.adapter, { ...grip.REFERENCE, friction: 0.24 }).id, task.id);
  assert.equal(C.makeTask(grip.adapter, grip.REFERENCE).id, task.id, 'deterministic id');
  assert.throws(() => C.checkTask(grip.adapter, { ...task, acceptance: { ...task.acceptance, liftMm: 150 } }), (e) => e.code === 'stale_task');
  assert.throws(() => C.checkTask(grip.adapter, { ...task, schemaVersion: '0.9.0' }), (e) => e.code === 'version_mismatch');
  assert.throws(() => C.checkTask(grip.adapter, { ...task, templateVersion: '2.0.0' }), (e) => e.code === 'version_mismatch');
  assert.throws(() => C.makeTask(grip.adapter, { ...grip.REFERENCE, massKg: 3 }), /mass/i);
  assert.throws(() => C.makeTask(grip.adapter, { ...grip.REFERENCE, forceMin: 9, forceMax: 9 }));
  assert.throws(() => C.makeTask(grip.adapter, { ...grip.REFERENCE, windowS: 0.4 }));
});

test('actors: no private fields, and imported identity is self-reported', () => {
  for (const k of ['prompt', 'reasoning', 'apiKey', 'credentials', 'email']) assert.throws(() => C.checkActor({ ...human, [k]: 'x' }), (e) => e.code === 'private_field');
  assert.throws(() => C.checkActor({ type: 'robot', name: 'x', version: '1' }), (e) => e.code === 'invalid_actor');
  assert.equal(C.checkActor({ type: 'rule', name: 'r', version: '1', identity: 'built-in' }).identity, 'built-in');
  assert.equal(C.checkActor({ type: 'rule', name: 'r', version: '1', identity: 'built-in' }, { imported: true }).identity, 'self-reported');
  assert.equal(C.checkActor({ type: 'model-recorded', name: 'm', version: '1', identity: 'built-in' }).identity, 'self-reported');
});

test('import: recomputes verdicts and rejects malformed, tampered or mismatched episodes', async () => {
  const fx = JSON.parse(read(GRIP_FIXTURE));
  const ctx = { adapters: { grip: grip.adapter }, engines: { grip: engine } };
  const good = await C.verifyEpisode(JSON.stringify(fx.episodes.codex), ctx);
  assert.equal(good.status, 'completed');
  assert.deepEqual(good.problems, []);
  assert.equal(good.episode.actor.identity, 'self-reported');
  const code = (c) => (e) => e.code === c;
  await assert.rejects(C.verifyEpisode('{not json', ctx), code('invalid_json'));
  await assert.rejects(C.verifyEpisode('x'.repeat(10), { ...ctx, bytes: C.MAX_IMPORT_BYTES + 1 }), code('too_large'));
  await assert.rejects(C.verifyEpisode(JSON.stringify({ ...fx.episodes.codex, schemaVersion: '2.0.0' }), ctx), code('version_mismatch'));
  await assert.rejects(C.verifyEpisode(JSON.stringify({ ...fx.episodes.codex, adapter: { id: 'grip', version: '0.1.0' } }), ctx), code('version_mismatch'));
  await assert.rejects(C.verifyEpisode(JSON.stringify({ ...fx.episodes.codex, engine: { ...fx.episodes.codex.engine, build: 'Rapier 3D 0.20.0' } }), ctx), code('engine_mismatch'));
  await assert.rejects(C.verifyEpisode(JSON.stringify({ ...fx.episodes.codex, task: { ...fx.task, params: { ...fx.task.params, massKg: 0.6 } } }), ctx), code('stale_task'));
  await assert.rejects(C.verifyEpisode(JSON.stringify({ ...fx.episodes.codex, actor: { ...fx.episodes.codex.actor, reasoning: 'x' } }), ctx), code('private_field'));
  const reordered = structuredClone(fx.episodes.codex); reordered.attempts.reverse();
  await assert.rejects(C.verifyEpisode(JSON.stringify(reordered), ctx), (e) => ['out_of_order', 'duplicate_action'].includes(e.code));
  const overBudget = structuredClone(fx.episodes.codex); overBudget.attempts.push(overBudget.attempts[2]); overBudget.decisions.push(overBudget.decisions[2]);
  await assert.rejects(C.verifyEpisode(JSON.stringify(overBudget), ctx), code('budget_exhausted'));
  const tampered = structuredClone(fx.episodes.codex); tampered.attempts[0].verdict = { pass: true, reason: 'claimed' }; tampered.attempts[0].measurements.minLiftMm = 170;
  const t = await C.verifyEpisode(JSON.stringify(tampered), ctx);
  assert.equal(t.status, 'invalid');
  assert.ok(t.problems.length >= 2, t.problems.join('; '));
  assert.equal(t.episode.attempts[0].verdict.pass, false, 'the recomputed verdict wins');
});

test('replay frames keep graded values exactly and replay never calls the engine', async () => {
  const inputs = grip.inputs(task, { forceN: 11 });
  const record = await engine.run(inputs);
  const back = expand(JSON.parse(JSON.stringify(compact(record))));
  assert.equal(back.frames.length, 721);
  back.frames.forEach((f, i) => { assert.equal(f.lift, record.frames[i].lift); assert.deepEqual(f.contacts, record.frames[i].contacts); });
  const fx = JSON.parse(read(GRIP_FIXTURE));
  const e = countingEngine();
  for (const r of fx.comparison) {
    const g = grip.grade(task, grip.inputs(task, r.action), { ...expand(r.recording), params: r.recording.header.params });
    assert.equal(C.canonical(g.measurements), C.canonical(r.measurements));
  }
  assert.equal(e.calls, 0);
  const fresh = await C.runStrategy({ adapter: grip.adapter, task, strategy: grip.fixedForce(10), engine: e, clock: fixedClock() });
  assert.equal(e.calls, 1, 'a fresh run invokes the engine');
  assert.equal(C.canonical(fresh), C.canonical(fx.episodes.fixed));
});

test('paired comparison keeps incomplete pairs visible', async () => {
  const fx = JSON.parse(read(GRIP_FIXTURE));
  const other = C.makeTask(grip.adapter, { ...grip.REFERENCE, caseId: 'other', friction: 0.4 });
  const extra = await C.runStrategy({ adapter: grip.adapter, task: other, strategy: grip.fixedForce(10), engine, clock: fixedClock() });
  const cmp = C.comparePaired(grip.adapter, [fx.episodes.fixed, extra], [fx.episodes.interval]);
  assert.equal(cmp.rows.length, 2);
  assert.deepEqual(cmp.incomplete, [other.id]);
  const row = cmp.rows.find((r) => r.complete);
  assert.ok(row.difference);
});

test('CSV cells are spreadsheet-safe', () => {
  assert.equal(C.csvCell('=1+1'), `"'=1+1"`);
  assert.equal(C.csvCell('+cmd'), `"'+cmd"`);
  assert.equal(C.csvCell('-2'), `"'-2"`);
  assert.equal(C.csvCell('@x'), `"'@x"`);
  assert.equal(C.csvCell('a"b'), '"a""b"');
  assert.equal(C.csvCell(-0.07), '-0.07');
  assert.equal(C.csvCell(NaN), '');
  assert.ok(C.csv(['a'], [['b']]).endsWith('\r\n'));
});

test('generated page: static measured example, no inline scripts and the lab registered once', () => {
  const html = read('simulators/labs/robot-agent-lab/index.html');
  assert.equal((html.match(/data-agent-lab/g) ?? []).length, 1);
  for (const id of ['watch', 'try', 'method', 'measured-example']) assert.ok(html.includes(`id="${id}"`), `#${id}`);
  assert.match(html, /148\.01/);
  assert.match(html, /179\.22/);
  assert.match(html, /Recorded simulation/);
  const inline = (h) => (h.match(/<script(?![^>]*\bsrc=)(?![^>]*application\/ld\+json)[^>]*>/g) ?? []).length;
  assert.equal(inline(html), inline(read('simulators/labs/rapier/index.html')), 'no inline script beyond the shared shell');
  for (const banned of [/—/, /crucial/i, /guarantee/i, /certif/i, /\broi\b/i, /\bproven\b/i]) assert.ok(!banned.test(html), String(banned));
  const sitemap = read('sitemap.xml');
  assert.ok(sitemap.includes('/simulators/labs/robot-agent-lab/'));
});

// ---------------------------------------------------------------- M2: bridge, suite, brief, editor contract
const { createBridge, LIMITS } = await import('./robot-agent-bridge.mjs');
const suite = await import('../simulators/assets/robot-agent-lab/suite.js');
const { buildBrief } = await import('../simulators/assets/robot-agent-lab/brief.js');
const send = (b, msg) => b.handle(typeof msg === 'string' ? msg : JSON.stringify(msg));
const START = { op: 'start', task: 'grip', case: 'hidden', actor: { type: 'rule', name: 'Bridge test', version: '1' } };

test('bridge: observations never carry friction, seed or task id; finish reveals them', async () => {
  const e = countingEngine();
  const b = createBridge({ engine: e, seed: 4242 });
  const started = await send(b, START);
  assert.equal(started.ok, true);
  const leak = (o) => { const t = JSON.stringify(o); for (const k of ['friction', 'seed', 'taskId', 'task_', '4242', String(grip.sampleFriction(4242))]) assert.ok(!t.includes(k), `observation leaks ${k}: ${t.slice(0, 120)}`); };
  leak(started.observation);
  const a = await send(b, { op: 'act', index: 0, action: { forceN: 12 } });
  assert.equal(a.ok, true); leak(a.observation); leak(a.attempt);
  leak((await send(b, { op: 'observe' })).observation);
  const f = await send(b, { op: 'finish', report: { note: 'x' } });
  assert.equal(f.episode.revealed.friction, grip.sampleFriction(4242));
  assert.equal(f.episode.task.seed, 4242);
  assert.equal(e.calls, 1);
  assert.equal((await send(b, { op: 'observe' })).code, 'episode_ended');
});

test('bridge: rejects code, unknown ops and fields, bad JSON, oversize lines, a second session and too many messages', async () => {
  const e = countingEngine();
  const b = createBridge({ engine: e, seed: 1 });
  assert.equal((await send(b, 'not json')).code, 'invalid_json');
  assert.equal((await send(b, { op: 'exec', code: 'process.exit()' })).code, 'unsupported_op');
  assert.equal((await send(b, { op: 'observe' })).code, 'not_started');
  assert.equal((await send(b, { ...START, endpoint: 'https://example.com' })).code, 'unsupported_field');
  assert.equal((await send(b, { ...START, actor: { ...START.actor, prompt: 'hi' } })).code, 'private_field');
  assert.equal((await send(b, START)).ok, true);
  assert.equal((await send(b, START)).code, 'session_limit');
  assert.equal((await send(b, { op: 'act', index: 0, action: { forceN: 'require("fs")' } })).code, 'invalid_number');
  assert.equal((await send(b, { op: 'act', index: 0, action: { forceN: 12, script: 1 } })).code, 'unsupported_action');
  assert.equal((await send(b, { op: 'act', index: 1, action: { forceN: 12 } })).code, 'out_of_order');
  assert.equal((await send(b, JSON.stringify({ op: 'observe' }) + ' '.repeat(LIMITS.lineBytes))).code, 'too_large');
  assert.equal(e.calls, 0);
  for (let k = 0; k < LIMITS.messages; k++) await send(b, { op: 'observe' });
  assert.equal((await send(b, { op: 'observe' })).code, 'message_limit');
});

test('bridge: the committed Claude episode verifies, and its decisions came from observations only', async () => {
  const text = read('simulators/assets/robot-agent-lab/fixtures/grip-claude-bridge.json');
  assert.equal(text, read('ops/simulators/robot-agent-lab/claude-grip-2026-12-29/episode.json'));
  const e = countingEngine();
  const r = await C.verifyEpisode(text, { adapters: { grip: grip.adapter }, engines: { grip: e } });
  assert.equal(r.status, 'completed', r.problems.join('; '));
  assert.equal(e.calls, 3);
  assert.deepEqual(r.episode.outcome.forcesTriedN, [12, 16, 15]);
  assert.equal(r.episode.actor.identity, 'self-reported');
  assert.equal(r.episode.revealed.friction, grip.sampleFriction(r.episode.task.seed));
  // The transcript's observation lines carry no hidden value; only the final line reveals it.
  const out = read('ops/simulators/robot-agent-lab/claude-grip-2026-12-29/bridge-output.jsonl').trim().split('\n');
  const input = read('ops/simulators/robot-agent-lab/claude-grip-2026-12-29/bridge-input.jsonl').trim().split('\n').map((l) => JSON.parse(l));
  assert.deepEqual(input.map((m) => m.op), ['start', 'act', 'act', 'act', 'finish']);
  for (const line of out.slice(0, -1)) for (const k of ['friction', '"seed"', 'taskId']) assert.ok(!line.includes(k), `bridge output leaked ${k}`);
});

test('suite: the specification fixes the cases before measuring, and the results file matches it', () => {
  const fx = JSON.parse(read('simulators/assets/robot-agent-lab/fixtures/grip-suite-v1.json'));
  const cases = suite.suiteCases();
  assert.equal(cases.length, 30);
  assert.deepEqual(fx.suite, JSON.parse(JSON.stringify(suite.GRIP_SUITE)));
  cases.forEach((c, k) => {
    assert.equal(fx.cases[k].caseId, c.caseId); assert.equal(fx.cases[k].taskId, c.task.id);
    const band = suite.GRIP_SUITE.strata.find((s) => s.id === c.stratum).friction;
    assert.ok(c.task.hidden.friction >= band[0] && c.task.hidden.friction <= band[1], `${c.caseId} friction in band`);
    assert.ok(c.task.params.massKg >= 0.2 && c.task.params.massKg <= 1.2 && c.task.params.offsetMm >= 0 && c.task.params.offsetMm <= 40);
  });
  assert.deepEqual(suite.suiteCases().map((c) => c.task.id), cases.map((c) => c.task.id), 'deterministic');
  // Feasible and infeasible cases are both present, decided by the sweep; summaries add up.
  const s = fx.summary;
  assert.ok(s.feasible.cases > 0 && s.infeasible.cases > 0);
  assert.equal(s.feasible.cases + s.infeasible.cases, 30);
  for (const c of fx.cases) {
    assert.equal(c.passingForcesN.length > 0, c.feasible);
    for (const sid of ['fixed-10', 'interval']) {
      const r = c.strategies[sid];
      assert.equal(new Set(r.forces).size, r.forces.length, 'no repeated forces');
      assert.ok(r.forces.length <= 3);
      if (r.success) assert.ok(c.passingForcesN.includes(r.bestForceN), 'a reported hold agrees with the sweep');
      if (!c.feasible) assert.equal(r.success, false);
    }
  }
  assert.equal(s.feasible.interval.successes, 15);
});

test('suite: a missing run stays missing, an incomplete pair stays visible and nothing is filled in', () => {
  const cases = suite.suiteCases().slice(0, 2);
  const rows = [{ caseId: cases[0].caseId, stratum: cases[0].stratum, taskId: cases[0].task.id, inputs: {}, sweep: Array.from({ length: 16 }, (_, k) => ({ forceN: k + 1, pass: k >= 11 })),
    runs: { 'fixed-10': { status: 'completed', forces: [10], outcome: { attemptsUsed: 1, success: false, bestSuccessfulForceN: null, failures: 1 }, simulatedS: 3 } } }];
  const r = suite.summarise(suite.GRIP_SUITE, cases, rows);
  assert.equal(r.cases[0].strategies.interval.missing, true);
  assert.equal(r.cases[0].complete, false);
  assert.equal(r.cases[0].lowestFeasibleN, 12);
  assert.equal(r.cases[1].sweepDone, false);
  assert.equal(r.cases[1].feasible, null);
  assert.deepEqual(r.summary.incompletePairs, [cases[0].caseId, cases[1].caseId]);
  assert.deepEqual(r.summary.missingSweeps, [cases[1].caseId]);
  assert.equal(r.summary.all.interval.runs, 0);
});

test('suite: cancelling stops the batch and reports the rest missing', async () => {
  const ctl = new AbortController();
  const e = countingEngine();
  let seen = 0;
  const r = await suite.runSuite({ engine: e, signal: ctl.signal, clock: fixedClock(), onProgress: () => { if (++seen === 3) ctl.abort(); } });
  assert.ok(e.calls < 40, `stopped early (${e.calls} engine calls)`);
  assert.ok(r.summary.incompletePairs.length >= 29);
});

test('supplier brief: purpose, configuration, trials, denominators, failures, procedure, limits and pilot questions', () => {
  const ep = JSON.parse(read('simulators/assets/robot-agent-lab/fixtures/grip-claude-bridge.json'));
  const { text, structured } = buildBrief(ep.task, { kind: 'session', episode: ep });
  for (const h of ['Purpose:', 'Configuration', 'Trials', 'Measurement procedure', 'Denominators: attempts 3, holds 1, cases 1', 'Failures kept in the record', 'Limits', 'Questions for a physical pilot']) assert.ok(text.includes(h), h);
  for (const k of ['purpose', 'configuration', 'trials', 'denominators', 'failures', 'measurementProcedure', 'limits', 'physicalPilotQuestions']) assert.ok(structured[k], k);
  assert.equal(structured.failures.length, 2);
  const lower = text.toLowerCase();
  for (const banned of ['—', 'crucial', 'guarantee', 'certif', ' roi', 'proven']) assert.ok(!lower.includes(banned), banned);
  const sx = JSON.parse(read('simulators/assets/robot-agent-lab/fixtures/grip-suite-v1.json'));
  const sb = buildBrief(task, { kind: 'suite', suite: sx });
  assert.ok(sb.text.includes('cases 30') && sb.text.includes('feasibleBySweep 15'));
  assert.ok(sb.text.includes('seed 20261229'));
});

test('editor contract: every edited value is validated, and a saved task reloads to the same revision', () => {
  const ok = C.makeTask(grip.adapter, { ...grip.REFERENCE, title: 'Mine', caseId: 'custom', massKg: 0.75, liftMm: 150.5, windowS: 0.25 });
  assert.equal(C.checkTask(grip.adapter, JSON.parse(JSON.stringify(ok))).id, ok.id);
  assert.notEqual(ok.id, task.id);
  assert.equal(ok.acceptance.windowSamples, 61);
  for (const bad of [{ massKg: 0.7505 }, { massKg: 3 }, { offsetMm: 1.5 }, { friction: 0.231 }, { forceMin: 9, forceMax: 9 }, { attempts: 0 }, { liftMm: 180 }, { contactN: 0 }, { windowS: 0.3 }, { title: '' }, { seed: -1 }])
    assert.throws(() => C.makeTask(grip.adapter, { ...grip.REFERENCE, ...bad }), (e) => e.code === 'invalid_task', JSON.stringify(bad));
  const edited = { ...JSON.parse(JSON.stringify(ok)), acceptance: { ...ok.acceptance, liftMm: 151 } };
  assert.throws(() => C.checkTask(grip.adapter, edited), (e) => e.code === 'stale_task');
});
