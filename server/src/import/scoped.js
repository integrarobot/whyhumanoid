// Scoped import (26 Nov 2026): re-import only the Deployments graph tabs (Deployments, Clean Entities, Evidence
// Relations) from the private workbook, writing only what changed, so a grouped Deployments review can be published
// within the D1 daily write allowance (100,000 rows on the free plan) where a full import (about 32,000 rows written,
// because every tab and the whole search index are deleted and rewritten) would not fit. Since 26 Nov 2026 the Investment
// tab (stocks) can be scoped too, alone: its rows and their search documents only, with the relation graphs, the public
// projection and the company dossiers left untouched, because none of them reads it. The same holds for Humanoids,
// Integrators and (27 Nov 2026) the Components tab. Since 30 Nov 2026 Benchmarks and Benchmark Results can be scoped
// together, validating their Dataset links against the rows D1 already serves without importing the Datasets tab.
// Since 30 Nov 2026 the Software directory too (alone or with Benchmarks): its canonical entries, their identities and
// search documents, with the enrichment block H:W validated exactly as in the full import and never stored.
//
// Same rules as the full import (server/src/import/run.js): the same normalisation and validation per tab, the same
// relation graphs (rebuilt from the imported Deployments and Clean Entities rows, the other one read from D1 when it is
// not in scope), the same public projection and the same search documents; all in one transaction, so a failure
// changes nothing. Other workbook tabs are not read or replaced; stored D1 rows may be read as validation inputs.
//
// dry_run: normalises and compares with what D1 holds, writes nothing (not even an import_runs row), and returns the
// changes and an estimate of the rows D1 would write, for checking against the day's remaining allowance first.

import { DATASETS_BY_ID, tabValues } from '../datasets.js';
import { newId } from '../crypto.js';
import { ImportError, normalizeTab } from './normalize.js';
import { loadConfig, relationStatements, validConfig } from '../relations/store.js';
import { companyDocs, humanoidAliases, searchDoc } from '../search/index.js';
import { resolveIdentities } from './identity.js';
import { publicProjection } from '../public/projection.js';
import { componentProblems } from '../components/catalogue.js';
import { linkProblems } from '../components/links.js';
import { atlasProblems } from '../benchmarks/atlas.js';
import { atlasProblems as dataAtlasProblems } from '../data-atlas/atlas.js';
import { updateProblems } from '../deployments/updates.js';
import { parseScopeRow, scopeProblems } from '../deployments/scope.js';
import { HISTORY_WRITES, associationStatements, driftProblems, inPlaceProblems, liveRevisionProblems, publicationStatements, revisionStatements, revisionsOf, staleStatements, loadHistoryState, reviewState, updatesImportProblems } from '../deployments/import.js';

// Tabs a scoped import may replace: the inputs of the Deployments relation graph and its evidence links, and (26 Nov
// 2026) the Investment tab of listed companies and the Humanoids catalogue, free tabs no graph or projection reads.
// Since 27 Nov 2026 also the Integrators catalogue: a free tab that no relation graph, public projection or company
// dossier reads either, so only its rows and its own search documents change.
export const GRAPH_DATASETS = ['deployments', 'entities', 'evidence-links'];
// Since 27 Nov 2026 also the Components tab: its product table (hardware) and its related software block
// (component-software), the two datasets read from that one tab. No relation graph, public projection or company dossier
// reads them; the import validates them together with componentProblems, exactly as the full import does, with the block
// not in scope read from D1.
export const COMPONENT_DATASETS = ['hardware', 'component-software'];
// The evaluation catalogue and its observations are one import scope: validating a replacement against an old half
// could accept a snapshot that never existed in the workbook. Datasets is read from D1 only to validate both-way links.
export const BENCHMARK_DATASETS = ['benchmarks', 'benchmark-results'];
// The learning-data catalogue and its measurements are replaced together. Links are checked against the
// currently served benchmarks, without importing unrelated workbook changes or Components.
export const DATA_ATLAS_DATASETS = ['datasets', 'dataset-metrics'];
// Since 30 Nov 2026 the two optional tabs next to Components (server/src/components/links.js): the mechanical
// classification and the component-robot relations. Each replaces only its own rows, checked against the Components
// catalogue (D1, or the incoming rows when Components is in the same import) and the reviewed Humanoids catalogue.
export const LINK_DATASETS = ['component-classification', 'component-robot-relations'];
// Since 30 Nov 2026 the Software directory (Qualia batch): a free tab no relation graph, public projection, company
// dossier or other tab's validation reads. normalizeTab applies the full import's rules: the canonical directory
// (header and section rows out, exact identities merged, reconciliation reported), identities from identity_registry
// (prefix sw) and the enrichment block H:W, whose problems stop the import; H:W itself is never stored in D1.
// The legacy Other Robots directory is also independent of the graph and Components.
export const DIRECTORY_DATASETS = ['software', 'other-robots'];
// Since 1 Dec 2026 the optional Deployment Updates tab (ops/deployments/history-contract.md, section 7.3), always alone:
// it replaces only its own rows. The Deployments tab of the same read is used only to hash the records the reviewed rows
// reference, which must equal the revisions D1 serves now (run the deployments scope first otherwise); the milestones
// are validated against the Deployments rows D1 serves. The revisions of those rows are stored (the baseline on the
// first run) and each new reviewed product update gets its publication receipt, in the same batch.
export const HISTORY_DATASETS = ['deployment-updates'];
// Since 7 Dec 2026 the optional Deployment Scope tab (ops/deployments/scope-contract.md), always alone: it replaces only
// its own rows, validated against the Deployments rows D1 serves (records of the same case, a cited source).
export const SCOPE_DATASETS = ['deployment-scope'];
export const SCOPED_DATASETS = [...GRAPH_DATASETS, 'stocks', 'humanoids', 'integrators', ...COMPONENT_DATASETS, ...BENCHMARK_DATASETS, ...LINK_DATASETS, ...DIRECTORY_DATASETS, ...HISTORY_DATASETS, ...DATA_ATLAS_DATASETS, ...SCOPE_DATASETS];
// Tabs a scoped import reads besides the tabs it replaces: the Deployments tab, for the record hashes only.
export const extraReadTabs = (datasets) => (datasets?.includes('deployment-updates') ? ['Deployments'] : []);
const COMPONENT_ID = /^CMP-[A-Z]{3}-\d{3,}$/;

// Rows D1 writes per statement, counting the table and each index (premium_rows: primary key and two indexes;
// search_docs and relation_graphs: primary key). snapshot_id is in no index (premium_rows_order is dataset and
// position, premium_rows_preview dataset and preview_rank), so a snapshot-only update writes the row alone. An upper
// estimate, for planning only; D1 reports the real figure.
// identity_registry: primary key and the unique id index; an update changes neither.
const WRITES = { rowInsert: 4, rowDelete: 4, rowUpdate: 4, rowSnapshot: 1, docUpsert: 4, docDelete: 2, graph: 4, config: 2, run: 2, identityInsert: 3, identityUpdate: 1 };

const same = (a, b) => a.position === b.position && a.sheet_row === b.sheet_row && a.preview_rank === b.preview_rank
  && a.visibility === b.visibility && a.data === b.data && a.preview_data === b.preview_data;
const DOC_FIELDS = ['position', 'title', 'subtitle', 'names', 'haystack', 'tags', 'link'];

export function validScopedDatasets(datasets, componentIds = null, benchmarkIds = null, humanoidIds = null, datasetIds = null) {
  return Array.isArray(datasets) && datasets.length > 0
    && datasets.every((id) => SCOPED_DATASETS.includes(id))
    && (!datasets.some((id) => SCOPE_DATASETS.includes(id)) || (datasets.length === 1 && (componentIds === null || componentIds === undefined) && (benchmarkIds === null || benchmarkIds === undefined)))
    && (!datasets.some((id) => HISTORY_DATASETS.includes(id)) || (datasets.length === 1 && (componentIds === null || componentIds === undefined) && (benchmarkIds === null || benchmarkIds === undefined)))
    && (!datasets.some((id) => BENCHMARK_DATASETS.includes(id)) || BENCHMARK_DATASETS.every((id) => datasets.includes(id)))
    && (!datasets.some((id) => DATA_ATLAS_DATASETS.includes(id)) || DATA_ATLAS_DATASETS.every((id) => datasets.includes(id)))
    && validComponentIds(datasets, componentIds)
    && validBenchmarkIds(datasets, componentIds, benchmarkIds)
    && validHumanoidIds(datasets, componentIds, benchmarkIds, humanoidIds)
    && validDatasetIds(datasets, componentIds, benchmarkIds, humanoidIds, datasetIds);
}
// An id-selected Datasets import (15 Dec 2026): a non-empty list of distinct dataset ids, only with the two Datasets tabs
// alone in scope and never with another selector. Every selected dataset must already be served: its row and its metrics
// are taken from the workbook, so a correction of a published dataset does not wait for a new one that is held back.
// A workbook dataset that is not selected is never added, and every unselected stored row keeps its stored values.
// Without dataset_ids the datasets scope behaves as before.
const DATASET_ID = /^ds-[a-z0-9]+(?:-[a-z0-9]+)*$/;
export function validDatasetIds(datasets, componentIds, benchmarkIds, humanoidIds, datasetIds) {
  if (datasetIds === null || datasetIds === undefined) return true;
  return Array.isArray(datasetIds) && datasetIds.length > 0 && datasetIds.length <= 50
    && datasetIds.every((id) => typeof id === 'string' && DATASET_ID.test(id))
    && new Set(datasetIds).size === datasetIds.length
    && datasets.length === 2 && DATA_ATLAS_DATASETS.every((id) => datasets.includes(id))
    && [componentIds, benchmarkIds, humanoidIds].every((x) => x === null || x === undefined);
}
// An id-selected Humanoids import (7 Dec 2026, Optimus history, Codex): a non-empty list of distinct catalogue ids, only
// with the Humanoids tab alone in scope and never with component or benchmark ids. Every selected id must already be
// registered and served: its row is replaced in place from the workbook (id, position, preview rank and order kept), and
// nothing is removed or reallocated. Only a row selected by its page (NEW_HUMANOID, below) is ever added. Every unselected stored row keeps its stored bytes, and the identity registry
// is written only for the selected rows (their aliases and last_seen, as a full import would). Without humanoid_ids the
// humanoids scope behaves exactly as before.
// Catalogue ids are newId('hum'): 12 random bytes in base64url.
// A row without an identity of its own (no page, or a page shared with another robot) is served with a pending id formed
// from its sheet row. Since 15 Dec 2026 it can be selected too, under stricter conditions (unresolvedHumanoid, below).
const HUMANOID_ID = /^(?:hum_[A-Za-z0-9_-]{16}|pending_humanoids_r[1-9][0-9]{0,4})$/;
const PENDING_HUMANOID = /^pending_humanoids_r(\d+)$/;
// A new robot (15 Dec 2026) is selected by its natural key, the page of its workbook row ("web|example.com/robot"), never
// by a sheet row, which moves. It is appended under the conditions of newHumanoid (below) with a newly allocated id.
const NEW_HUMANOID = /^web\|[^\s,|]+$/;
export function validHumanoidIds(datasets, componentIds, benchmarkIds, humanoidIds) {
  if (humanoidIds === null || humanoidIds === undefined) return true;
  return Array.isArray(humanoidIds) && humanoidIds.length > 0 && humanoidIds.length <= 20
    && humanoidIds.every((id) => typeof id === 'string' && (HUMANOID_ID.test(id) || NEW_HUMANOID.test(id)))
    && new Set(humanoidIds).size === humanoidIds.length
    && datasets.length === 1 && datasets[0] === 'humanoids'
    && (componentIds === null || componentIds === undefined) && (benchmarkIds === null || benchmarkIds === undefined);
}
const storedRowsOf = async (db, id) => ((await db.prepare('SELECT row_id, position, sheet_row, preview_rank, visibility, data, preview_data FROM premium_rows WHERE dataset = ? ORDER BY position').bind(id).all()).results ?? []);
// The workbook row of a served pending id. It must be on the sheet row the id names, carry the same Lab and Robot as the
// served row, and be the only row of that name on both sides: the id is never moved to another robot. The row stays
// unresolved even if it now has a page of its own (only a full import allocates identities), and it is refused if that
// page already identifies another Humanoids id.
const humanoidName = (d) => JSON.stringify([String(d?.Lab ?? '').trim(), String(d?.Robot ?? '').trim()]);
function unresolvedHumanoid(hid, served, incomingRows, storedNames, keyCount, registeredKeys) {
  const data = JSON.parse(served.data);
  const own = humanoidName(data);
  const sheetRow = Number(PENDING_HUMANOID.exec(hid)[1]);
  const row = incomingRows.find((r) => r.sheetRow === sheetRow);
  if (data.identity_status !== 'unresolved' || served.sheet_row !== sheetRow) return { problem: `${hid} is not served as the unresolved row of sheet row ${sheetRow}` };
  if (!row || humanoidName(row.data) !== own) return { problem: `${hid}: sheet row ${sheetRow} no longer holds ${own}; an unresolved row is never matched by position alone` };
  if (incomingRows.filter((r) => humanoidName(r.data) === own).length > 1 || storedNames.filter((n) => n === own).length > 1) return { problem: `${hid}: ${own} repeats; identity unresolved` };
  if (row.naturalKey && (keyCount.get(row.naturalKey) ?? 0) === 1 && registeredKeys.has(row.naturalKey)) return { problem: `${hid}: the page of ${own} already identifies another Humanoids id; identity decision needed` };
  return { row };
}
// A workbook row to append: its page is that row's alone and identifies no registered id or served row, and its Lab and
// Robot name one workbook row and no served one. Anything else is a correction of a served robot, or needs a decision.
function newHumanoid(key, incomingRows, storedNames, storedKeys, keyCount, registeredKeys) {
  const n = keyCount.get(key) ?? 0;
  if (n !== 1) return { problem: `${key}: ${n ? `the page repeats in ${n} rows of` : 'no row of'} the workbook's Humanoids tab${n ? '' : ' has that page'}; nothing is added` };
  const row = incomingRows.find((r) => r.naturalKey === key);
  const own = humanoidName(row.data);
  if (registeredKeys.has(key) || storedKeys.has(key)) return { problem: `${key}: the page already identifies a Humanoids row; select that row by its id` };
  if (!String(row.data.Lab ?? '').trim() || !String(row.data.Robot ?? '').trim()) return { problem: `${key}: sheet row ${row.sheetRow} has no Lab or no Robot` };
  if (storedNames.includes(own) || incomingRows.filter((r) => humanoidName(r.data) === own).length > 1) return { problem: `${key}: ${own} is already served or repeats in the workbook; identity decision needed` };
  if (row.visibility !== 'customer') return { problem: `${key}: sheet row ${row.sheetRow} is not a published row` };
  return { row };
}
// A registered robot whose page changed in the workbook: the page is its natural key, so a full import would give it a new
// id and drop the old one. It keeps its id only when exactly one workbook row and one served row have its Lab and Robot,
// and the new page is that row's alone and identifies no other id. The registry key then follows the page.
function movedHumanoid(hid, served, incomingRows, storedNames, keyCount, registeredKeys) {
  const own = humanoidName(JSON.parse(served.data));
  const rows = incomingRows.filter((r) => humanoidName(r.data) === own);
  if (rows.length === 0) return { problem: `${hid} is not in the workbook's Humanoids tab; an id-selected import never removes a row` };
  if (rows.length > 1 || storedNames.filter((n) => n === own).length > 1) return { problem: `${hid}: ${own} repeats; identity unresolved` };
  const key = rows[0].naturalKey;
  if (!key || keyCount.get(key) !== 1 || registeredKeys.has(key)) return { problem: `${hid}: the new page of ${own} is missing, shared or already identifies another id; identity decision needed` };
  return { row: rows[0] };
}
// The selected Humanoids rows from the workbook, laid over D1's rows. Identities are read from the registry, never
// formed: a selected id must name exactly one registered natural key that appears exactly once in the tab (or the one row
// whose page moved, movedHumanoid), and a row D1 serves. Returns the overlay (unselected rows carry their stored strings untouched), the registry updates of the
// selected rows only, and a per-row report of the public fields that change.
async function overlayHumanoids(db, incomingRows, humanoidIds, now) {
  const { results: registry = [] } = await db.prepare('SELECT natural_key, id, aliases FROM identity_registry WHERE namespace = ?').bind('humanoids').all();
  const byId = new Map(registry.map((r) => [r.id, r]));
  const keyCount = new Map();
  for (const r of incomingRows) if (r.naturalKey) keyCount.set(r.naturalKey, (keyCount.get(r.naturalKey) ?? 0) + 1);
  const stored = await storedRowsOf(db, 'humanoids');
  const storedById = new Map(stored.map((r) => [r.row_id, r]));
  const problems = [];
  const chosen = new Map();
  const registeredKeys = new Set(registry.map((r) => r.natural_key));
  const storedNames = stored.map((r) => humanoidName(JSON.parse(r.data)));
  const storedKeys = new Set(stored.map((r) => DATASETS_BY_ID.get('humanoids').naturalKey(JSON.parse(r.data))).filter(Boolean));
  const additions = [];
  for (const hid of humanoidIds) {
    if (NEW_HUMANOID.test(hid)) {
      const { row, problem } = newHumanoid(hid, incomingRows, storedNames, storedKeys, keyCount, registeredKeys);
      if (problem) problems.push(problem); else additions.push(row);
      continue;
    }
    if (PENDING_HUMANOID.test(hid)) {
      if (!storedById.has(hid)) { problems.push(`${hid} is not served in Humanoids; an id-selected import never adds a row`); continue; }
      const { row, problem } = unresolvedHumanoid(hid, storedById.get(hid), incomingRows, storedNames, keyCount, registeredKeys);
      if (problem) problems.push(problem); else chosen.set(hid, { reg: null, row });
      continue;
    }
    const reg = byId.get(hid);
    if (!reg) { problems.push(`${hid} is not a registered Humanoids id`); continue; }
    if (!storedById.has(hid)) { problems.push(`${hid} is not served in Humanoids; an id-selected import never adds a row`); continue; }
    const n = keyCount.get(reg.natural_key) ?? 0;
    if (n === 0) {
      const { row, problem } = movedHumanoid(hid, storedById.get(hid), incomingRows, storedNames, keyCount, registeredKeys);
      if (problem) problems.push(problem); else chosen.set(hid, { reg, row, moved: true });
      continue;
    }
    if (n > 1) { problems.push(`${hid}: its natural key repeats in the workbook's Humanoids tab; identity unresolved`); continue; }
    chosen.set(hid, { reg, row: incomingRows.find((r) => r.naturalKey === reg.natural_key) });
  }
  if (problems.length) throw new ImportError(`Humanoids: ${problems.join('; ')}`);
  const statements = [];
  const selected = [];
  const rows = stored.map((s) => {
    if (!chosen.has(s.row_id)) {
      return { id: s.row_id, position: s.position, sheetRow: s.sheet_row, previewRank: s.preview_rank, visibility: s.visibility, stored: s };
    }
    const { reg, row, moved } = chosen.get(s.row_id);
    row.id = s.row_id;
    row.data.identity_status = reg ? 'resolved' : 'unresolved';
    const aliases = reg ? JSON.parse(reg.aliases) : [];
    if (reg && row.alias && !aliases.includes(row.alias)) aliases.push(row.alias);
    // An unresolved row stays unresolved: the registry is never written for it.
    if (reg) {
      statements.push(db.prepare('UPDATE identity_registry SET natural_key = ?, aliases = ?, last_seen = ? WHERE namespace = ? AND natural_key = ? AND id = ?')
        .bind(moved ? row.naturalKey : reg.natural_key, JSON.stringify(aliases), now, 'humanoids', reg.natural_key, s.row_id));
    }
    const before = JSON.parse(s.data);
    const fields = [...new Set([...Object.keys(before), ...Object.keys(row.data)])].filter((k) => JSON.stringify(before[k]) !== JSON.stringify(row.data[k]));
    selected.push({ id: s.row_id, position: s.position, sheet_row: row.sheetRow, stored_sheet_row: s.sheet_row, ...(moved ? { page_changed: true } : {}), fields_changed: fields });
    return { ...row, position: s.position, previewRank: s.preview_rank };
  });
  const updated = statements.length;
  // New robots go after every served row, in sheet order; the registry's unique key refuses a concurrent allocation.
  let position = Math.max(-1, ...stored.map((r) => r.position));
  let rank = Math.max(0, ...stored.map((r) => r.preview_rank ?? 0));
  for (const row of additions.sort((a, b) => a.sheetRow - b.sheetRow)) {
    const id = newId(DATASETS_BY_ID.get('humanoids').idPrefix);
    statements.push(db.prepare('INSERT INTO identity_registry (namespace, natural_key, id, aliases, first_seen, last_seen) VALUES (?, ?, ?, ?, ?, ?)')
      .bind('humanoids', row.naturalKey, id, JSON.stringify(row.alias ? [row.alias] : []), now, now));
    position += 1;
    rows.push({ ...row, id, data: { ...row.data, identity_status: 'resolved' }, position, previewRank: row.previewRank === null ? null : (rank += 1) });
    selected.push({ id, added: true, natural_key: row.naturalKey, lab: row.data.Lab, robot: row.data.Robot, position, sheet_row: row.sheetRow });
  }
  return { rows, statements, selected, updated, inserted: additions.length, sheetRows: new Set([...[...chosen.values()].map((c) => c.row), ...additions].map((r) => r.sheetRow)) };
}
// A benchmark-scoped import (30 Nov 2026, Qualia batch, Codex): a non-empty list of distinct benchmark ids, only with
// both Benchmarks tabs in scope and never with component_ids. Those benchmarks and all their results are taken from
// the workbook (added, replaced, or removed within the selection); every other benchmark and result D1 holds stays
// exactly as it is, whatever the workbook holds besides them. Without benchmark_ids the scope behaves as before.
const BENCHMARK_ID = /^bm-[a-z0-9]+(?:-[a-z0-9]+)*$/;
export function validBenchmarkIds(datasets, componentIds, benchmarkIds) {
  if (benchmarkIds === null || benchmarkIds === undefined) return true;
  return Array.isArray(benchmarkIds) && benchmarkIds.length > 0 && benchmarkIds.length <= 50
    && benchmarkIds.every((id) => typeof id === 'string' && BENCHMARK_ID.test(id))
    && new Set(benchmarkIds).size === benchmarkIds.length
    && BENCHMARK_DATASETS.every((id) => datasets.includes(id))
    && (componentIds === null || componentIds === undefined);
}
// D1's rows of a tab with only the selected ones taken from the workbook: a stored selected row is replaced in place (its
// position and preview rank kept) or dropped if the workbook no longer has it; a new selected row is appended; every
// unselected stored row is kept as D1 holds it. A selected incoming row whose id belongs to an unselected stored row (a
// result id reused under another benchmark) stops the import: it never replaces that row and is never dropped silently.
async function overlaySelected(db, id, incomingRows, selected, parent = 'benchmark') {
  const storedRows = ((await db.prepare('SELECT row_id, position, sheet_row, preview_rank, visibility, data, preview_data FROM premium_rows WHERE dataset = ? ORDER BY position').bind(id).all()).results ?? [])
    .map((r) => ({ id: r.row_id, position: r.position, sheetRow: r.sheet_row, previewRank: r.preview_rank, visibility: r.visibility, data: JSON.parse(r.data), previewData: r.preview_data ? JSON.parse(r.preview_data) : null }));
  const incoming = new Map(incomingRows.filter((r) => selected(r)).map((r) => [r.id, r]));
  const clash = storedRows.filter((r) => !selected(r) && incoming.has(r.id)).map((r) => r.id);
  if (clash.length) throw new ImportError(`${DATASETS_BY_ID.get(id).tab}: ${clash.join(', ')} already served for an unselected ${parent}; not replaced`);
  let next = Math.max(-1, ...storedRows.map((r) => r.position)) + 1;
  let rank = Math.max(0, ...storedRows.map((r) => r.previewRank ?? 0)) + 1;
  const rows = [];
  // The ids this import may add, replace or remove: the selected rows D1 holds and the selected rows of the workbook.
  // Every other row is D1's own row ("kept"), carried with its stored position and values, never re-serialised, and its
  // search documents stay exactly as they are (8 Dec 2026: rebuilding them for 2,700 untouched results exceeded the
  // Worker's CPU budget; they are a pure function of the unchanged row).
  const selection = new Set(incoming.keys());
  for (const r of storedRows) {
    if (!selected(r)) rows.push({ ...r, kept: true });
    else {
      selection.add(r.id);
      if (incoming.has(r.id)) rows.push({ ...incoming.get(r.id), position: r.position, previewRank: r.previewRank });
    }
  }
  const storedIds = new Set(storedRows.map((r) => r.id));
  for (const [rid, r] of incoming) if (!storedIds.has(rid)) rows.push({ ...r, position: next++, previewRank: r.previewRank === null ? null : rank++ });
  return { rows, incoming, selection };
}
// An id-scoped Components import (30 Nov 2026): a non-empty list of distinct Component IDs, only with the product table
// in scope. Those products are added or replaced from the workbook; every other product D1 holds stays as it is and
// none is removed, whatever the workbook's product table holds besides them.
export function validComponentIds(datasets, componentIds) {
  // Fail closed (Codex review, 30 Nov 2026): the product table together with a link tab is only ever id-scoped, so a
  // missing or null id list can never become a replacement of every product.
  const mixed = datasets.includes('hardware') && datasets.some((id) => LINK_DATASETS.includes(id));
  if (componentIds === null || componentIds === undefined) return !mixed;
  return Array.isArray(componentIds) && componentIds.length > 0 && componentIds.length <= 50
    && componentIds.every((id) => typeof id === 'string' && COMPONENT_ID.test(id))
    && new Set(componentIds).size === componentIds.length
    && datasets.includes('hardware') && !datasets.includes('component-software');
}

export async function runScopedImport(db, valuesByTab, now, { generation = null, datasets, relationsConfig = null, dryRun = false, componentIds = null, benchmarkIds = null, humanoidIds = null, datasetIds = null } = {}) {
  if (!validScopedDatasets(datasets, componentIds, benchmarkIds, humanoidIds, datasetIds)) {
    return { ok: false, error: 'invalid_scope', allowed: SCOPED_DATASETS };
  }
  const ids = [...new Set(datasets)];
  const snapshotId = new Date(now * 1000).toISOString();
  const runId = newId('imp');
  const fail = async (error) => {
    if (!dryRun) {
      await db.prepare('INSERT INTO import_runs (id, started_at, finished_at, status, error) VALUES (?, ?, ?, ?, ?)')
        .bind(runId, now, now, 'failed', `scoped ${ids.join(',')}: ${error}`).run();
    }
    return { ok: false, runId: dryRun ? null : runId, error };
  };

  // 1. Normalise only the tabs in scope, with the full import's rules. Any problem stops here.
  const imported = new Map();
  const warnings = [];
  const review = [];
  const identityStatements = [];
  // identity_registry rows a commit would insert (new identity) or update (aliases, last seen).
  const planned = { inserted: 0, updated: 0 };
  let humanoidSelection = null;
  // Benchmark- or dataset-scoped: per tab, the row ids the selection covers (overlaySelected).
  const benchmarkSelection = new Map();
  try {
    for (const id of ids) {
      const spec = DATASETS_BY_ID.get(id);
      const values = tabValues(valuesByTab, spec);
      if (!values) throw new ImportError(`${spec.tab}: tab missing from the workbook read`);
      const result = normalizeTab(spec, values);
      // Id-selected Humanoids: identities read, never formed; only the selected rows come from the workbook.
      if (id === 'humanoids' && humanoidIds) {
        const o = await overlayHumanoids(db, result.rows, humanoidIds, now);
        identityStatements.push(...o.statements);
        planned.inserted += o.inserted;
        planned.updated += o.updated;
        humanoidSelection = o.selected;
        imported.set(id, { spec, rows: o.rows });
        review.push(...result.review.filter((r) => o.sheetRows.has(r.sheetRow)).map((r) => ({ dataset: id, ...r })));
        continue;
      }
      // Tabs without an id column (Humanoids) take their persistent ids from identity_registry, exactly as in the full
      // import. The registry writes are planned here and committed with the rows; a dry run plans and never writes them.
      if (!spec.idFields) {
        const identities = await resolveIdentities(db, id, spec.idPrefix, result.rows, now);
        warnings.push(...identities.warnings);
        identityStatements.push(...identities.statements);
        planned.inserted += identities.inserted;
        planned.updated += identities.updated;
      }
      // Id-scoped Components: D1's products, with only the listed ones taken from the workbook (replaced in place or
      // appended). Nothing else of the workbook's product table is read into the import.
      if (id === 'hardware' && componentIds) {
        const incoming = new Map(result.rows.map((r) => [r.id, r]));
        const missing = componentIds.filter((cid) => !incoming.has(cid));
        if (missing.length) throw new ImportError(`Components: ${missing.join(', ')} not in the workbook's product table`);
        const storedRows = ((await db.prepare('SELECT row_id, position, sheet_row, preview_rank, visibility, data, preview_data FROM premium_rows WHERE dataset = ? ORDER BY position').bind(id).all()).results ?? [])
          .map((r) => ({ id: r.row_id, position: r.position, sheetRow: r.sheet_row, previewRank: r.preview_rank, visibility: r.visibility, data: JSON.parse(r.data), previewData: r.preview_data ? JSON.parse(r.preview_data) : null }));
        let next = Math.max(-1, ...storedRows.map((r) => r.position)) + 1;
        let rank = Math.max(0, ...storedRows.map((r) => r.previewRank ?? 0)) + 1;
        const overlay = storedRows.map((r) => (componentIds.includes(r.id) ? { ...incoming.get(r.id), position: r.position, previewRank: r.previewRank } : r));
        for (const cid of componentIds) if (!storedRows.some((r) => r.id === cid)) overlay.push({ ...incoming.get(cid), position: next++, previewRank: incoming.get(cid).previewRank === null ? null : rank++ });
        imported.set(id, { spec, rows: overlay });
        warnings.push(...result.warnings);
        review.push(...result.review.filter((r) => componentIds.some((cid) => incoming.get(cid)?.sheetRow === r.sheetRow)).map((r) => ({ dataset: id, ...r })));
        continue;
      }
      // Benchmark-scoped: D1's benchmarks and results, with only the selected benchmarks and their results from the
      // workbook. Nothing else of either tab is read into the import.
      if (benchmarkIds && BENCHMARK_DATASETS.includes(id)) {
        const selected = id === 'benchmarks' ? (r) => benchmarkIds.includes(r.id) : (r) => benchmarkIds.includes(r.data?.benchmark_id);
        const { rows, incoming, selection } = await overlaySelected(db, id, result.rows, selected);
        benchmarkSelection.set(id, selection);
        if (id === 'benchmarks') {
          const missing = benchmarkIds.filter((bid) => !incoming.has(bid));
          if (missing.length) throw new ImportError(`Benchmarks: ${missing.join(', ')} not in the workbook's catalogue`);
        }
        const sheetRows = new Set([...incoming.values()].map((r) => r.sheetRow));
        imported.set(id, { spec, rows });
        warnings.push(...result.warnings);
        review.push(...result.review.filter((r) => sheetRows.has(r.sheetRow)).map((r) => ({ dataset: id, ...r })));
        continue;
      }
      // Id-selected Datasets: D1's datasets and metrics, with only the selected datasets and their metrics from the
      // workbook. A selected dataset must be served and still be in the workbook: nothing is added or removed by id.
      if (datasetIds && DATA_ATLAS_DATASETS.includes(id)) {
        const selected = id === 'datasets' ? (r) => datasetIds.includes(r.id) : (r) => datasetIds.includes(r.data?.dataset_id);
        const { rows, incoming, selection } = await overlaySelected(db, id, result.rows, selected, 'dataset');
        if (id === 'datasets') {
          const missing = datasetIds.filter((did) => !incoming.has(did));
          if (missing.length) throw new ImportError(`Datasets: ${missing.join(', ')} not in the workbook's catalogue; an id-selected import never removes a dataset`);
          const served = new Set((await storedRowsOf(db, id)).map((r) => r.row_id));
          const unserved = datasetIds.filter((did) => !served.has(did));
          if (unserved.length) throw new ImportError(`Datasets: ${unserved.join(', ')} not served; an id-selected import never adds a dataset`);
        }
        benchmarkSelection.set(id, selection);
        const sheetRows = new Set([...incoming.values()].map((r) => r.sheetRow));
        imported.set(id, { spec, rows });
        warnings.push(...result.warnings);
        review.push(...result.review.filter((r) => sheetRows.has(r.sheetRow)).map((r) => ({ dataset: id, ...r })));
        continue;
      }
      imported.set(id, { spec, rows: result.rows });
      warnings.push(...result.warnings);
      review.push(...result.review.map((r) => ({ dataset: id, ...r })));
    }
  } catch (error) {
    if (error instanceof ImportError) return fail(error.message);
    throw error;
  }

  const customer = async (id) => (imported.has(id)
    ? imported.get(id).rows.filter((r) => r.visibility === 'customer').map((r) => r.data)
    : ((await db.prepare("SELECT data FROM premium_rows WHERE dataset = ? AND visibility = 'customer' ORDER BY position").bind(id).all()).results ?? []).map((r) => JSON.parse(r.data)));
  const first = (problems) => `${problems.slice(0, 5).join('; ')}${problems.length > 5 ? ` (and ${problems.length - 5} more)` : ''}`;

  // 1b. Evaluation Atlas: use the full import's cross-table validation before planning any row/search writes. Only the
  // two incoming tabs are replaced. Dataset links are checked against the currently served D1 catalogue, so a scoped
  // import cannot publish a dangling or one-way link by reading unrelated workbook changes that it will not import.
  if (ids.some((id) => BENCHMARK_DATASETS.includes(id) || DATA_ATLAS_DATASETS.includes(id))) {
    const problems = atlasProblems(await customer('benchmarks'), await customer('benchmark-results'), await customer('datasets'));
    if (problems.length) return fail(`Benchmarks: ${first(problems)}`);
  }

  if (ids.some((id) => DATA_ATLAS_DATASETS.includes(id))) {
    const problems = dataAtlasProblems(await customer('datasets'), await customer('dataset-metrics'), {
      benchmarkIds: (await customer('benchmarks')).map((b) => b.benchmark_id),
    });
    if (problems.length) return fail(`Datasets: ${first(problems)}`);
  }

  // 1c. Components: the product table and the related software are validated together, as in the full import
  // (server/src/import/run.js): product ids and prefixes, the reviewed vocabularies, specification lines, sources and
  // software kept out of the product table. A block not in scope is read from D1. Any problem stops here.
  if (ids.some((id) => COMPONENT_DATASETS.includes(id))) {
    const problems = componentProblems(await customer('hardware'), await customer('component-software'));
    if (problems.length) return fail(`Components: ${first(problems)}`);
  }

  // 1d. Component classification and relations: against the Components catalogue this import leaves in place (the
  // incoming rows if in scope, D1 otherwise) and the reviewed Humanoids catalogue (the relations config). Checked
  // whenever either side is in scope, so a Components import cannot leave a classification or a relation dangling.
  if (ids.some((id) => COMPONENT_DATASETS.includes(id) || LINK_DATASETS.includes(id))) {
    const relationRows = imported.has('component-robot-relations') ? imported.get('component-robot-relations').rows.map((r) => r.data) : await customer('component-robot-relations');
    const catalogue = validConfig(relationsConfig) ? relationsConfig.catalogue : (await loadConfig(db))?.config?.catalogue ?? null;
    const problems = linkProblems({ hardware: await customer('hardware'), software: await customer('component-software'), classification: await customer('component-classification'), relations: relationRows, catalogue });
    if (problems.length) return fail(`Components links: ${first(problems)}`);
  }

  // 1d2. Deployment Scope: every row against the Deployments records D1 serves (or the incoming ones).
  if (ids.includes('deployment-scope') || ids.includes('deployments')) {
    const all = imported.has('deployment-scope') ? imported.get('deployment-scope').rows.map((r) => r.data) : await customer('deployment-scope');
    const problems = scopeProblems(all.map(parseScopeRow), await customer('deployments'), { exportedOn: new Date(now * 1000).toISOString().slice(0, 10) });
    // A scope import fails on any problem; a Deployments import only warns (the scope rows stay as D1 holds them).
    if (problems.length && ids.includes('deployment-scope')) return fail(`Deployment Scope: ${first(problems)}`);
    if (problems.length) warnings.push(`deployment-scope (kept as D1 holds it): ${first(problems)}`);
  }

  // 1e. Deployment history. A Deployments import stores the revision of each incoming record and checks the milestones
  // D1 holds against the new rows (warnings only). A deployment-updates import validates the tab against the Deployments
  // rows D1 serves, cross-checks the referenced records with the workbook's Deployments tab, and checks the corrections
  // against the revision store.
  const historyStatements = [];
  const history = { revisions_added: 0, publications_added: 0, publications_kept: 0, associations_added: 0, stale_cleared: 0, stale_marked: [] };
  let publications = [];
  let historyWrites = 0;
  if (ids.includes('deployments') || ids.includes('deployment-updates')) {
    const { stored, associations, stale, published, held: heldUpdates } = await loadHistoryState(db);
    const served = await customer('deployments');
    const revisions = await revisionsOf(served);
    if (ids.includes('deployments')) {
      const problems = updateProblems(heldUpdates, { deployments: served });
      if (problems.length) warnings.push(`deployment-updates (kept as D1 holds them): ${first(problems)}`);
      // A milestone whose reviewed record this import changes is withheld from readers until re-reviewed.
      const st = staleStatements(db, { currentRevisions: revisions, associations, stale, now, runId });
      historyStatements.push(...st.statements);
      history.stale_marked = st.marked;
      historyWrites += st.marked.length * HISTORY_WRITES.stale;
      if (st.marked.length) warnings.push(`deployment-updates: ${st.marked.length} milestone(s) withheld until re-reviewed, their records changed: ${st.marked.join(', ')}`);
    }
    if (ids.includes('deployment-updates')) {
      const updateRows = imported.get('deployment-updates').rows.map((r) => ({ sheet_row: r.sheetRow, ...r.data }));
      // Fail closed: an in-place change of a reviewed milestone, or a milestone whose records changed since review.
      const problems = [
        ...updatesImportProblems(updateRows, { deployments: served, currentRevisions: revisions, stored }),
        ...inPlaceProblems(updateRows, heldUpdates),
        ...driftProblems(updateRows, { currentRevisions: revisions, associations }),
      ];
      if (problems.length) return fail(`Deployment Updates: ${first(problems)}`);
      const depValues = tabValues(valuesByTab, DATASETS_BY_ID.get('deployments'));
      if (!depValues) return fail('Deployments: tab missing from the workbook read (needed to hash the records the milestones reference)');
      let exportRows;
      try { exportRows = normalizeTab(DATASETS_BY_ID.get('deployments'), depValues).rows.map((r) => r.data); } catch (error) {
        if (error instanceof ImportError) return fail(error.message);
        throw error;
      }
      const live = liveRevisionProblems(updateRows, { exportRevisions: await revisionsOf(exportRows), servedRevisions: revisions });
      if (live.length) return fail(`Deployment Updates: ${first(live)}`);
      const pub = publicationStatements(db, updateRows.filter((r) => r.review_state === 'reviewed'), { published, now, runId });
      historyStatements.push(...pub.statements);
      publications = pub.added;
      history.publications_added = pub.added.length;
      history.publications_kept = pub.kept;
      historyWrites += pub.added.length * HISTORY_WRITES.publication;
      const as = associationStatements(db, updateRows, { currentRevisions: revisions, associations, stale, now, runId });
      historyStatements.push(...as.statements);
      history.associations_added = as.inserted;
      history.stale_cleared = as.cleared;
      history.cleared_ids = as.clearedIds;
      historyWrites += as.inserted * HISTORY_WRITES.association + as.cleared * HISTORY_WRITES.unstale;
    }
    const reviewedNow = ids.includes('deployment-updates') ? imported.get('deployment-updates').rows.map((r) => r.data) : heldUpdates;
    history.review_state = reviewState({ reviewed: reviewedNow, staleBefore: stale, clearedIds: history.cleared_ids ?? [], marked: history.stale_marked, now });
    delete history.cleared_ids;
    const rev = revisionStatements(db, revisions, { stored, now, runId });
    historyStatements.push(...rev.statements);
    history.revisions_added = rev.inserted;
    historyWrites += rev.inserted * HISTORY_WRITES.revision;
  }

  // 2. What D1 holds now for those tabs, and the changes row by row.
  const stored = async (id) => new Map(((await db.prepare('SELECT row_id, position, sheet_row, preview_rank, visibility, data, preview_data FROM premium_rows WHERE dataset = ?').bind(id).all()).results ?? []).map((r) => [r.row_id, r]));
  const statements = [...identityStatements, ...historyStatements];
  const changes = {};
  let writes = planned.inserted * WRITES.identityInsert + planned.updated * WRITES.identityUpdate + historyWrites;
  for (const [id, { rows }] of imported) {
    const before = await stored(id);
    const seen = new Set();
    const c = { added: 0, changed: 0, removed: 0, unchanged: 0 };
    for (const row of rows) {
      seen.add(row.id);
      // An unselected row of an id-selected import is D1's own row, its stored strings never re-serialised.
      if (row.stored || row.kept) { c.unchanged += 1; continue; }
      const next = { position: row.position, sheet_row: row.sheetRow, preview_rank: row.previewRank ?? null, visibility: row.visibility, data: JSON.stringify(row.data), preview_data: row.previewData ? JSON.stringify(row.previewData) : null };
      const prev = before.get(row.id);
      if (prev && same(prev, next)) { c.unchanged += 1; continue; }
      if (prev) {
        c.changed += 1;
        writes += WRITES.rowUpdate;
        statements.push(db.prepare('UPDATE premium_rows SET position = ?, sheet_row = ?, preview_rank = ?, visibility = ?, data = ?, preview_data = ?, snapshot_id = ? WHERE dataset = ? AND row_id = ?')
          .bind(next.position, next.sheet_row, next.preview_rank, next.visibility, next.data, next.preview_data, snapshotId, id, row.id));
      } else {
        c.added += 1;
        writes += WRITES.rowInsert;
        statements.push(db.prepare('INSERT INTO premium_rows (dataset, row_id, position, sheet_row, preview_rank, visibility, data, preview_data, snapshot_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
          .bind(id, row.id, next.position, next.sheet_row, next.preview_rank, next.visibility, next.data, next.preview_data, snapshotId));
      }
    }
    for (const rowId of before.keys()) {
      if (seen.has(rowId)) continue;
      c.removed += 1;
      writes += WRITES.rowDelete;
      statements.push(db.prepare('DELETE FROM premium_rows WHERE dataset = ? AND row_id = ?').bind(id, rowId));
    }
    // Every row of the tab then carries this snapshot, as after a full import (the API reports it per tab).
    writes += c.unchanged * WRITES.rowSnapshot;
    statements.push(db.prepare('UPDATE premium_rows SET snapshot_id = ? WHERE dataset = ? AND snapshot_id <> ?').bind(snapshotId, id, snapshotId));
    changes[id] = c;
  }

  // 3. Rows per scope, as the full import sees them: imported rows for the tabs in scope, D1 for the other inputs.
  const fromDb = new Map();
  const dbRows = async (id) => {
    if (!fromDb.has(id)) {
      const res = await db.prepare("SELECT row_id, position, data, preview_data FROM premium_rows WHERE dataset = ? AND visibility = 'customer' ORDER BY position").bind(id).all();
      fromDb.set(id, (res.results ?? []).map((r) => ({ id: r.row_id, position: r.position, data: JSON.parse(r.data), previewData: r.preview_data ? JSON.parse(r.preview_data) : null })));
    }
    return fromDb.get(id);
  };
  const scopedRows = async (id, scope) => {
    const spec = DATASETS_BY_ID.get(id);
    const rows = imported.has(id)
      ? imported.get(id).rows.filter((r) => r.visibility === 'customer').map((r) => (r.stored ? { id: r.id, position: r.position, data: JSON.parse(r.stored.data), previewData: r.stored.preview_data ? JSON.parse(r.stored.preview_data) : null } : r))
      : await dbRows(id);
    return rows
      .filter((r) => scope === 'full' || spec.access === 'free' || Boolean(r.previewData))
      .map((r) => ({ id: r.id, position: r.position, data: scope === 'full' ? r.data : (r.previewData ?? r.data) }));
  };
  // The relation graph, the public projection and the company dossiers depend on the Deployments graph tabs only: they
  // are rebuilt when one of those is in scope and left exactly as they are otherwise (a stocks-only import).
  const graphInScope = ids.some((id) => GRAPH_DATASETS.includes(id));
  const cache = {};
  for (const id of [...(graphInScope ? ['deployments', 'entities'] : []), ...ids]) for (const scope of ['full', 'preview']) cache[`${id}|${scope}`] ??= await scopedRows(id, scope);
  const rowsOf = (id, scope) => cache[`${id}|${scope}`].map((r) => r.data);

  // 4. Relation graphs and the public projection, rebuilt as in the full import.
  const relations = graphInScope ? await relationStatements(db, { config: relationsConfig, rowsOf, snapshotId, now }) : { report: null, statements: [], graphs: null };
  if (graphInScope) {
    if (!relations.report.ok && relations.report.error === 'invalid_relations_config') return fail('invalid_relations_config');
    if (!relations.report.ok) warnings.push(`relations: ${relations.report.error}`);
    writes += relations.statements.length === 3 ? WRITES.config + 2 * WRITES.graph : relations.statements.length * WRITES.graph;
    statements.push(...relations.statements);
  }
  const projection = relations.graphs?.full ? publicProjection({ graph: relations.graphs.full, rows: rowsOf('deployments', 'full'), entities: rowsOf('entities', 'full') }) : null;

  // 5. Search documents of the tabs in scope and of the company dossiers: upsert what differs, delete what is gone.
  // Humanoids documents carry the aliases of the reviewed relations config, as in the full import: the config this
  // import sent (the one a full import would use), else the one stored by the last import.
  const aliasConfig = ids.includes('humanoids') ? (validConfig(relationsConfig) ? relationsConfig : (await loadConfig(db))?.config ?? null) : null;
  const humanoidExtra = humanoidAliases(aliasConfig);
  const docSets = [...(graphInScope ? ['companies'] : []), ...ids];
  // An id-selected import builds, compares and deletes only the documents of its selected rows.
  const inSelection = (id, rowId) => (id === 'humanoids' && humanoidIds ? humanoidSelection.some((r) => r.id === rowId) : benchmarkSelection.has(id) ? benchmarkSelection.get(id).has(rowId) : true);
  const docs = { full: [], preview: [] };
  const unmapped = [];
  for (const scope of ['full', 'preview']) {
    if (projection) docs[scope].push(...companyDocs(projection, scope));
    for (const id of ids) if (DATASETS_BY_ID.get(id).search !== false) for (const row of cache[`${id}|${scope}`]) if (inSelection(id, row.id)) docs[scope].push(searchDoc(id, row, id === 'humanoids' ? humanoidExtra(row.data) : {}, scope === 'full' ? unmapped : []));
  }
  const placeholders = docSets.map(() => '?').join(', ');
  const before = new Map(((await db.prepare(`SELECT scope, dataset, row_id, ${DOC_FIELDS.join(', ')} FROM search_docs WHERE dataset IN (${placeholders})`).bind(...docSets).all()).results ?? [])
    .map((d) => [`${d.scope}|${d.dataset}|${d.row_id}`, d]));
  const search = { upserted: 0, deleted: 0, unchanged: 0 };
  const keep = new Set();
  for (const scope of ['full', 'preview']) {
    for (const d of docs[scope]) {
      const key = `${scope}|${d.dataset}|${d.row_id}`;
      keep.add(key);
      const prev = before.get(key);
      if (prev && DOC_FIELDS.every((f) => String(prev[f]) === String(d[f]))) { search.unchanged += 1; continue; }
      search.upserted += 1;
      writes += WRITES.docUpsert;
      statements.push(db.prepare('INSERT OR REPLACE INTO search_docs (scope, dataset, row_id, position, title, subtitle, names, haystack, tags, link) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
        .bind(scope, d.dataset, d.row_id, d.position, d.title, d.subtitle, d.names, d.haystack, d.tags, d.link));
    }
  }
  // Company dossiers are only rebuilt when the graph is; without one, their documents stay as they are.
  for (const [key, d] of before) {
    if (keep.has(key) || (d.dataset === 'companies' && !projection)) continue;
    // An id-selected import leaves every other row's documents exactly as they are.
    if (!inSelection(d.dataset, d.row_id)) continue;
    search.deleted += 1;
    writes += WRITES.docDelete;
    statements.push(db.prepare('DELETE FROM search_docs WHERE scope = ? AND dataset = ? AND row_id = ?').bind(d.scope, d.dataset, d.row_id));
  }

  writes += WRITES.run;
  const report = { scope: ids, ...(componentIds ? { component_ids: componentIds } : {}), ...(benchmarkIds ? { benchmark_ids: benchmarkIds } : {}), ...(humanoidIds ? { humanoid_ids: humanoidIds, humanoid_rows: humanoidSelection } : {}), ...(datasetIds ? { dataset_ids: datasetIds } : {}), changes, identities: planned, ...(ids.includes('deployments') || ids.includes('deployment-updates') ? { history, publications } : {}), search, relations: relations.report, estimated_rows_written: writes, statements: statements.length + 2 };
  if (dryRun) return { ok: true, dryRun: true, snapshotId, ...report, warnings, review };

  const counts = Object.fromEntries([...imported].map(([id, { rows }]) => [id, rows.filter((r) => r.visibility === 'customer').length]));
  await db.batch([
    db.prepare('INSERT INTO import_runs (id, started_at, status) VALUES (?, ?, ?)').bind(runId, now, 'running'),
    ...statements,
    ...(generation == null ? [] : [db.prepare(
      "UPDATE import_admission SET import_id=? WHERE generation=? AND state='pending' AND import_id IS NULL"
    ).bind(runId, generation)]),
    db.prepare('UPDATE import_runs SET finished_at = ?, status = ?, counts = ?, warnings = ? WHERE id = ?')
      .bind(now, 'succeeded', JSON.stringify({ scoped: ids, ...counts, changes, relations: relations.report?.coverage ?? null, search, ...(ids.includes('deployments') || ids.includes('deployment-updates') ? { history } : {}) }), JSON.stringify({ warnings, review }), runId),
  ]);
  return { ok: true, runId, snapshotId, counts, ...report, warnings, review, searchUnmapped: unmapped };
}
