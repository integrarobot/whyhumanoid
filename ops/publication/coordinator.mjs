// Single private coordinator of a publication: one turn at a time, from review until D1 and the site are reconciled.
// It needs a durable transactional database that outlives any job (prepare().run/get/all and a synchronous
// transaction). SQLite here is the local model; a CI disk is not such a database.
import { schema as siteSchema, sitePayload, tabTags } from '../cloud/pages-admission.mjs';
import { DATASETS_BY_ID } from '../../server/src/datasets.js';
import { extraReadTabs, GRAPH_DATASETS } from '../../server/src/import/scoped.js';
import { createHash, createHmac, timingSafeEqual } from 'node:crypto';

const hash = (b) => createHash('sha256').update(b).digest('hex');
const hex = (s) => typeof s === 'string' && /^[0-9a-f]{64}$/.test(s);
export const refuse = (reason) => { throw Error(`publication refused: ${reason}`); };
const need = (ok, reason) => { if (!ok) refuse(reason); };

export const schema = `${siteSchema}
CREATE TABLE turn(
 id TEXT PRIMARY KEY, kind TEXT NOT NULL CHECK(kind IN ('data','editorial','code','rollback')),
 snapshot TEXT NOT NULL, manifest TEXT NOT NULL, worker TEXT NOT NULL, prior TEXT NOT NULL, recovers TEXT UNIQUE,
 state TEXT NOT NULL CHECK(state IN ('open','frozen','published','closed','recovered'))
);
CREATE UNIQUE INDEX one_turn ON turn((1)) WHERE state IN ('open','frozen');
CREATE TABLE step(
 generation INTEGER PRIMARY KEY, turn TEXT NOT NULL REFERENCES turn(id), seq INTEGER NOT NULL,
 environment TEXT NOT NULL CHECK(environment IN ('test','production')),
 action TEXT NOT NULL CHECK(action IN ('worker','dry','apply','site')), scope TEXT NOT NULL,
 run TEXT UNIQUE, approval TEXT UNIQUE,
 state TEXT NOT NULL DEFAULT 'planned' CHECK(state IN ('planned','approved','pending','done','refused')),
 request TEXT, expires INTEGER, observed TEXT, receipt TEXT, UNIQUE(turn,seq)
);
-- Every reading, package and Worker once confirmed together: the only ones a rollback may return to.
CREATE TABLE confirmed(digest TEXT NOT NULL, snapshot TEXT NOT NULL, worker TEXT NOT NULL, PRIMARY KEY(digest,snapshot,worker));
-- What each D1 holds now, per guarded dataset: the hash of the tab it came from and of the rows read back from D1.
-- '@graph' is what the Deployments imports rebuild and '@worker' the release the deployed Worker reports.
CREATE TABLE held(environment TEXT NOT NULL, dataset TEXT NOT NULL, tab TEXT NOT NULL, rows TEXT NOT NULL, generation INTEGER NOT NULL, PRIMARY KEY(environment,dataset));
CREATE TABLE reading(snapshot TEXT PRIMARY KEY, tabs TEXT NOT NULL);
CREATE TABLE head(target TEXT PRIMARY KEY, digest TEXT NOT NULL, snapshot TEXT NOT NULL, generation INTEGER NOT NULL);
CREATE TRIGGER step_way BEFORE UPDATE ON step WHEN NEW.generation!=OLD.generation OR NEW.turn!=OLD.turn OR NEW.seq!=OLD.seq
 OR NEW.environment!=OLD.environment OR NEW.action!=OLD.action OR NEW.scope!=OLD.scope
 OR (OLD.approval IS NOT NULL AND (NEW.approval IS NOT OLD.approval OR NEW.run IS NOT OLD.run OR NEW.request IS NOT OLD.request OR NEW.expires IS NOT OLD.expires))
 OR (OLD.observed IS NOT NULL AND NEW.observed IS NOT OLD.observed) OR NOT (
 (OLD.state='pending' AND NEW.state='pending' AND OLD.observed IS NULL AND NEW.observed IS NOT NULL) OR
 (OLD.state='planned' AND NEW.state IN ('approved','refused')) OR (OLD.state='approved' AND NEW.state IN ('pending','refused')) OR
 (OLD.state='pending' AND NEW.state IN ('done','refused') AND NEW.receipt IS NOT NULL AND NEW.observed IS NOT NULL))
 BEGIN SELECT RAISE(ABORT,'step refused'); END;
-- INSERT OR REPLACE deletes without firing the delete triggers: refuse the insert itself.
CREATE TRIGGER step_new BEFORE INSERT ON step WHEN NEW.state!='planned' OR NEW.approval IS NOT NULL OR NEW.run IS NOT NULL
 OR EXISTS (SELECT 1 FROM step WHERE generation=NEW.generation OR (turn=NEW.turn AND seq=NEW.seq))
 BEGIN SELECT RAISE(ABORT,'step refused'); END;
CREATE TRIGGER turn_new BEFORE INSERT ON turn WHEN NEW.state!='open' OR EXISTS (SELECT 1 FROM turn WHERE id=NEW.id
 OR state IN ('open','frozen') OR recovers=NEW.recovers) BEGIN SELECT RAISE(ABORT,'turn refused'); END;
CREATE TRIGGER step_kept BEFORE DELETE ON step BEGIN SELECT RAISE(ABORT,'history is kept'); END;
CREATE TRIGGER turn_kept BEFORE DELETE ON turn BEGIN SELECT RAISE(ABORT,'history is kept'); END;
CREATE TRIGGER turn_way BEFORE UPDATE ON turn WHEN NEW.id!=OLD.id OR NEW.kind!=OLD.kind OR NEW.snapshot!=OLD.snapshot
 OR NEW.manifest!=OLD.manifest OR NEW.worker!=OLD.worker OR NEW.prior!=OLD.prior OR NEW.recovers IS NOT OLD.recovers OR NOT (
 (OLD.state='open' AND NEW.state IN ('published','closed','frozen')) OR (OLD.state='frozen' AND NEW.state='recovered'))
 BEGIN SELECT RAISE(ABORT,'turn refused'); END;
`;

// The frozen workbook reading: every tab with the hash of its exact typed values, in order.
export const snapshotIndex = (tabs) => tabs.map(([name, rows]) => [name, hash(JSON.stringify(rows))]);
export const snapshotId = (index) => hash(JSON.stringify(index));

const tabOf = (dataset) => DATASETS_BY_ID.get(dataset)?.tab ?? refuse(`unknown dataset ${dataset}`);
const isDataset = (h) => !h.dataset.startsWith('@');
// The tabs the Worker reads for a request, in its order (server/src/worker.js, importFromWorkbook).
export const tabsFor = (datasets) => [...new Set([...datasets.map(tabOf), ...extraReadTabs(datasets)])];

export const sign = (key, payload) => createHmac('sha256', key).update(JSON.stringify(payload)).digest('hex');
// What the independent reviewer signs for a D1 step: the exact run, code, request, workbook, tab values and base.
export const importPayload = (step, turn, { run, sha, bodyHash, sourceHash, tags, issued, expires }) => ['wh-import-v1', step.environment,
  step.generation, step.action, step.scope, run, sha, bodyHash, sourceHash, tags, turn.id, turn.snapshot, turn.prior, issued, expires, turn.worker];
// And for a Worker step: the exact bundle, and the code and data it must report once deployed.
export const workerPayload = (step, turn, { run, sha, bundle, issued, expires }) => ['wh-worker-v1', step.environment, step.generation, run, sha, bundle, turn.worker, turn.id, turn.snapshot, turn.prior, issued, expires];

export const workerEndedPayload = (step, { release, evidence, issued, expires }) => ['wh-worker-ended-v1', step.environment, step.generation, step.run, step.approval, release, evidence, issued, expires];

// tx runs a synchronous callback in one transaction; a host without SQL BEGIN passes its own.
export function coordinator(db, { target = 'pages-production', tx: hostTx = null } = {}) {
  const tx = hostTx ?? ((fn) => { db.exec('BEGIN IMMEDIATE'); try { const r = fn(); db.exec('COMMIT'); return r; } catch (e) { db.exec('ROLLBACK'); throw e; } });
  const one = (sql, ...p) => db.prepare(sql).get(...p);
  const turnOf = (id) => one('SELECT * FROM turn WHERE id=?', id) ?? refuse('unknown publication');
  const stepOf = (g) => one('SELECT * FROM step WHERE generation=?', g) ?? refuse('unknown generation');
  const inForce = (issued, expires, now) => Number.isSafeInteger(issued) && Number.isSafeInteger(expires) && issued <= now && now < expires && expires - issued <= 900;
  const setStep = (g, from, to, receipt = null) => need(db.prepare('UPDATE step SET state=?,receipt=? WHERE generation=? AND state=?').run(to, receipt, g, from).changes === 1, `step is not ${from}`);
  const head = () => one('SELECT * FROM head WHERE target=?', target);

  // Reserves the only turn. imports: the dataset lists to import, in order; every other kind changes the site alone.
  // worker: the release id of the reviewed commit (server/scripts/release-id.mjs). Where the deployed Worker holds another
  // one, it is deployed before that environment's imports, so code, compiled data, D1 and site belong to one publication.
  // A frozen publication releases its turn only to the one that names it in recovers.
  function reserve({ id, kind, snapshot, manifest, worker, index, imports = [], recovers = null }) {
    need(typeof id === 'string' && id && hex(snapshot) && hex(manifest) && hex(worker), 'incomplete proposal');
    need(Array.isArray(index) && snapshotId(index) === snapshot && new Map(index).size === index.length, 'index is not the snapshot');
    need(kind === 'data' || kind === 'rollback' || !imports.length, 'only data and rollback import');
    const scopes = imports.flat();
    need(imports.every((d) => Array.isArray(d) && d.length) && new Set(scopes).size === scopes.length, 'invalid imports');
    return tx(() => {
      const now = head() ?? refuse('no confirmed baseline');
      need(kind === 'data' || kind === 'rollback' || snapshot === now.snapshot, 'the approved snapshot must not change');
      const active = one("SELECT * FROM turn WHERE state IN ('open','frozen')");
      if (active) {
        need(active.state === 'frozen' && recovers === active.id, 'another publication holds the turn');
        db.prepare("UPDATE turn SET state='recovered' WHERE id=?").run(active.id);
      } else need(!recovers, 'nothing to recover');
      if (kind === 'rollback') need(one('SELECT 1 FROM confirmed WHERE snapshot=? AND worker=?', snapshot, worker), 'a rollback returns to a confirmed snapshot');
      // Production must end with exactly this snapshot in every guarded dataset, whatever earlier attempts left there.
      const held = heldRows('production').filter(isDataset), tabs = new Map(index);
      for (const d of scopes) need(held.some((h) => h.dataset === d), `${d} is not a guarded dataset`);
      const missing = held.filter((h) => tabs.get(tabOf(h.dataset)) !== h.tab && !scopes.includes(h.dataset)).map((h) => h.dataset);
      need(!missing.length, `production data would differ from the snapshot in: ${missing.join(', ')}`);
      db.prepare('INSERT OR IGNORE INTO reading VALUES(?,?)').run(snapshot, JSON.stringify(index));
      db.prepare("INSERT INTO turn VALUES(?,?,?,?,?,?,?,'open')").run(id, kind, snapshot, manifest, worker, now.digest, recovers);
      let g = Math.max(one('SELECT MAX(generation) AS g FROM step').g ?? 0, now.generation), seq = 0;
      const add = (environment, action, scope) => db.prepare('INSERT INTO step(generation,turn,seq,environment,action,scope) VALUES(?,?,?,?,?,?)').run(++g, id, ++seq, environment, action, scope);
      for (const environment of ['test', 'production']) {
        if (deployed(environment) !== worker) { need(kind !== 'editorial', 'an editorial publication cannot change the Worker'); add(environment, 'worker', '[]'); }
        for (const d of imports) for (const a of ['dry', 'apply']) add(environment, a, JSON.stringify(d));
      }
      add('production', 'site', imports.length || kind !== 'editorial' && kind !== 'code' ? 'snapshot' : 'unchanged');
      return steps(id);
    });
  }
  const heldRows = (environment) => db.prepare('SELECT * FROM held WHERE environment=? ORDER BY dataset').all(environment);
  const deployed = (environment) => one("SELECT rows FROM held WHERE environment=? AND dataset='@worker'", environment)?.rows;
  // A Worker nobody approved here never counts as deployed, even if a later proposal names the same release.
  const UNAPPROVED = 'unapproved ';
  const sawWorker = (environment, release) => { if (deployed(environment) !== release) holdWorker(environment, UNAPPROVED + release, one('SELECT MAX(generation) AS g FROM held').g); };
  const holdWorker = (environment, release, generation) => db.prepare("UPDATE held SET rows=?,generation=? WHERE environment=? AND dataset='@worker'").run(String(release), generation, environment);
  const steps = (id) => db.prepare('SELECT * FROM step WHERE turn=? ORDER BY seq').all(id).map((s) => ({ ...s }));

  // Checks the reviewer's signature over the frozen values and returns the row the importer needs. No signature, no row.
  function approveImport(generation, { run, sha, body, workbook, index, tabs, issued, expires, signature }, keys, now) {
    const step = stepOf(generation), turn = turnOf(step.turn);
    need(['dry', 'apply'].includes(step.action) && turn.state === 'open', 'not an open import step');
    need(typeof run === 'string' && /^[1-9][0-9]*$/.test(run) && /^[0-9a-f]{40}$/.test(sha ?? ''), 'invalid run');
    need(Object.keys(body ?? {}).every((k) => ['datasets', 'dry_run', 'relations_config'].includes(k)), 'a request limited to some ids cannot stand for its scope');
    need(JSON.stringify(body?.datasets) === step.scope && (body.dry_run === true) === (step.action === 'dry'), 'request does not match the step');
    need(snapshotId(index) === turn.snapshot, 'not the reserved snapshot');
    const frozen = new Map(index);
    need(JSON.stringify(tabs.map((t) => t[0])) === JSON.stringify(tabsFor(body.datasets)), 'not the tabs this scope reads');
    need(snapshotIndex(tabs).every(([name, h]) => frozen.get(name) === h), 'tabs differ from the reserved snapshot');
    need(inForce(issued, expires, now), 'approval not in force');
    need(Buffer.isBuffer(keys.review) && keys.review.length >= 32 && !keys.review.equals(keys.tabs), 'review key');
    const tags = tabTags(keys.tabs, step.environment, generation, tabs);
    const bodyHash = hash(JSON.stringify(body)), sourceHash = hash(workbook);
    // The same request in every environment, and the import exactly as it was tried in its dry run.
    const request = hash(JSON.stringify([body.datasets, body.relations_config ?? null]));
    need(!one('SELECT 1 FROM step WHERE turn=? AND scope=? AND request IS NOT NULL AND request!=?', step.turn, step.scope, request), 'request differs from an earlier step');
    const expected = sign(keys.review, importPayload(step, turn, { run, sha, bodyHash, sourceHash, tags, issued, expires }));
    need(hex(signature) && timingSafeEqual(Buffer.from(expected, 'hex'), Buffer.from(signature, 'hex')), 'signature');
    tx(() => need(db.prepare("UPDATE step SET state='approved',run=?,approval=?,request=?,expires=? WHERE generation=? AND state='planned'").run(run, hash(signature), request, expires, generation).changes === 1, 'already approved'));
    return { generation, environment: step.environment, scope: step.scope, action: step.action, run, sha, body_hash: bodyHash, source_hash: sourceHash, values_hash: JSON.stringify(tags) };
  }

  // The reviewer signs one bundle for one environment. Its hash is kept, so no other bytes can be deployed in this step.
  function approveWorker(generation, { run, sha, bundle, issued, expires, signature }, keys, now) {
    const step = stepOf(generation), turn = turnOf(step.turn);
    need(step.action === 'worker' && turn.state === 'open', 'not an open Worker step');
    need(typeof run === 'string' && /^[1-9][0-9]*$/.test(run) && /^[0-9a-f]{40}$/.test(sha ?? '') && hex(bundle), 'invalid Worker approval');
    need(inForce(issued, expires, now), 'approval not in force');
    need(Buffer.isBuffer(keys.review) && keys.review.length >= 32, 'review key');
    const expected = sign(keys.review, workerPayload(step, turn, { run, sha, bundle, issued, expires }));
    need(hex(signature) && timingSafeEqual(Buffer.from(expected, 'hex'), Buffer.from(signature, 'hex')), 'signature');
    tx(() => need(db.prepare("UPDATE step SET state='approved',run=?,approval=?,request=?,expires=? WHERE generation=? AND state='planned'").run(run, hash(signature), bundle, expires, generation).changes === 1, 'already approved'));
  }
  // A destination without a fence: the reviewer signs that the run of this step has ended, so its deployment cannot
  // arrive any more, and what the Worker reported afterwards.
  function workerEnded(generation, { release, evidence, issued, expires, signature }, keys, now) {
    const step = stepOf(generation);
    const expected = sign(keys.review, workerEndedPayload(step, { release, evidence, issued, expires }));
    need(step.action === 'worker' && step.state === 'pending' && typeof evidence === 'string' && evidence && inForce(issued, expires, now), 'invalid end of run');
    need(hex(signature) && timingSafeEqual(Buffer.from(expected, 'hex'), Buffer.from(signature, 'hex')), 'signature');
  }

  // Opens the site row of pages-admission.mjs only for a signature over this turn: its frozen snapshot, base, scope and
  // archive. A valid signature over any other snapshot is refused here, before anything is admitted.
  function approveSite(generation, { ctx, grant, tabs, digest, size }, keys, now) {
    const step = stepOf(generation), turn = turnOf(step.turn);
    const { run } = ctx, { signature, issued, expires } = grant;
    need(step.action === 'site' && turn.state === 'open', 'not an open site step');
    need(sameSnapshot(tabs, turn), 'tabs are not the reserved snapshot');
    need(ctx.target === target && ctx.environment === step.environment && ctx.generation === generation && ctx.prior === turn.prior && ctx.scope === step.scope && ctx.worker === turn.worker, 'not this turn');
    need(typeof run === 'string' && /^[1-9][0-9]*$/.test(run) && /^[0-9a-f]{40}$/.test(ctx.sha ?? '') && hex(digest) && Number.isSafeInteger(size) && size > 0, 'invalid site approval');
    need(inForce(issued, expires, now), 'approval not in force');
    need(Buffer.isBuffer(keys.review) && keys.review.length >= 32 && !keys.review.equals(keys.tabs), 'review key');
    const expected = sign(keys.review, sitePayload(ctx, tabTags(keys.tabs, step.environment, generation, tabs), digest, size, grant));
    need(hex(signature) && timingSafeEqual(Buffer.from(expected, 'hex'), Buffer.from(signature, 'hex')), 'signature');
    if (turn.kind === 'rollback') need(one('SELECT 1 FROM confirmed WHERE digest=? AND snapshot=? AND worker=?', digest, turn.snapshot, turn.worker), 'a rollback serves a confirmed package');
    tx(() => {
      need(db.prepare("UPDATE step SET state='approved',run=?,approval=?,request=?,expires=? WHERE generation=? AND state='planned'").run(run, hash(signature), ctx.sha, expires, generation).changes === 1, 'already approved');
      if (one('SELECT 1 FROM publication WHERE target=?', target)) {
        db.prepare("UPDATE publication SET generation=?,prior=?,approval=?,state='ready',artifact=NULL,receipt=NULL WHERE target=?").run(generation, turn.prior, hash(signature), target);
      } else db.prepare("INSERT INTO publication VALUES(?,?,?,?,'ready',NULL,NULL)").run(target, generation, turn.prior, hash(signature));
    });
  }
  // What the reviewer signed for a site step: the only commit that generation may publish.
  function signed(generation) {
    const step = one("SELECT * FROM step WHERE generation=? AND action='site' AND approval IS NOT NULL", generation);
    return step ? { sha: step.request, approval: step.approval, worker: turnOf(step.turn).worker, pending: step.state === 'pending' } : null;
  }
  const sameSnapshot = (tabs, turn) => Array.isArray(tabs) && snapshotId(snapshotIndex(tabs)) === turn.snapshot;
  // Marks the step as started, before anything leaves. From here only an observation can close it.
  // An approval that expired while it waited never starts.
  function begin(generation, now) {
    tx(() => {
      const step = stepOf(generation);
      need(step.state !== 'approved' || (Number.isSafeInteger(now) && now < step.expires), 'approval not in force');
      need(turnOf(step.turn).state === 'open', 'publication is not open');
      need(!one("SELECT 1 FROM step WHERE turn=? AND seq<? AND state!='done'", step.turn, step.seq), 'an earlier step is not reconciled');
      setStep(generation, 'approved', 'pending');
    });
  }
  // Stores what was seen, once, before anything acts on it. observed.outcome: 'applied' with its receipt, or
  // 'not_applied' and fenced (it can no longer happen). An import adds the rows read back per dataset, and the site the
  // rows of every guarded production dataset. Anything else is unknown: the step stays pending and the turn taken.
  function note(generation, observed) {
    const step = stepOf(generation), rows = observed?.rows ?? {};
    const known = observed?.receipt && (observed.outcome === 'applied' || (observed.outcome === 'not_applied' && observed.fenced === true));
    need(known, 'result unknown: observe again, never repeat');
    if (observed.outcome === 'applied' && step.action === 'apply') need(JSON.parse(step.scope).every((d) => hex(rows[d])), 'the imported rows were not read back');
    if (observed.outcome === 'not_applied' && step.action === 'worker') need(typeof rows['@worker'] === 'string' && rows['@worker'] !== turnOf(step.turn).worker, 'what the Worker reports was not read');
    if (observed.outcome === 'applied' && step.action === 'worker') need(rows['@worker'] === turnOf(step.turn).worker, 'the deployed Worker does not report the reviewed release');
    if (observed.outcome === 'applied' && step.action === 'site') need(productionMatches(turnOf(step.turn), rows), 'production data is not the reserved snapshot');
    const value = JSON.stringify({ outcome: observed.outcome, receipt: String(observed.receipt), rows });
    if (step.observed) { need(JSON.parse(step.observed).outcome === observed.outcome, 'a different result was already observed'); return; }
    need(db.prepare("UPDATE step SET observed=? WHERE generation=? AND state='pending'").run(value, generation).changes === 1, 'step is not pending');
  }
  // rows: { dataset: hash } just read from production D1. They must be the ones left by the last reconciled import, and
  // that import must have loaded this turn's snapshot.
  function productionMatches(turn, rows) {
    const tabs = new Map(JSON.parse(one('SELECT tabs FROM reading WHERE snapshot=?', turn.snapshot).tabs));
    return deployed('production') === turn.worker && heldRows('production').every((h) => rows[h.dataset] === h.rows && (!isDataset(h) || tabs.get(tabOf(h.dataset)) === h.tab));
  }
  // Closes the step with the stored observation. Calling it again gives the same answer.
  function settle(generation, observed) {
    if (['done', 'refused'].includes(stepOf(generation).state)) return turnOf(stepOf(generation).turn).state;
    if (observed) note(generation, observed);
    tx(() => {
      const step = stepOf(generation), turn = turnOf(step.turn), seen = JSON.parse(step.observed ?? 'null') ?? refuse('nothing observed');
      setStep(generation, 'pending', seen.outcome === 'applied' ? 'done' : 'refused', seen.receipt);
      if (seen.outcome === 'not_applied') {
        // The Worker may answer with something nobody approved here: from now on that is what this environment holds.
        if (step.action === 'worker' && seen.rows['@worker'] !== deployed(step.environment)) { sawWorker(step.environment, seen.rows['@worker']); stop(step.turn); return; }
        if (step.action === 'site') need(db.prepare("UPDATE publication SET state='void' WHERE target=? AND generation=? AND state IN ('ready','pending')").run(target, generation).changes === 1, 'site row');
        stop(step.turn);
      } else if (step.action === 'apply') {
        const tabs = new Map(JSON.parse(one('SELECT tabs FROM reading WHERE snapshot=?', turn.snapshot).tabs));
        for (const d of JSON.parse(step.scope)) db.prepare('UPDATE held SET tab=?,rows=?,generation=? WHERE environment=? AND dataset=?').run(tabs.get(tabOf(d)), seen.rows[d], generation, step.environment, d);
        if (seen.rows['@graph']) db.prepare("UPDATE held SET rows=?,generation=? WHERE environment=? AND dataset='@graph'").run(seen.rows['@graph'], generation, step.environment);
      } else if (step.action === 'worker') {
        holdWorker(step.environment, seen.rows['@worker'], generation);
      } else if (step.action === 'site') {
        const site = one('SELECT * FROM publication WHERE target=?', target);
        need(site.state === 'published' && site.generation === generation, 'the site row is not confirmed');
        need(productionMatches(turn, seen.rows), 'production data is not the reserved snapshot');
        db.prepare('UPDATE head SET digest=?,snapshot=?,generation=? WHERE target=?').run(site.artifact, turn.snapshot, generation, target);
        db.prepare('INSERT OR IGNORE INTO confirmed VALUES(?,?,?)').run(site.artifact, turn.snapshot, turn.worker);
        db.prepare("UPDATE turn SET state='published' WHERE id=?").run(turn.id);
      }
    });
    return turnOf(stepOf(generation).turn).state;
  }
  // Data or a Worker already in production, or a recovery left half way, freezes both routes; otherwise the turn is free.
  function stop(id) {
    const turn = turnOf(id);
    const written = one("SELECT 1 FROM step WHERE turn=? AND environment='production' AND action IN ('worker','apply') AND state='done'", id);
    db.prepare('UPDATE turn SET state=? WHERE id=?').run(written || turn.recovers || deployed('production').startsWith(UNAPPROVED) ? 'frozen' : 'closed', id);
  }
  // The site was promoted and the production Worker or data changed before the confirmation. The site being served is
  // recorded, nothing is confirmed, and the turn freezes. What differs is marked, so that a recovery must put it right.
  function freezeSite(generation, rows) {
    tx(() => {
      const step = stepOf(generation), turn = turnOf(step.turn), site = one('SELECT * FROM publication WHERE target=?', target);
      need(step.action === 'site' && step.state === 'pending' && !step.observed && site.state === 'published' && site.generation === generation, 'the site was not promoted by this step');
      need(!productionMatches(turn, rows), 'production is the reviewed one: confirm the site');
      db.prepare('UPDATE step SET observed=? WHERE generation=?').run(JSON.stringify({ outcome: 'applied', receipt: site.artifact, rows }), generation);
      setStep(generation, 'pending', 'done', site.artifact);
      db.prepare('UPDATE head SET digest=?,snapshot=?,generation=? WHERE target=?').run(site.artifact, turn.snapshot, generation, target);
      const changed = heldRows('production').filter((h) => rows[h.dataset] !== h.rows).map((h) => h.dataset);
      if (changed.includes('@worker')) sawWorker('production', rows['@worker']);
      for (const h of heldRows('production').filter(isDataset)) if (changed.includes(h.dataset) || (changed.includes('@graph') && GRAPH_DATASETS.includes(h.dataset))) db.prepare("UPDATE held SET tab='changed' WHERE environment='production' AND dataset=?").run(h.dataset);
      db.prepare("UPDATE turn SET state='frozen' WHERE id=?").run(turn.id);
    });
    return 'frozen';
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
  function reportDrift(observedDigest, worker) {
    return tx(() => {
      const now = head();
      // Under a frozen turn there is nothing more to stop, but its recovery must know which Worker is there.
      if (one("SELECT 1 FROM turn WHERE state='frozen'")) sawWorker('production', worker);
      if ((observedDigest === now.digest && worker === deployed('production')) || one("SELECT 1 FROM turn WHERE state IN ('open','frozen')")) return false;
      const id = `drift-${now.generation}-${String(observedDigest === now.digest ? worker : observedDigest).slice(0, 12)}-${one('SELECT COUNT(*) AS n FROM turn').n}`;
      db.prepare("INSERT INTO turn VALUES(?,'code',?,?,?,?,NULL,'open')").run(id, now.snapshot, hash(String(observedDigest)), deployed('production'), now.digest);
      db.prepare("UPDATE turn SET state='frozen' WHERE id=?").run(id);
      sawWorker('production', worker);
      return id;
    });
  }
  // First confirmed state. rows: { environment: { dataset: hash } }, read from each D1 for every guarded dataset.
  const adopt = ({ digest, index, generation, rows }) => tx(() => {
    need(hex(digest) && Array.isArray(index) && !head(), 'baseline already set');
    need(['test', 'production'].every((e) => hex(rows[e]['@worker'])), 'no baseline for the Worker');
    const snapshot = snapshotId(index), tabs = new Map(index);
    db.prepare('INSERT INTO head VALUES(?,?,?,?)').run(target, digest, snapshot, generation);
    db.prepare('INSERT INTO confirmed VALUES(?,?,?)').run(digest, snapshot, rows.production['@worker']);
    db.prepare('INSERT INTO reading VALUES(?,?)').run(snapshot, JSON.stringify(index));
    for (const environment of ['test', 'production']) for (const [d, h] of Object.entries(rows[environment])) {
      need(hex(h) && (d.startsWith('@') || tabs.has(tabOf(d))), `no baseline for ${d}`);
      db.prepare('INSERT INTO held VALUES(?,?,?,?,?)').run(environment, d, d.startsWith('@') ? '' : tabs.get(tabOf(d)), h, generation);
    }
  });
  return { reserve, steps, approveImport, approveWorker, workerEnded, approveSite, signed, begin, note, settle, cancel, sawWorker, freezeSite, reportDrift, adopt, head, sameSnapshot, productionMatches,
    guarded: (environment) => heldRows(environment).filter(isDataset).map((h) => h.dataset), turn: turnOf, step: stepOf };
}
