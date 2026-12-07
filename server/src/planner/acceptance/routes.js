// HTTP routes for Planner acceptance-trial drafts (WH-EVAL3). Reads: the owner's session or a planner:read grant of the
// case. Writes: the owner's session or an agent with the explicit planner write scope. Responses are private, no-store.
import { privateJson, readJson } from '../../http.js';
import { createTrial, deleteTrial, exportTrials, listTrials, updateTrial } from './service.js';

const CASE = '(case_[A-Za-z0-9_-]{6,64})';
const TRIAL = '(pat_[A-Za-z0-9_-]{6,64})';
const path = (suffix) => new RegExp(`^/v1/planner/cases/${CASE}/acceptance-trials${suffix}$`);

export function acceptanceRoutes({ db, config, requireAuth, fetchPublic }) {
  const opts = { fetchPublic };
  return [
    ['GET', path(''), async (request, now, m) => privateJson(200, await listTrials(db, config, await requireAuth(request, now), m[1], now, opts))],
    ['POST', path(''), async (request, now, m) => { const account = await requireAuth(request, now); return privateJson(201, await createTrial(db, config, account, m[1], await readJson(request, 32_000), now, opts)); }],
    ['GET', path('\\.json'), async (request, now, m) => {
      const body = await exportTrials(db, config, await requireAuth(request, now), m[1], now, opts);
      return new Response(JSON.stringify(body, null, 2), { headers: { 'content-type': 'application/json; charset=utf-8', 'content-disposition': 'attachment; filename="acceptance-trial-drafts.json"', 'cache-control': 'private, no-store', vary: 'Cookie, Authorization', 'x-content-type-options': 'nosniff' } });
    }],
    ['POST', path(`/${TRIAL}`), async (request, now, m) => { const account = await requireAuth(request, now); return privateJson(200, await updateTrial(db, config, account, m[1], m[2], await readJson(request, 32_000), now, opts)); }],
    ['POST', path(`/${TRIAL}/delete`), async (request, now, m) => { const account = await requireAuth(request, now); return privateJson(200, await deleteTrial(db, config, account, m[1], m[2], await readJson(request, 2_000), now)); }],
  ];
}
