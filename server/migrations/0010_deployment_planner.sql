-- Deployment Planner (2 Dec 2026). Private, account-owned planning cases, their working records, dated history, the
-- immutable professional releases of the Robot integration diagnostic (with the private PDF), the case-bound Planner
-- entitlements linked to diagnostic orders, and per-case read grants for agent API keys. Additive: no existing table,
-- row, index or service identifier changes; report_requests gains two nullable columns. Every statement is idempotent
-- except the two ALTER TABLE statements, which the schema operation (server/src/planner/schema.js) runs only when the
-- column is missing.

CREATE TABLE IF NOT EXISTS planner_cases (
  id TEXT PRIMARY KEY,
  account_id TEXT NOT NULL REFERENCES accounts (id),
  name TEXT NOT NULL,
  objective TEXT NOT NULL DEFAULT '',
  phase TEXT NOT NULL CHECK (phase IN ('exploring', 'diagnostic_requested', 'diagnostic_in_progress', 'planning', 'pilot', 'scaling', 'paused')),
  revision INTEGER NOT NULL DEFAULT 0,
  write_token TEXT,
  context_json TEXT NOT NULL DEFAULT '{}',
  context_updated_at INTEGER,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  archived_at INTEGER
);
CREATE INDEX IF NOT EXISTS planner_cases_account ON planner_cases (account_id, updated_at);

CREATE TABLE IF NOT EXISTS planner_items (
  id TEXT PRIMARY KEY,
  case_id TEXT NOT NULL REFERENCES planner_cases (id),
  kind TEXT NOT NULL CHECK (kind IN ('task', 'requirement', 'action', 'milestone', 'option', 'assumption', 'scenario', 'pilot', 'decision', 'question')),
  data_json TEXT NOT NULL,
  status TEXT,
  due_on TEXT,
  position INTEGER NOT NULL DEFAULT 0,
  origin TEXT NOT NULL CHECK (origin IN ('owner', 'professional', 'operator')),
  release_id TEXT,
  source_key TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  deleted_at INTEGER
);
CREATE INDEX IF NOT EXISTS planner_items_case ON planner_items (case_id, kind, position);
-- A professional release seeds each of its records once (retries and repeated deliveries never duplicate them).
CREATE UNIQUE INDEX IF NOT EXISTS planner_items_seed ON planner_items (release_id, source_key) WHERE release_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS planner_events (
  id TEXT PRIMARY KEY,
  case_id TEXT NOT NULL REFERENCES planner_cases (id),
  revision INTEGER NOT NULL,
  at INTEGER NOT NULL,
  actor TEXT NOT NULL CHECK (actor IN ('owner', 'operator', 'system')),
  kind TEXT NOT NULL,
  summary TEXT NOT NULL,
  item_id TEXT
);
CREATE INDEX IF NOT EXISTS planner_events_case ON planner_events (case_id, at);

CREATE TABLE IF NOT EXISTS planner_releases (
  id TEXT PRIMARY KEY,
  case_id TEXT NOT NULL REFERENCES planner_cases (id),
  request_id TEXT,
  order_id TEXT NOT NULL,
  approved_revision INTEGER,
  scope_json TEXT NOT NULL,
  content_json TEXT NOT NULL DEFAULT '{}',
  content_sha256 TEXT,
  draft_revision INTEGER NOT NULL DEFAULT 0,
  pdf_sha256 TEXT,
  pdf_name TEXT,
  pdf_bytes INTEGER,
  status TEXT NOT NULL CHECK (status IN ('draft', 'issued')),
  source TEXT NOT NULL CHECK (source IN ('diagnostic_order', 'migration')),
  authored_by TEXT NOT NULL,
  delivery_token TEXT,
  delivery_note TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  issued_at INTEGER,
  delivered_at INTEGER,
  seeded_at INTEGER
);
CREATE INDEX IF NOT EXISTS planner_releases_case ON planner_releases (case_id, created_at);
-- One release per order: its draft is edited until it is issued, then it never changes.
CREATE UNIQUE INDEX IF NOT EXISTS planner_releases_order ON planner_releases (order_id);
CREATE TRIGGER IF NOT EXISTS planner_releases_issued_update BEFORE UPDATE ON planner_releases WHEN OLD.status = 'issued'
BEGIN SELECT RAISE(ABORT, 'planner_release_issued'); END;
CREATE TRIGGER IF NOT EXISTS planner_releases_issued_delete BEFORE DELETE ON planner_releases WHEN OLD.status = 'issued'
BEGIN SELECT RAISE(ABORT, 'planner_release_issued'); END;

-- The private PDF of a release, in chunks of at most 512 KiB; read only through authenticated owner or operator routes.
CREATE TABLE IF NOT EXISTS planner_release_files (
  release_id TEXT NOT NULL REFERENCES planner_releases (id),
  seq INTEGER NOT NULL,
  data BLOB NOT NULL,
  PRIMARY KEY (release_id, seq)
);
CREATE TRIGGER IF NOT EXISTS planner_release_files_issued_insert BEFORE INSERT ON planner_release_files
WHEN (SELECT status FROM planner_releases WHERE id = NEW.release_id) = 'issued'
BEGIN SELECT RAISE(ABORT, 'planner_release_issued'); END;
CREATE TRIGGER IF NOT EXISTS planner_release_files_issued_delete BEFORE DELETE ON planner_release_files
WHEN (SELECT status FROM planner_releases WHERE id = OLD.release_id) = 'issued'
BEGIN SELECT RAISE(ABORT, 'planner_release_issued'); END;
CREATE TRIGGER IF NOT EXISTS planner_release_files_issued_update BEFORE UPDATE ON planner_release_files
WHEN (SELECT status FROM planner_releases WHERE id = OLD.release_id) = 'issued'
BEGIN SELECT RAISE(ABORT, 'planner_release_issued'); END;

-- The Planner right of one case, bought with one diagnostic order (or moved over from an earlier delivered order). No
-- term by default (term_ends_at NULL); a term would be set explicitly. pending at confirmed payment, active at delivery.
CREATE TABLE IF NOT EXISTS planner_entitlements (
  id TEXT PRIMARY KEY,
  case_id TEXT NOT NULL REFERENCES planner_cases (id),
  account_id TEXT NOT NULL REFERENCES accounts (id),
  order_id TEXT NOT NULL UNIQUE,
  source TEXT NOT NULL CHECK (source IN ('diagnostic_order', 'migration')),
  status TEXT NOT NULL CHECK (status IN ('pending', 'active', 'revoked')),
  release_id TEXT,
  term_ends_at INTEGER,
  created_at INTEGER NOT NULL,
  activated_at INTEGER
);
CREATE INDEX IF NOT EXISTS planner_entitlements_case ON planner_entitlements (case_id, status);

-- Read-only agent access to one case through one API key (credentials.token_hash), until revoked.
CREATE TABLE IF NOT EXISTS planner_grants (
  id TEXT PRIMARY KEY,
  case_id TEXT NOT NULL REFERENCES planner_cases (id),
  account_id TEXT NOT NULL REFERENCES accounts (id),
  credential_id TEXT NOT NULL,
  scope TEXT NOT NULL CHECK (scope IN ('planner:read')),
  created_at INTEGER NOT NULL,
  revoked_at INTEGER
);
CREATE UNIQUE INDEX IF NOT EXISTS planner_grants_active ON planner_grants (case_id, credential_id) WHERE revoked_at IS NULL;
CREATE INDEX IF NOT EXISTS planner_grants_credential ON planner_grants (credential_id);

-- A diagnostic request made from a case: the case and the case revision its submitted answers were derived from.
ALTER TABLE report_requests ADD COLUMN case_id TEXT REFERENCES planner_cases (id);
ALTER TABLE report_requests ADD COLUMN case_revision INTEGER;
CREATE INDEX IF NOT EXISTS report_requests_case ON report_requests (case_id);
