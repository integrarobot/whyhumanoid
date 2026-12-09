// Read only the fixed, bounded public power electronics and motor control supply chain snapshot, validate it and answer one query, or
// fail closed with a bounded error (shared reader: server/src/supply-chain/public.js).
import { HttpError } from '../http.js';
import { FILE, powerElectronicsProblems, queryPowerElectronics, PowerElectronicsQueryError } from './contract.js';
import { readBoundedSnapshot, nodeOrComponentParams } from '../supply-chain/public.js';

export const POWER_ELECTRONICS_PATH = '/' + FILE;
export const POWER_ELECTRONICS_API_PATH = '/v1/atlases/power-electronics-motor-control-supply-chain';

export const readPublicPowerElectronics = (fetchPublic, opts) => readBoundedSnapshot(fetchPublic, POWER_ELECTRONICS_PATH, powerElectronicsProblems, opts);

// Validate the parameters before reading, so a bad request never depends on the upstream snapshot.
export const powerElectronicsParams = nodeOrComponentParams;

export async function powerElectronicsAnswer(fetchPublic, params) {
  const snapshot = await readPublicPowerElectronics(fetchPublic);
  try { return queryPowerElectronics(snapshot, params); }
  catch (e) { if (e instanceof PowerElectronicsQueryError) throw new HttpError(e.status, e.code); throw e; }
}
