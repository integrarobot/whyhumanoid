# Integrarobot community gift

Javier approved this on 3 December 2026: 12 months from activation, no card, no automatic paid renewal. The shared invitation is https://whyhumanoid.com/community/. The page is intentionally outside navigation and the sitemap and has noindex. Forwarding it grants no access to an address outside the private list.

## Rights and activation

`COMMUNITY_ACCESS_EMAILS` is a private per-environment Worker secret with exact, normalized addresses. An absent/empty secret grants nobody. Do not reuse `INTERNAL_ACCESS_EMAILS`, publish the list, place emails in URLs, subscribe anyone to a newsletter or create Stripe subscriptions.

The existing magic-link sign-in verifies the address. The email link returns to the fixed `/community/` destination. A click verifies sign-in (opening a link alone does not consume it); a second explicit action activates the gift. The private `community_grants` table records the first activation and 12 UTC calendar months later, clamping 29 February to 28 February. Concurrent/repeated claims use the same unique account key and cannot extend the dates. Removal from the private list denies gift access on the next request. Re-adding an address preserves the original dates; expiry cannot be restarted. A stored `revoked_at` also prevents reactivation.

`accessOf` applies the normal data-subscription rights to a live community gift, with source `community`; it grants no operator privileges, professional report or access to another person's Planner. Existing paid subscriptions take precedence and keep their contract and renewal untouched. The invitation page explicitly warns an existing subscriber. A redundant new subscription checkout is blocked while the gift is the active source. A paid subscription's billing portal remains available. At expiry, access follows any separate live paid subscription, otherwise the free catalogue remains available. Gift activation sends no email beyond the requested sign-in email.

## Rollout

1. Review the branch and exact head, run server tests, community integration/browser checks, public-data/CSP guards and the regular site/app builds. Use a PR with green CI. The existing agent integration test imports `tools/test-community.mjs`, so no workflow permission change is required.
2. Build reviewed TEST and production Worker bundles with `server/scripts/build-dashboard.mjs`, following `ops/worker-deploy.md`. Preserve active runtime, bindings and existing secrets, with `--keep-vars`. Check for concurrent deployments. Eligibility remains empty until Javier supplies the 44 addresses.
3. Deploy TEST first and verify it, then production. Verify the public page, new script, anonymous activation refusal and account/API regressions. Confirm from the active Worker version that no eligibility secret is present before declaring the list empty.
4. The first explicit authenticated activation by an exact invited email initializes only the fixed additive table of migration 0013 (`CREATE TABLE IF NOT EXISTS`). No member can supply SQL or identifiers. Non-invited requests cannot create it. Missing schema grants no rights before that activation; ordinary accounts and paid/internal subscriptions continue working. Concurrent activations are idempotent. No workbook import, broader OAuth scope or workflow modification is needed.
5. The optional schema-only route `POST /v1/admin/schema/community-access` accepts exactly `{ "operation": "schema-0013", "dry_run": true|false }`, with the existing import OIDC/admin authentication. This route can pre-initialize the table or return private eligibility count/digest where those credentials are available; it is not exposed as a new workflow operation.
6. Close the delivery after deployment evidence. No real addresses are enrolled by deploying code or initializing the table.

## Enrol the addresses later

Keep the original list outside Git. One address per line or a JSON array is accepted. The tool rejects invalid entries, normalizes and deduplicates, prints only counts/digest and never changes production by itself.

```bash
node tools/community-invitations.mjs --from /private/path/community-emails.txt
node tools/community-invitations.mjs --from /private/path/community-emails.txt --out /private/path/community-secret.json
```

The output must be a new file outside this repository; it is written with mode 0600. Validate the expected unique count (44 once Javier supplies the list). Use the private JSON as `--secrets-file` with a reviewed Worker version upload, preserving other bindings/secrets and following the same TEST-before-production deployment procedure. Do not use `wrangler deploy` with guessed vars or print the secret. Compare the uploaded bindings before activation. Do not include real addresses in a command argument, PR, log or delivery closeout.

Where existing import/admin credentials are available, call the optional schema route with `operation=schema-0013` and `dry_run=true` after updating eligibility. Its authenticated-only response includes `eligibility.count` and `eligibility.sha256` of the sorted normalized addresses joined by a newline. Compare both to the preparation summary; no address is returned. Existing gift dates are never rewritten by updating the secret. To remove an invitation, prepare the remaining complete list and deploy the replacement secret, then verify the digest/count. Keep an intentionally revoked address excluded on future imports.

Send the shared link only after enrolment/readback and an authorized end-to-end check. A prepared invite or static page is not evidence that the actual 44 people are enrolled or that invitations were sent.
