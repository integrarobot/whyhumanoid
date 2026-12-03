#!/usr/bin/env node
// Synthetic later cuts for the weekly ETF history (tools/etf-overlap-history.mjs): fictional four-fund snapshots built
// with the real builder from the synthetic audit of tools/fixtures/etf-overlap/audit, with new dates, new (fictional)
// issuer file digests and a few weights exchanged between two equity rows of one fund, so that totals still match and
// the overlaps move. Nothing here is real data. The directory tools/fixtures/etf-overlap/history lists three cuts:
// 2026-12-01 (the existing synthetic snapshot, byte for byte), 2026-12-02 (the date of the real two-fund archive, the
// route-collision regression) and 2026-12-09.
// Its groups/ directory lists three synthetic exact-date groups (tools/etf-overlap-groups.mjs), each fund carrying the
// register identity and fictional rows: 2026-12-02 koid-botz-robo-robt and botz-robt (the RBOT rows of the synthetic
// audit stand in for ROBT; KOID, BOTZ and ROBO are the funds of the 2026-12-02 cut, the same facts) and 2026-12-03
// bott-arkq (the KOID and BOTZ rows stand in for BOTT and ARKQ), and 2026-12-04 with all seven funds of the register
// (copies of the KOID, BOTZ and RBOT rows stand in for BOTT, ARKQ and ROBT; a copied FIGI-only line becomes an
// unresolved line, since a FIGI-only security is never held by two funds), for the 21-pair matrix on narrow screens.
//   node --no-warnings tools/etf-overlap-history-fixtures.mjs           write tools/fixtures/etf-overlap/history
//   node --no-warnings tools/etf-overlap-history-fixtures.mjs --check   the directory is that build
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { buildEtf2, parseAuditJsonl } from './etf-overlap-build.mjs';
import { FUND_REGISTRY, REGISTRY_FIELDS, serializeEtf2, sha256 } from './etf-overlap-schema2.mjs';
import { groupFile } from './etf-overlap-groups.mjs';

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

// Synthetic groups: { as_of, from: [[fund of the synthetic audit, fund of the group]], opts }. opts: the weekly fixture
// options of that date by default (so the funds shared with that cut are the same facts).
export const GROUPS = [
  { as_of: '2026-12-02', from: [['KOID', 'KOID'], ['BOTZ', 'BOTZ'], ['ROBO', 'ROBO'], ['RBOT', 'ROBT']] },
  { as_of: '2026-12-02', from: [['BOTZ', 'BOTZ'], ['RBOT', 'ROBT']] },
  { as_of: '2026-12-03', from: [['KOID', 'BOTT'], ['BOTZ', 'ARKQ']], opts: { verified_on: '2026-12-04', swaps: [['KOID', 2, 3]] } },
  { as_of: '2026-12-04', from: [['KOID', 'KOID'], ['BOTZ', 'BOTZ'], ['ROBO', 'ROBO'], ['RBOT', 'RBOT'], ['KOID', 'BOTT'], ['BOTZ', 'ARKQ'], ['RBOT', 'ROBT']], opts: { verified_on: '2026-12-05', swaps: [['ROBO', 1, 2]] } },
];
// The synthetic audit of a group: the funds renamed, the other funds' rows dropped, the register identity and the
// statement of the date on each fund, and only the class and profile records of securities the group holds.
export function groupAudit({ as_of: asOf, from, opts = LATER[asOf] }) {
  const records = laterAudit(asOf, opts).split('\n').map((l) => JSON.parse(l));
  const funds = from.map(([, to]) => to);
  const kept = [];
  for (const r of records) {
    if (r.t === 'fund' || r.t === 'row') {
      const targets = from.filter(([src]) => src === r.fund).map(([, to]) => to);
      targets.forEach((to, i) => {
        const c = { ...r, fund: to };
        if (r.t === 'fund') {
          if (to !== r.fund) c.holdings_sha256 = sha256(`synthetic issuer file ${to} ${asOf}`);
          Object.assign(c, Object.fromEntries(REGISTRY_FIELDS.map((k) => [k, FUND_REGISTRY[to][k]])));
          c.holdings_as_of = asOf;
          c.holdings_date_locator = `Synthetic file header: as of ${asOf}`;
        } else if (i > 0 && c.isin === null && c.figi !== null) Object.assign(c, { instrument: 'unresolved', figi: null, figi_kind: null, identity_source: null });
        kept.push(c);
      });
      continue;
    }
    if (r.t === 'meta') r.group = funds;
    kept.push(r);
  }
  const rows = kept.filter((r) => r.t === 'row');
  const held = new Set(rows.flatMap((r) => [r.isin, r.figi].filter(Boolean)));
  const out = kept.filter((r) => (r.t === 'class' ? held.has(r.isin ?? r.figi) : r.t === 'profile' ? held.has(r.isin) : true));
  // A class record names the public FIGI of the security as the group's own rows give it (share class, else composite).
  for (const c of out.filter((r) => r.t === 'class' && r.isin)) {
    const rs = rows.filter((r) => r.isin === c.isin && r.figi);
    if (!rs.some((r) => r.figi === c.figi)) c.figi = (rs.find((r) => r.figi_kind === 'share_class') ?? rs[0])?.figi ?? null;
  }
  // Fund records in register order, as a group lists them.
  const order = (r) => (r.t === 'fund' ? funds.indexOf(r.fund) : -1);
  return [...out.filter((r) => r.t === 'meta'), ...out.filter((r) => r.t === 'fund').sort((a, b) => order(a) - order(b)), ...out.filter((r) => r.t !== 'meta' && r.t !== 'fund')].map((r) => JSON.stringify(r)).join('\n');
}
export const groupSnapshotRaw = (g) => serializeEtf2(buildEtf2(parseAuditJsonl([{ name: `synthetic group ${g.as_of}`, text: groupAudit(g) }])));

// The files of the history fixture directory, in memory.
export function historyFiles() {
  const files = new Map([[`${BASE_DATE}.json`, readFileSync(new URL(`${SITE_DIR}/${BASE_DATE}.json`, root), 'utf8')]]);
  for (const asOf of Object.keys(LATER)) files.set(`${asOf}.json`, laterSnapshotRaw(asOf));
  const snapshots = [...files].map(([file, raw]) => ({ as_of: file.slice(0, 10), file, sha256: sha256(raw) }));
  files.set('index.json', `${JSON.stringify({ schema_version: 1, snapshots }, null, 2)}\n`);
  const groups = GROUPS.map((g) => { const raw = groupSnapshotRaw(g); const x = JSON.parse(raw); return { raw, entry: { as_of: x.as_of, group_id: x.group_id, funds: Object.keys(x.funds), file: groupFile(x.as_of, x.group_id), sha256: sha256(raw) } }; });
  for (const g of groups) files.set(`groups/${g.entry.file}`, g.raw);
  const entries = groups.map((g) => g.entry).sort((a, b) => (a.as_of === b.as_of ? (a.group_id < b.group_id ? -1 : 1) : a.as_of < b.as_of ? -1 : 1));
  files.set('groups/index.json', `${JSON.stringify({ schema_version: 1, groups: entries }, null, 2)}\n`);
  return files;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const files = historyFiles();
  const dir = new URL(`${HISTORY_DIR}/`, root);
  if (process.argv.includes('--check')) {
    const bad = [...files].filter(([f, raw]) => !existsSync(new URL(f, dir)) || readFileSync(new URL(f, dir), 'utf8') !== raw).map(([f]) => f);
    const extra = existsSync(dir) ? readdirSync(dir, { recursive: true }).filter((f) => !files.has(f) && ![...files.keys()].some((k) => k.startsWith(`${f}/`))) : [];
    if (bad.length || extra.length) { console.error(`${HISTORY_DIR} is not the synthetic build: ${[...bad, ...extra.map((f) => `${f} (extra)`)].join(', ')}`); process.exit(1); }
    console.log(`${HISTORY_DIR} is the synthetic build: ${[...files.keys()].join(', ')}`);
  } else {
    mkdirSync(dir, { recursive: true });
    for (const [f, raw] of files) { mkdirSync(new URL('./', new URL(f, dir)), { recursive: true }); writeFileSync(new URL(f, dir), raw); }
    console.log(`wrote ${HISTORY_DIR}: ${[...files.keys()].join(', ')}`);
  }
}
