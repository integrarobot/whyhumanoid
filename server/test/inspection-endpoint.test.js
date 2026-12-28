import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { setup, sendWebhook, subscriptionEvent, signIn } from './helpers.js';
import { ownerWithCase, FIXTURES } from './planner-fixtures.js';
import { authenticate, SESSION_COOKIE } from '../src/auth.js';
import { isInternalEmail } from '../src/access/internal.js';
import { invited } from '../src/community/access.js';
import { readMedia } from '../src/planner/intake/service.js';
import { traceEndpoint } from '../src/planner/inspection/endpoint.mjs';
import { digest, compact } from '../src/planner/inspection/trace.mjs';
import { clean } from '../src/planner/inspection/maintenance.mjs';

const ORIGIN = 'https://whyhumanoid.com', RESOURCE = 'https://api.test/mcp/planner';
const PNG = Uint8Array.from(Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aTioAAAAASUVORK5CYII=', 'base64'));
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const ddl = readFileSync(new URL('../../ops/planner/review-r6/proposal.sql', import.meta.url), 'utf8');
const scopes = ['planner:read', 'planner:write', 'planner:media', 'planner:request'];

// The only D1 adapter is the repository's existing in-memory SQLite harness.
// Native routes issue the real session, API key, grants, OAuth and entitlements.
async function fixture({ oauth = false, capabilities = { write: true, media: true, request: true } } = {}) {
  const ctx = await setup({ plannerIntakeEnabled: true, mcpOAuthResource: RESOURCE });
  ctx.setNow(Math.floor(Date.now() / 1000));
  const owner = await ownerWithCase(ctx, 'inspection@example.com', FIXTURES.healthcare);
  await sendWebhook(ctx, subscriptionEvent({ accountId: owner.accountId, created: ctx.now() }));
  for (const sql of ddl.split(';').filter(value => value.trim())) await ctx.db.prepare(sql).run();
  const f = { ctx, owner, diagnostics: [], sessions: [], body: null };
  f.binding = { withSession(mode) { f.sessions.push(mode); return ctx.db; } };
  f.endpoint = traceEndpoint({ enabled: true, origin: ORIGIN, authenticate, isInternalEmail, invited, readMedia,
    config: ctx.config, diagnose: event => f.diagnostics.push(event) });
  f.form = body => ctx.call('POST', '/v1/mcp-oauth/token', {
    body: new URLSearchParams(body).toString(), headers: { 'content-type': 'application/x-www-form-urlencoded' },
  });
  f.connect = async () => {
    const registered = await ctx.call('POST', '/v1/mcp-oauth/register', { body: {
      client_name: 'Synthetic inspection review', redirect_uris: ['https://client.example.com/callback'], token_endpoint_auth_method: 'none',
    } });
    assert.equal(registered.status, 201);
    const client = await registered.json(), verifier = 'z'.repeat(50);
    const params = { client_id: client.client_id, redirect_uri: client.redirect_uris[0], response_type: 'code',
      scope: scopes.join(' '), resource: RESOURCE, code_challenge_method: 'S256',
      code_challenge: createHash('sha256').update(verifier).digest('base64url') };
    const begun = await ctx.call('GET', '/v1/mcp-oauth/authorize?' + new URLSearchParams(params));
    assert.equal(begun.status, 302);
    const authorization = new URL(begun.headers.get('location')).hash.slice('#oauth/'.length);
    const accepted = await ctx.call('POST', '/v1/mcp-oauth/consent/' + authorization, {
      token: owner.session, body: { allow: true, case_id: owner.caseId, scopes },
    });
    assert.equal(accepted.status, 200);
    const code = new URL((await accepted.json()).redirect).searchParams.get('code');
    const exchanged = await f.form({ grant_type: 'authorization_code', client_id: client.client_id,
      redirect_uri: params.redirect_uri, code, code_verifier: verifier, resource: RESOURCE });
    assert.equal(exchanged.status, 200);
    return { client, tokens: await exchanged.json() };
  };
  if (oauth) {
    Object.assign(f, await f.connect());
    f.key = f.tokens.access_token;
  } else {
    const key = await ctx.call('POST', '/v1/api-keys', { token: owner.session, body: { label: 'Synthetic inspection key' } });
    assert.equal(key.status, 201);
    f.key = (await key.json()).api_key;
    const listed = await (await ctx.call('GET', '/v1/api-keys', { token: owner.session })).json();
    const granted = await ctx.call('POST', `/v1/planner/cases/${owner.caseId}/grants`, {
      token: owner.session, body: { key_id: listed.keys[0].id, ...capabilities },
    });
    assert.equal(granted.status, 201);
  }
  f.keyHash = await digest(f.key);
  f.sessionHash = await digest(owner.session);
  f.currentGrant = () => ctx.db.prepare('SELECT id FROM planner_grants WHERE credential_id=? AND case_id=? AND revoked_at IS NULL')
    .bind(f.keyHash, owner.caseId).first();
  f.originalGrant = (await f.currentGrant()).id;
  f.call = (op, fields = {}, options = {}) => {
    const id = options.caseId ?? owner.caseId;
    const session = options.session === undefined ? owner.session : options.session;
    const request = new Request(`${ORIGIN}/v1/planner/cases/${id}/inspection/${op}${options.query ?? ''}`, {
      method: 'POST', headers: { origin: ORIGIN, 'content-type': 'application/json',
        ...(session ? { cookie: `${SESSION_COOKIE}=${session}` } : {}), ...options.headers },
      body: Object.hasOwn(options, 'raw') ? options.raw : JSON.stringify({ id, ...fields }),
    });
    return f.endpoint(request, f.binding);
  };
  f.open = async () => {
    const response = await f.call('view');
    assert.equal(response.status, 200, await response.clone().text());
    f.view = await response.json();
    f.body = { id: owner.caseId, view: f.view.view };
    return f.view;
  };
  f.refresh = async () => {
    const response = await f.form({ grant_type: 'refresh_token', client_id: f.client.client_id,
      resource: RESOURCE, refresh_token: f.tokens.refresh_token });
    assert.equal(response.status, 200, await response.clone().text());
    f.tokens = await response.json();
    f.key = f.tokens.access_token;
    f.keyHash = await digest(f.key);
  };
  f.media = async (suffix = 'one') => {
    const id = 'pm_inspection_' + suffix, hash = sha(PNG);
    await ctx.db.prepare(`INSERT INTO planner_media(id,case_id,operation_id,account_id,credential_id,filename,mime,bytes,sha256,task_ref,source_note,status,created_at,completed_at)
 VALUES(?,?,?,?,?,?,'image/png',?,?,?,?,'complete',?,?)`)
      .bind(id, owner.caseId, 'inspection_upload_' + suffix, owner.accountId, f.keyHash, 'synthetic.png', PNG.length,
        hash, owner.tasks[0].id, 'Synthetic fixture only', ctx.now(), ctx.now()).run();
    await ctx.db.prepare('INSERT INTO planner_media_chunks(media_id,seq,data) VALUES(?,0,?)').bind(id, PNG).run();
    return { id, hash };
  };
  await f.open();
  return f;
}
async function draftBody(f, seed = 1) {
  const output = { report: await digest('inspection-report-' + seed), generator: 'ceramic-crossed/2.0', provider: 'fixture',
    seed, tool: 'S1.relative', result: 'PASS', TP: 16, TN: 16, FP: 0, FN: 0, offset: 0, rejected: 0 };
  return { ...f.body, action: 'draft', output, digest: await digest(compact(output)) };
}
async function permit(f, body) {
  const response = await f.call('consent', body);
  assert.equal(response.status, 200, await response.clone().text());
  return { ...body, ...await response.json() };
}
const rowCount = async (f, table) => (await f.ctx.db.prepare('SELECT COUNT(*) AS n FROM ' + table).first()).n;
async function history(f, extra = {}) {
  const response = await f.call('recent', { ...f.body, ...extra });
  assert.equal(response.status, 200, await response.clone().text());
  return response.json();
}

test('view captures revision and trace; a revision change before consent or use is denied', async () => {
  const f = await fixture();
  const current = await f.ctx.db.prepare('SELECT revision FROM planner_cases WHERE id=?').bind(f.owner.caseId).first();
  assert.equal(f.view.revision, current.revision);
  assert.equal(f.view.trace, 0);
  const stale = await draftBody(f);
  await f.ctx.db.prepare('UPDATE planner_cases SET revision=revision+1 WHERE id=?').bind(f.owner.caseId).run();
  assert.equal((await f.call('consent', stale)).status, 403);
  assert.equal(await rowCount(f, 'lab_consent'), 0);
  await f.open();
  const granted = await permit(f, await draftBody(f));
  await f.ctx.db.prepare('UPDATE planner_cases SET revision=revision+1 WHERE id=?').bind(f.owner.caseId).run();
  assert.equal((await f.call('use', granted)).status, 403);
  assert.equal(await rowCount(f, 'lab_receipts'), 0);
  assert.deepEqual(f.diagnostics, []);
  assert.ok(f.sessions.every(mode => mode === 'first-primary'));
});

test('a changed trace head requires a fresh view for draft consent; sibling drafts become obsolete', async () => {
  const f = await fixture(), first = await permit(f, await draftBody(f, 1)), sibling = await permit(f, await draftBody(f, 2));
  const json = await permit(f, { ...f.body, action: 'json', digest: await digest('local JSON') });
  assert.equal((await f.call('use', first)).status, 200);
  assert.equal((await f.call('use', sibling)).status, 403);
  assert.equal((await f.call('consent', await draftBody(f, 3))).status, 403);
  assert.equal((await f.call('use', json)).status, 200);
  assert.equal((await history(f)).operations.find(row => row.ref === sha(sibling.ticket)).state, 'obsolete');
  await f.open();
  assert.equal(f.view.trace, 1);
  const next = await permit(f, await draftBody(f, 3));
  assert.equal((await (await f.call('use', next)).json()).trace, 2);
});

test('native OAuth refresh preserves history, cursor, pending use, recovery and explicit renewal; stale-view revocation stops it', async () => {
  const f = await fixture({ oauth: true }), media = await f.media();
  const first = await permit(f, await draftBody(f, 1));
  assert.equal((await f.call('use', first)).status, 200);
  await f.open();
  const pending = await permit(f, await draftBody(f, 2));
  const original = await permit(f, { ...f.body, action: 'original', digest: media.hash });
  const bytes = await f.call('use', original);
  assert.equal(bytes.status, 200);
  assert.deepEqual(new Uint8Array(await bytes.arrayBuffer()), PNG);
  for (let seed = 10; seed < 35; seed++) await permit(f, { ...f.body, action: 'json', digest: await digest('json-' + seed) });
  const page = await history(f);
  assert.equal(page.operations.length, 20);
  assert.ok(page.nextCursor);
  await f.refresh();
  assert.notEqual((await f.currentGrant()).id, f.originalGrant);
  const identities = (await f.ctx.db.prepare('SELECT meter_id FROM mcp_oauth_tokens').all()).results;
  assert.equal(new Set(identities.map(row => row.meter_id)).size, 1);
  const rest = await history(f, { cursor: page.nextCursor });
  const rows = [...page.operations, ...rest.operations];
  assert.equal(rows.length, 28);
  assert.equal(new Set(rows.map(row => row.ref)).size, 28);
  assert.ok(rows.some(row => row.trace === 1));
  assert.equal((await f.call('receipt', original)).status, 200);
  assert.equal((await f.call('recover', { ...f.body, action: 'draft', digest: first.digest })).status, 200);
  assert.equal((await (await f.call('use', pending)).json()).trace, 2);
  await f.open();
  assert.equal((await f.call('consent', await draftBody(f, 1))).status, 403, 'an already retained report cannot get an unusable consent');
  const renewed = await permit(f, { ...f.body, action: 'original', digest: media.hash, renew: await digest(original.ticket) });
  assert.equal((await f.call('use', renewed)).status, 200);
  assert.equal((await history(f)).operations.find(row => row.ref === sha(renewed.ticket)).renewed_from, sha(original.ticket));
  const revoked = await f.ctx.call('POST', `/v1/planner/cases/${f.owner.caseId}/grants/${f.originalGrant}/revoke`, { token: f.owner.session, body: {} });
  assert.equal(revoked.status, 200);
  assert.equal((await f.call('recent', f.body)).status, 403);
  assert.equal((await f.call('recover', { ...f.body, action: 'draft', digest: first.digest })).status, 403);
  assert.equal((await f.form({ grant_type: 'refresh_token', client_id: f.client.client_id, resource: RESOURCE, refresh_token: f.tokens.refresh_token })).status, 400);
});

test('OAuth scope reduction remains authoritative after refresh', async () => {
  const f = await fixture({ oauth: true }), pending = await permit(f, await draftBody(f));
  await f.ctx.db.prepare("DELETE FROM planner_agent_scopes WHERE grant_id=? AND scope='write'").bind(f.originalGrant).run();
  await f.refresh();
  assert.equal((await f.call('use', pending)).status, 403);
  assert.equal((await f.call('recover', { ...f.body, action: 'draft', digest: pending.digest })).status, 403);
  assert.equal((await history(f)).operations.length, 0);
  assert.equal(await rowCount(f, 'lab_receipts'), 0);
});

test('a different OAuth authorization cannot inherit history, and ambiguous grants remain denied', async () => {
  const f = await fixture({ oauth: true }), pending = await permit(f, await draftBody(f));
  assert.equal((await f.call('use', pending)).status, 200);
  const other = await f.connect();
  assert.equal((await f.call('recent', f.body)).status, 403, 'two live connections are still ambiguous');
  assert.equal((await f.ctx.call('POST', `/v1/planner/cases/${f.owner.caseId}/grants/${f.originalGrant}/revoke`, { token: f.owner.session, body: {} })).status, 200);
  f.key = other.tokens.access_token;
  f.keyHash = await digest(f.key);
  assert.equal((await f.call('recent', f.body)).status, 403, 'a view is bound to the connection that opened it');
  await f.open();
  assert.equal((await history(f)).operations.length, 0);
  assert.equal((await f.call('use', { ...pending, view: f.body.view })).status, 403);
  assert.equal((await f.call('recover', { ...f.body, action: 'draft', digest: pending.digest })).status, 403,
    'a new connection cannot recover another connection\'s retained draft even in the same browser session');
});

for (const [name, change] of [
  ['session revocation', f => f.ctx.db.prepare('UPDATE credentials SET revoked_at=unixepoch() WHERE token_hash=?').bind(f.sessionHash).run()],
  ['session expiry', f => f.ctx.db.prepare('UPDATE credentials SET expires_at=unixepoch()-1 WHERE token_hash=?').bind(f.sessionHash).run()],
  ['key revocation', f => f.ctx.db.prepare('UPDATE credentials SET revoked_at=unixepoch() WHERE token_hash=?').bind(f.keyHash).run()],
  ['key expiry', f => f.ctx.db.prepare('UPDATE credentials SET expires_at=unixepoch()-1 WHERE token_hash=?').bind(f.keyHash).run()],
  ['grant revocation', f => f.ctx.db.prepare('UPDATE planner_grants SET revoked_at=unixepoch() WHERE id=?').bind(f.originalGrant).run()],
  ['case archive', f => f.ctx.db.prepare('UPDATE planner_cases SET archived_at=unixepoch() WHERE id=?').bind(f.owner.caseId).run()],
  ['entitlement expiry', f => f.ctx.db.prepare('UPDATE entitlements SET current_period_end=unixepoch()-1 WHERE account_id=?').bind(f.owner.accountId).run()],
  ['write scope removal', f => f.ctx.db.prepare("DELETE FROM planner_agent_scopes WHERE grant_id=? AND scope='write'").bind(f.originalGrant).run()],
]) test(name + ' denies the next use without consuming a ticket', async () => {
  const f = await fixture(), pending = await permit(f, await draftBody(f));
  await change(f);
  assert.equal((await f.call('use', pending)).status, 403);
  assert.equal(await rowCount(f, 'lab_receipts'), 0);
  assert.deepEqual(f.diagnostics, []);
});

test('issued cases retain their predeclared exclusion', async () => {
  const f = await fixture();
  await f.ctx.db.prepare(`INSERT INTO planner_releases(id,case_id,order_id,scope_json,status,source,authored_by,created_at,updated_at)
 VALUES('rel_inspection',?,'order_synthetic','{}','issued','migration','fixture',1,1)`).bind(f.owner.caseId).run();
  assert.equal((await f.call('view')).status, 403);
  assert.equal((await f.call('recent', f.body)).status, 403);
});

test('account, session, project and view isolation apply at the enabled cookie endpoint', async () => {
  const f = await fixture(), pending = await permit(f, await draftBody(f));
  const stranger = await signIn(f.ctx, 'other-inspection@example.com');
  assert.equal((await f.call('recent', f.body, { session: stranger.session })).status, 403);
  assert.equal((await f.call('use', pending, { session: stranger.session })).status, 403);
  assert.equal((await f.call('recent', f.body, { session: null })).status, 403);
  assert.equal((await f.call('recent', f.body, { session: f.key })).status, 403, 'an API key is not a browser cookie session');
  const secondSession = await signIn(f.ctx, 'inspection@example.com');
  assert.equal((await f.call('use', pending, { session: secondSession.session })).status, 403);
  const otherCase = await ownerWithCase(f.ctx, 'inspection@example.com', FIXTURES.noRobots);
  assert.equal((await f.call('use', { ...pending, id: otherCase.caseId }, { caseId: otherCase.caseId })).status, 403);
  assert.equal((await f.call('use', { ...pending, view: 'foreign-view' })).status, 403);
  await f.open();
  assert.equal((await f.call('use', pending)).status, 403, 'opening a new view invalidates the old one');
  assert.equal(await rowCount(f, 'lab_receipts'), 0);
});

test('malformed transport or identity fields are denied without logging request content', async () => {
  const f = await fixture();
  const options = [
    { headers: { origin: 'https://other.example.com' } }, { headers: { authorization: 'Bearer secret-synthetic' } },
    { headers: { 'content-type': 'text/plain' } }, { query: '?private=secret-synthetic' },
    { raw: '{' }, { raw: '[]' }, { raw: 'null' }, { raw: new Uint8Array([0xff]) },
    { raw: JSON.stringify(f.body) + ' '.repeat(2100) },
  ];
  for (const option of options) assert.equal((await f.call('recent', f.body, option)).status, 403);
  for (const extra of [{ accountId: 'other' }, { grantId: f.originalGrant }, { connection_id: 'oauth:forged' }, { internal: true }, { cursor: 42 }, { view: {} }]) {
    assert.equal((await f.call('recent', { ...f.body, ...extra })).status, 403);
  }
  assert.equal((await f.call('consent', { ...f.body, action: 'original', digest: {} })).status, 403);
  assert.deepEqual(f.diagnostics, []);
  assert.equal(await rowCount(f, 'lab_consent'), 0);
});

test('malformed or missing original view is denied before media ticket lookup, without fault diagnostics', async () => {
  const f = await fixture(), media = await f.media();
  const original = await permit(f, { ...f.body, action: 'original', digest: media.hash });
  for (const op of ['use', 'receipt', 'withdraw']) for (const view of [{}, [], null, 42, undefined]) {
    assert.equal((await f.call(op, { ...original, view })).status, 403);
  }
  assert.equal(await rowCount(f, 'lab_receipts'), 0);
  assert.deepEqual(f.diagnostics, []);
});

test('cursor tampering or another session/view cannot page retained history', async () => {
  const f = await fixture();
  for (let seed = 1; seed <= 22; seed++) await permit(f, { ...f.body, action: 'json', digest: await digest(String(seed)) });
  const { nextCursor } = await history(f);
  assert.ok(nextCursor);
  const tampered = nextCursor.slice(0, -1) + (nextCursor.endsWith('0') ? '1' : '0');
  assert.equal((await f.call('recent', { ...f.body, cursor: tampered })).status, 403);
  const another = await signIn(f.ctx, 'inspection@example.com');
  assert.equal((await f.call('recent', { ...f.body, cursor: nextCursor }, { session: another.session })).status, 403);
  await f.open();
  assert.equal((await f.call('recent', { ...f.body, cursor: nextCursor })).status, 403);
});

test('expiry, withdrawal, changed digest and duplicate report do not consume new consent', async () => {
  const f = await fixture(), expired = await permit(f, await draftBody(f, 1));
  await f.ctx.db.prepare('UPDATE lab_consent SET expires=unixepoch()-1 WHERE ticket=?').bind(await digest(expired.ticket)).run();
  assert.equal((await f.call('use', expired)).status, 403);
  const withdrawn = await permit(f, await draftBody(f, 2));
  assert.equal((await f.call('withdraw', withdrawn)).status, 200);
  assert.equal((await f.call('use', withdrawn)).status, 403);
  const saved = await permit(f, await draftBody(f, 3));
  assert.equal((await f.call('use', { ...saved, digest: '0'.repeat(64) })).status, 403);
  assert.equal((await f.call('use', saved)).status, 200);
  assert.equal((await (await f.call('use', saved)).json()).replayed, true, 'draft retries read the existing trace');
  assert.equal(await rowCount(f, 'lab_receipts'), 1);
  await f.open();
  const before = await rowCount(f, 'lab_consent');
  assert.equal((await f.call('consent', await draftBody(f, 3))).status, 403);
  assert.equal(await rowCount(f, 'lab_consent'), before);
});

test('simultaneous uses consume one JSON ticket once and commit one of two sibling drafts', async () => {
  const f = await fixture();
  const json = await permit(f, { ...f.body, action: 'json', digest: await digest('same export') });
  const jsonResults = await Promise.all([f.call('use', json), f.call('use', json)]);
  assert.deepEqual(jsonResults.map(response => response.status).sort(), [200, 403]);
  const a = await permit(f, await draftBody(f, 1)), b = await permit(f, await draftBody(f, 2));
  const drafts = await Promise.all([f.call('use', a), f.call('use', b)]);
  assert.deepEqual(drafts.map(response => response.status).sort(), [200, 403]);
  assert.equal(await rowCount(f, 'lab_receipts'), 2);
  assert.deepEqual(f.diagnostics, []);
});

test('original transfer keeps consumption, dispatch and receipt distinct; repeated use never sends bytes', async () => {
  const f = await fixture(), media = await f.media();
  const original = await permit(f, { ...f.body, action: 'original', digest: media.hash });
  const response = await f.call('use', original);
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('cache-control'), 'private, no-store');
  assert.equal(response.headers.get('content-type'), 'image/png');
  assert.deepEqual(new Uint8Array(await response.arrayBuffer()), PNG);
  assert.equal((await f.call('use', original)).status, 403);
  const operation = (await history(f)).operations[0];
  assert.ok(operation.consumed);
  assert.ok(operation.started);
  assert.equal(operation.receipt, 'unconfirmed');
  assert.equal(operation.ref, await digest(original.ticket));
  assert.equal(JSON.stringify(await history(f)).includes(original.ticket), false);
  assert.equal((await f.call('consent', { ...f.body, action: 'original', digest: media.hash })).status, 403, 'a repeated authorization must name its retained predecessor');
  assert.equal((await f.call('consent', { ...f.body, action: 'original', digest: media.hash, renew: 'a'.repeat(64) })).status, 403);
  const renewed = await permit(f, { ...f.body, action: 'original', digest: media.hash, renew: operation.ref });
  assert.equal((await f.call('use', renewed)).status, 200);
  assert.equal((await history(f)).operations[0].renewed_from, operation.ref);
});

test('a later duplicate PNG does not reselect the media of an existing consent or block its withdrawal', async () => {
  const f = await fixture(), media = await f.media();
  const original = await permit(f, { ...f.body, action: 'original', digest: media.hash });
  const cancellable = await permit(f, { ...f.body, action: 'original', digest: media.hash });
  await f.media('duplicate');
  assert.equal((await f.call('consent', { ...f.body, action: 'original', digest: media.hash })).status, 403, 'new ambiguous selection remains disabled');
  assert.equal((await f.call('withdraw', cancellable)).status, 200);
  const bytes = await f.call('use', original);
  assert.equal(bytes.status, 200);
  assert.deepEqual(new Uint8Array(await bytes.arrayBuffer()), PNG);
});

for (const [name, mutate] of [
  ['missing chunks', (f, media) => f.ctx.db.prepare('DELETE FROM planner_media_chunks WHERE media_id=?').bind(media.id).run()],
  ['corrupt bytes', (f, media) => f.ctx.db.prepare('UPDATE planner_media_chunks SET data=? WHERE media_id=?').bind(new Uint8Array(PNG.length), media.id).run()],
]) test(name + ' is an operational fault after consumption, never proof of dispatch or a replay', async () => {
  const f = await fixture(), media = await f.media();
  const original = await permit(f, { ...f.body, action: 'original', digest: media.hash });
  await mutate(f, media);
  const response = await f.call('use', original);
  assert.equal(response.status, 503);
  assert.equal((await response.json()).retryable, false);
  const operation = (await history(f)).operations[0];
  assert.ok(operation.consumed);
  assert.equal(operation.started, null);
  assert.equal(operation.receipt, 'unconfirmed');
  assert.equal((await f.call('use', original)).status, 403);
  assert.equal(await rowCount(f, 'lab_dispatch'), 0);
  assert.equal(f.diagnostics.length, 1);
  assert.ok(['media_unavailable', 'media_integrity'].includes(f.diagnostics[0].kind));
});

for (const [name, mutate] of [
  ['case revision change', f => f.ctx.db.prepare('UPDATE planner_cases SET revision=revision+1 WHERE id=?').bind(f.owner.caseId).run()],
  ['consent expiry', f => f.ctx.db.prepare('UPDATE lab_consent SET expires=unixepoch()-1 WHERE case_id=?').bind(f.owner.caseId).run()],
  ['withdrawal marker', f => f.ctx.db.prepare('UPDATE lab_consent SET withdrawn=unixepoch() WHERE case_id=?').bind(f.owner.caseId).run()],
  ['native OAuth refresh', f => f.refresh()],
]) test(name + ' during original read returns a nonretryable fault after consumption and never dispatches', async () => {
  const f = await fixture({ oauth: name === 'native OAuth refresh' }), media = await f.media();
  const original = await permit(f, { ...f.body, action: 'original', digest: media.hash });
  f.endpoint = traceEndpoint({ enabled: true, origin: ORIGIN, authenticate, isInternalEmail, invited, config: f.ctx.config,
    readMedia: async (...args) => { const result = await readMedia(...args); await mutate(f); return result; },
    diagnose: event => f.diagnostics.push(event) });
  const response = await f.call('use', original);
  assert.equal(response.status, 503);
  assert.deepEqual(await response.json(), { error: 'Trace temporarily unavailable', retryable: false });
  const operation = (await history(f)).operations[0];
  assert.ok(operation.consumed);
  assert.equal(operation.started, null);
  assert.equal(operation.receipt, 'unconfirmed');
  assert.equal(await rowCount(f, 'lab_dispatch'), 0);
  assert.deepEqual(f.diagnostics, [{ event: 'planner_inspection_failure', operation: 'use', phase: 'operation', kind: 'original_transfer' }]);
});

test('storage/primary faults return 503 with only bounded diagnostics; logger failure cannot mask them', async () => {
  const f = await fixture();
  await f.ctx.db.prepare('DROP TABLE lab_dispatch').run();
  const response = await f.call('recent', f.body);
  assert.equal(response.status, 503);
  assert.deepEqual(await response.json(), { error: 'Trace temporarily unavailable', retryable: true });
  assert.deepEqual(f.diagnostics, [{ event: 'planner_inspection_failure', operation: 'recent', phase: 'operation', kind: 'internal' }]);
  const log = JSON.stringify(f.diagnostics);
  for (const secret of [f.owner.caseId, f.owner.session, f.sessionHash, f.owner.accountId, f.owner.session + 'private']) assert.equal(log.includes(secret), false);
  f.endpoint = traceEndpoint({ enabled: true, origin: ORIGIN, authenticate, isInternalEmail, invited, readMedia, config: f.ctx.config,
    diagnose() { throw Error('private diagnostic failure'); } });
  assert.equal((await f.call('recent', f.body)).status, 503);
  f.binding = {};
  const view = await f.call('view');
  assert.equal(view.status, 503);
  assert.equal((await view.json()).retryable, false, 'opening a view replaces the nonce and is not an idempotent retry');
});

test('a never-settling or rejecting async diagnostic cannot block the operational response', { timeout: 1000 }, async () => {
  const f = await fixture();
  await f.ctx.db.prepare('DROP TABLE lab_dispatch').run();
  for (const diagnose of [() => new Promise(() => {}), () => Promise.reject(Error('synthetic private log failure'))]) {
    f.endpoint = traceEndpoint({ enabled: true, origin: ORIGIN, authenticate, isInternalEmail, invited, readMedia, config: f.ctx.config, diagnose });
    const response = await f.call('recent', f.body);
    assert.equal(response.status, 503);
    assert.equal((await response.json()).retryable, true);
  }
});

for (const action of ['draft', 'json', 'js', 'original']) test(action + ' consumption followed by OAuth refresh before readback is a reconciliable fault', async () => {
  const f = await fixture({ oauth: true });
  const body = action === 'draft' ? await draftBody(f, 90) : { ...f.body, action,
    digest: action === 'original' ? (await f.media()).hash : await digest('local-' + action) };
  const pending = await permit(f, body);
  const db = { prepare(sql) {
    const statement = f.ctx.db.prepare(sql);
    if (!sql.startsWith('INSERT INTO lab_receipts')) return statement;
    return { bind(...values) {
      const bound = statement.bind(...values);
      return { async run() {
        const result = await bound.run();
        if (result.meta.changes === 1) await f.refresh();
        return result;
      } };
    } };
  } };
  f.binding = { withSession() { return db; } };
  const response = await f.call('use', pending);
  assert.equal(response.status, 503);
  assert.deepEqual(await response.json(), { error: 'Trace temporarily unavailable', retryable: false });
  assert.deepEqual(f.diagnostics, [{ event: 'planner_inspection_failure', operation: 'use', phase: 'operation',
    kind: action === 'original' ? 'original_transfer' : 'consumption_readback' }]);
  assert.equal(await rowCount(f, 'lab_receipts'), 1);
  assert.equal(await rowCount(f, 'lab_dispatch'), 0);
  assert.equal((await f.call('receipt', pending)).status, 200);
  const operation = (await history(f)).operations[0];
  assert.ok(operation.consumed);
  assert.equal(operation.started, null);
  assert.equal(operation.receipt, 'unconfirmed');
  const retry = await f.call('use', pending);
  assert.equal(retry.status, action === 'draft' ? 200 : 403);
  if (action === 'draft') assert.equal((await retry.json()).replayed, true);
});

test('cleanup invalidates live case views before a removed trace number can be reused', async () => {
  const f = await fixture(), first = await permit(f, await draftBody(f, 80));
  assert.equal((await f.call('use', first)).status, 200);
  await f.open();
  assert.equal(f.view.trace, 1);
  const stale = { ...f.body }, pending = await permit(f, await draftBody(f, 81));
  const now = Math.floor(Date.now() / 1000);
  await f.ctx.db.prepare('UPDATE lab_consent SET expires=? WHERE ticket=?').bind(now - 86400 + 60, await digest(first.ticket)).run();
  await clean(f.ctx.db, f.owner.caseId, { now });
  const second = await signIn(f.ctx, 'inspection@example.com');
  const opened = await f.call('view', {}, { session: second.session });
  assert.equal(opened.status, 200);
  const view = (await opened.json()).view;
  const next = { ...await draftBody(f, 82), view };
  const consent = await f.call('consent', next, { session: second.session });
  assert.equal(consent.status, 200);
  const used = await f.call('use', { ...next, ...await consent.json() }, { session: second.session });
  assert.equal(used.status, 200);
  assert.equal((await used.json()).trace, 1, 'retained trace numbers can still restart after cleanup');
  assert.equal((await f.call('consent', { ...await draftBody(f, 83), ...stale })).status, 403);
  assert.equal((await f.call('use', pending)).status, 403);
  await f.open();
  assert.equal((await (await f.call('use', await permit(f, await draftBody(f, 84)))).json()).trace, 2);
});

test('the 120-row cap counts retained rows until explicit trusted cleanup; cleanup is case-scoped and repeatable', async () => {
  const f = await fixture();
  for (let seed = 1; seed <= 120; seed++) await permit(f, { ...f.body, action: 'json', digest: await digest('quota-' + seed) });
  const body = { ...f.body, action: 'json', digest: await digest('quota-over') };
  assert.equal((await f.call('consent', body)).status, 403);
  await f.ctx.db.prepare('UPDATE lab_consent SET expires=unixepoch()-86400 WHERE case_id=?').bind(f.owner.caseId).run();
  assert.equal((await f.call('consent', body)).status, 403);
  const other = await ownerWithCase(f.ctx, 'inspection@example.com', FIXTURES.noRobots);
  await f.ctx.db.prepare("INSERT INTO lab_views VALUES('synthetic-other-session',?,'other-view','grant:other',0,0)").bind(other.caseId).run();
  await clean(f.ctx.db, f.owner.caseId);
  await clean(f.ctx.db, f.owner.caseId);
  assert.equal(await rowCount(f, 'lab_consent'), 0);
  assert.equal((await f.ctx.db.prepare('SELECT COUNT(*) AS n FROM lab_views WHERE case_id=?').bind(other.caseId).first()).n, 1);
  assert.equal((await f.call('consent', body)).status, 200);
});

test('cleanup uses one cutoff, clears child records atomically, and erase touches only experimental rows', async () => {
  const f = await fixture(), media = await f.media();
  const original = await permit(f, { ...f.body, action: 'original', digest: media.hash });
  assert.equal((await f.call('use', original)).status, 200);
  const now = Math.floor(Date.now() / 1000);
  await f.ctx.db.prepare('UPDATE lab_consent SET expires=?').bind(now - 86400 + 60).run();
  await clean(f.ctx.db, f.owner.caseId, { now: now - 1 });
  assert.equal(await rowCount(f, 'lab_consent'), 1);
  await clean(f.ctx.db, f.owner.caseId, { now });
  for (const table of ['lab_consent', 'lab_receipts', 'lab_dispatch']) assert.equal(await rowCount(f, table), 0);
  await f.open();
  await permit(f, { ...f.body, action: 'json', digest: await digest('erase') });
  await clean(f.ctx.db, f.owner.caseId, { erase: true });
  for (const table of ['lab_views', 'lab_consent', 'lab_receipts', 'lab_dispatch']) assert.equal(await rowCount(f, table), 0);
  assert.equal((await f.ctx.db.prepare('SELECT COUNT(*) AS n FROM planner_media WHERE id=?').bind(media.id).first()).n, 1);
  assert.equal((await f.ctx.db.prepare('SELECT COUNT(*) AS n FROM planner_cases WHERE id=?').bind(f.owner.caseId).first()).n, 1);
  await assert.rejects(clean(f.ctx.db, 'wrong-case', { erase: true }));
});

test('media scope, MIME and byte bounds are checked before reading an original', async () => {
  const readonly = await fixture({ capabilities: { write: false, media: false, request: false } });
  const photo = await readonly.media();
  assert.equal((await readonly.call('consent', await draftBody(readonly))).status, 403);
  assert.equal((await readonly.call('consent', { ...readonly.body, action: 'original', digest: photo.hash })).status, 403);
  assert.equal((await readonly.call('consent', { ...readonly.body, action: 'json', digest: await digest('local') })).status, 200);
  const f = await fixture(), media = await f.media();
  for (const [mime, bytes] of [['image/jpeg', PNG.length], ['image/png', 1048577], ['image/png', 0]]) {
    await f.ctx.db.prepare('UPDATE planner_media SET mime=?,bytes=? WHERE id=?').bind(mime, bytes, media.id).run();
    assert.equal((await f.call('consent', { ...f.body, action: 'original', digest: media.hash })).status, 403);
  }
  await f.ctx.db.prepare('UPDATE planner_media SET mime=?,bytes=? WHERE id=?').bind('image/png', PNG.length, media.id).run();
  const original = await permit(f, { ...f.body, action: 'original', digest: media.hash });
  await f.ctx.db.prepare("DELETE FROM planner_agent_scopes WHERE grant_id=? AND scope='media'").bind(f.originalGrant).run();
  assert.equal((await f.call('use', original)).status, 403);
  assert.equal((await f.call('receipt', original)).status, 403);
  assert.equal((await history(f)).operations.length, 0);
  assert.equal(await rowCount(f, 'lab_receipts'), 0);
  assert.equal(await rowCount(f, 'lab_dispatch'), 0);
});

test('cleanup batch failure rolls back child deletion and the proposed schema is idempotent on its own rows', async () => {
  const f = await fixture(), media = await f.media();
  const original = await permit(f, { ...f.body, action: 'original', digest: media.hash });
  assert.equal((await f.call('use', original)).status, 200);
  for (const sql of ddl.split(';').filter(value => value.trim())) await f.ctx.db.prepare(sql).run();
  const failing = { prepare: sql => f.ctx.db.prepare(sql), batch: statements => f.ctx.db.batch([
    ...statements.slice(0, 2), f.ctx.db.prepare('DELETE FROM absent_synthetic_table'), ...statements.slice(2),
  ]) };
  await assert.rejects(clean(failing, f.owner.caseId, { erase: true }));
  for (const table of ['lab_views', 'lab_consent', 'lab_receipts', 'lab_dispatch']) assert.equal(await rowCount(f, table), 1);
  await clean(f.ctx.db, f.owner.caseId, { erase: true });
  for (const table of ['lab_views', 'lab_consent', 'lab_receipts', 'lab_dispatch']) assert.equal(await rowCount(f, table), 0);
});
