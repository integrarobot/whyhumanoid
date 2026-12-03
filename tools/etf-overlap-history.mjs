#!/usr/bin/env node
// ETF Holdings & Overlap, weekly history of the four-fund cross (Javier, 3 Dec 2026). The history is the index of
// data/investment/etf-overlap/ (schema_version 1: one entry per published cut, {as_of, file, sha256}, in ascending
// as_of order) and one immutable schema 2 snapshot per entry (tools/etf-overlap-schema2.mjs). Nothing else is stored:
// the dated pages, the date list and the change between consecutive cuts are derived from those files at build time.
//
// Rules, all enforced here and in CI:
// - Append only. A published cut is never rewritten: the same date with other bytes is refused, and so is any date
//   that is not later than the newest published cut (no backdating of the active view). Appending the identical
//   payload again changes nothing (idempotent).
// - Complete batches only. A cut is a validated schema 2 snapshot of all four funds at one common close; a fund whose
//   issuer file has the same SHA-256 as in an earlier cut is a stale file under a new date and is refused, so a week in
//   which one issuer still returns its previous close never becomes a cut.
// - Atomic activation. The snapshot file is written first and the index last (each through a temporary file renamed
//   into place), and the newest index entry is the active view: the comparator never points at a missing or partial file.
// - One writer at a time. An append holds an exclusive lock file in the directory (.append.lock, created with O_EXCL)
//   while it checks the existing history and its digests, plans and writes; a plan made on another state of the index
//   is refused before anything is renamed into place. A lock left by a process that died is removed only on request
//   (--break-stale-lock), and only when that process ran on this host and is gone.
// - Catalogue edits never invalidate history. Every listed cut, the newest included, is checked for its bytes, digest,
//   canonical form and schema only; today's catalogue (desk keys and the ISIN recorded for each) is checked strongly on a
//   new candidate. On today's pages a profile link or badge is shown only while its key is still a desk security whose
//   recorded ISIN, if any, is the cut's; otherwise the cut shows the security by its own label.
// - Frozen history. Compared with a base commit, every earlier index entry and its file stay byte for byte, and the
//   two-fund archive (data/investment/etf-overlap.json, schema 1) never changes. The cuts already published when this
//   rule was introduced are also pinned below, so the check holds without a base too.
//
// The input is the derived public snapshot only (built by tools/etf-overlap-build.mjs from the private audit outside
// Git) and its SHA-256; issuer files are never fetched or stored here.
//   node tools/etf-overlap-history.mjs append --snapshot <file.json> --sha256 <hex> [--dir <dir>] [--dry-run] [--break-stale-lock]
//   node tools/etf-overlap-history.mjs --check [--base <git ref>] [--dir <dir>]
import { execFileSync } from 'node:child_process';
import { closeSync, existsSync, openSync, readFileSync, renameSync, unlinkSync, writeFileSync, writeSync } from 'node:fs';
import { hostname } from 'node:os';
import { fileURLToPath } from 'node:url';
import { ETF_FILE } from './etf-overlap.mjs';
import {
  CATEGORIES2, ETF2_DIR, FUNDS4, PAIRS4, etf2DirectoryProblems, etf2Problems, etf2RepositoryProblems, indexProblems, isFixtureDir, liveCatalogue, pairId, serializeEtf2, sha256,
} from './etf-overlap-schema2.mjs';

const root = new URL('../', import.meta.url);
const rootPath = fileURLToPath(root);
const CATEGORY_IDS = CATEGORIES2.map((c) => c.id);
const dirUrl = (dir) => new URL(`${dir.replace(/\/+$/, '')}/`, root);
const clean = (dir) => dir.replace(/\/+$/, '');

// Published before the append-only rule; never to change.
export const FROZEN = {
  schema1: { file: ETF_FILE, sha256: '2a32b6a6a3d8352c09996d80fe0a7a6e42c3af273a348d32a02242b623de94ab' },
  snapshots: { '2026-12-01': '9f3e4dbe9342bb33d968731b44953c5945c2008f506f2c57d8defa27f52427a8' },
};

// Addresses: the history page, one page per four-fund cut (its own namespace, so a cut can never take the address of
// the two-fund archive /investment/etf-overlap/2026-12-02/), and the public JSON of each cut.
export const HISTORY_PATH = '/investment/etf-overlap/';
export const cutPath = (asOf) => `/investment/etf-overlap/four-funds/${asOf}/`;
export const cutDataPath = (asOf, dir = ETF2_DIR) => `/${clean(dir)}/${asOf}.json`;

const serializeIndex = (index) => `${JSON.stringify(index, null, 2)}\n`;
function readIndexRaw(dir) {
  const f = new URL('index.json', dirUrl(dir));
  return existsSync(f) ? readFileSync(f, 'utf8') : '';
}
const parseIndex = (raw) => (raw.trim() ? JSON.parse(raw) : { schema_version: 1, snapshots: [] });

// Every listed cut of a directory, oldest first, each read and checked against its index digest. Throws on any problem
// of the directory (the build stops rather than show a partial history).
export function readHistory(dir = ETF2_DIR) {
  const problems = etf2DirectoryProblems(dir);
  if (problems.length) throw new Error(`${dir}: ${problems.join('; ')}`);
  const index = parseIndex(readIndexRaw(dir));
  return index.snapshots.map((e) => {
    const raw = readFileSync(new URL(e.file, dirUrl(dir)), 'utf8');
    return { as_of: e.as_of, sha256: e.sha256, file: `${clean(dir)}/${e.file}`, raw, x: JSON.parse(raw) };
  });
}

// What appending this payload would do: 'append', 'unchanged' (already published with these bytes), or refused with
// every reason. `raw` is the exact payload text, `given` the SHA-256 that came with it.
export function planAppend({ dir = ETF2_DIR, raw, given, catalogue = null }) {
  const p = [];
  if (typeof raw !== 'string' || !raw) return { action: 'refuse', problems: ['no payload'] };
  const digest = sha256(raw);
  if (!/^[a-f0-9]{64}$/.test(given ?? '')) p.push('the SHA-256 that comes with the payload must be 64 lower-case hex digits');
  else if (given !== digest) p.push(`the payload's SHA-256 is ${digest}, not the ${given} that came with it`);
  let x;
  try { x = JSON.parse(raw); } catch (e) { return { action: 'refuse', problems: [...p, `not JSON: ${e.message}`] }; }
  if (serializeEtf2(x) !== raw) p.push('not in canonical form (JSON, two-space indent, final newline)');
  const asOf = x?.as_of;
  const file = `${clean(dir)}/${asOf}.json`;
  const schema = etf2Problems(x);
  if (schema.length) return { action: 'refuse', problems: [...p, ...schema.map((e) => `schema 2: ${e}`)] };
  p.push(...etf2RepositoryProblems({ x, raw, file, dir: clean(dir), fixture: isFixtureDir(dir) }, { live: true, catalogue }));

  const indexRaw = readIndexRaw(dir);
  const index = parseIndex(indexRaw);
  const ip = indexRaw.trim() ? indexProblems(index) : [];
  if (ip.length) return { action: 'refuse', problems: [...p, ...ip.map((e) => `${clean(dir)}/index.json: ${e}`)] };
  const listed = index.snapshots.find((s) => s.as_of === asOf);
  if (listed) {
    if (listed.sha256 === digest && !p.length) return { action: 'unchanged', as_of: asOf, sha256: digest, x };
    if (listed.sha256 !== digest) p.push(`${asOf} is already published with SHA-256 ${listed.sha256}; a published cut is never rewritten`);
    return { action: 'refuse', problems: p };
  }
  const newest = index.snapshots.at(-1);
  if (newest && !(asOf > newest.as_of)) p.push(`${asOf} is not later than the newest published cut ${newest.as_of}; the history only grows forward and the active view is never backdated`);
  // A file of this date that the index does not list: only the identical bytes (an interrupted append) may complete it.
  const target = new URL(`${asOf}.json`, dirUrl(dir));
  if (existsSync(target) && readFileSync(target, 'utf8') !== raw) p.push(`${file} exists, unlisted and with other bytes; remove it in a reviewed change before appending`);
  // Complete batch: no fund may reuse an issuer file of an earlier cut.
  for (const e of index.snapshots) {
    const f = new URL(e.file, dirUrl(dir));
    if (!existsSync(f)) { p.push(`${clean(dir)}/${e.file} is listed but missing`); continue; }
    const prev = JSON.parse(readFileSync(f, 'utf8'));
    for (const fund of FUNDS4) {
      if (prev.funds?.[fund]?.holdings_sha256 === x.funds[fund].holdings_sha256) p.push(`${fund}: its issuer file has the SHA-256 of the ${e.as_of} cut; a fund still at an earlier close makes the batch partial`);
    }
  }
  if (p.length) return { action: 'refuse', problems: p };
  const next = serializeIndex({ schema_version: 1, snapshots: [...index.snapshots, { as_of: asOf, file: `${asOf}.json`, sha256: digest }] });
  return { action: 'append', as_of: asOf, sha256: digest, x, indexRaw: next, baseIndexRaw: indexRaw };
}

// Write a planned append: the snapshot first, then the index, each atomically. A plan made on another state of the index
// (a stale plan: another append ran in between) is refused, before the snapshot and again just before the index.
export function writeAppend(plan, dir = ETF2_DIR) {
  if (plan.action !== 'append') throw new Error(`nothing to write (${plan.action})`);
  const stale = () => {
    if (readIndexRaw(dir) !== plan.baseIndexRaw) throw new Error(`${clean(dir)}/index.json changed since this append of ${plan.as_of} was planned; plan it again`);
  };
  const atomic = (name, text) => {
    const target = new URL(name, dirUrl(dir));
    const tmp = new URL(`.${name}.tmp-${process.pid}`, dirUrl(dir));
    writeFileSync(tmp, text);
    renameSync(tmp, target);
  };
  stale();
  atomic(`${plan.as_of}.json`, serializeEtf2(plan.x));
  stale();
  atomic('index.json', plan.indexRaw);
}

// ---------- one writer at a time ----------
export const LOCK_FILE = '.append.lock';
const alive = (pid) => { try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; } };
// Run fn while holding the directory's exclusive lock. Refused when another append holds it; breakStale removes a lock
// whose process ran on this host and no longer exists (and nothing else).
export function withDirLock(dir, fn, { breakStale = false } = {}) {
  const lock = new URL(LOCK_FILE, dirUrl(dir));
  const take = () => openSync(lock, 'wx');
  let fd;
  try { fd = take(); } catch (e) {
    if (e.code !== 'EEXIST') throw e;
    let holder = null;
    try { holder = JSON.parse(readFileSync(lock, 'utf8')); } catch { /* being written or unreadable */ }
    const gone = holder && holder.host === hostname() && Number.isInteger(holder.pid) && !alive(holder.pid);
    if (!(breakStale && gone)) {
      throw new Error(`${clean(dir)} is locked by another append (${holder ? `pid ${holder.pid} on ${holder.host}, since ${holder.started}` : 'holder unknown'}); nothing was written.${gone ? ` That process is gone: once no append is running, retry with --break-stale-lock.` : ''}`);
    }
    unlinkSync(lock);
    fd = take();
  }
  try {
    writeSync(fd, JSON.stringify({ pid: process.pid, host: hostname(), started: new Date().toISOString() }));
    closeSync(fd);
    return fn();
  } finally {
    unlinkSync(lock);
  }
}

// The whole append under the lock: the existing history first (every listed file present, with its digest, canonical
// form and schema), then the plan, then the writes. dryRun plans without writing. Returns the plan.
export function appendCut({ dir = ETF2_DIR, raw, given, dryRun = false, breakStale = false, catalogue = null }) {
  return withDirLock(dir, () => {
    const existing = etf2DirectoryProblems(clean(dir));
    if (existing.length) return { action: 'refuse', problems: existing.map((e) => `the published history does not validate: ${e}`) };
    const plan = planAppend({ dir, raw, given, catalogue });
    if (plan.action === 'append' && !dryRun) writeAppend(plan, dir);
    return plan;
  }, { breakStale });
}

// ---------- profiles on today's pages ----------
// The profile keys of a cut that today's pages may link or badge: still a desk security, and the ISIN the catalogue
// records for it (when it records one) is the cut's own. catalogue: liveCatalogue() unless given; fixture: no ISINs.
export function liveProfileKeys(x, { catalogue = null, fixture = false } = {}) {
  const cat = catalogue ?? liveCatalogue();
  const keys = new Set();
  for (const [k, w] of Object.entries(x.profile_weights ?? {})) {
    if (!cat.deskKeys.has(k)) continue;
    const now = fixture ? null : cat.isinOf(k);
    if (now && now !== w.isin) continue;
    keys.add(k);
  }
  return keys;
}
// pathOf for the views: the profile path of a key only while that key is live for this cut.
export const livePathOf = (x, pathByKey, opts = {}) => { const live = liveProfileKeys(x, opts); return (k) => (live.has(k) ? pathByKey(k) : null); };

// ---------- immutability ----------
const git = (args) => execFileSync('git', args, { cwd: rootPath, stdio: ['ignore', 'pipe', 'ignore'] }).toString();
const atGit = (base, path) => { try { return git(['show', `${base}:${path}`]); } catch { return null; } };

// The frozen cuts and the two-fund archive, and, with a base commit, every cut listed there: still listed first, in the
// same order, with the same digest and bytes; new cuts only after them.
// readBase(path): the text of a path at the base commit, or null (tests replace git with a map).
export function immutabilityProblems({ base = null, dir = ETF2_DIR, readBase = null } = {}) {
  const p = [];
  const warn = [];
  const s1 = new URL(FROZEN.schema1.file, root);
  if (!existsSync(s1) || sha256(readFileSync(s1, 'utf8')) !== FROZEN.schema1.sha256) p.push(`${FROZEN.schema1.file}: the two-fund archive must stay byte for byte (SHA-256 ${FROZEN.schema1.sha256})`);
  const index = parseIndex(readIndexRaw(dir));
  const listed = new Map(index.snapshots.map((e) => [e.as_of, e]));
  if (clean(dir) === ETF2_DIR) {
    for (const [asOf, digest] of Object.entries(FROZEN.snapshots)) {
      const e = listed.get(asOf);
      const f = new URL(`${asOf}.json`, dirUrl(dir));
      if (!e || e.sha256 !== digest) p.push(`${asOf}: the published cut must stay listed with SHA-256 ${digest}`);
      if (!existsSync(f) || sha256(readFileSync(f, 'utf8')) !== digest) p.push(`${clean(dir)}/${asOf}.json: the published cut must stay byte for byte`);
    }
  }
  if (base) {
    if (!readBase) {
      try { git(['cat-file', '-e', `${base}^{commit}`]); } catch { warn.push(`base ${base} is not available; only the frozen cuts were checked`); return { problems: p, warnings: warn }; }
    }
    const atBase = readBase ?? ((path) => atGit(base, path));
    const s1base = atBase(FROZEN.schema1.file);
    if (s1base !== null && s1base !== readFileSync(s1, 'utf8')) p.push(`${FROZEN.schema1.file} differs from ${base}`);
    const baseRaw = atBase(`${clean(dir)}/index.json`);
    const baseIndex = baseRaw && baseRaw.trim() ? JSON.parse(baseRaw) : { snapshots: [] };
    baseIndex.snapshots.forEach((e, i) => {
      const now = index.snapshots[i];
      if (!now || now.as_of !== e.as_of || now.file !== e.file || now.sha256 !== e.sha256) p.push(`index entry ${i + 1} (${e.as_of}) of ${base} was changed, moved or removed`);
      const before = atBase(`${clean(dir)}/${e.file}`);
      const f = new URL(e.file, dirUrl(dir));
      if (before !== null && (!existsSync(f) || readFileSync(f, 'utf8') !== before)) p.push(`${clean(dir)}/${e.file} differs from ${base}`);
    });
    const newestBase = baseIndex.snapshots.at(-1)?.as_of ?? '';
    for (const e of index.snapshots.slice(baseIndex.snapshots.length)) if (!(e.as_of > newestBase)) p.push(`${e.as_of} is added before the newest cut of ${base} (${newestBase})`);
  }
  return { problems: p, warnings: warn };
}

// ---------- derived views ----------
// The figures that a reader compares across dates: per fund the reported totals and the weight by role, per pair the
// overlap, its count and its bound. Only fields of the published snapshots.
export const cutSummary = (x) => ({
  as_of: x.as_of,
  verified_on: x.verified_on,
  funds: Object.fromEntries(FUNDS4.map((f) => [f, { weight_u: x.funds[f].stats.weight_u, equity_u: x.funds[f].stats.equity_u, rows: x.funds[f].stats.rows, equity_rows: x.funds[f].stats.equity_rows, top_five_u: x.funds[f].stats.top_five_u, category_u: { ...x.funds[f].category_u } }])),
  pairs: Object.fromEntries(PAIRS4.map((q) => { const r = x.pairs.find((y) => y.funds.join('|') === q.join('|')); return [pairId(q), { funds: q, overlap_u: r.overlap_u, shared_count: r.shared_count, rounding_bound_u: r.rounding_bound_u, isins: r.shared.map((s) => s.isin) }]; })),
});
// The change from one cut to the next, exact in u: per pair the overlap and the shared securities that entered or left;
// per fund the weight by role.
export function cutChange(prevX, curX) {
  const a = cutSummary(prevX);
  const b = cutSummary(curX);
  return {
    from: a.as_of,
    to: b.as_of,
    pairs: PAIRS4.map((q) => {
      const id = pairId(q);
      const pa = a.pairs[id];
      const pb = b.pairs[id];
      return { id, funds: q, from_u: pa.overlap_u, to_u: pb.overlap_u, change_u: pb.overlap_u - pa.overlap_u, from_count: pa.shared_count, to_count: pb.shared_count, entered: pb.isins.filter((i) => !pa.isins.includes(i)), left: pa.isins.filter((i) => !pb.isins.includes(i)) };
    }),
    funds: FUNDS4.map((f) => ({ fund: f, categories: CATEGORY_IDS.map((k) => ({ id: k, from_u: a.funds[f].category_u[k], to_u: b.funds[f].category_u[k], change_u: b.funds[f].category_u[k] - a.funds[f].category_u[k] })), weight: { from_u: a.funds[f].weight_u, to_u: b.funds[f].weight_u } })),
  };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const opt = (n) => (args.includes(n) ? args[args.indexOf(n) + 1] : null);
  const dir = opt('--dir') ?? ETF2_DIR;
  const fail = (msg) => { console.error(msg); process.exit(1); };
  if (args[0] === 'append') {
    const file = opt('--snapshot');
    if (!file) fail('usage: append --snapshot <file.json> --sha256 <hex> [--dir <dir>] [--dry-run] [--break-stale-lock]');
    const dryRun = args.includes('--dry-run');
    let plan;
    try { plan = appendCut({ dir, raw: readFileSync(file, 'utf8'), given: opt('--sha256'), dryRun, breakStale: args.includes('--break-stale-lock') }); } catch (e) { fail(e.message); }
    if (plan.action === 'refuse') fail(`the cut is refused; nothing was written:\n- ${plan.problems.join('\n- ')}`);
    if (plan.action === 'unchanged') { console.log(`${plan.as_of} is already published with SHA-256 ${plan.sha256}; nothing to do`); process.exit(0); }
    if (dryRun) { console.log(`would append ${plan.as_of} (SHA-256 ${plan.sha256}) to ${dir}/index.json as the newest cut`); process.exit(0); }
    const after = etf2DirectoryProblems(dir);
    if (after.length) fail(`appended, but the directory no longer validates (revert the two files):\n- ${after.join('\n- ')}`);
    console.log(`appended ${plan.as_of} (SHA-256 ${plan.sha256}) to ${dir}/index.json; it is now the active cut. Then: node tools/build-pages.mjs and node tools/build-site.mjs`);
  } else if (args.includes('--check')) {
    const problems = etf2DirectoryProblems(dir);
    const imm = immutabilityProblems({ base: opt('--base'), dir });
    problems.push(...imm.problems);
    if (problems.length) fail(`ETF history is invalid:\n- ${problems.join('\n- ')}`);
    for (const w of imm.warnings) console.warn(`warning: ${w}`);
    const h = readHistory(dir);
    console.log(`ETF history ok: ${h.length} four-fund cut${h.length === 1 ? '' : 's'} (${h.map((c) => c.as_of).join(', ')}), active ${h.at(-1)?.as_of ?? 'none'}; frozen cuts and the two-fund archive unchanged${opt('--base') && !imm.warnings.length ? `; append-only against ${opt('--base')}` : ''}`);
  } else fail('usage: append --snapshot <file.json> --sha256 <hex> [--dir <dir>] [--dry-run] | --check [--base <ref>] [--dir <dir>]');
}
