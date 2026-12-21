// Routes of the Industrial Diversification Planner (21 Dec 2026). Only the owner's browser session: an agent API key, an
// OAuth connection or an anonymous caller is refused before anything is read. Responses are private and never cached.

import { HttpError, privateJson, readJson } from '../../http.js';
import { csvResponse } from '../export.js';
import { assistantSettings, usageToday } from '../assistant/budget.js';
import { ASSISTANT_BODY_BYTES } from '../assistant/routes.js';
import { AssistantError } from '../assistant/service.js';
import { askIndustrialAssistant, DISCLOSURE, INDUSTRIAL_CHIPS } from './assistant.js';
import { BYTES, archivePlan, createPlan, exportPlan, findPlan, issueVersion, languageOf, listPlans, planCsv, planReport, planView, readVersion, requireActive, savePlan } from './plans.js';

const PLAN = '(idp_[A-Za-z0-9_-]{6,64})';
const VERSION = '(idv_[A-Za-z0-9_-]{6,64})';
const BASE = '^/v1/industrial-planner';
const lang = (request) => languageOf(new URL(request.url).searchParams.get('lang'));

export function industrialRoutes({ db, config, provider, requireSession, fetchPublic, catalogueAccess, log }) {
  const settings = assistantSettings(config);
  const available = Boolean(settings.enabled && provider && typeof provider.respond === 'function');
  const route = (method, path, fn) => [method, new RegExp(`${BASE}${path}$`), async (request, now, m) => fn(await requireSession(request, now), request, now, m)];
  const o = { config };
  return [
    route('GET', '/plans', async (account, request, now) => privateJson(200, await listPlans(db, account, now, o))),
    route('POST', '/plans', async (account, request, now) => {
      const r = await createPlan(db, account, await readJson(request, BYTES.file), now, o);
      return r.id ? privateJson(201, { created: true, ...(await planView(db, account, r.id, now, o)) }) : privateJson(422, { created: false, problems: r.problems });
    }),
    route('GET', `/plans/${PLAN}`, async (account, request, now, m) => privateJson(200, await planView(db, account, m[1], now, o))),
    route('POST', `/plans/${PLAN}`, async (account, request, now, m) => {
      const r = await savePlan(db, account, m[1], await readJson(request, BYTES.project + 100_000), now, o);
      return privateJson(r.saved ? 200 : 422, r);
    }),
    route('POST', `/plans/${PLAN}/archive`, async (account, request, now, m) => privateJson(200, await archivePlan(db, account, m[1], await readJson(request), now))),
    route('POST', `/plans/${PLAN}/versions`, async (account, request, now, m) => {
      const r = await issueVersion(db, account, m[1], await readJson(request, 32_768), now, o);
      return privateJson(r.issued ? 201 : 422, r);
    }),
    route('GET', `/plans/${PLAN}/versions/${VERSION}`, async (account, request, now, m) => {
      await findPlan(db, m[1], account.accountId);
      await requireActive(db, m[1], now, config);
      return privateJson(200, { version: await readVersion(db, m[1], m[2]) });
    }),
    route('GET', `/plans/${PLAN}/export\\.json`, async (account, request, now, m) => privateJson(200, await exportPlan(db, account, m[1], now, o), { 'content-disposition': `attachment; filename="industrial-plan-${m[1]}.json"` })),
    route('GET', `/plans/${PLAN}/export/(priorities|plan)\\.csv`, async (account, request, now, m) => csvResponse(await planCsv(db, account, m[1], now, { ...o, which: m[2], language: lang(request) }), `${m[2]}-${m[1]}.csv`)),
    route('GET', `/plans/${PLAN}/report\\.html`, async (account, request, now, m) => {
      const versionId = new URL(request.url).searchParams.get('version');
      if (versionId !== null && !new RegExp(`^${VERSION}$`).test(versionId)) throw new HttpError(404, 'version_not_found');
      const r = await planReport(db, account, m[1], now, { ...o, versionId, language: lang(request) });
      // A download, and inert even if a browser is made to open it on this origin.
      return new Response(r.html, { status: 200, headers: { 'content-type': 'text/html; charset=utf-8', 'content-disposition': `attachment; filename="industrial-report-${m[1]}-${r.suffix}.html"`, 'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'; img-src data:; font-src data:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'; sandbox", 'cache-control': 'private, no-store', vary: 'Authorization, Cookie', 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer' } });
    }),
    // The planning assistant: the same provider, consent rule, daily budget and catalogue scope as the Deployment Planner.
    route('GET', '/assistant', async (account, request, now) => privateJson(200, {
      available, reason: available ? null : 'not_configured', disclosure: DISCLOSURE, chips: INDUSTRIAL_CHIPS,
      usage: available ? await usageToday(db, account.accountId, now, settings) : null,
    })),
    route('POST', `/plans/${PLAN}/assistant`, async (account, request, now, m) => {
      await findPlan(db, m[1], account.accountId);
      if (!available) throw new AssistantError(503, 'assistant_unavailable', { reason: 'not_configured', retryable: false });
      const body = await readJson(request, ASSISTANT_BODY_BYTES);
      return privateJson(200, await askIndustrialAssistant({
        db, config, provider, settings, fetchPublic, catalogueAccess, log,
        siteOrigin: config.siteOrigin ?? 'https://whyhumanoid.com', appUrl: config.appUrl ?? 'https://whyhumanoid.com/app/',
      }, { account, planId: m[1], body, now }));
    }),
  ];
}
