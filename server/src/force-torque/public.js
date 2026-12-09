// Read only the fixed, bounded public force/torque sensing supply chain snapshot, validate it and answer one query, or
// fail closed with a bounded error (shared reader: server/src/supply-chain/public.js).
import { HttpError } from '../http.js';
import { FILE, forceTorqueProblems, queryForceTorque, ForceTorqueQueryError } from './contract.js';
import { readBoundedSnapshot, nodeOrComponentParams } from '../supply-chain/public.js';

export const FORCE_TORQUE_PATH = '/' + FILE;
export const FORCE_TORQUE_API_PATH = '/v1/atlases/force-torque-sensing-supply-chain';

export const readPublicForceTorque = (fetchPublic, opts) => readBoundedSnapshot(fetchPublic, FORCE_TORQUE_PATH, forceTorqueProblems, opts);

// Validate the parameters before reading, so a bad request never depends on the upstream snapshot.
export const forceTorqueParams = nodeOrComponentParams;

export async function forceTorqueAnswer(fetchPublic, params) {
  const snapshot = await readPublicForceTorque(fetchPublic);
  try { return queryForceTorque(snapshot, params); }
  catch (e) { if (e instanceof ForceTorqueQueryError) throw new HttpError(e.status, e.code); throw e; }
}
