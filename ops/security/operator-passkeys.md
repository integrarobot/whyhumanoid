# Operator passkeys (security CY-07)

Operational note. No code, hash or credential of any environment is written here or anywhere in Git.

## What protects the operator queue

Every `/v1/ops/*` route needs, together:

1. the browser session cookie (`__Host-wh_session`, CY-06) of an address in `OPERATOR_EMAILS`. A Bearer session, an API
   key or `ADMIN_TOKEN` never opens the queue;
2. a WebAuthn passkey assertion with user verification, made in that same browser session less than 12 hours ago;
3. for every change (request review decisions, order status and delivery, email resends, adding or removing a passkey),
   an assertion less than 5 minutes old.

The relying party is the app's host (`whyhumanoid.com` from `PREMIUM_URL`; the TEST Worker's own host on TEST). Challenges
are random, stored only as SHA-256, bound to purpose, account, session and generation, valid 5 minutes and consumed once.
Without `OPERATOR_ENROLL_CODE_SHA256`, or with a value that is not a SHA-256 hex digest, the queue is closed.

## First enrollment (bootstrap)

1. The owner generates a random code on their own machine (for example `openssl rand -base64 32`) and keeps it. It is
   never sent in chat, email, Git or a report.
2. The SHA-256 of the code, in lowercase hex, is stored as the Worker secret `OPERATOR_ENROLL_CODE_SHA256` (TEST first,
   then production). Only the hash leaves the owner's machine.
3. The owner signs in at whyhumanoid.com/app/ with the operator address, opens `#ops`, enters the code and registers a
   passkey with user verification (Touch ID, Windows Hello or a security key).
4. The code works once per generation: the first successful registration claims it inside the same transaction that
   stores the passkey; a concurrent or later attempt fails. The queue then asks for the passkey.
5. Right away, the owner registers a second passkey as a backup (it needs a fresh assertion of the first).

Until step 3 the queue is closed, so the Worker deployment that enables this is scheduled when the owner can enroll.

## Removing a passkey

Needs a fresh assertion, never leaves zero passkeys, and ends every earlier assertion of the operator.

## Recovery

If every passkey is lost, the owner generates a new code and replaces `OPERATOR_ENROLL_CODE_SHA256` with its hash. That
starts a new generation: every passkey and assertion of the previous generation stops counting, and the new code
enrolls one passkey as in the first enrollment. Setting a Worker secret needs the Cloudflare account, so recovery is as
protected as the account itself.

## Not changed here

The import control path keeps its GitHub OIDC authentication. Its inactive `ADMIN_TOKEN` compatibility path stays in the
code for now, with no secret configured on TEST or production; its removal is a separate decision.

## Checks

- `cd server && node --no-warnings --test test/operator-mfa.test.js` (software authenticator, keys generated per run).
- `tools/verify-operator-passkey.mjs` against local staging with Chromium's virtual authenticator (instructions in the
  file header; a throwaway code per run).
