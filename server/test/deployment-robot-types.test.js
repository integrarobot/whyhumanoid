// Deployments by robot type (16 Dec 2026): the published snapshot, its HTTP route and MCP get_atlas return the same
// data and filters; unknown parameters, private fields and invalid snapshots fail closed.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { countEntries, filterRobotScope, robotScopeProblems } from '../src/deployments/robot-scope.js';
import { ROBOT_SCOPE_PATH, readPublicRobotScope } from '../src/deployments/robot-scope-public.js';
import { setup } from './helpers.js';

const current = () => JSON.parse(readFileSync(new URL('../../data/deployments/robot-scope.json', import.meta.url)));
const response = (s) => new Response(JSON.stringify(s), { headers: { 'content-type': 'application/json' } });

test('the published snapshot is valid, counts each case once and declares every source and its scope', () => {
  const s = current();
  assert.deepEqual(robotScopeProblems(s), []);
  assert.deepEqual(s.counts, countEntries(s.entries));
  assert.equal(s.counts.all, new Set(s.entries.map((e) => e.entry_id)).size);
  assert.equal(s.counts.humanoid + s.counts.other - s.counts.both + s.counts.not_established, s.counts.all);
  assert.deepEqual(s.sources.map((x) => x.id), ['deployments', 'other-robots', 'deployment-programs', 'robot-classes']);
  assert.match(s.sources[0].scope, /aggregates .* cover these cases only/);
  // An Other Robots case that names a Deployments case is that case, not a second entry.
  const linked = s.entries.flatMap((e) => (e.kind === 'deployment_case' ? e.other_robots_cases.map((c) => c.case_id) : []));
  assert(linked.length > 0);
  for (const id of linked) assert(!s.entries.some((e) => e.entry_id === id));
  // A type always says why; a case without a basis has no type.
  for (const e of s.entries) assert.equal(e.class_established, e.class_basis.length > 0);
});

test('filters recount without duplicates and refuse unknown selectors', () => {
  const s = current();
  const other = filterRobotScope(s, { scope: 'other' });
  assert.equal(other.counts.all, s.counts.other);
  assert(other.entries.every((e) => e.scopes.includes('other')));
  const inspect = filterRobotScope(s, { scope: 'other', task: 'inspect' });
  assert(inspect.entries.length > 0 && inspect.entries.every((e) => e.tasks.some((t) => t.key === 'inspect')));
  for (const q of [{ scope: 'robots' }, { task: '<x>' }, { family: 'anything' }, { status: 'operational' }, { unknown: 'x' }]) assert.throws(() => filterRobotScope(s, q));
});

test('the contract rejects extra fields, doubled atlas cases and counts that do not match', () => {
  for (const mutate of [
    (s) => { s.private_notes = 'x'; },
    (s) => { s.entries[0].site = 'private fixture'; },
    (s) => { s.counts.all += 1; },
    (s) => { const e = s.entries.find((x) => x.other_robots_cases.length && x.kind === 'deployment_case'); s.entries.push({ ...s.entries.find((x) => x.kind === 'other_robots_case'), entry_id: e.other_robots_cases[0].case_id }); s.counts = countEntries(s.entries); },
    (s) => { const e = s.entries.find((x) => x.scopes.length); e.class_basis = []; },
  ]) { const s = current(); mutate(s); assert(robotScopeProblems(s).length > 0); }
});

test('HTTP and the MCP SDK return the same snapshot and the same filtered view', async () => {
  const ctx = await setup();
  const s = current();
  ctx.publicFiles.set(ROBOT_SCOPE_PATH, JSON.stringify(s));
  const full = await ctx.call('GET', '/v1/atlases/deployment-robot-types');
  assert.equal(full.status, 200);
  assert.deepEqual(await full.json(), s);
  const filtered = await ctx.call('GET', '/v1/atlases/deployment-robot-types?scope=other&task=inspect');
  assert.deepEqual(await filtered.json(), filterRobotScope(s, { scope: 'other', task: 'inspect' }));
  for (const q of ['unknown=x', 'scope=nope', 'task=a&task=b']) assert.equal((await ctx.call('GET', `/v1/atlases/deployment-robot-types?${q}`)).status, 400);
  const atlases = await (await ctx.call('GET', '/v1/atlases')).json();
  assert(atlases.atlases.some((a) => a.id === 'deployment-robot-types'));
  const client = new Client({ name: 'robot-types-test', version: '1.0.0' });
  await client.connect(new StreamableHTTPClientTransport(new URL('https://api.test/mcp'), { fetch: async (url, init = {}) => ctx.call(init.method ?? 'GET', new URL(url).pathname, { body: init.body, headers: Object.fromEntries(new Headers(init.headers)) }) }));
  try {
    const r1 = await client.callTool({ name: 'get_atlas', arguments: { name: 'deployment-robot-types' } });
    assert.deepEqual(JSON.parse(r1.content[0].text), s);
    const r2 = await client.callTool({ name: 'get_atlas', arguments: { name: 'deployment-robot-types', scope: 'other', task: 'inspect' } });
    assert.deepEqual(JSON.parse(r2.content[0].text), filterRobotScope(s, { scope: 'other', task: 'inspect' }));
    const r3 = await client.callTool({ name: 'get_atlas', arguments: { name: 'software', scope: 'other' } });
    assert.equal(r3.isError, true);
  } finally { await client.close(); }
});

test('the public reader is bounded and refuses redirects and invalid snapshots', async () => {
  const s = current();
  assert.deepEqual(await readPublicRobotScope(async (p) => { assert.equal(p, ROBOT_SCOPE_PATH); return response(s); }), s);
  for (const f of [null, async () => new Response(null, { status: 302, headers: { location: 'https://example.com' } }), async () => response({ ...s, private_notes: 'must never leak' })]) await assert.rejects(() => readPublicRobotScope(f));
});
