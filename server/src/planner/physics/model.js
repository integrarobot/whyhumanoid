import { HttpError } from '../../http.js';
import { PHYSICS_CATALOGUE } from './catalogue.js';

export const PHYSICS_SCHEMA = 'whyhumanoid.physical-comparison/1';
export const PHYSICS_NOTICE = 'Experimental task fixtures, not a calibrated factory or proof of robot performance. Results are submitted by the team from browser computation. Selected video observations, measured inputs, vendor claims and assumptions keep their separate provenance. No physical pilot or requirement is accepted by this result.';
export const isPhysics = data => data?.schema === PHYSICS_SCHEMA;
export const stable = value => JSON.stringify(sort(value));
function sort(x) { return Array.isArray(x) ? x.map(sort) : x && typeof x === 'object' ? Object.fromEntries(Object.keys(x).sort().map(k => [k, sort(x[k])])) : x; }
const fail = field => { throw Object.assign(new HttpError(422, 'invalid_physics'), { body: { field } }); };
const text = (x, field, max = 2000, required = true) => { if (!required && (x == null || x === '')) return ''; if (typeof x !== 'string' || x.trim().length > max || required && !x.trim()) fail(field); return x.trim(); };
const num = (x, field, min, max) => { if (typeof x !== 'number' || !Number.isFinite(x) || x < min || x > max) fail(field); return x; };
const choice = (x, field, values) => { if (!values.includes(x)) fail(field); return x; };
const unique = (xs, field, max) => { if (!Array.isArray(xs) || !xs.length || xs.length > max || new Set(xs).size !== xs.length || xs.some(x => typeof x !== 'string')) fail(field); return xs; };

// Recomputed on read and before a result is saved. Unrelated case records do not change the evidence snapshot.
export function physicsSnapshot(records, items, input) {
  const media = records.find(r => r.kind === 'media' && r.id === input.media_ref);
  const item = id => { const i = items.find(i => i.id === id); return i ? { id: i.id, kind: i.kind, status: i.status, data: i.data } : null; };
  const ref = id => { const r = records.find(r => r.id === id); return r ? { id: r.id, kind: r.kind, data: r.data } : null; };
  return { media: media ? ref(media.id) : null, task: media ? item(media.data.task_ref) : null,
    observations: input.observation_refs.map(ref), options: input.alternatives.map(a => a.option_ref ? item(a.option_ref) : null) };
}
function parameter(raw, name, min, max) {
  if (!raw || typeof raw !== 'object') fail(name);
  const value = num(raw.value, name, min, max), low = num(raw.low ?? value, name + '.low', min, value), high = num(raw.high ?? value, name + '.high', value, max);
  return { value, low, high, basis: choice(raw.basis, name + '.basis', ['measured', 'vendor_claim', 'user_assumption']), source_note: text(raw.source_note, name + '.source_note') };
}
export function preparePhysics(records, items, raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) fail('plan');
  if (raw.scene_acknowledged !== true) fail('scene_acknowledged');
  const media = records.find(r => r.kind === 'media' && r.id === raw.media_ref);
  if (!media || !media.data.mime.startsWith('video/')) fail('video_source');
  if (!items.some(i => i.id === media.data.task_ref && i.kind === 'task')) fail('task');
  const refs = unique(raw.observation_refs, 'observation_refs', 12);
  for (const id of refs) { const r = records.find(r => r.id === id && r.kind === 'observation'); if (!r || r.data.media_ref !== media.id || r.data.status !== 'reviewed') fail('reviewed_observation'); }
  const task = choice(raw.task, 'task_template', ['pickup', 'transport']);
  const mass = parameter(raw.mass, 'mass', .2, 5), friction = parameter(raw.friction, 'friction', .1, 1.2);
  const target = { value: num(raw.target?.value, 'target', .05, task === 'pickup' ? 1.5 : 5), source_note: text(raw.target?.source_note, 'target.source_note'), metric: task === 'pickup' ? 'maximumLiftM' : 'maximumObjectTravelM', unit: 'm', basis: 'team_requirement' };
  if (!Array.isArray(raw.alternatives) || raw.alternatives.length < 2 || raw.alternatives.length > 3) fail('two_or_three_alternatives');
  const alternatives = raw.alternatives.map((a, index) => {
    const c = PHYSICS_CATALOGUE.configurations.find(c => c.id === a.configuration && c.tasks[task]); if (!c) fail('supported_configuration');
    const option_ref = text(a.option_ref, 'option_ref', 100, false);
    if (option_ref && !items.some(i => i.id === option_ref && i.kind === 'option')) fail('option_ref');
    return { id: 'alternative_' + index, label: text(a.label, 'label', 200), option_ref, configuration: c.id,
      speed: num(a.speed, 'speed', .1, .6), grip_force: num(a.grip_force, 'grip_force', 5, 120),
      mapping_note: text(a.mapping_note, 'mapping_note'), model: { id: c.model_id, name: c.name, source: c.source, source_version: c.source_version, limitations: c.limitations },
      controller_duration_s: c.tasks[task].duration_s, engine: c.engine };
  });
  if (new Set(alternatives.map(a => a.label.toLowerCase())).size !== alternatives.length) fail('distinct_alternative_labels');
  const input = { title: text(raw.title, 'title', 200), media_ref: media.id, observation_refs: refs, task, scene_note: text(raw.scene_note, 'scene_note'), scene_acknowledged: true, mass, friction, target, sensitivity: raw.sensitivity === true, alternatives };
  if (input.sensitivity && mass.high === mass.value && friction.low === friction.value) fail('sensitivity_bounds');
  const conditions = [{ id: 'nominal', mass: mass.value, friction: friction.value }];
  if (input.sensitivity) conditions.push({ id: 'higher_load_lower_friction', mass: mass.high, friction: friction.low });
  const runs = alternatives.flatMap(a => conditions.map(c => ({ id: a.id + ':' + c.id, alternative_id: a.id, condition: c.id,
    configuration: { modelId: a.model.id, engine: a.engine, task, settings: { mass: c.mass, friction: c.friction, speed: a.speed, gripForce: a.grip_force, objectOffsetX: 0, objectOffsetY: 0, kp: 60, kd: 3 } }, duration_s: a.controller_duration_s })));
  const plan = { schema: PHYSICS_SCHEMA, inputs: input, source_snapshot: physicsSnapshot(records, items, input), runtime_revision: PHYSICS_CATALOGUE.runtime_revision, runs, notice: PHYSICS_NOTICE };
  if (new TextEncoder().encode(stable(plan)).length > 40000) fail('evidence_scope_too_large');
  return plan;
}
function shape(raw) {
  if (!Array.isArray(raw) || raw.length > 10) fail('object_geometry');
  return raw.map(g => ({ type: choice(g.type, 'geometry.type', ['box', 'sphere', 'cylinder', 'capsule', 'ellipsoid', 'mesh']),
    size: Array.isArray(g.size) && g.size.length === 3 ? g.size.map(x => num(x, 'geometry.size', 0, 10)) : fail('geometry.size') }));
}
export function recordPhysics(plan, submissions) {
  if (!Array.isArray(submissions) || submissions.length !== plan.runs.length || new Set(submissions.map(s => s.id)).size !== submissions.length) fail('complete_run_set');
  const results = plan.runs.map(run => {
    const r = submissions.find(r => r.id === run.id); if (!r) fail('run_id');
    if (r.status === 'error') return { id: run.id, alternative_id: run.alternative_id, condition: run.condition, status: 'not_completed', error: text(r.error, 'runtime_error', 500), checks: null };
    if (r.status !== 'completed') fail('run_status');
    if (!Array.isArray(r.samples) || r.samples.length < 2 || r.samples.length > 160) fail('samples');
    const samples = r.samples.map((s, i) => { if (!Array.isArray(s) || s.length !== 5) fail('sample'); const row = [num(s[0], 'time', 0, run.duration_s + .02), num(s[1], 'travel', 0, 100), num(s[2], 'lift', -5, 5), num(s[3], 'tilt', 0, 180), num(s[4], 'torque', 0, 100000)]; if (i && row[0] <= r.samples[i - 1][0]) fail('sample_time_order'); return row; });
    if (samples[0][0] > .02) fail('initial_sample');
    const report = r.report; if (!report || typeof report.controller_passed !== 'boolean' || typeof report.effort_caps_known !== 'boolean') fail('controller_report');
    const elapsed = samples.at(-1)[0];
    const fall = report.fall_at_s === null ? null : num(report.fall_at_s, 'fall_at_s', 0, elapsed + .02);
    if (!Array.isArray(report.torque_limit_violations) || report.torque_limit_violations.length > 100) fail('torque_limit_violations');
    const violations = report.torque_limit_violations.map(x => text(x, 'joint', 120));
    if (Math.abs(num(report.object_mass_kg, 'object_mass_kg', .2, 5) - run.configuration.settings.mass) > 1e-6) fail('applied_mass_mismatch');
    if (stable(report.configuration) !== stable(run.configuration)) fail('applied_configuration_mismatch');
    const metrics = { maximumLiftM: Math.max(...samples.map(s => s[2])), maximumObjectTravelM: Math.max(...samples.map(s => s[1])), maximumBaseTiltDeg: Math.max(...samples.map(s => s[3])), maximumTorqueNm: Math.max(...samples.map(s => s[4])), elapsed_s: elapsed };
    const checks = { target_reached: metrics[plan.inputs.target.metric] + 1e-6 >= plan.inputs.target.value, source_controller_checks: report.controller_passed,
      no_detected_fall: fall === null && metrics.maximumBaseTiltDeg < 85, known_effort_caps: report.effort_caps_known, motor_caps_respected: violations.length === 0,
      completed_duration: Math.abs(elapsed - run.duration_s) < .02 };
    return { id: run.id, alternative_id: run.alternative_id, condition: run.condition, status: Object.values(checks).every(Boolean) ? 'met_modelled_checks' : 'did_not_meet_modelled_checks', checks, metrics, samples,
      reported_engine_version: text(report.engine_version, 'engine_version', 100), model_mass_kg: report.model_mass_kg == null ? null : num(report.model_mass_kg,'model_mass_kg',1,500), object_geometry: shape(report.object_geometry), fall_at_s: fall, torque_limit_violations: violations, provenance: 'team_submitted_browser_computation' };
  });
  const completed = results.filter(r => r.metrics);
  const same = completed.length === results.length && completed.every(r => r.object_geometry.length && stable(r.object_geometry) === stable(completed[0].object_geometry));
  return { ...plan, title: plan.inputs.title, status: 'recorded_simulation', summary: `${results.filter(r => r.status === 'met_modelled_checks').length}/${results.length} modelled runs met the recorded checks. This is not hardware acceptance.`, results,
    fall_detection_note: 'Failure detection uses the source controller fall report and a recorded free-base tilt threshold of 85 degrees. This is not a dynamic stability or safety certification.',
    comparability: { shared_load_and_friction: true, identical_reported_object_geometry: same, identical_fixture_geometry_established: false,
      note: 'Mass and friction are shared per condition. Object starting poses, source geometry, controller duration and grasp approximations may differ by model. No automatic ranking or production cycle-time inference.' }, provenance: 'team_submitted_browser_computation', notice: PHYSICS_NOTICE };
}

export function pilotBrief(data) {
  const target = data.inputs.target;
  return {
    scope: `Compare the recorded options on the real task, using source ${data.inputs.media_ref}. Simulation: ${data.summary} Confirm geometry, payload, controller and grasp suitability before the physical pilot.`,
    measures: `Measure accepted task completion, interventions, object lift/travel (${target.unit}), stability and cycle distribution. Simulated target: ${target.value} ${target.unit}. Record representative conditions and exceptions.`,
    acceptance: 'Define and agree hardware acceptance before starting. Simulation results do not accept this pilot or validate requirements.',
    stop_criteria: 'Stop on loss of control, unstable payload, unexpected contact or a breached agreed limit. Site-specific risk assessment and operator procedures are required.',
    targets: `Provisional model target: ${target.value} ${target.unit}. Agree a hardware target and accepted output definition before testing.`,
    review_criteria: `Simulation runtime ${data.runtime_revision}. Input provenance and model gaps: ${data.inputs.scene_note}. Test the declared load/friction bounds and unresolved assumptions.`,
    next_decisions: 'Compare measured hardware results with the hypotheses. Continue, adapt the process or stop based on the agreed pilot criteria.' };
}
