// Deployment history over D1 (1 Dec 2026): builds the shared model (server/src/deployments/history.js) for one access
// scope from what D1 serves, for the HTTP rows routes, MCP get_rows and the subscriber case history. The public scope
// reads only stored public values (premium_rows.preview_data, the allowlist of server/src/access/fields.js) of the
// reviewed milestones and of Deployments; the full scope reads every value. The private revision table is never read here.

import { buildHistory, caseHistory, caseSummary, filterUpdates } from './history.js';

const missingTable = (error) => /no such table/i.test(String(error?.message ?? error));

async function rows(db, dataset, scope) {
  const col = scope === 'full' ? 'data' : 'preview_data';
  const res = await db.prepare(`SELECT ${col} AS data, snapshot_id FROM premium_rows WHERE dataset = ? AND visibility = 'customer' AND ${col} IS NOT NULL ORDER BY position`).bind(dataset).all();
  const list = res.results ?? [];
  return { rows: list.map((r) => JSON.parse(r.data)), snapshot: list[0]?.snapshot_id ?? null };
}

// A Worker running before migration 0007 has no receipts and no withheld milestones: an empty answer.
async function optionalRows(db, sql) {
  try {
    return (await db.prepare(sql).all()).results ?? [];
  } catch (error) {
    if (missingTable(error)) return [];
    throw error;
  }
}
const publications = (db) => optionalRows(db, 'SELECT update_id, first_published_at FROM deployment_update_publications');
// Milestones whose records changed after review (server/src/deployments/import.js): ids only, never the revisions.
const withheld = async (db) => (await optionalRows(db, 'SELECT update_id FROM deployment_update_stale')).map((r) => r.update_id);

export async function loadHistoryModel(db, scope) {
  const s = scope === 'full' ? 'full' : 'public';
  const [updates, deployments, pubs, held] = await Promise.all([rows(db, 'deployment-updates', s), rows(db, 'deployments', s), publications(db), withheld(db)]);
  return { model: buildHistory({ updates: updates.rows, deployments: deployments.rows, publications: pubs, scope: s, withheld: held }), snapshot: updates.snapshot };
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
