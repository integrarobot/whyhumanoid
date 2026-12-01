-- Information-first company reports (Javier, 1 Dec 2026). Existing orders remain on their original flow.
CREATE TABLE IF NOT EXISTS report_requests (
  id TEXT PRIMARY KEY,
  account_id TEXT NOT NULL REFERENCES accounts(id),
  service TEXT NOT NULL,
  status TEXT NOT NULL CHECK(status IN ('draft','submitted','needs_information','approved','paid','rejected')),
  draft_json TEXT NOT NULL DEFAULT '{}',
  submitted_json TEXT,
  form_version TEXT NOT NULL,
  revision INTEGER NOT NULL DEFAULT 0,
  submitted_at INTEGER,
  reviewed_at INTEGER,
  reviewed_by TEXT,
  review_note TEXT,
  approved_at INTEGER,
  approved_revision INTEGER,
  order_id TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS report_requests_one_open ON report_requests(account_id,service)
  WHERE status IN ('draft','submitted','needs_information','approved');
CREATE INDEX IF NOT EXISTS report_requests_account ON report_requests(account_id,created_at);
CREATE TABLE IF NOT EXISTS report_request_revisions (
  request_id TEXT NOT NULL REFERENCES report_requests(id),
  revision INTEGER NOT NULL,
  answers_json TEXT NOT NULL,
  form_version TEXT NOT NULL,
  submitted_at INTEGER NOT NULL,
  PRIMARY KEY(request_id,revision)
);
ALTER TABLE report_orders ADD COLUMN request_id TEXT REFERENCES report_requests(id);
CREATE INDEX IF NOT EXISTS report_orders_request ON report_orders(request_id);
