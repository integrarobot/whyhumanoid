#!/usr/bin/env node
// Synthetic later cuts for the weekly ETF history (tools/etf-overlap-history.mjs): fictional four-fund snapshots built
// with the real builder from the synthetic audit of tools/fixtures/etf-overlap/audit, with new dates, new (fictional)
// issuer file digests and a few weights exchanged between two equity rows of one fund, so that totals still match and
// the overlaps move. Nothing here is real data. The directory tools/fixtures/etf-overlap/history lists three cuts:
// 2026-12-01 (the existing synthetic snapshot, byte for byte), 2026-12-02 (the date of the real two-fund archive, the
// route-collision regression) and 2026-12-09.
//   node --no-warnings tools/etf-overlap-history-fixtures.mjs           write tools/fixtures/etf-overlap/history
//   node --no-warnings tools/etf-overlap-history-fixtures.mjs --check   the directory is that build
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { buildEtf2, parseAuditJsonl } from './etf-overlap-build.mjs';
import { serializeEtf2, sha256 } from './etf-overlap-schema2.mjs';

const root = new URL('../', import.meta.url);
export const AUDIT_DIR = 'tools/fixtures/etf-overlap/audit';
export const SITE_DIR = 'tools/fixtures/etf-overlap/site';
export const HISTORY_DIR = 'tools/fixtures/etf-overlap/history';
const BASE_DATE = '2026-12-01';

// date → { verified_on, swaps: [[fund, rowA, rowB]] }
export const LATER = {
  '2026-12-02': { verified_on: '2026-12-03', swaps: [['KOID', 1, 2], ['ROBO', 3, 4]] },
  '2026-12-09': { verified_on: '2026-12-10', swaps: [['BOTZ', 3, 5], ['RBOT', 3, 5]] },
};
const auditText = () => readdirSync(new URL(`${AUDIT_DIR}/`, root)).filter((f) => f.endsWith('.jsonl')).sort().map((f) => readFileSync(new URL(`${AUDIT_DIR}/${f}`, root), 'utf8')).join('\n');

// The synthetic audit at a later date. stale: funds that keep the issuer file digest of the base date (a partial batch).
export function laterAudit(asOf, { verified_on, swaps = [], stale = [] } = {}) {
  const records = auditText().split('\n').filter((l) => l.trim() && !l.startsWith('#')).map((l) => JSON.parse(l)).filter((r) => r.t !== 'expect' && r.t !== 'chunk');
  const next = new Date(Date.parse(`${asOf}T00:00:00Z`) + 86400000).toISOString().slice(0, 10);
  for (const r of records) {
    if (r.t === 'meta') { r.as_of = asOf; r.verified_on = verified_on; }
    if (r.t === 'fund') {
      r.holdings_url = r.holdings_url.replace(BASE_DATE, asOf);
      r.holdings_retrieved_at = `${next}T09:00:00Z`;
      if (!stale.includes(r.fund)) r.holdings_sha256 = sha256(`synthetic issuer file ${r.fund} ${asOf}`);
    }
  }
  for (const [fund, a, b] of swaps) {
    const ra = records.find((r) => r.t === 'row' && r.fund === fund && r.row === a);
    const rb = records.find((r) => r.t === 'row' && r.fund === fund && r.row === b);
    [ra.weight_pct, rb.weight_pct] = [rb.weight_pct, ra.weight_pct];
  }
  return records.map((r) => JSON.stringify(r)).join('\n');
}
export const laterSnapshotRaw = (asOf, opts = LATER[asOf]) => serializeEtf2(buildEtf2(parseAuditJsonl([{ name: `synthetic ${asOf}`, text: laterAudit(asOf, opts) }])));

// The files of the history fixture directory, in memory.
export function historyFiles() {
  const files = new Map([[`${BASE_DATE}.json`, readFileSync(new URL(`${SITE_DIR}/${BASE_DATE}.json`, root), 'utf8')]]);
  for (const asOf of Object.keys(LATER)) files.set(`${asOf}.json`, laterSnapshotRaw(asOf));
  const snapshots = [...files].map(([file, raw]) => ({ as_of: file.slice(0, 10), file, sha256: sha256(raw) }));
  files.set('index.json', `${JSON.stringify({ schema_version: 1, snapshots }, null, 2)}\n`);
  return files;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const files = historyFiles();
  const dir = new URL(`${HISTORY_DIR}/`, root);
  if (process.argv.includes('--check')) {
    const bad = [...files].filter(([f, raw]) => !existsSync(new URL(f, dir)) || readFileSync(new URL(f, dir), 'utf8') !== raw).map(([f]) => f);
    const extra = existsSync(dir) ? readdirSync(dir).filter((f) => !files.has(f)) : [];
    if (bad.length || extra.length) { console.error(`${HISTORY_DIR} is not the synthetic build: ${[...bad, ...extra.map((f) => `${f} (extra)`)].join(', ')}`); process.exit(1); }
    console.log(`${HISTORY_DIR} is the synthetic build: ${[...files.keys()].join(', ')}`);
  } else {
    mkdirSync(dir, { recursive: true });
    for (const [f, raw] of files) writeFileSync(new URL(f, dir), raw);
    console.log(`wrote ${HISTORY_DIR}: ${[...files.keys()].join(', ')}`);
  }
}
