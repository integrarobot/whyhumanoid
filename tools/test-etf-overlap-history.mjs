// Weekly history of the four-fund ETF cross (tools/etf-overlap-history.mjs): append-only, idempotent, complete
// batches, no backdating, frozen published cuts, and the dated pages, date list, change table and history page built
// from them. Every later cut here is synthetic (tools/etf-overlap-history-fixtures.mjs); nothing is fetched.
//   node --no-warnings --test tools/test-etf-overlap-history.mjs
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { hostname, tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { nextIndex } from './etf-overlap-build.mjs';
import { FROZEN, HISTORY_PATH, LOCK_FILE, appendCut, cutChange, cutPath, immutabilityProblems, livePathOf, liveProfileKeys, planAppend, readHistory, writeAppend } from './etf-overlap-history.mjs';
import { renderEtfOverlap4 } from './etf-overlap-view.mjs';
import { HISTORY_DIR, LATER, laterSnapshotRaw } from './etf-overlap-history-fixtures.mjs';
import { FUNDS4, etf2DirectoryProblems, etf2RepositoryProblems, formatExactU, liveCatalogue, readActiveEtf2, serializeEtf2, sha256 } from './etf-overlap-schema2.mjs';

const root = new URL('../', import.meta.url);
const read = (p) => readFileSync(new URL(p, root), 'utf8');
const SITE = 'tools/fixtures/etf-overlap/site';
const snapshotOf = (dir) => Object.fromEntries(readdirSync(dir).map((f) => [f, readFileSync(join(dir, f), 'utf8')]));
// A scratch copy of the one-cut synthetic directory, outside the checkout.
function scratch() {
  const dir = mkdtempSync(join(tmpdir(), 'etf-history-'));
  cpSync(new URL(`${SITE}/`, root), dir, { recursive: true });
  return dir;
}
const RAW2 = laterSnapshotRaw('2026-12-02');
const RAW9 = laterSnapshotRaw('2026-12-09');
const append = (dir, raw, given = sha256(raw)) => { const plan = planAppend({ dir, raw, given }); if (plan.action === 'append') writeAppend(plan, dir); return plan; };

test('the published history: the 1, 2, 9 and 16 Dec 2026 cuts, the 23 Dec 2026 cut and the 2 Dec 2026 two-fund archive are frozen byte for byte', () => {
  assert.equal(sha256(read('data/investment/etf-overlap.json')), FROZEN.schema1.sha256);
  assert.equal(sha256(read('data/investment/etf-overlap/2026-12-01.json')), FROZEN.snapshots['2026-12-01']);
  assert.equal(FROZEN.snapshots['2026-12-01'], '9f3e4dbe9342bb33d968731b44953c5945c2008f506f2c57d8defa27f52427a8');
  assert.equal(FROZEN.schema1.sha256, '2a32b6a6a3d8352c09996d80fe0a7a6e42c3af273a348d32a02242b623de94ab');
  assert.deepEqual(immutabilityProblems().problems, []);
  const h = readHistory();
  assert.deepEqual(h.map((c) => c.as_of), ['2026-12-01', '2026-12-02', '2026-12-09', '2026-12-16', '2026-12-23']);
  assert.equal(h[1].sha256, sha256(read('data/investment/etf-overlap/2026-12-02.json')));
  assert.equal(h[1].sha256, '67af07d3825f4347f5507f3936071134abd721c0a135c9745177302d5c30c5ef');
  assert.equal(h[2].sha256, sha256(read('data/investment/etf-overlap/2026-12-09.json')));
  assert.equal(h[2].sha256, 'c6eddce9261d14c82c1944e47033cf67d870acb38cc64a74f36631531a392834');
  assert.equal(h[3].sha256, sha256(read('data/investment/etf-overlap/2026-12-16.json')));
  assert.equal(h[3].sha256, '7a32c6a8e97288a87c6ac0ace3c029852840836090111474823998e6a7a70bed');
  assert.equal(h[4].sha256, sha256(read('data/investment/etf-overlap/2026-12-23.json')));
  assert.equal(h[4].sha256, 'ef109e627c7fc3af1d95ac9db1c6404dbd1e8a298d2feed5354127fd89267dc0');
  assert.equal(readActiveEtf2().x.as_of, h.at(-1).as_of, 'the newest listed cut is the active view');
});

test('append: a later complete cut is appended as the newest, the index last; the same payload again changes nothing', () => {
  const dir = scratch();
  try {
    assert.equal(planAppend({ dir, raw: read(`${SITE}/2026-12-01.json`), given: sha256(read(`${SITE}/2026-12-01.json`)) }).action, 'unchanged');
    const plan = append(dir, RAW2);
    assert.equal(plan.action, 'append');
    assert.deepEqual(etf2DirectoryProblems(dir), []);
    const index = JSON.parse(readFileSync(join(dir, 'index.json'), 'utf8'));
    assert.deepEqual(index.snapshots.map((s) => s.as_of), ['2026-12-01', '2026-12-02']);
    assert.equal(index.snapshots[1].sha256, sha256(RAW2));
    assert.equal(readFileSync(join(dir, '2026-12-01.json'), 'utf8'), read(`${SITE}/2026-12-01.json`), 'the earlier cut is untouched');
    assert.equal(readActiveEtf2(dir).x.as_of, '2026-12-02');
    const before = snapshotOf(dir);
    assert.equal(append(dir, RAW2).action, 'unchanged', 'idempotent');
    assert.deepEqual(snapshotOf(dir), before);
    assert.equal(append(dir, RAW9).action, 'append');
    assert.deepEqual(readHistory(dir).map((c) => c.as_of), ['2026-12-01', '2026-12-02', '2026-12-09']);
    assert.ok(!readdirSync(dir).some((f) => f.includes('.tmp-')), 'no temporary file left');
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('append refuses: same-date overwrite, backdating, a partial batch, a wrong digest, a non-canonical payload; nothing is written', () => {
  const dir = scratch();
  try {
    append(dir, RAW2);
    append(dir, RAW9);
    const before = snapshotOf(dir);
    const refused = (raw, re, given) => { const p = planAppend({ dir, raw, given: given ?? sha256(raw) }); assert.equal(p.action, 'refuse'); assert.ok(p.problems.some((e) => re.test(e)), p.problems.join('\n')); };
    // Same date, other bytes.
    refused(laterSnapshotRaw('2026-12-09', { ...LATER['2026-12-09'], swaps: [['KOID', 1, 3]] }), /already published with SHA-256 .*never rewritten/);
    refused(laterSnapshotRaw('2026-12-01', { verified_on: '2026-12-03', swaps: [['KOID', 1, 2]] }), /2026-12-01 is already published/);
    // Backdating: a missing earlier week cannot become the active view or slip in behind it.
    refused(laterSnapshotRaw('2026-12-05', { verified_on: '2026-12-06', swaps: [] }), /not later than the newest published cut 2026-12-09/);
    // Partial batch: RBOT still returns the issuer file of an earlier cut.
    refused(laterSnapshotRaw('2026-12-16', { verified_on: '2026-12-17', swaps: [], stale: ['RBOT'] }), /RBOT: its issuer file has the SHA-256 of the 2026-12-01 cut/);
    // Digest and form.
    const raw16 = laterSnapshotRaw('2026-12-16', { verified_on: '2026-12-17', swaps: [] });
    refused(raw16, /SHA-256 is .*not the 0{64}/, '0'.repeat(64));
    refused(JSON.stringify(JSON.parse(raw16)), /canonical form/, sha256(JSON.stringify(JSON.parse(raw16))));
    // Not a complete schema 2 snapshot: a fund missing.
    const three = JSON.parse(raw16); delete three.funds.RBOT;
    refused(serializeEtf2(three), /schema 2: funds must be exactly KOID, BOTZ, ROBO, RBOT/);
    assert.deepEqual(snapshotOf(dir), before, 'every refusal leaves the directory as it was');
    // The valid complete cut of that week is accepted.
    assert.equal(append(dir, raw16).action, 'append');
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('append: an interrupted append (file written, index not) completes with the same bytes and is refused with others', () => {
  const dir = scratch();
  try {
    writeFileSync(join(dir, '2026-12-02.json'), RAW2);
    assert.equal(append(dir, RAW2).action, 'append');
    assert.deepEqual(etf2DirectoryProblems(dir), []);
    writeFileSync(join(dir, '2026-12-09.json'), laterSnapshotRaw('2026-12-09', { ...LATER['2026-12-09'], swaps: [] }));
    const p = planAppend({ dir, raw: RAW9, given: sha256(RAW9) });
    assert.equal(p.action, 'refuse');
    assert.match(p.problems.join('\n'), /exists, unlisted and with other bytes/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('append under the lock: the published history is checked first, an interrupted append still completes', () => {
  const dir = scratch();
  try {
    writeFileSync(join(dir, '2026-12-02.json'), RAW2);
    assert.equal(appendCut({ dir, raw: RAW2, given: sha256(RAW2) }).action, 'append', 'the identical unindexed snapshot completes');
    assert.deepEqual(readHistory(dir).map((c) => c.as_of), ['2026-12-01', '2026-12-02']);
    assert.ok(!existsSync(join(dir, LOCK_FILE)), 'the lock is released');
    // An earlier cut whose bytes no longer match its digest: nothing is planned or written.
    writeFileSync(join(dir, '2026-12-01.json'), read(`${SITE}/2026-12-01.json`).replace('"as_of"', '"as_of" '));
    const before = snapshotOf(dir);
    const p = appendCut({ dir, raw: RAW9, given: sha256(RAW9) });
    assert.equal(p.action, 'refuse');
    assert.match(p.problems.join('\n'), /published history does not validate: .*2026-12-01\.json: SHA-256 differs/);
    assert.deepEqual(snapshotOf(dir), before);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('a stale plan is refused: two appends planned on the same index never drop a cut', () => {
  const dir = scratch();
  try {
    const a = planAppend({ dir, raw: RAW2, given: sha256(RAW2) });
    const b = planAppend({ dir, raw: RAW9, given: sha256(RAW9) });
    assert.equal(a.action, 'append');
    assert.equal(b.action, 'append');
    writeAppend(a, dir);
    assert.throws(() => writeAppend(b, dir), /index\.json changed since this append of 2026-12-09 was planned/);
    assert.ok(!existsSync(join(dir, '2026-12-09.json')), 'the stale plan wrote nothing');
    assert.deepEqual(readHistory(dir).map((c) => c.as_of), ['2026-12-01', '2026-12-02'], 'the first cut is kept');
    assert.equal(appendCut({ dir, raw: RAW9, given: sha256(RAW9) }).action, 'append', 'planned again, it is appended');
    assert.deepEqual(readHistory(dir).map((c) => c.as_of), ['2026-12-01', '2026-12-02', '2026-12-09']);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('the directory lock: a held lock refuses, a dead holder is removed only on request', () => {
  const dir = scratch();
  try {
    const lock = join(dir, LOCK_FILE);
    writeFileSync(lock, JSON.stringify({ pid: process.pid, host: hostname(), started: '2026-12-03T10:00:00Z' }));
    const before = snapshotOf(dir);
    assert.throws(() => appendCut({ dir, raw: RAW2, given: sha256(RAW2) }), /locked by another append \(pid \d+/);
    assert.throws(() => appendCut({ dir, raw: RAW2, given: sha256(RAW2), breakStale: true }), /locked by another append/, 'a live holder is never broken');
    const dead = spawnSync(process.execPath, ['-e', '']).pid;
    writeFileSync(lock, JSON.stringify({ pid: dead, host: hostname(), started: '2026-12-03T10:00:00Z' }));
    assert.throws(() => appendCut({ dir, raw: RAW2, given: sha256(RAW2) }), /That process is gone: .*--break-stale-lock/);
    writeFileSync(lock, JSON.stringify({ pid: dead, host: `${hostname()}-elsewhere`, started: '2026-12-03T10:00:00Z' }));
    assert.throws(() => appendCut({ dir, raw: RAW2, given: sha256(RAW2), breakStale: true }), /locked by another append/, 'another host is never broken');
    const files = (o) => Object.fromEntries(Object.entries(o).filter(([f]) => f !== LOCK_FILE));
    assert.deepEqual(files(snapshotOf(dir)), files(before), 'nothing written while locked');
    writeFileSync(lock, JSON.stringify({ pid: dead, host: hostname(), started: '2026-12-03T10:00:00Z' }));
    assert.equal(appendCut({ dir, raw: RAW2, given: sha256(RAW2), breakStale: true }).action, 'append');
    assert.ok(!existsSync(lock));
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('parallel appends through the CLI: every reported cut is listed, none is lost, the directory stays valid', async () => {
  const cli = new URL('etf-overlap-history.mjs', import.meta.url).pathname;
  const run = (dir, file, raw) => new Promise((resolve) => {
    const c = spawn(process.execPath, ['--no-warnings', cli, 'append', '--snapshot', file, '--sha256', sha256(raw), '--dir', dir]);
    let out = '';
    c.stdout.on('data', (d) => { out += d; });
    c.stderr.on('data', (d) => { out += d; });
    c.on('close', (code) => resolve({ code, out }));
  });
  for (let round = 0; round < 6; round++) {
    const dir = scratch();
    const work = mkdtempSync(join(tmpdir(), 'etf-history-in-'));
    try {
      writeFileSync(join(work, '2.json'), RAW2);
      writeFileSync(join(work, '9.json'), RAW9);
      const jobs = round % 2 ? [[join(work, '9.json'), RAW9], [join(work, '2.json'), RAW2], [join(work, '2.json'), RAW2]] : [[join(work, '2.json'), RAW2], [join(work, '9.json'), RAW9], [join(work, '9.json'), RAW9]];
      const res = await Promise.all(jobs.map(([f, raw]) => run(dir, f, raw)));
      assert.deepEqual(etf2DirectoryProblems(dir), [], res.map((r) => r.out).join('\n'));
      const listed = readHistory(dir).map((c) => c.as_of);
      for (const r of res) {
        const m = /^appended (\d{4}-\d{2}-\d{2})/m.exec(r.out);
        if (m) assert.ok(listed.includes(m[1]), `reported ${m[1]} is listed (${listed.join(', ')})`);
        else assert.match(r.out, /locked by another append|already published|not later than the newest|changed since this append/, r.out);
      }
      assert.ok(listed.includes('2026-12-01') && listed.length >= 2, listed.join(', '));
      assert.ok(!readdirSync(dir).some((f) => f === LOCK_FILE || f.includes('.tmp-')), 'no lock or temporary file left');
    } finally { rmSync(dir, { recursive: true, force: true }); rmSync(work, { recursive: true, force: true }); }
  }
});

test('catalogue edits after publication: listed cuts stay valid, a new candidate is checked live, profile links fall back to the label', () => {
  const dir = scratch();
  try {
    append(dir, RAW2);
    append(dir, RAW9);
    const x = readActiveEtf2(dir).x;
    const shared = x.pairs.flatMap((q) => q.shared).filter((r) => r.profile_key);
    const removed = shared[0];
    const moved = shared.find((r) => r.profile_key !== removed.profile_key);
    const live = liveCatalogue();
    // Today's catalogue: one profile key removed, another key now recording another ISIN.
    const edited = { deskKeys: new Set([...live.deskKeys].filter((k) => k !== removed.profile_key)), isinOf: (k) => (k === moved.profile_key ? 'US0000000002' : x.profile_weights[k]?.isin ?? null) };
    // Every listed cut, the newest included, is checked for bytes, digest, canonical form and schema only.
    assert.deepEqual(etf2DirectoryProblems(dir), []);
    assert.deepEqual(readHistory(dir).map((c) => c.as_of), ['2026-12-01', '2026-12-02', '2026-12-09']);
    const newest = readHistory(dir).at(-1);
    assert.deepEqual(etf2RepositoryProblems({ x, raw: newest.raw, file: newest.file, dir, fixture: false }, { live: false }).filter((e) => !/synthetic/.test(e)), [], 'not live: the edit does not matter');
    const strict = etf2RepositoryProblems({ x, raw: newest.raw, file: newest.file, dir, fixture: false }, { live: true, catalogue: edited });
    assert.ok(strict.some((e) => e.includes(`${removed.profile_key} is not a security of data/investment/desk.json`)), strict.join('\n'));
    assert.ok(strict.some((e) => /is not the ISIN recorded for/.test(e)), strict.join('\n'));
    // A new candidate is planned against today's catalogue: a removed key refuses it.
    const raw16 = laterSnapshotRaw('2026-12-16', { verified_on: '2026-12-17', swaps: [] });
    const p = planAppend({ dir, raw: raw16, given: sha256(raw16), catalogue: edited });
    assert.equal(p.action, 'refuse');
    assert.match(p.problems.join('\n'), new RegExp(`${removed.profile_key.replace(/[.:]/g, '\\$&')} is not a security of data/investment/desk.json`));
    assert.equal(planAppend({ dir, raw: raw16, given: sha256(raw16) }).action, 'append', 'with the current catalogue it is accepted');
    // Today's pages: the removed key and the key with another ISIN lose their link and badge; the rest keep theirs.
    const keys = liveProfileKeys(x, { catalogue: edited });
    assert.ok(!keys.has(removed.profile_key) && !keys.has(moved.profile_key));
    assert.equal(keys.size, Object.keys(x.profile_weights).length - 2);
    assert.equal(liveProfileKeys(x, { catalogue: { ...edited, isinOf: () => null } }).size, Object.keys(x.profile_weights).length - 1, 'no recorded ISIN: kept');
    // Rendered with each edit alone: the affected security keeps its own label without a link; the other keeps its link.
    const rowsOf = (html, isin) => [...html.matchAll(new RegExp(`<tr data-isin="${isin}">.*?</tr>`, 'g'))].map((m) => m[0]);
    const pathByKey = (k) => `/companies/${k.toLowerCase().replace(/[^a-z0-9]+/g, '-')}/`;
    const onlyRemoved = { deskKeys: edited.deskKeys, isinOf: (k) => x.profile_weights[k]?.isin ?? null };
    const onlyMoved = { deskKeys: live.deskKeys, isinOf: edited.isinOf };
    for (const [cat, gone, kept] of [[onlyRemoved, removed, moved], [onlyMoved, moved, removed]]) {
      const html = renderEtfOverlap4(x, { pathOf: livePathOf(x, pathByKey, { catalogue: cat }) });
      const label = `<span class="etf-nm">${gone.name.replace(/&/g, '&amp;')}</span>`;
      assert.ok(rowsOf(html, gone.isin).length > 0 && rowsOf(html, gone.isin).every((row) => row.includes(label) && !row.includes('Company page')), `${gone.profile_key}: label only`);
      assert.ok(rowsOf(html, kept.isin).every((row) => row.includes(`href="${pathByKey(kept.profile_key)}#etf-holdings"`)), `${kept.profile_key}: still linked`);
    }
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('the builder writes through the same rules: no rewrite of a published date, no backdating', () => {
  const index = read(`${SITE}/index.json`);
  assert.equal(nextIndex(index, read(`${SITE}/2026-12-01.json`), '2026-12-01'), index, 'the same bytes: index unchanged');
  assert.throws(() => nextIndex(index, RAW2.replace('2026-12-02', '2026-12-01'), '2026-12-01'), /never rewritten/);
  const two = nextIndex(index, RAW2, '2026-12-02');
  assert.deepEqual(JSON.parse(two).snapshots.map((s) => s.as_of), ['2026-12-01', '2026-12-02']);
  assert.throws(() => nextIndex(two, RAW9.replaceAll('2026-12-09', '2026-11-30'), '2026-11-30'), /not later than the newest/);
});

test('immutability against a base: a changed, moved or removed cut, a changed archive or a backdated entry fails', () => {
  const files = new Map([['data/investment/etf-overlap.json', read('data/investment/etf-overlap.json')], ['data/investment/etf-overlap/index.json', read('data/investment/etf-overlap/index.json')], ['data/investment/etf-overlap/2026-12-01.json', read('data/investment/etf-overlap/2026-12-01.json')], ['data/investment/etf-overlap/2026-12-02.json', read('data/investment/etf-overlap/2026-12-02.json')], ['data/investment/etf-overlap/2026-12-09.json', read('data/investment/etf-overlap/2026-12-09.json')], ['data/investment/etf-overlap/2026-12-16.json', read('data/investment/etf-overlap/2026-12-16.json')], ['data/investment/etf-overlap/2026-12-23.json', read('data/investment/etf-overlap/2026-12-23.json')]]);
  const base = (m) => (path) => (m.has(path) ? m.get(path) : null);
  assert.deepEqual(immutabilityProblems({ base: 'fake', readBase: base(files) }).problems, []);
  const edited = new Map(files);
  edited.set('data/investment/etf-overlap/2026-12-01.json', `${files.get('data/investment/etf-overlap/2026-12-01.json')} `);
  assert.match(immutabilityProblems({ base: 'fake', readBase: base(edited) }).problems.join('\n'), /2026-12-01\.json differs from fake/);
  const archive = new Map(files);
  archive.set('data/investment/etf-overlap.json', '{}\n');
  assert.match(immutabilityProblems({ base: 'fake', readBase: base(archive) }).problems.join('\n'), /etf-overlap\.json differs from fake/);
  const later = new Map(files);
  later.set('data/investment/etf-overlap/index.json', `${JSON.stringify({ schema_version: 1, snapshots: [...JSON.parse(files.get('data/investment/etf-overlap/index.json')).snapshots, { as_of: '2026-12-08', file: '2026-12-08.json', sha256: 'a'.repeat(64) }] }, null, 2)}\n`);
  const n = JSON.parse(files.get('data/investment/etf-overlap/index.json')).snapshots.length + 1;
  assert.match(immutabilityProblems({ base: 'fake', readBase: base(later) }).problems.join('\n'), new RegExp(`entry ${n} \\(2026-12-08\\) of fake was changed, moved or removed`));
});

test('change between consecutive cuts: exact u per pair and per fund role, with the securities that entered or left', () => {
  const [a, b] = [JSON.parse(read(`${SITE}/2026-12-01.json`)), JSON.parse(RAW2)];
  const ch = cutChange(a, b);
  assert.equal(ch.pairs.length, 6);
  for (const q of ch.pairs) {
    const pa = a.pairs.find((y) => y.funds.join('|') === q.funds.join('|'));
    const pb = b.pairs.find((y) => y.funds.join('|') === q.funds.join('|'));
    assert.equal(q.change_u, pb.overlap_u - pa.overlap_u, q.id);
    assert.equal(q.to_count, pb.shared_count);
  }
  for (const f of ch.funds) for (const c of f.categories) assert.equal(c.change_u, b.funds[f.fund].category_u[c.id] - a.funds[f.fund].category_u[c.id]);
  assert.ok(ch.pairs.some((q) => q.change_u !== 0), 'the synthetic cut moves at least one overlap');
});

// The site built in memory from the synthetic three-cut history (2026-12-01, 2026-12-02, 2026-12-09).
const outsideTemplates = (html) => html.replace(/<template[\s>][\s\S]*?<\/template>/g, '');
const templateOf = (html, key) => { const i = html.indexOf(`<template data-pair="${key}">`); return i < 0 ? '' : html.slice(i, html.indexOf('</template>', i)); };
const pairKey = (fs) => fs.map((f) => f.toLowerCase()).join('-');

test('pages: four-fund cuts under /four-funds/, the two-fund archive of the same date apart, links without JavaScript', async () => {
  process.env.ETF_OVERLAP_DIR = HISTORY_DIR;
  try {
    const { buildPages, ETF_ARCHIVE_PATH } = await import('./build-pages.mjs?history');
    const { files, registry } = buildPages();
    const page = (p) => files.get(`${p.slice(1)}index.html`);
    const cuts = readHistory(HISTORY_DIR);
    assert.deepEqual(cuts.map((c) => c.as_of), ['2026-12-01', '2026-12-02', '2026-12-09']);

    // Route collision regression: the same date, two independent pages.
    assert.equal(ETF_ARCHIVE_PATH, '/investment/etf-overlap/2026-12-02/');
    const two = page('/investment/etf-overlap/2026-12-02/');
    const four = page('/investment/etf-overlap/four-funds/2026-12-02/');
    assert.ok(two && four && two !== four);
    assert.match(two, /<title>ETF Holdings &amp; Overlap: KOID and BOTZ at the 2 December 2026 close \(archive\)/);
    assert.match(templateOf(two, 'koid-botz'), /data-overlap-bp="2140"/);
    assert.doesNotMatch(outsideTemplates(two), /data-overlap-bp|data-overlap-u/, 'the archive shows no pair figure before a choice');
    assert.doesNotMatch(two, /etf-pair-koid-rbot|etf-dates/);
    assert.match(four, /<title>ETF Holdings &amp; Overlap: KOID, BOTZ, ROBO and RBOT at the 2 December 2026 close/);
    assert.doesNotMatch(four, /data-overlap-bp/);
    assert.match(four, /href="\/investment\/etf-overlap\/2026-12-02\/">KOID and BOTZ, 2 December 2026<\/a>/, 'the four-fund cut links the two-fund archive as a separate page');

    // Every dated cut: its own snapshot, the six overlaps, the list of dates, the change from the previous cut.
    for (const [i, c] of cuts.entries()) {
      const html = page(cutPath(c.as_of));
      assert.ok(html, c.as_of);
      for (const q of c.x.pairs) assert.ok(templateOf(html, pairKey(q.funds)).includes(`<b data-overlap-u="${q.overlap_u}">`), `${c.as_of} ${q.funds.join('-')}`);
      assert.doesNotMatch(outsideTemplates(html), /data-overlap-u|etf-matrix/, `${c.as_of}: no pair figure before a choice`);
      assert.ok(html.includes(`<a href="${cutPath(c.as_of)}" aria-current="page">`), `${c.as_of}: marked as the current page`);
      for (const d of cuts) assert.ok(html.includes(`<a href="${cutPath(d.as_of)}"`), `${c.as_of} links ${d.as_of}`);
      if (i === 0) assert.doesNotMatch(html, /id="etf-change"/);
      else {
        const ch = cutChange(cuts[i - 1].x, c.x);
        assert.match(html, new RegExp(`Change since ${['1 December 2026', '2 December 2026'][i - 1]}`));
        // The change of each pair's overlap is shown with that pair, once it is chosen.
        for (const q of ch.pairs) assert.ok(templateOf(html, q.id).includes(`<p class="etf-pair-chg" data-change-u="${q.change_u}">`), `${c.as_of} ${q.id}`);
      }
      assert.ok(html.includes(`href="/${HISTORY_DIR}/${c.as_of}.json"`), 'links its public data');
    }

    // The active view is the newest cut, with the change since the previous one; the comparator links every date.
    const inv = page('/investment/');
    const sec = inv.slice(inv.indexOf('<section id="etf-comparator"'), inv.indexOf('<section id="funding-history"'));
    assert.match(sec, /Portfolios at the 9 December 2026 close/);
    assert.match(sec, /Change since 2 December 2026/);
    assert.ok(sec.includes('9 December 2026</a> <span class="dim">(newest, shown here)</span>'));
    assert.doesNotMatch(sec, /aria-current/, 'the comparator is not the dated page');
    for (const c of cuts) assert.ok(sec.includes(`<a href="${cutPath(c.as_of)}">`));

    // The history page: every cut, the six overlaps at each cut, the weight by role per fund.
    const hist = page(HISTORY_PATH);
    assert.match(hist, /<h1>ETF Holdings &amp; Overlap: dated history<\/h1>/);
    for (const c of cuts) {
      assert.ok(hist.includes(`<tr data-as-of="${c.as_of}">`));
      for (const q of c.x.pairs) assert.ok(templateOf(hist, pairKey(q.funds)).includes(`<tr data-as-of="${c.as_of}" data-kind="weekly">`) && templateOf(hist, pairKey(q.funds)).includes(`data-overlap-u="${q.overlap_u}"`), `history ${c.as_of} ${q.funds.join('-')}`);
    }
    assert.doesNotMatch(outsideTemplates(hist), /data-overlap-u|data-overlap-bp/, 'the history shows no pair figure before a choice');
    for (const f of FUNDS4) assert.ok(hist.includes(`id="etf-hist-${f.toLowerCase()}"`));

    // Profiles show the newest weights and point to the history; earlier cuts keep theirs.
    const tesla = page('/companies/tesla/');
    const w = cuts.at(-1).x.profile_weights['NASDAQ:TSLA'];
    assert.match(tesla, /ETF holdings \(9 Dec 2026\)/);
    assert.ok(tesla.includes(`href="${HISTORY_PATH}">dated history</a>`));
    const sec4 = tesla.slice(tesla.indexOf('<section id="etf-holdings"'), tesla.indexOf('</section>', tesla.indexOf('<section id="etf-holdings"')));
    for (const f of FUNDS4) if (w[f] !== null) assert.ok(sec4.includes(`<td class="num">${formatExactU(w[f])}</td>`), `TSLA ${f}`);

    // Every internal link of the new pages resolves in the build itself (static HTML, no JavaScript).
    for (const p of [HISTORY_PATH, ...cuts.map((c) => cutPath(c.as_of))]) {
      for (const href of [...page(p).matchAll(/href="(\/investment\/etf-overlap\/[^"#]*)"/g)].map((m) => m[1])) {
        const ok = href.endsWith('.json') ? existsSync(new URL(href.slice(1), root)) : files.has(`${href.slice(1)}index.html`);
        assert.ok(ok, `${p} → ${href}`);
      }
    }
    const paths = ['/investment/etf-overlap/2026-12-02/', HISTORY_PATH, ...cuts.map((c) => cutPath(c.as_of))];
    for (const p of paths) assert.ok(registry.investment.includes(p), p);
    for (const p of paths) assert.ok(files.get('sitemap.xml').includes(`<loc>https://whyhumanoid.com${p}</loc>`), p);
  } finally { delete process.env.ETF_OVERLAP_DIR; }
});
