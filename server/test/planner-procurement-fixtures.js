// Fictional supplier data. No customer names, documents, contacts, photographs or prices.
import assert from 'node:assert/strict';
import { write } from './planner-fixtures.js';

export const testProtocol = requirement_ref => ({ title: 'Sustained accepted output', requirement_ref, variant: 'Both tray variants, changeovers included; fictional test', protocol: 'Count accepted trays at the inlet over a representative agreed window, recording interventions and interruptions.', criteria: 'At least 600 accepted trays/hour in each agreed variant and no damaged trays.', measure: 'Accepted trays at the inlet', unit: 'trays per hour over the agreed test window', comparison: 'at_least', target: 600, status: 'planned' });
export async function saveProcurement(ctx, owner, collection, data, extra = {}) {
  return write(ctx, owner, '/procurement', { collection, ...(data ? { data } : {}), ...extra });
}
export async function seedProcurement(ctx, owner) {
  const add = async (collection, data, extra) => { const r = await saveProcurement(ctx, owner, collection, data, extra); assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body.record ?? r.body.version; };
  const r = await write(ctx, owner, '/items', { kind: 'requirement', data: { title: '600 accepted trays/hour sustained in both variants', level: 'mandatory', provenance: 'customer', fit: 'unknown', unknowns: 'Representative test not performed', evidence: 'INTERNAL REQUIREMENT NOTE: do not export' } });
  assert.equal(r.status, 201); const requirement = r.body.item;
  const line = await add('lines', { title: 'Tray separation', description: 'Separate each tray without damage, including nested trays.', level: 'mandatory', requirement_ref: requirement.id });
  const test = await add('tests', testProtocol(requirement.id));
  const requests = [], versions = [], offers = [], responses = [];
  for (const [supplier, amount, inclusion] of [['Example Supplier A', 100000, 'included'], ['Example Supplier B', 90000, 'excluded']]) {
    const request = await add('requests', { title: 'Fictional tray feeder enquiry', supplier, brief: 'Supply correctly oriented trays to the existing inlet. The drawing is a concept, not a mandatory architecture.', task_ref: owner.tasks[0].id, requirement_refs: [requirement.id], line_refs: [line.id], test_refs: [test.id], reply_by: '2027-01-21', shared_urls: ['https://example.com/authorised-selected-source'] });
    const version = await add('requests', null, { id: request.id, operation: 'freeze', authorised_to_share: true });
    const offer = await add('offers', { title: supplier + ' quotation', supplier, version_label: 'FICT-001', request_version_ref: version.id, status: 'active', price_type: 'firm', amount, currency: 'EUR', price_unit: 'one_off', tax_basis: 'excluding_tax', quote_date: '2026-12-01', valid_until: '2027-02-01', source: 'Fictional quotation, section 2', notes: 'COMPETITOR PRIVATE COMMERCIAL NOTE' });
    const response = await add('responses', { offer_ref: offer.id, line_ref: line.id, inclusion, pricing: inclusion === 'included' ? 'bundled' : 'unknown', responsible: supplier, source: 'Fictional quotation, section 3' });
    requests.push(request); versions.push(version); offers.push(offer); responses.push(response);
  }
  return { requirement, line, test, requests, versions, offers, responses };
}
