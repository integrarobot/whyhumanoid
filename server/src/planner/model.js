// Deployment Planner record model (2 Dec 2026). One definition of every editable record serves the server validation,
// the app forms and the exports, so the browser never decides what is valid. Records are generic: the same fields
// describe any company, sector, site or level of automation (including none); nothing here names a sector. Text may be
// in English or Spanish. Unknown values are a valid answer and stay visible as unknown: they limit a conclusion, never
// the use of the tool. Values are cleaned to the known fields; over-long values are refused, never truncated.

import { cleanScope, EFFORT_UNITS, EXPECTED_STEPS, PILOT, RESPONSIBILITY, SCOPE_BASIS, STEPS } from './scope.js';
import { BASES as I_BASES, COMPONENT_KINDS, COMPONENT_UNITS, MODES as I_MODES, PAID_BY, PHASES as I_PHASES, TARGET_OUTPUTS, validateIntervention } from './economics-analysis.js';
import { ADAPTATION_KINDS, ADAPTATION_TARGETS, ATTEMPT_BASES, EXECUTION_TARGETS, LINE_BASES, PREPARATION_KINDS, PREPARATION_TARGETS, validateLifecycle } from './lifecycle.js';

// Managed fields (WH-PD3-20261207): server-written state kept inside a record's data under MANAGED (evidence comparisons
// of a task, the provenance of a scenario created from a proposal). No client or agent writes it: a write that names it
// is refused as an unknown field, and every write of the record keeps the stored value.
export const MANAGED = '_managed';
export const splitManaged = (data) => { if (!data || typeof data !== 'object') return [data, undefined]; const { [MANAGED]: managed, ...rest } = data; return [rest, managed]; };
export const withManaged = (data, managed) => (managed && Object.keys(managed).length ? { ...data, [MANAGED]: managed } : data);

export const PHASES = ['exploring', 'diagnostic_requested', 'diagnostic_in_progress', 'planning', 'pilot', 'scaling', 'paused'];
export const LIMITS = Object.freeze({ text: 200, paragraph: 4000, url: 300, list: 20, progress: 100, number: 1e12 });
export const MAX_ITEMS_PER_CASE = 500;
export const MAX_CASES_PER_ACCOUNT = 50;
export const MAX_ITEM_BYTES = 24_000;
export const MAX_SCENARIO_BYTES = 150_000;

// Task characteristics that adapt the questions to the work, whatever the sector.
export const CHARACTERISTICS = [
  ['handling', 'Handling objects or materials'], ['motion', 'Moving through a space'], ['observation', 'Observing, inspecting or measuring'],
  ['interaction', 'Interacting with people'], ['environment', 'Demanding environment (heat, dust, wet, outdoor)'], ['hygiene', 'Hygiene or contamination control'],
  ['precision', 'Precision or tight tolerances'], ['variability', 'High variability or exceptions'], ['continuity', 'Continuity (shifts, uptime, unattended)'],
];
const opts = (list) => list.map((x) => (Array.isArray(x) ? x : [x, x.replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase())]));

export const ACTION_STATUS = opts([['todo', 'To do'], ['in_progress', 'In progress'], ['blocked', 'Blocked'], ['done', 'Done']]);
export const MILESTONE_STATUS = opts([['planned', 'Planned'], ['reached', 'Reached'], ['moved', 'Moved'], ['cancelled', 'Cancelled']]);
const PRIORITY = opts([['high', 'High'], ['medium', 'Medium'], ['low', 'Low']]);
const BASIS = opts([['measured', 'Measured'], ['quoted', 'Quoted'], ['vendor_claim', 'Vendor claim'], ['user_assumption', 'Our assumption'], ['illustrative', 'Illustrative'], ['unknown', 'Unknown']]);
const APPROACH = opts([['humanoid', 'Humanoid robot'], ['mobile_manipulator', 'Mobile manipulator'], ['cobot', 'Collaborative robot arm'], ['industrial_robot', 'Industrial robot'],
  ['amr', 'Autonomous mobile robot'], ['fixed_automation', 'Fixed automation'], ['process_change', 'Process change without a robot'], ['other', 'Other'], ['unknown', 'Not decided']]);

// Field kinds: text (one line), paragraph, url, date (YYYY-MM-DD), number, select (options), multi (options), ref (an
// item id of the same case), urls (one https address per line, at most 20), progress (declared progress entries).
const T = (id, label, extra = {}) => ({ id, label, kind: 'text', ...extra });
const P = (id, label, extra = {}) => ({ id, label, kind: 'paragraph', ...extra });
const S = (id, label, options, extra = {}) => ({ id, label, kind: 'select', options, ...extra });

export const KINDS = Object.freeze({
  task: {
    label: 'Task', free: true, statusOptions: opts([['candidate', 'Candidate'], ['in_scope', 'In scope'], ['out_of_scope', 'Out of scope']]), defaultStatus: 'candidate',
    fields: [
      T('title', 'Task name', { required: true }), P('process', 'Process and the work done today'), P('inputs', 'Inputs (objects, materials, information)'),
      P('outputs', 'Outputs'), P('accepted_result', 'What counts as an accepted result'), T('frequency', 'Frequency'),
      { id: 'volume', label: 'Volume', kind: 'number' }, T('volume_unit', 'Volume unit and period', { hint: 'For example "units per day".' }),
      P('variability', 'Variability and exceptions'), P('constraints', 'Constraints that must be respected'),
      { id: 'characteristics', label: 'Task characteristics', kind: 'multi', options: CHARACTERISTICS },
      P('notes', 'Notes'),
      // WH-PD3-20261207: the actual work scope, robot work, retained human work and unknown responsibility, step by step.
      { id: 'work_scope', label: 'Work scope: who does each step', kind: 'scope', steps: STEPS, responsibility: RESPONSIBILITY, pilot: PILOT, basis: SCOPE_BASIS, effort_units: EFFORT_UNITS, expected_steps: EXPECTED_STEPS },
    ],
  },
  requirement: {
    label: 'Requirement', free: true, statusOptions: opts([['open', 'Open'], ['validated', 'Validated'], ['dropped', 'Dropped']]), defaultStatus: 'open',
    fields: [
      T('title', 'Requirement', { required: true }), S('level', 'Level', opts([['mandatory', 'Mandatory'], ['preferred', 'Preferred']]), { required: true }),
      T('source', 'Source', { hint: 'Who or what states it: a rule, a document, a role, a measurement.' }),
      S('provenance', 'Provenance', opts([['owner_stated', 'Stated by us'], ['measured', 'Measured'], ['regulation', 'Regulation or standard'], ['customer', 'Customer requirement'], ['vendor', 'Vendor information'], ['diagnosis', 'Professional diagnosis'], ['other', 'Other']])),
      P('evidence', 'Relevant evidence'), P('unknowns', 'What is still unknown'),
      S('fit', 'Adaptation or conflict', opts([['compatible', 'Compatible'], ['adaptation', 'Needs adaptation'], ['conflict', 'Conflict'], ['unknown', 'Unknown']])),
      P('validation_questions', 'Open validation questions'), { id: 'task_ref', label: 'Task', kind: 'ref', refKind: 'task' },
    ],
  },
  question: {
    label: 'Question', free: true, statusOptions: opts([['open', 'Open'], ['answered', 'Answered']]), defaultStatus: 'open',
    fields: [P('question', 'Question', { required: true }), P('answer', 'Answer'), T('asked_by', 'Asked by')],
  },
  action: {
    label: 'Action', statusOptions: ACTION_STATUS, defaultStatus: 'todo', dated: true,
    fields: [
      T('title', 'Action', { required: true }), P('details', 'Details'), T('owner_label', 'Responsible role or name', { hint: 'A role, a team or a label you choose.' }),
      S('priority', 'Priority', PRIORITY), { id: 'task_ref', label: 'Task', kind: 'ref', refKind: 'task' },
      { id: 'depends_on', label: 'Depends on', kind: 'ref', refKind: 'action' }, P('blocked_reason', 'Why it is blocked'),
    ],
  },
  milestone: {
    label: 'Milestone', statusOptions: MILESTONE_STATUS, defaultStatus: 'planned', dated: true,
    fields: [T('title', 'Milestone', { required: true }), P('details', 'What must be true')],
  },
  option: {
    label: 'Option', statusOptions: opts([['candidate', 'Candidate'], ['shortlisted', 'Shortlisted'], ['rejected', 'Rejected'], ['selected', 'Selected']]), defaultStatus: 'candidate',
    fields: [
      S('selection_scope','Comparison scope',opts([['class_only','Robot class to investigate; no platform selected'],['named_configuration','Named model and configuration']])), T('configuration', 'Exact model and configuration'), {id:'purchase_url',label:'Purchase or quotation route',kind:'url'}, P('purchase_conditions','Purchase terms, SDK, stock, taxes and freight'), {id:'checked_at',label:'Source checked date',kind:'date'},
      T('title', 'Option', { required: true }), S('approach', 'Approach', APPROACH), T('provider', 'Provider'),
      S('commercial_mode', 'How the work would be provided', opts([['current_process', 'Current process'], ['process_improvement', 'Process improvement'], ['purchase', 'Purchase'], ['raas', 'Robots as a service'], ['managed_service', 'Operated service']])),
      S('investment', 'Investment category', opts([['no_capex', 'No new capital investment'], ['capex', 'Capital investment'], ['recurring', 'Recurring commitment'], ['unknown', 'To establish']])),
      P('proposal', 'What would change'), P('setup_scope', 'Setup, training and safety'), P('operating_scope', 'Operation, maintenance and exit'),
      P('responsibility', 'Who provides, approves and supports it'), P('dependencies', 'Dependencies and overlap with other options'),
      P('proof_needed', 'What must be tested or confirmed'),
      { id: 'source_urls', label: 'Sources', kind: 'urls' }, P('constraints', 'Constraints and conditions'), P('evidence', 'Evidence'),
      { id: 'quote_amount', label: 'Quote or cost value', kind: 'number' }, T('quote_currency', 'Currency', { hint: 'ISO code, for example EUR or USD.' }),
      T('quote_scope', 'What the value covers', { hint: 'For example equipment only, or a monthly RaaS fee.' }),
      S('quote_basis', 'Basis of the value', BASIS), { id: 'quote_date', label: 'Date of the value', kind: 'date' }, P('notes', 'Notes'),
    ],
  },
  assumption: {
    label: 'Assumption', statusOptions: opts([['open', 'To check'], ['checked', 'Checked'], ['replaced', 'Replaced']]), defaultStatus: 'open',
    fields: [T('title', 'Assumption', { required: true }), T('value', 'Value'), T('unit', 'Unit'), S('basis', 'Basis', BASIS), T('source', 'Source'), { id: 'date', label: 'Date', kind: 'date' }, P('notes', 'Notes')],
  },
  scenario: {
    label: 'Economic scenario', statusOptions: opts([['draft', 'Draft'], ['reviewed', 'Reviewed by your team']]), defaultStatus: 'draft',
    fields: [T('title', 'Scenario name', { required: true }), P('notes', 'Notes'),
      // WH-PD3-20261207: the task and option a scenario is for, so a scenario is never silently reused for another task,
      // and the intervention analysis (support breakdown, target, threshold input).
      { id: 'task_ref', label: 'Task this scenario is for', kind: 'ref', refKind: 'task' }, { id: 'option_ref', label: 'Option this scenario is for', kind: 'ref', refKind: 'option' },
      { id: 'economics', label: 'Scenario inputs', kind: 'economics' }, { id: 'intervention', label: 'Intervention and support analysis', kind: 'intervention', component_kinds: COMPONENT_KINDS, phases: I_PHASES, modes: I_MODES, paid_by: PAID_BY, bases: I_BASES, component_units: COMPONENT_UNITS, targets: Object.entries(TARGET_OUTPUTS).map(([k, t]) => [k, t.label, t.unit('C')]) },
        // WH-AGENTIC3: lifecycle costs (preparation, adaptation, execution) of up to four scenarios of the file.
        { id: 'lifecycle', label: 'Lifecycle costs', kind: 'lifecycle', preparation_kinds: PREPARATION_KINDS, adaptation_kinds: ADAPTATION_KINDS, preparation_targets: PREPARATION_TARGETS, adaptation_targets: ADAPTATION_TARGETS, execution_targets: EXECUTION_TARGETS, bases: LINE_BASES, attempt_bases: ATTEMPT_BASES }],
  },
  pilot: {
    label: 'Pilot', single: true, statusOptions: opts([['draft', 'Draft'], ['agreed', 'Agreed'], ['running', 'Running'], ['reviewed', 'Reviewed'], ['stopped', 'Stopped']]), defaultStatus: 'draft',
    fields: [
      P('scope', 'Scope'), P('measures', 'Measures'), P('targets', 'Provisional targets'), P('acceptance', 'Acceptance criteria'),
      P('review_criteria', 'Review criteria'), P('stop_criteria', 'Stop criteria'), P('next_decisions', 'Next decisions'),
      { id: 'progress', label: 'Declared progress', kind: 'progress' },
    ],
  },
  decision: {
    label: 'Decision', statusOptions: opts([['proposed', 'Proposed'], ['decided', 'Decided'], ['reversed', 'Reversed']]), defaultStatus: 'decided',
    fields: [T('title', 'Decision', { required: true }), { id: 'decided_on', label: 'Date', kind: 'date' }, P('rationale', 'Rationale'), T('decided_by', 'Decided by (role)')],
  },
});
export const FREE_KINDS = Object.entries(KINDS).filter(([, k]) => k.free).map(([id]) => id);

const DATE = /^\d{4}-\d{2}-\d{2}$/;
export const validDate = (s) => typeof s === 'string' && DATE.test(s) && !Number.isNaN(Date.parse(s + 'T00:00:00Z')) && new Date(s + 'T00:00:00Z').toISOString().slice(0, 10) === s;
const httpsUrl = (v) => { try { const u = new URL(v); return u.protocol === 'https:' && !u.username && !u.password; } catch { return false; } };

// Cleans one value of a field. Returns { value } (undefined for empty) or { problem }.
function cleanField(f, v, { economics } = {}) {
  if (v === undefined || v === null || v === '' || (Array.isArray(v) && !v.length)) return { value: undefined };
  switch (f.kind) {
    case 'text': case 'paragraph': {
      if (typeof v !== 'string') return { problem: 'not_text' };
      const s = v.trim();
      if (s.length > LIMITS[f.kind]) return { problem: 'too_long' };
      return { value: s || undefined };
    }
    case 'number': {
      if (typeof v !== 'number' || !Number.isFinite(v) || Math.abs(v) > LIMITS.number) return { problem: 'not_a_number' };
      return { value: v };
    }
    case 'date': return validDate(v) ? { value: v } : { problem: 'not_a_date' };
    case 'select': return f.options.some(([k]) => k === v) ? { value: v } : { problem: 'not_an_option' };
    case 'multi': {
      if (!Array.isArray(v) || v.some((x) => !f.options.some(([k]) => k === x))) return { problem: 'not_an_option' };
      return { value: [...new Set(v)] };
    }
    case 'ref': return typeof v === 'string' && /^itm_[A-Za-z0-9_-]{6,64}$/.test(v) ? { value: v } : { problem: 'not_a_reference' };
    case 'url': {
      if(typeof v!=='string'||v.trim().length>LIMITS.url||!httpsUrl(v.trim()))return {problem:'not_a_web_address'};
      return {value:v.trim()};
    }
    case 'urls': {
      const list = (Array.isArray(v) ? v : String(v).split('\n')).map((x) => String(x).trim()).filter(Boolean);
      if (list.length > LIMITS.list) return { problem: 'too_many' };
      if (list.some((u) => u.length > LIMITS.url || !httpsUrl(u))) return { problem: 'not_a_web_address' };
      return { value: list.length ? list : undefined };
    }
    case 'progress': {
      if (!Array.isArray(v) || v.length > LIMITS.progress) return { problem: 'too_many' };
      const out = [];
      for (const e of v) {
        if (!e || typeof e !== 'object' || !validDate(e.date) || typeof e.measure !== 'string' || !e.measure.trim() || e.measure.length > LIMITS.text) return { problem: 'invalid_progress' };
        if (e.value !== undefined && e.value !== null && (typeof e.value !== 'string' || e.value.length > LIMITS.text)) return { problem: 'invalid_progress' };
        if (e.note !== undefined && e.note !== null && (typeof e.note !== 'string' || e.note.length > LIMITS.paragraph)) return { problem: 'invalid_progress' };
        out.push({ date: e.date, measure: e.measure.trim(), ...(e.value ? { value: e.value.trim() } : {}), ...(e.note ? { note: e.note.trim() } : {}) });
      }
      return { value: out.length ? out : undefined };
    }
    case 'scope': return cleanScope(v);
    case 'intervention': {
      const r = validateIntervention(v, null);
      return r.problem ? { problem: r.problem } : { value: r.value };
    }
    case 'lifecycle': {
      const r = validateLifecycle(v);
      return r.problem ? { problem: r.problem } : { value: r.value };
    }
    case 'economics': {
      const checked = economics ? economics(v) : { problem: 'economics_unavailable' };
      return checked.problem ? { problem: checked.problem } : { value: checked.value };
    }
    default: return { problem: 'unknown_kind' };
  }
}

// Validates the data of one record kind. Unknown fields are refused, so a client never stores values nobody reads.
export function validateItem(kind, raw, options = {}) {
  const spec = KINDS[kind];
  if (!spec) return { error: 'unknown_kind' };
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) return { error: 'invalid_data' };
  const known = new Set(spec.fields.map((f) => f.id));
  const problems = Object.keys(raw).filter((k) => !known.has(k)).map((k) => ({ field: k, problem: 'unknown_field' }));
  const data = {};
  for (const f of spec.fields) {
    const r = cleanField(f, raw[f.id], options);
    if (r.problem) problems.push({ field: f.id, problem: r.problem });
    else if (r.value !== undefined) data[f.id] = r.value;
    else if (f.required) problems.push({ field: f.id, problem: 'required' });
  }
  // A target must be in the scenario's own currency and unit (no implicit conversion).
  if (kind === 'scenario' && data.intervention?.target && data.economics && validateIntervention({ target: data.intervention.target }, data.economics).problem) problems.push({ field: 'intervention', problem: 'target_incompatible_with_scenario_currency_or_unit' });
  if (kind === 'scenario' && data.lifecycle && !data.economics) problems.push({ field: 'lifecycle', problem: 'needs_scenario_inputs' });
  if (kind === 'scenario' && data.lifecycle && data.economics && data.lifecycle.scenarios.some((x) => x.scenario_index >= (data.economics.scenarios?.length ?? 0))) problems.push({ field: 'lifecycle', problem: 'scenario_index_not_in_file' });
  if (JSON.stringify(data).length > (kind === 'scenario' ? MAX_SCENARIO_BYTES : MAX_ITEM_BYTES)) problems.push({ field: 'data', problem: 'too_large' });
  return problems.length ? { error: 'invalid_data', problems } : { data };
}

export const validStatus = (kind, status) => KINDS[kind]?.statusOptions.some(([k]) => k === status);

// CSV for spreadsheets: every cell quoted, and a cell that a spreadsheet would read as a formula (= + - @, or a leading
// tab or carriage return) is prefixed with an apostrophe.
export function csvCell(v) {
  let s = v === undefined || v === null ? '' : Array.isArray(v) ? v.join('; ') : String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
  return '"' + s.replace(/"/g, '""') + '"';
}
export const csv = (rows) => rows.map((r) => r.map(csvCell).join(',')).join('\r\n') + '\r\n';
