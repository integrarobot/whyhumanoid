// Single private coordinator of a publication: one turn at a time, from review until D1 and the site are reconciled.
// It needs a durable transactional database that outlives any job (prepare().run/get/all and a synchronous
// transaction). SQLite here is the local model; a CI disk is not such a database.
import { schema as siteSchema, tabTags } from '../cloud/pages-admission.mjs';
import { createHash, createHmac, timingSafeEqual } from 'node:crypto';

const hash = (b) => createHash('sha256').update(b).digest('hex');
const hex = (s) => typeof s === 'string' && /^[0-9a-f]{64}$/.test(s);
export const refuse = (reason) => { throw Error(`publication refused: ${reason}`); };
const need = (ok, reason) => { if (!ok) refuse(reason); };

export const schema = `${siteSchema}
CREATE TABLE turn(
 id TEXT PRIMARY KEY, kind TEXT NOT NULL CHECK(kind IN ('data','editorial','code','rollback')),
 snapshot TEXT NOT NULL, manifest TEXT NOT NULL, prior TEXT NOT NULL, recovers TEXT UNIQUE,
 state TEXT NOT NULL CHECK(state IN ('open','frozen','published','closed','recovered'))
);
CREATE UNIQUE INDEX one_turn ON turn((1)) WHERE state IN ('open','frozen');
CREATE TABLE step(
 generation INTEGER PRIMARY KEY, turn TEXT NOT NULL REFERENCES turn(id), seq INTEGER NOT NULL,
 environment TEXT NOT NULL CHECK(environment IN ('test','production')),
 action TEXT NOT NULL CHECK(action IN ('dry','apply','site')), scope TEXT NOT NULL,
 run TEXT UNIQUE, approval TEXT UNIQUE,
 state TEXT NOT NULL DEFAULT 'planned' CHECK(state IN ('planned','approved','pending','done','refused')),
 receipt TEXT, UNIQUE(turn,seq)
);
CREATE TABLE head(target TEXT PRIMARY KEY, digest TEXT NOT NULL, snapshot TEXT NOT NULL, generation INTEGER NOT NULL);
CREATE TRIGGER step_way BEFORE UPDATE ON step WHEN NEW.generation!=OLD.generation OR NEW.turn!=OLD.turn OR NEW.seq!=OLD.seq
 OR NEW.environment!=OLD.environment OR NEW.action!=OLD.action OR NEW.scope!=OLD.scope
 OR (OLD.approval IS NOT NULL AND (NEW.approval IS NOT OLD.approval OR NEW.run IS NOT OLD.run)) OR NOT (
 (OLD.state='planned' AND NEW.state IN ('approved','refused')) OR (OLD.state='approved' AND NEW.state IN ('pending','refused')) OR
 (OLD.state='pending' AND NEW.state IN ('done','refused') AND NEW.receipt IS NOT NULL))
 BEGIN SELECT RAISE(ABORT,'step refused'); END;
CREATE TRIGGER step_kept BEFORE DELETE ON step BEGIN SELECT RAISE(ABORT,'history is kept'); END;
CREATE TRIGGER turn_kept BEFORE DELETE ON turn BEGIN SELECT RAISE(ABORT,'history is kept'); END;
CREATE TRIGGER turn_way BEFORE UPDATE ON turn WHEN NEW.id!=OLD.id OR NEW.kind!=OLD.kind OR NEW.snapshot!=OLD.snapshot
 OR NEW.manifest!=OLD.manifest OR NEW.prior!=OLD.prior OR NEW.recovers IS NOT OLD.recovers OR NOT (
 (OLD.state='open' AND NEW.state IN ('published','closed','frozen')) OR (OLD.state='frozen' AND NEW.state='recovered'))
 BEGIN SELECT RAISE(ABORT,'turn refused'); END;
`;

// The frozen workbook reading: every tab with the hash of its exact typed values, in order.
export const snapshotIndex = (tabs) => tabs.map(([name, rows]) => [name, hash(JSON.stringify(rows))]);
export const snapshotId = (index) => hash(JSON.stringify(index));

export const sign = (key, payload) => createHmac('sha256', key).update(JSON.stringify(payload)).digest('hex');
// What the independent reviewer signs for a D1 step: the exact run, code, request, workbook, tab values and base.
export const importPayload = (step, turn, { run, sha, bodyHash, sourceHash, tags, issued, expires }) => ['wh-import-v1', step.environment,
  step.generation, step.action, step.scope, run, sha, bodyHash, sourceHash, tags, turn.id, turn.snapshot, turn.prior, issued, expires];

// tx runs a synchronous callback in one transaction; a host without SQL BEGIN passes its own.
export function coordinator(db, { target = 'pages-production', tx: hostTx = null } = {}) {
  const tx = hostTx ?? ((fn) => { db.exec('BEGIN IMMEDIATE'); try { const r = fn(); db.exec('COMMIT'); return r; } catch (e) { db.exec('ROLLBACK'); throw e; } });
  const one = (sql, ...p) => db.prepare(sql).get(...p);
  const turnOf = (id) => one('SELECT * FROM turn WHERE id=?', id) ?? refuse('unknown publication');
  const stepOf = (g) => one('SELECT * FROM step WHERE generation=?', g) ?? refuse('unknown generation');
  const setStep = (g, from, to, receipt = null) => need(db.prepare('UPDATE step SET state=?,receipt=? WHERE generation=? AND state=?').run(to, receipt, g, from).changes === 1, `step is not ${from}`);
  const head = () => one('SELECT * FROM head WHERE target=?', target);

  // Reserves the only turn. imports: the dataset lists to import, in order; every other kind changes the site alone.
  // A frozen publication releases its turn only to the one that names it in recovers.
  function reserve({ id, kind, snapshot, manifest, imports = [], recovers = null }) {
    need(typeof id === 'string' && id && hex(snapshot) && hex(manifest), 'incomplete proposal');
    need(kind === 'data' || kind === 'rollback' || !imports.length, 'only data and rollback import');
    return tx(() => {
      const now = head() ?? refuse('no confirmed baseline');
      need(kind === 'data' || kind === 'rollback' || snapshot === now.snapshot, 'the approved snapshot must not change');
      const active = one("SELECT * FROM turn WHERE state IN ('open','frozen')");
      if (active) {
        need(active.state === 'frozen' && recovers === active.id, 'another publication holds the turn');
        db.prepare("UPDATE turn SET state='recovered' WHERE id=?").run(active.id);
      } else need(!recovers, 'nothing to recover');
      db.prepare("INSERT INTO turn VALUES(?,?,?,?,?,?,'open')").run(id, kind, snapshot, manifest, now.digest, recovers);
      let g = Math.max(one('SELECT MAX(generation) AS g FROM step').g ?? 0, now.generation), seq = 0;
      const add = (environment, action, scope) => db.prepare('INSERT INTO step(generation,turn,seq,environment,action,scope) VALUES(?,?,?,?,?,?)').run(++g, id, ++seq, environment, action, scope);
      for (const environment of ['test', 'production']) for (const d of imports) for (const a of ['dry', 'apply']) add(environment, a, JSON.stringify(d));
      add('production', 'site', imports.length || kind !== 'editorial' && kind !== 'code' ? 'snapshot' : 'unchanged');
      return steps(id);
    });
  }
  const steps = (id) => db.prepare('SELECT * FROM step WHERE turn=? ORDER BY seq').all(id).map((s) => ({ ...s }));

  // Checks the reviewer's signature over the frozen values and returns the row the importer needs. No signature, no row.
  function approveImport(generation, { run, sha, body, workbook, index, tabs, issued, expires, signature }, keys, now) {
    const step = stepOf(generation), turn = turnOf(step.turn);
    need(step.action !== 'site' && turn.state === 'open', 'not an open import step');
    need(typeof run === 'string' && /^[1-9][0-9]*$/.test(run) && /^[0-9a-f]{40}$/.test(sha ?? ''), 'invalid run');
    need(JSON.stringify(body?.datasets) === step.scope && (body.dry_run === true) === (step.action === 'dry'), 'request does not match the step');
    need(snapshotId(index) === turn.snapshot, 'not the reserved snapshot');
    const frozen = new Map(index);
    need(tabs.length > 0 && snapshotIndex(tabs).every(([name, h]) => frozen.get(name) === h), 'tabs differ from the reserved snapshot');
    need(Number.isSafeInteger(issued) && Number.isSafeInteger(expires) && issued <= now && now < expires && expires - issued <= 900, 'approval not in force');
    need(Buffer.isBuffer(keys.review) && keys.review.length >= 32 && !keys.review.equals(keys.tabs), 'review key');
    const tags = tabTags(keys.tabs, step.environment, generation, tabs);
    const bodyHash = hash(JSON.stringify(body)), sourceHash = hash(workbook);
    const expected = sign(keys.review, importPayload(step, turn, { run, sha, bodyHash, sourceHash, tags, issued, expires }));
    need(hex(signature) && timingSafeEqual(Buffer.from(expected, 'hex'), Buffer.from(signature, 'hex')), 'signature');
    tx(() => need(db.prepare("UPDATE step SET state='approved',run=?,approval=? WHERE generation=? AND state='planned'").run(run, hash(signature), generation).changes === 1, 'already approved'));
    return { generation, environment: step.environment, run, sha, body_hash: bodyHash, source_hash: sourceHash, values_hash: JSON.stringify(tags) };
  }

  // The site row of pages-admission.mjs, for the signature the reviewer made over this generation.
  function approveSite(generation, { run, signature }) {
    const step = stepOf(generation), turn = turnOf(step.turn);
    need(step.action === 'site' && turn.state === 'open' && hex(signature), 'not an open site step');
    tx(() => {
      need(db.prepare("UPDATE step SET state='approved',run=?,approval=? WHERE generation=? AND state='planned'").run(run, hash(signature), generation).changes === 1, 'already approved');
      if (one('SELECT 1 FROM publication WHERE target=?', target)) {
        db.prepare("UPDATE publication SET generation=?,prior=?,approval=?,state='ready',artifact=NULL,receipt=NULL WHERE target=?").run(generation, turn.prior, hash(signature), target);
      } else db.prepare("INSERT INTO publication VALUES(?,?,?,?,'ready',NULL,NULL)").run(target, generation, turn.prior, hash(signature));
    });
  }
  // Marks the step as started, before anything leaves. From here only an observation can close it.
  function begin(generation) {
    tx(() => {
      const step = stepOf(generation);
      need(turnOf(step.turn).state === 'open', 'publication is not open');
      need(!one("SELECT 1 FROM step WHERE turn=? AND seq<? AND state!='done'", step.turn, step.seq), 'an earlier step is not reconciled');
      setStep(generation, 'approved', 'pending');
    });
  }
  // observed.outcome: 'applied' with its receipt, or 'not_applied' and fenced (it can no longer happen). Anything else
  // leaves the step pending and the turn taken. Never call this from a timeout.
  function settle(generation, observed) {
    const step = stepOf(generation);
    if (observed?.outcome === 'applied' && observed.receipt) {
      tx(() => {
        setStep(generation, 'pending', 'done', String(observed.receipt));
        if (step.action !== 'site') return;
        const site = one('SELECT * FROM publication WHERE target=?', target);
        need(site.state === 'published' && site.generation === generation, 'the site row is not confirmed');
        const turn = turnOf(step.turn);
        db.prepare('UPDATE head SET digest=?,snapshot=?,generation=? WHERE target=?').run(site.artifact, turn.snapshot, generation, target);
        db.prepare("UPDATE turn SET state='published' WHERE id=?").run(turn.id);
      });
    } else if (observed?.outcome === 'not_applied' && observed.fenced === true && observed.receipt) {
      tx(() => {
        setStep(generation, 'pending', 'refused', String(observed.receipt));
        if (step.action === 'site') need(db.prepare("UPDATE publication SET state='void' WHERE target=? AND generation=? AND state IN ('ready','pending')").run(target, generation).changes === 1, 'site row');
        stop(step.turn);
      });
    } else refuse('result unknown: observe again, never repeat');
    return turnOf(step.turn).state;
  }
  // Data already written in production, or a recovery left half way, freezes both routes; otherwise the turn is free.
  function stop(id) {
    const turn = turnOf(id);
    const written = one("SELECT 1 FROM step WHERE turn=? AND environment='production' AND action='apply' AND state='done'", id);
    db.prepare('UPDATE turn SET state=? WHERE id=?').run(written || turn.recovers ? 'frozen' : 'closed', id);
  }
  // Gives the turn back before anything of the current step has started.
  function cancel(id) {
    tx(() => {
      need(turnOf(id).state === 'open' && !one("SELECT 1 FROM step WHERE turn=? AND state='pending'", id), 'a step is running');
      db.prepare("UPDATE step SET state='refused' WHERE turn=? AND state IN ('planned','approved')").run(id);
      db.prepare("UPDATE publication SET state='void' WHERE target=? AND state='ready'").run(target);
      stop(id);
    });
    return turnOf(id).state;
  }
  // What is served is not what was approved, and nobody is publishing: take the turn and stop both routes.
  function reportDrift(observedDigest) {
    return tx(() => {
      const now = head();
      if (observedDigest === now.digest || one("SELECT 1 FROM turn WHERE state IN ('open','frozen')")) return false;
      const id = `drift-${now.generation}-${String(observedDigest).slice(0, 12)}-${one('SELECT COUNT(*) AS n FROM turn').n}`;
      db.prepare("INSERT INTO turn VALUES(?,'code',?,?,?,NULL,'open')").run(id, now.snapshot, hash(String(observedDigest)), now.digest);
      db.prepare("UPDATE turn SET state='frozen' WHERE id=?").run(id);
      return id;
    });
  }
  const adopt = ({ digest, snapshot, generation }) => { need(hex(digest) && hex(snapshot) && !head(), 'baseline already set'); db.prepare('INSERT INTO head VALUES(?,?,?,?)').run(target, digest, snapshot, generation); };
  return { reserve, steps, approveImport, approveSite, begin, settle, cancel, reportDrift, adopt, head, turn: turnOf, step: stepOf };
}
