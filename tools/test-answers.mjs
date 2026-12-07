// Answers and citations (7 Dec 2026): the risky derivations on synthetic inputs (Spain scope, customer-reported case
// counts, G1 configuration identity, stale excerpts), escaping, and invariants of the published projection.
//   node --no-warnings --test tools/test-answers.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { answersModel, editionOf, listingSpain, publisherIsOrganisation } from './answers-model.mjs';
import { citationMarkdown, citationText, mdText, renderCitation } from './citation-view.mjs';
import { renderAnswerBody, renderAnswerMarkdown } from './answers-view.mjs';
import { offerIndex } from '../server/src/offers/service.js';
import { DEPLOYMENTS_PUBLIC, paidFields } from '../server/src/access/fields.js';
import { publicCases } from '../server/src/public/cases.js';
import { DEPLOYMENT_HEADERS } from '../server/src/deployments/records.js';
import { answersPublicProblems } from './answers-guard.mjs';

const root = new URL('../', import.meta.url);
const read = (p) => JSON.parse(readFileSync(new URL(p, root), 'utf8'));
const SITE = 'https://whyhumanoid.com';

// ---------- synthetic inputs ----------
const robot = (id, name, lab, record = {}) => ({ id, path: `/humanoids/${lab.toLowerCase()}-${name.toLowerCase()}-${id}/`, name, lab, recordName: name, record: { 'Price / availability': null, ...record }, flagged: false, checks: { date: '2026-11-19', urls: ['https://maker.example/g1/'] } });
const G1_RECORD = { Software: 'Unitree SDK (EDU, secondary development); OTA', 'Buyer checks': 'Base G1 does not support secondary development; arm load varies', 'Autonomy / supervision': 'Locomotion learned; manipulation and autonomy depend on user development (EDU)', 'Price / availability': 'USD 13.5K for G1 base (tax and shipping excluded, manufacturer page accessed 2026-11-19); G1 EDU: contact sales. Warranty 8 months (G1) / 18 months (EDU)', 'Model checked': 'Unitree G1 (base) and G1 EDU; G1-A / G1-D / G1+ / G1-Comp / G1-Boxing are separate application variants not covered here' };
const link = (id, robot_id, extra = {}) => ({ link_id: id, robot_id, robot: 'x', provider_id: '', role: 'marketplace', scope: 'exact_model', availability: 'orderable', action: 'buy', target_url: `https://shop-${id}.example/p`, target_redirect: '', source_url: `https://shop-${id}.example/p`, source_locator: 'Unitree G1', source_date: '', reviewed_at: '2026-12-03', territory: '', limitations: 'Price includes VAT. Shipping shown separately at €15.00.', observed_price: 'EUR 1.00', ...extra });
const provider = (id, status, coverage, roles = ['distribution'], platforms = ['unitree']) => ({ id, name: id, display_name: id, url: `https://${id}.example/`, status, group: status, tags: { roles, platforms, territories: /spain/i.test(coverage) ? ['spain'] : [] }, fields: { service_coverage: coverage, roles: roles.join('; '), humanoid_platforms: platforms.join('; '), reviewed_at: '2026-11-24', limitations: '' } });
const offer = (id, modality, extra = {}) => ({ offer_id: id, offer_version_id: `ofv_${id.slice(4)}_v1`, title: id, provider_name: 'P', provider_url: 'https://p.example/', modality, offer_status: 'enquiry_only', model_refs: [], model_scope: 'unknown', territories: [], territory_basis: 'not_established', minimum_term_months: null, acceptance_criteria: null, enquiry_url: 'https://p.example/', last_checked_at: '2026-12-02', limitations: '', task_description: 't', ...extra });
const dep = (record_id, deployment_id, verification_status, extra = {}) => ({ record_id, deployment_id, organization_id: `org_${deployment_id}`, organization_name: 'Acme Logistics', organization_role: 'customer_operator', manufacturer: 'Unitree', robot_model: 'G1', robot_version: 'Not disclosed', sector: 'logistics', country: 'Spain', task_category: 'material_handling', operational_status: 'pilot', verification_status, source_title: 't', source_url: 'https://news.example/a', source_publisher: 'Reuters', publication_date: '2026-01-02', ...extra });

function inputs(over = {}) {
  const robots = [robot(138, 'G1', 'Unitree', G1_RECORD), robot(147, 'G1', 'Agibot', { 'Platform / mobility': 'Wheeled; no legs' }), robot(144, 'A3', 'Agibot')];
  const offers = { exported_at: '2026-12-03T00:00:00Z', content_sha256: 'x', offers: [offer('off_onex_neo_early_access', 'equipment_purchase', { model_refs: [{ kind: 'humanoid', id: '144', scope: 'exact_model' }], model_scope: 'exact_model', territories: ['US'], territory_basis: 'provider_stated' }), ...(over.offers ?? [])], charges: [{ offer_version_id: 'ofv_onex_neo_early_access_v1', charge_kind: 'equipment', description: 'Price', price_status: 'fixed', amount: 20000, currency: 'USD', billing_unit: 'equipment_unit', tax_basis: 'unknown' }], responsibilities: [], evidence: [] };
  const rows = over.rows ?? [dep('r1', 'dep_a', 'customer_confirmed'), dep('r2', 'dep_a', 'vendor_reported'), dep('r3', 'dep_b', 'customer_confirmed', { manufacturer: 'Boston Dynamics', robot_model: 'Spot' }), dep('r4', 'dep_c', 'vendor_reported'), dep('r5', 'dep_d', 'customer_confirmed', { source_publisher: 'Acme Logistics, Inc.' })];
  const graph = over.graph ?? [{ record_id: 'r1', robot: 138, level: 'family' }, { record_id: 'r2', robot: 138, level: 'model' }, { record_id: 'r3', robot: null, robot_reason: 'maker_not_in_catalogue' }, { record_id: 'r4', robot: 138, level: 'model' }, { record_id: 'r5', robot: 138, level: 'model' }];
  // Cases are grouped and dated by the same public rule as Deployments.
  const cases = publicCases(rows);
  return {
    catalogue: { snapshot: '2026-12-03T00:00:00Z' }, robots, robotIds: new Set(robots.map((r) => r.id)),
    deployments: { snapshot: '2026-12-04T00:00:00Z', rows }, cases, casePath: (c) => `/deployments/${c.id}/`, graphRecords: graph, companyPath: () => null,
    links: { exported_at: '2026-12-03T00:00:00Z', links: over.links ?? [
      link('base', 138, { source_locator: 'Unitree G1 Base', territory: 'Spain', limitations: 'This listing is for the Base configuration. Price includes VAT. Shipping shown separately at €15.00.' }),
      link('store', 138, { territory: 'Spanish or EU storefront; confirm delivery to destination' }),
      link('de', 138, { territory: 'Germany listing; confirm delivery to your destination' }),
      link('none', 138),
      link('go2', 'OR-M-UNITREE-GO2', { territory: 'Spain' }),
      link('agibot', 147, { source_locator: 'AGIBOT G1', territory: 'Spain' }),
    ] },
    offers, offerIndex: offerIndex(offers), offerPath: (id) => `/offers/${id}/`,
    integrators: { snapshot: '2026-12-07', providers: over.providers ?? [provider('int_stated', 'humanoid', 'Spain; Portugal'), provider('int_project', 'humanoid', 'Named project in Spain; wider service territory not established', ['integration']), provider('int_unconf', 'unconfirmed', 'Spain (company statement)'), provider('int_fr', 'humanoid', 'France')] },
    providerPath: () => null, software: { snapshot: '2026-12-07', profiles: [{ id: 'lerobot', name: 'LeRobot', provider: 'HF', version_scope: 'v1', reviewed_at: '2026-11-30', sources: [{ id: 's', url: 'https://hf.example/g1', title: 'G1 guide' }], robot_relations: [{ robot: 'Unitree G1 (29 DoF)', relationship: 'documented-hardware-integration', evidence: 'Guide.', source_ids: ['s'] }, { robot: 'AgiBot G1', relationship: 'x', evidence: 'y', source_ids: [] }] }] },
    softwarePath: (id) => `/software/${id}/`, verification: { as_of: '2026-11-27', events: over.events ?? [] }, hardwareFacts: [],
  };
}
function review(over = {}) {
  const r = read('tools/answers-review.json');
  r.price_examples = [{ kind: 'catalogue', robot_id: 138, label: 'Catalogue', components: { tax: { status: 'excluded', field: 'Price / availability', excerpt: 'tax and shipping excluded' } } }, { kind: 'link', link_id: 'base', label: 'Listing', components: { tax: { status: 'included', field: 'limitations', excerpt: 'Price includes VAT.' } } }, { kind: 'offer', offer_id: 'off_onex_neo_early_access', label: 'Offer' }];
  r.spain_providers = { int_stated: { basis: 'stated', excerpt: 'Spain; Portugal' }, int_project: { basis: 'project_only', excerpt: 'wider service territory not established' }, int_unconf: { basis: 'stated', excerpt: 'Spain (company statement)' } };
  r.modality_examples = { equipment_purchase: ['off_onex_neo_early_access'] };
  return { ...r, ...over };
}
const get = (m, id) => m.answers.find((a) => a.id === id);

// ---------- Spain ----------
test('Spain: only a territory that names Spain is explicit; an EU storefront is a wider candidate; others are excluded', () => {
  assert.equal(listingSpain('Spain'), 'explicit');
  assert.equal(listingSpain('Spain; TIAGo supply documented separately'), 'explicit');
  assert.equal(listingSpain('Spanish or EU storefront; confirm delivery to destination'), 'storefront');
  assert.equal(listingSpain('Germany listing; confirm delivery to your destination'), null);
  assert.equal(listingSpain('Most international destinations, subject to seller restrictions'), null);
  assert.equal(listingSpain(''), null);
  const m = answersModel(inputs(), review());
  assert.deepEqual(m.problems, []);
  const s = get(m, 'spain');
  assert.deepEqual(s.listings.map((l) => [l.id, l.spain]), [['agibot', 'explicit'], ['base', 'explicit'], ['store', 'storefront']]);
  assert.equal(s.counts.adjacent_spanish_links, 1, 'the Go2 quadruped is counted apart, not as a humanoid');
});

test('Spain: providers keep their reviewed basis; unconfirmed records are never counted; a project is not coverage', () => {
  const s = get(answersModel(inputs(), review()), 'spain');
  assert.equal(s.counts.providers_humanoid_stated, 1);
  assert.equal(s.counts.providers_project_only, 1);
  assert.equal(s.counts.providers_not_counted, 1);
  assert.ok(!s.providers.some((p) => p.id === 'int_fr'));
});

test('Spain: a new provider naming Spain without a reviewed basis, or a stale excerpt, fails', () => {
  const extra = inputs({ providers: [provider('int_stated', 'humanoid', 'Spain only now'), provider('int_project', 'humanoid', 'Named project in Spain; wider service territory not established'), provider('int_unconf', 'unconfirmed', 'Spain (company statement)'), provider('int_new', 'humanoid', 'Spain')] });
  const p = answersModel(extra, review()).problems.join('\n');
  assert.match(p, /int_new mentions Spain .* no reviewed basis/);
  assert.match(p, /int_stated: excerpt "Spain; Portugal" no longer appears/);
});

test('Spain rental: a humanoid RaaS with ES only as a project country, a European region or an adjacent robot does not count', () => {
  const offers = [
    offer('off_h_project', 'raas', { model_refs: [{ kind: 'humanoid', id: '144', scope: 'exact_model' }], model_scope: 'exact_model', territories: ['ES'], territory_basis: 'documented_projects' }),
    offer('off_h_europe', 'equipment_rental', { model_refs: [{ kind: 'humanoid', id: '144', scope: 'exact_model' }], model_scope: 'exact_model', territories: ['region:europe'], territory_basis: 'provider_stated' }),
    offer('off_adjacent', 'raas', { model_refs: [{ kind: 'other_robot_model', id: 'OR-M-X', scope: 'exact_model' }], territories: ['ES'], territory_basis: 'provider_stated' }),
  ];
  let s = get(answersModel(inputs({ offers }), review()), 'spain');
  assert.equal(s.rental_humanoid_spain.length, 0);
  assert.match(s.short, /no rental or RaaS offer for an exact humanoid model with explicit Spain coverage is established/);
  s = get(answersModel(inputs({ offers: [...offers, offer('off_h_es', 'raas', { model_refs: [{ kind: 'humanoid', id: '144', scope: 'exact_model' }], model_scope: 'exact_model', territories: ['ES'], territory_basis: 'provider_stated' })] }), review()), 'spain');
  assert.deepEqual(s.rental_humanoid_spain.map((o) => o.id), ['off_h_es']);
});

// ---------- customer-reported deployments ----------
test('Customer evidence: cases and records are separate denominators; unresolved robots are listed apart, not counted', () => {
  const c = get(answersModel(inputs(), review()), 'customer-evidence');
  assert.equal(c.counts.customer_records_all, 3);
  assert.equal(c.counts.customer_cases_all, 3);
  assert.equal(c.counts.humanoid_cases, 2);
  assert.equal(c.counts.unresolved_cases, 1);
  assert.equal(c.counts.humanoid_cases + c.counts.unresolved_cases, c.counts.customer_cases_all);
  assert.equal(c.unresolved[0].id, 'dep_b');
});

test('Customer evidence: scope comes from the customer-classified record itself, not from a vendor record in the same case', () => {
  const c = get(answersModel(inputs(), review()), 'customer-evidence');
  const a = c.cases.find((k) => k.id === 'dep_a');
  assert.equal(a.scope, 'family', 'r2 (vendor, exact model) must not upgrade r1 (customer, family)');
  assert.equal(c.cases.find((k) => k.id === 'dep_d').scope, 'model');
});

test('Customer evidence: a media publisher is kept as recorded and never called the customer', () => {
  const c = get(answersModel(inputs(), review()), 'customer-evidence');
  const a = c.cases.find((k) => k.id === 'dep_a').customer_sources[0];
  assert.equal(a.publisher, 'Reuters');
  assert.equal(a.publisher_is_organisation, false);
  assert.equal(c.cases.find((k) => k.id === 'dep_d').customer_sources[0].publisher_is_organisation, true, 'legal suffixes ignored');
  assert.equal(publisherIsOrganisation({ source_publisher: 'Acme Robotics', organization_name: 'Acme Logistics' }), false);
});

test('Customer evidence: a customer record whose robot the catalogue flags as uncertain is not a humanoid case', () => {
  const inp = inputs();
  inp.robots[0].flagged = true;
  inp.robotIds.delete(138);
  const c = get(answersModel(inp, review({ price_examples: [] })), 'customer-evidence');
  assert.equal(c.counts.humanoid_cases, 0);
});

test('Customer evidence: family evidence keeps the recorded robot as its identity; the catalogue page is only a model-line reference (GXO / Digit)', () => {
  const rows = [
    dep('fx_gxo_1', 'dep_gxo', 'customer_confirmed', { organization_name: 'GXO Logistics', manufacturer: 'Agility Robotics', robot_model: 'Digit', robot_version: 'Not disclosed', operational_status: 'operational', publication_date: '2026-10-26' }),
    dep('fx_gxo_2', 'dep_gxo', 'vendor_reported', { organization_name: 'GXO Logistics', manufacturer: 'Agility Robotics', robot_model: 'Digit', robot_version: 'Digit 4', operational_status: 'vendor_claimed_operational', publication_date: '2026-09-15' }),
  ];
  const inp = inputs({ rows, graph: [{ record_id: 'fx_gxo_1', robot: 144, level: 'family' }, { record_id: 'fx_gxo_2', robot: 144, level: 'family' }] });
  inp.robots[2] = robot(144, 'Digit 5', 'Agility');
  const m = answersModel(inp, review({ price_examples: [], modality_examples: {} }));
  const a = get(m, 'customer-evidence');
  const k = a.cases.find((x) => x.id === 'dep_gxo');
  assert.equal(k.scope, 'family');
  assert.deepEqual(k.recorded_robots.map((r) => [r.manufacturer, r.model, r.version, r.catalogue_reference.level]), [['Agility Robotics', 'Digit', 'Not disclosed', 'family']], 'only the customer-classified record names the robot');
  const html = renderAnswerBody(a, m, SITE);
  const row = html.slice(html.indexOf('/deployments/dep_gxo/'), html.indexOf('</tr>', html.indexOf('/deployments/dep_gxo/')));
  assert.match(row, /<b>Agility Robotics Digit \(version as recorded: Not disclosed\)<\/b>/);
  assert.match(row, /Catalogue model-line page; it may describe another generation than the one deployed: <\/span><a href="\/humanoids\/agility-digit 5-144\/">Digit 5 by Agility<\/a>/);
  assert.doesNotMatch(row, /<b>Digit 5/, 'Digit 5 is never the identity of family evidence');
  const md = renderAnswerMarkdown(a, m, SITE);
  assert.match(md, /robot as recorded: Agility Robotics Digit \(version as recorded: Not disclosed\) \(Catalogue model-line page; it may describe another generation than the one deployed: \[Digit 5 by Agility\]/);
});

test('Customer evidence: case status keeps the Deployments order, tie and caveat (overlapping dates, same-day disagreement)', () => {
  const rows = [
    // Overlapping: a day inside a year; they agree.
    dep('fx_fig_1', 'dep_fig', 'customer_confirmed', { operational_status: 'pilot', publication_date: '2026-06-25' }),
    dep('fx_fig_2', 'dep_fig', 'media_reported', { operational_status: 'pilot', publication_date: '2026' }),
    // Same day, different status.
    dep('fx_tie_1', 'dep_tie', 'customer_confirmed', { operational_status: 'planned', publication_date: '2025-12-22' }),
    dep('fx_tie_2', 'dep_tie', 'vendor_reported', { operational_status: 'vendor_claimed_operational', publication_date: '2025-12-22' }),
  ];
  const graph = rows.map((r) => ({ record_id: r.record_id, robot: 138, level: 'model' }));
  const m = answersModel(inputs({ rows, graph }), review());
  const a = get(m, 'customer-evidence');
  const fig = a.cases.find((x) => x.id === 'dep_fig');
  const tie = a.cases.find((x) => x.id === 'dep_tie');
  const expected = publicCases(rows);
  for (const k of [fig, tie]) {
    const c = expected.find((x) => x.id === k.id);
    assert.equal(k.status.key, c.status.key, 'status is not recalculated');
    assert.equal(k.status.order, c.status.order);
    assert.equal(k.status.tie, c.status.tie);
    assert.deepEqual(k.status.latest, c.status.latest);
  }
  assert.equal(fig.status.order, 'ambiguous');
  assert.match(fig.status.caveat, /order is not known/);
  assert.equal(tie.status.tie, true);
  assert.match(tie.status.caveat, /latest sources disagree \(2025-12-22: .+; 2025-12-22: .+\); the most advanced is shown/);
  const html = renderAnswerBody(a, m, SITE);
  const md = renderAnswerMarkdown(a, m, SITE);
  for (const k of [fig, tie]) {
    const esc = k.status.caveat.replace(/'/g, '&#39;');
    assert.ok(html.includes(esc), `HTML shows the caveat for ${k.id}`);
    assert.ok(md.includes(mdText(k.status.caveat)), `Markdown shows the caveat for ${k.id}`);
  }
  const json = JSON.parse(JSON.stringify(m.answers));
  assert.equal(json.find((x) => x.id === 'customer-evidence').cases.find((x) => x.id === 'dep_tie').status.caveat, tie.status.caveat);
});

// ---------- Unitree G1 ----------
test('G1 configuration identity: EDU before Standard or Plus; base only when named; accessories apart; unnamed never EDU', () => {
  const e = (s) => editionOf({ source_locator: s });
  assert.equal(e('Unitree G1 (Unitree-G1-Edu-Standard)'), 'edu');
  assert.equal(e('Unitree G1: 3116 g1edu u2'), 'edu');
  assert.equal(e('Unitree G1 (Unitree-G1-Edu-Plus)'), 'edu');
  assert.equal(e('Unitree G1 Base'), 'base_named');
  assert.equal(e('Unitree G1 Basic'), 'base_named');
  assert.equal(e('Unitree G1 Standard'), 'unidentified');
  assert.equal(e('Unitree G1 Air'), 'unidentified');
  assert.equal(e('Unitree G1'), 'unidentified');
  assert.equal(e('Unitree G1 (Unitree-G1-Comp)'), 'application_variant');
  assert.equal(e('Unitree G1 Pro'), 'other_named');
  assert.equal(e('Unitree G1: 3139 dedicated nvidia agx thor rear expansion dock for g1'), 'accessory');
});

test('G1: AgiBot G1 listings and software are excluded and the namesake is named; stale catalogue excerpts fail', () => {
  const m = answersModel(inputs(), review());
  const g = get(m, 'unitree-g1');
  assert.ok(!g.configs.some((c) => c.id === 'agibot'));
  assert.deepEqual(g.namesakes.map((n) => n.id), [147]);
  assert.deepEqual(g.software.map((s) => s.robot), ['Unitree G1 (29 DoF)']);
  const inp = inputs();
  inp.robots[0].record['Buyer checks'] = 'Changed';
  assert.match(answersModel(inp, review()).problems.join('\n'), /g1.base_no_secondary: excerpt/);
});

// ---------- price and modalities ----------
const ev = (id, field, value, extra = {}) => ({ event_id: id, entity_id: 'unitree-g1-138', field, value, unit: 'text', conditions: 'c', verification_tier: 'V1_OEM_Claim', source_url: 'https://maker.example/g1/', source_kind: 'oem_marketing', source_locator: 'spec table', observed_at: null, verified_at: '2026-11-27', recorded_at: '2026-11-01', valid_from: null, valid_to: null, change_type: 'initial_observation', supersedes_event_id: null, hardware_generation: 'G1 base', source_archive_url: null, archive_status: 'pending', evidence_summary: 's', evidence: {}, ...extra });
test('G1 ledger: superseded and retracted events are labelled history, never current values with a citation', () => {
  const events = [
    ev('e_old', 'payload_test_conditions', 'about 2 kg'),
    ev('e_new', 'payload_test_conditions', 'about 3 kg', { recorded_at: '2026-11-20', change_type: 'correction', supersedes_event_id: 'e_old' }),
    ev('e_run', 'runtime_unclassified_claim_hours', 'about 2 h'),
    ev('e_retract', 'runtime_unclassified_claim_hours', 'withdrawn', { recorded_at: '2026-11-21', change_type: 'oem_retraction', supersedes_event_id: 'e_run' }),
    ev('e_future', 'charging_time_hours', '1', { recorded_at: '2026-12-30' }),
  ];
  const m = answersModel(inputs({ events }), review());
  const g = get(m, 'unitree-g1');
  assert.deepEqual(g.verification.map((v) => v.id), ['e_new'], 'only the effective, non-retracted claim is a present value');
  assert.deepEqual(Object.fromEntries(g.verification_history.map((v) => [v.id, [v.state, v.superseded_by]])), { e_old: ['superseded', 'e_new'], e_run: ['superseded', 'e_retract'], e_retract: ['retracted', null] });
  assert.ok(!g.verification_history.some((v) => v.id === 'e_future'), 'an event recorded after the ledger date is not known yet');
  const html = renderAnswerBody(g, m, SITE);
  assert.equal((html.match(/class="cite-value"/g) ?? []).length, 1, 'one value citation, for the current value only');
  const hist = html.slice(html.indexOf('id="value-history"'));
  assert.match(hist, /Superseded by a later ledger entry \(e_new\):<\/b> payload test conditions, about 2 kg/);
  assert.match(hist, /Retracted by the maker:<\/b> runtime unclassified claim hours, withdrawn/);
  assert.doesNotMatch(html.slice(html.indexOf('id="values"'), html.indexOf('id="value-history"')), /about 2 kg|withdrawn/);
  assert.match(renderAnswerMarkdown(g, m, SITE), /## Ledger history, not current values\n\n- Superseded by a later ledger entry \(e\\_new\): payload test conditions, about 2 kg/);
  // Parallel claims without supersession are a conflict: neither is a value.
  const c = get(answersModel(inputs({ events: [ev('p1', 'payload_test_conditions', 'a'), ev('p2', 'payload_test_conditions', 'b')] }), review()), 'unitree-g1');
  assert.equal(c.verification.length, 0);
  assert.deepEqual(c.verification_history.map((v) => v.state), ['conflicting', 'conflicting']);
});

test('Price: unmentioned components are "not stated"; the offer tax basis unknown is never "included"', () => {
  const p = get(answersModel(inputs(), review()), 'price-includes');
  const cat = p.examples.find((e) => e.kind === 'catalogue');
  assert.equal(cat.components.tax.status, 'excluded');
  assert.equal(cat.components.import.status, 'not_stated');
  const off = p.examples.find((e) => e.kind === 'offer');
  assert.equal(off.components.tax.status, 'not_stated');
  assert.equal(off.price, 'USD 20000');
});

test('Review references: an unknown link, offer or modality mismatch fails', () => {
  const r = review();
  r.price_examples.push({ kind: 'link', link_id: 'missing', label: 'x', components: {} });
  r.modality_examples = { raas: ['off_onex_neo_early_access'] };
  const p = answersModel(inputs(), r).problems.join('\n');
  assert.match(p, /commercial link missing is not in the published snapshot/);
  assert.match(p, /offer off_onex_neo_early_access is equipment_purchase/);
});

// ---------- escaping ----------
test('Escaping: HTML and Markdown of hostile values stay inert; Unicode is preserved', () => {
  const inp = inputs();
  inp.deployments.rows[0].source_title = '<script>alert(1)</script> [x](javascript:alert(1)) *b* «Ñandú»';
  const m = answersModel(inp, review());
  const a = get(m, 'customer-evidence');
  const html = renderAnswerBody(a, m, SITE);
  assert.ok(!html.includes('<script>alert(1)'));
  assert.ok(html.includes('&lt;script&gt;'));
  assert.ok(html.includes('«Ñandú»'));
  const md = renderAnswerMarkdown(a, m, SITE);
  assert.ok(!md.includes('[x](javascript'), 'no Markdown link forms from data');
  assert.ok(md.includes('\\[x\\]'));
  assert.equal(mdText('a_b *c* [d] <e> «ñ»'), 'a\\_b \\*c\\* \\[d\\] \\<e\\> «ñ»');
});

test('Citation: page and value scopes, separate dates, canonical URL, no archived-copy claim', () => {
  const p = { site: SITE, path: '/answers/x/', title: 'Can "it" be <done>?', scope: 'page', record: null, snapshots: [{ label: 'Answer snapshot', id: 'answers-abc', date: null }, { label: 'Humanoids catalogue', date: '2026-12-03', meaning: 'catalogue export (snapshot) date' }], checked: { label: 'Editorial review of the answer text', date: '2026-12-07' }, note: 'The URL loads the current page, not an archived copy.' };
  const t = citationText(p, '2027-01-05');
  assert.match(t, /Page citation\. https:\/\/whyhumanoid\.com\/answers\/x\/\./);
  assert.match(t, /Answer snapshot answers-abc; Humanoids catalogue \(catalogue export \(snapshot\) date 2026-12-03\)/);
  assert.match(t, /Editorial review of the answer text 2026-12-07\. Retrieved 2027-01-05\./);
  assert.ok(!/archived replay|permanent copy/i.test(t));
  const md = citationMarkdown(p, '2027-01-05');
  assert.match(md, /\[“Can "it" be \\<done\\>\?”\]\(<https:\/\/whyhumanoid\.com\/answers\/x\/>\)/);
  const html = renderCitation(p, { id: 'cite' });
  assert.match(html, /<textarea class="cite-text" id="cite-text" readonly/);
  assert.match(html, /<button class="cite-copy" type="button" data-copy="cite-text" data-format="Text" hidden>/);
  assert.match(html, /role="status" aria-live="polite"/);
  assert.ok(!html.includes('<script'), 'no inline script');
  const v = citationText({ ...p, scope: 'value', claim: { value: '2 h', configuration: 'G1 base', conditions: 'Approximate', source_url: 'https://www.unitree.com/g1/', source_locator: 'G1 Parameter', source_kind: 'OEM claim', checked: '2026-11-27' } }, 'D');
  assert.match(v, /Value citation\. Value: 2 h\. Hardware or configuration: G1 base\. Conditions stated: Approximate\. Original source: https:\/\/www\.unitree\.com\/g1\/ \(G1 Parameter\), OEM claim, checked 2026-11-27\./);
});

// ---------- the published projection ----------
test('Published projection: five answers, consistent counts, https sources and only public Deployments fields', () => {
  const j = read('data/answers/answers.json');
  assert.equal(j.answers.length, 5);
  assert.match(j.snapshot_id, /^answers-[0-9a-f]{12}$/);
  const c = j.answers.find((a) => a.id === 'customer-evidence');
  assert.equal(c.counts.humanoid_cases + c.counts.unresolved_cases, c.counts.customer_cases_all);
  assert.ok(c.counts.humanoid_cases < c.counts.customer_cases_all, 'the unfiltered universe is not presented as the humanoid total');
  const pub = read('data/preview/deployments.json').rows;
  const ids = new Set(pub.map((r) => r.record_id));
  for (const k of [...c.cases, ...c.unresolved]) for (const s of k.customer_sources) assert.ok(ids.has(s.record_id));
  const text = JSON.stringify(j);
  for (const paid of ['site_name', 'task_description', 'claim_text', 'metrics', 'evidence_level', 'observed_at', 'notes']) assert.ok(!DEPLOYMENTS_PUBLIC.includes(paid) ? !text.includes(`"${paid}"`) : true, `no paid field ${paid}`);
  for (const u of text.match(/"(?:url|source_url)":"[^"]+"/g) ?? []) assert.match(u, /"https:\/\//);
  assert.ok(!/docs\.google|drive\.google|mailto:/.test(text));
  const s = j.answers.find((a) => a.id === 'spain');
  assert.ok(s.listings.every((l) => l.spain === 'explicit' || l.spain === 'storefront'));
  const g = j.answers.find((a) => a.id === 'unitree-g1');
  assert.ok(g.configs.every((x) => !/agibot/i.test(x.listing ?? '')));
});

test('Public data guard: the answers projection rejects unexpected or paid keys, non-public ids and non-https links', () => {
  const pub = read('data/answers/answers.json');
  const rows = read('data/preview/deployments.json').rows;
  const publicIds = new Set(rows.flatMap((r) => [r.record_id, r.deployment_id]));
  const paidKeys = paidFields('deployments', DEPLOYMENT_HEADERS);
  const text = readFileSync(new URL('data/answers/answers.json', root), 'utf8');
  assert.deepEqual(answersPublicProblems(pub, { publicIds, paidKeys, expected: text, text }), []);
  const clone = () => JSON.parse(text);
  const caseOf = (j) => j.answers.find((a) => a.id === 'customer-evidence').cases[0];
  let j = clone(); caseOf(j).site_name = 'Plant 4';
  assert.match(answersPublicProblems(j, { publicIds, paidKeys }).join(), /site_name: paid Deployments field/);
  j = clone(); caseOf(j).internal_note = 'x';
  assert.match(answersPublicProblems(j, { publicIds, paidKeys }).join(), /internal_note: unexpected key/);
  j = clone(); caseOf(j).customer_sources[0].record_id = ['rec', 'private', '999'].join('_');
  assert.match(answersPublicProblems(j, { publicIds, paidKeys }).join(), /rec.private.999 is not a public Deployments record/);
  j = clone(); caseOf(j).customer_sources[0].title = `see ${['clm', 'secret', 'claim'].join('_')}`;
  assert.match(answersPublicProblems(j, { publicIds, paidKeys }).join(), /clm.secret.claim/);
  j = clone(); caseOf(j).customer_sources[0].url = 'https://user:pw@example.com/';
  assert.match(answersPublicProblems(j, { publicIds, paidKeys }).join(), /not an https link without credentials/);
  assert.match(answersPublicProblems(pub, { publicIds, paidKeys, expected: text.replace('"version": 1', '"version": 2'), text }).join(), /differs from the build/);
});

test('Discovery: Answers sits in the shared footer right after About (home, pages, app), once and with no separate row', () => {
  const files = ['index.html', 'answers/index.html', 'offers/index.html', 'app/index.html'];
  for (const f of files) {
    const html = readFileSync(new URL(f, root), 'utf8');
    const navs = [...html.matchAll(/<nav class="site-foot"[^>]*>(.*?)<\/nav>/g)];
    assert.equal(navs.length, 1, `${f}: one shared footer nav`);
    assert.match(navs[0][1], /^<a href="\/about\/">About<\/a><a href="\/answers\/">Answers<\/a><a href="\/contact\/">Contact<\/a>/, `${f}: About, Answers, Contact`);
    const footer = html.slice(html.lastIndexOf('<footer'));
    assert.equal((footer.match(/href="\/answers\/"/g) ?? []).length, 1, `${f}: Answers linked once in the footer`);
  }
});
