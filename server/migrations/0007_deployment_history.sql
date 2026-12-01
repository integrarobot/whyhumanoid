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

-- The record revisions each reviewed milestone was accepted against (Codex review, 1 Dec 2026): written once per
-- (update_id, record_id) by the import that accepts the milestone. A later import of the Updates tab fails if one of
-- those records changed (the milestone must be superseded by a re-reviewed row); a Deployments import that changes one
-- marks the milestone in deployment_update_stale. Private: never served, never exported.
CREATE TABLE IF NOT EXISTS deployment_update_record_revisions (
  update_id TEXT NOT NULL,
  record_id TEXT NOT NULL,
  sha256 TEXT NOT NULL,
  first_seen_at TEXT NOT NULL,
  import_run TEXT NOT NULL,
  PRIMARY KEY (update_id, record_id)
);

-- Milestones whose records changed after review: not served as current interpretation (left out of every reader, the
-- case says its history is under review) until an import of the Updates tab accepts them again or a correction
-- supersedes them.
CREATE TABLE IF NOT EXISTS deployment_update_stale (
  update_id TEXT PRIMARY KEY,
  record_id TEXT NOT NULL,
  detected_at TEXT NOT NULL,
  import_run TEXT NOT NULL
);
