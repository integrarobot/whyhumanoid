# Why Humanoid? Daily: signup (double opt-in)

Javier, 2 Dec 2026. A weekday email briefing on humanoid robots and physical AI, planned for Monday to Friday at 14:00
(Europe/Madrid). This stage covers **only the signup**: the form on `/news/`, private consent records in D1, the real
confirmation email with a one-time token, and adding confirmed subscribers to the Resend sending list, with a
dedicated retry trigger. It does not create, schedule or send briefings and does not import existing contacts.

## Flow

1. `/news/` opens, after its heading, with **Get Why Humanoid? Daily** (`tools/daily-signup-view.mjs`, styles in
   `assets/daily-preview.css`, script `assets/daily-signup.js`), above the illustrative sample and the archive. One
   email field, a required consent checkbox (never pre-ticked) whose label is `CONSENT_TEXT`, a hidden
   `consent_version`, a hidden honeypot `website` and a link to `/privacy/`.
2. The form posts to the site's own origin, `POST /v1/newsletter/subscribe` (`whyhumanoid.com/v1/*` is routed to the
   Worker), so it stays inside the enforced CSP (`form-action 'self'`, `connect-src 'self'`). With JavaScript it sends
   JSON and answers in a live region; without it, the browser posts `application/x-www-form-urlencoded` and gets a
   303 to `/news/check-your-inbox/` (errors: a short static page with fixed text).
3. The Worker (`server/src/newsletter/service.js`) checks the origin, the 2 KB body, the honeypot, `consent === true`
   and the current `CONSENT_VERSION`, the address, then the budgets. It writes a `pending` row with the SHA-256 of a new
   32-byte token (48-hour expiry) and emails `https://whyhumanoid.com/news/confirm/#t=<token>` through the existing
   transactional mailer (`RESEND_API_KEY`, `EMAIL_FROM`). The answer is always the same `202 {ok:true,status:'check_inbox'}`
   (or the 303), whether the address is new, pending or already confirmed. A confirmed address is never downgraded:
   it gets a neutral note with the public PDF link and no new confirmation token.
4. `/news/confirm/` (noindex, `<meta name="referrer" content="no-referrer">`, `assets/daily-confirm.js`) reads the
   token from the `#fragment`, removes it from the address bar at once, and posts it to `POST /v1/newsletter/confirm`
   only when the reader presses **Confirm subscription** (link scanners confirm nothing). One atomic `UPDATE ...
   RETURNING` confirms a pending, unexpired token, clears it, and keeps its hash as `confirmed_token_sha256` until the
   original 48-hour expiry. The Worker answers right after that D1 step (`list_pending`, or `list_not_connected` when
   the provider is not configured) and runs the provider sync in the background (`ctx.waitUntil`).
5. Posting a used link again (a lost answer, a second click) returns a generic `200 {status:'already_confirmed'}`, with
   no email and no state change, until the original expiry; after that, and for unknown or expired links, a generic
   `400 {error:'link_invalid_or_expired'}`. The page's request gives up after 20 seconds and then says truthfully that
   it cannot tell whether the confirmation went through, and that pressing again is safe.
6. The dedicated retry trigger (`NEWSLETTER_RETRY_CRON`, every 15 minutes) runs only `retryNewsletterSync`: it deletes
   expired unconfirmed requests with their consent events, stale leases and expired confirmed-token hashes, then syncs
   a bounded batch (25) of confirmed rows that are not final. It never sends email.

Unsubscribing is the provider's: every briefing must carry Resend's unsubscribe link.

## Records (private D1, migration `server/migrations/0009_newsletter.sql`, one file, not applied anywhere yet)

- `newsletter_subscribers`, key `(email, list)`, list `daily_en`: `status` pending or confirmed, `consent_version`,
  `consent_text_sha256`, `source` (`news_page` or `news_page_form`), `requested_at`, `confirmed_at`, `token_sha256`
  (unique, cleared on confirmation), `token_expires_at`, `confirmed_token_sha256` (unique) and
  `confirmed_token_expires_at`, `provider_contact_id`, `provider_status`, `provider_write_attempted_at`,
  `provider_checked_at`, `provider_error` (short code only, never a response body), `updated_at`.
- `provider_status`: `not_synced`; `synced`; `provider_unsubscribed` (global opt-out at Resend, final, never written
  to); `sync_failed` (nothing that could subscribe was attempted, retried in full); `create_unconfirmed` and
  `topic_unconfirmed` (a create or topic opt-in was sent without a clear success, from then on only read);
  `provider_topic_not_opted_in` (final: the reading did not show the topic opted in; needs fresh consent and is never
  reactivated automatically); `not_configured`.
- `newsletter_consent_events`: `requested`, `confirmed` and provider outcome changes with time and consent version,
  keyed by the SHA-256 of the normalised address (pseudonymous, not anonymous). No plaintext address.
- `newsletter_provider_leases`: the per-address writer lease (SHA-256 key, owner token, expiry); a row exists only
  while a sync runs or until an abandoned lease expires.
- Never in Git, logs, public JSON or exports.

Retention (stated the same way on `/privacy/`): a request that is never confirmed expires after 48 hours and is then
deleted together with its consent events (by the next signup or the next retry run, so within minutes once the
trigger is active). The consent events of a confirmed subscription are kept as proof of consent while the subscription
exists and as long as needed to show that consent was given; no shorter period has been decided. A deletion request
to the support address removes the row and the events for `sha256(email)` (manually in D1 today), and the contact at
Resend.

Consent: `server/src/newsletter/consent.js` holds `CONSENT_VERSION` (`2026-12-02.1`), the exact `CONSENT_TEXT` and its
SHA-256. The site generator prints the same constant as the checkbox label. A wording change needs a new version and
hash (`server/test/newsletter.test.js`).

## Budgets (`usage_counters`, namespace `newsletter:`, hashed window keys)

- Signup: 10 per network per hour (429); 3 emails per address per day (silent: same 202, no new token, so the latest
  link keeps working); and a service-wide daily cap of signup emails (confirmation links and the already-confirmed
  note), `NEWSLETTER_CONFIRMATION_DAILY_CAP`, default **40** (429 when reached).
- Confirmation: 30 attempts per network per hour.
- The confirmation emails share Resend's free transactional quota (100 a day) with the sign-in links, so the default
  leaves room for sign-in. The provider enforces the real quota; the cap is a safety margin, not a promise of free
  capacity, and no capacity is advertised in product copy.
- Errors `newsletter_rate_limited` are not the API key fair-use message.

The no-JavaScript form: under the site's `Referrer-Policy: no-referrer`, browsers send `Origin: null` on a form
navigation, so that path also accepts `Sec-Fetch-Site: same-origin` on a request addressed to an allowed origin. The
JSON and confirmation routes need an allowed `Origin`.

## Configuration (Worker environment only)

| Name | Kind | Use |
|---|---|---|
| `RESEND_API_KEY`, `EMAIL_FROM` | existing secret / variable | confirmation emails (unchanged transactional mailer) |
| `NEWSLETTER_RESEND_API_KEY` | secret | Resend Contacts calls only |
| `NEWSLETTER_SEGMENT_ID` | variable | segment of confirmed subscribers |
| `NEWSLETTER_TOPIC_ID` | variable | topic each confirmed subscriber opts in to |
| `NEWSLETTER_CONFIRMATION_DAILY_CAP` | variable, optional | daily cap of signup emails (default 40) |
| `SITE_ORIGIN` | existing variable | origin of the confirmation link |
| cron `*/15 * * * *` | trigger (`NEWSLETTER_RETRY_CRON` in `server/src/worker.js`) | newsletter retry only |

Without all three `NEWSLETTER_RESEND_*`/`_SEGMENT_ID`/`_TOPIC_ID` values, nothing is called and confirmations are
recorded as `not_configured`. Codex provisions the real values for TEST and production; real ids and keys never go in
Git, `wrangler.toml`, docs or tests (tests use obviously fake ids). Both real topics have
`default_subscription = opt_out`, so the confirmed opt-in sets `subscription: 'opt_in'` explicitly, and an absent
topic reads the same as `opt_out`.

## Resend Contacts contract and sync rules

Verified against the official docs on 2 Dec 2026; Codex re-verifies with a controlled owner signup before production.
Base `https://api.resend.com`, `Authorization: Bearer NEWSLETTER_RESEND_API_KEY`; never the deprecated `/audiences`.

1. `GET /contacts/{email}`: lookup, the first call of every attempt.
2. `POST /contacts` `{email, unsubscribed: false, segments: [{id}], topics: [{id, subscription: 'opt_in'}]}`.
3. `POST /contacts/{contact_id}/segments/{segment_id}`: an existing contact joins the segment.
4. `PATCH /contacts/{contact_id}/topics`: the body is a top-level JSON array `[{id, subscription: 'opt_in'}]`.
5. `GET /contacts/{contact_id}/topics?limit=100`: the contact's topic subscriptions, read back.

**`POST /contacts` is an upsert** (Codex's live probe with a synthetic address, nothing sent, 2 Dec 2026): a duplicate
create answers 201, and it resets an existing contact's global opt-out to `unsubscribed: false`, even when the field is
left out. The verified API documents no create-only or conditional create. A topic PATCH whose answer is lost may still
have been applied. So `syncSubscriber` (`server/src/newsletter/service.js`) follows these rules:

- Everything runs under a per-address lease in D1 (`newsletter_provider_leases`, owner token, 120-second expiry), taken
  with one atomic upsert that succeeds only when no unexpired lease exists and released by its owner. A writer that
  cannot take it gets `busy` and leaves the row for the retry. Under the lease the row is read again.
- Every attempt starts with the GET. A non-404 GET answer (4xx, 5xx, timeout, network) writes nothing.
- A contact with the global opt-out (`unsubscribed: true`) is only read: `provider_unsubscribed`, no POST or PATCH, ever.
- Before the create or the topic PATCH, the row is marked durably (`provider_write_attempted_at`, state
  `create_unconfirmed` or `topic_unconfirmed`). Only a clear success then counts as `synced`.
- A blind create (after an explicit 404) or a blind topic opt-in is allowed only on the first attempt, with no prior
  mark. Once a mark exists, every later attempt **only reads**: the contact (global flag) and its topics. Topic
  `opt_in`: `synced`. Anything else (opt_out, absent, unknown, or the contact gone): `provider_topic_not_opted_in`,
  final, needs fresh consent. A rejected write (for example a 422 from a wrong segment id) is treated the same way;
  an operator who has checked the contact at Resend may clear the mark in D1 to allow one fresh attempt.
- The segment add is not a consent write (broadcasts reach the topic's opted-in contacts), so it runs before the mark;
  if it fails the row stays `sync_failed` and is retried in full.
- **Confirmed-subscriber sync is the only code that creates contacts.** The future daily publishing CLI, and any other
  tool, must never create, upsert or re-import contacts.

Limits, stated plainly: the lease serialises this service's own writers only. It is not a provider-level atomic
guarantee and cannot stop another integration or the Resend dashboard from creating or changing the contact between
our GET and POST. Single-writer assumption: the dedicated `NEWSLETTER_RESEND_API_KEY` is the only Contacts API writer
on the account; the account's other two keys only send. If that ever changes, this design has to be reviewed first.
Opt-outs of other lists' topics are never touched.

## Retry trigger

`server/wrangler.toml` lists one cron, `*/15 * * * *`, in both environments. `runScheduled` in `server/src/worker.js`
dispatches on it: that cron runs **only** the bounded newsletter retry, never the reports outbox or an import. Every
other trigger keeps its earlier behaviour exactly (the outbox on every trigger, the import only on `IMPORT_CRON`;
`server/test/scheduled.test.js`). Do not set `IMPORT_CRON` to the same expression. This retry is separate from the
14:00 briefing, which the provider will schedule.

## Verification and rollout for Codex

1. `cd server && npm test` (includes `test/newsletter.test.js` and `test/scheduled.test.js`),
   `node tools/build-pages.mjs --check`, `node tools/check-csp.mjs`, `node --no-warnings --test tools/test-daily-preview.mjs`,
   `cd tools && node verify-editorial.mjs`.
2. TEST Worker only:
   - apply the migration: `npx wrangler d1 migrations apply whyhumanoid-premium-test --remote --env test`;
   - deploy (the deploy carries the cron; with dashboard deploys, also add the Cron Trigger `*/15 * * * *` under the
     Worker's Settings, Triggers, and check that no other cron is listed);
   - set the three `NEWSLETTER_*` values (and the cap if a value other than 40 is wanted);
   - controlled owner signup: the confirmation email arrives; the link confirms once and a second press says "already
     confirmed"; the contact appears in the segment with the topic opted in; a contact unsubscribed at Resend stays
     unsubscribed after a new signup and confirmation (no POST or PATCH to it in the Resend logs);
   - after 15 minutes, the Worker logs show the newsletter cron ran and no outbox or import run came from it.
3. Production, only after acceptance and in this order: `npx wrangler d1 migrations apply whyhumanoid-premium --remote
   --env production` (or the D1 console with `0009_newsletter.sql`; `CREATE ... IF NOT EXISTS`, safe to rerun), then
   the Worker deploy with its cron, then the variables, then the site. A Worker with these routes before the migration
   answers 500 on signup.
4. No bulk test sends, no imported contacts, no real addresses in tests.

## Next step (separate PR)

Broadcasts: create a draft with the segment id, topic id, HTML and text including `{{{RESEND_UNSUBSCRIBE_URL}}}`,
then `POST /broadcasts/{id}/send` with `scheduled_at`; with the editorial queue that feeds it. Not part of this PR.

## Subscriber guide (22 December 2026)

Both forms promise the free English PDF *Humanoid Robots: The Opportunity*. Deploy and verify
`/assets/humanoid-robots-the-opportunity.pdf` before activating the Worker. Anyone with the URL can share it.
The first successful confirmation queues a transactional welcome email through the existing mailer.
It retries twice with the same idempotency key in the same execution. No extra subscriber data is stored.
The confirmation page also offers the PDF after either successful response, even if delivery fails.
Provider sync, opt-outs, topic consent and daily campaign scheduling remain separate. No backfill.
