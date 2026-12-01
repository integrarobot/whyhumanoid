#!/usr/bin/env node
// x402 in the real Workers runtime (PR 93 of 24 Nov 2026; rewritten for Miniflare 4 on 1 Dec 2026). Runs the BUILT
// production bundle (dist/worker.dashboard.js, the file that is deployed) in workerd through Miniflare, with a local D1,
// WITHOUT the nodejs_compat flag (as the deployed Workers run, deploy/prebuilt.toml), and checks the x402 route:
//   1. no configuration at all: 503 and no challenge;
//   2. FIXTURE receivers, the withdrawn Stripe address, a disallowed facilitator, missing facilitator secrets and a
//      wallet secret in the environment: 503 and no challenge;
//   3. a complete Base Sepolia configuration: the free description, 400 before payment for a bad query, a 402 with the
//      official v2 PaymentRequired and a valid Bazaar extension for the discovery probe, and no data before payment;
//   4. the official client pays (FIXTURE payer key, simulated chain): 200 with PAYMENT-RESPONSE, settled once; a replay
//      with the same payment is answered without a second settlement; D1 holds one settled payment.
// Verification and settlement go to the official x402 facilitator code (test/x402-facilitator.js) over a simulated
// chain, served through Miniflare's outbound handler on a loopback URL. No Cloudflare account, no network, no funds.
//
// The runtime refuses every FIXTURE receiver (step 2 proves it inside workerd), so step 3 uses a receiver generated at
// random for this run only: 20 random bytes, for which no key exists, never stored or configured anywhere, on a
// simulated chain.
//
//   node scripts/build-dashboard.mjs <esbuild 0.27.7>
//   node scripts/x402-workerd-check.mjs [--miniflare <directory holding node_modules/miniflare>] [--compat <date>]
//
// Prints one line per check and exits 1 on any failure.

import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { generateKeyPairSync, randomBytes } from 'node:crypto';
import { importJWK, jwtVerify } from 'jose';
import { getAddress } from 'viem';
import { privateKeyToAccount } from 'viem/accounts';
import { wrapFetchWithPayment, x402Client } from '@x402/fetch';
import { ExactEvmScheme } from '@x402/evm/exact/client';
import { decodePaymentRequiredHeader, decodePaymentResponseHeader } from '@x402/core/http';
import { PaymentRequiredV2Schema } from '@x402/core/schemas';
import { validateDiscoveryExtension } from '@x402/extensions/bazaar';
import { BASE_SEPOLIA, BASE_SEPOLIA_USDC, officialFacilitator } from '../test/x402-facilitator.js';
import { FIXTURE_OTHER_PAY_TO, FIXTURE_PAYER_ADDRESS, FIXTURE_PAYER_KEY, FIXTURE_PAY_TO } from '../test/x402-fixtures.js';
import { INPUT_EXAMPLE } from '../src/x402/evidence.js';

const here = fileURLToPath(new URL('..', import.meta.url));
const arg = (n) => (process.argv.includes(n) ? process.argv[process.argv.indexOf(n) + 1] : null);
const mfDir = arg('--miniflare');
const requireFrom = createRequire(mfDir ? join(mfDir, 'package.json') : join(here, 'package.json'));
const { Miniflare } = await import(pathToFileURL(requireFrom.resolve('miniflare')).href);
// The deployed Workers use 2026-11-13; Miniflare's workerd may support an earlier maximum. Flags: none, as deployed.
const COMPAT = arg('--compat') ?? '2026-08-06';
const FACILITATOR = 'http://127.0.0.1:8790';
const PILOT_AMOUNT = '100000'; // USD 0.10 in USDC atomic units (6 decimals)
const MIGRATIONS = ['0001_init.sql', '0002_relations.sql', '0003_search.sql', '0004_report_orders.sql', '0005_report_orders_one_pending.sql', '0006_report_requests.sql', '0007_deployment_history.sql', '0008_x402_payments.sql'];
const BUNDLE = readFileSync(join(here, 'dist/worker.dashboard.js'), 'utf8');
const randomReceiver = () => getAddress(`0x${randomBytes(20).toString('hex')}`);

const results = [];
const check = (ok, label) => { results.push([ok, label]); console.log(`${ok ? 'ok  ' : 'FAIL'} ${label}`); };

const fac = officialFacilitator();
// An Ed25519 key generated for this run only, in the format of a CDP API key secret (base64 of seed and public key). It
// authenticates nowhere: the CDP facilitator URL is answered by the simulated facilitator below, which checks each JWT.
const cdpKey = generateKeyPairSync('ed25519');
const cdpJwk = cdpKey.privateKey.export({ format: 'jwk' });
const CDP_SECRET = Buffer.concat([Buffer.from(cdpJwk.d, 'base64url'), Buffer.from(cdpJwk.x, 'base64url')]).toString('base64');
const CDP_ID = 'fixture-cdp-key-id';
const CDP_URL = 'https://api.cdp.coinbase.com/platform/v2/x402';
const cdpAuth = { ok: 0, bad: 0 };
async function outbound(request) {
  const url = new URL(request.url);
  if (url.href.startsWith(`${CDP_URL}/`)) {
    // The CDP facilitator as the Worker calls it: every call must carry a valid EdDSA JWT for that exact method and path.
    try {
      const jwt = (request.headers.get('authorization') ?? '').replace(/^Bearer /, '');
      const { payload, protectedHeader } = await jwtVerify(jwt, await importJWK({ kty: 'OKP', crv: 'Ed25519', x: cdpJwk.x }, 'EdDSA'), { issuer: 'cdp', subject: CDP_ID });
      if (protectedHeader.kid !== CDP_ID || payload.uris?.[0] !== `${request.method} ${url.host}${url.pathname}` || !request.headers.get('correlation-context')) throw new Error('claims');
      cdpAuth.ok += 1;
    } catch {
      cdpAuth.bad += 1;
      return Response.json({ error: 'unauthorized' }, { status: 401 });
    }
  } else if (url.origin !== FACILITATOR) return new Response('blocked in the check', { status: 599 });
  const body = request.method === 'POST' ? await request.json() : {};
  try {
    if (url.pathname.endsWith('/supported')) return Response.json(await fac.client.getSupported());
    if (url.pathname.endsWith('/verify')) return Response.json(await fac.client.verify(body.paymentPayload, body.paymentRequirements));
    if (url.pathname.endsWith('/settle')) return Response.json(await fac.client.settle(body.paymentPayload, body.paymentRequirements));
  } catch (e) {
    return Response.json({ error: String(e?.message ?? e) }, { status: 500 });
  }
  return new Response('{}', { status: 404 });
}

async function worker(bindings) {
  const mf = new Miniflare({
    // The module listed explicitly: the bundle holds one non-literal dynamic import (the optional paywall of
    // @x402/core, caught when absent), which Miniflare's module scanner would otherwise refuse.
    modules: [{ type: 'ESModule', path: join(here, 'dist/worker.dashboard.js'), contents: BUNDLE }],
    compatibilityDate: COMPAT,
    compatibilityFlags: [],
    d1Databases: ['DB'],
    bindings,
    outboundService: outbound,
  });
  const db = await mf.getD1Database('DB');
  for (const m of MIGRATIONS) {
    const sql = readFileSync(join(here, 'migrations', m), 'utf8').split('\n').map((l) => l.replace(/--.*$/, '')).join('\n');
    for (const stmt of sql.split(';').map((s) => s.trim()).filter(Boolean)) await db.prepare(stmt).run();
  }
  const row = (i, extra) => JSON.stringify({ record_id: `fx_record_${i}`, deployment_id: `fx_case_${i}`, organization_name: `Example Org ${i}`, manufacturer: 'Example Robotics', robot_model: 'Digit', operational_status: 'operational', claim_text: `Example claim ${i}`, source_url: `https://example.com/${i}`, publication_date: `2026-0${i}-01`, site_name: `Example Site ${i}`, ...extra });
  for (const i of [1, 2, 3]) await db.prepare("INSERT INTO premium_rows (dataset, row_id, position, sheet_row, preview_rank, visibility, data, snapshot_id) VALUES ('deployments', ?, ?, ?, ?, 'customer', ?, 'check')").bind(`fx_record_${i}`, i, i + 1, i, row(i, i === 3 ? { operational_status: 'pilot' } : {})).run();
  await db.prepare("INSERT INTO import_runs (id, started_at, finished_at, status) VALUES ('check', 1, 1764000000, 'succeeded')").run();
  return { mf, db, get: (path, init) => mf.dispatchFetch(`https://api.check${path}`, init) };
}

const BASE = { X402_ENABLED: 'true', X402_NETWORK: BASE_SEPOLIA, X402_ASSET: BASE_SEPOLIA_USDC, X402_PRICE_USD: '0.10', X402_FACILITATOR: FACILITATOR, X402_STRIPE_RECORDING: 'false' };
const PROBE = `/v1/x402/deployment-evidence?${new URLSearchParams(INPUT_EXAMPLE)}`;

// 1 and 2: fail closed, inside workerd, before any challenge.
for (const [label, bindings, code] of [
  ['no configuration', {}, 'x402_disabled'],
  ['FIXTURE_PAY_TO as receiver', { ...BASE, X402_PAY_TO: FIXTURE_PAY_TO }, 'x402_pay_to_placeholder'],
  ['FIXTURE_OTHER_PAY_TO as receiver', { ...BASE, X402_PAY_TO: FIXTURE_OTHER_PAY_TO }, 'x402_pay_to_placeholder'],
  ['FIXTURE_PAYER_ADDRESS (published key) as receiver', { ...BASE, X402_PAY_TO: FIXTURE_PAYER_ADDRESS }, 'x402_pay_to_public_test_key'],
  ['withdrawn Stripe sandbox address as receiver', { ...BASE, X402_PAY_TO: '0x3b0b371ae3cb08f272b87319684f6518b3b313a0' }, 'x402_pay_to_withdrawn'],
  ['Base mainnet with the public test facilitator', { ...BASE, X402_NETWORK: 'eip155:8453', X402_ASSET: '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913', X402_FACILITATOR: 'https://x402.org/facilitator', X402_PAY_TO: randomReceiver() }, 'x402_facilitator_not_allowed'],
  ['CDP facilitator without its secrets', { ...BASE, X402_FACILITATOR: 'cdp', X402_PAY_TO: randomReceiver() }, 'x402_facilitator_credentials_missing'],
  ['a wallet secret on the Worker', { ...BASE, X402_PAY_TO: randomReceiver(), CDP_WALLET_SECRET: 'present-for-the-check' }, 'x402_wallet_secret_present'],
]) {
  const w = await worker(bindings);
  try {
    const res = await w.get(PROBE);
    const body = await res.json().catch(() => ({}));
    check(res.status === 503 && body.error === code && !res.headers.get('payment-required'), `${label}: ${res.status} ${body.error ?? ''}, no challenge`);
  } finally {
    await w.mf.dispose();
  }
}
check(fac.calls.length === 0, 'the facilitator was never called while closed');

// 3 and 4: a complete Base Sepolia configuration with a receiver generated for this run.
const receiver = randomReceiver();
const w = await worker({ ...BASE, X402_PAY_TO: receiver });
try {
  const about = await (await w.get('/v1/x402')).json();
  check(about.status === 'available' && about.network_name === 'Base Sepolia' && about.price_usd === '0.10' && about.asset === BASE_SEPOLIA_USDC, `free description: ${about.status} ${about.reason ?? ''}`);
  check((await w.get('/v1/x402/deployment-evidence?colour=red')).status === 400, 'a bad query is refused before any payment');
  check((await w.get('/v1/x402/deployment-evidence?status=production')).status === 400, 'an unknown status code is refused before any payment');
  const unpaid = await w.get(PROBE);
  const pr = unpaid.status === 402 ? decodePaymentRequiredHeader(unpaid.headers.get('payment-required')) : null;
  check(Boolean(pr) && PaymentRequiredV2Schema.safeParse(pr).success, `the discovery probe (${new URLSearchParams(INPUT_EXAMPLE)}) gets 402 with an official v2 PaymentRequired (${unpaid.status})`);
  const a = pr?.accepts?.[0];
  check(Boolean(a) && pr.accepts.length === 1 && a.amount === PILOT_AMOUNT && a.network === BASE_SEPOLIA && a.asset === BASE_SEPOLIA_USDC && a.payTo === receiver, `PAYMENT-REQUIRED: ${a?.amount} atomic units of ${a?.asset} on ${a?.network} to the configured receiver`);
  check(Boolean(pr) && validateDiscoveryExtension(pr.extensions?.bazaar).valid, 'the Bazaar extension passes the official validator');
  check(!(await unpaid.text()).includes('Example claim'), 'no data before payment');
  const sent = [];
  const pay = wrapFetchWithPayment(async (input, init) => { const r = new Request(input, init); sent.push(r.headers.get('payment-signature')); return w.mf.dispatchFetch(r.url, { headers: Object.fromEntries(r.headers) }); }, new x402Client().register(BASE_SEPOLIA, new ExactEvmScheme(privateKeyToAccount(FIXTURE_PAYER_KEY))));
  const paid = await pay(`https://api.check${PROBE}`);
  const body = paid.status === 200 ? await paid.json() : null;
  const receipt = paid.headers.get('payment-response') ? decodePaymentResponseHeader(paid.headers.get('payment-response')) : null;
  check(paid.status === 200 && body?.cases_returned === 2 && body.results.every((r) => r.records.every((x) => x.operational_status === 'operational')), `the official client pays and gets the matching evidence (${paid.status}, ${body?.cases_returned} cases)`);
  check(receipt?.success === true && receipt.network === BASE_SEPOLIA, 'PAYMENT-RESPONSE reports the settlement');
  check(Boolean(body) && !JSON.stringify(body).includes('Example Site'), 'subscription detail (site) is not sold per query');
  check(fac.chain.state.settled.length === 1 && fac.chain.state.settled[0].value === 100000n && fac.chain.state.settled[0].to === receiver, 'settled exactly once, USD 0.10 to the receiver');
  const replay = await w.get(PROBE, { headers: { 'payment-signature': sent.find(Boolean) } });
  check(replay.status === 200 && fac.chain.state.settled.length === 1, 'a replay is answered without a second settlement');
  const rows = (await w.db.prepare('SELECT status, amount_atomic, pay_to FROM x402_payments').all()).results;
  check(rows.length === 1 && rows[0].status === 'settled' && rows[0].amount_atomic === PILOT_AMOUNT && rows[0].pay_to === receiver, `D1 holds one settled payment (${rows.length} row)`);
} finally {
  await w.mf.dispose();
}
// 5: the same payment flow through the authenticated CDP facilitator config (X402_FACILITATOR = "cdp"), in workerd
// without nodejs_compat: every verify, settle and supported call is signed (server/src/x402/cdp-auth.js).
const settledBefore = fac.chain.state.settled.length;
const receiver2 = randomReceiver();
const c = await worker({ ...BASE, X402_FACILITATOR: 'cdp', CDP_API_KEY_ID: CDP_ID, CDP_API_KEY_SECRET: CDP_SECRET, X402_PAY_TO: receiver2 });
try {
  const unpaid = await c.get(PROBE);
  check(unpaid.status === 402 && decodePaymentRequiredHeader(unpaid.headers.get('payment-required')).accepts[0].payTo === receiver2, `CDP facilitator config: 402 challenge (${unpaid.status})`);
  const pay = wrapFetchWithPayment(async (input, init) => { const r = new Request(input, init); return c.mf.dispatchFetch(r.url, { headers: Object.fromEntries(r.headers) }); }, new x402Client().register(BASE_SEPOLIA, new ExactEvmScheme(privateKeyToAccount(FIXTURE_PAYER_KEY))));
  const paid = await pay(`https://api.check${PROBE}`);
  check(paid.status === 200 && fac.chain.state.settled.length === settledBefore + 1 && fac.chain.state.settled.at(-1).to === receiver2, `CDP facilitator config: paid and settled once to the receiver (${paid.status})`);
  check(cdpAuth.ok >= 3 && cdpAuth.bad === 0, `CDP facilitator config: every call signed with a valid JWT for its method and path (${cdpAuth.ok} signed, ${cdpAuth.bad} refused)`);
} finally {
  await c.mf.dispose();
}

const failed = results.filter(([ok]) => !ok);
console.log(failed.length ? `x402 workerd check FAILED (${failed.length} of ${results.length})` : `x402 workerd check passed: ${results.length} checks in workerd (compatibility date ${COMPAT}, no flags) with the built bundle.`);
process.exit(failed.length ? 1 : 0);
