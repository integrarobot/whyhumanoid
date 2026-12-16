// find_other_robots keeps the case-model relation (16 Dec 2026): a documented delivery pilot finds the model it names,
// with the pilot scope and the human conditions on the case, while the model keeps its own stated tasks, capabilities
// and availability. Uses the repository atlas plus one synthetic case in memory that is never published.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runTool, createRegistry } from '../src/planner/assistant/tools.js';
import { buildOtherRobotsSnapshot, tabsFromSnapshot } from '../src/other-robots/atlas.js';

const base = JSON.parse(readFileSync(new URL('../../data/other-robots/atlas.json', import.meta.url), 'utf8'));
const synthetic = {
  case_id: 'OR-C-TEST-SPOT-DELIVERY', title: 'Test operator: parcel delivery pilot', operator: 'Test operator', site: null, country: 'United States',
  model_ids: ['OR-M-BD-SPOT'], families: ['drones-delivery'], task: 'deliver', sector: 'logistics', status: 'pilot', control_mode: null,
  evidence_origin: 'maker', reported_date: '2026-12-15', existing_deployment_url: null,
  description: 'Synthetic test case. The robot follows a path initially mapped by a human operator.',
  humanoid_coexistence: { kind: 'none_reported', note: 'No humanoid reported in the sources.', humanoid_path: null },
  sources: [{ url: 'https://example.com/test', title: 'Test', publisher: 'Test', published_at: '2026-12-15', locator: 'test', checked_at: '2026-12-16', claim_scope: 'test' }],
  limitations: 'Synthetic test case. A pilot, not regular operation; supervision and intervention rate not stated.',
};
// Rebuilt through the contract, so the synthetic case passes the same validation as the published snapshot.
const atlas = buildOtherRobotsSnapshot(tabsFromSnapshot({ ...base, cases: [...base.cases, synthetic] }), { exportedAt: base.exported_at });
const body = JSON.stringify(atlas);
const ctx = () => ({
  registry: createRegistry(), siteOrigin: 'https://whyhumanoid.com', appUrl: 'https://whyhumanoid.com/app/', scope: 'preview',
  fetchPublic: async () => new Response(body, { status: 200, headers: { 'content-type': 'application/json', 'content-length': String(Buffer.byteLength(body)) } }),
});

test('Spot + deliver returns the pilot and Spot through the case, without changing Spot', async () => {
  const out = JSON.parse(await runTool('find_other_robots', JSON.stringify({ query: 'spot', task: 'deliver' }), ctx()));
  const c = out.cases.find((x) => x.title === synthetic.title);
  assert(c, 'the delivery pilot is returned');
  assert.equal(c.status, 'pilot');
  assert.equal(c.control_mode, 'not stated');
  assert.match(c.conditions_as_reported, /initially mapped by a human operator/);
  assert.match(c.limitations, /not regular operation/);
  assert.deepEqual(c.models_named.map((m) => m.name), ['Boston Dynamics Spot']);
  const spot = out.models.find((m) => m.name === 'Spot');
  assert(spot, 'Spot is found through the case that names it');
  assert.equal(spot.match, 'named_in_documented_case');
  const own = base.models.find((m) => m.model_id === 'OR-M-BD-SPOT');
  assert.deepEqual(spot.tasks_stated_for_model, own.tasks);
  assert(!spot.tasks_stated_for_model.includes('deliver'));
  const pilot = spot.documented_cases.find((d) => d.case_ref === c.ref);
  assert.equal(pilot.task, 'deliver');
  assert.equal(pilot.status, 'pilot');
  assert.equal(c.models_named[0].model_ref, spot.ref);
  assert.match(out.note, /do not change the model's stated tasks, capabilities or availability/);
});

test('a model with no deliver case and no deliver task is not returned for deliver', async () => {
  const out = JSON.parse(await runTool('find_other_robots', JSON.stringify({ query: '', task: 'deliver' }), ctx()));
  for (const m of out.models) assert(m.match === 'model_stated_tasks' ? m.tasks_stated_for_model.includes('deliver') : m.documented_cases.some((d) => d.task === 'deliver'));
});

test('the published Veho case is returned with Spot, as a reported pilot, with its human conditions', async () => {
  const published = JSON.stringify(base);
  const out = JSON.parse(await runTool('find_other_robots', JSON.stringify({ query: 'spot', task: 'deliver' }), { ...ctx(),
    fetchPublic: async () => new Response(published, { status: 200, headers: { 'content-type': 'application/json' } }) }));
  const veho = out.cases.find((x) => x.ref === 'orc:OR-C-VEHO-SPOT-PARCEL-DELIVERY');
  if (!veho) return; // before the case is published
  assert.equal(veho.status, 'pilot');
  assert.match(veho.conditions_as_reported, /initially mapped by a human operator/);
  assert.match(veho.limitations, /plans/);
  const spot = out.models.find((m) => m.ref === 'orm:OR-M-BD-SPOT');
  assert.equal(spot.match, 'named_in_documented_case');
  assert.deepEqual(spot.tasks_stated_for_model, ['inspect']);
});
