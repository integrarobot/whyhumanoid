#!/usr/bin/env node
// Why Humanoid? Daily: the sender and editorial CLI (Javier, 2 Dec 2026). Sending a daily email is a content operation:
// no Worker deploy, no D1 and no Git change per edition. Codex hands over one reviewed ready edition per weekday; this
// CLI validates it, renders it, freezes the exact bytes in a private directory outside Git (WH_DAILY_DIR), and creates
// and schedules one Resend broadcast for 14:00 Europe/Madrid, with a durable private ledger written before every
// provider call. It never calls a contacts endpoint (the signup is the sole contact writer), never reads or prints a
// subscriber address, and takes its key, segment, topic and sender from the environment only. The API host is fixed:
// https://api.resend.com (tests inject fetch). Before scheduling, the provider draft is read back and must equal the
// frozen content exactly (subject, html, text, from, id, name, segment and topic); anything missing or different stops.
//
//   node tools/daily-send.mjs validate <edition.json>
//   node tools/daily-send.mjs preview  <edition.json> [--replace]
//   node tools/daily-send.mjs draft    [<edition.json>] [--dry-run] [--confirm-no-broadcast]
//   node tools/daily-send.mjs schedule [--dry-run]
//   node tools/daily-send.mjs status   [--date YYYY-MM-DD]
//
// Output: one JSON object on stdout. Exit 0 done, 1 refused or rejected, 2 usage, 3 needs a person (unknown provider
// outcome, duplicate, or a provider state that does not match the ledger). Procedure: ops/daily-newsletter/sender.md.
import { closeSync, existsSync, fchmodSync, fsyncSync, mkdirSync, openSync, readFileSync, realpathSync, renameSync, rmSync, statSync, writeSync } from 'node:fs';
import { createHash, randomBytes } from 'node:crypto';
import { hostname } from 'node:os';
import { basename, dirname, isAbsolute, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { broadcastName, canonicalJson, editionProblems, isValidDate, madridDate, scheduleProblems, sendInstant } from './daily-edition-model.mjs';
import { renderEdition } from './daily-edition-render.mjs';

export const REPO_ROOT = fileURLToPath(new URL('../', import.meta.url));
export const SAMPLE_FILE = 'editorial/daily-preview.json';
export const API_HOST = 'api.resend.com';
export const TIMEOUT_MS = 30_000;
const FILES = ['edition.json', 'email.html', 'email.txt'];
const MAX_EDITION_BYTES = 1_000_000;
const ID = /^[A-Za-z0-9_-]{1,100}$/;
export const STATES = ['frozen', 'draft_intent', 'draft_unknown', 'draft_rejected', 'draft_stored', 'draft_created', 'schedule_intent', 'schedule_unknown', 'schedule_rejected', 'scheduled', 'blocked'];

export class Refusal extends Error {
  constructor(message, { exit = 1, problems, extra } = {}) { super(message); this.exit = exit; this.problems = problems; this.extra = extra; }
}
const attention = (message, extra) => new Refusal(message, { exit: 3, extra });

// ---- Trusted configuration: environment only ----

const ADDR = '[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\\.[A-Za-z0-9-]+)*\\.[A-Za-z]{2,}';
const FROM = new RegExp(`^(?:${ADDR}|[^<>{}"\\u0000-\\u001f\\u007f]{1,80} <${ADDR}>)$`);

export function readConfig(env, { key = false, send = false } = {}) {
  const problems = [];
  const cfg = {};
  if (String(env.NEWSLETTER_API_HOST ?? '').trim()) problems.push(`NEWSLETTER_API_HOST: not supported; the API host is fixed at https://${API_HOST}`);
  cfg.host = API_HOST;
  if (key) {
    const k = env.NEWSLETTER_RESEND_API_KEY;
    if (!k) problems.push('NEWSLETTER_RESEND_API_KEY: missing (the dedicated newsletter key, from the environment only)');
    else if (!/^[\x21-\x7e]{8,256}$/.test(k)) problems.push('NEWSLETTER_RESEND_API_KEY: malformed (value not shown)');
    else cfg.key = k;
  }
  if (send) {
    for (const [name, field] of [['NEWSLETTER_SEGMENT_ID', 'segment_id'], ['NEWSLETTER_TOPIC_ID', 'topic_id']]) {
      const v = String(env[name] ?? '').trim();
      if (!v) problems.push(`${name}: missing; ${field === 'topic_id' ? 'without a topic the broadcast would reach the whole segment, so nothing is sent' : 'the audience comes from the environment only'}`);
      else if (!ID.test(v)) problems.push(`${name}: must be a provider id (letters, digits, - and _)`);
      else cfg[field] = v;
    }
    const from = String(env.NEWSLETTER_FROM ?? '').trim();
    if (!from) problems.push('NEWSLETTER_FROM: missing');
    else if (!FROM.test(from) || /\{\{|\}\}/.test(from)) problems.push('NEWSLETTER_FROM: must be "Name <address>" or an address');
    else cfg.from = from;
  }
  if (problems.length) throw new Refusal('configuration refused', { problems });
  return cfg;
}

// The private editions directory: absolute, outside this repository and outside any Git work tree, owned by this
// user, mode 0700.
export function privateRoot(env, repoRoot = REPO_ROOT) {
  const raw = env.WH_DAILY_DIR;
  if (!raw) throw new Refusal('WH_DAILY_DIR: missing (the private editions directory, outside the repository)');
  if (!isAbsolute(raw)) throw new Refusal('WH_DAILY_DIR: must be an absolute path');
  let base = resolve(raw);
  const rest = [];
  while (!existsSync(base)) { rest.unshift(basename(base)); base = dirname(base); }
  const real = join(realpathSync(base), ...rest);
  const repo = realpathSync(repoRoot);
  if (real === repo || real.startsWith(`${repo}${sep}`)) throw new Refusal('WH_DAILY_DIR: refused, it is inside the repository; editions and the ledger stay private, outside Git');
  for (let a = real; ; a = dirname(a)) {
    if (existsSync(join(a, '.git'))) throw new Refusal('WH_DAILY_DIR: refused, it is inside a Git work tree');
    if (dirname(a) === a) break;
  }
  ensurePrivateDir(real);
  return real;
}

function ensurePrivateDir(dir) {
  if (!existsSync(dir)) { mkdirSync(dir, { recursive: true, mode: 0o700 }); chmodPrivate(dir); }
  const st = statSync(dir);
  if (!st.isDirectory()) throw new Refusal(`${dir}: not a directory`);
  if (typeof process.getuid === 'function' && st.uid !== process.getuid()) throw new Refusal(`${dir}: owned by another user`);
  if (st.mode & 0o077) throw new Refusal(`${dir}: readable or writable by others (mode ${(st.mode & 0o777).toString(8)}); run chmod 700 on it`);
}
function chmodPrivate(dir) { const fd = openSync(dir, 'r'); try { fchmodSync(fd, 0o700); } finally { closeSync(fd); } }

// ---- Private files: atomic writes, mode 0600, and a per-date lock ----

export function writePrivate(file, data) {
  const tmp = `${file}.tmp-${process.pid}-${randomBytes(4).toString('hex')}`;
  const fd = openSync(tmp, 'wx', 0o600);
  try { fchmodSync(fd, 0o600); writeSync(fd, data); fsyncSync(fd); } finally { closeSync(fd); }
  renameSync(tmp, file);
  try { const d = openSync(dirname(file), 'r'); try { fsyncSync(d); } finally { closeSync(d); } } catch { /* directory fsync is best effort */ }
}

const alive = (pid) => { try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; } };
export function lock(dayDir, now) {
  const file = join(dayDir, '.lock');
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const fd = openSync(file, 'wx', 0o600);
      try { fchmodSync(fd, 0o600); writeSync(fd, JSON.stringify({ pid: process.pid, host: hostname(), at: now.toISOString() })); } finally { closeSync(fd); }
      return () => rmSync(file, { force: true });
    } catch (e) {
      if (e.code !== 'EEXIST') throw e;
      let held = null;
      try { held = JSON.parse(readFileSync(file, 'utf8')); } catch { /* unreadable lock */ }
      if (held && held.host === hostname() && Number.isInteger(held.pid) && !alive(held.pid)) { rmSync(file, { force: true }); continue; }
      throw attention(`another run holds the lock for ${basename(dayDir)}${held ? ` (pid ${held.pid} on this or another host, since ${held.at})` : ''}; wait for it, or remove ${file} only after checking that no run is active`);
    }
  }
  throw attention(`could not take the lock for ${basename(dayDir)}`);
}

const sha = (s) => createHash('sha256').update(s).digest('hex');
const readJson = (file) => JSON.parse(readFileSync(file, 'utf8'));

// ---- Reading an edition ----

export function sampleUrls(repoRoot = REPO_ROOT) {
  try { return [...new Set(readFileSync(join(repoRoot, SAMPLE_FILE), 'utf8').match(/https:\/\/[^\s)"\]]+/g) ?? [])]; } catch { return []; }
}

export function readEditionFile(path, repoRoot = REPO_ROOT) {
  const abs = resolve(path);
  if (!existsSync(abs)) throw new Refusal(`${path}: not found`);
  try { if (realpathSync(abs) === realpathSync(join(repoRoot, SAMPLE_FILE))) throw new Refusal(`${path}: the illustrative pilot (${SAMPLE_FILE}) is never sent`); } catch (e) { if (e instanceof Refusal) throw e; }
  const buf = readFileSync(abs);
  if (buf.length > MAX_EDITION_BYTES) throw new Refusal(`${path}: larger than ${MAX_EDITION_BYTES} bytes`);
  const text = buf.toString('utf8');
  if (text.charCodeAt(0) === 0xfeff) throw new Refusal(`${path}: starts with a byte order mark`);
  try { return JSON.parse(text); } catch (e) { throw new Refusal(`${path}: not valid JSON`, { problems: [`$: ${e.message}`] }); }
}

function render(edition, ctx, { allowFuture = false } = {}) {
  const problems = editionProblems(edition, { now: ctx.now(), allowFuture, sampleUrls: sampleUrls(ctx.repoRoot) });
  if (problems.length) throw new Refusal(`the edition is not ready (${problems.length} problem${problems.length > 1 ? 's' : ''})`, { problems });
  return { edition, ...renderEdition(edition, { now: ctx.now(), allowFuture, sampleUrls: sampleUrls(ctx.repoRoot) }) };
}

// ---- Freezing ----

const dayDirOf = (root, date) => {
  if (!isValidDate(date)) throw new Refusal(`invalid date: ${date}`);
  const dir = join(root, date);
  ensurePrivateDirCreate(dir);
  return dir;
};
function ensurePrivateDirCreate(dir) {
  if (!existsSync(dir)) { mkdirSync(dir, { mode: 0o700 }); chmodPrivate(dir); }
  ensurePrivateDir(dir);
}

function newLedger(r) {
  return { format: 'wh-daily-ledger', version: 1, date: r.edition.date, edition_id: r.edition.edition_id, digest: r.digest, broadcast_name: broadcastName(r.edition.date, r.digest), state: 'frozen', broadcast_id: null, scheduled_at: null, provider_status: null, events: [] };
}

// Write the frozen edition. The manifest is the commit point; the ledger is created with it. A day that already holds a
// different digest is never overwritten, except by `preview --replace` while no provider call has ever been made.
function freeze(dayDir, r, ctx, { replace = false } = {}) {
  const manifestFile = join(dayDir, 'manifest.json');
  const ledgerFile = join(dayDir, 'ledger.json');
  if (existsSync(manifestFile)) {
    const m = readJson(manifestFile);
    if (m.digest === r.digest) { loadFrozen(dayDir, ctx, { validate: false }); return { reused: true }; }
    const ledger = existsSync(ledgerFile) ? readJson(ledgerFile) : null;
    if (!replace) throw new Refusal(`${r.edition.date} is already frozen with digest ${m.digest.slice(0, 12)}; this edition has ${r.digest.slice(0, 12)}. Nothing changed. ${ledger?.events?.length ? 'A provider call has been made for the frozen copy, so it cannot be replaced.' : 'If no draft was created, run preview --replace.'}`);
    if (!ledger || ledger.state !== 'frozen' || ledger.events.length) throw new Refusal(`${r.edition.date}: the frozen copy cannot be replaced because a provider call has been made for it (ledger state ${ledger?.state ?? 'missing'})`);
    let dest = join(dayDir, `superseded-${m.digest.slice(0, 12)}`);
    for (let n = 2; existsSync(dest); n++) dest = join(dayDir, `superseded-${m.digest.slice(0, 12)}-${n}`);
    mkdirSync(dest, { mode: 0o700 }); chmodPrivate(dest);
    for (const f of [...FILES, 'manifest.json', 'ledger.json']) if (existsSync(join(dayDir, f))) renameSync(join(dayDir, f), join(dest, f));
  } else if (existsSync(ledgerFile)) throw attention(`${r.edition.date}: a ledger exists without a manifest; inspect ${dayDir} before any further run`);
  const bytes = { 'edition.json': r.json, 'email.html': r.html, 'email.txt': r.text };
  for (const f of FILES) writePrivate(join(dayDir, f), bytes[f]);
  const manifest = {
    format: 'wh-daily-frozen', version: 1, date: r.edition.date, edition_id: r.edition.edition_id, digest: r.digest,
    broadcast_name: broadcastName(r.edition.date, r.digest), subject: r.subject, frozen_at: ctx.now().toISOString(),
    files: Object.fromEntries(FILES.map((f) => [f, { sha256: sha(bytes[f]), bytes: Buffer.byteLength(bytes[f]) }])),
  };
  writePrivate(manifestFile, `${JSON.stringify(manifest, null, 2)}\n`);
  writePrivate(ledgerFile, `${JSON.stringify(newLedger(r), null, 2)}\n`);
  return { reused: false };
}

// Read the frozen bytes back and prove they are the ones frozen: each file's hash, the canonical JSON, the renderer's
// output for that JSON, and the digest. With `validate`, the edition is also checked against today.
export function loadFrozen(dayDir, ctx, { validate = true } = {}) {
  const manifestFile = join(dayDir, 'manifest.json');
  if (!existsSync(manifestFile)) throw new Refusal(`${basename(dayDir)}: no frozen edition (run preview or draft with the edition file first)`);
  const m = readJson(manifestFile);
  const bytes = {};
  for (const f of FILES) {
    const file = join(dayDir, f);
    if (!existsSync(file)) throw attention(`${basename(dayDir)}/${f}: missing from the frozen edition; stop`);
    bytes[f] = readFileSync(file, 'utf8');
    if (sha(bytes[f]) !== m.files?.[f]?.sha256) throw attention(`${basename(dayDir)}/${f}: changed after it was frozen; stop`);
  }
  const edition = JSON.parse(bytes['edition.json']);
  if (canonicalJson(edition) !== bytes['edition.json']) throw attention(`${basename(dayDir)}/edition.json: not in canonical form; stop`);
  const opts = validate ? { now: ctx.now(), sampleUrls: sampleUrls(ctx.repoRoot) } : {};
  if (validate) {
    const problems = editionProblems(edition, opts);
    if (problems.length) throw new Refusal(`the frozen edition is not sendable now (${problems.length} problem${problems.length > 1 ? 's' : ''})`, { problems });
  }
  const r = renderEdition(edition, opts);
  if (r.html !== bytes['email.html'] || r.text !== bytes['email.txt']) throw attention(`${basename(dayDir)}: the renderer no longer produces the frozen bytes; stop`);
  if (r.digest !== m.digest || m.broadcast_name !== broadcastName(edition.date, r.digest)) throw attention(`${basename(dayDir)}: the content digest differs from the manifest; stop`);
  return { edition, html: bytes['email.html'], text: bytes['email.txt'], subject: edition.subject, digest: m.digest, name: m.broadcast_name, manifest: m };
}

// ---- The ledger ----

function readLedger(dayDir, frozen) {
  const file = join(dayDir, 'ledger.json');
  if (!existsSync(file)) throw attention(`${basename(dayDir)}: the ledger is missing; stop`);
  const l = readJson(file);
  if (l.format !== 'wh-daily-ledger' || l.version !== 1 || !STATES.includes(l.state)) throw attention(`${basename(dayDir)}: the ledger is not valid; stop`);
  if (frozen && (l.digest !== frozen.digest || l.broadcast_name !== frozen.name || l.date !== frozen.edition.date)) throw attention(`${basename(dayDir)}: the ledger belongs to another digest; stop`);
  return l;
}
function commit(dayDir, ledger, ctx, event, fields = {}) {
  Object.assign(ledger, fields);
  ledger.events.push({ at: ctx.now().toISOString(), ...event, state: ledger.state });
  const out = `${JSON.stringify(ledger, null, 2)}\n`;
  if (ctx.secret && out.includes(ctx.secret)) throw new Error('refusing to write a secret to the ledger');
  writePrivate(join(dayDir, 'ledger.json'), out);
}

// ---- The provider (Resend Broadcasts only) ----

const PATH = /^\/broadcasts(?:\/[A-Za-z0-9_-]{1,100}(?:\/send)?)?(?:\?(?:limit=\d{1,3})(?:&after=[A-Za-z0-9_-]{1,100})?)?$/;
const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
const clean = (s, key) => String(s ?? '').split(key || '\u0000').join('[redacted]').replace(EMAIL, '[address]').replace(/[\u0000-\u001f\u007f]/g, ' ').slice(0, 300);

export function provider({ key, fetch, timeoutMs = TIMEOUT_MS }) {
  return async function call(method, path, body) {
    if (!PATH.test(path) || /contact/i.test(path)) throw new Error(`refused provider path ${path}`);
    if (!['GET', 'POST'].includes(method)) throw new Error(`refused provider method ${method}`);
    let res;
    try {
      res = await fetch(`https://${API_HOST}${path}`, {
        method,
        headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json', Accept: 'application/json', 'User-Agent': 'whyhumanoid-daily-sender/1' },
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch (e) {
      return { kind: 'ambiguous', reason: ['TimeoutError', 'AbortError'].includes(e?.name) ? 'timeout' : 'network error' };
    }
    let raw = '';
    try { raw = await res.text(); } catch { return { kind: 'ambiguous', status: res.status, reason: 'response body lost' }; }
    let data = null;
    try { data = raw ? JSON.parse(raw) : null; } catch { /* not JSON */ }
    if (res.status >= 200 && res.status < 300) return { kind: 'ok', status: res.status, data };
    const detail = clean(data?.message ?? data?.name ?? raw, key);
    if (res.status >= 500 || res.status === 408 || res.status === 409) return { kind: 'ambiguous', status: res.status, reason: `HTTP ${res.status}`, detail };
    return { kind: 'rejected', status: res.status, reason: `HTTP ${res.status}`, detail };
  };
}

const parseInstant = (s) => {
  if (typeof s !== 'string') return NaN;
  const t = Date.parse(s.replace(' ', 'T').replace(/([+-]\d{2})$/, '$1:00'));
  return Number.isFinite(t) ? t : NaN;
};
const summary = (b) => (b && typeof b === 'object' ? { id: b.id ?? null, name: b.name ?? null, status: b.status ?? null, segment_id: b.segment_id ?? null, topic_id: b.topic_id ?? null, scheduled_at: b.scheduled_at ?? null, sent_at: b.sent_at ?? null } : null);

// ---- Commands ----

const USAGE = 'usage: daily-send.mjs validate <edition.json> | preview <edition.json> [--replace] | draft [<edition.json>] [--dry-run] [--confirm-no-broadcast] | schedule [--dry-run] | status [--date YYYY-MM-DD]';
const FLAGS = { validate: [], preview: ['--replace'], draft: ['--dry-run', '--confirm-no-broadcast'], schedule: ['--dry-run'], status: ['--date'] };

function parseArgs(argv) {
  const [command, ...rest] = argv;
  if (!FLAGS[command]) throw new Refusal(USAGE, { exit: 2 });
  const flags = {};
  const positional = [];
  for (let i = 0; i < rest.length; i++) {
    const a = rest[i];
    if (/^--(?:api-?key|key|segment|topic|from|host|audience)/i.test(a)) throw new Refusal(`${a.split('=')[0]}: the key, segment, topic, sender and host come from the environment only`, { exit: 2 });
    if (a.startsWith('--')) {
      const [name, inline] = a.split('=');
      if (!FLAGS[command].includes(name)) throw new Refusal(`unknown option ${name} for ${command}. ${USAGE}`, { exit: 2 });
      if (name === '--date') { const v = inline ?? rest[++i]; if (!v) throw new Refusal('--date needs YYYY-MM-DD', { exit: 2 }); flags.date = v; } else flags[name.slice(2)] = true;
    } else positional.push(a);
  }
  const maxPos = { validate: 1, preview: 1, draft: 1, schedule: 0, status: 0 }[command];
  const minPos = { validate: 1, preview: 1 }[command] ?? 0;
  if (positional.length > maxPos || positional.length < minPos) throw new Refusal(USAGE, { exit: 2 });
  return { command, file: positional[0], flags };
}

async function validateCmd({ file }, ctx) {
  const r = render(readEditionFile(file, ctx.repoRoot), ctx, { allowFuture: true });
  return { ok: true, command: 'validate', date: r.edition.date, edition_id: r.edition.edition_id, digest: r.digest, broadcast_name: broadcastName(r.edition.date, r.digest), stories: 1 + r.edition.stories.length, network: 'none', written: 'nothing' };
}

async function previewCmd({ file, flags }, ctx) {
  const r = render(readEditionFile(file, ctx.repoRoot), ctx, { allowFuture: true });
  const root = privateRoot(ctx.env, ctx.repoRoot);
  const dayDir = dayDirOf(root, r.edition.date);
  const release = lock(dayDir, ctx.now());
  try {
    const { reused } = freeze(dayDir, r, ctx, { replace: Boolean(flags.replace) });
    return { ok: true, command: 'preview', date: r.edition.date, digest: r.digest, broadcast_name: broadcastName(r.edition.date, r.digest), frozen: reused ? 'already frozen, unchanged' : 'frozen', html: join(dayDir, 'email.html'), text: join(dayDir, 'email.txt'), network: 'none' };
  } finally { release(); }
}

// The draft request. `send: false` keeps it a draft explicitly; preview_text is the edition's preheader (the model
// refuses merge syntax and markup in it like in any other text). Resend returns 200 {id, object} (Codex, live probe on
// owned TEST resources, 2 Dec 2026).
const createBody = (cfg, f) => ({ segment_id: cfg.segment_id, topic_id: cfg.topic_id, from: cfg.from, subject: f.subject, preview_text: f.edition.preheader, html: f.html, text: f.text, name: f.name, send: false });
// Read a provider broadcast back and require it to equal the frozen content and the configuration, field by field and
// byte for byte. Any field missing or different fails closed: the day is blocked and nothing is scheduled. A read that
// does not succeed changes no state. Exact equality is deliberate: Codex's live probe (2 Dec 2026, owned TEST
// resources) found GET /broadcasts/{id} returns these fields byte for byte; never loosen the comparison.
export const READBACK_FIELDS = ['id', 'name', 'segment_id', 'topic_id', 'from', 'subject', 'preview_text', 'html', 'text'];
async function readback(call, dayDir, ledger, id, frozen, cfg, ctx, purpose) {
  commit(dayDir, ledger, ctx, { kind: 'intent', call: `GET /broadcasts/${id}`, purpose });
  const res = await call('GET', `/broadcasts/${id}`);
  if (res.kind !== 'ok' || !res.data || typeof res.data !== 'object') {
    commit(dayDir, ledger, ctx, { kind: 'result', call: `GET /broadcasts/${id}`, http: res.status ?? null, reason: res.reason ?? 'empty readback' });
    throw attention(`${ledger.date}: could not read broadcast ${id} back (${res.reason ?? 'empty'}); nothing was scheduled. Run the command again`);
  }
  const want = { id, name: frozen.name, segment_id: cfg.segment_id, topic_id: cfg.topic_id, from: cfg.from, subject: frozen.subject, preview_text: frozen.edition.preheader, html: frozen.html, text: frozen.text };
  const missing = READBACK_FIELDS.filter((f) => typeof res.data[f] !== 'string');
  const differ = READBACK_FIELDS.filter((f) => !missing.includes(f) && res.data[f] !== want[f]);
  if (missing.length || differ.length) {
    const reason = [missing.length && `missing ${missing.join(', ')}`, differ.length && `differs in ${differ.join(', ')}`].filter(Boolean).join('; ');
    commit(dayDir, ledger, ctx, { kind: 'result', call: `GET /broadcasts/${id}`, http: res.status, reason: `readback ${reason}` }, { state: 'blocked' });
    throw attention(`${ledger.date}: broadcast ${id} does not equal the frozen edition and configuration (${reason}); blocked, nothing was scheduled. A person must check it in Resend`);
  }
  return summary(res.data);
}

const shown = (host, method, path, body) => ({ method, url: `https://${host}${path}`, headers: { Authorization: 'Bearer [redacted]', 'Content-Type': 'application/json' }, ...(body ? { body } : {}) });

async function draftCmd({ file, flags }, ctx) {
  const dry = Boolean(flags['dry-run']);
  const cfg = readConfig(ctx.env, { key: !dry, send: true });
  const now = ctx.now();
  const today = madridDate(now);
  const root = privateRoot(ctx.env, ctx.repoRoot);
  let frozen;
  if (dry) {
    const dayDir = join(root, today);
    if (file) {
      const r = render(readEditionFile(file, ctx.repoRoot), ctx);
      if (existsSync(join(dayDir, 'manifest.json')) && readJson(join(dayDir, 'manifest.json')).digest !== r.digest) throw new Refusal(`${today} is already frozen with another digest; nothing changed`);
      frozen = { ...r, name: broadcastName(r.edition.date, r.digest) };
    } else frozen = loadFrozen(dayDir, ctx);
    const late = scheduleProblems(frozen.edition.date, now);
    if (late.length) throw new Refusal('not draftable now', { problems: late });
    return { ok: true, command: 'draft', dry_run: true, date: today, digest: frozen.digest, request: shown(cfg.host, 'POST', '/broadcasts', createBody(cfg, frozen)), network: 'none', written: 'nothing' };
  }
  const dayDir = dayDirOf(root, today);
  const release = lock(dayDir, now);
  try {
    if (file) {
      const r = render(readEditionFile(file, ctx.repoRoot), ctx);
      if (r.edition.date !== today) throw new Refusal(`the edition is for ${r.edition.date}, not today (${today})`);
      freeze(dayDir, r, ctx);
    }
    frozen = loadFrozen(dayDir, ctx);
    const late = scheduleProblems(frozen.edition.date, now);
    if (late.length) throw new Refusal('not draftable now', { problems: late });
    const ledger = readLedger(dayDir, frozen);
    ctx.secret = cfg.key;
    const call = provider({ key: cfg.key, fetch: ctx.fetch, timeoutMs: ctx.timeoutMs });
    const done = (extra = {}) => ({ ok: true, command: 'draft', date: today, digest: frozen.digest, broadcast_name: frozen.name, broadcast_id: ledger.broadcast_id, state: ledger.state, ...extra });

    if (['schedule_intent', 'schedule_unknown', 'schedule_rejected', 'scheduled'].includes(ledger.state)) return done({ note: 'the draft already exists; nothing was created' });
    if (['draft_stored', 'draft_created'].includes(ledger.state)) {
      if (!ID.test(ledger.broadcast_id ?? '')) throw attention(`${today}: the stored broadcast id is malformed; stop`);
      const b = await readback(call, dayDir, ledger, ledger.broadcast_id, frozen, cfg, ctx, 'read back the stored draft');
      commit(dayDir, ledger, ctx, { kind: 'result', call: `GET /broadcasts/${ledger.broadcast_id}`, reason: 'readback equals the frozen edition' }, { state: 'draft_created', provider_status: b.status });
      return done({ note: 'the draft already exists and equals the frozen edition; nothing was created' });
    }
    if (ledger.state === 'blocked') throw attention(`${today}: the ledger is blocked (${ledger.events.at(-1)?.reason ?? 'see the ledger'}); a person must resolve it`);

    if (['draft_intent', 'draft_unknown'].includes(ledger.state)) {
      const found = await reconcileDraft(call, dayDir, ledger, frozen, cfg, ctx);
      if (found === 'adopted') return done({ note: 'reconciled: the earlier ambiguous request had created the draft; no second broadcast was created' });
      if (!flags['confirm-no-broadcast']) throw attention(`${today}: the outcome of the earlier draft request is unknown and no broadcast named ${frozen.name} was found. Nothing was created. Check the Resend dashboard; only if no such broadcast exists, run draft --confirm-no-broadcast`, { extra: { state: ledger.state } });
      commit(dayDir, ledger, ctx, { kind: 'operator', reason: 'confirmed by a person that no broadcast exists after an unknown outcome; listing also found none' }, { state: 'draft_rejected' });
    }

    // frozen or draft_rejected: create the draft, writing the intent first.
    commit(dayDir, ledger, ctx, { kind: 'intent', call: 'POST /broadcasts', name: frozen.name }, { state: 'draft_intent' });
    const res = await call('POST', '/broadcasts', createBody(cfg, frozen));
    const id = res.kind === 'ok' ? res.data?.id : null;
    if (res.kind === 'ok' && typeof id === 'string' && ID.test(id)) {
      commit(dayDir, ledger, ctx, { kind: 'result', call: 'POST /broadcasts', http: res.status, broadcast_id: id }, { state: 'draft_stored', broadcast_id: id });
      const b = await readback(call, dayDir, ledger, id, frozen, cfg, ctx, 'read back the new draft');
      commit(dayDir, ledger, ctx, { kind: 'result', call: `GET /broadcasts/${id}`, reason: 'readback equals the frozen edition' }, { state: 'draft_created', provider_status: b.status });
      return done();
    }
    if (res.kind === 'rejected') {
      commit(dayDir, ledger, ctx, { kind: 'result', call: 'POST /broadcasts', http: res.status, reason: res.reason, detail: res.detail }, { state: 'draft_rejected' });
      throw new Refusal(`Resend refused the draft (${res.reason}${res.detail ? `: ${res.detail}` : ''}); nothing was created`);
    }
    commit(dayDir, ledger, ctx, { kind: 'result', call: 'POST /broadcasts', http: res.status ?? null, reason: res.kind === 'ok' ? 'success without a usable id' : res.reason, detail: res.detail }, { state: 'draft_unknown' });
    throw attention(`${today}: the draft request had an unknown outcome (${res.kind === 'ok' ? 'no usable id' : res.reason}); run draft again to reconcile by name. It never creates a second broadcast.`);
  } finally { release(); }
}

// Look for the deterministic name among the account's broadcasts. One match is adopted; two or more block the day.
// Every list item must carry a string id and name; one without either fails closed. List items match by exact name
// only (the list omits topic_id and the content), so the single candidate is then read back in full and must equal the
// frozen edition. Live probe (Codex, 2 Dec 2026): the list is {object, data, has_more}, items carry name, after=<id>
// pages.
async function reconcileDraft(call, dayDir, ledger, frozen, cfg, ctx) {
  const matches = [];
  let path = '/broadcasts?limit=100';
  for (let page = 0; page < 5 && path; page++) {
    commit(dayDir, ledger, ctx, { kind: 'intent', call: `GET ${path}`, purpose: 'reconcile by name' });
    const res = await call('GET', path);
    if (res.kind !== 'ok' || !Array.isArray(res.data?.data)) {
      commit(dayDir, ledger, ctx, { kind: 'result', call: `GET ${path}`, http: res.status ?? null, reason: res.reason ?? 'unexpected list shape' }, { state: 'draft_unknown' });
      throw attention(`${ledger.date}: could not list broadcasts to reconcile (${res.reason ?? 'unexpected list shape'}); nothing was created`);
    }
    const incomplete = res.data.data.filter((b) => !(b && typeof b.id === 'string' && ID.test(b.id) && typeof b.name === 'string')).length;
    if (incomplete) {
      commit(dayDir, ledger, ctx, { kind: 'result', call: `GET ${path}`, http: res.status, reason: `${incomplete} listed broadcast${incomplete > 1 ? 's' : ''} without an id or name` }, { state: 'draft_unknown' });
      throw attention(`${ledger.date}: the broadcast list has ${incomplete} item${incomplete > 1 ? 's' : ''} without an id or name, so the earlier draft cannot be reconciled; nothing was created`);
    }
    for (const b of res.data.data) if (b.name === frozen.name) matches.push(b.id);
    const last = res.data.data.at(-1)?.id;
    path = res.data.has_more && typeof last === 'string' && ID.test(last) ? `/broadcasts?limit=100&after=${last}` : null;
  }
  if (matches.length > 1) {
    commit(dayDir, ledger, ctx, { kind: 'result', call: 'reconcile', matches: matches.length, reason: `duplicate broadcasts named ${frozen.name}` }, { state: 'blocked' });
    throw attention(`${ledger.date}: ${matches.length} broadcasts are named ${frozen.name}; the day is blocked and nothing is scheduled. A person must delete the extra drafts in Resend`, { extra: { broadcast_ids: matches } });
  }
  if (matches.length === 0) {
    commit(dayDir, ledger, ctx, { kind: 'result', call: 'reconcile', matches: 0 }, { state: 'draft_unknown' });
    return 'none';
  }
  const id = matches[0];
  const b = await readback(call, dayDir, ledger, id, frozen, cfg, ctx, 'read back the reconciled draft');
  commit(dayDir, ledger, ctx, { kind: 'result', call: 'reconcile', matches: 1, broadcast_id: id, provider_status: b.status }, { state: 'draft_created', broadcast_id: id, provider_status: b.status });
  return 'adopted';
}

async function scheduleCmd({ flags }, ctx) {
  const dry = Boolean(flags['dry-run']);
  const cfg = readConfig(ctx.env, { key: !dry, send: true });
  const now = ctx.now();
  const today = madridDate(now);
  const root = privateRoot(ctx.env, ctx.repoRoot);
  const dayDir = join(root, today);
  if (dry) {
    const frozen = loadFrozen(dayDir, ctx);
    const problems = scheduleProblems(frozen.edition.date, now);
    if (problems.length) throw new Refusal('not schedulable now', { problems });
    const ledger = readLedger(dayDir, frozen);
    const id = ledger.broadcast_id ?? '<id stored by draft>';
    return { ok: true, command: 'schedule', dry_run: true, date: today, state: ledger.state, request: shown(cfg.host, 'POST', `/broadcasts/${id}/send`, { scheduled_at: sendInstant(today).toISOString() }), network: 'none', written: 'nothing' };
  }
  if (!existsSync(dayDir)) throw new Refusal(`${today}: no frozen edition (run preview or draft first)`);
  const release = lock(dayDir, now);
  try {
    const frozen = loadFrozen(dayDir, ctx);
    const problems = scheduleProblems(frozen.edition.date, now);
    if (problems.length) throw new Refusal('not schedulable now', { problems });
    const ledger = readLedger(dayDir, frozen);
    const at = sendInstant(today).toISOString();
    const done = (extra = {}) => ({ ok: true, command: 'schedule', date: today, broadcast_id: ledger.broadcast_id, scheduled_at: ledger.scheduled_at, state: ledger.state, ...extra });
    if (ledger.state === 'scheduled') return done({ note: 'already scheduled; nothing was sent again' });
    if (!['draft_stored', 'draft_created', 'schedule_rejected', 'schedule_intent', 'schedule_unknown'].includes(ledger.state) || !ledger.broadcast_id) throw new Refusal(`${today}: no stored draft id (ledger state ${ledger.state}); run draft first`);
    ctx.secret = cfg.key;
    const call = provider({ key: cfg.key, fetch: ctx.fetch, timeoutMs: ctx.timeoutMs });
    const id = ledger.broadcast_id;
    if (!ID.test(id)) throw attention(`${today}: the stored broadcast id is malformed; stop`);

    // Pre-flight on THAT stored id: read it back; it must equal the frozen edition and the configuration exactly, so
    // an edit made in the dashboard after the freeze is never sent.
    const b = await readback(call, dayDir, ledger, id, frozen, cfg, ctx, 'pre-flight readback before scheduling');
    if (b.status !== 'draft') {
      if (b.status === 'scheduled' && parseInstant(b.scheduled_at) === Date.parse(at)) {
        commit(dayDir, ledger, ctx, { kind: 'result', call: `GET /broadcasts/${id}`, reason: 'already scheduled at the expected instant' }, { state: 'scheduled', scheduled_at: at, provider_status: b.status });
        return done({ note: 'reconciled: already scheduled at the expected instant; nothing was sent again' });
      }
      commit(dayDir, ledger, ctx, { kind: 'result', call: `GET /broadcasts/${id}`, provider_status: b.status, reason: 'not a draft' }, { provider_status: b.status });
      throw attention(`${today}: broadcast ${id} is ${b.status ?? 'in an unknown state'}${b.scheduled_at ? ` for ${b.scheduled_at}` : ''}, not a draft; nothing was scheduled. Check it with status`);
    }

    commit(dayDir, ledger, ctx, { kind: 'intent', call: `POST /broadcasts/${id}/send`, scheduled_at: at }, { state: 'schedule_intent' });
    const res = await call('POST', `/broadcasts/${id}/send`, { scheduled_at: at });
    if (res.kind === 'ok') {
      commit(dayDir, ledger, ctx, { kind: 'result', call: `POST /broadcasts/${id}/send`, http: res.status }, { state: 'scheduled', scheduled_at: at, provider_status: 'scheduled' });
      return done();
    }
    if (res.kind === 'rejected') {
      commit(dayDir, ledger, ctx, { kind: 'result', call: `POST /broadcasts/${id}/send`, http: res.status, reason: res.reason, detail: res.detail }, { state: 'schedule_rejected' });
      throw new Refusal(`Resend refused to schedule broadcast ${id} (${res.reason}${res.detail ? `: ${res.detail}` : ''}); it is still a draft`);
    }
    commit(dayDir, ledger, ctx, { kind: 'result', call: `POST /broadcasts/${id}/send`, http: res.status ?? null, reason: res.reason, detail: res.detail }, { state: 'schedule_unknown' });
    throw attention(`${today}: the schedule request for ${id} had an unknown outcome (${res.reason}); run schedule again: it re-reads that broadcast and only sends the request again if it is still a draft`);
  } finally { release(); }
}

const STAGE = { draft: 'draft', scheduled: 'scheduled', queued: 'sending', sending: 'sending', processing: 'sending', sent: 'sent' };
async function statusCmd({ flags }, ctx) {
  const cfg = readConfig(ctx.env, { key: true });
  const date = flags.date ?? madridDate(ctx.now());
  if (!isValidDate(date)) throw new Refusal(`--date: ${date} is not a valid YYYY-MM-DD date`, { exit: 2 });
  const root = privateRoot(ctx.env, ctx.repoRoot);
  const dayDir = join(root, date);
  if (!existsSync(join(dayDir, 'manifest.json'))) return { ok: true, command: 'status', date, stage: 'not_frozen', delivery: 'not established', network: 'none' };
  let integrity = 'ok';
  let frozen = null;
  try { frozen = loadFrozen(dayDir, ctx, { validate: false }); } catch (e) { integrity = `changed: ${e.message}`; }
  const ledger = readLedger(dayDir, frozen);
  const base = { ok: true, command: 'status', date, digest: ledger.digest, broadcast_name: ledger.broadcast_name, ledger_state: ledger.state, frozen_integrity: integrity, broadcast_id: ledger.broadcast_id, delivery: 'not established', delivery_note: 'Resend broadcast status reports draft, scheduled or sent; "sent" is not delivery, and per-recipient delivery is not read by this tool.' };
  if (!ledger.broadcast_id) return { ...base, stage: 'not_created', network: 'none' };
  if (!ID.test(ledger.broadcast_id)) throw attention(`${date}: the stored broadcast id is malformed`);
  ctx.secret = cfg.key;
  const call = provider({ key: cfg.key, fetch: ctx.fetch, timeoutMs: ctx.timeoutMs });
  const res = await call('GET', `/broadcasts/${ledger.broadcast_id}`);
  if (res.kind !== 'ok') return { ...base, ok: false, stage: 'unknown', provider_error: res.reason ?? res.detail };
  const b = summary(res.data);
  return { ...base, stage: STAGE[b.status] ?? 'unknown', provider: { status: b.status, scheduled_at: b.scheduled_at, sent_at: b.sent_at, segment_id: b.segment_id, topic_id: b.topic_id } };
}

const COMMANDS = { validate: validateCmd, preview: previewCmd, draft: draftCmd, schedule: scheduleCmd, status: statusCmd };

// Entry point, injectable for tests: env, fetch, clock, output streams and the repository root.
export async function main(argv, io = {}) {
  const ctx = {
    env: io.env ?? process.env,
    fetch: io.fetch ?? globalThis.fetch,
    now: io.now ?? (() => new Date()),
    repoRoot: io.repoRoot ?? REPO_ROOT,
    timeoutMs: io.timeoutMs ?? TIMEOUT_MS,
    secret: null,
  };
  const stdout = io.stdout ?? ((s) => process.stdout.write(s));
  const stderr = io.stderr ?? ((s) => process.stderr.write(s));
  const key = ctx.env.NEWSLETTER_RESEND_API_KEY;
  const redact = (s) => (key && key.length >= 4 ? s.split(key).join('[redacted]') : s);
  let command = argv[0] ?? null;
  try {
    const args = parseArgs(argv);
    command = args.command;
    const result = await COMMANDS[command](args, ctx);
    stdout(redact(`${JSON.stringify(result, null, 2)}\n`));
    return 0;
  } catch (e) {
    const known = e instanceof Refusal;
    const out = { ok: false, command, error: redact(known ? e.message : `unexpected error: ${e?.message ?? e}`), ...(e.problems ? { problems: e.problems.map(redact) } : {}), ...(e.extra ?? {}) };
    stdout(redact(`${JSON.stringify(out, null, 2)}\n`));
    stderr(redact(`daily-send: ${out.error}${out.problems ? `\n- ${out.problems.join('\n- ')}` : ''}\n`));
    return known ? e.exit : 1;
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).then((code) => { process.exitCode = code; });
}
