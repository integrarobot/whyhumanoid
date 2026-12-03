// Routes of the planning assistant (3 Dec 2026). Only the owner's browser session: an agent API key, an operator acting
// as operator, an anonymous caller or another account gets the same refusals as the other owner routes of the Planner,
// and every refusal happens before the case context is read or the provider is called. Responses are private, no-store.

import { HttpError, privateJson, readJson } from '../../http.js';
import { findCase } from '../service.js';
import { assistantSettings, usageToday } from './budget.js';
import { AssistantError, askAssistant, BASIS_LABELS, CHIPS, DISCLOSURE } from './service.js';

const CASE = '(case_[A-Za-z0-9_-]{6,64})';
export const ASSISTANT_BODY_BYTES = 64_000;

export function assistantRoutes({ db, config, provider, requireSession, fetchPublic, catalogueAccess, log }) {
  const settings = assistantSettings(config);
  const available = Boolean(settings.enabled && provider && typeof provider.respond === 'function');
  const unavailable = () => new AssistantError(503, 'assistant_unavailable', { reason: 'not_configured', retryable: false });
  return [
    ['GET', /^\/v1\/planner\/assistant$/, async (request, now) => {
      const account = await requireSession(request, now);
      return privateJson(200, {
        available, reason: available ? null : 'not_configured',
        disclosure: DISCLOSURE, chips: CHIPS, basis_labels: BASIS_LABELS,
        usage: available ? await usageToday(db, account.accountId, now, settings) : null,
      });
    }],
    ['POST', new RegExp(`^/v1/planner/cases/${CASE}/assistant$`), async (request, now, m) => {
      const account = await requireSession(request, now);
      const row = await findCase(db, m[1], account.accountId);
      if (!available) throw unavailable();
      const body = await readJson(request, ASSISTANT_BODY_BYTES);
      if (!body || typeof body !== 'object' || Array.isArray(body)) throw new HttpError(400, 'invalid_request');
      const out = await askAssistant({
        db, provider, settings, config, fetchPublic, log, catalogueAccess,
        siteOrigin: config.siteOrigin ?? 'https://whyhumanoid.com', appUrl: config.appUrl ?? 'https://whyhumanoid.com/app/',
      }, { account, row, body, now });
      return privateJson(200, out);
    }],
  ];
}
