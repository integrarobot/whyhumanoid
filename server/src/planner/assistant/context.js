// What the planning assistant knows about a case (3 Dec 2026): the canonical case as the server holds it, read through
// the same caseView the owner's app uses, so a free case never carries the plan-management record kinds that open with
// the delivered diagnostic. Values are shortened to stay within a bounded context. The fictional sector examples of
// the app are never part of a case and never reach this builder. A draft the user has not saved yet travels only as an
// explicitly labelled preview, checked to known field names and bounded sizes.

import { HttpError } from '../../http.js';
import { FREE_KINDS, KINDS } from '../model.js';
import { CONTEXT_FIELDS } from '../service.js';

export const SECTIONS = Object.freeze(['overview', 'evidence', 'physics', 'context', 'tasks', 'requirements', 'diagnostic', 'plan', 'options', 'suppliers', 'pilot', 'history', 'export']);
const SECTION_KINDS = { overview: [], context: [], tasks: ['task'], requirements: ['requirement'], diagnostic: ['task', 'requirement', 'question'], plan: ['action', 'milestone'], options: ['option', 'assumption', 'scenario'], suppliers: ['requirement', 'option'], pilot: ['pilot', 'decision'], history: [], export: [] };
const PRIVATE_MEDIA = new Set(['site_photos', 'site_videos', 'visual_evidence_notes']);
export const MAX_CONTEXT_CHARS = 24_000;
const cut = (v, n) => { const s = typeof v === 'string' ? v : JSON.stringify(v); return s.length > n ? `${s.slice(0, n - 1)}…` : s; };
const CONTEXT_LABELS = Object.fromEntries(CONTEXT_FIELDS.flatMap((f) => (f.extra ? [[f.id, f.label], [f.extra.id, f.extra.label]] : [[f.id, f.label]])));
const contextOptionLabel = (id, v) => {
  const f = CONTEXT_FIELDS.find((x) => x.id === id) ?? CONTEXT_FIELDS.find((x) => x.extra?.id === id)?.extra;
  const opt = f?.options?.find((o) => (Array.isArray(o) ? o[0] : o) === v);
  return Array.isArray(opt) ? opt[1] : v;
};

function itemSummary(i, full) {
  const spec = KINDS[i.kind];
  const n = full ? 1500 : 400;
  const data = {};
  for (const f of spec.fields) {
    const v = i.data?.[f.id];
    if (v === undefined || f.kind === 'economics') continue;
    data[f.id] = f.kind === 'select' ? (f.options.find(([k]) => k === v)?.[1] ?? v) : f.kind === 'multi' ? v.map((x) => f.options.find(([k]) => k === x)?.[1] ?? x) : cut(v, n);
  }
  const out = { id: i.id, kind: i.kind, status: spec.statusOptions.find(([k]) => k === i.status)?.[1] ?? i.status, origin: i.origin === 'professional' ? 'from the professional diagnosis' : i.origin === 'operator' ? 'asked by the analyst' : 'entered by the company team', data };
  if (i.due_on) out.due_on = i.due_on;
  if (i.kind === 'scenario' && i.economics_results) {
    out.scenario_results = i.economics_results.errors ? { inputs_incomplete: i.economics_results.errors.slice(0, 5) }
      : (i.economics_results.results ?? []).slice(0, 4).map((r) => ({ label: r.label, kind: r.kind, outputs: Object.fromEntries(Object.entries(r.outputs ?? {}).slice(0, 8).map(([k, o]) => [k, o?.status === 'ok' ? o.value : o?.status ?? null])) }));
  }
  return out;
}

function operationSummary(r) {
  const physical = r.data.schema === 'whyhumanoid.physical-comparison/1';
  const data = physical ? { title:r.data.title, summary:r.data.summary, provenance:r.data.provenance,
    inputs:{mass:r.data.inputs.mass,friction:r.data.inputs.friction},
    results:r.data.results.map(x=>({alternative:r.data.inputs.alternatives.find(a=>a.id===x.alternative_id)?.label.slice(0,64),condition:x.condition,status:x.status,metrics:x.metrics,error:x.error})),
    comparison_limits:r.data.comparability.note } : r.data;
  return {id:r.id,kind:r.kind,data:cut(data,physical?1600:600),source_changed:r.source_changed??false,runtime_changed:r.runtime_changed??false,
    notice:physical?'Partial summary of an owner-submitted browser simulation. Model and controller assumptions remain unvalidated against hardware. Do not rank solutions or infer production cycle times from it. Consult the complete comparison for all runs.':r.data.basis==='computer_vision'?'OpenCV visual pattern matching computed on the team browser. The label is user-entered; similarity is not probability, object count or a calibrated measurement. Reviewed does not mean independently verified.':r.kind==='observation'?'Team observation or AI interpretation; reviewed does not mean independently verified.':r.kind==='scenario'?'Hypothetical dated snapshot; recalculate after source or review changes.':'Original local media; metadata declared by the team.'};
}

// The bounded case context. view: caseView(...) of a case the caller owns.
export function caseContext(view, { section, recordId }) {
  const visible = view.items;
  const record = recordId ? visible.find((i) => i.id === recordId) : null;
  const focus = new Set(SECTION_KINDS[section] ?? []);
  const ctx = view.case.context ?? {};
  const filled = Object.fromEntries(Object.entries(ctx).filter(([k, v]) => !PRIVATE_MEDIA.has(k) && v !== undefined && v !== '').map(([k, v]) => [CONTEXT_LABELS[k] ?? k, cut(Array.isArray(v) ? v.map((x) => contextOptionLabel(k, x)).join('; ') : contextOptionLabel(k, v), section === 'context' ? 1500 : 600)]));
  const empty = CONTEXT_FIELDS.filter((f) => ctx[f.id] === undefined || ctx[f.id] === '').map((f) => f.label);
  const locked = Object.keys(KINDS).filter((k) => !FREE_KINDS.includes(k) && !view.planner.active);
  const build = (detail) => ({
    case: { id: view.case.id, name: view.case.name, objective: view.case.objective, phase: view.case.phase, revision: view.case.revision, archived: view.case.archived },
    planner: { status: view.planner.status, plan_management_open: view.planner.active, locked_record_kinds: locked },
    current_section: section,
    operation_evidence: (view.operation_evidence ?? []).slice(-20).map(operationSummary),
    ...(view.procurement ? { procurement: {
      note: 'Private team records. Supplier claims are not measured results; acceptance is recorded by the team. No source links or supplier export documents are included in this summary.',
      requests: view.procurement.requests.slice(0, 10).map(r => ({ title: cut(r.data.title, 160), supplier: cut(r.data.supplier, 160), reply_by: r.data.reply_by ?? null })),
      offer_scope_gaps: view.procurement.matrix.offers.slice(0, 10).map(o => ({ supplier: cut(o.offer.data.supplier, 160), version: cut(o.offer.data.version_label, 160), scope_complete: o.scope_complete, gaps: o.gaps.slice(0, 8).map(g => cut(g, 150)) })),
      tests: view.procurement.tests.slice(0, 15).map(t => ({ title: cut(t.data.title, 160), requirement_ref: t.data.requirement_ref, status: t.data.status, stale: t.stale, variant: cut(t.data.variant, 180) })),
    } } : {}),
    selected_record: record ? itemSummary(record, true) : null,
    company_context: filled,
    private_attachments: (view.media??[]).map(m=>({title:m.filename,type:m.mime,task:m.task_ref,source_note:cut(m.source_note,500),interpretation:'Metadata only: file contents have not been supplied to this assistant.'})),
    company_context_empty_fields: empty,
    records: Object.keys(KINDS).filter((k) => !locked.includes(k)).map((k) => {
      const list = visible.filter((i) => i.kind === k);
      const full = detail === 'full' || focus.has(k);
      return { kind: k, label: KINDS[k].label, count: list.length, items: list.slice(0, full ? 40 : detail === 'titles' ? 15 : 25).map((i) => (full || detail !== 'titles' ? itemSummary(i, focus.has(k)) : { id: i.id, title: i.data.title ?? cut(i.data.question ?? '', 120) })) };
    }),
    overview: view.overview,
    review_flags: view.review.map((f) => f.message),
    diagnostic: view.diagnostic ? { status: view.diagnostic.status, order_status: view.diagnostic.order?.status ?? null } : null,
    professional_diagnosis_issued: view.releases.length > 0,
  });
  for (const detail of ['full', 'summary', 'titles']) {
    const c = build(detail);
    if (JSON.stringify(c).length <= MAX_CONTEXT_CHARS) return c;
  }
  const c = build('titles');
  c.company_context = Object.fromEntries(Object.entries(c.company_context).map(([k, v]) => [k, cut(v, 200)]));
  return c;
}

// The selected record must be a record of this case that the caller may see; anything else is refused.
export function checkRecord(view, recordId) {
  if (recordId === undefined || recordId === null || recordId === '') return null;
  if (typeof recordId !== 'string' || !/^itm_[A-Za-z0-9_-]{6,64}$/.test(recordId) || !view.items.some((i) => i.id === recordId)) throw new HttpError(400, 'unknown_record');
  return recordId;
}

// An unsaved draft: { target: 'context' | 'record', kind?, record_id?, fields: { id: value } }. Only known field ids,
// text, numbers or short lists; at most 12,000 characters. A draft of a locked kind or of an unknown record is refused.
export function checkDraft(view, draft) {
  if (draft === undefined || draft === null) return null;
  if (typeof draft !== 'object' || Array.isArray(draft)) throw new HttpError(400, 'invalid_draft');
  const target = draft.target;
  let ids, label, kind = null;
  if (target === 'context') { ids = new Set(Object.keys(CONTEXT_LABELS)); label = 'company context'; }
  else if (target === 'record') {
    const item = draft.record_id ? view.items.find((i) => i.id === draft.record_id) : null;
    if (draft.record_id && !item) throw new HttpError(400, 'unknown_record');
    kind = item?.kind ?? draft.kind;
    if (!KINDS[kind]) throw new HttpError(400, 'invalid_draft');
    if (!FREE_KINDS.includes(kind) && !view.planner.active) throw new HttpError(403, 'planner_entitlement_required');
    ids = new Set(KINDS[kind].fields.filter((f) => f.kind !== 'economics').map((f) => f.id));
    label = `${KINDS[kind].label.toLowerCase()}${item ? ` ${item.id}` : ' (new)'}`;
  } else throw new HttpError(400, 'invalid_draft');
  const fields = draft.fields;
  if (!fields || typeof fields !== 'object' || Array.isArray(fields)) throw new HttpError(400, 'invalid_draft');
  const out = {};
  for (const [k, v] of Object.entries(fields)) {
    if (!ids.has(k)) throw new HttpError(400, 'invalid_draft');
    if (target === 'context' && PRIVATE_MEDIA.has(k)) continue;
    if (typeof v === 'string') { if (v.length > 4000) throw new HttpError(400, 'invalid_draft'); if (v.trim()) out[k] = v; }
    else if (typeof v === 'number' && Number.isFinite(v)) out[k] = v;
    else if (Array.isArray(v) && v.length <= 20 && v.every((x) => typeof x === 'string' && x.length <= 300)) out[k] = v;
    else if (v !== null && v !== undefined) throw new HttpError(400, 'invalid_draft');
  }
  if (JSON.stringify(out).length > 12_000) throw new HttpError(413, 'draft_too_large');
  if (!Object.keys(out).length) return null;
  return { label: `UNSAVED DRAFT of the ${label}, typed by the user and NOT saved: it may be incomplete and is not part of the persisted plan`, kind, record_id: draft.record_id ?? null, fields: out };
}

// The bounded conversation history the browser keeps for this case: at most 6 earlier turns of plain text.
export function checkHistory(history) {
  if (history === undefined || history === null) return [];
  if (!Array.isArray(history) || history.length > 6) throw new HttpError(400, 'invalid_history');
  let total = 0;
  return history.map((h) => {
    if (!h || typeof h !== 'object' || !['user', 'assistant'].includes(h.role) || typeof h.text !== 'string' || !h.text.trim() || h.text.length > 4000) throw new HttpError(400, 'invalid_history');
    total += h.text.length;
    if (total > 16_000) throw new HttpError(400, 'invalid_history');
    return { role: h.role, text: h.text };
  });
}
