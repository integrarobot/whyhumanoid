// Cloudflare Workers entry point. Serves the premium app (static assets in public/) and the API on the same
// origin. Secrets come from the Workers secret store (wrangler secret put --env <test|production>), never from
// wrangler.toml or Git. Test and production are separate environments with separate databases and keys.

import { hmacSha256Hex } from './crypto.js';
import { createApp } from './app.js';
import { parseCommunityEmails } from './community/access.js';
import { parseInternalAccessEmails } from './access/internal.js';
import { siteVisitsHandler } from './public/site-visits.js';
import { createStripeGateway } from './billing.js';
import { createResendMailer, disabledMailer } from './mailer.js';
import { createResendContactsProvider } from './newsletter/provider.js';
import { retryNewsletterSync } from './newsletter/service.js';
import { DATASETS } from './datasets.js';
import { fetchWorkbookValues } from './import/google-sheets.js';
import { runImport } from './import/run.js';
import { extraReadTabs, runScopedImport, validScopedDatasets } from './import/scoped.js';
import { deliverOutbox } from './orders/orders.js';
import { INVESTMENT_THESIS_ID } from './orders/services.js';
import { assistantConfigFromEnv } from './planner/assistant/budget.js';
import { runReportSchema } from './reports/schema.js';
import { automationConfig,runReportAutomation,REPORT_AUTOMATION_CRON } from './reports/automation.js';
import { createOpenAIProvider } from './planner/assistant/provider.js';

export function configFromEnv(env) {
  return {
    allowedOrigins: String(env.ALLOWED_ORIGINS ?? 'https://whyhumanoid.com')
      .split(',')
      .map((origin) => origin.trim())
      .filter(Boolean),
    premiumUrl: env.PREMIUM_URL ?? 'https://whyhumanoid.com/premium/',
    // The app address used in order emails and Checkout returns (the site's /app/).
    mcpOAuthResource: env.MCP_OAUTH_RESOURCE || undefined,
    appUrl: env.APP_URL ?? 'https://whyhumanoid.com/app/',
    // Published site files read by the MCP atlas tool (public JSON only).
    siteOrigin: env.SITE_ORIGIN ?? 'https://whyhumanoid.com',
    // Planning assistant (3 Dec 2026): non-secret settings, off unless PLANNER_ASSISTANT_ENABLED=true. The key is the
    // OPENAI_API_KEY secret, read only in handleFetch; without it the assistant is unavailable and nothing is called.
    plannerAssistant: assistantConfigFromEnv(env),
    reportAutomation: automationConfig(env),
    plannerVisionEnabled: env.PLANNER_VISION_ENABLED === 'true',
    plannerProcurementEnabled: env.PLANNER_PROCUREMENT_ENABLED === 'true',
    plannerPhysicsEnabled: env.PLANNER_PHYSICS_ENABLED === 'true',
    stripeMode: env.STRIPE_MODE === 'live' ? 'live' : 'test',
    checkoutEnabled: env.CHECKOUT_ENABLED === 'true',
    allowLiveCheckout: env.ALLOW_LIVE_CHECKOUT === 'true',
    stripePriceId: env.STRIPE_PRICE_ID || null,
    // Former EUR prices whose subscriptions keep their access (comma-separated price ids).
    stripeLegacyPriceIds: String(env.STRIPE_LEGACY_PRICE_IDS ?? '').split(',').map((s) => s.trim()).filter(Boolean),
    stripePortalConfiguration: env.STRIPE_PORTAL_CONFIGURATION || null,
    adminToken: env.ADMIN_TOKEN || null,
    // Operator passkeys (security CY-07): SHA-256 of the owner's enrollment code. Absent: the operator queue is closed.
    operatorEnrollCodeSha256: env.OPERATOR_ENROLL_CODE_SHA256 || null,
    // Custom reports (25 Nov 2026): one-off USD 1,000 prices per service, checked before every Checkout Session; never
    // replaced by the subscription price. Report checkout needs REPORTS_CHECKOUT_ENABLED=true, and live mode also
    // REPORTS_LIVE_OPEN in server/src/orders/services.js.
    reportsCheckoutEnabled: env.REPORTS_CHECKOUT_ENABLED === 'true',
    diversificationEsPrice: null, // Invoice and bank transfer only. Existing orders can still be reconciled.
    diversificationReady: env.DIVERSIFICATION_READY === 'true',
    investmentThesisCheckoutEnabled: env.INVESTMENT_THESIS_CHECKOUT_ENABLED === 'true',
    reportPriceIds: {
      [INVESTMENT_THESIS_ID]: env.REPORT_PRICE_ID_INVESTMENT_THESIS || null,
      'humanoid-adoption-assessment': env.REPORT_PRICE_ID_INTEGRATION || null,
      'component-manufacturing-study': env.REPORT_PRICE_ID_DIVERSIFICATION || null,
    },
    // Operators of the report queue (signed-in emails) and where order notifications go. Secrets or variables of the
    // Worker, never in Git.
    operatorEmails: String(env.OPERATOR_EMAILS ?? '').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean),
    operatorNotifyEmail: env.OPERATOR_NOTIFY_EMAIL || null,
    // Internal access (3 Dec 2026): exact addresses with full access and no subscription (server/src/access/internal.js).
    // A Worker secret per environment, never in Git; no wildcard or domain, and an empty secret grants nothing.
    internalAccessEmails: parseInternalAccessEmails(env.INTERNAL_ACCESS_EMAILS),
    communityAccessEmails: parseCommunityEmails(env.COMMUNITY_ACCESS_EMAILS),
    // GitHub environment whose import workflow may run imports here: 'test' or 'production'.
    // Import admission stays off until IMPORT_ADMISSION is exactly "on" (ops/publication/README.md).
    guardWorkbook: env.IMPORT_ADMISSION === 'on',
    workbookId: env.WORKBOOK_ID,
    importEnvironment: ['test', 'production'].includes(env.IMPORT_ENVIRONMENT) ? env.IMPORT_ENVIRONMENT : null,
    // Why Humanoid? Daily: service-wide daily cap of signup emails (default in server/src/newsletter/service.js). The
    // provider enforces the real sending quota; this cap only keeps margin for sign-in links.
    newsletterConfirmationDailyCap: /^\d{1,5}$/.test(String(env.NEWSLETTER_CONFIRMATION_DAILY_CAP ?? '')) ? Number(env.NEWSLETTER_CONFIRMATION_DAILY_CAP) : undefined,
    plannerIntakeEnabled: env.PLANNER_AGENT_INTAKE_ENABLED === 'true',
    loginTtlSeconds: 900,
    sessionTtlSeconds: 30 * 24 * 3600,
  };
}

export async function importFromWorkbook(env, now = Math.floor(Date.now() / 1000), accessToken, relationsConfig = null, scoped = null) {
  if (!env.WORKBOOK_ID || (!accessToken && (!env.GOOGLE_SA_EMAIL || !env.GOOGLE_SA_PRIVATE_KEY))) {
    return { ok: false, error: 'import_not_configured' };
  }
  if (scoped) {
    // Scoped import: reads only the tabs in scope and writes only what changed (server/src/import/scoped.js).
    if (!validScopedDatasets(scoped.datasets, scoped.componentIds ?? null, scoped.benchmarkIds ?? null, scoped.humanoidIds ?? null, scoped.datasetIds ?? null)) return { ok: false, error: 'invalid_scope' };
    const specs = scoped.datasets.map((id) => DATASETS.find((d) => d.id === id));
    if (specs.some((s) => !s)) return { ok: false, error: 'invalid_scope' };
    // The deployment-updates scope also reads the Deployments tab, only to hash the records its milestones reference.
    const tabs = [...new Set([...specs.map((d) => d.tab), ...extraReadTabs(scoped.datasets)])];
    const values = await fetchWorkbookValues({ sheetId: env.WORKBOOK_ID, tabs, clientEmail: env.GOOGLE_SA_EMAIL, privateKeyPem: env.GOOGLE_SA_PRIVATE_KEY, now, accessToken });
    // An admitted import must read exactly the approved snapshot: one tag per tab, in this order.
    if (scoped.generation !== undefined) {
      if (!Number.isSafeInteger(scoped.generation) || !(env.IMPORT_MAC_KEY?.length >= 32) ||
          tabs.some((tab) => !Array.isArray(values[tab]))) return { ok: false, error: 'missing_snapshot' };
      const tags = await Promise.all(tabs.map((tab) => hmacSha256Hex(env.IMPORT_MAC_KEY,
        JSON.stringify([env.IMPORT_ENVIRONMENT, scoped.generation, tab, values[tab]]))));
      if (JSON.stringify(tags) !== scoped.expectedValues) return { ok: false, error: 'workbook_snapshot_mismatch' };
    }
    return runScopedImport(env.DB, values, now, { generation: scoped.generation ?? null, datasets: scoped.datasets, relationsConfig, dryRun: scoped.dryRun, componentIds: scoped.componentIds ?? null, benchmarkIds: scoped.benchmarkIds ?? null, humanoidIds: scoped.humanoidIds ?? null, datasetIds: scoped.datasetIds ?? null });
  }
  // Optional tabs (30 Nov 2026) are read apart, each on its own: a workbook without one still imports, and the import
  // keeps what D1 holds for it (server/src/import/run.js).
  const required = [...new Set(DATASETS.filter((d) => !d.optional).map((d) => d.tab))];
  const optional = [...new Set(DATASETS.filter((d) => d.optional).map((d) => d.tab))];
  const values = await fetchWorkbookValues({
    sheetId: env.WORKBOOK_ID,
    tabs: required,
    optionalTabs: optional,
    clientEmail: env.GOOGLE_SA_EMAIL,
    privateKeyPem: env.GOOGLE_SA_PRIVATE_KEY,
    now,
    accessToken,
  });
  return runImport(env.DB, values, now, { relationsConfig });
}

const mailerFor = (env) => (env.RESEND_API_KEY
  ? createResendMailer({ apiKey: env.RESEND_API_KEY, from: env.EMAIL_FROM ?? 'Why Humanoid? <premium@whyhumanoid.com>' })
  : disabledMailer);

// Confirmed Why Humanoid? Daily subscribers go to the provider's list with their own key; without the key, the segment
// or the topic, nothing is called and confirmations are recorded as not_configured. Values only from the environment.
const newsletterProviderFor = (env) => createResendContactsProvider({
  apiKey: env.NEWSLETTER_RESEND_API_KEY,
  segmentId: env.NEWSLETTER_SEGMENT_ID,
  topicId: env.NEWSLETTER_TOPIC_ID,
});

// The request handler. `fetchPublic` (path, init) reads a published site file for the public atlases; by default it
// fetches SITE_ORIGIN. The TEST staging entry (server/scripts/staging-entry.js) passes a reader of its pinned commit
// instead, because there SITE_ORIGIN is the TEST Worker itself and a self-fetch would not reach the site.
export async function handleFetch(request, env, ctx, { fetchPublic } = {}) {
  const config = configFromEnv(env);
  const app = createApp({
    db: env.DB,
    config,
    gateway: createStripeGateway({
      secretKey: env.STRIPE_SECRET_KEY,
      webhookSecret: env.STRIPE_WEBHOOK_SECRET,
    }),
    mailer: mailerFor(env),
    newsletterProvider: newsletterProviderFor(env),
    assistantProvider: config.plannerAssistant.enabled ? createOpenAIProvider({ apiKey: env.OPENAI_API_KEY }) : null,
    importNow: (accessToken, relationsConfig, scoped) => importFromWorkbook(env, undefined, accessToken, relationsConfig, scoped),
    waitUntil: ctx?.waitUntil ? (p) => ctx.waitUntil(p) : null,
    fetchPublic: fetchPublic ?? ((path, init) => fetch(new URL(path, config.siteOrigin), init)),
    newsFetch: (url, init) => fetch(url, init),
    newsCache: typeof caches !== 'undefined' ? caches.default : null,
    readSiteVisits: siteVisitsHandler({
      account: env.WEB_ANALYTICS_ACCOUNT_ID,
      site: env.WEB_ANALYTICS_SITE_TAG,
      token: env.WEB_ANALYTICS_READ_TOKEN,
      cache: typeof caches !== 'undefined' ? caches.default : null,
    }),
  });
  return app(request);
}

// The dedicated Why Humanoid? Daily retry trigger (2 Dec 2026), listed in wrangler.toml for both environments. It runs
// ONLY the bounded newsletter retry (server/src/newsletter/service.js): never the reports outbox, never an import, and
// it never sends email. It is separate from the daily briefing's send time, which the provider schedules.
export const NEWSLETTER_RETRY_CRON = '*/15 * * * *';

// Scheduled work, dispatched on the trigger. The newsletter cron runs only the newsletter retry. Every other trigger
// keeps its earlier behaviour exactly: it retries due order emails from the outbox, and the workbook import runs only
// on the cron named in IMPORT_CRON (none is configured: imports run from GitHub Actions), so adding an outbox cron
// never starts an import. With import admission on, a scheduled import never runs: it cannot hold a reservation.
// The tasks are injectable for tests (server/test/scheduled.test.js).
export function runScheduled(event, env, ctx, tasks = {}) {
  const {
    outbox = (now) => deliverOutbox({ db: env.DB, mailer: mailerFor(env), now, limit: 50 }),
    importNow = () => importFromWorkbook(env),
    newsletterRetry = (now) => retryNewsletterSync({ db: env.DB, provider: newsletterProviderFor(env), now }),
    reports = async(now) => {if(env.REPORT_AUTOMATION_INSTALL_SCHEMA==='true')return runReportSchema(env.DB,{now});return runReportAutomation({db:env.DB,config:configFromEnv(env),provider:createOpenAIProvider({apiKey:env.OPENAI_API_KEY}),now,fetchPublic:(path,init)=>fetch(new URL(path,env.SITE_ORIGIN||'https://whyhumanoid.com'),init)});},
    now = Math.floor(Date.now() / 1000),
  } = tasks;
  if (event?.cron === REPORT_AUTOMATION_CRON) {
    ctx.waitUntil(Promise.resolve().then(()=>reports(now)).then(()=>env.REPORT_AUTOMATION_INSTALL_SCHEMA==='true'?null:outbox(now)).catch(e=>console.error('report automation failed',e?.name)));
    return;
  }
  if (event?.cron === NEWSLETTER_RETRY_CRON) {
    ctx.waitUntil(Promise.resolve().then(() => newsletterRetry(now)).catch((e) => console.error('newsletter sync retry failed', e?.name)));
    return;
  }
  ctx.waitUntil(Promise.resolve().then(() => outbox(now)).catch((e) => console.error('outbox retry failed', e?.message)));
  if (env.IMPORT_CRON && event?.cron === env.IMPORT_CRON) {
    if (env.IMPORT_ADMISSION === 'on') {
      console.error('scheduled workbook import blocked by admission policy');
      return;
    }
    ctx.waitUntil(
      Promise.resolve().then(() => importNow()).then((result) => {
        if (!result.ok) console.error('premium import failed', result.error);
      }),
    );
  }
}

export default {
  fetch: (request, env, ctx) => handleFetch(request, env, ctx),
  async scheduled(event, env, ctx) {
    runScheduled(event, env, ctx);
  },
};
