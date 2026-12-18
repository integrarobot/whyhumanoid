// Two agent misreadings found in an end-to-end run (18 Dec 2026): another interface for the same robot overlooked, and
// offers with unknown territory read as the offers excluded by territory. Capabilities use the published files; offers
// use a SYNTHETIC in-memory snapshot (never published).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CAPABILITIES_PATH, capabilityAnswer } from '../src/capabilities/public.js';
import { registerCapabilityTool } from '../src/capabilities/mcp.js';
import { findOffers, offerIndex } from '../src/offers/service.js';
import { readCapabilities } from '../src/capabilities/public.js';
import { briefCapabilityAnswer } from '../src/capabilities/brief.js';
import { answer, plan } from '../src/capabilities/service.js';
import { readPublicOtherRobots } from '../src/other-robots/public.js';
import { readPublicSoftware } from '../src/catalogue/software-public.js';

// ---- Capabilities: other interfaces for the same exact robot.
const published = Object.fromEntries([CAPABILITIES_PATH, '/data/commercial-offers/atlas.json', '/data/other-robots/atlas.json', '/data/software/atlas.json']
  .map((p) => [p, readFileSync(new URL(`../..${p}`, import.meta.url), 'utf8')]));
const site = async (path) => (published[path] == null ? new Response('not found', { status: 404 }) : new Response(published[path], { headers: { 'content-type': 'application/json' } }));
const ask = (op, params) => capabilityAnswer(site, op, params);
const KEY = 'other_interfaces_for_this_robot';

test('Spot: each interface check keeps its own status and evidence, and names the other interface as a separate lead', async () => {
  const orbit = await ask('check_agent_compatibility', { interface: 'orbit', robot: 'Spot' });
  assert.equal(orbit.status, 'documented_by_provider');
  assert.equal(orbit.compatibility_established, false);
  assert.deepEqual(orbit.checks.map((c) => c.capability_id), ['cap-orbit-agent-missions']);
  assert.ok(orbit.gaps.every((g) => g.capability_id === undefined || g.capability_id === 'cap-orbit-agent-missions'));
  assert.deepEqual(orbit[KEY].leads, [{ capability_id: 'cap-spot-gemini-demo', interface_id: 'spot-sdk-gemini', title: 'Spot SDK and Gemini Robotics: experimental demo', evidence_stage: 'experimental_demo', check_with: { op: 'check_agent_compatibility', interface: 'spot-sdk-gemini', robot: 'Spot' } }]);
  assert.equal(orbit[KEY].independent_of_this_check, true);
  assert.equal(orbit[KEY].grants_permission, false);

  const gemini = await ask('check_agent_compatibility', { interface: 'spot-sdk-gemini', robot: 'Spot' });
  assert.equal(gemini.status, 'experimental_only');
  assert.deepEqual(gemini.checks.map((c) => c.capability_id), ['cap-spot-gemini-demo']);
  assert.deepEqual(gemini.sources.map((s) => s.id), ['bd-spot-gemini'], 'the lead adds no source of its own');
  assert.deepEqual(gemini[KEY].leads.map((l) => [l.capability_id, l.interface_id, l.evidence_stage]), [['cap-orbit-agent-missions', 'orbit', 'provider_described']]);

  // The same exact model by catalogue reference; the lead repeats the robot exactly as asked.
  const byRef = await ask('check_agent_compatibility', { interface: 'spot-sdk-gemini', robot: 'other_robot_model:OR-M-BD-SPOT' });
  assert.deepEqual(byRef[KEY].leads.map((l) => l.check_with.robot), ['other_robot_model:OR-M-BD-SPOT']);
});

test('leads come only from the exact requested model: no maker, other model or interface-less entry', async () => {
  // ANYmal X has an inspection entry but no agent interface; Orbit for Spot never passes to it.
  assert.equal((await ask('check_agent_compatibility', { interface: 'orbit', robot: 'ANYmal X' }))[KEY], undefined);
  // A manufacturer-level question never lists leads.
  assert.equal((await ask('check_agent_compatibility', { interface: 'mhs', robot: 'Universal Robots' }))[KEY], undefined);
  // The only interface of an exact name is the one asked about.
  assert.equal((await ask('check_agent_compatibility', { interface: 'unitree-robotskills', robot: 'G1-D' }))[KEY], undefined);
  // Orbit is not documented for G1-D, and the status says so; the robot's own interface is a lead, not a match.
  const g1 = await ask('check_agent_compatibility', { interface: 'orbit', robot: 'G1-D' });
  assert.equal(g1.status, 'not_documented');
  assert.deepEqual(g1[KEY].leads.map((l) => l.interface_id), ['unitree-robotskills']);
  // Spot's leads never include an interface documented for another robot.
  const spot = await ask('check_agent_compatibility', { interface: 'mhs', robot: 'Spot' });
  assert.equal(spot.status, 'not_documented');
  assert.deepEqual(spot[KEY].leads.map((l) => l.interface_id).sort(), ['orbit', 'spot-sdk-gemini']);
});

test('the brief discovery list for Spot already separates both interfaces and their evidence stages', async () => {
  const r = await ask('find_capabilities', { robot: 'Spot' });
  assert.equal(r.detail, 'brief');
  const byId = Object.fromEntries(r.capabilities.map((c) => [c.id, c]));
  assert.equal(byId['cap-orbit-agent-missions'].interface, 'orbit');
  assert.equal(byId['cap-orbit-agent-missions'].evidence_stage, 'provider_described');
  assert.equal(byId['cap-spot-gemini-demo'].interface, 'spot-sdk-gemini');
  assert.equal(byId['cap-spot-gemini-demo'].evidence_stage, 'experimental_demo');
});

test('the MCP description tells an agent to discover every interface when none is named', () => {
  let description;
  registerCapabilityTool({ registerTool: (_name, spec) => { description = spec.description; } }, { fetchPublic: site, readOnly: (title) => ({ title }) });
  assert.match(description, /names a robot but no interface, first run find_capabilities with that robot and no interface/);
  assert.match(description, /separate leads/);
});

// ---- Offers: kept offers with unknown coverage versus OTHER offers excluded by stated territory.
const T = 'task_fixture_inspection_v1';
const offer = (slug, over = {}) => ({
  offer_id: `off_${slug}`, offer_version_id: `ofv_${slug}_v1`, title: `Fixture ${slug}`, offer_status: 'available', task_ref: T,
  modality: 'equipment_purchase', provider_ref: 'organisation_url:https://example.com/', provider_name: 'Fixture', territory_basis: 'not_established',
  territories: [], model_scope: 'exact_model', model_refs: [], valid_from: null, valid_to: null, first_published_at: null, ...over,
});
const stated = (ts) => ({ territory_basis: 'provider_stated', territories: ts });
const ix = offerIndex({
  contract_version: 'fixture', exported_at: '2026-12-18T10:00:00.000Z', content_sha256: 'fixture', charges: [], responsibilities: [], evidence: [],
  offers: [
    offer('a', { ...stated(['ES']), model_refs: [{ kind: 'other_robot_model', id: 'OR-M-FIXTURE', scope: 'exact_model' }] }),
    offer('b', stated(['region:eu'])),
    offer('c'), offer('d'), offer('e'),
    offer('f', { territory_basis: 'documented_projects', territories: ['ES'] }),
    offer('g', { territory_basis: 'documented_projects', territories: ['FR'] }),
    offer('h', stated(['US'])),
    offer('i', { ...stated(['DE']), task_ref: 'task_fixture_other_v1' }),
    offer('j', { ...stated(['US']), offer_status: 'withdrawn' }),
    offer('k', stated(['GB'])),
  ],
});
const UNKNOWN = new Set(['off_c', 'off_d', 'off_e', 'off_f', 'off_g']);

test('find_offers with a territory: unknown coverage is kept and counted apart from the excluded offers, across pages', () => {
  const all = findOffers(ix, { task: T, territory: 'es', limit: 50 });
  const t = all.territory_counts;
  assert.equal(all.total, 7);
  assert.deepEqual(t.kept_by_match, { stated: 1, region_stated: 1, project_country_only: 1, not_established: 4 });
  assert.equal(Object.values(t.kept_by_match).reduce((a, b) => a + b, 0), all.total);
  assert.equal(t.coverage_not_established_in_total, 5);
  assert.equal(t.excluded_outside_stated_territory, 2);
  assert.equal(t.excluded_outside_stated_territory, all.excluded.outside_stated_territory);
  assert.equal(t.excluded_are_in_total_or_page, false);
  assert.ok(all.offers.every((o) => !['off_h', 'off_k'].includes(o.offer_id)), 'excluded offers are never returned');
  assert.deepEqual(all.offers.filter((o) => UNKNOWN.has(o.offer_id)).map((o) => o.territory_match), ['not_established', 'not_established', 'not_established', 'project_country_only', 'not_established']);
  // Withdrawn offers are removed before anything else; another task is filtered before territory and never counted.
  assert.equal(all.excluded.withdrawn, 1);
  assert.deepEqual(t.excluded_counted_after, ['withdrawn_removed_first', 'task']);
  assert.deepEqual(t.excluded_not_checked_against, []);
  assert.match(t.meaning, /OTHER offers whose stated territory leaves out ES/);

  // Pagination changes the page count only.
  const first = findOffers(ix, { task: T, territory: 'ES', limit: 2 });
  const second = findOffers(ix, { task: T, territory: 'ES', limit: 2, offset: 2 });
  assert.deepEqual([first.territory_counts.coverage_not_established_on_page, second.territory_counts.coverage_not_established_on_page], [0, 2]);
  for (const r of [first, second]) {
    assert.equal(r.total, 7);
    assert.deepEqual({ ...r.territory_counts, coverage_not_established_on_page: null }, { ...t, coverage_not_established_on_page: null });
  }
});

test('find_offers with territory and filters applied after it: the excluded count is not checked against them', () => {
  const m = findOffers(ix, { task: T, territory: 'ES', model: 'other_robot_model:OR-M-FIXTURE' });
  assert.equal(m.total, 1);
  assert.deepEqual(m.territory_counts.kept_by_match, { stated: 1, region_stated: 0, project_country_only: 0, not_established: 0 });
  assert.equal(m.territory_counts.coverage_not_established_in_total, 0);
  assert.equal(m.territory_counts.excluded_outside_stated_territory, 2);
  assert.equal(m.excluded.model_not_listed, 6,'only offers kept by territory reach the model check');
  assert.deepEqual(m.territory_counts.excluded_not_checked_against, ['model']);

  const text = findOffers(ix, { territory: 'ES', q: 'fixture', include_withdrawn: 'true', modality: 'equipment_purchase' });
  assert.deepEqual(text.territory_counts.excluded_counted_after, ['modality']);
  assert.deepEqual(text.territory_counts.excluded_not_checked_against, ['q']);
  assert.equal(text.territory_counts.excluded_outside_stated_territory, 4, 'with withdrawn included, the withdrawn US offer and the other task count too');
  assert.equal(text.excluded.withdrawn, 0);

  // Without a territory nothing is added; matches are unchanged by the explanation.
  const none = findOffers(ix, { task: T });
  assert.equal(none.territory_counts, undefined);
  assert.equal(none.total, 9);
});

// ---- assess_task_feasibility: the territory count (catalogue task search) versus the linked offers it shows.
const INSPECTION = 'task_industrial_inspection_rounds_v1';
const OFFERS_PATH = '/data/commercial-offers/atlas.json';
const excludedFor = (index, territory) => findOffers(index, { task: INSPECTION, territory }).excluded.outside_stated_territory;
const SCOPE = { search: 'catalogue_task', task_ref: INSPECTION, models: 'all', robot_filter_applied: false, withdrawn: 'removed' };

test('ES: the count keeps its value and scope, the four linked offers are separate and none is in the count', async () => {
  const full = await ask('assess_task_feasibility', { task: INSPECTION, territory: 'es', detail: 'full' });
  const brief = await ask('assess_task_feasibility', { task: INSPECTION, territory: 'ES' });
  const t = full.territory;
  assert.equal(t.code, 'ES');
  assert.equal(t.offers_excluded_by_stated_territory, excludedFor(offerIndex(JSON.parse(published[OFFERS_PATH])), 'ES'));
  assert.deepEqual(t.count_scope, SCOPE);
  assert.equal(full.offers.length, 4);
  assert.deepEqual(t.linked_offers, { shown: 4, coverage_not_established: 4, also_in_count: 0, also_in_count_refs: [] });
  assert.ok(full.offers.every((o) => o.territory_match === 'not_established'), 'unknown coverage is never outside');
  assert.equal(t.meaning, 'For ES the task-wide count covers all models. Of 4 linked offers shown, 0 are in that count. Unknown coverage is never an exclusion.');
  assert.ok(t.meaning.length < 150);
  assert.deepEqual(brief.territory, t);
});

test('a filtered robot narrows the linked offers only; the count is still task-wide across all models', async () => {
  const all = await ask('assess_task_feasibility', { task: INSPECTION, territory: 'ES', detail: 'full' });
  const spot = await ask('assess_task_feasibility', { task: INSPECTION, robot: 'Spot', territory: 'ES', detail: 'full' });
  assert.equal(spot.territory.offers_excluded_by_stated_territory, all.territory.offers_excluded_by_stated_territory);
  assert.deepEqual(spot.territory.count_scope, SCOPE);
  assert.deepEqual(spot.offers.map((o) => o.ref).sort(), ['offer:off_boston_dynamics_spot_lease', 'offer:off_boston_dynamics_spot_purchase']);
  assert.deepEqual(spot.territory.linked_offers, { shown: 2, coverage_not_established: 2, also_in_count: 0, also_in_count_refs: [] });
  assert.match(spot.territory.meaning, /covers all models\. Of 2 linked offers shown, 0 are in that count\./);
  assert.deepEqual((await ask('assess_task_feasibility', { task: INSPECTION, robot: 'Spot', territory: 'ES' })).territory, spot.territory);
});

test('without a territory nothing is added and the linked offers are the same', async () => {
  const full = await ask('assess_task_feasibility', { task: INSPECTION, detail: 'full' });
  const brief = await ask('assess_task_feasibility', { task: INSPECTION });
  assert.equal(full.territory, undefined);
  assert.equal(brief.territory, undefined);
  const withEs = await ask('assess_task_feasibility', { task: INSPECTION, territory: 'ES', detail: 'full' });
  assert.deepEqual(full.offers, withEs.offers.map(({ territory_match, ...o }) => o));
  assert.ok(full.offers.every((o) => !Object.hasOwn(o, 'territory_match')));
});

test('SYNTHETIC overlap: only a shown offer with the counted task, not withdrawn and a stated territory without ES is in the count', async () => {
  const snap = structuredClone(JSON.parse(published[OFFERS_PATH]));
  const edit = (id, over) => { for (const o of snap.offers) if (o.offer_id === id) Object.assign(o, over); };
  edit('off_boston_dynamics_spot_purchase', stated(['US'])); // shown and counted
  edit('off_boston_dynamics_spot_lease', { ...stated(['FR']), task_ref: 'task_fixture_other_v1' }); // shown, another task
  edit('off_anybotics_anymal_x_purchase', { ...stated(['US']), offer_status: 'withdrawn' }); // shown, withdrawn
  edit('off_anybotics_anymal_x_raas', { territory_basis: 'documented_projects', territories: ['FR'] }); // shown, not established
  const base = excludedFor(offerIndex(JSON.parse(published[OFFERS_PATH])), 'ES');
  snap.offers.push(offer('zz_outside', { ...stated(['DE']), task_ref: INSPECTION })); // counted, never shown
  const file = await readCapabilities(site);
  const live = { offers: offerIndex(snap), other_robots: await readPublicOtherRobots(site), software: await readPublicSoftware(site) };
  const run = (params) => answer(file, live, plan(file, 'assess_task_feasibility', { task: INSPECTION, territory: 'ES', detail: 'full', ...params }));

  const full = run({});
  const t = full.territory;
  assert.equal(t.offers_excluded_by_stated_territory, base + 2);
  assert.equal(t.offers_excluded_by_stated_territory, excludedFor(live.offers, 'ES'));
  assert.deepEqual(t.linked_offers, { shown: 4, coverage_not_established: 1, also_in_count: 1, also_in_count_refs: ['offer:off_boston_dynamics_spot_purchase'] });
  assert.match(t.meaning, /Of 4 linked offers shown, 1 is in that count\./);
  const match = Object.fromEntries(full.offers.map((o) => [o.ref, o.territory_match]));
  assert.equal(match['offer:off_boston_dynamics_spot_lease'], 'outside_stated_territory', 'shown outside ES, yet outside the counted task');
  assert.equal(match['offer:off_anybotics_anymal_x_purchase'], 'outside_stated_territory', 'shown outside ES, yet withdrawn');
  assert.equal(match['offer:off_anybotics_anymal_x_raas'], 'not_established');
  assert.ok(!full.offers.some((o) => o.ref === 'offer:off_zz_outside'), 'the list is never filled from the count');
  assert.deepEqual(briefCapabilityAnswer(full).territory, t);

  const spot = run({ robot: 'Spot' });
  assert.equal(spot.territory.offers_excluded_by_stated_territory, t.offers_excluded_by_stated_territory);
  assert.deepEqual(spot.territory.linked_offers, { shown: 2, coverage_not_established: 0, also_in_count: 1, also_in_count_refs: ['offer:off_boston_dynamics_spot_purchase'] });
});
