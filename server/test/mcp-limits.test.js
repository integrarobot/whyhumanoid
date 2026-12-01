// MCP input bounds (security CY-02, 1 Dec 2026): GHSA-mrhx-c7xc-m3w5 (Zod < 4.6.6 could exhaust memory while validating
// oversized constrained collections). Zod is pinned to a patched release, and the official SDK refuses a tool call whose
// arguments hold more than MAX_TOOL_INPUT_ELEMENTS keys and array items (nested records included) before any schema
// validation, and any request body over MAX_REQUEST_BODY_BYTES, with or without a credential.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { MAX_REQUEST_BODY_BYTES, MAX_TOOL_INPUT_ELEMENTS } from '../src/mcp.js';
import { sendWebhook, setup, signIn, subscriptionEvent } from './helpers.js';

const contract = JSON.parse(readFileSync(new URL('../src/evidence/contract.json', import.meta.url), 'utf8'));
const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
const lock = JSON.parse(readFileSync(new URL('../package-lock.json', import.meta.url), 'utf8'));

// The SDK's own count: every array item and own object member, at any depth.
const elements = (v) => (v === null || typeof v !== 'object' ? 0 : Array.isArray(v) ? v.length + v.reduce((n, c) => n + elements(c), 0) : Object.keys(v).length + Object.values(v).reduce((n, c) => n + elements(c), 0));
const semver = (v) => v.split('.').map(Number);
const atLeast = (v, min) => { const a = semver(v), b = semver(min); for (let i = 0; i < 3; i++) if (a[i] !== b[i]) return a[i] > b[i]; return true; };

async function connect(ctx, token) {
  const fetchImpl = async (url, init = {}) => {
    const headers = Object.fromEntries(new Headers(init.headers).entries());
    return ctx.call(init.method ?? 'GET', new URL(url).pathname, { body: init.body, headers: { ...headers, ...(token ? { authorization: `Bearer ${token}` } : {}) } });
  };
  const client = new Client({ name: 'limits-test', version: '1.0.0' });
  await client.connect(new StreamableHTTPClientTransport(new URL('https://api.test/mcp'), { fetch: fetchImpl }));
  return client;
}
const rpc = (name, args) => JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } });
const mcpHeaders = { 'content-type': 'application/json', accept: 'application/json, text/event-stream' };
const ceiling = new RegExp(`more than the maximum of ${MAX_TOOL_INPUT_ELEMENTS} elements`);
// The client surfaces an InvalidParams error either as a thrown McpError or as an isError result, by SDK version.
async function callError(client, name, args) {
  try {
    const r = await client.callTool({ name, arguments: args });
    return r.isError ? r.content.map((c) => c.text).join(' ') : null;
  } catch (err) { return String(err.message); }
}

test('dependencies: Zod is a patched release everywhere in the tree; cross-spawn is past the Windows batch-file advisory', () => {
  assert.match(pkg.dependencies.zod, /^\d+\.\d+\.\d+$/, 'exact pin');
  assert.ok(atLeast(pkg.dependencies.zod, '4.6.6'), `zod ${pkg.dependencies.zod} must be >= 4.6.6 (GHSA-mrhx-c7xc-m3w5)`);
  const zods = Object.entries(lock.packages).filter(([k]) => k.endsWith('node_modules/zod'));
  assert.ok(zods.length >= 1 && zods.every(([, v]) => atLeast(v.version, '4.6.6')), 'no unpatched zod anywhere in the lockfile');
  const spawns = Object.entries(lock.packages).filter(([k]) => k.endsWith('node_modules/cross-spawn'));
  assert.ok(spawns.every(([, v]) => atLeast(v.version, '7.1.0')), 'cross-spawn >= 7.1.0, the patched release (GHSA-ghv9-86vm-4v8m needs Windows batch spawning, which this Worker never does)');
});

test('the ceiling is measured: the largest valid evidence request fits, with headroom', () => {
  const values = (n, p) => Array.from({ length: n }, (_, i) => `${p}-${i}`);
  const biggest = { request: {
    operation: 'aggregate',
    metrics: Object.keys(contract.metrics),
    dimensions: contract.dimensions,
    filters: Object.fromEntries(contract.filter_fields.map((f) => [f, values(100, f)])),
  } };
  const n = elements(biggest);
  assert.ok(n <= MAX_TOOL_INPUT_ELEMENTS, `largest valid request ${n} <= ${MAX_TOOL_INPUT_ELEMENTS}`);
  assert.ok(n > MAX_TOOL_INPUT_ELEMENTS * 0.6, `the ceiling is not far above real use (${n})`);
  // Its JSON-RPC body fits the request cap with these value lengths.
  assert.ok(Buffer.byteLength(rpc('query_evidence', biggest)) < MAX_REQUEST_BODY_BYTES);
});

test('a visitor: oversized arrays and nested records are refused before validation; valid calls still work', async () => {
  const ctx = await setup();
  const client = await connect(ctx, null);
  // max(7) array with 256 extra invalid items: bounded (under the ceiling, validated, one clear error, no crash).
  const small = await callError(client, 'get_rows', { table: 'deployment-updates', change_type: Array.from({ length: 263 }, () => 5) });
  assert.match(small ?? '', /Input validation error/);
  // Over the ceiling within the body cap: refused by the element count, never reaching the schema.
  const big = await callError(client, 'get_rows', { table: 'deployment-updates', change_type: Array.from({ length: MAX_TOOL_INPUT_ELEMENTS + 100 }, () => 5) });
  assert.match(big ?? '', ceiling);
  assert.doesNotMatch(big, /Input validation error/);
  // Far larger: the body cap answers first (layered bounds).
  assert.match(await callError(client, 'get_rows', { table: 'deployment-updates', change_type: Array.from({ length: 200000 }, () => 5) }) ?? '', /Payload Too Large/);
  // Nested record (query_evidence request) and deep nesting count too.
  const nested = await callError(client, 'query_evidence', { request: { operation: 'aggregate', metrics: ['cases'], filters: { country: Array.from({ length: MAX_TOOL_INPUT_ELEMENTS }, (_, i) => `c${i}`) } } });
  assert.match(nested ?? '', ceiling);
  let deep = {}; const root = deep; for (let i = 0; i < MAX_TOOL_INPUT_ELEMENTS + 5; i++) { deep.k = {}; deep = deep.k; }
  assert.match(await callError(client, 'query_evidence', { request: root }) ?? '', ceiling);
  const wide = Object.fromEntries(Array.from({ length: MAX_TOOL_INPUT_ELEMENTS + 1 }, (_, i) => [`k${i}`, i]));
  assert.match(await callError(client, 'query_evidence', { request: wide }) ?? '', ceiling);
  // Ordinary calls are unchanged.
  // (The test database holds no evidence snapshot, so the engine answers with its own message; what matters is that
  // the call passes the bounds and the schema.)
  const ev = await callError(client, 'query_evidence', { request: { operation: 'aggregate', metrics: ['cases', 'records'] } });
  assert.doesNotMatch(ev ?? '', ceiling);
  assert.doesNotMatch(ev ?? '', /Input validation error/);
  const rows = await client.callTool({ name: 'get_rows', arguments: { table: 'deployment-updates', change_type: ['source_added'] } });
  assert.ok(!rows.isError);
  await client.close();
});

test('a subscriber key gets the same bounds', async () => {
  const ctx = await setup();
  const { session, accountId } = await signIn(ctx);
  await sendWebhook(ctx, subscriptionEvent({ accountId }));
  const key = (await (await ctx.call('POST', '/v1/api-keys', { token: session, body: { label: 'limits' } })).json()).api_key;
  const client = await connect(ctx, key);
  assert.match(await callError(client, 'get_rows', { table: 'deployments', change_type: Array.from({ length: 5000 }, () => 'x') }) ?? '', ceiling);
  await client.close();
});

test('request bodies over the cap get 413, with a declared length or streamed without one', async () => {
  const ctx = await setup();
  const pad = 'x'.repeat(MAX_REQUEST_BODY_BYTES);
  const body = rpc('search_catalogue', { query: 'a', tags: pad });
  // Declared Content-Length over the cap: refused before reading.
  const declared = await ctx.call('POST', '/mcp', { body, headers: { ...mcpHeaders, 'content-length': String(Buffer.byteLength(body)) } });
  assert.equal(declared.status, 413);
  // No Content-Length, chunked stream: the read stops once the cap is passed, and the rest is never pulled.
  let pulled = 0;
  const chunk = new TextEncoder().encode(body.slice(0, 16 * 1024));
  const stream = new ReadableStream({ pull(c) { pulled++; if (pulled > 64) { c.close(); return; } c.enqueue(chunk); } });
  const streamed = await ctx.app(new Request('https://api.test/mcp', { method: 'POST', headers: mcpHeaders, body: stream, duplex: 'half' }));
  assert.equal(streamed.status, 413);
  assert.ok(pulled <= 7, `stopped after about ${MAX_REQUEST_BODY_BYTES / chunk.byteLength} chunks (${pulled})`);
  // Multi-byte UTF-8 counts bytes, not characters.
  const euro = rpc('search_catalogue', { query: 'a', tags: '€'.repeat(Math.ceil(MAX_REQUEST_BODY_BYTES / 3) + 10) });
  assert.ok(euro.length < MAX_REQUEST_BODY_BYTES * 0.5 && Buffer.byteLength(euro) > MAX_REQUEST_BODY_BYTES);
  assert.equal((await ctx.call('POST', '/mcp', { body: euro, headers: mcpHeaders })).status, 413);
  // Under the cap a normal call answers.
  const fine = await ctx.call('POST', '/mcp', { body: rpc('account_status', {}), headers: mcpHeaders });
  assert.equal(fine.status, 200);
});
