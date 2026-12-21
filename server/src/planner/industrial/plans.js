// Industrial Diversification Planner (21 Dec 2026): private plans, one per plant, owned by one account. No new schema: a
// plan is a planner_cases row whose id starts with idp_ (a case id starts with case_, so no Deployment Planner, diagnostic,
// agent, OAuth or operator route can address one) and whose context_json holds the working project; an issued version is an
// insert-only planner_items row (no route updates or deletes it). Revisions, write tokens, history and the Planner right
// are the Deployment Planner's own (../service.js). The record model, calculations and report are the shared core of
// assets/industrial-planner/, so the browser and this server never disagree on a figure.
//
// Same rights as the Deployment Planner. Free for any signed-in account: the plant and the cards (part, evidence,
// competitors, buyers, unknowns, next test, team decision). With an active Planner (subscription, internal access, or a
// right recorded on the plan): economics, priorities, the 90-day plan, versions, reports, exports and tracking. Without
// it the stored values are neither sent nor changed: reads leave them blank and saves keep them as they were.

import Models from '../../../../assets/industrial-planner/model.js';
import Calcs from '../../../../assets/industrial-planner/calc.js';
import Reports from '../../../../assets/industrial-planner/report.js';
import Examples from '../../../../assets/industrial-planner/examples.js';
import { HttpError } from '../../http.js';
import { newId } from '../../crypto.js';
import { accessOfAccountId } from '../../entitlements.js';
import { INDUSTRIAL_PREFIX, commit, conflict, entitlementOf, today } from '../service.js';

export const MARKER = 'industrial_diversification_plan';
export const EXAMPLES = ['machining', 'plastics'];
export const MAX_PLANS = 50;
// D1 stores at most 2 MB per value. The working project and each version stay below it, and the whole file below the
// 8 MB an import accepts, so an exported plan can always be opened again.
export const BYTES = Object.freeze({ project: 700_000, version: 1_800_000, versions: 6_500_000, file: 8_100_000 });
const bytes = (s) => new TextEncoder().encode(s).byteLength;
const parse = (s) => { try { return JSON.parse(s); } catch { return null; } };
const iso = (now) => new Date(now * 1000).toISOString();
const refuse = (status, code, body) => Object.assign(new HttpError(status, code), { body });
export const languageOf = (v) => (v === 'es' ? 'es' : 'en');

const blankEcon = () => Models.en.newOpportunity('x').econ;
const defaults = () => { const p = Models.en.newProject('x', '2026-01-01T00:00:00.000Z'); return { weights: p.weights, investment_ceiling: null, actions: [], action_overrides: {}, tracking: [] }; };
// What an account without an active Planner reads: the free parts, with the rest blank.
export const redact = ({ report, ...p }) => ({ ...p, ...defaults(), opportunities: p.opportunities.map((o) => ({ ...o, econ: blankEcon(), volumes: [] })) });
// What that account may write: its free parts over the stored plan. A card it removes takes its own economics with it.
export function mergeFree(stored, incoming) {
  const was = new Map(stored.opportunities.map((o) => [o.id, o]));
  const ids = new Set(incoming.opportunities.map((o) => o.id));
  const { report, ...free } = incoming; // the text of the report belongs to the paid part
  return {
    ...free, ...(stored.report ? { report: stored.report } : {}), currency: stored.currency, plan_start: stored.plan_start, investment_ceiling: stored.investment_ceiling, weights: stored.weights,
    action_overrides: stored.action_overrides, tracking: stored.tracking,
    actions: stored.actions.map((a) => (a.opportunity && !ids.has(a.opportunity) ? { ...a, opportunity: '' } : a)),
    opportunities: incoming.opportunities.map((o) => ({ ...o, econ: was.get(o.id)?.econ ?? blankEcon(), volumes: was.get(o.id)?.volumes ?? [] })),
  };
}

export async function findPlan(db, planId, accountId) {
  const row = planId.startsWith(INDUSTRIAL_PREFIX) ? await db.prepare('SELECT * FROM planner_cases WHERE id = ? AND account_id = ?').bind(planId, accountId).first() : null;
  const stored = row ? parse(row.context_json) : null;
  // Another account's plan answers exactly like a missing one.
  if (!row || stored?.kind !== MARKER || !stored.project) throw new HttpError(404, 'plan_not_found');
  return { row, project: { ...stored.project, id: row.id, revision: row.revision, updated_at: iso(row.updated_at), snapshots: [] } };
}
export async function requireActive(db, planId, now, config) {
  if (!(await entitlementOf(db, planId, now, config)).active) throw new HttpError(403, 'planner_entitlement_required');
}

// The stored form: the project without its versions (own rows) and without what the row already says.
function pack(project) {
  const { snapshots, ...rest } = project;
  const json = JSON.stringify({ kind: MARKER, project: rest });
  if (bytes(json) > BYTES.project) throw refuse(413, 'plan_too_large', { limit_bytes: BYTES.project });
  return json;
}
const nameOf = (p) => p.plant.name.trim().slice(0, 300) || 'Unnamed plant';
function check(project, language) {
  const M = Models[languageOf(language)];
  let errors;
  try { errors = M.validateProject(project); } catch { errors = [M.lang === 'es' ? 'La estructura no es válida.' : 'The structure is not valid.']; }
  return errors.slice(0, 20);
}
const contentOf = (p) => { const { snapshots, revision, updated_at, ...rest } = p; return Models.en.canonical(rest); };

async function insertPlan(db, account, project, now, { versions = [], summary }) {
  const n = await db.prepare(`SELECT COUNT(*) AS n FROM planner_cases WHERE account_id = ? AND archived_at IS NULL AND substr(id, 1, 4) = '${INDUSTRIAL_PREFIX}'`).bind(account.accountId).first();
  if (Number(n?.n ?? 0) >= MAX_PLANS) throw new HttpError(409, 'plan_limit_reached');
  const id = newId('idp');
  const stored = { ...project, id, revision: 1, created_at: iso(now), updated_at: iso(now) };
  const json = pack(stored);
  const packed = versions.map((v) => ({ v, json: JSON.stringify(v) }));
  if (packed.some((x) => bytes(x.json) > BYTES.version) || packed.reduce((s, x) => s + bytes(x.json), 0) > BYTES.versions) throw refuse(413, 'versions_too_large', { limit_bytes: BYTES.versions });
  await db.batch([
    db.prepare("INSERT INTO planner_cases (id, account_id, name, objective, phase, revision, context_json, created_at, updated_at) VALUES (?, ?, ?, ?, 'exploring', 1, ?, ?, ?)")
      .bind(id, account.accountId, nameOf(stored), stored.plant.objective, json, now, now),
    ...packed.map((x) => db.prepare("INSERT INTO planner_items (id, case_id, kind, data_json, status, position, origin, source_key, created_at, updated_at) VALUES (?, ?, 'decision', ?, 'imported', ?, 'owner', ?, ?, ?)")
      .bind(newId('idv'), id, x.json, x.v.number, x.v.id, now, now)),
    db.prepare("INSERT INTO planner_events (id, case_id, revision, at, actor, kind, summary) VALUES (?, ?, 1, ?, 'owner', 'plan_created', ?)").bind(newId('evt'), id, now, summary.slice(0, 500)),
  ]);
  return id;
}

// Creates a plan: empty ({ name }), from a synthetic example ({ example }), from an exported file ({ file }, active Planner)
// or as a copy of an own plan ({ copy_of, project? }: the project is the browser's unsaved state after a conflict).
export async function createPlan(db, account, body, now, { config = null } = {}) {
  const language = languageOf(body.language), M = Models[language];
  const given = ['name', 'example', 'file', 'copy_of'].filter((k) => body[k] !== undefined);
  if (given.length !== 1) throw new HttpError(400, 'invalid_request');
  if (body.example !== undefined) {
    if (!EXAMPLES.includes(body.example)) throw new HttpError(400, 'unknown_example');
    const p = Examples[language][body.example]();
    return { id: await insertPlan(db, account, { ...p, plan_start: today(now) }, now, { summary: `Synthetic example copied: ${p.plant.name}` }) };
  }
  if (body.copy_of !== undefined) {
    const { project } = await findPlan(db, String(body.copy_of), account.accountId);
    let next = project;
    if (body.project !== undefined) {
      const r = await candidate(db, project, body.project, language, now, config);
      if (r.problems) return r;
      next = r.next;
    }
    const plant = { ...next.plant, name: (next.plant.name + (language === 'es' ? ' (copia)' : ' (copy)')).slice(0, 300) };
    return { id: await insertPlan(db, account, { ...next, plant }, now, { summary: `Copied from ${project.plant.name}` }) };
  }
  if (body.file !== undefined) {
    if (!(await accessOfAccountId(db, config, account.accountId, now)).active) throw new HttpError(403, 'planner_entitlement_required');
    const p = body.file && typeof body.file === 'object' && body.file.project && typeof body.file.project === 'object' ? body.file.project : body.file;
    const problems = check(p, language);
    if (problems.length) return { problems };
    return { id: await insertPlan(db, account, p, now, { versions: p.snapshots, summary: `Opened from a file: ${p.plant.name}` }) };
  }
  if (typeof body.name !== 'string' || !body.name.trim()) throw new HttpError(400, 'name_required');
  if (body.name.trim().length > M.LIMITS.text) throw new HttpError(400, 'too_long');
  return { id: await insertPlan(db, account, M.newProject(body.name.trim(), iso(now)), now, { summary: `Plan created: ${body.name.trim()}` }) };
}

// The project a write would store: validated as sent, limited to what the account may change, with server-owned fields.
async function candidate(db, stored, incoming, language, now, config) {
  if (!incoming || typeof incoming !== 'object' || Array.isArray(incoming)) throw new HttpError(400, 'invalid_request');
  const own = { schema_version: stored.schema_version, id: stored.id, synthetic: stored.synthetic, created_at: stored.created_at, updated_at: iso(now), revision: stored.revision, snapshots: [] };
  const sent = { ...incoming, ...own };
  let problems = check(sent, language);
  if (problems.length) return { problems };
  const active = (await entitlementOf(db, stored.id, now, config)).active;
  const next = active ? sent : { ...mergeFree(stored, sent), ...own };
  problems = check(next, language);
  return problems.length ? { problems } : { next };
}

const same = (a, b) => Models.en.canonical(a) === Models.en.canonical(b);
function changeSummary(a, b) {
  const out = [], was = new Map(a.opportunities.map((o) => [o.id, o]));
  if (!same(a.plant, b.plant) || a.investment_ceiling !== b.investment_ceiling || a.currency !== b.currency) out.push('Plant');
  if (!same(a.weights, b.weights)) out.push('Weights');
  for (const o of b.opportunities) { const w = was.get(o.id); if (!w) out.push(`Card added: ${o.title}`); else if (!same(w, o)) out.push(`Card “${o.title}”`); was.delete(o.id); }
  for (const o of was.values()) out.push(`Card removed: ${o.title}`);
  if (!same([a.actions, a.action_overrides, a.plan_start], [b.actions, b.action_overrides, b.plan_start])) out.push('90-day plan');
  if (!same(a.report ?? null, b.report ?? null)) out.push('Report text');
  if (!same(a.tracking, b.tracking)) out.push('Tracking');
  return `Changed: ${out.slice(0, 5).map((s) => s.slice(0, 90)).join('; ') || 'project data'}${out.length > 5 ? ` and ${out.length - 5} more` : ''}`;
}
const expectRevision = (body) => { if (!Number.isInteger(body?.revision) || body.revision < 0) throw new HttpError(400, 'revision_required'); return body.revision; };

export async function savePlan(db, account, planId, body, now, { config = null } = {}) {
  const { row, project } = await findPlan(db, planId, account.accountId);
  const expected = expectRevision(body);
  if (row.revision !== expected) throw conflict(row.revision);
  const { next, problems } = await candidate(db, project, body.project, body.language, now, config);
  if (problems) return { saved: false, problems };
  if (contentOf(next) === contentOf(project)) return { saved: true, unchanged: true, revision: row.revision, updated_at: row.updated_at };
  const json = pack(next);
  const { revision } = await commit(db, {
    caseId: planId, accountId: account.accountId, expected, now,
    events: [{ kind: 'plan_changed', summary: changeSummary(project, next) }],
    statements: ({ guard, args }) => [db.prepare(`UPDATE planner_cases SET context_json = ?, name = ?, objective = ?, context_updated_at = ? WHERE id = ? AND ${guard}`).bind(json, nameOf(next), next.plant.objective, now, planId, ...args)],
  });
  return { saved: true, revision, updated_at: now };
}

export async function archivePlan(db, account, planId, body, now) {
  await findPlan(db, planId, account.accountId);
  const restore = body.restore === true;
  const { revision } = await commit(db, {
    caseId: planId, accountId: account.accountId, expected: expectRevision(body), now, allowArchived: true,
    events: [{ kind: restore ? 'plan_restored' : 'plan_archived', summary: restore ? 'Plan restored' : 'Plan archived' }],
    statements: ({ guard, args }) => [db.prepare(`UPDATE planner_cases SET archived_at = ? WHERE id = ? AND ${guard}`).bind(restore ? null : now, planId, ...args)],
  });
  return { saved: true, revision };
}

// ---- Versions ----
const VERSION_META = `id, status, json_extract(data_json, '$.number') AS number, json_extract(data_json, '$.label') AS label, json_extract(data_json, '$.note') AS note, json_extract(data_json, '$.issued_at') AS issued_at, json_extract(data_json, '$.sha256') AS sha256`;
export async function listVersions(db, planId) {
  return (await db.prepare(`SELECT ${VERSION_META} FROM planner_items WHERE case_id = ? AND kind = 'decision' ORDER BY number`).bind(planId).all()).results
    .map(({ status, ...v }) => ({ ...v, source: status === 'imported' ? 'imported' : 'issued' }));
}
export async function readVersion(db, planId, versionId) {
  const r = await db.prepare("SELECT data_json FROM planner_items WHERE id = ? AND case_id = ? AND kind = 'decision'").bind(versionId, planId).first();
  if (!r) throw new HttpError(404, 'version_not_found');
  const v = JSON.parse(r.data_json);
  // The stored digest is checked on every read: an altered row is reported, never shown as an issued version.
  if (!Models.en.verifySnapshot(v)) throw new HttpError(500, 'version_integrity_failed');
  return v;
}

// Issues a version: the server calculates the results and the digest from the stored plan, never from the browser's.
export async function issueVersion(db, account, planId, body, now, { config = null } = {}) {
  const { row, project } = await findPlan(db, planId, account.accountId);
  await requireActive(db, planId, now, config);
  const expected = expectRevision(body), language = languageOf(body.language), M = Models[language];
  if (row.revision !== expected) throw conflict(row.revision);
  for (const [k, max] of [['label', M.LIMITS.text], ['note', M.LIMITS.paragraph]]) if (body[k] !== undefined && (typeof body[k] !== 'string' || body[k].length > max)) throw new HttpError(400, 'invalid_field');
  const problems = M.issueProblems(project);
  if (problems.length) return { issued: false, problems };
  const used = await db.prepare("SELECT COUNT(*) AS n, MAX(position) AS top, SUM(length(CAST(data_json AS BLOB))) AS size FROM planner_items WHERE case_id = ? AND kind = 'decision'").bind(planId).first();
  if (Number(used?.n ?? 0) >= M.LIMITS.snapshots) throw new HttpError(409, 'version_limit_reached');
  const p = { ...project, snapshots: [{ number: Number(used?.top ?? 0) }] };
  const version = M.createSnapshot(p, Calcs[language].evaluate({ ...project }, today(now)), body.label ?? '', body.note ?? '', iso(now));
  const json = JSON.stringify(version);
  if (bytes(json) > BYTES.version || Number(used?.size ?? 0) + bytes(json) > BYTES.versions) throw refuse(413, 'versions_too_large', { limit_bytes: BYTES.versions });
  const id = newId('idv');
  const { revision } = await commit(db, {
    caseId: planId, accountId: account.accountId, expected, now,
    events: [{ kind: 'version_issued', summary: `Version ${version.number} issued${version.label ? `: ${version.label}` : ''}`, itemId: id }],
    statements: ({ guard, args }) => [db.prepare(`INSERT INTO planner_items (id, case_id, kind, data_json, status, position, origin, source_key, created_at, updated_at)
        SELECT ?, ?, 'decision', ?, 'issued', ?, 'owner', ?, ?, ? WHERE ${guard}`).bind(id, planId, json, version.number, version.id, now, now, ...args)],
  });
  return { issued: true, revision, version: { id, source: 'issued', number: version.number, label: version.label, note: version.note, issued_at: version.issued_at, sha256: version.sha256 } };
}

// ---- Reading ----
export async function planView(db, account, planId, now, { config = null } = {}) {
  const { row, project } = await findPlan(db, planId, account.accountId);
  const ent = await entitlementOf(db, planId, now, config);
  const history = (await db.prepare('SELECT revision, at, actor, kind, summary FROM planner_events WHERE case_id = ? ORDER BY revision DESC, at DESC LIMIT 100').bind(planId).all()).results;
  return {
    plan: { id: row.id, name: row.name, revision: row.revision, created_at: row.created_at, updated_at: row.updated_at, archived: Boolean(row.archived_at) },
    access: { active: ent.active, status: ent.status, source: ent.source },
    project: ent.active ? project : redact(project),
    versions: ent.active ? await listVersions(db, planId) : [],
    history, today: today(now),
  };
}

export async function listPlans(db, account, now, { config = null } = {}) {
  const { results } = await db.prepare(`SELECT id, name, revision, context_json, updated_at, archived_at FROM planner_cases WHERE account_id = ? AND substr(id, 1, 4) = '${INDUSTRIAL_PREFIX}' ORDER BY archived_at IS NOT NULL, updated_at DESC LIMIT 200`).bind(account.accountId).all();
  const access = await accessOfAccountId(db, config, account.accountId, now);
  const { results: rights } = await db.prepare(`SELECT case_id FROM planner_entitlements WHERE account_id = ? AND status = 'active' AND (term_ends_at IS NULL OR term_ends_at > ?)`).bind(account.accountId, now).all();
  const own = new Set(rights.map((r) => r.case_id));
  const { results: counts } = await db.prepare(`SELECT case_id, COUNT(*) AS n FROM planner_items WHERE kind = 'decision' AND case_id IN (SELECT id FROM planner_cases WHERE account_id = ? AND substr(id, 1, 4) = '${INDUSTRIAL_PREFIX}') GROUP BY case_id`).bind(account.accountId).all();
  const versions = new Map(counts.map((c) => [c.case_id, Number(c.n)]));
  return {
    active: access.active,
    plans: results.map((r) => {
      const p = parse(r.context_json)?.project, active = access.active || own.has(r.id);
      const first = active && p ? Calcs.en.evaluate({ ...p, id: r.id }, today(now)).opportunities.find((o) => o.rank === 1) : null;
      return { id: r.id, name: r.name, revision: r.revision, updated_at: r.updated_at, archived: Boolean(r.archived_at), synthetic: Boolean(p?.synthetic), cards: p?.opportunities.length ?? 0, versions: active ? versions.get(r.id) ?? 0 : null, first_option: first?.title ?? null, planner_active: active };
    }),
  };
}

// ---- Exports and reports (active Planner) ----
export async function exportPlan(db, account, planId, now, { config = null } = {}) {
  const { project } = await findPlan(db, planId, account.accountId);
  await requireActive(db, planId, now, config);
  const { results } = await db.prepare("SELECT data_json FROM planner_items WHERE case_id = ? AND kind = 'decision' ORDER BY position").bind(planId).all();
  return { format: Models.en.SCHEMA, exported_at: iso(now), note: 'Working plan of the plant as recorded by its owner. Results are scenarios on the data entered, not measured performance or a guarantee of orders.', project: { ...project, snapshots: results.map((r) => JSON.parse(r.data_json)) } };
}
export async function planReport(db, account, planId, now, { versionId = null, language = 'en', config = null } = {}) {
  const { project } = await findPlan(db, planId, account.accountId);
  await requireActive(db, planId, now, config);
  if (versionId) {
    const v = await readVersion(db, planId, versionId);
    return { html: Reports[Reports.languageOf(v)].documentHtml({ project: v.content.project, evaluation: v.content.evaluation, version: v, today: today(now) }), suffix: `v${v.number}` };
  }
  const lang = languageOf(language);
  return { html: Reports[lang].documentHtml({ project, evaluation: Calcs[lang].evaluate(project, today(now)), version: null, today: today(now) }), suffix: 'draft' };
}
export async function planCsv(db, account, planId, now, { which, language = 'en', config = null } = {}) {
  const { project } = await findPlan(db, planId, account.accountId);
  await requireActive(db, planId, now, config);
  const lang = languageOf(language), ev = Calcs[lang].evaluate(project, today(now));
  return which === 'plan' ? Reports[lang].planCsv(project, ev) : Reports[lang].prioritiesCsv(project, ev);
}
