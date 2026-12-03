// Private procurement records. The same field descriptions drive validation and the web forms.
import { validDate } from '../model.js';

const f = (id, label, kind = 'text', extra = {}) => ({ id, label, kind, ...extra });
const select = (id, label, values, extra = {}) => f(id, label, 'select', { options: values.map(v => Array.isArray(v) ? v : [v, v.replaceAll('_', ' ')]), ...extra });
const ref = (id, label, refKind, extra = {}) => f(id, label, 'ref', { refKind, ...extra });
const refs = (id, label, refKind) => f(id, label, 'refs', { refKind });
const title = () => f('title', 'Title', 'text', { required: true });
export const PROCUREMENT_LIMITS = { records: 200, versions: 30, bytes: 512000, refs: 100 };
export const COLLECTIONS = {
  requests: { label: 'Supplier request', prefix: 'prq', fields: [title(), f('supplier', 'Prepared for supplier', 'text', { required: true }), f('brief', 'Brief to share with this supplier', 'paragraph', { required: true }), ref('task_ref', 'Task to share', 'task'), refs('requirement_refs', 'Requirements to share', 'requirement'), refs('line_refs', 'Scope lines to share', 'lines'), refs('test_refs', 'Test protocols to share (results stay private)', 'tests'), f('reply_by', 'Reply requested by', 'date'), f('questions', 'Questions to share', 'paragraph'), f('shared_urls', 'Authorised source links to share, one per line', 'urls')] },
  lines: { label: 'Scope line', prefix: 'psl', fields: [title(), f('description', 'Required scope', 'paragraph'), select('level', 'Level', ['mandatory', 'preferred'], { required: true }), ref('requirement_ref', 'Related requirement', 'requirement')] },
  offers: { label: 'Supplier offer', prefix: 'pof', fields: [title(), f('supplier', 'Supplier', 'text', { required: true }), f('version_label', 'Supplier quotation reference / version', 'text', { required: true }), ref('option_ref', 'Technical option (optional)', 'option'), ref('request_version_ref', 'Prepared request version', 'versions'), select('status', 'Status', ['active', 'withdrawn'], { required: true }), select('price_type', 'Commitment of the price', ['order_of_magnitude', 'provisional', 'firm', 'unknown'], { required: true }), f('amount', 'Quoted price (leave blank if unknown)', 'number'), f('amount_max', 'Upper end of quoted range', 'number'), f('currency', 'Currency (ISO code)', 'currency'), select('price_unit', 'Price basis', ['one_off', 'per_month', 'per_year', 'per_accepted_unit', 'unknown']), select('tax_basis', 'Tax basis', ['excluding_tax', 'including_tax', 'unknown']), f('quote_date', 'Quotation date', 'date'), f('valid_until', 'Valid until', 'date'), f('lead_time', 'Delivery lead time and its starting condition'), f('source', 'Quotation source and page / section', 'paragraph', { required: true }), f('notes', 'Conditions and exclusions', 'paragraph')] },
  responses: { label: 'Offer scope response', prefix: 'por', fields: [ref('offer_ref', 'Offer', 'offers', { required: true }), ref('line_ref', 'Scope line', 'lines', { required: true }), select('inclusion', 'Included in the supplier scope?', ['included', 'excluded', 'optional', 'unknown'], { required: true }), select('pricing', 'Treatment of this line price', ['bundled', 'additional', 'unknown'], { required: true }), f('amount', 'Separate line price (leave blank if unknown)', 'number'), f('amount_max', 'Upper end of line price range', 'number'), f('currency', 'Separate line currency', 'currency'), f('responsible', 'Who provides and supports this line'), f('source', 'Quotation source and page / section', 'paragraph', { required: true }), f('notes', 'Conditions / exclusions', 'paragraph')] },
  tests: { label: 'Requirement test', prefix: 'ptt', fields: [title(), ref('requirement_ref', 'Requirement', 'requirement', { required: true }), ref('offer_ref', 'Offer (optional)', 'offers'), ref('option_ref', 'Technical option (optional)', 'option'), f('variant', 'Variant and operating conditions', 'paragraph', { required: true }), f('protocol', 'Test protocol', 'paragraph', { required: true }), f('criteria', 'Acceptance criteria agreed before testing', 'paragraph', { required: true }), f('measure', 'Measure / counting point'), f('unit', 'Unit and measurement window'), select('comparison', 'Numerical acceptance rule', ['at_least', 'at_most', 'equal']), f('target', 'Numerical target', 'number', { signed: true }), select('status', 'Evidence / result state', [['planned', 'Planned'], ['vendor_claim', 'Supplier declaration'], ['performed', 'Test performed'], ['accepted', 'Accepted by your team'], ['failed', 'Test failed']], { required: true }), f('result', 'Result and limitations', 'paragraph'), f('result_value', 'Observed value', 'number', { signed: true }), f('result_source', 'Evidence source and locator', 'paragraph'), f('tested_by', 'Test performed by (role)'), f('tested_on', 'Test date', 'date'), f('accepted_by', 'Accepted by (authorised role)'), f('accepted_on', 'Acceptance date', 'date')] },
};

export const emptyProcurement = () => ({ schema_version: 1, requests: [], lines: [], offers: [], responses: [], tests: [], versions: [] });
export const procurementId = s => typeof s === 'string' && /^(prq|psl|pof|por|ptt|prv|itm)_[A-Za-z0-9_-]{6,64}$/.test(s);
export function validateRecord(collection, raw) {
  const spec = COLLECTIONS[collection];
  if (!spec || !raw || typeof raw !== 'object' || Array.isArray(raw)) return { problems: [{ field: 'data', problem: 'invalid_record' }] };
  const data = {}, problems = [];
  const add = (field, problem) => problems.push({ field, problem });
  for (const key of Object.keys(raw)) if (!spec.fields.some(f => f.id === key)) add(key, 'unknown_field');
  for (const field of spec.fields) {
    const v = raw[field.id];
    if (v === undefined || v === null || v === '' || (Array.isArray(v) && !v.length)) { if (field.required) add(field.id, 'required'); continue; }
    let value = v, problem;
    if (['text', 'paragraph', 'currency', 'date'].includes(field.kind)) {
      if (typeof v !== 'string') problem = 'not_text';
      else { value = v.trim(); if (!value && field.required) problem = 'required'; else if (value.length > (field.kind === 'paragraph' ? 4000 : 200)) problem = 'too_long'; }
    }
    if (!problem && field.kind === 'date' && !validDate(value)) problem = 'not_a_date';
    if (!problem && field.kind === 'currency' && !/^[A-Z]{3}$/.test(value)) problem = 'use_iso_currency';
    if (field.kind === 'number' && (typeof v !== 'number' || !Number.isFinite(v) || (!field.signed && v < 0) || Math.abs(v) > 1e12)) problem = 'nonnegative_number_required';
    if (field.kind === 'select' && !field.options.some(([key]) => key === v)) problem = 'invalid_choice';
    if (field.kind === 'ref' && !procurementId(v)) problem = 'not_a_reference';
    if (field.kind === 'refs') {
      if (!Array.isArray(v) || v.length > PROCUREMENT_LIMITS.refs || v.some(x => !procurementId(x))) problem = 'invalid_references';
      else value = [...new Set(v)];
    }
    if (field.kind === 'urls') {
      if (!Array.isArray(v) || v.length > 20 || v.some(x => { try { const u = new URL(x); return typeof x !== 'string' || x.length > 1000 || u.protocol !== 'https:' || u.username || u.password; } catch { return true; } })) problem = 'https_links_required';
    }
    if (problem) add(field.id, problem); else if (value !== '') data[field.id] = value;
  }
  if (data.amount_max !== undefined && (data.amount === undefined || data.amount_max < data.amount)) add('amount_max', 'invalid_range');
  if (data.amount !== undefined && !data.currency) add('currency', 'required_for_price');
  if (data.valid_until && data.quote_date && data.valid_until < data.quote_date) add('valid_until', 'before_quote_date');
  if (collection === 'responses' && data.pricing === 'bundled' && data.amount !== undefined) add('amount', 'bundled_price_counted_in_offer');
  if (collection === 'tests') {
    if ((data.target !== undefined) !== Boolean(data.comparison)) add('target', 'target_and_rule_required_together');
    if (data.status !== 'planned' && (!data.result || !data.result_source)) add('result_source', 'result_and_source_required');
    if (['performed', 'accepted', 'failed'].includes(data.status) && (!data.tested_by || !data.tested_on)) add('tested_by', 'test_role_and_date_required');
    if (data.status === 'accepted' && (!data.accepted_by || !data.accepted_on)) add('accepted_by', 'acceptance_role_and_date_required');
    if (data.accepted_on && data.tested_on && data.accepted_on < data.tested_on) add('accepted_on', 'before_test_date');
    if (data.status === 'accepted' && data.target !== undefined && (data.result_value === undefined || !(data.comparison === 'at_least' ? data.result_value >= data.target : data.comparison === 'at_most' ? data.result_value <= data.target : data.result_value === data.target))) add('result_value', 'acceptance_target_not_met');
  }
  return problems.length ? { problems } : { data };
}
