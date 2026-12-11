#!/usr/bin/env node
// ETF Holdings & Overlap, four funds (schema 2, plan of 3 Dec 2026): KOID, BOTZ, ROBO and RBOT from their issuers' full
// portfolios at one common close. The public snapshot (data/investment/etf-overlap/<as_of>.json, listed in
// data/investment/etf-overlap/index.json) holds derived fields only: per fund its totals, category weights and five
// largest positions; for each of the six pairs its weighted overlap and the exact securities it shares; the weights of
// the securities that have a company profile; and one classification source per classified security, keyed by its ISIN
// (or by its share-class FIGI where the issuer file gives no ISIN), with the funds that hold it and no weight.
// Never the complete issuer files: the private audit handoff stays outside Git and only tools/etf-overlap-build.mjs
// turns it into this snapshot.
//
// Weights are integers in the unit u = 0.00001 percentage point of net assets (3.89001% = 389001 u; 2.43% = 243000 u),
// converted exactly from the issuer's decimal strings, never rescaled. A security is shared only when both funds hold
// the same listed share class: the same ISIN and instrument type, cross-checked with the share-class FIGI where it is
// resolved. Names, tickers and issuers never match; an ADR never matches the local share. Cash, currency, futures,
// swaps, warrants, money market, collateral and margins, receivables and payables are never matched and keep their
// signs. An equity line with no ISIN but a share-class FIGI is identified (and classified) by that FIGI and never
// matched: it must be held by one fund only. An equity line with neither is unresolved.
// Weighted overlap of a pair = Σ over shared securities of min(w_a, w_b). Where a fund publishes two decimals, each
// position carries the issuer's rounding of up to ±0.005 percentage point: rounding_bound_u states that bound.
//
// The two-fund snapshot of schema 1 (data/investment/etf-overlap.json, KOID and BOTZ at the 2 December 2026 close) is a
// separate dated archive (tools/etf-overlap.mjs) and is never mixed into this cross.
//   node tools/etf-overlap-schema2.mjs --check [--dir <directory with index.json>]
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { CATEGORY_IDS, CATEGORY_LABELS, ROLE_IDS, httpsProblem, isFigi, isIsin } from './etf-overlap.mjs';

const root = new URL('../', import.meta.url);
export const ETF2_DIR = 'data/investment/etf-overlap';
// ETF_OVERLAP_DIR points the build and the browser check at a fixture directory (tools/fixtures/etf-overlap/...). Never
// used to write the site: tools/build-pages.mjs refuses to write pages while it is set.
export const etf2Dir = () => process.env.ETF_OVERLAP_DIR || ETF2_DIR;
export const isFixtureDir = (dir = etf2Dir()) => dir.replace(/\/+$/, '') !== ETF2_DIR;
export const serializeEtf2 = (x) => `${JSON.stringify(x, null, 2)}\n`;
export const sha256 = (text) => createHash('sha256').update(text).digest('hex');

export const FUNDS4 = ['KOID', 'BOTZ', 'ROBO', 'RBOT'];
// Every pair of a fund list, always in this order and with the funds in list order (for FUNDS4, the six pairs).
export const pairsOf = (fs) => fs.flatMap((a, i) => fs.slice(i + 1).map((b) => [a, b]));
export const PAIRS4 = pairsOf(FUNDS4);
export const pairId = ([a, b]) => `${a.toLowerCase()}-${b.toLowerCase()}`;
export const LISTING = { KOID: 'US-listed', BOTZ: 'US-listed', ROBO: 'US-listed', RBOT: 'London Stock Exchange, USD accumulating share class' };
// The fund identity of the London USD line of iShares Automation & Robotics UCITS ETF (never the US-listed funds).
export const RBOT_FUND_ISIN = 'IE00BYZK4552';
export const EQUITY_TYPES = ['common', 'preferred', 'adr', 'gdr', 'other_equity'];
// A warrant is never equity here: a zero-weight, non-transferable warrant is its own instrument line, never matched.
export const NON_EQUITY_TYPES = ['cash', 'fx', 'future', 'swap', 'warrant', 'money_market', 'collateral_margin', 'receivable_payable', 'other_non_equity'];
export const FIGI_KINDS = ['share_class', 'composite'];
export const HOLDINGS_FORMATS = ['csv', 'html', 'json'];
// An exact-date group (schema 3) also takes an official Form N-PORT filing (xml); the weekly cross (schema 2) does not.
export const HOLDINGS_FORMATS3 = [...HOLDINGS_FORMATS, 'xml'];
// The precision of a fund whose source is a Form N-PORT filing: its finer filed weights are rounded once to u.
export const NPORT_FORMAT = 'xml';
export const NPORT_DECIMALS = 5;
export const UNIT_DEFINITION = '0.00001 percentage point of net assets';
export const TITLE = 'ETF Holdings & Overlap';
// The categories of schema 1 (same ids and labels); the last two definitions name the wider set of non-equity lines.
export const CATEGORIES2 = [
  ['humanoids', 'Companies with a documented humanoid or semi-humanoid robot platform, including diversified companies for which humanoids are one business among others.'],
  ['components', 'Sensors, vision, motion and actuation: parts and subsystems that robots are built from.'],
  ['compute', 'Chips and electronics, from processors to power and signal electronics.'],
  ['adjacent_automation', 'Other robots and automation, such as industrial and surgical robots, warehouse and factory automation, and autonomous vehicles and machines.'],
  ['other', 'Reviewed and placed outside the four roles above.'],
  ['unclassified', 'The remainder of equity: positions without a reviewed role in this snapshot, including any equity line whose exact security could not be identified. Not a finding that they are unrelated.'],
  ['cash_other', 'Cash, currency (FX), futures, swaps, money market funds, collateral and margins, receivables and payables. This total sums the reported lines with their signs, so it can be negative.'],
].map(([id, definition], i) => ({ id, label: CATEGORY_LABELS[i], definition }));
export const METHOD2 = {
  basis: 'Percent of net assets as reported by each issuer for the same close, never rescaled: equity weights are not renormalised to 100%.',
  matching: 'A security is shared only when two funds hold the same listed share class: the same ISIN and instrument type, cross-checked with the FIGI where both funds give one of the same kind. Names, tickers and issuers never match, so an ADR never matches the local share and two share classes of one company stay apart. Weighted overlap is the sum, over shared securities, of the smaller of the two weights.',
  excluded: 'Cash, currency (FX), futures, swaps, warrants, money market funds, collateral and margins, receivables and payables are never matched; they are shown as Cash & other lines with their reported signs. An equity line for which no ISIN was found is identified by its share-class FIGI and never matched, so it is held by one fund only; an equity line with neither identifier is shown as unresolved.',
  classification: 'Each classified security has one business role, with one primary source per security keyed by its ISIN, or by its share-class FIGI where no ISIN was found. The source list names the funds that hold each security, without weights. The role is a verified business activity weighted at the full position, not a revenue split or a certification of commercial scale.',
  precision: 'Weights keep the precision each issuer publishes (two decimals, or five for RBOT) and are converted exactly to units of 0.00001 percentage point before any calculation. Results are rounded to two decimals only for display. Where a fund publishes two decimals, each of its weights may be off by up to 0.005 percentage point from issuer rounding, so a pair overlap carries a stated bound of 0.005 percentage point per shared security.',
};
export const TOP2 = ['schema_version', 'title', 'as_of', 'verified_on', 'unit', 'unit_definition', 'method', 'categories', 'funds', 'pairs', 'profile_weights', 'classification_sources'];
export const METHOD_FIELDS = Object.keys(METHOD2);
export const FUND2 = ['name', 'issuer', 'issuer_url', 'holdings_url', 'holdings_retrieved_at', 'holdings_sha256', 'holdings_format', 'listing', 'isin_fund', 'published_decimals', 'stats', 'category_u', 'top_five'];
export const STATS2 = ['rows', 'equity_rows', 'non_equity_rows', 'weight_u', 'equity_u', 'non_equity_u', 'unresolved_equity_u', 'classified_rows', 'top_five_u'];
export const TOP_FIVE2 = ['name', 'isin', 'figi', 'figi_kind', 'local_ticker', 'weight_u', 'category', 'profile_key'];
export const PAIR2 = ['funds', 'overlap_u', 'shared_count', 'rounding_bound_u', 'shared'];
export const SHARED2 = ['name', 'isin', 'figi', 'figi_kind', 'instrument', 'tickers', 'weights_u', 'min_u', 'category', 'profile_key'];
export const SOURCE2 = ['isin', 'figi', 'label', 'category', 'url', 'locator', 'funds'];
// The key of a security in the snapshot: its ISIN, or its share-class FIGI where no ISIN was found (never matched).
export const securityKey = (isin, figi) => isin ?? (figi ? `FIGI ${figi}` : null);
// Sources sorted by ISIN, then the FIGI-only securities by FIGI.
export const cmpSource = (a, b) => (a.isin === b.isin ? (a.figi === b.figi ? 0 : (a.figi ?? '') < (b.figi ?? '') ? -1 : 1) : a.isin === null ? 1 : b.isin === null ? -1 : a.isin < b.isin ? -1 : 1);
export const PROFILE2 = ['isin', ...FUNDS4];
// ---------- exact-date comparison groups (schema 3, Javier and Codex, 3 Dec 2026) ----------
// A group compares 2 funds or more of this reviewed register, up to all of it, all at one close, in register order. The register pins each
// fund's public identity (name, issuer, listing and fund ISIN); a group snapshot must carry it exactly. The four funds of
// the weekly cross keep the identity they published on 1 Dec 2026.
export const FUND_REGISTRY = {
  KOID: { name: 'KraneShares Global Humanoid Robotics and Physical AI Index ETF', issuer: 'KraneShares', listing: 'US-listed', isin_fund: 'US5007677512' },
  BOTZ: { name: 'Global X Robotics & Artificial Intelligence ETF', issuer: 'Global X', listing: 'US-listed', isin_fund: 'US37954Y7159' },
  ROBO: { name: 'ROBO Global Robotics & Automation Index ETF', issuer: 'Exchange Traded Concepts', listing: 'US-listed', isin_fund: 'US3015057074' },
  RBOT: { name: 'iShares Automation & Robotics UCITS ETF', issuer: 'BlackRock', listing: LISTING.RBOT, isin_fund: RBOT_FUND_ISIN },
  BOTT: { name: 'Themes Humanoid Robotics ETF', issuer: 'Themes ETFs', listing: 'Nasdaq (US)', isin_fund: 'US8829278337' },
  ARKQ: { name: 'ARK Autonomous Technology & Robotics ETF', issuer: 'ARK Invest', listing: 'Cboe BZX (US)', isin_fund: 'US00214Q2030' },
  ROBT: { name: 'First Trust Nasdaq Artificial Intelligence and Robotics ETF', issuer: 'First Trust', listing: 'Nasdaq (US)', isin_fund: 'US33738R7200' },
  // Added 3 Dec 2026 from the sources Codex reviewed: roundhillinvestments.com/etf/humn/; cboe.com listed products
  // (WDRN) and wisdomtree.com/us/products/megatrends/wdrn; nasdaqtrader.com IBOT information circular (2023).
  HUMN: { name: 'Roundhill Humanoid Robotics ETF', issuer: 'Roundhill Investments', listing: 'Cboe BZX (US)', isin_fund: 'US77926X6500' },
  WDRN: { name: 'WisdomTree Physical AI, Humanoids, and Drones Fund', issuer: 'WisdomTree', listing: 'Cboe BZX (US)', isin_fund: 'US97717Y1881' },
  IBOT: { name: 'VanEck Robotics ETF', issuer: 'VanEck', listing: 'Nasdaq (US)', isin_fund: 'US92189Y4026' },
  // Listed 8 Dec 2026. Registry identity only; no reviewed holdings date or overlap is implied.
  // Sources: https://etfs.lunate.com/en/etf/robots and https://apigateway.adx.ae/adx/cdn/1.0/content/download/6284053
  ROBOTS: { name: 'Boreas VettaFi Humanoid Robots UCITS ETF', issuer: 'Lunate', listing: 'Abu Dhabi Securities Exchange (UAE)', isin_fund: 'IE000F8CMS69' },
};
export const REGISTRY_ORDER = Object.keys(FUND_REGISTRY);
export const REGISTRY_FIELDS = ['name', 'issuer', 'listing', 'isin_fund'];
export const GROUP_MIN = 2;
// The upper size is the register itself: every reviewed fund at one holdings date (currently eleven funds, up to 55 pairs).
export const GROUP_MAX = REGISTRY_ORDER.length;
// The id of a group: its tickers in register order, lower case, joined by hyphens (KOID, BOTZ, ROBO, ROBT → koid-botz-robo-robt).
export const groupIdOf = (fs) => fs.map((f) => f.toLowerCase()).join('-');
// Problems of a group's fund list: known funds, distinct, in register order, from 2 to the whole register.
export function groupFundsProblems(fs) {
  if (!Array.isArray(fs) || !fs.every((f) => typeof f === 'string')) return ['a group lists its funds as tickers'];
  const p = [];
  const unknown = fs.filter((f) => !REGISTRY_ORDER.includes(f));
  if (unknown.length) p.push(`${unknown.join(', ')} ${unknown.length === 1 ? 'is' : 'are'} not in the reviewed fund register (${REGISTRY_ORDER.join(', ')})`);
  if (fs.length < GROUP_MIN || fs.length > GROUP_MAX) p.push(`a group compares ${GROUP_MIN} to ${GROUP_MAX} funds, not ${fs.length}`);
  if (new Set(fs).size !== fs.length || !fs.every((f, i) => i === 0 || REGISTRY_ORDER.indexOf(f) > REGISTRY_ORDER.indexOf(fs[i - 1]))) p.push(`the funds of a group are distinct and in register order (${REGISTRY_ORDER.join(', ')})`);
  return p;
}
const NUMBER_WORDS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen', 'twenty', 'twenty-one'];
export const numberWord = (n) => NUMBER_WORDS[n] ?? String(n);
export const TOP3 = ['schema_version', 'title', 'group_id', 'as_of', 'verified_on', 'unit', 'unit_definition', 'method', 'categories', 'funds', 'pairs', 'profile_weights', 'classification_sources'];
// FUND2 with the date the issuer's own file states (holdings_as_of, always the group's as_of) and where it states it.
export const FUND3 = [...FUND2.slice(0, FUND2.indexOf('published_decimals') + 1), 'holdings_as_of', 'holdings_date_locator', ...FUND2.slice(FUND2.indexOf('published_decimals') + 1)];
// The reviewed method of a group: the weekly cross's text, with the date stated as each issuer's file reports it (the
// same issuer-reported holdings date, not a market close) and the precision stated for any issuer precision.
export const METHOD3 = {
  ...METHOD2,
  basis: 'Percent of net assets as reported by each issuer for the same issuer-reported holdings date, never rescaled: equity weights are not renormalised to 100%.',
  precision: 'Weights keep the precision each issuer publishes, stated on each fund, and are converted exactly to units of 0.00001 percentage point before any calculation. Results are rounded to two decimals only for display. Where a fund publishes fewer than five decimals, each of its weights may be off by up to half of its last published decimal from issuer rounding (0.005 percentage point at two decimals), so a pair overlap carries a stated bound of half a step of the coarser of its two precisions per shared security.',
};
// The reviewed method of a group in which at least one fund's source is an official Form N-PORT filing
// (holdings_format xml). Only basis, excluded and precision differ from METHOD3, each by an added statement; a group
// without an xml fund keeps METHOD3 exactly, so every published snapshot keeps its bytes. methodOf3 is the only choice.
export const METHOD3_XML = {
  ...METHOD3,
  basis: `${METHOD3.basis} Where a fund's source is a Form N-PORT filing, its totals cover the investment lines the filing reports, relative to net assets, without cash and other assets less liabilities, so they can sum to more or less than 100%.`,
  excluded: `${METHOD3.excluded} Debt, derivative and money market lines of a Form N-PORT filing are likewise never matched and are shown as Cash & other lines.`,
  precision: 'Weights keep the precision each issuer publishes, stated on each fund, and are converted exactly to units of 0.00001 percentage point before any calculation. A Form N-PORT filing reports finer percentages; each is rounded once to five decimals of one percentage point (half away from zero) and never renormalised, so it may differ from the filed value by up to 0.000005 percentage point, half of that unit. Results are rounded to two decimals only for display. Where a fund publishes fewer than five decimals, each of its weights may be off by up to half of its last published decimal from issuer rounding (0.005 percentage point at two decimals), so a pair overlap carries a stated bound of half a step of the coarser of its two precisions per shared security; the half-unit rounding of Form N-PORT weights is stated here and not added to that bound.',
};
export const hasNport = (funds) => Object.values(funds ?? {}).some((fd) => fd?.holdings_format === NPORT_FORMAT);
// The method a group must carry: METHOD3_XML when any of its funds has holdings_format xml, else METHOD3.
export const methodOf3 = (funds) => (hasNport(funds) ? METHOD3_XML : METHOD3);
export const INDEX_FIELDS = ['schema_version', 'snapshots'];
export const INDEX_ENTRY = ['as_of', 'file', 'sha256'];

// ---------- the unit ----------
export const U_PER_PP = 100000;
const DECIMAL = /^(-?)(\d+)(?:\.(\d+))?$/;
// The issuer's decimal string (percent of net assets) as an exact integer of u; more than five decimals is refused.
export function parsePct(s) {
  if (typeof s !== 'string') throw new Error(`weight ${JSON.stringify(s)} is not a decimal string`);
  const m = DECIMAL.exec(s);
  if (!m) throw new Error(`weight "${s}" is not a plain decimal (digits, an optional minus sign and point)`);
  const frac = m[3] ?? '';
  if (frac.length > 5) throw new Error(`weight "${s}" has more than five decimals`);
  if (m[2].length > 1 && m[2][0] === '0') throw new Error(`weight "${s}" has a leading zero`);
  const u = Number(m[2]) * U_PER_PP + Number(frac.padEnd(5, '0'));
  if (!Number.isSafeInteger(u)) throw new Error(`weight "${s}" is out of range`);
  return m[1] && u !== 0 ? -u : u;
}
export const decimalsOf = (s) => (DECIMAL.exec(s)?.[3] ?? '').length;
// A percentage filed on Form N-PORT (an xs:decimal string with any number of decimals, no exponent) as u, rounded once
// to five decimals of one percentage point, half away from zero ("1.234565" → 123457 u; "-0.000005" → -1 u). A string
// with five decimals or fewer is converted exactly, as parsePct does.
export function parseFiledPct(s) {
  if (typeof s !== 'string') throw new Error(`weight ${JSON.stringify(s)} is not a decimal string`);
  const m = DECIMAL.exec(s);
  if (!m) throw new Error(`weight "${s}" is not a plain decimal (digits, an optional minus sign and point)`);
  const frac = m[3] ?? '';
  if (frac.length <= 5) return parsePct(s);
  if (m[2].length > 1 && m[2][0] === '0') throw new Error(`weight "${s}" has a leading zero`);
  const kept = BigInt(m[2]) * BigInt(U_PER_PP) + BigInt(frac.slice(0, 5));
  const rest = frac.slice(5);
  const up = rest[0] >= '5';
  const u = kept + (up ? 1n : 0n);
  if (u > BigInt(Number.MAX_SAFE_INTEGER)) throw new Error(`weight "${s}" is out of range`);
  const n = Number(u);
  return m[1] && n !== 0 ? -n : n;
}
// The u that one step of a fund's published precision represents (2 decimals → 1000 u).
export const stepU = (decimals) => 10 ** (5 - decimals);
// The issuer rounding bound per position for a pair: half a step of the coarser of the two precisions; 0 when both
// publish five decimals (the finest precision this schema carries).
export const boundPerPosition = (da, db) => { const d = Math.min(da, db); return d >= 5 ? 0 : stepU(d) / 2; };
// u as a percentage rounded half away from zero to `decimals` places, from integers only: 389001 → "3.89%" (2).
export function formatU(u, decimals = 2, { unit = '%' } = {}) {
  if (!Number.isSafeInteger(u)) throw new Error(`formatU: ${u} is not an integer`);
  if (!Number.isInteger(decimals) || decimals < 0 || decimals > 5) throw new Error(`formatU: ${decimals} decimals`);
  const step = stepU(decimals);
  const a = Math.abs(u);
  const r = step === 1 ? a : Math.floor((a + step / 2) / step);
  const p = 10 ** decimals;
  const body = decimals ? `${Math.floor(r / p)}.${String(r % p).padStart(decimals, '0')}` : String(r);
  return `${u < 0 && r !== 0 ? '−' : ''}${body}${unit}`;
}
// u exactly, with the trailing zeros beyond two decimals removed: 389001 → "3.89001%", 200000 → "2.00%".
export function formatExactU(u, { unit = '%' } = {}) {
  const s = formatU(u, 5, { unit: '' });
  return `${s.replace(/(\.\d\d\d*?)0+$/, '$1')}${unit}`;
}
export const isU = (v) => Number.isSafeInteger(v) && v >= 0;
export const sumU = (xs) => xs.reduce((a, b) => a + b, 0);

// ---------- reading ----------
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const text = (v) => typeof v === 'string' && v.length > 0 && v.trim() === v && !/[<>\u0000-\u001f\u007f]/.test(v);
const isDate = (v) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`)) && new Date(`${v}T00:00:00Z`).toISOString().startsWith(v);
const isDateTime = (v) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?Z$/.test(v) && !Number.isNaN(Date.parse(v));
function fieldProblems(obj, fields, where) {
  if (!isObj(obj)) return [`${where}: must be an object`];
  const p = [];
  for (const k of Object.keys(obj)) if (!fields.includes(k)) p.push(`${where}: unknown field ${k}`);
  for (const k of fields) if (!Object.hasOwn(obj, k)) p.push(`${where}: missing field ${k}`);
  return p;
}
const dirUrl = (dir) => new URL(`${dir.replace(/\/+$/, '')}/`, root);

// The index of published four-fund snapshots. Absent, blank or with no snapshot: the comparator keeps schema 1.
export function readEtf2Index(dir = etf2Dir()) {
  const file = new URL('index.json', dirUrl(dir));
  if (!existsSync(file)) return null;
  const raw = readFileSync(file, 'utf8');
  if (!raw.trim()) return null;
  return { index: JSON.parse(raw), raw };
}
export function indexProblems(index) {
  const p = fieldProblems(index, INDEX_FIELDS, 'index');
  if (!isObj(index)) return p;
  if (index.schema_version !== 1) p.push('index: schema_version must be 1');
  if (!Array.isArray(index.snapshots)) return [...p, 'index: snapshots must be a list'];
  index.snapshots.forEach((s, i) => {
    const where = `index snapshot ${i + 1}`;
    p.push(...fieldProblems(s, INDEX_ENTRY, where));
    if (!isDate(s?.as_of)) p.push(`${where}: as_of must be a date`);
    if (s?.file !== `${s?.as_of}.json`) p.push(`${where}: file must be <as_of>.json`);
    if (!/^[a-f0-9]{64}$/.test(s?.sha256 ?? '')) p.push(`${where}: sha256 must be lower-case hex`);
    if (i && !(s?.as_of > index.snapshots[i - 1]?.as_of)) p.push(`${where}: snapshots in ascending as_of order, each date once`);
  });
  return p;
}
// The newest listed snapshot, read and checked against the index digest; null when none is listed.
export function readActiveEtf2(dir = etf2Dir()) {
  const got = readEtf2Index(dir);
  if (!got) return null;
  const p = indexProblems(got.index);
  if (p.length) throw new Error(`${dir}/index.json: ${p.join('; ')}`);
  const entry = got.index.snapshots.at(-1);
  if (!entry) return null;
  const file = new URL(entry.file, dirUrl(dir));
  if (!existsSync(file)) throw new Error(`${dir}/index.json lists ${entry.file}, which does not exist`);
  const raw = readFileSync(file, 'utf8');
  if (sha256(raw) !== entry.sha256) throw new Error(`${dir}/${entry.file}: SHA-256 differs from its index entry`);
  return { x: JSON.parse(raw), raw, file: `${dir.replace(/\/+$/, '')}/${entry.file}`, dir, fixture: isFixtureDir(dir) };
}

// ---------- validation ----------
// deskKeys: the company-security identities of data/investment/desk.json; isinOf(key): the ISIN the Investment snapshot
// records for that security (or null), so a profile weight cannot sit on another share class of the same company.
function crossProblems(x, { deskKeys = null, isinOf = () => null } = {}, S) {
  const p = [];
  if (!isObj(x)) return ['not an object'];
  const F = S.funds;
  const P = pairsOf(F);
  p.push(...fieldProblems(x, S.top, 'top level'));
  if (x.schema_version !== S.version) p.push(`schema_version must be ${S.version}`);
  if (x.title !== TITLE) p.push(`title must be ${TITLE}`);
  if (!isDate(x.as_of)) p.push('as_of must be a date (YYYY-MM-DD)');
  if (!isDate(x.verified_on)) p.push('verified_on must be a date (YYYY-MM-DD)');
  else if (isDate(x.as_of) && x.verified_on < x.as_of) p.push('verified_on cannot precede as_of');
  if (x.unit !== 'u') p.push('unit must be u');
  if (x.unit_definition !== UNIT_DEFINITION) p.push(`unit_definition must be "${UNIT_DEFINITION}"`);
  const known = (key, where) => { if (deskKeys && !deskKeys.has(key)) p.push(`${where}: ${key} is not a security of data/investment/desk.json`); };

  p.push(...fieldProblems(x.method, METHOD_FIELDS, 'method'));
  for (const k of METHOD_FIELDS) if (isObj(x.method) && x.method[k] !== S.method[k]) p.push(`method.${k} must be the reviewed text of tools/etf-overlap-schema2.mjs${S.version === 3 ? ` (${S.method === METHOD3_XML ? 'METHOD3_XML: a fund has holdings_format xml' : 'METHOD3: no fund has holdings_format xml'})` : ''}`);
  const cats = Array.isArray(x.categories) ? x.categories : [];
  if (!Array.isArray(x.categories)) p.push('categories must be a list');
  cats.forEach((c, i) => p.push(...fieldProblems(c, ['id', 'label', 'definition'], `category ${i + 1}`)));
  if (JSON.stringify(cats) !== JSON.stringify(CATEGORIES2)) p.push(`categories must be ${CATEGORY_IDS.join(', ')}, in that order, with the reviewed labels and definitions`);

  // Classification sources: one per security, keyed by ISIN (or share-class FIGI), sorted by ISIN then FIGI, each with
  // the funds that hold it in fund order and no weight.
  const srcs = Array.isArray(x.classification_sources) ? x.classification_sources : [];
  if (!Array.isArray(x.classification_sources)) p.push('classification_sources must be a list');
  const srcByKey = new Map();
  srcs.forEach((c, i) => {
    const where = `classification source ${i + 1} (${c?.isin ?? c?.figi})`;
    p.push(...fieldProblems(c, SOURCE2, where));
    if (!isObj(c)) return;
    if (c.isin !== null && !isIsin(c.isin)) p.push(`${where}: invalid ISIN`);
    if (c.figi !== null && !isFigi(c.figi)) p.push(`${where}: figi must be a FIGI or null`);
    if (c.isin === null && c.figi === null) p.push(`${where}: a source is keyed by an ISIN or, without one, by a share-class FIGI`);
    const k = securityKey(c.isin, c.figi);
    if (k && srcByKey.has(k)) p.push(`${where}: a second source for one security`);
    if (k) srcByKey.set(k, c);
    if (i && isObj(srcs[i - 1]) && cmpSource(srcs[i - 1], c) >= 0) p.push(`${where}: sources in ascending ISIN order, then the FIGI-only securities by FIGI`);
    if (!text(c.label)) p.push(`${where}: label required`);
    if (!ROLE_IDS.includes(c.category)) p.push(`${where}: category must be one of ${ROLE_IDS.join(', ')}`);
    const e = httpsProblem(c.url);
    if (e) p.push(`${where}: ${e}`);
    if (c.locator !== null && !text(c.locator)) p.push(`${where}: locator must be text or null`);
    const fs = Array.isArray(c.funds) ? c.funds : [];
    if (!Array.isArray(c.funds) || !fs.length) p.push(`${where}: funds must list the funds that hold the security`);
    if (!fs.every((f, j) => F.includes(f) && (j === 0 || F.indexOf(f) > F.indexOf(fs[j - 1])))) p.push(`${where}: funds must be distinct, from ${F.join(', ')}, in that order`);
    if (c.isin === null && fs.length > 1) p.push(`${where}: a security without an ISIN is never matched, so only one fund can hold it`);
  });
  const roleOf = (k) => (k && srcByKey.has(k) ? srcByKey.get(k).category : 'unclassified');

  // What the snapshot shows of each security: who holds it, at which weight, under which identity.
  // Securities are keyed by ISIN, or 'FIGI <figi>' where no ISIN was found (securityKey).
  const holders = new Map(); // key → Map(fund → weight_u)
  const identity = new Map(); // key → {figi, figi_kind, instrument}
  const isinOfFigi = new Map();
  const figiProblems = (figi, kind, isin, where) => {
    if (figi === null) { if (kind !== null) p.push(`${where}: figi_kind must be null without a FIGI`); return; }
    if (!isFigi(figi)) p.push(`${where}: invalid FIGI ${figi}`);
    if (kind !== undefined && !FIGI_KINDS.includes(kind)) p.push(`${where}: figi_kind must be ${FIGI_KINDS.join(' or ')}`);
    if (isinOfFigi.has(figi) && isinOfFigi.get(figi) !== isin) p.push(`${where}: FIGI ${figi} names ${isinOfFigi.get(figi)} and ${isin}`);
    isinOfFigi.set(figi, isin);
  };
  const hold = (isin, f, w, where) => {
    if (!isin) return;
    const m = holders.get(isin) ?? new Map();
    if (m.has(f) && m.get(f) !== w) p.push(`${where}: ${isin} has ${w} u in ${f} here and ${m.get(f)} u elsewhere in the snapshot`);
    m.set(f, w);
    holders.set(isin, m);
  };
  // One published identity per ISIN: the same FIGI, FIGI kind and instrument type wherever it is shown.
  const ident = (isin, figi, kind, instrument, where) => {
    if (!isin) return;
    figiProblems(figi, kind, isin, where);
    const prev = identity.get(isin);
    if (prev) {
      if (prev.figi !== figi || prev.kind !== kind) p.push(`${where}: ${isin} is published with FIGI ${figi} (${kind}) here and ${prev.figi} (${prev.kind}) elsewhere`);
      if (instrument !== null && prev.instrument !== null && prev.instrument !== instrument) p.push(`${where}: ${isin} is ${instrument} here and ${prev.instrument} elsewhere`);
      identity.set(isin, { ...prev, instrument: prev.instrument ?? instrument });
    } else identity.set(isin, { figi, kind, instrument });
  };

  const profileIsin = new Map(); // profile_key → isin
  const keyOfIsin = new Map(); // isin → profile_key
  const unlinked = new Set(); // isins shown without a profile key
  const profileLink = (key, isin, where) => {
    if (key === null) { unlinked.add(isin); return; }
    if (typeof key !== 'string') { p.push(`${where}: profile_key must be a string or null`); return; }
    known(key, where);
    if (profileIsin.has(key) && profileIsin.get(key) !== isin) p.push(`${where}: profile ${key} is linked to ${isin} here and ${profileIsin.get(key)} elsewhere; one exact security per profile`);
    profileIsin.set(key, isin);
    if (keyOfIsin.has(isin) && keyOfIsin.get(isin) !== key) p.push(`${where}: ${isin} is linked to profile ${key} here and ${keyOfIsin.get(isin)} elsewhere`);
    keyOfIsin.set(isin, key);
    if (isinOf(key) && isinOf(key) !== isin) p.push(`${where}: ISIN ${isin} is not the ISIN recorded for ${key}`);
  };
  const atPrecision = (f, w) => !isObj(x.funds?.[f]) || !Number.isInteger(x.funds[f].published_decimals) || w % stepU(x.funds[f].published_decimals) === 0;

  const funds = isObj(x.funds) ? x.funds : {};
  if (JSON.stringify(Object.keys(funds)) !== JSON.stringify(F)) p.push(`funds must be exactly ${F.join(', ')}, in that order`);
  for (const f of F) {
    const fd = funds[f];
    if (!fd) continue;
    p.push(...fieldProblems(fd, S.fund, f));
    if (!isObj(fd)) continue;
    for (const k of ['name', 'issuer']) if (!text(fd[k])) p.push(`${f}: ${k} required`);
    for (const k of ['issuer_url', 'holdings_url']) { const e = httpsProblem(fd[k]); if (e) p.push(`${f}.${k}: ${e}`); }
    if (!isDateTime(fd.holdings_retrieved_at)) p.push(`${f}: holdings_retrieved_at must be a UTC date and time (YYYY-MM-DDTHH:MM[:SS]Z)`);
    else if (isDate(x.as_of) && fd.holdings_retrieved_at.slice(0, 10) < x.as_of) p.push(`${f}: holdings retrieved before the ${x.as_of} close`);
    if (!/^[a-f0-9]{64}$/.test(fd.holdings_sha256 ?? '')) p.push(`${f}: holdings_sha256 must be a SHA-256 in lower-case hex`);
    const formats = S.formats ?? HOLDINGS_FORMATS;
    if (!formats.includes(fd.holdings_format)) p.push(`${f}: holdings_format must be one of ${formats.join(', ')}`);
    else if (fd.holdings_format === NPORT_FORMAT && fd.published_decimals !== NPORT_DECIMALS) p.push(`${f}: a Form N-PORT source (xml) is published at ${NPORT_DECIMALS} decimals, its weights rounded once to 0.00001 percentage point`);
    p.push(...S.identity(f, fd, x));
    if (!Number.isInteger(fd.published_decimals) || fd.published_decimals < 0 || fd.published_decimals > 5) p.push(`${f}: published_decimals must be an integer from 0 to 5`);
    const s = fd.stats;
    p.push(...fieldProblems(s, STATS2, `${f}.stats`));
    if (!isObj(s)) continue;
    for (const k of ['rows', 'equity_rows', 'non_equity_rows', 'equity_u', 'unresolved_equity_u', 'classified_rows', 'top_five_u']) if (!isU(s[k])) p.push(`${f}.stats.${k} must be a non-negative integer`);
    for (const k of ['weight_u', 'non_equity_u']) if (!Number.isSafeInteger(s[k])) p.push(`${f}.stats.${k} must be an integer (it may be negative)`);
    if (s.rows !== s.equity_rows + s.non_equity_rows) p.push(`${f}: rows must be equity_rows + non_equity_rows`);
    if (s.weight_u !== s.equity_u + s.non_equity_u) p.push(`${f}: weight_u must be equity_u + non_equity_u (${s.equity_u + s.non_equity_u})`);
    if (s.classified_rows > s.equity_rows) p.push(`${f}: more classified rows than equity rows`);
    for (const k of ['weight_u', 'equity_u', 'non_equity_u', 'unresolved_equity_u', 'top_five_u']) if (Number.isSafeInteger(s[k]) && !atPrecision(f, s[k])) p.push(`${f}.stats.${k} is finer than the ${fd.published_decimals} decimals the issuer publishes`);
    const cb = fd.category_u;
    p.push(...fieldProblems(cb, CATEGORY_IDS, `${f}.category_u`));
    if (isObj(cb)) {
      if (JSON.stringify(Object.keys(cb)) !== JSON.stringify(CATEGORY_IDS)) p.push(`${f}.category_u: categories in the order ${CATEGORY_IDS.join(', ')}`);
      for (const k of CATEGORY_IDS.slice(0, 6)) if (!isU(cb[k])) p.push(`${f}.category_u.${k} must be a non-negative integer`);
      if (!Number.isSafeInteger(cb.cash_other)) p.push(`${f}.category_u.cash_other must be an integer (it may be negative)`);
      const total = sumU(CATEGORY_IDS.map((k) => cb[k] ?? 0));
      if (total !== s.weight_u) p.push(`${f}: category totals sum to ${total} u, not the reported total weight_u ${s.weight_u}`);
      if (sumU(CATEGORY_IDS.slice(0, 6).map((k) => cb[k] ?? 0)) !== s.equity_u) p.push(`${f}: the five roles and Unclassified must sum to equity_u ${s.equity_u}`);
      if (cb.cash_other !== s.non_equity_u) p.push(`${f}: category_u.cash_other must equal non_equity_u`);
      if (isU(cb.unclassified) && cb.unclassified < s.unresolved_equity_u) p.push(`${f}: unresolved equity (${s.unresolved_equity_u} u) cannot be classified, so it is part of Unclassified (${cb.unclassified} u)`);
      if (s.classified_rows === s.equity_rows && cb.unclassified !== 0) p.push(`${f}: Unclassified must be 0 u when all ${s.equity_rows} equity rows are classified`);
      for (const k of CATEGORY_IDS) if (Number.isSafeInteger(cb[k]) && !atPrecision(f, cb[k])) p.push(`${f}.category_u.${k} is finer than the issuer's published precision`);
    }
    const t5 = Array.isArray(fd.top_five) ? fd.top_five : [];
    if (!Array.isArray(fd.top_five)) p.push(`${f}: top_five must be a list`);
    if (isU(s.equity_rows) && t5.length !== Math.min(5, s.equity_rows)) p.push(`${f}: top_five must hold the five largest equity positions (${Math.min(5, s.equity_rows)})`);
    t5.forEach((r, i) => {
      const where = `${f} top ${i + 1}`;
      p.push(...fieldProblems(r, TOP_FIVE2, where));
      if (!isObj(r)) return;
      if (!text(r.name)) p.push(`${where}: name required`);
      if (r.local_ticker !== null && !text(r.local_ticker)) p.push(`${where}: local_ticker must be text or null`);
      if (r.isin === null && r.figi === null) {
        if (r.figi_kind !== null || r.profile_key !== null || r.category !== 'unclassified') p.push(`${where}: an unresolved position has no FIGI, no profile and no role`);
      } else if (r.isin === null) {
        if (r.figi_kind !== 'share_class' || r.profile_key !== null) p.push(`${where}: a position without an ISIN is identified by its share-class FIGI and has no profile`);
      } else if (!isIsin(r.isin)) p.push(`${where}: invalid ISIN ${r.isin}`);
      const k = securityKey(r.isin, r.figi);
      if (!isU(r.weight_u)) p.push(`${where}: weight_u must be a non-negative integer`);
      else if (!atPrecision(f, r.weight_u)) p.push(`${where}: weight finer than the issuer's published precision`);
      if (i && isU(r.weight_u) && isU(t5[i - 1]?.weight_u) && (r.weight_u > t5[i - 1].weight_u || (r.weight_u === t5[i - 1].weight_u && r.isin !== null && t5[i - 1].isin !== null && r.isin < t5[i - 1].isin))) p.push(`${where}: top_five in descending order of weight, then ascending ISIN`);
      if (![...ROLE_IDS, 'unclassified'].includes(r.category)) p.push(`${where}: category must be a role or unclassified`);
      else if (k !== null && r.category !== roleOf(k)) p.push(`${where}: category differs from its classification source`);
      if (k !== null) { hold(k, f, r.weight_u, where); ident(k, r.figi, r.figi_kind, null, where); }
      if (r.isin !== null) profileLink(r.profile_key, r.isin, where);
      if (isU(r.weight_u) && isU(s.equity_u) && r.weight_u > s.equity_u) p.push(`${where}: a position heavier than the fund's equity`);
    });
    if (isU(s.top_five_u) && s.top_five_u !== sumU(t5.map((r) => r?.weight_u ?? 0))) p.push(`${f}: top_five_u ${s.top_five_u} differs from the sum of the five (${sumU(t5.map((r) => r?.weight_u ?? 0))})`);
  }

  // The pairs: distinct, in canonical order, each overlap the exact Σ min of its listed shared securities.
  const pairs = Array.isArray(x.pairs) ? x.pairs : [];
  if (!Array.isArray(x.pairs) || pairs.length !== P.length) p.push(`pairs must hold the ${numberWord(P.length)} pairs of the ${numberWord(F.length)} funds`);
  const pairKeys = pairs.map((q) => (Array.isArray(q?.funds) ? q.funds.join('|') : ''));
  if (new Set(pairKeys).size !== pairKeys.length) p.push('pairs must be distinct');
  if (JSON.stringify(pairKeys) !== JSON.stringify(P.map((q) => q.join('|')))) p.push(`pairs must be ${P.map((q) => q.join('–')).join(', ')}, in that order`);
  const sharedIn = new Map(); // 'A|B' → Set(isin)
  pairs.forEach((q, qi) => {
    const where = `pair ${qi + 1} (${Array.isArray(q?.funds) ? q.funds.join('–') : '?'})`;
    p.push(...fieldProblems(q, PAIR2, where));
    if (!isObj(q) || !Array.isArray(q.funds) || q.funds.length !== 2 || !q.funds.every((f) => F.includes(f)) || q.funds[0] === q.funds[1]) { p.push(`${where}: funds must be two of ${F.join(', ')}`); return; }
    const [a, b] = q.funds;
    const shared = Array.isArray(q.shared) ? q.shared : [];
    if (!Array.isArray(q.shared)) p.push(`${where}: shared must be a list`);
    const set = new Set();
    shared.forEach((r, i) => {
      const w = `${where} shared ${i + 1} (${r?.name})`;
      p.push(...fieldProblems(r, SHARED2, w));
      if (!isObj(r)) return;
      if (!text(r.name)) p.push(`${w}: name required`);
      if (!isIsin(r.isin)) p.push(`${w}: invalid ISIN ${r.isin}`);
      if (set.has(r.isin)) p.push(`${w}: ISIN ${r.isin} listed twice in this pair`);
      set.add(r.isin);
      if (!EQUITY_TYPES.includes(r.instrument)) p.push(`${w}: instrument must be one of ${EQUITY_TYPES.join(', ')}`);
      p.push(...fieldProblems(r.tickers, [a, b], `${w}.tickers`));
      p.push(...fieldProblems(r.weights_u, [a, b], `${w}.weights_u`));
      for (const f of [a, b]) {
        if (r.tickers?.[f] !== null && !text(r.tickers?.[f])) p.push(`${w}: ${f} ticker must be text or null`);
        if (!isU(r.weights_u?.[f])) p.push(`${w}: ${f} weight must be a non-negative integer`);
        else if (!atPrecision(f, r.weights_u[f])) p.push(`${w}: ${f} weight finer than the issuer's published precision`);
      }
      if (!isU(r.min_u) || r.min_u !== Math.min(r.weights_u?.[a], r.weights_u?.[b])) p.push(`${w}: min_u ${r.min_u} must be the smaller of its two weights`);
      if (![...ROLE_IDS, 'unclassified'].includes(r.category) || r.category !== roleOf(r.isin)) p.push(`${w}: category differs from its classification source`);
      if (i && isU(r.min_u) && isU(shared[i - 1]?.min_u) && (r.min_u > shared[i - 1].min_u || (r.min_u === shared[i - 1].min_u && !(r.isin > shared[i - 1].isin)))) p.push(`${w}: shared securities in descending order of the minimum, then ascending ISIN`);
      for (const f of [a, b]) hold(r.isin, f, r.weights_u?.[f], w);
      ident(r.isin, r.figi, r.figi_kind, r.instrument, w);
      profileLink(r.profile_key, r.isin, w);
    });
    sharedIn.set(`${a}|${b}`, set);
    if (q.shared_count !== shared.length) p.push(`${where}: shared_count ${q.shared_count} differs from the ${shared.length} listed securities`);
    const o = sumU(shared.map((r) => (isU(r?.min_u) ? r.min_u : 0)));
    if (q.overlap_u !== o) p.push(`${where}: overlap_u ${q.overlap_u} differs from the sum of the minimum weights (${o})`);
    const da = funds[a]?.published_decimals;
    const db = funds[b]?.published_decimals;
    if (Number.isInteger(da) && Number.isInteger(db) && q.rounding_bound_u !== boundPerPosition(da, db) * shared.length) p.push(`${where}: rounding_bound_u must be ${boundPerPosition(da, db)} u × ${shared.length} shared securities (${boundPerPosition(da, db) * shared.length})`);
    for (const f of [a, b]) if (isObj(funds[f]?.stats) && isU(q.overlap_u) && q.overlap_u > funds[f].stats.equity_u) p.push(`${where}: overlap exceeds ${f}'s equity`);
  });

  // Profile weights: the exact security of each company profile, one weight per fund or null.
  const pw = x.profile_weights;
  if (!isObj(pw)) p.push('profile_weights must be an object');
  else {
    const keys = Object.keys(pw);
    if (JSON.stringify(keys) !== JSON.stringify([...keys].sort())) p.push('profile_weights: keys in sorted order');
    for (const [key, w] of Object.entries(pw)) {
      const where = `profile_weights ${key}`;
      known(key, where);
      p.push(...fieldProblems(w, ['isin', ...F], where));
      if (!isObj(w)) continue;
      if (!isIsin(w.isin)) { p.push(`${where}: invalid ISIN ${w.isin}`); continue; }
      for (const f of F) if (w[f] !== null && (!isU(w[f]) || !atPrecision(f, w[f]))) p.push(`${where}.${f} must be null or a non-negative integer at the fund's precision`);
      if (F.every((f) => w[f] === null)) p.push(`${where}: a security held by none of the funds does not belong here`);
      profileLink(key, w.isin, where);
      const seen = holders.get(w.isin);
      for (const f of F) if (seen?.has(f) && w[f] !== seen.get(f)) p.push(`${where}: ${f} weight ${w[f]} differs from ${seen.get(f)} shown for ${w.isin}`);
      for (const f of F) if (w[f] !== null) hold(w.isin, f, w[f], where);
    }
    for (const [key] of profileIsin) if (!Object.hasOwn(pw, key)) p.push(`profile ${key} is linked to a security but has no profile_weights entry`);
    for (const isin of unlinked) if (keyOfIsin.has(isin)) p.push(`${isin} has the profile ${keyOfIsin.get(isin)} but is shown without it elsewhere`);
  }

  for (const c of srcs) {
    if (!isObj(c)) continue;
    const k = securityKey(c.isin, c.figi);
    if (c.figi && isinOfFigi.has(c.figi) && isinOfFigi.get(c.figi) !== k) p.push(`classification source ${k}: FIGI ${c.figi} names ${isinOfFigi.get(c.figi)} in the snapshot`);
    if (identity.has(k) && identity.get(k).figi !== c.figi) p.push(`classification source ${k}: FIGI ${c.figi} differs from ${identity.get(k).figi} shown for the security`);
  }
  // Coherence: a security that two funds are shown to hold is a shared security of that pair, and only then.
  for (const [k, m] of holders) {
    const fs = F.filter((f) => m.has(f));
    for (const [a, b] of P) {
      const listed = sharedIn.get(`${a}|${b}`)?.has(k) ?? false;
      if (fs.includes(a) && fs.includes(b) && !listed) p.push(`${k} is shown in ${a} and in ${b} but is not a shared security of that pair`);
    }
    const src = srcByKey.get(k);
    if (src && Array.isArray(src.funds)) for (const f of fs) if (!src.funds.includes(f)) p.push(`${k} is shown in ${f} but its classification source does not list ${f}`);
  }
  // Membership: the funds of each source agree with the pairs, and with each fund's count of classified rows.
  for (const [k, c] of srcByKey) {
    const fs = Array.isArray(c.funds) ? c.funds : [];
    for (const [a, b] of P) if (fs.includes(a) && fs.includes(b) && !(sharedIn.get(`${a}|${b}`)?.has(k) ?? false)) p.push(`classification source ${k}: held by ${a} and ${b} but not a shared security of that pair`);
  }
  for (const f of F) {
    const s = funds[f]?.stats;
    const n = [...srcByKey.values()].filter((c) => Array.isArray(c.funds) && c.funds.includes(f)).length;
    if (isObj(s) && isU(s.classified_rows) && n !== s.classified_rows) p.push(`${f}: ${n} classification sources list ${f}, but ${f} has ${s.classified_rows} classified rows`);
  }
  return p;
}

// The weekly four-fund cross (schema 2).
const SCHEMA2 = {
  version: 2, funds: FUNDS4, top: TOP2, fund: FUND2, method: METHOD2,
  identity: (f, fd) => {
    const p = [];
    if (fd.listing !== LISTING[f]) p.push(`${f}: listing must be ${LISTING[f]}`);
    if (f === 'RBOT' ? fd.isin_fund !== RBOT_FUND_ISIN : fd.isin_fund !== null && !isIsin(fd.isin_fund)) p.push(`${f}: isin_fund must be ${f === 'RBOT' ? RBOT_FUND_ISIN : 'a valid ISIN or null'}`);
    return p;
  },
};
export function etf2Problems(x, opts = {}) { return crossProblems(x, opts, SCHEMA2); }

// An exact-date comparison group (schema 3): the same checks over its own funds, with the register identity of each
// fund, its group id, and the issuer's own statement of the close (holdings_as_of, which is the group's as_of: a group
// never mixes dates).
export function etf3Problems(x, opts = {}) {
  if (!isObj(x)) return ['not an object'];
  const fs = isObj(x.funds) ? Object.keys(x.funds) : [];
  const gp = groupFundsProblems(fs).map((e) => `funds: ${e}`);
  if (gp.length) return [...fieldProblems(x, TOP3, 'top level'), ...gp];
  const p = [];
  if (x.group_id !== groupIdOf(fs)) p.push(`group_id must be ${groupIdOf(fs)}, the funds' tickers in register order`);
  const identity = (f, fd) => {
    const q = [];
    for (const k of REGISTRY_FIELDS) if (fd[k] !== FUND_REGISTRY[f][k]) q.push(`${f}: ${k} must be ${FUND_REGISTRY[f][k]} (the reviewed fund register)`);
    if (fd.holdings_as_of !== x.as_of) q.push(`${f}: holdings_as_of ${fd.holdings_as_of} must be the group's as_of ${x.as_of}; a group never mixes dates`);
    if (!text(fd.holdings_date_locator)) q.push(`${f}: holdings_date_locator required (where the issuer's file states its date)`);
    return q;
  };
  return [...p, ...crossProblems(x, opts, { version: 3, funds: fs, top: TOP3, fund: FUND3, method: methodOf3(x.funds), formats: HOLDINGS_FORMATS3, identity })];
}

// The checks a published snapshot must pass, against the Investment snapshot of this checkout. Fixture directories are
// checked without the recorded ISINs (their securities are invented) but against the same desk securities.
// Today's crosswalk to the catalogue: the security keys of data/investment/desk.json and the ISIN that the Investment
// snapshot (data/preview/stocks.json) records for each key, or null.
export function liveCatalogue() {
  const desk = JSON.parse(readFileSync(new URL('data/investment/desk.json', root), 'utf8'));
  const stocks = JSON.parse(readFileSync(new URL('data/preview/stocks.json', root), 'utf8'));
  const isin = new Map(stocks.rows.map((r) => [r.gf_symbol, r.isin || null]));
  return { deskKeys: new Set(desk.securities.map((s) => s.key)), isinOf: (k) => isin.get(k) ?? null };
}
// A snapshot in its repository: schema 2, canonical bytes, file named after its date, no fixture text in the real
// directory. live: also checked against today's catalogue (every profile key a current desk security, with the ISIN it
// records). Only a new candidate is checked live; a published cut is facts of its date, and a later catalogue edit (a key
// renamed or removed, an ISIN corrected) never invalidates it (its pages then show the security without the profile
// link). catalogue: { deskKeys, isinOf } in place of liveCatalogue() (tests).
export function etf2RepositoryProblems(active, { live = true, catalogue = null } = {}) {
  const cat = live ? (catalogue ?? liveCatalogue()) : null;
  const p = etf2Problems(active.x, cat ? { deskKeys: cat.deskKeys, isinOf: active.fixture ? () => null : cat.isinOf } : {});
  if (serializeEtf2(active.x) !== active.raw) p.push('not in canonical form (JSON, two-space indent, final newline)');
  if (`${active.dir.replace(/\/+$/, '')}/${active.x.as_of}.json` !== active.file) p.push(`${active.file}: the file name must be its as_of date`);
  if (!active.fixture && /example\.(com|org)|\bfixture\b|synthetic/i.test(active.raw)) p.push(`${active.file}: holds fixture or synthetic text`);
  return p;
}
// Every snapshot listed in a directory's index, each with its digest, canonical form and schema validation, independent
// of later catalogue edits (the newest published cut included: it can predate today's catalogue).
export function etf2DirectoryProblems(dir = etf2Dir()) {
  const got = readEtf2Index(dir);
  if (!got) return [];
  const p = indexProblems(got.index).map((e) => `${dir}/index.json: ${e}`);
  if (p.length) return p;
  if (`${JSON.stringify(got.index, null, 2)}\n` !== got.raw) p.push(`${dir}/index.json: not in canonical form`);
  for (const entry of got.index.snapshots) {
    const file = new URL(entry.file, dirUrl(dir));
    if (!existsSync(file)) { p.push(`${dir}/${entry.file}: listed but missing`); continue; }
    const raw = readFileSync(file, 'utf8');
    if (sha256(raw) !== entry.sha256) { p.push(`${dir}/${entry.file}: SHA-256 differs from its index entry`); continue; }
    const x = JSON.parse(raw);
    if (x.as_of !== entry.as_of) p.push(`${dir}/${entry.file}: as_of ${x.as_of} differs from its index entry`);
    p.push(...etf2RepositoryProblems({ x, raw, file: `${dir.replace(/\/+$/, '')}/${entry.file}`, dir, fixture: isFixtureDir(dir) }, { live: false }).map((e) => `${entry.file}: ${e}`));
  }
  return p;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const dir = process.argv.includes('--dir') ? process.argv[process.argv.indexOf('--dir') + 1] : etf2Dir();
  const problems = etf2DirectoryProblems(dir);
  if (problems.length) { console.error(`ETF Holdings & Overlap (four funds) is invalid:\n- ${problems.join('\n- ')}`); process.exit(1); }
  const active = readActiveEtf2(dir);
  if (!active) console.log(`etf overlap (four funds): no snapshot listed in ${dir}/index.json; the comparator shows the two-fund snapshot of schema 1`);
  else console.log(`etf overlap (four funds) ok: ${active.file}, ${FUNDS4.join(', ')} as of ${active.x.as_of}; pairs ${active.x.pairs.map((q) => `${q.funds.join('–')} ${formatU(q.overlap_u)} (${q.shared_count})`).join(', ')}; ${Object.keys(active.x.profile_weights).length} profile weights; ${active.x.classification_sources.length} classification sources`);
}
