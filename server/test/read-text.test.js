// Request bodies (security CY-08, 1 Dec 2026): read as a stream up to a limit and cancelled past it, never buffered
// whole; Content-Length is only a shortcut. Decoding matches request.text().
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readJson, readText } from '../src/http.js';

const enc = new TextEncoder();
function streamOf(chunks, { endless = false } = {}) {
  const state = { pulled: 0, cancelled: false };
  let i = 0;
  const body = new ReadableStream({
    pull(c) { state.pulled++; if (i < chunks.length) c.enqueue(chunks[i++]); else if (endless) c.enqueue(enc.encode('x'.repeat(1024))); else c.close(); },
    cancel() { state.cancelled = true; },
  });
  return { body, state };
}
const req = (body, headers = {}) => new Request('https://api.test/x', { method: 'POST', body, headers, duplex: 'half' });
const code = async (p) => { try { await p; return 'ok'; } catch (e) { return `${e.status} ${e.code}`; } };

test('a declared Content-Length over the limit is refused without reading', async () => {
  const { body, state } = streamOf([enc.encode('{}')]);
  assert.equal(await code(readText(req(body, { 'content-length': '5000' }), 100)), '413 payload_too_large');
  assert.equal(state.pulled, 0);
});

test('without Content-Length: an endless chunked body is cancelled just past the limit', async () => {
  const { body, state } = streamOf([], { endless: true });
  assert.equal(await code(readText(req(body), 10 * 1024)), '413 payload_too_large');
  assert.ok(state.pulled <= 12, `pulled ${state.pulled} chunks of 1 KiB for a 10 KiB limit`);
  assert.equal(state.cancelled, true);
});

test('a lying small Content-Length does not let a larger body through', async () => {
  const { body } = streamOf([enc.encode('a'.repeat(80)), enc.encode('b'.repeat(80))]);
  assert.equal(await code(readText(req(body, { 'content-length': '10' }), 100)), '413 payload_too_large');
});

test('exactly the limit passes; one byte more fails; bytes are counted, not characters', async () => {
  assert.equal(await readText(req('é'.repeat(50)), 100), 'é'.repeat(50));
  assert.equal(await code(readText(req('é'.repeat(50) + 'a'), 100)), '413 payload_too_large');
});

test('UTF-8 split across chunks, BOM and invalid bytes decode exactly as request.text()', async () => {
  const bytes = enc.encode('{"name":"Zoë €𝄞"}');
  const chunks = [];
  for (let i = 0; i < bytes.length; i += 1) chunks.push(bytes.slice(i, i + 1)); // every byte its own chunk
  assert.equal(await readText(req(streamOf(chunks).body), 1000), '{"name":"Zoë €𝄞"}');
  for (const raw of [new Uint8Array([0xef, 0xbb, 0xbf, 0x7b, 0x7d]), new Uint8Array([0x7b, 0xff, 0xfe, 0x7d]), new Uint8Array([0xe2, 0x82])]) {
    assert.equal(await readText(req(raw), 100), await req(raw).text());
  }
});

test('empty bodies, and JSON on top', async () => {
  assert.equal(await readText(new Request('https://api.test/x', { method: 'POST' }), 10), '');
  assert.deepEqual(await readJson(new Request('https://api.test/x', { method: 'POST' })), {});
  assert.deepEqual(await readJson(req('{"a":1}')), { a: 1 });
  assert.equal(await code(readJson(req('[1]'))), '400 invalid_json');
  assert.equal(await code(readJson(req('x'.repeat(20_000)))), '413 payload_too_large');
});
