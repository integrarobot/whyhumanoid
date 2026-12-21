// Buyers and orders: contract, no plan counted as a sale, coverage of every case and programme, no paid field, page.
//   node --no-warnings --test tools/test-commercial-evidence.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { DEPLOYMENTS_PUBLIC } from '../server/src/access/fields.js';
import { COMMERCIAL_PATH, CONTRACT_KINDS, EVENT_KINDS, buildCommercial, filterCommercial, reviewProblems } from '../server/src/deployments/commercial.js';
import { publicCases } from '../server/src/public/cases.js';
import { buildFromRepository, readReview } from './commercial-evidence.mjs';
import { commercialCaseLine, renderCommercialPage } from './commercial-evidence-view.mjs';

const root = new URL('../', import.meta.url);
const read = (p) => JSON.parse(readFileSync(new URL(p, root), 'utf8'));
const rows = read('data/preview/deployments.json').rows;
const programmes = read('data/deployments/programs.json');
const s = buildFromRepository();
const caseId = (path) => s.cases.find(c => c.path === path).case_id;
const rel = (id) => s.relationships.find((r) => r.relationship_id === id);
const problems = (mutate) => { const x = structuredClone(readReview()); mutate(x, (id) => x.relationships.find((r) => r.relationship_id === id)); return reviewProblems(x, rows, programmes); };

test('the published snapshot is the build and covers every public case and every programme once', () => {
  assert.deepEqual(read('data/deployments/commercial.json'), s);
  assert.deepEqual(s.cases.map((c) => c.case_id), publicCases(rows).map((c) => c.id));
  assert.deepEqual(s.relationships.map((r) => r.programme_id).filter(Boolean).sort(), programmes.programs.map((p) => p.program_id).sort());
  for (const p of programmes.programs) assert.equal(s.relationships.find((r) => r.programme_id === p.program_id).programme_markers.length, p.milestones.length, p.program_id);
  for (const r of s.relationships) assert(r.gaps.length && r.next_checks.length, r.relationship_id);
});

test('a plan, target or ceiling is never a contracted quantity', () => {
  for (const r of s.relationships) for (const e of r.events) for (const q of e.quantities) if (q.stage === 'contracted') assert(CONTRACT_KINDS.includes(e.kind), e.event_id);
  assert(problems((x, r) => { r('cr_gxo_apptronik').events.find((e) => e.kind === 'letter_of_intent').quantities[0].stage = 'contracted'; }).some((p) => /cannot be contracted/.test(p)));
  assert(problems((x, r) => { r('cr_zalando_nomagic').events.find((e) => e.kind === 'planned_expansion').quantities[0].stage = 'planned'; }).some((p) => /is a ceiling/.test(p)));
  assert(!Object.keys(s.counts).some((k) => /unit|robot/.test(k)), 'robot numbers are never totalled');
});

test('the named reference relationships keep their distinct meanings', () => {
  const a = rel('cr_gxo_agility'), b = rel('cr_gxo_apptronik'), f = rel('cr_fedex_dexterity'), z = rel('cr_zalando_nomagic');
  assert.equal(a.commitment.state, 'signed_agreement');
  assert.equal(a.events.find((e) => e.kind === 'signed_agreement').model, 'raas');
  assert(a.changes.includes('planned_expansion') && !a.changes.includes('renewal'));
  assert.equal(b.commitment.state, 'letter_of_intent');
  const pilot = s.cases.find((c) => c.case_id === caseId('/deployments/apptronik-gxo-us-pilot-2026/'));
  assert.equal(pilot.commitment, 'not_established', 'the letter of intent stays with its own case');
  assert.deepEqual(f.changes, ['extension']);
  assert.equal(f.strongest_customer_evidence.speaker, 'customer');
  assert(f.latest_report.published > f.strongest_customer_evidence.published && f.latest_report.speaker === 'media');
  assert.deepEqual(z.events.flatMap((e) => e.quantities).map((q) => [q.number, q.stage]).sort((m, n) => m[0] - n[0]), [[10, 'deployed'], [50, 'ceiling']]);
});

test('unsupported or misplaced evidence is refused', () => {
  const first = (r) => r('cr_gxo_agility').events[0];
  for (const mutate of [
    (x, r) => { first(r).claim_text = 'fixture'; }, (x, r) => { first(r).case_ids = [caseId('/deployments/nomagic-zalando-lahr/')]; },
    (x, r) => { first(r).source.url = 'http://example.com'; }, (x, r) => { first(r).source.published = '2027-01-01'; },
    (x, r) => { first(r).statement = '<b>fixture</b>'; }, (x, r) => { r('cr_gxo_agility').parties[0].basis = 'rec_missing'; },
    (x, r) => { r('cr_gxo_agility').case_ids.pop(); }, (x) => { x.relationships.splice(x.relationships.findIndex(y => y.programme_id), 1); }, (x) => { x.relationships.push(x.relationships[0]); },
    (x, r) => { r('cr_china_post_robotera').events[0].kind = 'renewal'; },
  ]) assert(problems(mutate).length, String(mutate));
  assert.throws(() => buildCommercial({}, rows, programmes));
});

test('paid Deployments fields cannot reach the snapshot', () => {
  const paid = rows.map((r) => ({ ...r, site_name: 'PAID-FIXTURE', claim_text: 'PAID-FIXTURE', metric_value: 'PAID-FIXTURE', relationship_status: 'PAID-FIXTURE' }));
  assert(!JSON.stringify(buildCommercial(readReview(), paid, programmes)).includes('PAID-FIXTURE'));
  const keys = new Set(s.relationships.flatMap((r) => [...Object.keys(r), ...r.events.flatMap((e) => Object.keys(e))]).concat(s.cases.flatMap((c) => Object.keys(c))));
  for (const k of ['site_name', 'site_city', 'claim_text', 'metric_value', 'confidence', 'notes', 'commercial_status']) assert(!DEPLOYMENTS_PUBLIC.includes(k) && !keys.has(k), k);
});

test('filters select by buyer, supplier, status, commitment and change', () => {
  const gxo = filterCommercial(s, { buyer: 'gxo' });
  assert.deepEqual(gxo.relationships.map((r) => r.relationship_id).sort(), ['cr_gxo_agility', 'cr_gxo_apptronik', 'cr_gxo_reflex', 'cr_kion_gxo_epinoy']);
  assert.deepEqual(filterCommercial(s, { buyer: 'GXO', commitment: 'letter_of_intent' }).cases.map((c) => c.case_id), [caseId('/deployments/apptronik-gxo-loi-rollout-2027/')]);
  assert(filterCommercial(s, { supplier: 'dexterity', change: 'extension', status: 'unc' }).cases.length === 1);
  assert.equal(filterCommercial(s).cases.length, s.cases.length);
  for (const bad of [{ status: 'x' }, { commitment: 'sale' }, { change: 'pilot' }]) assert.throws(() => filterCommercial(s, bad));
});

test('the page is complete without JavaScript, with unique ids and working internal links', () => {
  const html = renderCommercialPage(s);
  const ids = [...html.matchAll(/ id="([^"]+)"/g)].map((m) => m[1]);
  assert.equal(new Set(ids).size, ids.length);
  for (const [, id] of html.matchAll(/href="#([^"]+)"/g)) assert(ids.includes(id), id);
  assert.equal((html.match(/class="cx-case"/g) ?? []).length, s.cases.length);
  assert.equal((html.match(/class="cx-rel"/g) ?? []).length, s.relationships.length);
  assert.equal((html.match(/ hidden/g) ?? []).length, 3, 'only the form and the two empty messages start hidden');
  assert(!/—|undefined|\[object|null</.test(html));
  assert(commercialCaseLine(s, caseId('/deployments/dexterity-fedex-hagerstown/')).includes('#cr_fedex_dexterity'));
  assert(commercialCaseLine(s, caseId('/deployments/dexterity-fedex-tracy/')).includes('#cr_fedex_dexterity'));
  assert.equal(commercialCaseLine(s, 'missing-case'), '');
  assert(Object.values(EVENT_KINDS).every((k) => ['commitment', 'operation', 'change', 'open'].includes(k.axis)));
});

test('the built site links the page from Deployments, the reviewed cases and the sitemap', () => {
  const page = readFileSync(new URL(`${COMMERCIAL_PATH.slice(1)}index.html`, root), 'utf8');
  assert(page.includes(renderCommercialPage(s).slice(0, 2000)));
  assert(readFileSync(new URL('deployments/index.html', root), 'utf8').includes(`href="${COMMERCIAL_PATH}"`));
  assert(readFileSync(new URL('sitemap.xml', root), 'utf8').includes(`${COMMERCIAL_PATH}</loc>`));
  assert(read('tools/permalinks.json').deployment_commercial.includes(COMMERCIAL_PATH));
  for (const c of s.cases) if (c.relationship_id) { const f = new URL(`${c.path.slice(1)}index.html`, root); assert(existsSync(f) && readFileSync(f, 'utf8').includes(`${COMMERCIAL_PATH}#${c.relationship_id}`), c.path); }
});

test('scope, dates and commercial evidence stay separate across sites', () => {
  const hotel = rel('cr_henn_na_hotels');
  assert(hotel.events.some(e => e.source.published === null && e.checked_on));
  assert(!renderCommercialPage(s).includes('datetime="null"'));
  const k = rel('cr_kroger_ocado');
  assert(k.changes.includes('closure'));
  const order = k.events.find(e => e.kind === 'order');
  assert.deepEqual(order.case_ids, [caseId('/deployments/ocado-kroger-detroit/')]);
  for (const id of k.events.find(e => e.kind === 'closure').case_ids)
    assert.notEqual(s.cases.find(c => c.case_id === id).commitment, 'order');
  const f = rel('cr_fedex_dexterity');
  assert(f.cases.some(c => c.outside_programme && c.path.endsWith('/dexterity-fedex-tracy/')));
  assert(problems((x,r) => { delete r('cr_fedex_dexterity').outside_programme; }).some(p => /cases differ/.test(p)));
  for (const r of s.relationships) for (const c of r.cases.filter(c => c.outside_programme))
    assert(r.events.some(e => e.case_ids.includes(c.case_id)));
  const eqt = s.relationships.find(r => r.buyer === 'EQT');
  assert(eqt.events.some(e => e.quantities.some(q => q.number === 10000 && q.stage === 'ceiling')));
});

test('follow-up distinguishes customer outcomes, reasons, payments and commitments', () => {
  const follow = s.cases.filter(c => c.outcome);
  assert.equal(follow.length, s.counts.followed);
  assert(follow.length > 0);
  for (const c of follow) {
    const o = c.outcome;
    assert.equal(o.case_id, c.case_id);
    assert(o.sources.length && o.sources.every(z => z.url.startsWith('https://')));
    assert.equal(o.price_type === 'unknown', o.price === null);
    assert(commercialCaseLine(s,c.case_id).includes('#case-' + c.path.split('/')[2]));
  }
  const kr = filterCommercial(s,{buyer:'Kroger',stage:'ended',price:'paid',evidence:'reason'});
  assert.equal(kr.cases.length, 3);
  assert.equal(new Set(kr.cases.map(c => c.outcome.price)).size,1);
  assert(kr.cases.every(c => c.outcome.price.includes('350 million')));
  assert.equal(filterCommercial(s,{buyer:'GXO',stage:'planned',price:'paid'}).cases.length,0);
  assert(filterCommercial(s,{buyer:'Walmart',price:'contract'}).cases.some(c => c.outcome.price.includes('6 billion')));
  for (const q of [{stage:'sold'},{price:'revenue'},{evidence:'hidden'}]) assert.throws(() => filterCommercial(s,q));
  for (const change of [
    x => x.outcomes.push(x.outcomes[0]),
    x => { x.outcomes[0].sources=[]; },
    x => { x.outcomes[0].detail='private'; },
    x => { x.outcomes[0].sources[0].url='javascript:void(0)'; },
    x => { x.outcomes[0].price_type='unknown'; x.outcomes[0].price='USD 1'; },
    x => { x.outcomes[0].price_type='paid'; x.outcomes[0].price=null; },
  ]) assert(problems(change).length);
});
