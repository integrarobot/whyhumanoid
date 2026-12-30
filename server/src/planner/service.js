// Deployment Planner cases (2 Dec 2026): private, owned by one account, stored only in D1. Every write names the case
// revision it was made against; a stale write changes nothing and answers 409 with the current revision, so two windows
// never overwrite each other silently. Each write and its history event are one D1 transaction, bound to the revision
// bump by a write token (a concurrent writer whose bump failed can never insert under another writer's revision).
//
// Free for any signed-in account: the case, its context, tasks, requirements and questions (the shared intake of the
// Robot integration diagnostic). Plan management (actions, milestones, options, assumptions, economic scenarios, the
// pilot, decisions, release comparison, exports and agent grants) needs an active Planner entitlement on the case, or
// an active subscription or internal access of the case's owner (INTERNAL_ACCESS_EMAILS, 3 Dec 2026): that opens the owner's own cases only,
// with no order, payment, release or delivery recorded.

import { mediaList, intakeEnabled } from './intake/service.js';
import { HttpError } from '../http.js';
import { newId } from '../crypto.js';
import { accessOfAccountId } from '../entitlements.js';
import { intakeQuestionnaireFor, validateIntakeAnswers } from '../orders/questionnaire.js';
import E from '../../../assets/economics-core.js';
import { analyse } from './economics-analysis.js';
import { analyseLifecycle } from './lifecycle.js';
import { scopeSummary } from './scope.js';
import { decorateComparisons } from './applicability.js';
import { FREE_KINDS, KINDS, MAX_CASES_PER_ACCOUNT, MAX_ITEMS_PER_CASE, PHASES, LIMITS, splitManaged, validDate, validStatus, validateItem, withManaged } from './model.js';

export const DIAGNOSTIC_SERVICE = 'humanoid-adoption-assessment';
export const OWNER_PHASES = ['exploring', 'planning', 'pilot', 'scaling', 'paused'];
const MAX_CONTEXT_BYTES = 160_000;
// Industrial Diversification Planner plans (./industrial/plans.js) share these tables under their own id prefix. They are
// never a Deployment Planner case: not listed, counted, read, granted or diagnosed as one.
export const INDUSTRIAL_PREFIX = 'idp_';
const DEPLOYMENT_ONLY = `substr(id, 1, 4) != '${INDUSTRIAL_PREFIX}'`;

// The context of a case is the company and operating part of the diagnostic intake (same fields, same validation):
// the candidate tasks come from the task records, and the authorisation is given when the diagnostic is requested.
export const CONTEXT_FIELDS = intakeQuestionnaireFor(DIAGNOSTIC_SERVICE).fields.filter((f) => !['tasks', 'acknowledgement','uploaded_media_manifest'].includes(f.id));
const CONTEXT_IDS = new Set(CONTEXT_FIELDS.flatMap((f) => (f.extra ? [f.id, f.extra.id] : [f.id])));

export const today = (now) => new Date(now * 1000).toISOString().slice(0, 10);
const parse = (s, fallback = {}) => { try { return s ? JSON.parse(s) : fallback; } catch { return fallback; } };
export const conflict = (revision) => Object.assign(new HttpError(409, 'revision_conflict'), { body: { revision } });

// Economics scenario inputs are an economics-core file (assets/economics-core.js), validated by the same core the
// public calculator uses; results are recomputed on every read, never stored.
export const economicsCheck = (v) => {
  const r = E.validateFile(v);
  return r.ok ? { value: v } : { problem: 'invalid_economics' };
};
export const economicsResults = (file) => {
  try {
    const r = E.computeAll(file);
    return r.ok ? { label: 'Scenario based on your inputs. Not measured ROI, a recommendation or a validation of any robot.', model_version: E.MODEL_VERSION, results: r.results } : { errors: r.errors };
  } catch { return { errors: ['calculation_failed'] }; }
};

export async function findCase(db, caseId, accountId) {
  const row = await db.prepare('SELECT * FROM planner_cases WHERE id = ?').bind(caseId).first();
  // Another account's case answers exactly like a missing one.
  if (!row || row.id.startsWith(INDUSTRIAL_PREFIX) || (accountId && row.account_id !== accountId)) throw new HttpError(404, 'case_not_found');
  return row;
}

// The Planner right of a case: active when an active, unexpired entitlement exists; pending between payment and delivery.
// With config, internal access of the case's owner (server/src/entitlements.js) also makes it active, as source
// 'internal': the stored rights are listed as they are and nothing is written. Without config there is no internal access.
export async function entitlementOf(db, caseId, now, config = null) {
  const { results } = await db.prepare('SELECT id, order_id, source, status, release_id, term_ends_at, created_at, activated_at FROM planner_entitlements WHERE case_id = ? ORDER BY created_at').bind(caseId).all();
  const live = results.filter((e) => e.term_ends_at == null || Number(e.term_ends_at) > now);
  const status = live.some((e) => e.status === 'active') ? 'active' : live.some((e) => e.status === 'pending') ? 'pending' : 'none';
  if (status !== 'active') {
    const owner = await db.prepare('SELECT account_id FROM planner_cases WHERE id = ?').bind(caseId).first();
    const access = owner ? await accessOfAccountId(db, config, owner.account_id, now) : null;
    if (access?.active) return { status: 'active', active: true, source: access.source, entitlements: results };
  }
  return { status, active: status === 'active', source: status === 'active' ? 'entitlement' : 'none', entitlements: results };
}

// One transaction: the revision bump and every statement of the write, each conditioned on this write's token. The
// revision this write creates is decided before the transaction (expected + 1) and set by the conditional UPDATE inside
// it, so the response always names the revision this write produced, never a later one written by someone else. A
// system write with no expected revision reads the current one and applies the same conditional write, retrying a few
// times if another write lands in between.
// `pre` statements run first in the same transaction, given the base revision (they must require it themselves), and
// `requires` (SQL and arguments) is an extra condition of the revision bump: when it does not hold, nothing of the write
// applies. `retry` decides whether a system write retries after a lost race.
export async function commit(db, { caseId, accountId = null, expected, now, statements, events = [], allowArchived = false, pre = null, requires = null, retry = null }) {
  for (let attempt = 0; ; attempt += 1) {
    let base = expected;
    if (base === null) {
      const cur = await db.prepare('SELECT revision FROM planner_cases WHERE id = ?').bind(caseId).first();
      if (!cur) throw new HttpError(404, 'case_not_found');
      base = cur.revision;
    }
    const revision = base + 1;
    const token = newId('wtk');
    const guard = 'EXISTS (SELECT 1 FROM planner_cases WHERE id = ? AND write_token = ?)';
    const bump = db.prepare(`UPDATE planner_cases SET revision = ?, write_token = ?, updated_at = ? WHERE id = ? AND revision = ?${accountId ? ' AND account_id = ?' : ''}${allowArchived ? '' : ' AND archived_at IS NULL'}${requires ? ` AND ${requires.sql}` : ''}`)
      .bind(revision, token, now, caseId, base, ...(accountId ? [accountId] : []), ...(requires ? requires.args : []));
    const first = pre ? pre({ base }) : [];
    const results = await db.batch([
      ...first,
      bump,
      ...statements({ guard, args: [caseId, token] }),
      ...events.map((e) => db.prepare(`INSERT INTO planner_events (id, case_id, revision, at, actor, kind, summary, item_id)
          SELECT ?, id, ?, ?, ?, ?, ?, ? FROM planner_cases WHERE id = ? AND write_token = ?`)
        .bind(newId('evt'), revision, now, e.actor ?? 'owner', e.kind, String(e.summary).slice(0, 500), e.itemId ?? null, caseId, token)),
    ]);
    if (results[first.length].meta.changes) return { results: results.slice(first.length), revision };
    const row = await db.prepare('SELECT revision, archived_at FROM planner_cases WHERE id = ?').bind(caseId).first();
    if (row?.archived_at && !allowArchived) throw new HttpError(409, 'case_archived');
    if (expected === null && attempt < 4 && (!retry || await retry())) continue;
    throw conflict(row?.revision ?? null);
  }
}

const expectRevision = (body) => {
  if (!Number.isInteger(body?.revision) || body.revision < 0) throw new HttpError(400, 'revision_required');
  return body.revision;
};
const text = (v, max, field, required = false) => {
  if (v === undefined) return undefined;
  if (typeof v !== 'string') throw Object.assign(new HttpError(400, 'invalid_field'), { body: { field } });
  const s = v.trim();
  if (s.length > max) throw Object.assign(new HttpError(400, 'too_long'), { body: { field } });
  if (required && !s) throw Object.assign(new HttpError(400, 'required'), { body: { field } });
  return s;
};

export function validateContext(raw) {
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) return { error: 'invalid_context' };
  const unknown = Object.keys(raw).filter((k) => !CONTEXT_IDS.has(k));
  const checked = validateIntakeAnswers(DIAGNOSTIC_SERVICE, raw, { final: false });
  const problems = [...unknown.map((k) => ({ field: k, problem: 'unknown_field' })), ...(checked.problems ?? [])];
  if (problems.length) return { error: 'invalid_context', problems };
  const context = Object.fromEntries(Object.entries(checked.answers).filter(([k]) => CONTEXT_IDS.has(k)));
  if (JSON.stringify(context).length > MAX_CONTEXT_BYTES) return { error: 'invalid_context', problems: [{ field: 'context', problem: 'too_large' }] };
  return { context };
}

export async function createCase(db, account, body, now) {
  const name = text(body.name, LIMITS.text, 'name', true);
  const objective = text(body.objective ?? '', LIMITS.paragraph, 'objective') ?? '';
  const n = await db.prepare(`SELECT COUNT(*) AS n FROM planner_cases WHERE account_id = ? AND archived_at IS NULL AND ${DEPLOYMENT_ONLY}`).bind(account.accountId).first();
  if (Number(n?.n ?? 0) >= MAX_CASES_PER_ACCOUNT) throw new HttpError(409, 'case_limit_reached');
  const id = newId('case');
  const context = body.context === undefined ? {context:{}} : validateContext(body.context);
  if(context.error) throw Object.assign(new HttpError(422,'invalid_context'),{body:{problems:context.problems}});
  await db.batch([
    db.prepare("INSERT INTO planner_cases (id, account_id, name, objective, phase, revision, context_json, created_at, updated_at) VALUES (?, ?, ?, ?, 'exploring', 1, ?, ?, ?)").bind(id, account.accountId, name, objective, JSON.stringify(context.context), now, now),
    db.prepare("INSERT INTO planner_events (id, case_id, revision, at, actor, kind, summary) VALUES (?, ?, 1, ?, 'owner', 'case_created', ?)").bind(newId('evt'), id, now, `Case created: ${name}`),
  ]);
  return id;
}

export async function updateCase(db, account, caseId, body, now) {
  const row = await findCase(db, caseId, account.accountId);
  const expected = expectRevision(body);
  const sets = [], args = [], events = [];
  const name = text(body.name, LIMITS.text, 'name', true);
  if (name !== undefined && name !== row.name) { sets.push('name = ?'); args.push(name); events.push({ kind: 'case_renamed', summary: `Renamed to ${name}` }); }
  const objective = text(body.objective, LIMITS.paragraph, 'objective');
  if (objective !== undefined && objective !== row.objective) { sets.push('objective = ?'); args.push(objective); events.push({ kind: 'objective_changed', summary: 'Objective changed' }); }
  if (body.phase !== undefined && body.phase !== row.phase) {
    if (!OWNER_PHASES.includes(body.phase)) throw new HttpError(400, 'invalid_phase');
    sets.push('phase = ?'); args.push(body.phase); events.push({ kind: 'phase_changed', summary: `Phase: ${row.phase.replace(/_/g, ' ')} → ${body.phase.replace(/_/g, ' ')}` });
  }
  // A context write answers with the context as stored, so the app acts on what the server kept (never on the form).
  let stored;
  if (body.context !== undefined) {
    const merged = { ...parse(row.context_json), ...(body.context && typeof body.context === 'object' && !Array.isArray(body.context) ? body.context : { invalid: true }) };
    for (const [k, v] of Object.entries(merged)) if (v === '' || v === null || (Array.isArray(v) && !v.length)) delete merged[k];
    const checked = validateContext(merged);
    if (checked.error) return { saved: false, problems: checked.problems };
    const next = JSON.stringify(checked.context);
    stored = { context: checked.context };
    if (next !== row.context_json) {
      sets.push('context_json = ?', 'context_updated_at = ?'); args.push(next, now);
      const changed = [...new Set([...Object.keys(parse(row.context_json)), ...Object.keys(checked.context)])].filter((k) => JSON.stringify(parse(row.context_json)[k]) !== JSON.stringify(checked.context[k]));
      const labels = changed.map((k) => CONTEXT_FIELDS.find((f) => f.id === k || f.extra?.id === k)).filter(Boolean).map((f) => f.label);
      events.push({ kind: 'context_changed', summary: `Context changed: ${labels.slice(0, 4).join('; ')}${labels.length > 4 ? ` and ${labels.length - 4} more` : ''}` });
    }
  }
  if (!sets.length) return { saved: true, revision: row.revision, unchanged: true, ...stored };
  if (row.revision !== expected) throw conflict(row.revision);
  const { revision } = await commit(db, {
    caseId, accountId: account.accountId, expected, now, events,
    statements: ({ guard, args: g }) => [db.prepare(`UPDATE planner_cases SET ${sets.join(', ')} WHERE id = ? AND ${guard}`).bind(...args, caseId, ...g)],
  });
  return { saved: true, revision, ...stored };
}

export async function archiveCase(db, account, caseId, body, now) {
  await findCase(db, caseId, account.accountId);
  const expected = expectRevision(body);
  const restore = body.restore === true;
  const { revision } = await commit(db, {
    caseId, accountId: account.accountId, expected, now, allowArchived: true,
    events: [{ kind: restore ? 'case_restored' : 'case_archived', summary: restore ? 'Case restored' : 'Case archived' }],
    statements: ({ guard, args }) => [db.prepare(`UPDATE planner_cases SET archived_at = ? WHERE id = ? AND ${guard}`).bind(restore ? null : now, caseId, ...args)],
  });
  return { saved: true, revision };
}

const itemTitle = (kind, data) => data.title || data.question?.slice(0, 80) || KINDS[kind].label;
const statusLabel = (kind, s) => KINDS[kind].statusOptions.find(([k]) => k === s)?.[1] ?? s;

async function checkRefs(db, caseId, kind, data) {
  for (const f of KINDS[kind].fields.filter((x) => x.kind === 'ref')) {
    if (!data[f.id]) continue;
    const ref = await db.prepare('SELECT kind FROM planner_items WHERE id = ? AND case_id = ? AND deleted_at IS NULL').bind(data[f.id], caseId).first();
    if (!ref || ref.kind !== f.refKind) return [{ field: f.id, problem: 'not_a_reference' }];
  }
  return [];
}

// Creates or updates one record. body: { revision, kind (create), data, status, due_on, position }.
// `internal` is a server-only option, never read from a request: on a create it may set managed data on the new record
// and add statements and events (given the new id) to the SAME revision-guarded commit, so a derived record and its
// traceability are written together or not at all. Generic owner and agent routes never pass it.
export async function writeItem(db, account, caseId, itemId, body, now, { actor = 'owner', config = null, internal = null } = {}) {
  const row = await findCase(db, caseId, account.accountId);
  const expected = expectRevision(body);
  const existing = itemId ? await db.prepare('SELECT * FROM planner_items WHERE id = ? AND case_id = ? AND deleted_at IS NULL').bind(itemId, caseId).first() : null;
  if (itemId && !existing) throw new HttpError(404, 'item_not_found');
  const kind = existing?.kind ?? body.kind;
  const spec = KINDS[kind];
  if (!spec) throw new HttpError(400, 'unknown_kind');
  if (!FREE_KINDS.includes(kind) && !(await entitlementOf(db, caseId, now, config)).active) throw new HttpError(403, 'planner_entitlement_required');
  // Managed fields are kept as stored: never taken from the client, never dropped by an edit.
  const [stored, managed] = existing ? splitManaged(parse(existing.data_json)) : [null, undefined];
  let data = existing ? withManaged(stored, managed) : null;
  if (body.data !== undefined || !existing) {
    const checked = validateItem(kind, body.data ?? {}, { economics: economicsCheck });
    if (checked.error) return { saved: false, problems: checked.problems ?? [{ field: 'data', problem: checked.error }] };
    const refs = await checkRefs(db, caseId, kind, checked.data);
    if (itemId && checked.data.depends_on === itemId) refs.push({ field: 'depends_on', problem: 'self_reference' });
    if (refs.length) return { saved: false, problems: refs };
    data = withManaged(checked.data, existing ? managed : internal?.managed ?? managed);
  }
  if (internal && existing) throw new Error('internal writes create records only');
  const status = body.status === undefined ? existing?.status ?? spec.defaultStatus : body.status;
  if (!validStatus(kind, status)) throw new HttpError(400, 'invalid_status');
  let dueOn = existing?.due_on ?? null;
  if (body.due_on !== undefined) {
    if (!spec.dated) throw new HttpError(400, 'not_dated');
    if (body.due_on !== null && body.due_on !== '' && !validDate(body.due_on)) throw new HttpError(400, 'invalid_due_on');
    dueOn = body.due_on || null;
  }
  const position = body.position === undefined ? existing?.position : body.position;
  if (body.position !== undefined && !(Number.isInteger(position) && position >= 0 && position <= 1_000_000)) throw new HttpError(400, 'invalid_position');
  if (row.revision !== expected) throw conflict(row.revision);
  const json = JSON.stringify(data);
  if (!existing) {
    const count = await db.prepare('SELECT COUNT(*) AS n, MAX(position) AS p FROM planner_items WHERE case_id = ? AND deleted_at IS NULL').bind(caseId).first();
    if (Number(count?.n ?? 0) >= MAX_ITEMS_PER_CASE) throw new HttpError(409, 'item_limit_reached');
    if (spec.single && await db.prepare('SELECT 1 FROM planner_items WHERE case_id = ? AND kind = ? AND deleted_at IS NULL').bind(caseId, kind).first()) throw new HttpError(409, `${kind}_exists`);
    const id = newId('itm');
    const extra = internal?.extra ? internal.extra(id) : { statements: () => [], events: [] };
    const { revision } = await commit(db, {
      caseId, accountId: account.accountId, expected, now,
      events: [{ actor, kind: `${kind}_added`, summary: `${spec.label} added: ${itemTitle(kind, data)}`, itemId: id }, ...(extra.events ?? [])],
      statements: ({ guard, args }) => [db.prepare(`INSERT INTO planner_items (id, case_id, kind, data_json, status, due_on, position, origin, created_at, updated_at)
          SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, ? WHERE ${guard}`).bind(id, caseId, kind, json, status, dueOn, position ?? Number(count?.p ?? 0) + 1, actor === 'operator' ? 'operator' : 'owner', now, now, ...args), ...(extra.statements ? extra.statements({ guard, args }) : [])],
    });
    return { saved: true, revision, item: await itemView(db, id) };
  }
  const changes = [];
  if (json !== existing.data_json) changes.push('details edited');
  if (status !== existing.status) changes.push(`${statusLabel(kind, existing.status)} → ${statusLabel(kind, status)}`);
  if (dueOn !== existing.due_on) changes.push(dueOn ? `due ${dueOn}` : 'no due date');
  if (!changes.length && position === existing.position) return { saved: true, revision: row.revision, item: await itemView(db, itemId), unchanged: true };
  const { revision } = await commit(db, {
    caseId, accountId: account.accountId, expected, now,
    events: changes.length ? [{ actor, kind: `${kind}_updated`, summary: `${spec.label} "${itemTitle(kind, data)}": ${changes.join(', ')}`, itemId }] : [],
    statements: ({ guard, args }) => [db.prepare(`UPDATE planner_items SET data_json = ?, status = ?, due_on = ?, position = ?, updated_at = ? WHERE id = ? AND case_id = ? AND deleted_at IS NULL AND ${guard}`)
      .bind(json, status, dueOn, position ?? existing.position, now, itemId, caseId, ...args)],
  });
  return { saved: true, revision, item: await itemView(db, itemId) };
}

export async function deleteItem(db, account, caseId, itemId, body, now, { config = null } = {}) {
  const row = await findCase(db, caseId, account.accountId);
  const expected = expectRevision(body);
  const existing = await db.prepare('SELECT * FROM planner_items WHERE id = ? AND case_id = ? AND deleted_at IS NULL').bind(itemId, caseId).first();
  if (!existing) throw new HttpError(404, 'item_not_found');
  if (!FREE_KINDS.includes(existing.kind) && !(await entitlementOf(db, caseId, now, config)).active) throw new HttpError(403, 'planner_entitlement_required');
  if (row.revision !== expected) throw conflict(row.revision);
  const { revision } = await commit(db, {
    caseId, accountId: account.accountId, expected, now,
    events: [{ kind: `${existing.kind}_removed`, summary: `${KINDS[existing.kind].label} removed: ${itemTitle(existing.kind, parse(existing.data_json))}`, itemId }],
    statements: ({ guard, args }) => [db.prepare(`UPDATE planner_items SET deleted_at = ?, updated_at = ? WHERE id = ? AND case_id = ? AND deleted_at IS NULL AND ${guard}`).bind(now, now, itemId, caseId, ...args)],
  });
  return { saved: true, revision };
}

export function itemFromRow(r) {
  const [data, managed] = splitManaged(parse(r.data_json));
  const item = {
    id: r.id, kind: r.kind, data, status: r.status, due_on: r.due_on, position: r.position, origin: r.origin,
    release_id: r.release_id, source_key: r.source_key, created_at: r.created_at, updated_at: r.updated_at,
    ...(r.kind === 'scenario' && data.economics ? { economics_results: economicsResults(data.economics) } : {}),
    // WH-PD3-20261207: the intervention analysis from the same economics core, and the provenance of a scenario created
    // from a reviewed proposal (managed, read-only).
    ...(r.kind === 'scenario' && data.economics && data.intervention ? { intervention_analysis: interventionAnalysis(data) } : {}),
    ...(r.kind === 'scenario' && managed?.provenance ? { provenance: managed.provenance } : {}),
    // WH-AGENTIC3: the lifecycle subtotal (preparation, adaptation, execution) from the same economics core.
    ...(r.kind === 'scenario' && data.economics && data.lifecycle ? { lifecycle_analysis: lifecycleAnalysis(data) } : {}),
  };
  // Managed state stays on the server: non-enumerable, so no response, export or agent view serialises it.
  Object.defineProperty(item, 'managed', { value: managed ?? null, enumerable: false });
  return item;
}
const lifecycleAnalysis = (data) => { try { return analyseLifecycle(data.economics, data.lifecycle, data.intervention); } catch { return { status: 'not_estimable', reason: 'calculation_failed' }; } };
const interventionAnalysis = (data) => { try { return analyse(data.economics, data.intervention); } catch { return { status: 'not_estimable', reason: 'calculation_failed' }; } };

// WH-PD3-20261207: per-case decorations that need other records. Tasks get their work-scope summary (with what each
// option covers) and their saved evidence comparisons with a stale state; scenarios are checked against their task.
export async function decorateItems(db, items, contextJson) {
  const options = items.filter((i) => i.kind === 'option');
  for (const t of items.filter((i) => i.kind === 'task')) t.scope_summary = scopeSummary(t.data.work_scope, options);
  for (const s of items.filter((i) => i.kind === 'scenario')) {
    const problems = [];
    if (s.data.intervention && !s.data.task_ref) problems.push('Name the task this scenario is for: an intervention analysis is never reused across tasks.');
    for (const c of s.data.intervention?.breakdown?.components ?? []) if (c.scope_ref && c.scope_ref.task_ref !== s.data.task_ref) problems.push(`Component "${c.label || c.id}" comes from another task's work scope; it is not reused here.`);
    if (s.data.task_ref && !items.some((i) => i.id === s.data.task_ref)) problems.push('The task of this scenario was removed.');
    if (s.data.option_ref && !items.some((i) => i.id === s.data.option_ref)) problems.push('The option of this scenario was removed.');
    if (s.data.lifecycle && !s.data.task_ref) problems.push('Name the task this scenario is for: lifecycle costs are never reused across tasks.');
    if (problems.length) {
      s.scenario_checks = problems;
      if (s.intervention_analysis) s.intervention_analysis = { ...s.intervention_analysis, status: 'not_estimable', reason: problems[0] };
      if (s.lifecycle_analysis?.scenarios) s.lifecycle_analysis = { ...s.lifecycle_analysis, scenarios: s.lifecycle_analysis.scenarios.map((x) => (x.subtotal ? { ...x, subtotal: { ...x.subtotal, status: 'not_estimable', value: null, blockers: [problems[0], ...(x.subtotal.blockers ?? [])], missing: x.subtotal.missing ?? [], partial: x.subtotal.partial ?? null } } : x)) };
    }
  }
  await decorateComparisons(db, items, contextJson);
}
async function itemView(db, id) {
  const r = await db.prepare('SELECT * FROM planner_items WHERE id = ?').bind(id).first();
  if (!r) return null;
  // A task or scenario is returned with the same decorations as the case view (scope summary, saved comparisons and
  // their state, scenario checks), so an editor redrawn after a save never shows a partial or outdated record.
  if (r.kind !== 'task' && r.kind !== 'scenario') return itemFromRow(r);
  const { results } = await db.prepare('SELECT * FROM planner_items WHERE case_id = ? AND deleted_at IS NULL ORDER BY position, created_at').bind(r.case_id).all();
  const items = (results ?? []).map(itemFromRow);
  const ctx = await db.prepare('SELECT context_json FROM planner_cases WHERE id = ?').bind(r.case_id).first();
  await decorateItems(db, items, ctx?.context_json ?? '{}');
  return items.find((i) => i.id === id) ?? itemFromRow(r);
}

const OPEN_ACTION = (i) => i.kind === 'action' && i.status !== 'done';
export const isOverdue = (i, day) => Boolean(i.due_on) && i.due_on < day && (i.kind === 'action' ? i.status !== 'done' : i.kind === 'milestone' ? i.status === 'planned' : false);

// Overview figures of a case, from its records.
export function overview(items, day) {
  const actions = items.filter((i) => i.kind === 'action');
  const milestones = items.filter((i) => i.kind === 'milestone' && i.status === 'planned' && i.due_on).sort((a, b) => a.due_on.localeCompare(b.due_on));
  return {
    actions: { total: actions.length, done: actions.filter((i) => i.status === 'done').length, open: actions.filter(OPEN_ACTION).length, blocked: actions.filter((i) => i.status === 'blocked').length, overdue: actions.filter((i) => isOverdue(i, day)).length },
    next_milestone: milestones.find((m) => m.due_on >= day) ? { id: milestones.find((m) => m.due_on >= day).id, title: milestones.find((m) => m.due_on >= day).data.title, due_on: milestones.find((m) => m.due_on >= day).due_on } : null,
    overdue_milestones: milestones.filter((m) => m.due_on < day).length,
    open_questions: items.filter((i) => i.kind === 'question' && i.status === 'open').length,
    requirement_unknowns: items.filter((i) => i.kind === 'requirement' && i.status !== 'dropped' && (i.data.unknowns || !i.data.fit || i.data.fit === 'unknown')).length,
  };
}

// The case list with its overview figures in a constant number of D1 reads, whatever the number of cases (Workers
// limit queries per invocation): one read each for the cases, their Planner rights, the record counts, the next
// milestones and the latest history entries.
export async function listCases(db, accountId, now, { caseIds = null, config = null } = {}) {
  const day = today(now);
  // Internal access of the account opens every case it owns (entitlementOf above).
  const accountAccess = await accessOfAccountId(db, config, accountId, now);
  const { results: cases } = await db.prepare(`SELECT id, name, objective, phase, revision, context_json, updated_at, archived_at FROM planner_cases WHERE account_id = ? AND ${DEPLOYMENT_ONLY} ORDER BY archived_at IS NOT NULL, updated_at DESC LIMIT 100`).bind(accountId).all();
  const owned = `case_id IN (SELECT id FROM planner_cases WHERE account_id = ? AND ${DEPLOYMENT_ONLY})`;
  const { results: rights } = await db.prepare(`SELECT case_id, status, term_ends_at FROM planner_entitlements WHERE ${owned}`).bind(accountId).all();
  const { results: counts } = await db.prepare(`SELECT case_id,
      SUM(kind = 'action') AS actions, SUM(kind = 'action' AND status = 'done') AS done, SUM(kind = 'action' AND status = 'blocked') AS blocked,
      SUM(kind = 'action' AND status != 'done' AND due_on IS NOT NULL AND due_on < ?) AS overdue,
      SUM(kind = 'milestone' AND status = 'planned' AND due_on IS NOT NULL AND due_on < ?) AS overdue_milestones,
      SUM(kind = 'question' AND status = 'open') AS open_questions,
      SUM(kind = 'requirement' AND status != 'dropped' AND (json_extract(data_json, '$.unknowns') IS NOT NULL OR COALESCE(json_extract(data_json, '$.fit'), 'unknown') = 'unknown')) AS requirement_unknowns
    FROM planner_items WHERE deleted_at IS NULL AND ${owned} GROUP BY case_id`).bind(day, day, accountId).all();
  const { results: next } = await db.prepare(`SELECT case_id, id, json_extract(data_json, '$.title') AS title, MIN(due_on) AS due_on FROM planner_items
    WHERE deleted_at IS NULL AND kind = 'milestone' AND status = 'planned' AND due_on >= ? AND ${owned} GROUP BY case_id`).bind(day, accountId).all();
  const { results: recent } = await db.prepare(`SELECT case_id, at, actor, summary FROM (SELECT case_id, at, actor, summary, ROW_NUMBER() OVER (PARTITION BY case_id ORDER BY at DESC, revision DESC) AS rn
    FROM planner_events WHERE ${owned}) WHERE rn <= 3 ORDER BY case_id, rn`).bind(accountId).all();
  const by = (rows) => rows.reduce((m, r) => m.set(r.case_id, [...(m.get(r.case_id) ?? []), r]), new Map());
  const R = by(rights), C = by(counts), N = by(next), E = by(recent);
  return cases.filter((c) => !caseIds || caseIds.includes(c.id)).map((c) => {
    const live = (R.get(c.id) ?? []).filter((e) => e.term_ends_at == null || Number(e.term_ends_at) > now);
    const planner = accountAccess.active || live.some((e) => e.status === 'active') ? 'active' : live.some((e) => e.status === 'pending') ? 'pending' : 'none';
    const k = C.get(c.id)?.[0] ?? {};
    const plan = planner === 'active';
    const n = (v) => Number(v ?? 0);
    const m = N.get(c.id)?.[0];
    return {
      client: parse(c.context_json).company_name ?? '', planning_organisation: parse(c.context_json).planning_organisation ?? '',
      id: c.id, name: c.name, objective: c.objective, phase: c.phase, revision: c.revision, updated_at: c.updated_at, archived: Boolean(c.archived_at), planner,
      overview: {
        actions: plan ? { total: n(k.actions), done: n(k.done), open: n(k.actions) - n(k.done), blocked: n(k.blocked), overdue: n(k.overdue) } : { total: 0, done: 0, open: 0, blocked: 0, overdue: 0 },
        next_milestone: plan && m ? { id: m.id, title: m.title, due_on: m.due_on } : null,
        overdue_milestones: plan ? n(k.overdue_milestones) : 0,
        open_questions: n(k.open_questions), requirement_unknowns: n(k.requirement_unknowns),
      },
      recent_changes: (E.get(c.id) ?? []).map(({ at, actor, summary }) => ({ at, actor, summary })),
    };
  });
}

// The whole case for its owner (or a granted agent): records the entitlement allows, history, releases and review flags.
export async function caseView(db, row, now, { events = 100, config = null } = {}) {
  const ent = await entitlementOf(db, row.id, now, config);
  const day = today(now);
  const items = (await db.prepare('SELECT * FROM planner_items WHERE case_id = ? AND deleted_at IS NULL ORDER BY kind, position, created_at').bind(row.id).all()).results.map(itemFromRow)
    .filter((i) => ent.active || FREE_KINDS.includes(i.kind));
  await decorateItems(db, items, row.context_json);
  const history = (await db.prepare('SELECT revision, at, actor, kind, summary, item_id FROM planner_events WHERE case_id = ? ORDER BY at DESC, revision DESC LIMIT ?').bind(row.id, events).all()).results;
  const releases = (await db.prepare("SELECT id, order_id, approved_revision, content_sha256, pdf_sha256, pdf_name, pdf_bytes, issued_at, delivered_at, source, json_type(content_json, '$.task_replay') = 'object' AS has_task_replay FROM planner_releases WHERE case_id = ? AND status = 'issued' ORDER BY issued_at DESC").bind(row.id).all()).results;
  const request = await db.prepare('SELECT id, status, revision, case_revision, approved_revision, approved_at, submitted_at, review_note, order_id FROM report_requests WHERE case_id = ? ORDER BY created_at DESC LIMIT 1').bind(row.id).first();
  const order = request?.order_id ? await db.prepare('SELECT id, status, paid_at, due_at, delivered_at FROM report_orders WHERE id = ?').bind(request.order_id).first() : null;
  return {
    case: { id: row.id, name: row.name, objective: row.objective, phase: row.phase, revision: row.revision, context: parse(row.context_json), context_updated_at: row.context_updated_at, created_at: row.created_at, updated_at: row.updated_at, archived: Boolean(row.archived_at) },
    ...(intakeEnabled(config)?{media:await mediaList(db,row.id)}:{}),
    today: day,
    planner: { status: ent.status, active: ent.active, source: ent.source, term: ent.source === 'internal' ? 'none' : ent.source === 'subscription' || ent.entitlements.some((e) => e.term_ends_at) ? 'fixed' : 'none' },
    items,
    ...(ent.active && config?.plannerVisionEnabled ? { operation_evidence: await (await import('./vision/service.js')).evidenceRecords(db, row.id) } : {}),
    ...(ent.active && config?.plannerProcurementEnabled ? { procurement: await (async () => { const p = await import('./procurement/service.js'); return p.procurementView(await p.readProcurement(db, row.id), items, day); })() } : {}),
    overview: overview(items, day),
    history,
    releases: (ent.active ? releases : releases.map((r) => ({ id: r.id, issued_at: r.issued_at, has_task_replay: r.has_task_replay }))).map((r) => ({ ...r, has_task_replay: Boolean(r.has_task_replay) })),
    diagnostic: request ? { request_id: request.id, status: request.status, revision: request.revision, case_revision: request.case_revision, approved_revision: request.approved_revision, approved_at: request.approved_at, submitted_at: request.submitted_at, review_note: request.review_note, order: order ? { id: order.id, status: order.status, paid_at: order.paid_at, due_at: order.due_at, delivered_at: order.delivered_at } : null } : null,
    review: await reviewFlags(db, row, items, releases, request),
  };
}

// Explicit review needs: what changed after the approved diagnostic scope, and after the professional release.
async function reviewFlags(db, row, items, releases, request) {
  const flags = [];
  // Owner changes to the inputs of the diagnosis made after a given case revision.
  const inputsChangedAfter = async (revision) => {
    const n = await db.prepare("SELECT COUNT(*) AS n FROM planner_events WHERE case_id = ? AND revision > ? AND actor = 'owner' AND (kind = 'context_changed' OR kind LIKE 'task_%' OR kind LIKE 'requirement_%')").bind(row.id, revision).first();
    return Number(n?.n ?? 0);
  };
  // Until the diagnostic is delivered: afterwards the release boundary below is the one that matters.
  if (request?.case_revision != null && ['submitted', 'approved', 'paid'].includes(request.status) && !releases.length && row.revision > request.case_revision) {
    const n = await inputsChangedAfter(request.case_revision);
    if (n) flags.push({ kind: 'scope_frozen', message: `${n} change${n === 1 ? '' : 's'} to the context, tasks or requirements after the diagnostic scope was submitted. They are not part of the requested diagnostic; ask us if they should be.` });
  }
  const latest = releases[0];
  if (latest) {
    const at = await db.prepare("SELECT MAX(revision) AS r FROM planner_events WHERE case_id = ? AND kind = 'release_delivered' AND item_id = ?").bind(row.id, latest.id).first();
    const n = await inputsChangedAfter(Number(at?.r ?? 0));
    if (n) flags.push({ kind: 'inputs_changed_after_release', message: `${n} change${n === 1 ? '' : 's'} to the context, tasks or requirements since the professional diagnosis was issued. The diagnosis does not cover them; editing the plan is not a new professional review.` });
    // Seeded records of this release that the owner's team changed or removed after delivery (removed ones included).
    const touched = await db.prepare("SELECT COUNT(DISTINCT e.item_id) AS n FROM planner_events e JOIN planner_items i ON i.id = e.item_id WHERE e.case_id = ? AND e.revision > ? AND e.actor = 'owner' AND i.release_id = ?")
      .bind(row.id, Number(at?.r ?? 0), latest.id).first();
    const edited = Number(touched?.n ?? 0);
    if (edited) flags.push({ kind: 'professional_records_edited', message: `${edited} record${edited === 1 ? '' : 's'} from the professional diagnosis changed or removed by your team. Your edits are shown as working changes, not as reviewed.` });
  }
  return flags;
}

// The case a credential may read: its owner's browser session, or an agent API key with an active planner:read grant
// on that case (and still the owner's key). A catalogue key without a grant gets the same 404 as a missing case.
export async function readableCase(db, account, caseId) {
  if(account.oauthScopes && (account.oauthCase !== caseId || !account.oauthScopes.includes('planner:read'))) throw new HttpError(404,'case_not_found');
  if (account.kind === 'session') return findCase(db, caseId, account.accountId);
  const grant = await db.prepare("SELECT 1 FROM planner_grants g JOIN planner_cases c ON c.id = g.case_id WHERE g.case_id = ? AND g.credential_id = ? AND g.account_id = ? AND c.account_id = ? AND g.revoked_at IS NULL AND g.scope = 'planner:read'")
    .bind(caseId, account.tokenHash, account.accountId, account.accountId).first();
  if (!grant) throw new HttpError(404, 'case_not_found');
  return findCase(db, caseId, account.accountId);
}
export async function grantedCaseIds(db, account) {
  const { results } = await db.prepare("SELECT case_id FROM planner_grants WHERE credential_id = ? AND account_id = ? AND revoked_at IS NULL AND scope = 'planner:read'").bind(account.tokenHash, account.accountId).all();
  return results.map((r) => r.case_id).filter(id=>!account.oauthScopes || (id===account.oauthCase && account.oauthScopes.includes('planner:read')));
}

// Whether the account holds an active Planner right on any of its cases (for creating API keys without a subscription;
// internal access is decided before this, in app.js).
export async function hasActivePlanner(db, accountId, now) {
  return Boolean(await db.prepare("SELECT 1 FROM planner_entitlements e JOIN planner_cases c ON c.id = e.case_id WHERE c.account_id = ? AND e.status = 'active' AND (e.term_ends_at IS NULL OR e.term_ends_at > ?) LIMIT 1").bind(accountId, now).first());
}
