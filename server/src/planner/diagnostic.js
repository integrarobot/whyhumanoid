import { diagnosticTransferOnly } from '../orders/services.js';
// The Robot integration diagnostic requested from a Planner case (2 Dec 2026). One shared intake: the request's answers
// are derived from the case (its context, tasks, requirements and answered analyst questions), never typed into a
// second form, and checked with the same intake validation as any request. The existing information-first flow is
// unchanged: submit, sufficiency review, approval of one revision, payment of that approved revision. The submitted
// revision is frozen in report_request_revisions; later case edits never change what was approved or paid for.

import { mediaList, intakeEnabled } from './intake/service.js';
import { HttpError } from '../http.js';
import { newId } from '../crypto.js';
import { INTAKE_VERSION, MAX_TASKS, validateIntakeAnswers } from '../orders/questionnaire.js';
import { getRequest, intakeReady, requestView, submissionPlan } from '../orders/requests.js';
import { CHARACTERISTICS, KINDS } from './model.js';
import { CONTEXT_FIELDS, DIAGNOSTIC_SERVICE, commit, conflict, findCase, itemFromRow, entitlementOf } from './service.js';
import { evidenceRecords } from './vision/service.js';

const OPEN = ['draft', 'submitted', 'needs_information', 'approved'];
const parse = (s) => { try { return s ? JSON.parse(s) : {}; } catch { return {}; } };
const label = (kind, id) => KINDS[kind].fields.find((f) => f.id === id)?.label ?? id;
const optionLabel = (kind, id, v) => KINDS[kind].fields.find((f) => f.id === id)?.options?.find(([k]) => k === v)?.[1] ?? v;
const PARAGRAPH = 4000;
// Untrusted display labels must not introduce another attachment line into the frozen manifest.
const mediaLabel = value => String(value).replace(/[\u0000-\u001f\u007f]/g, ' ').slice(0,60);

// One task record as the paragraph the intake expects (1 to 3 tasks).
function taskText(t) {
  const d = t.data;
  const lines = [d.title];
  for (const k of ['process', 'inputs', 'outputs', 'accepted_result', 'frequency', 'variability', 'constraints', 'notes']) if (d[k]) lines.push(`${label('task', k)}: ${d[k]}`);
  if (d.volume !== undefined) lines.push(`${label('task', 'volume')}: ${d.volume}${d.volume_unit ? ` ${d.volume_unit}` : ''}`);
  if (d.characteristics?.length) lines.push(`${label('task', 'characteristics')}: ${d.characteristics.map((c) => CHARACTERISTICS.find(([k]) => k === c)?.[1] ?? c).join('; ')}`);
  return lines.join('\n');
}
function requirementText(r) {
  const d = r.data;
  return [`- ${d.title} (${optionLabel('requirement', 'level', d.level)}${d.fit ? `, ${optionLabel('requirement', 'fit', d.fit).toLowerCase()}` : ''})`,
    ...['source', 'evidence', 'unknowns', 'validation_questions'].filter((k) => d[k]).map((k) => `  ${label('requirement', k)}: ${d[k]}`)].join('\n');
}

// The request answers of a case, with the problems the intake validation finds (final = as if submitted now).
export async function deriveAnswers(db, row, { acknowledgement = false, config = null } = {}) {
  const items = (await db.prepare("SELECT * FROM planner_items WHERE case_id = ? AND deleted_at IS NULL AND kind IN ('task', 'requirement', 'question') ORDER BY position, created_at").bind(row.id).all()).results.map(itemFromRow);
  const tasks = items.filter((i) => i.kind === 'task' && i.status !== 'out_of_scope');
  const inScope = tasks.filter((t) => t.status === 'in_scope');
  const chosen = (inScope.length ? inScope : tasks).slice(0, MAX_TASKS);
  const answers = { ...parse(row.context_json) };
  if(intakeEnabled(config)){
    const media=await mediaList(db,row.id);
    if(media.length) answers.uploaded_media_manifest=['Private attachments; uploading is not proof of performance.',...media.map(m=>`${m.id} | ${mediaLabel(m.filename)} | ${m.mime} | task ${m.task_ref} | SHA-256 ${m.sha256} | ${mediaLabel(m.source_note)}`)].join('\n');
  }
  answers.report_audience ??= 'mixed';
  if (chosen.length) answers.tasks = chosen.map(taskText);
  const reqs = items.filter((i) => i.kind === 'requirement' && i.status !== 'dropped');
  const qa = items.filter((i) => i.kind === 'question' && i.data.answer);
  const extra = [
    answers.additional,
    reqs.length ? `Requirements recorded in the Planner:\n${reqs.map(requirementText).join('\n')}` : '',
    qa.length ? `Answers to review questions:\n${qa.map((q) => `- Q: ${q.data.question}\n  A: ${q.data.answer}`).join('\n')}` : '',
  ].filter(Boolean).join('\n\n');
  if (extra) answers.additional = extra;
  if (acknowledgement) answers.acknowledgement = true;
  const problems = [];
  if (tasks.length > MAX_TASKS && !inScope.length) problems.push({ field: 'tasks', problem: 'choose_up_to_three_in_scope' });
  if (inScope.length > MAX_TASKS) problems.push({ field: 'tasks', problem: 'choose_up_to_three_in_scope' });
  if ((answers.additional ?? '').length > PARAGRAPH) problems.push({ field: 'additional', problem: 'requirements_and_answers_too_long' });
  const checked = validateIntakeAnswers(DIAGNOSTIC_SERVICE, answers, { final: true });
  for (const p of checked.problems ?? []) if (!(p.field === 'acknowledgement' && !acknowledgement) && !problems.some((x) => x.field === p.field)) problems.push(p);
  return { answers: checked.answers ?? answers, problems, tasks_used: chosen.map((t) => t.id), labels: Object.fromEntries(CONTEXT_FIELDS.map((f) => [f.id, f.label])) };
}

async function openRequest(db, accountId) {
  return db.prepare(`SELECT * FROM report_requests WHERE account_id = ? AND service = ? AND status IN (${OPEN.map(() => '?').join(',')})`).bind(accountId, DIAGNOSTIC_SERVICE, ...OPEN).first();
}

export async function diagnosticView(db, account, caseId, config = null, now = 0) {
  const row = await findCase(db, caseId, account.accountId);
  const request = await db.prepare('SELECT * FROM report_requests WHERE case_id = ? ORDER BY created_at DESC, rowid DESC LIMIT 1').bind(caseId).first();
  const derived = await deriveAnswers(db, row, { acknowledgement: true, config });
  const open = await openRequest(db, account.accountId);
  let operationEvidence = null, evidenceFrozen = false;
  if (config?.plannerVisionEnabled) {
    if (request && !['draft','needs_information'].includes(request.status)) {
      const frozen = await db.prepare('SELECT evidence_json FROM planner_vision_scopes WHERE request_id = ? AND request_revision = ? AND case_id = ?').bind(request.id, request.approved_revision ?? request.revision, caseId).first();
      if (frozen) { operationEvidence = JSON.parse(frozen.evidence_json); evidenceFrozen = true; }
    } else if ((await entitlementOf(db, caseId, now, config)).active) operationEvidence = await evidenceForScope(db, caseId, derived.tasks_used);
  }
  return {
    delivered_release: request&&!request.order_id?null:(await db.prepare("SELECT id FROM planner_releases WHERE case_id=? AND status='issued' AND (? IS NULL OR order_id=?) ORDER BY issued_at DESC LIMIT 1").bind(caseId,request?.order_id??null,request?.order_id??null).first())?.id??null,
    ...(diagnosticTransferOnly(config, DIAGNOSTIC_SERVICE) ? { payment_method:'bank_transfer', request_url:'/robot-deployment-report/' } : {}),
    case_revision: row.revision,
    request: request ? { ...requestView(request, { answers: true }), case_revision: request.case_revision } : null,
    other_open_request: open && open.case_id !== caseId ? { id: open.id, status: open.status, case_id: open.case_id ?? null } : null,
    derived: derived.answers, problems: derived.problems, tasks_used: derived.tasks_used,
    ...(operationEvidence ? { operation_evidence: operationEvidence, operation_evidence_frozen: evidenceFrozen } : {}),
  };
}

// Opens (or links) the one open diagnostic request of this account for this case. An unlinked draft started before the
// Planner is linked, and what it holds fills empty context fields and, when the case has no tasks, its tasks: nothing is
// lost and there is one editable intake from then on.
export async function startDiagnostic(db, { config, mailer }, account, caseId, now) {
  if (diagnosticTransferOnly(config, DIAGNOSTIC_SERVICE)) throw new HttpError(409, 'diagnostic_bank_transfer_only');
  const row = await findCase(db, caseId, account.accountId);
  if (row.archived_at) throw new HttpError(409, 'case_archived');
  if (!intakeReady({ config, mailer })) throw new HttpError(503, 'requests_unavailable');
  let open = await openRequest(db, account.accountId);
  if (open?.case_id && open.case_id !== caseId) throw Object.assign(new HttpError(409, 'diagnostic_open_for_other_case'), { body: { case_id: open.case_id } });
  if (open && !open.case_id) {
    if (!['draft', 'needs_information'].includes(open.status)) throw Object.assign(new HttpError(409, 'request_in_review'), { body: { request_id: open.id } });
    const draft = parse(open.draft_json);
    const context = parse(row.context_json);
    const ids = new Set(CONTEXT_FIELDS.flatMap((f) => (f.extra ? [f.id, f.extra.id] : [f.id])));
    const fill = Object.fromEntries(Object.entries(draft).filter(([k, v]) => ids.has(k) && context[k] === undefined && v !== undefined && v !== ''));
    const hasTasks = await db.prepare("SELECT 1 FROM planner_items WHERE case_id = ? AND kind = 'task' AND deleted_at IS NULL").bind(caseId).first();
    const tasks = !hasTasks && Array.isArray(draft.tasks) ? draft.tasks.filter((t) => String(t).trim()).slice(0, MAX_TASKS) : [];
    await commit(db, {
      caseId, accountId: account.accountId, expected: null, now,
      events: [{ kind: 'diagnostic_linked', summary: `Earlier diagnostic draft linked to this case${Object.keys(fill).length || tasks.length ? ': its answers fill the empty fields' : ''}` }],
      statements: ({ guard, args }) => [
        db.prepare(`UPDATE report_requests SET case_id = ?, updated_at = ? WHERE id = ? AND case_id IS NULL AND status IN ('draft', 'needs_information') AND ${guard}`).bind(caseId, now, open.id, ...args),
        db.prepare(`UPDATE planner_cases SET context_json = ?, context_updated_at = ? WHERE id = ? AND ${guard}`).bind(JSON.stringify({ ...context, ...fill }), now, caseId, ...args),
        ...tasks.map((t, i) => {
          const text = String(t).trim();
          const title = text.split('\n')[0].slice(0, 200);
          return db.prepare(`INSERT INTO planner_items (id, case_id, kind, data_json, status, position, origin, created_at, updated_at) SELECT ?, ?, 'task', ?, 'candidate', ?, 'owner', ?, ? WHERE ${guard}`)
            .bind(newId('itm'), caseId, JSON.stringify({ title, ...(text.length > title.length ? { process: text.slice(0, 4000) } : {}) }), i + 1, now, now, ...args);
        }),
      ],
    });
    open = await db.prepare('SELECT * FROM report_requests WHERE id = ?').bind(open.id).first();
  }
  if (!open) {
    await db.prepare("INSERT OR IGNORE INTO report_requests (id, account_id, service, status, form_version, created_at, updated_at, case_id) VALUES (?, ?, ?, 'draft', ?, ?, ?, ?)")
      .bind(newId('req'), account.accountId, DIAGNOSTIC_SERVICE, INTAKE_VERSION, now, now, caseId).run();
    open = await openRequest(db, account.accountId);
    if (open?.case_id !== caseId) throw Object.assign(new HttpError(409, 'diagnostic_open_for_other_case'), { body: { case_id: open?.case_id ?? null } });
  }
  return diagnosticView(db, account, caseId, config, now);
}

// Submits the answers derived from the case revision the owner reviewed, in ONE transaction with the case write guard:
// the request transition, its immutable revision, the two emails, the case revision it was derived from, the case phase
// and the history entry all require the guard, so a concurrent case edit leaves no partial write (409, retry cleanly).
// Notifications are sent only after the transaction won. The request then follows the existing review flow unchanged.
export async function submitDiagnostic(db, { config, notify }, account, caseId, body, now) {
  if (diagnosticTransferOnly(config, DIAGNOSTIC_SERVICE)) throw new HttpError(409, 'diagnostic_bank_transfer_only');
  const row = await findCase(db, caseId, account.accountId);
  if (!Number.isInteger(body?.revision)) throw new HttpError(400, 'revision_required');
  if (row.revision !== body.revision) throw conflict(row.revision);
  if (body.acknowledgement !== true) return { submitted: false, problems: [{ field: 'acknowledgement', problem: 'must_be_true' }] };
  const request = await db.prepare(`SELECT * FROM report_requests WHERE case_id = ? AND status IN (${OPEN.map(() => '?').join(',')})`).bind(caseId, ...OPEN).first();
  if (!request) throw new HttpError(409, 'diagnostic_not_started');
  if (!['draft', 'needs_information'].includes(request.status)) return { submitted: true, already: true, request: await getRequest(db, request.id, account.accountId), case_revision: request.case_revision };
  const derived = await deriveAnswers(db, row, { acknowledgement: true, config });
  if (derived.problems.length) return { submitted: false, problems: derived.problems };
  const evidence = config?.plannerVisionEnabled && (await entitlementOf(db, caseId, now, config)).active ? await evidenceForScope(db, caseId, derived.tasks_used) : null;
  let plan = null;
  const revision = row.revision + 1;
  await commit(db, {
    caseId, accountId: account.accountId, expected: row.revision, now,
    statements: ({ guard, args }) => {
      plan = submissionPlan({ db, config, account, row: request, answers: derived.answers, now, link: { guard, args, caseRevision: row.revision, caseId } });
      if (plan.problems) throw Object.assign(new HttpError(422, 'invalid_answers'), { body: { problems: plan.problems } });
      const submitted = "EXISTS (SELECT 1 FROM report_requests WHERE id = ? AND status = 'submitted' AND revision = ? AND case_revision = ?)";
      return [
        ...plan.statements,
        ...(evidence ? [db.prepare(`INSERT INTO planner_vision_scopes (request_id, request_revision, case_id, case_revision, evidence_json, created_at)
          SELECT ?, ?, ?, ?, ?, ? WHERE ${guard} AND ${submitted}`)
          .bind(request.id, plan.rev, caseId, row.revision, JSON.stringify(evidence), now, ...args, request.id, plan.rev, row.revision)] : []),
        db.prepare(`UPDATE planner_cases SET phase = 'diagnostic_requested' WHERE id = ? AND phase IN ('exploring', 'planning', 'paused', 'diagnostic_requested') AND ${guard} AND ${submitted}`).bind(caseId, ...args, request.id, plan.rev, row.revision),
        db.prepare(`INSERT INTO planner_events (id, case_id, revision, at, actor, kind, summary) SELECT ?, ?, ?, ?, 'owner', 'diagnostic_submitted', ? WHERE ${guard} AND ${submitted}`)
          .bind(newId('evt'), caseId, revision, now, `Diagnostic information submitted for review (request revision ${plan.rev}, case revision ${row.revision})`, ...args, request.id, plan.rev, row.revision),
      ];
    },
  });
  const after = await db.prepare('SELECT status, revision, case_revision FROM report_requests WHERE id = ?').bind(request.id).first();
  if (after.status !== 'submitted' || after.revision !== plan.rev || after.case_revision !== row.revision) throw new HttpError(409, 'request_changed_retry');
  await notify?.();
  return { submitted: true, already: false, request: await getRequest(db, request.id, account.accountId), case_revision: row.revision, revision };
}

async function evidenceForScope(db, caseId, taskIds) {
  const all = await evidenceRecords(db, caseId);
  const sources = new Set(all.filter(r => r.kind === 'media' && taskIds.includes(r.data.task_ref)).map(r => r.id));
  return all.filter(r => sources.has(r.id) || sources.has(r.data.media_ref) || sources.has(r.data.inputs?.media_ref));
}

// The analyst's review of a case-linked request, recorded on the case: a request for more information becomes an open
// question in the case (answered there, then resubmitted); an approval is a dated history entry.
export async function recordReview(db, request, { action, note, now }) {
  if (!request.case_id) return;
  const summary = action === 'approve' ? `Diagnostic information approved (request revision ${request.revision}); payment link sent` : action === 'reject' ? 'Diagnostic request declined' : 'More information requested by the analyst';
  await commit(db, {
    caseId: request.case_id, expected: null, now, allowArchived: true,
    events: [{ actor: 'operator', kind: `diagnostic_${action}`, summary }],
    statements: ({ guard, args }) => (action === 'needs_information' && note ? [
      db.prepare(`INSERT INTO planner_items (id, case_id, kind, data_json, status, position, origin, created_at, updated_at)
          SELECT ?, ?, 'question', ?, 'open', COALESCE((SELECT MAX(position) FROM planner_items WHERE case_id = ?), 0) + 1, 'operator', ?, ? WHERE ${guard}`)
        .bind(newId('itm'), request.case_id, JSON.stringify({ question: String(note).slice(0, 4000), asked_by: 'Why Humanoid? analyst' }), request.case_id, now, now, ...args),
    ] : []),
  });
}

// At confirmed payment (inside the payment transaction of server/src/orders/orders.js): the pending Planner right of
// the case, once per order. The phase change and its history entry happen only in the transaction that inserts that
// right (a fresh id that exists afterwards only if this insert won), and only from a pre-diagnostic phase: a replayed or
// reconciled payment never moves a paused, planning or delivered case back into diagnosis. A missing right is repaired
// by a later event; the order's deadline is never touched here.
export function paidStatements(db, orderId, now) {
  const id = newId('pe');
  const inserted = 'EXISTS (SELECT 1 FROM planner_entitlements WHERE id = ?)';
  const caseOf = '(SELECT r.case_id FROM report_orders o JOIN report_requests r ON r.id = o.request_id WHERE o.id = ?)';
  return [
    db.prepare(`INSERT OR IGNORE INTO planner_entitlements (id, case_id, account_id, order_id, source, status, created_at)
        SELECT ?, r.case_id, o.account_id, o.id, 'diagnostic_order', 'pending', ? FROM report_orders o JOIN report_requests r ON r.id = o.request_id
        WHERE o.id = ? AND o.paid_at IS NOT NULL AND r.case_id IS NOT NULL`).bind(id, now, orderId),
    db.prepare(`UPDATE planner_cases SET phase = 'diagnostic_in_progress', revision = revision + 1, write_token = NULL, updated_at = ? WHERE id = ${caseOf} AND phase IN ('exploring', 'diagnostic_requested') AND ${inserted}`).bind(now, orderId, id),
    db.prepare(`INSERT OR IGNORE INTO planner_events (id, case_id, revision, at, actor, kind, summary)
        SELECT ?, c.id, c.revision, ?, 'system', 'diagnostic_paid', 'Payment confirmed for the approved diagnostic scope; the Planner opens with the delivered diagnostic' FROM planner_cases c WHERE c.id = ${caseOf} AND ${inserted}`)
      .bind(`evt_paid_${orderId}`, now, orderId, id),
  ];
}
