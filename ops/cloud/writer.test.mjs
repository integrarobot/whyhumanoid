// The single writer with a synthetic queue: files stand in for Script Properties, and an object for the spreadsheet.
// No Google service takes part, so this says nothing about a real spreadsheet.
import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import vm from 'node:vm';
import { join } from 'node:path';
import writer from './writer.js';

const { advance, createQueue, releaseHold } = writer;
const [atlas, second] = ['a'.repeat(64), 'b'.repeat(64)];
const CELLS = 689;

function fixture(t, change = {}) {
  const dir = fs.mkdtempSync(join(os.tmpdir(), 'wh-writer-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const file = join(dir, 'ledger');
  const store = { getProperty: () => fs.readFileSync(file, 'utf8'), setProperty: (_, s) => fs.writeFileSync(file, s) };
  const state = () => JSON.parse(store.getProperty());
  store.setProperty('', JSON.stringify({ ...createQueue('e1', [{ batch: 'atlas-synthetic', digest: atlas }, { batch: 'second-synthetic', digest: second }]), enabled: true, localRetired: true, ...change }));
  const lock = {
    tryLock() { try { fs.mkdirSync(`${file}.lock`); return true; } catch { return false; } },
    releaseLock() { fs.rmdirSync(`${file}.lock`); },
  };
  const io = {
    epoch: 'e1', count: CELLS, job: atlas, stamp: '', cells: Array(CELLS).fill('before'), writes: 0,
    validateAndHash: () => io.job, read: () => io.cells, receipt: () => io.stamp,
    atomicBatch(digest) { io.writes += 1; io.cells = Array(CELLS).fill('after'); io.stamp = digest; },
  };
  return { io, store, state, write: io.atomicBatch, call: (digest = atlas) => advance(lock, store, io, digest), release: (e) => releaseHold(lock, store, 'e1', e) };
}
const evidence = { digest: atlas, independentReadback: true, publicChecks: true, reviewer: 'codex' };

test('one job: written once, verified, then held until a reviewed release', (t) => {
  const f = fixture(t);
  assert.deepEqual(f.call(), { digest: atlas, cells: CELLS, status: 'verified' });
  assert.equal(f.call(), 'already verified');
  assert.equal(f.state().phase, 'publication-hold');
  f.io.job = second;
  assert.throws(() => f.call(second), /hold/);
  for (const missing of ['independentReadback', 'publicChecks', 'reviewer']) assert.throws(() => f.release({ ...evidence, [missing]: undefined }), /release needs/);
  assert.throws(() => f.release({ ...evidence, digest: second }), /nothing to release/);
  assert.equal(f.release(evidence), 'second-synthetic');
  assert.throws(() => f.release(evidence), /nothing to release/);
  assert.equal(f.io.writes, 1);
  Object.assign(f.io, { cells: Array(CELLS).fill('before'), stamp: '' });
  assert.equal(f.call(second).status, 'verified');
  assert.equal(f.release({ ...evidence, digest: second }), 'queue finished');
});

test('timeout after commit: the next run finds cells and receipt and writes nothing', (t) => {
  const f = fixture(t);
  f.io.atomicBatch = (d) => { f.write(d); throw Error('timeout'); };
  assert.throws(() => f.call(), /timeout/);
  assert.equal(f.state().phase, 'pending');
  assert.equal(f.call().status, 'verified');
  assert.equal(f.io.writes, 1);
});

for (const [name, half] of [['nothing written', () => {}], ['cells without receipt', (io) => { io.cells = Array(CELLS).fill('after'); }], ['receipt without cells', (io) => { io.stamp = atlas; }], ['one cell', (io) => { io.cells[0] = 'after'; }]]) {
  test(`timeout with ${name}: held, never sent again`, (t) => {
    const f = fixture(t);
    let sent = 0;
    f.io.atomicBatch = () => { sent += 1; half(f.io); throw Error('timeout'); };
    assert.throws(() => f.call(), /timeout/);
    for (let i = 0; i < 2; i += 1) assert.throws(() => f.call(), /hold for reconciliation/);
    assert.equal(sent, 1);
    assert.equal(f.state().phase, 'pending');
  });
}

test('two runs at once: the second is turned away', (t) => {
  const f = fixture(t);
  f.io.atomicBatch = (d) => { assert.throws(() => f.call(), /busy/); f.write(d); };
  assert.equal(f.call().status, 'verified');
  assert.equal(f.io.writes, 1);
});

for (const [name, change, act, pattern] of [
  ['the previous writer not retired', { localRetired: false }, (f) => f.call(), /fence/],
  ['a writer of an earlier epoch', { epoch: 'e2' }, (f) => f.call(), /fence/],
  ['a queue switched off', { enabled: false }, (f) => f.call(), /disabled/],
  ['a job out of order', {}, (f) => { f.io.job = second; f.call(second); }, /order/],
  ['a plan that changed', {}, (f) => { f.io.job = second; f.call(); }, /order or hash/],
  ['a cell that changed', {}, (f) => { f.io.cells[3] = 'conflict'; f.call(); }, /rebase/],
  ['a receipt already there', {}, (f) => { f.io.stamp = atlas; f.call(); }, /rebase/],
]) test(`refuses ${name}`, (t) => {
  const f = fixture(t, change);
  assert.throws(() => act(f), pattern);
  assert.equal(f.io.writes, 0);
});

test('a new queue starts switched off, with Atlas first and no repeated job', () => {
  const q = createQueue('e1', [{ batch: 'atlas-synthetic', digest: atlas }]);
  assert.deepEqual([q.enabled, q.localRetired, q.phase], [false, false, 'ready']);
  assert.throws(() => createQueue('e1', [{ batch: 'studies', digest: atlas }]), /Atlas/);
  assert.throws(() => createQueue('e1', [{ batch: 'atlas', digest: atlas }, { batch: 'x', digest: atlas }]), /repeated/);
});

test('manual.gs: owner only, one atomic request with ids and receipt, lost answer recovered', () => {
  let row = [], calls = 0, actor = 'other', viewers = [], lose = true;
  const props = {};
  const owner = { getEmail: () => 'owner' };
  const book = { getId: () => 'copy', getName: () => 'WH-SYNTHETIC-ONLY', getOwner: () => owner, getEditors: () => [owner], getViewers: () => viewers, getSheets: () => [{ getName: () => 'Synthetic', getSheetId: () => 7, getLastRow: () => (row.length ? 1 : 0) }] };
  const ctx = vm.createContext({
    console: { log() {} },
    PropertiesService: { getScriptProperties: () => ({ getProperty: (k) => props[k] ?? null, setProperty: (k, v) => { props[k] = v; } }) },
    Session: { getActiveUser: () => ({ getEmail: () => actor }), getEffectiveUser: () => owner },
    SpreadsheetApp: { getActiveSpreadsheet: () => book },
    Utilities: { DigestAlgorithm: {}, computeDigest: (_, s) => Array.from(new Int8Array(crypto.createHash('sha256').update(s).digest())) },
    LockService: { getScriptLock: () => ({ tryLock: () => true, releaseLock() {} }) },
    Sheets: { Spreadsheets: { Values: { get: () => (row.length ? { values: [row] } : {}) }, batchUpdate: ({ requests }) => {
      calls += 1;
      assert.equal(requests.length, 1);
      row = requests[0].updateCells.rows[0].values.map((v) => v.userEnteredValue.stringValue);
      if (lose) throw Error('lost answer');
    } } },
  });
  for (const f of ['writer.js', 'manual.gs']) vm.runInContext(fs.readFileSync(new URL(f, import.meta.url), 'utf8'), ctx);
  assert.throws(ctx.setUpFixture, /fixture only/);
  actor = 'owner'; viewers = [{ getEmail: () => 'guest' }];
  assert.throws(ctx.setUpFixture, /fixture only/);
  viewers = [];
  assert.throws(ctx.manualCopy, /fixture only/, 'nothing runs before the setup');
  ctx.setUpFixture();
  assert.throws(ctx.setUpFixture, /already set up/);
  assert.throws(ctx.manualCopy, /lost answer/);
  lose = false;
  assert.equal(ctx.manualCopy().status, 'verified');
  assert.equal(ctx.manualCopy(), 'already verified');
  assert.equal(calls, 1);
  assert.deepEqual(JSON.parse(row[2]), { digest: crypto.createHash('sha256').update('["fixture-v1",["atlas-fixture","robot-fixture"]]').digest('hex'), ids: Array.from(row).slice(0, 2) });
});
