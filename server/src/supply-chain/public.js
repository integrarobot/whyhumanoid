// The bounded public reader shared by the supply chain pilots' HTTP routes and MCP tools. Same pattern as the
// manufacturing atlas (server/src/manufacturing/public.js).
import { HttpError } from '../http.js';

export const MAX_ATLAS_BYTES = 512 * 1024;
export const ATLAS_TIMEOUT_MS = 15_000;

// Read one fixed, bounded public JSON snapshot through the site's asset fetcher, validate it and return it, or fail
// closed with 503 atlas_unavailable. `problems(atlas)` returns the list of validation problems (empty when valid).
export async function readBoundedSnapshot(fetchPublic, path, problems, { timeoutMs = ATLAS_TIMEOUT_MS, maxBytes = MAX_ATLAS_BYTES } = {}) {
  if (!fetchPublic) throw new HttpError(503, 'atlas_unavailable');
  const controller = new AbortController();
  let reader;
  let timer;
  const deadline = new Promise((_, reject) => { timer = setTimeout(() => { controller.abort(); reject(new Error('atlas deadline')); }, timeoutMs); });
  const read = async () => {
    const response = await fetchPublic(path, { signal: controller.signal, headers: { accept: 'application/json', 'cache-control': 'no-cache' }, redirect: 'manual' });
    controller.signal.throwIfAborted();
    if (response.status !== 200 || !response.headers.get('content-type')?.toLowerCase().includes('application/json')) throw new Error('invalid upstream response');
    const length = response.headers.get('content-length');
    if (length && (!/^\d+$/.test(length) || Number(length) > maxBytes)) throw new Error('oversized response');
    if (!response.body) throw new Error('missing body');
    reader = response.body.getReader();
    const chunks = [];
    let bytes = 0;
    while (true) {
      const { done, value } = await reader.read();
      controller.signal.throwIfAborted();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > maxBytes) throw new Error('oversized body');
      chunks.push(value);
    }
    const body = new Uint8Array(bytes);
    let offset = 0;
    for (const chunk of chunks) { body.set(chunk, offset); offset += chunk.byteLength; }
    const atlas = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(body));
    if (problems(atlas).length) throw new Error('invalid public snapshot');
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

// Validate the parameters before reading, so a bad request never depends on the upstream snapshot: at most one of
// `node` or `component`, nothing else.
export function nodeOrComponentParams(pairs) {
  const allowed = ['node', 'component'];
  if (pairs.length > 1 || pairs.some(([k]) => !allowed.includes(k))) throw new HttpError(400, 'unsupported_atlas_parameters');
  return Object.fromEntries(pairs);
}
