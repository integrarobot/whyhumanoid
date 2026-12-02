// Commercial offers are the reviewed public snapshot (data/commercial-offers/atlas.json), not a D1 table: the API and
// the MCP tools read this one fixed site resource and validate its shape, records and content hash before any use.
// Same pattern as Other Robots (server/src/other-robots/public.js).
import { HttpError } from '../http.js';
import { snapshotContent, snapshotShapeProblems } from './contract.js';
import { offerIndex } from './service.js';
import { sha256Hex } from '../crypto.js';

// Validated-bytes cache (2 Dec 2026). Every call still fetches the site resource with no-cache and applies every
// upstream check (status, redirect, content type, size, deadline). Only the full validation is reused, and only for
// bytes whose SHA-256 equals that of the last bytes that passed it: identical input, identical verdict. Any other
// bytes are validated in full before use, and a failure is never cached. There is no time-based reuse: a failed or
// changed fetch never serves an earlier snapshot. One entry per isolate, plus one shared in-flight validation, so
// concurrent identical calls parse and validate once. The cached snapshot is deeply frozen, so no caller can alter
// what the next caller receives.
const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
function deepFreeze(v) {
  if (v && typeof v === 'object' && !Object.isFrozen(v)) { Object.freeze(v); for (const k of Object.keys(v)) deepFreeze(v[k]); }
  return v;
}
// The full validation of one response body: strict UTF-8, JSON, the snapshot contract and the canonical content hash.
async function validateBytes(body) {
  const atlas = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(body));
  if (snapshotShapeProblems(atlas).length || await sha256Hex(JSON.stringify(snapshotContent(atlas))) !== atlas.content_sha256) throw new Error('invalid public snapshot');
  return deepFreeze(atlas);
}
// A cache holds at most one validated snapshot and one in-flight validation. The key is the SHA-256 of the raw bytes,
// separate from the canonical content_sha256 the validation checks. Each request returns the snapshot of its own bytes:
// an older validation completing later can replace the entry but never answer a request for other bytes.
export function createOffersCache() {
  let verified = null; // { digest, atlas }
  let inflight = null; // { digest, promise }
  let validations = 0;
  return {
    get validations() { return validations; },
    async snapshot(body) {
      const digest = hex(await crypto.subtle.digest('SHA-256', body));
      if (verified?.digest === digest) return verified.atlas;
      if (inflight?.digest === digest) return inflight.promise;
      validations += 1;
      const entry = { digest, promise: validateBytes(body) };
      inflight = entry;
      try {
        const atlas = await entry.promise;
        verified = { digest, atlas };
        return atlas;
      } finally {
        if (inflight === entry) inflight = null;
      }
    },
  };
}
// The isolate's cache, used unless a caller passes its own.
const sharedCache = createOffersCache();
export const sharedOffersValidations = () => sharedCache.validations;

export const OFFERS_PATH = '/data/commercial-offers/atlas.json';
export const OFFERS_API_PATH = '/v1/atlases/commercial-offers';
export const MAX_ATLAS_BYTES = 2 * 1024 * 1024;
export const ATLAS_TIMEOUT_MS = 15_000;

export async function readPublicOffers(fetchPublic, { timeoutMs = ATLAS_TIMEOUT_MS, cache = sharedCache } = {}) {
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
    return cache.snapshot(body);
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
