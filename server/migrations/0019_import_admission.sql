-- Import admission (ops/publication/README.md). Applying this file changes nothing by itself: import_guard_scopes is
-- empty, so every import keeps working. Only a dataset listed there needs an approved reservation, and the check runs
-- inside the import's own transaction, so an older Worker or an import already in flight cannot commit past it.
-- Private operator provisions one signed-run binding per approved step. No HTTP grant path.
CREATE TABLE import_guard_scopes (dataset TEXT PRIMARY KEY);
CREATE TABLE import_admission (
 generation INTEGER PRIMARY KEY CHECK(generation>0),
 environment TEXT NOT NULL CHECK(environment IN ('test','production')),
 scope TEXT NOT NULL CHECK(json_type(scope)='array'), action TEXT NOT NULL CHECK(action IN ('dry','apply')),
 run TEXT NOT NULL UNIQUE, sha TEXT NOT NULL,
 body_hash TEXT NOT NULL, source_hash TEXT NOT NULL, values_hash TEXT NOT NULL,
 state TEXT NOT NULL DEFAULT 'ready' CHECK(state IN ('ready','pending','done','hold','committed','reconciled')),
 import_id TEXT UNIQUE, receipt TEXT
);
CREATE TRIGGER import_forward BEFORE INSERT ON import_admission
WHEN NEW.state!='ready' OR NEW.import_id IS NOT NULL OR EXISTS (
 SELECT 1 FROM import_admission WHERE generation>=NEW.generation OR state!='reconciled' OR run=NEW.run
)
BEGIN SELECT RAISE(ABORT,'previous generation not reconciled'); END;
-- Never clear a pending row on timeout. pending to hold is the fence: a batch still in flight then finds no reservation.
CREATE TRIGGER import_steps BEFORE UPDATE OF state ON import_admission
WHEN NEW.state!=OLD.state AND NOT (
 (OLD.state='ready' AND NEW.state IN ('pending','hold')) OR
 (OLD.state='pending' AND NEW.state='hold') OR (OLD.state='pending' AND NEW.state='done' AND OLD.action='dry') OR
 (OLD.state='pending' AND NEW.state='committed' AND OLD.action='apply' AND OLD.import_id IS NOT NULL) OR
 (OLD.state='committed' AND NEW.state IN ('done','reconciled')) OR
 (OLD.state IN ('done','hold') AND NEW.state='reconciled'))
BEGIN SELECT RAISE(ABORT,'admission step refused'); END;
CREATE TRIGGER import_fixed BEFORE UPDATE OF generation,environment,scope,action,run,sha,body_hash,source_hash,values_hash,import_id ON import_admission
WHEN NEW.generation!=OLD.generation OR NEW.environment!=OLD.environment OR NEW.scope!=OLD.scope OR NEW.action!=OLD.action OR NEW.run!=OLD.run OR NEW.sha!=OLD.sha
 OR NEW.body_hash!=OLD.body_hash OR NEW.source_hash!=OLD.source_hash OR NEW.values_hash!=OLD.values_hash
 OR (OLD.import_id IS NOT NULL AND NEW.import_id IS NOT OLD.import_id)
BEGIN SELECT RAISE(ABORT,'admission is immutable'); END;
CREATE TRIGGER import_kept BEFORE DELETE ON import_admission
BEGIN SELECT RAISE(ABORT,'admission history is kept'); END;
-- counts.scoped names the datasets of a scoped import. Without that list the import replaces every dataset.
CREATE TRIGGER import_guard BEFORE UPDATE OF status ON import_runs
WHEN NEW.status='succeeded' AND EXISTS (
 SELECT 1 FROM import_guard_scopes WHERE json_type(NEW.counts,'$.scoped') IS NOT 'array'
 OR dataset IN (SELECT value FROM json_each(NEW.counts,'$.scoped')))
BEGIN
 SELECT CASE WHEN NOT EXISTS (
  SELECT 1 FROM import_admission WHERE generation=(SELECT MAX(generation) FROM import_admission)
  AND state='pending' AND import_id=NEW.id AND action='apply'
  AND json(scope)=json_extract(NEW.counts,'$.scoped')
 ) THEN RAISE(ABORT,'stale import') END;
 UPDATE import_admission SET state='committed' WHERE import_id=NEW.id;
END;
CREATE TRIGGER import_direct BEFORE INSERT ON import_runs
WHEN NEW.status='succeeded' AND EXISTS (SELECT 1 FROM import_guard_scopes)
BEGIN SELECT RAISE(ABORT,'missing import reservation'); END;
