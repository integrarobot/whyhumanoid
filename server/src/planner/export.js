// Deployment Planner exports and the agent read model (2 Dec 2026). Exports are private downloads for the case owner:
// versioned JSON of the whole working plan with the issued releases, and spreadsheets of requirements and actions with
// formula-safe cells. The agent view and its gap list are what get_deployment_plan and get_deployment_plan_gaps return.

import { HttpError } from '../http.js';
import { KINDS, csv } from './model.js';
import { caseView, entitlementOf, isOverdue } from './service.js';

export const EXPORT_SCHEMA = 'whyhumanoid.deployment-plan/1';
const NOTE = 'Working plan as recorded by its owner, with the professional diagnosis as issued. Records marked "owner" are the team\'s own and are not professionally reviewed. Declared progress is as entered, not telemetry or an acceptance certificate. Economic scenarios are based on the inputs entered, not measured ROI.';

export async function requirePlanner(db, row, now, config = null) {
  if (!(await entitlementOf(db, row.id, now, config)).active) throw new HttpError(403, 'planner_entitlement_required');
}

export async function exportJson(db, row, now, config = null) {
  await requirePlanner(db, row, now, config);
  const view = await caseView(db, row, now, { events: 1000, config });
  const { results } = await db.prepare("SELECT id, order_id, approved_revision, content_json, content_sha256, pdf_sha256, pdf_name, pdf_bytes, issued_at, source FROM planner_releases WHERE case_id = ? AND status = 'issued' ORDER BY issued_at").bind(row.id).all();
  return {
    schema_version: EXPORT_SCHEMA,
    exported_at: new Date(now * 1000).toISOString(),
    note: NOTE,
    case: view.case, planner: view.planner, overview: view.overview, review: view.review,
    items: view.items, history: view.history,
    ...(view.operation_evidence ? { operation_evidence: view.operation_evidence } : {}),
    ...(view.procurement ? { procurement: view.procurement } : {}),
    acceptance_trials: await frozenAcceptanceTrials(db, row.id),
    releases: results.map((r) => ({ id: r.id, order_id: r.order_id, approved_revision: r.approved_revision, source: r.source, issued_at: r.issued_at, content_sha256: r.content_sha256, pdf: { sha256: r.pdf_sha256, name: r.pdf_name, bytes: r.pdf_bytes }, content: JSON.parse(r.content_json) })),
  };
}

// Acceptance-trial drafts (WH-EVAL3): the owner's fields and the frozen evidence reference as stored. The reference status
// against the current published Atlas is checked by the acceptance-trial export (/acceptance-trials.json), not here.
const TRIALS_NOTE = 'Acceptance-trial drafts with the evidence reference and task context as frozen (when each draft started, or when a task change was acknowledged). Current statuses are not computed here: the acceptance-trial export reports whether each reference and task is unchanged, changed, withdrawn or removed. A draft never accepts or validates a task.';
async function frozenAcceptanceTrials(db, caseId) {
  let rows;
  try { rows = (await db.prepare('SELECT * FROM planner_acceptance_trials WHERE case_id = ? AND deleted_at IS NULL ORDER BY created_at, rowid').bind(caseId).all()).results ?? []; } catch (e) {
    if (/no such table/i.test(String(e?.message ?? e))) return { note: TRIALS_NOTE, available: false, drafts: [] };
    throw e;
  }
  const iso = (t) => new Date(Number(t) * 1000).toISOString();
  return { note: TRIALS_NOTE, available: true, drafts: rows.map((r) => ({ id: r.id, task_item_id: r.task_item_id, result_id: r.result_id, status: 'draft', evidence_reference: JSON.parse(r.evidence_json).ref, frozen_at: iso(r.created_at), task_context: r.task_json ? JSON.parse(r.task_json).ctx : null, data: JSON.parse(r.data_json), created_by: r.created_by, created_at: iso(r.created_at), updated_at: iso(r.updated_at) })) };
}

const opt = (kind, field, v) => KINDS[kind].fields.find((f) => f.id === field)?.options?.find(([k]) => k === v)?.[1] ?? v ?? '';
const statusText = (kind, s) => KINDS[kind].statusOptions.find(([k]) => k === s)?.[1] ?? s ?? '';
const origin = (i) => (i.origin === 'professional' ? 'Professional diagnosis' : i.origin === 'operator' ? 'Analyst' : 'Owner');

export async function exportCsv(db, row, now, which, config = null) {
  await requirePlanner(db, row, now, config);
  const view = await caseView(db, row, now, { events: 1, config });
  const titles = new Map(view.items.map((i) => [i.id, i.data.title ?? '']));
  if (which === 'requirements') {
    const rows = view.items.filter((i) => i.kind === 'requirement').map((i) => [i.data.title, opt('requirement', 'level', i.data.level), statusText('requirement', i.status), i.data.source, opt('requirement', 'provenance', i.data.provenance), i.data.evidence, i.data.unknowns, opt('requirement', 'fit', i.data.fit), i.data.validation_questions, titles.get(i.data.task_ref) ?? '', origin(i), i.id]);
    return csv([['Requirement', 'Level', 'Status', 'Source', 'Provenance', 'Evidence', 'Unknowns', 'Adaptation or conflict', 'Validation questions', 'Task', 'Origin', 'Id'], ...rows]);
  }
  const rows = view.items.filter((i) => i.kind === 'action' || i.kind === 'milestone').map((i) => [i.kind === 'action' ? 'Action' : 'Milestone', i.data.title, statusText(i.kind, i.status), i.due_on ?? '', isOverdue(i, view.today) ? 'yes' : 'no', i.data.owner_label, opt('action', 'priority', i.data.priority), i.data.details, i.data.blocked_reason, titles.get(i.data.task_ref) ?? '', titles.get(i.data.depends_on) ?? '', origin(i), i.id]);
  return csv([['Type', 'Title', 'Status', 'Due', 'Overdue', 'Responsible', 'Priority', 'Details', 'Blocked because', 'Task', 'Depends on', 'Origin', 'Id'], ...rows]);
}

export const csvResponse = (text, name) => new Response(text, { status: 200, headers: { 'content-type': 'text/csv; charset=utf-8', 'content-disposition': `attachment; filename="${name}"`, 'cache-control': 'private, no-store', vary: 'Authorization, Cookie', 'x-content-type-options': 'nosniff' } });

// What is missing or uncertain in the plan, record by record. A gap limits a conclusion; it is never a score.
export function planGaps(view) {
  const gaps = [];
  const add = (i, gap) => gaps.push({ kind: i.kind, item_id: i.id, title: i.data.title ?? i.data.question ?? KINDS[i.kind].label, gap });
  for (const i of view.items) {
    if (i.kind === 'requirement' && i.status !== 'dropped') {
      if (i.data.unknowns) add(i, `unknown: ${i.data.unknowns}`);
      if (!i.data.fit || i.data.fit === 'unknown') add(i, 'fit with the candidate approaches not established');
      if (i.data.fit === 'conflict') add(i, 'conflicts with a candidate approach');
      if (i.data.validation_questions) add(i, `open validation questions: ${i.data.validation_questions}`);
    }
    if (i.kind === 'question' && i.status === 'open') add(i, 'question not answered');
    if (i.kind === 'action' && i.status !== 'done') {
      if (i.status === 'blocked') add(i, `blocked${i.data.blocked_reason ? `: ${i.data.blocked_reason}` : ''}`);
      if (isOverdue(i, view.today)) add(i, `overdue since ${i.due_on}`);
      if (!i.data.owner_label) add(i, 'no responsible role');
      if (!i.due_on) add(i, 'no due date');
    }
    if (i.kind === 'milestone' && isOverdue(i, view.today)) add(i, `milestone date passed (${i.due_on}) without being reached`);
    if (i.kind === 'option' && i.status !== 'rejected') {
      if (i.data.quote_amount === undefined) add(i, 'no quote or cost value recorded');
      else if (['vendor_claim', 'illustrative', 'unknown', undefined].includes(i.data.quote_basis)) add(i, `cost value basis: ${i.data.quote_basis ?? 'not stated'}`);
    }
    if (i.kind === 'assumption' && i.status === 'open' && ['user_assumption', 'illustrative', 'unknown', undefined].includes(i.data.basis)) add(i, `assumption to check (basis: ${i.data.basis ?? 'not stated'})`);
    if (i.kind === 'scenario') {
      const missing = new Set();
      for (const r of i.economics_results?.results ?? []) for (const o of Object.values(r.outputs ?? r)) if (o && typeof o === 'object' && o.status === 'not_estimable') for (const m of o.missing ?? []) missing.add(m);
      if (i.economics_results?.errors) add(i, 'scenario inputs incomplete');
      else if (missing.size) add(i, `not estimable without: ${[...missing].slice(0, 12).join(', ')}`);
    }
    if (i.kind === 'pilot') for (const k of ['scope', 'measures', 'acceptance', 'stop_criteria']) if (!i.data[k]) add(i, `pilot ${k.replace('_', ' ')} not defined`);
  }
  if (view.planner.active && !view.items.some((i) => i.kind === 'pilot')) gaps.push({ kind: 'pilot', item_id: null, title: 'Pilot', gap: 'no pilot defined' });
  return { case_id: view.case.id, today: view.today, gaps, review: view.review, note: 'Gaps are what the plan does not establish yet. They are not a score or a ranking.' };
}

// The read-only plan for an agent: the case, its records and review needs, without the change history.
export function agentPlan(view) {
  const { history, ...rest } = view;
  return { ...rest, note: NOTE, recent_changes: history.slice(0, 20) };
}
