import { HttpError } from '../../http.js';
import { newId, sha256Hex } from '../../crypto.js';
import { commit, conflict } from '../service.js';
import { COLLECTIONS, PROCUREMENT_LIMITS, emptyProcurement, validateRecord } from './model.js';
import { csv } from '../model.js';

const fail = (error, problems = []) => { throw Object.assign(new HttpError(422, error), { body: { problems } }); };
const active = records => records.filter(r => !r.archived_at);
const hash = value => sha256Hex(JSON.stringify(value));
const itemData = item => item ? { id: item.id, data: item.data, status: item.status } : null;
export async function readProcurement(db, caseId) {
  const row = await db.prepare('SELECT data_json FROM planner_procurement WHERE case_id = ?').bind(caseId).first();
  return row ? JSON.parse(row.data_json) : emptyProcurement();
}
export async function procurementItems(db, caseId) {
  const { results } = await db.prepare('SELECT id, kind, data_json, status FROM planner_items WHERE case_id = ? AND deleted_at IS NULL').bind(caseId).all();
  return results.map(r => ({ id: r.id, kind: r.kind, data: JSON.parse(r.data_json), status: r.status }));
}
const lookup = (state, items, kind, id) => COLLECTIONS[kind] ? active(state[kind]).find(r => r.id === id) : kind === 'versions' ? state.versions.find(r => r.id === id) : items.find(r => r.id === id && r.kind === kind);
function references(state, items, collection, data) {
  const problems = [];
  for (const f of COLLECTIONS[collection].fields.filter(f => ['ref', 'refs'].includes(f.kind))) {
    for (const id of (f.kind === 'refs' ? data[f.id] ?? [] : data[f.id] ? [data[f.id]] : [])) if (!lookup(state, items, f.refKind, id)) problems.push({ field: f.id, problem: 'not_a_reference' });
  }
  if (problems.length) fail('invalid_procurement', problems);
}

// Only explicitly selected content goes into a supplier document. Internal context, quotations, source notes,
// result evidence, staff identities and unrelated tasks never enter this projection.
export async function requestSnapshot(state, items, request) {
  const d = request.data;
  const selected = (ids, kind) => (ids ?? []).map(id => {
    const r = lookup(state, items, kind, id);
    if (!r) fail('request_source_missing', [{ field: kind, problem: 'selected_record_removed' }]);
    return r;
  });
  const requirements = selected(d.requirement_refs, 'requirement');
  const lines = selected(d.line_refs, 'lines');
  const tests = selected(d.test_refs, 'tests');
  const task = d.task_ref ? selected([d.task_ref], 'task')[0] : null;
  if (!requirements.length && !lines.length) fail('request_scope_required');
  if (requirements.some(r => r.status === 'dropped')) fail('request_requirement_dropped');
  for (const t of tests) {
    if (!requirements.some(r => r.id === t.data.requirement_ref)) fail('test_requirement_not_selected');
    if (t.requirement_fingerprint !== await hash(itemData(items.find(r => r.id === t.data.requirement_ref)))) fail('test_requirement_changed');
  }
  const snapshot = {
    schema_version: 'whyhumanoid.supplier-request/1', title: d.title, supplier: d.supplier, brief: d.brief,
    reply_by: d.reply_by ?? null, questions: d.questions ?? '', shared_urls: d.shared_urls ?? [],
    task: task ? { title: task.data.title, inputs: task.data.inputs ?? '', outputs: task.data.outputs ?? '', accepted_result: task.data.accepted_result ?? '' } : null,
    requirements: requirements.map(r => ({ id: r.id, title: r.data.title, level: r.data.level })),
    scope_lines: lines.map(r => ({ id: r.id, title: r.data.title, description: r.data.description ?? '', level: r.data.level })),
    test_protocols: tests.map(r => ({ id: r.id, requirement_ref: r.data.requirement_ref, ...Object.fromEntries(['title', 'variant', 'protocol', 'criteria', 'measure', 'unit', 'comparison', 'target'].filter(k => r.data[k] !== undefined).map(k => [k, r.data[k]])) })),
    response_instructions: 'For every scope line state included, excluded, optional or unknown; identify bundled and additional charges, currency, tax and price basis, responsibility, assumptions and exclusions. Separate sustained capacity from peak capacity and its duration. A supplier declaration is not a test result. This document does not record an order or a message sent.',
  };
  return { snapshot, source_digest: await hash(snapshot) };
}

export async function mutateProcurement(db, account, row, body, now) {
  if (!body || typeof body !== 'object' || Array.isArray(body) || Object.keys(body).some(k => !['revision', 'operation', 'collection', 'id', 'data', 'authorised_to_share'].includes(k))) throw new HttpError(400, 'invalid_procurement_request');
  if (!Number.isInteger(body.revision) || body.revision < 0) throw new HttpError(400, 'revision_required');
  if (row.archived_at) throw new HttpError(409, 'case_archived');
  if (body.revision !== row.revision) throw conflict(row.revision);
  const state = await readProcurement(db, row.id), items = await procurementItems(db, row.id);
  const { collection, operation = 'save' } = body;
  if (!Object.hasOwn(COLLECTIONS, collection)) throw new HttpError(400, 'unknown_collection');
  const existing = body.id ? state[collection].find(r => r.id === body.id && !r.archived_at) : null;
  if (body.id && !existing) throw new HttpError(404, 'procurement_record_not_found');
  let record, event;
  if (operation === 'freeze') {
    if (collection !== 'requests' || !existing || body.authorised_to_share !== true) fail('review_supplier_content_and_authorise');
    const prepared = await requestSnapshot(state, items, existing);
    const same = state.versions.find(v => v.request_ref === existing.id && v.source_digest === prepared.source_digest);
    if (same) return { saved: true, unchanged: true, revision: row.revision, version: same };
    if (state.versions.length >= PROCUREMENT_LIMITS.versions) fail('request_version_limit');
    record = { id: newId('prv'), request_ref: existing.id, number: state.versions.filter(v => v.request_ref === existing.id).length + 1, case_revision: row.revision, prepared_at: now, ...prepared };
    record.sha256 = await hash(record.snapshot);
    state.versions.push(record);
    event = { kind: 'supplier_request_prepared', summary: 'A supplier request version was prepared for private export; nothing sent', itemId: existing.id };
  } else if (operation === 'archive') {
    if (!existing) throw new HttpError(404, 'procurement_record_not_found');
    for (const [other, spec] of Object.entries(COLLECTIONS)) for (const r of active(state[other])) {
      if (r.id === existing.id) continue;
      if (spec.fields.some(f => f.kind === 'ref' ? r.data[f.id] === existing.id : f.kind === 'refs' && r.data[f.id]?.includes(existing.id))) fail('record_still_referenced');
    }
    existing.archived_at = now; record = existing;
    event = { kind: 'procurement_record_archived', summary: `${COLLECTIONS[collection].label} archived`, itemId: existing.id };
  } else if (operation === 'save') {
    const checked = validateRecord(collection, body.data);
    if (checked.problems) fail('invalid_procurement', checked.problems);
    references(state, items, collection, checked.data);
    if (collection === 'responses' && active(state.responses).some(r => r.id !== existing?.id && r.data.offer_ref === checked.data.offer_ref && r.data.line_ref === checked.data.line_ref)) fail('duplicate_offer_scope_response');
    if (collection === 'tests' && existing && ['accepted', 'failed'].includes(existing.data.status)) throw new HttpError(409, 'test_result_frozen_create_new_test');
    if (collection === 'tests' && existing && existing.data.requirement_ref !== checked.data.requirement_ref) fail('create_new_test_for_another_requirement');
    record = { id: existing?.id ?? newId(COLLECTIONS[collection].prefix), data: checked.data, created_at: existing?.created_at ?? now, updated_at: now };
    if (collection === 'responses') {
      record.scope_fingerprint = await hash(lookup(state, items, 'lines', record.data.line_ref).data);
      record.offer_fingerprint = await hash(lookup(state, items, 'offers', record.data.offer_ref).data);
    }
    if (collection === 'tests') {
      const current = await hash(itemData(items.find(r => r.id === record.data.requirement_ref)));
      record.requirement_fingerprint = existing?.requirement_fingerprint ?? current;
      if (record.requirement_fingerprint !== current) fail('test_requirement_changed_create_new_test');
      // Recording a supplier claim or accepting a test never updates the requirement record.
    }
    if (existing) {
      if (JSON.stringify(existing.data) === JSON.stringify(record.data) && existing.scope_fingerprint === record.scope_fingerprint && existing.offer_fingerprint === record.offer_fingerprint) return { saved: true, unchanged: true, revision: row.revision, record: existing };
      if (collection === 'offers') {
        state.offer_history ??= [];
        state.offer_history.push({ ...existing, replaced_at: now });
      }
      state[collection][state[collection].indexOf(existing)] = record;
    } else state[collection].push(record);
    event = { kind: 'procurement_record_saved', summary: `${COLLECTIONS[collection].label} ${existing ? 'updated' : 'added'}`, itemId: record.id };
  } else throw new HttpError(400, 'invalid_procurement_operation');
  const count = Object.keys(COLLECTIONS).reduce((n, k) => n + state[k].length, state.offer_history?.length ?? 0);
  const json = JSON.stringify(state);
  if (count > PROCUREMENT_LIMITS.records || new TextEncoder().encode(json).length > PROCUREMENT_LIMITS.bytes) fail('procurement_limit_reached');
  const { revision } = await commit(db, { caseId: row.id, accountId: account.accountId, expected: body.revision, now, events: [event], statements: ({ guard, args }) => [db.prepare(`INSERT INTO planner_procurement (case_id, data_json, updated_at) SELECT ?, ?, ? WHERE ${guard} ON CONFLICT(case_id) DO UPDATE SET data_json = excluded.data_json, updated_at = excluded.updated_at`).bind(row.id, json, now, ...args)] });
  return { saved: true, revision, ...(operation === 'freeze' ? { version: record } : { record }) };
}

export async function procurementView(state, items, day) {
  const view = { ...state };
  for (const k of Object.keys(COLLECTIONS)) view[k] = active(state[k]);
  view.tests = await Promise.all(view.tests.map(async t => ({ ...t, stale: t.requirement_fingerprint !== await hash(itemData(items.find(r => r.id === t.data.requirement_ref))) })));
  view.responses = await Promise.all(view.responses.map(async r => ({ ...r, stale: r.scope_fingerprint !== await hash(lookup(state, items, 'lines', r.data.line_ref)?.data ?? null) || r.offer_fingerprint !== await hash(lookup(state, items, 'offers', r.data.offer_ref)?.data ?? null) })));
  view.versions = await Promise.all(state.versions.map(async v => {
    let stale = true;
    const r = state.requests.find(r => r.id === v.request_ref);
    if (r && !r.archived_at) { try { stale = (await requestSnapshot(state, items, r)).source_digest !== v.source_digest; } catch { /* Missing sources remain visible as stale. */ } }
    return { ...v, stale };
  }));
  const mandatory = view.lines.filter(l => l.data.level === 'mandatory');
  view.matrix = {
    lines: view.lines,
    offers: view.offers.filter(o => o.data.status !== 'withdrawn').map(o => {
      const cells = view.lines.map(l => { const r = view.responses.find(r => r.data.offer_ref === o.id && r.data.line_ref === l.id); return { line_id: l.id, response: r?.data ?? null, stale: r?.stale ?? false }; });
      const gaps = [];
      const version = view.versions.find(v => v.id === o.data.request_version_ref);
      if (!version) gaps.push('No prepared request version linked');
      else {
        if (version.stale) gaps.push('The prepared request sources have changed');
        if (mandatory.some(l => !version.snapshot.scope_lines.some(s => s.id === l.id))) gaps.push('The request does not cover every current mandatory scope line');
        if (items.some(r => r.kind === 'requirement' && r.status !== 'dropped' && r.data.level === 'mandatory' && !version.snapshot.requirements.some(s => s.id === r.id))) gaps.push('A current mandatory requirement is absent from the request');
      }
      if (!mandatory.length) gaps.push('No mandatory comparison scope defined');
      for (const l of mandatory) {
        const cell = cells.find(c => c.line_id === l.id), r = cell.response;
        if (cell.stale) gaps.push(`${l.data.title}: scope or quotation changed; review the response`);
        if (!r || r.inclusion !== 'included') gaps.push(`${l.data.title}: ${r?.inclusion ?? 'not answered'}`);
        else if (r.pricing === 'unknown') gaps.push(`${l.data.title}: price treatment unknown`);
        else if (r.pricing === 'additional') gaps.push(`${l.data.title}: additional charge is outside the quoted headline price`);
      }
      if (o.data.amount === undefined) gaps.push('Quoted price unknown');
      for (const key of ['currency', 'price_unit', 'tax_basis', 'price_type']) if (!o.data[key] || o.data[key] === 'unknown') gaps.push(`${key.replaceAll('_', ' ')} unknown`);
      if (o.data.valid_until && o.data.valid_until < day) gaps.push('Quotation has expired');
      if (!o.data.valid_until) gaps.push('Quotation validity not stated');
      return { offer: o, cells, gaps, scope_complete: mandatory.length > 0 && cells.filter(c => mandatory.some(l => l.id === c.line_id)).every(c => !c.stale && c.response?.inclusion === 'included'), price_basis: [o.data.currency, o.data.price_unit, o.data.tax_basis, o.data.price_type], total_customer_cost: null };
    }),
    note: 'Supplier prices as quoted, with scope gaps. No ranking or inferred all-in total. Bundled charges are counted once. Excluded and unknown costs are not zero. Test acceptance is recorded by your team, not a certificate.',
  };
  const bases = new Set(view.matrix.offers.map(o => JSON.stringify(o.price_basis)));
  view.matrix.same_stated_price_basis = view.matrix.offers.length >= 2 && bases.size === 1 && view.matrix.offers.every(o => o.gaps.length === 0);
  return view;
}

export function supplierMarkdown(version) {
  const s = version.snapshot;
  const lines = [`# ${s.title}`, '', `Prepared for: ${s.supplier}`, `Request version: ${version.number}`, `Prepared at: ${new Date(version.prepared_at * 1000).toISOString()}`, `Content SHA-256: ${version.sha256}`, '', s.brief];
  if (s.reply_by) lines.push('', `Reply requested by: ${s.reply_by}`);
  if (s.task) lines.push('', '## Task', s.task.title, `Inputs: ${s.task.inputs}`, `Outputs: ${s.task.outputs}`, `Accepted result: ${s.task.accepted_result}`);
  lines.push('', '## Requirements', ...s.requirements.map(r => `- [${r.level}] ${r.title}`), '', '## Scope to quote', ...s.scope_lines.map(r => `- [${r.level}] ${r.title}${r.description ? ': ' + r.description : ''}`));
  for (const t of s.test_protocols) lines.push('', `## Test protocol: ${t.title}`, `Variant / conditions: ${t.variant}`, t.protocol, `Acceptance criteria: ${t.criteria}`, ...(t.measure ? [`Measure: ${t.measure} (${t.unit ?? 'unit / window to confirm'})`] : []), ...(t.target !== undefined ? [`Target: ${t.comparison} ${t.target}`] : []));
  if (s.questions) lines.push('', '## Questions', s.questions);
  if (s.shared_urls.length) lines.push('', '## Authorised source links', ...s.shared_urls);
  lines.push('', '## Response instructions', s.response_instructions, '');
  return lines.join('\n');
}

export function matrixCsv(view) {
  return csv([['Scope line', 'Level', ...view.matrix.offers.map(c => `${c.offer.data.supplier}: ${c.offer.data.version_label}`)], ...view.matrix.lines.map(l => [l.data.title, l.data.level, ...view.matrix.offers.map(c => { const cell = c.cells.find(x => x.line_id === l.id), r = cell.response; return r ? [r.inclusion, r.pricing, cell.stale ? 'scope or quotation changed; review response' : '', r.pricing === 'bundled' ? 'included in headline price; counted once' : r.amount === undefined ? 'separate price unknown' : `${r.amount}${r.amount_max === undefined ? '' : '–' + r.amount_max} ${r.currency}`, r.responsible ?? '', r.source, r.notes ?? ''].join('; ') : 'Not answered'; })]), ['Quoted headline price', '', ...view.matrix.offers.map(c => c.offer.data.amount === undefined ? 'Unknown' : `${c.offer.data.amount}${c.offer.data.amount_max === undefined ? '' : '–' + c.offer.data.amount_max} ${c.offer.data.currency} / ${c.offer.data.price_unit ?? 'basis unknown'} / ${c.offer.data.tax_basis ?? 'tax unknown'}`)], ['Comparison gaps', '', ...view.matrix.offers.map(c => c.gaps.join('; '))], ['Note', view.matrix.note]]);
}
