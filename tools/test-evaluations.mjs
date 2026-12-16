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
// The master read-back of record: AGENTIC3's full native read-back (8 Dec 2026), a superset of the 7 Dec tabs.
const readback = read('ops/agentic-operations/pilot/2026-12-08-native-readback.json').tabs;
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
  const agentic = read('ops/agentic-operations/pilot/2026-12-08-native-readback.json');
  const robobuilder = read('ops/benchmarks/robobuilder/2026-12-09-native-readback.json');
  assert.equal(before.results.length, 14);
  assert.equal(agentic.results.length, 5);
  assert.equal(robobuilder.results.length, 3);
  const expansion = read('ops/benchmarks/expansion-2026-12-11/native-readback.json');
  assert.equal(expansion.results.length,543);
  const redesign=read('ops/benchmarks/redesign-2026-12-14/readback-summary.json');assert.equal(redesign.results,878);assert.equal(redesign.records.length,878);
  // 16 Dec 2026: SE3 RoboDojo Real and SE3 Industrial 1.0 (WP-20261216-se3-benchmarks-01), 192 new results.
  const se3=read('ops/benchmarks/se3-2026-12-16/readback-summary.json');assert.equal(se3.results,192);assert.equal(se3.records.length,192);
  const ids = new Set([...before.results, ...agentic.results, ...robobuilder.results, ...expansion.results].map((r) => r[0]).concat(redesign.records.map(r=>r.id), se3.records.map(r=>r.id)));
  const others = atlas.results.filter((r) => !ids.has(r.id));
  assert.equal(others.length, 2717);
  assert.throws(() => addFromReceipt(atlas, agentic, { receiptName: 'x', builtAt: '2026-12-08T00:00:00Z' }), /already published/);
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

test('comparison: the SET pair on one task is comparable in measure, verification not known to match, differences not attributed', () => {
  const v = compareResults(snapshot, SET_A, SET_F);
  // WH-AGENTIC3: without a documented verification method the outcomes are not known to be decided the same way.
  assert.equal(v.status, 'comparable_measure_verification_unknown');
  assert.equal(v.verification.status, 'not_established');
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

test('events: the baseline is history; the pilot batch is a product update, sealed only with its genuine Pages receipt', () => {
  const base = events.milestones.filter((m) => m.origin === 'historical_baseline');
  const upd = events.milestones.filter((m) => m.origin === 'product_update');
  assert.equal(base.length, 27);
  assert.ok(base.every((m) => m.first_published_at === null && m.change_class === 'baseline'));
  const pilotBatch = upd.filter((m) => m.batch.id === 'eval3-pilot-2026-12-07');
  assert.deepEqual(pilotBatch.map((m) => m.benchmark_id).sort(), ['bm-robodojo-rc-tier1', 'bm-six-easy-tasks']);
  assert.ok(pilotBatch.every((m) => m.change_class === 'coverage_expansion'));
  // AGENTIC3: a separate product-update batch, now sealed with its verified first Pages v2 publication.
  const agentic = upd.filter((m) => m.batch.id === 'agentic3-20261208');
  assert.deepEqual(agentic.map((m) => [m.benchmark_id, m.change_class]).sort(), [['bm-enpire', 'coverage_expansion'], ['bm-paw', 'coverage_expansion'], ['bm-robodojo-rc-tier1', 'revision']]);
  assert.ok(agentic.every((m) => m.first_published_at === '2026-12-08T23:27:29.000Z' && m.receipt?.kind === 'github_pages_publication' && m.receipt.pages_run === '48186261396' && m.receipt.commit === '71a21c6829fa80c84621a3d54f5502928b12ad86'));
  const robobuilder = upd.filter((m) => m.batch.id === 'robobuilder-2026-12-09');
  assert.deepEqual(robobuilder.map((m) => [m.benchmark_id, m.change_class]), [['bm-robobuilder', 'coverage_expansion']]);
  const expansion = upd.filter(m=>m.batch.id==='benchmarks-expansion-2026-12-11');
  assert.equal(expansion.length,5);assert.ok(expansion.every(m=>m.change_class==='coverage_expansion'));
  const radar = upd.filter((m) => m.batch.id === 'radar-catalogue-2026-12-11');
  assert.deepEqual(radar.map((m) => [m.benchmark_id, m.change_class]), [['bm-humanoiddojo', 'coverage_expansion']]);
  assert.deepEqual(radar[0].observations, []);
  assert.deepEqual(radar[0].measured_changes, []);
  assert.equal(Boolean(radar[0].first_published_at), Boolean(radar[0].receipt));
  const redesign=upd.filter(m=>m.batch.id==='benchmarks-three-levels-2026-12-14');
  assert.equal(redesign.length,6);assert.ok(redesign.every(m=>m.origin==='product_update'));
  // 15 Dec 2026: 33 benchmark descriptions revised with sources; no result was added or changed.
  const trust = upd.filter((m) => m.batch.id === 'catalogue-trust-2026-12-15');
  assert.equal(trust.length, 33);
  assert.ok(trust.every((m) => m.change_class === 'revision' && m.measured_changes.length === 0 && m.changes.every((c) => c.kind === 'benchmark_revised')));
  // 16 Dec 2026: SE3 RoboDojo Real and SE3 Industrial 1.0 are new resources with their results.
  const se3 = upd.filter((m) => m.batch.id === 'wh-se3-benchmark-20261216-01');
  assert.deepEqual(se3.map((m) => [m.benchmark_id, m.change_class]).sort(), [['bm-se3-industrial', 'coverage_expansion'], ['bm-se3-robodojo-real', 'coverage_expansion']]);
  assert.equal(se3.reduce((n, m) => n + m.observations.length, 0), 192);
  assert.equal(upd.length, pilotBatch.length + agentic.length + robobuilder.length + expansion.length + radar.length + redesign.length + trust.length + se3.length);
  const rc = pilotBatch.find((m) => m.benchmark_id === 'bm-robodojo-rc-tier1');
  assert.deepEqual(rc.source_publication_dates, ['2026-11-22']);
  assert.equal(rc.batch.id, 'eval3-pilot-2026-12-07');
  // The backfilled protocol records of already-published benchmarks are history, not new.
  assert.deepEqual(events.milestones.find((m) => m.benchmark_id === 'bm-robodojo').protocol_ids, ['bp-robodojo']);
  assert.equal(events.milestones.find((m) => m.benchmark_id === 'bm-robodojo').origin, 'historical_baseline');
  // The committed pilot batch carries the real first Pages publication of merge 9f20920c (deploy job 147721967885).
  assert.ok(pilotBatch.every((m) => m.first_published_at === '2026-12-08T18:52:24.538Z' && m.receipt?.kind === 'github_pages_publication' && m.receipt.pages_run === '48135068368' && m.receipt.commit === '9f20920cb8c7f914cb71551e4a277b91abe7ae6b'));
  // Sealing itself, on an unsealed copy: only product updates get the receipt, and a batch is sealed once.
  const unsealed = { ...events, milestones: events.milestones.map((m) => (m.origin === 'product_update' ? { ...m, first_published_at: null, receipt: null } : m)) };
  const sealed = sealBatch(unsealed, { batchId: 'eval3-pilot-2026-12-07', publishedAt: '2026-12-08T10:00:00Z', pagesRun: '123456789', commit: 'a'.repeat(40) });
  assert.ok(sealed.milestones.filter((m) => m.batch.id === 'eval3-pilot-2026-12-07').every((m) => m.first_published_at === '2026-12-08T10:00:00.000Z' && m.receipt.pages_run === '123456789'));
  assert.ok(sealed.milestones.filter((m) => m.batch.id === 'agentic3-20261208').every((m) => m.first_published_at === null && m.receipt === null), 'sealing one batch never seals another');
  assert.ok(sealed.milestones.filter((m) => m.origin === 'historical_baseline').every((m) => m.first_published_at === null));
  assert.throws(() => sealBatch(sealed, { batchId: 'eval3-pilot-2026-12-07', publishedAt: '2026-12-08T10:00:00Z', pagesRun: '123456789', commit: 'a'.repeat(40) }), /already sealed/);
});

// Synthetic next state: every factor of cfg-set-astra-codex stated (so nothing is unknown), applied to both snapshots.
const fullyStated = (cfgSnap) => {
  const c = structuredClone(cfgSnap);
  const cfg = c.configurations.find((x) => x.id === 'cfg-set-astra-codex');
  for (const [k, f] of Object.entries(cfg.factors)) if (f.basis !== 'source_stated') cfg.factors[k] = { ...f, basis: 'source_stated', value: `synthetic ${k}`, missing_reason: null, locator: 'synthetic' };
  return c;
};
// Replace SET_A by a new observation id (same group, model, configuration), optionally with other values, in next.
function replaceSet(state, patch) {
  const next = structuredClone(state);
  const old = next.atlas.results.find((r) => r.id === SET_A);
  const id = 'res-set-bottle-astra-20261201-success';
  next.atlas.results = next.atlas.results.filter((r) => r.id !== SET_A);
  next.atlas.results.push({ ...old, id, result_id: id, ...patch });
  const cfg = next.configurations.configurations.find((c) => c.id === 'cfg-set-astra-codex');
  cfg.result_ids = cfg.result_ids.map((x) => (x === SET_A ? id : x));
  next.configurations.results = next.configurations.results.map((r) => (r.id === SET_A ? { ...r, ...patch, id, configuration_id: 'cfg-set-astra-codex' } : r));
  return { next, id };
}
const prevState = (cfgSnap = snapshot) => ({ atlas, configurations: cfgSnap });
const fileFor = (state) => initialEvents({ ...state, establishedAt: '2026-12-07T00:00:00Z' });
const batch = (file, prev, next, id = 'synthetic-1') => recordBatch(file, { prev, next, batchId: id, detectedAt: '2026-12-08T00:00:00Z' }).milestones.filter((m) => m.batch.id === id);

test('events: a measured change is ordered only with equal denominators and no unknown factor', () => {
  const stated = prevState(fullyStated(snapshot));
  const up = replaceSet(stated, { value: 2 });
  const m = batch(fileFor(stated), stated, up.next).find((x) => x.benchmark_id === 'bm-six-easy-tasks');
  assert.equal(m.change_class, 'measured_change');
  assert.equal(m.measured_changes[0].movement, 'improved');
  assert.deepEqual(m.measured_changes[0].limits, []);
  assert.match(m.measured_changes[0].note, /no cause is attributed/);
  // With the published configuration (two factors not established) the same change is not ordered.
  const real = prevState();
  const m2 = batch(fileFor(real), real, replaceSet(real, { value: 2 }).next).find((x) => x.benchmark_id === 'bm-six-easy-tasks');
  assert.equal(m2.measured_changes[0].movement, 'not_ordered');
  assert.match(m2.measured_changes[0].limits.join(' '), /adaptation_practice, model_call_budget/);
});

test('events (Codex regression): 5/6 then 8/12 full successes are never "improved"', () => {
  const stated = prevState(fullyStated(snapshot));
  // Previous state: 5 of 6.
  const five = replaceSet(stated, { value: 5, n_evals: 6 });
  const prev = five.next;
  // Next: that observation replaced by 8 of 12 (a lower completion fraction).
  const next = structuredClone(prev);
  const old = next.atlas.results.find((r) => r.id === five.id);
  const id = 'res-set-bottle-astra-20261202-success';
  next.atlas.results = next.atlas.results.filter((r) => r.id !== five.id);
  next.atlas.results.push({ ...old, id, result_id: id, value: 8, n_evals: 12 });
  const cfg = next.configurations.configurations.find((c) => c.id === 'cfg-set-astra-codex');
  cfg.result_ids = cfg.result_ids.map((x) => (x === five.id ? id : x));
  next.configurations.results = next.configurations.results.map((r) => (r.id === five.id ? { ...r, value: 8, n_evals: 12, id } : r));
  const m = batch(fileFor(prev), prev, next).find((x) => x.benchmark_id === 'bm-six-easy-tasks');
  assert.notEqual(m.measured_changes[0]?.movement, 'improved');
  assert.equal(m.measured_changes[0].movement, 'not_ordered');
  assert.match(m.measured_changes[0].limits.join(' '), /different or unstated denominators \(6 and 12\)/);
});

test('events (Codex regression): a changed robot factor is a revision, never a measured change', () => {
  const stated = prevState(fullyStated(snapshot));
  const { next } = replaceSet(stated, { value: 2 });
  next.configurations.configurations.find((c) => c.id === 'cfg-set-astra-codex').factors.robot_embodiment.value = 'Another robot';
  const m = batch(fileFor(stated), stated, next).find((x) => x.benchmark_id === 'bm-six-easy-tasks');
  assert.deepEqual(m.measured_changes, []);
  assert.notEqual(m.change_class, 'measured_change');
  assert.match(m.summary, /Not read as a measured change: .*configuration factors differ: robot_embodiment/);
  // A different unit or metric is refused too.
  const u = replaceSet(stated, { value: 2, unit: 'tasks' }).next;
  assert.deepEqual(batch(fileFor(stated), stated, u).find((x) => x.benchmark_id === 'bm-six-easy-tasks').measured_changes, []);
});

test('events (Codex regression): an observation date is never relabelled as a source publication date', () => {
  const real = prevState();
  const { next } = replaceSet(real, { result_date: '2026-11-30', date_meaning: 'Trial date stated by the source; not a publication date' });
  const m = batch(fileFor(real), real, next).find((x) => x.benchmark_id === 'bm-six-easy-tasks');
  assert.ok(!m.source_publication_dates.includes('2026-11-30'));
  assert.deepEqual(m.source_publication_dates, [snapshot.configurations.find((c) => c.id === 'cfg-set-astra-codex').dates.source_publication_date].filter(Boolean));
  const o = m.observations.find((x) => x.result_id === 'res-set-bottle-astra-20261201-success');
  assert.equal(o.result_date, '2026-11-30');
  assert.match(o.date_meaning, /Trial date/);
});

test('events (Codex regression): a later withdrawal removes the measured values and movement, not only observations', () => {
  const stated = prevState(fullyStated(snapshot));
  const up = replaceSet(stated, { value: 2 });
  const f1 = recordBatch(fileFor(stated), { prev: stated, next: up.next, batchId: 'synthetic-1', detectedAt: '2026-12-08T00:00:00Z' });
  assert.equal(servedMilestones(f1).find((m) => m.batch.id === 'synthetic-1' && m.benchmark_id === 'bm-six-easy-tasks').measured_changes.length, 1);
  const next2 = structuredClone(up.next);
  next2.atlas.results = next2.atlas.results.filter((r) => r.id !== up.id);
  const cfg = next2.configurations.configurations.find((c) => c.id === 'cfg-set-astra-codex');
  cfg.result_ids = cfg.result_ids.filter((x) => x !== up.id);
  next2.configurations.results = next2.configurations.results.filter((r) => r.id !== up.id);
  const f2 = recordBatch(f1, { prev: up.next, next: next2, batchId: 'synthetic-2', detectedAt: '2026-12-09T00:00:00Z' });
  const served = servedMilestones(f2);
  const earlier = served.find((m) => m.batch.id === 'synthetic-1' && m.benchmark_id === 'bm-six-easy-tasks');
  assert.deepEqual(earlier.measured_changes, []);
  assert.notEqual(earlier.change_class, 'measured_change');
  assert.ok(!JSON.stringify(earlier).includes('"improved"'));
  assert.ok(!earlier.observations.some((o) => o.result_id === up.id));
  assert.ok(earlier.superseded_result_ids.includes(up.id));
  assert.match(earlier.summary, /later revised or withdrawn/);
  assert.equal(served.find((m) => m.batch.id === 'synthetic-2').change_class, 'withdrawal');
});

test('events: an in-place revision is a correction; recording against another state is refused', () => {
  const real = prevState();
  const next = structuredClone(real);
  next.atlas.results = next.atlas.results.map((r) => (r.id === RC_I ? { ...r, source_locator: 'corrected locator' } : r));
  const f0 = fileFor(real);
  const ms = batch(f0, real, next);
  assert.equal(ms.find((m) => m.benchmark_id === 'bm-robodojo-rc-tier1').change_class, 'correction');
  const f1 = recordBatch(f0, { prev: real, next, batchId: 'synthetic-1', detectedAt: '2026-12-08T00:00:00Z' });
  assert.throws(() => recordBatch(f1, { prev: real, next, batchId: 'synthetic-2', detectedAt: 'x' }), /not the state recorded/);
});

test('end to end (Codex regression): withdrawing a configuration and hiding its results exports and records a withdrawal', () => {
  // Master: cfg-set-astra-codex withdrawn (the master keeps its row and result ids); the atlas no longer publishes
  // its six results.
  const t = tabs();
  const row = t.configurations.find((c) => c.configuration_id === 'cfg-set-astra-codex');
  row.status = 'withdrawn';
  const hidden = new Set(JSON.parse(row.result_ids));
  assert.equal(hidden.size, 6);
  const atlas2 = structuredClone(atlas);
  atlas2.results = atlas2.results.filter((r) => !hidden.has(r.id));
  assert.deepEqual(configurationProblems(t, atlas2), []);
  const snap2 = buildConfigurations(t, atlas2, {});
  assert.deepEqual(configurationSnapshotProblems(snap2), []);
  assert.ok(!snap2.configurations.some((c) => c.id === 'cfg-set-astra-codex'), 'a withdrawn configuration is not served');
  assert.ok(!snap2.results.some((r) => hidden.has(r.id)));
  // A published configuration still may not point at a hidden result.
  const t2 = tabs();
  assert.ok(configurationProblems(t2, atlas2).some((p) => /is not in the published atlas/.test(p)));
  // Events: the batch is a withdrawal; the earlier values are no longer served.
  const f = recordBatch(events, { prev: { atlas, configurations: snapshot }, next: { atlas: atlas2, configurations: snap2 }, batchId: 'synthetic-withdrawal', detectedAt: '2026-12-08T00:00:00Z' });
  const m = f.milestones.find((x) => x.batch.id === 'synthetic-withdrawal' && x.benchmark_id === 'bm-six-easy-tasks');
  assert.equal(m.change_class, 'withdrawal');
  assert.deepEqual(m.changes.find((c) => c.kind === 'configuration_withdrawn').ids, ['cfg-set-astra-codex']);
  assert.deepEqual(eventsProblems(f, { atlas: atlas2, configurations: snap2 }), []);
  const pilot = servedMilestones(f).find((x) => x.batch.id === 'eval3-pilot-2026-12-07' && x.benchmark_id === 'bm-six-easy-tasks');
  assert.ok(!pilot || !pilot.observations.some((o) => hidden.has(o.result_id)));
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
  // The description revision of 15 Dec 2026 is a second product update.
  assert.deepEqual(ev.milestones.map((m) => [m.batch.id, m.origin]).sort(), [['catalogue-trust-2026-12-15', 'product_update'], ['eval3-pilot-2026-12-07', 'product_update']]);
});

test('CLI (Codex regression): both exporters execute their check from a path with reserved URL characters and through a symlink alias', async () => {
  const { cpSync, mkdtempSync, rmSync } = await import('node:fs');
  const { spawnSync } = await import('node:child_process');
  const { tmpdir } = await import('node:os');
  const { join } = await import('node:path');
  const { fileURLToPath } = await import('node:url');
  const repo = fileURLToPath(new URL('../', import.meta.url));
  const base = mkdtempSync(join(tmpdir(), 'wh-entry-'));
  const dir = join(base, 'Why Humanoid? #1');
  try {
    for (const p of ['tools/export-evaluations.mjs', 'tools/export-benchmarks.mjs', 'server/src', 'data/benchmarks', 'ops/evaluated-configurations', 'ops/agentic-operations']) cpSync(join(repo, p), join(dir, p), { recursive: true });
    const run = (script, args) => spawnSync(process.execPath, [join(dir, script), ...args], { cwd: dir, encoding: 'utf8' });
    const ev = run('tools/export-evaluations.mjs', ['--check', '--from', join(dir, 'ops/agentic-operations/pilot/2026-12-08-native-readback.json')]);
    assert.equal(ev.status, 0, ev.stderr);
    assert.match(ev.stdout, /equal to the workbook export/, 'the check ran (a silent zero exit is not a pass)');
    const bm = run('tools/export-benchmarks.mjs', ['--check']);
    assert.equal(bm.status, 0, bm.stderr);
    assert.match(bm.stdout, /allowlisted fields only/);
    // A failing check still fails from that path.
    const snap = join(dir, 'data/benchmarks/configurations.json');
    const s = JSON.parse(readFileSync(snap, 'utf8'));
    s.results[0].value = 'not a number';
    (await import('node:fs')).writeFileSync(snap, JSON.stringify(s));
    const bad = run('tools/export-evaluations.mjs', ['--check']);
    assert.notEqual(bad.status, 0);
    // A symlink alias of the same directory (like /var and /private/var on macOS) still runs the check.
    const { symlinkSync } = await import('node:fs');
    const alias = join(base, 'alias');
    symlinkSync(dir, alias, 'dir');
    const viaAlias = spawnSync(process.execPath, [join(alias, 'tools/export-benchmarks.mjs'), '--check'], { cwd: alias, encoding: 'utf8' });
    assert.equal(viaAlias.status, 0, viaAlias.stderr);
    assert.match(viaAlias.stdout, /allowlisted fields only/, 'a silent zero exit through an alias is not a pass');
    const badAlias = spawnSync(process.execPath, [join(alias, 'tools/export-evaluations.mjs'), '--check'], { cwd: alias, encoding: 'utf8' });
    assert.notEqual(badAlias.status, 0);
  } finally { rmSync(base, { recursive: true, force: true }); }
});

test('master vocabularies (Codex regression): inherited Object.prototype names are not valid values', () => {
  for (const bad of ['constructor', 'toString', '__proto__', 'hasOwnProperty']) {
    const t1 = tabs(); t1.protocols[0].lineage_relation = bad;
    assert.ok(configurationProblems(t1, atlas).some((p) => /LINEAGE_RELATION/.test(p)), `lineage ${bad}`);
    const t2 = tabs(); t2.comparisons[0].isolation = bad;
    assert.ok(configurationProblems(t2, atlas).some((p) => /ISOLATION/.test(p)), `isolation ${bad}`);
    const t3 = tabs(); const m = JSON.parse(t3.protocols[0].measures); m[0].kind = bad; t3.protocols[0].measures = JSON.stringify(m);
    assert.ok(configurationProblems(t3, atlas).some((p) => /kind must be/.test(p)), `measure kind ${bad}`);
    const t4 = tabs(); const f = JSON.parse(t4.configurations[0].factors); const k = Object.keys(f)[0]; f[k] = { ...f[k], basis: bad }; t4.configurations[0].factors = JSON.stringify(f);
    assert.ok(configurationProblems(t4, atlas).some((p) => /basis/.test(p)), `factor basis ${bad}`);
  }
});

test('static page /benchmarks/configurations/: every configuration and result, both comparison kinds, acceptance links carry only the public id', async () => {
  const { renderConfigurations, acceptanceLink } = await import('./configurations-view.mjs');
  const { fmtValue } = await import('../server/src/benchmarks/configurations.js');
  const html = renderConfigurations(snapshot);
  for (const c of snapshot.configurations) assert.match(html, new RegExp(`id="${c.id}"`));
  const configured = snapshot.results.filter((r) => r.configuration_id);
  for (const r of configured) {
    assert.match(html, new RegExp(`id="${r.id}"`));
    assert.ok(html.includes(`href="${acceptanceLink(r.id)}"`), r.id);
  }
  assert.equal((html.match(/#planner\/acceptance\//g) ?? []).length, configured.length);
  assert.doesNotMatch(html, /#planner\/acceptance\/[^"]*[?&]/, 'no query string, threshold or note in the link');
  assert.match(html, /Source contrast, not a controlled comparison/);
  assert.match(html, /Not comparable: RoboDojo-RC Tier 1/);
  assert.match(html, /their results are not interchangeable/);
  assert.doesNotMatch(html, /\brank(ed|ing)? (first|#1)|winner:|saturated|retired/i);
  // Values keep unit and measure kind.
  assert.equal(fmtValue({ value: 97, unit: '%', measure_kind: 'mean_score', n_evals: 120 }), '97%');
  assert.equal(fmtValue({ value: 0, unit: 'episodes', measure_kind: 'full_success', n_evals: 6 }), '0 of 6 episodes');
  assert.equal(fmtValue({ value: 65, unit: '%', measure_kind: 'full_success', n_evals: 900 }), '65%');
  assert.equal(fmtValue({ value: null, unit: '%', measure_kind: 'progress', n_evals: null }), 'not reported');
});
