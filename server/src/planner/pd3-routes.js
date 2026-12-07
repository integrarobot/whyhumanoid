// WH-PD3-20261207 routes: applicability comparisons of a task (and option) with a published Deployments case, and the
// intervention analysis of an economic scenario (apply the support breakdown once; propose and accept an update from
// pilot observations). Reads follow readableCase (owner session or a granted agent); writes need the owner's session.
// Paid Deployments evidence is shown only to a reader with Deployments access, decided on every request.

import { HttpError, privateJson, readJson } from '../http.js';
import { splitManaged, withManaged } from './model.js';
import { buildComparison, confirmSuggestion, deleteComparison, saveComparison } from './applicability.js';
import { breakdownTotal, propose } from './economics-analysis.js';
import { commit, entitlementOf, findCase, readableCase, writeItem } from './service.js';

const CASE = '(case_[A-Za-z0-9_-]{6,64})';
const ITEM = '(itm_[A-Za-z0-9_-]{6,64})';
const CMP = '(cmp_[A-Za-z0-9_-]{6,64})';
const parse = (s) => { try { return JSON.parse(s); } catch { return {}; } };
const revisionOf = (body) => { if (!Number.isInteger(body?.revision) || body.revision < 0) throw new HttpError(400, 'revision_required'); return body.revision; };

async function item(db, caseId, id, kind) {
  const r = id ? await db.prepare('SELECT * FROM planner_items WHERE id = ? AND case_id = ? AND deleted_at IS NULL').bind(id, caseId).first() : null;
  if (!r || (kind && r.kind !== kind)) return null;
  const [data, managed] = splitManaged(parse(r.data_json));
  return { id: r.id, kind: r.kind, status: r.status, data, managed, row: r };
}

// The observation sources a proposal may use, checked against the case's own records (no value is taken on trust).
async function checkObservations(db, caseId, observations) {
  if (!Array.isArray(observations) || !observations.length || observations.length > 20) throw new HttpError(400, 'observations_required');
  let tests = null;
  const out = [];
  for (const o of observations) {
    if (!o || typeof o !== 'object' || typeof o.parameter !== 'string' || typeof o.value !== 'number' || !Number.isFinite(o.value) || typeof o.unit !== 'string' || !o.source || typeof o.source !== 'object') throw new HttpError(400, 'invalid_observation');
    const s = o.source;
    if (s.kind === 'procurement_test') {
      tests ??= ((await (await import('./procurement/service.js')).readProcurement(db, caseId))?.tests ?? []);
      const t = tests.find((x) => x.id === s.id && !x.archived_at);
      if (!t || !['performed', 'accepted', 'vendor_claim'].includes(t.data?.status ?? t.status)) throw new HttpError(422, 'observation_source_not_a_result');
      const d = t.data ?? t;
      if (d.result_value !== o.value) throw new HttpError(422, 'observation_value_differs_from_source');
      out.push({ ...o, basis: d.status === 'vendor_claim' ? 'vendor_claim' : 'measured', source: { kind: 'procurement_test', id: t.id, label: `${d.title}${d.result_source ? ` (${d.result_source})` : ''}`.slice(0, 500), date: d.accepted_on ?? d.tested_on ?? null, status: d.status, unit_text: d.unit ?? null } });
    } else if (s.kind === 'assumption') {
      const a = await item(db, caseId, s.id, 'assumption');
      if (!a || Number(String(a.data.value ?? '').replace(',', '.')) !== o.value) throw new HttpError(422, 'observation_value_differs_from_source');
      out.push({ ...o, basis: a.data.basis === 'measured' ? 'measured' : a.data.basis === 'quoted' ? 'quoted' : a.data.basis === 'vendor_claim' ? 'vendor_claim' : 'user_assumption', source: { kind: 'assumption', id: a.id, label: `${a.data.title}${a.data.source ? ` (${a.data.source})` : ''}`.slice(0, 500), date: a.data.date ?? null, status: a.status, unit_text: a.data.unit ?? null } });
    } else if (s.kind === 'manual') {
      if (typeof s.label !== 'string' || !s.label.trim() || s.label.length > 500) throw new HttpError(400, 'observation_source_label_required');
      out.push({ ...o, basis: 'user_assumption', source: { kind: 'manual', id: null, label: s.label.trim(), date: typeof s.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s.date) ? s.date : null } });
    } else throw new HttpError(400, 'invalid_observation_source');
  }
  return out;
}

export function pd3Routes({ db, config, requireSession, requireAuth, deploymentsAccess }) {
  const access = async (account, now) => Boolean(deploymentsAccess && await deploymentsAccess(account, now));
  const ctxOf = (account, caseId, expected, now) => ({ caseId, accountId: account.accountId, expected, now, config });
  const requirePlanner = async (caseId, now) => { if (!(await entitlementOf(db, caseId, now, config)).active) throw new HttpError(403, 'planner_entitlement_required'); };
  return [
    // The live comparison (no write). The saved assessments of a matching comparison are shown with it.
    ['GET', new RegExp(`^/v1/planner/cases/${CASE}/compare$`), async (request, now, m, url) => {
      const account = await requireAuth(request, now);
      const row = await readableCase(db, account, m[1]);
      const task = await item(db, row.id, url.searchParams.get('task'), 'task');
      if (!task) throw new HttpError(422, 'task_required');
      const optionId = url.searchParams.get('option');
      const option = optionId ? await item(db, row.id, optionId, 'option') : null;
      if (optionId && !option) throw new HttpError(422, 'option_not_found');
      const dep = url.searchParams.get('deployment') ?? '';
      if (!/^dep_[a-z0-9_]{1,80}$/.test(dep)) throw new HttpError(400, 'invalid_deployment_id');
      const saved = (task.managed?.evidence_comparisons ?? []).find((c) => c.deployment_id === dep && (c.option_ref ?? null) === (option?.id ?? null));
      const view = await buildComparison(db, { task, option, context: parse(row.context_json), deploymentId: dep, access: await access(account, now), assessments: saved?.assessments ?? {} });
      return privateJson(200, { ...view, saved_comparison_id: saved?.id ?? null });
    }],
    ['POST', new RegExp(`^/v1/planner/cases/${CASE}/comparisons$`), async (request, now, m) => {
      const account = await requireSession(request, now);
      const row = await findCase(db, m[1], account.accountId);
      const body = await readJson(request, 32_768);
      const expected = revisionOf(body);
      if (row.revision !== expected) throw Object.assign(new HttpError(409, 'revision_conflict'), { body: { revision: row.revision } });
      return privateJson(200, await saveComparison(db, ctxOf(account, row.id, expected, now), body, { access: await access(account, now) }));
    }],
    ['POST', new RegExp(`^/v1/planner/cases/${CASE}/comparisons/${CMP}/delete$`), async (request, now, m) => {
      const account = await requireSession(request, now);
      const row = await findCase(db, m[1], account.accountId);
      const body = await readJson(request);
      const expected = revisionOf(body);
      if (row.revision !== expected) throw Object.assign(new HttpError(409, 'revision_conflict'), { body: { revision: row.revision } });
      return privateJson(200, await deleteComparison(db, ctxOf(account, row.id, expected, now), body.task_ref, m[2]));
    }],
    ['POST', new RegExp(`^/v1/planner/cases/${CASE}/comparisons/${CMP}/suggestions$`), async (request, now, m) => {
      const account = await requireSession(request, now);
      const row = await findCase(db, m[1], account.accountId);
      const body = await readJson(request, 16_384);
      const expected = revisionOf(body);
      if (row.revision !== expected) throw Object.assign(new HttpError(409, 'revision_conflict'), { body: { revision: row.revision } });
      const r = await confirmSuggestion(db, account, ctxOf(account, row.id, expected, now), { ...body, comparison_id: m[2] }, writeItem, now);
      return privateJson(r.saved === false ? 422 : 200, r);
    }],

    // Apply the support breakdown once: the scenario's aggregate support input becomes the breakdown total, recorded as
    // applied. Nothing else changes; a later edit of either side is reported by the analysis, never overwritten.
    ['POST', new RegExp(`^/v1/planner/cases/${CASE}/scenarios/${ITEM}/apply-breakdown$`), async (request, now, m) => {
      const account = await requireSession(request, now);
      const row = await findCase(db, m[1], account.accountId);
      await requirePlanner(row.id, now);
      const body = await readJson(request);
      const expected = revisionOf(body);
      const sc = await item(db, row.id, m[2], 'scenario');
      if (!sc?.data.intervention?.breakdown) throw new HttpError(422, 'no_breakdown');
      const total = breakdownTotal(sc.data.intervention.breakdown);
      if (total.status !== 'ok') return privateJson(422, { saved: false, problems: total.missing.map((f) => ({ field: f, problem: 'required' })) });
      const index = sc.data.intervention.scenario_index ?? 0;
      const econ = JSON.parse(JSON.stringify(sc.data.economics));
      const target = econ.scenarios?.[index];
      if (!target) throw new HttpError(422, 'no_scenario_at_index');
      const before = target.support.hours_per_unit?.value ?? null;
      target.support.hours_per_unit = { ...(target.support.hours_per_unit ?? {}), value: total.hours_per_unit, unit: 'h/unit', source: `Support breakdown total: ${total.parts.map((p) => `${p.id} ${p.formula}`).join(' + ')}`.slice(0, 2000) };
      const data = { ...sc.data, economics: econ, intervention: { ...sc.data.intervention, breakdown: { ...sc.data.intervention.breakdown, applied_value: total.hours_per_unit } } };
      const r = await writeItem(db, account, row.id, sc.id, { revision: expected, data }, now, { config });
      return privateJson(r.saved === false ? 422 : 200, { ...r, applied: { from: before, to: total.hours_per_unit, unit: 'h/unit' } });
    }],
    // A proposed update from pilot observations: no write.
    ['POST', new RegExp(`^/v1/planner/cases/${CASE}/scenarios/${ITEM}/proposal$`), async (request, now, m) => {
      const account = await requireSession(request, now);
      const row = await findCase(db, m[1], account.accountId);
      await requirePlanner(row.id, now);
      const sc = await item(db, row.id, m[2], 'scenario');
      if (!sc?.data.economics) throw new HttpError(422, 'no_scenario_inputs');
      const obs = await checkObservations(db, row.id, (await readJson(request, 32_768)).observations);
      return privateJson(200, propose(sc.data.economics, sc.data.intervention ?? {}, obs));
    }],
    // Accepting a proposal creates a NEW draft scenario with the mapping as its provenance; the reviewed one is kept.
    ['POST', new RegExp(`^/v1/planner/cases/${CASE}/scenarios/${ITEM}/proposal/accept$`), async (request, now, m) => {
      const account = await requireSession(request, now);
      const row = await findCase(db, m[1], account.accountId);
      await requirePlanner(row.id, now);
      const body = await readJson(request, 32_768);
      const expected = revisionOf(body);
      const sc = await item(db, row.id, m[2], 'scenario');
      if (!sc?.data.economics) throw new HttpError(422, 'no_scenario_inputs');
      const p = propose(sc.data.economics, sc.data.intervention ?? {}, await checkObservations(db, row.id, body.observations));
      if (p.status !== 'ok') return privateJson(422, { saved: false, proposal: p });
      const title = `${sc.data.title} · update from pilot observations ${new Date(now * 1000).toISOString().slice(0, 10)}`.slice(0, 200);
      const created = await writeItem(db, account, row.id, null, { revision: expected, kind: 'scenario', status: 'draft', data: { ...sc.data, title, economics: p.proposed.economics, intervention: p.proposed.intervention } }, now, { config });
      if (created.saved === false) return privateJson(422, created);
      const provenance = { derived_from: sc.id, derived_from_title: sc.data.title, derived_from_status: sc.status, accepted_at: now, mapping: p.mapping, rejected: p.rejected };
      const fresh = await item(db, row.id, created.item.id, 'scenario');
      const { revision } = await commit(db, {
        caseId: row.id, accountId: account.accountId, expected: created.revision, now,
        events: [{ kind: 'scenario_proposal_accepted', summary: `Scenario "${title}" created from "${sc.data.title}" with ${p.mapping.length} mapped observation${p.mapping.length === 1 ? '' : 's'}`, itemId: fresh.id }],
        statements: ({ guard, args }) => [db.prepare(`UPDATE planner_items SET data_json = ?, updated_at = ? WHERE id = ? AND case_id = ? AND deleted_at IS NULL AND ${guard}`).bind(JSON.stringify(withManaged(fresh.data, { ...(fresh.managed ?? {}), provenance })), now, fresh.id, row.id, ...args)],
      });
      return privateJson(201, { saved: true, revision, item_id: fresh.id, kept: sc.id, provenance });
    }],
  ];
}
