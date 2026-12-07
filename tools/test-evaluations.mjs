// Tests for evaluated configurations and benchmark evidence events (WH-EVAL3-20261207).
//   node --no-warnings --test tools/test-evaluations.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  buildConfigurations, compareResults, configurationProblems, configurationSnapshotProblems, readConfigurationTabs, validDate,
} from '../server/src/benchmarks/configurations.js';
import { eventsProblems, initialEvents, recordBatch, sealBatch, servedMilestones } from '../server/src/benchmarks/events.js';
import { compareEvaluations, evidenceReference, queryEvaluations, queryEvents } from '../server/src/benchmarks/public.js';
import { atlasDrift } from './export-evaluations.mjs';
import { addFromReceipt } from './export-benchmarks.mjs';

const read = (p) => JSON.parse(readFileSync(new URL(`../${p}`, import.meta.url), 'utf8'));
const atlas = read('data/benchmarks/atlas.json');
const snapshot = read('data/benchmarks/configurations.json');
const events = read('data/benchmarks/evidence-events.json');
const readback = read('ops/evaluated-configurations/pilot/2026-12-07-configuration-tabs.master-readback.json');
const tabs = () => structuredClone(readConfigurationTabs(readback));
const RC_I = 'res-robodojo-rc-tier1-astra-inspect-20261122-mean';
const RC_C = 'res-robodojo-rc-tier1-astra-codex-20261122-mean';
const SET_A = 'res-set-bottle-astra-20261125-success';
const SET_F = 'res-set-bottle-fable-20261125-success';

test('committed snapshots are valid, match the atlas and the master read-back', () => {
  assert.deepEqual(configurationSnapshotProblems(snapshot), []);
  assert.deepEqual(atlasDrift(snapshot, atlas), []);
  assert.deepEqual(configurationProblems(tabs(), atlas), []);
  const rebuilt = buildConfigurations(tabs(), atlas, {});
  for (const k of ['protocols', 'configurations', 'comparisons', 'results']) assert.deepEqual(rebuilt[k], snapshot[k], k);
  assert.deepEqual(eventsProblems(events, { atlas, configurations: snapshot }), []);
});

test('original RoboDojo, RoboDojo-RC Tier 1 and SET are distinct protocol identities with lineage', () => {
  const p = new Map(snapshot.protocols.map((x) => [x.id, x]));
  assert.equal(p.get('bp-robodojo').benchmark_id, 'bm-robodojo');
  assert.equal(p.get('bp-robodojo').lineage.relation, 'original');
  assert.equal(p.get('bp-robodojo-rc-tier1').benchmark_id, 'bm-robodojo-rc-tier1');
  assert.equal(p.get('bp-robodojo-rc-tier1').lineage.parent_id, 'bp-robodojo');
  assert.equal(p.get('bp-robodojo-rc-tier1').lineage.relation, 'adaptation');
  assert.equal(p.get('bp-six-easy-tasks').lineage.relation, 'independent');
  // Original RoboDojo rows keep their identity: none is relabelled as RC.
  assert.ok(atlas.results.filter((r) => r.benchmark_id === 'bm-robodojo').every((r) => !/RC/.test(r.benchmark_version)));
  assert.equal(atlas.results.filter((r) => r.benchmark_id === 'bm-robodojo').length, 190);
});

test('the atlas addition is additive: every earlier benchmark and result is unchanged', () => {
  const before = read('ops/evaluated-configurations/pilot/2026-12-07-benchmarks-master-receipt.json');
  assert.equal(before.results.length, 14);
  const ids = new Set(before.results.map((r) => r[0]));
  const others = atlas.results.filter((r) => !ids.has(r.id));
  assert.equal(others.length, 2717);
  assert.ok(atlas.benchmarks.some((b) => b.id === 'bm-nvidia-robolab-120'));
  // A second addition of the same ids is refused.
  assert.throws(() => addFromReceipt(atlas, before, { receiptName: 'x', builtAt: '2026-12-07T00:00:00Z' }), /already published/);
});

test('values: mean score is not full success; full successes keep their denominator; missing stays null', () => {
  const r = new Map(snapshot.results.map((x) => [x.id, x]));
  assert.equal(r.get(RC_I).value, 66);
  assert.equal(r.get(RC_I).measure_kind, 'mean_score');
  assert.equal(r.get(RC_C).value, 97);
  assert.equal(r.get(SET_A).value, 0);
  assert.equal(r.get(SET_A).n_evals, 6);
  assert.equal(r.get(SET_A).measure_kind, 'full_success');
  const cfg = snapshot.configurations.find((c) => c.id === 'cfg-rc-t1-astra-codex');
  assert.equal(cfg.factors.reasoning_settings.basis, 'not_established');
  assert.equal(cfg.factors.reasoning_settings.value, null);
  assert.equal(cfg.factors.robot_embodiment.value, null);
});

test('comparison: the RC pair is a source contrast, never a controlled comparison or a cause', () => {
  const v = compareResults(snapshot, RC_I, RC_C);
  assert.equal(v.status, 'source_contrast');
  assert.equal(v.causal_attribution, null);
  assert.deepEqual(v.differences.map((d) => d.factor).sort(), ['harness_runtime', 'tools_controller']);
  assert.equal(v.unknown_factors.length, 7);
  assert.match(v.reasons.join(' '), /not known to be equal/);
  assert.match(v.ranking, /No ranking/);
});

test('comparison: the SET pair on one task is comparable within scope, with differences not attributed', () => {
  const v = compareResults(snapshot, SET_A, SET_F);
  assert.equal(v.status, 'comparable_within_scope');
  assert.equal(v.causal_attribution, null);
  assert.deepEqual(v.differences.map((d) => d.factor).sort(), ['harness_runtime', 'model_policy', 'reasoning_settings']);
  assert.deepEqual(v.unknown_factors.sort(), ['adaptation_practice', 'model_call_budget']);
  assert.match(v.reasons.join(' '), /not attributed/);
});

test('comparison: incompatible pairs are refused with reasons, including lineage', () => {
  const a = compareResults(snapshot, RC_C, SET_A);
  assert.equal(a.status, 'not_comparable');
  assert.match(a.reasons.join(' '), /Different protocols/);
  assert.match(a.reasons.join(' '), /Different measures/);
  const robodojo = snapshot.results.find((r) => r.protocol_id === 'bp-robodojo');
  const b = compareResults(snapshot, RC_C, robodojo.id);
  assert.equal(b.status, 'not_comparable');
  assert.match(b.reasons.join(' '), /adaptation of RoboDojo \(original\); their results are not interchangeable/);
  // Progress is not completion; preference is not success.
  const g1p = snapshot.results.find((r) => r.protocol_id === 'bp-robocolosseum-g1-finetune' && r.measure_kind === 'progress');
  const g1s = snapshot.results.find((r) => r.protocol_id === 'bp-robocolosseum-g1-finetune' && r.measure_kind === 'full_success' && r.model === g1p.model && r.track === g1p.track);
  assert.match(compareResults(snapshot, g1p.id, g1s.id).reasons.join(' '), /Progress is not completion/);
  const pref = snapshot.results.find((r) => r.measure_kind === 'preference_rating');
  const rate = snapshot.results.find((r) => r.protocol_id === pref.protocol_id && r.measure_kind === 'success_rate' && r.model === pref.model);
  assert.match(compareResults(snapshot, pref.id, rate.id).reasons.join(' '), /preference rating is not a success/);
});

test('a single-factor isolation is only honoured when exactly that factor differs and nothing is unknown', () => {
  const t = tabs();
  t.comparisons[0].isolation = 'single_factor_isolated';
  const problems = configurationProblems(t, atlas);
  assert.ok(problems.some((p) => /single_factor_isolated needs exactly one changed factor/.test(p)));
});

test('validation: malformed dates fail safely (regression)', () => {
  for (const d of ['2026-99-99', '2026-02-30', '2026-13-01', 'x', '']) assert.equal(validDate(d), false, d);
  const t = tabs();
  t.configurations[0].checked_at = '2026-99-99';
  assert.doesNotThrow(() => configurationProblems(t, atlas));
  assert.ok(configurationProblems(t, atlas).some((p) => /CHECKED_AT must be YYYY-MM-DD/.test(p)));
  const u = tabs();
  u.configurations[0].run_date = '2026-13';
  u.configurations[0].run_date_precision = 'month';
  assert.ok(configurationProblems(u, atlas).some((p) => /RUN_DATE does not match/.test(p)));
});

test('validation: a comparison cannot hide unknown factors or invent changes (regression)', () => {
  const t = tabs();
  t.comparisons[0].unknown_factors = '[]';
  assert.ok(configurationProblems(t, atlas).some((p) => /UNKNOWN_FACTORS \[\] differ/.test(p)));
  const u = tabs();
  u.comparisons[0].changed_factors = '["harness_runtime"]';
  assert.ok(configurationProblems(u, atlas).some((p) => /CHANGED_FACTORS/.test(p)));
  // Even with an inconsistent reviewed row, the comparison explains the actual unknown factors.
  const bad = buildConfigurations(t, atlas, {});
  const v = compareResults(bad, RC_I, RC_C);
  assert.equal(v.unknown_factors.length, 7);
  assert.doesNotMatch(v.reasons.join(' '), /No factor left unknown/);
});

test('validation: a guessed value for an unknown factor, an unlisted metric or a second owner of a result is refused', () => {
  const t = tabs();
  const f = JSON.parse(t.configurations[0].factors);
  f.reasoning_settings = { value: 'high', basis: 'not_established', missing_reason: 'x' };
  t.configurations[0].factors = JSON.stringify(f);
  assert.ok(configurationProblems(t, atlas).some((p) => /value must be null/.test(p)));
  const u = tabs();
  u.protocols[1].measures = '[{"metric":"Other","kind":"mean_score","unit":"%","denominator":"x"}]';
  assert.ok(configurationProblems(u, atlas).some((p) => /which MEASURES does not define/.test(p)));
  const w = tabs();
  w.configurations[1].result_ids = JSON.stringify([RC_I]);
  assert.ok(configurationProblems(w, atlas).some((p) => /already belongs to/.test(p)));
  const s = tabs();
  s.protocols[0].saturation_statement = 'Saturated';
  assert.ok(configurationProblems(s, atlas).some((p) => /saturation statement needs its attributed primary source/.test(p)));
});

test('events: the baseline is history; the pilot batch is a product update without receipt until sealed', () => {
  const base = events.milestones.filter((m) => m.origin === 'historical_baseline');
  const upd = events.milestones.filter((m) => m.origin === 'product_update');
  assert.equal(base.length, 27);
  assert.ok(base.every((m) => m.first_published_at === null && m.change_class === 'baseline'));
  assert.deepEqual(upd.map((m) => m.benchmark_id).sort(), ['bm-robodojo-rc-tier1', 'bm-six-easy-tasks']);
  assert.ok(upd.every((m) => m.change_class === 'coverage_expansion'));
  const rc = upd.find((m) => m.benchmark_id === 'bm-robodojo-rc-tier1');
  assert.deepEqual(rc.source_publication_dates, ['2026-11-22']);
  assert.equal(rc.batch.id, 'eval3-pilot-2026-12-07');
  // The backfilled protocol records of already-published benchmarks are history, not new.
  assert.deepEqual(events.milestones.find((m) => m.benchmark_id === 'bm-robodojo').protocol_ids, ['bp-robodojo']);
  assert.equal(events.milestones.find((m) => m.benchmark_id === 'bm-robodojo').origin, 'historical_baseline');
  const sealed = sealBatch(events, { batchId: 'eval3-pilot-2026-12-07', publishedAt: '2026-12-08T10:00:00Z', pagesRun: '123456789', commit: 'a'.repeat(40) });
  assert.ok(sealed.milestones.filter((m) => m.origin === 'product_update').every((m) => m.first_published_at === '2026-12-08T10:00:00.000Z' && m.receipt.pages_run === '123456789'));
  assert.ok(sealed.milestones.filter((m) => m.origin === 'historical_baseline').every((m) => m.first_published_at === null));
  assert.throws(() => sealBatch(sealed, { batchId: 'eval3-pilot-2026-12-07', publishedAt: '2026-12-08T10:00:00Z', pagesRun: '123456789', commit: 'a'.repeat(40) }), /already sealed/);
});

test('events: revisions, withdrawals and measured changes are classed; withdrawn values disappear', () => {
  const next = structuredClone({ atlas, configurations: snapshot });
  const file0 = initialEvents({ atlas, configurations: snapshot, establishedAt: '2026-12-07T00:00:00Z' });
  // Withdraw one SET observation and re-add it under a new id with another value in the same group: a measured change.
  const old = next.atlas.results.find((r) => r.id === SET_A);
  next.atlas.results = next.atlas.results.filter((r) => r.id !== SET_A);
  next.atlas.results.push({ ...old, id: 'res-set-bottle-astra-20261201-success', result_id: 'res-set-bottle-astra-20261201-success', value: 2 });
  // Revise an RC observation in place: a correction.
  next.atlas.results = next.atlas.results.map((r) => (r.id === RC_I ? { ...r, source_locator: 'corrected locator' } : r));
  const f1 = recordBatch(file0, { prev: { atlas, configurations: snapshot }, next, batchId: 'synthetic-1', detectedAt: '2026-12-08T00:00:00Z' });
  const ms = f1.milestones.filter((m) => m.batch.id === 'synthetic-1');
  const set = ms.find((m) => m.benchmark_id === 'bm-six-easy-tasks');
  assert.equal(set.change_class, 'measured_change');
  assert.equal(set.measured_changes[0].movement, 'improved');
  assert.match(set.measured_changes[0].note, /no cause is attributed/);
  assert.equal(ms.find((m) => m.benchmark_id === 'bm-robodojo-rc-tier1').change_class, 'correction');
  // Recording against a state that is not the previous snapshot is refused.
  assert.throws(() => recordBatch(f1, { prev: { atlas, configurations: snapshot }, next, batchId: 'synthetic-2', detectedAt: 'x' }), /not the state recorded/);
  // A later withdrawal removes the value from earlier milestones on the next read.
  const next2 = structuredClone(next);
  next2.atlas.results = next2.atlas.results.filter((r) => r.id !== 'res-set-bottle-astra-20261201-success');
  const f2 = recordBatch(f1, { prev: next, next: next2, batchId: 'synthetic-2', detectedAt: '2026-12-09T00:00:00Z' });
  const served = servedMilestones(f2);
  const earlier = served.find((m) => m.batch.id === 'synthetic-1' && m.benchmark_id === 'bm-six-easy-tasks');
  assert.ok(!earlier.observations.some((o) => o.result_id === 'res-set-bottle-astra-20261201-success'));
  assert.ok(earlier.superseded_result_ids.includes('res-set-bottle-astra-20261201-success'));
  assert.equal(served.find((m) => m.batch.id === 'synthetic-2').change_class, 'withdrawal');
});

test('public service: filters, comparison and evidence reference resolve only from the published snapshot', () => {
  const q = queryEvaluations(snapshot, { configuration: 'cfg-set-astra-codex' });
  assert.equal(q.results.length, 6);
  assert.deepEqual(q.protocols.map((p) => p.id), ['bp-six-easy-tasks']);
  const rc = queryEvaluations(snapshot, { protocol: 'bp-robodojo-rc-tier1' });
  assert.ok(rc.protocols.some((p) => p.id === 'bp-robodojo'), 'the parent protocol travels with its adaptation');
  assert.throws(() => queryEvaluations(snapshot, { protocol: 'bp-x', result: RC_I }), /one_filter_only/);
  assert.throws(() => queryEvaluations(snapshot, { sql: 'x' }), /unsupported_parameter/);
  assert.throws(() => queryEvaluations(snapshot, { configuration: 'cfg-none' }), /not_found/);
  assert.throws(() => compareEvaluations(snapshot, RC_I, 'x'), /invalid_id/);
  const ref = evidenceReference(snapshot, SET_A);
  assert.equal(ref.value, 0);
  assert.equal(ref.n_evals, 6);
  assert.equal(ref.configuration_id, 'cfg-set-astra-codex');
  assert.equal(evidenceReference(snapshot, 'res-not-there'), null);
  const ev = queryEvents(events, { benchmark: 'bm-six-easy-tasks' });
  // SET is new in this batch: one product-update milestone, no baseline.
  assert.deepEqual(ev.milestones.map((m) => m.origin), ['product_update']);
});
