// Read only the fixed, bounded public robot-type snapshot of Deployments. Return every claim unchanged or fail closed.
import { HttpError } from '../http.js';
import { ROBOT_SCOPE_FILE as FILE, robotScopeProblems } from './robot-scope.js';

export const ROBOT_SCOPE_PATH = '/' + FILE;
export const ROBOT_SCOPE_API_PATH = '/v1/atlases/deployment-robot-types';
export const MAX_ATLAS_BYTES = 2 * 1024 * 1024;
export const ATLAS_TIMEOUT_MS = 15_000;

export async function readPublicRobotScope(fetchPublic, { timeoutMs = ATLAS_TIMEOUT_MS } = {}) {
  if (!fetchPublic) throw new HttpError(503, 'atlas_unavailable');
  const controller = new AbortController();
  let reader;
  let timer;
  const deadline = new Promise((_, reject) => {
    timer = setTimeout(() => { controller.abort(); reject(new Error('atlas deadline')); }, timeoutMs);
  });
  const read = async () => {
    const response = await fetchPublic(ROBOT_SCOPE_PATH, {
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
    if (robotScopeProblems(atlas).length) throw new Error('invalid public snapshot');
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
