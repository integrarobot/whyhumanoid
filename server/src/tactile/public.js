// Read only the fixed, bounded public tactile sensing supply chain snapshot, validate it and answer one query, or fail
// closed with a bounded error (shared reader: server/src/supply-chain/public.js).
import { HttpError } from '../http.js';
import { FILE, tactileProblems, queryTactile, TactileQueryError } from './contract.js';
import { readBoundedSnapshot, nodeOrComponentParams } from '../supply-chain/public.js';

export const TACTILE_PATH = '/' + FILE;
export const TACTILE_API_PATH = '/v1/atlases/tactile-sensing-supply-chain';

export const readPublicTactile = (fetchPublic, opts) => readBoundedSnapshot(fetchPublic, TACTILE_PATH, tactileProblems, opts);

// Validate the parameters before reading, so a bad request never depends on the upstream snapshot.
export const tactileParams = nodeOrComponentParams;

export async function tactileAnswer(fetchPublic, params) {
  const snapshot = await readPublicTactile(fetchPublic);
  try { return queryTactile(snapshot, params); }
  catch (e) { if (e instanceof TactileQueryError) throw new HttpError(e.status, e.code); throw e; }
}
