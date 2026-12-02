// SYNTHETIC FIXTURE for tools/test-offers.mjs only: invented providers on .example domains, invented prices and
// invented sources. Never exported, published or copied into the master; the tests fail if it reaches data/ or a page.
import { HEADERS, TABS } from '../../../server/src/offers/contract.js';

const D = '2026-12-02';
const site = (s) => `https://${s}.example/`;
const ACME = { provider_ref: `organisation_url:${site('acme-robots')}`, provider_name: 'Acme Robots (synthetic)', provider_url: site('acme-robots') };
const BETA = { provider_ref: `organisation_url:${site('beta-inspect')}`, provider_name: 'Beta Inspection Services (synthetic)', provider_url: site('beta-inspect') };
const GAMMA = { provider_ref: `organisation_url:${site('gamma-patrol')}`, provider_name: 'Gamma Patrol (synthetic)', provider_url: site('gamma-patrol') };
const DELTA = { provider_ref: `organisation_url:${site('delta-rent')}`, provider_name: 'Delta Rentals (synthetic)', provider_url: site('delta-rent') };

const offer = (o) => ({
  title: null, modality_label: null, offer_status: 'provider_advertised', task_ref: 'task_plant_inspection_rounds_v1', task_description: 'Routine visual and thermal inspection rounds of a plant floor', sector: 'Manufacturing', environment: 'Factory floor', deliverable: null, acceptance_criteria: null,
  model_refs: [], model_scope: 'undisclosed', configuration_notes: 'The source does not name the robot model.', territories: ['DE', 'FR'], territory_basis: 'provider_stated', customer_eligibility: null, site_requirements: [], customer_inputs: [], minimum_term_months: null, exit_terms: null, asset_ownership_terms: null, commercial_link_refs: [], enquiry_url: null,
  valid_from: null, valid_to: null, recorded_at: D, last_checked_at: D, review_due_at: null, first_published_at: null, review_state: 'reviewed', limitations: 'Synthetic test record.', ...o,
});
const charge = (c) => ({ description: 'Synthetic charge', price_status: 'fixed', amount: null, amount_max: null, currency: null, billing_unit: 'equipment_unit', unit_definition: null, billing_period: 'one_time', included_quantity: null, minimum_billable_quantity: null, minimum_charge_amount: null, tier_conditions: null, tax_basis: 'excluded', refundable: null, refund_conditions: null, applies_when: null, covers_responsibility_ids: [], limitations: null, ...c });
const resp = (r) => ({ party_ref: null, scope_notes: null, commitment_kind: null, commitment_value: null, commitment_unit: null, commitment_conditions: null, limitations: null, ...r });
const ev = (e) => ({ field_name: '*', claim_text: 'Synthetic statement.', support_relation: 'supports', source_url: 'https://source.example/page', source_locator: 'Section 1', source_publisher: 'Synthetic publisher', source_role: 'provider', source_publication_date: null, observed_at: D, checked_at: D, claim_scope: 'Synthetic scope', evidence_kind: 'provider_claim', related_record_refs: [], supersedes_evidence_id: null, limitations: null, ...e });

// The responsibilities shared by the purchase and RaaS fixtures: the customer operates, the provider maintains.
const sharedScope = (v, slug, owner) => [
  resp({ responsibility_id: `orp_${slug}_own`, offer_version_id: v, activity: 'asset_ownership', party_role: owner, inclusion_status: 'included' }),
  resp({ responsibility_id: `orp_${slug}_op`, offer_version_id: v, activity: 'day_to_day_operation', party_role: 'customer', inclusion_status: 'included' }),
  resp({ responsibility_id: `orp_${slug}_sup`, offer_version_id: v, activity: 'supervision', party_role: 'customer', inclusion_status: 'included' }),
  resp({ responsibility_id: `orp_${slug}_exc`, offer_version_id: v, activity: 'exception_handling', party_role: 'customer', inclusion_status: 'included' }),
  resp({ responsibility_id: `orp_${slug}_mnt`, offer_version_id: v, activity: 'maintenance', party_role: 'provider', inclusion_status: 'included' }),
  resp({ responsibility_id: `orp_${slug}_prt`, offer_version_id: v, activity: 'parts', party_role: 'provider', inclusion_status: 'included' }),
  resp({ responsibility_id: `orp_${slug}_sw`, offer_version_id: v, activity: 'software', party_role: 'provider', inclusion_status: 'included' }),
  resp({ responsibility_id: `orp_${slug}_chg`, offer_version_id: v, activity: 'charging', party_role: 'customer', inclusion_status: 'included' }),
  resp({ responsibility_id: `orp_${slug}_acc`, offer_version_id: v, activity: 'acceptance_rework', party_role: 'customer', inclusion_status: 'not_applicable' }),
];
const evFor = (rows, v, kind = 'responsibility') => rows.map((r) => ev({ evidence_id: `oev_${r.responsibility_id ?? r.charge_id}`, offer_version_id: v, subject_type: kind, subject_id: r.responsibility_id ?? r.charge_id }));

export function syntheticRecords() {
  const offers = [];
  const charges = [];
  const responsibilities = [];
  const evidence = [];
  const add = (o, cs = [], rs = [], es = []) => {
    offers.push(offer(o));
    charges.push(...cs.map(charge));
    responsibilities.push(...rs);
    evidence.push(ev({ evidence_id: `oev_${o.offer_version_id}`, offer_version_id: o.offer_version_id, subject_type: 'offer', subject_id: o.offer_version_id }), ...evFor(cs, o.offer_version_id, 'charge'), ...evFor(rs.filter((r) => r.inclusion_status !== 'unknown'), o.offer_version_id), ...es.map(ev));
  };
  // 1. Buy two inspection robots (exact model), annual maintenance plan.
  let v = 'ofv_synth_purchase_v1';
  let rs = sharedScope(v, 'pur', 'customer');
  add({ offer_id: 'off_synth_purchase', offer_version_id: v, title: 'Buy the Acme Inspector (synthetic)', ...ACME, modality: 'equipment_purchase', modality_label: 'Purchase', model_refs: [{ kind: 'other_robot_model', id: 'OR-M-SYNTH-INSPECTOR', scope: 'exact_model' }], model_scope: 'exact_model', configuration_notes: null },
    [{ charge_id: 'och_pur_unit', offer_version_id: v, charge_kind: 'equipment', amount: 40000, currency: 'EUR', billing_unit: 'equipment_unit', billing_period: 'one_time' },
      { charge_id: 'och_pur_plan', offer_version_id: v, charge_kind: 'recurring_access', description: 'Maintenance, parts and software plan', amount: 4000, currency: 'EUR', billing_unit: 'equipment_unit', billing_period: 'annual', covers_responsibility_ids: ['orp_pur_mnt', 'orp_pur_prt', 'orp_pur_sw'] },
      { charge_id: 'och_pur_support', offer_version_id: v, charge_kind: 'optional_support', description: 'Optional on-site support days', amount: 900, currency: 'EUR', billing_unit: 'project', billing_period: 'one_time' }], rs);
  // 2. Same OEM, the same robot as RaaS: a distinct offer, not a "mixed" one.
  v = 'ofv_synth_raas_v1';
  rs = sharedScope(v, 'raas', 'provider');
  add({ offer_id: 'off_synth_raas', offer_version_id: v, title: 'Acme Inspector as a service (synthetic)', ...ACME, modality: 'raas', modality_label: 'Robot subscription', model_refs: [{ kind: 'other_robot_model', id: 'OR-M-SYNTH-INSPECTOR', scope: 'exact_model' }], model_scope: 'exact_model', configuration_notes: null, minimum_term_months: 12 },
    [{ charge_id: 'och_raas_month', offer_version_id: v, charge_kind: 'recurring_access', amount: 1500, currency: 'EUR', billing_unit: 'robot_month', billing_period: 'monthly', covers_responsibility_ids: ['orp_raas_mnt', 'orp_raas_prt', 'orp_raas_sw'] },
      { charge_id: 'och_raas_setup', offer_version_id: v, charge_kind: 'setup', amount: 2000, currency: 'EUR', billing_unit: 'project', billing_period: 'one_time' },
      { charge_id: 'och_raas_deposit', offer_version_id: v, charge_kind: 'refundable_deposit', amount: 3000, currency: 'EUR', billing_unit: 'project', billing_period: 'one_time', refundable: true, refund_conditions: 'Returned at the end of the term if the robot is undamaged.' }], rs);
  // 3. A robot-delivered inspection service: hardware undisclosed, the provider operates, priced per accepted round.
  v = 'ofv_synth_managed_v1';
  const managedScope = [
    resp({ responsibility_id: 'orp_man_own', offer_version_id: v, activity: 'asset_ownership', party_role: 'provider', inclusion_status: 'included' }),
    ...['day_to_day_operation', 'supervision', 'exception_handling', 'maintenance', 'parts', 'software', 'charging'].map((a) => resp({ responsibility_id: `orp_man_${a}`, offer_version_id: v, activity: a, party_role: 'provider', inclusion_status: 'included' })),
    resp({ responsibility_id: 'orp_man_acc', offer_version_id: v, activity: 'acceptance_rework', party_role: 'provider', inclusion_status: 'included' }),
    resp({ responsibility_id: 'orp_man_support', offer_version_id: v, activity: 'support', party_role: 'provider', inclusion_status: 'included', commitment_kind: 'response_time', commitment_value: 4, commitment_unit: 'hours', commitment_conditions: 'Business days, as the contract states' }),
  ];
  add({ offer_id: 'off_synth_managed', offer_version_id: v, title: 'Beta robot inspection rounds (synthetic)', ...BETA, modality: 'robotized_service', modality_label: 'Inspection as a service', deliverable: 'Inspection reports per round', acceptance_criteria: 'A round is accepted when every listed checkpoint has a readable image.', minimum_term_months: 6, territories: ['DE'], customer_inputs: ['Checkpoint list', 'Site access'] },
    [{ charge_id: 'och_man_round', offer_version_id: v, charge_kind: 'usage', amount: 12, currency: 'EUR', billing_unit: 'accepted_inspection', unit_definition: 'One round with every listed checkpoint imaged', billing_period: 'monthly', minimum_charge_amount: 1000, covers_responsibility_ids: managedScope.filter((r) => r.activity !== 'asset_ownership').map((r) => r.responsibility_id) }], managedScope,
    [{ evidence_id: 'oev_man_sla', offer_version_id: v, subject_type: 'responsibility', subject_id: 'orp_man_support', field_name: 'commitment_value', claim_text: 'Response within four business hours.', source_role: 'contractual_document', evidence_kind: 'contract_document' }]);
  // 4. Another inspection service whose acceptance unit differs: never a successful cost comparison with 3.
  v = 'ofv_synth_patrol_v1';
  const patrolScope = ['asset_ownership', 'day_to_day_operation', 'supervision', 'exception_handling', 'maintenance', 'parts', 'software', 'charging', 'acceptance_rework'].map((a) => resp({ responsibility_id: `orp_pat_${a}`, offer_version_id: v, activity: a, party_role: 'provider', inclusion_status: 'included' }));
  add({ offer_id: 'off_synth_patrol', offer_version_id: v, title: 'Gamma patrol inspections (synthetic)', ...GAMMA, modality: 'robotized_service', modality_label: 'Patrol service', deliverable: 'Anomaly list per patrol', acceptance_criteria: 'A patrol is accepted when the route is completed.', territories: [], territory_basis: 'not_established' },
    [{ charge_id: 'och_pat_round', offer_version_id: v, charge_kind: 'usage', amount: 10, currency: 'EUR', billing_unit: 'accepted_inspection', unit_definition: 'One completed patrol route', billing_period: 'per_use', covers_responsibility_ids: patrolScope.map((r) => r.responsibility_id) }], patrolScope);
  // 5. Rental with a starting price in another currency, territory from documented projects only.
  v = 'ofv_synth_rental_v1';
  add({ offer_id: 'off_synth_rental', offer_version_id: v, title: 'Delta inspection robot rental (synthetic)', ...DELTA, modality: 'equipment_rental', modality_label: 'Short-term rental', model_refs: [{ kind: 'other_robot_model', id: 'OR-M-SYNTH-INSPECTOR', scope: 'model_family', note: 'Generation not stated' }], model_scope: 'model_family', configuration_notes: 'The source names the Inspector line without a generation.', territories: ['US'], territory_basis: 'documented_projects' },
    [{ charge_id: 'och_ren_month', offer_version_id: v, charge_kind: 'recurring_access', price_status: 'from', amount: 2500, currency: 'USD', billing_unit: 'system_month', billing_period: 'monthly' }],
    [resp({ responsibility_id: 'orp_ren_op', offer_version_id: v, activity: 'day_to_day_operation', party_role: 'unknown', inclusion_status: 'unknown' })]);
  // 6. Quote only; the public price was looked for and not found in the sources read.
  v = 'ofv_synth_quote_v1';
  add({ offer_id: 'off_synth_quote', offer_version_id: v, title: 'Acme fleet programme (synthetic)', ...ACME, modality: 'mixed', modality_label: 'Fleet programme', offer_status: 'enquiry_only', enquiry_url: 'https://acme-robots.example/contact' },
    [{ charge_id: 'och_quo_all', offer_version_id: v, charge_kind: 'other', price_status: 'not_disclosed', billing_unit: 'not_established', billing_period: 'not_established', tax_basis: 'unknown' }], [],
    [{ evidence_id: 'oev_quo_obs', offer_version_id: v, subject_type: 'charge', subject_id: 'och_quo_all', field_name: 'price_status', claim_text: 'No public price on the product and pricing pages read.', source_role: 'provider', evidence_kind: 'research_observation', claim_scope: 'Product page and pricing page, read on 2026-12-02' }]);
  // 7. A revised offer: v1 advertised, v2 withdrawn; both kept.
  for (const [n, status] of [[1, 'provider_advertised'], [2, 'withdrawn']]) {
    v = `ofv_synth_legacy_v${n}`;
    add({ offer_id: 'off_synth_legacy', offer_version_id: v, title: 'Legacy inspection lease (synthetic)', ...DELTA, modality: 'equipment_rental', modality_label: 'Lease', offer_status: status, recorded_at: n === 1 ? '2026-11-01' : D, last_checked_at: D });
  }
  // 8. A draft: never in the snapshot.
  v = 'ofv_synth_draft_v1';
  add({ offer_id: 'off_synth_draft', offer_version_id: v, title: 'Draft offer (synthetic)', ...GAMMA, modality: 'unknown', modality_label: 'Unknown', review_state: 'draft' });
  return { offers, charges, responsibilities, evidence };
}

// As a workbook export: exact tab titles -> rows with the header first; lists as JSON text, like the native cells.
export function syntheticWorkbook(records = syntheticRecords()) {
  const cell = (v) => (v === null || v === undefined ? '' : Array.isArray(v) ? JSON.stringify(v) : v);
  return Object.fromEntries(Object.entries(TABS).map(([k, title]) => [title, [HEADERS[k], ...records[k].map((r) => HEADERS[k].map((h) => cell(r[h])))]]));
}
