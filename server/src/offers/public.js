// Commercial offers are the reviewed public snapshot (data/commercial-offers/atlas.json), not a D1 table: the API and
// the MCP tools read this one fixed site resource and validate its shape, records and content hash before any use.
// Same pattern as Other Robots (server/src/other-robots/public.js).
import { HttpError } from '../http.js';
import { snapshotContent, snapshotShapeProblems } from './contract.js';
import { offerIndex } from './service.js';
import { sha256Hex } from '../crypto.js';

export const OFFERS_PATH = '/data/commercial-offers/atlas.json';
export const OFFERS_API_PATH = '/v1/atlases/commercial-offers';
export const MAX_ATLAS_BYTES = 2 * 1024 * 1024;
export const ATLAS_TIMEOUT_MS = 15_000;

export async function readPublicOffers(fetchPublic, { timeoutMs = ATLAS_TIMEOUT_MS } = {}) {
  if (!fetchPublic) throw new HttpError(503, 'atlas_unavailable');
  const controller = new AbortController();
  let reader;
  let timer;
  const deadline = new Promise((_, reject) => {
    timer = setTimeout(() => { controller.abort(); reject(new Error('atlas deadline')); }, timeoutMs);
  });
  const read = async () => {
    const response = await fetchPublic(OFFERS_PATH, {
      signal: controller.signal,
      headers: { accept: 'application/json', 'cache-control': 'no-cache' },
      // The deployed 2026-11-13 runtime does not support redirect:'error'. Manual never follows a redirect;
      // the strict 200 check below rejects every redirect response before reading its body.
      redirect: 'manual',
    });
    controller.signal.throwIfAborted();
    if (!response.ok || response.status !== 200 || !response.headers.get('content-type')?.toLowerCase().includes('application/json')) throw new Error('invalid upstream response');
    const length = response.headers.get('content-length');
    if (length && (!/^\d+$/.test(length) || Number(length) > MAX_ATLAS_BYTES)) throw new Error('oversized response');
    if (!response.body) throw new Error('missing body');
    reader = response.body.getReader();
    const chunks = [];
    let bytes = 0;
    while (true) {
      const { done, value } = await reader.read();
      controller.signal.throwIfAborted();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > MAX_ATLAS_BYTES) throw new Error('oversized body');
      chunks.push(value);
    }
    const body = new Uint8Array(bytes);
    let offset = 0;
    for (const chunk of chunks) { body.set(chunk, offset); offset += chunk.byteLength; }
    const atlas = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(body));
    if (snapshotShapeProblems(atlas).length || await sha256Hex(JSON.stringify(snapshotContent(atlas))) !== atlas.content_sha256) throw new Error('invalid public snapshot');
    return atlas;
  };
  try {
    return await Promise.race([read(), deadline]);
  } catch {
    // Never echo a body, a private field, a validation diagnostic or an upstream URL into the public error.
    controller.abort();
    reader?.cancel().catch(() => {});
    throw new HttpError(503, 'atlas_unavailable');
  } finally {
    clearTimeout(timer);
    try { reader?.releaseLock(); } catch { /* an unresponsive source may still have a pending read */ }
  }
}

// The validated snapshot and its index, for the service functions.
export async function readOfferIndex(fetchPublic, opts) {
  return offerIndex(await readPublicOffers(fetchPublic, opts));
}
