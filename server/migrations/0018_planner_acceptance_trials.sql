-- Planner acceptance-trial drafts (WH-EVAL3-20261207). Private, account-owned drafts of a customer acceptance trial for
-- one task of one case, started from a published benchmark result. The evidence reference is resolved and frozen by the
-- server; acceptance thresholds and notes are entered by the case owner (or an agent with an explicit write grant) and
-- never derived from a source result. A draft never accepts or validates a task. Additive: one new table and one index;
-- no existing table, row or identifier changes. Applied by the schema operation schema-0018
-- (server/src/planner/acceptance/schema.js), dry run first, TEST before production.

CREATE TABLE IF NOT EXISTS planner_acceptance_trials (
  id TEXT PRIMARY KEY,
  case_id TEXT NOT NULL REFERENCES planner_cases (id),
  task_item_id TEXT NOT NULL,
  result_id TEXT NOT NULL,
  evidence_json TEXT NOT NULL,
  evidence_fp TEXT NOT NULL,
  -- The task context frozen with the draft (private): its recorded fields, fingerprint and time.
  task_json TEXT,
  data_json TEXT NOT NULL DEFAULT '{}',
  created_by TEXT NOT NULL CHECK (created_by IN ('owner', 'agent')),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  deleted_at INTEGER
);
-- One live draft per case and task.
CREATE UNIQUE INDEX IF NOT EXISTS planner_acceptance_trials_task ON planner_acceptance_trials (case_id, task_item_id) WHERE deleted_at IS NULL;
