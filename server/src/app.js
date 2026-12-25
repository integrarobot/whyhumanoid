import { COMMERCIAL_ATLAS, readCommercial } from './deployments/commercial-atlas.js';
import { PROGRAMS_API_PATH, readPublicProgrammes } from './deployments/programs-public.js';
import { ROBOT_SCOPE_API_PATH, readPublicRobotScope } from './deployments/robot-scope-public.js';
import { FILTER_KEYS as ROBOT_SCOPE_FILTERS, filterRobotScope } from './deployments/robot-scope.js';
import { DEPLOYMENT_DATA_PILOT, DEPLOYMENT_DATA_PILOT_ATLAS } from './deployments/data-pilot.js';
import { filterProgrammes } from './deployments/programs.js';
import { activateCommunity, communityState } from './community/access.js';
import { runCommunitySchema, validCommunitySchemaRequest } from './community/schema.js';
// HTTP API. Web-standard Request -> Response, so it runs on Cloudflare Workers, Deno and Node.

import { HttpError, corsHeaders, json, privateJson, readJson, readText, requireJson, requireSiteOrigin, withHeaders } from './http.js';
import { LOGIN_LIMITS, loginNetworkBudget, loginRecipientBudget } from './abuse.js';
import { createOperatorMfa } from './operator-mfa.js';
import {
  authenticate,
  createLoginToken,
  issueCredential,
  normaliseEmail,
  redeemLoginToken,
  revokeCredential,
  sessionCookie,
  clearSessionCookie,
  cookieToken,
} from './auth.js';
import { accessOf, accessOfAccountId, describeAccess, hasAccess } from './entitlements.js';
import { DATASETS, DATASETS_BY_ID, publicDatasetList, publicRowLimit, queryDatasetRows, queryPreview } from './datasets.js';
import { checkoutState, handleStripeWebhook, startCheckout, startPortal } from './billing.js';
import { PLAN } from './pricing.js';
import { canReadFull, isOpenDeploymentDataset, publicMatrix } from './access/matrix.js';
import { buildTaskPlan, validateInputs } from './agent/task-plan.js';
import { sha256Hex } from './crypto.js';
import { verifyImportToken } from './import/github-oidc.js';
import { readRelations } from './relations/store.js';
import { search } from './search/index.js';
import { submitContact } from './contact.js';
import { confirmNewsletter, subscribeNewsletter } from './newsletter/service.js';
import { disabledNewsletterProvider } from './newsletter/provider.js';
import { SUPPORT_EMAIL } from './support.js';
import { BEFORE_PAYMENT, beforePayment, INVESTMENT_THESIS_BEFORE_PAYMENT, INVESTMENT_THESIS_ID, INVESTMENT_THESIS_LIMITS, ORDER_SERVICES, REPORT_LIMITS, reportPrice } from './orders/services.js';
import { questionnaireFor, intakeQuestionnaireFor } from './orders/questionnaire.js';
import { DV_ES_PAGE, INTAKE_VERSION_DV_ES } from './orders/intake-es.js';
import { companyReport, startRequest, listRequests, getRequest, saveRequest, submitRequest, reviewRequest } from './orders/requests.js';
import {
  deliverOutbox, getOrder, listOrders, operatorOrder, operatorQueue, operatorUpdate, reconcileOrder, reportCheckoutState,
  saveDraft, startReportCheckout, submitQuestionnaire,
} from './orders/orders.js';
import { meterCredential } from './usage.js';
import { handleMcp } from './mcp.js';
import { openaiAppsChallenge } from './openai-apps-challenge.js';
import { MUSE_CHALLENGE_TOKEN, museChallenge } from './muse-challenge.js';
import { companyNews } from './news/yahoo.js';
import { publicVerificationStandard, verificationForEntity, verificationForRows } from './verification/snapshot.js';
import { evidenceContract, queryEvidence } from './evidence/service.js';
import { parseScopeRow, scopeView } from './deployments/scope.js';
import { queryUpdates } from './deployments/service.js';
import { paramsFromSearch } from './deployments/history.js';
import { runHistorySchema, validSchemaRequest } from './deployments/schema.js';
import { OTHER_ROBOTS_API_PATH, readPublicOtherRobots } from './other-robots/public.js';
import { COMPARE_API_PATH, CONFIGURATIONS_API_PATH, EVENTS_API_PATH, EvaluationInputError, answerEvaluations, compareEvaluations, queryEvents, readEvaluations, readEvidenceEvents } from './benchmarks/public.js';
import { OFFERS_API_PATH, readPublicOffers } from './offers/public.js';
import { SOFTWARE_API_PATH, readPublicSoftware } from './catalogue/software-public.js';
import { DATASETS_API_PATH, readPublicDatasets } from './data-atlas/public.js';
import { MANUFACTURING_API_PATH, readPublicManufacturing } from './manufacturing/public.js';
import { ACTUATION_API_PATH, actuationAnswer, actuationParams } from './actuation/public.js';
import { TACTILE_API_PATH, tactileAnswer, tactileParams } from './tactile/public.js';
import { BATTERY_API_PATH, batteryAnswer, batteryParams } from './battery/public.js';
import { FORCE_TORQUE_API_PATH, forceTorqueAnswer, forceTorqueParams } from './force-torque/public.js';
import { POWER_ELECTRONICS_API_PATH, powerElectronicsAnswer, powerElectronicsParams } from './power-electronics/public.js';
import { OfferInputError, compareOffers, findOffers, getOffer, offerChanges, offerIndex } from './offers/service.js';
import { oauthConnection, revokeConnectionStatements } from './planner/intake/credentials.js';
import { oauthRoutes, oauthAccount, oauthUrls } from './planner/intake/oauth.js';
import { intakeRoutes } from './planner/intake/routes.js';
import { runIntakeSchema,validIntakeSchemaRequest } from './planner/intake/schema.js';
import { plannerRoutes } from './planner/routes.js';
import { hasActivePlanner, grantedCaseIds } from './planner/service.js';
import { runPlannerSchema, validPlannerSchemaRequest } from './planner/schema.js';
import { visionRoutes } from './planner/vision/routes.js';
import { runVisionSchema, validVisionSchemaRequest } from './planner/vision/schema.js';
import { procurementRoutes } from './planner/procurement/routes.js';
import { runProcurementSchema, validProcurementSchemaRequest } from './planner/procurement/schema.js';
import { acceptanceRoutes } from './planner/acceptance/routes.js';
import { runAcceptanceSchema, validAcceptanceSchemaRequest } from './planner/acceptance/schema.js';
import { assistantRoutes } from './planner/assistant/routes.js';
import { industrialRoutes } from './planner/industrial/routes.js';
import { automationView,acceptScope } from './reports/automation.js';
import { runReportSchema,validReportSchemaRequest } from './reports/schema.js';
import { runAssistantSchema, validAssistantSchemaRequest } from './planner/assistant/schema.js';
import { watchlistRoutes } from './watchlists/routes.js';
import { runWatchlistSchema, validWatchlistSchemaRequest } from './watchlists/schema.js';
import { capabilitiesHttp } from './capabilities/public.js';

const MAX_API_KEYS = 5;

const clampInt = (raw, min, max, fallback) => {
  const n = Number.parseInt(raw ?? '', 10);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
};

export function createApp({ db, config, gateway, mailer, importNow, importAuth = verifyImportToken, clock = () => Math.floor(Date.now() / 1000), log = console, waitUntil = null, fetchPublic = null, newsFetch = null, newsCache = null, readSiteVisits = null, newsletterProvider = disabledNewsletterProvider, assistantProvider = null, plannerFileFetch = undefined, companyDocuments = undefined }) {
  // Every credential check goes through here: agent API keys are metered (fair use, server/src/usage.js).
  // Browser sessions may arrive as the HttpOnly cookie (security CY-06); a state-changing request authenticated by the
  // cookie must come from the site itself: the request's own origin, listed in ALLOWED_ORIGINS, and JSON when it has a
  // body. SameSite=Lax already keeps the cookie off cross-site posts; this is the second, server-side check (CSRF).
  const sameOrigin = (request) => {
    const origin = request.headers.get('origin');
    return Boolean(origin) && origin === new URL(request.url).origin && config.allowedOrigins.includes(origin);
  };
  async function authed(request, now, { cookie = true } = {}) {
    const account = await oauthAccount(request, db, config, await authenticate(request, db, now, { cookie }), now);
    if (account?.via === 'cookie' && !['GET', 'HEAD', 'OPTIONS'].includes(request.method)) {
      if (!sameOrigin(request)) throw new HttpError(403, 'origin_not_allowed');
      // A body means JSON. An empty POST (Content-Length: 0, e.g. logout) has none, even where the runtime hands an
      // empty stream; without a length, any stream counts as a body.
      const length = request.headers.get('content-length');
      if (length !== null ? Number(length) > 0 : request.body !== null) requireJson(request);
    }
    if (account?.kind === 'api_key') await meterCredential(db, account.oauthMeter || account.tokenHash, now);
    return account;
  }
  async function requireAuth(request, now) {
    const account = await authed(request, now);
    if (!account) throw new HttpError(401, 'authentication_required');
    return account;
  }
  async function requireSession(request, now) {
    const account = await requireAuth(request, now);
    if (account.kind !== 'session') throw new HttpError(403, 'session_required');
    return account;
  }
  // Operators (security CY-07): the browser session cookie of an address in OPERATOR_EMAILS (never Bearer, never
  // ADMIN_TOKEN), then a passkey assertion of that session (12 h; under 5 min for changes). A subscription alone never
  // opens the queue. operatorIdentity is the first part only, for the passkey routes themselves.
  const mfa = createOperatorMfa({ db, config });
  async function operatorIdentity(request, now) {
    const account = await authed(request, now);
    if (!account) throw new HttpError(401, 'operator_only');
    if (account.via !== 'cookie' || account.kind !== 'session' || !(config.operatorEmails ?? []).includes(account.email)) throw new HttpError(403, 'operator_only');
    return { accountId: account.accountId, email: account.email, sessionHash: account.tokenHash };
  }
  async function requireOperator(request, now, { fresh = false } = {}) {
    const operator = await operatorIdentity(request, now);
    await mfa.require(operator, now, { fresh });
    return { operator: operator.email, ...operator };
  }
  // The import control path (POST /v1/admin/import and the schema operation): this workflow's GitHub OIDC token when the
  // Worker names its import environment, else the admin token. Anything else is refused before the body is read.
  async function requireImportAuth(request, now) {
    const bearer = /^Bearer\s+(\S+)$/i.exec(request.headers.get('authorization') ?? '')?.[1];
    const given = request.headers.get('x-admin-token') ?? '';
    if (bearer && config.importEnvironment) {
      const verdict = await importAuth(bearer, { environment: config.importEnvironment, now });
      if (!verdict.ok) {
        log.warn?.('import token rejected', verdict.reason);
        throw new HttpError(401, 'import_token_rejected');
      }
      return verdict.claims;
    } else if (!config.adminToken || !given || (await sha256Hex(given)) !== (await sha256Hex(config.adminToken))) {
      throw new HttpError(401, 'admin_token_required');
    }
  }
  // Sends due emails now (in the background on Workers); failures stay in the outbox for the scheduled retry.
  async function flushOutbox() {
    const job = deliverOutbox({ db, mailer, now: clock() }).catch((e) => log.error?.('outbox delivery failed', e?.message));
    if (waitUntil) waitUntil(job);
    else await job;
  }
  const checkoutStatus = () => checkoutState({ config, gateway, db, mailer, datasetCount: DATASETS.filter((d) => !d.optional).length });
  const customerOf = async (accountId) =>
    (await db.prepare('SELECT stripe_customer_id FROM accounts WHERE id = ?').bind(accountId).first())?.stripe_customer_id ?? null;

  // The one access decision (server/src/entitlements.js, accessOf): internal access for an exact address of
  // INTERNAL_ACCESS_EMAILS, else an active subscription. Every premium path below asks it, for browser sessions, agent
  // API keys and MCP alike.
  const accessFor = (account, now) => accessOf(db, config, account, now);

  // Checked on every premium request, for browser sessions and agent API keys alike.
  async function requireAccess(request, now) {
    const account = await requireAuth(request, now);
    if (!(await accessFor(account, now)).active) throw new HttpError(403, 'subscription_required');
    return account;
  }

  // Watchlist content scope (WH-WATCHLISTS-20261207). Watchlists cover Deployments case-history milestones, open to
  // everyone in full since 22 Dec 2026 (OPEN_DEPLOYMENT_DATASETS): 'full' for every account. An OAuth token without
  // catalogue:read keeps the public scope, as before; list ownership and per-key grants are unchanged.
  async function contentScope(account) {
    if (account?.oauthScopes && !account.oauthScopes.includes('catalogue:read')) return 'public';
    return 'full';
  }

  // Search scope from the server-side entitlement check, decided before anything is searched: 'full' only for an
  // active subscription (browser session or agent API key), the public preview for everyone else.
  async function searchScope(request, now) {
    return (await isEntitled(request, now)) ? 'full' : 'preview';
  }

  // Entitlement of an optional credential: false for visitors and for a missing, expired or revoked credential. A
  // browser session arrives either as the HttpOnly cookie (same origin) or as Bearer; both count (security CY-06).
  async function isEntitled(request, now) {
    if (!request.headers.get('authorization') && !cookieToken(request)) return false;
    const account = await authed(request, now).catch((e) => { if (e instanceof HttpError && e.status === 429) throw e; return null; });
    return Boolean(account && (await accessFor(account, now)).active);
  }

  // Query parameters for the offer routes: each at most once.
  const singleParams = (url) => {
    const out = {};
    for (const [k, v] of url.searchParams) {
      if (Object.hasOwn(out, k)) throw new OfferInputError('repeated_parameter', k);
      out[k] = v;
    }
    return out;
  };
  async function offerRoute(request, now, run) {
    if (request.headers.has('authorization')) await requireAuth(request, now);
    const ix = offerIndex(await readPublicOffers(fetchPublic));
    try {
      return json(200, run(ix), { 'cache-control': 'public, max-age=60', vary: 'Authorization, Cookie' });
    } catch (e) {
      if (e instanceof OfferInputError) return json(e.code === 'not_found' ? 404 : 400, { error: e.code, detail: e.detail ?? null });
      throw e;
    }
  }

  async function evaluationRoute(request, now, run) {
    if (request.headers.has('authorization')) await requireAuth(request, now);
    try {
      return json(200, await run(), { 'cache-control': 'public, max-age=0, must-revalidate', vary: 'Authorization, Cookie' });
    } catch (e) {
      if (e instanceof EvaluationInputError || e instanceof OfferInputError) return json(e.code === 'not_found' ? 404 : 400, { error: e.code, detail: e.detail ?? null });
      throw e;
    }
  }

  const routes = [
    ['GET', /^\/v1\/atlases$/, async (request, now) => {
      if (request.headers.has('authorization')) await requireAuth(request, now);
      return json(200, { atlases: [{ id: 'other-robots', title: 'Other Robots atlas', access: 'public', path: OTHER_ROBOTS_API_PATH, collections: ['families', 'models', 'cases', 'providers', 'links', 'scenarios'] }, { id: 'commercial-offers', title: 'Commercial offers atlas', access: 'public', path: OFFERS_API_PATH, collections: ['offers', 'charges', 'responsibilities', 'evidence'] }, { id: 'manufacturing', title: 'Manufacturing capacity, reported output and targets', access: 'public', path: MANUFACTURING_API_PATH, collections: ['claims'] }, { id: 'actuation-supply-chain', title: 'Actuation supply chain: permanent-magnet motor and geared transmission branches', access: 'public', path: ACTUATION_API_PATH, collections: ['branches', 'nodes', 'relations', 'metrics'], parameters: ['node', 'component'] }, { id: 'tactile-sensing-supply-chain', title: 'Tactile sensing supply chain: DIGIT optical and AnySkin magnetic reference designs', access: 'public', path: TACTILE_API_PATH, collections: ['branches', 'nodes', 'relations'], parameters: ['node', 'component'] }, { id: 'battery-supply-chain', title: 'Battery supply chain: an illustrative cell-to-pack architecture and the TI TIDA-010208 BMS reference design', access: 'public', path: BATTERY_API_PATH, collections: ['branches', 'nodes', 'relations'], parameters: ['node', 'component'] }, { id: 'force-torque-sensing-supply-chain', title: 'Force/torque sensing supply chain: the ATI silicon-strain-gauge family architecture and the DAQ F/T system of manual 9620-05-DAQ-25, Figure 2.1', access: 'public', path: FORCE_TORQUE_API_PATH, collections: ['branches', 'nodes', 'relations'], parameters: ['node', 'component'] }, { id: 'power-electronics-motor-control-supply-chain', title: 'Power electronics and motor control supply chain: the ST EVSPIN32G4 three-phase motor-drive evaluation board as UM2850 Rev 1 documents it', access: 'public', path: POWER_ELECTRONICS_API_PATH, collections: ['branches', 'nodes', 'relations'], parameters: ['node', 'component'] }, { id: 'datasets', title: 'Robot learning resources and source-reviewed data suppliers', access: 'public', path: DATASETS_API_PATH, collections: ['resources', 'quantities', 'data_supply.providers'] }, { id: 'software', title: 'Reviewed robot software and model profiles', access: 'public', path: SOFTWARE_API_PATH, collections: ['profiles'] }, { id: 'deployment-programs', title: 'Reviewed deployment programmes and progress markers', access: 'public', path: PROGRAMS_API_PATH, collections: ['programs'] }, { id: 'deployment-robot-types', title: 'Deployments and Other Robots cases by robot type (humanoid, other, both or not established)', access: 'public', path: ROBOT_SCOPE_API_PATH, collections: ['sources', 'entries'], parameters: [...ROBOT_SCOPE_FILTERS] }, { id: 'evaluated-configurations', title: 'Benchmark protocols, evaluated configurations and source contrasts', access: 'public', path: CONFIGURATIONS_API_PATH, collections: ['protocols', 'configurations', 'comparisons', 'results'], parameters: ['benchmark', 'protocol', 'configuration', 'result'], compare: COMPARE_API_PATH }, { id: 'benchmark-evidence-events', title: 'Published changes to benchmark evidence', access: 'public', path: EVENTS_API_PATH, collections: ['milestones'], parameters: ['benchmark'] }, DEPLOYMENT_DATA_PILOT_ATLAS, COMMERCIAL_ATLAS] }, { 'cache-control': 'public, max-age=60', vary: 'Authorization, Cookie' });
    }],
    // Evaluated configurations (WH-EVAL3, 7 Dec 2026): the validated public snapshot, one optional filter; comparisons
    // explain whether two results may be compared and never rank or attribute a cause the source does not isolate.
    ['GET', new RegExp(`^${CONFIGURATIONS_API_PATH.replace(/\//g, '\\/')}$`), async (request, now, _match, url) => evaluationRoute(request, now, async () => answerEvaluations(fetchPublic, singleParams(url)))],
    ['GET', new RegExp(`^${COMPARE_API_PATH.replace(/\//g, '\\/')}$`), async (request, now, _match, url) => evaluationRoute(request, now, async () => {
      const p = singleParams(url);
      if (Object.keys(p).some((k) => !['a', 'b'].includes(k))) throw new EvaluationInputError('unsupported_parameter', 'use a and b (result ids)');
      return compareEvaluations(await readEvaluations(fetchPublic), p.a, p.b);
    })],
    ['GET', new RegExp(`^${EVENTS_API_PATH.replace(/\//g, '\\/')}$`), async (request, now, _match, url) => evaluationRoute(request, now, async () => {
      const p = singleParams(url);
      if (Object.keys(p).some((k) => k !== 'benchmark')) throw new EvaluationInputError('unsupported_parameter', 'use benchmark');
      return queryEvents(await readEvidenceEvents(fetchPublic), p);
    })],
    ['GET', /^\/v1\/atlases\/other-robots$/, async (request, now, _match, url) => {
      if (request.headers.has('authorization')) await requireAuth(request, now);
      if ([...url.searchParams].length) throw new HttpError(400, 'unsupported_atlas_parameters');
      return json(200, await readPublicOtherRobots(fetchPublic), { 'cache-control': 'public, max-age=0, must-revalidate', vary: 'Authorization, Cookie' });
    }],
    ['GET', /^\/v1\/atlases\/datasets$/, async (request, now, _match, url) => {
      if (request.headers.has('authorization')) await requireAuth(request, now);
      if ([...url.searchParams].length) throw new HttpError(400, 'unsupported_atlas_parameters');
      return json(200, await readPublicDatasets(fetchPublic), { 'cache-control': 'public, max-age=0, must-revalidate', vary: 'Authorization, Cookie' });
    }],
    ['GET', /^\/v1\/atlases\/software$/, async (request, now, _match, url) => {
      if (request.headers.has('authorization')) await requireAuth(request, now);
      const params = [...url.searchParams];
      const profile = url.searchParams.get('profile') ?? undefined;
      if (params.length > 1 || params.some(([key]) => key !== 'profile') || (profile !== undefined && (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(profile) || profile.length > 80))) throw new HttpError(400, 'unsupported_atlas_parameters');
      return json(200, await readPublicSoftware(fetchPublic, { profile }), { 'cache-control': 'public, max-age=0, must-revalidate', vary: 'Authorization, Cookie' });
    }],
    ['GET', /^\/v1\/atlases\/commercial-evidence$/, async (request, now, _match, url) => {
      if (request.headers.has('authorization')) await requireAuth(request, now);
      const params = [...url.searchParams];
      if (params.length > 1 || params.some(([key]) => key !== 'profile')) throw new HttpError(400, 'unsupported_atlas_parameters');
      const snapshot = readCommercial(url.searchParams.get('profile') ?? undefined);
      if (!snapshot) throw new HttpError(400, 'unsupported_atlas_parameters');
      return json(200, snapshot, { 'cache-control': 'public, max-age=0, must-revalidate', vary: 'Authorization, Cookie' });
    }],
    ['GET', /^\/v1\/atlases\/deployment-programs$/, async (request, now, _match, url) => {
      if (request.headers.has('authorization')) await requireAuth(request, now);
      const pairs = [...url.searchParams];
      if (pairs.some(([key]) => !['program','family','phase'].includes(key)) || new Set(pairs.map(([k])=>k)).size !== pairs.length) throw new HttpError(400, 'unsupported_atlas_parameters');
      const snapshot = await readPublicProgrammes(fetchPublic);
      let result;
      try { result = filterProgrammes(snapshot, Object.fromEntries(pairs)); } catch { throw new HttpError(400, 'unsupported_atlas_parameters'); }
      return json(200, result, { 'cache-control': 'public, max-age=0, must-revalidate', vary: 'Authorization, Cookie' });
    }],
    ['GET', /^\/v1\/atlases\/deployment-robot-types$/, async (request, now, _match, url) => {
      if (request.headers.has('authorization')) await requireAuth(request, now);
      const pairs = [...url.searchParams];
      if (pairs.some(([key]) => !ROBOT_SCOPE_FILTERS.includes(key)) || new Set(pairs.map(([k]) => k)).size !== pairs.length) throw new HttpError(400, 'unsupported_atlas_parameters');
      const snapshot = await readPublicRobotScope(fetchPublic);
      if (!pairs.length) return json(200, snapshot, { 'cache-control': 'public, max-age=0, must-revalidate', vary: 'Authorization, Cookie' });
      let result;
      try { result = filterRobotScope(snapshot, Object.fromEntries(pairs)); } catch { throw new HttpError(400, 'unsupported_atlas_parameters'); }
      return json(200, result, { 'cache-control': 'public, max-age=0, must-revalidate', vary: 'Authorization, Cookie' });
    }],
    ['GET', /^\/v1\/atlases\/deployment-data-pilot$/, async (request, now, _match, url) => {
      if (request.headers.has('authorization')) await requireAuth(request, now);
      if ([...url.searchParams].length) throw new HttpError(400, 'unsupported_atlas_parameters');
      return json(200, DEPLOYMENT_DATA_PILOT, { 'cache-control': 'public, max-age=60', vary: 'Authorization, Cookie' });
    }],
    ['GET', /^\/v1\/atlases\/manufacturing$/, async (request, now, _match, url) => {
      if (request.headers.has('authorization')) await requireAuth(request, now);
      if ([...url.searchParams].length) throw new HttpError(400, 'unsupported_atlas_parameters');
      return json(200, await readPublicManufacturing(fetchPublic), { 'cache-control': 'public, max-age=0, must-revalidate', vary: 'Authorization, Cookie' });
    }],
    // Actuation supply chain (8 Dec 2026): the validated public snapshot, whole or filtered by one node or component.
    ['GET', /^\/v1\/atlases\/actuation-supply-chain$/, async (request, now, _match, url) => {
      if (request.headers.has('authorization')) await requireAuth(request, now);
      const params = actuationParams([...url.searchParams]);
      return json(200, await actuationAnswer(fetchPublic, params), { 'cache-control': 'public, max-age=0, must-revalidate', vary: 'Authorization, Cookie' });
    }],
    // Tactile sensing supply chain (8 Dec 2026): two frozen reference designs, whole or filtered by one node or component.
    ['GET', /^\/v1\/atlases\/tactile-sensing-supply-chain$/, async (request, now, _match, url) => {
      if (request.headers.has('authorization')) await requireAuth(request, now);
      const params = tactileParams([...url.searchParams]);
      return json(200, await tactileAnswer(fetchPublic, params), { 'cache-control': 'public, max-age=0, must-revalidate', vary: 'Authorization, Cookie' });
    }],
    // Battery supply chain (9 Dec 2026): an illustrative cell-to-pack architecture and one documented BMS reference design,
    // whole or filtered by one node or component.
    ['GET', /^\/v1\/atlases\/battery-supply-chain$/, async (request, now, _match, url) => {
      if (request.headers.has('authorization')) await requireAuth(request, now);
      const params = batteryParams([...url.searchParams]);
      return json(200, await batteryAnswer(fetchPublic, params), { 'cache-control': 'public, max-age=0, must-revalidate', vary: 'Authorization, Cookie' });
    }],
    // Force/torque sensing supply chain (9 Dec 2026): ATI's silicon-strain-gauge family architecture and the DAQ F/T system
    // as one manual figure illustrates it, whole or filtered by one node or component.
    ['GET', /^\/v1\/atlases\/force-torque-sensing-supply-chain$/, async (request, now, _match, url) => {
      if (request.headers.has('authorization')) await requireAuth(request, now);
      const params = forceTorqueParams([...url.searchParams]);
      return json(200, await forceTorqueAnswer(fetchPublic, params), { 'cache-control': 'public, max-age=0, must-revalidate', vary: 'Authorization, Cookie' });
    }],
    // Power electronics and motor control supply chain (9 Dec 2026): one documented motor-drive evaluation board, its
    // fitted, unfitted, embedded, firmware-dependent and external items, whole or filtered by one node or component.
    ['GET', /^\/v1\/atlases\/power-electronics-motor-control-supply-chain$/, async (request, now, _match, url) => {
      if (request.headers.has('authorization')) await requireAuth(request, now);
      const params = powerElectronicsParams([...url.searchParams]);
      return json(200, await powerElectronicsAnswer(fetchPublic, params), { 'cache-control': 'public, max-age=0, must-revalidate', vary: 'Authorization, Cookie' });
    }],
    // Commercial offers (2 Dec 2026): the validated public snapshot through one deterministic service, the same for
    // HTTP, MCP and the CLI (server/src/offers/). Public for everyone; strict parameters; no ranking.
    ['GET', /^\/v1\/atlases\/commercial-offers$/, async (request, now, _match, url) => {
      if (request.headers.has('authorization')) await requireAuth(request, now);
      if ([...url.searchParams].length) throw new HttpError(400, 'unsupported_atlas_parameters');
      return json(200, await readPublicOffers(fetchPublic), { 'cache-control': 'public, max-age=0, must-revalidate', vary: 'Authorization, Cookie' });
    }],
    ['GET', /^\/v1\/offers$/, async (request, now, _match, url) => offerRoute(request, now, (ix) => findOffers(ix, singleParams(url)))],
    ['GET', /^\/v1\/offers\/compare$/, async (request, now, _match, url) => offerRoute(request, now, (ix) => {
      const p = singleParams(url);
      return compareOffers(ix, { ...p, offers: p.offers === undefined ? undefined : String(p.offers).split(',').filter(Boolean) });
    })],
    ['GET', /^\/v1\/offers\/changes$/, async (request, now, _match, url) => offerRoute(request, now, (ix) => offerChanges(ix, singleParams(url)))],
    ['GET', /^\/v1\/offers\/((?:off|ofv)_[a-z0-9_-]{1,160})$/, async (request, now, match, url) => offerRoute(request, now, (ix) => {
      if ([...url.searchParams].length) throw new OfferInputError('unsupported_parameter', 'this route takes no parameters');
      return getOffer(ix, match[1]);
    })],
    // Robot tasks and agent capabilities (17 Dec 2026): five read-only operations over one reviewed relation file and the
    // published records it references, the same as the MCP tool robot_capabilities (server/src/capabilities/).
    ['GET', /^\/v1\/capabilities$/, async (request, now, _match, url) => {
      if (request.headers.has('authorization')) await requireAuth(request, now);
      const { status, body } = await capabilitiesHttp(fetchPublic, url.searchParams);
      return json(status, body, { 'cache-control': 'public, max-age=0, must-revalidate', vary: 'Authorization, Cookie' });
    }],
    ['GET', /^\/v1\/evidence\/contract$/, async (request, now) => {
      if (request.headers.has('authorization') && !await authed(request,now)) throw new HttpError(401,'authentication_required');
      return privateJson(200, await evidenceContract(db));
    }],
    ['POST', /^\/v1\/evidence\/query$/, async (request, now) => {
      if (request.headers.has('authorization') && !await authed(request,now)) throw new HttpError(401,'authentication_required');
      return privateJson(200, await queryEvidence(db, await readJson(request)));
    }],
    ['POST', /^\/v1\/contact$/, (request, now) => submitContact(request, { db, config, mailer, now })],
    // Why Humanoid? Daily (2 Dec 2026): double opt-in signup and its confirmation (server/src/newsletter/).
    ['POST', /^\/v1\/newsletter\/subscribe$/, (request, now) => subscribeNewsletter(request, { db, config, mailer, now })],
    ['POST', /^\/v1\/newsletter\/confirm$/, (request, now) => confirmNewsletter(request, { db, config, mailer, provider: newsletterProvider, now, waitUntil, log })],
    ['GET', /^\/health$/, async () => json(200, { ok: true })],
    // Which code and data are compiled into this Worker (server/scripts/release-id.mjs); null in a bundle built without it.
    // eslint-disable-next-line no-undef
    ['GET', /^\/v1\/release$/, async () => json(200, typeof WH_RELEASE === 'string' ? JSON.parse(WH_RELEASE) : { release: null, build: null }, { 'cache-control': 'no-store' })],
    ['GET', /^\/v1\/reports\/automation$/, async () => {
      const schema=await db.prepare("SELECT COUNT(*) AS n FROM sqlite_master WHERE type='table' AND name IN ('report_automation_jobs','report_automation_evidence')").first();
      return json(200,{enabled:config.reportAutomation?.enabled===true,ready:config.reportAutomation?.enabled===true&&schema.n===2,schema_ready:schema.n===2,service:'humanoid-adoption-assessment',version:'autonomous-diagnostic-1'});
    }],
    ['GET', /^\/v1\/site-visits$/, async (request, now) => readSiteVisits
      ? readSiteVisits(request, now)
      : json(503, { error: 'visit_data_unavailable' })],


    // OpenAI Apps domain verification: the public challenge token as plain text (server/src/openai-apps-challenge.js).
    ['GET', /^\/\.well-known\/openai-apps-challenge$/, async (request) => openaiAppsChallenge(request)],
    ['HEAD', /^\/\.well-known\/openai-apps-challenge$/, async (request) => openaiAppsChallenge(request)],

    // Muse connector domain verification: the public challenge as plain text, at its exact token path only
    // (server/src/muse-challenge.js).
    ['GET', new RegExp(`^/\\.well-known/muse-challenge/${MUSE_CHALLENGE_TOKEN}$`), async (request) => museChallenge(request)],
    ['HEAD', new RegExp(`^/\\.well-known/muse-challenge/${MUSE_CHALLENGE_TOKEN}$`), async (request) => museChallenge(request)],

    // The central access matrix (server/src/access/matrix.js): rules only, no data.
    ['GET', /^\/v1\/access$/, async () => json(200, publicMatrix(), { 'cache-control': 'public, max-age=300' })],

    // Attribute-scoped public evidence. Never reads the paid deployment/component tables.
    ['GET', /^\/v1\/verification$/, async (_request, now, _match, url) => {
      const entity = url.searchParams.get('entity');
      if (!entity) return json(200, publicVerificationStandard(), { 'cache-control': 'public, max-age=300' });
      if (!/^[a-z0-9][a-z0-9-]{0,179}$/.test(entity)) throw new HttpError(400, 'invalid_entity');
      const day = new Date(now * 1000).toISOString().slice(0, 10);
      const validAt = url.searchParams.get('valid_at') ?? day;
      const knownAt = url.searchParams.get('known_at') ?? day;
      const validDate = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s) && Number.isFinite(Date.parse(s)) && new Date(s).toISOString().slice(0, 10) === s;
      if (!validDate(validAt) || !validDate(knownAt) || knownAt > day) throw new HttpError(400, 'invalid_verification_date');
      const view = verificationForEntity(entity, validAt, knownAt);
      if (!view) throw new HttpError(404, 'unknown_verification_entity');
      return json(200, view, { 'cache-control': 'public, max-age=300' });
    }],

    // Global search over the 13 categories with common tags (Javier, 17 Nov 2026). Visitors and accounts without a
    // subscription search the public values only (free tabs in full, Deployments and Components at their public
    // fields): results, snippets, tags and counts all come from that set.
    [
      'GET',
      /^\/v1\/search$/,
      async (request, now, _match, url) => {
        const scope = await searchScope(request, now);
        const p = url.searchParams;
        const result = await search(db, { companyDocuments, fetchPublic, scope, q: (p.get('q') ?? '').slice(0, 200), tags: p.get('tags') ?? '', category: p.get('category') ?? '', page: p.get('page') ?? '1' });
        const headers = scope === 'full'
          ? { 'cache-control': 'private, no-store', vary: 'Authorization, Cookie' }
          : result.incomplete ? { 'cache-control': 'no-store', vary: 'Authorization, Cookie' }
          : { 'cache-control': 'public, max-age=60', vary: 'Authorization, Cookie' };
        return json(200, result, headers);
      },
    ],

    // Recent headlines of one listed company of Investment (26 Nov 2026): Yahoo Finance's public RSS headline feed for
    // an allowlisted company key only, cached 30 minutes (server/src/news/yahoo.js). Public, no account, no D1.
    [
      'GET',
      /^\/v1\/news$/,
      async (request, now, match, url) => {
        const key = (url.searchParams.get('security') ?? '').slice(0, 40);
        if (!/^[A-Z]+:[A-Z0-9.-]+$/.test(key)) throw new HttpError(400, 'invalid_security');
        if (!newsFetch) throw new HttpError(503, 'news_unavailable');
        const result = await companyNews(key, { fetchImpl: newsFetch, cache: newsCache, now: now * 1000 });
        if (result.status === 404) throw new HttpError(404, 'unknown_security');
        return json(200, result.body, { 'cache-control': 'public, max-age=300' });
      },
    ],
    ['GET', /^\/v1\/datasets$/, async () => json(200, { datasets: publicDatasetList() })],

    // Public rows: every row of a free tab with all its values; every row of Deployments and Components at the public
    // fields of server/src/access/fields.js; none of a counted-only tab. Workbook order, no search.
    [
      'GET',
      /^\/v1\/datasets\/([a-z0-9-]+)\/preview$/,
      async (_request, now, match, url) => {
        const spec = DATASETS_BY_ID.get(match[1]);
        if (!spec) throw new HttpError(404, 'unknown_dataset');
        // Deployment Updates (1 Dec 2026): the public projection through the shared history model, with its filters
        // (deployment_id, change_type, basis with from and to, include_uncertain, company, robot, sector, country, q,
        // limit, offset). The same model and parameters as MCP get_rows.
        if (spec.id === 'deployment-updates') {
          const result = await queryUpdates(db, { scope: 'public', params: paramsFromSearch(url.searchParams) });
          if (!result.ok) return json(400, { error: result.error, detail: result.detail });
          return json(200, { dataset: { id: spec.id, title: spec.title, description: spec.description }, preview_rows: 'all', public_fields: spec.publicFields ?? null, scope: 'public', ...result, ok: undefined, total_rows: result.total, entries: result.total }, { 'cache-control': 'public, max-age=300' });
        }
        const preview = await queryPreview(db, spec);
        return json(
          200,
          { dataset: { id: spec.id, title: spec.title, description: spec.description }, preview_rows: publicRowLimit(spec) === 0 ? 'none' : 'all', public_fields: spec.publicFields ?? null, ...preview, ...(spec.id === 'humanoids' ? { verification: verificationForRows(preview.rows, new Date(now * 1000).toISOString().slice(0, 10)) } : {}) },
          { 'cache-control': 'public, max-age=300' },
        );
      },
    ],

    // Relations between Deployments records, catalogue robots and companies. The public graph is built only from the
    // public values of Deployments and Entities (server/src/access/fields.js) and the free catalogue.
    [
      'GET',
      /^\/v1\/relations\/preview$/,
      async () => {
        const data = await readRelations(db, 'preview');
        if (!data) throw new HttpError(503, 'relations_not_ready');
        return new Response(data, { status: 200, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'public, max-age=300', 'x-content-type-options': 'nosniff' } });
      },
    ],
    [
      'GET',
      /^\/v1\/relations$/,
      async () => {
        // Since 22 Dec 2026 the full graph is built from open Deployments values only, so it is public
        // (OPEN_DEPLOYMENT_DATASETS). /v1/relations/preview keeps its static shape for compatibility.
        const data = await readRelations(db, 'full');
        if (!data) throw new HttpError(503, 'relations_not_ready');
        return new Response(data, { status: 200, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'public, max-age=300', vary: 'Authorization, Cookie', 'x-content-type-options': 'nosniff' } });
      },
    ],

    [
      'GET',
      /^\/v1\/billing\/plan$/,
      async () =>
        json(200, {
          plan: {
            id: PLAN.id,
            name: PLAN.name,
            description: PLAN.description,
            price: PLAN.display,
            currency: PLAN.currency.toUpperCase(),
            unit_amount: PLAN.unitAmount,
            interval: PLAN.interval,
          },
          checkout_available: (await checkoutStatus()) === 'ready',
        }),
    ],

    [
      'GET',
      /^\/v1\/datasets\/([a-z0-9-]+)$/,
      async (request, now, match, url) => {
        const spec = DATASETS_BY_ID.get(match[1]);
        if (!spec) throw new HttpError(404, 'unknown_dataset');
        // Access matrix: a free category is read by anyone with its public values; a subscription category only
        // after the entitlement check (401 without a credential, 403 without an active subscription).
        // Since 22 Dec 2026 the Deployments tabs are open: every reader gets their complete stored customer values,
        // without a credential (OPEN_DEPLOYMENT_DATASETS); a presented credential is still checked as before.
        const open = isOpenDeploymentDataset(spec.id);
        // Anonymous access is free. An explicitly supplied revoked API key must still fail closed.
        const entitled = open && request.headers.has('authorization')
          ? (await accessFor(await requireAuth(request, now), now)).active
          : canReadFull(spec.id, { entitled: false }) ? await isEntitled(request, now) : (await requireAccess(request, now), true);
        const full = entitled || open;
        const access = open ? 'free' : spec.access;
        // Deployment Updates (1 Dec 2026): every field through the shared history model, with the same filters as the
        // public route and MCP get_rows; a call naming one deployment_id adds its case history. Withheld milestones and
        // the private revision tables are never read (deployments/service.js).
        if (spec.id === 'deployment-updates') {
          const result = await queryUpdates(db, { scope: 'full', params: paramsFromSearch(url.searchParams) });
          const reply = entitled ? privateJson : (status, body) => json(status, body, { 'cache-control': 'public, max-age=60', vary: 'Authorization, Cookie' });
          if (!result.ok) return reply(400, { error: result.error, detail: result.detail });
          return reply(200, { dataset: { id: spec.id, title: spec.title, description: spec.description }, access, scope: 'full', ...result, ok: undefined });
        }
        const limit = clampInt(url.searchParams.get('limit'), 1, 500, 100);
        const offset = clampInt(url.searchParams.get('offset'), 0, 1_000_000, 0);
        const q = (url.searchParams.get('q') ?? '').trim().slice(0, 100) || null;
        const page = await queryDatasetRows(db, spec.id, { limit, offset, q, publicValues: !full });
        const body = { dataset: { id: spec.id, title: spec.title, description: spec.description }, access, ...page, limit, offset, ...(spec.id === 'humanoids' ? { verification: verificationForRows(page.rows, new Date(now * 1000).toISOString().slice(0, 10)) } : {}) };
        return entitled ? privateJson(200, body) : json(200, body, { 'cache-control': 'public, max-age=60', vary: 'Authorization, Cookie' });
      },
    ],

    [
      'GET',
      /^\/v1\/me$/,
      async (request, now) => {
        const account = await requireAuth(request, now);
        return privateJson(200, {
          email: account.email,
          credential: account.kind,
          access: describeAccess(await accessFor(account, now), now),
          checkout_enabled: Boolean(config.checkoutEnabled),
          checkout_available: (await checkoutStatus()) === 'ready',
          billing_portal: Boolean(await customerOf(account.accountId)),
        });
      },
    ],

    [
      'POST',
      /^\/v1\/auth\/magic-link$/,
      async (request, now) => {
        // Sign-in is a first-party browser flow: the site's Origin and a JSON body (no cross-site form or text/plain
        // post), then the anti-abuse budgets, all before any token is created or email sent (security CY-03).
        requireSiteOrigin(request, config.allowedOrigins);
        requireJson(request);
        const body = await readJson(request, 2_048);
        const ip = request.headers.get('cf-connecting-ip') ?? '';
        const limits = { ...LOGIN_LIMITS, ...(config.loginLimits ?? {}) };
        await loginNetworkBudget(db, ip, now, limits);
        const email = normaliseEmail(body.email);
        const loginUrl = body.return_to === INVESTMENT_THESIS_ID
          ? `${config.appUrl}?service=${INVESTMENT_THESIS_ID}`
          : body.return_to === 'community' ? `${new URL(config.appUrl).origin}/community/`
          : body.return_to === 'diversificacion-es' ? `${new URL(config.appUrl).origin}${DV_ES_PAGE}` : config.premiumUrl;
        // A Spanish request (17 Dec 2026) gets its sign-in email in Spanish and returns to the Spanish request page.
        const spanish = body.return_to === 'diversificacion-es';
        if (!mailer.configured) throw new HttpError(503, 'email_not_configured');
        if (!(await loginRecipientBudget(db, ip, email, now, limits, Math.min(config.loginTtlSeconds ?? 900, 900)))) return json(202, { sent: true });
        const token = await createLoginToken(db, email, now, {
          ttlSeconds: config.loginTtlSeconds,
          maxPerHour: Infinity, // the per-address cap is the silent recipient budget above
        });
        await mailer.send({
          to: email,
          subject: spanish ? 'Tu enlace de acceso a Why Humanoid?' : 'Your Why Humanoid? sign-in link',
          text: spanish
            ? `Entra en Why Humanoid? para continuar tu solicitud del informe de diversificación industrial:\n\n${loginUrl}#login=${token}\n\n` +
              'El enlace funciona una vez y caduca en 15 minutos. Si no lo has pedido, ignora este correo.\n\n' +
              `Ayuda: ${SUPPORT_EMAIL}`
            : `Sign in to Why Humanoid? Premium:\n\n${loginUrl}#login=${token}\n\n` +
              'The link works once and expires in 15 minutes. If you did not ask for it, ignore this email.\n\n' +
              `Help: ${SUPPORT_EMAIL}`,
        });
        // Same answer whether or not the address has an account.
        return json(202, { sent: true });
      },
    ],

    [
      'POST',
      /^\/v1\/auth\/redeem$/,
      async (request, now) => {
        requireSiteOrigin(request, config.allowedOrigins);
        requireJson(request);
        const { token } = await readJson(request, 2_048);
        const { account, session } = await redeemLoginToken(db, token, now, {
          sessionTtlSeconds: config.sessionTtlSeconds,
        });
        // On the site's own origin the session is only ever an HttpOnly cookie: no token in the body for scripts to keep.
        // A cross-origin caller (an app still calling workers.dev) keeps the earlier Bearer answer until it moves.
        if (sameOrigin(request)) {
          return privateJson(200, { session: 'cookie', expires_at: session.expiresAt, email: account.email }, { 'set-cookie': sessionCookie(session.token, session.expiresAt - now) });
        }
        return privateJson(200, { token: session.token, expires_at: session.expiresAt, email: account.email });
      },
    ],

    [
      'POST',
      /^\/v1\/auth\/logout$/,
      async (request, now) => {
        const account = await requireAuth(request, now);
        await revokeCredential(db, account.tokenHash, now);
        return json(200, { ok: true }, { 'set-cookie': clearSessionCookie() });
      },
    ],

    // One shared invitation URL; eligibility is checked only for this verified session's exact email.
    ['GET', /^\/v1\/community$/, async (request, now) => {
      const account = await requireSession(request, now);
      return privateJson(200, await communityState(db, config, account, now));
    }],
    ['POST', /^\/v1\/community\/activate$/, async (request, now) => {
      requireSiteOrigin(request, config.allowedOrigins);
      requireJson(request);
      const account = await requireSession(request, now);
      const body = await readJson(request, 2048);
      if (!body || typeof body !== 'object' || Array.isArray(body) || Object.keys(body).length) throw new HttpError(400, 'invalid_community_request');
      return privateJson(200, await activateCommunity(db, config, account, now));
    }],
    ['POST', /^\/v1\/admin\/schema\/community-access$/, async (request, now) => {
      await requireImportAuth(request, now);
      const body = await readJson(request, 2048);
      if (!validCommunitySchemaRequest(body)) throw new HttpError(400, 'invalid_schema_request');
      const schema = await runCommunitySchema(db, { dryRun: body.dry_run === true, now });
      const addresses = [...new Set(config.communityAccessEmails ?? [])].sort();
      return privateJson(200, { ...schema, eligibility: { count: addresses.length, sha256: await sha256Hex(addresses.join('\n')) } });
    }],

    // Migration of a browser session kept by an earlier app version in localStorage (security CY-06): from the site
    // itself, the old Bearer session is exchanged once for a new session in the HttpOnly cookie, with the same expiry,
    // and the old token is revoked, so the copy that scripts could read stops working.
    [
      'POST',
      /^\/v1\/auth\/session\/migrate$/,
      async (request, now) => {
        if (!sameOrigin(request)) throw new HttpError(403, 'origin_not_allowed');
        const bearer = /^Bearer\s+(\S+)$/i.exec(request.headers.get('authorization') ?? '')?.[1];
        if (!bearer) throw new HttpError(401, 'authentication_required');
        const hash = await sha256Hex(bearer);
        const known = await db.prepare('SELECT kind FROM credentials WHERE token_hash = ?').bind(hash).first();
        if (known?.kind === 'api_key') throw new HttpError(403, 'session_required');
        // Claim the old session atomically (revoke it in the same statement that checks it is still valid): of any
        // number of concurrent attempts with the same token, exactly one gets the row back and issues a new session.
        const claimed = await db
          .prepare(`UPDATE credentials SET revoked_at = ? WHERE token_hash = ? AND kind = 'session' AND revoked_at IS NULL
                      AND (expires_at IS NULL OR expires_at > ?) RETURNING account_id, expires_at`)
          .bind(now, hash, now)
          .first();
        if (!claimed) throw new HttpError(401, 'authentication_required');
        const email = (await db.prepare('SELECT email FROM accounts WHERE id = ?').bind(claimed.account_id).first())?.email ?? null;
        const expiresAt = claimed.expires_at == null ? now + config.sessionTtlSeconds : Number(claimed.expires_at);
        const fresh = await issueCredential(db, claimed.account_id, 'session', now, { expiresAt });
        return privateJson(200, { session: 'cookie', expires_at: expiresAt, email }, { 'set-cookie': sessionCookie(fresh.token, expiresAt - now) });
      },
    ],

    [
      'POST',
      /^\/v1\/api-keys$/,
      async (request, now) => {
        // Full access (a data subscription or internal access), or an active Deployment Planner right (keys for read-only
        // planner:read grants of a case; such a key reads the catalogue only at its public values, like any credential
        // without a subscription).
        const account = await requireAuth(request, now);
        if (!(await accessFor(account, now)).active && !(await hasActivePlanner(db, account.accountId, now))) throw new HttpError(403, 'subscription_required');
        if (account.kind !== 'session') throw new HttpError(403, 'session_required');
        const active = await db
          .prepare("SELECT COUNT(*) AS n FROM credentials WHERE account_id = ? AND kind = 'api_key' AND revoked_at IS NULL")
          .bind(account.accountId)
          .first();
        if (Number(active?.n ?? 0) >= MAX_API_KEYS) throw new HttpError(409, 'api_key_limit_reached');
        const label = String((await readJson(request)).label ?? 'agent').slice(0, 60);
        const key = await issueCredential(db, account.accountId, 'api_key', now, { label });
        // Shown once; only its hash is stored.
        return privateJson(201, { api_key: key.token, label });
      },
    ],

    [
      'POST',
      /^\/v1\/billing\/checkout$/,
      async (request, now) => {
        const account = await requireAuth(request, now);
        if (account.kind !== 'session') throw new HttpError(403, 'session_required');
        const access = await accessFor(account, now);
        // Internal access already opens everything: no subscription is sold to it.
        if (access.source === 'internal') throw new HttpError(409, 'internal_access');
        if (access.source === 'community') throw new HttpError(409, 'community_access');
        const entitlement = access.entitlement;
        if (hasAccess(entitlement, now)) throw new HttpError(409, 'already_subscribed');
        // A subscription waiting for payment is fixed in the customer portal, never doubled by a second checkout.
        if (entitlement && ['past_due', 'unpaid', 'incomplete'].includes(entitlement.status) && Number(entitlement.current_period_end) > now) {
          throw new HttpError(409, 'payment_pending');
        }
        return json(200, await startCheckout({ config, gateway, account: { ...account, stripeCustomerId: await customerOf(account.accountId) }, now, log, db, mailer, datasetCount: DATASETS.filter((d) => !d.optional).length }));
      },
    ],

    // Stripe customer portal: update the card, see invoices, cancel at period end. Sessions only.
    [
      'POST',
      /^\/v1\/billing\/portal$/,
      async (request, now) => {
        const account = await requireAuth(request, now);
        if (account.kind !== 'session') throw new HttpError(403, 'session_required');
        return json(200, await startPortal({ config, gateway, account: { ...account, stripeCustomerId: await customerOf(account.accountId) } }));
      },
    ],

    // Agent workflow: evidence-based task plan. Same entitlement check as every full-data request.
    [
      'POST',
      /^\/v1\/agent\/task-plan$/,
      async (request, now) => {
        await requireAccess(request, now);
        const body = await readJson(request);
        const taskId = String(body.task_id ?? '').trim();
        if (!/^[a-z0-9_]{3,80}$/.test(taskId)) throw new HttpError(400, 'invalid_task_id');
        const { inputs, error } = validateInputs(body.inputs);
        if (error) throw new HttpError(400, error);
        return privateJson(200, await buildTaskPlan(db, { taskId, inputs }));
      },
    ],

    // Operator-only: run the workbook import now. Accepted credentials: the GitHub Actions OIDC token of
    // .github/workflows/import-workbook.yml for this Worker's environment (no shared secret), or the optional
    // ADMIN_TOKEN secret for a manual run.
    [
      'POST',
      /^\/v1\/admin\/import$/,
      async (request, now) => {
        const claims = await requireImportAuth(request, now);
        if (!importNow) throw new HttpError(503, 'import_not_configured');
        const accessToken = request.headers.get('x-google-access-token') || undefined;
        // Optional body: the reviewed relations config (node tools/relations.mjs --config). Counts only come back.
        // A scoped import (server/src/import/scoped.js) names its tabs in "datasets" and may be a dry run.
        const body = await readJson(request, 512_000);
        // A schema operation is never an import (POST /v1/admin/schema/deployment-history): a mixed request is refused.
        if ('operation' in body) throw new HttpError(400, 'schema_operation_not_an_import');
        // A scoped import names its tabs in a non-empty list of strings; a dry run exists only for a scoped import. Any
        // other shape is refused before anything runs, so a dry run can never fall back to a full import that writes.
        if ('dry_run' in body && typeof body.dry_run !== 'boolean') throw new HttpError(400, 'invalid_dry_run');
        if ('datasets' in body && (!Array.isArray(body.datasets) || !body.datasets.length || body.datasets.some((d) => typeof d !== 'string' || !d))) throw new HttpError(400, 'invalid_scope');
        if (body.dry_run === true && !('datasets' in body)) throw new HttpError(400, 'dry_run_requires_scope');
        // An id-scoped Components import names its products in "component_ids" (server/src/import/scoped.js).
        if ('component_ids' in body && !('datasets' in body)) throw new HttpError(400, 'component_ids_require_scope');
        if ('component_ids' in body && (!Array.isArray(body.component_ids) || !body.component_ids.length || body.component_ids.some((x) => typeof x !== 'string' || !x))) throw new HttpError(400, 'invalid_component_ids');
        // A benchmark-scoped import names its benchmarks in "benchmark_ids" (server/src/import/scoped.js).
        if ('benchmark_ids' in body && !('datasets' in body)) throw new HttpError(400, 'benchmark_ids_require_scope');
        if ('benchmark_ids' in body && (!Array.isArray(body.benchmark_ids) || !body.benchmark_ids.length || body.benchmark_ids.some((x) => typeof x !== 'string' || !x))) throw new HttpError(400, 'invalid_benchmark_ids');
        // An id-selected Humanoids import names its catalogue ids in "humanoid_ids" (server/src/import/scoped.js).
        if ('humanoid_ids' in body && !('datasets' in body)) throw new HttpError(400, 'humanoid_ids_require_scope');
        if ('humanoid_ids' in body && (!Array.isArray(body.humanoid_ids) || !body.humanoid_ids.length || body.humanoid_ids.some((x) => typeof x !== 'string' || !x))) throw new HttpError(400, 'invalid_humanoid_ids');
        // An id-selected Datasets import names its datasets in "dataset_ids" (server/src/import/scoped.js).
        if ('dataset_ids' in body && !('datasets' in body)) throw new HttpError(400, 'dataset_ids_require_scope');
        if ('dataset_ids' in body && (!Array.isArray(body.dataset_ids) || !body.dataset_ids.length || body.dataset_ids.some((x) => typeof x !== 'string' || !x))) throw new HttpError(400, 'invalid_dataset_ids');
        const scoped = 'datasets' in body ? { datasets: body.datasets, dryRun: body.dry_run === true, componentIds: 'component_ids' in body ? body.component_ids : null, benchmarkIds: 'benchmark_ids' in body ? body.benchmark_ids : null, ...('humanoid_ids' in body ? { humanoidIds: body.humanoid_ids } : {}), ...('dataset_ids' in body ? { datasetIds: body.dataset_ids } : {}) } : null;
        // Import admission (ops/publication/README.md), off unless IMPORT_ADMISSION is "on": an import that touches a
        // dataset in import_guard_scopes needs the approved reservation of this exact run. Any other scope is untouched.
        // The database triggers of migration 0019 hold the same rule even when this check is off.
        let ticket;
        const guarded = config.guardWorkbook
          ? (await db.prepare('SELECT dataset FROM import_guard_scopes').all()).results.map((r) => r.dataset) : [];
        if (guarded.length && (!scoped || scoped.datasets.some((d) => guarded.includes(d)))) {
          if (!scoped || !accessToken || !config.workbookId || !claims || claims.ref !== 'refs/heads/main' ||
              claims.run_attempt !== '1' || claims.event_name !== 'workflow_dispatch' ||
              typeof claims.run_id !== 'string' || !/^[1-9][0-9]*$/.test(claims.run_id) ||
              typeof claims.sha !== 'string' || !/^[a-f0-9]{40}$/.test(claims.sha)) throw new HttpError(403, 'import_not_admitted');
          ticket = await db.prepare(`UPDATE import_admission SET state='pending'
            WHERE generation=(SELECT MAX(generation) FROM import_admission)
            AND state='ready' AND environment=? AND run=? AND sha=? AND body_hash=? AND source_hash=? AND scope=? AND action=?
            RETURNING generation, values_hash`).bind(config.importEnvironment, claims.run_id, claims.sha,
              await sha256Hex(JSON.stringify(body)), await sha256Hex(config.workbookId),
              JSON.stringify(scoped.datasets), scoped.dryRun ? 'dry' : 'apply').first();
          if (!ticket) throw new HttpError(409, 'import_not_admitted');
          scoped.expectedValues = ticket.values_hash;
          scoped.generation = ticket.generation;
        }
        const result = await importNow(accessToken, body.relations_config ?? null, scoped);
        if (ticket) {
          // A crash before this second write leaves pending, never automatic replay.
          const receipt = JSON.stringify({ ok: result.ok, run: result.runId ?? null,
            snapshot: result.snapshotId ?? null, publications: result.publications ?? [] });
          const saved = await db.prepare(`UPDATE import_admission SET state=?, receipt=?
            WHERE generation=? AND state=?`).bind(result.ok ? 'done' : 'hold', receipt, ticket.generation,
              result.ok && !scoped.dryRun ? 'committed' : 'pending').run();
          if (saved.meta.changes !== 1) throw new HttpError(503, 'import_reconcile');
        }
        return json(result.ok ? 200 : 422, {
          ok: result.ok,
          counts: result.counts,
          error: result.error,
          warnings: result.warnings?.length ?? 0,
          relations: result.relations ? { ok: result.relations.ok, error: result.relations.error, config_version: result.relations.config_version, coverage: result.relations.coverage } : undefined,
          search: result.search,
          // Deployment history (1 Dec 2026): the run id and the publication receipts written (update_id and time only, both
          // public), so the release PR can append data/deployments/update-receipts.json from this log.
          ...(result.runId ? { run_id: result.runId } : {}),
          ...(result.history ? { history: result.history, publications: result.publications ?? [] } : {}),
          ...(scoped ? { scope: result.scope ?? scoped.datasets, ...(scoped.componentIds ? { component_ids: scoped.componentIds } : {}), ...(scoped.benchmarkIds ? { benchmark_ids: scoped.benchmarkIds } : {}), ...(scoped.humanoidIds ? { humanoid_ids: scoped.humanoidIds, humanoid_rows: result.humanoid_rows ?? null } : {}), ...(scoped.datasetIds ? { dataset_ids: scoped.datasetIds } : {}), dry_run: Boolean(result.dryRun), changes: result.changes, identities: result.identities, estimated_rows_written: result.estimated_rows_written, snapshot: result.snapshotId } : {}),
        });
      },
    ],

    // Schema-only operation for the deployment history tables (1 Dec 2026, server/src/deployments/schema.js): the
    // hardcoded statements of migration 0007, on the import's authentication. The body is exactly
    // { "operation": "schema-0007" } with an optional boolean "dry_run"; any other field (SQL, identifiers, import
    // fields) is refused. A dry run only reads; the receipt names each object as existed, created or planned.
    [
      'POST',
      /^\/v1\/admin\/schema\/deployment-history$/,
      async (request, now) => {
        await requireImportAuth(request, now);
        const body = await readJson(request, 2_000);
        if (!validSchemaRequest(body)) throw new HttpError(400, 'invalid_schema_request');
        const receipt = await runHistorySchema(db, { dryRun: body.dry_run === true, now });
        return privateJson(receipt.ok ? 200 : 500, receipt);
      },
    ],

    // Schema-only operation for the Deployment Planner (2 Dec 2026, server/src/planner/schema.js): the hardcoded statements
    // of migration 0010, on the import's authentication. The body is exactly { "operation": "schema-0010" } with an
    // optional boolean "dry_run"; anything else is refused. A dry run only reads.
    [
      'POST',
      /^\/v1\/admin\/schema\/deployment-planner$/,
      async (request, now) => {
        await requireImportAuth(request, now);
        const body = await readJson(request, 2_000);
        if (!validPlannerSchemaRequest(body)) throw new HttpError(400, 'invalid_schema_request');
        const receipt = await runPlannerSchema(db, { dryRun: body.dry_run === true, now });
        return privateJson(receipt.ok ? 200 : 500, receipt);
      },
    ],

    ['POST', /^\/v1\/admin\/schema\/planner-procurement$/, async (request, now) => {
      await requireImportAuth(request, now);
      const body = await readJson(request, 2000);
      if (!validProcurementSchemaRequest(body)) throw new HttpError(400, 'invalid_schema_request');
      const receipt = await runProcurementSchema(db, { dryRun: body.dry_run === true, now });
      return privateJson(receipt.ok ? 200 : 500, receipt);
    }],
    // Schema-only operation for Planner acceptance-trial drafts (WH-EVAL3, migration 0018): { "operation": "schema-0018" }
    // with an optional boolean "dry_run"; anything else is refused. A dry run only reads.
    ['POST', /^\/v1\/admin\/schema\/planner-acceptance-trials$/, async (request, now) => {
      await requireImportAuth(request, now);
      const body = await readJson(request, 2000);
      if (!validAcceptanceSchemaRequest(body)) throw new HttpError(400, 'invalid_schema_request');
      const receipt = await runAcceptanceSchema(db, { dryRun: body.dry_run === true, now });
      return privateJson(receipt.ok ? 200 : 500, receipt);
    }],
    ['POST', /^\/v1\/admin\/schema\/planner-vision$/, async (request, now) => {
      await requireImportAuth(request, now);
      const body = await readJson(request, 2000);
      if (!validVisionSchemaRequest(body)) throw new HttpError(400, 'invalid_schema_request');
      const receipt = await runVisionSchema(db, { dryRun: body.dry_run === true, now });
      return privateJson(receipt.ok ? 200 : 500, receipt);
    }],

    // Schema-only operation for the planning assistant (3 Dec 2026, server/src/planner/assistant/schema.js): the hardcoded
    // statements of migration 0011, on the import's authentication. The body is exactly { "operation": "schema-0011" }
    // with an optional boolean "dry_run"; anything else is refused. A dry run only reads.
    [
      'POST',
      /^\/v1\/admin\/schema\/planner-assistant$/,
      async (request, now) => {
        await requireImportAuth(request, now);
        const body = await readJson(request, 2_000);
        if (!validAssistantSchemaRequest(body)) throw new HttpError(400, 'invalid_schema_request');
        const receipt = await runAssistantSchema(db, { dryRun: body.dry_run === true, now });
        return privateJson(receipt.ok ? 200 : 500, receipt);
      },
    ],

    // Schema-only operation for watchlists (WH-WATCHLISTS-20261207, server/src/watchlists/schema.js): migration 0017.
    ['POST', /^\/v1\/admin\/schema\/watchlists$/, async (request, now) => {
      await requireImportAuth(request, now);
      const body = await readJson(request, 2_000);
      if (!validWatchlistSchemaRequest(body)) throw new HttpError(400, 'invalid_schema_request');
      const receipt = await runWatchlistSchema(db, { dryRun: body.dry_run === true, now });
      return privateJson(receipt.ok ? 200 : 500, receipt);
    }],

    ['POST', /^\/v1\/admin\/schema\/planner-agent-intake$/, async(request,now)=>{await requireImportAuth(request,now);const b=await readJson(request,2000);if(!validIntakeSchemaRequest(b))throw new HttpError(400,'invalid_schema_request');return privateJson(200,await runIntakeSchema(db,{dryRun:b.dry_run===true,now}));}],

    // ---- Agent API keys (sessions only): create (above), list, revoke. The key itself is shown once at creation;
    // a key is identified afterwards by the first 12 characters of its hash.
    [
      'GET',
      /^\/v1\/api-keys$/,
      async (request, now) => {
        const account = await requireSession(request, now);
        const { results } = await db
          .prepare("SELECT token_hash, label, created_at, last_used_at, revoked_at FROM credentials WHERE account_id = ? AND kind = 'api_key' ORDER BY created_at DESC")
          .bind(account.accountId)
          .all();
        return privateJson(200, { keys: results.map((k) => ({ id: k.token_hash.slice(0, 12), label: k.label, created_at: k.created_at, last_used_at: k.last_used_at, revoked_at: k.revoked_at })), limit: MAX_API_KEYS });
      },
    ],
    [
      'POST',
      /^\/v1\/api-keys\/([0-9a-f]{12})\/revoke$/,
      async (request, now, match) => {
        const account = await requireSession(request, now);
        const row = await db
          .prepare("SELECT token_hash FROM credentials WHERE account_id = ? AND kind = 'api_key' AND substr(token_hash, 1, 12) = ?")
          .bind(account.accountId, match[1])
          .first();
        if (!row) throw new HttpError(404, 'api_key_not_found');
        const connection = await oauthConnection(db, row.token_hash);
        if(connection) await db.batch(revokeConnectionStatements(db, connection, now));
        else await db.prepare('UPDATE credentials SET revoked_at = COALESCE(revoked_at, ?) WHERE token_hash = ?').bind(now, row.token_hash).run();
        return privateJson(200, { revoked: true, id: match[1] });
      },
    ],

    // ---- Custom reports (25 Nov 2026): one-off services, no subscription needed or granted.
    [
      'GET',
      /^\/v1\/reports\/services$/,
      async () => {
        const state = reportCheckoutState({ config, gateway, mailer });
        return json(200, {
          services: ORDER_SERVICES.map((s) => {
            const terms = reportPrice(s.id);
            const thesis = s.id === INVESTMENT_THESIS_ID;
            return {
              ...s, price: terms.display, currency: terms.currency.toUpperCase(), unit_amount: terms.unitAmount,
              included_in_subscription: false, subscription_required: false,
              ...(!thesis ? {
                payment_method: 'bank_transfer', delivery_hours: 168, delivery_from: 'completed_questionnaire',
                request_url: s.id === 'component-manufacturing-study' ? '/industrial-diversification/' : '/robot-deployment-report/',
                request_url_es: s.id === 'component-manufacturing-study' ? '/es/diversificacion-industrial/' : '/es/despliegue-de-robots/',
              } : {}),
              before_payment: thesis ? INVESTMENT_THESIS_BEFORE_PAYMENT : beforePayment(s.id),
              limits: thesis ? INVESTMENT_THESIS_LIMITS : (s.delivery ?? REPORT_LIMITS),
              intake_first: false,
              intake_available: false,
              checkout_available: thesis && reportCheckoutState({ config, gateway, mailer, service: s.id }) === 'ready' && Boolean(config.reportPriceIds?.[s.id]),
              ...(s.id === "component-manufacturing-study" && reportCheckoutState({config,gateway,mailer,service:s.id,purchaseEs:true}) === "ready" ? { purchase_es_available:true } : {}),
            };
          }),
          before_payment: BEFORE_PAYMENT,
          limits: REPORT_LIMITS,
          checkout_state: state,
          support_email: SUPPORT_EMAIL,
        });
      },
    ],
    [
      'GET',
      /^\/v1\/reports\/questionnaire\/([a-z0-9-]+)$/,
      async (request, _now, match) => {
        const params = new URL(request.url).searchParams;
        // The Spanish diversification form (17 Dec 2026): ?lang=es or its exact version. Anything else is the English form.
        const version = params.get('lang') === 'es' ? INTAKE_VERSION_DV_ES : params.get('version') === INTAKE_VERSION_DV_ES ? INTAKE_VERSION_DV_ES : undefined;
        const q = params.get('intake') === '1' ? intakeQuestionnaireFor(match[1], version) : questionnaireFor(match[1]);
        if (!q) throw new HttpError(404, 'unknown_service');
        return json(200, q, { 'cache-control': 'public, max-age=300' });
      },
    ],
    [
      'POST',
      /^\/v1\/reports\/orders$/,
      async (request, now) => {
        const account = await requireSession(request, now);
        const body = await readJson(request);
        return privateJson(200, await startReportCheckout({ db, config, gateway, mailer, notify: flushOutbox, account: { ...account, stripeCustomerId: await customerOf(account.accountId) }, service: String(body.service ?? ''), billingEs: body.billing_es, purchaseEs: body.purchase_es === true, requestId: typeof body.request_id === 'string' ? body.request_id : null, now, appUrl: config.appUrl }));
      },
    ],
    [
      'GET',
      /^\/v1\/reports\/orders$/,
      async (request, now) => {
        const account = await requireSession(request, now);
        return privateJson(200, { orders: await listOrders(db, account.accountId), support_email: SUPPORT_EMAIL });
      },
    ],
    [
      'GET',
      /^\/v1\/reports\/orders\/(ord_[A-Za-z0-9_-]{6,64})$/,
      async (request, now, match) => {
        const account = await requireSession(request, now);
        return privateJson(200, { order: await getOrder(db, account.accountId, match[1]) });
      },
    ],
    [
      'POST',
      /^\/v1\/reports\/orders\/(ord_[A-Za-z0-9_-]{6,64})\/reconcile$/,
      async (request, now, match) => {
        const account = await requireSession(request, now);
        const order = await reconcileOrder({ db, config, gateway, accountId: account.accountId, orderId: match[1], now, notify: flushOutbox });
        return privateJson(200, { order });
      },
    ],
    [
      'POST',
      /^\/v1\/reports\/orders\/(ord_[A-Za-z0-9_-]{6,64})\/draft$/,
      async (request, now, match) => {
        const account = await requireSession(request, now);
        const body = await readJson(request, 200_000);
        return privateJson(200, await saveDraft({ db, accountId: account.accountId, orderId: match[1], answers: body.answers, now }));
      },
    ],
    [
      'POST',
      /^\/v1\/reports\/orders\/(ord_[A-Za-z0-9_-]{6,64})\/submit$/,
      async (request, now, match) => {
        const account = await requireSession(request, now);
        const body = await readJson(request, 200_000);
        const result = await submitQuestionnaire({ db, config, accountId: account.accountId, orderId: match[1], answers: body.answers, now, notify: flushOutbox });
        return privateJson(result.submitted ? 200 : 422, result);
      },
    ],

    // Information-first requests: company forms are private but need no payment or subscription.
    ['POST', /^\/v1\/reports\/requests$/, async (request,now) => {
      const account=await requireSession(request,now),body=await readJson(request);
      return privateJson(200,{request:await startRequest({db,config,mailer,account,service:String(body.service??''),now,lang:body.lang==='es'?'es':null})});
    }],
    ['GET', /^\/v1\/reports\/requests$/, async (request,now) => {
      const account=await requireSession(request,now);
      return privateJson(200,{requests:await listRequests(db,account.accountId)});
    }],
    ['GET', /^\/v1\/reports\/requests\/(req_[A-Za-z0-9_-]{6,64})$/, async (request,now,match) => {
      const account=await requireSession(request,now);
      return privateJson(200,{request:await getRequest(db,match[1],account.accountId),automation:config.reportAutomation?.enabled?await automationView(db,match[1],account.accountId,{diagnostics:config.stripeMode==='test'&&config.importEnvironment==='test'}):null});
    }],
    ['POST', /^\/v1\/reports\/requests\/(req_[A-Za-z0-9_-]{6,64})\/accept-scope$/, async (request,now,match) => {
      const account=await requireSession(request,now),body=await readJson(request);
      if(!config.reportAutomation?.enabled)throw new HttpError(503,'automation_unavailable');
      return privateJson(200,await acceptScope(db,{id:match[1],accountId:account.accountId,revision:body.revision,scopeHash:body.scope_hash,now}));
    }],
    ['POST', /^\/v1\/admin\/schema\/report-automation$/, async (request,now) => {
      await requireImportAuth(request,now);const body=await readJson(request);
      if(!validReportSchemaRequest(body))throw new HttpError(400,'invalid_schema_request');
      return privateJson(200,await runReportSchema(db,{dryRun:body.dry_run,now}));
    }],
    ['POST', /^\/v1\/reports\/requests\/(req_[A-Za-z0-9_-]{6,64})\/draft$/, async (request,now,match) => {
      const account=await requireSession(request,now),body=await readJson(request,200000);
      return privateJson(200,await saveRequest({db,accountId:account.accountId,id:match[1],answers:body.answers,now}));
    }],
    ['POST', /^\/v1\/reports\/requests\/(req_[A-Za-z0-9_-]{6,64})\/submit$/, async (request,now,match) => {
      const account=await requireSession(request,now),body=await readJson(request,200000);
      const result=await submitRequest({db,config,account,id:match[1],answers:body.answers,now,notify:flushOutbox});
      return privateJson(result.submitted?200:422,result);
    }],
    ['GET', /^\/v1\/ops\/requests\/(req_[A-Za-z0-9_-]{6,64})$/, async (request,now,match) => {
      await requireOperator(request,now);
      return privateJson(200,{request:await getRequest(db,match[1])});
    }],
    ['POST', /^\/v1\/ops\/requests\/(req_[A-Za-z0-9_-]{6,64})\/review$/, async (request,now,match) => {
      const operator=await requireOperator(request,now,{fresh:true}),body=await readJson(request);
      return privateJson(200,{request:await reviewRequest({db,config,gateway,mailer,id:match[1],action:body.action,note:body.note,revision:body.revision,sufficient:body.sufficient,actor:operator.operator,now,notify:flushOutbox})});
    }],

    // ---- Operator queue: orders, the submitted briefs, work state, delivery records and the email outbox.
    [
      'GET',
      /^\/v1\/ops\/orders$/,
      async (request, now) => {
        await requireOperator(request, now);
        return privateJson(200, {...await operatorQueue(db, now), requests: await listRequests(db)});
      },
    ],
    [
      'GET',
      /^\/v1\/ops\/orders\/(ord_[A-Za-z0-9_-]{6,64})$/,
      async (request, now, match) => {
        await requireOperator(request, now);
        return privateJson(200, { order: await operatorOrder(db, match[1]) });
      },
    ],
    [
      'POST',
      /^\/v1\/ops\/orders\/(ord_[A-Za-z0-9_-]{6,64})$/,
      async (request, now, match) => {
        await requireOperator(request, now, { fresh: true });
        const body = await readJson(request);
        return privateJson(200, { order: await operatorUpdate(db, match[1], { status: body.status, note: body.note }, now) });
      },
    ],
    [
      'POST',
      /^\/v1\/ops\/outbox\/retry$/,
      async (request, now) => {
        await requireOperator(request, now, { fresh: true });
        const body = await readJson(request);
        const ids = Array.isArray(body.ids) ? body.ids.filter((x) => /^ntf_[A-Za-z0-9_-]{6,64}$/.test(x)).slice(0, 50) : null;
        return privateJson(200, await deliverOutbox({ db, mailer, now, ids: ids?.length ? ids : null, limit: 50 }));
      },
    ],

    // ---- Operator passkeys (security CY-07): status, first enrollment with the owner's code, step-up assertion,
    // further passkeys and removal. All need the operator's session cookie; adding and removing need a fresh assertion.
    ['GET', /^\/v1\/ops\/mfa$/, async (request, now) => privateJson(200, await mfa.status(await operatorIdentity(request, now), now))],
    ['POST', /^\/v1\/ops\/mfa\/bootstrap\/options$/, async (request, now) => {
      const operator = await operatorIdentity(request, now);
      return privateJson(200, await mfa.bootstrapOptions(operator, (await readJson(request, 2_048)).code, now));
    }],
    ['POST', /^\/v1\/ops\/mfa\/bootstrap\/verify$/, async (request, now) => privateJson(200, await mfa.bootstrapVerify(await operatorIdentity(request, now), await readJson(request, 16_384), now))],
    ['POST', /^\/v1\/ops\/mfa\/assert\/options$/, async (request, now) => privateJson(200, await mfa.assertOptions(await operatorIdentity(request, now), now))],
    ['POST', /^\/v1\/ops\/mfa\/assert\/verify$/, async (request, now) => privateJson(200, await mfa.assertVerify(await operatorIdentity(request, now), await readJson(request, 16_384), now))],
    ['POST', /^\/v1\/ops\/mfa\/passkeys\/options$/, async (request, now) => privateJson(200, await mfa.registerOptions(await operatorIdentity(request, now), now))],
    ['POST', /^\/v1\/ops\/mfa\/passkeys\/verify$/, async (request, now) => privateJson(200, await mfa.registerVerify(await operatorIdentity(request, now), await readJson(request, 16_384), now))],
    ['GET', /^\/v1\/ops\/mfa\/passkeys$/, async (request, now) => privateJson(200, { passkeys: await mfa.list(await operatorIdentity(request, now), now) })],
    ['POST', /^\/v1\/ops\/mfa\/passkeys\/([A-Za-z0-9_-]{16,512})\/remove$/, async (request, now, match) => privateJson(200, await mfa.remove(await operatorIdentity(request, now), match[1], now))],

    // Operational scope of a Deployments case (WH-PD3-20261207, ops/deployments/scope-contract.md). Since 22 Dec 2026
    // every reader gets the reviewed steps (OPEN_DEPLOYMENT_DATASETS), with no credential; a presented credential is
    // still checked. Only reviewed customer rows are read.
    ['GET', /^\/v1\/deployments\/(dep_[a-z0-9_]{1,80})\/scope$/, async (request, now, match) => {
      const exists = await db.prepare("SELECT 1 FROM premium_rows WHERE dataset = 'deployments' AND visibility = 'customer' AND json_extract(COALESCE(preview_data, data), '$.deployment_id') = ? LIMIT 1").bind(match[1]).first();
      if (!exists) throw new HttpError(404, 'deployment_not_found');
      const compare = `/app/#planner/compare/${match[1]}`;
      const entitled = await isEntitled(request, now);
      const { results } = await db.prepare("SELECT data FROM premium_rows WHERE dataset = 'deployment-scope' AND visibility = 'customer' AND json_extract(data, '$.deployment_id') = ? ORDER BY position").bind(match[1]).all();
      const body = { ...scopeView(match[1], (results ?? []).map((r) => parseScopeRow(JSON.parse(r.data)))), access: entitled ? 'subscriber' : 'public', compare_path: compare };
      return entitled ? privateJson(200, body) : json(200, body, { 'cache-control': 'public, max-age=60', vary: 'Authorization, Cookie' });
    }],

    // ---- Deployment Planner (2 Dec 2026, server/src/planner/): private cases, their records and history.
    ...oauthRoutes({db,config,requireSession}),
    ...intakeRoutes({ db, config, mailer, notify: flushOutbox, requireAuth, requireOperator }),
    // Deployments evidence in a Planner comparison: since 22 Dec 2026 the complete Deployments catalogue is public
    // (OPEN_DEPLOYMENT_DATASETS), so every Planner owner compares against the same complete published evidence. Planner
    // entitlements, case ownership and OAuth project scoping are unchanged; saved comparisons keep their recorded scope.
    ...plannerRoutes({ db, config, mailer, notify: flushOutbox, requireSession, requireAuth, requireOperator, deploymentsAccess: async () => true }),
    // The planning assistant (3 Dec 2026): owner browser session only; the provider is injected (null: unavailable).
    ...visionRoutes({ db, config, provider: assistantProvider, requireSession }),
    ...procurementRoutes({ db, config, requireSession }),
    // WH-EVAL3: acceptance-trial drafts from a published benchmark result (owner session, or an agent with the write scope).
    ...acceptanceRoutes({ db, config, requireAuth, fetchPublic }),
    ...assistantRoutes({ db, config, provider: assistantProvider, requireSession, fetchPublic, log, catalogueAccess: (accountId, now) => accessOfAccountId(db, config, accountId, now) }),

    // Industrial Diversification Planner (21 Dec 2026, server/src/planner/industrial/): private plans per plant, owner session
    // only, with the Deployment Planner's rights and the same assistant provider, budget and catalogue scope.
    ...industrialRoutes({ db, config, provider: assistantProvider, requireSession, fetchPublic, log, catalogueAccess: (accountId, now) => accessOfAccountId(db, config, accountId, now) }),

    // ---- Watchlists (WH-WATCHLISTS-20261207, server/src/watchlists/): account-owned lists and change summaries. Content
    // follows the one catalogue access decision; an OAuth connection reads full detail only with catalogue:read.
    ...watchlistRoutes({ db, requireAuth, requireSession, contentScope, fetchPublic }),

    // ---- MCP (Model Context Protocol, Streamable HTTP, official SDK): the same catalogue, credentials, entitlement
    // and fair-use limits as the HTTP API. Read-only tools.
    [
      'POST',
      /^\/mcp(?:\/planner)?$/,
      async (request, now) => handleMcp(request, { companyDocuments, db, now, authed: (r, n) => authed(r, n, { cookie: false }), accessOfAccount: (account) => accessFor(account, now), plannerCases: async (account) => (account?.kind === 'api_key' ? grantedCaseIds(db, account) : []), fetchPublic, config, mailer, notify: flushOutbox, plannerFileFetch, contentScope: (account) => contentScope(account, now) }),
    ],
    [
      'GET',
      /^\/mcp(?:\/planner)?$/,
      async () => json(405, { error: 'method_not_allowed', detail: 'POST JSON-RPC messages to /mcp (stateless Streamable HTTP).' }, { allow: 'POST' }),
    ],

    [
      'POST',
      /^\/v1\/stripe\/webhook$/,
      async (request, now) => {
        const rawBody = await readText(request, 1_000_000);
        const result = await handleStripeWebhook({
          db,
          gateway,
          config,
          rawBody,
          signature: request.headers.get('stripe-signature'),
          now,
          notify: flushOutbox,
        });
        return json(200, result);
      },
    ],
  ];

  return async function handle(request) {
    const url = new URL(request.url);
    const cors = corsHeaders(request, config.allowedOrigins);
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    let response;
    try {
      const now = clock();
      const route = routes.find(([method, pattern]) => method === request.method && pattern.test(url.pathname));
      if (!route) {
        const known = routes.some(([, pattern]) => pattern.test(url.pathname));
        throw new HttpError(known ? 405 : 404, known ? 'method_not_allowed' : 'not_found');
      }
      response = await route[2](request, now, url.pathname.match(route[1]), url);
    } catch (error) {
      if (error instanceof HttpError) response = json(error.status, { error: error.code, ...(error.body && typeof error.body === 'object' ? error.body : {}), ...(error.code === 'login_rate_limited' ? { detail: 'Too many sign-in requests from this network. Try again later.', support: SUPPORT_EMAIL } : error.status === 429 && !['contact_rate_limited', 'newsletter_rate_limited', 'assistant_limit_reached', 'assistant_busy'].includes(error.code) ? { detail: 'Fair-use limit for this API key: 60 requests a minute and 5,000 a day.', support: SUPPORT_EMAIL } : error.status >= 500 ? { support: SUPPORT_EMAIL } : {}) }, error.retryAfter ? { 'retry-after': String(error.retryAfter) } : {});
      else {
        log.error?.('unhandled error', error);
        response = json(500, { error: 'internal_error' });
      }
    }
    if (url.pathname.startsWith('/mcp') && response.status === 401 && config.plannerIntakeEnabled) response = withHeaders(response, { 'www-authenticate': `Bearer resource_metadata="${oauthUrls(config).metadata}"` });
    return Object.keys(cors).length ? withHeaders(response, cors) : response;
  };
}
