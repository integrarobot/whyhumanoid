-- Private operation evidence. Originals stay on the company device; only metadata, reviewed observations and
-- explicitly hypothetical capacity scenarios are saved. Existing tables and issued reports remain unchanged.
CREATE TABLE IF NOT EXISTS planner_vision_records (
 id TEXT PRIMARY KEY,
 case_id TEXT NOT NULL REFERENCES planner_cases (id),
 kind TEXT NOT NULL CHECK (kind IN ('media', 'observation', 'scenario')),
 data_json TEXT NOT NULL,
 created_at INTEGER NOT NULL,
 updated_at INTEGER NOT NULL,
 deleted_at INTEGER
);
CREATE INDEX IF NOT EXISTS planner_vision_case ON planner_vision_records (case_id, kind, created_at);
-- The submitted diagnostic freezes exactly the same evidence revision as the submitted answers.
CREATE TABLE IF NOT EXISTS planner_vision_scopes (
 request_id TEXT NOT NULL,
 request_revision INTEGER NOT NULL,
 case_id TEXT NOT NULL REFERENCES planner_cases (id),
 case_revision INTEGER NOT NULL,
 evidence_json TEXT NOT NULL,
 created_at INTEGER NOT NULL,
 PRIMARY KEY (request_id, request_revision)
);
