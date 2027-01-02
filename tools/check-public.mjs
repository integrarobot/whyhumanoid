#!/usr/bin/env node
import { robotLabs } from './robot-labs-view.mjs';
import { programmeProblems, PROGRAMS_FILE } from '../server/src/deployments/programs.js';
import { robotScopeProblems, ROBOT_SCOPE_FILE } from '../server/src/deployments/robot-scope.js';
// Guard for the public repository and the GitHub Pages site. Fails if premium data or workbook links could
// leak through Git, the published site or the free export. Run in CI on every pull request.

import './check-public-text.mjs';
import { validateTechnicalRadar } from './technical-radar-view.mjs';
import { DATA as NEO_DATA } from './neo/model.mjs';
const NEO_FILE = NEO_DATA.slice(1);
const TECHNICAL_RADAR_FILE = 'data/robots/technical-radar.json';
const DECISION_METHOD_FILES = ['data/integrators/decision-framework.json', 'data/integrators/decision-worksheet.json', 'data/integrators/decision-worksheet.schema.json'];
import { publication } from './publication.mjs';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { isInternalField, readDatabase, validateDatabase } from './export-database.mjs';
import { CATEGORIES } from '../server/src/access/matrix.js';
import { DATASETS, DATASETS_BY_ID } from '../server/src/datasets.js';
import { buildPages } from './build-pages.mjs';
import { projectionProblems } from './export-public.mjs';
import { validateLedger } from '../server/src/verification/standard.js';
import { checkPublicEntities, assertAppendOnly } from './verification-ledger.mjs';
import { buildReport as verificationReport } from './export-verification-report.mjs';
import { exposureProblems } from './humanoid-exposure.mjs';
import { FUNDING_FILE, fundingProblems, serializeFunding, sitePathExists } from './funding-tracker.mjs';
import { FILE as MANUFACTURING_FILE, manufacturingProblems } from './manufacturing.mjs';
import { ETF_FILE, repositoryProblems as etfRepositoryProblems } from './etf-overlap.mjs';
import { ETF2_DIR, etf2DirectoryProblems, readEtf2Index } from './etf-overlap-schema2.mjs';
import { GROUPS_DIR, groupsDirectoryProblems } from './etf-overlap-groups.mjs';
import { answersPublicProblems } from './answers-guard.mjs';
import { ANSWERS_JSON } from './answers-model.mjs';
import { DEPLOYMENT_HEADERS } from '../server/src/deployments/records.js';
import { paidFields } from '../server/src/access/fields.js';
import { FILE as COMPONENT_SUPPLIERS_FILE, readSuppliers, snapshotProblems as supplierSnapshotProblems } from './component-suppliers.mjs';

const root = new URL('../', import.meta.url);
const read = (path) => readFileSync(new URL(path, root), 'utf8');
const tracked = execFileSync('git', ['ls-files', '-z'], { cwd: root }).toString().split('\0').filter(Boolean);
const failures = [];
// These two files must reproduce exactly from the public rows and reviewed evidence.
// Accept identifiers only if they already occur in the corresponding public identifier columns.
const commercialFile = 'data/deployments/commercial.json';
const commercialInputs = new Set([commercialFile,'tools/commercial-evidence.json']);
const publicDeployments = JSON.parse(read('data/preview/deployments.json')).rows;
const publicEvidenceIds = new Set(publicDeployments.flatMap(r=>[r.record_id,r.deployment_id]));
const publicCaseIds = new Set(publicDeployments.map(r => r.deployment_id));
const { REVIEW_STATE_FILE: reviewLedgerPath } = await import('./export-deployment-updates.mjs');
if (tracked.includes(commercialFile)) {
  const { buildFromRepository } = await import('./commercial-evidence.mjs');
  if (JSON.stringify(buildFromRepository()) !== JSON.stringify(JSON.parse(read(commercialFile)))) throw Error('Commercial evidence does not match the reviewed public build');
}
const fail = (file, rule, detail) => failures.push(`${file}: ${rule}${detail ? ` (${detail})` : ''}`);
if (JSON.stringify(JSON.parse(read('data/public/release.json'))) !== JSON.stringify(publication().manifest)) fail('data/public/release.json', 'release inputs or canonical metrics are stale');

// The additional experiment registry has a closed public schema.
try { robotLabs(); } catch (error) { fail('data/simulators/robot-labs.json', error.message); }

// Files GitHub Pages publishes: everything tracked except what _config.yml excludes.
const excluded = [...read('_config.yml').matchAll(/^\s*-\s*(\S+)\s*$/gm)].map((m) => m[1].replace(/\/$/, ''));
const isPublished = (file) => !file.startsWith('.') && !excluded.some((e) => file === e || file.startsWith(`${e}/`));
const isText = (file) => /\.(html?|js|mjs|json|csv|css|md|txt|xml|ya?ml|toml|sql)$/i.test(file) || file === 'CNAME';

// Rule 1 (whole repository): no Google Drive file ids or workbook URLs anywhere in Git.
// Drive ids are standalone 33 or 44 character tokens mixing upper case, lower case and digits
// (lower-case URL slugs such as "105m-to-build-..." are not ids).
const driveIdToken = /(?<![A-Za-z0-9_-])1[A-Za-z0-9_-]{32,43}(?![A-Za-z0-9_-])/g;
const driveId = {
  // A token followed by a file extension is a file name in a public URL (".../11_04_Orano-Capgemini-...-story.pdf"):
  // Drive ids never carry one.
  find: (text) => [...text.matchAll(driveIdToken)]
    .filter((m) => !/^\.(pdf|html?|png|jpe?g|gif|svg|webp|docx?|xlsx?|pptx?|csv|txt)\b/i.test(text.slice(m.index + m[0].length)))
    .map((m) => m[0]).find((t) => /[A-Z]/.test(t) && /[a-z]/.test(t) && /\d.*\d/.test(t.slice(1))),
  test(text) {
    return Boolean(this.find(text));
  },
};
const workbookUrl = /docs\.google\.com\/(spreadsheets|document)\/d\//;
// Rule 2 (whole repository): no real premium identifiers. Fixtures use the fx_ prefix and example.com.
const premiumId = /\b(?:rec|clm|dep|lnk|src|mdl|res)_[a-z0-9]+_[a-z0-9_]+\b/;
// Rule 3 (published site): no premium column names, which would indicate premium rows in page source.
const humanoidFields = new Set(JSON.parse(read('tools/humanoids-allowlist.json')).fields);
// Only the backend row key, raw sheet-row pointers and importer bookkeeping are internal column names; they must not
// appear in published pages. (Content columns are public in the 10-row previews; full rows are premium, rule 6.)
const database = readDatabase();
const premiumColumns = [
  ...new Set(DATASETS.flatMap((d) => d.fields ?? d.headers).filter((h) => h.includes('_') && isInternalField(h))),
].filter((h) => !humanoidFields.has(h));

for (const file of tracked.filter(isText)) {
  const text = read(file);
  if (driveId.test(text)) fail(file, 'contains a Google Drive file id', driveId.find(text).slice(0, 8));
  if (workbookUrl.test(text)) fail(file, 'contains a Google Docs/Sheets URL');
  // Record ids appear only in the public rows (data/preview); elsewhere fixtures use the fx_ prefix. Deployment case ids
  // (dep_...) are public since 24 Nov 2026: they key the permanent case addresses (tools/permalinks.json, deployments/).
  // The public case history snapshot (1 Dec 2026) lists public record and case ids by design; its own check (rule 12)
  // proves each is a published Deployments row.
  // Rule 12 checks every historical under-review case against the public case column, including closed reviews.
  // Keep the generic ID scan for all other fields in that ledger, including any unexpected fields.
  const idText = file === reviewLedgerPath
    ? JSON.stringify(JSON.parse(text), (key, value) => key === 'under_review_deployment_ids' && Array.isArray(value)
      ? value.filter(id => !publicCaseIds.has(id)) : value)
    : text;
  const ids = (idText.match(new RegExp(premiumId.source, 'g')) ?? []).filter((x) => !(x.startsWith('dep_') && (file === 'tools/permalinks.json' || file.startsWith('deployments/'))) && file !== 'data/deployments/updates.json' && file !== PROGRAMS_FILE && file !== ROBOT_SCOPE_FILE
    // The answers projection (7 Dec 2026) cites public record and case ids; its own check (rule 7b) proves each is public.
    && !(file === 'data/robot-deployments.json' && publicEvidenceIds.has(x)) && file !== ANSWERS_JSON && !(commercialInputs.has(file) && publicEvidenceIds.has(x)));
  if (ids.length && !file.startsWith('data/preview/')) fail(file, 'contains a premium-style record id', ids[0]);
  if ((isPublished(file) || file.startsWith('server/public/')) && !file.startsWith('data/preview/')) {
    // Database values may mention column names in prose; rule 6 polices the database files themselves.
    const leaked = premiumColumns.filter((c) => new RegExp(`\\b${c}\\b`).test(text));
    if (leaked.length) fail(file, 'published file mentions premium columns', leaked.slice(0, 5).join(', '));
  }
}

// Rule 4: published server, tooling and test code must stay out of the Pages artifact.
for (const dir of ['server', 'tools', '.github', 'ops', 'editorial', 'knowledge']) {
  if (tracked.some((f) => f.startsWith(`${dir}/`) && isPublished(f))) fail('_config.yml', `does not exclude ${dir}/`);
}
// Agent instructions and the delivery register (ops/entregas) are internal too.
for (const file of ['AGENTS.md', 'CLAUDE.md']) {
  if (tracked.includes(file) && isPublished(file)) fail('_config.yml', `does not exclude ${file}`);
}

// Rule 5: Humanoids rows are published only as the free catalogue: allowlisted fields, cleaned values (no private
// links, contacts or editor notes), no row the sheet marks as internal.
for (const old of ['data/humanoids.json', 'data/humanoids.csv', 'data/humanoids-preview.json', 'data/humanoids-preview.csv']) {
  if (tracked.includes(old)) fail(old, 'only data/humanoids-catalogue.* may hold public rows');
}
if (tracked.includes(COMPONENT_SUPPLIERS_FILE)) for (const problem of supplierSnapshotProblems(readSuppliers())) fail(COMPONENT_SUPPLIERS_FILE, problem);
for (const file of tracked.filter((f) => f.startsWith('data/'))) {
  const databaseFiles = ['index', ...database.index.tabs.map((t) => t.id)].map((n) => `data/preview/${n}.json`);
  if (!['data/robot-deployments.json', 'data/humanoids-catalogue.json', 'data/humanoids-catalogue.csv', 'data/manifest.json', 'data/pages.json', 'data/public/projection.json', 'data/public/release.json', 'data/reports/atlas.json', 'data/benchmarks/atlas.json', 'data/benchmarks/configurations.json', 'data/benchmarks/evidence-events.json', 'data/benchmarks/identity.json', 'data/benchmarks/model-evidence.json', 'data/benchmarks/source-archives.json', 'data/datasets/atlas.json', 'data/integrators/atlas.json', 'data/integrators/evidence.json', ...DECISION_METHOD_FILES, COMPONENT_SUPPLIERS_FILE, 'data/integrators/decision-assessments.json', 'data/safety/atlas.json', 'data/regulations/ce-register.json', 'data/regulations/frameworks.json', 'data/robots/commercial-links.json', 'data/robots/hardware-facts.json', NEO_FILE, TECHNICAL_RADAR_FILE, 'data/robots/history.json', 'data/other-robots/atlas.json', 'data/education/projects.json', 'data/commercial-offers/atlas.json', 'data/capabilities/relations.json', 'data/software/atlas.json', 'data/software/enrichment.json', 'data/software/decision-events.json','data/simulators/atlas.json', 'data/simulators/versioned-reviews.json', 'data/simulators/robot-labs.json', 'data/components/coverage.json', 'data/components/classification.json', 'data/components/robot-relations.json', 'data/components/actuation-supply-chain.json', 'data/components/tactile-sensing-supply-chain.json', 'data/components/battery-supply-chain.json', 'data/components/force-torque-sensing-supply-chain.json', 'data/components/power-electronics-motor-control-supply-chain.json', 'data/deployments/updates.json', 'data/deployments/update-receipts.json', 'data/deployments/update-review-state.json', 'data/evolution/charts.json', 'data/investment/desk.json', 'data/investment/fundamentals.json', 'data/investment/humanoid-exposure.json', 'data/investment/funding-events.json', MANUFACTURING_FILE, 'data/companies/nvidia-robotics.json', 'data/companies/tesla-robotics.json', 'data/companies/search.json', PROGRAMS_FILE, ROBOT_SCOPE_FILE, commercialFile, 'data/investment/etf-overlap.json', 'data/verification/claims.json', 'data/verification/archives.json', 'data/verification/audit-cohort.json', 'data/verification/report-quarterly.json', ANSWERS_JSON, ...databaseFiles].includes(file) && !/^data\/investment\/etf-overlap\/(index|\d{4}-\d{2}-\d{2})\.json$/.test(file) && !/^data\/investment\/etf-overlap\/groups\/(index|\d{4}-\d{2}-\d{2}\/[a-z]+(-[a-z]+)+)\.json$/.test(file)) fail(file, 'unexpected public data file');
}
if (tracked.includes('data/verification/claims.json')) {
  try {
    const ledger = JSON.parse(read('data/verification/claims.json')); validateLedger(ledger); checkPublicEntities(ledger);
    const event = process.env.GITHUB_EVENT_PATH ? JSON.parse(readFileSync(process.env.GITHUB_EVENT_PATH, 'utf8')) : null;
    const base = event?.pull_request?.base?.sha ?? event?.before;
    if (base && /^[a-f0-9]{40}$/.test(base) && !/^0+$/.test(base)) {
      const path = 'data/verification/claims.json';
      const exists = execFileSync('git',['ls-tree','--name-only',base,path],{cwd:root}).toString().trim();
      const previous = exists ? JSON.parse(execFileSync('git',['show',`${base}:${path}`],{cwd:root}).toString()) : {events:[]};
      assertAppendOnly(previous,ledger);
    }
    const report = verificationReport(ledger,JSON.parse(read('data/verification/audit-cohort.json')),JSON.parse(read('data/humanoids-catalogue.json')),JSON.parse(read('data/verification/archives.json')));
    if (JSON.stringify(report) !== JSON.stringify(JSON.parse(read('data/verification/report-quarterly.json')))) throw new Error('Verification coverage report is stale');
    execFileSync(process.execPath,['--test','tools/test-verification-ledger.mjs'],{cwd:root,stdio:'pipe'});
  }
  catch (e) { fail('data/verification/claims.json', 'invalid verification ledger', e.message); }
}
if (tracked.includes('data/verification/archives.json')) {
  const archives = JSON.parse(read('data/verification/archives.json'));
  const keys = new Set(['source_url','status','captured_at','source_archive_url','final_url','mime_type','bytes','sha256','error']);
  if (archives.schema_version !== '1.0.0' || !Array.isArray(archives.captures)) fail('data/verification/archives.json','invalid archive manifest');
  for (const capture of archives.captures ?? []) {
    if (Object.keys(capture).some(k=>!keys.has(k))) fail('data/verification/archives.json','unexpected archive field');
    if (capture.status === 'captured' && (!/^[a-f0-9]{64}$/.test(capture.sha256 ?? '') || !(capture.bytes > 0))) fail('data/verification/archives.json','capture without bytes or digest');
    if (capture.source_archive_url != null) fail('data/verification/archives.json','local preservation must not claim a public archive URL');
  }
}
// Comparator revenue (26 Nov 2026): annual figures from SEC filings and issuer reports, each with its source; never a
// quote, a market value or a ratio (those come only from TradingView's widgets in the reader's browser).
if (tracked.includes('data/investment/fundamentals.json')) {
  const f = JSON.parse(read('data/investment/fundamentals.json'));
  if (/"(price|market_cap|marketcap|pe|pe_ratio|quote|change_pct)"\s*:/.test(JSON.stringify(f))) fail('data/investment/fundamentals.json', 'holds a quote or market field');
  for (const [key, x] of Object.entries(f.securities ?? {})) if (x.status === 'published' && !/^https:\/\//.test(x.revenue?.filing_url ?? '')) fail('data/investment/fundamentals.json', `${key} has no source`);
}
// Documented Humanoid Exposure (3 Dec 2026): the reviewed reading of 12 securities, 17 relationships and 16 https sources,
// exact fields only (tools/humanoid-exposure.mjs).
if (tracked.includes('data/investment/humanoid-exposure.json')) for (const problem of exposureProblems(JSON.parse(read('data/investment/humanoid-exposure.json')))) fail('data/investment/humanoid-exposure.json', problem);
// Humanoid Funding Tracker (3 Dec 2026): exact fields, closed vocabularies, https sources without credentials, the
// counting rule, current internal pages and canonical form (tools/funding-tracker.mjs). Never a synthetic fixture.
if (tracked.includes(MANUFACTURING_FILE)) {
  const raw = read(MANUFACTURING_FILE);
  const snapshot = JSON.parse(raw);
  for (const problem of manufacturingProblems(snapshot)) fail(MANUFACTURING_FILE, problem);
  if (`${JSON.stringify(snapshot, null, 2)}\n` !== raw) fail(MANUFACTURING_FILE, 'non-canonical manufacturing snapshot');
  for (const c of snapshot.claims) if (!existsSync(new URL(`${c.company_path.slice(1)}index.html`, root))) fail(MANUFACTURING_FILE, `missing company page ${c.company_path}`);
}
if (tracked.includes(FUNDING_FILE)) {
  const raw = read(FUNDING_FILE);
  const x = JSON.parse(raw);
  for (const problem of fundingProblems(x, { pathExists: sitePathExists() })) fail(FUNDING_FILE, problem);
  if (serializeFunding(x) !== raw) fail(FUNDING_FILE, 'is not in canonical form (tools/funding-import.mjs)');
  if (/example\.com|example-robotics|Example Robotics|SYNTHETIC|synthetic wording/i.test(raw)) fail(FUNDING_FILE, 'holds synthetic fixture text');
}
// ETF Holdings & Overlap (3 Dec 2026): analytical excerpts of two dated issuer portfolios only (never the complete
// files), integer basis points, exact fields, recomputed totals and overlap, identifiers matched to the desk securities,
// https sources and canonical form (tools/etf-overlap.mjs).
if (tracked.includes(ETF_FILE)) {
  for (const problem of etfRepositoryProblems()) fail(ETF_FILE, problem);
  const x = JSON.parse(read(ETF_FILE));
  for (const f of Object.keys(x.funds ?? {})) if ((x.funds[f].top_five ?? []).length > 5) fail(ETF_FILE, `${f}: more than five positions; the complete issuer file is never published`);
}
// Four funds (schema 2): the index and every snapshot it lists (derived fields only, never the issuer rows: exact fields,
// recomputed pair overlaps and category totals, rounding bounds, https sources, canonical form, digests). A snapshot
// file left out of the index, a field of the private audit or any fixture text fails too (tools/etf-overlap-schema2.mjs).
{
  const files = tracked.filter((f) => f.startsWith(`${ETF2_DIR}/`) && !f.startsWith(`${GROUPS_DIR}/`));
  for (const problem of etf2DirectoryProblems(ETF2_DIR)) fail(`${ETF2_DIR}/`, problem);
  const listed = new Set((readEtf2Index(ETF2_DIR)?.index.snapshots ?? []).map((e) => `${ETF2_DIR}/${e.file}`));
  for (const f of files) if (f !== `${ETF2_DIR}/index.json` && !listed.has(f)) fail(f, 'a four-fund snapshot not listed in index.json');
  for (const f of files) if (/"(row|sedol|cusip|rationale|identity_url|identity_source|weight_pct)"\s*:/.test(read(f))) fail(f, 'holds a field of the private audit; only derived fields are published');
}
// Exact-date groups (schema 3, tools/etf-overlap-groups.mjs): the groups index and every group it lists (derived fields
// only, one issuer-reported holdings date per group, the register identity of each fund, digests, canonical form, one
// fact per fund, pair and security on a date). A group file left out of the index or a field of the private audit fails.
{
  const files = tracked.filter((f) => f.startsWith(`${GROUPS_DIR}/`));
  for (const problem of groupsDirectoryProblems(GROUPS_DIR)) fail(`${GROUPS_DIR}/`, problem);
  const listed = new Set(files.includes(`${GROUPS_DIR}/index.json`) ? JSON.parse(read(`${GROUPS_DIR}/index.json`)).groups.map((e) => `${GROUPS_DIR}/${e.file}`) : []);
  for (const f of files) if (f !== `${GROUPS_DIR}/index.json` && !listed.has(f)) fail(f, 'an exact-date group not listed in groups/index.json');
  for (const f of files) if (/"(row|sedol|cusip|rationale|identity_url|identity_source|weight_pct)"\s*:/.test(read(f))) fail(f, 'holds a field of the private audit; only derived fields are published');
  for (const f of listed) {
    const x = JSON.parse(read(f));
    for (const [k, fd] of Object.entries(x.funds ?? {})) if ((fd.top_five ?? []).length > 5) fail(f, `${k}: more than five positions; the complete issuer file is never published`);
  }
}
const exported = JSON.parse(read('data/humanoids-catalogue.json'));
const manifest = JSON.parse(read('data/manifest.json'));
const isInternal = DATASETS_BY_ID.get('humanoids').internalRow;
if (exported.dataset !== 'humanoids' || exported.access !== 'free') fail('data/humanoids-catalogue.json', 'is not the free Humanoids catalogue');
const extraFields = exported.records.flatMap((r) => Object.keys(r)).filter((k) => !['id', 'sheet_row'].includes(k) && !humanoidFields.has(k));
if (extraFields.length) fail('data/humanoids-catalogue.json', 'fields outside the allowlist', [...new Set(extraFields)].join(', '));
const internal = exported.records.filter((r) => isInternal(r));
if (internal.length || exported.excluded.length) fail('data/humanoids-catalogue.json', 'publishes rows the sheet marks as internal', internal.map((r) => r.id).join(', '));
if (exported.records.length !== manifest.record_count) fail('data/manifest.json', 'record_count mismatch');
if (exported.records.length > manifest.full_database.humanoid_records) fail('data/manifest.json', 'more public records than the catalogue holds');
const csvRows = read('data/humanoids-catalogue.csv').match(/^\d+,\d+,/gm)?.length ?? 0;
if (csvRows !== exported.records.length) fail('data/humanoids-catalogue.csv', `holds ${csvRows} rows, the catalogue ${exported.records.length}`);
const page = JSON.parse(/<script[^>]*id="data"[^>]*>([\s\S]*?)<\/script>/.exec(read('index.html'))[1]);
if (page.excluded.length) fail('index.html', 'embeds rows the sheet marks as internal');
const catalogue = new Map(exported.records.map((r) => [r.id, r]));
for (const m of page.models) {
  const record = catalogue.get(m.id);
  if (!record) fail('index.html', `record ${m.id} is not in the free catalogue`);
  else if (page.cols.some((field, i) => (m.f[i] ?? '') !== (record[field] ?? ''))) fail('index.html', `record ${m.id} differs from its public values`);
}
if (page.models.length !== exported.records.length) fail('index.html', `embeds ${page.models.length} of ${exported.records.length} catalogue records`);

// Rule 6 (access matrix, 24 Nov 2026): the other 12 tabs are published as data/preview/: free tabs in full;
// Deployments, Components and their supporting tabs in every row at the public fields of server/src/access/fields.js
// and no other field (validateDatabase), or no row when counted only. Full rows of those tabs live only in the backend
// database. No file of the old open export (data/database/) may come back.
for (const problem of validateDatabase(database.index, database.tabs)) fail('data/preview', problem);
const publicIndex = { ...database.index, tabs: database.index.tabs.filter((t) => t.offer !== false && CATEGORIES.some((c) => c.id === t.category)) };
if (JSON.stringify(page.database) !== JSON.stringify(publicIndex)) fail('index.html', 'embedded public category index differs from the canonical public projection');
for (const file of tracked.filter((f) => f.startsWith('data/database/'))) fail(file, 'full rows of a premium tab must not be published (paywall)');
if (/data\/database\//.test(read('index.html'))) fail('index.html', 'loads the old full export (data/database)');
if (page.access?.open !== true) fail('index.html', 'public catalogue access is not enabled');
for (const t of page.database.tabs) if (page.database.tabs && t.rows) fail('index.html', `embeds rows of ${t.id}`);

// Rule 8 (approved split, phase 1, 17 Nov 2026; narrowed 24 Nov 2026): data/public/projection.json holds only
// allowlisted keys of server/src/public/projection.js (counts and summaries; never sites, task descriptions, metrics,
// claims, evidence levels, observation dates or notes).
for (const problem of projectionProblems(JSON.parse(read('data/public/projection.json')))) fail('data/public/projection.json', 'data/public/release.json', problem);

// Rule 7 (permanent pages, 17 Nov 2026): robots/, companies/, sitemap.xml, 404.html and data/pages.json are exactly the
// build of tools/build-pages.mjs, which reads only public inputs (free catalogue, public rows, public relations).
// Any hand edit, or a page for a company seen only in premium rows, fails here.
const pageBuild = buildPages().files;
for (const file of [NEO_FILE, 'neo/index.html', 'neo/feed.xml']) {
  if (!tracked.includes(file) || !pageBuild.has(file) || read(file) !== pageBuild.get(file)) {
    fail(file, 'NEO article, public data and feed must match their reviewed source');
  }
}
// Every generated directory of the ten categories, Other Robots, the subscription page and Reports is checked too.
for (const file of tracked.filter((f) => /^(robots|companies|reports|method|subscribe|humanoids|deployments|components|integrators|software|datasets|benchmarks|investment|other-robots|offers|answers|neo)\//.test(f) || ['sitemap.xml', '404.html', 'data/pages.json', 'data/companies/search.json'].includes(f))) {
  if (!pageBuild.has(file)) fail(file, 'is not produced by tools/build-pages.mjs');
  else if (read(file) !== pageBuild.get(file)) fail(file, 'differs from the build of public inputs (node tools/build-pages.mjs)');
}

// Rule 7b (Answers, 7 Dec 2026): data/answers/answers.json is the build of public inputs, uses only the answer model's
// keys (never a paid Deployments field), cites only public Deployments record and case ids, and links https only.
if (tracked.includes(ANSWERS_JSON)) {
  const text = read(ANSWERS_JSON);
  const rows = JSON.parse(read('data/preview/deployments.json')).rows ?? [];
  const publicIds = new Set(rows.flatMap((r) => [r.record_id, r.deployment_id]).filter(Boolean));
  for (const problem of answersPublicProblems(JSON.parse(text), { publicIds, paidKeys: paidFields('deployments', DEPLOYMENT_HEADERS), expected: pageBuild.get(ANSWERS_JSON) ?? '', text })) fail(ANSWERS_JSON, problem);
} else if (pageBuild.has(ANSWERS_JSON)) fail(ANSWERS_JSON, 'is built but not tracked');

// Rule 9 (Robotics Evaluation Atlas, 23 Nov 2026): the Benchmarks snapshot holds only the allowlisted public fields of
// the Benchmarks and Benchmark Results tabs (server/src/benchmarks/atlas.js), never the workbook link or editorial history.
const { snapshotProblems } = await import('../server/src/benchmarks/atlas.js');
for (const problem of snapshotProblems(JSON.parse(read('data/benchmarks/atlas.json')))) fail('data/benchmarks/atlas.json', problem);
// Evaluated configurations and benchmark evidence events (WH-EVAL3): exact typed public shapes, closed containers,
// fixed vocabulary and derived counts (server/src/benchmarks/shape.js), and the events state equal to the snapshots.
{
  const { configurationSnapshotProblems } = await import('../server/src/benchmarks/configurations.js');
  const { eventsProblems } = await import('../server/src/benchmarks/events.js');
  const cfg = JSON.parse(read('data/benchmarks/configurations.json'));
  for (const problem of configurationSnapshotProblems(cfg)) fail('data/benchmarks/configurations.json', problem);
  for (const problem of eventsProblems(JSON.parse(read('data/benchmarks/evidence-events.json')), { atlas: JSON.parse(read('data/benchmarks/atlas.json')), configurations: cfg })) fail('data/benchmarks/evidence-events.json', problem);
}
// Rule 10 (Robot Learning Data Atlas, 23 Nov 2026): the Datasets snapshot holds only the allowlisted public fields of the
// Datasets and Dataset Metrics tabs (server/src/data-atlas/atlas.js): never the workbook link, the classification note,
// the matrix reference or a clause about the private editorial material.
const { snapshotProblems: dataSnapshotProblems } = await import('../server/src/data-atlas/atlas.js');
for (const problem of dataSnapshotProblems(JSON.parse(read('data/datasets/atlas.json')))) fail('data/datasets/atlas.json', problem);
// Rule 10b (Integrators linked evidence, 1 Dec 2026): the capability statements and project dossiers hold only their
// allowlisted public fields (server/src/integrators/evidence.js), point to current providers, cite https sources without
// credentials or private document hosts, and carry no contact details or workbook identifiers.
// Integrator decision method (7 Dec 2026): three exact static method files, never project answers. The blank worksheet
// must stay the empty, reproducibly generated workspace; the schema is checked against its generator in CI
// (tools/integrator-decision.mjs --check) and the method carries no assessments.
{
  const { newWorksheet } = await import('../assets/integrator-decision-core.js');
  const method = JSON.parse(read('data/integrators/decision-framework.json'));
  const blank = JSON.parse(read('data/integrators/decision-worksheet.json'));
  if (JSON.stringify(blank) !== JSON.stringify(newWorksheet(method, method.updated_at))) fail('data/integrators/decision-worksheet.json', 'not the empty generated worksheet');
  if (blank.providers.length || blank.must_have.length || Object.entries(blank.scope).some(([k, v]) => k !== 'stage' && v !== '')) fail('data/integrators/decision-worksheet.json', 'holds project answers');
}
// Integrator evidence review (7 Dec 2026): exactly what the reviewed interpretation produces from the current public
// corpus (tools/integrator-assessments.mjs, stale or unsupported excerpts fail), with the strict public shape.
{
  const ia = await import('./integrator-assessments.mjs');
  const src = ia.loadSources();
  const { problems, out } = ia.buildAssessments(JSON.parse(read(ia.REVIEW)), src);
  for (const problem of problems) fail(ia.REVIEW, problem);
  const committed = JSON.parse(read(ia.OUT));
  if (out && JSON.stringify(out) !== JSON.stringify(committed)) fail(ia.OUT, 'not the export of the current review and sources');
  for (const problem of ia.exportSchemaProblems(committed, src)) fail(ia.OUT, problem);
}
const { evidenceSnapshotProblems } = await import('../server/src/integrators/evidence.js');
const integratorIds = JSON.parse(read('data/preview/integrators.json')).rows.map((r) => r.provider_id);
for (const problem of evidenceSnapshotProblems(JSON.parse(read('data/integrators/evidence.json')), integratorIds)) fail('data/integrators/evidence.json', problem);
// Safety & Standards (1 Dec 2026): the snapshot is exactly what its own records produce under the tab contract
// (server/src/safety/catalogue.js), with https sources and links only to current robot and company pages.
const { checkSafetySnapshot } = await import('./export-safety.mjs');
for (const problem of checkSafetySnapshot(JSON.parse(read('data/safety/atlas.json')))) fail('data/safety/atlas.json', problem);
// Robot Commercial Links (1 Dec 2026): reviewed routes only, valid against the catalogue and the Integrators atlas.
const { linksSnapshotProblems } = await import('./export-robot-links.mjs');
for (const problem of linksSnapshotProblems(JSON.parse(read('data/robots/commercial-links.json')))) fail('data/robots/commercial-links.json', problem);
// Robot Hardware Facts (1 Dec 2026): published facts only, valid against the catalogue, Components and its relations.
const { factsSnapshotProblems } = await import('./export-robot-hardware.mjs');
// The exact public technical snapshot has a closed schema. Never accept arbitrary files under robots/.
try {
  const snapshot = validateTechnicalRadar(JSON.parse(read(TECHNICAL_RADAR_FILE)), {
    knownPaths: Object.values(JSON.parse(read('data/pages.json')).robots), today: new Date().toISOString().slice(0, 10)
  });
  if (!snapshot.profiles.length) fail(TECHNICAL_RADAR_FILE, 'empty technical evidence');
} catch (error) { fail(TECHNICAL_RADAR_FILE, error.message); }
for (const problem of factsSnapshotProblems(JSON.parse(read('data/robots/hardware-facts.json')))) fail('data/robots/hardware-facts.json', problem);
// Robot History (7 Dec 2026): published events only, exactly what its own rows produce under the tab contract
// (server/src/robots/history.js), every robot page published and its id the reviewed catalogue id of that page
// (tools/robot-identities.json), https sources without credentials or private links. Absent until its first export.
if (existsSync(new URL('data/robots/history.json', root))) {
  const { historySnapshotProblems } = await import('./export-robot-history.mjs');
  for (const problem of historySnapshotProblems(JSON.parse(read('data/robots/history.json')))) fail('data/robots/history.json', problem);
}
const { checkEducation } = await import('./education-check.mjs');
for (const issue of checkEducation(JSON.parse(read('data/education/projects.json')))) fail('data/education/projects.json', issue);
// Other Robots atlas (1 Dec 2026): published rows only, exactly what its records produce under the six-tab contract
// (server/src/other-robots/atlas.js), with every site reference resolved. Absent until its first reviewed export.
if (existsSync(new URL('data/other-robots/atlas.json', root))) {
  const { checkOtherRobotsSnapshot } = await import('./export-other-robots.mjs');
  for (const problem of checkOtherRobotsSnapshot(JSON.parse(read('data/other-robots/atlas.json')))) fail('data/other-robots/atlas.json', problem);
}
// Commercial offers (2 Dec 2026): non-draft versions only, exactly what their records produce under contract 1.0.0
// (server/src/offers/), every reference resolved, no private workbook link. Absent until its first reviewed export.
if (existsSync(new URL('data/commercial-offers/atlas.json', root))) {
  const { checkOffersSnapshot } = await import('./export-offers.mjs');
  const offers = read('data/commercial-offers/atlas.json');
  for (const problem of checkOffersSnapshot(JSON.parse(offers))) fail('data/commercial-offers/atlas.json', problem);
  if (/docs\.google|drive\.google|sheets\.google|spreadsheets\/d\//i.test(offers)) fail('data/commercial-offers/atlas.json', 'carries a private workbook or Drive link');
}
// Robot tasks and agent capabilities (17 Dec 2026): exact public fields, dated https sources and references by id only
// (server/src/capabilities/contract.js). The references are resolved by tools/capabilities.mjs --check.
{
  const { capabilityProblems } = await import('../server/src/capabilities/contract.js');
  for (const problem of capabilityProblems(JSON.parse(read('data/capabilities/relations.json')))) fail('data/capabilities/relations.json', problem);
}
// Reviewed software events (17 Dec 2026): the closed contract of server/src/watchlists/software-events.js (exact fields,
// https sources, receipts only on product updates), and no private value inside its free text. An event whose profile is
// not published yet is valid: the service withholds it until the profile is in the Software atlas.
{
  const { softwareEventsProblems } = await import('../server/src/watchlists/software-events.js');
  const file = 'data/software/decision-events.json';
  const text = read(file);
  for (const problem of softwareEventsProblems(JSON.parse(text))) fail(file, problem);
  for (const [pattern, what] of [
    [/(?:docs|drive|sheets)\.google\.com|\/spreadsheets\/d\//i, 'a private workbook or Drive link'],
    [/[\w.+-]+@(?:[\w-]+\.)+[a-z]{2,}\b/i, 'an email address'],
    [/\b(?:case|itm|wl|req|ord|moa|cus|sub)_[A-Za-z0-9_-]{6,}/, 'a plan, watchlist, order or account id'],
    [/\b(?:whk|who|whsec|sk|rk)_[A-Za-z0-9_-]{6,}/, 'a credential'],
    [/\b(?:10|127)(?:\.\d{1,3}){3}\b|\b192\.168(?:\.\d{1,3}){2}\b|\b172\.(?:1[6-9]|2\d|3[01])(?:\.\d{1,3}){2}\b|\blocalhost\b|\b[\w-]+\.(?:local|lan|internal)\b/i, 'a private device or network address'],
  ]) {
    if (pattern.test(text)) fail(file, `carries ${what}`);
    const relations = 'data/capabilities/relations.json';
    if (pattern.test(read(relations))) fail(relations, `carries ${what}`);
  }
}
// Rule 11 (Components, 23 Nov 2026): the coverage file holds counts and component ids only, and the public Components
// rows (every product and the related software at their public fields) never carry the research workbook link, the
// import history or the compilation's prompt notes.
const { coverageProblems } = await import('./export-components.mjs');
const { privateNotes } = await import('./components-prose.mjs');
for (const problem of coverageProblems(JSON.parse(read('data/components/coverage.json')))) fail('data/components/coverage.json', problem);
for (const f of ['data/preview/hardware.json', 'data/preview/component-software.json']) {
  const t = read(f);
  if (/"(no|source_workbook)":/.test(t)) fail(f, 'publishes a withheld Components column');
  // Addresses are not prose: a cited source keeps its real URL (tools/components-prose.mjs, with its own tests).
  if (privateNotes(t).length) fail(f, 'publishes import history or a prompt note');
}

// Rule 12 (Deployment case history, 1 Dec 2026): the snapshot holds exactly the public projection of reviewed milestones
// (DEPLOYMENT_UPDATES_PUBLIC), every record a published Deployments row of its case with its publication dates, and
// first publication times only from the receipts ledger, which is valid and append-only. Absent until its first export.
{
  const { receiptsProblems, receiptsAppendOnlyProblems, reviewStateProblems, reviewStateAppendOnlyProblems, readReviewState, snapshotProblems: updatesProblems, readReceipts, RECEIPTS_FILE, REVIEW_STATE_FILE, UPDATES_FILE } = await import('./export-deployment-updates.mjs');
  const reviewLedger = readReviewState();
  if (!tracked.includes(REVIEW_STATE_FILE)) fail(REVIEW_STATE_FILE, 'the review state ledger must be tracked (an empty list until the first history import)');
  for (const problem of reviewStateProblems(reviewLedger, publicCaseIds)) fail(REVIEW_STATE_FILE, problem);
  const ledger = readReceipts();
  if (!tracked.includes(RECEIPTS_FILE)) fail(RECEIPTS_FILE, 'the receipts ledger must be tracked (an empty list until the first product update)');
  for (const problem of receiptsProblems(ledger)) fail(RECEIPTS_FILE, problem);
  const event = process.env.GITHUB_EVENT_PATH ? JSON.parse(readFileSync(process.env.GITHUB_EVENT_PATH, 'utf8')) : null;
  const base = event?.pull_request?.base?.sha ?? event?.before;
  if (base && /^[a-f0-9]{40}$/.test(base) && !/^0+$/.test(base) && execFileSync('git', ['ls-tree', '--name-only', base, RECEIPTS_FILE], { cwd: root }).toString().trim()) {
    for (const problem of receiptsAppendOnlyProblems(JSON.parse(execFileSync('git', ['show', `${base}:${RECEIPTS_FILE}`], { cwd: root }).toString()), ledger)) fail(RECEIPTS_FILE, problem);
  }
  if (base && /^[a-f0-9]{40}$/.test(base) && !/^0+$/.test(base) && execFileSync('git', ['ls-tree', '--name-only', base, REVIEW_STATE_FILE], { cwd: root }).toString().trim()) {
    for (const problem of reviewStateAppendOnlyProblems(JSON.parse(execFileSync('git', ['show', `${base}:${REVIEW_STATE_FILE}`], { cwd: root }).toString()), reviewLedger)) fail(REVIEW_STATE_FILE, problem);
  }
  if (existsSync(new URL(UPDATES_FILE, root))) {
    const text = read(UPDATES_FILE);
    const snapshot = JSON.parse(text);
    for (const problem of updatesProblems(snapshot, { receipts: ledger, reviewLedger })) fail(UPDATES_FILE, problem);
    // The top-level review_state is public release metadata; review_state on a milestone row remains private.
    if (/"(summary|limitations|previous_record_ids|event_date|event_date_basis|supersedes_update_id|correction_reason|prior_revisions|source_ids|review_state|recorded_at)"\s*:/.test(JSON.stringify(snapshot.updates))) fail(UPDATES_FILE, 'holds a subscriber-only field');
  }
}

// Rule 8 (Reports, 23 Nov 2026): the catalogue lists only records verified against the public original, with no private
// Google sheet, Drive or Docs link; extractions and findings of the staging sheet never reach the repository.
const { snapshotProblems: reportsProblems } = await import('../server/src/reports/atlas.js');
for (const problem of reportsProblems(JSON.parse(read('data/reports/atlas.json')))) fail('data/reports/atlas.json', problem);
for (const file of tracked) if (/\.(html|json|js|csv|xml|txt)$/.test(file) && isPublished(file) && /docs\.google\.com\/(spreadsheets|document)\/d\/|drive\.google\.com\/(file|drive|open)/.test(read(file))) fail(file, 'links a private Google sheet, document or Drive file');

// Public programme grouping has its own strict allowlist and every marker resolves to a public evidence row.
if (tracked.includes(PROGRAMS_FILE)) { const errors=programmeProblems(JSON.parse(read(PROGRAMS_FILE)),readDatabase().tabs.deployments.rows); if(errors.length) throw new Error(errors.join('\n')); }

// Deployments by robot type (16 Dec 2026) has its own exact shape, and every case or record id it cites is a public
// Deployments row (data/preview), so the snapshot never carries an identifier the public rows do not.
if (tracked.includes(ROBOT_SCOPE_FILE)) {
  const scopeText = read(ROBOT_SCOPE_FILE);
  for (const problem of robotScopeProblems(JSON.parse(scopeText))) fail(ROBOT_SCOPE_FILE, problem);
  const publicRows = read('data/preview/deployments.json');
  for (const id of new Set(scopeText.match(new RegExp(premiumId.source, 'g')) ?? [])) if (!publicRows.includes(`"${id}"`)) fail(ROBOT_SCOPE_FILE, 'cites an id that is not a public Deployments row', id);
}

// Passports contain only the exact public Atlas/identity projection; capture metadata has an explicit public shape.
{const {modelEvidenceProblems,sourceArchiveProblems}=await import('./benchmark-model-evidence.mjs');const sources=JSON.parse(read('data/benchmarks/source-archives.json')),models=JSON.parse(read('data/benchmarks/model-evidence.json'));for(const p of sourceArchiveProblems(sources))fail('data/benchmarks/source-archives.json',p);for(const p of modelEvidenceProblems(models,JSON.parse(read('data/benchmarks/atlas.json')),JSON.parse(read('data/benchmarks/identity.json'))))fail('data/benchmarks/model-evidence.json',p);if(JSON.stringify(models.sources)!==JSON.stringify(sources))fail('data/benchmarks/model-evidence.json','Source capture metadata differs');}

if (failures.length) {
  console.error(`Public data guard FAILED:\n- ${failures.join('\n- ')}`);
  process.exit(1);
}
console.log(
  `Public data guard passed: ${tracked.length} tracked files, ${tracked.filter(isPublished).length} published, ` +
    `${exported.records.length} free Humanoids records (public values only), ${premiumColumns.length} premium column names checked.`,
);
