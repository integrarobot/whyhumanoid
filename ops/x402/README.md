# x402 deployment evidence on Base with an external receiver

State on 1 Dec 2026: prepared and tested; NOT deployed, NOT enabled. `X402_ENABLED = "false"` in both environments
(`server/wrangler.toml`). Nothing is advertised or charged until every gate below passes.

This replaces the Stripe route of PR 93 (branch `claude/x402-evidence`, head `a718c42`), which stopped on 25 Nov 2026:
Stripe does not offer Stablecoins and Crypto to this account. PR 93 stays open as a draft, as the historical record. No
other Stripe account is to be created; Stripe plays no part in this route.

## What it sells

`GET /v1/x402/deployment-evidence`: one structured deployment-evidence query for USD 0.10 (the price Javier approved on
25 Nov 2026), paid with the x402 protocol (v2, `exact` scheme) in USDC on Base. Without an account or a subscription.

- At most 10 cases, 20 records per case and 50 records per answer.
- For each record: claim as its source states it, operational and verification status, legacy evidence code, confidence,
  observation dates, metric, source (title, URL, publisher, role, type, publication and access dates) and open questions.
- Never the subscription's operational detail: site, city, region, environment, relationship and commercial status,
  task id and description, workflow, integration dependencies, source id, language
  (`SUBSCRIPTION_ONLY_FIELDS` in `server/src/x402/evidence.js`; a test checks every Deployments header is classified).
- The public field contract (`server/src/access/fields.js`) and the access matrix are unchanged. The subscription
  (US$100 per year) and the custom reports are unchanged.
- `GET /v1/x402` is the free description (parameters, schemas, rules, state). It holds no data.

Discovery probe: `?robot=Digit&status=operational&limit=3`. On 1 Dec 2026 it matches two cases of the public listing
(`data/preview/deployments.json`; checked in `server/test/x402.test.js`).

## Gates (server/src/x402/server.js, `x402Readiness`)

Any failure answers `503` with the reason and no `PAYMENT-REQUIRED`, before any 402 challenge and before the facilitator
is called:

| Reason | Condition |
|---|---|
| `x402_disabled` | `X402_ENABLED` is not exactly `true` |
| `x402_wallet_secret_present` | `CDP_WALLET_SECRET`, `X402_PRIVATE_KEY`, `X402_WALLET_PRIVATE_KEY`, `WALLET_PRIVATE_KEY`, `PRIVATE_KEY`, `MNEMONIC` or `SEED_PHRASE` is set on the Worker |
| `x402_stripe_recording_unsupported` | `X402_STRIPE_RECORDING` is anything but empty or `false` |
| `x402_network_unsupported` | `X402_NETWORK` is not `eip155:8453` (Base) or `eip155:84532` (Base Sepolia) |
| `x402_asset_mismatch` | `X402_ASSET` is not the USDC of that network |
| `x402_price_not_approved` | `X402_PRICE_USD` is not exactly `0.10` |
| `x402_pay_to_*` | `X402_PAY_TO` missing, not `0x` + 40 hex, bad EIP-55 checksum in mixed case, zero, one repeated digit (placeholder), a USDC contract of either network, one of the ten published Hardhat/Anvil development accounts, or the withdrawn Stripe sandbox address of PR 93 (`0x3b0b371ae3cb08f272b87319684f6518b3b313a0`) |
| `x402_facilitator_*` | Base mainnet: only `cdp`, with both `CDP_API_KEY_ID` and `CDP_API_KEY_SECRET`. Base Sepolia: `cdp` with both secrets, `https://x402.org/facilitator`, or a loopback URL for local checks |
| `x402_schema_missing` | the `x402_payments` table of migration 0008 does not exist |
| `data_not_imported` | no Deployments rows in D1 |

Network and asset, explicit per environment:

| Environment | `X402_NETWORK` | `X402_ASSET` |
|---|---|---|
| TEST | `eip155:84532` (Base Sepolia) | `0x036CbD53842c5426634e7929541eC2318f3dCF7e` (Circle test USDC) |
| PROD | `eip155:8453` (Base) | `0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913` (Circle USDC) |

The addresses agree with the official SDK's asset table (`@x402/evm` `DEFAULT_ASSETS`, checked by the tests). On
1 Dec 2026 Circle's page (developers.circle.com) and the CDP documentation (docs.cdp.coinbase.com) were blocked by this
session's network policy, so they were not read again here; the values are those of PR 93 and the SDK.

The challenge always carries the explicit asset, the amount `100000` (USD 0.10 in USDC atomic units) and the checksummed
receiver; nothing is left to SDK defaults, and the verified requirements are checked again before settlement.

## Configuration contract

Plain variables, reviewed in `server/wrangler.toml`: `X402_ENABLED`, `X402_NETWORK`, `X402_ASSET`, `X402_PRICE_USD`,
`X402_FACILITATOR`, `X402_STRIPE_RECORDING`. The deployed Workers keep their dashboard variables (`--keep-vars`,
`server/deploy/prebuilt.toml` carries none), so these are set in the dashboard to the values Git records, and a change
goes through a PR first. Until they are set, the route answers `x402_disabled`.

Set by the owner in the Cloudflare dashboard as **secrets** (Workers & Pages, the Worker, Settings, Variables and
Secrets, type Secret), never in Git, in chat or in a closure note. A secret survives `wrangler deploy` and
`versions upload --keep-vars`:

| Name | What | Who |
|---|---|---|
| `X402_PAY_TO` | The public Base address that receives USDC, controlled by Javier (an address only: no key, no recovery phrase) | Javier |
| `CDP_API_KEY_ID` | CDP Secret API key id, used only to authenticate verify, settle and supported with the CDP facilitator | Javier or Codex, on Javier's CDP account |
| `CDP_API_KEY_SECRET` | Its secret (Ed25519 base64, or EC PEM) | idem |

Never on the Worker: a wallet private key, a recovery phrase, `CDP_WALLET_SECRET`. The facilitator credentials do not
control the receiving address and cannot move funds from it. Their presence closes the route.

The Worker bundle runs without `nodejs_compat` (as deployed, `server/deploy/prebuilt.toml`): Node's `url` is replaced at
build time by `server/src/x402/url-shim.js`, and the CDP facilitator requests are signed by
`server/src/x402/cdp-auth.js` (same JWT as the official signer, without `Buffer`; compared field by field in
`server/test/x402-cdp-auth.test.js`).

## Deployment sequence

Each step is done by the person named. The agents create no wallet, hold no key and make no payment.

1. **Review and merge** this PR (Codex review, Javier's decision). CI green.
2. **Build and deploy** the reviewed bundles (Codex, `ops/worker-deploy.md`, Wrangler versions path): TEST first, then
   PROD. The bundles grow from about 1.15 MB to about 2.4 MB (about 0.56 MB gzip) with the x402 packages.
   With `X402_ENABLED = "false"` nothing changes for users; check `GET /v1/x402` answers `not_available` with
   `x402_disabled`, and `GET /v1/x402/deployment-evidence` answers 503 without `PAYMENT-REQUIRED`.
3. **Schema** (Codex), per environment, TEST first: the import workflow with `operation=schema-0008`, `dry_run=true`
   first (it reports `planned`), then `dry_run=false` (`created`, and `existed` on a rerun). It creates only the table
   and two indexes of `server/migrations/0008_x402_payments.sql`.
4. **TEST configuration** (owner, dashboard): secret `X402_PAY_TO` = Javier's public receiving address (it may be the
   same address on Base Sepolia). Facilitator: the public `https://x402.org/facilitator` from `wrangler.toml`, or `cdp`
   with the two CDP secrets to test the production facilitator path on Sepolia.
5. **TEST enable** (PR changing TEST `X402_ENABLED` to `"true"`; then Codex sets the TEST dashboard variables to the
   values of `wrangler.toml`): `GET /v1/x402` says `available`,
   Base Sepolia, USD 0.10, the asset and the receiver. An unpaid probe gets 402 with one requirement:
   `eip155:84532`, `0x036CbD53842c5426634e7929541eC2318f3dCF7e`, `100000`, the receiver.
6. **TEST payment** (Javier, with his own test wallet and Base Sepolia test USDC; the user signs, never an agent): one
   paid probe with an x402 client. Check the 200 answer and its `PAYMENT-RESPONSE`, the Base Sepolia transaction to the
   receiver for 0.10 test USDC, one `settled` row in `GET /v1/admin/x402/payments?status=settled` (admin token), and
   that a replay with the same payment returns the same answer without a second transfer.
7. **PROD configuration** (owner, dashboard): secrets `X402_PAY_TO` (mainnet receiver), `CDP_API_KEY_ID`,
   `CDP_API_KEY_SECRET`. `wrangler.toml` already names `eip155:8453`, Circle USDC, `0.10` and `cdp`.
8. **PROD enable** (Javier's decision; PR changing PROD `X402_ENABLED` to `"true"`; then Codex sets the PROD dashboard
   variables to the values of `wrangler.toml`). Check the
   description and an unpaid 402 as in step 5, with `eip155:8453` and `0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913`.
9. **PROD payment** (Javier, real USDC, his decision): one paid probe through the CDP facilitator.

To close the route at any time: `X402_ENABLED = "false"` (or remove a secret). Paid answers already stored stay in D1
until their replay window ends.

## Listing: what proves what

A 402 response, a testnet payment or a passing local check is not a listing. Per the CDP Bazaar guide (as read for
PR 93; not re-read on 1 Dec 2026 because the host was blocked), indexing is triggered when a paid call with the
discovery extension is settled through the CDP facilitator. Confirm, separately and in this order:

1. **Paid settlement observed**: the PROD transaction on Base (block explorer) from the payer to `X402_PAY_TO` for
   0.10 USDC, the matching `settled` row, and the `PAYMENT-RESPONSE` the client received.
2. **Bazaar indexing observed**: the CDP discovery merchant lookup,
   `GET https://api.cdp.coinbase.com/platform/v2/x402/discovery/merchant?payTo=<X402_PAY_TO>`, lists the resource
   `https://whyhumanoid-premium.javier-198.workers.dev/v1/x402/deployment-evidence` (or the production API origin then
   in use) with price 100000, network `eip155:8453` and that `payTo`. The unfiltered `.../discovery/resources` listing
   is not proof.
3. **Agentic Market visibility observed**: the service appears there, checked by a person.

Until all three are observed, the pilot is deployed at most, not listed.

## Operating it

- Unknown settlement outcomes (`charged: "unknown"`, status `unknown`): `GET /v1/admin/x402/payments?status=unknown` and
  `POST /v1/admin/x402/payments/<payment_key>/resolve` with `{"outcome":"settled","tx_hash":"0x..."}` or
  `{"outcome":"not_settled"}` (header `x-admin-token`). Decide from the chain: the USDC transfer of that authorisation
  to the receiver. Never settle again by hand and never charge again.
- Settlements stuck for more than 3 minutes are treated as unknown; stored answers are cleared after their 24-hour
  replay window (on the admin listing, or on the scheduled run if a cron is ever configured).

## Remaining blockers (1 Dec 2026)

1. Javier: the public receiving address (`X402_PAY_TO`) for TEST and for PROD.
2. Javier or Codex on Javier's CDP account: a CDP Secret API key (`CDP_API_KEY_ID`, `CDP_API_KEY_SECRET`) for the CDP
   facilitator; required on PROD, optional on TEST.
3. Codex: review, deploy (TEST then PROD), the `schema-0008` operation, the dashboard variables, and the PRs that
   switch `X402_ENABLED`.
4. Javier: the user-signed Base Sepolia test payment, and the decision to enable PROD and make the first real payment.

## Checks

```bash
cd server && npm ci && npm test                       # includes test/x402.test.js and test/x402-cdp-auth.test.js
node scripts/build-dashboard.mjs <esbuild 0.27.7>     # the production bundle
node scripts/x402-workerd-check.mjs --miniflare <dir with miniflare 4>   # the bundle in workerd, no nodejs_compat
```

The workerd check runs the fail-closed cases with FIXTURE receivers (refused at runtime by design), then the paid flow
with a receiver generated at random for the run (no key exists for it), with the official client and the official
facilitator over a simulated chain, and the same flow through the CDP facilitator config with a throwaway Ed25519 key.
These are local checks; they do not show that payments work on a real network.
