// Conceptual task replay contract 1: validation, geometric check, evidence/hypothesis ledger, physical tests, binding to a
// release, translations and verified visual models. Synthetic scenes only.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { EXAMPLES, LABELS, PATTERNS, ROBOT_CLASSES, VISUAL_MODELS, bindingProblems, checkScene, label, ledger, physicalTests, replayUrl, validateScene } from '../simulators/assets/task-replay/model.mjs';

const clone = (k) => structuredClone(EXAMPLES[k]);
const fields = (r) => (r.problems ?? []).map((p) => `${p.field}:${p.problem}`);

test('both synthetic examples are valid, playable and declared synthetic', () => {
  for (const k of Object.keys(EXAMPLES)) {
    const { scene, problems } = validateScene(clone(k));
    assert.equal(problems, undefined, k);
    assert.equal(checkScene(scene).playable, true, k);
    assert.ok(ledger(scene).every((l) => l.basis === 'synthetic' && l.class === 'hypothesis'), k);
  }
});

test('every robot class fits at least one pattern; incompatible pairs are refused', () => {
  for (const c of ROBOT_CLASSES) assert.ok(Object.values(PATTERNS).some((l) => l.includes(c)), c);
  const s = clone('station'); s.pattern = 'mobile_transfer'; s.points = { start: s.points.start, end: s.points.end }; s.envelope = { half_width: 0.4, ahead: 0, behind: 0 };
  assert.ok(fields(validateScene(s)).includes('pattern:not_for_this_robot_class'));
  const amr = clone('transfer'); amr.robot_class = 'amr';
  assert.ok(fields(validateScene(amr)).includes('visual_model:humanoid_models_only'));
  amr.visual_model = null;
  assert.equal(validateScene(amr).problems, undefined);
});

test('values are refused, never clamped: ranges, area bounds, unknown fields, missing sources, list limits', () => {
  const cases = [
    [(s) => { s.area.length = 0; }, 'area.length:out_of_range'],
    [(s) => { s.points.end.x = 40; }, 'points.end:outside_area'],
    [(s) => { s.envelope.half_width = -1; }, 'envelope.half_width:out_of_range'],
    [(s) => { s.obstacles[0].x = 99; }, 'obstacles[0]:outside_area'],
    [(s) => { s.measurements.envelope.source = ' '; }, 'measurements.envelope.source:required'],
    [(s) => { s.measurements.area.basis = 'guess'; }, 'measurements.area.basis:not_an_option'],
    [(s) => { s.cycle_time_s = 12; }, 'cycle_time_s:unknown_field'],
    [(s) => { s.envelope.speed = 1; }, 'envelope.speed:unknown_field'],
    [(s) => { s.visual_model = 'made_up'; }, 'visual_model:not_a_verified_model'],
    [(s) => { s.obstacles = Array.from({ length: 13 }, () => ({ ...s.obstacles[0] })); }, 'obstacles:list_of_up_to_12'],
    [(s) => { s.schema = 'other/1'; }, 'schema:unsupported_schema'],
    [(s) => { s.task = 'x'.repeat(201); }, 'task:required'],
  ];
  for (const [change, expected] of cases) { const s = clone('transfer'); change(s); assert.ok(fields(validateScene(s)).includes(expected), expected + ' got ' + fields(validateScene(s))); }
});

test('the geometric check finds overlaps, area exits and stations outside the stated reach; margins count', () => {
  const s = clone('transfer'); s.obstacles[0].z = 2.0;
  const c = checkScene(validateScene(s).scene);
  assert.equal(c.status, 'conflict'); assert.equal(c.playable, false); assert.deepEqual(c.conflicts.map((x) => x.label), ['Pallet']);
  const ahead = clone('transfer'); ahead.obstacles = [{ label: 'Rack', x: 8.5, z: 2, width: 0.4, depth: 0.4, height: 2 }];
  assert.equal(checkScene(validateScene(ahead).scene).playable, false, 'the margin ahead of the end point is part of the envelope');
  ahead.envelope.ahead = 0.2; assert.equal(checkScene(validateScene(ahead).scene).playable, true);
  const edge = clone('transfer'); edge.points.start.z = 0.4;
  assert.ok(checkScene(validateScene(edge).scene).conflicts.some((x) => x.kind === 'outside_area'));
  const st = clone('station'); st.envelope.reach = 0.6;
  assert.deepEqual(checkScene(validateScene(st).scene).conflicts.map((x) => x.point), ['start', 'end']);
  const tool = clone('station'); tool.obstacles = [{ label: 'Sensor', x: 2.05, z: 1.45, width: 0.1, depth: 0.1, height: 1 }];
  assert.equal(checkScene(validateScene(tool).scene).playable, false);
});

test('no output carries time, capacity, payload or safety values', () => {
  for (const k of Object.keys(EXAMPLES)) {
    const { scene } = validateScene(clone(k));
    const text = JSON.stringify([checkScene(scene), ledger(scene), physicalTests(scene)]);
    assert.doesNotMatch(text, /cycle_time|throughput|capacity|per_hour|payload_kg|safe\b/i);
  }
});

test('physical tests cover the pattern, the hypotheses, the conflicts and the analyst additions', () => {
  const s = clone('transfer'); s.obstacles[0].z = 2.0; s.physical_tests = ['Check the ramp at the dock'];
  s.measurements.area = { basis: 'measured', source: 'Laser survey, 2026-12-01 (synthetic)' };
  const scene = validateScene(s).scene, list = physicalTests(scene);
  const keys = list.map((x) => x.key ?? x.text);
  for (const k of ['test_route_survey', 'test_stop_restart', 'test_risk_assessment', 'test_configuration_motion', 'test_resolve_obstacle', 'Check the ramp at the dock']) assert.ok(keys.includes(k), k);
  assert.deepEqual(list.filter((x) => x.key === 'test_replace_group').map((x) => x.group), ['layout', 'envelope', 'obstacles']);
  const station = physicalTests(validateScene(clone('station')).scene).map((x) => x.key);
  assert.ok(station.includes('test_reach_payload') && !station.includes('test_route_survey') && !station.includes('test_configuration_motion'));
});

test('a scene binds to one task priority and one alternative with the same robot class', () => {
  const scene = validateScene(clone('station')).scene;
  const content = { priorities: [{ task: scene.task }], alternatives: [{ title: scene.option, approach: 'cobot' }] };
  assert.deepEqual(bindingProblems(scene, content), []);
  assert.deepEqual(bindingProblems({ ...scene, task: 'Another task' }, content).map((p) => p.problem), ['not_a_task_of_this_release']);
  assert.deepEqual(bindingProblems(scene, { ...content, alternatives: [{ title: scene.option, approach: 'amr' }] }).map((p) => p.problem), ['does_not_match_the_option_approach']);
  assert.deepEqual(bindingProblems(scene, { ...content, alternatives: [{ title: scene.option, approach: 'process_change' }] }).map((p) => p.problem), ['does_not_match_the_option_approach']);
});

test('English and Spanish labels have the same keys, Spanish style rules hold, and the private link is per release', () => {
  assert.deepEqual(Object.keys(LABELS.es).sort(), Object.keys(LABELS.en).sort());
  for (const v of Object.values(LABELS.es)) { assert.doesNotMatch(v, /—|crucial/i); }
  for (const v of Object.values(LABELS.en)) { assert.doesNotMatch(v, /—|crucial/i); }
  assert.equal(label('es', 'c_outside_reach', { point: 'start' }), 'El punto de inicio está fuera del alcance indicado.');
  assert.equal(replayUrl('case_abc123', 'rel_xyz789', 'es'), 'https://whyhumanoid.com/app/#planner/case_abc123/replay/rel_xyz789?lang=es');
  assert.equal(replayUrl('case_abc123', 'rel_xyz789', 'en'), 'https://whyhumanoid.com/app/#planner/case_abc123/replay/rel_xyz789');
});

test('visual models are exactly the verified local models, with their licences', () => {
  const provenance = JSON.parse(readFileSync(new URL('../simulators/assets/models/provenance.json', import.meta.url)));
  const metadata = JSON.parse(readFileSync(new URL('../simulators/assets/models/metadata.json', import.meta.url)));
  assert.deepEqual(Object.keys(VISUAL_MODELS).sort(), provenance.models.map((m) => m.id).sort());
  for (const [id, m] of Object.entries(VISUAL_MODELS)) {
    assert.equal(m.licence, metadata.find((x) => x.id === id).license, id);
    assert.ok(readFileSync(new URL(`../simulators/assets/models/${id}/LICENSE.txt`, import.meta.url)).length > 0, id);
  }
});
