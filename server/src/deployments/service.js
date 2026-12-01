// Deployment history over D1 (1 Dec 2026): builds the shared model (server/src/deployments/history.js) for one access
// scope from what D1 serves, for the HTTP rows routes, MCP get_rows and the subscriber case history. The public scope
// reads only stored public values (premium_rows.preview_data, the allowlist of server/src/access/fields.js) of the
// reviewed milestones and of Deployments; the full scope reads every value. The private revision table is never read here.

import { buildHistory, caseHistory, caseSummary, filterUpdates } from './history.js';

const missingTable = (error) => /no such table/i.test(String(error?.message ?? error));

// One SQL statement (a tagged UNION ALL), so an import committing meanwhile can never mix two snapshots: the milestones
// and the Deployments rows at the scope's values (preview_data only for the public scope), the publication receipts
// and the withheld milestone ids. The private revision tables are never read here.
const COL = { full: 'data', public: 'preview_data' };
const historySql = (scope, withReceipts) => {
  const col = COL[scope];
  const parts = [
    `SELECT 'u' AS k, position AS pos, ${col} AS v, snapshot_id AS s FROM premium_rows WHERE dataset = 'deployment-updates' AND visibility = 'customer' AND ${col} IS NOT NULL`,
    `SELECT 'd', position, ${col}, NULL FROM premium_rows WHERE dataset = 'deployments' AND visibility = 'customer' AND ${col} IS NOT NULL`,
  ];
  if (withReceipts) {
    parts.push("SELECT 'p', 0, json_object('update_id', update_id, 'first_published_at', first_published_at), NULL FROM deployment_update_publications");
    parts.push("SELECT 'x', 0, update_id, NULL FROM deployment_update_stale");
  }
  return `${parts.join(' UNION ALL ')} ORDER BY k, pos`;
};

export async function loadHistoryModel(db, scope) {
  const s = scope === 'full' ? 'full' : 'public';
  let results;
  try {
    results = (await db.prepare(historySql(s, true)).all()).results ?? [];
  } catch (error) {
    // A Worker running before migration 0007 has no receipts and no withheld milestones.
    if (!missingTable(error)) throw error;
    results = (await db.prepare(historySql(s, false)).all()).results ?? [];
  }
  const updates = [];
  const deployments = [];
  const pubs = [];
  const held = [];
  let snapshot = null;
  for (const r of results) {
    if (r.k === 'u') { updates.push(JSON.parse(r.v)); snapshot ??= r.s; }
    else if (r.k === 'd') deployments.push(JSON.parse(r.v));
    else if (r.k === 'p') pubs.push(JSON.parse(r.v));
    else if (r.k === 'x') held.push(r.v);
  }
  return { model: buildHistory({ updates, deployments, publications: pubs, scope: s, withheld: held }), snapshot };
}

// One filtered page for a scope. Naming one deployment_id adds its case summary (coverage and the latest milestone, with
// established false and every candidate when source dates leave the order open), and for subscribers its case history.
export async function queryUpdates(db, { scope, params }) {
  const { model, snapshot } = await loadHistoryModel(db, scope);
  const result = filterUpdates(model, params);
  if (!result.ok) return result;
  const dep = result.filters.deployment_id;
  const history = model.scope === 'full' && dep ? caseHistory(model, dep) : null;
  return { ...result, snapshot, ...(dep ? { case: caseSummary(model, dep) } : {}), ...(history ? { history } : {}) };
}
