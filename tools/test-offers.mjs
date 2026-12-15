// Commercial offers (contract 1.0.0): validator, snapshot, service and pages. Semantic fixtures are SYNTHETIC
// (tools/fixtures/commercial-offers/synthetic.mjs, never published); the committed snapshot is checked as it is.
//   node --no-warnings --test tools/test-offers.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { buildOffersSnapshot, immutabilityProblems, offersProblems, readOffers, snapshotProblems } from '../server/src/offers/atlas.js';
import { OfferInputError, compareOffers, currentVersion, findOffers, getOffer, offerChanges, offerIndex } from '../server/src/offers/service.js';
import { syntheticRecords, syntheticWorkbook } from './fixtures/commercial-offers/synthetic.mjs';
import { checkOffersSnapshot, offerReferences, offersFromExport, readOffersSnapshot } from './export-offers.mjs';
import { offersModel, renderOfferPage, renderOffersIndex } from './offers-view.mjs';

const root = new URL('../', import.meta.url);
const read = (p) => readFileSync(new URL(p, root), 'utf8');
const AT = '2026-12-02T10:00:00.000Z';
const TASK = 'task_plant_inspection_rounds_v1';
const tabs = (rec = syntheticRecords()) => readOffers(syntheticWorkbook(rec));
const snap = (rec) => buildOffersSnapshot(tabs(rec), { exportedAt: AT });
const ix = (rec) => offerIndex(snap(rec));
const problems = (mutate, opts = {}) => { const rec = syntheticRecords(); mutate(rec); return offersProblems(tabs(rec), { exportedAt: AT, ...opts }).join('\n'); };
const find = (rec, k, id) => rec[k].find((r) => Object.values(r)[0] === id || r.offer_version_id === id && k === 'offers');

test('the synthetic workbook is valid and drafts never reach the snapshot', () => {
  assert.deepEqual(offersProblems(tabs(), { exportedAt: AT }), []);
  const s = snap();
  assert.deepEqual(snapshotProblems(s), []);
  assert.ok(!s.offers.some((o) => o.review_state === 'draft'));
  assert.ok(!s.evidence.some((e) => e.offer_version_id === 'ofv_synth_draft_v1'), 'children of a draft stay out too');
});

test('strict ids, headers and references', () => {
  assert.match(problems((r) => { r.offers[0].offer_id = 'offer-1'; }), /offer_id must be off_<slug>/);
  assert.match(problems((r) => { r.offers[0].offer_version_id = 'ofv_other_v1'; }), /does not belong to off_synth_purchase/);
  assert.match(problems((r) => { r.charges[0].offer_version_id = 'ofv_missing_v1'; }), /is not an offer version/);
  assert.match(problems((r) => { r.charges.push({ ...r.charges[0] }); }), /duplicate charge_id/);
  assert.match(problems((r) => { r.offers.find((o) => o.offer_version_id === 'ofv_synth_legacy_v2').offer_version_id = 'ofv_synth_legacy_v3'; }), /versions must run v1, v2/);
  const wb = syntheticWorkbook();
  wb['Offer Charges'][0] = [...wb['Offer Charges'][0].slice(0, -1), 'notes'];
  assert.match(readOffers(wb).problems.join('\n'), /header row must be exactly 21 columns/);
  delete wb['Offer Evidence'];
  assert.match(readOffers(wb).problems.join('\n'), /Offer Evidence tab is absent/);
  assert.equal(readOffers({}).absent, true, 'a workbook without the tabs is not an error elsewhere');
  // References resolve against the site's public data.
  const refs = { otherProviders: new Map([['OR-P-ACME', { name: 'Acme', url: 'https://acme.example/' }]]), integrators: new Map(), otherModels: new Set(), humanoids: new Set([1]), commercialLinks: new Set(), otherCases: new Set(), deploymentCases: new Set() };
  const withRefs = (m) => problems(m, { refs });
  assert.match(withRefs((r) => { r.offers[0].provider_ref = 'other_provider:OR-P-NOPE'; }), /not a published Other Robots provider/);
  assert.match(withRefs((r) => { r.offers[0].provider_ref = 'other_provider:OR-P-ACME'; }), /disagree with other_provider:OR-P-ACME/);
  assert.match(withRefs(() => {}), /OR-M-SYNTH-INSPECTOR is not a published Other Robots model/);
  assert.match(problems((r) => { r.offers[0].provider_ref = 'organisation_url:https://acme-robots.example/about'; }), /canonical https homepage/);
  assert.match(problems((r) => { r.offers[1].provider_name = 'Acme Robots Ltd'; }), /has another provider_name or provider_url/);
  assert.match(problems((r) => { r.evidence[0].related_record_refs = ['made_up:1']; }), /related ref/);
});

test('unknown amounts are never zero; ranges, from-prices, currency and units are checked', () => {
  assert.match(problems((r) => { r.charges.find((c) => c.price_status === 'not_disclosed').amount = 0; }), /has no amount \(an unknown price is never a number\)/);
  assert.match(problems((r) => { r.charges[0].currency = null; }), /needs its ISO 4217 currency/);
  assert.match(problems((r) => { r.charges[0].currency = 'euro'; }), /ISO 4217 code/);
  assert.match(problems((r) => { const c = r.charges[0]; c.price_status = 'range'; c.amount_max = 10; }), /range needs amount_max above amount/);
  assert.match(problems((r) => { r.charges[0].amount_max = 50000; }), /amount_max belongs to a range/);
  assert.match(problems((r) => { const c = r.charges.find((x) => x.charge_id === 'och_man_round'); c.unit_definition = null; }), /needs unit_definition/);
  assert.equal(problems((r) => { const c = r.charges.find((x) => x.price_status === 'not_disclosed'); c.currency = 'USD'; }), '', 'a currency the source states may stand without an amount');
  assert.match(problems((r) => { r.evidence = r.evidence.filter((e) => e.evidence_id !== 'oev_quo_obs'); }), /not_disclosed needs a research_observation/);
});

test('minimums, deposits and included work: a floor is not a fee, a deposit is not a cost, nothing is counted twice', () => {
  assert.match(problems((r) => { r.charges.find((c) => c.charge_id === 'och_raas_deposit').refundable = null; }), /refundable_deposit has refundable true/);
  assert.match(problems((r) => { r.charges.find((c) => c.charge_id === 'och_raas_setup').covers_responsibility_ids = ['orp_raas_mnt']; }), /already paid by och_raas_month; an included activity is not counted twice/);
  assert.match(problems((r) => { r.charges.find((c) => c.charge_id === 'och_raas_setup').covers_responsibility_ids = ['orp_pur_mnt']; }), /covers orp_pur_mnt of another version/);
  const c = compareOffers(ix(), { offers: ['off_synth_purchase', 'off_synth_raas'], task: TASK, territory: 'DE', period_months: 36, robots: 2 });
  const raas = c.offers[1].economics.supplier_charges;
  assert.equal(raas.refundable_deposits_not_counted.length, 1);
  assert.equal(c.offers[0].economics.supplier_charges.optional_not_counted.length, 1);
  assert.equal(raas.subtotal, 110000, 'supplier charges: 1,500 × 2 robots × 36 months + 2,000 setup; the deposit is listed, not added');
  const m = compareOffers(ix(), { offers: ['off_synth_managed', 'off_synth_patrol'], period_months: 12, output_quantity: 600, output_unit: 'accepted_inspection' });
  const comp = m.offers[0].economics.supplier_charges.known_components[0];
  assert.equal(comp.computed, 12000, '50 rounds a month × 12 = 600 per month, below the 1,000 minimum, so the floor applies');
});

test('exact model vs family, undisclosed hardware, supplier roles and coverage are not inferred', () => {
  assert.match(problems((r) => { r.offers[0].model_scope = 'exact_model'; r.offers[0].model_refs = [{ kind: 'other_robot_model', id: 'OR-M-X', scope: 'model_family' }]; }), /exact_model needs exact_model refs only/);
  assert.match(problems((r) => { r.offers.find((o) => o.offer_id === 'off_synth_managed').model_refs = [{ kind: 'other_robot_model', id: 'OR-M-X', scope: 'exact_model' }]; }), /cannot list model refs/);
  assert.match(problems((r) => { r.offers.find((o) => o.offer_id === 'off_synth_rental').configuration_notes = null; }), /configuration_notes must state/);
  assert.match(problems((r) => { r.offers[0].territory_basis = 'not_established'; }), /cannot list territories/);
  const x = ix();
  const f = findOffers(x, { territory: 'US' });
  assert.equal(f.offers.find((o) => o.offer_id === 'off_synth_rental')?.territory_match, 'project_country_only', 'a documented project is not coverage');
  assert.equal(findOffers(x, { territory: 'FR' }).offers.find((o) => o.offer_id === 'off_synth_patrol').territory_match, 'not_established', 'unknown is kept, not excluded');
  assert.equal(findOffers(x, { territory: 'ES' }).excluded.outside_stated_territory > 0, true);
  const model = findOffers(x, { model: 'other_robot_model:OR-M-SYNTH-INSPECTOR' });
  assert.deepEqual(model.offers.map((o) => [o.offer_id, o.model_match]), [['off_synth_purchase', 'exact_model'], ['off_synth_raas', 'exact_model'], ['off_synth_rental', 'model_family']]);
  assert.ok(model.excluded.model_not_listed > 0, 'undisclosed hardware is counted, never matched to a model');
  // One OEM, two distinct offers; RaaS does not imply provider operation.
  assert.deepEqual(findOffers(x, { provider: 'organisation_url:https://acme-robots.example/' }).offers.map((o) => o.modality), ['equipment_purchase', 'mixed', 'raas']);
  assert.equal(getOffer(x, 'off_synth_raas').summary.day_to_day_operation.party_role, 'customer');
  assert.equal(findOffers(x, { operation: 'provider' }).offers.every((o) => o.modality === 'robotized_service'), true);
});

test('comparisons: supplier charge subtotals are not customer costs; decision comparability is never claimed', () => {
  const x = ix();
  // Purchase and RaaS of the same robot, same task: supplier subtotals compare, the customer cost does not.
  const ok = compareOffers(x, { offers: ['off_synth_purchase', 'off_synth_raas'], task: TASK, territory: 'DE', period_months: 36, robots: 2 });
  assert.equal(ok.charge_comparability.comparable, true);
  assert.deepEqual(ok.offers.map((o) => o.economics.supplier_charges.subtotal), [104000, 110000]);
  assert.ok(ok.offers.every((o) => o.economics.total_customer_cost === null), 'the customer cost is never computed');
  assert.equal(ok.decision_comparability.comparable, false);
  for (const r of ['total_customer_cost_not_modelled', 'customer_retained_costs_not_modelled', 'acceptance_or_workload_equivalence_not_established']) assert.ok(ok.decision_comparability.reasons.includes(r), r);
  assert.deepEqual(ok.offers[0].economics.customer_retained_costs.map((r) => r.activity), ['asset_ownership', 'day_to_day_operation', 'supervision', 'exception_handling', 'charging'], 'the customer operates, supervises, handles exceptions and charges: costs not modelled, never zero');
  assert.ok(ok.offers[0].economics.customer_retained_costs.every((r) => r.reason === 'customer_retained_cost_not_modelled'));
  assert.match(ok.decision_comparability.notes[0], /asset_ownership_differs/);
  assert.ok(!('winner' in ok) && !ok.offers.some((o) => 'rank' in o));
  // Without the caller's task nothing is comparable.
  const noTask = compareOffers(x, { offers: ['off_synth_purchase', 'off_synth_raas'], period_months: 36, robots: 2 });
  assert.equal(noTask.charge_comparability.comparable, false);
  assert.ok(noTask.charge_comparability.reasons.includes('task_not_supplied'));
  assert.ok(noTask.offers.every((o) => o.economics.supplier_charges.subtotal === null));
  assert.equal(noTask.offers[0].economics.supplier_charges.status, 'complete', 'components stay useful');
  // An unknown minimum commitment on a rental or RaaS blocks both comparabilities.
  const rec = syntheticRecords();
  rec.offers.find((o) => o.offer_id === 'off_synth_raas').minimum_term_months = null;
  const noTerm = compareOffers(ix(rec), { offers: ['off_synth_purchase', 'off_synth_raas'], task: TASK, period_months: 36, robots: 2 });
  assert.ok(noTerm.charge_comparability.reasons.includes('minimum_commitment_unknown:off_synth_raas'));
  assert.ok(noTerm.decision_comparability.reasons.includes('minimum_commitment_unknown:off_synth_raas'));
  // A managed service: the provider operates and accepts; still no customer total.
  const svc = compareOffers(x, { offers: ['off_synth_raas', 'off_synth_managed'], task: TASK, period_months: 12, robots: 2, output_quantity: 1200, output_unit: 'accepted_inspection' });
  assert.equal(svc.offers[1].economics.supplier_charges.status, 'complete');
  assert.ok(!svc.offers[1].economics.customer_retained_costs.some((r) => r.activity === 'day_to_day_operation'), 'the provider operates the managed service');
  assert.ok(svc.decision_comparability.reasons.includes('scope_differs:day_to_day_operation'));
  assert.equal(svc.decision_comparability.comparable, false);
  // 'excluded' is outside the supplier's package, not free for the customer: still a retained cost, never zero.
  // Only not_applicable (the activity does not arise) leaves it out.
  const ex = syntheticRecords();
  ex.responsibilities.find((r) => r.responsibility_id === 'orp_pur_op').inclusion_status = 'excluded';
  const exCmp = compareOffers(ix(ex), { offers: ['off_synth_purchase', 'off_synth_raas'], task: TASK, period_months: 36, robots: 2 });
  const exOp = exCmp.offers[0].economics.customer_retained_costs.find((r) => r.activity === 'day_to_day_operation');
  assert.deepEqual(exOp, { activity: 'day_to_day_operation', party_role: 'customer', inclusion_status: 'excluded', reason: 'customer_retained_cost_not_modelled' });
  assert.ok(exCmp.decision_comparability.reasons.includes('customer_retained_costs_not_modelled'));
  assert.equal(exCmp.offers[0].economics.total_customer_cost, null);
  ex.responsibilities.find((r) => r.responsibility_id === 'orp_pur_op').inclusion_status = 'not_applicable';
  const naCmp = compareOffers(ix(ex), { offers: ['off_synth_purchase', 'off_synth_raas'], task: TASK, period_months: 36, robots: 2 });
  assert.ok(!naCmp.offers[0].economics.customer_retained_costs.some((r) => r.activity === 'day_to_day_operation'), 'not_applicable is not a retained cost');
  const insp = compareOffers(x, { offers: ['off_synth_managed', 'off_synth_patrol'], task: TASK, period_months: 12, output_quantity: 1200, output_unit: 'accepted_inspection' });
  assert.ok(insp.charge_comparability.reasons.includes('acceptance_definitions_differ'), 'an accepted round is not an accepted patrol');
  assert.ok(insp.offers.every((o) => o.economics.supplier_charges.subtotal === null));
  const currencies = compareOffers(x, { offers: ['off_synth_raas', 'off_synth_rental'], task: TASK, period_months: 12, robots: 1 });
  assert.equal(currencies.offers[1].economics.supplier_charges.status, 'not_estimable', 'a starting price alone gives no charge');
  assert.deepEqual(currencies.offers[1].economics.supplier_charges.missing.map((m) => m.reason).slice(0, 1), ['starting_price_only']);
  const missingInput = compareOffers(x, { offers: ['off_synth_purchase', 'off_synth_raas'], task: TASK });
  assert.ok(missingInput.offers[0].economics.supplier_charges.missing.some((m) => m.reason === 'robots_required'), 'missing request inputs are named');
  const term = compareOffers(x, { offers: ['off_synth_purchase', 'off_synth_raas'], task: TASK, period_months: 6, robots: 1 });
  assert.ok(term.offers[1].economics.supplier_charges.missing.some((m) => m.reason === 'minimum_term_longer_than_period'));
  const quote = compareOffers(x, { offers: ['off_synth_quote', 'off_synth_raas'], task: TASK, period_months: 12, robots: 1 });
  assert.equal(quote.offers[0].economics.supplier_charges.status, 'not_estimable');
});

test('validity windows are disclosed against an as-of date; no window is not proof of anything', () => {
  const rec = syntheticRecords();
  rec.offers.find((o) => o.offer_id === 'off_synth_raas').valid_to = '2026-06-30';
  rec.offers.find((o) => o.offer_id === 'off_synth_purchase').valid_from = '2026-12-31';
  const x = ix(rec);
  const f = findOffers(x, {});
  assert.equal(f.as_of, '2026-12-02', 'default: the snapshot date');
  const by = Object.fromEntries(f.offers.map((o) => [o.offer_id, o.validity]));
  assert.equal(by.off_synth_raas, 'expired');
  assert.equal(by.off_synth_purchase, 'not_yet_valid');
  assert.equal(by.off_synth_managed, 'no_validity_stated');
  assert.equal(f.validity_counts.expired, 1);
  assert.equal(findOffers(x, { as_of: '2026-05-01' }).offers.find((o) => o.offer_id === 'off_synth_raas').validity, 'current');
  const c = compareOffers(x, { offers: ['off_synth_purchase', 'off_synth_raas'], task: TASK, period_months: 36, robots: 2 });
  assert.ok(c.charge_comparability.reasons.includes('validity_expired:off_synth_raas'));
  assert.ok(c.charge_comparability.reasons.includes('validity_not_yet_valid:off_synth_purchase'));
});

test('commitments are promises, not measurements; sources and limits travel with every record', () => {
  assert.match(problems((r) => { r.evidence.find((e) => e.evidence_id === 'oev_man_sla').evidence_kind = 'measured_result'; }), /not by a measured result/);
  assert.match(problems((r) => { r.evidence = r.evidence.filter((e) => e.subject_id !== 'orp_man_support'); }), /its commitment has no evidence/);
  assert.match(problems((r) => { r.evidence = r.evidence.filter((e) => e.subject_id !== 'och_pur_unit'); }), /no evidence row supports this charge/);
  assert.match(problems((r) => { r.evidence[0].field_name = 'colour'; }), /is not a field of a offer/);
  assert.match(problems((r) => { r.evidence[0].source_url = 'http://insecure.example/x'; }), /public https URL/);
  assert.match(problems((r) => { r.evidence[0].supersedes_evidence_id = r.evidence[0].evidence_id; }), /supersedes itself/);
  assert.match(problems((r) => { r.evidence[0].supersedes_evidence_id = r.evidence[1].evidence_id; r.evidence[1].supersedes_evidence_id = r.evidence[0].evidence_id; }), /supersession cycle/);
  const o = getOffer(ix(), 'off_synth_managed');
  assert.ok(o.evidence.every((e) => e.source_url && e.checked_at && e.claim_scope));
  assert.match(o.note, /promises of the provider, not measured performance/);
});

test('history: product time is never invented, versions are immutable and superseded versions stay', () => {
  const x = ix();
  const ch = offerChanges(x, { basis: 'published' });
  assert.equal(ch.total, 0, 'no version is dated by publication before a verified release');
  assert.equal(offerChanges(x, {}).changes.find((c) => c.offer_version_id === 'ofv_synth_legacy_v2').change, 'withdrawn');
  assert.equal(getOffer(x, 'off_synth_legacy').history.length, 2);
  assert.equal(findOffers(x, {}).excluded.withdrawn, 1, 'withdrawn offers are excluded by default and counted');
  assert.ok(findOffers(x, { include_withdrawn: true }).offers.some((o) => o.offer_id === 'off_synth_legacy'));
  const before = snap();
  const stamped = syntheticRecords();
  stamped.offers.forEach((o) => { if (o.review_state !== 'draft') { o.first_published_at = '2026-12-02T14:00:00Z'; o.review_state = 'published'; } });
  assert.deepEqual(immutabilityProblems(before, snap(stamped)), [], 'stamping a verified release is allowed');
  const edited = syntheticRecords();
  edited.offers[0].title = 'Changed title';
  assert.match(immutabilityProblems(before, snap(edited)).join('\n'), /title changed; record a new version/);
  const removed = syntheticRecords();
  removed.offers = removed.offers.filter((o) => o.offer_version_id !== 'ofv_synth_legacy_v1');
  assert.match(immutabilityProblems(before, buildOffersSnapshot({ ...tabs(removed), offers: tabs(removed).offers }, { exportedAt: AT })).join('\n'), /removed/);
  assert.match(problems((r) => { r.offers[0].first_published_at = '2026-12-03'; }), /after the export date/);
  assert.match(problems((r) => { r.offers.find((o) => o.review_state === 'draft').first_published_at = '2026-12-01'; }), /a draft is never published/);
});

test('unsupported inputs are errors, never silently ignored', () => {
  const x = ix();
  const err = (fn) => { try { fn(); } catch (e) { return e instanceof OfferInputError ? e.code : 'other'; } return null; };
  assert.equal(err(() => findOffers(x, { colour: 'red' })), 'unsupported_parameter');
  assert.equal(err(() => findOffers(x, { task: 'inspect' })), 'invalid_parameter');
  assert.equal(err(() => findOffers(x, { territory: 'Germany' })), 'invalid_parameter');
  assert.equal(err(() => findOffers(x, { limit: 51 })), 'invalid_parameter');
  assert.equal(err(() => compareOffers(x, { offers: ['off_synth_raas'] })), 'invalid_parameter');
  assert.equal(err(() => compareOffers(x, { offers: ['off_synth_raas', 'off_synth_raas'] })), 'invalid_parameter');
  assert.equal(err(() => compareOffers(x, { offers: ['off_synth_raas', 'off_synth_purchase'], output_quantity: 5 })), 'invalid_parameter');
  assert.equal(err(() => getOffer(x, 'off_nope')), 'not_found');
  assert.equal(err(() => offerChanges(x, { since: 'yesterday' })), 'invalid_parameter');
  assert.equal(err(() => offerChanges(x, { since: '2026-02-31' })), 'invalid_parameter', 'a calendar date that does not exist');
  assert.equal(err(() => findOffers(x, { as_of: '2026-13-01' })), 'invalid_parameter');
});

// ---------- the committed snapshot (the real master batch) ----------
// Native readbacks, oldest first. The last one is the current source of the committed snapshot; the earlier ones stay
// as history and must keep producing their releases (Codex, 2 Dec 2026).
const BATCH2 = 'ops/commercial-offers/2026-12-02-batch2';
const BATCH3 = 'ops/commercial-offers/2026-12-02-batch3';
const BATCH4 = 'ops/commercial-offers/2026-12-02-batch4';
const BATCH3_FINAL_CONTENT = 'b56a5990690de685adc64b66dcd416a1bb1c2d35916e85075e1f3191a00f511d';
const BATCH4_REVIEWED_CONTENT = 'ab79b6d8bfbbd54602e4f62f4d6e64949e2497d8f94fa3061bbc924a8cf6ed1f';
const BATCH2_PUBLISHED_CONTENT = '812e2b3f0df9ae568cdd7aaab6e5af6bd2d8074f344022d251a83bb976067162';
const PUBLICATION_CONTENT = 'cb9d45bcb9a1539f5c7ba2d85b4241ea891d883b2c51cc847d8691b5bff48229';
test('historical offer releases reconcile to their receipted native readbacks', async () => {
  const { createHash } = await import('node:crypto');
  // The fourth batch's publication readback and the older snapshots retain their original release times.
  const pub4 = JSON.parse(read(`${BATCH4}/publication-receipt.json`));
  assert.equal(pub4.current_native_readback, 'publication-master-batch.json');
  assert.equal(pub4.historical_reviewed_readback, 'master-batch.json');
  const rawPub4 = read(`${BATCH4}/publication-master-batch.json`);
  assert.equal(createHash('sha256').update(rawPub4).digest('hex'), pub4.values_sha256, 'the readback file is the receipted one');
  const s = offersFromExport(JSON.parse(rawPub4), { exportedAt: new Date(pub4.checked_at).toISOString(), previous: null });
  assert.deepEqual(checkOffersSnapshot(s), []);
  assert.equal(s.exported_at, new Date(pub4.checked_at).toISOString(), 'exported at the readback time');
  assert.deepEqual(s.counts, { offers: pub4.counts['Commercial Offers'], charges: pub4.counts['Offer Charges'], responsibilities: pub4.counts['Offer Responsibilities'], evidence: pub4.counts['Offer Evidence'] });
  assert.deepEqual(s.counts, { offers: 39, charges: 54, responsibilities: 343, evidence: 470 });
  assert.equal(new Set(s.offers.map((o) => o.offer_id)).size, pub4.current_offers, 'version rows vs current offers');
  assert.doesNotMatch(JSON.stringify(s), /SYNTHETIC|\.example\//);
  // History: the fourth batch's reviewed readback, exactly the bytes of its receipt.
  const receipt4 = JSON.parse(read(`${BATCH4}/master-readback-receipt.json`));
  assert.equal(receipt4.values_file, 'master-batch.json');
  assert.equal(receipt4.previous_current_source, '../2026-12-02-batch3/publication-master-batch.json');
  const raw4 = read(`${BATCH4}/master-batch.json`);
  assert.equal(createHash('sha256').update(raw4).digest('hex'), receipt4.values_sha256, 'the reviewed readback file is the receipted one');
  // History: the third batch's final publication readback, exactly the bytes of its receipt.
  const pubFinal = JSON.parse(read(`${BATCH3}/publication-receipt.json`));
  assert.equal(pubFinal.current_native_readback, 'publication-master-batch.json');
  assert.equal(pubFinal.historical_reviewed_readback, 'handoff-master-batch.json');
  const rawPubFinal = read(`${BATCH3}/publication-master-batch.json`);
  assert.equal(createHash('sha256').update(rawPubFinal).digest('hex'), pubFinal.values_sha256, 'the readback file is the receipted one');
  const handoff = JSON.parse(read(`${BATCH3}/handoff-receipt.json`));
  assert.equal(handoff.historical_published_readback, 'publication-v1-master-batch.json');
  const rawHandoff = read(`${BATCH3}/handoff-master-batch.json`);
  assert.equal(createHash('sha256').update(rawHandoff).digest('hex'), handoff.values_sha256);
  const receipt3 = JSON.parse(read(`${BATCH3}/native-receipt.json`));
  const raw3 = read(`${BATCH3}/master-batch.json`);
  assert.equal(createHash('sha256').update(raw3).digest('hex'), receipt3.values_sha256);
  const pubReceipt3 = JSON.parse(read(`${BATCH3}/publication-v1-receipt.json`));
  const rawPub3 = read(`${BATCH3}/publication-v1-master-batch.json`);
  assert.equal(createHash('sha256').update(rawPub3).digest('hex'), pubReceipt3.values_sha256);
  // The second batch's publication readback is the exact bytes of its receipt.
  const pubReceipt2 = JSON.parse(read(`${BATCH2}/publication-receipt.json`));
  assert.equal(pubReceipt2.current_native_readback, 'publication-master-batch.json');
  assert.equal(pubReceipt2.historical_reviewed_readback, 'master-batch.json');
  const rawPub2 = read(`${BATCH2}/publication-master-batch.json`);
  assert.equal(createHash('sha256').update(rawPub2).digest('hex'), pubReceipt2.values_sha256);
  // The reviewed batch-2 readback is the exact bytes of its native receipt and still yields its release.
  const receipt2 = JSON.parse(read(`${BATCH2}/native-receipt.json`));
  const raw2 = read(`${BATCH2}/master-batch.json`);
  assert.equal(createHash('sha256').update(raw2).digest('hex'), receipt2.values_sha256);

  // History: the initial readback still yields the initial release, the publication readback the published one, and
  // each later release follows from the earlier without any immutability violation.
  const receipt = JSON.parse(read('ops/commercial-offers/first-publication-receipt.json'));
  assert.equal(receipt.historical_initial_readback, 'initial-master-batch.json');
  const initial = offersFromExport(JSON.parse(read('ops/commercial-offers/initial-master-batch.json')), { exportedAt: '2026-12-02T07:17:55.000Z', previous: null });
  assert.equal(initial.content_sha256, receipt.initial_content_sha256, 'the historical readback still yields the initial release');
  assert.ok(initial.offers.every((o) => o.first_published_at === null && o.review_state === 'reviewed'));
  const published = offersFromExport(JSON.parse(read(`ops/commercial-offers/${receipt.current_native_readback}`)), { exportedAt: '2026-12-02T07:45:40.000Z', previous: initial });
  assert.equal(published.content_sha256, PUBLICATION_CONTENT, 'the publication readback still yields the published release');
  assert.deepEqual(immutabilityProblems(initial, published), []);
  assert.deepEqual(immutabilityProblems(published, s), []);
  for (const k of ['charges', 'responsibilities', 'evidence']) assert.deepEqual(published[k], initial[k], `${k} unchanged by the publication stamp`);
  const before = new Map(initial.offers.map((o) => [o.offer_version_id, o]));
  for (const o of published.offers) {
    const changed = Object.keys(o).filter((f) => JSON.stringify(o[f]) !== JSON.stringify(before.get(o.offer_version_id)[f]));
    assert.deepEqual(changed, ['first_published_at', 'review_state'], `${o.offer_version_id}: only the publication stamp`);
    assert.equal(o.first_published_at, receipt.first_published_at);
    assert.equal(o.review_state, 'published');
  }
  // The second batch's reviewed release adds ten versions and their records; every earlier record is byte-identical.
  const reviewed2 = offersFromExport(JSON.parse(raw2), { exportedAt: new Date(receipt2.checked_at).toISOString(), previous: published });
  assert.equal(reviewed2.content_sha256, pubReceipt2.initial_release_content_sha256, 'the reviewed batch-2 readback still yields its release');
  const pub2 = offersFromExport(JSON.parse(rawPub2), { exportedAt: new Date(pubReceipt2.readback_at).toISOString(), previous: reviewed2 });
  assert.equal(pub2.content_sha256, BATCH2_PUBLISHED_CONTENT, 'the batch-2 publication readback still yields its release');
  assert.deepEqual(immutabilityProblems(reviewed2, pub2), []);
  assert.deepEqual(immutabilityProblems(pub2, s), []);
  const prior = new Map(published.offers.map((o) => [o.offer_version_id, o]));
  for (const o of published.offers) assert.deepEqual(pub2.offers.find((x) => x.offer_version_id === o.offer_version_id), o, `${o.offer_version_id} unchanged`);
  for (const k of ['charges', 'responsibilities', 'evidence']) assert.deepEqual(pub2[k], reviewed2[k], `${k} identical to the reviewed batch`);
  for (const [k, id] of [['charges', 'charge_id'], ['responsibilities', 'responsibility_id'], ['evidence', 'evidence_id']]) {
    const now = new Map(pub2[k].map((r) => [r[id], r]));
    for (const r of published[k]) assert.deepEqual(now.get(r[id]), r, `${k} ${r[id]} unchanged`);
  }
  const added = reviewed2.offers.filter((o) => !prior.has(o.offer_version_id));
  assert.equal(added.length, 10);
  assert.ok(added.every((o) => o.first_published_at === null && o.review_state === 'reviewed'), 'reviewed before their verified release');
  // The batch-2 publication stamp is metadata only: for the ten new versions only first_published_at (empty -> the
  // verified release) and reviewed -> published; the thirteen earlier versions keep their own timestamp.
  for (const o of added) {
    const now = pub2.offers.find((x) => x.offer_version_id === o.offer_version_id);
    const changed = Object.keys(now).filter((f) => JSON.stringify(now[f]) !== JSON.stringify(o[f]));
    assert.deepEqual(changed, ['first_published_at', 'review_state'], `${o.offer_version_id}: only the publication stamp`);
    assert.equal(now.first_published_at, pubReceipt2.first_published_at);
    assert.equal(now.review_state, 'published');
  }
  for (const o of published.offers) assert.equal(pub2.offers.find((x) => x.offer_version_id === o.offer_version_id).first_published_at, receipt.first_published_at);

  // The third batch's reviewed release adds eight versions; every batch-2 published record is byte-identical.
  const reviewed3 = offersFromExport(JSON.parse(raw3), { exportedAt: new Date(receipt3.checked_at).toISOString(), previous: pub2 });
  assert.equal(reviewed3.content_sha256, pubReceipt3.initial_release_content_sha256, 'the reviewed batch-3 readback still yields its release');
  assert.deepEqual(immutabilityProblems(pub2, reviewed3), []);
  const prior3 = new Map(pub2.offers.map((o) => [o.offer_version_id, o]));
  for (const o of pub2.offers) assert.deepEqual(reviewed3.offers.find((x) => x.offer_version_id === o.offer_version_id), o, `${o.offer_version_id} unchanged`);
  for (const [k, id] of [['charges', 'charge_id'], ['responsibilities', 'responsibility_id'], ['evidence', 'evidence_id']]) {
    const now = new Map(reviewed3[k].map((r) => [r[id], r]));
    for (const r of pub2[k]) assert.deepEqual(now.get(r[id]), r, `${k} ${r[id]} unchanged`);
  }
  const added3 = reviewed3.offers.filter((o) => !prior3.has(o.offer_version_id));
  assert.equal(added3.length, 8);
  assert.ok(added3.every((o) => o.first_published_at === null && o.review_state === 'reviewed'), 'reviewed before their verified release');
  // The batch-3 v1 publication stamp is metadata only: the eight get first_published_at and reviewed -> published.
  const pub3 = offersFromExport(JSON.parse(rawPub3), { exportedAt: new Date(pubReceipt3.readback_at).toISOString(), previous: reviewed3 });
  assert.deepEqual(immutabilityProblems(reviewed3, pub3), []);
  for (const k of ['charges', 'responsibilities', 'evidence']) assert.deepEqual(pub3[k], reviewed3[k], `${k} unchanged by the batch-3 publication stamp`);
  for (const o of reviewed3.offers) {
    const now = pub3.offers.find((x) => x.offer_version_id === o.offer_version_id);
    const changed = Object.keys(now).filter((f) => JSON.stringify(now[f]) !== JSON.stringify(o[f]));
    if (prior3.has(o.offer_version_id)) { assert.deepEqual(changed, [], `${o.offer_version_id}: earlier version untouched`); continue; }
    assert.deepEqual(changed, ['first_published_at', 'review_state'], `${o.offer_version_id}: only the publication stamp`);
    assert.equal(now.first_published_at, pubReceipt3.first_published_at);
    assert.equal(now.review_state, 'published');
  }
  // The handoff release adds two v2 versions (Serve and Starship) and their records; every v1 record stays as history.
  const hand = offersFromExport(JSON.parse(rawHandoff), { exportedAt: new Date(handoff.checked_at).toISOString(), previous: pub3 });
  assert.equal(hand.content_sha256, pubFinal.public_verification.content_sha256, 'the handoff readback still yields the verified release');
  assert.deepEqual(immutabilityProblems(pub3, hand), []);
  for (const o of pub3.offers) assert.deepEqual(hand.offers.find((x) => x.offer_version_id === o.offer_version_id), o, `${o.offer_version_id} unchanged`);
  for (const [k, id] of [['charges', 'charge_id'], ['responsibilities', 'responsibility_id'], ['evidence', 'evidence_id']]) {
    const now = new Map(hand[k].map((r) => [r[id], r]));
    for (const r of pub3[k]) assert.deepEqual(now.get(r[id]), r, `${k} ${r[id]} unchanged`);
  }
  const added4 = hand.offers.filter((o) => !pub3.offers.some((x) => x.offer_version_id === o.offer_version_id));
  assert.deepEqual(added4.map((o) => o.offer_version_id).sort(), [...handoff.version_ids_added].sort());
  assert.ok(added4.every((o) => o.first_published_at === null && o.review_state === 'reviewed'), 'v2 versions wait for their verified release');
  for (const v of added4) {
    const rs = hand.responsibilities.filter((r) => r.offer_version_id === v.offer_version_id && r.activity === 'day_to_day_operation');
    assert.deepEqual(rs.map((r) => `${r.party_role}/${r.inclusion_status}`).sort(), ['customer/excluded', 'provider/included', 'third_party/excluded'], `${v.offer_version_id}: provider operates; merchant and recipient handoffs are separate`);
  }
  // The final publication stamp is metadata only: for the two v2 versions only first_published_at (empty -> the
  // verified release) and reviewed -> published; the 31 earlier versions and every child record are unchanged.
  const pubF = offersFromExport(JSON.parse(rawPubFinal), { exportedAt: new Date(pubFinal.checked_at).toISOString(), previous: hand });
  assert.equal(pubF.content_sha256, BATCH3_FINAL_CONTENT, 'the batch-3 final readback still yields its verified release');
  assert.equal(new Set(pubF.offers.map((o) => o.offer_id)).size, pubFinal.current_offers);
  assert.deepEqual(immutabilityProblems(hand, pubF), []);
  for (const k of ['charges', 'responsibilities', 'evidence']) assert.deepEqual(pubF[k], hand[k], `${k} unchanged by the final stamp`);
  const stamped = [];
  for (const o of hand.offers) {
    const now = pubF.offers.find((x) => x.offer_version_id === o.offer_version_id);
    const changed = Object.keys(now).filter((f) => JSON.stringify(now[f]) !== JSON.stringify(o[f]));
    if (!changed.length) continue;
    assert.deepEqual(changed, ['first_published_at', 'review_state'], `${o.offer_version_id}: only the publication stamp`);
    assert.equal(now.first_published_at, pubFinal.first_published_at);
    assert.equal(now.review_state, 'published');
    stamped.push(o.offer_version_id);
  }
  assert.deepEqual(stamped.sort(), [...pubFinal.version_ids_published].sort(), 'exactly the two v2 versions are stamped');
  // The fourth batch adds six reviewed versions (Square Robot, Nimble, Machina, Diligent, Bedrock, Ocean Aero) and
  // their records; the 33 earlier versions and every earlier charge, responsibility and evidence row are unchanged.
  const s4 = offersFromExport(JSON.parse(raw4), { exportedAt: new Date(receipt4.checked_at).toISOString(), previous: pubF });
  assert.equal(s4.content_sha256, receipt4.content_sha256);
  assert.equal(s4.content_sha256, pub4.public_verification.content_sha256, 'the reviewed readback still yields the verified release');
  assert.equal(s4.content_sha256, BATCH4_REVIEWED_CONTENT);
  assert.deepEqual(immutabilityProblems(pubF, s4), []);
  for (const o of pubF.offers) assert.deepEqual(s4.offers.find((x) => x.offer_version_id === o.offer_version_id), o, `${o.offer_version_id} unchanged`);
  for (const [k, id] of [['charges', 'charge_id'], ['responsibilities', 'responsibility_id'], ['evidence', 'evidence_id']]) {
    const now = new Map(s4[k].map((r) => [r[id], r]));
    for (const r of pubF[k]) assert.deepEqual(now.get(r[id]), r, `${k} ${r[id]} unchanged`);
  }
  assert.equal(pubF.offers.length, receipt4.previous_versions_unchanged);
  const added6 = s4.offers.filter((o) => !pubF.offers.some((x) => x.offer_version_id === o.offer_version_id));
  assert.deepEqual(added6.map((o) => o.offer_version_id).sort(), [...receipt4.new_version_ids].sort());
  assert.ok(added6.every((o) => o.first_published_at === null && o.review_state === 'reviewed'), 'the six wait for their verified release');
  assert.ok(added6.every((o) => !pubF.offers.some((x) => x.offer_id === o.offer_id)), 'six new offers, not new versions of earlier ones');
  const currentIds = [...offerIndex(s).offers.keys()];
  assert.equal(currentIds.length, 37);
  const cur = currentIds.map((id) => currentVersion(offerIndex(s), id));
  assert.equal(new Set(cur.map((v) => v.provider_ref)).size, 28, 'providers of the current offers');
  assert.equal(new Set(cur.map((v) => v.task_ref)).size, 24, 'distinct tasks of the current offers');
  // The fourth batch's publication stamp is metadata only: for the six new versions only first_published_at (empty ->
  // the verified release) and reviewed -> published; the 33 earlier versions and every child record are unchanged.
  assert.deepEqual(immutabilityProblems(s4, s), []);
  for (const k of ['charges', 'responsibilities', 'evidence']) assert.deepEqual(s[k], s4[k], `${k} unchanged by the batch-4 stamp`);
  const stamped4 = [];
  for (const o of s4.offers) {
    const now = s.offers.find((x) => x.offer_version_id === o.offer_version_id);
    const changed = Object.keys(now).filter((f) => JSON.stringify(now[f]) !== JSON.stringify(o[f]));
    if (!changed.length) continue;
    assert.deepEqual(changed, ['first_published_at', 'review_state'], `${o.offer_version_id}: only the publication stamp`);
    assert.equal(now.first_published_at, pub4.first_published_at);
    assert.equal(now.review_state, 'published');
    stamped4.push(o.offer_version_id);
  }
  assert.deepEqual(stamped4.sort(), [...pub4.version_ids_published].sort(), 'exactly the six new versions are stamped');
  assert.deepEqual(stamped4.sort(), added6.map((o) => o.offer_version_id).sort());
  const ixNow = offerIndex(s);
  assert.equal(findOffers(ixNow, {}).total, 37, 'find_offers lists the 37 current offers');
  for (const v of added4) assert.equal(currentVersion(ixNow, v.offer_id).offer_version_id, v.offer_version_id, `${v.offer_id}: v2 is current`);

  // Publication events: all 39 versions are dated by their verified releases, never by a source or build date.
  const pub = offerChanges(offerIndex(s), { basis: 'published', limit: 100 });
  assert.equal(pub.total, 39);
  assert.equal(pub.versions_without_publication_time, 0);
  const stamps = new Set([receipt.first_published_at, pubReceipt2.first_published_at, pubReceipt3.first_published_at, pubFinal.first_published_at, pub4.first_published_at]);
  assert.ok(pub.changes.every((e) => stamps.has(e.first_published_at) && e.publication_time_known));
  const x = offerIndex(s);
  // Never a customer total and never a decision comparability; a supplier subtotal only when charges are comparable.
  const ids = [...x.offers.keys()];
  for (let i = 0; i + 1 < ids.length; i += 2) {
    const c = compareOffers(x, { offers: [ids[i], ids[i + 1]], task: s.offers.find((o) => o.offer_id === ids[i]).task_ref, period_months: 12, robots: 1 });
    assert.equal(c.decision_comparability.comparable, false);
    assert.ok(c.offers.every((o) => o.economics.total_customer_cost === null));
    if (!c.charge_comparability.comparable) assert.ok(c.offers.every((o) => o.economics.supplier_charges.subtotal === null));
  }
  // Distinct task ids stay distinct.
  assert.ok(new Set(s.offers.map((o) => o.task_ref)).size >= 5);
});

test('the current snapshot matches the verified Motion1 addition and preserves all earlier offers', async () => {
  const { createHash } = await import('node:crypto');
  const dir = 'ops/commercial-offers/2026-12-03-motion1';
  const first = JSON.parse(read(`${dir}/master-readback-receipt.json`));
  const initialRaw = read(`${dir}/master-readback.json`);
  assert.equal(createHash('sha256').update(initialRaw).digest('hex'), first.values_sha256);
  const initial = JSON.parse(initialRaw);
  const receipt = JSON.parse(read(`${dir}/publication-receipt.json`));
  const raw = read(`${dir}/publication-readback.json`);
  assert.equal(createHash('sha256').update(raw).digest('hex'), receipt.values_sha256);
  const delta = JSON.parse(raw);
  const prior = JSON.parse(read(`${BATCH4}/publication-master-batch.json`));
  assert.deepEqual(Object.keys(delta).sort(), Object.keys(prior).sort());
  for (const [tab, rows] of Object.entries(delta)) assert.deepEqual(rows[0], prior[tab][0], tab);
  const values = Object.fromEntries(Object.entries(prior).map(([tab, rows]) => [tab, [...rows, ...delta[tab].slice(1)]]));
  const previous = offersFromExport(prior, { exportedAt: receipt.checked_at, previous: null });
  const current = readOffersSnapshot();
  assert.deepEqual(checkOffersSnapshot(current), []);
  // 15 Dec 2026: 47 evidence rows (oev_b5_*) and 31 last_checked_at dates were added. Without them, every offer is
  // still the verified Motion1 release: no published version, charge, responsibility or earlier evidence changed.
  const motion1 = offersFromExport(values, { exportedAt: receipt.checked_at, previous });
  const added = current.evidence.filter((e) => e.evidence_id.startsWith('oev_b5_'));
  assert.equal(added.length, 47);
  assert.ok(added.every((e) => e.subject_type === 'offer' && e.checked_at === '2026-12-15' && ['supports', 'qualifies'].includes(e.support_relation)));
  const earlier = (list, key) => new Map(list.map((x) => [x[key], x]));
  const before = earlier(motion1.offers, 'offer_version_id');
  assert.equal(current.offers.filter((o) => o.last_checked_at !== before.get(o.offer_version_id).last_checked_at).length, 31);
  assert.deepEqual(current.offers.map((o) => ({ ...o, last_checked_at: before.get(o.offer_version_id).last_checked_at })), motion1.offers);
  for (const list of ['charges', 'responsibilities']) assert.deepEqual(current[list], motion1[list]);
  assert.deepEqual(current.evidence.filter((e) => !added.includes(e)), motion1.evidence);
  assert.deepEqual(current.counts, { offers: 40, charges: 55, responsibilities: 349, evidence: 526 });
  const match = getOffer(offerIndex(current), 'off_motion1_managed_humanoid_raas');
  assert.equal(match.offer.modality, 'raas');
  assert.equal(match.offer.first_published_at, receipt.first_published_at);
  assert.equal(match.offer.review_state, 'published');
  const [header, valuesBefore] = initial['Commercial Offers'];
  const valuesAfter = delta['Commercial Offers'][1];
  assert.deepEqual(header.filter((_, ix) => valuesBefore[ix] !== valuesAfter[ix]), ['first_published_at', 'review_state']);
  for (const [tab, rows] of Object.entries(initial)) if (tab !== 'Commercial Offers') assert.deepEqual(delta[tab], rows);
});

test('pages: static content without JavaScript, every source linked, no synthetic text in the build', () => {
  const s = readOffersSnapshot();
  const m = offersModel(s);
  const index = renderOffersIndex(m);
  for (const o of m.offers) assert.ok(index.includes(`href="${o.path}"`), o.id);
  assert.match(index, /<form class="ofr-filters" hidden/);
  // Renting or financing for a term never implies who owns the robots (First Class financing, 2 Dec 2026): the
  // introduction defers to the agreement and each offer keeps its own ownership terms and evidence.
  assert.ok(index.includes('You use the robots for an agreed term; ownership and end-of-term options depend on the agreement.'));
  assert.doesNotMatch(index, /ownership stays with the provider/i);
  // Groups by number of offers, most first (Javier, 2 Dec 2026): industrial inspection rounds stays first with eight.
  assert.match(index, /<section class="ofr-group" aria-labelledby="ofr-task-task_industrial_inspection_rounds_v1">/);
  assert.equal(index.indexOf('<section class="ofr-group"'), index.indexOf('<section class="ofr-group" aria-labelledby="ofr-task-task_industrial_inspection_rounds_v1">'), 'inspection rounds is the first group');
  assert.equal(m.offers.filter((o) => o.v.task_ref === 'task_industrial_inspection_rounds_v1').length, 8);
  // Delivery handoffs (Codex, 2 Dec 2026): a card whose day-to-day row names the provider, the merchant and the
  // recipient is captioned as operation and handoffs, never as everyone "operating" the robot; the offer page keeps
  // each party's own scope note.
  assert.doesNotMatch(index, /<dt>Operates it<\/dt>/);
  // The comparison table (assets/offers.js) uses the same truthful caption for that row.
  const compareJs = read('assets/offers.js');
  assert.match(compareJs, /row\('Operation and handoffs', function \(o\) \{ return o\.responsibilities\.day_to_day_operation/);
  assert.doesNotMatch(compareJs, /Operates it/);
  for (const id of ['off_serve_sidewalk_delivery', 'off_starship_grocery_delivery']) {
    const card = index.match(new RegExp(`<li class="ofr-card" id="${id}"[\\s\\S]*?</li>`))?.[0] ?? '';
    assert.match(card, /<dt>Operation and handoffs<\/dt><dd>Provider \+ Customer \+ Third party<\/dd>/, `${id}: three workflow roles under a truthful caption`);
    const o = m.offers.find((x) => x.id === id);
    const page = renderOfferPage(m, o);
    for (const r of s.responsibilities.filter((x) => x.offer_version_id === o.v.offer_version_id && x.activity === 'day_to_day_operation')) {
      assert.ok(page.includes(r.scope_notes.replace(/&/g, '&amp;').replace(/'/g, '&#39;')), `${id}: ${r.party_role} scope note shown`);
    }
  }
  const lease = m.offers.find((o) => o.id === 'off_first_class_floor_cleaning_lease');
  assert.ok(lease, 'the financed lease is listed');
  const leasePage = renderOfferPage(m, lease);
  assert.ok(leasePage.includes(lease.v.asset_ownership_terms.replace(/&/g, '&amp;')), 'the lease keeps its own ownership terms');
  assert.doesNotMatch(leasePage, /ownership stays with the provider/i);
  for (const o of m.offers) {
    const html = renderOfferPage(m, o);
    for (const e of offerIndex(s).evidence.get(o.v.offer_version_id) ?? []) assert.ok(html.includes(`id="${e.evidence_id}"`), `${o.id}: ${e.evidence_id}`);
    assert.doesNotMatch(html, /<script/);
  }
  const built = readdirSync(new URL('offers/', root)).filter((f) => !f.includes('.'));
  assert.equal(built.length, m.offers.length);
  for (const d of built) assert.doesNotMatch(read(`offers/${d}/index.html`), /SYNTHETIC|synthetic|\.example\//);
  assert.match(read('deployments/index.html'), /href="\/offers\/">commercial offers<\/a>/);
});
