-- Private operator provisions one signed-run binding per approved step.
-- No HTTP grant path. Never clear a pending row on timeout.
CREATE TABLE import_admission (
 generation INTEGER PRIMARY KEY CHECK(generation>0),
 environment TEXT NOT NULL CHECK(environment IN ('test','production')),
 run TEXT NOT NULL UNIQUE, sha TEXT NOT NULL,
 body_hash TEXT NOT NULL, source_hash TEXT NOT NULL, values_hash TEXT NOT NULL,
 state TEXT NOT NULL DEFAULT 'ready' CHECK(state IN ('ready','pending','done','hold','committed','reconciled')),
 import_id TEXT UNIQUE, receipt TEXT
);
CREATE TRIGGER import_forward BEFORE INSERT ON import_admission
WHEN NEW.state!='ready' OR EXISTS (
 SELECT 1 FROM import_admission WHERE generation>=NEW.generation OR state!='reconciled'
)
BEGIN SELECT RAISE(ABORT,'previous generation not reconciled'); END;
CREATE TRIGGER import_guard BEFORE UPDATE OF status ON import_runs
WHEN NEW.status='succeeded'
BEGIN
 SELECT CASE WHEN NOT EXISTS (
  SELECT 1 FROM import_admission WHERE generation=(SELECT MAX(generation) FROM import_admission)
  AND state='pending' AND import_id=NEW.id
 ) THEN RAISE(ABORT,'stale import') END;
 UPDATE import_admission SET state='committed' WHERE import_id=NEW.id;
END;
CREATE TRIGGER import_direct BEFORE INSERT ON import_runs
WHEN NEW.status='succeeded'
BEGIN SELECT RAISE(ABORT,'missing import reservation'); END;
