-- Deployment case history (1 Dec 2026, ops/deployments/history-contract.md, sections 2 and 3).
--
-- Product publication time of a reviewed product_update row of the optional "Deployment Updates" tab: written once by
-- the first successful import that contains it (INSERT OR IGNORE), with the completion time and the import run. Never
-- edited by hand; historical_backfill rows never get one.
CREATE TABLE IF NOT EXISTS deployment_update_publications (
  update_id TEXT PRIMARY KEY,
  first_published_at TEXT NOT NULL,
  import_run TEXT NOT NULL
);

-- Private record revisions: every Deployments import stores each new (record_id, sha256) with its canonical payload
-- (the 47 values in header order). Never served by any route or tool, never exported, never deleted.
CREATE TABLE IF NOT EXISTS deployment_record_revisions (
  record_id TEXT NOT NULL,
  sha256 TEXT NOT NULL,
  payload_json TEXT NOT NULL,
  first_seen_at TEXT NOT NULL,
  import_run TEXT NOT NULL,
  PRIMARY KEY (record_id, sha256)
);
