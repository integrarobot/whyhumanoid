// Read only the fixed, bounded public battery supply chain snapshot, validate it and answer one query, or fail
// closed with a bounded error (shared reader: server/src/supply-chain/public.js).
import { HttpError } from '../http.js';
import { FILE, batteryProblems, queryBattery, BatteryQueryError } from './contract.js';
import { readBoundedSnapshot, nodeOrComponentParams } from '../supply-chain/public.js';

export const BATTERY_PATH = '/' + FILE;
export const BATTERY_API_PATH = '/v1/atlases/battery-supply-chain';

export const readPublicBattery = (fetchPublic, opts) => readBoundedSnapshot(fetchPublic, BATTERY_PATH, batteryProblems, opts);

// Validate the parameters before reading, so a bad request never depends on the upstream snapshot.
export const batteryParams = nodeOrComponentParams;

export async function batteryAnswer(fetchPublic, params) {
  const snapshot = await readPublicBattery(fetchPublic);
  try { return queryBattery(snapshot, params); }
  catch (e) { if (e instanceof BatteryQueryError) throw new HttpError(e.status, e.code); throw e; }
}
