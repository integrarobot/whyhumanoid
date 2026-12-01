// x402 pay-per-query: GET /v1/x402/deployment-evidence, paid per request in USDC on Base through the official x402
// resource server (@x402/core/server, the official "exact" EVM scheme and the Bazaar discovery extension). Prepared on
// 24 Nov 2026 in PR 93 (receipt through a Stripe deposit address, abandoned on 25 Nov 2026: Stripe does not offer
// Stablecoins and Crypto to this account) and ported to main on 1 Dec 2026 with receipt to a plain external Base address
// controlled by Javier. Signatures, verification and on-chain settlement belong to the facilitator (CDP; the public
// x402.org facilitator only on Base Sepolia); this file never holds a wallet key, a recovery phrase or a wallet secret,
// and never signs a payment. The facilitator credentials (CDP_API_KEY_ID, CDP_API_KEY_SECRET) authenticate verify,
// settle and supported only, through the official @coinbase/x402 config with a Buffer-free signer (./cdp-auth.js, as the
// deployed Workers run without nodejs_compat); they do not control the receiving address.
//
// What this file adds around the official server:
// - Gates (x402Readiness): nothing is advertised or charged unless every one passes. The route is enabled; no wallet
//   secret is present in the Worker; Stripe recording is off; the network is Base or Base Sepolia, named explicitly; the
//   asset is that network's USDC; the price is the approved USD 0.10; the receiver is a valid, checksummed, non-zero
//   address that is not a token contract, a placeholder, a published test key or the withdrawn Stripe sandbox address;
//   the facilitator is allowed for that network and has its credentials; the data are imported. Otherwise 503, before
//   any 402 challenge.
// - Validation before payment: a malformed query is refused (400) without asking for money.
// - Retry safety (D1 table x402_payments): one row per payment authorisation. The same authorisation for the same
//   query gets the same stored answer again without a second settlement; for another query it is refused (409); while
//   it is settling, other requests wait (409, Retry-After).
// - No charge without an answer: a query error or an empty result is never settled.

import { HTTPFacilitatorClient, x402HTTPResourceServer, x402ResourceServer } from '@x402/core/server';
import { ExactEvmScheme } from '@x402/evm/exact/server';
import { bazaarResourceServerExtension, declareDiscoveryExtension } from '@x402/extensions/bazaar';
import { cdpFacilitatorConfig } from './cdp-auth.js';
import { decodePaymentSignatureHeader } from '@x402/core/http';
import { SettleError } from '@x402/core/types';
import { getAddress } from 'viem';
import { INPUT_EXAMPLE, INPUT_SCHEMA, OUTPUT_EXAMPLE, OUTPUT_SCHEMA, CAVEATS, FILTERS, MAX_CASES, MAX_RECORDS, QueryError, parseQuery, queryEvidence } from './evidence.js';

export const X402_PATH = '/v1/x402/deployment-evidence';

// The approved pilot price (Javier, 25 Nov 2026; confirmed for the external receiver on 1 Dec 2026): USD 0.10 per query,
// 100000 atomic units of USDC (6 decimals). X402_PRICE_USD must say exactly this; any other value keeps the route closed.
export const APPROVED_PRICE_USD = '0.10';
export const APPROVED_AMOUNT_ATOMIC = '100000';

// Networks, each with its own USDC contract (Circle's native USDC on Base; Circle's test USDC on Base Sepolia). The
// EIP-712 domain name and version are those of each token contract, as in the official SDK's default asset table
// (@x402/evm, checked by the tests). Facilitators: the authenticated CDP facilitator on both; the public x402.org
// facilitator only on Base Sepolia; a loopback URL only on Base Sepolia, for local checks with a simulated chain.
export const NETWORKS = Object.freeze({
  'eip155:8453': Object.freeze({ name: 'Base', live: true, usdc: '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913', eip712: Object.freeze({ name: 'USD Coin', version: '2' }) }),
  'eip155:84532': Object.freeze({ name: 'Base Sepolia', live: false, usdc: '0x036CbD53842c5426634e7929541eC2318f3dCF7e', eip712: Object.freeze({ name: 'USDC', version: '2' }) }),
});
export const PUBLIC_TEST_FACILITATOR = 'https://x402.org/facilitator';
const LOOPBACK = /^http:\/\/(127\.0\.0\.1|localhost)(:\d{1,5})?(\/[^\s]*)?$/;

// Receivers that are never accepted, whatever the configuration says (lowercase):
// - the Stripe sandbox deposit address of PR 93 (25 Nov 2026), withdrawn when Stripe declined the account;
// - the first ten accounts of the published Hardhat/Anvil development mnemonic, whose private keys are public (anyone
//   could take funds sent there; the tests derive them again from the mnemonic).
export const WITHDRAWN_STRIPE_TEST_RECIPIENT = '0x3b0b371ae3cb08f272b87319684f6518b3b313a0';
export const PUBLIC_DEV_KEY_ADDRESSES = Object.freeze([
  '0xf39fd6e51aad88f6f4ce6ab8827279cfffb92266', '0x70997970c51812dc3a010c7d01b50e0d17dc79c8',
  '0x3c44cdddb6a900fa2b585dd299e03d12fa4293bc', '0x90f79bf6eb2c4f870365e785982e1f101e93b906',
  '0x15d34aaf54267db7d7c367839aaf71a00a2c6a65', '0x9965507d1a55bcc2695c58ba16fb37d819b0a4dc',
  '0x976ea74026e726554db657fa54763abd0c3a0aa9', '0x14dc79964da2c08b23698b3d3cc7ca32193d9955',
  '0x23618e81e3f5cdf7f54c3d65f7fbc0abf5b21e8f', '0xa0ee7a142d267c1f36714e4a8f75612f20a79720',
]);
// Wallet secrets have no place in this Worker: if one of these is set, the route stays closed.
export const FORBIDDEN_SECRETS = Object.freeze(['CDP_WALLET_SECRET', 'X402_PRIVATE_KEY', 'X402_WALLET_PRIVATE_KEY', 'WALLET_PRIVATE_KEY', 'PRIVATE_KEY', 'MNEMONIC', 'SEED_PHRASE']);

export const SERVICE = Object.freeze({
  serviceName: 'Why Humanoid?',
  description: 'Deployment evidence for humanoid robots from the Why Humanoid? catalogue (Integrarobot): the deployment cases that match a robot, organisation, country, sector, task or status, with each record\'s claim as its source states it, operational and verification status, observation dates, metric, source and open questions. Records are claims as recorded, not independently verified facts. At most 10 cases and 50 records per answer.',
  tags: ['robotics', 'humanoid-robots', 'deployments', 'evidence', 'research'],
  iconUrl: 'https://whyhumanoid.com/assets/og/whyhumanoid-og-v1.png',
});

// Why a receiver address cannot be used, or null. Accepts all-lowercase or all-uppercase hex; mixed case must be a
// valid EIP-55 checksum.
export function recipientProblem(address) {
  if (!address) return 'x402_pay_to_not_set';
  if (typeof address !== 'string' || !/^0x[0-9a-fA-F]{40}$/.test(address)) return 'x402_pay_to_invalid';
  const hex = address.slice(2);
  if (hex !== hex.toLowerCase() && hex !== hex.toUpperCase()) {
    let checksummed;
    try { checksummed = getAddress(address); } catch { return 'x402_pay_to_checksum_invalid'; }
    if (checksummed !== address) return 'x402_pay_to_checksum_invalid';
  }
  const lower = address.toLowerCase();
  if (/^0x0{40}$/.test(lower)) return 'x402_pay_to_zero';
  if (/^0x([0-9a-f])\1{39}$/.test(lower)) return 'x402_pay_to_placeholder';
  if (Object.values(NETWORKS).some((n) => n.usdc.toLowerCase() === lower)) return 'x402_pay_to_token_contract';
  if (lower === WITHDRAWN_STRIPE_TEST_RECIPIENT) return 'x402_pay_to_withdrawn';
  if (PUBLIC_DEV_KEY_ADDRESSES.includes(lower)) return 'x402_pay_to_public_test_key';
  return null;
}

// Runtime configuration, read only from the Worker's variables and secrets. The receiver is checked here, so a
// placeholder or a test fixture can never become a runtime recipient: the route then reports why and stays closed.
export function x402ConfigFromEnv(env) {
  const payTo = typeof env.X402_PAY_TO === 'string' ? env.X402_PAY_TO.trim() : '';
  const recording = String(env.X402_STRIPE_RECORDING ?? '').trim();
  return {
    enabled: env.X402_ENABLED === 'true',
    network: env.X402_NETWORK || null,
    asset: env.X402_ASSET || null,
    payTo: payTo || null,
    payToProblem: recipientProblem(payTo),
    priceUsd: env.X402_PRICE_USD || null,
    facilitator: env.X402_FACILITATOR || null,
    cdpKeyId: env.CDP_API_KEY_ID || null,
    cdpKeySecret: env.CDP_API_KEY_SECRET || null,
    // Stripe recording was part of PR 93 and is abandoned: anything but empty or "false" keeps the route closed.
    stripeRecording: recording !== '' && recording !== 'false',
    walletSecretPresent: FORBIDDEN_SECRETS.some((n) => env[n] !== undefined && env[n] !== null && String(env[n]) !== ''),
    siteOrigin: env.SITE_ORIGIN || 'https://whyhumanoid.com',
  };
}

// The facilitator a network may use, or null.
function facilitatorProblem(x, net) {
  if (x.facilitator === 'cdp') return x.cdpKeyId && x.cdpKeySecret && String(x.cdpKeyId).trim() && String(x.cdpKeySecret).trim() ? null : 'x402_facilitator_credentials_missing';
  if (net.live) return 'x402_facilitator_not_allowed';
  if (x.facilitator === PUBLIC_TEST_FACILITATOR || LOOPBACK.test(x.facilitator ?? '')) return null;
  return x.facilitator ? 'x402_facilitator_not_allowed' : 'x402_facilitator_not_configured';
}

// Migration 0008 (applied with the schema-0008 operation) must exist before anything can be claimed or replayed.
const paymentsTableExists = async (db) => Boolean(await db.prepare("SELECT 1 AS ok FROM sqlite_master WHERE type = 'table' AND name = 'x402_payments'").first());

// Why the route cannot take payments, or 'ready'. Checked before anything is advertised.
export async function x402Readiness(x, db) {
  if (!x?.enabled) return 'x402_disabled';
  if (x.walletSecretPresent) return 'x402_wallet_secret_present';
  if (x.stripeRecording) return 'x402_stripe_recording_unsupported';
  const net = NETWORKS[x.network];
  if (!net) return 'x402_network_unsupported';
  if (!x.asset || String(x.asset).toLowerCase() !== net.usdc.toLowerCase()) return 'x402_asset_mismatch';
  if (x.priceUsd !== APPROVED_PRICE_USD) return 'x402_price_not_approved';
  // The runtime configuration (x402ConfigFromEnv) always carries its own receiver check; a configuration built in code
  // without one is checked here.
  const payToProblem = Object.hasOwn(x, 'payToProblem') ? x.payToProblem : recipientProblem(x.payTo);
  if (payToProblem) return payToProblem;
  const fac = facilitatorProblem(x, net);
  if (fac) return fac;
  if (!(await paymentsTableExists(db))) return 'x402_schema_missing';
  const rows = await db.prepare("SELECT COUNT(*) AS n FROM premium_rows WHERE dataset = 'deployments' AND visibility = 'customer'").first();
  if (!Number(rows?.n)) return 'data_not_imported';
  return 'ready';
}

// The payment requirement every challenge carries: the explicit asset of the network, the approved amount and the
// checksummed receiver. Nothing is left to the SDK's defaults.
export function paymentOption(x) {
  const net = NETWORKS[x.network];
  return {
    scheme: 'exact',
    network: x.network,
    payTo: getAddress(x.payTo),
    price: { amount: APPROVED_AMOUNT_ATOMIC, asset: net.usdc, extra: { name: net.eip712.name, version: net.eip712.version } },
    maxTimeoutSeconds: 120,
  };
}

// The official server turns any exception from the facilitator's settle into success: false. Only a structured refusal
// from the facilitator (SettleError, or a success: false response) proves that nothing moved; a timeout or a broken
// connection may follow a broadcast transfer. Those are re-thrown with a marker so the outcome is recorded as unknown.
export const UNKNOWN_SETTLEMENT = 'x402_settlement_outcome_unknown';
function withUnknownSettlement(facilitator) {
  return new Proxy(facilitator, {
    get(target, prop) {
      if (prop === 'settle') {
        return async (...args) => {
          try {
            return await target.settle(...args);
          } catch (error) {
            if (error instanceof SettleError) throw error;
            throw new Error(`${UNKNOWN_SETTLEMENT}: ${error?.message ?? error}`);
          }
        };
      }
      const value = Reflect.get(target, prop, target);
      return typeof value === 'function' ? value.bind(target) : value;
    },
  });
}

// The official resource server for one configuration, kept per Worker isolate.
const servers = new Map();
async function resourceServer(x, resourceUrl, facilitatorClient) {
  // An injected facilitator (tests) is never cached, so each test gets its own server.
  const key = facilitatorClient ? null : JSON.stringify([x.network, x.asset, x.payTo, x.priceUsd, x.facilitator, x.cdpKeyId, resourceUrl]);
  if (key && servers.has(key)) return servers.get(key);
  const facilitator = withUnknownSettlement(facilitatorClient ?? new HTTPFacilitatorClient(x.facilitator === 'cdp' ? cdpFacilitatorConfig(x.cdpKeyId, x.cdpKeySecret) : { url: x.facilitator }));
  const server = new x402ResourceServer(facilitator).register(x.network, new ExactEvmScheme());
  server.registerExtension(bazaarResourceServerExtension);
  const http = new x402HTTPResourceServer(server, {
    [`GET ${X402_PATH}`]: {
      accepts: paymentOption(x),
      resource: resourceUrl,
      description: SERVICE.description,
      mimeType: 'application/json',
      serviceName: SERVICE.serviceName,
      tags: SERVICE.tags,
      iconUrl: SERVICE.iconUrl,
      unpaidResponseBody: () => ({ contentType: 'application/json', body: { error: 'payment_required', description: SERVICE.description, documentation: resourceUrl.replace(/\/deployment-evidence$/, '') } }),
      extensions: declareDiscoveryExtension({ method: 'GET', input: INPUT_EXAMPLE, inputSchema: INPUT_SCHEMA, output: { example: OUTPUT_EXAMPLE, schema: OUTPUT_SCHEMA } }),
    },
  });
  const ready = http.initialize().then(() => http);
  if (key) {
    servers.set(key, ready);
    ready.catch(() => servers.delete(key));
  }
  return ready;
}

const sha256 = async (s) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))].map((b) => b.toString(16).padStart(2, '0')).join('');
const jsonResponse = (status, body, headers = {}) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers } });

function adapterFor(request, url) {
  return {
    getHeader: (n) => request.headers.get(n) ?? undefined,
    getMethod: () => request.method,
    getPath: () => url.pathname,
    getUrl: () => request.url,
    getAcceptHeader: () => request.headers.get('accept') ?? '',
    getUserAgent: () => request.headers.get('user-agent') ?? '',
    getQueryParams: () => Object.fromEntries(url.searchParams),
    getQueryParam: (n) => url.searchParams.get(n) ?? undefined,
  };
}

export const SETTLING_TIMEOUT = 180;      // a settlement still "settling" after this is treated as unknown, never retried
export const REPLAY_SECONDS = 86400;      // a settled payment replays its stored answer for 24 hours, then 410

// Deterministic payment identity: the EIP-3009 authorisation (network, asset, payer, nonce) whatever the header bytes,
// so a re-encoded header is recognised as the same payment. Other schemes fall back to the header itself.
async function paymentIdentity(paymentHeader) {
  let p = null;
  try { p = decodePaymentSignatureHeader(paymentHeader); } catch { return null; }
  const auth = p?.payload?.authorization;
  const sig = p?.payload?.signature;
  if (auth?.from && auth?.nonce && p?.accepted?.network && p?.accepted?.asset) {
    return {
      key: await sha256(['exact-eip3009', p.accepted.network, String(p.accepted.asset).toLowerCase(), String(auth.from).toLowerCase(), String(auth.nonce).toLowerCase()].join('|')),
      signatureHash: await sha256(String(sig ?? '')),
      payer: String(auth.from),
      nonce: String(auth.nonce),
    };
  }
  return { key: await sha256(`header|${paymentHeader}`), signatureHash: await sha256(paymentHeader), payer: null, nonce: null };
}

// A settle result that does not prove the money did not move: treated as unknown, never as "not charged".
const AMBIGUOUS = /timeout|timed out|unknown|pending|network|unavailable|rpc|receipt/i;
const RECOVERY = 'The settlement outcome is not known yet. Nothing more will be charged for this payment. Retry later with the same payment authorisation: once the payment is reconciled you receive the paid answer, or, if it did not settle, the request is processed normally.';

// The stored paid answer, unchanged, plus this response's payment block.
const paidResponse = (answer, extra, headers) => new Response(JSON.stringify({ ...JSON.parse(answer), payment: extra }), { status: 200, headers: { 'content-type': 'application/json; charset=utf-8', ...headers, 'cache-control': 'private, no-store' } });

export async function handleEvidence({ request, url, now, db, x, facilitatorClient, log = console }) {
  const readiness = await x402Readiness(x, db);
  if (readiness !== 'ready') return jsonResponse(503, { error: readiness, documentation: `${url.origin}/v1/x402` });
  let query;
  try {
    query = parseQuery(url.searchParams);
  } catch (error) {
    if (error instanceof QueryError) return jsonResponse(400, { error: error.code, detail: error.detail });
    throw error;
  }
  const resourceUrl = `${url.origin}${X402_PATH}`;
  let http;
  try {
    http = await resourceServer(x, resourceUrl, facilitatorClient);
  } catch (error) {
    log.error?.('x402 facilitator unavailable', String(error?.message ?? error));
    return jsonResponse(503, { error: 'x402_facilitator_unavailable' });
  }
  const adapter = adapterFor(request, url);
  const paymentHeader = adapter.getHeader('payment-signature') || adapter.getHeader('x-payment');
  const context = { adapter, path: url.pathname, method: request.method, paymentHeader };
  const requestKey = await sha256(query.key);
  const identity = paymentHeader ? await paymentIdentity(paymentHeader) : null;

  // Known payment: decided from our own record, before the facilitator sees it again.
  const existing = identity ? await db.prepare('SELECT * FROM x402_payments WHERE payment_key = ?').bind(identity.key).first() : null;
  if (existing && existing.status !== 'failed') {
    if (existing.request_key !== requestKey) return jsonResponse(409, { error: 'payment_already_used', detail: 'This payment authorisation belongs to another query. Sign a new payment for this query.' });
    if (existing.signature_hash !== identity.signatureHash) return jsonResponse(409, { error: 'payment_signature_mismatch' });
    if (existing.status === 'settled') {
      if (!existing.answer || now > Number(existing.replay_until ?? 0)) return jsonResponse(410, { error: 'payment_replay_expired', detail: `A paid answer is replayed for ${REPLAY_SECONDS / 3600} hours after settlement. Sign a new payment for fresh results.` });
      const headers = http.createSettlementHeaders({ success: true, transaction: existing.tx_hash, network: existing.network, payer: existing.payer ?? undefined });
      return paidResponse(existing.answer, { charged: true, replayed: true, transaction: existing.tx_hash, network: existing.network, replay_until: new Date(existing.replay_until * 1000).toISOString() }, headers);
    }
    if (existing.status === 'settling' && existing.updated_at > now - SETTLING_TIMEOUT) return jsonResponse(409, { error: 'payment_in_progress' }, { 'retry-after': '5' });
    if (existing.status === 'settling') await db.prepare("UPDATE x402_payments SET status = 'unknown', error = 'settling_timed_out', updated_at = ? WHERE payment_key = ? AND status = 'settling'").bind(now, identity.key).run();
    return jsonResponse(202, { error: 'payment_under_review', payment: { charged: 'unknown' }, recovery: RECOVERY }, { 'retry-after': '300' });
  }

  let result;
  try {
    result = await http.processHTTPRequest(context);
  } catch (error) {
    log.error?.('x402 verify failed', String(error?.message ?? error));
    return jsonResponse(503, { error: 'x402_facilitator_unavailable' });
  }
  if (result.type === 'payment-error') {
    const r = result.response;
    return new Response(r.isHtml ? String(r.body ?? '') : JSON.stringify(r.body ?? {}), { status: r.status, headers: { 'content-type': r.isHtml ? 'text/html; charset=utf-8' : 'application/json; charset=utf-8', ...r.headers } });
  }
  if (result.type !== 'payment-verified' || !identity) return jsonResponse(500, { error: 'internal_error' });

  // Claim the payment: a new row, or a definitively failed one taken over.
  const { paymentPayload, paymentRequirements, declaredExtensions } = result;
  // Defence in depth: the verified requirements must be exactly the configured network, asset, amount and receiver.
  const expected = paymentOption(x);
  if (paymentRequirements?.network !== expected.network || String(paymentRequirements?.asset).toLowerCase() !== expected.price.asset.toLowerCase()
    || String(paymentRequirements?.amount) !== APPROVED_AMOUNT_ATOMIC || String(paymentRequirements?.payTo).toLowerCase() !== expected.payTo.toLowerCase()) {
    log.error?.('x402 requirements mismatch', JSON.stringify({ network: paymentRequirements?.network, asset: paymentRequirements?.asset, amount: paymentRequirements?.amount }));
    return jsonResponse(500, { error: 'internal_error', payment: { charged: false } });
  }
  const claimed = existing
    ? await db.prepare("UPDATE x402_payments SET status = 'settling', request_key = ?, signature_hash = ?, error = NULL, answer = NULL, updated_at = ? WHERE payment_key = ? AND status = 'failed'").bind(requestKey, identity.signatureHash, now, identity.key).run()
    : await db.prepare("INSERT OR IGNORE INTO x402_payments (payment_key, signature_hash, request_key, status, network, asset, amount_atomic, pay_to, payer, nonce, created_at, updated_at) VALUES (?, ?, ?, 'settling', ?, ?, ?, ?, ?, ?, ?, ?)")
      .bind(identity.key, identity.signatureHash, requestKey, paymentRequirements.network, paymentRequirements.asset, String(paymentRequirements.amount), paymentRequirements.payTo, identity.payer, identity.nonce, now, now).run();
  if (!claimed.meta?.changes) return jsonResponse(409, { error: 'payment_in_progress' }, { 'retry-after': '5' });
  const setStatus = (status, error) => db.prepare('UPDATE x402_payments SET status = ?, error = ?, updated_at = ? WHERE payment_key = ?').bind(status, error ? String(error).slice(0, 300) : null, now, identity.key).run();

  // The answer, computed and stored BEFORE any settlement: a replay returns exactly this.
  let body;
  try {
    body = await queryEvidence(db, query, { siteOrigin: x.siteOrigin });
  } catch (error) {
    await setStatus('failed', 'query_failed').catch(() => {});
    log.error?.('x402 query failed', String(error?.message ?? error));
    return jsonResponse(500, { error: 'internal_error', payment: { charged: false } });
  }
  if (body.cases_returned === 0) {
    // Nothing to sell: never settled; the authorisation stays usable for another query.
    await db.prepare('DELETE FROM x402_payments WHERE payment_key = ?').bind(identity.key).run().catch(() => {});
    return jsonResponse(200, { ...body, payment: { charged: false, reason: 'no_matching_cases' } });
  }
  const answer = JSON.stringify(body);
  try {
    await db.prepare('UPDATE x402_payments SET answer = ?, updated_at = ? WHERE payment_key = ?').bind(answer, now, identity.key).run();
  } catch (error) {
    await setStatus('failed', 'answer_not_stored').catch(() => {});
    log.error?.('x402 answer not stored', String(error?.message ?? error));
    return jsonResponse(503, { error: 'x402_storage_unavailable', payment: { charged: false } });
  }

  // Settlement. Only a definitive refusal counts as "not charged"; anything ambiguous goes to reconciliation.
  let settled;
  try {
    settled = await http.processSettlement(paymentPayload, paymentRequirements, declaredExtensions, { request: context, responseBody: new TextEncoder().encode(answer), responseHeaders: { 'content-type': 'application/json' } });
  } catch (error) {
    await setStatus('unknown', `settle_threw: ${error?.message ?? error}`).catch((e) => log.error?.('x402 unknown not recorded', identity.key, String(e)));
    log.error?.('x402 settlement outcome unknown', identity.key, String(error?.message ?? error));
    return jsonResponse(503, { error: 'settlement_unknown', payment: { charged: 'unknown' }, recovery: RECOVERY }, { 'retry-after': '300' });
  }
  if (!settled.success) {
    const reason = settled.errorReason ?? 'settlement_failed';
    if (String(reason).startsWith(UNKNOWN_SETTLEMENT) || AMBIGUOUS.test(`${reason} ${settled.errorMessage ?? ''}`)) {
      await setStatus('unknown', reason).catch(() => {});
      return jsonResponse(503, { error: 'settlement_unknown', payment: { charged: 'unknown' }, recovery: RECOVERY }, { 'retry-after': '300' });
    }
    await setStatus('failed', reason).catch(() => {});
    const r = settled.response ?? { status: 402, headers: {}, body: { error: 'settlement_failed' } };
    return new Response(JSON.stringify({ ...(r.body ?? {}), payment: { charged: false, reason } }), { status: r.status ?? 402, headers: { 'content-type': 'application/json; charset=utf-8', ...(r.headers ?? {}) } });
  }

  // Paid. The buyer gets the answer even if the record below cannot be written; the row then stays "settling", turns
  // "unknown" after SETTLING_TIMEOUT and is reconciled by an operator from the transaction hash logged here.
  const network = settled.network ?? paymentRequirements.network;
  try {
    await db.prepare("UPDATE x402_payments SET status = 'settled', tx_hash = ?, payer = COALESCE(?, payer), network = ?, error = NULL, replay_until = ?, updated_at = ? WHERE payment_key = ?")
      .bind(settled.transaction, settled.payer ?? null, network, now + REPLAY_SECONDS, now, identity.key).run();
  } catch (error) {
    log.error?.('x402 settled but not recorded', JSON.stringify({ payment_key: identity.key, tx: settled.transaction, network }), String(error?.message ?? error));
  }
  return paidResponse(answer, { charged: true, transaction: settled.transaction, network, replay_until: new Date((now + REPLAY_SECONDS) * 1000).toISOString() }, settled.headers);
}

// ---- Operator reconciliation (admin token): list payments needing attention, and resolve an unknown outcome from the
// chain (a block explorer: the USDC transfer of that authorisation to the receiving address). Resolving never charges anyone: "settled" makes the stored answer
// replayable to the buyer; "not_settled" lets the buyer's retry go through the normal verify-and-settle path.
export async function listPayments(db, status) {
  const rows = await db.prepare("SELECT payment_key, status, network, asset, amount_atomic, pay_to, payer, nonce, tx_hash, error, resolved_by, created_at, updated_at FROM x402_payments WHERE status = ? ORDER BY updated_at LIMIT 200").bind(status).all();
  return rows.results;
}

export async function resolvePayment({ db, key, outcome, txHash, now }) {
  const row = await db.prepare('SELECT * FROM x402_payments WHERE payment_key = ?').bind(key).first();
  if (!row) return { status: 404, error: 'payment_not_found' };
  const stuck = row.status === 'unknown' || (row.status === 'settling' && row.updated_at <= now - SETTLING_TIMEOUT);
  if (!stuck) return { status: 409, error: 'payment_not_unknown' };
  if (outcome === 'settled') {
    if (!/^0x[0-9a-fA-F]{64}$/.test(txHash ?? '')) return { status: 400, error: 'tx_hash_required' };
    await db.prepare("UPDATE x402_payments SET status = 'settled', tx_hash = ?, error = NULL, replay_until = ?, resolved_by = 'operator', updated_at = ? WHERE payment_key = ?").bind(txHash, now + REPLAY_SECONDS, now, key).run();
    return { status: 200, payment_key: key, outcome };
  }
  if (outcome === 'not_settled') {
    await db.prepare("UPDATE x402_payments SET status = 'failed', error = 'reconciled_not_settled', answer = NULL, resolved_by = 'operator', updated_at = ? WHERE payment_key = ?").bind(now, key).run();
    return { status: 200, payment_key: key, outcome };
  }
  return { status: 400, error: 'outcome_must_be_settled_or_not_settled' };
}

// Scheduled clean-up: settling rows that never finished become unknown (for reconciliation, never retried), and paid
// answers past their replay window are cleared (the payment record stays).
export async function cleanupPayments(db, now) {
  if (!(await paymentsTableExists(db))) return { unknown: 0, cleared: 0, skipped: 'x402_schema_missing' };
  const stale = await db.prepare("UPDATE x402_payments SET status = 'unknown', error = 'settling_timed_out', updated_at = ? WHERE status = 'settling' AND updated_at <= ?").bind(now, now - SETTLING_TIMEOUT).run();
  const cleared = await db.prepare("UPDATE x402_payments SET answer = NULL WHERE answer IS NOT NULL AND ((status = 'settled' AND replay_until < ?) OR status = 'failed')").bind(now).run();
  return { unknown: stale.meta?.changes ?? 0, cleared: cleared.meta?.changes ?? 0 };
}

// Free description of the paid route (no data): what it answers, its inputs and outputs, its price and its state.
export async function describeX402({ url, db, x }) {
  const readiness = await x402Readiness(x, db);
  const ready = readiness === 'ready';
  return {
    name: SERVICE.serviceName,
    endpoint: `${url.origin}${X402_PATH}`,
    method: 'GET',
    protocol: 'x402 v2 (exact scheme, USDC)',
    status: ready ? 'available' : 'not_available',
    reason: ready ? null : readiness,
    network: ready ? x.network : null,
    network_name: ready ? NETWORKS[x.network].name : null,
    asset: ready ? NETWORKS[x.network].usdc : null,
    price_usd: ready ? APPROVED_PRICE_USD : null,
    pay_to: ready ? getAddress(x.payTo) : null,
    description: SERVICE.description,
    limits: { max_cases: MAX_CASES, max_records: MAX_RECORDS },
    parameters: Object.fromEntries([...Object.entries(FILTERS), ['limit', `Cases to return, 1 to ${MAX_CASES}.`]]),
    rules: [
      'A malformed query is refused (400) before any payment is requested.',
      'A query with no matching case returns an empty answer and is not charged.',
      `Retrying with the same payment for the same query returns the same stored answer, without a second charge, for ${REPLAY_SECONDS / 3600} hours after settlement (then 410); the same payment cannot buy a different query. The payment authorisation works as a bearer receipt during that window.`,
      'If the settlement outcome is not known (for example a facilitator timeout), the answer says charged: "unknown", nothing more is charged, and the payment is reconciled; retry later with the same payment.',
      ...CAVEATS,
    ],
    input_example: INPUT_EXAMPLE,
    input_schema: INPUT_SCHEMA,
    output_schema: OUTPUT_SCHEMA,
    output_example: OUTPUT_EXAMPLE,
    subscription: 'Complete Deployments and Components data, with every record and field, is also available as a US$100 per year subscription at https://whyhumanoid.com/subscribe/.',
  };
}
