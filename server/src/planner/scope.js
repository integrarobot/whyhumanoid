// WH-PD3-20261207, improvement 1 (Planner side): the actual work scope of a task. Which part of the end-to-end job the
// robot would do, which part people keep, and which part nobody has established yet.
//
// A task's "scope" is a list of elements. Each names a step of the job (inputs, preparation, the robot subtask, output
// check, exceptions, supervision, recovery, maintenance, other), who does it (robot, people, shared, not established),
// whether it is in the initial pilot, the basis of that statement and its source. A robot doing one subtask is never
// read as an unattended shift or the whole process: unknown responsibility stays unknown, never "robot" or "autonomous".
//
// The summary is descriptive. It does not compute a completeness or automation percentage and does not count robots or
// people (Codex review, 7 Dec 2026). Steps the user has not described are listed as "not documented".

export const STEPS = [
  ['input', 'Inputs arrive or are presented'], ['preparation', 'Setup and preparation'], ['robot_subtask', 'Robot subtask'],
  ['output_check', 'Output check and acceptance'], ['exception', 'Exceptions'], ['supervision', 'Supervision'],
  ['recovery', 'Error recovery'], ['maintenance', 'Maintenance and cleaning'], ['other', 'Other step'],
];
export const RESPONSIBILITY = [['robot', 'Robot'], ['human', 'People (retained work)'], ['shared', 'Robot with human assistance'], ['unknown', 'Not established']];
export const PILOT = [['initial_pilot', 'In the initial pilot'], ['later', 'Later phase'], ['excluded', 'Out of scope'], ['undecided', 'Not decided']];
export const SCOPE_BASIS = [['measured', 'Measured'], ['quoted', 'Supplier quotation'], ['vendor_claim', 'Vendor claim'], ['public_evidence', 'Published deployment evidence'], ['user_assumption', 'Our assumption'], ['unknown', 'Unknown']];
export const EFFORT_UNITS = [['min_per_accepted_unit', 'min per accepted unit'], ['min_per_event', 'min per event'], ['events_per_100_accepted', 'events per 100 accepted units'], ['h_per_year', 'h per year'], ['h_once', 'h once (installation, not recurring)']];
// Steps every end-to-end job has; each one the user has not described is "not documented".
export const EXPECTED_STEPS = ['input', 'preparation', 'robot_subtask', 'output_check', 'exception', 'supervision', 'recovery'];
export const MAX_SCOPE = 40;
const KEYS = ['step', 'description', 'responsibility', 'pilot', 'basis', 'source', 'source_url', 'source_date', 'effort_value', 'effort_unit', 'covered_by', 'deployment_ref'];
const has = (list, v) => list.some(([k]) => k === v);
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const httpsUrl = (v) => { try { const u = new URL(v); return u.protocol === 'https:' && !u.username && !u.password; } catch { return false; } };
const label = (list, v) => list.find(([k]) => k === v)?.[1] ?? v;

// Cleans a scope list. Returns { value } or { problem }.
export function cleanScope(v) {
  if (!Array.isArray(v)) return { problem: 'not_a_scope' };
  if (v.length > MAX_SCOPE) return { problem: 'too_many' };
  const out = [];
  for (const e of v) {
    if (!e || typeof e !== 'object' || Array.isArray(e) || Object.keys(e).some((k) => !KEYS.includes(k))) return { problem: 'invalid_scope_element' };
    if (!has(STEPS, e.step) || !has(RESPONSIBILITY, e.responsibility ?? 'unknown')) return { problem: 'invalid_scope_element' };
    if (typeof e.description !== 'string' || !e.description.trim() || e.description.length > 1000) return { problem: 'scope_description_required' };
    if (e.pilot !== undefined && e.pilot !== null && !has(PILOT, e.pilot)) return { problem: 'invalid_scope_element' };
    if (e.basis !== undefined && e.basis !== null && !has(SCOPE_BASIS, e.basis)) return { problem: 'invalid_scope_element' };
    if (e.source !== undefined && e.source !== null && (typeof e.source !== 'string' || e.source.length > 300)) return { problem: 'too_long' };
    if (e.source_url !== undefined && e.source_url !== null && e.source_url !== '' && (typeof e.source_url !== 'string' || e.source_url.length > 300 || !httpsUrl(e.source_url))) return { problem: 'not_a_web_address' };
    if (e.source_date !== undefined && e.source_date !== null && e.source_date !== '' && !(typeof e.source_date === 'string' && DATE.test(e.source_date))) return { problem: 'not_a_date' };
    const hasValue = e.effort_value !== undefined && e.effort_value !== null && e.effort_value !== '';
    if (hasValue && !(typeof e.effort_value === 'number' && Number.isFinite(e.effort_value) && e.effort_value >= 0 && e.effort_value <= 1e9)) return { problem: 'not_a_number' };
    if (hasValue !== Boolean(e.effort_unit) || (e.effort_unit && !has(EFFORT_UNITS, e.effort_unit))) return { problem: 'effort_value_and_unit_together' };
    if (e.covered_by !== undefined && e.covered_by !== null && e.covered_by !== '' && !(typeof e.covered_by === 'string' && /^itm_[A-Za-z0-9_-]{6,64}$/.test(e.covered_by))) return { problem: 'not_a_reference' };
    if (e.deployment_ref !== undefined && e.deployment_ref !== null && e.deployment_ref !== '' && !(typeof e.deployment_ref === 'string' && /^dep_[a-z0-9_]{1,80}$/.test(e.deployment_ref))) return { problem: 'not_a_reference' };
    const x = { step: e.step, description: e.description.trim(), responsibility: e.responsibility ?? 'unknown' };
    for (const k of ['pilot', 'basis', 'source', 'source_url', 'source_date', 'effort_unit', 'covered_by', 'deployment_ref']) if (e[k] !== undefined && e[k] !== null && String(e[k]).trim() !== '') x[k] = typeof e[k] === 'string' ? e[k].trim() : e[k];
    if (hasValue) x.effort_value = e.effort_value;
    out.push(x);
  }
  return { value: out.length ? out : undefined };
}

// The summary of a task's scope. options: the case's option items, to show what each one covers and leaves to people.
export function scopeSummary(scope, options = []) {
  const els = (scope ?? []).map((e, index) => ({ ...e, index }));
  const pick = (f) => els.filter(f).map((e) => ({ index: e.index, step: e.step, step_label: label(STEPS, e.step), description: e.description, responsibility: e.responsibility, basis: e.basis ?? 'unknown' }));
  const documented = new Set(els.map((e) => e.step));
  const robotSide = (e) => e.responsibility === 'robot' || e.responsibility === 'shared';
  const coverage = options.filter((o) => o.status !== 'rejected').map((o) => {
    const covered = els.filter((e) => e.covered_by === o.id);
    if (!covered.length) return null;
    const notCovered = els.filter((e) => robotSide(e) && e.covered_by !== o.id);
    const retained = els.filter((e) => e.responsibility === 'human');
    const unknown = els.filter((e) => e.responsibility === 'unknown');
    const reasons = [];
    if (notCovered.length) reasons.push(`${notCovered.length} robot or assisted step${notCovered.length === 1 ? '' : 's'} not covered by this option`);
    if (retained.length) reasons.push(`${retained.length} step${retained.length === 1 ? '' : 's'} stay with people`);
    if (unknown.length) reasons.push(`${unknown.length} step${unknown.length === 1 ? '' : 's'} with responsibility not established`);
    const missing = EXPECTED_STEPS.filter((s) => !documented.has(s));
    if (missing.length) reasons.push(`${missing.length} step${missing.length === 1 ? '' : 's'} of the job not documented`);
    return { option_id: o.id, option_title: o.data?.title ?? null, configuration: o.data?.configuration ?? null, covers: covered.map((e) => e.index), not_covered: notCovered.map((e) => e.index), retained_human: retained.map((e) => e.index), unknown: unknown.map((e) => e.index),
      partial: reasons.length > 0, reasons, statement: reasons.length ? 'This option automates only part of the job as described: ' + reasons.join('; ') + '.' : 'Every described step is covered by this option or done by people by design; undocumented steps would still need checking.' };
  }).filter(Boolean);
  return {
    robot: pick((e) => e.responsibility === 'robot'),
    shared: pick((e) => e.responsibility === 'shared'),
    retained_human: pick((e) => e.responsibility === 'human'),
    unknown: pick((e) => e.responsibility === 'unknown'),
    not_documented: EXPECTED_STEPS.filter((s) => !documented.has(s)).map((s) => ({ step: s, step_label: label(STEPS, s) })),
    initial_pilot: pick((e) => e.pilot === 'initial_pilot'),
    pilot_undecided: pick((e) => !e.pilot || e.pilot === 'undecided'),
    option_coverage: coverage,
    note: 'A robot doing one step is not an unattended shift or the whole process. Steps not described, and responsibility not established, stay unknown. This is a description of the job, not a completeness or automation percentage.',
  };
}
