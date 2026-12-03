#!/usr/bin/env node
// ETF Holdings & Overlap, exact-date comparison groups (Javier and Codex, 3 Dec 2026). A group compares 2 funds or more of
// the reviewed fund register (tools/etf-overlap-schema2.mjs, FUND_REGISTRY), up to all of it, on one issuer-reported holdings date: every fund's issuer file states
// that date, so no figure of a group mixes dates. Groups sit beside the weekly four-fund cross and never replace it: they
// never become the comparator's active view and never feed the weights on company profiles.
//
// Storage, all public and derived (the issuer files and the private audit stay outside Git):
//   data/investment/etf-overlap/groups/index.json             {schema_version: 1, groups: [{as_of, group_id, funds, file, sha256}]}
//   data/investment/etf-overlap/groups/<as_of>/<group_id>.json one schema 3 snapshot per group (tools/etf-overlap-build.mjs)
// group_id is the funds' tickers in register order, lower case, joined by hyphens. Entries are sorted by as_of, then
// group_id; (as_of, group_id) is unique.
//
// Rules, all enforced here and in CI:
// - Immutable. A published group is never rewritten or removed: the same (as_of, group_id) with other bytes is refused,
//   and the identical payload again changes nothing. Several groups of different funds may share a date, and a group may
//   carry a date earlier than other groups (no group is an active view that a date could move).
// - One date per group. Every fund's holdings_as_of is the group's as_of, with the place the issuer's file states it.
// - One fact per fund and date. A fund shown on one date in two groups (or in a group and the weekly cut of that date)
//   has the same issuer file, totals, weight by role and five largest positions in both; a pair shown twice on one date
//   has the same overlap and shared securities; a security classified twice on one date has the same source. A fund's
//   issuer file reused under another date is a stale file and is refused.
// - One writer at a time, with the lock, stale-plan refusal and atomic writes of tools/etf-overlap-history.mjs (the
//   snapshot first, the index last).
// - Frozen. Compared with a base commit, every group listed there keeps its entry and its bytes.
//   node tools/etf-overlap-groups.mjs append --snapshot <file.json> --sha256 <hex> [--dir <groups dir>] [--dry-run] [--break-stale-lock]
//   node tools/etf-overlap-groups.mjs --check [--base <git ref>] [--dir <groups dir>]
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import {
  ETF2_DIR, etf2Dir, etf3Problems, groupFundsProblems, groupIdOf, isFixtureDir, liveCatalogue, pairId, readEtf2Index, serializeEtf2, sha256,
} from './etf-overlap-schema2.mjs';
import { withDirLock } from './etf-overlap-history.mjs';

const root = new URL('../', import.meta.url);
const rootPath = fileURLToPath(root);
const clean = (dir) => dir.replace(/\/+$/, '');
const dirUrl = (dir) => new URL(`${clean(dir)}/`, root);
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const isDate = (v) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`)) && new Date(`${v}T00:00:00Z`).toISOString().startsWith(v);

// The groups directory of a snapshot directory (data/investment/etf-overlap → data/investment/etf-overlap/groups; a
// fixture directory has its own).
export const groupsDirOf = (dir = etf2Dir()) => `${clean(dir)}/groups`;
export const GROUPS_DIR = groupsDirOf(ETF2_DIR);
// The snapshot directory a groups directory belongs to (for the weekly cut of the same date).
const parentOf = (gdir) => clean(gdir).replace(/\/groups$/, '');
const fixtureGroups = (gdir) => isFixtureDir(parentOf(gdir));
export const groupFile = (asOf, groupId) => `${asOf}/${groupId}.json`;
export const groupPath = (asOf, groupId) => `/investment/etf-overlap/groups/${asOf}/${groupId}/`;
export const groupDataPath = (asOf, groupId, gdir = GROUPS_DIR) => `/${clean(gdir)}/${groupFile(asOf, groupId)}`;
export const INDEX_FIELDS = ['schema_version', 'groups'];
export const INDEX_ENTRY = ['as_of', 'group_id', 'funds', 'file', 'sha256'];
const cmpEntry = (a, b) => (a.as_of === b.as_of ? (a.group_id < b.group_id ? -1 : a.group_id > b.group_id ? 1 : 0) : a.as_of < b.as_of ? -1 : 1);

const serializeIndex = (index) => `${JSON.stringify(index, null, 2)}\n`;
function readIndexRaw(gdir) {
  const f = new URL('index.json', dirUrl(gdir));
  return existsSync(f) ? readFileSync(f, 'utf8') : '';
}
const parseIndex = (raw) => (raw.trim() ? JSON.parse(raw) : { schema_version: 1, groups: [] });

function fieldProblems(obj, fields, where) {
  if (!isObj(obj)) return [`${where}: must be an object`];
  const p = [];
  for (const k of Object.keys(obj)) if (!fields.includes(k)) p.push(`${where}: unknown field ${k}`);
  for (const k of fields) if (!Object.hasOwn(obj, k)) p.push(`${where}: missing field ${k}`);
  return p;
}

export function groupsIndexProblems(index) {
  const p = fieldProblems(index, INDEX_FIELDS, 'groups index');
  if (!isObj(index)) return p;
  if (index.schema_version !== 1) p.push('groups index: schema_version must be 1');
  if (!Array.isArray(index.groups)) return [...p, 'groups index: groups must be a list'];
  index.groups.forEach((g, i) => {
    const where = `groups index entry ${i + 1}`;
    p.push(...fieldProblems(g, INDEX_ENTRY, where));
    if (!isObj(g)) return;
    if (!isDate(g.as_of)) p.push(`${where}: as_of must be a date`);
    const fp = groupFundsProblems(g.funds);
    p.push(...fp.map((e) => `${where}: ${e}`));
    if (!fp.length && g.group_id !== groupIdOf(g.funds)) p.push(`${where}: group_id must be ${groupIdOf(g.funds)}`);
    if (g.file !== groupFile(g.as_of, g.group_id)) p.push(`${where}: file must be <as_of>/<group_id>.json`);
    if (!/^[a-f0-9]{64}$/.test(g.sha256 ?? '')) p.push(`${where}: sha256 must be lower-case hex`);
    if (i && isObj(index.groups[i - 1]) && cmpEntry(index.groups[i - 1], g) >= 0) p.push(`${where}: groups in ascending order of as_of, then group_id, each (as_of, group_id) once`);
  });
  return p;
}

// A group snapshot in its directory: schema 3, canonical bytes, its file named after its date and id, no fixture text
// in the real directory. live: also checked against today's catalogue (a new candidate only; see etf2RepositoryProblems).
export function groupRepositoryProblems(g, { live = true, catalogue = null } = {}) {
  const cat = live ? (catalogue ?? liveCatalogue()) : null;
  const p = etf3Problems(g.x, cat ? { deskKeys: cat.deskKeys, isinOf: g.fixture ? () => null : cat.isinOf } : {});
  if (serializeEtf2(g.x) !== g.raw) p.push('not in canonical form (JSON, two-space indent, final newline)');
  if (`${clean(g.dir)}/${groupFile(g.x?.as_of, g.x?.group_id)}` !== g.file) p.push(`${g.file}: the file must be <as_of>/<group_id>.json of its own as_of and group_id`);
  if (!g.fixture && /example\.(com|org)|\bfixture\b|synthetic/i.test(g.raw)) p.push(`${g.file}: holds fixture or synthetic text`);
  return p;
}

// The weekly four-fund cuts of the parent directory, by date (for the one-fact-per-fund-and-date rule).
function weeklyCuts(gdir) {
  const dir = parentOf(gdir);
  const got = readEtf2Index(dir);
  if (!got || !Array.isArray(got.index?.snapshots)) return new Map();
  return new Map(got.index.snapshots.flatMap((e) => {
    const f = new URL(e.file, dirUrl(dir));
    return existsSync(f) ? [[e.as_of, JSON.parse(readFileSync(f, 'utf8'))]] : [];
  }));
}

// The facts of a fund that must agree wherever it is shown on one date.
const FUND_FACTS = ['holdings_sha256', 'published_decimals', 'stats', 'category_u', 'top_five'];
const fundFacts = (fd) => JSON.stringify(Object.fromEntries(FUND_FACTS.map((k) => [k, fd?.[k]])));
const pairFacts = (q) => JSON.stringify({ overlap_u: q.overlap_u, shared_count: q.shared_count, rounding_bound_u: q.rounding_bound_u, shared: q.shared });
const sourceFacts = (s) => JSON.stringify({ label: s.label, category: s.category, url: s.url, locator: s.locator });

// One fact per fund, pair and classified security on each date, across the groups (and the weekly cut of that date);
// and no issuer file reused under another date. snapshots: [{ name, x }], groups and weekly cuts alike.
export function crossGroupProblems(snapshots) {
  const p = [];
  const fund = new Map(); // date|fund → { name, facts }
  const pair = new Map(); // date|pair → { name, facts }
  const source = new Map(); // date|key → { name, facts }
  const fileDate = new Map(); // fund|holdings_sha256 → { name, as_of }
  const agree = (map, key, name, facts, what) => {
    const prev = map.get(key);
    if (prev && prev.facts !== facts) p.push(`${what} differs between ${prev.name} and ${name}; one fact per date`);
    if (!prev) map.set(key, { name, facts });
  };
  for (const { name, x } of snapshots) {
    if (!isObj(x?.funds)) continue;
    for (const [f, fd] of Object.entries(x.funds)) {
      agree(fund, `${x.as_of}|${f}`, name, fundFacts(fd), `${f} on ${x.as_of}`);
      const k = `${f}|${fd?.holdings_sha256}`;
      const seen = fileDate.get(k);
      if (seen && seen.as_of !== x.as_of) p.push(`${f}: the issuer file of ${name} (${x.as_of}) has the SHA-256 of ${seen.name} (${seen.as_of}); a fund still at another holdings date is a stale file`);
      if (!seen) fileDate.set(k, { name, as_of: x.as_of });
    }
    for (const q of Array.isArray(x.pairs) ? x.pairs : []) agree(pair, `${x.as_of}|${pairId(q.funds)}`, name, pairFacts(q), `the pair ${q.funds.join('–')} on ${x.as_of}`);
    for (const s of Array.isArray(x.classification_sources) ? x.classification_sources : []) agree(source, `${x.as_of}|${s.isin ?? `FIGI ${s.figi}`}`, name, sourceFacts(s), `the classification of ${s.isin ?? `FIGI ${s.figi}`} on ${x.as_of}`);
  }
  return p;
}

// Every group listed in a groups directory: index, digests, canonical form, schema 3, and the one-fact rule across the
// groups and the weekly cuts of the parent directory. Independent of later catalogue edits (live: false).
export function groupsDirectoryProblems(gdir = groupsDirOf()) {
  const raw = readIndexRaw(gdir);
  if (!raw.trim()) return [];
  let index;
  try { index = JSON.parse(raw); } catch (e) { return [`${clean(gdir)}/index.json: not JSON (${e.message})`]; }
  const p = groupsIndexProblems(index).map((e) => `${clean(gdir)}/index.json: ${e}`);
  if (p.length) return p;
  if (serializeIndex(index) !== raw) p.push(`${clean(gdir)}/index.json: not in canonical form`);
  const snaps = [];
  for (const e of index.groups) {
    const f = new URL(e.file, dirUrl(gdir));
    const file = `${clean(gdir)}/${e.file}`;
    if (!existsSync(f)) { p.push(`${file}: listed but missing`); continue; }
    const text = readFileSync(f, 'utf8');
    if (sha256(text) !== e.sha256) { p.push(`${file}: SHA-256 differs from its index entry`); continue; }
    let x;
    try { x = JSON.parse(text); } catch (err) { p.push(`${file}: not JSON (${err.message})`); continue; }
    if (x.as_of !== e.as_of || x.group_id !== e.group_id) p.push(`${file}: as_of ${x.as_of} and group_id ${x.group_id} differ from its index entry`);
    if (JSON.stringify(isObj(x.funds) ? Object.keys(x.funds) : []) !== JSON.stringify(e.funds)) p.push(`${file}: its funds differ from its index entry`);
    p.push(...groupRepositoryProblems({ x, raw: text, file, dir: clean(gdir), fixture: fixtureGroups(gdir) }, { live: false }).map((m) => `${e.file}: ${m}`));
    snaps.push({ name: `group ${e.file}`, x });
  }
  // The weekly cuts first, so that every problem names the group that disagrees with them.
  p.push(...crossGroupProblems([...[...weeklyCuts(gdir)].map(([d, x]) => ({ name: `the four-fund cut of ${d}`, x })), ...snaps]));
  return p;
}

// Every listed group, oldest date first, each read and checked. Throws on any problem (the build stops rather than show
// a partial or inconsistent set).
export function readGroups(gdir = groupsDirOf()) {
  const problems = groupsDirectoryProblems(gdir);
  if (problems.length) throw new Error(`${clean(gdir)}: ${problems.join('; ')}`);
  return parseIndex(readIndexRaw(gdir)).groups.map((e) => {
    const raw = readFileSync(new URL(e.file, dirUrl(gdir)), 'utf8');
    return { as_of: e.as_of, group_id: e.group_id, funds: e.funds, sha256: e.sha256, file: `${clean(gdir)}/${e.file}`, raw, x: JSON.parse(raw) };
  });
}

// The groups index with this snapshot's entry, in sorted place; unchanged when the same bytes are listed. A listed
// (as_of, group_id) with other bytes is refused.
export function nextGroupsIndex(indexRaw, raw, x) {
  const index = parseIndex(indexRaw ?? '');
  const entry = { as_of: x.as_of, group_id: x.group_id, funds: Object.keys(x.funds), file: groupFile(x.as_of, x.group_id), sha256: sha256(raw) };
  const listed = index.groups.find((g) => g.as_of === x.as_of && g.group_id === x.group_id);
  if (listed && listed.sha256 !== entry.sha256) throw new Error(`${x.as_of} ${x.group_id} is already published with SHA-256 ${listed.sha256}; a published group is never rewritten`);
  if (listed) return serializeIndex(index);
  return serializeIndex({ schema_version: 1, groups: [...index.groups, entry].sort(cmpEntry) });
}

// What adding this group payload would do: 'append', 'unchanged', or refused with every reason.
export function planGroupAppend({ dir = GROUPS_DIR, raw, given, catalogue = null }) {
  const p = [];
  if (typeof raw !== 'string' || !raw) return { action: 'refuse', problems: ['no payload'] };
  const digest = sha256(raw);
  if (!/^[a-f0-9]{64}$/.test(given ?? '')) p.push('the SHA-256 that comes with the payload must be 64 lower-case hex digits');
  else if (given !== digest) p.push(`the payload's SHA-256 is ${digest}, not the ${given} that came with it`);
  let x;
  try { x = JSON.parse(raw); } catch (e) { return { action: 'refuse', problems: [...p, `not JSON: ${e.message}`] }; }
  if (serializeEtf2(x) !== raw) p.push('not in canonical form (JSON, two-space indent, final newline)');
  const schema = etf3Problems(x);
  if (schema.length) return { action: 'refuse', problems: [...p, ...schema.map((e) => `schema 3: ${e}`)] };
  const file = `${clean(dir)}/${groupFile(x.as_of, x.group_id)}`;
  p.push(...groupRepositoryProblems({ x, raw, file, dir: clean(dir), fixture: fixtureGroups(dir) }, { live: true, catalogue }));

  const indexRaw = readIndexRaw(dir);
  const index = parseIndex(indexRaw);
  const ip = indexRaw.trim() ? groupsIndexProblems(index) : [];
  if (ip.length) return { action: 'refuse', problems: [...p, ...ip.map((e) => `${clean(dir)}/index.json: ${e}`)] };
  const listed = index.groups.find((g) => g.as_of === x.as_of && g.group_id === x.group_id);
  if (listed) {
    if (listed.sha256 === digest && !p.length) return { action: 'unchanged', as_of: x.as_of, group_id: x.group_id, sha256: digest, x };
    if (listed.sha256 !== digest) p.push(`${x.as_of} ${x.group_id} is already published with SHA-256 ${listed.sha256}; a published group is never rewritten`);
    return { action: 'refuse', problems: p };
  }
  const target = new URL(groupFile(x.as_of, x.group_id), dirUrl(dir));
  if (existsSync(target) && readFileSync(target, 'utf8') !== raw) p.push(`${file} exists, unlisted and with other bytes; remove it in a reviewed change before adding`);
  // One fact per fund, pair and security on each date, with the listed groups and the weekly cuts; no stale issuer file.
  const others = index.groups.map((g) => {
    const f = new URL(g.file, dirUrl(dir));
    return existsSync(f) ? { name: `group ${g.file}`, x: JSON.parse(readFileSync(f, 'utf8')) } : null;
  });
  if (others.includes(null)) p.push(`${clean(dir)}/index.json lists a group whose file is missing`);
  const weekly = [...weeklyCuts(dir)].map(([d, w]) => ({ name: `the four-fund cut of ${d}`, x: w }));
  p.push(...crossGroupProblems([...weekly, ...others.filter(Boolean), { name: `the new group ${x.as_of} ${x.group_id}`, x }]).filter((e) => e.includes('the new group')));
  if (p.length) return { action: 'refuse', problems: p };
  return { action: 'append', as_of: x.as_of, group_id: x.group_id, sha256: digest, x, indexRaw: nextGroupsIndex(indexRaw, raw, x), baseIndexRaw: indexRaw };
}

// Write a planned group: the snapshot first, then the index, each atomically; a stale plan is refused before each.
export function writeGroupAppend(plan, dir = GROUPS_DIR) {
  if (plan.action !== 'append') throw new Error(`nothing to write (${plan.action})`);
  const stale = () => {
    if (readIndexRaw(dir) !== plan.baseIndexRaw) throw new Error(`${clean(dir)}/index.json changed since this group (${plan.as_of} ${plan.group_id}) was planned; plan it again`);
  };
  const atomic = (name, text) => {
    const target = new URL(name, dirUrl(dir));
    mkdirSync(new URL('./', target), { recursive: true });
    const tmp = new URL(`${name.replace(/[^/]+$/, '')}.${name.split('/').pop()}.tmp-${process.pid}`, dirUrl(dir));
    writeFileSync(tmp, text);
    renameSync(tmp, target);
  };
  stale();
  atomic(groupFile(plan.as_of, plan.group_id), serializeEtf2(plan.x));
  stale();
  atomic('index.json', plan.indexRaw);
}

// The whole addition under the groups directory's lock: the listed groups first, then the plan, then the writes.
export function appendGroup({ dir = GROUPS_DIR, raw, given, dryRun = false, breakStale = false, catalogue = null }) {
  mkdirSync(dirUrl(dir), { recursive: true });
  return withDirLock(clean(dir), () => {
    const existing = groupsDirectoryProblems(clean(dir));
    if (existing.length) return { action: 'refuse', problems: existing.map((e) => `the published groups do not validate: ${e}`) };
    const plan = planGroupAppend({ dir, raw, given, catalogue });
    if (plan.action === 'append' && !dryRun) writeGroupAppend(plan, dir);
    return plan;
  }, { breakStale });
}

// ---------- immutability ----------
const git = (args) => execFileSync('git', args, { cwd: rootPath, stdio: ['ignore', 'pipe', 'ignore'] }).toString();
const atGit = (base, path) => { try { return git(['show', `${base}:${path}`]); } catch { return null; } };
// Every group listed at the base commit is still listed with the same entry, and its file keeps its bytes.
// readBase(path): the text of a path at the base, or null (tests replace git with a map).
export function groupsImmutabilityProblems({ base = null, dir = GROUPS_DIR, readBase = null } = {}) {
  const p = [];
  const warn = [];
  if (!base) return { problems: p, warnings: warn };
  if (!readBase) {
    try { git(['cat-file', '-e', `${base}^{commit}`]); } catch { warn.push(`base ${base} is not available; the groups were not compared with it`); return { problems: p, warnings: warn }; }
  }
  const atBase = readBase ?? ((path) => atGit(base, path));
  const baseRaw = atBase(`${clean(dir)}/index.json`);
  const baseIndex = baseRaw && baseRaw.trim() ? JSON.parse(baseRaw) : { groups: [] };
  const now = parseIndex(readIndexRaw(dir));
  for (const e of baseIndex.groups) {
    const cur = now.groups.find((g) => g.as_of === e.as_of && g.group_id === e.group_id);
    if (!cur || JSON.stringify(cur) !== JSON.stringify(e)) p.push(`group ${e.as_of} ${e.group_id} of ${base} was changed or removed`);
    const before = atBase(`${clean(dir)}/${e.file}`);
    const f = new URL(e.file, dirUrl(dir));
    if (before !== null && (!existsSync(f) || readFileSync(f, 'utf8') !== before)) p.push(`${clean(dir)}/${e.file} differs from ${base}`);
  }
  return { problems: p, warnings: warn };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const opt = (n) => (args.includes(n) ? args[args.indexOf(n) + 1] : null);
  const dir = opt('--dir') ?? groupsDirOf();
  const fail = (msg) => { console.error(msg); process.exit(1); };
  if (args[0] === 'append') {
    const file = opt('--snapshot');
    if (!file) fail('usage: append --snapshot <file.json> --sha256 <hex> [--dir <groups dir>] [--dry-run] [--break-stale-lock]');
    const dryRun = args.includes('--dry-run');
    let plan;
    try { plan = appendGroup({ dir, raw: readFileSync(file, 'utf8'), given: opt('--sha256'), dryRun, breakStale: args.includes('--break-stale-lock') }); } catch (e) { fail(e.message); }
    if (plan.action === 'refuse') fail(`the group is refused; nothing was written:\n- ${plan.problems.join('\n- ')}`);
    if (plan.action === 'unchanged') { console.log(`${plan.as_of} ${plan.group_id} is already published with SHA-256 ${plan.sha256}; nothing to do`); process.exit(0); }
    if (dryRun) { console.log(`would add ${plan.as_of} ${plan.group_id} (SHA-256 ${plan.sha256}) to ${dir}/index.json`); process.exit(0); }
    const after = groupsDirectoryProblems(dir);
    if (after.length) fail(`added, but the groups no longer validate (revert the two files):\n- ${after.join('\n- ')}`);
    console.log(`added ${plan.as_of} ${plan.group_id} (SHA-256 ${plan.sha256}) to ${dir}/index.json. Then: node tools/build-pages.mjs and node tools/build-site.mjs`);
  } else if (args.includes('--check')) {
    const problems = groupsDirectoryProblems(dir);
    const imm = groupsImmutabilityProblems({ base: opt('--base'), dir });
    problems.push(...imm.problems);
    if (problems.length) fail(`ETF groups are invalid:\n- ${problems.join('\n- ')}`);
    for (const w of imm.warnings) console.warn(`warning: ${w}`);
    const gs = readGroups(dir);
    console.log(`ETF groups ok: ${gs.length} exact-date group${gs.length === 1 ? '' : 's'}${gs.length ? ` (${gs.map((g) => `${g.as_of} ${g.group_id}`).join(', ')})` : ''}${opt('--base') && !imm.warnings.length ? `; unchanged against ${opt('--base')}` : ''}`);
  } else fail('usage: append --snapshot <file.json> --sha256 <hex> [--dir <groups dir>] [--dry-run] | --check [--base <ref>] [--dir <groups dir>]');
}
