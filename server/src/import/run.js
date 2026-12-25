// All-or-nothing import of the thirteen workbook tabs into the private store.
// If any tab fails validation nothing is replaced and the previous snapshot keeps serving.
// The relation graphs (Deployments, robots, companies) are rebuilt in the same transaction, from the imported rows and
// the reviewed relations config sent with the import (or the last one received), and so is the search index (public
// scope from the public rows and values only, full scope from every customer row).

import { DATASETS, publicRowLimit, tabValues } from '../datasets.js';
import { newId } from '../crypto.js';
import { ImportError, normalizeTab } from './normalize.js';
import { resolveIdentities } from './identity.js';
import { loadConfig, relationStatements, validConfig } from '../relations/store.js';
import { searchStatements } from '../search/index.js';
import { publicProjection } from '../public/projection.js';
import { atlasProblems } from '../benchmarks/atlas.js';
import { atlasProblems as dataAtlasProblems } from '../data-atlas/atlas.js';
import { componentProblems } from '../components/catalogue.js';
import { linkProblems } from '../components/links.js';
import { ledgerFromWorkbook } from '../verification/standard.js';
import { parseScopeRow, scopeProblems } from '../deployments/scope.js';
import { updateProblems } from '../deployments/updates.js';
import { associationStatements, driftProblems, inPlaceProblems, publicationStatements, revisionStatements, revisionsOf, staleStatements, loadHistoryState, reviewState, updatesImportProblems } from '../deployments/import.js';

export async function runImport(db, valuesByTab, now, { relationsConfig = null } = {}) {
  const runId = newId('imp');
  const snapshotId = new Date(now * 1000).toISOString();
  // The run is recorded with its outcome, never before: a refused or interrupted import leaves no unfinished record.
  const recordFailure = (error) => db
    .prepare('INSERT INTO import_runs (id, started_at, finished_at, status, error) VALUES (?, ?, ?, ?, ?)')
    .bind(runId, now, now, 'failed', error)
    .run();

  const normalised = [];
  const skipped = [];
  const warnings = [];
  const review = [];
  const reconciliation = {};
  let history = null;
  try {
    // Optional additive verification tabs are a separate append-only ledger. Validate them if present, without
    // converting them into replace-on-import premium rows or changing the existing catalogue access matrix.
    try { ledgerFromWorkbook(valuesByTab); } catch (error) { throw new ImportError(error.message); }
    for (const spec of DATASETS) {
      const values = tabValues(valuesByTab, spec);
      // An optional tab the workbook does not have (yet) is not imported and what D1 holds for it is kept as it is.
      if (spec.optional && !values) { skipped.push(spec.id); continue; }
      const result = normalizeTab(spec, values);
      normalised.push({ spec, rows: result.rows });
      warnings.push(...result.warnings);
      review.push(...result.review.map((r) => ({ dataset: spec.id, ...r })));
      if (result.reconciliation) reconciliation[spec.id] = result.reconciliation;
    }
    // Robotics Evaluation Atlas: the catalogue and its results are validated together (ids, foreign keys, numbers,
    // native scales, comparability groups, reviewed vocabulary). Any problem stops the import, like header drift.
    const rowsOf = (id) => normalised.find((n) => n.spec.id === id)?.rows.filter((r) => r.visibility === 'customer').map((r) => r.data);
    const first = (problems) => `${problems.slice(0, 5).join('; ')}${problems.length > 5 ? ` (and ${problems.length - 5} more)` : ''}`;
    const catalogue = rowsOf('benchmarks');
    const datasets = rowsOf('datasets');
    if (catalogue) {
      // Datasets links are checked both ways (DATASET_ID and RELATED_BENCHMARK_IDS against RELATED_DATASET_IDS).
      const problems = atlasProblems(catalogue, rowsOf('benchmark-results') ?? [], datasets ?? null);
      if (problems.length) throw new ImportError(`Benchmarks: ${first(problems)}`);
    }
    // Components: product ids, the reviewed group vocabulary, software kept out of the product table, sources.
    const products = rowsOf('hardware');
    if (products) {
      const problems = componentProblems(products, rowsOf('component-software') ?? []);
      if (problems.length) throw new ImportError(`Components: ${first(problems)}`);
    }
    // Component classification and component-robot relations (30 Nov 2026): checked against the imported Components
    // catalogue and the reviewed Humanoids catalogue; an optional tab left out of this import is checked from D1.
    {
      const stored = async (id) => ((await db.prepare("SELECT data FROM premium_rows WHERE dataset = ? AND visibility = 'customer'").bind(id).all()).results ?? []).map((r) => JSON.parse(r.data));
      const linkRows = async (id) => (skipped.includes(id) ? stored(id) : rowsOf(id) ?? []);
      const allRows = (id) => normalised.find((n) => n.spec.id === id)?.rows.map((r) => r.data);
      const relationRows = skipped.includes('component-robot-relations') ? await stored('component-robot-relations') : allRows('component-robot-relations') ?? [];
      const problems = linkProblems({
        hardware: products ?? [], software: rowsOf('component-software') ?? [],
        classification: await linkRows('component-classification'), relations: relationRows,
        catalogue: validConfig(relationsConfig) ? relationsConfig.catalogue : (await loadConfig(db))?.config?.catalogue ?? null,
      });
      if (problems.length) throw new ImportError(`Components links: ${first(problems)}`);
    }
    // Robot Learning Data Atlas: the Datasets catalogue and Dataset Metrics, validated together the same way.
    if (datasets) {
      const problems = dataAtlasProblems(datasets, rowsOf('dataset-metrics') ?? [], { benchmarkIds: catalogue?.map((b) => b.benchmark_id) ?? null });
      if (problems.length) throw new ImportError(`Datasets: ${first(problems)}`);
    }
    // Deployment history (1 Dec 2026, server/src/deployments/): the revision of every Deployments record, and the
    // optional Deployment Updates tab validated against the Deployments rows of this same import and the revision store.
    // Without the tab, the milestones D1 already holds are checked against the new rows as warnings only.
    {
      const deploymentRows = rowsOf('deployments') ?? [];
      const revisions = await revisionsOf(deploymentRows);
      const { stored, held, associations, stale, published } = await loadHistoryState(db);
      let updates = null;
      if (skipped.includes('deployment-updates')) {
        const problems = updateProblems(held, { deployments: deploymentRows });
        if (problems.length) warnings.push(`deployment-updates (kept from the last import): ${first(problems)}`);
      } else {
        updates = normalised.find((n) => n.spec.id === 'deployment-updates').rows.map((r) => ({ sheet_row: r.sheetRow, ...r.data }));
        const problems = [
          ...updatesImportProblems(updates, { deployments: deploymentRows, currentRevisions: revisions, stored }),
          ...inPlaceProblems(updates, held),
          ...driftProblems(updates, { currentRevisions: revisions, associations }),
        ];
        if (problems.length) throw new ImportError(`Deployment Updates: ${first(problems)}`);
      }
      history = { revisions, stored, updates, associations, stale, published, held };
    }
    // Deployment Scope (7 Dec 2026, ops/deployments/scope-contract.md): the optional tab against the Deployments rows of
    // this import; any problem stops it. Left out of the read, the rows D1 holds are checked as warnings only.
    {
      const deploymentRows = rowsOf('deployments') ?? [];
      const exportedOn = new Date(now * 1000).toISOString().slice(0, 10);
      if (skipped.includes('deployment-scope')) {
        const held = ((await db.prepare("SELECT data FROM premium_rows WHERE dataset = 'deployment-scope'").all()).results ?? []).map((r) => parseScopeRow(JSON.parse(r.data)));
        const problems = scopeProblems(held, deploymentRows, { exportedOn });
        if (problems.length) warnings.push(`deployment-scope (kept from the last import): ${first(problems)}`);
      } else {
        const all = (normalised.find((n) => n.spec.id === 'deployment-scope')?.rows ?? []).map((r) => parseScopeRow(r.data));
        const problems = scopeProblems(all, deploymentRows, { exportedOn });
        if (problems.length) throw new ImportError(`Deployment Scope: ${first(problems)}`);
      }
    }
  } catch (error) {
    await recordFailure(String(error.message ?? error));
    if (error instanceof ImportError) return { ok: false, runId, error: error.message };
    throw error;
  }

  // Identity registrations commit in the same transaction as the rows: a failed import registers nothing.
  const statements = [db.prepare('INSERT INTO import_runs (id, started_at, status) VALUES (?, ?, ?)').bind(runId, now, 'running')];
  for (const { spec, rows } of normalised) {
    if (spec.idFields) continue;
    const identities = await resolveIdentities(db, spec.id, spec.idPrefix, rows, now);
    warnings.push(...identities.warnings);
    statements.push(...identities.statements);
  }

  const counts = {};
  for (const { spec, rows } of normalised) {
    counts[spec.id] = rows.filter((r) => r.visibility === 'customer').length;
    if (rows.some((r) => r.visibility === 'internal')) counts[`${spec.id}_internal`] = rows.filter((r) => r.visibility === 'internal').length;
    statements.push(db.prepare('DELETE FROM premium_rows WHERE dataset = ?').bind(spec.id));
    for (const row of rows) {
      statements.push(
        db
          .prepare(
            'INSERT INTO premium_rows (dataset, row_id, position, sheet_row, preview_rank, visibility, data, preview_data, snapshot_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
          )
          .bind(
            spec.id,
            row.id,
            row.position,
            row.sheetRow,
            row.previewRank,
            row.visibility,
            JSON.stringify(row.data),
            row.previewData ? JSON.stringify(row.previewData) : null,
            snapshotId,
          ),
      );
    }
  }
  // Relations: full scope from every customer row; preview scope from the public rows and values only.
  const byId = new Map(normalised.map(({ spec, rows }) => [spec.id, { spec, rows }]));
  // Public scope: a free tab's rows with their public values; a subscription tab's rows only through their stored public
  // values (fields.js), never their full values.
  const isPublic = (spec, r) => spec.access === 'free' || Boolean(r.previewData);
  const rowsOf = (id, scope) => {
    const { spec, rows } = byId.get(id);
    return rows
      .filter((r) => r.visibility === 'customer' && (scope === 'full' || isPublic(spec, r)))
      .map((r) => (scope === 'full' ? r.data : (r.previewData ?? r.data)));
  };
  const relations = await relationStatements(db, { config: relationsConfig, rowsOf, snapshotId, now });
  if (!relations.report.ok && relations.report.error === 'invalid_relations_config') {
    await recordFailure('invalid_relations_config');
    return { ok: false, runId, error: 'invalid_relations_config' };
  }
  if (!relations.report.ok) warnings.push(`relations: ${relations.report.error}`);
  else if (relations.report.config_problems) warnings.push(`relations: ${relations.report.config_problems} config problems (run node tools/relations.mjs --check)`);
  statements.push(...relations.statements);

  const searchRowsOf = (id, scope) => {
    const { spec, rows } = byId.get(id);
    return rows
      .filter((r) => r.visibility === 'customer' && (scope === 'full' || isPublic(spec, r)))
      .map((r) => ({ id: r.id, position: r.position, data: scope === 'full' ? r.data : (r.previewData ?? r.data) }));
  };
  // Public projection (approved split, phase 1): company dossiers built from every row through an allowlist.
  const projection = relations.graphs?.full ? publicProjection({ graph: relations.graphs.full, rows: rowsOf('deployments', 'full'), entities: rowsOf('entities', 'full') }) : null;
  const search = searchStatements(db, { rowsOf: searchRowsOf, config: relations.config ?? null, projection });
  statements.push(...search.statements);

  // Deployment history: new record revisions, and the first publication receipt of each reviewed product update.
  const revisionWrites = revisionStatements(db, history.revisions, { stored: history.stored, now, runId });
  statements.push(...revisionWrites.statements);
  const publications = history.updates
    ? publicationStatements(db, history.updates, { published: history.published, now, runId })
    : { statements: [], added: [], kept: 0 };
  statements.push(...publications.statements);
  // Milestones and the record revisions they were reviewed against: recorded when the tab is imported; without the tab,
  // a milestone whose record this import changes is withheld from readers until re-reviewed.
  let associated = { inserted: 0, cleared: 0 };
  let staled = { marked: [] };
  if (history.updates) {
    associated = associationStatements(db, history.updates, { currentRevisions: history.revisions, associations: history.associations, stale: history.stale, now, runId });
    statements.push(...associated.statements);
  } else {
    staled = staleStatements(db, { currentRevisions: history.revisions, associations: history.associations, stale: history.stale, now, runId });
    statements.push(...staled.statements);
    if (staled.marked.length) warnings.push(`deployment-updates: ${staled.marked.length} milestone(s) withheld until re-reviewed, their records changed: ${staled.marked.join(', ')}`);
  }
  const historyReport = {
    revisions_added: revisionWrites.inserted, publications_added: publications.added.length, publications_kept: publications.kept, associations_added: associated.inserted, stale_cleared: associated.cleared, stale_marked: staled.marked,
    review_state: reviewState({ reviewed: history.updates ?? history.held, staleBefore: history.stale, clearedIds: associated.clearedIds ?? [], marked: staled.marked, now }),
  };

  statements.push(
    db
      .prepare('UPDATE import_runs SET finished_at = ?, status = ?, counts = ?, warnings = ? WHERE id = ?')
      .bind(now, 'succeeded', JSON.stringify({ ...counts, relations: relations.report.coverage ?? null, search: search.report, history: historyReport }), JSON.stringify({ warnings, review }), runId),
  );
  await db.batch(statements);
  return { ok: true, runId, snapshotId, counts, warnings, review, reconciliation, relations: relations.report, search: search.report, searchUnmapped: search.unmapped, history: historyReport, publications: publications.added };
}
