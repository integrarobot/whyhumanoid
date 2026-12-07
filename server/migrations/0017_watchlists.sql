-- Watchlists and relevant change summaries (WH-WATCHLISTS-20261207, ops/watchlists/README.md). Additive and private:
-- account-owned lists, the review ledger of product updates and the explicit agent grants. Never served publicly,
-- never exported, never in Git or static JSON.
--
-- One list per row, owned by one account. criteria_json is the validated list of { type, value, label }. revision
-- changes only when the criteria or the match mode change (a rename keeps it), so review tokens and page cursors of an
-- earlier rule are refused. reviewed_seq is the explicit review boundary: a position in watch_event_ledger. proof_key is
-- the list's private random key that signs its review tokens and page cursors; it is never returned and dies with the list.
CREATE TABLE IF NOT EXISTS watchlists (
  id TEXT PRIMARY KEY,
  account_id TEXT NOT NULL REFERENCES accounts(id),
  name TEXT NOT NULL,
  match_mode TEXT NOT NULL CHECK (match_mode IN ('any', 'all')),
  criteria_json TEXT NOT NULL,
  revision INTEGER NOT NULL,
  baseline_seq INTEGER NOT NULL,
  reviewed_seq INTEGER NOT NULL,
  reviewed_at INTEGER,
  reviewed_by TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  proof_key TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS watchlists_account ON watchlists (account_id, created_at);

-- The review ledger: one row per reviewed product-update milestone, in the order the service first saw it served.
-- Only public ids and the product publication time; the same for every account. Historical backfill never enters it.
CREATE TABLE IF NOT EXISTS watch_event_ledger (
  seq INTEGER PRIMARY KEY AUTOINCREMENT,
  update_id TEXT NOT NULL UNIQUE,
  first_published_at TEXT NOT NULL,
  observed_at INTEGER NOT NULL
);

-- Explicit, revocable watchlist access of one agent API key: read, or read and write. A key without a row has none,
-- whatever else it may read. OAuth connections use their own consented scopes instead.
CREATE TABLE IF NOT EXISTS watchlist_agent_grants (
  credential_id TEXT PRIMARY KEY REFERENCES credentials(token_hash),
  account_id TEXT NOT NULL REFERENCES accounts(id),
  access TEXT NOT NULL CHECK (access IN ('read', 'write')),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
