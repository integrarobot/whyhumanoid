// Read only the fixed, bounded public actuation supply chain snapshot, validate it and answer one query, or fail
// closed with a bounded error. The bounded reader and parameter check are shared with the tactile pilot
// (server/src/supply-chain/public.js); same pattern as the manufacturing atlas (server/src/manufacturing/public.js).
import { HttpError } from '../http.js';
import { FILE, actuationProblems, queryActuation, ActuationQueryError } from './contract.js';
import { readBoundedSnapshot, nodeOrComponentParams, MAX_ATLAS_BYTES, ATLAS_TIMEOUT_MS } from '../supply-chain/public.js';

export { MAX_ATLAS_BYTES, ATLAS_TIMEOUT_MS };
export const ACTUATION_PATH = '/' + FILE;
export const ACTUATION_API_PATH = '/v1/atlases/actuation-supply-chain';

export const readPublicActuation = (fetchPublic, opts) => readBoundedSnapshot(fetchPublic, ACTUATION_PATH, actuationProblems, opts);

// Validate the parameters before reading, so a bad request never depends on the upstream snapshot.
export const actuationParams = nodeOrComponentParams;

export async function actuationAnswer(fetchPublic, params) {
  const snapshot = await readPublicActuation(fetchPublic);
  try { return queryActuation(snapshot, params); }
  catch (e) { if (e instanceof ActuationQueryError) throw new HttpError(e.status, e.code); throw e; }
}
