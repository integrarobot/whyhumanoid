// Public reader of the capability operations, shared by GET /v1/capabilities and the MCP tool robot_capabilities. It
// fetches only fixed published files: the relation file and the atlases the request needs. If one cannot be read and
// validated the answer is 503 atlas_unavailable, never a partial answer.
import { readOfferIndex } from '../offers/public.js';
import { readPublicOtherRobots } from '../other-robots/public.js';
import { readPublicSoftware } from '../catalogue/software-public.js';
import { readBoundedSnapshot } from '../supply-chain/public.js';
import { briefCapabilityAnswer } from './brief.js';
import { capabilityProblems } from './contract.js';
import { CapabilityInputError, answer, checkParams, describe, plan } from './service.js';

export const CAPABILITIES_PATH = '/data/capabilities/relations.json';
export const CAPABILITIES_API_PATH = '/v1/capabilities';
const READERS = { offers: readOfferIndex, other_robots: readPublicOtherRobots, software: readPublicSoftware };

export const readCapabilities = (fetchPublic) => readBoundedSnapshot(fetchPublic, CAPABILITIES_PATH, capabilityProblems);

// Brief by default for the operations that take detail; the others have one form, which brief.js returns untouched.
export async function capabilityAnswer(fetchPublic, op, params = {}) {
  checkParams(op, params);
  const file = await readCapabilities(fetchPublic);
  const q = plan(file, op, params);
  const live = Object.fromEntries(await Promise.all([...q.atlases].map(async (k) => [k, await READERS[k](fetchPublic)])));
  const full = answer(file, live, q);
  return q.params.detail === 'full' ? full : briefCapabilityAnswer(full);
}

export const errorBody = (e) => ({ error: e.code, detail: e.detail ?? null });
const NOT_FOUND = ['not_found', 'task_not_covered'];

// { status, body } of one HTTP request. Without op it describes the operations and their accepted values.
export async function capabilitiesHttp(fetchPublic, searchParams) {
  try {
    const params = {};
    for (const [k, v] of searchParams) { if (Object.hasOwn(params, k)) throw new CapabilityInputError('repeated_parameter', { parameters: [k] }); params[k] = v; }
    if (!Object.keys(params).length) return { status: 200, body: describe(await readCapabilities(fetchPublic)) };
    const { op, ...rest } = params;
    return { status: 200, body: await capabilityAnswer(fetchPublic, op, rest) };
  } catch (e) {
    if (e instanceof CapabilityInputError) return { status: NOT_FOUND.includes(e.code) ? 404 : 400, body: errorBody(e) };
    throw e;
  }
}
