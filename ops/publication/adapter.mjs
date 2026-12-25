// Protected adapter: runs one approved step and closes it only with an observation. A lost answer leaves the step
// pending and the turn taken; recover() looks at the destination and never sends anything again.
import { publish, reconcile } from '../cloud/pages-admission.mjs';
import { GRAPH_DATASETS } from '../../server/src/import/scoped.js';
import { allowedChange, archive, manifestOf, packageId, sha256, unpack } from './package.mjs';
import { refuse } from './coordinator.mjs';

// Activation is a separate, reviewed decision (README.md, "Minimum requirements"). While closed, only synthetic
// destinations run: a destination says so itself and the real ones do not exist in this folder.
export const PUBLICATION_OPEN = false;
const allowed = (destination) => { if (!PUBLICATION_OPEN && destination?.synthetic !== true) refuse('publication is closed'); };

const documents = async (d1, dataset) => JSON.stringify((await d1.prepare('SELECT * FROM search_docs WHERE dataset=? ORDER BY scope, row_id').bind(dataset).all()).results);
// What D1 serves for these datasets, read back and hashed: rows and search documents and, once for the Deployments
// tabs, the relation graphs and company dossiers every one of those imports rebuilds ('@graph').
export async function readBack(d1, datasets) {
  const rows = {};
  for (const d of datasets) rows[d] = sha256(JSON.stringify((await d1.prepare('SELECT row_id, position, sheet_row, preview_rank, visibility, data, preview_data FROM premium_rows WHERE dataset=? ORDER BY row_id').bind(d).all()).results) + await documents(d1, d));
  if (datasets.some((d) => GRAPH_DATASETS.includes(d))) rows['@graph'] = sha256(JSON.stringify((await d1.prepare('SELECT scope, data FROM relation_graphs ORDER BY scope').all()).results) + await documents(d1, 'companies'));
  return rows;
}

// D1 step. d1 is the environment's database, reached only by the coordinator; send() starts the approved run.
export async function runImport(co, generation, row, { d1, send, worker, synthetic, clock }) {
  allowed({ synthetic });
  // The Worker is the program that imports: another one than the reviewed never runs this step.
  const step = co.step(generation), release = await workerRelease(worker, step.environment);
  if (release !== co.turn(step.turn).worker) { co.sawWorker(step.environment, release); refuse('the deployed Worker is not the reviewed one'); }
  co.begin(generation, clock());
  await d1.prepare(`INSERT INTO import_admission(generation,environment,scope,action,run,sha,body_hash,source_hash,values_hash)
    VALUES(?,?,?,?,?,?,?,?,?)`).bind(row.generation, row.environment, row.scope, row.action, row.run, row.sha, row.body_hash, row.source_hash, row.values_hash).run();
  try { await send(); } catch { /* the answer proves nothing: observe */ }
  return recoverImport(co, generation, { d1 });
}
// What the D1 row proves. It holds after 'reconciled' too: an import that committed always left its import id.
function outcomeOf(row, action) {
  if (!row || ['ready', 'pending'].includes(row.state)) return null;
  const applied = action === 'apply' ? Boolean(row.import_id) : JSON.parse(row.receipt ?? '{}').ok === true;
  return applied ? { outcome: 'applied', receipt: row.receipt ?? `observed ${row.import_id}` }
    : { outcome: 'not_applied', fenced: true, receipt: row.receipt ?? 'held before any commit' };
}
// Safe to repeat after a cut at any point: observation stored first, then D1 reconciled, then the step closed.
export async function recoverImport(co, generation, { d1, fence = false }) {
  const step = co.step(generation), read = () => d1.prepare('SELECT * FROM import_admission WHERE generation=?').bind(generation).first();
  if (step.action === 'site') refuse('not an import step');
  if (['done', 'refused'].includes(step.state)) return co.turn(step.turn).state;
  if (step.state !== 'pending') refuse('step has not started');
  let row = await read();
  if (fence && !row) {
    // The reservation never arrived. A closed one takes its generation, so a late one is refused.
    await d1.prepare("INSERT INTO import_admission(generation,environment,scope,action,run,sha,body_hash,source_hash,values_hash) VALUES(?,?,?,?,?,'-','-','-','-')")
      .bind(generation, step.environment, step.scope, step.action, `closed-${generation}`).run();
    row = await read();
  }
  if (fence && ['ready', 'pending'].includes(row.state)) {
    // The conditional update and the import's own transaction exclude each other: whichever commits first decides.
    await d1.prepare("UPDATE import_admission SET state='hold' WHERE generation=? AND state IN ('ready','pending')").bind(generation).run();
    row = await read();
  }
  if (row && (row.environment !== step.environment || row.scope !== step.scope || row.action !== step.action)) refuse('the reservation belongs to another step');
  const seen = outcomeOf(row, step.action);
  if (!seen) return 'pending';
  if (seen.outcome === 'applied' && step.action === 'apply') seen.rows = await readBack(d1, JSON.parse(step.scope));
  co.note(generation, seen);
  await d1.prepare("UPDATE import_admission SET state='reconciled' WHERE generation=? AND state!='reconciled'").bind(generation).run();
  return co.settle(generation);
}

// The release a Worker reports. observe() throws only when there was no answer at all, which proves nothing; an answer
// without identity, an error page included, is { release: null }. Each environment has its own bundle: the one of the other environment, or a bundle built
// without an identity, is never the reviewed one.
export async function workerRelease(worker, environment) {
  const { release, build } = await worker.observe() ?? {};
  return typeof release === 'string' && release && build === environment ? release : `unexpected ${build ?? 'build'} ${release ?? 'without identity'}`;
}
// What production holds now: the guarded rows of D1 and the release its Worker reports.
const production = async (co, d1, worker) => ({ ...await readBack(d1, co.guarded('production')), '@worker': await workerRelease(worker, 'production') });

// Worker step: sends the exact bundle that was reviewed and closes only with what the deployed Worker reports. A deploy
// has no expected previous version, so an attempt that did not show up is closed only when the destination fences it or
// the reviewer signs that its run has ended; otherwise the turn stays taken.
export async function runWorker(co, generation, { bundle, worker, clock }) {
  allowed(worker);
  if (co.step(generation).request !== sha256(bundle)) refuse('not the reviewed bundle');
  co.begin(generation, clock());
  try { await worker.deploy(bundle, generation); } catch { /* the answer proves nothing: observe */ }
  return recoverWorker(co, generation, { worker });
}
export async function recoverWorker(co, generation, { worker, fence = false, ended = null, keys, clock }) {
  const step = co.step(generation), turn = co.turn(step.turn), look = () => workerRelease(worker, step.environment);
  if (step.action !== 'worker') refuse('not a Worker step');
  if (['done', 'refused'].includes(step.state)) return turn.state;
  if (step.state !== 'pending') refuse('step has not started');
  if (step.observed) return co.settle(generation);
  let release = await look(), closed = false;
  if (release !== turn.worker && fence && worker.fence) closed = (await worker.fence(generation)).fenced === true;
  if (release !== turn.worker && ended) { co.workerEnded(generation, ended, keys, clock()); closed = true; }
  if (closed) release = await look(); // it may have arrived just before
  if (release === turn.worker) return co.settle(generation, { outcome: 'applied', receipt: release, rows: { '@worker': release } });
  if (!closed || (ended && release !== ended.release)) return 'pending';
  return co.settle(generation, { outcome: 'not_applied', fenced: true, receipt: ended ? `run ended: ${ended.evidence}` : 'fenced before the deployment', rows: { '@worker': release } });
}

// Site step: the exact archive that was reviewed. previous is the manifest of the version being served; d1 is
// production, read before promoting and again before the turn is released.
export async function runSite(co, db, generation, { files, previous, ctx, grant, tabs, keys, clock, site, d1, worker }) {
  allowed(site);
  const step = co.step(generation), turn = co.turn(step.turn), bytes = archive(files);
  if (packageId(files) !== turn.manifest) refuse('not the reserved package');
  if (!co.sameSnapshot(tabs, turn) || ctx.approval !== step.approval) refuse('not the reserved snapshot and approval');
  if (turn.kind !== 'rollback') allowedChange(turn.kind, previous, manifestOf(files));
  if (!co.productionMatches(turn, await production(co, d1, worker))) refuse('production data is not the reserved snapshot');
  co.begin(generation, clock());
  let reason;
  try { await publish(db, ctx, grant, bytes, tabs, keys, site, clock); } catch (e) { reason = e.message; }
  if (db.prepare('SELECT state FROM publication WHERE target=?').get(ctx.target).state !== 'published') return { state: 'pending', reason };
  return release(co, generation, d1, worker, sha256(bytes));
}
async function release(co, generation, d1, worker, receipt) {
  const rows = await production(co, d1, worker);
  if (!co.productionMatches(co.turn(co.step(generation).turn), rows)) return { state: 'pending', reason: 'production data changed: the turn is not released' };
  return { state: co.settle(generation, { outcome: 'applied', receipt, rows }) };
}
export async function recoverSite(co, db, generation, { ctx, site, d1, worker, fence = false, freeze = false }) {
  const step = co.step(generation);
  if (['done', 'refused'].includes(step.state)) return co.turn(step.turn).state;
  const row = db.prepare('SELECT * FROM publication WHERE target=?').get(ctx.target);
  if (row.generation !== generation) refuse('another generation holds the site');
  if (row.state === 'pending') {
    const seen = await site.observe(ctx.target);
    if (seen.generation === generation && sha256(seen.archive) === row.artifact) reconcile(db, ctx, seen);
  }
  if (db.prepare('SELECT state FROM publication WHERE target=?').get(ctx.target).state === 'published') {
    const { state } = await release(co, generation, d1, worker, row.artifact);
    return state === 'pending' && freeze ? co.freezeSite(generation, await workerRelease(worker, 'production')) : state;
  }
  if (!fence) return 'pending';
  const closed = await site.fence(ctx.target, generation);
  if (closed.fenced !== true || closed.active !== ctx.prior) return 'pending';
  return co.settle(generation, { outcome: 'not_applied', fenced: true, receipt: 'fenced before promotion' });
}
// Periodic check of what is served, site and Worker. A difference with nobody publishing stops both routes.
export async function watch(co, site, target, worker) {
  const seen = await site.observe(target);
  let digest = sha256(seen.archive);
  try { unpack(seen.archive); } catch { digest = `unreadable ${digest}`; }
  return co.reportDrift(digest, await workerRelease(worker, 'production'));
}
