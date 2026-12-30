// Professional releases of the Robot integration diagnostic (2 Dec 2026). An authenticated analyst (operator session
// with a passkey assertion) authors the diagnosis on the buyer's case as structured records plus narrative, attaches the
// professional PDF and delivers both together: one transaction issues the release (immutable from then on), seeds the
// case with its records (origin "professional"), activates the Planner right and records the order as delivered. A
// release without its PDF, an incomplete release, or one whose approved scope does not match the paid order is refused
// and the order stays open for a retry. Retries never duplicate records, rights or emails.

import { HttpError } from '../http.js';
import { newId, sha256Hex, toHex } from '../crypto.js';
import { SUPPORT_EMAIL } from '../support.js';
import { KINDS, LIMITS, validDate, validStatus, validateItem } from './model.js';
import { CONTEXT_FIELDS, DIAGNOSTIC_SERVICE, commit, economicsCheck, entitlementOf, itemFromRow, validateContext } from './service.js';
import { renderAgenteReport, agenteReportName } from './agente-report.js';
import { bindingProblems, validateAbsence, validateScene } from '../../../simulators/assets/task-replay/model.mjs';

// Review R1 (24 Dec 2026): every release created from this date carries a conceptual scene or a justified absence. Issued
// releases and drafts created earlier keep the rules they were authored under.
export const TASK_REPLAY_REQUIRED_FROM = 1798070400; // 2026-12-24T00:00:00Z, seconds
export const requiresReplay = (r) => r.status !== 'issued' && Number(r.created_at) >= TASK_REPLAY_REQUIRED_FROM;

export const PDF_MAX_BYTES = 10 * 1024 * 1024;
export const PDF_CHUNK = 512 * 1024;
const MAX_LIST = 30;
const RECOMMENDATIONS = [['pilot', 'Run a first pilot'], ['prepare', 'Prepare before a pilot'], ['investigate', 'Investigate further first'], ['other_approach', 'Use another approach'], ['postpone', 'Postpone']];
const CONFIDENCE = [['high', 'High'], ['medium', 'Medium'], ['low', 'Low']];
const PRIORITY = [['high', 'High'], ['medium', 'Medium'], ['low', 'Low'], ['not_now', 'Not now']];
const parse = (s, fb = {}) => { try { return s ? JSON.parse(s) : fb; } catch { return fb; } };

// The structured release: each list entry reuses the validation of the matching Planner record kind.
export const RELEASE_SECTIONS = Object.freeze([
  { id: 'report_sections', label: 'Detailed assessment', kind: 'list', entry: [{id:'heading',label:'Heading',kind:'text',required:true},{id:'body',label:'Analysis and source citations',kind:'paragraph',required:true}] },
  { id: 'sources', label: 'Sources', kind: 'list', entry: [{id:'id',label:'Source ID',kind:'text',required:true},{id:'title',label:'Source',kind:'text',required:true},{id:'url',label:'URL',kind:'url',required:true},{id:'checked_at',label:'Checked date',kind:'text',required:true}] },
  { id: 'claims', label: 'Evidence ledger', kind: 'list', entry: [{id:'statement',label:'Supported claim',kind:'paragraph',required:true},{id:'source_id',label:'Source ID',kind:'text',required:true},{id:'quote',label:'Source excerpt',kind:'paragraph',required:true},{id:'evidence_type',label:'Evidence type',kind:'select',options:[['vendor_claim','Vendor claim'],['research','Research'],['observed','Observed evidence']],required:true}] },
  { id: 'summary', label: 'Summary', kind: 'paragraph', required: true },
  { id: 'business_summary', label: 'Plain-language executive summary (decision, investment and impact)', kind: 'paragraph' },
  { id: 'technical_summary', label: 'Technical summary (conditions, dependencies and validation)', kind: 'paragraph' },
  { id: 'visual_findings', label: 'Reviewed visual evidence (photo or video, timestamp, observation and limit)', kind: 'paragraph' },
  { id: 'recommendation', label: 'Recommendation', kind: 'select', options: RECOMMENDATIONS, required: true },
  { id: 'recommendation_rationale', label: 'Rationale', kind: 'paragraph', required: true },
  { id: 'priorities', label: 'Task priorities', kind: 'list', required: true, entry: [{ id: 'task', label: 'Task', kind: 'text', required: true }, { id: 'priority', label: 'Priority', kind: 'select', options: PRIORITY, required: true }, { id: 'rationale', label: 'Rationale', kind: 'paragraph', required: true }] },
  { id: 'alternatives', label: 'Evidence-backed alternatives', kind: 'list', required: true, record: 'option' },
  { id: 'providers', label: 'Provider options', kind: 'list', entry: [{ id: 'name', label: 'Provider', kind: 'text', required: true }, { id: 'role', label: 'Role (integrator, OEM, specialist)', kind: 'text' }, { id: 'confidence', label: 'Confidence', kind: 'select', options: CONFIDENCE, required: true }, { id: 'rationale', label: 'Why, and the eligibility checks', kind: 'paragraph', required: true }, { id: 'coverage', label: 'Stated service coverage', kind: 'text' }, { id: 'source_urls', label: 'Sources', kind: 'urls' }] },
  { id: 'provider_scope_note', label: 'Scope agreement when fewer than three provider options are defensible', kind: 'paragraph' },
  { id: 'economics', label: 'Economics', kind: 'group', entry: [{ id: 'currency', label: 'Currency', kind: 'text' }, { id: 'period', label: 'Period', kind: 'text' }, { id: 'notes', label: 'Assumptions, unknowns and limits', kind: 'paragraph' }, { id: 'scenario', label: 'Scenario inputs (economics calculator file)', kind: 'economics' }] },
  { id: 'preparation', label: 'Required preparation', kind: 'list', entry: [{ id: 'title', label: 'Preparation', kind: 'text', required: true }, { id: 'details', label: 'Details', kind: 'paragraph' }] },
  { id: 'requirements', label: 'Requirements found', kind: 'list', record: 'requirement' },
  { id: 'pilot', label: 'First pilot proposal', kind: 'group', record: 'pilot' },
  { id: 'actions', label: 'Actions', kind: 'list', required: true, record: 'action', dated: true },
  { id: 'milestones', label: 'Milestones', kind: 'list', record: 'milestone', dated: true },
  // Conceptual task replay (24 Dec 2026): one scene (simulators/assets/task-replay/model.mjs) bound to one task priority and
  // one alternative of this release. Frozen with the release when it is issued; the PDF links to its private view.
  { id: 'task_replay', label: 'Conceptual task simulation (scene JSON)', kind: 'replay' },
  { id: 'task_replay_absence', label: 'No simulation: reason and measurements pending', kind: 'replay_absence' },
]);

function cleanScalar(f, v) {
  if (v === undefined || v === null || v === '') return {};
  if (f.kind === 'paragraph' || f.kind === 'text') {
    if (typeof v !== 'string') return { problem: 'not_text' };
    const s = v.trim();
    return s.length > LIMITS[f.kind] ? { problem: 'too_long' } : s ? { value: s } : {};
  }
  if (f.kind === 'select') return f.options.some(([k]) => k === v) ? { value: v } : { problem: 'not_an_option' };
  if(f.kind==='url'){const r=validateItem('option',{title:'x',purchase_url:v});return r.error?{problem:'not_a_web_address'}:{value:r.data.purchase_url};}
  if (f.kind === 'urls') {
    const r = validateItem('option', { title: 'x', source_urls: v });
    return r.error ? { problem: 'not_a_web_address' } : { value: r.data.source_urls };
  }
  if (f.kind === 'economics') { const r = economicsCheck(v); return r.problem ? { problem: r.problem } : { value: v }; }
  if (f.kind === 'replay_absence') { const r = validateAbsence(v); return r.problems ? { problems: r.problems } : { value: r.absence }; }
  if (f.kind === 'replay') { const r = validateScene(v); return r.problems ? { problems: r.problems.map((p) => ({ field: `${f.id}.${p.field}`, problem: p.problem === 'required' ? 'required_in_scene' : p.problem })) } : { value: r.scene }; }
  return { problem: 'unknown_kind' };
}
function cleanEntry(fields, raw, at, problems) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) { problems.push({ field: at, problem: 'invalid' }); return null; }
  const out = {};
  for (const k of Object.keys(raw)) if (!fields.some((f) => f.id === k)) problems.push({ field: `${at}.${k}`, problem: 'unknown_field' });
  for (const f of fields) {
    const r = cleanScalar(f, raw[f.id]);
    if (r.problem) problems.push({ field: `${at}.${f.id}`, problem: r.problem });
    else if (r.value !== undefined) out[f.id] = r.value;
  }
  return out;
}
function cleanRecord(section, raw, at, problems) {
  const { due_on: due, initial_status: initialStatus, depends_on_key: dependency, ...data } = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  if (section.record === 'pilot') delete data.progress;
  const r = validateItem(section.record, data, { economics: economicsCheck });
  for (const p of r.problems ?? []) problems.push({ field: `${at}.${p.field}`, problem: p.problem });
  if (KINDS[section.record].fields.some((f) => f.kind === 'ref')) for (const f of KINDS[section.record].fields.filter((x) => x.kind === 'ref')) if (r.data?.[f.id]) problems.push({ field: `${at}.${f.id}`, problem: 'not_in_a_release' });
  const out = r.data ?? {};
  if (section.dated && due !== undefined && due !== null && due !== '') {
    if (!validDate(due)) problems.push({ field: `${at}.due_on`, problem: 'not_a_date' }); else out.due_on = due;
  }
  if(initialStatus!==undefined&&initialStatus!==null) {
    if(!section.dated||!validStatus(section.record,initialStatus))problems.push({field:`${at}.initial_status`,problem:'not_an_option'});
    else out.initial_status=initialStatus;
    if(section.record==='action'&&initialStatus==='blocked'&&!out.blocked_reason)problems.push({field:`${at}.blocked_reason`,problem:'required_when_blocked'});
  }
  if(dependency!==undefined&&dependency!==null) {
    if(section.record!=='action'||typeof dependency!=='string'||!/^(prep|act):\d+$/.test(dependency))problems.push({field:`${at}.depends_on_key`,problem:'invalid_dependency'});
    else out.depends_on_key=dependency;
  }
  return out;
}

// Cleans a release draft to its sections. final = every check needed before delivery.
export function validateRelease(raw, { final = false, audience, requireReplay = false } = {}) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { error: 'invalid_release', problems: [{ field: 'content', problem: 'invalid' }] };
  const problems = [];
  for (const k of Object.keys(raw)) if (!RELEASE_SECTIONS.some((s) => s.id === k)) problems.push({ field: k, problem: 'unknown_field' });
  const content = {};
  for (const s of RELEASE_SECTIONS) {
    const v = raw[s.id];
    if (s.kind === 'list') {
      if (v === undefined || v === null) continue;
      if (!Array.isArray(v) || v.length > MAX_LIST) { problems.push({ field: s.id, problem: 'list_of_up_to_30' }); continue; }
      const list = v.map((e, i) => (s.record ? cleanRecord(s, e, `${s.id}[${i}]`, problems) : cleanEntry(s.entry, e, `${s.id}[${i}]`, problems)));
      if (list.length) content[s.id] = list;
    } else if (s.kind === 'group') {
      if (v === undefined || v === null) continue;
      const g = s.record ? cleanRecord(s, v, s.id, problems) : cleanEntry(s.entry, v, s.id, problems);
      if (g && Object.keys(g).length) content[s.id] = g;
    } else {
      const r = cleanScalar(s, v);
      if (r.problem) problems.push({ field: s.id, problem: r.problem });
      else if (r.problems) problems.push(...r.problems);
      else if (r.value !== undefined) content[s.id] = r.value;
    }
  }
  if (final && content.task_replay) problems.push(...bindingProblems(content.task_replay, content));
  // Review R2: an empty string, an empty object or an invalid value is never an absence or a scene; only validated
  // sections count toward the requirement.
  const given = (v) => v != null && v !== '' && !(typeof v === 'string' && !v.trim());
  if (given(raw.task_replay) && given(raw.task_replay_absence)) problems.push({ field: 'task_replay_absence', problem: 'scene_and_absence_both_present' });
  if (final && requireReplay && !content.task_replay && !content.task_replay_absence) problems.push({ field: 'task_replay', problem: 'required_scene_or_justified_absence' });
  if (final) {
    if (audience === 'executive' && !content.business_summary) problems.push({ field: 'business_summary', problem: 'required_for_selected_audience' });
    if (audience === 'technical' && !content.technical_summary) problems.push({ field: 'technical_summary', problem: 'required_for_selected_audience' });
    for (const s of RELEASE_SECTIONS) if (s.required && (content[s.id] === undefined || (Array.isArray(content[s.id]) && !content[s.id].length))) problems.push({ field: s.id, problem: 'required' });
    for (const [i, e] of (content.priorities ?? []).entries()) for (const f of RELEASE_SECTIONS.find((x) => x.id === 'priorities').entry) if (f.required && !e[f.id]) problems.push({ field: `priorities[${i}].${f.id}`, problem: 'required' });
    for (const [i, e] of (content.providers ?? []).entries()) for (const f of RELEASE_SECTIONS.find((x) => x.id === 'providers').entry) if (f.required && !e[f.id]) problems.push({ field: `providers[${i}].${f.id}`, problem: 'required' });
    for (const [i, e] of (content.preparation ?? []).entries()) if (!e.title) problems.push({ field: `preparation[${i}].title`, problem: 'required' });
    for(const section of RELEASE_SECTIONS.filter(s=>s.kind==='list'&&s.entry))for(const [i,entry]of(content[section.id]??[]).entries())for(const field of section.entry)if(field.required&&!entry[field.id])problems.push({field:`${section.id}[${i}].${field.id}`,problem:'required'});
    // Fewer documented providers is acceptable when the evidence and coverage limits are stated explicitly.
    if ((content.providers?.length ?? 0) < 3 && !content.provider_scope_note) problems.push({ field: 'provider_scope_note', problem: 'required_with_fewer_than_three_providers' });
    if (content.recommendation === 'pilot') for (const k of ['scope', 'acceptance', 'stop_criteria']) if (!content.pilot?.[k]) problems.push({ field: `pilot.${k}`, problem: 'required_for_a_pilot_recommendation' });
  }
  const actionKeys=new Set([...(content.preparation??[]).map((_,i)=>`prep:${i}`),...(content.actions??[]).map((_,i)=>`act:${i}`)]);
  for(const [i,a] of (content.actions??[]).entries())if(a.depends_on_key){
    const visited=new Set([`act:${i}`]);let key=a.depends_on_key;
    while(key){if(!actionKeys.has(key)||visited.has(key)){problems.push({field:`actions[${i}].depends_on_key`,problem:'invalid_or_cyclic_dependency'});break;}visited.add(key);key=key.startsWith('act:')?content.actions[Number(key.split(':')[1])]?.depends_on_key:null;}
  }
  const seen = new Set();
  const unique = problems.filter((p) => { const k = `${p.field}|${p.problem}`; if (seen.has(k)) return false; seen.add(k); return true; });
  return unique.length ? { error: 'invalid_release', problems: unique, content } : { content };
}

const bytesSha256 = async (bytes) => toHex(await crypto.subtle.digest('SHA-256', bytes));
const asBytes = (x) => (x instanceof Uint8Array ? x : new Uint8Array(x));
export async function releasePdf(db, releaseId) {
  const { results } = await db.prepare('SELECT data FROM planner_release_files WHERE release_id = ? ORDER BY seq').bind(releaseId).all();
  if (!results.length) return null;
  const parts = results.map((r) => asBytes(r.data));
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
}
export const pdfResponse = (bytes, name) => new Response(bytes, { status: 200, headers: {
  'content-type': 'application/pdf', 'content-disposition': `attachment; filename="${String(name || 'diagnostic.pdf').replace(/[^A-Za-z0-9._ -]/g, '_')}"`,
  'cache-control': 'private, no-store', vary: 'Authorization, Cookie', 'x-content-type-options': 'nosniff',
} });

// The order, its request and the case linked to it (through the request, else through the order's Planner right).
async function orderContext(db, orderId) {
  const order = await db.prepare('SELECT * FROM report_orders WHERE id = ?').bind(orderId).first();
  if (!order) throw new HttpError(404, 'order_not_found');
  if (order.service !== DIAGNOSTIC_SERVICE) throw new HttpError(409, 'not_a_diagnostic_order');
  const request = order.request_id ? await db.prepare('SELECT * FROM report_requests WHERE id = ?').bind(order.request_id).first() : null;
  const right = await db.prepare('SELECT * FROM planner_entitlements WHERE order_id = ?').bind(orderId).first();
  const caseId = request?.case_id ?? right?.case_id ?? null;
  return { order, request, right, caseId };
}

export function releaseView(r, { content = true } = {}) {
  return {
    id: r.id, case_id: r.case_id, order_id: r.order_id, request_id: r.request_id, approved_revision: r.approved_revision, status: r.status, source: r.source,
    draft_revision: r.draft_revision, content_sha256: r.content_sha256, pdf: r.pdf_sha256 ? { sha256: r.pdf_sha256, name: r.pdf_name, bytes: r.pdf_bytes } : null,
    authored_by: r.authored_by, created_at: r.created_at, updated_at: r.updated_at, issued_at: r.issued_at, delivered_at: r.delivered_at, delivery_note: r.delivery_note,
    ...(content ? { content: parse(r.content_json), scope: parse(r.scope_json) } : {}),
  };
}

export async function operatorOrderPlanner(db, orderId, now, caseViewFn) {
  const { order, request, right, caseId } = await orderContext(db, orderId);
  const release = await db.prepare('SELECT * FROM planner_releases WHERE order_id = ?').bind(orderId).first();
  const row = caseId ? await db.prepare('SELECT * FROM planner_cases WHERE id = ?').bind(caseId).first() : null;
  let check = null;
  if (release) {
    const v = validateRelease(parse(release.content_json), { final: true, audience: parse(release.scope_json).answers?.report_audience, requireReplay: requiresReplay(release) });
    const generated = release.pdf_name?.startsWith('agente-release-');
    const currentPdf = release.status === 'issued' || (generated
      ? release.pdf_name === await agenteReportName(release.scope_json, release.content_json)
      : !parse(release.scope_json).answers?.report_audience);
    check = { complete: !v.error, problems: v.problems ?? [], content_sha256: await sha256Hex(release.content_json), pdf: Boolean(release.pdf_sha256 && currentPdf) };
  }
  return {
    order: { id: order.id, status: order.status, paid_at: order.paid_at, due_at: order.due_at, delivered_at: order.delivered_at, request_id: order.request_id, approved_revision: request?.approved_revision ?? null },
    right: right ? { status: right.status, source: right.source, case_id: right.case_id } : null,
    case: row ? await caseViewFn(row) : null,
    release: release ? releaseView(release) : null,
    check,
    sections: RELEASE_SECTIONS,
  };
}

// A case for a paid diagnostic order that has none: its owner's account, the order's submitted answers as context and
// tasks (actual material, nothing invented). A delivered order before the Planner existed gets its right as a
// reviewed migration: no second payment, no change to the order, its deadline or its contract.
export async function createCaseForOrder(db, orderId, operator, now) {
  const { order, request, caseId } = await orderContext(db, orderId);
  if (caseId) throw Object.assign(new HttpError(409, 'case_exists'), { body: { case_id: caseId } });
  if (!order.paid_at || !['awaiting_report', 'in_progress', 'delivered'].includes(order.status)) throw new HttpError(409, 'order_not_paid');
  const answers = parse(request ? (await db.prepare('SELECT answers_json FROM report_request_revisions WHERE request_id = ? AND revision = ?').bind(request.id, request.approved_revision).first())?.answers_json : order.submitted_json);
  const ids = new Set(CONTEXT_FIELDS.flatMap((f) => (f.extra ? [f.id, f.extra.id] : [f.id])));
  const context = validateContext(Object.fromEntries(Object.entries(answers).filter(([k]) => ids.has(k))));
  const ctx = context.context ?? {};
  const id = newId('case');
  const source = order.status === 'delivered' ? 'migration' : 'diagnostic_order';
  const tasks = Array.isArray(answers.tasks) ? answers.tasks.map((t) => String(t).trim()).filter(Boolean).slice(0, 3) : [];
  const name = `${String(answers.company_name || 'Company').slice(0, 120)}: robot integration plan`;
  // One transaction under an order guard: the case is inserted only while the order has no Planner right and its
  // request no case; the right, the request link, the tasks and the event exist only with this transaction's case. A
  // concurrent attempt that loses inserts nothing and gets the winner's case.
  const free = `NOT EXISTS (SELECT 1 FROM planner_entitlements WHERE order_id = ?)${request ? ' AND NOT EXISTS (SELECT 1 FROM report_requests WHERE id = ? AND case_id IS NOT NULL)' : ''}`;
  const freeArgs = [order.id, ...(request ? [request.id] : [])];
  const ours = 'EXISTS (SELECT 1 FROM planner_entitlements WHERE order_id = ? AND case_id = ?)';
  await db.batch([
    db.prepare(`INSERT INTO planner_cases (id, account_id, name, objective, phase, revision, context_json, created_at, updated_at) SELECT ?, ?, ?, ?, ?, 1, ?, ?, ? WHERE ${free}`)
      .bind(id, order.account_id, name, String(answers.decision ?? '').slice(0, 4000), source === 'migration' ? 'planning' : 'diagnostic_in_progress', JSON.stringify(ctx), now, now, ...freeArgs),
    db.prepare(`INSERT OR IGNORE INTO planner_entitlements (id, case_id, account_id, order_id, source, status, created_at) SELECT ?, ?, ?, ?, ?, 'pending', ? WHERE EXISTS (SELECT 1 FROM planner_cases WHERE id = ?)`)
      .bind(newId('pe'), id, order.account_id, order.id, source, now, id),
    ...tasks.map((t, i) => {
      const title = t.split('\n')[0].slice(0, 200);
      return db.prepare(`INSERT INTO planner_items (id, case_id, kind, data_json, status, position, origin, created_at, updated_at) SELECT ?, ?, 'task', ?, 'in_scope', ?, 'owner', ?, ? WHERE ${ours}`)
        .bind(newId('itm'), id, JSON.stringify({ title, ...(t.length > title.length ? { process: t.slice(0, 4000) } : {}) }), i + 1, now, now, order.id, id);
    }),
    db.prepare(`INSERT INTO planner_events (id, case_id, revision, at, actor, kind, summary) SELECT ?, ?, 1, ?, '${operator.system?'system':'operator'}', 'case_created', ? WHERE ${ours}`)
      .bind(newId('evt'), id, now, `Case created from the information submitted for diagnostic order ${order.id}`, order.id, id),
    ...(request ? [db.prepare(`UPDATE report_requests SET case_id = ? WHERE id = ? AND case_id IS NULL AND ${ours}`).bind(id, request.id, order.id, id)] : []),
  ]);
  const won = await db.prepare('SELECT case_id FROM planner_entitlements WHERE order_id = ?').bind(order.id).first();
  if (won?.case_id !== id) {
    const existing = won?.case_id ?? (request ? (await db.prepare('SELECT case_id FROM report_requests WHERE id = ?').bind(request.id).first())?.case_id : null);
    throw Object.assign(new HttpError(409, 'case_exists'), { body: { case_id: existing ?? null } });
  }
  return { case_id: id, source };
}

export async function createRelease(db, orderId, operator, now) {
  const { order, request, right, caseId } = await orderContext(db, orderId);
  const existing = await db.prepare('SELECT * FROM planner_releases WHERE order_id = ?').bind(orderId).first();
  if (existing) return releaseView(existing);
  if (!caseId) throw new HttpError(409, 'case_required');
  if (!right) throw new HttpError(409, 'planner_right_missing');
  if (!order.paid_at) throw new HttpError(409, 'order_not_paid');
  const scope = request
    ? { request_id: request.id, approved_revision: request.approved_revision, case_revision: request.case_revision ?? null, answers: parse((await db.prepare('SELECT answers_json FROM report_request_revisions WHERE request_id = ? AND revision = ?').bind(request.id, request.approved_revision).first())?.answers_json) }
    : { request_id: null, approved_revision: null, answers: parse(order.submitted_json) };
  if (request && await db.prepare("SELECT name FROM sqlite_master WHERE name = 'planner_vision_scopes'").first()) {
    const frozen = await db.prepare('SELECT case_revision, evidence_json FROM planner_vision_scopes WHERE request_id = ? AND request_revision = ? AND case_id = ?').bind(request.id, request.approved_revision, caseId).first();
    if (frozen) scope.operation_evidence = { case_revision: frozen.case_revision, records: JSON.parse(frozen.evidence_json), note: 'Evidence as submitted and approved for this diagnostic. Later working-plan edits do not revise it. AI interpretations and team reviews are attributed, not independently verified measurements.' };
  }
  const id = newId('rel');
  await db.prepare(`INSERT OR IGNORE INTO planner_releases (id, case_id, request_id, order_id, approved_revision, scope_json, content_json, status, source, authored_by, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, '{}', 'draft', ?, ?, ?, ?)`).bind(id, caseId, request?.id ?? null, orderId, request?.approved_revision ?? null, JSON.stringify(scope), right.source, operator.operator, now, now).run();
  return releaseView(await db.prepare('SELECT * FROM planner_releases WHERE order_id = ?').bind(orderId).first());
}

async function draftRelease(db, releaseId) {
  const r = await db.prepare('SELECT * FROM planner_releases WHERE id = ?').bind(releaseId).first();
  if (!r) throw new HttpError(404, 'release_not_found');
  if (r.status !== 'draft') throw new HttpError(409, 'release_issued');
  return r;
}
const expectDraft = (r, body) => {
  if (!Number.isInteger(body?.draft_revision)) throw new HttpError(400, 'draft_revision_required');
  if (body.draft_revision !== r.draft_revision) throw Object.assign(new HttpError(409, 'release_draft_changed'), { body: { draft_revision: r.draft_revision } });
};

export async function saveRelease(db, releaseId, body, now) {
  const r = await draftRelease(db, releaseId);
  expectDraft(r, body);
  const v = validateRelease(body.content ?? {});
  // A draft may be incomplete; it may not hold invalid values.
  const invalid = (v.problems ?? []).filter((p) => p.problem !== 'required');
  if (invalid.length) return { saved: false, problems: invalid };
  const json = JSON.stringify(v.content);
  if (json.length > 400_000) throw new HttpError(413, 'release_too_large');
  const audience = parse(r.scope_json).answers?.report_audience;
  const check = validateRelease(v.content, { final: true, audience, requireReplay: requiresReplay(r) });
  if (json === r.content_json) {
    const pdf = r.pdf_name?.startsWith('agente-release-') ? r.pdf_name === await agenteReportName(r.scope_json, json) : !audience;
    return { saved: true, draft_revision: r.draft_revision, content_sha256: await sha256Hex(json), complete: !check.error, problems: check.problems ?? [], pdf_current: Boolean(r.pdf_sha256 && pdf) };
  }
  const done = await db.prepare("UPDATE planner_releases SET content_json = ?, draft_revision = draft_revision + 1, updated_at = ? WHERE id = ? AND status = 'draft' AND draft_revision = ?").bind(json, now, releaseId, r.draft_revision).run();
  if (!done.meta.changes) throw Object.assign(new HttpError(409, 'release_draft_changed'), { body: { draft_revision: (await db.prepare('SELECT draft_revision FROM planner_releases WHERE id = ?').bind(releaseId).first())?.draft_revision } });
  return { saved: true, draft_revision: r.draft_revision + 1, content_sha256: await sha256Hex(json), complete: !check.error, problems: check.problems ?? [], pdf_current: Boolean(r.pdf_sha256 && !audience && !r.pdf_name?.startsWith('agente-release-')) };
}

// The professional PDF, uploaded as base64 JSON (the app's state-changing requests are JSON) and stored in chunks.
export async function uploadPdf(db, releaseId, body, now) {
  const r = await draftRelease(db, releaseId);
  expectDraft(r, body);
  if (parse(r.scope_json).answers?.report_audience) throw new HttpError(409, 'generate_agente_pdf_from_release');
  const name = String(body.name ?? '').trim();
  if (!name || name.length > 120 || !/\.pdf$/i.test(name)) throw new HttpError(400, 'pdf_name_required');
  if (name.startsWith('agente-release-')) throw new HttpError(400, 'generated_pdf_name_reserved');
  let bytes;
  try { bytes = Uint8Array.from(atob(String(body.data_base64 ?? '')), (c) => c.charCodeAt(0)); } catch { throw new HttpError(400, 'invalid_pdf'); }
  if (!bytes.length || bytes.length > PDF_MAX_BYTES) throw new HttpError(413, 'pdf_too_large');
  if (String.fromCharCode(...bytes.slice(0, 5)) !== '%PDF-') throw new HttpError(400, 'not_a_pdf');
  return storePdf(db, r, bytes, name, now);
}

export async function generateReleasePdf(db, releaseId, body, now) {
  const r = await draftRelease(db, releaseId);
  expectDraft(r, body);
  const content = parse(r.content_json);
  const scope = parse(r.scope_json);
  const check = validateRelease(content, { final: true, audience: scope.answers?.report_audience, requireReplay: requiresReplay(r) });
  if (check.error) return { saved: false, problems: check.problems };
  const name = await agenteReportName(r.scope_json, r.content_json);
  const bytes = await renderAgenteReport({ scope, content, releaseId, caseId: r.case_id, date: new Date(r.created_at * 1000).toISOString().slice(0, 10) });
  if (bytes.length > PDF_MAX_BYTES) throw new HttpError(413, 'pdf_too_large');
  return storePdf(db, r, bytes, name, now);
}

async function storePdf(db, r, bytes, name, now) {
  const releaseId = r.id;
  const sha = await bytesSha256(bytes);
  const chunks = [];
  for (let i = 0; i < bytes.length; i += PDF_CHUNK) chunks.push(bytes.slice(i, i + PDF_CHUNK));
  const results = await db.batch([
    db.prepare("UPDATE planner_releases SET pdf_sha256 = ?, pdf_name = ?, pdf_bytes = ?, draft_revision = draft_revision + 1, updated_at = ? WHERE id = ? AND status = 'draft' AND draft_revision = ?").bind(sha, name, bytes.length, now, releaseId, r.draft_revision),
    db.prepare("DELETE FROM planner_release_files WHERE release_id = ? AND EXISTS (SELECT 1 FROM planner_releases WHERE id = ? AND draft_revision = ? AND pdf_sha256 = ?)").bind(releaseId, releaseId, r.draft_revision + 1, sha),
    ...chunks.map((c, i) => db.prepare('INSERT INTO planner_release_files (release_id, seq, data) SELECT ?, ?, ? WHERE EXISTS (SELECT 1 FROM planner_releases WHERE id = ? AND draft_revision = ? AND pdf_sha256 = ?)').bind(releaseId, i, c, releaseId, r.draft_revision + 1, sha)),
  ]);
  if (!results[0].meta.changes) throw new HttpError(409, 'release_draft_changed');
  return { saved: true, draft_revision: r.draft_revision + 1, pdf: { sha256: sha, name, bytes: bytes.length } };
}

const seededId=(releaseId,key)=>`itm_${releaseId.replace(/^rel_/,'')}_${key.replace(':','_')}`;
const RECORDS = (content,releaseId=null,{automatic=false}={}) => [
  ...(content.requirements ?? []).map((d, i) => ({ key: `req:${i}`, kind: 'requirement', data: { ...d, provenance: d.provenance ?? 'diagnosis' }, status: 'open' })),
  ...(content.alternatives ?? []).map((d, i) => ({ key: `alt:${i}`, kind: 'option', data: d, status: 'candidate' })),
  ...(content.providers ?? []).map((p, i) => ({ key: `prov:${i}`, kind: 'option', status: 'shortlisted', data: {
    title: p.name, provider: p.name, ...(p.source_urls ? { source_urls: p.source_urls } : {}),
    evidence: [`Confidence: ${p.confidence}.`, p.rationale, p.role ? `Role: ${p.role}.` : '', p.coverage ? `Stated coverage: ${p.coverage}.` : ''].filter(Boolean).join(' ').slice(0, 4000) } })),
  ...(content.preparation ?? []).map((d, i) => ({ key: `prep:${i}`, kind: 'action', data: { title: d.title, ...(d.details ? { details: d.details } : {}), priority: 'high' }, status: 'todo' })),
  ...(content.actions ?? []).map(({ due_on: due, initial_status: status, depends_on_key: dep, ...d }, i) => ({ key: `act:${i}`, kind: 'action', data: {...d,...(dep&&releaseId?{depends_on:seededId(releaseId,dep)}:{})}, status: status??'todo', due })),
  ...(content.milestones ?? []).map(({ due_on: due, initial_status: status, ...d }, i) => ({ key: `ms:${i}`, kind: 'milestone', data: d, status: status??'planned', due })),
  ...(content.economics?.scenario ? [{ key: 'econ', kind: 'scenario', status: 'draft', data: { title: 'Scenario from the professional diagnosis', ...(content.economics.notes ? { notes: content.economics.notes } : {}), economics: content.economics.scenario } }] : []),
  ...(content.pilot ? [{ key: 'pilot', kind: 'pilot', data: content.pilot, status: 'draft', single: true }] : []),
  { key: 'decision', kind: 'decision', status: 'decided', data: { title: `Diagnostic delivered: ${RECOMMENDATIONS.find(([k]) => k === content.recommendation)?.[1] ?? content.recommendation}`, rationale: content.recommendation_rationale, decided_by: automatic?'Why Humanoid? automated diagnostic':'Why Humanoid? analyst' } },
];
export const releaseRecords = RECORDS;

export async function deliverRelease(db, releaseId, body, operator, now, { config }) {
  const r = await db.prepare('SELECT * FROM planner_releases WHERE id = ?').bind(releaseId).first();
  if (!r) throw new HttpError(404, 'release_not_found');
  if (r.status === 'issued') return { delivered: true, already: true, release: releaseView(r, { content: false }) };
  const { order, request } = await orderContext(db, r.order_id);
  const content = parse(r.content_json);
  const audience = parse(r.scope_json).answers?.report_audience;
  const check = validateRelease(content, { final: true, audience, requireReplay: requiresReplay(r) });
  if (check.error) return { delivered: false, problems: check.problems };
  const contentSha = await sha256Hex(r.content_json);
  if (!r.pdf_sha256) throw new HttpError(409, 'release_pdf_missing');
  const generated = r.pdf_name?.startsWith('agente-release-');
  if ((audience && !generated) || (generated && r.pdf_name !== await agenteReportName(r.scope_json, r.content_json))) {
    throw new HttpError(409, 'generated_pdf_stale');
  }
  const pdf = await releasePdf(db, r.id);
  if (!pdf || pdf.length !== r.pdf_bytes || (await bytesSha256(pdf)) !== r.pdf_sha256) throw new HttpError(409, 'release_pdf_missing');
  if (body?.content_sha256 !== contentSha || body?.pdf_sha256 !== r.pdf_sha256) throw Object.assign(new HttpError(409, 'release_changed'), { body: { content_sha256: contentSha, pdf_sha256: r.pdf_sha256 } });
  if (request && (r.request_id !== request.id || r.approved_revision !== request.approved_revision || request.status !== 'paid' || request.order_id !== order.id)) throw new HttpError(409, 'scope_mismatch');
  if (!request && r.approved_revision !== null) throw new HttpError(409, 'scope_mismatch');
  const right = await db.prepare('SELECT * FROM planner_entitlements WHERE order_id = ? AND case_id = ?').bind(order.id, r.case_id).first();
  if (!right || right.status === 'revoked') throw new HttpError(409, 'planner_right_missing');
  if (r.source === 'diagnostic_order' && !['awaiting_report', 'in_progress'].includes(order.status)) throw new HttpError(409, 'order_not_open');
  if (r.source === 'migration' && order.status !== 'delivered') throw new HttpError(409, 'order_not_delivered');
  const note = String(body?.delivery_note ?? '').trim() || (generated ? 'PDF and populated Planner made available in the private case.' : '');
  if (!note || note.length > 2000) throw new HttpError(400, 'delivery_note_required');
  const owner = await db.prepare('SELECT email FROM accounts WHERE id = ?').bind(order.account_id).first();
  const pilotExists = await db.prepare("SELECT 1 FROM planner_items WHERE case_id = ? AND kind = 'pilot' AND deleted_at IS NULL").bind(r.case_id).first();
  const records = RECORDS(content,r.id,{automatic:r.authored_by?.startsWith('service:autonomous-diagnostic-')}).filter((x) => !(x.single && pilotExists));
  const token = newId('dlv');
  // The issue of exactly the reviewed draft (its draft revision, content and PDF) is the first statement; the case
  // revision bump requires it, and every later statement requires both. A draft changed in between, or a lost race on
  // the case revision, leaves nothing written at all.
  const issued = 'EXISTS (SELECT 1 FROM planner_releases WHERE id = ? AND status = \'issued\' AND draft_revision = ? AND content_sha256 = ? AND pdf_sha256 = ? AND delivery_token = ?)';
  const issuedArgs = [r.id, r.draft_revision, contentSha, r.pdf_sha256, token];
  try {
    await commit(db, {
      caseId: r.case_id, expected: null, now, allowArchived: true,
      pre: ({ base }) => [
        db.prepare(`UPDATE planner_releases SET status = 'issued', content_sha256 = ?, issued_at = ?, delivered_at = ?, seeded_at = ?, delivery_token = ?, delivery_note = ?, updated_at = ?
            WHERE id = ? AND status = 'draft' AND draft_revision = ? AND pdf_sha256 = ? AND content_json = ? AND EXISTS (SELECT 1 FROM planner_cases WHERE id = ? AND revision = ?)`)
          .bind(contentSha, now, now, now, token, note, now, r.id, r.draft_revision, r.pdf_sha256, r.content_json, r.case_id, base),
      ],
      requires: { sql: issued, args: issuedArgs },
      // Retry a lost race on the case revision only while the reviewed draft is still the draft.
      retry: async () => Boolean(await db.prepare("SELECT 1 FROM planner_releases WHERE id = ? AND status = 'draft' AND draft_revision = ? AND pdf_sha256 = ?").bind(r.id, r.draft_revision, r.pdf_sha256).first()),
      events: [{ actor: operator.system?'system':'operator', kind: 'release_delivered', summary: `Professional diagnosis delivered: PDF and ${records.length} planning records`, itemId: r.id }],
      statements: ({ guard, args }) => [
        ...records.map((x, i) => db.prepare(`INSERT OR IGNORE INTO planner_items (id, case_id, kind, data_json, status, due_on, position, origin, release_id, source_key, created_at, updated_at)
            SELECT ?, ?, ?, ?, ?, ?, ?, 'professional', ?, ?, ?, ? WHERE ${guard} AND ${issued}`)
          .bind(seededId(r.id,x.key), r.case_id, x.kind, JSON.stringify(x.data), x.status, x.due ?? null, 1000 + i, r.id, x.key, now, now, ...args, ...issuedArgs)),
        db.prepare(`UPDATE planner_entitlements SET status = 'active', activated_at = COALESCE(activated_at, ?), release_id = ? WHERE id = ? AND status IN ('pending', 'active') AND ${guard} AND ${issued}`).bind(now, r.id, right.id, ...args, ...issuedArgs),
        ...(r.source === 'diagnostic_order' ? [db.prepare(`UPDATE report_orders SET status = 'delivered', delivered_at = ?, delivery_note = ?, updated_at = ? WHERE id = ? AND status IN ('awaiting_report', 'in_progress') AND ${guard} AND ${issued}`)
          .bind(now, `${note}\nPlanner release ${r.id} (content ${contentSha.slice(0, 12)}, PDF ${r.pdf_sha256.slice(0, 12)})`.slice(0, 2000), now, order.id, ...args, ...issuedArgs)] : []),
        // Forward only from the diagnostic phases: a paused, pilot or scaling case keeps its phase.
        db.prepare(`UPDATE planner_cases SET phase = 'planning' WHERE id = ? AND phase IN ('diagnostic_requested', 'diagnostic_in_progress') AND ${guard} AND ${issued}`).bind(r.case_id, ...args, ...issuedArgs),
        db.prepare(`INSERT OR IGNORE INTO notification_outbox (id, order_id, kind, to_email, subject, body, status, attempts, next_attempt_at, created_at)
            SELECT ?, ?, 'planner_ready', ?, ?, ?, 'pending', 0, ?, ? WHERE ${guard} AND ${issued}`)
          .bind(newId('ntf'), order.id, owner.email, 'Your Robot integration diagnostic and Planner are ready',
            `Your professional diagnosis is ready in your private Planner, with the PDF and the plan it proposes (actions, options, requirements and the first pilot).\n\nOpen it: ${config.appUrl}#planner/${r.case_id}\nSign in with this email address. No subscription is needed.\n\nEditing the plan does not start a new professional review.\nQuestions: ${SUPPORT_EMAIL}`, now, now, ...args, ...issuedArgs),
      ],
    });
  } catch (e) {
    // Another delivery of the same release may have won; anything else leaves everything unchanged for a retry.
    const again = await db.prepare('SELECT * FROM planner_releases WHERE id = ?').bind(r.id).first();
    if (again?.status === 'issued') return { delivered: true, already: true, release: releaseView(again, { content: false }) };
    if (again && again.draft_revision !== r.draft_revision) throw Object.assign(new HttpError(409, 'release_changed'), { body: { draft_revision: again.draft_revision } });
    throw e instanceof HttpError && e.code !== 'revision_conflict' ? e : new HttpError(409, 'delivery_incomplete_retry');
  }
  const after = await db.prepare('SELECT * FROM planner_releases WHERE id = ?').bind(r.id).first();
  if (after.status !== 'issued' || after.delivery_token !== token) {
    if (after.status === 'issued') return { delivered: true, already: true, release: releaseView(after, { content: false }) };
    throw new HttpError(409, 'delivery_incomplete_retry');
  }
  return { delivered: true, already: false, release: releaseView(after, { content: false }) };
}

// Current working records against the issued release they came from: unchanged, edited, status changed or removed,
// plus the records the owner's team added. The release itself never changes.
export async function compareWithRelease(db, caseId, releaseId) {
  const r = await db.prepare("SELECT * FROM planner_releases WHERE id = ? AND case_id = ? AND status = 'issued'").bind(releaseId, caseId).first();
  if (!r) throw new HttpError(404, 'release_not_found');
  const original = new Map(RECORDS(parse(r.content_json),r.id,{automatic:r.authored_by?.startsWith('service:autonomous-diagnostic-')}).map((x) => [x.key, x]));
  const items = (await db.prepare('SELECT * FROM planner_items WHERE case_id = ?').bind(caseId).all()).results.map((row) => ({ ...itemFromRow(row), deleted_at: row.deleted_at }));
  const seeded = items.filter((i) => i.release_id === r.id);
  const records = seeded.map((i) => {
    const o = original.get(i.source_key);
    const state = i.deleted_at ? 'removed' : JSON.stringify(i.data) !== JSON.stringify(o?.data ?? {}) ? 'edited' : i.status !== o?.status || (i.due_on ?? null) !== (o?.due ?? null) ? 'progressed' : 'unchanged';
    return { id: i.id, kind: i.kind, source_key: i.source_key, state, original: o ? { data: o.data, status: o.status, due_on: o.due ?? null } : null, current: i.deleted_at ? null : { data: i.data, status: i.status, due_on: i.due_on } };
  });
  const added = items.filter((i) => !i.deleted_at && i.release_id !== r.id && i.created_at >= r.issued_at && ['requirement', 'action', 'milestone', 'option', 'assumption', 'scenario', 'pilot', 'decision'].includes(i.kind));
  return {
    release: releaseView(r),
    note: 'The release is the professional diagnosis as issued. Working changes are your team\'s edits: they are not professionally reviewed, and editing the plan does not start a new review.',
    counts: { unchanged: records.filter((x) => x.state === 'unchanged').length, progressed: records.filter((x) => x.state === 'progressed').length, edited: records.filter((x) => x.state === 'edited').length, removed: records.filter((x) => x.state === 'removed').length, added: added.length },
    records,
    added: added.map((i) => ({ id: i.id, kind: i.kind, title: i.data.title ?? i.data.question ?? KINDS[i.kind].label, status: i.status })),
  };
}

export async function ownerRelease(db, row, releaseId, now, config = null) {
  if (!(await entitlementOf(db, row.id, now, config)).active) throw new HttpError(403, 'planner_entitlement_required');
  const r = await db.prepare("SELECT * FROM planner_releases WHERE id = ? AND case_id = ? AND status = 'issued'").bind(releaseId, row.id).first();
  if (!r) throw new HttpError(404, 'release_not_found');
  return r;
}
