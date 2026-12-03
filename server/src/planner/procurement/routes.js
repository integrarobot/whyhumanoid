import { HttpError, privateJson, readJson } from '../../http.js';
import { findCase } from '../service.js';
import { requirePlanner, csvResponse } from '../export.js';
import { COLLECTIONS, PROCUREMENT_LIMITS } from './model.js';
import { readProcurement, procurementItems, procurementView, mutateProcurement, requestSnapshot, supplierMarkdown, matrixCsv } from './service.js';

export function procurementRoutes({ db, config, requireSession }) {
  const path = suffix => new RegExp(`^/v1/planner/cases/(case_[A-Za-z0-9_-]{6,64})/procurement${suffix}$`);
  const access = async (request, now, m) => {
    const account = await requireSession(request, now), row = await findCase(db, m[1], account.accountId);
    await requirePlanner(db, row, now, config);
    if (config.plannerProcurementEnabled !== true) throw new HttpError(503, 'procurement_unavailable');
    return { account, row };
  };
  const view = async (row, now) => procurementView(await readProcurement(db, row.id), await procurementItems(db, row.id), new Date(now * 1000).toISOString().slice(0, 10));
  return [
    ['GET', path(''), async (request, now, m) => { const { row } = await access(request, now, m); return privateJson(200, { case_id: row.id, revision: row.revision, model: COLLECTIONS, limits: PROCUREMENT_LIMITS, workspace: await view(row, now) }); }],
    ['POST', path(''), async (request, now, m) => { const { row, account } = await access(request, now, m); return privateJson(200, await mutateProcurement(db, account, row, await readJson(request, 64000), now)); }],
    ['GET', path('/requests/(prq_[A-Za-z0-9_-]{6,64})/preview'), async (request, now, m) => { const { row } = await access(request, now, m); const state = await readProcurement(db, row.id); const record = state.requests.find(r => r.id === m[2] && !r.archived_at); if (!record) throw new HttpError(404, 'procurement_record_not_found'); return privateJson(200, { revision: row.revision, ...(await requestSnapshot(state, await procurementItems(db, row.id), record)) }); }],
    ['GET', path('/versions/(prv_[A-Za-z0-9_-]{6,64})\\.(md|json)'), async (request, now, m) => {
      const { row } = await access(request, now, m), v = (await readProcurement(db, row.id)).versions.find(v => v.id === m[2]);
      if (!v) throw new HttpError(404, 'request_version_not_found');
      const content = m[3] === 'md' ? supplierMarkdown(v) : JSON.stringify({ id: v.id, version: v.number, prepared_at: v.prepared_at, sha256: v.sha256, snapshot: v.snapshot }, null, 2);
      return new Response(content, { headers: { 'content-type': m[3] === 'md' ? 'text/markdown; charset=utf-8' : 'application/json; charset=utf-8', 'content-disposition': `attachment; filename="supplier-request-v${v.number}.${m[3]}"`, 'cache-control': 'private, no-store', vary: 'Cookie, Authorization', 'x-content-type-options': 'nosniff' } });
    }],
    ['GET', path('/matrix.csv'), async (request, now, m) => { const { row } = await access(request, now, m); return csvResponse(matrixCsv(await view(row, now)), 'supplier-offer-matrix.csv'); }],
  ];
}
