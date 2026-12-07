// WH-PD3-20261207, improvement 2: how far a published Deployments case applies to a private project.
//
// A comparison names one task AND, when the project has one, one option (the exact model and configuration being
// considered). It never picks a task or an option for the user, and never reuses another task's comparison or
// scenario. For each dimension it shows the project's side (from the task, the option and the case context) and the
// evidence side (public fields for everyone; the paid fields and the reviewed Deployment Scope rows only to a reader with
// Deployments access, read live and never copied into the private record). There is no compatibility score: each
// dimension has a state, the user may record an attributed assessment, and every relevant difference or gap proposes a
// supplier question or a pilot test that becomes a record only when the user confirms it. A published case is a claim
// as its sources state it; another site's success never validates this project's requirement.
//
// Saved comparisons live in the task's managed field (model.js MANAGED), written only by these functions. They keep the
// public provenance (record IDs, source URLs and dates) and two opaque fingerprints computed server side: one of the
// project side, one of the evidence as the saver could read it (salted with the comparison id, so it equals no history
// hash). The fingerprints are never sent to a client or an export; readers get a stale state instead.

import { HttpError } from '../http.js';
import { newId, sha256Hex } from '../crypto.js';
import { DEPLOYMENTS_PUBLIC } from '../access/fields.js';
import { parseScopeRow, scopeView } from '../deployments/scope.js';
import { MANAGED, splitManaged, withManaged } from './model.js';
import { STEPS, scopeSummary } from './scope.js';

export const COMPARISON_VERSION = 'whyhumanoid.deployment-applicability/1';
export const MAX_COMPARISONS_PER_TASK = 10;
export const ASSESSMENTS = ['similar', 'partly', 'different', 'unknown'];
const NOTE = 'A published deployment is a claim as its sources state it. Same sector, manufacturer or robot family does not make it transferable, and another site\'s result never validates a requirement of this project. Similarities you mark are your attributed assessments, not proof.';
const J = (...xs) => xs.filter((x) => x !== undefined && x !== null && String(x).trim() !== '').map(String).join(' · ');

// One line per described step of the task's work scope: step, who does it, what happens and the stated effort.
const STEP_LABEL = Object.fromEntries(STEPS);
const scopeLines = (t, steps) => (t.data.work_scope ?? []).filter((e) => steps.includes(e.step)).map((e) => `${STEP_LABEL[e.step] ?? e.step}: ${e.responsibility === 'unknown' ? 'not established' : e.responsibility === 'human' ? 'people' : e.responsibility === 'shared' ? 'robot with human assistance' : 'robot'}, ${e.description}${e.effort_value !== undefined ? ` (${e.effort_value} ${e.effort_unit})` : ''}`);

// The dimensions. project(t, o, ctx, summary) gives the project's side; paid lists the subscriber fields of the case
// records; scope lists the Deployment Scope steps read for it.
export const DIMENSIONS = [
  { id: 'task', label: 'Task and steps', project: (t) => J(t.data.title, t.data.process, ...scopeLines(t, ['robot_subtask'])), pub: ['task_category'], paid: ['task_description', 'claim_text'],
    question: 'Which exact task, steps and acceptance criteria did the published deployment cover, and how do they differ from ours?', test: 'Run our task variant end to end in the pilot and record which steps the robot completed and which people completed.' },
  { id: 'material_input', label: 'Materials and inputs', project: (t) => J(t.data.inputs), paid: ['workflow_from'], scope: ['input'],
    question: 'Which objects or materials (size, weight, packaging, variation) were handled in the published case, and how were they presented?', test: 'Pilot test with our own materials and presentation, including the hardest variants.' },
  { id: 'output_acceptance', label: 'Output and acceptance', project: (t) => J(t.data.outputs, t.data.accepted_result), paid: ['workflow_to', 'metric_name', 'metric_operator', 'metric_value', 'metric_unit', 'metric_period'], scope: ['output_check'],
    question: 'What counted as an accepted result in the published case, who checked it, and what was measured?', test: 'Agree our acceptance criteria before the pilot and count accepted results only.' },
  { id: 'environment', label: 'Environment and site', project: (t, o, ctx) => J(ctx.workspace, ctx.site), pub: ['sector', 'country'], paid: ['environment', 'site_name', 'city', 'region'],
    question: 'What were the site conditions (layout, floor, lighting, temperature, people nearby) where the robot worked?', test: 'Pilot on our site, in the actual area and conditions, not a prepared cell.' },
  { id: 'volume', label: 'Volume and rate', project: (t) => J(t.data.volume !== undefined ? `${t.data.volume} ${t.data.volume_unit ?? ''}`.trim() : null, t.data.frequency), paid: ['metric_name', 'metric_value', 'metric_unit', 'metric_period'],
    question: 'At what volume, rate and over what period did the published deployment operate, measured how?', test: 'Measure accepted units per scheduled hour at our volume, over a stated window.' },
  { id: 'variability', label: 'Variability and exceptions', project: (t) => J(t.data.variability), scope: ['exception'],
    question: 'Which exceptions occurred in the published case and how were they handled?', test: 'Include our documented exceptions in the pilot and record who resolved each one.' },
  { id: 'integration', label: 'Integration', project: (t, o, ctx) => J(ctx.existing_systems, t.data.constraints), paid: ['integration_dependencies'], scope: ['preparation'],
    question: 'Which systems, fixtures or site changes did the published deployment depend on?', test: 'Confirm in the pilot that the robot works with our systems and without changes we have not agreed.' },
  { id: 'assistance', label: 'Human assistance, supervision and recovery', project: (t) => J(...scopeLines(t, ['preparation', 'supervision', 'recovery', 'exception'])), scope: ['preparation', 'supervision', 'recovery', 'exception'],
    question: 'Who supervised the robot, how often did people intervene or recover errors, and how long did each take?', test: 'Count interventions, recoveries and supervision time per accepted unit during the pilot.' },
  // The project's side is the selected option's recorded configuration only (its title never identifies a robot).
  { id: 'robot', label: 'Robot model, version and configuration', project: (t, o) => (o && o.data.selection_scope !== 'class_only' ? J(o.data.configuration) : null), pub: ['manufacturer', 'robot_model', 'robot_version'],
    question: 'Which exact robot model, hardware version, software version and configuration did the published case use, compared with what you propose to us?', test: 'Pilot with the exact model, version and configuration that would be deployed.' },
  { id: 'operational_status', label: 'Status of the published evidence', pub: ['operational_status', 'verification_status', 'publication_date'],
    question: 'Is the published deployment still operating, and is there evidence beyond the supplier\'s statement?', test: null },
];

const norm = (s) => String(s ?? '').toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, ' ').trim();
const tokens = (s) => new Set(norm(s).split(' ').filter(Boolean));
const includesAll = (hay, needle) => { const h = tokens(hay); const n = [...tokens(needle)]; return n.length > 0 && n.every((x) => h.has(x)); };
const filled = (v) => v !== undefined && v !== null && String(v).trim() !== '' && !/^(unknown|not disclosed|not recorded|n\/a|na)$/i.test(String(v).trim());

// Deterministic, conservative robot comparison. The option's recorded configuration is the only authority: its title is
// free text (it may name a robot being replaced, a historical name or a wish) and never makes two robots the same.
// "Same model and version" needs the manufacturer, the model and every distinguishing token of one published version
// in the configuration, and no other token shaped like a published version (S3 against S2) that conflicts with it. Anything less is a
// difference or an open point: a manufacturer or family match is never the same robot.
const versionLike = (t) => /\d/.test(t);
export function robotState(option, records) {
  if (!option) return { status: 'project_not_stated', explanation: 'No option is selected for this comparison: name the exact model and configuration you are considering.' };
  if (option.data.selection_scope === 'class_only' || !filled(option.data.configuration)) return { status: 'project_not_stated', explanation: 'The selected option has no exact model and configuration recorded. Its title is not used to identify a robot.' };
  const config = tokens(option.data.configuration);
  const models = [...new Set(records.map((r) => J(r.manufacturer, r.robot_model)).filter(Boolean))];
  if (!records.some((r) => filled(r.robot_model))) return { status: 'evidence_not_documented', explanation: 'The published records do not name a robot model.' };
  const has = (v) => { const n = [...tokens(v)]; return n.length > 0 && n.every((x) => config.has(x)); };
  const sameModel = records.filter((r) => filled(r.robot_model) && has(r.robot_model));
  if (!sameModel.length) {
    const sameMaker = records.some((r) => filled(r.manufacturer) && has(r.manufacturer));
    return { status: sameMaker ? 'same_manufacturer_only' : 'different_model', explanation: sameMaker ? `Same manufacturer, different or unnamed model in your configuration (published: ${models.join('; ')}). A manufacturer match is not the same robot.` : `Different robot, or not named in your configuration (published: ${models.join('; ')}).` };
  }
  const makers = [...new Set(sameModel.map((r) => r.manufacturer).filter(filled))];
  // The distinguishing tokens of each published version: those not already in the manufacturer or model name.
  const versions = [...new Set(sameModel.map((r) => r.robot_version).filter(filled))].map((v) => {
    const base = new Set(sameModel.flatMap((r) => [...tokens(r.manufacturer), ...tokens(r.robot_model)]));
    return { text: v, own: [...tokens(v)].filter((t) => !base.has(t)) };
  }).filter((v) => v.own.length);
  if (!versions.length) return { status: 'version_not_documented', explanation: 'Same model named; the published records do not state a distinguishable version.' };
  const base = new Set(sameModel.flatMap((r) => [...tokens(r.manufacturer), ...tokens(r.robot_model)]));
  const named = versions.filter((v) => v.own.every((t) => config.has(t)));
  const versionTokens = new Set(versions.flatMap((v) => v.own));
  // A conflicting token has the shape of a published version token (S2 against S3, 4 against 5); an accessory code such
  // as a gripper "G1" does not conflict with version "S2".
  const shape = (t) => t.replace(/\d+/g, '#');
  const shapes = new Set([...versionTokens].filter(versionLike).map(shape));
  const conflicting = [...config].filter((t) => !base.has(t) && versionLike(t) && shapes.has(shape(t)) && !named.some((v) => v.own.includes(t)));
  if (named.length > 1) return { status: 'ambiguous_configuration', explanation: `Your configuration matches more than one published version (${named.map((v) => v.text).join('; ')}). Record the single version you are considering.` };
  if (named.length === 1 && conflicting.length) return { status: 'ambiguous_configuration', explanation: `Your configuration names published version ${named[0].text} and also ${conflicting.join(', ')}. Record the single version you are considering.` };
  if (named.length === 1 && makers.length && !makers.some(has)) return { status: 'manufacturer_not_named', explanation: `Model and version match by name, but your configuration does not name the manufacturer (published: ${makers.join('; ')}). Name it to establish that it is the same robot.` };
  if (named.length === 1) return { status: 'same_model_and_version_named', explanation: `Manufacturer, model and version named in your configuration (published version: ${named[0].text}). Hardware, software and end-effector details still need checking.` };
  return { status: 'version_differs_or_unstated', explanation: `Same model; published version ${versions.map((v) => v.text).join('; ')} is not the one in your configuration${conflicting.length || [...config].some((t) => versionTokens.has(t)) ? '' : ' (no version stated)'}. A different version is a different robot for this purpose.` };
}

const STATE_LABEL = {
  project_not_stated: 'Not stated for your project', evidence_not_documented: 'Not documented in the published records', subscriber_detail: 'Detail comes with the Deployments subscription',
  to_review: 'Both sides documented: compare them and record your assessment', context: 'Context of the evidence',
  same_model_and_version_named: 'Same model and version named', version_differs_or_unstated: 'Version differs or is not stated', version_not_documented: 'Version not documented in the published records',
  same_manufacturer_only: 'Same manufacturer only', different_model: 'Different robot', manufacturer_not_named: 'Manufacturer not named in your configuration', ambiguous_configuration: 'Configuration ambiguous',
  evidence_not_established: 'Reviewed sources leave this open',
  assessed_similar: 'Similar, by your assessment', assessed_partly: 'Partly similar, by your assessment', assessed_different: 'Different, by your assessment', assessed_unknown: 'Unknown, by your assessment',
};
const SIMILAR = new Set(['assessed_similar', 'same_model_and_version_named', 'context']);

async function readCase(db, depIds) {
  if (!depIds.length) return { rows: new Map(), scope: new Map() };
  const q = depIds.map(() => '?').join(',');
  const { results } = await db.prepare(`SELECT row_id, data, preview_data FROM premium_rows WHERE dataset = 'deployments' AND visibility = 'customer' AND json_extract(COALESCE(preview_data, data), '$.deployment_id') IN (${q}) ORDER BY position`).bind(...depIds).all();
  const rows = new Map();
  for (const r of results ?? []) {
    const full = JSON.parse(r.data);
    const pub = r.preview_data ? JSON.parse(r.preview_data) : Object.fromEntries(DEPLOYMENTS_PUBLIC.map((k) => [k, full[k]]));
    const id = pub.deployment_id ?? full.deployment_id;
    if (!rows.has(id)) rows.set(id, []);
    rows.get(id).push({ pub, full });
  }
  const { results: scopeRows } = await db.prepare(`SELECT data FROM premium_rows WHERE dataset = 'deployment-scope' AND visibility = 'customer' AND json_extract(data, '$.deployment_id') IN (${q}) ORDER BY position`).bind(...depIds).all();
  const scope = new Map();
  for (const r of scopeRows ?? []) { const x = parseScopeRow(JSON.parse(r.data)); if (!scope.has(x.deployment_id)) scope.set(x.deployment_id, []); scope.get(x.deployment_id).push(x); }
  return { rows, scope };
}

// The opaque evidence fingerprint of a comparison, for the scope its saver could read.
async function evidenceFingerprint(cmpId, scope, entries, scopeRows) {
  const recs = entries.map((e) => (scope === 'subscriber' ? e.full : e.pub)).sort((a, b) => String(a.record_id).localeCompare(String(b.record_id)));
  const extra = scope === 'subscriber' ? scopeRows.filter((r) => r.review_state === 'reviewed').sort((a, b) => a.scope_id.localeCompare(b.scope_id)) : [];
  return sha256Hex(`pd3-applicability:${cmpId}:${scope}:${JSON.stringify(recs)}:${JSON.stringify(extra)}`);
}
const projectValues = (task, option, ctx) => {
  const s = scopeSummary(task.data.work_scope, option ? [option] : []);
  // Every project input a comparison rests on: the dimension texts, the whole work scope as stored (steps, people,
  // effort, covered option, sources) and the option's selection scope, configuration and status.
  return DIMENSIONS.map((d) => (d.project ? d.project(task, option, ctx, s) : '')).concat([JSON.stringify(task.data.work_scope ?? []), option ? JSON.stringify([option.data.selection_scope ?? null, option.data.configuration ?? null, option.data.title ?? null, option.status]) : '']);
};
const projectFingerprint = (task, option, ctx) => sha256Hex(`pd3-project:${JSON.stringify(projectValues(task, option, ctx))}`);

// The live comparison. access: true when the reader has Deployments access (paid evidence shown).
export async function buildComparison(db, { task, option, context, deploymentId, access, assessments = {} }) {
  const { rows, scope } = await readCase(db, [deploymentId]);
  const entries = rows.get(deploymentId) ?? [];
  if (!entries.length) throw new HttpError(404, 'deployment_not_found');
  const pub = entries.map((e) => e.pub);
  const summary = scopeSummary(task.data.work_scope, option ? [option] : []);
  const scopeV = access ? scopeView(deploymentId, scope.get(deploymentId) ?? []) : null;
  const dims = DIMENSIONS.map((d) => {
    const projectText = d.project ? d.project(task, option, context ?? {}, summary) : null;
    const evidencePublic = (d.pub ?? []).flatMap((f) => pub.map((r) => ({ record_id: r.record_id, field: f, value: r[f] })).filter((x) => filled(x.value)));
    const evidencePaid = access ? (d.paid ?? []).flatMap((f) => entries.map((e) => ({ record_id: e.full.record_id, field: f, value: e.full[f] })).filter((x) => filled(x.value))) : [];
    const evidenceScope = access && d.scope ? scopeV.steps.filter((s) => d.scope.includes(s.element)).map((s) => ({ element: s.element, label: s.label, status: s.status, status_label: s.status_label, entries: s.entries })) : [];
    let state, explanation = null;
    if (d.id === 'robot') ({ status: state, explanation } = robotState(option, pub));
    else if (d.id === 'operational_status') state = 'context';
    else if (!filled(projectText)) state = 'project_not_stated';
    else if (!access && ((d.paid ?? []).length || (d.scope ?? []).length) && !evidencePublic.length) state = 'subscriber_detail';
    // Reviewed scope rows that leave responsibility open are not documentation of it: "not established" stays distinct
    // from both "not documented" and documented evidence. Differing statements remain, each with its attribution.
    else if (!evidencePublic.length && !evidencePaid.length && !evidenceScope.some((s) => ['stated', 'partly_established', 'differing_statements'].includes(s.status))) state = evidenceScope.some((s) => s.status === 'not_established') ? 'evidence_not_established' : 'evidence_not_documented';
    else state = 'to_review';
    const a = assessments[d.id];
    const effective = a && ASSESSMENTS.includes(a.value) && !['robot', 'operational_status'].includes(d.id) && state === 'to_review' ? `assessed_${a.value}` : state;
    const needsAction = !SIMILAR.has(effective) || (d.id === 'operational_status' && pub.some((r) => r.operational_status && !/operational|in operation|regular/i.test(r.operational_status)));
    return {
      id: d.id, label: d.label, state: effective, state_label: STATE_LABEL[effective] ?? effective, explanation,
      project: { value: filled(projectText) ? projectText : null },
      evidence: { public: evidencePublic, ...(access ? { paid: evidencePaid, scope: evidenceScope } : { paid: null, scope: null, access: (d.paid ?? []).length || (d.scope ?? []).length ? 'subscription_required' : 'public' }) },
      assessment: a ? { value: a.value, note: a.note ?? null, by: 'owner', at: a.at ?? null, created_items: a.created_items ?? [] } : null,
      suggestion: needsAction && (d.question || d.test) ? { dimension: d.id, question: d.question, test: d.test, requires_confirmation: true } : null,
    };
  });
  const by = (f) => dims.filter(f).map((d) => d.label);
  const similarities = by((d) => SIMILAR.has(d.state) && d.id !== 'operational_status');
  const differences = by((d) => ['assessed_different', 'assessed_partly', 'different_model', 'same_manufacturer_only', 'version_differs_or_unstated'].includes(d.state));
  const unknowns = by((d) => ['project_not_stated', 'evidence_not_documented', 'evidence_not_established', 'manufacturer_not_named', 'ambiguous_configuration', 'subscriber_detail', 'to_review', 'assessed_unknown', 'version_not_documented'].includes(d.state));
  const latest = pub.map((r) => r.publication_date).filter((x) => /^\d{4}(-\d{2}(-\d{2})?)?$/.test(x ?? '')).sort().at(-1) ?? null;
  return {
    version: COMPARISON_VERSION,
    task: { id: task.id, title: task.data.title },
    option: option ? { id: option.id, title: option.data.title, configuration: option.data.configuration ?? null, status: option.status } : null,
    deployment: { deployment_id: deploymentId, organization_name: pub[0]?.organization_name ?? null, manufacturer: pub[0]?.manufacturer ?? null, robot_model: pub[0]?.robot_model ?? null, robot_version: pub[0]?.robot_version ?? null, latest_source_publication: latest,
      records: pub.map((r) => ({ record_id: r.record_id, source_url: r.source_url ?? null, source_publisher: r.source_publisher ?? null, publication_date: r.publication_date ?? null, verification_status: r.verification_status ?? null, operational_status: r.operational_status ?? null })) },
    evidence_access: access ? 'subscriber' : 'public',
    operational_scope: access ? scopeV : { access: 'subscription_required', note: 'The operational scope of published cases comes with the Deployments subscription.' },
    dimensions: dims,
    applicability: {
      statement: `Partial applicability. Similar${similarities.length ? `: ${similarities.join(', ')}` : ': none established yet'}. Differences: ${differences.length ? differences.join(', ') : 'none recorded yet'}. Unknown or not yet compared: ${unknowns.length ? unknowns.join(', ') : 'none'}.`,
      similarities, differences, unknowns,
      validates_requirements: false,
    },
    note: NOTE,
  };
}

// ---------- saved comparisons (managed field of the task) ----------
const parse = (s) => { try { return JSON.parse(s); } catch { return {}; } };
async function loadItems(db, caseId, ids) {
  const out = new Map();
  for (const id of ids.filter(Boolean)) {
    const r = await db.prepare('SELECT * FROM planner_items WHERE id = ? AND case_id = ? AND deleted_at IS NULL').bind(id, caseId).first();
    if (r) out.set(id, { id: r.id, kind: r.kind, status: r.status, data: splitManaged(parse(r.data_json))[0], row: r });
  }
  return out;
}
const sanitize = (c) => { const { _ev, _pv, ...rest } = c; return rest; };
const cleanAssessments = (raw, prev = {}) => {
  if (raw === undefined) return prev;
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new HttpError(400, 'invalid_assessments');
  const out = { ...prev };
  for (const [k, v] of Object.entries(raw)) {
    if (!DIMENSIONS.some((d) => d.id === k) || ['robot', 'operational_status'].includes(k)) throw new HttpError(400, 'invalid_assessments');
    if (v === null) { delete out[k]; continue; }
    if (!v || !ASSESSMENTS.includes(v.value) || (v.note !== undefined && v.note !== null && (typeof v.note !== 'string' || v.note.length > 1000))) throw new HttpError(400, 'invalid_assessments');
    out[k] = { value: v.value, ...(v.note ? { note: v.note.trim() } : {}), at: new Date().toISOString().slice(0, 10), created_items: prev[k]?.created_items ?? [] };
  }
  return out;
};

// Writes the task's managed comparisons inside the case revision guard.
async function writeManaged(db, ctx, task, comparisons, summary) {
  const { commit } = await import('./service.js');
  const [data, managed] = splitManaged(parse(task.row.data_json));
  const next = withManaged(data, { ...(managed ?? {}), evidence_comparisons: comparisons });
  const { revision } = await commit(db, {
    caseId: ctx.caseId, accountId: ctx.accountId, expected: ctx.expected, now: ctx.now,
    events: [{ kind: 'task_comparison_updated', summary: `Task "${data.title}": ${summary}`, itemId: task.id }],
    statements: ({ guard, args }) => [db.prepare(`UPDATE planner_items SET data_json = ?, updated_at = ? WHERE id = ? AND case_id = ? AND deleted_at IS NULL AND ${guard}`).bind(JSON.stringify(next), ctx.now, task.id, ctx.caseId, ...args)],
  });
  return revision;
}

export async function saveComparison(db, ctx, body, { access }) {
  const items = await loadItems(db, ctx.caseId, [body.task_ref, body.option_ref]);
  const task = items.get(body.task_ref);
  if (!task || task.kind !== 'task') throw new HttpError(422, 'task_required');
  const option = body.option_ref ? items.get(body.option_ref) : null;
  if (body.option_ref && (!option || option.kind !== 'option')) throw new HttpError(422, 'option_not_found');
  if (typeof body.deployment_id !== 'string' || !/^dep_[a-z0-9_]{1,80}$/.test(body.deployment_id)) throw new HttpError(400, 'invalid_deployment_id');
  const existing = splitManaged(parse(task.row.data_json))[1]?.evidence_comparisons ?? [];
  const prev = body.comparison_id ? existing.find((c) => c.id === body.comparison_id) : null;
  if (body.comparison_id && !prev) throw new HttpError(404, 'comparison_not_found');
  if (prev && (prev.deployment_id !== body.deployment_id || (prev.option_ref ?? null) !== (body.option_ref ?? null))) throw new HttpError(422, 'comparison_identity_changed');
  if (!prev && existing.length >= MAX_COMPARISONS_PER_TASK) throw new HttpError(409, 'comparison_limit_reached');
  if (!prev && existing.some((c) => c.deployment_id === body.deployment_id && (c.option_ref ?? null) === (body.option_ref ?? null))) throw new HttpError(409, 'comparison_exists');
  const context = parse((await db.prepare('SELECT context_json FROM planner_cases WHERE id = ?').bind(ctx.caseId).first())?.context_json);
  const view = await buildComparison(db, { task, option, context, deploymentId: body.deployment_id, access });
  const { rows, scope } = await readCase(db, [body.deployment_id]);
  const id = prev?.id ?? newId('cmp');
  const scopeName = access ? 'subscriber' : 'public';
  const record = {
    id, option_ref: body.option_ref ?? null, deployment_id: body.deployment_id,
    record_ids: view.deployment.records.map((r) => r.record_id),
    sources: view.deployment.records.map((r) => ({ record_id: r.record_id, source_url: r.source_url, publication_date: r.publication_date })),
    evidence_scope: scopeName, assessments: cleanAssessments(body.assessments, prev?.assessments ?? {}),
    created_at: prev?.created_at ?? ctx.now, refreshed_at: ctx.now,
    _ev: await evidenceFingerprint(id, scopeName, rows.get(body.deployment_id), scope.get(body.deployment_id) ?? []),
    _pv: await projectFingerprint(task, option, context),
  };
  const list = prev ? existing.map((c) => (c.id === id ? record : c)) : [...existing, record];
  const revision = await writeManaged(db, ctx, task, list, `${prev ? 'comparison refreshed' : 'compared with'} ${body.deployment_id}`);
  return { saved: true, revision, comparison: sanitize(record), view: await buildComparison(db, { task, option, context, deploymentId: body.deployment_id, access, assessments: record.assessments }) };
}

export async function deleteComparison(db, ctx, taskId, cmpId) {
  const task = (await loadItems(db, ctx.caseId, [taskId])).get(taskId);
  const list = (task && splitManaged(parse(task.row.data_json))[1]?.evidence_comparisons) ?? [];
  if (!list.some((c) => c.id === cmpId)) throw new HttpError(404, 'comparison_not_found');
  return { saved: true, revision: await writeManaged(db, ctx, task, list.filter((c) => c.id !== cmpId), `comparison ${cmpId} removed`) };
}

// The stored comparisons of the case's tasks, each with its stale state (project or evidence changed, option removed,
// records withdrawn), without fingerprints. One D1 read for all the cases they cite.
export async function decorateComparisons(db, items, contextJson) {
  const tasks = items.filter((i) => i.kind === 'task' && i.managed?.evidence_comparisons?.length);
  if (!tasks.length) return;
  const context = parse(contextJson);
  const { rows, scope } = await readCase(db, [...new Set(tasks.flatMap((t) => t.managed.evidence_comparisons.map((c) => c.deployment_id)))]);
  for (const t of tasks) {
    t.evidence_comparisons = [];
    for (const c of t.managed.evidence_comparisons) {
      const option = c.option_ref ? items.find((i) => i.id === c.option_ref) : null;
      const entries = rows.get(c.deployment_id) ?? [];
      const stale = [];
      if (c.option_ref && !option) stale.push('option_removed');
      if (!entries.length) stale.push('evidence_withdrawn');
      else if (await evidenceFingerprint(c.id, c.evidence_scope, entries, scope.get(c.deployment_id) ?? []) !== c._ev) stale.push('evidence_changed');
      const missing = c.record_ids.filter((id) => !entries.some((e) => e.pub.record_id === id));
      if (entries.length && missing.length) stale.push('records_changed');
      if (await projectFingerprint(t, option, context) !== c._pv) stale.push('project_changed');
      t.evidence_comparisons.push({ ...sanitize(c), task_ref: t.id, state: stale.length ? 'stale' : 'current', stale_reasons: [...new Set(stale)],
        note: stale.length ? 'Refresh the comparison: what it was saved against has changed. Earlier assessments are kept for review.' : null });
    }
  }
}

export { MANAGED };

// A suggestion becomes an existing record only on the owner's confirmation: an open question to the supplier, or an
// open requirement holding the pilot test as its validation question. Nothing is marked validated or accepted.
export async function confirmSuggestion(db, account, ctx, body, writeItem, now) {
  const task = (await loadItems(db, ctx.caseId, [body.task_ref])).get(body.task_ref);
  const list = (task && splitManaged(parse(task.row.data_json))[1]?.evidence_comparisons) ?? [];
  const c = list.find((x) => x.id === body.comparison_id);
  if (!c) throw new HttpError(404, 'comparison_not_found');
  const d = DIMENSIONS.find((x) => x.id === body.dimension);
  if (!d || !['question', 'requirement'].includes(body.type) || (body.type === 'requirement' && !d.test)) throw new HttpError(400, 'invalid_suggestion');
  const text = typeof body.text === 'string' && body.text.trim() ? body.text.trim().slice(0, 4000) : body.type === 'question' ? d.question : d.test;
  const source = `Comparison with published case ${c.deployment_id} (${d.label})`;
  const data = body.type === 'question'
    ? { question: text, asked_by: source.slice(0, 200) }
    : { title: `Pilot test: ${d.label}`.slice(0, 200), level: body.level === 'preferred' ? 'preferred' : 'mandatory', source: source.slice(0, 200), provenance: 'other', unknowns: `Not established for this project: ${d.label.toLowerCase()}. The published case does not validate it.`, validation_questions: text, task_ref: task.id };
  // One revision-guarded commit: the new record and its link in the comparison, or nothing at all. The task read above
  // is the state at the expected revision; any other write since then changes the revision and the commit is refused.
  const [taskData, taskManaged] = splitManaged(parse(task.row.data_json));
  const created = await writeItem(db, account, ctx.caseId, null, { revision: ctx.expected, kind: body.type, data }, now, {
    config: ctx.config,
    internal: {
      extra: (id) => {
        const next = list.map((x) => (x.id !== c.id ? x : { ...x, assessments: { ...x.assessments, [d.id]: { ...(x.assessments?.[d.id] ?? { value: 'unknown', at: new Date(now * 1000).toISOString().slice(0, 10) }), created_items: [...(x.assessments?.[d.id]?.created_items ?? []), { id, kind: body.type }] } } }));
        const json = JSON.stringify(withManaged(taskData, { ...(taskManaged ?? {}), evidence_comparisons: next }));
        return {
          events: [{ kind: 'task_comparison_updated', summary: `Task "${taskData.title}": ${body.type} created from the comparison with ${c.deployment_id}`, itemId: task.id }],
          statements: ({ guard, args }) => [db.prepare(`UPDATE planner_items SET data_json = ?, updated_at = ? WHERE id = ? AND case_id = ? AND deleted_at IS NULL AND ${guard}`).bind(json, now, task.id, ctx.caseId, ...args)],
        };
      },
    },
  });
  if (created.saved === false) return created;
  const revision = created.revision;
  return { saved: true, revision, item: created.item };
}
