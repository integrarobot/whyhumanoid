// Conceptual task replay, contract 1 (24 Dec 2026). One pure module, shared by the Worker (validation of the frozen scene
// of a diagnostic release and its PDF chapter) and the browser (viewer and local editor), so both read the same scene the
// same way. A scene is a simplified top-down layout of one task with one option: an area, the stations, a path or a fixed
// base, a stated robot envelope and box obstacles. The only check is geometric overlap of that simplified layout. Nothing
// here computes or implies a cycle time, throughput, capacity, payload, stability, stopping distance or safety. Every
// measurement group carries its basis and source, so evidence and hypothesis stay separate. Distances are metres.

export const SCHEMA = 'whyhumanoid.task-replay/1';
export const ROBOT_CLASSES = ['humanoid', 'mobile_manipulator', 'amr', 'cobot', 'industrial_robot'];
export const PATTERNS = { mobile_transfer: ['humanoid', 'mobile_manipulator', 'amr'], fixed_station: ['humanoid', 'mobile_manipulator', 'cobot', 'industrial_robot'] };
export const BASES = ['measured', 'site_drawing', 'supplier_document', 'assumption', 'synthetic'];
export const GROUPS = ['area', 'layout', 'envelope', 'obstacles'];
const EVIDENCE = { measured: 'site_evidence', site_drawing: 'site_evidence', supplier_document: 'supplier_statement', assumption: 'hypothesis', synthetic: 'hypothesis' };
export const LIMITS = Object.freeze({ area: [2, 200], half_width: [0.1, 5], margin: [0, 5], reach: [0.2, 5], clearance: [0, 2], base_radius: [0.05, 2], size: [0.05, 50], height: [0.05, 10], waypoints: 6, obstacles: 12, tests: 20, text: 200, paragraph: 2000 });

// Verified visual models (simulators/assets/models/provenance.json): visual reference only, humanoids only.
export const VISUAL_MODELS = Object.freeze({
  eve_r3: { name: '1X EVE R3', authors: '1X / Halodi', licence: 'Apache-2.0' },
  limx_luna: { name: 'LimX Luna', authors: 'LimX Dynamics', licence: 'Apache-2.0' },
  limx_oli: { name: 'LimX Oli', authors: 'LimX Dynamics', licence: 'Apache-2.0' },
  unitree_h1_2: { name: 'Unitree H1-2', authors: 'Unitree Robotics', licence: 'BSD-3-Clause' },
  unitree_h2: { name: 'Unitree H2', authors: 'Unitree Robotics', licence: 'BSD-3-Clause' },
  unitree_r1: { name: 'Unitree R1', authors: 'Unitree Robotics', licence: 'BSD-3-Clause' },
  bxi_elf2: { name: 'BXI Elf2', authors: 'BXI Robotics', licence: 'Apache-2.0' },
  ergocub_sn003: { name: 'IIT ergoCub', authors: 'iCub Tech', licence: 'BSD-3-Clause' },
  bambot_v0: { name: 'Bambot v0', authors: 'Tim Qian', licence: 'Apache-2.0' },
});

// Option approaches of the Planner record model that a scene can represent, and the robot class each one allows.
export const APPROACH_CLASS = { humanoid: 'humanoid', mobile_manipulator: 'mobile_manipulator', amr: 'amr', cobot: 'cobot', industrial_robot: 'industrial_robot' };

const num = (v, [lo, hi]) => typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;
const str = (v, max) => typeof v === 'string' && v.trim().length > 0 && v.trim().length <= max;
const point = (p) => p && typeof p === 'object' && !Array.isArray(p) && Object.keys(p).every((k) => k === 'x' || k === 'z') && typeof p.x === 'number' && typeof p.z === 'number' && Number.isFinite(p.x) && Number.isFinite(p.z);
const only = (o, keys, at, problems) => { for (const k of Object.keys(o)) if (!keys.includes(k)) problems.push({ field: `${at}${k}`, problem: 'unknown_field' }); };
const obj = (v) => v && typeof v === 'object' && !Array.isArray(v);

// Cleans a scene. Over-long or out-of-range values are refused, never truncated or clamped.
export function validateScene(raw) {
  const problems = [];
  if (!obj(raw)) return { problems: [{ field: 'scene', problem: 'invalid' }] };
  only(raw, ['schema', 'task', 'option', 'robot_class', 'visual_model', 'pattern', 'area', 'points', 'envelope', 'obstacles', 'measurements', 'physical_tests', 'notes'], '', problems);
  if (raw.schema !== SCHEMA) problems.push({ field: 'schema', problem: 'unsupported_schema' });
  // Identity (review R1, 24 Dec 2026): the release key of the task priority and of the alternative, their exact titles and
  // the alternative's exact configuration. Text alone never binds a scene.
  for (const [k, re, extra] of [['task', /^priorities\[\d{1,2}\]$/, []], ['option', /^alternatives\[\d{1,2}\]$/, ['configuration']]]) {
    const v = raw[k];
    if (!obj(v)) { problems.push({ field: k, problem: 'required' }); continue; }
    only(v, ['key', 'title', ...extra], `${k}.`, problems);
    if (typeof v.key !== 'string' || !re.test(v.key)) problems.push({ field: `${k}.key`, problem: 'invalid_release_key' });
    for (const f of ['title', ...extra]) if (!str(v[f], LIMITS.text)) problems.push({ field: `${k}.${f}`, problem: 'required' });
  }
  if (!ROBOT_CLASSES.includes(raw.robot_class)) problems.push({ field: 'robot_class', problem: 'not_an_option' });
  if (!Object.hasOwn(PATTERNS, raw.pattern)) problems.push({ field: 'pattern', problem: 'not_an_option' });
  else if (ROBOT_CLASSES.includes(raw.robot_class) && !PATTERNS[raw.pattern].includes(raw.robot_class)) problems.push({ field: 'pattern', problem: 'not_for_this_robot_class' });
  if (raw.visual_model !== null && raw.visual_model !== undefined) {
    if (!Object.hasOwn(VISUAL_MODELS, raw.visual_model)) problems.push({ field: 'visual_model', problem: 'not_a_verified_model' });
    else if (raw.robot_class !== 'humanoid') problems.push({ field: 'visual_model', problem: 'humanoid_models_only' });
  }
  const area = obj(raw.area) ? raw.area : null;
  if (!area) problems.push({ field: 'area', problem: 'required' });
  else { only(area, ['length', 'width'], 'area.', problems); for (const k of ['length', 'width']) if (!num(area[k], LIMITS.area)) problems.push({ field: `area.${k}`, problem: 'out_of_range' }); }
  const inside = (p) => area && num(area.length, LIMITS.area) && num(area.width, LIMITS.area) && p.x >= 0 && p.z >= 0 && p.x <= area.length && p.z <= area.width;
  const pts = obj(raw.points) ? raw.points : null;
  const mobile = raw.pattern === 'mobile_transfer';
  if (!pts) problems.push({ field: 'points', problem: 'required' });
  else {
    only(pts, mobile ? ['start', 'end', 'waypoints'] : ['start', 'end', 'base'], 'points.', problems);
    for (const k of mobile ? ['start', 'end'] : ['start', 'end', 'base']) {
      if (!point(pts[k])) problems.push({ field: `points.${k}`, problem: 'required' });
      else if (!inside(pts[k])) problems.push({ field: `points.${k}`, problem: 'outside_area' });
    }
    if (mobile && pts.waypoints !== undefined) {
      if (!Array.isArray(pts.waypoints) || pts.waypoints.length > LIMITS.waypoints) problems.push({ field: 'points.waypoints', problem: 'list_of_up_to_6' });
      else pts.waypoints.forEach((w, i) => { if (!point(w)) problems.push({ field: `points.waypoints[${i}]`, problem: 'invalid' }); else if (!inside(w)) problems.push({ field: `points.waypoints[${i}]`, problem: 'outside_area' }); });
    }
    if (point(pts.start) && point(pts.end) && Math.hypot(pts.end.x - pts.start.x, pts.end.z - pts.start.z) < 0.2) problems.push({ field: 'points.end', problem: 'same_as_start' });
    if (mobile && Array.isArray(pts.waypoints) && [pts.start, ...pts.waypoints, pts.end].every(point)) {
      const seq = [pts.start, ...pts.waypoints, pts.end];
      for (let i = 1; i < seq.length; i++) if (Math.hypot(seq[i].x - seq[i - 1].x, seq[i].z - seq[i - 1].z) < 0.05) problems.push({ field: `points.waypoints[${Math.min(i - 1, pts.waypoints.length - 1)}]`, problem: 'points_too_close' });
    }
  }
  const env = obj(raw.envelope) ? raw.envelope : null;
  if (!env) problems.push({ field: 'envelope', problem: 'required' });
  else if (mobile) { only(env, ['half_width', 'ahead', 'behind'], 'envelope.', problems); if (!num(env.half_width, LIMITS.half_width)) problems.push({ field: 'envelope.half_width', problem: 'out_of_range' }); for (const k of ['ahead', 'behind']) if (!num(env[k], LIMITS.margin)) problems.push({ field: `envelope.${k}`, problem: 'out_of_range' }); }
  else { only(env, ['reach', 'clearance', 'base_radius'], 'envelope.', problems); if (!num(env.reach, LIMITS.reach)) problems.push({ field: 'envelope.reach', problem: 'out_of_range' }); if (!num(env.clearance, LIMITS.clearance)) problems.push({ field: 'envelope.clearance', problem: 'out_of_range' }); if (!num(env.base_radius, LIMITS.base_radius)) problems.push({ field: 'envelope.base_radius', problem: 'out_of_range' }); }
  const obs = raw.obstacles ?? [];
  if (!Array.isArray(obs) || obs.length > LIMITS.obstacles) problems.push({ field: 'obstacles', problem: 'list_of_up_to_12' });
  else obs.forEach((o, i) => {
    if (!obj(o)) { problems.push({ field: `obstacles[${i}]`, problem: 'invalid' }); return; }
    only(o, ['label', 'x', 'z', 'width', 'depth', 'height'], `obstacles[${i}].`, problems);
    if (!str(o.label, LIMITS.text)) problems.push({ field: `obstacles[${i}].label`, problem: 'required' });
    for (const k of ['width', 'depth']) if (!num(o[k], LIMITS.size)) problems.push({ field: `obstacles[${i}].${k}`, problem: 'out_of_range' });
    if (!num(o.height, LIMITS.height)) problems.push({ field: `obstacles[${i}].height`, problem: 'out_of_range' });
    if (!point({ x: o.x, z: o.z })) problems.push({ field: `obstacles[${i}].x`, problem: 'invalid' });
    else if (!inside({ x: o.x, z: o.z })) problems.push({ field: `obstacles[${i}]`, problem: 'outside_area' });
  });
  const m = obj(raw.measurements) ? raw.measurements : null;
  if (!m) problems.push({ field: 'measurements', problem: 'required' });
  else {
    only(m, GROUPS, 'measurements.', problems);
    for (const g of GROUPS) {
      const e = m[g];
      if (g === 'obstacles' && !obs.length && e === undefined) continue;
      if (!obj(e)) { problems.push({ field: `measurements.${g}`, problem: 'required' }); continue; }
      only(e, ['basis', 'source'], `measurements.${g}.`, problems);
      if (!BASES.includes(e.basis)) problems.push({ field: `measurements.${g}.basis`, problem: 'not_an_option' });
      if (!str(e.source, LIMITS.text)) problems.push({ field: `measurements.${g}.source`, problem: 'required' });
    }
  }
  const tests = raw.physical_tests ?? [];
  if (!Array.isArray(tests) || tests.length > LIMITS.tests || tests.some((t) => !str(t, LIMITS.text))) problems.push({ field: 'physical_tests', problem: 'list_of_up_to_20_texts' });
  if (raw.notes !== undefined && raw.notes !== '' && !str(raw.notes, LIMITS.paragraph)) problems.push({ field: 'notes', problem: 'too_long' });
  if (problems.length) return { problems };
  const r2 = (p) => ({ x: p.x, z: p.z });
  const scene = {
    schema: SCHEMA, task: { key: raw.task.key, title: raw.task.title.trim() }, option: { key: raw.option.key, title: raw.option.title.trim(), configuration: raw.option.configuration.trim() }, robot_class: raw.robot_class, visual_model: raw.visual_model ?? null, pattern: raw.pattern,
    area: { length: area.length, width: area.width },
    points: mobile ? { start: r2(pts.start), end: r2(pts.end), waypoints: (pts.waypoints ?? []).map(r2) } : { start: r2(pts.start), end: r2(pts.end), base: r2(pts.base) },
    envelope: mobile ? { half_width: env.half_width, ahead: env.ahead, behind: env.behind } : { reach: env.reach, clearance: env.clearance, base_radius: env.base_radius },
    obstacles: obs.map((o) => ({ label: o.label.trim(), x: o.x, z: o.z, width: o.width, depth: o.depth, height: o.height })),
    measurements: Object.fromEntries(GROUPS.filter((g) => m[g]).map((g) => [g, { basis: m[g].basis, source: m[g].source.trim() }])),
    physical_tests: tests.map((t) => t.trim()),
    ...(raw.notes?.trim() ? { notes: raw.notes.trim() } : {}),
  };
  return { scene };
}

// Distance between segment ab and an axis-aligned rectangle (centre c, half sizes hx, hz); 0 when they intersect.
function segRect(a, b, c, hx, hz) {
  const lo = { x: c.x - hx, z: c.z - hz }, hi = { x: c.x + hx, z: c.z + hz };
  const inR = (p) => p.x >= lo.x && p.x <= hi.x && p.z >= lo.z && p.z <= hi.z;
  if (inR(a) || inR(b)) return 0;
  const corners = [{ x: lo.x, z: lo.z }, { x: hi.x, z: lo.z }, { x: hi.x, z: hi.z }, { x: lo.x, z: hi.z }];
  const cross = (p, q, r) => (q.x - p.x) * (r.z - p.z) - (q.z - p.z) * (r.x - p.x);
  for (let i = 0; i < 4; i++) {
    const c1 = corners[i], c2 = corners[(i + 1) % 4];
    if (Math.sign(cross(a, b, c1)) !== Math.sign(cross(a, b, c2)) && Math.sign(cross(c1, c2, a)) !== Math.sign(cross(c1, c2, b))) return 0;
  }
  const ptSeg = (p, s, t) => { const dx = t.x - s.x, dz = t.z - s.z, l = dx * dx + dz * dz; const u = l ? Math.max(0, Math.min(1, ((p.x - s.x) * dx + (p.z - s.z) * dz) / l)) : 0; return Math.hypot(p.x - s.x - u * dx, p.z - s.z - u * dz); };
  const ptRect = (p) => Math.hypot(Math.max(lo.x - p.x, 0, p.x - hi.x), Math.max(lo.z - p.z, 0, p.z - hi.z));
  return Math.min(ptRect(a), ptRect(b), ...corners.map((k) => ptSeg(k, a, b)));
}

// The path the replay draws: mobile, start → waypoints → end, extended by the stated margins behind and ahead; fixed,
// the straight tool path from start to end around the base.
export function path(scene) {
  const p = scene.points;
  if (scene.pattern !== 'mobile_transfer') return [p.start, p.end];
  return [p.start, ...p.waypoints, p.end];
}
export function pathLength(points) { let l = 0; for (let i = 1; i < points.length; i++) l += Math.hypot(points[i].x - points[i - 1].x, points[i].z - points[i - 1].z); return l; }

// Oriented rectangle (centre line a→b extended by `back` and `front`, half width hw) against an axis-aligned rectangle,
// by separating axes. Touching counts as overlap.
function orientedHits(a, b, back, front, hw, o) {
  const l = Math.hypot(b.x - a.x, b.z - a.z), u = { x: (b.x - a.x) / l, z: (b.z - a.z) / l }, n = { x: -u.z, z: u.x };
  const p0 = { x: a.x - u.x * back, z: a.z - u.z * back }, p1 = { x: b.x + u.x * front, z: b.z + u.z * front };
  const corners = [[p0, hw], [p0, -hw], [p1, hw], [p1, -hw]].map(([p, s]) => ({ x: p.x + n.x * s, z: p.z + n.z * s }));
  const box = [{ x: o.x - o.width / 2, z: o.z - o.depth / 2 }, { x: o.x + o.width / 2, z: o.z - o.depth / 2 }, { x: o.x + o.width / 2, z: o.z + o.depth / 2 }, { x: o.x - o.width / 2, z: o.z + o.depth / 2 }];
  for (const ax of [{ x: 1, z: 0 }, { x: 0, z: 1 }, u, n]) {
    const pr = (pts) => pts.map((p) => p.x * ax.x + p.z * ax.z);
    const A = pr(corners), B = pr(box);
    if (Math.max(...A) < Math.min(...B) || Math.max(...B) < Math.min(...A)) return false;
  }
  return true;
}
const pointRect = (p, o) => Math.hypot(Math.max(o.x - o.width / 2 - p.x, 0, p.x - o.x - o.width / 2), Math.max(o.z - o.depth / 2 - p.z, 0, p.z - o.z - o.depth / 2));
export function sweptCorners(a, b, back, front, hw) {
  const l = Math.hypot(b.x - a.x, b.z - a.z), u = { x: (b.x - a.x) / l, z: (b.z - a.z) / l }, n = { x: -u.z, z: u.x };
  const p0 = { x: a.x - u.x * back, z: a.z - u.z * back }, p1 = { x: b.x + u.x * front, z: b.z + u.z * front };
  return [[p0, hw], [p1, hw], [p1, -hw], [p0, -hw]].map(([p, s]) => ({ x: p.x + n.x * s, z: p.z + n.z * s }));
}
// Turning radius of the stated envelope about its reference point: the farthest corner.
export const turnRadius = (env) => Math.hypot(env.half_width, Math.max(env.ahead, env.behind));

// The geometric check of the simplified layout, conservative (review R1, 24 Dec 2026).
// Mobile transfer: along each segment the whole stated envelope (half width, margin behind, margin ahead) translates, so
// its swept area is an oriented rectangle from the segment start minus the margin behind to its end plus the margin ahead;
// at every waypoint the envelope may turn on the spot, so a disc of the turning radius is swept. Fixed station: the base
// occupies a disc of the stated radius; the tool path from start to end keeps the stated clearance; any other obstacle
// within reach plus clearance leaves the arm path undetermined, because joint motion is not modelled. A conflict or an
// undetermined result blocks playback. A clear result says nothing about physical feasibility or safety.
export function checkScene(scene) {
  const conflicts = [], undetermined = [];
  const pts = path(scene), A = scene.area;
  const out = (p, r = 0) => p.x - r < 0 || p.z - r < 0 || p.x + r > A.length || p.z + r > A.width;
  if (scene.pattern === 'mobile_transfer') {
    const { half_width: hw, ahead, behind } = scene.envelope, R = turnRadius(scene.envelope);
    const segs = []; for (let i = 1; i < pts.length; i++) segs.push([pts[i - 1], pts[i]]);
    const turns = pts.slice(1, -1);
    if (segs.some(([a, b]) => sweptCorners(a, b, behind, ahead, hw).some((p) => out(p))) || turns.some((p) => out(p, R))) conflicts.push({ kind: 'outside_area' });
    scene.obstacles.forEach((o, i) => {
      if (segs.some(([a, b]) => orientedHits(a, b, behind, ahead, hw, o))) conflicts.push({ kind: 'obstacle', index: i, label: o.label });
      else if (turns.some((p) => pointRect(p, o) <= R)) conflicts.push({ kind: 'obstacle_turn', index: i, label: o.label });
    });
  } else {
    const { base } = scene.points, { reach, clearance, base_radius: br } = scene.envelope;
    if (out(base, br)) conflicts.push({ kind: 'outside_area' });
    for (const k of ['start', 'end']) {
      const d = Math.hypot(scene.points[k].x - base.x, scene.points[k].z - base.z);
      if (d > reach) conflicts.push({ kind: 'outside_reach', point: k });
      else if (d <= br) conflicts.push({ kind: 'station_in_base', point: k });
    }
    scene.obstacles.forEach((o, i) => {
      if (pointRect(base, o) <= br) conflicts.push({ kind: 'base_occupied', index: i, label: o.label });
      else if (segRect(pts[0], pts[1], o, o.width / 2, o.depth / 2) <= clearance) conflicts.push({ kind: 'obstacle', index: i, label: o.label });
      else if (pointRect(base, o) <= reach + clearance) undetermined.push({ kind: 'arm_path_unmodelled', index: i, label: o.label });
    });
  }
  const status = conflicts.length ? 'conflict' : undetermined.length ? 'indeterminate' : 'no_conflict_in_simplified_geometry';
  return { status, conflicts, undetermined, playable: status === 'no_conflict_in_simplified_geometry' };
}

// Evidence and hypothesis, per measurement group.
export function ledger(scene) {
  return GROUPS.filter((g) => scene.measurements[g]).map((g) => ({ group: g, basis: scene.measurements[g].basis, source: scene.measurements[g].source, class: EVIDENCE[scene.measurements[g].basis] }));
}

// The physical tests that the replay cannot answer. Generated from the pattern, the robot class, the hypotheses and the
// conflicts, followed by the tests the analyst added. Keys are translated by label().
export function physicalTests(scene, check = checkScene(scene)) {
  const keys = scene.pattern === 'mobile_transfer'
    ? ['test_route_survey', 'test_envelope_loaded', 'test_stop_restart', 'test_load_retention', 'test_handoff', 'test_timed_trials']
    : ['test_reach_payload', 'test_cell_guarding', 'test_part_variability', 'test_stop_restart', 'test_timed_trials'];
  if (scene.robot_class === 'humanoid' || scene.robot_class === 'mobile_manipulator') keys.push('test_configuration_motion');
  keys.push('test_risk_assessment');
  const list = keys.map((key) => ({ key }));
  for (const l of ledger(scene)) if (l.class !== 'site_evidence') list.push({ key: 'test_replace_group', group: l.group, basis: l.basis });
  const TEST = { obstacle: 'test_resolve_obstacle', obstacle_turn: 'test_resolve_turn', outside_reach: 'test_resolve_reach', station_in_base: 'test_resolve_base', base_occupied: 'test_resolve_base_occupied', outside_area: 'test_resolve_area', arm_path_unmodelled: 'test_resolve_arm_path' };
  for (const c of [...check.conflicts, ...check.undetermined]) list.push({ key: TEST[c.kind], label: c.label, point: c.point });
  for (const t of scene.physical_tests) list.push({ text: t });
  return list;
}

// Binding to the release (review R1): the keys name one task priority and one alternative of the same release; the titles
// match exactly and are unique in the release (case and spacing ignored for uniqueness); the alternative states an exact
// configuration equal to the scene's; its approach is the scene's robot class. Anything else is refused as ambiguous.
const norm = (t) => String(t ?? '').trim().replace(/\s+/g, ' ').toLowerCase();
export function bindingProblems(scene, content) {
  const problems = [];
  const idx = (key) => Number(/\[(\d+)\]$/.exec(key)?.[1]);
  const tasks = content.priorities ?? [], options = content.alternatives ?? [];
  const task = tasks[idx(scene.task.key)];
  if (!task) problems.push({ field: 'task_replay.task.key', problem: 'not_a_task_of_this_release' });
  else if (task.task !== scene.task.title) problems.push({ field: 'task_replay.task.title', problem: 'does_not_match_the_task_at_this_key' });
  if (tasks.filter((t) => norm(t.task) === norm(scene.task.title)).length > 1) problems.push({ field: 'task_replay.task', problem: 'ambiguous_task_title_in_release' });
  const option = options[idx(scene.option.key)];
  if (!option) problems.push({ field: 'task_replay.option.key', problem: 'not_an_alternative_of_this_release' });
  else {
    if (option.title !== scene.option.title) problems.push({ field: 'task_replay.option.title', problem: 'does_not_match_the_alternative_at_this_key' });
    if (!option.configuration?.trim()) problems.push({ field: 'task_replay.option.configuration', problem: 'alternative_has_no_exact_configuration' });
    else if (option.configuration.trim() !== scene.option.configuration) problems.push({ field: 'task_replay.option.configuration', problem: 'does_not_match_the_alternative_configuration' });
    if (APPROACH_CLASS[option.approach] !== scene.robot_class) problems.push({ field: 'task_replay.robot_class', problem: 'does_not_match_the_option_approach' });
  }
  if (options.filter((o) => norm(o.title) === norm(scene.option.title)).length > 1) problems.push({ field: 'task_replay.option', problem: 'ambiguous_alternative_title_in_release' });
  return problems;
}

// A justified absence (review R1): every new release carries a scene or says why not and which measurements are pending.
export function validateAbsence(raw) {
  const problems = [];
  if (!obj(raw)) return { problems: [{ field: 'task_replay_absence', problem: 'invalid' }] };
  only(raw, ['reason', 'pending_measurements'], 'task_replay_absence.', problems);
  if (!str(raw.reason, LIMITS.paragraph) || raw.reason.trim().length < 20) problems.push({ field: 'task_replay_absence.reason', problem: 'required_at_least_20_characters' });
  const m = raw.pending_measurements;
  if (!Array.isArray(m) || !m.length || m.length > LIMITS.tests || m.some((t) => !str(t, LIMITS.text))) problems.push({ field: 'task_replay_absence.pending_measurements', problem: 'list_of_1_to_20_texts' });
  return problems.length ? { problems } : { absence: { reason: raw.reason.trim(), pending_measurements: m.map((t) => t.trim()) } };
}
// The deterministic absence of an automated release: the autonomous flow never receives authorised site measurements.
export const AUTOMATED_ABSENCE = Object.freeze({
  reason: 'No authorised site measurements were part of the approved scope, so a conceptual layout of the task cannot be drawn without inventing dimensions.',
  pending_measurements: ['Floor area and the positions of the start and end stations', 'Route, turns, doorways and clearances, or the fixed base position', 'The stated envelope of the chosen robot configuration with its load', 'Fixed obstacles near the route or within reach'],
});

// The local variant of a frozen or example scene (review R1): every measurement group whose values differ from the original
// becomes a local hypothesis, whatever basis it had. The original measurement is kept separately.
const GROUP_VALUES = { area: (s) => s.area, layout: (s) => s.points, envelope: (s) => s.envelope, obstacles: (s) => s.obstacles };
export const LOCAL_SOURCE = 'Local edit in this browser; the report keeps its frozen value';
export function localVariant(original, working) {
  if (!original) return { scene: working, changed: [] };
  const changed = GROUPS.filter((g) => JSON.stringify(GROUP_VALUES[g](original)) !== JSON.stringify(GROUP_VALUES[g](working)));
  const measurements = { ...working.measurements };
  for (const g of changed) measurements[g] = { basis: 'assumption', source: LOCAL_SOURCE };
  for (const g of GROUPS) if (!changed.includes(g) && original.measurements[g]) measurements[g] = original.measurements[g];
  if (!working.obstacles.length) delete measurements.obstacles;
  return { scene: { ...working, measurements }, changed };
}

export const replayUrl = (caseId, releaseId, language) => `https://whyhumanoid.com/app/#planner/${encodeURIComponent(caseId)}/replay/${encodeURIComponent(releaseId)}${language === 'es' ? '?lang=es' : ''}`;

// Two synthetic examples: no site data, no customer, no product claim.
export const EXAMPLES = Object.freeze({
  transfer: {
    schema: SCHEMA, task: { key: 'priorities[0]', title: 'Move totes from station A to station B' }, option: { key: 'alternatives[0]', title: 'Humanoid robot with a tote fixture', configuration: 'Synthetic configuration; not a product specification' }, robot_class: 'humanoid', visual_model: 'eve_r3', pattern: 'mobile_transfer',
    area: { length: 9, width: 5 }, points: { start: { x: 1.2, z: 2 }, end: { x: 7.4, z: 2 }, waypoints: [{ x: 4.3, z: 1.2 }] },
    envelope: { half_width: 0.6, ahead: 0.8, behind: 0.4 },
    obstacles: [{ label: 'Pallet', x: 4.3, z: 3.6, width: 1.2, depth: 0.8, height: 1.2 }, { label: 'Column', x: 6.2, z: 0.4, width: 0.4, depth: 0.4, height: 3 }],
    measurements: { area: { basis: 'synthetic', source: 'Synthetic example; no site data' }, layout: { basis: 'synthetic', source: 'Synthetic example; no site data' }, envelope: { basis: 'synthetic', source: 'Synthetic example; not a robot specification' }, obstacles: { basis: 'synthetic', source: 'Synthetic example; no site data' } },
    physical_tests: [],
  },
  station: {
    schema: SCHEMA, task: { key: 'priorities[0]', title: 'Move parts from an infeed to a fixture' }, option: { key: 'alternatives[0]', title: 'Collaborative arm at a fixed station', configuration: 'Synthetic configuration; not a product specification' }, robot_class: 'cobot', visual_model: null, pattern: 'fixed_station',
    area: { length: 4, width: 3 }, points: { base: { x: 2, z: 1.5 }, start: { x: 1.4, z: 0.9 }, end: { x: 2.7, z: 2 } },
    envelope: { reach: 0.9, clearance: 0.1, base_radius: 0.2 },
    obstacles: [{ label: 'Fence post', x: 3.6, z: 0.3, width: 0.1, depth: 0.1, height: 1.4 }],
    measurements: { area: { basis: 'synthetic', source: 'Synthetic example; no site data' }, layout: { basis: 'synthetic', source: 'Synthetic example; no site data' }, envelope: { basis: 'synthetic', source: 'Synthetic example; not a robot specification' }, obstacles: { basis: 'synthetic', source: 'Synthetic example; no site data' } },
    physical_tests: [],
  },
});

const EN = {
  title: 'Conceptual task simulation', terms: 'Conceptual simulation of a simplified layout. It checks only whether the stated envelope overlaps the drawn obstacles. It is not a physical simulation or a validation, and it gives no cycle time, capacity, payload or safety result.',
  frozen: 'Frozen with diagnostic release {release}. Your Planner edits do not change it.', local: 'Your variant, in this browser only. It is not saved, not sent and not part of the report.', example: 'Synthetic example. No site data.',
  task: 'Task', option: 'Option', robot_class: 'Robot class', visual_model: 'Visual model', pattern: 'Pattern', area: 'Area', layout: 'Stations and path', envelope: 'Stated envelope', obstacles: 'Obstacles',
  humanoid: 'Humanoid robot', mobile_manipulator: 'Mobile manipulator', amr: 'Autonomous mobile robot', cobot: 'Collaborative robot arm', industrial_robot: 'Industrial robot',
  mobile_transfer: 'Mobile transfer between two points', fixed_station: 'Fixed station, start to end within reach',
  measured: 'Measured on site', site_drawing: 'Site drawing', supplier_document: 'Supplier document', assumption: 'Assumption', synthetic: 'Synthetic',
  site_evidence: 'Evidence', supplier_statement: 'Supplier statement, not a test', hypothesis: 'Hypothesis',
  conflict: 'Conflict in the simplified layout. Playback is blocked.', no_conflict_in_simplified_geometry: 'No overlap in the simplified layout. Physical feasibility is unknown.',
  c_obstacle: 'The envelope overlaps “{label}”.', c_obstacle_turn: 'The envelope turning at a waypoint reaches “{label}”.', c_station_in_base: 'The {point} point lies inside the base.', c_base_occupied: '“{label}” occupies the base.', c_arm_path_unmodelled: '“{label}” is within reach; the arm path is not modelled.',
  indeterminate: 'Undetermined in the simplified layout. Playback is blocked.', base_radius: 'Base radius (m)', configuration: 'Configuration', report_version: 'Report version', local_variant: 'Your local variant', local_hypothesis: 'Local hypothesis',
  absent_title: 'Conceptual task simulation: not included', absent_reason: 'Why not', absent_pending: 'Measurements pending',
  test_resolve_turn: 'Measure the space the robot needs to turn at the waypoint near “{label}”.', test_resolve_base: 'Move the {point} point out of the base footprint.', test_resolve_base_occupied: 'Clear “{label}” from the base position.', test_resolve_arm_path: 'Verify the arm path near “{label}” with the real robot and tool.', c_outside_area: 'The envelope leaves the area.', c_outside_reach: 'The {point} point is outside the stated reach.',
  start: 'start', end: 'end', none: 'None', generic: 'Generic shape, not a product model', model_note: 'Visual reference only. Rigid pose, no controller. Dimensions come from the envelope fields, not the mesh.',
  play: 'Play', pause: 'Pause', restart: 'Restart', orbit: 'Orbit', tilt: 'Tilt', pace: 'Animation pace is fixed for display. It is not the robot’s speed or a cycle time.',
  s_start: 'At the start · handling shown, not simulated', s_move: 'Moving · keep the envelope clear', s_end: 'At the end · handling shown, not simulated', s_done: 'Complete', s_blocked: 'Blocked',
  ledger: 'Evidence and hypothesis', group: 'Measurement group', basis: 'Basis', source: 'Source', class: 'Status', tests: 'Physical tests still needed', plan: '2D plan (top view)', no_webgl: '3D view unavailable on this device. The 2D plan shows the same layout.',
  test_route_survey: 'Survey the full route, including turns, doorways, floor condition and slopes, and record the clearances.', test_envelope_loaded: 'Measure the robot’s real envelope with the load and fixture, at turns and while docking.',
  test_stop_restart: 'Test stopping, slowing and restarting with people entering the working area, under the site’s risk assessment.', test_load_retention: 'Test load retention during acceleration, braking and on the real floor.',
  test_handoff: 'Test the handoff at both stations: positioning tolerance, who loads and unloads, and guarding.', test_timed_trials: 'Run timed trials with the real load over representative shifts or batches, recording every exception and intervention.',
  test_reach_payload: 'Measure reach and payload at the real start and end points with the real tool and part.', test_cell_guarding: 'Check the cell layout, access and guarding against the site’s risk assessment.',
  test_part_variability: 'Test part presentation variability and recovery from failed picks.', test_configuration_motion: 'Confirm that the specific robot configuration can perform this motion; the visual model is not a controller.',
  test_risk_assessment: 'Carry out the site risk assessment for this task. This replay does not replace it.', test_replace_group: 'Replace the “{group}” values ({basis}) with site measurements.',
  test_resolve_obstacle: 'Resolve the overlap with “{label}” and measure the real clearance.', test_resolve_reach: 'Resolve the {point} point outside the stated reach.', test_resolve_area: 'Resolve the envelope leaving the area.',
  editor: 'Edit measurements and obstacles', reset: 'Reset to the report version', copy: 'Copy scene (JSON)', copied: 'Scene copied.', add_obstacle: 'Add an obstacle', remove: 'Remove', add_waypoint: 'Add a waypoint',
  length: 'Length (m)', width: 'Width (m)', depth: 'Depth (m)', height: 'Height (m)', label: 'Label', half_width: 'Half width (m)', ahead: 'Margin ahead (m)', behind: 'Margin behind (m)', reach: 'Stated reach (m)', clearance: 'Tool clearance (m)', base: 'Base',
  invalid: 'Check these values:', unavailable: 'The simulation could not be loaded.', notes: 'Notes', language: 'Language',
};
const ES = {
  title: 'Simulación conceptual de la tarea', terms: 'Simulación conceptual de una disposición simplificada. Solo comprueba si la envolvente indicada se solapa con los obstáculos dibujados. No es una simulación física ni una validación y no da tiempos de ciclo, capacidad, carga útil ni resultados de seguridad.',
  frozen: 'Congelada con la versión {release} del diagnóstico. Las ediciones del planificador no la cambian.', local: 'Tu variante, solo en este navegador. No se guarda, no se envía y no forma parte del informe.', example: 'Ejemplo sintético. Sin datos del emplazamiento.',
  task: 'Tarea', option: 'Alternativa', robot_class: 'Clase de robot', visual_model: 'Modelo visual', pattern: 'Patrón', area: 'Área', layout: 'Puestos y trayecto', envelope: 'Envolvente indicada', obstacles: 'Obstáculos',
  humanoid: 'Robot humanoide', mobile_manipulator: 'Manipulador móvil', amr: 'Robot móvil autónomo', cobot: 'Brazo colaborativo', industrial_robot: 'Robot industrial',
  mobile_transfer: 'Traslado móvil entre dos puntos', fixed_station: 'Puesto fijo, de inicio a fin dentro del alcance',
  measured: 'Medido en el emplazamiento', site_drawing: 'Plano del emplazamiento', supplier_document: 'Documento del proveedor', assumption: 'Supuesto', synthetic: 'Sintético',
  site_evidence: 'Evidencia', supplier_statement: 'Declaración del proveedor, no una prueba', hypothesis: 'Hipótesis',
  conflict: 'Conflicto en la disposición simplificada. La reproducción está bloqueada.', no_conflict_in_simplified_geometry: 'Sin solapamiento en la disposición simplificada. La viabilidad física es desconocida.',
  c_obstacle: 'La envolvente se solapa con «{label}».', c_obstacle_turn: 'Al girar en un punto de paso, la envolvente alcanza «{label}».', c_station_in_base: 'El punto de {point} queda dentro de la base.', c_base_occupied: '«{label}» ocupa la base.', c_arm_path_unmodelled: '«{label}» está dentro del alcance; la trayectoria del brazo no está modelada.',
  indeterminate: 'Indeterminado en la disposición simplificada. La reproducción está bloqueada.', base_radius: 'Radio de la base (m)', configuration: 'Configuración', report_version: 'Versión del informe', local_variant: 'Tu variante local', local_hypothesis: 'Hipótesis local',
  absent_title: 'Simulación conceptual de la tarea: no incluida', absent_reason: 'Motivo', absent_pending: 'Mediciones pendientes',
  test_resolve_turn: 'Medir el espacio que necesita el robot para girar en el punto de paso cercano a «{label}».', test_resolve_base: 'Sacar el punto de {point} de la huella de la base.', test_resolve_base_occupied: 'Despejar «{label}» de la posición de la base.', test_resolve_arm_path: 'Comprobar la trayectoria del brazo cerca de «{label}» con el robot y la herramienta reales.', c_outside_area: 'La envolvente sale del área.', c_outside_reach: 'El punto de {point} está fuera del alcance indicado.',
  start: 'inicio', end: 'fin', none: 'Ninguno', generic: 'Forma genérica, no un modelo de producto', model_note: 'Solo referencia visual. Postura rígida, sin controlador. Las dimensiones salen de la envolvente, no de la malla.',
  play: 'Reproducir', pause: 'Pausa', restart: 'Reiniciar', orbit: 'Girar', tilt: 'Inclinar', pace: 'El ritmo de la animación es fijo. No es la velocidad del robot ni un tiempo de ciclo.',
  s_start: 'En el inicio · manipulación mostrada, no simulada', s_move: 'En movimiento · mantener libre la envolvente', s_end: 'En el final · manipulación mostrada, no simulada', s_done: 'Completado', s_blocked: 'Bloqueado',
  ledger: 'Evidencia e hipótesis', group: 'Grupo de medidas', basis: 'Base', source: 'Fuente', class: 'Estado', tests: 'Pruebas físicas pendientes', plan: 'Plano 2D (vista superior)', no_webgl: 'La vista 3D no está disponible en este dispositivo. El plano 2D muestra la misma disposición.',
  test_route_survey: 'Recorrer y medir todo el trayecto, con giros, puertas, estado del suelo y pendientes, y registrar las holguras.', test_envelope_loaded: 'Medir la envolvente real del robot con la carga y el utillaje, en los giros y al acoplarse.',
  test_stop_restart: 'Probar la parada, la reducción de velocidad y el rearranque cuando entran personas en la zona, según la evaluación de riesgos del emplazamiento.', test_load_retention: 'Probar la sujeción de la carga al acelerar, frenar y sobre el suelo real.',
  test_handoff: 'Probar la entrega en ambos puestos: tolerancia de posicionamiento, quién carga y descarga, y resguardos.', test_timed_trials: 'Hacer pruebas cronometradas con la carga real en turnos o lotes representativos, registrando cada excepción e intervención.',
  test_reach_payload: 'Medir el alcance y la carga útil en los puntos reales de inicio y fin con la herramienta y la pieza reales.', test_cell_guarding: 'Revisar la disposición de la celda, los accesos y los resguardos según la evaluación de riesgos del emplazamiento.',
  test_part_variability: 'Probar la variabilidad en la presentación de piezas y la recuperación tras un agarre fallido.', test_configuration_motion: 'Confirmar que la configuración concreta del robot puede hacer este movimiento; el modelo visual no es un controlador.',
  test_risk_assessment: 'Hacer la evaluación de riesgos del emplazamiento para esta tarea. Esta simulación no la sustituye.', test_replace_group: 'Sustituir los valores de «{group}» ({basis}) por mediciones en el emplazamiento.',
  test_resolve_obstacle: 'Resolver el solapamiento con «{label}» y medir la holgura real.', test_resolve_reach: 'Resolver el punto de {point} fuera del alcance indicado.', test_resolve_area: 'Resolver la salida de la envolvente fuera del área.',
  editor: 'Editar medidas y obstáculos', reset: 'Volver a la versión del informe', copy: 'Copiar escena (JSON)', copied: 'Escena copiada.', add_obstacle: 'Añadir un obstáculo', remove: 'Quitar', add_waypoint: 'Añadir un punto de paso',
  length: 'Largo (m)', width: 'Ancho (m)', depth: 'Fondo (m)', height: 'Alto (m)', label: 'Nombre', half_width: 'Semiancho (m)', ahead: 'Margen delantero (m)', behind: 'Margen trasero (m)', reach: 'Alcance indicado (m)', clearance: 'Holgura de la herramienta (m)', base: 'Base',
  invalid: 'Revisa estos valores:', unavailable: 'No se ha podido cargar la simulación.', notes: 'Notas', language: 'Idioma',
};
export const LABELS = Object.freeze({ en: EN, es: ES });
export function label(language, key, vars = {}) {
  const dict = language === 'es' ? ES : EN;
  const text = Object.hasOwn(dict, key) ? dict[key] : Object.hasOwn(EN, key) ? EN[key] : key;
  return text.replace(/\{(\w+)\}/g, (_, k) => (k === 'group' || k === 'basis' || k === 'point') && vars[k] ? (Object.hasOwn(dict, vars[k]) ? dict[vars[k]] : vars[k]) : String(vars[k] ?? ''));
}
export const testText = (language, t) => (t.text ?? label(language, t.key, t));
