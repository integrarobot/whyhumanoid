// Brief projection of the capability answers (17 Dec 2026), over the published files and the real readers and service.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { briefCapabilityAnswer } from '../src/capabilities/brief.js';
import { capabilityAnswer, readCapabilities } from '../src/capabilities/public.js';
import { answer, plan } from '../src/capabilities/service.js';
import { readOfferIndex } from '../src/offers/public.js';
import { readPublicOtherRobots } from '../src/other-robots/public.js';

const LIMIT = 12_000;
const INSPECTION = 'task_industrial_inspection_rounds_v1';
const fetchPublic = async (path) => new Response(readFileSync(new URL(`../..${path}`, import.meta.url), 'utf8'), { headers: { 'content-type': 'application/json' } });
const ask = (op, params) => capabilityAnswer(fetchPublic, op,
  ['find_capabilities', 'assess_task_feasibility'].includes(op) ? { ...params, detail: 'full' } : params);
const size = (x) => JSON.stringify(x).length;
const cite = (k) => k.source_id ?? k.record;
const offersOf = (c, role) => c.records.filter((l) => l.role === role).map((l) => l.ref);
// The assessment writes values shared by every offer once.
const offerRows = (b) => b.offers.list.map((o) => ({ ...b.offers.common, ...o }));

function deepFreeze(v) {
  if (v && typeof v === 'object' && !Object.isFrozen(v)) { Object.freeze(v); Object.values(v).forEach(deepFreeze); }
  return v;
}

test('both pilot answers stay under the size target and say how to get the full one', async () => {
  for (const [op, params] of [['find_capabilities', {}], ['assess_task_feasibility', { task: INSPECTION }], ['assess_task_feasibility', { task: INSPECTION, territory: 'ES' }]]) {
    const full = await ask(op, params);
    const brief = briefCapabilityAnswer(full);
    assert.ok(size(brief) < LIMIT, `${op} ${JSON.stringify(params)}: ${size(brief)} characters, full ${size(full)}`);
    assert.equal(brief.operation, op);
    assert.equal(brief.detail, 'brief');
    assert.deepEqual(brief.request, full.request);
    assert.match(brief.full_detail.how, /detail=full/);
    assert.ok(brief.full_detail.omitted);
    assert.equal(brief.note, full.note);
    assert.equal(brief.snapshot.reviewed_at, full.snapshot.reviewed_at);
    for (const [k, r] of Object.entries(full.snapshot.records)) assert.equal(brief.snapshot.records_exported_at[k], r.exported_at);
  }
});

test('discovery keeps every entry with its scope, permission, unknowns, offers, dates and resolvable citations', async () => {
  const full = await ask('find_capabilities', {});
  const brief = briefCapabilityAnswer(full);
  assert.equal(brief.total, full.total);
  assert.deepEqual(brief.capabilities.map((c) => c.id), full.capabilities.map((c) => c.id));
  full.capabilities.forEach((c, i) => {
    const b = brief.capabilities[i];
    assert.equal(b.task_id, c.task_id);
    assert.equal(b.summary, c.summary);
    assert.equal(b.evidence_stage, c.evidence_stage.id);
    assert.equal(b.robot_scope, c.robot_scope.note);
    assert.deepEqual(b.robots ?? [], c.robot_scope.names);
    assert.equal(b.permission.status, c.permission.status);
    if (c.permission.status !== 'not_applicable') assert.equal(b.permission.text, c.permission.text);
    assert.deepEqual(b.unknowns, c.unknowns.map((u) => u.text));
    assert.deepEqual(b.offers ?? [], offersOf(c, 'offer'));
    assert.deepEqual(b.offers_inclusion_unknown ?? [], offersOf(c, 'offer_inclusion_unknown'));
    assert.deepEqual(b.cites, [...new Set(c.claims.map(cite))]);
    for (const k of c.claims) {
      if (k.source_id) assert.ok(Object.values(brief.sources[k.source_id]).includes(k.as_of.date), k.id);
      else assert.ok(brief.records[k.record].claim_dates[k.as_of.basis].includes(k.as_of.date), k.id);
    }
  });
  for (const s of full.sources) assert.equal(brief.sources[s.id].url, s.url);
  assert.equal(brief.other_supported_tasks, undefined);
});

test('a filtered discovery names the other tasks, also when nothing matches', async () => {
  const full = await ask('find_capabilities', { task: 'container unloading' });
  const brief = briefCapabilityAnswer(full);
  assert.deepEqual([...brief.other_supported_tasks, full.request.resolved_task].sort(), full.supported_tasks.map((t) => t.id).sort());
  const none = briefCapabilityAnswer(await ask('find_capabilities', { task: 'container unloading', robot: 'ANYmal X' }));
  assert.equal(none.total, 0);
  assert.deepEqual(none.capabilities, []);
  assert.equal(none.other_supported_tasks.length, full.supported_tasks.length);
});

test('human work, installation and runtime stay separate, and what is not stated reads as not established', async () => {
  const full = await ask('find_capabilities', {});
  const brief = briefCapabilityAnswer(full);
  const read = { enabled_version: (c) => c.enabled_version, commercial: (c) => c.commercial, skill_reuse: (c) => c.portability.skill, licence: (c) => c.portability.licence, human_work: (c) => c.human_work, installation: (c) => c.economics.installation, runtime: (c) => c.economics.runtime };
  assert.deepEqual(brief.unstated.fields, Object.keys(read));
  assert.equal(brief.unstated.status, 'not_established');
  full.capabilities.forEach((c, i) => {
    const b = brief.capabilities[i];
    for (const [field, statement] of Object.entries(read)) {
      const s = statement(c);
      assert.equal(b.stated?.[field], s.status === 'stated' ? s.text : undefined, `${c.id} ${field}`);
      assert.equal(Boolean(b.not_applicable?.includes(field)), s.status === 'not_applicable', `${c.id} ${field}`);
    }
  });
  const stretch = brief.capabilities.find((c) => c.id === 'cap-stretch-container-unloading');
  assert.ok(stretch.stated.human_work);
  assert.ok(stretch.stated.installation);
  assert.equal(stretch.stated.runtime, undefined);
});

test('the assessment keeps every claim, unknown, check and the open verdict', async () => {
  for (const task of ['industrial inspection rounds', 'multi cobot coordination', 'container unloading', 'robot skill development']) {
    const full = await ask('assess_task_feasibility', { task });
    const brief = briefCapabilityAnswer(full);
    assert.equal(brief.feasibility, 'not_established');
    assert.equal(brief.total_customer_cost, null);
    assert.deepEqual(brief.validation, full.validation);
    assert.deepEqual(brief.next_checks, full.next_checks.map((c) => c.text));
    full.candidates.forEach((c, i) => {
      const b = brief.candidates[i];
      assert.equal(b.id, c.id);
      assert.deepEqual(b.claims, c.claims.map((k) => ({ id: k.id, kind: k.kind, text: k.text, date: k.as_of.date, date_basis: k.as_of.basis, cites: cite(k) })));
      assert.deepEqual(b.unknowns, c.unknowns.map((u) => u.text));
      for (const k of b.claims) assert.ok(brief.sources?.[k.cites]?.url || Object.hasOwn(brief.records, k.cites), k.id);
      for (const l of c.records.filter((x) => x.record && !['robot_family', 'offer', 'offer_inclusion_unknown'].includes(x.role))) {
        const r = brief.records[l.ref];
        assert.equal(r.path, l.record.path);
        assert.equal(r.limitations, l.record.limitations);
        assert.deepEqual(r.requirements ?? [], l.record.requirements ?? []);
        if (l.role === 'case') for (const k of ['status', 'site', 'country', 'reported_date']) assert.equal(r[k], l.record[k]);
      }
      for (const l of c.records.filter((x) => x.role === 'robot_family')) assert.ok(brief.context_records.includes(l.ref));
    });
  }
});

test('offers keep their ids, exact territory, terms, gaps and limitations', async () => {
  const full = await ask('assess_task_feasibility', { task: INSPECTION, territory: 'es' });
  const brief = briefCapabilityAnswer(full);
  assert.deepEqual(brief.territory, full.territory);
  assert.equal(brief.territory.code, 'ES');
  const rows = offerRows(brief);
  assert.deepEqual(rows.map((o) => o.ref), full.offers.map((o) => o.ref));
  full.offers.forEach((o, i) => {
    const b = rows[i];
    for (const k of ['path', 'modality', 'offer_status', 'model_scope', 'territory_basis', 'territory_match', 'acceptance_criteria', 'minimum_term_months', 'last_checked_at']) assert.deepEqual(b[k], o[k], `${o.ref} ${k}`);
    assert.deepEqual(b.territories ?? [], o.territories);
    assert.equal(b.price_status, o.price.status);
    assert.deepEqual(b.candidates, full.candidates.filter((c) => offersOf(c, 'offer').includes(o.ref)).map((c) => c.id));
    for (const g of o.gaps) {
      const [kind, name] = g.field.split(':');
      if (kind === 'charge') assert.ok(b.charge_gaps.includes(g.reason));
      if (kind === 'responsibility') assert.ok(b.responsibility_gaps[g.reason].includes(name), g.field);
    }
    assert.equal(brief.offers.limitations.find((l) => l.refs.includes(o.ref)).text, o.limitations);
  });
});

test('a task without offers or a robot outside the task keeps its gap', async () => {
  const unloading = briefCapabilityAnswer(await ask('assess_task_feasibility', { task: 'container unloading' }));
  assert.equal(unloading.offers, undefined);
  assert.ok(unloading.gaps.some((g) => g.code === 'no_linked_offer' && g.text));
  const outside = briefCapabilityAnswer(await ask('assess_task_feasibility', { task: 'container unloading', robot: 'ANYmal X' }));
  assert.ok(outside.gaps.some((g) => g.code === 'robot_not_documented_for_task'));
});

test('changed and missing records are flagged in both answers', async () => {
  const file = structuredClone(await readCapabilities(fetchPublic));
  const model = 'other_robot_model:OR-M-BD-SPOT';
  const gone = 'other_robot_case:OR-C-GF-SPOT-INSPECTION';
  for (const r of file.capabilities.flatMap((c) => c.refs)) if (r.ref === model) r.reviewed = '2000-01-01';
  const robots = await readPublicOtherRobots(fetchPublic);
  const live = { offers: await readOfferIndex(fetchPublic), other_robots: { ...robots, cases: robots.cases.filter((c) => `other_robot_case:${c.case_id}` !== gone) } };
  for (const op of ['find_capabilities', 'assess_task_feasibility']) {
    const brief = briefCapabilityAnswer(answer(file, live, plan(file, op, { task: INSPECTION })));
    const alert = (ref) => brief.record_alerts.filter((a) => a.ref === ref);
    assert.deepEqual(alert(model).map((a) => a.state), ['changed_since_review']);
    assert.deepEqual(alert(gone).map((a) => a.state), ['missing']);
    assert.ok(brief.record_alerts.every((a) => a.text));
    assert.equal(brief.records[gone].path, null);
    assert.ok(brief.records[model].path);
  }
});

test('the projection is pure and idempotent, and other operations pass through', async () => {
  const full = deepFreeze(structuredClone(await ask('assess_task_feasibility', { task: INSPECTION })));
  const brief = briefCapabilityAnswer(full);
  assert.deepEqual(briefCapabilityAnswer(full), brief);
  assert.equal(briefCapabilityAnswer(brief), brief);
  for (const [op, params] of [['check_agent_compatibility', { interface: 'orbit', robot: 'Spot' }], ['get_capability_history', { capability: 'cap-mhs-multi-cobot' }], ['get_relevant_changes', { since: '2026-12-01' }]]) {
    const other = await ask(op, params);
    assert.equal(briefCapabilityAnswer(other), other);
  }
  const error = { error: 'unsupported_task', detail: null };
  assert.equal(briefCapabilityAnswer(error), error);
});
