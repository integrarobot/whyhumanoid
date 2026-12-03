-- Private case procurement workspace. Additive; no changes to catalogue or existing planner records.
CREATE TABLE IF NOT EXISTS planner_procurement (case_id TEXT PRIMARY KEY REFERENCES planner_cases (id), data_json TEXT NOT NULL, updated_at INTEGER NOT NULL);
