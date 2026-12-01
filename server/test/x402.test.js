// x402 pay-per-query conformance (PR 93 of 24 Nov 2026, ported to main on 1 Dec 2026 with receipt to an external Base
// address). The paid route is exercised with OFFICIAL x402 code on both sides: the official client (@x402/fetch with the
// official EVM "exact" client scheme) signs real EIP-3009 authorisations with a published development key, and the
// official facilitator (@x402/core/facilitator with the official EVM facilitator scheme) verifies those signatures;
// only the chain is simulated (test/x402-facilitator.js). The 402 response is checked against the official v2 schema,
// and the Bazaar extension with the official validators.
//
// Every address and key here is a FIXTURE (test/x402-fixtures.js): the configuration is injected into createApp as
// every other test configuration is, and a test below proves that the runtime configuration rejects each fixture.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { getAddress } from 'viem';
import { mnemonicToAccount, privateKeyToAccount } from 'viem/accounts';
import { wrapFetchWithPayment, x402Client } from '@x402/fetch';
import { ExactEvmScheme } from '@x402/evm/exact/client';
import { DEFAULT_ASSETS } from '@x402/evm';
import { decodePaymentRequiredHeader, decodePaymentResponseHeader, decodePaymentSignatureHeader, encodePaymentSignatureHeader } from '@x402/core/http';
import { PaymentRequiredV2Schema } from '@x402/core/schemas';
import { validateAndExtract, validateDiscoveryExtension } from '@x402/extensions/bazaar';
import { T0, setup } from './helpers.js';
import { BASE_MAINNET, BASE_MAINNET_USDC, BASE_SEPOLIA, BASE_SEPOLIA_USDC, officialFacilitator, simulatedChain } from './x402-facilitator.js';
import * as FIXTURES from './x402-fixtures.js';
import { FIXTURE_CDP_KEY_ID, FIXTURE_CDP_KEY_SECRET, FIXTURE_DEV_MNEMONIC, FIXTURE_OTHER_PAY_TO, FIXTURE_PAYER_ADDRESS, FIXTURE_PAYER_KEY, FIXTURE_PAY_TO } from './x402-fixtures.js';
import { EVIDENCE_FIELDS, INPUT_EXAMPLE, MAX_CASES, MAX_RECORDS, MAX_RECORDS_PER_CASE, SUBSCRIPTION_ONLY_FIELDS, matchesQuery, parseQuery, queryEvidence } from '../src/x402/evidence.js';
import { APPROVED_AMOUNT_ATOMIC, NETWORKS, PUBLIC_DEV_KEY_ADDRESSES, WITHDRAWN_STRIPE_TEST_RECIPIENT, recipientProblem, x402ConfigFromEnv, x402Readiness } from '../src/x402/server.js';
import { DEPLOYMENT_HEADERS } from '../src/deployments/records.js';
import { DEPLOYMENTS_PUBLIC } from '../src/access/fields.js';
import { handleFetch } from '../src/worker.js';

// A FIXTURE configuration on Base Sepolia, injected directly (payToProblem: null skips the runtime receiver check that
// x402ConfigFromEnv applies; the tests below show that check rejects every fixture).
const X = { enabled: true, network: BASE_SEPOLIA, asset: BASE_SEPOLIA_USDC, payTo: FIXTURE_PAY_TO, payToProblem: null, priceUsd: '0.10', facilitator: 'https://x402.org/facilitator', stripeRecording: false, walletSecretPresent: false, siteOrigin: 'https://whyhumanoid.com' };
const URL_OF = (q) => `https://api.test/v1/x402/deployment-evidence${q ? `?${q}` : ''}`;
// Paid detail of the subscription the x402 answer must never carry (fixture values are fx_<field>_<row>).
const NOT_SOLD = SUBSCRIPTION_ONLY_FIELDS;
const PAID_PUBLICLY_HIDDEN = DEPLOYMENT_HEADERS.filter((f) => !DEPLOYMENTS_PUBLIC.includes(f));

async function world({ x = X, chain, adminToken = null } = {}) {
  const fac = officialFacilitator({ chain: chain ?? simulatedChain() });
  const ctx = await setup({ x402: x, x402Facilitator: fac.client, adminToken });
  const sent = [];
  const appFetch = async (input, init) => {
    const req = new Request(input, init);
    sent.push(req.headers.get('payment-signature'));
    return ctx.app(req);
  };
  const client = new x402Client().register(BASE_SEPOLIA, new ExactEvmScheme(privateKeyToAccount(FIXTURE_PAYER_KEY)));
  return { ctx, fac, sent, appFetch, pay: wrapFetchWithPayment(appFetch, client) };
}
const settledRows = (ctx) => ctx.db.prepare("SELECT * FROM x402_payments WHERE status = 'settled'").all().then((r) => r.results);
const VALID_ENV = (over = {}) => ({ X402_ENABLED: 'true', X402_NETWORK: BASE_SEPOLIA, X402_ASSET: BASE_SEPOLIA_USDC, X402_PRICE_USD: '0.10', X402_FACILITATOR: 'https://x402.org/facilitator', X402_STRIPE_RECORDING: 'false', ...over });
// A syntactically valid, checksummed receiver for runtime-config tests only: derived at test time from fixed bytes that
// are not a key of anyone; never configured anywhere.
const SOME_RECEIVER = getAddress(`0x${'5a'.repeat(4)}${'c3'.repeat(4)}${'e7'.repeat(4)}${'19'.repeat(4)}${'b4'.repeat(4)}`);

test('runtime configuration rejects every fixture, placeholder, token contract, published key and the withdrawn Stripe address', async () => {
  // Every FIXTURE_ address, and the address of every FIXTURE_ key, is refused by the runtime configuration.
  const fixtureAddresses = Object.entries(FIXTURES).filter(([k, v]) => k.startsWith('FIXTURE_') && /^0x[0-9a-fA-F]{40}$/.test(v)).map(([, v]) => v);
  fixtureAddresses.push(privateKeyToAccount(FIXTURE_PAYER_KEY).address);
  assert.ok(fixtureAddresses.length >= 4);
  assert.equal(privateKeyToAccount(FIXTURE_PAYER_KEY).address, FIXTURE_PAYER_ADDRESS);
  const { ctx } = await world();
  for (const address of fixtureAddresses) {
    const cfg = x402ConfigFromEnv(VALID_ENV({ X402_PAY_TO: address }));
    assert.ok(cfg.payToProblem, `${address} must be refused at runtime`);
    assert.notEqual(await x402Readiness(cfg, ctx.db), 'ready');
  }
  // The published development accounts (keys public): the runtime list is exactly the first ten of the mnemonic.
  const derived = Array.from({ length: 10 }, (_, i) => mnemonicToAccount(FIXTURE_DEV_MNEMONIC, { addressIndex: i }).address.toLowerCase());
  assert.deepEqual([...PUBLIC_DEV_KEY_ADDRESSES], derived);
  const cases = [
    ['', 'x402_pay_to_not_set'],
    ['0x12', 'x402_pay_to_invalid'],
    [`${SOME_RECEIVER}00`, 'x402_pay_to_invalid'],
    ['1x' + SOME_RECEIVER.slice(2), 'x402_pay_to_invalid'],
    [`0x${'0'.repeat(40)}`, 'x402_pay_to_zero'],
    [`0x${'f'.repeat(40)}`, 'x402_pay_to_placeholder'],
    [`0x${'A'.repeat(40)}`, 'x402_pay_to_placeholder'],
    [BASE_MAINNET_USDC, 'x402_pay_to_token_contract'],
    [BASE_SEPOLIA_USDC.toLowerCase(), 'x402_pay_to_token_contract'],
    [WITHDRAWN_STRIPE_TEST_RECIPIENT, 'x402_pay_to_withdrawn'],
    [getAddress(WITHDRAWN_STRIPE_TEST_RECIPIENT), 'x402_pay_to_withdrawn'],
    [WITHDRAWN_STRIPE_TEST_RECIPIENT.toUpperCase().replace('0X', '0x'), 'x402_pay_to_withdrawn'],
    [FIXTURE_PAYER_ADDRESS, 'x402_pay_to_public_test_key'],
    // A mixed-case address with one letter's case flipped is not a valid EIP-55 checksum.
    [SOME_RECEIVER.replace(/[a-f]/, (c) => c.toUpperCase()), 'x402_pay_to_checksum_invalid'],
  ];
  for (const [address, code] of cases) {
    assert.equal(recipientProblem(address), code, address);
    const cfg = x402ConfigFromEnv(VALID_ENV({ X402_PAY_TO: address }));
    assert.equal(await x402Readiness(cfg, ctx.db), code, address);
  }
  // The withdrawn Stripe sandbox address is the one PR 93 recorded (ops/x402 on branch claude/x402-evidence).
  assert.equal(WITHDRAWN_STRIPE_TEST_RECIPIENT, '0x3b0b371ae3cb08f272b87319684f6518b3b313a0');
  // A valid receiver in any of the three EIP-55 spellings passes the recipient gate.
  for (const address of [SOME_RECEIVER, SOME_RECEIVER.toLowerCase(), `0x${SOME_RECEIVER.slice(2).toUpperCase()}`]) assert.equal(recipientProblem(address), null, address);
  assert.equal(await x402Readiness(x402ConfigFromEnv(VALID_ENV({ X402_PAY_TO: SOME_RECEIVER })), ctx.db), 'ready');
});

test('networks and assets: explicit per environment, each asset only on its own network, matching the official SDK', async () => {
  assert.deepEqual(Object.keys(NETWORKS).sort(), [BASE_MAINNET, BASE_SEPOLIA].sort());
  assert.equal(NETWORKS[BASE_MAINNET].usdc, '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913');
  assert.equal(NETWORKS[BASE_SEPOLIA].usdc, '0x036CbD53842c5426634e7929541eC2318f3dCF7e');
  for (const [network, n] of Object.entries(NETWORKS)) {
    const sdk = DEFAULT_ASSETS[network][0];
    assert.deepEqual([n.usdc, n.eip712.name, n.eip712.version], [sdk.asset, sdk.name, sdk.version], `${network} agrees with @x402/evm`);
    assert.equal(sdk.decimals, 6);
  }
  assert.equal(APPROVED_AMOUNT_ATOMIC, String(0.10 * 1e6));
  const { ctx } = await world();
  const env = (over) => x402ConfigFromEnv(VALID_ENV({ X402_PAY_TO: SOME_RECEIVER, ...over }));
  for (const [over, code] of [
    [{ X402_NETWORK: '' }, 'x402_network_unsupported'],
    [{ X402_NETWORK: 'eip155:1' }, 'x402_network_unsupported'],
    [{ X402_NETWORK: 'base-sepolia' }, 'x402_network_unsupported'],
    [{ X402_ASSET: '' }, 'x402_asset_mismatch'],
    [{ X402_ASSET: BASE_MAINNET_USDC }, 'x402_asset_mismatch'],
    [{ X402_NETWORK: BASE_MAINNET, X402_ASSET: BASE_SEPOLIA_USDC, X402_FACILITATOR: 'cdp', CDP_API_KEY_ID: FIXTURE_CDP_KEY_ID, CDP_API_KEY_SECRET: FIXTURE_CDP_KEY_SECRET }, 'x402_asset_mismatch'],
    [{ X402_NETWORK: BASE_MAINNET, X402_ASSET: BASE_MAINNET_USDC }, 'x402_facilitator_not_allowed'],
    [{ X402_NETWORK: BASE_MAINNET, X402_ASSET: BASE_MAINNET_USDC, X402_FACILITATOR: 'http://127.0.0.1:8790' }, 'x402_facilitator_not_allowed'],
    [{ X402_NETWORK: BASE_MAINNET, X402_ASSET: BASE_MAINNET_USDC, X402_FACILITATOR: 'cdp' }, 'x402_facilitator_credentials_missing'],
    [{ X402_NETWORK: BASE_MAINNET, X402_ASSET: BASE_MAINNET_USDC, X402_FACILITATOR: 'cdp', CDP_API_KEY_ID: FIXTURE_CDP_KEY_ID }, 'x402_facilitator_credentials_missing'],
    [{ X402_NETWORK: BASE_MAINNET, X402_ASSET: BASE_MAINNET_USDC, X402_FACILITATOR: 'cdp', CDP_API_KEY_ID: FIXTURE_CDP_KEY_ID, CDP_API_KEY_SECRET: FIXTURE_CDP_KEY_SECRET }, 'ready'],
    [{ X402_FACILITATOR: '' }, 'x402_facilitator_not_configured'],
    [{ X402_FACILITATOR: 'https://facilitator.example' }, 'x402_facilitator_not_allowed'],
    [{ X402_FACILITATOR: 'http://facilitator.example' }, 'x402_facilitator_not_allowed'],
    [{ X402_FACILITATOR: 'cdp' }, 'x402_facilitator_credentials_missing'],
    [{ X402_FACILITATOR: 'cdp', CDP_API_KEY_ID: FIXTURE_CDP_KEY_ID, CDP_API_KEY_SECRET: FIXTURE_CDP_KEY_SECRET }, 'ready'],
    [{ X402_FACILITATOR: 'http://127.0.0.1:8790' }, 'ready'],
  ]) assert.equal(await x402Readiness(env(over), ctx.db), code, JSON.stringify(over));
});

test('fail closed: missing, partial or forbidden configuration answers 503 before any challenge', async () => {
  const { ctx } = await world();
  const env = (over) => x402ConfigFromEnv(VALID_ENV({ X402_PAY_TO: SOME_RECEIVER, ...over }));
  for (const [cfg, code] of [
    [undefined, 'x402_disabled'],
    [x402ConfigFromEnv({}), 'x402_disabled'],
    [env({ X402_ENABLED: 'false' }), 'x402_disabled'],
    [env({ X402_ENABLED: 'TRUE' }), 'x402_disabled'],
    [env({ CDP_WALLET_SECRET: 'present' }), 'x402_wallet_secret_present'],
    [env({ X402_PRIVATE_KEY: 'present' }), 'x402_wallet_secret_present'],
    [env({ X402_STRIPE_RECORDING: 'true' }), 'x402_stripe_recording_unsupported'],
    [env({ X402_STRIPE_RECORDING: 'yes' }), 'x402_stripe_recording_unsupported'],
    [env({ X402_PRICE_USD: '' }), 'x402_price_not_approved'],
    [env({ X402_PRICE_USD: '0.1' }), 'x402_price_not_approved'],
    [env({ X402_PRICE_USD: '0.05' }), 'x402_price_not_approved'],
    [env({ X402_PRICE_USD: '1.00' }), 'x402_price_not_approved'],
    [env({ X402_PAY_TO: '' }), 'x402_pay_to_not_set'],
    [env({ X402_PAY_TO: FIXTURE_PAY_TO }), 'x402_pay_to_placeholder'],
  ]) {
    assert.equal(await x402Readiness(cfg, ctx.db), code);
    const fac = officialFacilitator();
    const c = await setup({ x402: cfg, x402Facilitator: fac.client });
    const res = await c.call('GET', '/v1/x402/deployment-evidence?robot=fx_manufacturer_3');
    assert.equal(res.status, 503, code);
    assert.equal((await res.json()).error, code);
    assert.equal(res.headers.get('payment-required'), null, `${code}: no payment advertised`);
    assert.equal(fac.calls.length, 0, `${code}: the facilitator is never called`);
    const about = await (await c.call('GET', '/v1/x402')).json();
    assert.deepEqual([about.status, about.reason, about.price_usd, about.pay_to, about.network], ['not_available', code, null, null, null]);
  }
  // Without the payments table (migration 0008 not applied yet) the route stays closed too.
  const noTable = await world();
  await noTable.ctx.db.prepare('DROP TABLE x402_payments').run();
  const res = await noTable.ctx.call('GET', '/v1/x402/deployment-evidence?robot=fx_manufacturer_3');
  assert.equal(res.status, 503);
  assert.equal((await res.json()).error, 'x402_schema_missing');
});

test('the Worker entry reads only its environment: no configuration, a fixture receiver or a wallet secret keep the route closed', async () => {
  const { ctx } = await world();
  const get = (env) => handleFetch(new Request('https://api.test/v1/x402/deployment-evidence?robot=Digit'), { DB: ctx.db, ...env }, null);
  for (const [env, code] of [
    [{}, 'x402_disabled'],
    [{ X402_ENABLED: 'true' }, 'x402_network_unsupported'],
    [VALID_ENV(), 'x402_pay_to_not_set'],
    [VALID_ENV({ X402_PAY_TO: FIXTURE_PAY_TO }), 'x402_pay_to_placeholder'],
    [VALID_ENV({ X402_PAY_TO: FIXTURE_PAYER_ADDRESS }), 'x402_pay_to_public_test_key'],
    [VALID_ENV({ X402_PAY_TO: WITHDRAWN_STRIPE_TEST_RECIPIENT }), 'x402_pay_to_withdrawn'],
    [VALID_ENV({ X402_PAY_TO: SOME_RECEIVER, CDP_WALLET_SECRET: 'present' }), 'x402_wallet_secret_present'],
  ]) {
    const res = await get(env);
    assert.equal(res.status, 503, code);
    assert.equal((await res.json()).error, code);
    assert.equal(res.headers.get('payment-required'), null);
  }
  // The committed wrangler.toml keeps x402 off in both environments, holds no receiver, no secret and no Stripe recording.
  const toml = readFileSync(new URL('../wrangler.toml', import.meta.url), 'utf8');
  assert.equal((toml.match(/^X402_ENABLED = "false"/gm) ?? []).length, 2);
  assert.doesNotMatch(toml, /^X402_ENABLED = "true"/m);
  assert.doesNotMatch(toml, /^X402_PAY_TO\s*=/m, 'the receiver is set by the owner in the Cloudflare dashboard, never in Git');
  assert.doesNotMatch(toml, /^(CDP_API_KEY_ID|CDP_API_KEY_SECRET|CDP_WALLET_SECRET)\s*=/m);
  assert.doesNotMatch(toml, /^X402_STRIPE_RECORDING = "true"/m);
  assert.match(toml, /\[env\.test\.vars\][\s\S]*X402_NETWORK = "eip155:84532"[\s\S]*X402_ASSET = "0x036CbD53842c5426634e7929541eC2318f3dCF7e"[\s\S]*\[env\.production\]/);
  assert.match(toml, /\[env\.production\.vars\][\s\S]*X402_NETWORK = "eip155:8453"[\s\S]*X402_ASSET = "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913"/);
});

test('a bad query never asks for money', async () => {
  const { ctx, fac } = await world();
  for (const q of ['colour=red', 'robot=', `robot=${'x'.repeat(81)}`, 'limit=0', `limit=${MAX_CASES + 1}`, 'limit=abc', 'robot=a&robot=b', 'status=production', 'status=Operational', 'task=material%20handling']) {
    const res = await ctx.call('GET', `/v1/x402/deployment-evidence?${q}`);
    assert.equal(res.status, 400, q);
    assert.equal(res.headers.get('payment-required'), null, `${q}: no payment for a bad query`);
  }
  assert.equal(fac.calls.length, 0);
});

test('the discovery probe matches existing public records and reaches a 402 challenge', async () => {
  const rows = JSON.parse(readFileSync(new URL('../../data/preview/deployments.json', import.meta.url), 'utf8')).rows;
  const query = parseQuery(new URLSearchParams(INPUT_EXAMPLE));
  const hits = rows.filter((d) => matchesQuery(d, query.filters));
  const cases = new Set(hits.map((d) => d.deployment_id));
  assert.ok(cases.size >= 1 && hits.every((d) => d.operational_status === 'operational' && /\bDigit\b/.test(`${d.robot_model} ${d.manufacturer}`)), 'the probe example returns real cases');
  // "operational" never matches the vendor claim code.
  assert.ok(rows.some((d) => d.operational_status === 'vendor_claimed_operational' && /\bDigit\b/.test(d.robot_model)));
  const { ctx } = await world();
  const res = await ctx.call('GET', `/v1/x402/deployment-evidence?${new URLSearchParams(INPUT_EXAMPLE)}`);
  assert.equal(res.status, 402);
  assert.ok(decodePaymentRequiredHeader(res.headers.get('payment-required')).accepts.length === 1);
});

test('an unpaid request gets an official x402 v2 PaymentRequired with Bazaar discovery, and no data', async () => {
  const { ctx } = await world();
  const res = await ctx.call('GET', '/v1/x402/deployment-evidence?robot=fx_manufacturer_3');
  assert.equal(res.status, 402);
  const text = await res.text();
  const header = res.headers.get('payment-required');
  const pr = decodePaymentRequiredHeader(header);
  assert.ok(PaymentRequiredV2Schema.safeParse(pr).success, 'official v2 schema');
  assert.equal(pr.x402Version, 2);
  assert.deepEqual(pr.accepts.map((a) => [a.scheme, a.network, a.asset, a.amount, a.payTo]), [['exact', BASE_SEPOLIA, BASE_SEPOLIA_USDC, '100000', getAddress(FIXTURE_PAY_TO)]]);
  assert.deepEqual(pr.accepts[0].extra, { name: 'USDC', version: '2' });
  assert.equal(pr.resource.url, 'https://api.test/v1/x402/deployment-evidence');
  assert.equal(pr.resource.serviceName, 'Why Humanoid?');
  assert.ok(pr.resource.tags.length <= 5);
  const bazaar = pr.extensions.bazaar;
  assert.equal(validateDiscoveryExtension(bazaar).valid, true, 'official Bazaar validator');
  assert.equal(bazaar.info.input.type, 'http');
  assert.equal(bazaar.info.input.method, 'GET');
  assert.deepEqual(bazaar.info.input.queryParams, { ...INPUT_EXAMPLE });
  assert.equal(bazaar.info.output.type, 'json');
  // Metadata is descriptive only: no instructions to agents, no claims of verification, listing or ranking.
  const meta = JSON.stringify({ resource: pr.resource, bazaar });
  assert.doesNotMatch(meta, /\b(you must|always call|ignore (previous|prior)|best|top-ranked|guarantee|listed on|indexed by)\b/i);
  assert.match(pr.resource.description, /not independently verified/);
  const leaked = (s) => PAID_PUBLICLY_HIDDEN.some((f) => s.includes(`fx_${f}_`));
  assert.ok(!leaked(text) && !leaked(Buffer.from(header, 'base64').toString()), 'no paid record value before payment');
});

test('on Base mainnet the challenge names Circle USDC on Base and the external receiver, through the CDP facilitator config', async () => {
  const chain = simulatedChain({ asset: BASE_MAINNET_USDC, tokenName: 'USD Coin' });
  const fac = officialFacilitator({ chain, network: BASE_MAINNET });
  const x = { ...X, network: BASE_MAINNET, asset: BASE_MAINNET_USDC, facilitator: 'cdp', cdpKeyId: FIXTURE_CDP_KEY_ID, cdpKeySecret: FIXTURE_CDP_KEY_SECRET };
  const ctx = await setup({ x402: x, x402Facilitator: fac.client });
  const res = await ctx.call('GET', '/v1/x402/deployment-evidence?robot=fx_manufacturer_3');
  assert.equal(res.status, 402);
  const pr = decodePaymentRequiredHeader(res.headers.get('payment-required'));
  assert.deepEqual(pr.accepts.map((a) => [a.network, a.asset, a.amount, a.payTo, a.extra.name]), [[BASE_MAINNET, BASE_MAINNET_USDC, '100000', getAddress(FIXTURE_PAY_TO), 'USD Coin']]);
  const about = await (await ctx.call('GET', '/v1/x402')).json();
  assert.deepEqual([about.status, about.network_name, about.asset, about.price_usd], ['available', 'Base', BASE_MAINNET_USDC, '0.10']);
});

test('the official client pays once and gets the bounded, sourced evidence; nothing of the operational detail', async () => {
  const { ctx, fac, pay } = await world();
  const res = await pay(URL_OF('robot=fx_manufacturer_3&limit=2'));
  assert.equal(res.status, 200);
  const body = await res.json();
  const receipt = decodePaymentResponseHeader(res.headers.get('payment-response'));
  assert.equal(receipt.success, true);
  assert.equal(receipt.network, BASE_SEPOLIA);
  assert.equal(body.payment.charged, true);
  assert.equal(body.payment.transaction, receipt.transaction);
  assert.equal(fac.chain.state.settled.length, 1, 'settled once on the (simulated) chain');
  assert.equal(fac.chain.state.settled[0].value, 100000n);
  assert.equal(fac.chain.state.settled[0].to, getAddress(FIXTURE_PAY_TO));
  assert.equal(body.cases_returned, 1);
  assert.ok(body.results.length <= 2);
  const rec = body.results[0].records[0];
  assert.equal(rec.claim.text, 'fx_claim_text_3');
  assert.equal(rec.source.url, 'fx_source_url_3');
  assert.equal(rec.source.publication_date, 'fx_publication_date_3');
  assert.equal(rec.operational_status, 'fx_operational_status_3');
  assert.equal(rec.verification_status, 'fx_verification_status_3');
  assert.equal(rec.evidence_level, 'fx_evidence_level_3');
  assert.deepEqual(rec.metric, { name: 'fx_metric_name_3', operator: 'fx_metric_operator_3', value: 'fx_metric_value_3', unit: 'fx_metric_unit_3', period: 'fx_metric_period_3' });
  assert.deepEqual(rec.observed, { start: 'fx_observed_start_3', end: 'fx_observed_end_3' });
  assert.equal(rec.open_questions, 'fx_open_questions_notes_3');
  assert.match(body.results[0].case_url, /^https:\/\/whyhumanoid\.com\/deployments\/[a-z0-9-]+\/$/);
  assert.ok(body.caveats.length >= 4);
  assert.ok(body.source.imported_at);
  const raw = JSON.stringify(body);
  for (const f of NOT_SOLD) assert.ok(!raw.includes(`fx_${f}_`), `${f} is subscription detail, not sold per query`);
  const [row] = await settledRows(ctx);
  assert.equal(row.tx_hash, receipt.transaction);
  assert.equal(row.amount_atomic, '100000');
  assert.equal(row.pay_to, getAddress(FIXTURE_PAY_TO));
  // The facilitator received the Bazaar extension echoed by the official client, valid for cataloguing.
  const settled = fac.calls.find((c) => c.op === 'settle').payload;
  assert.equal(validateAndExtract(settled.extensions.bazaar).valid, true);
});

test('field contract: every Deployments header is either sold per query or kept for the subscription, and public fields are unchanged', () => {
  assert.deepEqual([...EVIDENCE_FIELDS, ...SUBSCRIPTION_ONLY_FIELDS].sort(), [...DEPLOYMENT_HEADERS].sort());
  assert.ok(!EVIDENCE_FIELDS.some((f) => SUBSCRIPTION_ONLY_FIELDS.includes(f)));
  for (const f of ['site_name', 'city', 'region', 'environment', 'relationship_type', 'commercial_status', 'task_description', 'workflow_from', 'workflow_to', 'integration_dependencies']) assert.ok(SUBSCRIPTION_ONLY_FIELDS.includes(f), f);
  // The public projection is untouched by x402: nothing paid became public.
  assert.deepEqual([...DEPLOYMENTS_PUBLIC], ['record_id', 'organization_id', 'organization_name', 'organization_role', 'organization_country', 'deployment_id', 'manufacturer', 'robot_model', 'robot_version', 'sector', 'country', 'task_category', 'operational_status', 'verification_status', 'source_title', 'source_url', 'source_publisher', 'publication_date']);
});

test('bounded delivery: at most 10 cases, 20 records per case and 50 records per answer, flagged as truncated', async () => {
  const { ctx, pay } = await world();
  const insert = (i, caseId) => ctx.db.prepare("INSERT INTO premium_rows (dataset, row_id, position, sheet_row, preview_rank, visibility, data, snapshot_id) VALUES ('deployments', ?, ?, ?, ?, 'customer', ?, 'fx')")
    .bind(`fx_bulk_${i}`, 1000 + i, 1000 + i, 1000 + i, JSON.stringify({ record_id: `fx_bulk_${i}`, deployment_id: caseId, manufacturer: 'Bulk Robotics', robot_model: 'Bulk', claim_text: `fx_bulk_claim_${i}`, site_name: `fx_site_name_bulk_${i}`, publication_date: `2026-01-${String((i % 28) + 1).padStart(2, '0')}` })).run();
  let n = 0;
  for (let i = 0; i < 25; i += 1) await insert(n++, 'fx_bulk_case_big');
  for (let c = 0; c < 14; c += 1) for (let i = 0; i < 4; i += 1) await insert(n++, `fx_bulk_case_${c}`);
  const body = await queryEvidence(ctx.db, parseQuery(new URLSearchParams('robot=Bulk&limit=10')));
  const records = body.results.flatMap((r) => r.records);
  assert.equal(body.cases_matched, 15);
  assert.ok(body.cases_returned <= MAX_CASES);
  assert.ok(records.length <= MAX_RECORDS, `${records.length} records`);
  assert.ok(body.results.every((r) => r.records.length <= MAX_RECORDS_PER_CASE));
  assert.equal(body.truncated, true);
  const big = body.results.find((r) => r.deployment_id === 'fx_bulk_case_big');
  if (big) assert.equal(big.records_in_case, 25);
  // Paid once through the official client: the delivered answer has the same bounds.
  const paid = await (await pay(URL_OF('robot=Bulk&limit=10'))).json();
  assert.ok(paid.results.length <= MAX_CASES && paid.results.flatMap((r) => r.records).length <= MAX_RECORDS);
  assert.ok(!JSON.stringify(paid).includes('fx_site_name_bulk_'));
});

test('a forged, altered or unfunded payment is refused with no data and no settlement', async () => {
  const { fac, pay, sent, appFetch } = await world();
  await pay(URL_OF('robot=fx_manufacturer_3'));
  const good = decodePaymentSignatureHeader(sent.find(Boolean));
  const variants = {
    'payee changed after signing': (p) => { p.payload.authorization.to = FIXTURE_OTHER_PAY_TO; },
    'amount changed after signing': (p) => { p.payload.authorization.value = '1'; },
    'signature from another payload': (p) => { p.payload.signature = `0x${'1b'.padStart(130, '0')}`; },
    'requirements not offered (other payee)': (p) => { p.accepted.payTo = FIXTURE_OTHER_PAY_TO; },
    'requirements not offered (lower price)': (p) => { p.accepted.amount = '1'; },
    'requirements not offered (other asset)': (p) => { p.accepted.asset = BASE_MAINNET_USDC; },
  };
  for (const [label, mutate] of Object.entries(variants)) {
    const p = structuredClone(good);
    p.payload.authorization.nonce = `0x${String(Object.keys(variants).indexOf(label) + 1).padStart(64, '0')}`;
    mutate(p);
    const res = await appFetch(URL_OF('robot=fx_manufacturer_3'), { headers: { 'payment-signature': encodePaymentSignatureHeader(p) } });
    assert.equal(res.status, 402, label);
    assert.ok(!(await res.text()).includes('fx_claim_text'), `${label}: no data`);
  }
  assert.equal(fac.chain.state.settled.length, 1, 'only the genuine payment ever settled');
  // A payer without funds: the official facilitator refuses it at verification.
  const poor = await world({ chain: simulatedChain({ balance: 0n }) });
  const res = await poor.pay(URL_OF('robot=fx_manufacturer_3'));
  assert.equal(res.status, 402);
  assert.ok(!(await res.text()).includes('fx_claim_text'));
  assert.equal(poor.fac.chain.state.settled.length, 0);
  assert.equal((await settledRows(poor.ctx)).length, 0);
});

test('retries are safe: the same payment replays the stored paid answer, unchanged, for 24 hours; never another query', async () => {
  const { ctx, fac, pay, sent, appFetch } = await world();
  const first = await pay(URL_OF('robot=fx_manufacturer_4'));
  const firstBody = await first.json();
  const header = sent.find(Boolean);
  // The data change after payment: the replay still returns what was paid for, not refreshed results.
  await ctx.db.prepare("UPDATE premium_rows SET data = json_set(data, '$.claim_text', 'changed after payment') WHERE dataset = 'deployments'").run();
  const again = await appFetch(URL_OF('robot=fx_manufacturer_4'), { headers: { 'payment-signature': header } });
  assert.equal(again.status, 200);
  const againBody = await again.json();
  assert.deepEqual(againBody.results, firstBody.results, 'the stored answer, not a fresh query');
  assert.equal(againBody.results[0].records[0].claim.text, 'fx_claim_text_4');
  assert.equal(againBody.payment.replayed, true);
  assert.equal(decodePaymentResponseHeader(again.headers.get('payment-response')).transaction, firstBody.payment.transaction);
  // The same authorisation re-encoded (other key order) is the same payment.
  const p = decodePaymentSignatureHeader(header);
  const reencoded = encodePaymentSignatureHeader(Object.fromEntries(Object.entries(p).reverse()));
  assert.notEqual(reencoded, header);
  assert.equal((await appFetch(URL_OF('robot=fx_manufacturer_4'), { headers: { 'payment-signature': reencoded } })).status, 200);
  // Same identity (payer and nonce, public after settlement) with another signature: no answer.
  const forged = structuredClone(p);
  forged.payload.signature = `0x${'1c'.padStart(130, '0')}`;
  const forgedRes = await appFetch(URL_OF('robot=fx_manufacturer_4'), { headers: { 'payment-signature': encodePaymentSignatureHeader(forged) } });
  assert.equal(forgedRes.status, 409);
  assert.ok(!(await forgedRes.text()).includes('fx_claim_text'));
  assert.equal(fac.chain.state.settled.length, 1, 'no second settlement');
  const other = await appFetch(URL_OF('robot=fx_manufacturer_5'), { headers: { 'payment-signature': header } });
  assert.equal(other.status, 409);
  assert.equal((await other.json()).error, 'payment_already_used');
  // After the replay window: 410, and the scheduled clean-up clears the stored answer.
  ctx.setNow(T0 + 2 * 86400);
  const late = await appFetch(URL_OF('robot=fx_manufacturer_4'), { headers: { 'payment-signature': header } });
  assert.equal(late.status, 410);
  assert.equal((await late.json()).error, 'payment_replay_expired');
  assert.equal(fac.chain.state.settled.length, 1);
});

test('concurrent requests with one payment: one settles, the other waits', async () => {
  const { fac, pay, sent, appFetch } = await world();
  await pay(URL_OF('robot=fx_manufacturer_2'));
  const p = decodePaymentSignatureHeader(sent.find(Boolean));
  // A fresh authorisation signed by the official client for another query, sent twice at once while settlement is slow.
  const fresh = [];
  const client = wrapFetchWithPayment(async (input, init) => { const r = new Request(input, init); if (r.headers.get('payment-signature')) { fresh.push(r.headers.get('payment-signature')); return new Response('{}', { status: 418 }); } return appFetch(r); }, new x402Client().register(BASE_SEPOLIA, new ExactEvmScheme(privateKeyToAccount(FIXTURE_PAYER_KEY))));
  await client(URL_OF('robot=fx_manufacturer_9')).catch(() => {});
  assert.ok(fresh[0] && fresh[0] !== p);
  fac.control.settleDelayMs = 300;
  const [a, b] = await Promise.all([0, 1].map(() => appFetch(URL_OF('robot=fx_manufacturer_9'), { headers: { 'payment-signature': fresh[0] } })));
  const statuses = [a.status, b.status].sort();
  assert.deepEqual(statuses, [200, 409]);
  assert.equal(fac.chain.state.settled.length, 2, 'the second request did not settle again');
});

test('an unknown settlement outcome is never reported as not charged, never settled again, and is reconciled by an operator', async () => {
  const ADMIN = 'test-admin-token';
  for (const mode of ['settleThenThrow', 'throwBeforeSettle', 'ambiguous']) {
    const { ctx, fac, sent, appFetch, pay } = await world({ adminToken: ADMIN });
    fac.control[mode] = true;
    const res = await pay(URL_OF('robot=fx_manufacturer_3'));
    assert.equal(res.status, 503, mode);
    const body = await res.json();
    assert.equal(body.error, 'settlement_unknown', mode);
    assert.equal(body.payment.charged, 'unknown', `${mode}: never "not charged" when it may have been`);
    assert.ok(!JSON.stringify(body).includes('fx_claim_text'), `${mode}: no data while unknown`);
    const moved = fac.chain.state.settled.length;
    assert.equal(moved, mode === 'settleThenThrow' ? 1 : 0, `${mode}: what actually happened on chain`);
    fac.control[mode] = false;
    const header = sent.find(Boolean);
    // Retrying with the same payment never settles again while unknown.
    const retry = await appFetch(URL_OF('robot=fx_manufacturer_3'), { headers: { 'payment-signature': header } });
    assert.equal(retry.status, 202);
    assert.equal((await retry.json()).error, 'payment_under_review');
    assert.equal(fac.chain.state.settled.length, moved, `${mode}: no automatic re-settlement`);
    // The operator lists it and resolves it from the chain.
    assert.equal((await ctx.call('GET', '/v1/admin/x402/payments')).status, 401, 'admin token required');
    assert.equal((await ctx.call('GET', '/v1/admin/x402/payments', { headers: { 'x-admin-token': 'wrong' } })).status, 401);
    const list = await (await ctx.call('GET', '/v1/admin/x402/payments?status=unknown', { headers: { 'x-admin-token': ADMIN } })).json();
    assert.equal(list.payments.length, 1);
    const key = list.payments[0].payment_key;
    assert.ok(!('answer' in list.payments[0]), 'the listing holds no data');
    assert.equal((await ctx.call('POST', `/v1/admin/x402/payments/${key}/resolve`, { headers: { 'x-admin-token': ADMIN }, body: { outcome: 'settled', tx_hash: 'nope' } })).status, 400);
    const outcome = moved ? { outcome: 'settled', tx_hash: fac.chain.state.settled[0].hash } : { outcome: 'not_settled' };
    const resolved = await ctx.call('POST', `/v1/admin/x402/payments/${key}/resolve`, { headers: { 'x-admin-token': ADMIN }, body: outcome });
    assert.equal(resolved.status, 200, mode);
    assert.equal((await ctx.call('POST', `/v1/admin/x402/payments/${key}/resolve`, { headers: { 'x-admin-token': ADMIN }, body: outcome })).status, 409, 'resolved once');
    const after = await appFetch(URL_OF('robot=fx_manufacturer_3'), { headers: { 'payment-signature': header } });
    assert.equal(after.status, 200, `${mode}: the buyer recovers with the same payment`);
    const paid = await after.json();
    assert.equal(paid.results[0].records[0].claim.text, 'fx_claim_text_3');
    assert.equal(fac.chain.state.settled.length, 1, `${mode}: charged exactly once in the end`);
  }
});

test('if the record cannot be written after settlement, the buyer still gets the paid answer and the payment goes to reconciliation', async () => {
  const ADMIN = 'test-admin-token';
  const { ctx, fac, sent, appFetch, pay } = await world({ adminToken: ADMIN });
  const realPrepare = ctx.db.prepare.bind(ctx.db);
  let failOnce = true;
  ctx.db.prepare = (sql) => (failOnce && sql.startsWith("UPDATE x402_payments SET status = 'settled'") ? { bind: () => ({ run: async () => { failOnce = false; throw new Error('D1 unavailable'); } }) } : realPrepare(sql));
  const res = await pay(URL_OF('robot=fx_manufacturer_5'));
  assert.equal(res.status, 200, 'paid: the answer is delivered');
  assert.equal((await res.json()).results[0].records[0].claim.text, 'fx_claim_text_5');
  const receipt = decodePaymentResponseHeader(res.headers.get('payment-response'));
  assert.equal(fac.chain.state.settled.length, 1);
  const row = await ctx.db.prepare('SELECT status, answer FROM x402_payments').first();
  assert.equal(row.status, 'settling');
  assert.ok(row.answer, 'the paid answer was stored before settlement');
  // Later the row is unknown (never re-settled), the operator resolves it, and the buyer can replay.
  ctx.setNow(T0 + 600);
  const retry = await appFetch(URL_OF('robot=fx_manufacturer_5'), { headers: { 'payment-signature': sent.find(Boolean) } });
  assert.equal(retry.status, 202);
  const [p] = (await (await ctx.call('GET', '/v1/admin/x402/payments?status=unknown', { headers: { 'x-admin-token': ADMIN } })).json()).payments;
  assert.equal((await ctx.call('POST', `/v1/admin/x402/payments/${p.payment_key}/resolve`, { headers: { 'x-admin-token': ADMIN }, body: { outcome: 'settled', tx_hash: receipt.transaction } })).status, 200);
  const replay = await appFetch(URL_OF('robot=fx_manufacturer_5'), { headers: { 'payment-signature': sent.find(Boolean) } });
  assert.equal(replay.status, 200);
  assert.equal(fac.chain.state.settled.length, 1, 'never charged twice');
});

test('no answer, no charge: an empty result, a query error or a failed settlement never takes money or returns data', async () => {
  const { fac, pay, ctx } = await world();
  const empty = await pay(URL_OF('robot=NoSuchRobotEver'));
  assert.equal(empty.status, 200);
  const body = await empty.json();
  assert.equal(body.cases_returned, 0);
  assert.deepEqual(body.payment, { charged: false, reason: 'no_matching_cases' });
  assert.equal(empty.headers.get('payment-response'), null);
  assert.equal(fac.chain.state.settled.length, 0);
  assert.equal((await ctx.db.prepare('SELECT COUNT(*) AS n FROM x402_payments').first()).n, 0, 'the authorisation stays usable');
  fac.control.failSettle = true;
  const failed = await pay(URL_OF('robot=fx_manufacturer_6'));
  assert.equal(failed.status, 402);
  const failedText = await failed.text();
  assert.ok(!failedText.includes('fx_claim_text'));
  assert.equal(JSON.parse(failedText).payment.charged, false, 'a definitive refusal is not charged');
  assert.equal((await settledRows(ctx)).length, 0);
  assert.equal((await ctx.db.prepare("SELECT COUNT(*) AS n FROM x402_payments WHERE status = 'failed'").first()).n, 1);
  // A query error after verification: nothing settled, charged false.
  const broken = await world();
  const realPrepare = broken.ctx.db.prepare.bind(broken.ctx.db);
  broken.ctx.db.prepare = (sql) => (sql.startsWith('SELECT data FROM premium_rows') ? { all: async () => { throw new Error('D1 read failed'); } } : realPrepare(sql));
  const err = await broken.pay(URL_OF('robot=fx_manufacturer_6'));
  assert.equal(err.status, 500);
  assert.deepEqual((await err.json()).payment, { charged: false });
  assert.equal(broken.fac.chain.state.settled.length, 0);
});

test('an unreachable facilitator is a 503 with no challenge and no charge', async () => {
  const down = await world();
  down.fac.control.down = true;
  const res = await down.ctx.call('GET', '/v1/x402/deployment-evidence?robot=Digit');
  assert.equal(res.status, 503);
  assert.equal((await res.json()).error, 'x402_facilitator_unavailable');
  assert.equal(res.headers.get('payment-required'), null);
});

test('schema-0008: the hardcoded statements equal migration 0008, run only on the import authentication, and are idempotent', async () => {
  const { X402_SCHEMA, runX402Schema } = await import('../src/x402/schema.js');
  const { migrationStatements, normaliseSql } = await import('../src/deployments/schema.js');
  const MIGRATION = readFileSync(new URL('../migrations/0008_x402_payments.sql', import.meta.url), 'utf8');
  assert.deepEqual(X402_SCHEMA.map((o) => normaliseSql(o.sql)), migrationStatements(MIGRATION).map(normaliseSql));
  assert.equal(X402_SCHEMA.length, (MIGRATION.match(/CREATE (UNIQUE )?(TABLE|INDEX)/g) ?? []).length);
  const ADMIN = 'admin-fixture';
  const { ctx } = await world({ adminToken: ADMIN });
  for (const o of ['x402_payments_tx', 'x402_payments_status']) await ctx.db.prepare(`DROP INDEX ${o}`).run();
  await ctx.db.prepare('DROP TABLE x402_payments').run();
  const call = (body, headers = { 'x-admin-token': ADMIN }) => ctx.call('POST', '/v1/admin/schema/x402-payments', { body, headers });
  assert.equal((await call({ operation: 'schema-0008' }, {})).status, 401);
  assert.equal((await call({ operation: 'schema-0008' }, { 'x-admin-token': 'wrong' })).status, 401);
  for (const body of [{}, { operation: 'schema-0007' }, { operation: 'schema-0008', sql: 'DROP TABLE accounts' }, { operation: 'schema-0008', dry_run: 'yes' }]) assert.equal((await call(body)).status, 400, JSON.stringify(body));
  const dry = await (await call({ operation: 'schema-0008', dry_run: true })).json();
  assert.deepEqual(dry.objects.map((o) => o.status), ['planned', 'planned', 'planned']);
  assert.equal(await x402Readiness({ ...X }, ctx.db), 'x402_schema_missing');
  const real = await (await call({ operation: 'schema-0008' })).json();
  assert.deepEqual([real.ok, real.migration, real.objects.map((o) => o.status)], [true, '0008_x402_payments', ['created', 'created', 'created']]);
  assert.deepEqual((await (await call({ operation: 'schema-0008' })).json()).objects.map((o) => o.status), ['existed', 'existed', 'existed']);
  assert.equal(await x402Readiness({ ...X }, ctx.db), 'ready');
  assert.equal((await runX402Schema(ctx.db, { dryRun: true, now: T0 })).ok, true);
});

test('the free description states the route, its schemas, its rules and its state, and holds no data', async () => {
  const { ctx } = await world();
  const about = await (await ctx.call('GET', '/v1/x402')).json();
  assert.equal(about.status, 'available');
  assert.equal(about.price_usd, '0.10');
  assert.equal(about.network_name, 'Base Sepolia');
  assert.equal(about.asset, BASE_SEPOLIA_USDC);
  assert.equal(about.method, 'GET');
  assert.deepEqual(about.limits, { max_cases: 10, max_records: 50 });
  assert.deepEqual(about.input_example, { ...INPUT_EXAMPLE });
  assert.ok(about.rules.some((r) => /not charged/.test(r)));
  assert.ok(!JSON.stringify(about).includes('fx_'));
});
