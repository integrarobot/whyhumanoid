#!/usr/bin/env node
// Builder of the four-fund ETF Holdings & Overlap snapshot (schema 2, tools/etf-overlap-schema2.mjs): reads the private
// audit handoff (the complete issuer rows of KOID, BOTZ, ROBO and RBOT at one close, kept outside Git) and writes only
// the derived public fields. Exact integer arithmetic from the issuer's decimal strings (u = 0.00001 percentage point),
// deterministic output, and a refusal, with every reason listed, whenever the audit is not internally consistent.
//
// Audit handoff: typed JSON Lines, one or more files or a directory of *.jsonl read in name order and concatenated.
// One JSON object per line; blank lines and lines starting with # are ignored; an unknown type or field is refused.
//   {"t":"meta","as_of","verified_on"}                                          exactly once
//   {"t":"fund","fund","name","issuer","issuer_url","holdings_url","holdings_retrieved_at","holdings_sha256",
//    "holdings_format","listing","isin_fund","published_decimals","reported_rows","reported_equity_rows"
//    [,"reported_weight_pct"]}                                                   once per fund: KOID, BOTZ, ROBO, RBOT
//   {"t":"row","fund","row","issuer_name","issuer_ticker","issuer_asset_class","instrument","isin","figi","figi_kind",
//    "sedol","cusip","exchange_mic","currency","weight_pct","identity_source","identity_url"}   one per issuer row
//   {"t":"class","isin","figi","category","label","url","locator","rationale"}    one per classified equity security
//   {"t":"profile","isin","profile_key"}                                         optional
//   {"t":"expect","pair":[A,B],"shared_count","overlap_pct"}                     optional reviewer cross-checks
//   {"t":"chunk","id","lines"}                                                   optional, closes each chunk
// weight_pct is the issuer's string unchanged ("3.89001", "-0.01234"); row runs 1..reported_rows in each fund. An empty
// string in an optional text field (a blank ticker on a cash line) reads as null; holdings_retrieved_at is UTC, written
// with Z or +00:00, and published with Z.
// instrument: common, preferred, adr, gdr, other_equity (equity, matched only to the same type and ISIN); unresolved,
// or an equity type with isin and figi null (an unidentified equity line, never matched); or cash, fx, future, swap,
// warrant, money_market, collateral_margin, receivable_payable, other_non_equity (never matched; signed weights summed
// as reported). figi_kind is share_class or composite, the kind of the FIGI actually supplied (null without one).
// Identity: an equity row is keyed by its ISIN; without one, by its share-class FIGI (a composite FIGI alone is not
// enough), and such a row must be the only row of that FIGI in any fund: a FIGI-only row that matches a security held
// by another fund is refused, since only an ISIN matches. For one ISIN, FIGIs of the same kind must agree across funds
// (different kinds are not compared); a FIGI never names two ISINs, in rows or in class records. The public FIGI of a
// security is its share-class FIGI where one is recorded, else its composite FIGI.
// Classification: a class record is looked up by its ISIN or, with isin null, by its FIGI, so a FIGI-only security keeps
// its source; one class per security. Its locator is published with the source URL (null when the URL alone is the
// citation); its rationale stays in the private input. The public list names the funds holding each classified security.
// An expect line must be reproduced exactly (overlap in u); a chunk line must close exactly the number of records since
// the previous chunk line.
//
//   node --no-warnings tools/etf-overlap-build.mjs --from <file.jsonl|dir> [--from ...] --out data/investment/etf-overlap/<as_of>.json
//   node --no-warnings tools/etf-overlap-build.mjs --from <file.jsonl|dir> --out <file> --check   the rebuild equals the file and its index entry
//   node --no-warnings tools/etf-overlap-build.mjs --check [--dir <dir>]                          every listed snapshot validates
// Writing the snapshot also records it (as_of, file, SHA-256) in index.json beside it, append-only: a published date
// is never rewritten and a date earlier than the newest cut is refused (tools/etf-overlap-history.mjs).
//
// Exact-date comparison groups (schema 3, tools/etf-overlap-groups.mjs) use the same audit with three differences:
//   {"t":"meta","as_of","verified_on","group":["KOID","BOTZ","ROBO","ROBT"]}   the funds, 2 up to the whole register, in register order
//   each fund record adds "holdings_as_of" (the date the issuer's file states; must be as_of) and
//   "holdings_date_locator" (where the file states it), and carries the register identity (name, issuer, listing,
//   isin_fund) of tools/etf-overlap-schema2.mjs exactly;
//   node --no-warnings tools/etf-overlap-build.mjs --from <file.jsonl|dir> --out data/investment/etf-overlap/groups/<as_of>/<group_id>.json [--check]
// The group is recorded in data/investment/etf-overlap/groups/index.json; the weekly index is never touched.
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { basename, dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CATEGORY_IDS, ROLE_IDS, httpsProblem, isFigi, isIsin, isSedol } from './etf-overlap.mjs';
import {
  CATEGORIES2, EQUITY_TYPES, ETF2_DIR, FIGI_KINDS, FUNDS4, FUND_REGISTRY, HOLDINGS_FORMATS, HOLDINGS_FORMATS3, LISTING, METHOD2, NON_EQUITY_TYPES, NPORT_DECIMALS, NPORT_FORMAT, RBOT_FUND_ISIN, REGISTRY_FIELDS, TITLE, UNIT_DEFINITION,
  boundPerPosition, cmpSource, decimalsOf, etf2DirectoryProblems, etf2RepositoryProblems, formatU, groupFundsProblems, groupIdOf, isFixtureDir, methodOf3, pairsOf, parseFiledPct, parsePct, securityKey, serializeEtf2, sha256, sumU,
} from './etf-overlap-schema2.mjs';
import { appendCut } from './etf-overlap-history.mjs';
import { appendGroup, groupFile, groupRepositoryProblems, groupsDirOf, nextGroupsIndex } from './etf-overlap-groups.mjs';

const rootPath = fileURLToPath(new URL('../', import.meta.url));
export const RECORD_FIELDS = {
  meta: ['as_of', 'verified_on'],
  fund: ['fund', 'name', 'issuer', 'issuer_url', 'holdings_url', 'holdings_retrieved_at', 'holdings_sha256', 'holdings_format', 'listing', 'isin_fund', 'published_decimals', 'reported_rows', 'reported_equity_rows'],
  row: ['fund', 'row', 'issuer_name', 'issuer_ticker', 'issuer_asset_class', 'instrument', 'isin', 'figi', 'figi_kind', 'sedol', 'cusip', 'exchange_mic', 'currency', 'weight_pct', 'identity_source', 'identity_url'],
  class: ['isin', 'figi', 'category', 'label', 'url', 'locator', 'rationale'],
  profile: ['isin', 'profile_key'],
  expect: ['pair', 'shared_count', 'overlap_pct'],
  chunk: ['id', 'lines'],
};
// Optional fields: the issuer's total, when the file shows one, is checked against the sum of its rows.
// An exact-date comparison group (schema 3, tools/etf-overlap-groups.mjs): meta names its funds, and each fund record
// states the date the issuer's own file gives (holdings_as_of, which must be as_of) and where it gives it.
export const OPTIONAL_FIELDS = { meta: ['group'], fund: ['reported_weight_pct', 'holdings_as_of', 'holdings_date_locator'] };
export const GROUP_FUND_FIELDS = ['holdings_as_of', 'holdings_date_locator'];
export const IDENTITY_SOURCES = ['issuer', 'openfigi', 'filing'];
// Optional text fields of a row in which the issuer's blank ('') reads as null.
const BLANK_AS_NULL = ['issuer_ticker', 'issuer_asset_class', 'sedol', 'cusip', 'exchange_mic', 'currency'];
const UTC_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?(Z|\+00:00)$/;
// The retrieval time in the published form, YYYY-MM-DDTHH:MM:SSZ.
export const utcTime = (v) => new Date(v).toISOString().replace(/\.\d{3}Z$/, 'Z');
export const INSTRUMENTS = [...EQUITY_TYPES, 'unresolved', ...NON_EQUITY_TYPES];

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const text = (v) => typeof v === 'string' && v.length > 0 && v.trim() === v && !/[<>\u0000-\u001f\u007f]/.test(v);
const optText = (v) => v === null || text(v);
const isDate = (v) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`)) && new Date(`${v}T00:00:00Z`).toISOString().startsWith(v);
export const isEquity = (r) => EQUITY_TYPES.includes(r.instrument) || r.instrument === 'unresolved';
const cmpIsin = (a, b) => (a === b ? 0 : a === null ? 1 : b === null ? -1 : a < b ? -1 : 1);

export class AuditRefused extends Error {
  constructor(problems) { super(`the audit is refused:\n- ${problems.join('\n- ')}`); this.problems = problems; }
}

// The .jsonl files of the arguments, in order: a directory stands for its *.jsonl files in name order.
export function auditFiles(paths) {
  return paths.flatMap((p) => (statSync(p).isDirectory() ? readdirSync(p).filter((f) => f.endsWith('.jsonl')).sort().map((f) => join(p, f)) : [p]));
}
// Typed records of JSON Lines sources ([{ name, text }]), with every syntax, type and field problem and the chunk counts.
export function parseAuditJsonl(sources) {
  const p = [];
  const records = [];
  let sinceChunk = 0;
  let lastWhere = null;
  const chunkIds = new Set();
  for (const { name, text: body } of sources) {
    body.split('\n').forEach((line, i) => {
      const where = `${name}:${i + 1}`;
      const s = line.trim();
      if (!s || s.startsWith('#')) return;
      let r;
      try { r = JSON.parse(s); } catch (e) { p.push(`${where}: not JSON (${e.message})`); return; }
      if (!isObj(r)) { p.push(`${where}: a record must be a JSON object`); return; }
      const allowed = RECORD_FIELDS[r.t];
      if (!allowed) { p.push(`${where}: unknown record type ${JSON.stringify(r.t)}`); return; }
      const optional = OPTIONAL_FIELDS[r.t] ?? [];
      const bad = Object.keys(r).filter((k) => k !== 't' && !allowed.includes(k) && !optional.includes(k));
      const missing = allowed.filter((k) => !Object.hasOwn(r, k));
      if (bad.length) p.push(`${where}: unknown field${bad.length > 1 ? 's' : ''} ${bad.join(', ')} in a ${r.t} record`);
      if (missing.length) p.push(`${where}: missing field${missing.length > 1 ? 's' : ''} ${missing.join(', ')} in a ${r.t} record`);
      if (r.t === 'chunk') {
        if (!text(r.id)) p.push(`${where}: chunk id required`);
        else if (chunkIds.has(r.id)) p.push(`${where}: chunk ${r.id} closed twice`);
        chunkIds.add(r.id);
        if (r.lines !== sinceChunk) p.push(`${where}: chunk ${r.id} declares ${r.lines} records, ${sinceChunk} were read since the previous chunk line`);
        sinceChunk = 0;
        return;
      }
      sinceChunk++;
      lastWhere = where;
      if (!bad.length && !missing.length) records.push({ ...r, where });
    });
  }
  if (chunkIds.size && sinceChunk) p.push(`${lastWhere}: ${sinceChunk} records after the last chunk line; every chunk must be closed`);
  return { records, problems: p, chunks: chunkIds.size };
}

// The public snapshot of the typed records, or AuditRefused with every problem found.
export function buildEtf2(parsed) {
  const p = [...parsed.problems];
  const by = (t) => parsed.records.filter((r) => r.t === t);
  const metas = by('meta');
  if (metas.length !== 1) p.push(`exactly one meta record is required (${metas.length} found)`);
  const meta = metas[0] ?? {};
  const asOf = meta.as_of;
  const verified = meta.verified_on;
  if (metas.length && !isDate(asOf)) p.push(`${meta.where}: as_of must be a date (YYYY-MM-DD)`);
  if (metas.length && !isDate(verified)) p.push(`${meta.where}: verified_on must be a date (YYYY-MM-DD)`);
  else if (isDate(asOf) && isDate(verified) && verified < asOf) p.push(`${meta.where}: verified_on cannot precede as_of`);
  // The funds: the four of the weekly cross, or the funds the meta record names for an exact-date group.
  const group = Object.hasOwn(meta, 'group') ? meta.group : null;
  if (group !== null) {
    const gp = groupFundsProblems(group);
    if (gp.length) throw new AuditRefused([...p, ...gp.map((e) => `${meta.where}: group: ${e}`)]);
  }
  const F = group ?? FUNDS4;
  const P = pairsOf(F);

  // Funds: each with its identity, precision and the counts the issuer file shows.
  const funds = {};
  for (const fd of by('fund')) {
    const where = `${fd.where} (fund ${fd.fund})`;
    if (!F.includes(fd.fund)) { p.push(`${where}: fund must be one of ${F.join(', ')}`); continue; }
    if (funds[fd.fund]) { p.push(`${where}: a second fund record for ${fd.fund}`); continue; }
    funds[fd.fund] = fd;
    const f = fd.fund;
    for (const k of ['name', 'issuer']) if (!text(fd[k])) p.push(`${where}: ${k} required`);
    for (const k of ['issuer_url', 'holdings_url']) { const e = httpsProblem(fd[k]); if (e) p.push(`${where}: ${k} ${e}`); }
    if (typeof fd.holdings_retrieved_at !== 'string' || !UTC_TIME.test(fd.holdings_retrieved_at) || Number.isNaN(Date.parse(fd.holdings_retrieved_at))) p.push(`${where}: holdings_retrieved_at must be a UTC date and time (Z or +00:00)`);
    else if (isDate(asOf) && utcTime(fd.holdings_retrieved_at).slice(0, 10) < asOf) p.push(`${where}: holdings retrieved before the ${asOf} close`);
    if (!/^[a-f0-9]{64}$/.test(fd.holdings_sha256 ?? '')) p.push(`${where}: holdings_sha256 must be a SHA-256 in lower-case hex`);
    const formats = group ? HOLDINGS_FORMATS3 : HOLDINGS_FORMATS;
    if (!formats.includes(fd.holdings_format)) p.push(`${where}: holdings_format must be one of ${formats.join(', ')}${group ? '' : ' (xml, a Form N-PORT filing, only in an exact-date group)'}`);
    else if (fd.holdings_format === NPORT_FORMAT && fd.published_decimals !== NPORT_DECIMALS) p.push(`${where}: a Form N-PORT source (xml) takes published_decimals ${NPORT_DECIMALS}: its filed weights are rounded once to 0.00001 percentage point`);
    if (group) {
      for (const k of REGISTRY_FIELDS) if (fd[k] !== FUND_REGISTRY[f][k]) p.push(`${where}: ${k} must be ${FUND_REGISTRY[f][k]} (the reviewed fund register)`);
      for (const k of GROUP_FUND_FIELDS) if (!Object.hasOwn(fd, k)) p.push(`${where}: ${k} is required in a group`);
      if (Object.hasOwn(fd, 'holdings_as_of') && fd.holdings_as_of !== asOf) p.push(`${where}: holdings_as_of ${fd.holdings_as_of} is not the group's as_of ${asOf}; a group never mixes dates`);
      if (Object.hasOwn(fd, 'holdings_date_locator') && !text(fd.holdings_date_locator)) p.push(`${where}: holdings_date_locator must say where the issuer's file states its date`);
    } else {
      for (const k of GROUP_FUND_FIELDS) if (Object.hasOwn(fd, k)) p.push(`${where}: ${k} belongs to a group's fund record (meta names no group)`);
      if (fd.listing !== LISTING[f]) p.push(`${where}: listing must be ${LISTING[f]}`);
      if (f === 'RBOT' ? fd.isin_fund !== RBOT_FUND_ISIN : fd.isin_fund !== null && !isIsin(fd.isin_fund)) p.push(`${where}: isin_fund must be ${f === 'RBOT' ? RBOT_FUND_ISIN : 'a valid ISIN or null'}`);
    }
    if (!Number.isInteger(fd.published_decimals) || fd.published_decimals < 0 || fd.published_decimals > 5) p.push(`${where}: published_decimals must be an integer from 0 to 5`);
    for (const k of ['reported_rows', 'reported_equity_rows']) if (!Number.isSafeInteger(fd[k]) || fd[k] < 0) p.push(`${where}: ${k} must be a non-negative integer`);
    if (Object.hasOwn(fd, 'reported_weight_pct')) { try { parsePct(fd.reported_weight_pct); } catch (e) { p.push(`${where}: reported_weight_pct: ${e.message}`); } }
  }
  const missingFunds = F.filter((f) => !funds[f]);
  if (missingFunds.length) p.push(`fund records missing for ${missingFunds.join(', ')}`);

  // Rows: exact weights, instrument types, identifiers.
  const rows = by('row').map((r) => ({ ...r, ...Object.fromEntries(BLANK_AS_NULL.filter((k) => r[k] === '').map((k) => [k, null])) }));
  const good = [];
  const rowKeys = new Set();
  const dupKeys = new Set();
  for (const r of rows) {
    const where = `${r.where} (${r.fund} row ${r.row}, ${r.issuer_name})`;
    const n0 = p.length;
    if (!F.includes(r.fund)) p.push(`${where}: fund must be one of ${F.join(', ')}`);
    if (!Number.isSafeInteger(r.row) || r.row < 1) p.push(`${where}: row must be a positive integer`);
    else if (rowKeys.has(`${r.fund}|${r.row}`)) p.push(`${where}: row number repeated in ${r.fund}`);
    rowKeys.add(`${r.fund}|${r.row}`);
    if (!text(r.issuer_name)) p.push(`${where}: issuer_name required`);
    for (const k of ['issuer_ticker', 'issuer_asset_class', 'cusip', 'exchange_mic', 'currency']) if (!optText(r[k])) p.push(`${where}: ${k} must be text or null`);
    if (!INSTRUMENTS.includes(r.instrument)) p.push(`${where}: instrument must be one of ${INSTRUMENTS.join(', ')}`);
    let u = null;
    // A Form N-PORT source (xml): the filed percentage, rounded once to u (parseFiledPct); otherwise the exact string.
    const filed = funds[r.fund]?.holdings_format === NPORT_FORMAT;
    try { u = filed ? parseFiledPct(r.weight_pct) : parsePct(r.weight_pct); } catch (e) { p.push(`${where}: ${e.message}`); }
    const d = funds[r.fund]?.published_decimals;
    if (!filed && u !== null && Number.isInteger(d) && decimalsOf(r.weight_pct) > d) p.push(`${where}: weight "${r.weight_pct}" has more decimals than the ${d} that ${r.fund} publishes`);
    const equity = isEquity(r);
    if (equity && u !== null && u < 0) p.push(`${where}: an equity weight cannot be negative`);
    if (r.sedol !== null && !isSedol(r.sedol)) p.push(`${where}: invalid SEDOL ${r.sedol}`);
    if (r.figi === null ? r.figi_kind !== null : !isFigi(r.figi) || !FIGI_KINDS.includes(r.figi_kind)) p.push(`${where}: figi must be a FIGI with figi_kind ${FIGI_KINDS.join(' or ')}, or both null`);
    if (r.isin !== null && !isIsin(r.isin)) p.push(`${where}: invalid ISIN ${r.isin} (check digit)`);
    if (r.instrument === 'unresolved' && (r.isin !== null || r.figi !== null)) p.push(`${where}: an unresolved equity line has no ISIN and no FIGI`);
    if (equity && r.isin === null && r.figi !== null && r.figi_kind !== 'share_class') p.push(`${where}: an equity line without an ISIN is identified only by a share-class FIGI; a ${r.figi_kind} FIGI is not enough`);
    if (equity && (r.isin !== null || r.figi !== null) && !IDENTITY_SOURCES.includes(r.identity_source)) p.push(`${where}: identity_source must be one of ${IDENTITY_SOURCES.join(', ')}`);
    if (r.identity_source !== null && !IDENTITY_SOURCES.includes(r.identity_source)) p.push(`${where}: identity_source must be one of ${IDENTITY_SOURCES.join(', ')} or null`);
    if (r.identity_url !== null) { const e = httpsProblem(r.identity_url); if (e) p.push(`${where}: identity_${e}`); }
    if (r.isin !== null) {
      const k = `${r.fund}|${r.isin}|${r.instrument}`;
      if (dupKeys.has(k)) p.push(`${where}: duplicate (fund, ISIN, instrument) ${r.fund} ${r.isin} ${r.instrument}`);
      dupKeys.add(k);
    }
    if (p.length === n0) good.push({ ...r, u, equity, resolved: equity && securityKey(r.isin, r.figi) !== null, key: equity ? securityKey(r.isin, r.figi) : null });
  }

  // One identity per ISIN across the four files: one instrument type, at most one FIGI of each kind (FIGIs of one kind
  // must agree across funds; different kinds are not compared), and each FIGI names one ISIN.
  const byIsin = new Map();
  for (const r of good.filter((g) => g.resolved && g.isin !== null)) (byIsin.get(r.isin) ?? byIsin.set(r.isin, []).get(r.isin)).push(r);
  const figiOf = new Map(); // security key → its public { figi, kind }
  for (const [isin, rs] of byIsin) {
    const types = [...new Set(rs.map((r) => r.instrument))];
    if (types.length > 1) p.push(`ISIN ${isin} is typed ${rs.map((r) => `${r.instrument} in ${r.fund}`).join(' and ')}; one security has one instrument type`);
    const kinds = {};
    for (const kind of FIGI_KINDS) {
      const figis = [...new Set(rs.filter((r) => r.figi_kind === kind).map((r) => r.figi))];
      if (figis.length > 1) p.push(`ISIN ${isin}: ${kind} FIGIs disagree (${rs.filter((r) => r.figi_kind === kind).map((r) => `${r.fund} ${r.figi}`).join(', ')}); the match is refused`);
      kinds[kind] = figis[0] ?? null;
    }
    figiOf.set(isin, kinds.share_class ? { figi: kinds.share_class, kind: 'share_class' } : kinds.composite ? { figi: kinds.composite, kind: 'composite' } : { figi: null, kind: null });
  }
  // Every row that carries a FIGI, by FIGI: a FIGI names at most one ISIN, and a row without an ISIN is the only row of
  // its FIGI (in another fund it would need an ISIN to match; in its own fund it would be a duplicate line).
  const rowsOfFigi = new Map();
  for (const r of good.filter((g) => g.figi)) (rowsOfFigi.get(r.figi) ?? rowsOfFigi.set(r.figi, []).get(r.figi)).push(r);
  const keyOfFigi = new Map(); // FIGI → the key of the identified equity security that carries it
  for (const [figi, rs] of rowsOfFigi) {
    const isins = [...new Set(rs.filter((r) => r.isin !== null).map((r) => r.isin))];
    if (isins.length > 1) p.push(`FIGI ${figi} names two ISINs, ${isins.join(' and ')}`);
    for (const r of rs.filter((x) => x.isin === null && x.equity)) {
      const others = rs.filter((o) => o !== r);
      const where = `${r.where} (${r.fund} row ${r.row}, ${r.issuer_name})`;
      const elsewhere = [...new Set(others.filter((o) => o.fund !== r.fund).map((o) => o.fund))];
      if (elsewhere.length) p.push(`${where}: a row without an ISIN matches a security held by ${elsewhere.join(', ')} (FIGI ${figi}); only an ISIN matches, so the ISIN must be resolved`);
      if (others.some((o) => o.fund === r.fund)) p.push(`${where}: FIGI ${figi} appears on another ${r.fund} row; one security, one line`);
      figiOf.set(r.key, { figi, kind: 'share_class' });
    }
    const keys = [...new Set(rs.filter((r) => r.resolved).map((r) => r.key))];
    if (keys.length === 1) keyOfFigi.set(figi, keys[0]);
  }
  const secRows = new Map(); // key → rows of the identified equity security
  for (const r of good.filter((g) => g.resolved)) (secRows.get(r.key) ?? secRows.set(r.key, []).get(r.key)).push(r);
  const nameOf = new Map([...secRows].map(([k, rs]) => [k, [...rs].sort((a, b) => F.indexOf(a.fund) - F.indexOf(b.fund))[0].issuer_name]));

  // Classifications: one per identified equity security, looked up by ISIN or, with isin null, by FIGI. Profiles: one per
  // ISIN, only for securities a fund holds as identified equity.
  const roleOf = new Map(); // security key → class record
  for (const c of by('class')) {
    const where = `${c.where} (classification ${c.isin ?? c.figi})`;
    const n0 = p.length;
    if (c.isin !== null && !isIsin(c.isin)) p.push(`${where}: invalid ISIN`);
    if (c.figi !== null && !isFigi(c.figi)) p.push(`${where}: invalid FIGI`);
    if (c.isin === null && c.figi === null) p.push(`${where}: a class record names an ISIN or, without one, a FIGI`);
    let key = null;
    if (p.length === n0) {
      if (c.isin !== null) {
        if (!byIsin.has(c.isin)) p.push(`${where}: no fund holds ${c.isin} as identified equity`);
        else key = c.isin;
      } else if (!keyOfFigi.has(c.figi)) p.push(`${where}: no fund holds a security with FIGI ${c.figi} as identified equity`);
      else key = keyOfFigi.get(c.figi);
      if (c.figi !== null && keyOfFigi.has(c.figi) && key !== null && keyOfFigi.get(c.figi) !== key) p.push(`${where}: FIGI ${c.figi} belongs to ${keyOfFigi.get(c.figi)}, not ${key}`);
      else if (c.figi !== null && key !== null && !(secRows.get(key) ?? []).some((r) => r.figi === c.figi)) p.push(`${where}: figi ${c.figi} is not a FIGI recorded for ${key} in the rows`);
    }
    if (key !== null && roleOf.has(key)) p.push(`${where}: a second classification for ${key}`);
    if (!ROLE_IDS.includes(c.category)) p.push(`${where}: category must be one of ${ROLE_IDS.join(', ')}`);
    if (!text(c.label)) p.push(`${where}: label required`);
    for (const k of ['locator', 'rationale']) if (!optText(c[k])) p.push(`${where}: ${k} must be text or null`);
    const e = httpsProblem(c.url);
    if (e) p.push(`${where}: ${e}`);
    if (key !== null && !roleOf.has(key)) roleOf.set(key, c);
  }
  const keyOf = new Map();
  const profileTaken = new Map();
  for (const r of by('profile')) {
    const where = `${r.where} (profile ${r.profile_key})`;
    if (!isIsin(r.isin)) p.push(`${where}: invalid ISIN`);
    else if (!byIsin.has(r.isin)) p.push(`${where}: no fund holds ${r.isin} as identified equity`);
    if (!text(r.profile_key)) { p.push(`${where}: the profile key must be text`); continue; }
    if (profileTaken.has(r.profile_key)) p.push(`${where}: given to ${profileTaken.get(r.profile_key)} and ${r.isin}; one exact security per profile`);
    if (keyOf.has(r.isin)) p.push(`${where}: ${r.isin} already has the profile ${keyOf.get(r.isin)}`);
    profileTaken.set(r.profile_key, r.isin);
    keyOf.set(r.isin, r.profile_key);
  }

  // Counts and totals against what the issuer files show: every row 1..reported_rows, once.
  const per = new Map(F.map((f) => [f, good.filter((r) => r.fund === f)]));
  for (const f of F) {
    const fd = funds[f];
    if (!fd) continue;
    const all = rows.filter((r) => r.fund === f);
    const eq = all.filter((r) => isEquity(r));
    if (Number.isSafeInteger(fd.reported_rows)) {
      if (all.length !== fd.reported_rows) p.push(`fund ${f}: ${all.length} rows, the issuer file reports ${fd.reported_rows}`);
      const nums = new Set(all.map((r) => r.row));
      const gaps = [];
      for (let n = 1; n <= fd.reported_rows && gaps.length < 5; n++) if (!nums.has(n)) gaps.push(n);
      if (gaps.length) p.push(`fund ${f}: rows must run 1..${fd.reported_rows}; missing ${gaps.join(', ')}`);
      const beyond = all.filter((r) => Number.isSafeInteger(r.row) && r.row > fd.reported_rows).map((r) => r.row);
      if (beyond.length) p.push(`fund ${f}: row ${beyond[0]} is beyond reported_rows ${fd.reported_rows}`);
    }
    if (Number.isSafeInteger(fd.reported_equity_rows) && eq.length !== fd.reported_equity_rows) p.push(`fund ${f}: ${eq.length} equity rows, the audit reports ${fd.reported_equity_rows}`);
    if (Object.hasOwn(fd, 'reported_weight_pct') && per.get(f).length === all.length) {
      let total = null;
      try { total = parsePct(fd.reported_weight_pct); } catch { /* reported above */ }
      const s = sumU(per.get(f).map((r) => r.u));
      // A Form N-PORT source: the reported total is checked against the sum of the rounded weights, within the half
      // unit each rounding may move a weight (the filing itself states no total).
      const slack = fd.holdings_format === NPORT_FORMAT ? Math.floor(per.get(f).length / 2) : 0;
      if (total !== null && Math.abs(s - total) > slack) p.push(`fund ${f}: rows sum to ${formatU(s, 5)}, the reported total is ${formatU(total, 5)}${slack ? ` (allowed difference ${slack} u from rounding each filed weight once)` : ''}`);
    }
  }
  if (p.length) throw new AuditRefused(p);

  // ---- derived fields ----
  const hold = new Map(F.map((f) => [f, new Map(per.get(f).filter((r) => r.resolved).map((r) => [r.key, r]))]));
  const fundsOut = {};
  for (const f of F) {
    const fd = funds[f];
    const rs = per.get(f);
    const eq = rs.filter((r) => r.equity);
    const role = (r) => (r.resolved && roleOf.has(r.key) ? roleOf.get(r.key).category : 'unclassified');
    const category = Object.fromEntries(CATEGORY_IDS.map((k) => [k, 0]));
    for (const r of rs) category[r.equity ? role(r) : 'cash_other'] += r.u;
    const top = [...eq].sort((a, b) => b.u - a.u || cmpIsin(a.isin, b.isin) || a.row - b.row).slice(0, 5);
    fundsOut[f] = {
      name: fd.name, issuer: fd.issuer, issuer_url: fd.issuer_url, holdings_url: fd.holdings_url, holdings_retrieved_at: utcTime(fd.holdings_retrieved_at),
      holdings_sha256: fd.holdings_sha256, holdings_format: fd.holdings_format, listing: fd.listing, isin_fund: fd.isin_fund, published_decimals: fd.published_decimals,
      ...(group ? { holdings_as_of: fd.holdings_as_of, holdings_date_locator: fd.holdings_date_locator } : {}),
      stats: {
        rows: rs.length,
        equity_rows: eq.length,
        non_equity_rows: rs.length - eq.length,
        weight_u: sumU(rs.map((r) => r.u)),
        equity_u: sumU(eq.map((r) => r.u)),
        non_equity_u: sumU(rs.filter((r) => !r.equity).map((r) => r.u)),
        unresolved_equity_u: sumU(eq.filter((r) => !r.resolved).map((r) => r.u)),
        classified_rows: eq.filter((r) => role(r) !== 'unclassified').length,
        top_five_u: sumU(top.map((r) => r.u)),
      },
      category_u: category,
      top_five: top.map((r) => ({ name: r.resolved ? nameOf.get(r.key) : r.issuer_name, isin: r.resolved ? r.isin : null, figi: r.resolved ? figiOf.get(r.key).figi : null, figi_kind: r.resolved ? figiOf.get(r.key).kind : null, local_ticker: r.issuer_ticker, weight_u: r.u, category: role(r), profile_key: r.resolved && r.isin ? keyOf.get(r.isin) ?? null : null })),
    };
  }
  const pairs = P.map(([a, b]) => {
    // Only ISIN keys can be shared: a FIGI-only security held by two funds was refused above.
    const shared = [...hold.get(a).keys()].filter((isin) => hold.get(b).has(isin) && isIsin(isin)).map((isin) => {
      const ra = hold.get(a).get(isin);
      const rb = hold.get(b).get(isin);
      return { name: nameOf.get(isin), isin, figi: figiOf.get(isin).figi, figi_kind: figiOf.get(isin).kind, instrument: ra.instrument, tickers: { [a]: ra.issuer_ticker, [b]: rb.issuer_ticker }, weights_u: { [a]: ra.u, [b]: rb.u }, min_u: Math.min(ra.u, rb.u), category: roleOf.has(isin) ? roleOf.get(isin).category : 'unclassified', profile_key: keyOf.get(isin) ?? null };
    }).sort((x, y) => y.min_u - x.min_u || cmpIsin(x.isin, y.isin));
    return { funds: [a, b], overlap_u: sumU(shared.map((s) => s.min_u)), shared_count: shared.length, rounding_bound_u: boundPerPosition(funds[a].published_decimals, funds[b].published_decimals) * shared.length, shared };
  });

  // Reviewer cross-checks: each expected pair must be reproduced exactly.
  const expected = new Set();
  for (const e of by('expect')) {
    const where = `${e.where} (expect ${Array.isArray(e.pair) ? e.pair.join('–') : e.pair})`;
    const q = Array.isArray(e.pair) && e.pair.length === 2 ? pairs.find((x) => x.funds.join('|') === [...e.pair].sort((m, n) => F.indexOf(m) - F.indexOf(n)).join('|')) : null;
    if (!q || e.pair[0] === e.pair[1]) { p.push(`${where}: pair must be two of ${F.join(', ')}`); continue; }
    if (expected.has(q.funds.join('|'))) p.push(`${where}: the pair is expected twice`);
    expected.add(q.funds.join('|'));
    let u = null;
    try { u = parsePct(e.overlap_pct); } catch (err) { p.push(`${where}: overlap_pct: ${err.message}`); }
    if (e.shared_count !== q.shared_count) p.push(`${where}: expected ${e.shared_count} shared securities, the build finds ${q.shared_count}`);
    if (u !== null && u !== q.overlap_u) p.push(`${where}: expected overlap ${e.overlap_pct}%, the build finds ${formatU(q.overlap_u, 5, { unit: '' })}% (${q.overlap_u} u)`);
  }
  if (p.length) throw new AuditRefused(p);

  const profileWeights = Object.fromEntries([...keyOf].sort(([, x], [, y]) => (x < y ? -1 : x > y ? 1 : 0)).map(([isin, key]) => [key, { isin, ...Object.fromEntries(F.map((f) => [f, hold.get(f).get(isin)?.u ?? null])) }]));
  // One source per classified security, under the security's public identity, with the funds that hold it (no weight).
  const sources = [...roleOf].map(([key, c]) => ({ isin: secRows.get(key)[0].isin, figi: figiOf.get(key).figi, label: c.label, category: c.category, url: c.url, locator: c.locator, funds: F.filter((f) => hold.get(f).has(key)) })).sort(cmpSource);
  return {
    schema_version: group ? 3 : 2, title: TITLE, ...(group ? { group_id: groupIdOf(F) } : {}), as_of: asOf, verified_on: verified, unit: 'u', unit_definition: UNIT_DEFINITION, method: { ...(group ? methodOf3(funds) : METHOD2) }, categories: CATEGORIES2.map((c) => ({ ...c })),
    funds: fundsOut, pairs, profile_weights: profileWeights, classification_sources: sources,
  };
}
export const buildFromFiles = (paths) => buildEtf2(parseAuditJsonl(auditFiles(paths).map((f) => ({ name: relative(process.cwd(), f) || f, text: readFileSync(f, 'utf8') }))));

// The index beside a snapshot with this snapshot's entry: unchanged when the same bytes are already listed, appended as
// the newest cut otherwise. A listed date with other bytes, or a date not later than the newest listed cut, is refused:
// published cuts are immutable and the history only grows forward (tools/etf-overlap-history.mjs).
export function nextIndex(indexRaw, snapshotRaw, asOf) {
  const index = indexRaw && indexRaw.trim() ? JSON.parse(indexRaw) : { schema_version: 1, snapshots: [] };
  const entry = { as_of: asOf, file: `${asOf}.json`, sha256: sha256(snapshotRaw) };
  const listed = index.snapshots.find((s) => s.as_of === asOf);
  if (listed && listed.sha256 !== entry.sha256) throw new Error(`${asOf} is already published with SHA-256 ${listed.sha256}; a published cut is never rewritten`);
  if (listed) return `${JSON.stringify(index, null, 2)}\n`;
  const newest = index.snapshots.at(-1);
  if (newest && !(asOf > newest.as_of)) throw new Error(`${asOf} is not later than the newest published cut ${newest.as_of}; the history only grows forward`);
  return `${JSON.stringify({ schema_version: 1, snapshots: [...index.snapshots, entry] }, null, 2)}\n`;
}

// An exact-date group (meta.group): written to <groups dir>/<as_of>/<group_id>.json and recorded in that directory's
// index through tools/etf-overlap-groups.mjs (lock, one fact per fund and date, never rewritten). Exits the process.
function buildGroupCli(x, out, outPath, { check, breakStale, from }) {
  const fail = (msg) => { console.error(msg); process.exit(1); };
  const gdir = relative(rootPath, dirname(dirname(outPath))).split('\\').join('/');
  if (gdir.startsWith('..')) fail(`--out must be inside this checkout (${out})`);
  const file = groupFile(x.as_of, x.group_id);
  if (`${gdir}/${file}` !== relative(rootPath, outPath).split('\\').join('/') || !/(^|\/)groups$/.test(gdir)) fail(`--out must be <groups dir>/${file}, for example ${groupsDirOf(ETF2_DIR)}/${file}`);
  const raw = serializeEtf2(x);
  const fixture = isFixtureDir(gdir.replace(/\/groups$/, ''));
  const problems = groupRepositoryProblems({ x, raw, file: `${gdir}/${file}`, dir: gdir, fixture });
  if (problems.length) fail(`the built group does not validate:\n- ${problems.join('\n- ')}`);
  const indexPath = resolve(rootPath, gdir, 'index.json');
  const indexRaw = existsSync(indexPath) ? readFileSync(indexPath, 'utf8') : '';
  let index;
  try { index = nextGroupsIndex(indexRaw, raw, x); } catch (e) { fail(e.message); }
  const summary = x.pairs.map((q) => `${q.funds.join('–')} ${formatU(q.overlap_u)} (${q.shared_count} shared, bound ${q.rounding_bound_u} u)`).join('; ');
  if (check) {
    const diffs = [];
    if (!existsSync(outPath) || readFileSync(outPath, 'utf8') !== raw) diffs.push(`${out} is not the build of ${from.join(', ')}`);
    if (indexRaw !== index) diffs.push(`${gdir}/index.json does not record this group's SHA-256`);
    if (diffs.length) fail(diffs.join('\n'));
    console.log(`${out} is the build of the audit (group ${x.group_id}, ${x.pairs.length} pairs)`);
    process.exit(0);
  }
  let plan;
  try { plan = appendGroup({ dir: gdir, raw, given: sha256(raw), breakStale }); } catch (e) { fail(e.message); }
  if (plan.action === 'refuse') fail(`the group is refused; nothing was written:\n- ${plan.problems.join('\n- ')}`);
  if (plan.action === 'unchanged') { console.log(`${out} is already published with these bytes; nothing to do`); process.exit(0); }
  console.log(`wrote ${out} and ${gdir}/index.json (SHA-256 ${plan.sha256}): ${summary}`);
  process.exit(0);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const all = (n) => args.flatMap((a, i) => (a === n && args[i + 1] ? [args[i + 1]] : []));
  const from = all('--from');
  const out = all('--out')[0] ?? null;
  const check = args.includes('--check');
  const fail = (msg) => { console.error(msg); process.exit(1); };
  if (!from.length) {
    if (!check) fail('usage: --from <file.jsonl|dir> [--from ...] --out <dir>/<as_of>.json [--check], or --check [--dir <dir>]');
    const dir = all('--dir')[0] ?? ETF2_DIR;
    const problems = etf2DirectoryProblems(dir);
    if (problems.length) fail(`four-fund ETF snapshots in ${dir} are invalid:\n- ${problems.join('\n- ')}`);
    console.log(`four-fund ETF snapshots in ${dir}: ${existsSync(resolve(rootPath, dir, 'index.json')) ? 'every listed snapshot validates' : 'none listed'}`);
  } else {
    if (!out) fail('--out <dir>/<as_of>.json is required with --from');
    let x;
    try { x = buildFromFiles(from); } catch (e) { fail(e.message); }
    const outPath = resolve(out);
    if (x.schema_version === 3) buildGroupCli(x, out, outPath, { check, breakStale: args.includes('--break-stale-lock'), from });
    const dir = relative(rootPath, dirname(outPath)).split('\\').join('/');
    if (dir.startsWith('..')) fail(`--out must be inside this checkout (${out})`);
    if (basename(outPath) !== `${x.as_of}.json`) fail(`--out must be named after as_of: ${x.as_of}.json`);
    const raw = serializeEtf2(x);
    const problems = etf2RepositoryProblems({ x, raw, file: `${dir}/${x.as_of}.json`, dir, fixture: isFixtureDir(dir) });
    if (problems.length) fail(`the built snapshot does not validate:\n- ${problems.join('\n- ')}`);
    const indexPath = resolve(dirname(outPath), 'index.json');
    const indexRaw = existsSync(indexPath) ? readFileSync(indexPath, 'utf8') : '';
    let index;
    try { index = nextIndex(indexRaw, raw, x.as_of); } catch (e) { fail(e.message); }
    if (check) {
      const diffs = [];
      if (!existsSync(outPath) || readFileSync(outPath, 'utf8') !== raw) diffs.push(`${out} is not the build of ${from.join(', ')}`);
      if (indexRaw !== index) diffs.push(`${dir}/index.json does not record this snapshot's SHA-256`);
      if (diffs.length) fail(diffs.join('\n'));
      console.log(`${out} is the build of the audit (${x.pairs.length} pairs)`);
    } else {
      // Through the append-only path: the same checks as a payload from outside, atomic writes, the index last.
      mkdirSync(dirname(outPath), { recursive: true });
      // Under the directory lock: the existing history is checked first, and a concurrent append cannot drop this cut.
      let plan;
      try { plan = appendCut({ dir, raw, given: sha256(raw), breakStale: args.includes('--break-stale-lock') }); } catch (e) { fail(e.message); }
      if (plan.action === 'refuse') fail(`the snapshot is refused; nothing was written:\n- ${plan.problems.join('\n- ')}`);
      if (plan.action === 'unchanged') { console.log(`${out} is already published with these bytes; nothing to do`); process.exit(0); }
      console.log(`wrote ${out} and ${dir}/index.json: ${x.pairs.map((q) => `${q.funds.join('–')} ${formatU(q.overlap_u)} (${q.shared_count} shared, bound ${q.rounding_bound_u} u)`).join('; ')}`);
    }
  }
}
