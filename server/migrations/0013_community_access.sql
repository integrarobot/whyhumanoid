-- One gift per account. Real eligibility addresses live only in the per-environment Worker secret.
CREATE TABLE IF NOT EXISTS community_grants (
  account_id TEXT PRIMARY KEY REFERENCES accounts(id),
  activated_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL CHECK (expires_at > activated_at),
  revoked_at INTEGER
);
