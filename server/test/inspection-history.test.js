import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { createTestDb } from './helpers.js';
import { recent, operate, openView, compact, digest } from '../src/planner/inspection/trace.mjs';

const auth = { kind: 'session', accountId: 'a', tokenHash: await digest('synthetic'), grantId: 'grant' };
const id = 'case_sample01';
async function setup() {
  const db = createTestDb();
  const ddl = readFileSync(new URL('../../ops/planner/review-r6/proposal.sql', import.meta.url), 'utf8');
  for (const sql of ddl.split(';').filter(value => value.trim())) await db.prepare(sql).run();
  for (const sql of [
    "INSERT INTO accounts(id,email,created_at) VALUES('a','a@example.com',1),('b','b@example.com',1)",
    "INSERT INTO planner_cases(id,account_id,name,phase,revision,created_at,updated_at) VALUES('case_sample01','a','Synthetic','exploring',5,1,1)",
    `INSERT INTO credentials(token_hash,account_id,kind,created_at,expires_at) VALUES('${auth.tokenHash}','a','session',1,unixepoch()+300),('key','a','api_key',1,NULL)`,
    "INSERT INTO entitlements(account_id,product,source,status,current_period_end,last_event_created,updated_at) VALUES('a','premium','fixture','active',unixepoch()+300,1,1)",
    "INSERT INTO planner_grants VALUES('grant','case_sample01','a','key','planner:read',1,NULL)",
    "INSERT INTO planner_agent_scopes VALUES('grant','write')",
  ]) await db.prepare(sql).run();
  const { view } = await openView(db, auth, id);
  return { db, body: { id, view } };
}
async function permit(fixture, seed) {
  const output = { report: await digest(String(seed)), generator: 'ceramic-crossed/2.0', provider: 'fixture', seed, tool: 'S1.relative', result: 'PASS', TP: 16, TN: 16, FP: 0, FN: 0, offset: 0, rejected: 0 };
  const body = { ...fixture.body, action: 'draft', output, digest: await digest(compact(output)) };
  return { ...body, ...await operate(fixture.db, auth, 'consent', body) };
}
test('one trace invalidates sibling drafts, not unrelated file consent', async () => {
  const f = await setup(), a = await permit(f, 1), b = await permit(f, 2);
  await operate(f.db, auth, 'consent', { ...f.body, action: 'json', digest: b.digest });
  const read = async () => (await recent(f.db, auth, f.body)).operations.map(row => row.state);
  assert.deepEqual(await read(), ['pending', 'pending', 'pending']);
  await operate(f.db, auth, 'use', a);
  await assert.rejects(operate(f.db, auth, 'use', b));
  assert.deepEqual(await read(), ['pending', 'obsolete', 'consumed']);
});
test('oldest saved trace is reachable once across tied timestamps and a newer insertion between pages', async () => {
  const f = await setup();
  await operate(f.db, auth, 'use', await permit(f, 1));
  f.body.view = (await openView(f.db, auth, id)).view;
  for (let seed = 2; seed <= 43; seed++) await permit(f, seed);
  await f.db.prepare('UPDATE lab_consent SET expires=unixepoch()+60').run();
  const first = await recent(f.db, auth, f.body);
  assert.equal(first.operations.length, 20);
  assert.ok(first.nextCursor);
  assert.equal(first.operations.some(row => row.trace), false);
  await permit(f, 44);
  const second = await recent(f.db, auth, { ...f.body, cursor: first.nextCursor });
  const last = await recent(f.db, auth, { ...f.body, cursor: second.nextCursor });
  const rows = [...first.operations, ...second.operations, ...last.operations];
  assert.equal(rows.length, 43);
  assert.equal(new Set(rows.map(row => row.ref)).size, 43);
  assert.equal(rows.at(-1).trace, 1);
  assert.equal(last.nextCursor, null);
  for (const extra of [{ cursor: first.nextCursor + 'x' }, { cursor: 42 }, { view: 'wrong', cursor: first.nextCursor }, { id: 'case_other000', cursor: first.nextCursor }]) {
    await assert.rejects(recent(f.db, auth, { ...f.body, ...extra }));
  }
  await assert.rejects(recent(f.db, { ...auth, accountId: 'b' }, { ...f.body, cursor: first.nextCursor }));
  await f.db.prepare('UPDATE planner_grants SET revoked_at=unixepoch()').run();
  await assert.rejects(recent(f.db, auth, { ...f.body, cursor: first.nextCursor }));
});
test('disabled endpoint returns 404 before authentication, database or logging', async () => {
  const { traceEndpoint } = await import('../src/planner/inspection/endpoint.mjs');
  const response = await traceEndpoint({ authenticate() { throw Error('auth must not run'); }, diagnose() { throw Error('logging must not run'); } })(
    new Request('https://fixture.invalid/v1/planner/cases/case_sample01/inspection/recent'), null);
  assert.equal(response.status, 404);
});
