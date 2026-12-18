#!/usr/bin/env node
// Documented Humanoid Exposure (Javier, 3 Dec 2026): the reviewed public reading of how 16 listed companies relate to
// humanoid robots, keyed by exact security (data/investment/humanoid-exposure.json, reviewed 2026-12-18). Each
// relationship carries its role, programme or counterparty, stage as the source reports it, the economic scope the
// source discloses (null when it discloses none) and its dated sources. Statuses are as reported: not verified, no
// score. Rendered on each company profile (#humanoid-exposure) and as a compact summary in the /investment/ comparator.
//   node tools/humanoid-exposure.mjs --check
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = new URL('../', import.meta.url);
export const EXPOSURE_FILE = 'data/investment/humanoid-exposure.json';
export const readExposure = (file = new URL(EXPOSURE_FILE, root)) => JSON.parse(readFileSync(file, 'utf8'));

export const EXPOSURE_SECURITIES = ['NASDAQ:AGLT', 'ETR:SHA0', 'NASDAQ:TSLA', 'HKG:9880', 'NASDAQ:NVDA', 'KRX:005380', 'STO:HEXA-B', 'NYSE:GXO', 'NYSE:JBL', 'NASDAQ:GOOGL', 'NYSE:DE', 'NYSE:XPEV', 'SHA:688836', 'ETR:SIE', 'HKG:1810', 'BIT:STMMI'];
export const EXPOSURE_RELATIONSHIPS = 22;
export const EXPOSURE_SOURCES = 21;
export const ROLES = ['manufacturer', 'minority investor', 'investor', 'customer/operator', 'component supplier', 'technology supplier', 'manufacturing partner'];
// The comparator keeps the stage distinctions of the sources: each relationship's stage, as reported, in one group.
export const STAGE_GROUPS = {
  commercial_operation: 'commercial operation reported',
  in_use: 'in use reported',
  conditional_orders: 'conditional orders reported',
  production: 'production reported',
  deliveries: 'deliveries reported',
  pilot_completed: 'completed pilot reported',
  proof_of_concept: 'proof of concept reported',
  investment: 'investment reported',
  planned_announced: 'planned/announced',
};
export const NOT_DISCLOSED = 'not disclosed in the cited source';
const TOP = ['schema_version', 'title', 'reviewed_on', 'note', 'securities', 'relationships', 'sources'];
const SECURITY = ['slug', 'relationships'];
const RELATIONSHIP = ['id', 'security', 'role', 'counterparty', 'stage', 'stage_group', 'economic_scope', 'limits', 'sources'];
const SOURCE = ['key', 'publisher', 'date', 'locator', 'url'];
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const text = (v) => typeof v === 'string' && v.trim() === v && v.length > 0 && !/[<>]/.test(v);

export function exposureProblems(x) {
  const p = [];
  if (!x || typeof x !== 'object') return ['not an object'];
  if (!same(Object.keys(x), TOP)) p.push(`top-level fields must be exactly ${TOP.join(', ')}`);
  if (x.schema_version !== 1) p.push('schema_version must be 1');
  if (x.reviewed_on !== '2026-12-18') p.push('reviewed_on must be 2026-12-18');
  if (!text(x.title) || !text(x.note)) p.push('title and note are required');
  const secs = x.securities ?? {};
  if (!same(Object.keys(secs), EXPOSURE_SECURITIES)) p.push(`securities must be exactly ${EXPOSURE_SECURITIES.join(', ')}`);
  const sources = Array.isArray(x.sources) ? x.sources : [];
  if (sources.length !== EXPOSURE_SOURCES) p.push(`${EXPOSURE_SOURCES} sources required, found ${sources.length}`);
  const keys = new Set();
  for (const s of sources) {
    if (!same(Object.keys(s), SOURCE)) { p.push(`source ${s.key}: fields must be exactly ${SOURCE.join(', ')}`); continue; }
    if (!/^[A-Z]$/.test(s.key) || keys.has(s.key)) p.push(`source ${s.key}: key must be one unique capital letter`);
    keys.add(s.key);
    if (!text(s.publisher)) p.push(`source ${s.key}: publisher required`);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(s.date ?? '')) p.push(`source ${s.key}: date must be YYYY-MM-DD`);
    if (s.locator !== null && !text(s.locator)) p.push(`source ${s.key}: locator is text or null`);
    let u = null;
    try { u = new URL(s.url); } catch { /* reported below */ }
    if (!u || u.protocol !== 'https:' || u.username || u.password || s.url !== s.url.trim()) p.push(`source ${s.key}: https URL without credentials required`);
  }
  const rels = Array.isArray(x.relationships) ? x.relationships : [];
  if (rels.length !== EXPOSURE_RELATIONSHIPS) p.push(`${EXPOSURE_RELATIONSHIPS} relationships required, found ${rels.length}`);
  const used = new Set();
  rels.forEach((r, i) => {
    const id = r.id;
    if (!same(Object.keys(r), RELATIONSHIP)) { p.push(`relationship ${id}: fields must be exactly ${RELATIONSHIP.join(', ')}`); return; }
    if (id !== i + 1) p.push(`relationship ${id}: ids run 1 to ${EXPOSURE_RELATIONSHIPS} in order`);
    if (!secs[r.security]) p.push(`relationship ${id}: unknown security ${r.security}`);
    else if (!secs[r.security].relationships?.includes(id)) p.push(`relationship ${id}: not listed under ${r.security}`);
    if (!ROLES.includes(r.role)) p.push(`relationship ${id}: role ${r.role} outside the vocabulary`);
    if (!Object.hasOwn(STAGE_GROUPS, r.stage_group)) p.push(`relationship ${id}: stage group ${r.stage_group} outside the vocabulary`);
    if (!text(r.counterparty) || !text(r.stage)) p.push(`relationship ${id}: counterparty and stage required`);
    if (r.economic_scope !== null && !text(r.economic_scope)) p.push(`relationship ${id}: economic scope is text or null`);
    if (r.limits !== null && !text(r.limits)) p.push(`relationship ${id}: limits are text or null`);
    if (!Array.isArray(r.sources) || !r.sources.length) p.push(`relationship ${id}: at least one source`);
    for (const k of r.sources ?? []) { if (!keys.has(k)) p.push(`relationship ${id}: source ${k} does not resolve`); used.add(k); }
  });
  for (const [key, s] of Object.entries(secs)) {
    if (!same(Object.keys(s), SECURITY)) p.push(`${key}: fields must be exactly ${SECURITY.join(', ')}`);
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(s.slug ?? '')) p.push(`${key}: invalid slug`);
    for (const id of s.relationships ?? []) if (rels[id - 1]?.security !== key) p.push(`${key}: relationship ${id} belongs elsewhere`);
  }
  for (const k of keys) if (!used.has(k)) p.push(`source ${k} is cited by no relationship`);
  return p;
}

export function exposureIndex(x) {
  const src = new Map(x.sources.map((s) => [s.key, s]));
  const of = (key) => (x.securities[key]?.relationships ?? []).map((id) => x.relationships[id - 1]);
  return { src, of, path: (key) => (x.securities[key] ? `/companies/${x.securities[key].slug}/` : null) };
}
export const roleLabel = (r) => r.charAt(0).toUpperCase() + r.slice(1);

// The comparator's summary, inline in /investment/ (no request): per security, its profile anchor and, per
// relationship, its role, stage group, disclosed economic scope (null when the source discloses none) and stated
// limits, as the reviewed reading gives them, and its id (the card anchor #humanoid-exposure-<id> with its dated sources). A security not in the file is "Not yet reviewed" in the page.
export function exposureSummary(x) {
  const ix = exposureIndex(x);
  const securities = {};
  for (const key of Object.keys(x.securities)) {
    securities[key] = { href: `${ix.path(key)}#humanoid-exposure`, items: ix.of(key).map((r) => [roleLabel(r.role), STAGE_GROUPS[r.stage_group], r.economic_scope, r.limits, r.id]) };
  }
  return { reviewed_on: x.reviewed_on, securities };
}
export const exposureSummaryJson = (x) => JSON.stringify(exposureSummary(x)).replace(/</g, '\\u003c');

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const problems = exposureProblems(readExposure());
  if (problems.length) { console.error(`Documented Humanoid Exposure is invalid:\n- ${problems.join('\n- ')}`); process.exit(1); }
  console.log(`humanoid exposure ok: ${EXPOSURE_SECURITIES.length} securities, ${EXPOSURE_RELATIONSHIPS} relationships, ${EXPOSURE_SOURCES} sources, reviewed 2026-12-18`);
}
