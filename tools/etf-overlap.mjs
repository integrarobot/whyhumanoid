#!/usr/bin/env node
// ETF Holdings & Overlap (3 Dec 2026): the audited, repository-owned reading of two US-listed ETFs, KOID and BOTZ, from
// their issuers' full portfolios at the 2 December 2026 close (data/investment/etf-overlap.json). Analytical excerpts
// only: per fund its totals, category weights and five largest positions; the shared positions of the pair; and the
// weights of the listed securities that have a company page. Never the complete issuer files.
// Weights are integer basis points of net assets as reported (100 bp = 1%), never rescaled. A position is shared only
// when both funds hold the same share class: an exact share-class FIGI resolved by OpenFIGI from the ISIN (KOID) or the
// SEDOL (BOTZ). Names and tickers never match. Weighted overlap = the sum over shared positions of min(weight A, weight
// B). Cash, FX, receivables/payables and futures are outside matching. Rendered on /investment/#etf-comparator and on
// the matching company profiles (#etf-holdings) by tools/etf-overlap-view.mjs.
//   node tools/etf-overlap.mjs --check
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = new URL('../', import.meta.url);
export const ETF_FILE = 'data/investment/etf-overlap.json';
export const readEtf = (file = new URL(ETF_FILE, root)) => JSON.parse(readFileSync(file, 'utf8'));
export const serializeEtf = (x) => `${JSON.stringify(x, null, 2)}\n`;

export const FUNDS = ['KOID', 'BOTZ'];
export const CATEGORY_IDS = ['humanoids', 'components', 'compute', 'adjacent_automation', 'other', 'unclassified', 'cash_other'];
export const CATEGORY_LABELS = ['Humanoids', 'Components', 'Compute & electronics', 'Adjacent automation', 'Other', 'Unclassified', 'Cash & other lines'];
// The categories a classified security can take (Unclassified and Cash & other lines are remainders, never a role).
export const ROLE_IDS = CATEGORY_IDS.slice(0, 5);
export const IDENTIFIER_TYPE = { KOID: 'ISIN', BOTZ: 'SEDOL' };
export const AS_OF = '2026-12-02';
export const VERIFIED_ON = '2026-12-03';
export const TOP = ['schema_version', 'title', 'as_of', 'verified_on', 'method', 'categories', 'funds', 'pairs', 'profile_weights', 'classification_sources'];
export const METHOD = ['unit', 'basis', 'matching', 'method_url', 'excluded', 'classification'];
export const CATEGORY = ['id', 'label', 'definition'];
export const FUND = ['name', 'issuer_url', 'holdings_url', 'holdings_sha256', 'share_class', 'stats', 'category_bp', 'top_five'];
export const STATS = ['rows', 'equity_rows', 'weight_bp', 'equity_bp', 'shared_bp', 'unshared_equity_bp', 'excluded_bp', 'derivative_bp', 'unresolved_equity_bp', 'top_five_bp', 'classified_rows'];
export const TOP_FIVE = ['name', 'local_ticker', 'identifier', 'identifier_type', 'weight_bp', 'profile_key'];
export const PAIR = ['funds', 'overlap_bp', 'shared'];
export const SHARED = ['name', 'tickers', 'isin', 'sedol', 'figi', 'weights_bp', 'min_bp', 'category', 'profile_key'];
export const SOURCE = ['label', 'category', 'url'];

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const text = (v) => typeof v === 'string' && v.length > 0 && v.trim() === v && !/[<>\u0000-\u001f\u007f]/.test(v);
export const isBp = (v) => Number.isSafeInteger(v) && v >= 0;
export const sum = (xs) => xs.reduce((a, b) => a + b, 0);
function fieldProblems(obj, fields, where) {
  if (!isObj(obj)) return [`${where}: must be an object`];
  const p = [];
  for (const k of Object.keys(obj)) if (!fields.includes(k)) p.push(`${where}: unknown field ${k}`);
  for (const k of fields) if (!Object.hasOwn(obj, k)) p.push(`${where}: missing field ${k}`);
  return p;
}
export function httpsProblem(url) {
  if (typeof url !== 'string' || !url || url !== url.trim()) return 'url must be a non-empty string';
  let u;
  try { u = new URL(url); } catch { return 'url is not a valid URL'; }
  if (u.protocol !== 'https:') return 'url must be https';
  if (u.username || u.password) return 'url must not carry credentials';
  return null;
}
// ISO 6166: two letters, nine alphanumerics and a Luhn check digit over the letters expanded to numbers.
export function isIsin(v) {
  if (typeof v !== 'string' || !/^[A-Z]{2}[A-Z0-9]{9}\d$/.test(v)) return false;
  const digits = [...v.slice(0, 11)].map((c) => (/\d/.test(c) ? c : String(c.charCodeAt(0) - 55))).join('');
  let s = 0;
  [...digits].reverse().forEach((d, i) => { let n = Number(d); if (i % 2 === 0) { n *= 2; if (n > 9) n -= 9; } s += n; });
  return (10 - (s % 10)) % 10 === Number(v[11]);
}
// SEDOL: six characters (no vowels) weighted 1,3,1,7,3,9 and a check digit.
export function isSedol(v) {
  if (typeof v !== 'string' || !/^[0-9BCDFGHJKLMNPQRSTVWXYZ]{6}\d$/.test(v)) return false;
  const w = [1, 3, 1, 7, 3, 9];
  const s = sum([...v.slice(0, 6)].map((c, i) => (/\d/.test(c) ? Number(c) : c.charCodeAt(0) - 55) * w[i]));
  return (10 - (s % 10)) % 10 === Number(v[6]);
}
// A share-class FIGI as OpenFIGI issues them: BBG and nine characters, no vowels in the body.
export const isFigi = (v) => typeof v === 'string' && /^BBG[0-9BCDFGHJKLMNPQRSTVWXYZ]{9}$/.test(v);

// The overlap formula, on holdings as {id, kind, weight_bp}: `id` is the exact share-class identifier (the FIGI), `kind`
// "equity" or anything else (cash, fx, receivable, future...). Only equity with an id is matched, by id alone; a
// position missing from one fund contributes nothing; weights are used as reported (never renormalised to 100%).
export function weightedOverlap(a, b) {
  const index = (rows, side) => {
    const m = new Map();
    for (const r of rows) {
      if (!isBp(r.weight_bp)) throw new Error(`${side}: weight ${r.weight_bp} is not an integer number of basis points`);
      if (r.kind !== 'equity' || !r.id) continue;
      if (m.has(r.id)) throw new Error(`${side}: ${r.id} appears twice`);
      m.set(r.id, r.weight_bp);
    }
    return m;
  };
  const A = index(a, 'A');
  const B = index(b, 'B');
  const shared = [...A.keys()].filter((id) => B.has(id)).map((id) => ({ id, a: A.get(id), b: B.get(id), min: Math.min(A.get(id), B.get(id)) }));
  return { overlap_bp: sum(shared.map((s) => s.min)), shared, a_shared_bp: sum(shared.map((s) => s.a)), b_shared_bp: sum(shared.map((s) => s.b)) };
}

// Integer basis points as a percentage with two decimals, without floating arithmetic: 243 → "2.43%".
export function formatBp(bp) {
  if (!isBp(bp)) throw new Error(`formatBp: ${bp} is not a non-negative integer`);
  return `${Math.floor(bp / 100)}.${String(bp % 100).padStart(2, '0')}%`;
}

// deskKeys: the company-security identities of data/investment/desk.json; isinOf(key): the ISIN the Investment snapshot
// records for that security (or null), so an identifier here cannot point at another share class of the same company.
export function etfProblems(x, { deskKeys = null, isinOf = () => null } = {}) {
  const p = [];
  if (!isObj(x)) return ['not an object'];
  p.push(...fieldProblems(x, TOP, 'top level'));
  if (x.schema_version !== 1) p.push('schema_version must be 1');
  if (x.title !== 'ETF Holdings & Overlap') p.push('title must be ETF Holdings & Overlap');
  if (x.as_of !== AS_OF) p.push(`as_of must be ${AS_OF}`);
  if (x.verified_on !== VERIFIED_ON) p.push(`verified_on must be ${VERIFIED_ON}`);
  const known = (key, where) => { if (deskKeys && !deskKeys.has(key)) p.push(`${where}: ${key} is not a security of data/investment/desk.json`); };

  const m = x.method;
  p.push(...fieldProblems(m, METHOD, 'method'));
  if (isObj(m)) {
    if (m.unit !== 'bp') p.push('method.unit must be bp');
    if (m.basis !== 'percent of net assets as reported by the issuer') p.push('method.basis must be percent of net assets as reported by the issuer');
    if (m.method_url !== 'https://www.openfigi.com/api/documentation') p.push('method.method_url must be the OpenFIGI API documentation');
    for (const k of ['matching', 'excluded', 'classification']) if (!text(m[k])) p.push(`method.${k} is required text`);
    if (text(m.matching) && !/FIGI/.test(m.matching)) p.push('method.matching must name the FIGI');
  }

  const cats = Array.isArray(x.categories) ? x.categories : [];
  if (!Array.isArray(x.categories)) p.push('categories must be a list');
  cats.forEach((c, i) => {
    p.push(...fieldProblems(c, CATEGORY, `category ${i + 1}`));
    if (!text(c?.definition)) p.push(`category ${c?.id}: definition required`);
  });
  if (JSON.stringify(cats.map((c) => c?.id)) !== JSON.stringify(CATEGORY_IDS)) p.push(`categories must be ${CATEGORY_IDS.join(', ')}, in that order`);
  if (JSON.stringify(cats.map((c) => c?.label)) !== JSON.stringify(CATEGORY_LABELS)) p.push(`category labels must be ${CATEGORY_LABELS.join(', ')}`);

  const funds = isObj(x.funds) ? x.funds : {};
  if (JSON.stringify(Object.keys(funds)) !== JSON.stringify(FUNDS)) p.push(`funds must be exactly ${FUNDS.join(', ')}`);
  const pair = Array.isArray(x.pairs) && x.pairs.length === 1 ? x.pairs[0] : null;
  if (!pair) p.push('pairs must hold exactly one pair');
  const shared = Array.isArray(pair?.shared) ? pair.shared : [];
  for (const f of FUNDS) {
    const fd = funds[f];
    if (!fd) continue;
    p.push(...fieldProblems(fd, FUND, f));
    if (!text(fd.name)) p.push(`${f}: name required`);
    for (const k of ['issuer_url', 'holdings_url']) { const e = httpsProblem(fd[k]); if (e) p.push(`${f}.${k}: ${e}`); }
    if (!/^[a-f0-9]{64}$/.test(fd.holdings_sha256 ?? '')) p.push(`${f}: holdings_sha256 must be a SHA-256 in lower-case hex`);
    if (fd.share_class !== 'US-listed') p.push(`${f}: share_class must be US-listed`);
    const s = fd.stats;
    p.push(...fieldProblems(s, STATS, `${f}.stats`));
    if (!isObj(s)) continue;
    for (const k of STATS) if (!isBp(s[k])) p.push(`${f}.stats.${k} must be a non-negative integer`);
    if (s.equity_rows > s.rows) p.push(`${f}: more equity rows than rows`);
    if (s.classified_rows > s.equity_rows) p.push(`${f}: more classified rows than equity rows`);
    // Coverage: Unclassified is the weight of the equity rows without a role. When every equity row is classified it must be
    // 0 bp. The converse does not hold: an unreviewed position the issuer rounds to 0.00% leaves 0 bp unclassified, so a
    // partial release may show 0 bp or more. Unclassified stays a valid category for releases with positions not yet reviewed.
    if (isObj(fd.category_bp) && isBp(fd.category_bp.unclassified) && s.classified_rows === s.equity_rows && fd.category_bp.unclassified !== 0) p.push(`${f}: Unclassified must be 0 bp when all ${s.equity_rows} equity rows are classified (${fd.category_bp.unclassified} bp unclassified)`);
    if (isObj(fd.category_bp) && sum(ROLE_IDS.map((k) => fd.category_bp[k] ?? 0)) + (fd.category_bp.unclassified ?? 0) !== s.equity_bp) p.push(`${f}: the five roles and Unclassified must sum to equity_bp ${s.equity_bp}`);
    const shBp = sum(shared.map((r) => r?.weights_bp?.[f] ?? 0));
    if (s.shared_bp !== shBp) p.push(`${f}: shared_bp ${s.shared_bp} differs from the sum of its shared weights (${shBp})`);
    if (s.unshared_equity_bp !== s.equity_bp - s.shared_bp) p.push(`${f}: unshared_equity_bp must be equity_bp − shared_bp (${s.equity_bp - s.shared_bp})`);
    if (s.excluded_bp !== s.weight_bp - s.equity_bp) p.push(`${f}: excluded_bp must be weight_bp − equity_bp (${s.weight_bp - s.equity_bp})`);
    if (s.derivative_bp > s.excluded_bp) p.push(`${f}: derivative_bp is part of excluded_bp`);
    if (s.unresolved_equity_bp !== 0) p.push(`${f}: unresolved_equity_bp must be 0 (every equity row resolved to a share-class FIGI)`);
    const cb = fd.category_bp;
    p.push(...fieldProblems(cb, CATEGORY_IDS, `${f}.category_bp`));
    if (isObj(cb)) {
      for (const k of CATEGORY_IDS) if (!isBp(cb[k])) p.push(`${f}.category_bp.${k} must be a non-negative integer`);
      if (JSON.stringify(Object.keys(cb)) !== JSON.stringify(CATEGORY_IDS)) p.push(`${f}.category_bp: categories in the order ${CATEGORY_IDS.join(', ')}`);
      if (sum(CATEGORY_IDS.map((k) => cb[k] ?? 0)) !== s.weight_bp) p.push(`${f}: category weights sum to ${sum(CATEGORY_IDS.map((k) => cb[k] ?? 0))}, not weight_bp ${s.weight_bp}`);
      if (cb.cash_other !== s.excluded_bp) p.push(`${f}: category_bp.cash_other must equal excluded_bp`);
    }
    const t5 = Array.isArray(fd.top_five) ? fd.top_five : [];
    if (t5.length !== 5) p.push(`${f}: top_five must hold five positions`);
    t5.forEach((r, i) => {
      const where = `${f} top ${i + 1}`;
      p.push(...fieldProblems(r, TOP_FIVE, where));
      if (!text(r?.name) || !text(r?.local_ticker)) p.push(`${where}: name and local_ticker required`);
      if (r?.identifier_type !== IDENTIFIER_TYPE[f]) p.push(`${where}: identifier_type must be ${IDENTIFIER_TYPE[f]}`);
      if (!(IDENTIFIER_TYPE[f] === 'ISIN' ? isIsin : isSedol)(r?.identifier)) p.push(`${where}: invalid ${IDENTIFIER_TYPE[f]} ${r?.identifier}`);
      if (!isBp(r?.weight_bp)) p.push(`${where}: weight_bp must be a non-negative integer`);
      if (i && isBp(r?.weight_bp) && r.weight_bp > t5[i - 1].weight_bp) p.push(`${where}: top_five must be in descending order of weight`);
      if (r?.profile_key !== null) {
        known(r?.profile_key, where);
        const w = x.profile_weights?.[r?.profile_key]?.[f];
        if (w !== r?.weight_bp) p.push(`${where}: weight ${r?.weight_bp} differs from profile_weights ${r?.profile_key} (${w})`);
        if (r?.identifier_type === 'ISIN' && isinOf(r.profile_key) && isinOf(r.profile_key) !== r.identifier) p.push(`${where}: ISIN ${r.identifier} is not the ISIN recorded for ${r.profile_key}`);
      }
    });
    if (s.top_five_bp !== sum(t5.map((r) => r?.weight_bp ?? 0))) p.push(`${f}: top_five_bp ${s.top_five_bp} differs from the sum of the five (${sum(t5.map((r) => r?.weight_bp ?? 0))})`);
    if (t5.some((r) => isBp(r?.weight_bp) && r.weight_bp > s.equity_bp)) p.push(`${f}: a top-five weight exceeds equity`);
  }

  if (pair) {
    p.push(...fieldProblems(pair, PAIR, 'pair'));
    if (JSON.stringify(pair.funds) !== JSON.stringify(FUNDS)) p.push(`pair.funds must be ${FUNDS.join(', ')}`);
    const seen = { figi: new Set(), isin: new Set(), sedol: new Set() };
    shared.forEach((r, i) => {
      const where = `shared ${i + 1} (${r?.name})`;
      p.push(...fieldProblems(r, SHARED, where));
      if (!isObj(r)) return;
      if (!text(r.name)) p.push(`${where}: name required`);
      p.push(...fieldProblems(r.tickers, FUNDS, `${where}.tickers`));
      p.push(...fieldProblems(r.weights_bp, FUNDS, `${where}.weights_bp`));
      for (const f of FUNDS) {
        if (!text(r.tickers?.[f])) p.push(`${where}: ${f} local ticker required`);
        if (!isBp(r.weights_bp?.[f]) || r.weights_bp[f] === 0) p.push(`${where}: ${f} weight must be a positive integer`);
      }
      if (!isIsin(r.isin)) p.push(`${where}: invalid ISIN ${r.isin}`);
      if (!isSedol(r.sedol)) p.push(`${where}: invalid SEDOL ${r.sedol}`);
      if (!isFigi(r.figi)) p.push(`${where}: invalid FIGI ${r.figi}`);
      for (const k of ['figi', 'isin', 'sedol']) { if (seen[k].has(r[k])) p.push(`${where}: ${k} ${r[k]} is not unique`); seen[k].add(r[k]); }
      if (!isBp(r.min_bp) || r.min_bp !== Math.min(r.weights_bp?.KOID, r.weights_bp?.BOTZ)) p.push(`${where}: min_bp ${r.min_bp} must be the smaller of its two weights`);
      if (!ROLE_IDS.includes(r.category)) p.push(`${where}: category ${r.category} must be one of ${ROLE_IDS.join(', ')}`);
      if (typeof r.profile_key !== 'string') p.push(`${where}: profile_key required`);
      else {
        known(r.profile_key, where);
        const w = x.profile_weights?.[r.profile_key];
        if (!w || w.KOID !== r.weights_bp?.KOID || w.BOTZ !== r.weights_bp?.BOTZ) p.push(`${where}: weights differ from profile_weights ${r.profile_key}`);
        if (isinOf(r.profile_key) && isinOf(r.profile_key) !== r.isin) p.push(`${where}: ISIN ${r.isin} is not the ISIN recorded for ${r.profile_key}`);
      }
      if (i && isBp(r.min_bp) && r.min_bp > shared[i - 1].min_bp) p.push(`${where}: shared positions must be in descending order of the minimum`);
      // The category is the reviewed role of this security, the same as its classification source.
      const src = (x.classification_sources ?? []).find((c) => c?.label === r.tickers?.KOID);
      if (!src || src.category !== r.category) p.push(`${where}: category differs from its classification source`);
    });
    if (new Set(shared.map((r) => r?.profile_key)).size !== shared.length) p.push('shared positions: each profile_key once');
    // Recompute the overlap from the identifiers alone: the FIGI is the only key.
    let o = null;
    try {
      o = weightedOverlap(shared.map((r) => ({ id: r.figi, kind: 'equity', weight_bp: r.weights_bp?.KOID })), shared.map((r) => ({ id: r.figi, kind: 'equity', weight_bp: r.weights_bp?.BOTZ })));
    } catch (e) { p.push(`overlap: ${e.message}`); }
    if (o && o.shared.length !== shared.length) p.push('overlap: every shared position must match by FIGI');
    if (o && pair.overlap_bp !== o.overlap_bp) p.push(`overlap_bp ${pair.overlap_bp} differs from Σ min over shared positions (${o.overlap_bp})`);
    if (o && pair.overlap_bp !== sum(shared.map((r) => r.min_bp))) p.push('overlap_bp differs from the sum of min_bp');
    for (const f of FUNDS) if (isObj(funds[f]?.stats) && pair.overlap_bp > funds[f].stats.shared_bp) p.push(`overlap_bp exceeds ${f}'s shared weight`);
  }

  const pw = x.profile_weights;
  if (!isObj(pw)) p.push('profile_weights must be an object');
  else {
    const keys = Object.keys(pw);
    if (JSON.stringify(keys) !== JSON.stringify([...keys].sort())) p.push('profile_weights: keys in sorted order');
    const sharedKeys = new Set(shared.map((r) => r?.profile_key));
    for (const [key, w] of Object.entries(pw)) {
      known(key, `profile_weights ${key}`);
      p.push(...fieldProblems(w, FUNDS, `profile_weights ${key}`));
      if (!isObj(w)) continue;
      for (const f of FUNDS) if (w[f] !== null && (!isBp(w[f]) || w[f] === 0)) p.push(`profile_weights ${key}.${f} must be a positive integer or null`);
      if (w.KOID === null && w.BOTZ === null) p.push(`profile_weights ${key}: a security held by neither fund does not belong here`);
      // A security held by both funds is exactly a shared position, and a shared position is held by both.
      if ((w.KOID !== null && w.BOTZ !== null) !== sharedKeys.has(key)) p.push(`profile_weights ${key}: held by both funds if and only if it is a shared position`);
    }
  }

  const srcs = Array.isArray(x.classification_sources) ? x.classification_sources : [];
  if (!Array.isArray(x.classification_sources)) p.push('classification_sources must be a list');
  const labels = new Set();
  srcs.forEach((c, i) => {
    const where = `classification source ${i + 1} (${c?.label})`;
    p.push(...fieldProblems(c, SOURCE, where));
    if (!text(c?.label)) p.push(`${where}: label required`);
    if (labels.has(c?.label)) p.push(`${where}: label repeated`);
    labels.add(c?.label);
    if (!ROLE_IDS.includes(c?.category)) p.push(`${where}: category must be one of ${ROLE_IDS.join(', ')}`);
    const e = httpsProblem(c?.url);
    if (e) p.push(`${where}: ${e}`);
  });
  // Sources are appended release by release (earlier entries keep their place); the page groups them by category.
  return p;
}

// The checks the published file must pass, against the Investment snapshot of this checkout.
export function repositoryProblems(x = readEtf(), raw = readFileSync(new URL(ETF_FILE, root), 'utf8')) {
  const desk = JSON.parse(readFileSync(new URL('data/investment/desk.json', root), 'utf8'));
  const stocks = JSON.parse(readFileSync(new URL('data/preview/stocks.json', root), 'utf8'));
  const isin = new Map(stocks.rows.map((r) => [r.gf_symbol, r.isin || null]));
  const p = etfProblems(x, { deskKeys: new Set(desk.securities.map((s) => s.key)), isinOf: (k) => isin.get(k) ?? null });
  if (serializeEtf(x) !== raw) p.push('not in canonical form (JSON, two-space indent, final newline)');
  return p;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const x = readEtf();
  const problems = repositoryProblems(x);
  if (problems.length) { console.error(`ETF Holdings & Overlap is invalid:\n- ${problems.join('\n- ')}`); process.exit(1); }
  const pair = x.pairs[0];
  console.log(`etf overlap ok: ${FUNDS.join(' and ')} as of ${x.as_of}; ${pair.shared.length} shared securities, weighted overlap ${pair.overlap_bp} bp (${formatBp(pair.overlap_bp)}); shared ${FUNDS.map((f) => `${f} ${x.funds[f].stats.shared_bp} bp`).join(', ')}; ${Object.keys(x.profile_weights).length} profile weights; ${x.classification_sources.length} classification sources`);
  // The four-fund snapshots (schema 2) beside this archive are checked too, once this module has finished loading (the
  // schema-2 module imports from this one).
  import('./etf-overlap-schema2.mjs').then(({ ETF2_DIR, etf2DirectoryProblems, readActiveEtf2 }) => {
    const four = etf2DirectoryProblems(ETF2_DIR);
    if (four.length) { console.error(`ETF Holdings & Overlap (four funds) is invalid:\n- ${four.join('\n- ')}`); process.exit(1); }
    const active = readActiveEtf2(ETF2_DIR);
    console.log(active ? `etf overlap (four funds) ok: ${active.file} is current; the two-fund snapshot above is its dated archive` : `etf overlap (four funds): no snapshot listed in ${ETF2_DIR}/index.json; the comparator shows the two-fund snapshot above`);
  });
}
