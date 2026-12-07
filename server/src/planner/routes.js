// Deployment Planner routes (2 Dec 2026). Every route checks the owner (or, for operator routes, the operator with a
// passkey assertion) before reading anything; another account's case answers exactly like a missing one. Responses are
// private and never cached. Writes need the browser session; agent API keys only read, and only cases granted to them.

import { automationView } from '../reports/automation.js';
import { HttpError, privateJson, readJson } from '../http.js';
import E from '../../../assets/economics-core.js';
import { CHARACTERISTICS, KINDS, PHASES } from './model.js';
import { COLLECTIONS } from './procurement/model.js';
import { csvResponse, exportCsv, exportJson, planGaps, requirePlanner } from './export.js';
import { listGrants, createGrant, revokeGrant } from './grants.js';
import { pd3Routes } from './pd3-routes.js';
import { diagnosticView, startDiagnostic, submitDiagnostic } from './diagnostic.js';
import { compareWithRelease, createCaseForOrder, createRelease, deliverRelease, generateReleasePdf, operatorOrderPlanner, ownerRelease, pdfResponse, releasePdf, releaseView, saveRelease, uploadPdf, PDF_MAX_BYTES } from './release.js';
import { CONTEXT_FIELDS, OWNER_PHASES, archiveCase, caseView, createCase, deleteItem, findCase, grantedCaseIds, listCases, readableCase, updateCase, writeItem } from './service.js';

const CASE = '(case_[A-Za-z0-9_-]{6,64})';
const ITEM = '(itm_[A-Za-z0-9_-]{6,64})';
const ORDER = '(ord_[A-Za-z0-9_-]{6,64})';
const REL = '(rel_[A-Za-z0-9_-]{6,64})';
export const PLANNER_ITEM_BYTES = 200_000;

// The record model for the app's forms: kinds, fields, statuses and the economics core's field list.
export function plannerModel(config = null) {
  return {
    agent_intake_enabled: config?.plannerIntakeEnabled === true,
    operation_evidence_enabled: config?.plannerVisionEnabled === true,
    procurement_enabled: config?.plannerProcurementEnabled === true,
    procurement_model: COLLECTIONS,
    physical_simulation_enabled: config?.plannerVisionEnabled === true && config?.plannerPhysicsEnabled === true,
    phases: PHASES, owner_phases: OWNER_PHASES, characteristics: CHARACTERISTICS,
    kinds: Object.fromEntries(Object.entries(KINDS).map(([id, k]) => [id, { label: k.label, free: Boolean(k.free), single: Boolean(k.single), dated: Boolean(k.dated), statuses: k.statusOptions, default_status: k.defaultStatus, fields: k.fields }])),
    context_fields: CONTEXT_FIELDS,
    economics: { schema_version: E.SCHEMA_VERSION, model_version: E.MODEL_VERSION, bases: E.BASES, task_fields: E.TASK_FIELDS, baseline_fields: E.BASELINE_FIELDS, scenario_fields: E.SCENARIO_FIELDS, empty: E.emptyFile('EUR') },
  };
}

export function plannerRoutes({ db, config, mailer, notify, requireSession, requireAuth, requireOperator, deploymentsAccess = null }) {
  const result = (r) => privateJson(r.saved === false ? 422 : 200, r);
  return [
    // WH-PD3-20261207: applicability comparisons and the intervention analysis of scenarios.
    ...pd3Routes({ db, config, requireSession, requireAuth, deploymentsAccess }),
    ['GET', /^\/v1\/planner\/model$/, async () => privateJson(200, plannerModel(config))],
    ['GET', /^\/v1\/planner\/cases$/, async (request, now) => {
      const account = await requireAuth(request, now);
      const caseIds = account.kind === 'session' ? null : await grantedCaseIds(db, account);
      return privateJson(200, { cases: await listCases(db, account.accountId, now, { caseIds, config }) });
    }],
    ['POST', /^\/v1\/planner\/cases$/, async (request, now) => {
      const account = await requireSession(request, now);
      const id = await createCase(db, account, await readJson(request, 16_384), now);
      return privateJson(201, await caseView(db, await findCase(db, id, account.accountId), now, { config }));
    }],
    ['GET', new RegExp(`^/v1/planner/cases/${CASE}$`), async (request, now, m) => {
      const account = await requireAuth(request, now);
      return privateJson(200, await caseView(db, await readableCase(db, account, m[1]), now, { config }));
    }],
    ['POST', new RegExp(`^/v1/planner/cases/${CASE}$`), async (request, now, m) => {
      const account = await requireSession(request, now);
      return result(await updateCase(db, account, m[1], await readJson(request, PLANNER_ITEM_BYTES), now));
    }],
    ['POST', new RegExp(`^/v1/planner/cases/${CASE}/archive$`), async (request, now, m) => {
      const account = await requireSession(request, now);
      return result(await archiveCase(db, account, m[1], await readJson(request), now));
    }],
    ['POST', new RegExp(`^/v1/planner/cases/${CASE}/items$`), async (request, now, m) => {
      const account = await requireSession(request, now);
      const r = await writeItem(db, account, m[1], null, await readJson(request, PLANNER_ITEM_BYTES), now, { config });
      return privateJson(r.saved === false ? 422 : 201, r);
    }],
    ['POST', new RegExp(`^/v1/planner/cases/${CASE}/items/${ITEM}$`), async (request, now, m) => {
      const account = await requireSession(request, now);
      return result(await writeItem(db, account, m[1], m[2], await readJson(request, PLANNER_ITEM_BYTES), now, { config }));
    }],
    ['POST', new RegExp(`^/v1/planner/cases/${CASE}/items/${ITEM}/delete$`), async (request, now, m) => {
      const account = await requireSession(request, now);
      return result(await deleteItem(db, account, m[1], m[2], await readJson(request), now, { config }));
    }],
    // The diagnostic from this case: what will be sent (derived from the case), start or link the request, submit it.
    ['GET', new RegExp(`^/v1/planner/cases/${CASE}/diagnostic$`), async (request, now, m) => {
      const account = await requireSession(request, now);
      const view=await diagnosticView(db, account, m[1], config, now);
      return privateJson(200,{...view,automation:config.reportAutomation?.enabled&&view.request?await automationView(db,view.request.id,account.accountId,{diagnostics:config.stripeMode==='test'&&config.importEnvironment==='test'}):null});
    }],
    ['POST', new RegExp(`^/v1/planner/cases/${CASE}/diagnostic$`), async (request, now, m) => {
      const account = await requireSession(request, now);
      return privateJson(200, await startDiagnostic(db, { config, mailer }, account, m[1], now));
    }],
    ['POST', new RegExp(`^/v1/planner/cases/${CASE}/diagnostic/submit$`), async (request, now, m) => {
      const account = await requireSession(request, now);
      const r = await submitDiagnostic(db, { config, notify }, account, m[1], await readJson(request), now);
      return privateJson(r.submitted ? 200 : 422, r);
    }],

    // The issued professional release of a case (Planner right required), its private PDF and the comparison with the
    // current working records.
    ['GET', new RegExp(`^/v1/planner/cases/${CASE}/releases/${REL}$`), async (request, now, m) => {
      const account = await requireAuth(request, now);
      const r = await ownerRelease(db, await readableCase(db, account, m[1]), m[2], now, config);
      return privateJson(200, { release: releaseView(r) });
    }],
    ['GET', new RegExp(`^/v1/planner/cases/${CASE}/releases/${REL}/pdf$`), async (request, now, m) => {
      const account = await requireSession(request, now);
      const r = await ownerRelease(db, await findCase(db, m[1], account.accountId), m[2], now, config);
      const bytes = await releasePdf(db, r.id);
      if (!bytes) throw new HttpError(404, 'pdf_not_found');
      return pdfResponse(bytes, r.pdf_name);
    }],
    ['GET', new RegExp(`^/v1/planner/cases/${CASE}/releases/${REL}/compare$`), async (request, now, m) => {
      const account = await requireAuth(request, now);
      const row = await readableCase(db, account, m[1]);
      await ownerRelease(db, row, m[2], now, config);
      return privateJson(200, await compareWithRelease(db, row.id, m[2]));
    }],

    // Exports (Planner right required): versioned JSON, and requirements and actions as formula-safe CSV.
    ['GET', new RegExp(`^/v1/planner/cases/${CASE}/export\\.json$`), async (request, now, m) => {
      const account = await requireAuth(request, now);
      const body = await exportJson(db, await readableCase(db, account, m[1]), now, config);
      return privateJson(200, body, { 'content-disposition': `attachment; filename="deployment-plan-${m[1]}.json"` });
    }],
    ['GET', new RegExp(`^/v1/planner/cases/${CASE}/export/(requirements|actions)\\.csv$`), async (request, now, m) => {
      const account = await requireAuth(request, now);
      return csvResponse(await exportCsv(db, await readableCase(db, account, m[1]), now, m[2], config), `${m[2]}-${m[1]}.csv`);
    }],
    ['GET', new RegExp(`^/v1/planner/cases/${CASE}/gaps$`), async (request, now, m) => {
      const account = await requireAuth(request, now);
      return privateJson(200, planGaps(await caseView(db, await readableCase(db, account, m[1]), now, { config })));
    }],
    // Agent access: read-only planner:read grants of this case to the owner's API keys (session only).
    ['GET', new RegExp(`^/v1/planner/cases/${CASE}/grants$`), async (request, now, m) => {
      const account = await requireSession(request, now);
      return privateJson(200, await listGrants(db, account, await findCase(db, m[1], account.accountId), config));
    }],
    ['POST', new RegExp(`^/v1/planner/cases/${CASE}/grants$`), async (request, now, m) => {
      const account = await requireSession(request, now);
      const row = await findCase(db, m[1], account.accountId);
      await requirePlanner(db, row, now, config);
      return privateJson(201, await createGrant(db, account, row, await readJson(request), now, config));
    }],
    ['POST', new RegExp(`^/v1/planner/cases/${CASE}/grants/(pg_[A-Za-z0-9_-]{6,64})/revoke$`), async (request, now, m) => {
      const account = await requireSession(request, now);
      return privateJson(200, await revokeGrant(db, account, await findCase(db, m[1], account.accountId), m[2], now, config));
    }],

    // ---- Operator: the Planner side of a diagnostic order. Reading needs the operator passkey session; creating the
    // case or the release, uploading the PDF and delivering need a fresh assertion; saving a draft needs the session's.
    ['GET', new RegExp(`^/v1/ops/planner/orders/${ORDER}$`), async (request, now, m) => {
      await requireOperator(request, now);
      return privateJson(200, await operatorOrderPlanner(db, m[1], now, (row) => caseView(db, row, now, { config })));
    }],
    ['POST', new RegExp(`^/v1/ops/planner/orders/${ORDER}/case$`), async (request, now, m) => {
      const operator = await requireOperator(request, now, { fresh: true });
      return privateJson(201, await createCaseForOrder(db, m[1], operator, now));
    }],
    ['POST', new RegExp(`^/v1/ops/planner/orders/${ORDER}/release$`), async (request, now, m) => {
      const operator = await requireOperator(request, now, { fresh: true });
      return privateJson(200, { release: await createRelease(db, m[1], operator, now) });
    }],
    ['POST', new RegExp(`^/v1/ops/planner/releases/${REL}$`), async (request, now, m) => {
      await requireOperator(request, now);
      const r = await saveRelease(db, m[1], await readJson(request, 500_000), now);
      return privateJson(r.saved ? 200 : 422, r);
    }],
    ['POST', new RegExp(`^/v1/ops/planner/releases/${REL}/pdf$`), async (request, now, m) => {
      await requireOperator(request, now, { fresh: true });
      return privateJson(200, await uploadPdf(db, m[1], await readJson(request, Math.ceil(PDF_MAX_BYTES * 4 / 3) + 4_096), now));
    }],
    ['POST', new RegExp(`^/v1/ops/planner/releases/${REL}/generate-pdf$`), async (request, now, m) => {
      await requireOperator(request, now, { fresh: true });
      return result(await generateReleasePdf(db, m[1], await readJson(request), now));
    }],
    ['GET', new RegExp(`^/v1/ops/planner/releases/${REL}/pdf$`), async (request, now, m) => {
      await requireOperator(request, now);
      const r = await db.prepare('SELECT id, pdf_name FROM planner_releases WHERE id = ?').bind(m[1]).first();
      const bytes = r ? await releasePdf(db, r.id) : null;
      if (!bytes) throw new HttpError(404, 'pdf_not_found');
      return pdfResponse(bytes, r.pdf_name);
    }],
    ['POST', new RegExp(`^/v1/ops/planner/releases/${REL}/deliver$`), async (request, now, m) => {
      const operator = await requireOperator(request, now, { fresh: true });
      const r = await deliverRelease(db, m[1], await readJson(request), operator, now, { config });
      if (r.delivered && !r.already) await notify?.();
      return privateJson(r.delivered ? 200 : 422, r);
    }],
  ];
}
