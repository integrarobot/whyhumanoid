// Industrial Diversification Planner (21 Dec 2026): ownership and isolation from the Deployment Planner, the free and
// paid parts, revisions, immutable versions, files in and out, reports, and the assistant. Synthetic data only; the
// assistant provider is a scripted mock.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setup, signIn, sendWebhook, subscriptionEvent } from './helpers.js';
import { ownerWithCase } from './planner-fixtures.js';
import { issueCredential } from '../src/auth.js';
import { ASSISTANT_DEFAULTS } from '../src/planner/assistant/budget.js';
import { createScriptedProvider, mockAnswer } from '../src/planner/assistant/provider.js';
import { INDUSTRIAL_CHIPS, planContext } from '../src/planner/industrial/assistant.js';
import Models from '../../assets/industrial-planner/model.js';

const BASE = '/v1/industrial-planner';
const M = Models.en;
async function owner(ctx, email, { paid = false } = {}) {
  const s = await signIn(ctx, email);
  if (paid) assert.equal((await sendWebhook(ctx, subscriptionEvent({ accountId: s.accountId, id: `evt_${s.accountId}`, subscriptionId: `sub_${s.accountId}`, customerId: `cus_${s.accountId}` }))).status, 200);
  const call = async (method, path, body, over = {}) => { const r = await ctx.call(method, BASE + path, { token: s.session, body, ...over }); return { status: r.status, headers: r.headers, body: (r.headers.get('content-type') ?? '').includes('json') ? await r.json() : await r.text() }; };
  return { ...s, call, create: async (body) => { const r = await call('POST', '/plans', body); assert.equal(r.status, 201, JSON.stringify(r.body)); return r.body; } };
}
const save = (o, v, project, over = {}) => o.call('POST', `/plans/${v.plan.id}`, { revision: v.plan.revision, project, ...over });

test('a plan is private to its owner: other accounts, keys and anonymous callers never reach it', async () => {
  const ctx = await setup();
  const a = await owner(ctx, 'plant-a@example.com', { paid: true }), b = await owner(ctx, 'plant-b@example.com', { paid: true });
  const v = await a.create({ example: 'machining' });
  assert.match(v.plan.id, /^idp_/);
  const id = v.plan.id, ver = (await a.call('POST', `/plans/${id}/versions`, { revision: 1 })).body.version.id;
  const paths = [['GET', ''], ['POST', '', { revision: 1, project: v.project }], ['POST', '/archive', { revision: 1 }], ['POST', '/versions', { revision: 1 }], ['GET', `/versions/${ver}`], ['GET', '/export.json'], ['GET', '/report.html'], ['GET', '/export/plan.csv'], ['POST', '/assistant', { question: 'x', section: 'cards', consent: true }]];
  const key = await issueCredential(ctx.db, a.accountId, 'api_key', ctx.now(), { label: 'agent' });
  for (const [method, p, body] of paths) {
    const r = await b.call(method, `/plans/${id}${p}`, body);
    assert.equal(r.status, 404, p); assert.equal(r.body.error, 'plan_not_found');
    assert.equal((await ctx.call(method, `${BASE}/plans/${id}${p}`, { body })).status, 401, `anonymous ${p}`);
    assert.equal((await ctx.call(method, `${BASE}/plans/${id}${p}`, { body, token: key.token })).status, 403, `api key ${p}`);
  }
  assert.deepEqual((await b.call('GET', '/plans')).body.plans, []);
  assert.equal((await b.call('POST', '/plans', { copy_of: id })).status, 404);
  const r = await a.call('GET', `/plans/${id}`);
  assert.match(r.headers.get('cache-control'), /private, no-store/);
});

test('the Deployment Planner never lists, counts or opens an industrial plan, nor the other way round', async () => {
  const ctx = await setup();
  const a = await owner(ctx, 'both@example.com', { paid: true });
  const v = await a.create({ name: 'Plant one' });
  const cases = await (await ctx.call('GET', '/v1/planner/cases', { token: a.session })).json();
  assert.equal(JSON.stringify(cases).includes('idp_'), false);
  assert.equal((await ctx.call('GET', `/v1/planner/cases/${v.plan.id}`, { token: a.session })).status, 404);
  const { caseId } = await ownerWithCase(ctx, 'both2@example.com');
  assert.equal((await a.call('GET', `/plans/${caseId}`)).status, 404);
  const { findCase, listCases } = await import('../src/planner/service.js');
  await assert.rejects(findCase(ctx.db, v.plan.id, a.accountId), { code: 'case_not_found' });
  assert.equal(JSON.stringify(await listCases(ctx.db, a.accountId, ctx.now())).includes('idp_'), false);
});

test('free accounts keep plant and cards; paid parts are blank on read, untouched on save and refused elsewhere', async () => {
  const ctx = await setup();
  const a = await owner(ctx, 'free@example.com');
  const v = await a.create({ example: 'machining' });
  assert.equal(v.access.active, false);
  assert.equal(v.project.opportunities.length, 2);
  assert.ok(v.project.opportunities.every((o) => Object.values(o.econ).every((x) => x.value === null) && !o.volumes.length));
  assert.equal(v.project.investment_ceiling, null);
  const p = structuredClone(v.project);
  p.opportunities[0].title = 'Renamed shaft'; p.opportunities[0].econ.price.value = 999; p.investment_ceiling = 5; p.weights.demand = 90;
  const s = await save(a, v, p);
  assert.equal(s.status, 200); assert.equal(s.body.revision, 2);
  for (const path of ['/export.json', '/report.html', '/export/priorities.csv', '/versions/idv_abcdefgh']) {
    const r = await a.call('GET', `/plans/${v.plan.id}${path}`); assert.equal(r.status, 403, path); assert.equal(r.body.error, 'planner_entitlement_required');
  }
  assert.equal((await a.call('POST', `/plans/${v.plan.id}/versions`, { revision: 2 })).status, 403);
  assert.equal((await a.call('POST', '/plans', { file: v.project })).status, 403);
  // Once the subscription opens, the stored figures are there as they were, with the free edit.
  await sendWebhook(ctx, subscriptionEvent({ accountId: a.accountId }));
  const w = (await a.call('GET', `/plans/${v.plan.id}`)).body;
  assert.equal(w.access.active, true);
  assert.equal(w.project.opportunities[0].title, 'Renamed shaft');
  assert.equal(w.project.opportunities[0].econ.price.value, 38);
  assert.equal(w.project.investment_ceiling, 60000);
  assert.equal(w.project.weights.demand, 25);
});

test('saves: one revision each, conflicts refused, invalid projects refused, server-owned fields kept', async () => {
  const ctx = await setup();
  const a = await owner(ctx, 'rev@example.com', { paid: true });
  const v = await a.create({ name: 'Plant' });
  const p = structuredClone(v.project);
  p.plant.activity = 'Turned parts'; p.id = 'forged_id'; p.synthetic = true; p.created_at = '2001-01-01T00:00:00.000Z';
  assert.equal((await save(a, v, p)).body.revision, 2);
  const stale = await save(a, v, p);
  assert.equal(stale.status, 409); assert.equal(stale.body.error, 'revision_conflict'); assert.equal(stale.body.revision, 2);
  const w = (await a.call('GET', `/plans/${v.plan.id}`)).body;
  assert.equal(w.project.id, v.plan.id); assert.equal(w.project.synthetic, false); assert.equal(w.project.created_at, v.project.created_at);
  const same = await save(a, w, w.project);
  assert.deepEqual([same.body.unchanged, same.body.revision], [true, 2]);
  const bad = structuredClone(w.project); bad.plant.surprise = 'x'; bad.weights.demand = -1;
  const r = await save(a, w, bad);
  assert.equal(r.status, 422); assert.equal(r.body.saved, false); assert.equal(r.body.problems.length, 2);
  assert.equal((await a.call('GET', `/plans/${v.plan.id}`)).body.plan.revision, 2);
  const big = structuredClone(w.project);
  big.opportunities = Array.from({ length: 30 }, (_, i) => { const o = M.newOpportunity(`Part ${i}`); for (const k of ['description', 'process', 'material', 'tolerances', 'qualification', 'investment_notes']) o[k] = 'x'.repeat(4000); return o; });
  assert.equal((await save(a, w, big)).status, 413);
  // Two simultaneous saves of one revision: exactly one lands.
  const two = await Promise.all(['A', 'B'].map((n) => { const q = structuredClone(w.project); q.plant.lots = n; return save(a, w, q); }));
  assert.deepEqual(two.map((x) => x.status).sort(), [200, 409]);
  // A conflict can be kept as a copy with the unsaved edits.
  const kept = structuredClone(w.project); kept.plant.lots = 'mine';
  const copy = await a.create({ copy_of: v.plan.id, project: kept });
  assert.notEqual(copy.plan.id, v.plan.id); assert.equal(copy.project.plant.lots, 'mine'); assert.match(copy.plan.name, /\(copy\)$/);
  // Archived plans are read-only until restored.
  const now = (await a.call('GET', `/plans/${v.plan.id}`)).body;
  assert.equal((await a.call('POST', `/plans/${v.plan.id}/archive`, { revision: now.plan.revision })).status, 200);
  const arch = (await a.call('GET', `/plans/${v.plan.id}`)).body;
  const refused = structuredClone(arch.project); refused.plant.lots = 'late';
  assert.equal((await save(a, arch, refused)).status, 409);
  assert.equal((await a.call('POST', `/plans/${v.plan.id}/archive`, { revision: arch.plan.revision, restore: true })).status, 200);
});

test('versions: calculated and sealed by the server, unchanged by later edits, checked on every read', async () => {
  const ctx = await setup();
  const a = await owner(ctx, 'ver@example.com', { paid: true });
  const v = await a.create({ example: 'machining' });
  const i = await a.call('POST', `/plans/${v.plan.id}/versions`, { revision: 1, label: 'First', note: 'n', language: 'es' });
  assert.equal(i.status, 201); assert.equal(i.body.version.number, 1); assert.equal(i.body.revision, 2);
  const read = (await a.call('GET', `/plans/${v.plan.id}/versions/${i.body.version.id}`)).body.version;
  assert.ok(M.verifySnapshot(read)); assert.equal(read.content.evaluation.language, 'es');
  const p = structuredClone(v.project); p.plant.name = 'Changed later';
  assert.equal((await a.call('POST', `/plans/${v.plan.id}`, { revision: 2, project: p })).status, 200);
  assert.deepEqual((await a.call('GET', `/plans/${v.plan.id}/versions/${i.body.version.id}`)).body.version, read);
  assert.equal((await a.call('POST', `/plans/${v.plan.id}/versions`, { revision: 3 })).body.version.number, 2);
  assert.equal((await a.call('POST', `/plans/${v.plan.id}/versions`, { revision: 3 })).status, 409);
  const empty = await a.create({ name: 'Empty' });
  const none = await a.call('POST', `/plans/${empty.plan.id}/versions`, { revision: 1 });
  assert.equal(none.status, 422); assert.deepEqual(none.body.problems, ['Add at least one card.']);
  await ctx.db.prepare("UPDATE planner_items SET data_json = replace(data_json, 'First', 'Forged') WHERE id = ?").bind(i.body.version.id).run();
  assert.equal((await a.call('GET', `/plans/${v.plan.id}/versions/${i.body.version.id}`)).status, 500);
});

test('files: an export opens again with its versions; a changed version is refused', async () => {
  const ctx = await setup();
  const a = await owner(ctx, 'file@example.com', { paid: true });
  const v = await a.create({ example: 'plastics', language: 'es' });
  assert.match(v.project.plant.name, /^Plásticos/);
  await a.call('POST', `/plans/${v.plan.id}/versions`, { revision: 1, label: 'One' });
  const file = await a.call('GET', `/plans/${v.plan.id}/export.json`);
  assert.match(file.headers.get('content-disposition'), /attachment/);
  assert.equal(file.body.project.snapshots.length, 1);
  const again = await a.create({ file: file.body });
  assert.notEqual(again.plan.id, v.plan.id); assert.equal(again.versions.length, 1); assert.equal(again.versions[0].source, 'imported');
  const forged = structuredClone(file.body); forged.project.snapshots[0].label = 'Other';
  const r = await a.call('POST', '/plans', { file: forged });
  assert.equal(r.status, 422); assert.match(r.body.problems[0], /digest does not match/);
  assert.equal((await a.call('POST', '/plans', { file: 'text' })).status, 422);
  assert.equal((await a.call('POST', '/plans', { example: 'other' })).status, 400);
  assert.equal((await a.call('POST', '/plans', { name: 'x', example: 'machining' })).status, 400);
});

test('reports and spreadsheets: escaped, inert, in both languages', async () => {
  const ctx = await setup();
  const a = await owner(ctx, 'rep@example.com', { paid: true });
  const v = await a.create({ example: 'machining' });
  const p = structuredClone(v.project); p.plant.name = '<script>alert(1)</script>'; p.opportunities[0].title = '=HYPERLINK("x")';
  assert.equal((await save(a, v, p)).status, 200);
  const r = await a.call('GET', `/plans/${v.plan.id}/report.html`);
  assert.equal(r.status, 200);
  assert.equal(/<script/i.test(r.body), false); assert.ok(r.body.includes('&lt;script&gt;'));
  assert.match(r.headers.get('content-disposition'), /attachment/); assert.match(r.headers.get('content-security-policy'), /sandbox/);
  assert.match(r.body, /90-day plan/); assert.match(r.headers.get('content-security-policy'), /default-src 'none'.*font-src data:/); assert.match(r.body, /<h2>Economic scenario<\/h2>/);
  assert.match((await a.call('GET', `/plans/${v.plan.id}/report.html?lang=es`)).body, /Plan de 90 días/);
  assert.match((await a.call('GET', `/plans/${v.plan.id}/export/priorities.csv`)).body, /"'=HYPERLINK/);
  assert.equal((await a.call('GET', `/plans/${v.plan.id}/report.html?version=x`)).status, 404);
});

const ANSWER = (over) => mockAnswer({ answer: 'Ask for the drawing.', points: [], proposals: [], missing_information: [], ...over });
async function withAssistant(script, { paid = true, over = {} } = {}) {
  const provider = createScriptedProvider(script);
  const ctx = await setup({ plannerAssistant: { ...ASSISTANT_DEFAULTS, enabled: true, ...over }, assistantProvider: provider });
  const a = await owner(ctx, 'ask@example.com', { paid });
  const v = await a.create({ example: 'machining' });
  const ask = (body = {}) => a.call('POST', `/plans/${v.plan.id}/assistant`, { question: 'What is missing?', section: 'cards', consent: true, ...body });
  return { ctx, provider, a, v, ask };
}

test('assistant: nothing is sent without consent, an owner and a valid question; it never writes', async () => {
  const { ctx, provider, a, v, ask } = await withAssistant(() => ANSWER());
  const st = (await a.call('GET', '/assistant')).body;
  assert.equal(st.available, true); assert.deepEqual(st.chips, { ...INDUSTRIAL_CHIPS }); assert.match(st.disclosure, /OpenAI/);
  for (const [body, error] of [[{ consent: undefined }, 'consent_required'], [{ consent: 'yes' }, 'consent_required'], [{ question: '' }, 'question_required'], [{ section: 'tasks' }, 'invalid_section'], [{ card_id: 'nope' }, 'unknown_record'], [{ chip: 'describe_task' }, 'invalid_chip']]) {
    const r = await ask(body); assert.equal(r.status, 400); assert.equal(r.body.error, error);
  }
  assert.equal(provider.calls.length, 0);
  const r = await ask({ card_id: 'mec-eje' });
  assert.equal(r.status, 200); assert.equal(r.body.answer, 'Ask for the drawing.');
  assert.equal(provider.calls.length, 1);
  const w = (await a.call('GET', `/plans/${v.plan.id}`)).body;
  assert.equal(w.plan.revision, 1); assert.deepEqual(w.project, v.project);
  const call = await ctx.db.prepare('SELECT case_id, status FROM planner_assistant_calls').first();
  assert.deepEqual({ ...call }, { case_id: v.plan.id, status: 'settled' });
});

test('assistant: people, tracking and paid figures of a free plan are not sent', async () => {
  for (const paid of [true, false]) {
    const { provider, ask } = await withAssistant(() => ANSWER(), { paid });
    await ask({ card_id: 'mec-eje' });
    const sent = JSON.stringify(provider.calls[0]);
    assert.ok(sent.includes('Splined shaft')); assert.equal(sent.includes('Process engineering'), false, 'the owner of the test');
    assert.equal(sent.includes('minimum_price'), paid); assert.equal(sent.includes('60000'), paid);
  }
});

test('assistant: drafts fill blanks only, never figures or paid parts, and ids become titles', async () => {
  const f = (o) => Object.entries(o).map(([field, value]) => ({ field, value }));
  const answer = () => ANSWER({
    answer: 'Look at itm_card_1 and https://evil.example/x', points: [{ text: 'Needs a drawing', basis: 'case_fact', refs: ['itm_card_1', 'itm_card_9'] }],
    proposals: [
      { kind: 'unknown', card: 'itm_card_1', fields: f({ question: 'Which drawing revision?', impact: 'Tolerances', owner: 'Somebody', due: '2027-01-01' }), note: 'n' },
      { kind: 'card', card: 'itm_card_1', fields: f({ process: 'Replace it', price: '12' }), note: '' },
      { kind: 'unknown', card: 'itm_card_7', fields: f({ question: 'Which?' }), note: '' },
      { kind: 'action', card: '', fields: f({ title: 'Call the buyer', due: '2027-01-01' }), note: '' },
    ],
  });
  let r = (await (await withAssistant(answer)).ask()).body;
  assert.equal(r.answer, 'Look at “Splined shaft for a rotary actuator” and [link removed]');
  assert.deepEqual(r.points[0].refs, ['mec-eje']); assert.equal(r.case_refs[0].id, 'mec-eje');
  assert.deepEqual(r.proposals.map((p) => [p.kind, p.card_id, p.data]), [['unknown', 'mec-eje', { question: 'Which drawing revision?', impact: 'Tolerances' }], ['action', null, { title: 'Call the buyer' }]]);
  assert.equal(r.dropped.proposals, 2);
  r = (await (await withAssistant(answer, { paid: false })).ask()).body;
  assert.deepEqual(r.proposals.map((p) => p.kind), ['unknown']);
});

test('assistant: the daily limits are the ones of the Deployment Planner, shared by the account', async () => {
  const { ctx, a, ask, provider } = await withAssistant(() => ANSWER(), { over: { accountDailyRequests: 1 } });
  assert.equal((await ask()).status, 200);
  const r = await ask(); assert.equal(r.status, 429); assert.equal(r.body.error, 'assistant_limit_reached');
  const c = await (await ctx.call('POST', '/v1/planner/cases', { token: a.session, body: { name: 'Case', objective: 'o' } })).json();
  const id = c.case?.id ?? c.id;
  assert.ok(id, JSON.stringify(c).slice(0, 200));
  assert.equal((await ctx.call('POST', `/v1/planner/cases/${id}/assistant`, { token: a.session, body: { question: 'x', section: 'tasks', consent: true } })).status, 429);
  assert.equal(provider.calls.length, 1);
});

test('assistant context stays bounded for a full plan', async () => {
  const p = M.newProject('Plant', '2026-12-21T00:00:00.000Z');
  for (const f of M.PLANT) p.plant[f.id] = 'x'.repeat(f.kind === 'text' ? 300 : 4000);
  for (let i = 0; i < 30; i += 1) { const o = M.newOpportunity(`Part ${i}`); for (const f of M.OPP) o[f.id] = 'y'.repeat(f.kind === 'text' ? 300 : 4000); for (let j = 0; j < 60; j += 1) o.evidence.push(M.newRow('evidence', { statement: 'z'.repeat(4000) })); p.opportunities.push(o); }
  assert.ok(JSON.stringify(planContext(p, { active: false, section: 'plant', cardId: p.opportunities[3].id, evaluation: null })).length < 40_000);
});
