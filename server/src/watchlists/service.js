// Watchlists (WH-WATCHLISTS-20261207): storage, access and the change summary over D1. The pure rules live in
// server/src/watchlists/model.js; the history comes from the one deployment history model
// (server/src/deployments/service.js), so a summary never shows what the matching rows route would not.
//
// Ownership: every query names the account; another account's list is "not found", never "forbidden".
// Access to lists: a browser session (cookie or Bearer) reads and writes; an agent API key only with an explicit grant
// in watchlist_agent_grants (read, or read and write); an OAuth connection only with the consented scopes
// watchlists:read or watchlists:write. Nothing else, including Planner case grants, gives list access.
// Content: what an item shows follows the reader's catalogue access (accessOf), never the list.

import { HttpError } from '../http.js';
import { base64url, hmacSha256Hex, newId, randomToken } from '../crypto.js';
import { loadHistoryModel } from '../deployments/service.js';
import { readGraph } from '../relations/store.js';
import { readEvidenceEvents } from '../benchmarks/public.js';
import { readOfferIndex } from '../offers/public.js';
import { readSoftwareSource } from './software-events.js';
import {
  COVERAGE, CRITERION_LABELS, LIMITS, MATCH_MODES, WatchInputError, buildTargets, checkCombination, combineModels, combinedSnapshot,
  familiesOf, findTargets, followedWithoutHistory, missingSource,
  checkCursor, matchEntries, pageLimit, parseReviewToken, summarise, unreadOf, validCriteria, validMatch, validName, windowOf,
} from './model.js';

const missingTable = (e) => /no such table/i.test(String(e?.message ?? e));
const iso = (t) => (t == null ? null : new Date(Number(t) * 1000).toISOString());
export const WATCH_SCOPES = Object.freeze(['watchlists:read', 'watchlists:write']);

export function inputError(e) {
  if (!(e instanceof WatchInputError)) return e;
  const out = new HttpError(e.status, e.code);
  out.body = { detail: e.detail };
  return out;
}
const unavailable = () => Object.assign(new HttpError(503, 'watchlists_unavailable'), { body: { detail: 'Watchlists are not available yet on this server.' } });

// 'write', 'read' or 'none' for an authenticated account (authenticate + oauthAccount).
export async function watchAccessOf(db, account) {
  if (!account) return 'none';
  if (account.oauthScopes) return account.oauthScopes.includes('watchlists:write') ? 'write' : account.oauthScopes.includes('watchlists:read') ? 'read' : 'none';
  if (account.kind === 'session') return 'write';
  if (account.kind !== 'api_key') return 'none';
  try {
    const row = await db.prepare('SELECT access FROM watchlist_agent_grants WHERE credential_id = ? AND account_id = ?').bind(account.tokenHash, account.accountId).first();
    return row?.access === 'write' ? 'write' : row?.access === 'read' ? 'read' : 'none';
  } catch (e) {
    if (missingTable(e)) return 'none';
    throw e;
  }
}
export async function requireWatch(db, account, level) {
  if (!account) throw new HttpError(401, 'authentication_required');
  const access = await watchAccessOf(db, account);
  if (access === 'none') throw Object.assign(new HttpError(403, 'watchlist_access_not_granted'), { body: { detail: 'This credential has no watchlist access. The account owner can grant read or write access to an API key under API keys in the app, or approve watchlist permissions for an OAuth connection.' } });
  if (level === 'write' && access !== 'write') throw Object.assign(new HttpError(403, 'watchlist_write_not_granted'), { body: { detail: 'This credential may read watchlists but not change them.' } });
  return access;
}
export function reviewerOf(account) {
  if (account.oauthScopes) return 'OAuth agent connection';
  if (account.kind === 'api_key') return `Agent API key ${account.tokenHash.slice(0, 12)}`;
  return account.via === 'cookie' ? 'Web app' : 'Browser session token';
}

// ---- Context: history model, identities, ledger -------------------------------------------------------------------------

// Benchmark evidence (WH-EVAL3) is read from the validated public snapshot. When it cannot be read, Deployments-only
// lists keep working, and a list that follows benchmark criteria is refused (503), never shown as "no changes". Software
// events and commercial offers (WH-AGENTS P2) follow the same rule.
// Every call that syncs the ledger reads every source, so a publication is sequenced when it is first served and not when
// somebody starts to follow it: adding a criterion later never turns an old publication into a new one. criteria (only
// their types are read) bind the history cursors to the sources this list uses. ledger: false reads only those.
export async function loadContext(db, scope, fetchPublic = null, criteria = [], { ledger = true } = {}) {
  const { model, snapshot } = await loadHistoryModel(db, scope);
  const raw = await readGraph(db, 'preview').catch((e) => { if (missingTable(e)) return null; throw e; });
  const graph = raw ? JSON.parse(raw) : null;
  const need = familiesOf(criteria);
  const source = async (family, read) => {
    if (!fetchPublic || !(ledger || need.has(family))) return null;
    try { return await read(fetchPublic); } catch { return null; }
  };
  const [events, software, offers] = await Promise.all([source('benchmark', readEvidenceEvents), source('software', readSoftwareSource), source('offer', readOfferIndex)]);
  const targets = buildTargets({ graph, records: [...model.records.values()], events, software, offers });
  const bound = { software: need.has('software') ? software : null, offers: need.has('offer') ? offers : null };
  return { model: combineModels(model, events, { software, offers }), snapshot: combinedSnapshot(snapshot, events, bound), deploymentSnapshot: snapshot, targets, scope, events };
}
const criteriaOf = (row) => JSON.parse(row.criteria_json);
const needSources = (ctx, criteria) => {
  const s = missingSource(criteria, ctx.targets);
  if (s) throw Object.assign(new HttpError(503, s.code), { body: { detail: `This list follows a source that cannot be read right now (${s.name.toLowerCase()}). Nothing is shown rather than an incomplete summary; try again later.` } });
};

// The review ledger gives every served product update one sequence number, in the order the service first sees it
// (several new ones at once: by product publication time, then id). Historical backfill never enters it. Rows are only
// added, never changed, so repeated reads never create alerts.
export async function syncLedger(db, model, now) {
  const read = async () => (await db.prepare('SELECT seq, update_id FROM watch_event_ledger').all()).results ?? [];
  let rows;
  try { rows = await read(); } catch (e) { if (missingTable(e)) throw unavailable(); throw e; }
  const known = new Set(rows.map((r) => r.update_id));
  const fresh = model.entries.filter((e) => e.origin === 'product_update' && e.first_published_at && !known.has(e.update_id))
    .sort((a, b) => String(a.first_published_at).localeCompare(String(b.first_published_at)) || a.update_id.localeCompare(b.update_id));
  if (fresh.length) {
    await db.batch(fresh.map((e) => db.prepare('INSERT OR IGNORE INTO watch_event_ledger (update_id, first_published_at, observed_at) VALUES (?, ?, ?)').bind(e.update_id, String(e.first_published_at), now)));
    rows = await read();
  }
  return { seqOf: new Map(rows.map((r) => [r.update_id, Number(r.seq)])), maxSeq: rows.reduce((m, r) => Math.max(m, Number(r.seq)), 0) };
}

// ---- Lists ------------------------------------------------------------------------------------------------------------

const POLICY = Object.freeze({
  baseline: 'When a list is created, every change already published becomes history. Only changes Why Humanoid? publishes after that can appear as new.',
  edits: 'Changing what a list follows keeps its review boundary: matching changes published after the last review appear as new; earlier ones stay in history. A rename changes nothing else.',
  review: 'Reading a list or its changes never marks anything reviewed. Only an explicit review does, with the token of the page you read, and only up to that page.',
});

function rowView(r) {
  return {
    id: r.id,
    name: r.name,
    match: r.match_mode,
    match_label: r.match_mode === 'all' ? 'Every criterion must match' : 'At least one criterion must match',
    criteria: JSON.parse(r.criteria_json).map((c) => ({ ...c, type_label: CRITERION_LABELS[c.type] })),
    revision: Number(r.revision),
    created_at: iso(r.created_at),
    updated_at: iso(r.updated_at),
    review: { reviewed_at: iso(r.reviewed_at), reviewed_by: r.reviewed_by ?? null, baseline_at: iso(r.created_at), policy: POLICY },
  };
}
const asList = (r) => ({ ...r, match: r.match_mode, criteria: JSON.parse(r.criteria_json) });

// ---- Signed review tokens and cursors --------------------------------------------------------------------------------
// Each list has a private random proof_key (never returned, never logged, deleted with the list). Review tokens and page
// cursors carry an HMAC over the account, the list, and their exact payload, so a client cannot make up an in-range
// value, alter one, or reuse one issued for another list. No new secret is needed: the key lives in the list's own row.
const SIG_LEN = 32;
const sign = async (row, purpose, payload) => (await hmacSha256Hex(row.proof_key, `${purpose}|${row.account_id}|${row.id}|${payload}`)).slice(0, SIG_LEN);
const sameText = (a, b) => {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
};
const b64json = (obj) => base64url(new TextEncoder().encode(JSON.stringify(obj)));
const unb64json = (s) => {
  try {
    const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/'));
    return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(bin, (ch) => ch.charCodeAt(0))));
  } catch { return undefined; }
};
async function signCursor(row, state) {
  if (!state) return null;
  const body = b64json(state);
  return `${body}.${await sign(row, 'cursor', body)}`;
}
async function readCursor(row, raw, expect) {
  if (raw === undefined || raw === null || raw === '') return null;
  const bad = () => new WatchInputError('invalid_cursor', 'The cursor is not one this server issued for this list, view and window; start again without a cursor.');
  const m = typeof raw === 'string' && raw.length <= 600 ? /^([A-Za-z0-9_-]{1,560})\.([0-9a-f]{32})$/.exec(raw) : null;
  if (!m || !sameText(m[2], await sign(row, 'cursor', m[1]))) throw bad();
  const state = unb64json(m[1]);
  if (state === undefined) throw bad();
  return checkCursor(state, expect);
}
const reviewPayload = (revision, seq) => `${revision}.${seq}`;
async function signReview(row, seq) {
  if (seq === null || seq === undefined) return null;
  const payload = reviewPayload(Number(row.revision), seq);
  return `wr2.${payload}.${await sign(row, 'review', payload)}`;
}

async function ownRows(db, accountId) {
  try {
    return (await db.prepare('SELECT * FROM watchlists WHERE account_id = ? ORDER BY created_at, id').bind(accountId).all()).results ?? [];
  } catch (e) { if (missingTable(e)) throw unavailable(); throw e; }
}
async function ownRow(db, accountId, id) {
  if (typeof id !== 'string' || !/^wl_[A-Za-z0-9_-]{6,64}$/.test(id)) throw new HttpError(404, 'watchlist_not_found');
  let row;
  try { row = await db.prepare('SELECT * FROM watchlists WHERE id = ? AND account_id = ?').bind(id, accountId).first(); } catch (e) { if (missingTable(e)) throw unavailable(); throw e; }
  if (!row) throw new HttpError(404, 'watchlist_not_found');
  return row;
}
const counts = (ctx, row, seqOf) => {
  const missing = missingSource(criteriaOf(row), ctx.targets);
  if (missing) return { matched: null, since_review: null, unavailable: missing.code };
  const matched = matchEntries(ctx.model, asList(row), ctx.targets);
  return { matched: matched.length, since_review: unreadOf(matched, seqOf, row).length };
};

export async function listWatchlists(db, account, { scope, now, fetchPublic = null }) {
  const rows = await ownRows(db, account.accountId);
  if (!rows.length) return { watchlists: [], limit: LIMITS.lists, coverage: COVERAGE, policy: POLICY };
  const ctx = await loadContext(db, scope, fetchPublic, rows.flatMap(criteriaOf));
  const { seqOf } = await syncLedger(db, ctx.model, now);
  return { watchlists: rows.map((r) => ({ ...rowView(r), counts: counts(ctx, r, seqOf) })), limit: LIMITS.lists, coverage: COVERAGE, policy: POLICY };
}

export async function getWatchlist(db, account, id, { scope, now, fetchPublic = null }) {
  const row = await ownRow(db, account.accountId, id);
  const ctx = await loadContext(db, scope, fetchPublic, criteriaOf(row));
  const { seqOf } = await syncLedger(db, ctx.model, now);
  return { watchlist: { ...rowView(row), counts: counts(ctx, row, seqOf) }, coverage: { ...COVERAGE, followed_without_history: followedWithoutHistory(ctx.model, asList(row), ctx.targets) } };
}

export async function createWatchlist(db, account, body, { scope, now, fetchPublic = null }) {
  const b = body ?? {};
  const unknown = Object.keys(b).filter((k) => !['name', 'match', 'criteria'].includes(k));
  if (unknown.length) throw inputError(new WatchInputError('invalid_watchlist', `unsupported fields: ${unknown.join(', ')}`));
  const ctx = await loadContext(db, scope, fetchPublic, b.criteria);
  let name; let match; let criteria;
  try { name = validName(b.name); match = validMatch(b.match); criteria = checkCombination(validCriteria(b.criteria, ctx.targets), match); } catch (e) { throw inputError(e); }
  const existing = await ownRows(db, account.accountId);
  if (existing.length >= LIMITS.lists) throw Object.assign(new HttpError(409, 'watchlist_limit_reached'), { body: { detail: `An account keeps at most ${LIMITS.lists} watchlists.` } });
  const { maxSeq } = await syncLedger(db, ctx.model, now);
  const id = newId('wl');
  await db.prepare('INSERT INTO watchlists (id, account_id, name, match_mode, criteria_json, revision, baseline_seq, reviewed_seq, reviewed_at, reviewed_by, created_at, updated_at, proof_key) VALUES (?, ?, ?, ?, ?, 1, ?, ?, NULL, NULL, ?, ?, ?)')
    .bind(id, account.accountId, name, match, JSON.stringify(criteria), maxSeq, maxSeq, now, now, randomToken('', 32)).run();
  return getWatchlist(db, account, id, { scope, now, fetchPublic });
}

// body: any of name, match, criteria, and optionally revision (the revision the caller last read; a mismatch is 409).
export async function updateWatchlist(db, account, id, body, { scope, now, fetchPublic = null }) {
  const row = await ownRow(db, account.accountId, id);
  const b = body ?? {};
  const unknown = Object.keys(b).filter((k) => !['name', 'match', 'criteria', 'revision'].includes(k));
  if (unknown.length) throw inputError(new WatchInputError('invalid_watchlist', `unsupported fields: ${unknown.join(', ')}`));
  if ('revision' in b && b.revision !== Number(row.revision)) throw Object.assign(new HttpError(409, 'watchlist_changed'), { body: { detail: 'The list changed since you read it. Read it again, then edit.', revision: Number(row.revision) } });
  const ctx = ('criteria' in b || 'match' in b) ? await loadContext(db, scope, fetchPublic, b.criteria) : null;
  let name = row.name; let match = row.match_mode; let criteria = row.criteria_json;
  try {
    if ('name' in b) name = validName(b.name);
    if ('match' in b) match = validMatch(b.match);
    if ('criteria' in b) criteria = JSON.stringify(validCriteria(b.criteria, ctx.targets));
    if ('criteria' in b || 'match' in b) checkCombination(JSON.parse(criteria), match);
  } catch (e) { throw inputError(e); }
  const ruleChanged = match !== row.match_mode || criteria !== row.criteria_json;
  const result = await db.prepare('UPDATE watchlists SET name = ?, match_mode = ?, criteria_json = ?, revision = revision + ?, updated_at = ? WHERE id = ? AND account_id = ? AND revision = ?')
    .bind(name, match, criteria, ruleChanged ? 1 : 0, now, row.id, account.accountId, row.revision).run();
  if (!result?.meta?.changes) throw Object.assign(new HttpError(409, 'watchlist_changed'), { body: { detail: 'The list changed while you edited it. Read it again, then edit.' } });
  return getWatchlist(db, account, id, { scope, now, fetchPublic });
}

export async function deleteWatchlist(db, account, id) {
  const row = await ownRow(db, account.accountId, id);
  const result = await db.prepare('DELETE FROM watchlists WHERE id = ? AND account_id = ?').bind(row.id, account.accountId).run();
  if (!result?.meta?.changes) throw new HttpError(404, 'watchlist_not_found');
  return { deleted: true, id: row.id };
}

// ---- Changes and review -------------------------------------------------------------------------------------------------

// params: view (since_review | history), from, to (history), limit, cursor.
export async function watchlistChanges(db, account, id, params, { scope, now, fetchPublic = null }) {
  const row = await ownRow(db, account.accountId, id);
  const p = params ?? {};
  const unknown = Object.keys(p).filter((k) => !['view', 'from', 'to', 'limit', 'cursor'].includes(k) && p[k] !== undefined);
  if (unknown.length) throw inputError(new WatchInputError('unsupported_parameter', `unsupported parameters: ${unknown.join(', ')}`));
  const view = p.view ?? 'since_review';
  if (!['since_review', 'history'].includes(view)) throw inputError(new WatchInputError('invalid_view', 'view is since_review or history'));
  const today = new Date(now * 1000).toISOString().slice(0, 10);
  let window; let limit; let cursor;
  try {
    if (view === 'since_review' && (p.from || p.to)) throw new WatchInputError('invalid_window', 'from and to apply to the history view only; since_review lists every unread change');
    window = windowOf({ from: p.from, to: p.to }, today);
    limit = pageLimit(p.limit);
  } catch (e) { throw inputError(e); }
  const list = asList(row);
  const ctx = await loadContext(db, scope, fetchPublic, list.criteria);
  // An unreadable source is a 503 before the cursor is checked: the cursor is not stale, the source is missing.
  needSources(ctx, list.criteria);
  try {
    cursor = await readCursor(row, p.cursor, { view, revision: Number(row.revision), window, snapshot: ctx.snapshot ?? null });
  } catch (e) { throw inputError(e); }
  const { seqOf } = await syncLedger(db, ctx.model, now);
  const matched = matchEntries(ctx.model, list, ctx.targets);
  const body = summarise({ matched, seqOf, watchlist: list, scope, view, window, limit, cursor, today, snapshot: ctx.snapshot ?? null });
  body.next_cursor = await signCursor(row, body.next_cursor);
  body.review_token = await signReview(row, body.review_token);
  return {
    watchlist: rowView(row),
    ...body,
    access_note: scope === 'full' ? 'Full Deployments detail (your data access).' : 'Public Deployments fields. Milestone summaries, limitations, event dates and corrections come with the Deployments data subscription.',
    coverage: { ...COVERAGE, followed_without_history: followedWithoutHistory(ctx.model, list, ctx.targets), identity_index: ctx.targets.graph ? 'available' : 'unavailable', benchmark_evidence: ctx.targets.evidence ? 'available' : 'unavailable', software_events: ctx.targets.software ? 'available' : 'unavailable', commercial_offers: ctx.targets.offers ? 'available' : 'unavailable' },
    snapshot: ctx.deploymentSnapshot ?? null,
    generated_at: iso(now),
  };
}

export async function markReviewed(db, account, id, body, { now, scope, fetchPublic = null }) {
  const row = await ownRow(db, account.accountId, id);
  let token;
  try { token = parseReviewToken(body?.review_token); } catch (e) { throw inputError(e); }
  // Only a token this server signed for this account and list counts: a made-up, altered or other list's token is
  // refused before anything else, whatever its numbers.
  if (!sameText(token.sig, await sign(row, 'review', reviewPayload(token.revision, token.seq)))) throw inputError(new WatchInputError('invalid_review_token', 'review_token is not one this server issued for this watchlist'));
  if (token.revision !== Number(row.revision)) throw Object.assign(new HttpError(409, 'review_token_stale'), { body: { detail: 'The list criteria changed after this page was read. Read the since_review view again before marking it reviewed.', revision: Number(row.revision) } });
  const max = (await db.prepare('SELECT COALESCE(MAX(seq), 0) AS m FROM watch_event_ledger').first())?.m ?? 0;
  if (token.seq > Number(max)) throw inputError(new WatchInputError('invalid_review_token', 'review_token is not one this server issued'));
  // Forward only, and only for this revision: an older token never moves the boundary back, and a concurrent edit makes
  // this statement change nothing (the caller is told to read again).
  const result = await db.prepare('UPDATE watchlists SET reviewed_seq = ?, reviewed_at = ?, reviewed_by = ? WHERE id = ? AND account_id = ? AND revision = ? AND reviewed_seq < ?')
    .bind(token.seq, now, reviewerOf(account), row.id, account.accountId, token.revision, token.seq).run();
  const changed = Boolean(result?.meta?.changes);
  if (!changed) {
    const current = await ownRow(db, account.accountId, id);
    if (Number(current.revision) !== token.revision) throw Object.assign(new HttpError(409, 'review_token_stale'), { body: { detail: 'The list criteria changed meanwhile. Read the since_review view again.' } });
  }
  const view = await getWatchlist(db, account, id, { scope, now, fetchPublic });
  return { reviewed: changed, already_reviewed: !changed, ...view, note: 'Changes after this token, including later pages and new publications, stay unread.' };
}

// ---- Targets and agent grants -----------------------------------------------------------------------------------------

export async function watchTargets(db, { type, q }, { fetchPublic = null } = {}) {
  const ctx = await loadContext(db, 'public', fetchPublic, [{ type }], { ledger: false });
  try { return findTargets(ctx.targets, { type, q }); } catch (e) { throw inputError(e); }
}

export async function listAgentAccess(db, account) {
  const { results: keys } = await db.prepare("SELECT token_hash, label, created_at, last_used_at FROM credentials WHERE account_id = ? AND kind = 'api_key' AND revoked_at IS NULL AND (expires_at IS NULL) ORDER BY created_at DESC").bind(account.accountId).all();
  let grants = [];
  try { grants = (await db.prepare('SELECT credential_id, access, updated_at FROM watchlist_agent_grants WHERE account_id = ?').bind(account.accountId).all()).results ?? []; } catch (e) { if (!missingTable(e)) throw e; }
  const by = new Map(grants.map((g) => [g.credential_id, g]));
  return {
    keys: (keys ?? []).map((k) => ({ id: k.token_hash.slice(0, 12), label: k.label, created_at: k.created_at, last_used_at: k.last_used_at, watchlists: by.get(k.token_hash)?.access ?? 'none', granted_at: iso(by.get(k.token_hash)?.updated_at) })),
    access_levels: { none: 'No watchlist access (the default for every key).', read: 'Read your watchlists and their changes.', write: 'Read, create, edit, delete and mark changes reviewed.' },
    oauth: 'OAuth agent connections ask for watchlists:read or watchlists:write when you approve them; revoke them under API keys.',
  };
}

export async function setAgentAccess(db, account, keyId, body, now) {
  if (!/^[0-9a-f]{12}$/.test(keyId)) throw new HttpError(404, 'api_key_not_found');
  const access = body?.access;
  if (!['none', 'read', 'write'].includes(access) || Object.keys(body ?? {}).some((k) => k !== 'access')) throw Object.assign(new HttpError(400, 'invalid_access'), { body: { detail: 'access is none, read or write' } });
  const key = await db.prepare("SELECT token_hash FROM credentials WHERE account_id = ? AND kind = 'api_key' AND revoked_at IS NULL AND expires_at IS NULL AND substr(token_hash, 1, 12) = ?").bind(account.accountId, keyId).first();
  if (!key) throw new HttpError(404, 'api_key_not_found');
  try {
    if (access === 'none') await db.prepare('DELETE FROM watchlist_agent_grants WHERE credential_id = ? AND account_id = ?').bind(key.token_hash, account.accountId).run();
    else await db.prepare('INSERT INTO watchlist_agent_grants (credential_id, account_id, access, created_at, updated_at) VALUES (?, ?, ?, ?, ?) ON CONFLICT (credential_id) DO UPDATE SET access = excluded.access, updated_at = excluded.updated_at WHERE watchlist_agent_grants.account_id = excluded.account_id').bind(key.token_hash, account.accountId, access, now, now).run();
  } catch (e) { if (missingTable(e)) throw unavailable(); throw e; }
  return listAgentAccess(db, account);
}

export { MATCH_MODES };
