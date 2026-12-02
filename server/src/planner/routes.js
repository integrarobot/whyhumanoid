// Deployment Planner routes (2 Dec 2026). Every route checks the owner (or, for operator routes, the operator with a
// passkey assertion) before reading anything; another account's case answers exactly like a missing one. Responses are
// private and never cached. Writes need the browser session; agent API keys only read, and only cases granted to them.

import { privateJson, readJson } from '../http.js';
import E from '../../../assets/economics-core.js';
import { CHARACTERISTICS, KINDS, PHASES } from './model.js';
import { diagnosticView, startDiagnostic, submitDiagnostic } from './diagnostic.js';
import { CONTEXT_FIELDS, OWNER_PHASES, archiveCase, caseView, createCase, deleteItem, findCase, grantedCaseIds, listCases, readableCase, updateCase, writeItem } from './service.js';

const CASE = '(case_[A-Za-z0-9_-]{6,64})';
const ITEM = '(itm_[A-Za-z0-9_-]{6,64})';
export const PLANNER_ITEM_BYTES = 200_000;

// The record model for the app's forms: kinds, fields, statuses and the economics core's field list.
export function plannerModel() {
  return {
    phases: PHASES, owner_phases: OWNER_PHASES, characteristics: CHARACTERISTICS,
    kinds: Object.fromEntries(Object.entries(KINDS).map(([id, k]) => [id, { label: k.label, free: Boolean(k.free), single: Boolean(k.single), dated: Boolean(k.dated), statuses: k.statusOptions, default_status: k.defaultStatus, fields: k.fields }])),
    context_fields: CONTEXT_FIELDS,
    economics: { schema_version: E.SCHEMA_VERSION, model_version: E.MODEL_VERSION, bases: E.BASES, task_fields: E.TASK_FIELDS, baseline_fields: E.BASELINE_FIELDS, scenario_fields: E.SCENARIO_FIELDS, empty: E.emptyFile('EUR') },
  };
}

export function plannerRoutes({ db, config, mailer, notify, requireSession, requireAuth }) {
  const result = (r) => privateJson(r.saved === false ? 422 : 200, r);
  return [
    ['GET', /^\/v1\/planner\/model$/, async () => privateJson(200, plannerModel())],
    ['GET', /^\/v1\/planner\/cases$/, async (request, now) => {
      const account = await requireAuth(request, now);
      const caseIds = account.kind === 'session' ? null : await grantedCaseIds(db, account);
      return privateJson(200, { cases: await listCases(db, account.accountId, now, { caseIds }) });
    }],
    ['POST', /^\/v1\/planner\/cases$/, async (request, now) => {
      const account = await requireSession(request, now);
      const id = await createCase(db, account, await readJson(request, 16_384), now);
      return privateJson(201, await caseView(db, await findCase(db, id, account.accountId), now));
    }],
    ['GET', new RegExp(`^/v1/planner/cases/${CASE}$`), async (request, now, m) => {
      const account = await requireAuth(request, now);
      return privateJson(200, await caseView(db, await readableCase(db, account, m[1]), now));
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
      const r = await writeItem(db, account, m[1], null, await readJson(request, PLANNER_ITEM_BYTES), now);
      return privateJson(r.saved === false ? 422 : 201, r);
    }],
    ['POST', new RegExp(`^/v1/planner/cases/${CASE}/items/${ITEM}$`), async (request, now, m) => {
      const account = await requireSession(request, now);
      return result(await writeItem(db, account, m[1], m[2], await readJson(request, PLANNER_ITEM_BYTES), now));
    }],
    ['POST', new RegExp(`^/v1/planner/cases/${CASE}/items/${ITEM}/delete$`), async (request, now, m) => {
      const account = await requireSession(request, now);
      return result(await deleteItem(db, account, m[1], m[2], await readJson(request), now));
    }],
    // The diagnostic from this case: what will be sent (derived from the case), start or link the request, submit it.
    ['GET', new RegExp(`^/v1/planner/cases/${CASE}/diagnostic$`), async (request, now, m) => {
      const account = await requireSession(request, now);
      return privateJson(200, await diagnosticView(db, account, m[1]));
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
  ];
}
