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

const { advance, createQueue, provesStopped, releaseHold, FIRST_JOB } = writer;
const [atlas, second] = [FIRST_JOB.synthetic.digest, 'b'.repeat(64)];
const FIRST = { ...FIRST_JOB.synthetic };
const CELLS = 689;

function fixture(t, change = {}) {
  const dir = fs.mkdtempSync(join(os.tmpdir(), 'wh-writer-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const file = join(dir, 'ledger');
  const store = { getProperty: () => fs.readFileSync(file, 'utf8'), setProperty: (_, s) => fs.writeFileSync(file, s) };
  const state = () => JSON.parse(store.getProperty());
  store.setProperty('', JSON.stringify({ ...createQueue('synthetic', 'e1', [FIRST, { batch: 'synthetic-second', digest: second }]), enabled: true, ...change }));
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
  assert.equal(f.release(evidence), 'synthetic-second');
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
  ['a ledger edited to start with another job', { jobs: [{ batch: 'atlaswrong', digest: atlas }] }, (f) => f.call(), /must be the approved/],
  ['a ledger edited to another first digest', { jobs: [{ ...FIRST, digest: second }] }, (f) => { f.io.job = second; f.call(second); }, /must be the approved/],
  ['a ledger whose first job was not Atlas', { done: ['c'.repeat(64)] }, (f) => f.call(), /was not the approved/],
  ['a real queue', { kind: 'real' }, (f) => f.call(), /blocked: no approved digest/],
  ['an unknown kind', { kind: 'toString' }, (f) => f.call(), /unknown kind/],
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

test('a new queue starts switched off, and its first job is exactly the approved one', () => {
  const q = createQueue('synthetic', 'e1', [FIRST]);
  assert.deepEqual([q.enabled, q.stopped, q.phase], [false, null, 'ready']);
  for (const batch of ['atlaswrong', 'atlas', 'atlas-hmgma', 'atlas-fixture', 'synthetic-atlas-fixture-2', 'studies']) {
    assert.throws(() => createQueue('synthetic', 'e1', [{ batch, digest: atlas }]), /must be the approved/, batch);
  }
  assert.throws(() => createQueue('synthetic', 'e1', [{ ...FIRST, digest: second }]), /must be the approved/);
  assert.throws(() => createQueue('synthetic', 'e1', [{ batch: 'synthetic-second', digest: second }, FIRST]), /must be the approved/);
  assert.throws(() => createQueue('synthetic', 'e1', [FIRST, { batch: 'studies', digest: second }]), /do not mix/);
  assert.throws(() => createQueue('synthetic', 'e1', [FIRST, { batch: 'synthetic-x', digest: atlas }]), /repeated/);
  for (const job of [FIRST, { batch: 'atlas-hmgma', digest: atlas }, { batch: 'atlaswrong', digest: atlas }]) assert.throws(() => createQueue('real', 'e1', [job]), /blocked/);
});

test('stopped writers need complete proof, one by one; today the real list itself is missing', () => {
  const ok = (writer) => ({ writer, disabledAt: '2026-12-24T10:00:00Z', drainedAt: '2026-12-24T11:00:00Z', pendingRuns: 0, offlineRetries: 0, resumeAttempt: 'refused', reviewer: 'fixture' });
  assert.equal(provesStopped(['a', 'b'], [ok('b'), ok('a')]), true);
  assert.throws(() => provesStopped(null, [ok('a')]), /not reviewed/);
  assert.equal(provesStopped(['cloud', 'mac'], [ok('cloud'), ok('mac')]), true);
  for (const [name, proof] of Object.entries({
    'one proof with both names': [ok('cloud,mac')], 'both names, twice': [ok('cloud,mac'), ok('cloud,mac')], 'a joined name beside a real one': [ok('cloud'), ok('cloud,mac')],
    'a list as a name': [ok(['cloud', 'mac'])], 'lists as names': [ok(['cloud']), ok(['mac'])], 'none': [], 'nothing': null, 'a yes': true, 'an empty entry': [ok('cloud'), null],
    'one missing': [ok('cloud')], 'one repeated': [ok('cloud'), ok('cloud')], 'one repeated and complete': [ok('cloud'), ok('mac'), ok('mac')],
    'one unknown': [ok('cloud'), ok('phone')], 'one extra': [ok('cloud'), ok('mac'), ok('phone')], 'another spelling': [ok('cloud'), ok('Mac')], 'a space': [ok('cloud'), ok('mac ')],
  })) assert.throws(() => provesStopped(['cloud', 'mac'], proof), /without proof/, name);
  for (const writers of [['cloud', 'cloud'], ['cloud,mac'], ['cloud', ''], ['cloud', undefined]]) assert.throws(() => provesStopped(writers, writers.map(ok)), /repeated or malformed/);
  for (const bad of [{ pendingRuns: 1 }, { pendingRuns: undefined }, { offlineRetries: 2 }, { resumeAttempt: 'accepted' }, { drainedAt: '2026-12-24T09:00:00Z' }, { drainedAt: undefined }, { reviewer: '' }]) {
    assert.throws(() => provesStopped(['a'], [{ ...ok('a'), ...bad }]), /not proved stopped: a/);
  }
});

function sheet(open = true) {
  const s = { row: [], calls: 0, created: 0, lose: false, file: { name: 'WH-SYNTHETIC-ONLY', ownedByMe: true, shared: false, trashed: false }, tabs: ['Synthetic'] };
  const props = {};
  const known = (id) => { if (id !== 'new-file') throw Error('File not found'); }; // drive.file: only what the script created
  const ctx = vm.createContext({
    console: { log() {} },
    PropertiesService: { getScriptProperties: () => ({ getProperty: (k) => props[k] ?? null, setProperty: (k, v) => { props[k] = v; } }) },
    Drive: { Files: { get: (id) => { known(id); return s.file; } } },
    Utilities: { DigestAlgorithm: {}, computeDigest: (_, text) => Array.from(new Int8Array(crypto.createHash('sha256').update(text).digest())) },
    LockService: { getScriptLock: () => ({ tryLock: () => true, releaseLock() {} }) },
    Sheets: { Spreadsheets: {
      create: (body) => { s.created += 1; if (s.createFails) throw Error('create failed'); assert.equal(body.properties.title, 'WH-SYNTHETIC-ONLY'); return { spreadsheetId: 'new-file' }; },
      get: (id) => { known(id); return { sheets: s.tabs.map((title) => ({ properties: { sheetId: 7, title } })) }; },
      Values: { get: (id) => (known(id), s.row.length ? { values: [s.row] } : {}) }, batchUpdate: ({ requests }, id) => {
      known(id);
      s.calls += 1;
      // As the Sheets API documents it: one invalid request and none of them applies. `s.partial` breaks that on purpose.
      const next = [...s.row];
      for (const { updateCells: u } of requests) {
        if (u.start.sheetId !== 7) { if (s.partial) s.row = next; throw Error('invalid request'); }
        u.rows[0].values.forEach((v, i) => { const x = v.userEnteredValue; next[u.start.columnIndex + i] = x ? x.stringValue ?? x.numberValue : ''; });
      }
      s.row = next;
      if (s.lose) throw Error('lost answer');
    } } },
  });
  for (const f of ['writer.js', 'manual.gs']) vm.runInContext(fs.readFileSync(new URL(f, import.meta.url), 'utf8'), ctx);
  assert.equal(ctx.TRIAL_OPEN, false, 'the shipped trial is closed');
  if (open) ctx.TRIAL_OPEN = true;
  return Object.assign(s, { ctx, props });
}

test('manual.gs asks only for the files it creates, and uses no service that needs more', () => {
  const manifest = JSON.parse(fs.readFileSync(new URL('appsscript.json', import.meta.url), 'utf8'));
  assert.deepEqual(manifest.oauthScopes, ['https://www.googleapis.com/auth/drive.file']);
  assert.ok(!manifest.webapp && !manifest.executionApi && !manifest.addOns);
  const code = ['writer.js', 'manual.gs'].map((f) => fs.readFileSync(new URL(f, import.meta.url), 'utf8')).join('\n');
  assert.doesNotMatch(code, /SpreadsheetApp|DriveApp|ScriptApp|UrlFetchApp|MailApp|GmailApp|Session\./);
});

test('manual.gs: only its own private file, one atomic request with ids and receipt, lost answer recovered', () => {
  for (const change of [{ shared: true }, { shared: undefined }, { ownedByMe: false }, { trashed: true }, { name: 'other' }]) {
    const other = sheet();
    Object.assign(other.file, change);
    assert.throws(other.ctx.setUpFixture, /fixture only/);
    assert.equal(other.calls, 0);
    assert.throws(other.ctx.setUpFixture, /already set up/, 'never a second file');
  }
  const failed = sheet();
  failed.createFails = true;
  assert.throws(failed.ctx.setUpFixture, /create failed/);
  assert.throws(failed.ctx.setUpFixture, /already set up/);
  assert.equal(failed.created, 1);
  const s = sheet(), { ctx } = s;
  assert.throws(ctx.manualCopy, /fixture only/, 'nothing runs before the setup');
  ctx.setUpFixture();
  assert.throws(ctx.setUpFixture, /already set up/);
  s.lose = true;
  assert.throws(ctx.manualCopy, /lost answer/);
  s.lose = false;
  assert.equal(ctx.manualCopy().status, 'verified');
  assert.equal(ctx.manualCopy(), 'already verified');
  assert.equal(s.calls, 1);
  s.props.fixtureId = 'workbook';
  assert.throws(ctx.manualCopy, /File not found/, 'no other file can be reached');
  assert.equal(s.calls, 1);
  assert.deepEqual(JSON.parse(s.row[2]), { digest: atlas, ids: Array.from(s.row).slice(0, 2) });
});

test('manual.gs: any value in a target cell, 0 and false included, stops without overwriting', () => {
  for (const column of [0, 1, 2]) for (const value of [0, false, null, ' ', 'x', '=A2', true]) {
    const s = sheet();
    s.ctx.setUpFixture();
    s.row = ['', '', '']; s.row[column] = value;
    const kept = [...s.row];
    assert.throws(s.ctx.manualCopy, /rebase/, `${column} ${value}`);
    assert.deepEqual([s.calls, s.row], [0, kept]);
  }
  for (const empty of [[], ['', '', ''], ['']]) {
    const s = sheet();
    s.ctx.setUpFixture();
    s.row = empty;
    assert.equal(s.ctx.manualCopy().status, 'verified');
  }
});

test('the trial is closed: no function reads or writes anything', () => {
  const s = sheet(false);
  for (const name of ['setUpFixture', 'manualCopy', 'trialPart1', 'trialPart2']) assert.throws(s.ctx[name], /not approved/);
  assert.deepEqual([s.calls, s.created, s.row, s.props], [0, 0, [], {}]);
});

test('trial: atomicity, conflict, lost answer, then recovery in a second execution without a second write', () => {
  const s = sheet();
  assert.throws(s.ctx.trialPart2, /run trialPart1 first/);
  assert.equal(s.ctx.trialPart1().result, 'PART 1 PASS');
  assert.equal(JSON.parse(s.props['queue.v1']).phase, 'pending');
  const [written, calls] = [[...s.row], s.calls];
  assert.throws(s.ctx.trialPart1, /already set up/);
  const report = s.ctx.trialPart2();
  assert.equal(report.result, 'PART 2 PASS');
  assert.equal(report.digest, atlas);
  assert.deepEqual([s.row, s.calls], [written, calls], 'nothing is written again');
  assert.throws(s.ctx.trialPart2, /run trialPart1 first/);
});

test('trial: a spreadsheet that applies half a request, or changes in between, is a failure and not a pass', () => {
  const half = sheet();
  half.partial = true;
  assert.throws(half.ctx.trialPart1, /FAIL atomicity/);
  for (const [column, value] of [[0, 'other'], [2, ''], [2, 'other']]) {
    const s = sheet();
    s.ctx.trialPart1();
    s.row[column] = value;
    const calls = s.calls;
    assert.throws(s.ctx.trialPart2, /hold for reconciliation/);
    assert.equal(s.calls, calls);
  }
});
