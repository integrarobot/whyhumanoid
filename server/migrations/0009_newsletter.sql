-- Why Humanoid? Daily signup (2 Dec 2026): double opt-in consent records. Private to D1: never exported, never in a
-- public JSON, never logged. Sending, broadcasts and unsubscribes are handled by the email provider, not here.
--
-- One row per address and list. A pending row holds only the SHA-256 of its confirmation token, with a 48-hour
-- expiry; confirming clears the token in the same atomic UPDATE. An expired pending row is deleted lazily. A confirmed
-- row is never downgraded by a new request. provider_error is a short code (for example http_503 or timeout), never a
-- response body.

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
  provider_contact_id TEXT,
  provider_status TEXT NOT NULL DEFAULT 'not_synced'
    CHECK (provider_status IN ('not_synced', 'synced', 'provider_unsubscribed', 'sync_failed', 'not_configured')),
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
-- not anonymity: anyone who knows an address can recompute it). No plaintext address is stored here. An erasure
-- request deletes the subscriber row and these events for that key.
CREATE TABLE IF NOT EXISTS newsletter_consent_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  email_sha256 TEXT NOT NULL,
  list TEXT NOT NULL,
  event TEXT NOT NULL CHECK (event IN ('requested', 'confirmed', 'provider_synced', 'provider_unsubscribed', 'provider_sync_failed', 'provider_not_configured')),
  consent_version TEXT,
  at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS newsletter_consent_events_email ON newsletter_consent_events (email_sha256, list, at);
