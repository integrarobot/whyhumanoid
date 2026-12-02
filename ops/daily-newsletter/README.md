# Why Humanoid? Daily: signup (double opt-in)

Javier, 2 Dec 2026. A weekday email briefing on humanoid robots and physical AI, planned for Monday to Friday at 14:00
(Europe/Madrid). This stage covers **only the signup**: the form on `/news/`, private consent records in D1, the real
confirmation email with a one-time token, and adding confirmed subscribers to the Resend sending list. It does not
create, schedule or send briefings, does not add a Worker cron and does not import existing contacts.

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
   it gets a short neutral note instead of a link.
4. `/news/confirm/` (noindex, `<meta name="referrer" content="no-referrer">`, `assets/daily-confirm.js`) reads the
   token from the `#fragment`, removes it from the address bar at once, and posts it to `POST /v1/newsletter/confirm`
   only when the reader presses **Confirm subscription** (link scanners confirm nothing). One atomic `UPDATE ...
   RETURNING` confirms a pending, unexpired token and clears it; anything else is a generic
   `400 {error:'link_invalid_or_expired'}`.
5. After confirming, the subscriber is added at Resend (`server/src/newsletter/provider.js`). The answer says honestly
   which of four outcomes happened: `list_connected`, `list_not_connected` (provider not configured: recorded as
   `not_configured`), `retry_pending` (`sync_failed`, short code stored) or `unsubscribed_at_provider`.
6. `scheduled()` in `server/src/worker.js` calls `retryNewsletterSync`: a bounded batch (25) of confirmed rows in
   `not_synced`, `sync_failed` or `not_configured`, at most every 15 minutes per row; it never sends email and never
   touches `provider_unsubscribed`. **Both Worker environments have `crons = []` today**, so this retry runs only once
   a cron trigger exists; adding one is a separate decision. Expired pending rows are deleted lazily on the next signup
   or scheduled run.

Unsubscribing is the provider's: every briefing must carry Resend's unsubscribe link.

## Records (private D1, migration `server/migrations/0009_newsletter.sql`)

- `newsletter_subscribers`, key `(email, list)`, list `daily_en`: `status` pending or confirmed, `consent_version`,
  `consent_text_sha256`, `source` (`news_page` or `news_page_form`), `requested_at`, `confirmed_at`, `token_sha256`
  (unique, cleared on confirmation), `token_expires_at`, `provider_contact_id`, `provider_status` (`not_synced`,
  `synced`, `provider_unsubscribed`, `sync_failed`, `not_configured`), `provider_checked_at`, `provider_error` (short
  code only, never a response body), `updated_at`.
- `newsletter_consent_events`: `requested`, `confirmed` and provider outcome changes with time and consent version,
  keyed by the SHA-256 of the normalised address (pseudonymous, not anonymous). No plaintext address.
- Never in Git, logs, public JSON or exports. Erasure request to the support address: delete the row and the events
  for `sha256(email)`, and the contact at Resend.

Consent: `server/src/newsletter/consent.js` holds `CONSENT_VERSION` (`2026-12-02.1`), the exact `CONSENT_TEXT` and its
SHA-256. The site generator prints the same constant as the checkbox label. A wording change needs a new version and
hash (`server/test/newsletter.test.js`).

## Budgets (`usage_counters`, namespace `newsletter:`, hashed window keys)

Signup: 10 per network per hour (429), 3 confirmation emails per address per day (silent: same 202, no new token, so
the latest link keeps working), 1,000 per day for the service (429). Confirmation: 30 attempts per network per hour.
Errors `newsletter_rate_limited` are not the API key fair-use message.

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
| `SITE_ORIGIN` | existing variable | origin of the confirmation link |

Without all three `NEWSLETTER_*` values, nothing is called and confirmations are recorded as `not_configured`. Codex
provisions the real values for TEST and production; real ids and keys never go in Git, `wrangler.toml`, docs or
tests (tests use obviously fake ids). Both real topics have `default_subscription = opt_out`, so the confirmed
opt-in sets `subscription: 'opt_in'` explicitly.

## Resend Contacts contract

Verified against the official docs on 2 Dec 2026; Codex re-verifies with a controlled owner signup before production.
Base `https://api.resend.com`, `Authorization: Bearer NEWSLETTER_RESEND_API_KEY`; never the deprecated `/audiences`.

1. `GET /contacts/{email}`: lookup. A contact with the global `unsubscribed: true` is recorded as
   `provider_unsubscribed` and nothing else is called: a global opt-out is never reset.
2. `POST /contacts` `{email, unsubscribed: false, segments: [{id}], topics: [{id, subscription: 'opt_in'}]}`: only after
   a 404.
3. `POST /contacts/{contact_id}/segments/{segment_id}`: an existing contact joins the segment.
4. `PATCH /contacts/{contact_id}/topics`: the body is a top-level JSON array `[{id, subscription: 'opt_in'}]`.

429, 5xx, network errors and timeouts (8 s) are `sync_failed`.

## Verification for Codex (before acceptance)

1. `cd server && npm test` (includes `test/newsletter.test.js`), `node tools/build-pages.mjs --check`,
   `node tools/check-csp.mjs`, `node --no-warnings --test tools/test-daily-preview.mjs`, `cd tools && node verify-editorial.mjs`.
2. TEST Worker only: apply the migration `npx wrangler d1 migrations apply whyhumanoid-premium-test --remote --env test`,
   deploy, set the three `NEWSLETTER_*` values, then a controlled owner signup: the confirmation email arrives, the
   link confirms once (a second click fails), the contact appears in the segment with the topic opted in, and a
   contact unsubscribed at Resend stays unsubscribed after a new signup and confirmation.
3. Production, only after acceptance and in this order: `npx wrangler d1 migrations apply whyhumanoid-premium --remote
   --env production` (or the D1 console with `0009_newsletter.sql`; `CREATE ... IF NOT EXISTS`, safe to rerun), then
   the Worker deploy, then the site. A Worker with these routes before the migration answers 500 on signup.
4. No bulk test sends, no imported contacts, no real addresses in tests.

## Next step (separate PR)

Broadcasts: create a draft with the segment id, topic id, HTML and text including `{{{RESEND_UNSUBSCRIBE_URL}}}`,
then `POST /broadcasts/{id}/send` with `scheduled_at`; with the editorial queue that feeds it. Not part of this PR.
