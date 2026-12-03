-- Planning assistant usage (3 Dec 2026). Daily counters per account and for the whole service, and one row per paid
-- provider call (reserved before the call, settled or released after it). No question, answer, prompt, case value or
-- provider body is stored here: only identifiers, UTC day numbers, token counts and an outcome code. Additive: no
-- existing table, row or index changes. Every statement is idempotent.

CREATE TABLE IF NOT EXISTS planner_assistant_usage (
  scope TEXT NOT NULL,
  day INTEGER NOT NULL,
  requests INTEGER NOT NULL DEFAULT 0,
  tokens INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (scope, day)
);

CREATE TABLE IF NOT EXISTS planner_assistant_calls (
  id TEXT PRIMARY KEY,
  account_id TEXT NOT NULL,
  case_id TEXT NOT NULL,
  day INTEGER NOT NULL,
  reserved_tokens INTEGER NOT NULL,
  charged_tokens INTEGER,
  status TEXT NOT NULL CHECK (status IN ('reserved', 'settled', 'released')),
  outcome TEXT,
  settle_token TEXT,
  created_at INTEGER NOT NULL,
  settled_at INTEGER
);
CREATE INDEX IF NOT EXISTS planner_assistant_calls_account ON planner_assistant_calls (account_id, status, created_at);
