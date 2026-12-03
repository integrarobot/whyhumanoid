#!/usr/bin/env node
// Humanoid Funding Tracker (3 Dec 2026): selected, verified funding events of humanoid makers, as their dated sources
// state them (data/investment/funding-events.json). Each event keeps its own currency, qualifier and basis; only closed,
// incremental primary equity with an exact or minimum amount may count towards the quarterly primary-cash totals: each
// verified cash tranche counts once (at most one counted event per rollup_key), and cumulative updates are excluded. Commitments, estimates, secondary sales, debt, grants, IPOs, de-SPACs and
// acquisitions are listed, never summed. Valuations are context and never enter a total. Nothing is converted between
// currencies. Rendered on /investment/#funding-history (tools/funding-tracker-view.mjs); rows enter through
// tools/funding-import.mjs. Contract: ops/investment/funding-tracker.md.
//   node tools/funding-tracker.mjs --check     the published file is valid, canonical and its paths exist
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = new URL('../', import.meta.url);
export const FUNDING_FILE = 'data/investment/funding-events.json';
export const readFunding = (file = new URL(FUNDING_FILE, root)) => JSON.parse(readFileSync(file, 'utf8'));

export const TOP = ['schema_version', 'title', 'scope_note', 'reviewed_on', 'issuers', 'events'];
export const ISSUER = ['name', 'company_path', 'catalogue_path'];
export const EVENT = ['event_id', 'issuer_id', 'announced_on', 'closed_on', 'date_precision', 'date_basis', 'milestones', 'event_type', 'stage_label', 'status', 'amount', 'currency', 'amount_qualifier', 'amount_basis', 'amount_text', 'rollup_key', 'counts_in_primary_cash', 'valuation', 'investors', 'sources', 'notes', 'related_paths', 'reviewed_on'];
export const VALUATION = ['amount', 'currency', 'basis', 'text'];
export const INVESTOR = ['name', 'role'];
export const SOURCE = ['url', 'publisher', 'published_on', 'locator', 'title'];
export const MILESTONE = ['label', 'date', 'date_precision'];

export const DATE_PRECISIONS = ['day', 'month', 'quarter'];
export const EVENT_TYPES = ['primary_equity', 'commitment', 'secondary', 'debt', 'grant', 'ipo', 'de_spac', 'acquisition', 'estimate', 'other'];
export const STATUSES = ['closed', 'announced', 'committed', 'pending', 'terminated', 'reported'];
export const QUALIFIERS = ['exact', 'at_least', 'up_to', 'approximately'];
export const BASES = ['incremental', 'cumulative'];
export const VALUATION_BASES = ['pre_money', 'post_money', 'implied'];
export const INVESTOR_ROLES = ['lead', 'participant'];
// ISO 4217 codes as the runtime knows them (Intl), so a typo such as "USS" or a symbol such as "$" is refused.
export const CURRENCIES = new Set(Intl.supportedValuesOf('currency'));

export const TYPE_LABEL = { primary_equity: 'Primary equity', commitment: 'Commitment', secondary: 'Secondary sale', debt: 'Debt', grant: 'Public contribution', ipo: 'IPO', de_spac: 'De-SPAC', acquisition: 'Acquisition', estimate: 'Estimate', other: 'Other' };
export const STATUS_LABEL = { closed: 'Closed', announced: 'Announced', committed: 'Committed', pending: 'Pending', terminated: 'Terminated', reported: 'Reported' };
export const QUALIFIER_LABEL = { exact: '', at_least: 'at least', up_to: 'up to', approximately: 'approximately' };
export const VALUATION_LABEL = { pre_money: 'pre-money', post_money: 'post-money', implied: 'implied' };
export const EMPTY_MESSAGE = 'No verified events have been published yet.';
export const SCOPE_NOTE = 'Selected verified events for ten manufacturers; not full market or full company fundraising totals.';
// The separately listed categories, in display order; primary equity that does not meet the counting rule comes last.
export const EXCLUDED_GROUPS = [
  ['commitment', 'Commitments'], ['estimate', 'Estimates'], ['secondary', 'Secondary sales'], ['debt', 'Debt'], ['grant', 'Grants and public contributions'],
  ['ipo', 'IPOs'], ['de_spac', 'De-SPAC transactions'], ['acquisition', 'Acquisitions'], ['other', 'Other events'], ['primary_equity', 'Primary equity not counted'],
];

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const PATH = /^\/(?:[a-z0-9][a-z0-9._-]*\/)*$/;
const ID_DATE = /^(?:\d{8}|\d{6}|\d{4}q[1-4])$/;
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const text = (v) => typeof v === 'string' && v.length > 0 && v.trim() === v && !/[<>\u0000-\u0008\u000b-\u001f\u007f]/.test(v);
const textOrNull = (v) => v === null || text(v);
export const isDate = (v) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`)) && new Date(`${v}T00:00:00Z`).toISOString().slice(0, 10) === v;
// An event or milestone date carries only what the source gives: YYYY-MM-DD at day precision, YYYY-MM at month
// precision and YYYY-Qn at quarter precision. No day or month is ever invented.
export const DATE_FORMS = { day: 'YYYY-MM-DD', month: 'YYYY-MM', quarter: 'YYYY-Qn' };
export function isDateAt(v, precision) {
  if (typeof v !== 'string') return false;
  if (precision === 'day') return isDate(v);
  if (precision === 'month') return /^\d{4}-(0[1-9]|1[0-2])$/.test(v);
  if (precision === 'quarter') return /^\d{4}-Q[1-4]$/.test(v);
  return false;
}
// The compact form of a date in an event_id: YYYYMMDD, YYYYMM or YYYYqN.
export const idDate = (d) => (/^\d{4}-Q[1-4]$/.test(d) ? d.replace('-Q', 'q') : d.replace(/-/g, ''));
const positive = (v) => typeof v === 'number' && Number.isFinite(v) && v > 0;
function fieldProblems(obj, fields, where) {
  if (!isObj(obj)) return [`${where}: must be an object`];
  const p = [];
  for (const k of Object.keys(obj)) if (!fields.includes(k)) p.push(`${where}: unknown field ${k}`);
  for (const k of fields) if (!Object.hasOwn(obj, k)) p.push(`${where}: missing field ${k}`);
  return p;
}
export function httpsProblem(url) {
  if (typeof url !== 'string' || url !== url.trim() || !url) return 'url must be a non-empty string';
  let u;
  try { u = new URL(url); } catch { return 'url is not a valid URL'; }
  if (u.protocol !== 'https:') return 'url must be https';
  if (u.username || u.password) return 'url must not carry credentials';
  return null;
}

// Internal page check for related_paths and company_path. `pathExists(path)` answers from the generated site (build)
// or the checked-out pages (import); without it, only the form of the path is checked.
export function fundingProblems(x, { pathExists = null } = {}) {
  const p = [];
  if (!isObj(x)) return ['dataset: not an object'];
  p.push(...fieldProblems(x, TOP, 'dataset'));
  if (x.schema_version !== 1) p.push('dataset: schema_version must be 1');
  if (!text(x.title)) p.push('dataset: title is required text');
  if (!text(x.scope_note)) p.push('dataset: scope_note is required text');
  const events = Array.isArray(x.events) ? x.events : (p.push('dataset: events must be an array'), []);
  if (events.length ? !isDate(x.reviewed_on) : !(x.reviewed_on === null || isDate(x.reviewed_on))) p.push('dataset: reviewed_on must be YYYY-MM-DD (null only while there are no events)');
  const issuers = isObj(x.issuers) ? x.issuers : (p.push('dataset: issuers must be an object keyed by issuer_id'), {});
  for (const [id, iss] of Object.entries(issuers)) {
    if (!SLUG.test(id)) p.push(`issuer ${id}: issuer_id must be a lowercase slug`);
    const fp = fieldProblems(iss, ISSUER, `issuer ${id}`);
    p.push(...fp);
    if (fp.length) continue;
    if (!text(iss.name)) p.push(`issuer ${id}: name is required text`);
    if (iss.company_path !== null) {
      if (iss.company_path !== `/companies/${id}/`) p.push(`issuer ${id}: company_path must be /companies/${id}/ (the issuer_id is the company page slug) or null`);
      else if (pathExists && !pathExists(iss.company_path)) p.push(`issuer ${id}: company page ${iss.company_path} does not exist`);
    }
    if (iss.catalogue_path !== null) {
      if (typeof iss.catalogue_path !== 'string' || !/^\/humanoids\/[a-z0-9]+(?:-[a-z0-9]+)*\/$/.test(iss.catalogue_path)) p.push(`issuer ${id}: catalogue_path must be a /humanoids/<slug>/ page or null`);
      else if (pathExists && !pathExists(iss.catalogue_path)) p.push(`issuer ${id}: catalogue page ${iss.catalogue_path} does not exist`);
    }
    if (!events.some((e) => e?.issuer_id === id)) p.push(`issuer ${id}: no event uses it`);
  }
  const ids = new Set();
  const counted = new Map();
  const rollupIssuer = new Map();
  let latest = null;
  events.forEach((e, i) => {
    const where = `event ${isObj(e) && typeof e.event_id === 'string' ? e.event_id : `#${i + 1}`}`;
    const fp = fieldProblems(e, EVENT, where);
    p.push(...fp);
    if (!isObj(e)) return;
    // event_id: fund-<issuer_id>-<date>-<n>, the date being its announced_on or closed_on in compact form.
    const prefix = `fund-${e.issuer_id}-`;
    const rest = typeof e.event_id === 'string' && e.event_id.startsWith(prefix) ? e.event_id.slice(prefix.length) : '';
    const [idd, n, extra] = rest.split('-');
    if (!idd || !ID_DATE.test(idd) || !/^[1-9]\d*$/.test(n ?? '') || extra !== undefined) p.push(`${where}: event_id must be fund-<issuer_id>-<YYYYMMDD>-<n> (YYYYMM at month precision, YYYYqN at quarter precision)`);
    else if (![e.announced_on, e.closed_on].some((d) => typeof d === 'string' && idDate(d) === idd)) p.push(`${where}: event_id date ${idd} must be its announced_on or closed_on`);
    if (ids.has(e.event_id)) p.push(`${where}: duplicate event_id`);
    ids.add(e.event_id);
    if (typeof e.issuer_id !== 'string' || !Object.hasOwn(issuers, e.issuer_id)) p.push(`${where}: issuer_id ${e.issuer_id} does not resolve to an issuer`);
    // dates
    for (const k of ['announced_on', 'closed_on']) if (e[k] !== null && !isDateAt(e[k], e.date_precision)) p.push(`${where}: ${k} must be ${DATE_FORMS[e.date_precision] ?? 'a date'} (its date_precision) or null`);
    if (e.announced_on == null && e.closed_on == null) p.push(`${where}: announced_on or closed_on is required`);
    if (typeof e.announced_on === 'string' && typeof e.closed_on === 'string' && e.closed_on < e.announced_on) p.push(`${where}: closed_on is before announced_on`);
    if (!DATE_PRECISIONS.includes(e.date_precision)) p.push(`${where}: date_precision must be one of ${DATE_PRECISIONS.join(', ')}`);
    if (!text(e.date_basis)) p.push(`${where}: date_basis (which source date the event date is) is required text`);
    if (!Array.isArray(e.milestones)) p.push(`${where}: milestones must be an array (empty when there is none)`);
    else e.milestones.forEach((m, k) => {
      const mp = fieldProblems(m, MILESTONE, `${where} milestone ${k + 1}`);
      p.push(...mp);
      if (mp.length) return;
      if (!text(m.label)) p.push(`${where} milestone ${k + 1}: label is required text`);
      if (!DATE_PRECISIONS.includes(m.date_precision)) p.push(`${where} milestone ${k + 1}: date_precision must be one of ${DATE_PRECISIONS.join(', ')}`);
      else if (!isDateAt(m.date, m.date_precision)) p.push(`${where} milestone ${k + 1}: date must be ${DATE_FORMS[m.date_precision]}`);
    });
    if (!EVENT_TYPES.includes(e.event_type)) p.push(`${where}: event_type must be one of ${EVENT_TYPES.join(', ')}`);
    if (!textOrNull(e.stage_label)) p.push(`${where}: stage_label is text or null`);
    if (!STATUSES.includes(e.status)) p.push(`${where}: status must be one of ${STATUSES.join(', ')}`);
    // amount
    if (e.amount === 0) p.push(`${where}: amount 0 is not allowed; an undisclosed amount is null`);
    else if (e.amount !== null && !positive(e.amount)) p.push(`${where}: amount must be a positive number or null`);
    if (e.amount === null) {
      if (e.currency !== null) p.push(`${where}: currency must be null when amount is null`);
      if (e.amount_qualifier !== null) p.push(`${where}: amount_qualifier must be null when amount is null`);
      if (e.amount_basis !== null) p.push(`${where}: amount_basis must be null when amount is null`);
      if (!textOrNull(e.amount_text)) p.push(`${where}: amount_text is text or null`);
    } else {
      if (!CURRENCIES.has(e.currency)) p.push(`${where}: currency must be an ISO 4217 code when amount is given`);
      if (!QUALIFIERS.includes(e.amount_qualifier)) p.push(`${where}: amount_qualifier must be one of ${QUALIFIERS.join(', ')} when amount is given`);
      if (e.amount_basis !== null && !BASES.includes(e.amount_basis)) p.push(`${where}: amount_basis must be incremental, cumulative or null`);
      if (!textOrNull(e.amount_text)) p.push(`${where}: amount_text is text or null`);
    }
    // rollup and counting
    if (e.rollup_key !== null && !(typeof e.rollup_key === 'string' && SLUG.test(e.rollup_key))) p.push(`${where}: rollup_key must be a lowercase slug or null`);
    if (typeof e.rollup_key === 'string') {
      if (rollupIssuer.has(e.rollup_key) && rollupIssuer.get(e.rollup_key) !== e.issuer_id) p.push(`${where}: rollup_key ${e.rollup_key} is used by another issuer`);
      rollupIssuer.set(e.rollup_key, e.issuer_id);
    }
    if (typeof e.counts_in_primary_cash !== 'boolean') p.push(`${where}: counts_in_primary_cash must be true or false`);
    if (e.counts_in_primary_cash === true) {
      const why = [];
      if (e.event_type !== 'primary_equity') why.push('event_type is not primary_equity');
      if (e.status !== 'closed') why.push('status is not closed');
      if (e.amount === null) why.push('amount is null');
      if (e.currency === null) why.push('currency is null');
      if (e.amount_basis !== 'incremental') why.push('amount_basis is not incremental');
      if (!['exact', 'at_least'].includes(e.amount_qualifier)) why.push('amount_qualifier is not exact or at_least');
      if (why.length) p.push(`${where}: counts_in_primary_cash is true but ${why.join('; ')}`);
      if (e.rollup_key !== null) {
        if (counted.has(e.rollup_key)) p.push(`${where}: rollup_key ${e.rollup_key} already has a counted event (${counted.get(e.rollup_key)})`);
        else counted.set(e.rollup_key, e.event_id);
      }
    }
    // valuation (context only)
    if (e.valuation !== null) {
      const vp = fieldProblems(e.valuation, VALUATION, `${where} valuation`);
      p.push(...vp);
      if (!vp.length) {
        const v = e.valuation;
        if (v.amount === 0) p.push(`${where} valuation: amount 0 is not allowed; an undisclosed amount is null`);
        else if (v.amount !== null && !positive(v.amount)) p.push(`${where} valuation: amount must be a positive number or null`);
        if (v.amount === null ? v.currency !== null : !CURRENCIES.has(v.currency)) p.push(`${where} valuation: currency is an ISO 4217 code with an amount, null without one`);
        if (v.basis !== null && !VALUATION_BASES.includes(v.basis)) p.push(`${where} valuation: basis must be one of ${VALUATION_BASES.join(', ')} or null`);
        if (!textOrNull(v.text)) p.push(`${where} valuation: text is text or null`);
        if (v.amount === null && v.text === null) p.push(`${where} valuation: give an amount or the source's text, or set valuation to null`);
      }
    }
    // investors
    if (!Array.isArray(e.investors)) p.push(`${where}: investors must be an array`);
    else {
      const names = new Set();
      e.investors.forEach((inv, k) => {
        const ip = fieldProblems(inv, INVESTOR, `${where} investor ${k + 1}`);
        p.push(...ip);
        if (ip.length) return;
        if (!text(inv.name)) p.push(`${where} investor ${k + 1}: name is required text`);
        if (inv.role !== null && !INVESTOR_ROLES.includes(inv.role)) p.push(`${where} investor ${k + 1}: role must be lead, participant or null`);
        if (names.has(inv.name)) p.push(`${where}: investor ${inv.name} listed twice`);
        names.add(inv.name);
      });
    }
    // sources
    if (!Array.isArray(e.sources) || !e.sources.length) p.push(`${where}: at least one source is required`);
    else e.sources.forEach((s, k) => {
      const sp = fieldProblems(s, SOURCE, `${where} source ${k + 1}`);
      p.push(...sp);
      if (sp.length) return;
      const bad = httpsProblem(s.url);
      if (bad) p.push(`${where} source ${k + 1}: ${bad}`);
      if (!text(s.publisher)) p.push(`${where} source ${k + 1}: publisher is required text`);
      if (!isDate(s.published_on)) p.push(`${where} source ${k + 1}: published_on must be YYYY-MM-DD`);
      if (!textOrNull(s.locator)) p.push(`${where} source ${k + 1}: locator is text or null`);
      if (!textOrNull(s.title)) p.push(`${where} source ${k + 1}: title is text or null`);
    });
    if (!textOrNull(e.notes)) p.push(`${where}: notes is text or null`);
    if (!Array.isArray(e.related_paths)) p.push(`${where}: related_paths must be an array`);
    else {
      if (new Set(e.related_paths).size !== e.related_paths.length) p.push(`${where}: related_paths repeats a path`);
      for (const rp of e.related_paths) {
        if (typeof rp !== 'string' || !PATH.test(rp)) p.push(`${where}: related path ${rp} must be an internal page path such as /companies/<slug>/`);
        else if (pathExists && !pathExists(rp)) p.push(`${where}: related path ${rp} is not a page of the site`);
      }
    }
    if (!isDate(e.reviewed_on)) p.push(`${where}: reviewed_on must be YYYY-MM-DD`);
    else if (!latest || e.reviewed_on > latest) latest = e.reviewed_on;
  });
  if (latest && isDate(x.reviewed_on) && x.reviewed_on < latest) p.push(`dataset: reviewed_on ${x.reviewed_on} is earlier than an event's reviewed_on ${latest}`);
  return p;
}

// ---------- canonical form ----------
const ordered = (obj, fields) => Object.fromEntries(fields.map((k) => [k, obj[k]]));
export function canonicalEvent(e) {
  const out = ordered(e, EVENT);
  out.valuation = e.valuation === null ? null : ordered(e.valuation, VALUATION);
  out.investors = e.investors.map((i) => ordered(i, INVESTOR));
  out.sources = e.sources.map((s) => ordered(s, SOURCE));
  out.milestones = e.milestones.map((m) => ordered(m, MILESTONE));
  return out;
}
export function canonicalDataset(x) {
  const issuers = Object.fromEntries(Object.keys(x.issuers).sort().map((k) => [k, ordered(x.issuers[k], ISSUER)]));
  const events = [...x.events].sort((a, b) => a.event_id.localeCompare(b.event_id)).map(canonicalEvent);
  return { ...ordered(x, TOP), issuers, events };
}
export const serializeFunding = (x) => `${JSON.stringify(canonicalDataset(x), null, 2)}\n`;

// ---------- reading ----------
// The date of an event for ordering and for the quarterly totals: closed_on when present, otherwise announced_on.
export const eventDate = (e) => e.closed_on ?? e.announced_on;
export const quarterOf = (d) => ({ year: Number(d.slice(0, 4)), q: /^\d{4}-Q[1-4]$/.test(d) ? Number(d.slice(6)) : Math.floor((Number(d.slice(5, 7)) - 1) / 3) + 1 });
// Ordering key: the date as stored, a quarter as its first month. A month-only date sorts with its month, after the
// day-dated events of that month when newest come first; nothing is placed on an invented day.
export const dateKey = (d) => (/^\d{4}-Q[1-4]$/.test(d) ? `${d.slice(0, 4)}-${String((Number(d.slice(6)) - 1) * 3 + 1).padStart(2, '0')}` : d);
export const quarterLabel = (d) => { const { year, q } = quarterOf(d); return `${year} Q${q}`; };
export const sortEvents = (events) => [...events].sort((a, b) => dateKey(eventDate(b)).localeCompare(dateKey(eventDate(a))) || a.event_id.localeCompare(b.event_id));

// Totals of counted primary cash by currency and calendar quarter. Only events with counts_in_primary_cash true; never
// converted or merged across currencies; a total that includes an "at least" amount is itself "at least".
export function quarterlyTotals(x) {
  const groups = new Map();
  for (const e of x.events) {
    if (e.counts_in_primary_cash !== true) continue;
    const d = eventDate(e);
    const { year, q } = quarterOf(d);
    const key = `${e.currency.toLowerCase()}-${year}q${q}`;
    const g = groups.get(key) ?? { key, currency: e.currency, quarter: `${year} Q${q}`, sort: `${year}-${q}`, total: 0, at_least: false, events: [] };
    g.total = Math.round((g.total + e.amount) * 100) / 100;
    g.at_least ||= e.amount_qualifier === 'at_least';
    g.events.push(e.event_id);
    groups.set(key, g);
  }
  return [...groups.values()]
    .map((g) => ({ ...g, events: g.events.sort() }))
    .sort((a, b) => a.currency.localeCompare(b.currency) || a.sort.localeCompare(b.sort))
    .map(({ sort, ...g }) => g);
}
export const totalsCurrencies = (totals) => [...new Set(totals.map((t) => t.currency))];

// Why an event is not in the primary-cash totals (null when it is counted).
export function exclusionReason(e) {
  if (e.counts_in_primary_cash === true) return null;
  if (e.event_type !== 'primary_equity') return `${TYPE_LABEL[e.event_type]}: listed, never summed into primary cash`;
  if (e.status !== 'closed') return `Status ${STATUS_LABEL[e.status].toLowerCase()}, not closed`;
  if (e.amount === null) return 'Amount not disclosed';
  if (e.amount_basis === 'cumulative') return 'Cumulative amount: kept for reference, never counted';
  if (e.amount_basis === null) return 'Not stated as an incremental amount';
  if (!['exact', 'at_least'].includes(e.amount_qualifier)) return `Amount is ${QUALIFIER_LABEL[e.amount_qualifier]} a figure, not a minimum`;
  return 'Not marked as counted (another event of the same round is counted, or the review left it out)';
}
export function excludedGroups(x) {
  return EXCLUDED_GROUPS.map(([type, label]) => ({ type, label, events: sortEvents(x.events.filter((e) => e.event_type === type && e.counts_in_primary_cash !== true)) })).filter((g) => g.events.length);
}

// Exact conversion of a figure given in millions ("6099.3222") to units (6099322200) with decimal-string arithmetic,
// never floating-point multiplication. At most six decimals; the result must be a safe integer.
export function millionsToUnits(v) {
  const s = String(v).trim();
  if (!/^\d+(?:\.\d{1,6})?$/.test(s)) throw new Error(`not a plain decimal figure in millions: ${v}`);
  const [int, frac = ''] = s.split('.');
  const units = BigInt(int) * 1000000n + BigInt(frac.padEnd(6, '0'));
  if (units > BigInt(Number.MAX_SAFE_INTEGER)) throw new Error(`figure too large: ${v}`);
  return Number(units);
}

// Pages of a checked-out site: a current page, not a redirect or a retired address.
export function sitePathExists(base = root) {
  return (p) => {
    const f = new URL(`${p.slice(1)}index.html`, base);
    if (!existsSync(f)) return false;
    const html = readFileSync(f, 'utf8');
    return !/http-equiv="refresh"/i.test(html) && !html.includes('<h1>No longer in the public catalogue</h1>');
  };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const raw = readFileSync(new URL(FUNDING_FILE, root), 'utf8');
  const x = JSON.parse(raw);
  const problems = fundingProblems(x, { pathExists: sitePathExists() });
  if (!problems.length && serializeFunding(x) !== raw) problems.push(`${FUNDING_FILE} is not in canonical form (write it with tools/funding-import.mjs)`);
  if (problems.length) { console.error(`Humanoid Funding Tracker is invalid:\n- ${problems.join('\n- ')}`); process.exit(1); }
  const totals = quarterlyTotals(x);
  console.log(`funding tracker ok: ${x.events.length} events, ${Object.keys(x.issuers).length} issuers, ${x.events.filter((e) => e.counts_in_primary_cash).length} counted in ${totals.length} currency-quarters (${totalsCurrencies(totals).join(', ') || 'none'}), reviewed ${x.reviewed_on ?? 'not yet'}`);
}
