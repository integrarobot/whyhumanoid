#!/usr/bin/env node
import { pathToFileURL } from 'node:url';
// Builds the free public Humanoids catalogue: every customer row of the Humanoids tab, in workbook order, with
// the 32 public fields and public (cleaned) values. Rows the sheet itself marks as internal (a duplicate, an
// editorial entry) are never published. Full values and the 12 other tabs are paid and never written here.
// Writes data/humanoids-catalogue.json, data/humanoids-catalogue.csv and data/manifest.json.
//
// Source: the legacy snapshot embedded in efca179:index.html (built by the old pipeline from the Humanoids
// tab), or --from <file>. Values are cleaned clause by clause with server/src/import/clean.js, the same rules
// the paid import applies. Then tools/humanoids-verified-updates.json is applied: the public values that changed
// in the workbook since that snapshot, taken from the verified import, so the free catalogue equals the public
// Humanoids records the backend serves. The manifest records what was stripped or flagged by id, field and reason only;
// the clause text goes to the private review report (--review <file>), which must not be committed.
//
// Usage: node tools/export-humanoids.mjs [--check] [--review <file>] [--from <file>]

import { PLAN } from '../server/src/pricing.js';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { FLAG_RULES, STRIP_RULES, cleanValue } from '../server/src/import/clean.js';
const editorial = JSON.parse(readFileSync(new URL('../server/src/editorial/humanoids.json', import.meta.url), 'utf8')).rewrites;
import { HUMANOIDS_FIELDS } from '../server/src/humanoids-fields.js';
import { isInternalHumanoidRow } from '../server/src/datasets.js';
import { publicRecord } from '../server/src/public/text.js';

const root = new URL('../', import.meta.url);
export const LEGACY_REF = 'efca179';
// Open database (decision of 16 Nov 2026): the free catalogue carries the values the paid product would show.
// The cleaning still removes private links, personal contacts and internal editor notes in this mode.
export const CATALOGUE_MODE = 'full';
export const readVerifiedUpdates = () =>
  JSON.parse(readFileSync(new URL('tools/humanoids-verified-updates.json', root), 'utf8'));

export function readLegacySnapshot(fromFile) {
  const text = fromFile
    ? readFileSync(fromFile, 'utf8')
    : execFileSync('git', ['show', `${LEGACY_REF}:index.html`], { cwd: root, maxBuffer: 1 << 26 }).toString();
  if (fromFile?.endsWith('.json')) return JSON.parse(text);
  const match = /<script[^>]*id="data"[^>]*>([\s\S]*?)<\/script>/.exec(text);
  if (!match) throw new Error('no embedded data block');
  return JSON.parse(match[1]);
}

const csvCell = (value) => {
  const text = value == null ? '' : String(value);
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};
const sha256 = (text) => createHash('sha256').update(text).digest('hex');

// Customer-facing robots in workbook order. Rows the sheet itself excludes (duplicates, editorial resources)
// are internal provenance: the snapshot keeps them apart and they are never published.
export function catalogueRows(snapshot) {
  return snapshot.models.map((m) => ({ kind: 'model', row: m.row, model: m })).sort((a, b) => a.row - b.row);
}

// Applies the verified updates to the cleaned legacy records. Refuses anything that does not fit exactly.
export function applyVerifiedUpdates(records, updates, fields) {
  const byId = new Map(records.map((r) => [r.id, r]));
  for (const u of updates.updated) {
    if (!byId.has(u.id) || !fields.includes(u.field)) throw new Error(`verified update for unknown record ${u.id} or field ${u.field}`);
    byId.get(u.id)[u.field] = u.value;
  }
  const out = [...records];
  for (const ins of updates.inserted) {
    if (byId.has(ins.id) || out.some((r) => r.sheet_row === ins.sheet_row)) throw new Error(`inserted record ${ins.id} clashes`);
    const keys = Object.keys(ins.values);
    if (keys.length !== fields.length || !fields.every((f) => keys.includes(f))) throw new Error(`inserted record ${ins.id} lacks the public fields`);
    out.push({ id: ins.id, sheet_row: ins.sheet_row, ...Object.fromEntries(fields.map((f) => [f, ins.values[f]])) });
  }
  return out.sort((a, b) => a.sheet_row - b.sheet_row);
}

export function buildExport(snapshot, updates = readVerifiedUpdates()) {
  if (JSON.stringify(snapshot.cols) !== JSON.stringify(HUMANOIDS_FIELDS)) throw new Error('snapshot columns differ from the 32 public fields');
  const fields = HUMANOIDS_FIELDS;
  const review = [];
  const clean = (model, mode) => {
    const record = { id: model.id, sheet_row: model.row };
    fields.forEach((field, i) => {
      const r = cleanValue(model.f[i], { field, mode, editorial });
      record[field] = r.value;
      const who = { id: model.id, lab: model.lab, robot: model.robot, field };
      for (const s of r.stripped) review.push({ ...who, action: 'stripped', ...s });
      for (const s of r.rewritten) review.push({ ...who, action: 'rewritten', ...s });
      for (const s of r.excluded) review.push({ ...who, action: 'excluded_unverified', ...s });
      for (const s of r.flagged) review.push({ ...who, action: 'flagged', ...s });
    });
    return record;
  };
  snapshot.models.forEach((m) => clean(m, 'full')); // full review (private): what the paid import strips or flags
  const fullReview = review.splice(0);
  const shown = catalogueRows(snapshot);
  // Rows the sheet marks as duplicates or editorial resources are withheld by the same rule the import applies.
  const candidates = applyVerifiedUpdates(shown.map((r) => clean(r.model, CATALOGUE_MODE)), updates, fields);
  const withheld = candidates.filter((r) => isInternalHumanoidRow(Object.fromEntries(fields.map((f) => [f, r[f]]))));
  // Records moved out of the Humanoids tab (tools/humanoids-identity.json via the verified updates): not in the
  // catalogue; their last public values stay, labelled, so their pages keep answering at the same address.
  const movedIds = new Map((updates.moved ?? []).map((m) => [m.id, m]));
  // The public file names where each record went; the review evidence (workbook tabs and rows) stays in
  // tools/humanoids-identity.json and tools/humanoids-verified-updates.json.
  const moved = candidates.filter((r) => movedIds.has(r.id)).map((r) => { const { id, name, to } = movedIds.get(r.id); return { id, name, to, record: r }; });
  const records = candidates.filter((r) => !withheld.includes(r) && !movedIds.has(r.id)).map((r) => {
    const clean = publicRecord(r);
    for (const field of fields) if (clean[field] !== r[field]) fullReview.push({ id: r.id, field, action: 'rewritten', reason: 'reviewed_public_presentation' });
    return clean;
  });
  const updatedKeys = new Set(updates.updated.map((u) => `${u.id}|${u.field}`));
  const notUpdated = (r) => !updatedKeys.has(`${r.id}|${r.field}`);
  const excluded = [];
  const catalogueIds = new Set(records.map((r) => r.id));

  const json = `${JSON.stringify({ dataset: 'humanoids', access: 'free', snapshot: updates.source.snapshot, fields, records, excluded, moved }, null, 1)}\n`;
  const csv = `${[['id', 'sheet_row', ...fields], ...records.map((r) => [r.id, r.sheet_row, ...fields.map((f) => r[f])])]
    .map((row) => row.map(csvCell).join(','))
    .join('\n')}\n`;
  const manifest = `${JSON.stringify(
    {
      dataset: 'humanoids',
      access: 'free',
      rule: 'complete Humanoids catalogue: every customer row in workbook order, 32 public fields, public (cleaned) values; rows the sheet marks as internal are not published',
      source: `Humanoids tab of the private Integrarobot workbook: the snapshot embedded in ${LEGACY_REF}:index.html, updated to the import of ${updates.source.snapshot} (every current customer row; records moved out of the tab kept apart)`,
      snapshot: updates.source.snapshot,
      record_count: records.length,
      verified_import: {
        environment: updates.source.environment,
        snapshot: updates.source.snapshot,
        import_run: updates.source.import_run,
        updated: updates.updated.map(({ id, field }) => ({ id, field })),
        inserted: updates.inserted.map(({ id, sheet_row }) => ({ id, sheet_row })),
        moved: (updates.moved ?? []).map(({ id, to }) => ({ id, to: to.category })),
      },
      full_database: {
        humanoid_records: records.length,
        other_datasets: 12,
        // Access matrix of 24 Nov 2026 (server/src/access/matrix.js and fields.js); the price comes from pricing.js.
        other_datasets_public_rule: 'free tabs: every row and field; Deployments and Components: every row at its public fields (server/src/access/fields.js); claim-to-evidence links and tabs outside the offer: counted, not listed',
        access: `data subscription, ${PLAN.display}, billed annually, no free trial: every field of complete Deployments and complete Components, with search and agent API keys over them; every other category is free`,
      },
      fields,
      cleaning: {
        rules: { strip: STRIP_RULES.map(([r]) => r), flag: FLAG_RULES.map(([r]) => r) },
        stripped: review.filter((r) => r.action === 'stripped' && notUpdated(r)).map(({ id, field, reason }) => ({ id, field, reason })),
        excluded_unverified: review.filter((r) => r.action === 'excluded_unverified' && notUpdated(r)).map(({ id, field, key }) => ({ id, field, key })),
        rewritten: [...review.filter((r) => r.action === 'rewritten' && notUpdated(r)), ...fullReview.filter((r) => r.reason === 'reviewed_public_presentation')].map(({ id, field, key }) => ({ id, field, ...(key ? { key } : {}) })),
      },
      license: null,
      files: {
        'humanoids-catalogue.json': { sha256: sha256(json), bytes: Buffer.byteLength(json) },
        'humanoids-catalogue.csv': { sha256: sha256(csv), bytes: Buffer.byteLength(csv) },
      },
    },
    null,
    2,
  )}\n`;
  return { json, csv, manifest, review: fullReview, catalogueIds, count: records.length, withheld: withheld.map((r) => r.id) };
}

function reviewMarkdown(review) {
  return [
    '# Humanoids cleaning review (private, do not commit)',
    '',
    `Full tab: ${review.filter((r) => r.action === 'stripped').length} clauses stripped, ${review.filter((r) => r.action === 'flagged').length} flagged and kept.`,
    '',
    '| id | record | field | action | reason | clause |',
    '|---|---|---|---|---|---|',
    ...review.map((r) => `| ${r.id} | ${r.lab} / ${r.robot} | ${r.field} | ${r.action} | ${r.reason} | ${r.text.replace(/\|/g, '\\|')} |`),
    '',
  ].join('\n');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const arg = (name) => (process.argv.includes(name) ? process.argv[process.argv.indexOf(name) + 1] : null);
  const out = buildExport(readLegacySnapshot(arg('--from')));
  const dataDir = new URL('data/', root);
  const files = { 'humanoids-catalogue.json': out.json, 'humanoids-catalogue.csv': out.csv, 'manifest.json': out.manifest };
  if (arg('--review')) writeFileSync(arg('--review'), reviewMarkdown(out.review));
  if (process.argv.includes('--check')) {
    const stale = Object.entries(files).filter(([n, t]) => !existsSync(new URL(n, dataDir)) || readFileSync(new URL(n, dataDir), 'utf8') !== t);
    if (stale.length) {
      console.error(`data/ is out of date: ${stale.map(([n]) => n).join(', ')}. Run node tools/export-humanoids.mjs`);
      process.exit(1);
    }
    console.log(`data/ is current: free catalogue of ${out.count} records`);
  } else {
    mkdirSync(dataDir, { recursive: true });
    for (const [name, text] of Object.entries(files)) writeFileSync(new URL(name, dataDir), text);
    console.log(`Wrote data/: free catalogue of ${out.count} records`);
  }
}
