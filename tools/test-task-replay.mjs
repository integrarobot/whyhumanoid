// Conceptual task replay contract 1: validation, geometric check, evidence/hypothesis ledger, physical tests, binding to a
// release, translations and verified visual models. Synthetic scenes only.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { AUTOMATED_ABSENCE, EXAMPLES, LABELS, LOCAL_SOURCE, PATTERNS, ROBOT_CLASSES, VISUAL_MODELS, bindingProblems, checkScene, label, ledger, localVariant, physicalTests, replayUrl, turnRadius, validateAbsence, validateScene } from '../simulators/assets/task-replay/model.mjs';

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
    [(s) => { s.task.title = 'x'.repeat(201); }, 'task.title:required'],
    [(s) => { s.task = 'Move totes'; }, 'task:required'],
    [(s) => { s.option.key = 'alternatives'; }, 'option.key:invalid_release_key'],
    [(s) => { delete s.option.configuration; }, 'option.configuration:required'],
    [(s) => { s.points.waypoints = [{ x: 1.22, z: 2 }]; }, 'points.waypoints[0]:points_too_close'],
  ];
  for (const [change, expected] of cases) { const s = clone('transfer'); change(s); assert.ok(fields(validateScene(s)).includes(expected), expected + ' got ' + fields(validateScene(s))); }
});

test('the geometric check finds overlaps, area exits and stations outside the stated reach; margins count', () => {
  const s = clone('transfer'); s.obstacles[0].z = 2.0;
  const c = checkScene(validateScene(s).scene);
  assert.equal(c.status, 'conflict'); assert.equal(c.playable, false); assert.deepEqual(c.conflicts.map((x) => x.label), ['Pallet']);
  const ahead = clone('transfer'); ahead.obstacles = [{ label: 'Rack', x: 8.35, z: 2, width: 0.4, depth: 0.4, height: 2 }];
  assert.equal(checkScene(validateScene(ahead).scene).playable, false, 'the margin ahead of the end point is part of the envelope');
  ahead.envelope.ahead = 0.2; assert.equal(checkScene(validateScene(ahead).scene).playable, true);
  const edge = clone('transfer'); edge.points.start.z = 0.4;
  assert.ok(checkScene(validateScene(edge).scene).conflicts.some((x) => x.kind === 'outside_area'));
  const st = clone('station'); st.envelope.reach = 0.6;
  assert.ok(fields(validateScene({ ...clone('station'), envelope: { reach: 0.9, clearance: 0.1 } })).includes('envelope.base_radius:out_of_range'));
  assert.deepEqual(checkScene(validateScene(st).scene).conflicts.map((x) => x.point), ['start', 'end']);
  const tool = clone('station'); tool.obstacles = [{ label: 'Sensor', x: 2.05, z: 1.45, width: 0.1, depth: 0.1, height: 1 }];
  assert.equal(checkScene(validateScene(tool).scene).playable, false);
});

test('review R1: the envelope turning at a waypoint is swept conservatively; the fixed base is occupied space; the unmodelled arm path blocks', () => {
  // Outer side of the waypoint (4.3, 1.2): beyond the half width from both segments but within the turning radius.
  const turn = clone('transfer'); turn.obstacles = [{ label: 'Bin', x: 4.3, z: 0.45, width: 0.2, depth: 0.2, height: 1 }];
  const r = validateScene(turn).scene;
  assert.ok(turnRadius(r.envelope) > 0.65 + 0.1);
  const c = checkScene(r);
  assert.equal(c.playable, false); assert.deepEqual(c.conflicts.map((x) => x.kind), ['obstacle_turn']);
  const far = clone('transfer'); far.obstacles = [{ label: 'Bin', x: 4.3, z: 0.05, width: 0.1, depth: 0.1, height: 1 }];
  assert.equal(checkScene(validateScene(far).scene).conflicts.some((x) => x.label === 'Bin'), false, 'outside the turning disc and the swept rectangles');
  // The swept rectangle of a segment includes the margin behind its start.
  const back = clone('transfer'); back.obstacles = [{ label: 'Cart', x: 0.75, z: 2.1, width: 0.1, depth: 0.1, height: 1 }];
  assert.equal(checkScene(validateScene(back).scene).playable, false);
  // Turning disc leaving the area.
  const edge = clone('transfer'); edge.points.waypoints = [{ x: 4.3, z: 0.7 }];
  assert.ok(checkScene(validateScene(edge).scene).conflicts.some((x) => x.kind === 'outside_area'));
  // Fixed station: obstacle on the base, station inside the base, other obstacle within reach.
  const base = clone('station'); base.obstacles = [{ label: 'Column', x: 2, z: 1.5, width: 0.1, depth: 0.1, height: 2 }];
  assert.deepEqual(checkScene(validateScene(base).scene).conflicts.map((x) => x.kind), ['base_occupied']);
  const inside = clone('station'); inside.points.start = { x: 2.1, z: 1.5 };
  assert.ok(checkScene(validateScene(inside).scene).conflicts.some((x) => x.kind === 'station_in_base'));
  const near = clone('station'); near.obstacles = [{ label: 'Cabinet', x: 2.6, z: 0.9, width: 0.2, depth: 0.2, height: 1 }];
  const n = checkScene(validateScene(near).scene);
  assert.equal(n.status, 'indeterminate'); assert.equal(n.playable, false); assert.deepEqual(n.undetermined.map((x) => x.kind), ['arm_path_unmodelled']);
  assert.ok(physicalTests(validateScene(near).scene).some((x) => x.key === 'test_resolve_arm_path'));
});

test('review R1: a local edit turns the edited group into a local hypothesis and keeps the frozen measurement apart', () => {
  const measured = clone('transfer');
  for (const g of ['area', 'layout', 'envelope', 'obstacles']) measured.measurements[g] = { basis: 'measured', source: `Site survey ${g} (synthetic)` };
  const original = validateScene(measured).scene;
  const working = structuredClone(original); working.envelope.half_width = 0.5;
  working.measurements.envelope = { basis: 'measured', source: 'claimed locally' };
  const v = localVariant(original, working);
  assert.deepEqual(v.changed, ['envelope']);
  assert.deepEqual(v.scene.measurements.envelope, { basis: 'assumption', source: LOCAL_SOURCE });
  assert.equal(ledger(v.scene).find((l) => l.group === 'envelope').class, 'hypothesis');
  assert.equal(ledger(v.scene).find((l) => l.group === 'area').class, 'site_evidence');
  assert.equal(original.measurements.envelope.basis, 'measured', 'the frozen measurement is untouched');
  assert.ok(physicalTests(v.scene).some((x) => x.key === 'test_replace_group' && x.group === 'envelope'));
  // Changing a basis alone never upgrades an unchanged group either.
  const claim = structuredClone(original); claim.measurements.area = { basis: 'measured', source: 'other' };
  assert.deepEqual(localVariant(original, claim).scene.measurements.area, original.measurements.area);
  const removed = structuredClone(original); removed.obstacles = [];
  assert.equal(localVariant(original, removed).scene.measurements.obstacles, undefined);
});

test('review R1: a justified absence needs a reason and the pending measurements', () => {
  assert.deepEqual(validateAbsence(AUTOMATED_ABSENCE).absence, { reason: AUTOMATED_ABSENCE.reason, pending_measurements: [...AUTOMATED_ABSENCE.pending_measurements] });
  assert.ok(validateAbsence({ reason: 'short', pending_measurements: ['x'] }).problems);
  assert.ok(validateAbsence({ reason: AUTOMATED_ABSENCE.reason, pending_measurements: [] }).problems);
  assert.ok(validateAbsence({ reason: AUTOMATED_ABSENCE.reason, pending_measurements: [' '] }).problems);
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

test('a scene binds by release key, exact title and exact configuration; ambiguity is refused', () => {
  const scene = validateScene(clone('station')).scene;
  const content = { priorities: [{ task: scene.task.title }], alternatives: [{ title: scene.option.title, approach: 'cobot', configuration: scene.option.configuration }] };
  const p = (sc, c) => bindingProblems(sc, c).map((x) => x.problem);
  assert.deepEqual(p(scene, content), []);
  assert.deepEqual(p({ ...scene, task: { ...scene.task, title: 'Another task' } }, content), ['does_not_match_the_task_at_this_key']);
  assert.deepEqual(p({ ...scene, task: { ...scene.task, key: 'priorities[1]' } }, content), ['not_a_task_of_this_release']);
  assert.deepEqual(p(scene, { ...content, priorities: [...content.priorities, { task: scene.task.title.toUpperCase() }] }), ['ambiguous_task_title_in_release']);
  assert.deepEqual(p(scene, { ...content, alternatives: [...content.alternatives, { title: ` ${scene.option.title} `, approach: 'cobot', configuration: 'x' }] }), ['ambiguous_alternative_title_in_release']);
  assert.deepEqual(p(scene, { ...content, alternatives: [{ ...content.alternatives[0], configuration: undefined }] }), ['alternative_has_no_exact_configuration']);
  assert.deepEqual(p(scene, { ...content, alternatives: [{ ...content.alternatives[0], configuration: 'Other' }] }), ['does_not_match_the_alternative_configuration']);
  assert.deepEqual(p(scene, { ...content, alternatives: [{ ...content.alternatives[0], approach: 'amr' }] }), ['does_not_match_the_option_approach']);
  assert.deepEqual(p(scene, { ...content, alternatives: [{ ...content.alternatives[0], approach: 'process_change' }] }), ['does_not_match_the_option_approach']);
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

test('example loads (26 Dec 2026): pinned NVIDIA SimReady GLB with licence and audit, example mode only, no USD originals in the repository', async () => {
  const { createHash } = await import('node:crypto');
  const { readdirSync, statSync } = await import('node:fs');
  const sha = (p) => createHash('sha256').update(readFileSync(new URL(p, import.meta.url))).digest('hex');
  const audit = JSON.parse(readFileSync(new URL('./simready/audit.json', import.meta.url), 'utf8'));
  assert.deepEqual(Object.keys(audit).sort(), ['box', 'crate']);
  for (const item of Object.values(audit)) {
    assert.equal(sha(`../simulators/assets/task-replay/cargo/${item.glb}`), item.sha256GLB);
    assert.equal(item.license, 'CC-BY-4.0'); assert.deepEqual(item.unresolved, []);
    assert.match(item.source, /^https:\/\/huggingface\.co\/datasets\/nvidia\/simready-assets\/tree\/c87614185fef57102b9c9dc1d44b5fa7a2a5d844\//);
  }
  assert.equal(sha('../simulators/assets/task-replay/cargo/LICENSE.txt'), audit.box.licenseHash);
  assert.deepEqual(readdirSync(new URL('../simulators/assets/task-replay/cargo/', import.meta.url)).sort(), ['LICENSE.txt', 'box.glb', 'crate.glb']);
  const usd = []; const walk = (d) => { for (const n of readdirSync(d)) { if (['node_modules', '.git'].includes(n)) continue; const p = `${d}/${n}`; if (statSync(p).isDirectory()) walk(p); else if (/\.usd[ac]?$/i.test(n)) usd.push(p); } };
  walk(new URL('..', import.meta.url).pathname.replace(/\/$/, ''));
  assert.deepEqual(usd, [], 'USD originals stay outside the repository');
  const view = readFileSync(new URL('../simulators/assets/task-replay/view.js', import.meta.url), 'utf8');
  assert.equal((view.match(/mode === 'example' \? (cargoUI|installCargo)\(/g) ?? []).length, 2, 'cargo only in example mode');
  const cargo = readFileSync(new URL('../simulators/assets/task-replay/cargo.js', import.meta.url), 'utf8');
  assert.match(cargo, /no se usan ni se validan/); assert.match(cargo, /are not used or validated/);
  assert.doesNotMatch(cargo + readFileSync(new URL('./simready/README.md', import.meta.url), 'utf8'), /—|crucial/i);
  assert.doesNotMatch(cargo, /fetch\(|XMLHttpRequest|sendBeacon|localStorage/);
});
