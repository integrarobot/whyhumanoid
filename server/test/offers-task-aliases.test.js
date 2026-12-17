// Reviewed exact task phrases of find_offers (server/src/offers/task-aliases.js), over the published offers snapshot.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { offerIndex, findOffers, OfferInputError } from '../src/offers/service.js';
import { TASK_PHRASES, normalizePhrase, taskForPhrase } from '../src/offers/task-aliases.js';

const snap = JSON.parse(readFileSync(new URL('../../data/commercial-offers/atlas.json', import.meta.url), 'utf8'));
const ix = offerIndex(snap);
const ROUNDS = 'task_industrial_inspection_rounds_v1';
const AT = { territory: 'ES', as_of: '2026-12-17', limit: 50 };
const ids = (r) => r.offers.map((o) => o.offer_id);
const badInput = (f) => assert.throws(f, (e) => e instanceof OfferInputError && e.code === 'invalid_parameter');

test('every published task has English and Spanish phrases, and no phrase names two tasks', () => {
  const published = [...new Set(snap.offers.map((o) => o.task_ref).filter(Boolean))].sort();
  assert.deepEqual(published.filter((t) => !TASK_PHRASES[t]), [], 'a new task needs its reviewed phrases');
  const seen = new Map();
  for (const [ref, phrases] of Object.entries(TASK_PHRASES)) {
    assert.ok(phrases.length >= 2, ref);
    assert.equal(taskForPhrase(ref.replace(/^task_|_v\d+$/g, '')), ref, `${ref}: its own label resolves`);
    for (const p of phrases) {
      const k = normalizePhrase(p);
      assert.ok(!seen.has(k), `"${p}" is listed twice (${seen.get(k)}, ${ref})`);
      seen.set(k, ref);
      assert.equal(taskForPhrase(p), ref);
      assert.ok(p.length <= 80, `"${p}" fits the MCP task parameter`);
    }
  }
});

test('the inspection rounds phrases return the same offers as the task id at ES on 2026-12-17', () => {
  const byId = findOffers(ix, { ...AT, task: ROUNDS });
  assert.ok(byId.total > 0);
  assert.ok(!('task_resolution' in byId), 'an id is not a resolved phrase');
  const phrases = ['industrial inspection rounds', 'rondas de inspección industrial', 'RONDAS DE INSPECCION  INDUSTRIAL', 'rondas de inspección industrial'.normalize('NFD'), 'Industrial-inspection rounds'];
  for (const phrase of phrases) for (const parameter of ['q', 'task']) {
    const { task_resolution: resolution, ...found } = findOffers(ix, { ...AT, [parameter]: phrase });
    assert.deepEqual(found, byId, `${parameter}=${phrase}`);
    assert.deepEqual(resolution, [{ parameter, phrase, task_ref: ROUNDS, label: 'Industrial inspection rounds', method: 'reviewed_exact_phrase' }]);
  }
});

test('every reviewed phrase in q finds all the offers of its task, and adds only unclassified offers', () => {
  for (const [ref, phrases] of Object.entries(TASK_PHRASES)) {
    const byId = ids(findOffers(ix, { task: ref, limit: 50 }));
    for (const q of phrases) {
      const found = findOffers(ix, { q, limit: 50 });
      assert.deepEqual(found.offers.filter((o) => o.task_ref !== null).map((o) => o.offer_id), byId, q);
    }
  }
});

test('explicit filters still apply to a resolved phrase', () => {
  const q = 'rondas de inspección industrial';
  assert.deepEqual(ids(findOffers(ix, { ...AT, q, modality: 'raas' })), ids(findOffers(ix, { ...AT, task: ROUNDS, modality: 'raas' })));
  assert.equal(findOffers(ix, { ...AT, q, task: 'task_outdoor_security_patrol_v1' }).total, 0, 'the explicit task is never replaced');
  assert.equal(findOffers(ix, { ...AT, q, task: ROUNDS }).total, findOffers(ix, { ...AT, task: ROUNDS }).total);
});

test('only whole reviewed phrases resolve; anything else stays a text search or an invalid task', () => {
  for (const p of ['inspection', 'industrial inspection', 'inspection rounds industrial', 'industrial inspection round', 'industrial inspection rounds in Spain', 'hull cleaning', '']) assert.equal(taskForPhrase(p), null, p);
  const text = findOffers(ix, { q: 'humanoid', limit: 50 });
  assert.ok(!('task_resolution' in text));
  assert.ok(ids(text).includes('off_motion1_managed_humanoid_raas'), 'an unclassified offer is still found by its text');
  for (const task of ['inspect', 'industrial inspection', 'constructor', '', 7]) badInput(() => findOffers(ix, { task }));
});

test('an unclassified offer that states every word of the phrase is kept and stays unclassified; an absent task stays a text search', () => {
  const s = structuredClone(snap);
  const motion1 = s.offers.find((o) => o.offer_id === 'off_motion1_managed_humanoid_raas');
  motion1.task_description = 'Humanoid for machine tending.';
  const found = findOffers(offerIndex(s), { q: 'machine tending', limit: 50 });
  assert.equal(found.offers.find((o) => o.offer_id === motion1.offer_id)?.task_ref, null);
  assert.ok(found.offers.some((o) => o.task_ref === 'task_machine_tending_v1'));

  s.offers = s.offers.filter((o) => o.task_ref !== 'task_machine_tending_v1');
  const without = findOffers(offerIndex(s), { q: 'machine tending', limit: 50 });
  assert.ok(!('task_resolution' in without));
  assert.ok(ids(without).includes(motion1.offer_id));
});
