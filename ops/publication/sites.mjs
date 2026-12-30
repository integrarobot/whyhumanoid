// Where the site is promoted. pointerSite is the shape that can give whole-package promotion and exclusion: versions
// are private until one transaction moves the pointer that every request reads. pagesModel reproduces what the GitHub
// Pages deployment API offers (artifact, build version, OIDC token): no expected previous version and no fence.
// Both are synthetic models: no network, no credentials.
import { createHash } from 'node:crypto';
import { unpack } from './package.mjs';

const hash = (b) => createHash('sha256').update(b).digest('hex');
const refuse = (reason) => { throw Error(`promotion refused: ${reason}`); };

export const pointerSchema = `
CREATE TABLE version(id TEXT PRIMARY KEY, archive BLOB NOT NULL);
CREATE TABLE pointer(target TEXT PRIMARY KEY, version TEXT NOT NULL, generation INTEGER NOT NULL, previous TEXT NOT NULL);
CREATE TABLE fence(target TEXT PRIMARY KEY, generation INTEGER NOT NULL);
CREATE TRIGGER version_fixed BEFORE UPDATE ON version BEGIN SELECT RAISE(ABORT,'versions are immutable'); END;
CREATE TRIGGER pointer_forward BEFORE UPDATE ON pointer WHEN NEW.generation<=OLD.generation BEGIN SELECT RAISE(ABORT,'old generation'); END;
`;

// admitted(target, generation, approval, digest): the coordinator's own row, read in the same transaction.
export function pointerSite(db, admitted) {
  const get = (sql, ...p) => db.prepare(sql).get(...p);
  const tx = (fn) => { db.exec('BEGIN IMMEDIATE'); try { const r = fn(); db.exec('COMMIT'); return r; } catch (e) { db.exec('ROLLBACK'); throw e; } };
  const served = (target) => get('SELECT p.*, v.archive FROM pointer p JOIN version v ON v.id=p.version WHERE p.target=?', target);
  return {
    privateStage: true, atomicPromotion: true,
    async stage(bytes, digest) {
      if (hash(bytes) !== digest) refuse('incomplete upload');
      unpack(bytes); // canonical archive only
      db.prepare('INSERT OR IGNORE INTO version VALUES(?,?)').run(digest, bytes);
      return { id: digest, archive: Buffer.from(get('SELECT archive FROM version WHERE id=?', digest).archive), complete: true };
    },
    async promote(target, id, digest, prior, generation, approval) {
      tx(() => {
        if (id !== digest || !get('SELECT 1 FROM version WHERE id=?', id)) refuse('unknown version');
        if (!admitted(target, generation, approval, digest)) refuse('no approval for this turn');
        if ((get('SELECT generation FROM fence WHERE target=?', target)?.generation ?? 0) >= generation) refuse('generation closed');
        if (db.prepare('UPDATE pointer SET previous=version,version=?,generation=? WHERE target=? AND version=? AND generation<?')
          .run(id, generation, target, prior, generation).changes !== 1) refuse('another version is being served');
      });
    },
    async observe(target) {
      const p = served(target);
      return { destination: target, version: p.version, active: p.version, archive: Buffer.from(p.archive), complete: true, previous: p.previous, generation: p.generation };
    },
    // After this, the generation can never be promoted, not even by a request already on its way.
    async fence(target, generation) {
      return tx(() => {
        if (served(target).generation === generation) return { fenced: false };
        db.prepare('INSERT INTO fence VALUES(?,?) ON CONFLICT(target) DO UPDATE SET generation=MAX(generation,excluded.generation)').run(target, generation);
        return { fenced: true, active: served(target).version };
      });
    },
    serve(target, path) { return unpack(Buffer.from(served(target).archive)).find((f) => f.path === path)?.bytes ?? null; },
    baseline(target, bytes, generation) { const id = hash(bytes); db.prepare('INSERT INTO version VALUES(?,?)').run(id, bytes); db.prepare('INSERT INTO pointer VALUES(?,?,?,?)').run(target, id, generation, id); return id; },
  };
}

// The last accepted deployment wins, whoever sends it and however old it is.
export function pagesModel(first) {
  let active = first, previous = first;
  return {
    async stage(bytes, digest) { return { id: digest, archive: Buffer.from(bytes), complete: true, bytes }; },
    async promote(_target, _id, _digest, _prior, _generation, _approval, bytes) { previous = active; active = Buffer.from(bytes); },
    async observe(target) { return { destination: target, version: hash(active), active: hash(active), archive: active, complete: true, previous: hash(previous) }; },
  };
}

// Exercises a provider on a disposable target instead of trusting its flags. make() returns { site, target, base, next,
// other, generation, grant(generation, digest) }; the archives are synthetic. Returns the failed guarantees.
export async function exclusionProblems(make) {
  const problems = [];
  const check = async (name, fn) => { let ok = false; try { ok = await fn(await make()); } catch { ok = false; } if (!ok) problems.push(name); };
  const push = (p, bytes, prior, generation, approval) => p.site.stage(bytes, hash(bytes)).then((s) => p.site.promote(p.target, s.id, hash(bytes), prior, generation, approval, bytes));
  const refused = (promise) => promise.then(() => false, () => true);
  const active = async (p) => (await p.site.observe(p.target)).active;
  await check('private stage', async (p) => { await p.site.stage(p.next, hash(p.next)); return await active(p) === hash(p.base); });
  await check('one winner of two simultaneous promotions', async (p) => {
    const a = p.grant(p.generation, hash(p.next)), b = p.grant(p.generation + 1, hash(p.other));
    const r = await Promise.allSettled([push(p, p.next, hash(p.base), p.generation, a), push(p, p.other, hash(p.base), p.generation + 1, b)]);
    return r.filter((x) => x.status === 'fulfilled').length === 1;
  });
  await check('an old promotion cannot come back', async (p) => {
    const a = p.grant(p.generation, hash(p.next)), b = p.grant(p.generation + 1, hash(p.other));
    await push(p, p.next, hash(p.base), p.generation, a);
    await push(p, p.other, hash(p.next), p.generation + 1, b);
    return await refused(push(p, p.next, hash(p.base), p.generation, a)) && await active(p) === hash(p.other);
  });
  await check('a promotion without approval is refused', async (p) => await refused(push(p, p.next, hash(p.base), p.generation, 'f'.repeat(64))) && await active(p) === hash(p.base));
  await check('a closed generation cannot arrive late', async (p) => {
    const a = p.grant(p.generation, hash(p.next));
    return (await p.site.fence(p.target, p.generation)).fenced === true && await refused(push(p, p.next, hash(p.base), p.generation, a)) && await active(p) === hash(p.base);
  });
  return problems;
}
