// Read only the fixed, bounded public actuation supply chain snapshot, validate it and answer one query, or fail
// closed with a bounded error. Same pattern as the manufacturing atlas (server/src/manufacturing/public.js).
import { HttpError } from '../http.js';
import { FILE, actuationProblems, queryActuation, ActuationQueryError } from './contract.js';

export const ACTUATION_PATH = '/' + FILE;
export const ACTUATION_API_PATH = '/v1/atlases/actuation-supply-chain';
export const MAX_ATLAS_BYTES = 512 * 1024;
export const ATLAS_TIMEOUT_MS = 15_000;

export async function readPublicActuation(fetchPublic, { timeoutMs = ATLAS_TIMEOUT_MS } = {}) {
  if (!fetchPublic) throw new HttpError(503, 'atlas_unavailable');
  const controller = new AbortController();
  let reader;
  let timer;
  const deadline = new Promise((_, reject) => { timer = setTimeout(() => { controller.abort(); reject(new Error('atlas deadline')); }, timeoutMs); });
  const read = async () => {
    const response = await fetchPublic(ACTUATION_PATH, { signal: controller.signal, headers: { accept: 'application/json', 'cache-control': 'no-cache' }, redirect: 'manual' });
    controller.signal.throwIfAborted();
    if (response.status !== 200 || !response.headers.get('content-type')?.toLowerCase().includes('application/json')) throw new Error('invalid upstream response');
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
    if (actuationProblems(atlas).length) throw new Error('invalid public snapshot');
    return atlas;
  };
  try {
    return await Promise.race([read(), deadline]);
  } catch {
    controller.abort();
    reader?.cancel().catch(() => {});
    throw new HttpError(503, 'atlas_unavailable');
  } finally {
    clearTimeout(timer);
    try { reader?.releaseLock(); } catch { /* a pending read may still hold the lock */ }
  }
}

// Validate the parameters before reading, so a bad request never depends on the upstream snapshot.
export function actuationParams(pairs) {
  const allowed = ['node', 'component'];
  if (pairs.length > 1 || pairs.some(([k]) => !allowed.includes(k))) throw new HttpError(400, 'unsupported_atlas_parameters');
  return Object.fromEntries(pairs);
}

export async function actuationAnswer(fetchPublic, params) {
  const snapshot = await readPublicActuation(fetchPublic);
  try { return queryActuation(snapshot, params); }
  catch (e) { if (e instanceof ActuationQueryError) throw new HttpError(e.status, e.code); throw e; }
}
