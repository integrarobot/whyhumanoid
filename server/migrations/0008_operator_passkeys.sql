-- Operator passkeys (security CY-07, 1 Dec 2026): phishing-resistant second factor for the operator queue, verified by
-- the Worker (WebAuthn, @simplewebauthn/server), bound to whyhumanoid.com. No secret is stored here.
--
-- generation: SHA-256 of the configured bootstrap secret (OPERATOR_ENROLL_CODE_SHA256, itself the SHA-256 of a code
-- only the owner holds). Passkeys, challenges and assertions belong to the generation active when they were made;
-- rotating the secret (recovery) starts a new generation, so everything made under the old one stops counting.

CREATE TABLE IF NOT EXISTS operator_passkeys (
  credential_id TEXT PRIMARY KEY,
  account_id TEXT NOT NULL REFERENCES accounts (id),
  public_key TEXT NOT NULL,
  counter INTEGER NOT NULL DEFAULT 0,
  transports TEXT,
  generation TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  last_used_at INTEGER,
  revoked_at INTEGER
);
CREATE INDEX IF NOT EXISTS operator_passkeys_account ON operator_passkeys (account_id, generation);

-- One-time challenges: stored only as SHA-256, bound to purpose, account, session and generation, 5-minute expiry,
-- consumed once by an atomic UPDATE.
CREATE TABLE IF NOT EXISTS webauthn_challenges (
  challenge_hash TEXT PRIMARY KEY,
  purpose TEXT NOT NULL CHECK (purpose IN ('bootstrap_register', 'register', 'assert')),
  account_id TEXT NOT NULL,
  session_hash TEXT NOT NULL,
  generation TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL,
  used_at INTEGER
);

-- The single first enrollment of a generation: the primary key makes a second claim fail inside the same transaction
-- that would add the passkey.
CREATE TABLE IF NOT EXISTS operator_bootstrap (
  generation TEXT PRIMARY KEY,
  consumed_at INTEGER NOT NULL,
  account_id TEXT NOT NULL,
  credential_id TEXT NOT NULL
);

-- Verified passkey assertions of one browser session (its credential hash), with the time of verification.
CREATE TABLE IF NOT EXISTS operator_assertions (
  id TEXT PRIMARY KEY,
  session_hash TEXT NOT NULL,
  account_id TEXT NOT NULL,
  credential_id TEXT NOT NULL,
  generation TEXT NOT NULL,
  verified_at INTEGER NOT NULL,
  revoked_at INTEGER
);
CREATE INDEX IF NOT EXISTS operator_assertions_session ON operator_assertions (session_hash, generation);
