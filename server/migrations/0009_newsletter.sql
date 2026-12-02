-- Why Humanoid? Daily signup (2 Dec 2026): double opt-in consent records. Private to D1: never exported, never in a
-- public JSON, never logged. Sending, broadcasts and unsubscribes are handled by the email provider, not here.
--
-- One row per address and list. A pending row holds only the SHA-256 of its confirmation token, with a 48-hour
-- expiry; confirming moves that hash to confirmed_token_sha256 (same expiry, so a repeated post of the same link can be
-- answered "already confirmed") and clears the live token in the same atomic UPDATE. An expired pending row is
-- deleted with the consent events of its unconfirmed requests. A confirmed row is never downgraded by a new request.
--
-- Provider states: not_synced, synced, provider_unsubscribed (global opt-out at the provider; never written to),
-- sync_failed (nothing that could subscribe was attempted; retried in full), create_unconfirmed and topic_unconfirmed
-- (a create or topic opt-in was attempted without a clear success; from then on only read), provider_topic_not_opted_in
-- (final: the reading did not show the topic opted in; needs fresh consent), not_configured. provider_write_attempted_at
-- is written before any create or topic opt-in call, so a lost answer can never lead to a second write.
-- provider_error is a short code (for example http_503 or timeout), never a response body.

CREATE TABLE IF NOT EXISTS newsletter_subscribers (
  email TEXT NOT NULL,
  list TEXT NOT NULL DEFAULT 'daily_en',
  status TEXT NOT NULL CHECK (status IN ('pending', 'confirmed')),
  consent_version TEXT NOT NULL,
  consent_text_sha256 TEXT NOT NULL,
  source TEXT NOT NULL,
  requested_at INTEGER NOT NULL,
  confirmed_at INTEGER,
  token_sha256 TEXT UNIQUE,
  token_expires_at INTEGER,
  confirmed_token_sha256 TEXT UNIQUE,
  confirmed_token_expires_at INTEGER,
  provider_contact_id TEXT,
  provider_status TEXT NOT NULL DEFAULT 'not_synced'
    CHECK (provider_status IN ('not_synced', 'synced', 'provider_unsubscribed', 'sync_failed', 'create_unconfirmed', 'topic_unconfirmed', 'provider_topic_not_opted_in', 'not_configured')),
  provider_write_attempted_at INTEGER,
  provider_checked_at INTEGER,
  provider_error TEXT,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (email, list),
  CHECK (status = 'confirmed' OR (token_sha256 IS NOT NULL AND token_expires_at IS NOT NULL)),
  CHECK (status = 'pending' OR (confirmed_at IS NOT NULL AND token_sha256 IS NULL))
);
CREATE INDEX IF NOT EXISTS newsletter_subscribers_pending ON newsletter_subscribers (status, token_expires_at);
CREATE INDEX IF NOT EXISTS newsletter_subscribers_sync ON newsletter_subscribers (status, provider_status, provider_checked_at);

-- What happened and under which consent version, keyed by the SHA-256 of the normalised address (a pseudonymous key,
-- not anonymity: anyone who knows an address can recompute it). No plaintext address is stored here. Events of a
-- request that was never confirmed are deleted with its expired pending row; those of a confirmed subscription are kept
-- as proof of consent while the subscription exists and as long as needed to show consent was given. An erasure
-- request deletes the subscriber row and these events for that key.
CREATE TABLE IF NOT EXISTS newsletter_consent_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  email_sha256 TEXT NOT NULL,
  list TEXT NOT NULL,
  event TEXT NOT NULL CHECK (event IN ('requested', 'confirmed', 'provider_synced', 'provider_unsubscribed', 'provider_sync_failed', 'provider_create_unconfirmed', 'provider_topic_unconfirmed', 'provider_topic_not_opted_in', 'provider_not_configured')),
  consent_version TEXT,
  at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS newsletter_consent_events_email ON newsletter_consent_events (email_sha256, list, at);

-- One writer per address at the provider: a lease over the whole lookup, create and segment and topic path, keyed by
-- the SHA-256 of the normalised address (contacts are per address, whatever the list). Taken with one atomic upsert
-- that only succeeds when no unexpired lease exists; released (deleted) by its owner on completion; an abandoned lease
-- expires. A busy address is left for the bounded retry, never written in parallel. This serialises this service's
-- own writers only, not other integrations of the provider account.
CREATE TABLE IF NOT EXISTS newsletter_provider_leases (
  email_sha256 TEXT PRIMARY KEY,
  owner TEXT NOT NULL,
  expires_at INTEGER NOT NULL
);
