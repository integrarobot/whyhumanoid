// Exact-date comparison groups of the ETF cross (tools/etf-overlap-groups.mjs, schema 3 in tools/etf-overlap-schema2.mjs):
// the two published groups as delivered and canonicalised, the reviewed register as the size cap, immutability, the lock
// and stale-plan refusal, several groups on one date and earlier dates, one fact per fund, pair and security on a date,
// stale issuer files, and the group pages without JavaScript. Every other group here is synthetic
// (tools/etf-overlap-history-fixtures.mjs); nothing is fetched.
//   node --no-warnings --test tools/test-etf-overlap-groups.mjs
import assert from 'node:assert/strict';
import { cpSync, existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { hostname, tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { buildEtf2, parseAuditJsonl } from './etf-overlap-build.mjs';
import { GROUPS, HISTORY_DIR, groupAudit, groupSnapshotRaw } from './etf-overlap-history-fixtures.mjs';
import {
  GROUPS_DIR, appendGroup, crossGroupProblems, groupPath, groupsDirOf, groupsDirectoryProblems, groupsImmutabilityProblems, groupsIndexProblems, planGroupAppend, readGroups, writeGroupAppend,
} from './etf-overlap-groups.mjs';
import { FROZEN, LOCK_FILE } from './etf-overlap-history.mjs';
import { renderEtfGroup } from './etf-overlap-view.mjs';
import { FUND_REGISTRY, GROUP_MAX, METHOD2, METHOD3, REGISTRY_ORDER, etf3Problems, groupFundsProblems, groupIdOf, serializeEtf2, sha256 } from './etf-overlap-schema2.mjs';

const root = new URL('../', import.meta.url);
const read = (p) => readFileSync(new URL(p, root), 'utf8');
const files = (dir) => Object.fromEntries(readdirSync(dir, { recursive: true }).filter((f) => !f.endsWith('/') && f.includes('.')).map((f) => [f, readFileSync(join(dir, f), 'utf8')]));
// A scratch copy of the synthetic history (weekly cuts and groups), outside the checkout; groups: false empties its groups.
function scratch({ groups = true } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'etf-groups-'));
  cpSync(new URL(`${HISTORY_DIR}/`, root), dir, { recursive: true });
  if (!groups) { rmSync(join(dir, 'groups'), { recursive: true, force: true }); }
  return { dir, gdir: groupsDirOf(dir) };
}
const RAW = Object.fromEntries(GROUPS.map((g) => { const raw = groupSnapshotRaw(g); const x = JSON.parse(raw); return [`${x.as_of}/${x.group_id}`, raw]; }));
const append = (gdir, raw, given = sha256(raw)) => appendGroup({ dir: gdir, raw, given, catalogue: { deskKeys: new Set(Object.keys(JSON.parse(raw).profile_weights)), isinOf: () => null } });
const pct = (u) => (u / 100000).toFixed(2);

// ---------- the published groups ----------
const PUBLISHED = {
  '2026-12-02/koid-botz-robo-robt': { sha256: '80dfdb76a31acb3f0c1205bc29330cf61fc0e3ad9aabd6303864facb37cef3fb', delivered: '916392eb2ff95b27b837057d0a86cda14e3a242e52348afc27de4e0730ded3a3' },
  '2026-12-03/bott-arkq': { sha256: 'cc66f5ba2e990dc49d324d8259a9c09c8bafc5719571137b3b486223d003b44d', delivered: '8772548010a05086e83fccea76cfd56b161fcae9511fe0f8794618b8044bd094' },
};

test('the published groups: two exact-date groups, listed with their digests, schema 3, beside the frozen weekly data', () => {
  const gs = readGroups();
  assert.deepEqual(gs.map((g) => `${g.as_of}/${g.group_id}`), Object.keys(PUBLISHED));
  for (const g of gs) {
    assert.equal(g.sha256, PUBLISHED[`${g.as_of}/${g.group_id}`].sha256);
    assert.equal(sha256(g.raw), g.sha256);
    assert.deepEqual(etf3Problems(g.x), []);
    assert.equal(serializeEtf2(g.x), g.raw, 'canonical bytes');
    assert.deepEqual(g.x.method, METHOD3, 'the reviewed method of a group');
    assert.match(g.x.method.basis, /the same issuer-reported holdings date/);
    assert.doesNotMatch(JSON.stringify(g.x.method), /same close/);
    for (const [f, fd] of Object.entries(g.x.funds)) {
      assert.equal(fd.holdings_as_of, g.as_of, `${f}: one date`);
      assert.ok(fd.holdings_date_locator.trim(), `${f}: where the issuer states it`);
      for (const k of ['name', 'issuer', 'listing', 'isin_fund']) assert.equal(fd[k], FUND_REGISTRY[f][k], `${f} ${k}`);
    }
  }
  assert.deepEqual(groupsDirectoryProblems(GROUPS_DIR), []);
  // The weekly cut and the two-fund archive keep their bytes.
  assert.equal(sha256(read('data/investment/etf-overlap/2026-12-01.json')), FROZEN.snapshots['2026-12-01']);
  assert.equal(sha256(read('data/investment/etf-overlap.json')), FROZEN.schema1.sha256);
});

test('the published groups: the overlaps checked independently by Codex, in exact units', () => {
  const pairs = Object.fromEntries(readGroups().flatMap((g) => g.x.pairs.map((q) => [q.funds.join('/'), q])));
  const expected = { 'BOTT/ARKQ': [3, '11.49'], 'KOID/ROBT': [14, '13.92'], 'BOTZ/ROBT': [23, '20.84'], 'ROBO/ROBT': [32, '27.10'] };
  for (const [id, [count, overlap]] of Object.entries(expected)) {
    assert.equal(pairs[id].shared_count, count, `${id} positions`);
    assert.equal(pct(pairs[id].overlap_u), overlap, `${id} overlap`);
    assert.equal(pairs[id].shared.length, count);
    assert.equal(pairs[id].overlap_u, pairs[id].shared.reduce((s, r) => s + Math.min(...Object.values(r.weights_u)), 0), `${id}: the sum of the smaller weights`);
  }
  // The KOID–BOTZ pair of 2 December agrees with the two-fund archive of the same date.
  const archive = JSON.parse(read('data/investment/etf-overlap.json'));
  assert.equal(archive.as_of, '2026-12-02');
  assert.equal(pairs['KOID/BOTZ'].overlap_u, archive.pairs[0].overlap_bp * 1000);
  assert.equal(pairs['KOID/BOTZ'].shared_count, archive.pairs[0].shared.length);
});

// ---------- schema 3: the register is the cap ----------
test('group funds: two up to the whole reviewed register, distinct, in register order, all known', () => {
  assert.equal(GROUP_MAX, REGISTRY_ORDER.length);
  assert.deepEqual(REGISTRY_ORDER, ['KOID', 'BOTZ', 'ROBO', 'RBOT', 'BOTT', 'ARKQ', 'ROBT']);
  assert.deepEqual(groupFundsProblems(REGISTRY_ORDER), [], 'all seven');
  assert.equal(groupIdOf(REGISTRY_ORDER), 'koid-botz-robo-rbot-bott-arkq-robt');
  assert.deepEqual(groupFundsProblems(['BOTT', 'ARKQ']), []);
  assert.match(groupFundsProblems(['KOID']).join(), /compares 2 to 7 funds, not 1/);
  assert.match(groupFundsProblems([...REGISTRY_ORDER, 'XYZ']).join(), /XYZ is not in the reviewed fund register/);
  assert.match(groupFundsProblems([...REGISTRY_ORDER, 'XYZ']).join(), /not 8/);
  assert.match(groupFundsProblems(['ARKQ', 'BOTT']).join(), /register order/);
  assert.match(groupFundsProblems(['BOTZ', 'BOTZ']).join(), /distinct/);
});

test('schema 3 refuses: the weekly wording, another date on a fund, an identity off the register, a wrong id', () => {
  const x = JSON.parse(RAW['2026-12-03/bott-arkq']);
  assert.deepEqual(etf3Problems(x), []);
  const edit = (fn) => { const y = JSON.parse(JSON.stringify(x)); fn(y); return etf3Problems(y).join('\n'); };
  assert.match(edit((y) => { y.method.basis = y.method.basis.replace('the same issuer-reported holdings date', 'the same close'); }), /method\.basis must be the reviewed text/);
  assert.match(edit((y) => { y.funds.BOTT.holdings_as_of = '2026-12-02'; }), /BOTT: holdings_as_of 2026-12-02 must be the group's as_of 2026-12-03; a group never mixes dates/);
  assert.match(edit((y) => { y.funds.ARKQ.holdings_date_locator = ' '; }), /ARKQ: holdings_date_locator required/);
  assert.match(edit((y) => { y.funds.ARKQ.isin_fund = 'US0000000000'; }), /ARKQ: isin_fund must be US00214Q2030/);
  assert.match(edit((y) => { y.funds.BOTT.listing = 'US-listed'; }), /BOTT: listing must be Nasdaq \(US\)/);
  assert.match(edit((y) => { y.group_id = 'arkq-bott'; }), /group_id must be bott-arkq/);
  assert.match(edit((y) => { y.schema_version = 2; }), /schema_version/);
  assert.match(edit((y) => { y.funds = { BOTT: y.funds.BOTT }; }), /compares 2 to 7 funds, not 1/);
});

test('the builder: a group from its audit, all seven funds with 21 pairs; group fields without a group are refused', () => {
  const seven = JSON.parse(RAW['2026-12-04/koid-botz-robo-rbot-bott-arkq-robt']);
  assert.equal(seven.schema_version, 3);
  assert.deepEqual(Object.keys(seven.funds), REGISTRY_ORDER);
  assert.equal(seven.pairs.length, 21);
  assert.deepEqual(etf3Problems(seven), []);
  // RBOT keeps five decimals inside a group; the bound of a pair is half a step of its coarser precision.
  assert.equal(seven.funds.RBOT.published_decimals, 5);
  const audit = groupAudit(GROUPS[2]);
  const build = (text) => buildEtf2(parseAuditJsonl([{ name: 'synthetic', text }]));
  assert.equal(serializeEtf2(build(audit)), RAW['2026-12-03/bott-arkq'], 'the same build every time');
  const lines = audit.split('\n').map((l) => JSON.parse(l));
  // Without the group in meta the audit is the weekly four-fund build, where a fund's holdings date fields are refused.
  const without = lines.map((r) => (r.t === 'meta' ? Object.fromEntries(Object.entries(r).filter(([k]) => k !== 'group')) : r));
  assert.throws(() => build(without.map((r) => JSON.stringify(r)).join('\n')), /fund must be one of KOID, BOTZ, ROBO, RBOT/);
  const weekly = groupAudit({ ...GROUPS[0], from: [['KOID', 'KOID'], ['BOTZ', 'BOTZ'], ['ROBO', 'ROBO'], ['RBOT', 'RBOT']] }).split('\n').map((l) => JSON.parse(l)).map((r) => (r.t === 'meta' ? Object.fromEntries(Object.entries(r).filter(([k]) => k !== 'group')) : r));
  assert.throws(() => build(weekly.map((r) => JSON.stringify(r)).join('\n')), /holdings_as_of belongs to a group's fund record \(meta names no group\)/);
  const otherDate = lines.map((r) => (r.t === 'fund' && r.fund === 'ARKQ' ? { ...r, holdings_as_of: '2026-12-02' } : r));
  assert.throws(() => build(otherDate.map((r) => JSON.stringify(r)).join('\n')), /ARKQ.*2026-12-02/);
});

// ---------- the groups directory ----------
test('the synthetic groups: several on one date, an earlier date listed after a later one, the full register', () => {
  const gs = readGroups(groupsDirOf(HISTORY_DIR));
  assert.deepEqual(gs.map((g) => `${g.as_of} ${g.group_id}`), ['2026-12-02 botz-robt', '2026-12-02 koid-botz-robo-robt', '2026-12-03 bott-arkq', '2026-12-04 koid-botz-robo-rbot-bott-arkq-robt']);
  assert.deepEqual(groupsDirectoryProblems(groupsDirOf(HISTORY_DIR)), []);
});

test('append: the identical payload again changes nothing; any order of dates; the index last and sorted', () => {
  const { dir, gdir } = scratch({ groups: false });
  try {
    for (const k of ['2026-12-04/koid-botz-robo-rbot-bott-arkq-robt', '2026-12-02/koid-botz-robo-robt', '2026-12-03/bott-arkq', '2026-12-02/botz-robt']) {
      const plan = append(gdir, RAW[k]);
      assert.equal(plan.action, 'append', `${k}: ${plan.problems?.join('; ')}`);
    }
    const index = JSON.parse(readFileSync(join(gdir, 'index.json'), 'utf8'));
    assert.deepEqual(groupsIndexProblems(index), []);
    assert.deepEqual(index.groups.map((g) => `${g.as_of} ${g.group_id}`), ['2026-12-02 botz-robt', '2026-12-02 koid-botz-robo-robt', '2026-12-03 bott-arkq', '2026-12-04 koid-botz-robo-rbot-bott-arkq-robt']);
    assert.deepEqual(files(gdir), files(groupsDirOf(join(root.pathname, HISTORY_DIR))), 'the same files as the synthetic build');
    const before = files(gdir);
    assert.equal(append(gdir, RAW['2026-12-03/bott-arkq']).action, 'unchanged');
    assert.deepEqual(files(gdir), before);
    assert.ok(!Object.keys(files(dir)).some((f) => f.includes('.tmp-')) && !existsSync(join(gdir, LOCK_FILE)), 'no temporary file or lock left');
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('append refuses: a rewrite of a published group, a wrong digest, non-canonical bytes, schema problems; nothing is written', () => {
  const { dir, gdir } = scratch();
  try {
    const before = files(gdir);
    const raw = RAW['2026-12-03/bott-arkq'];
    const x = JSON.parse(raw);
    x.verified_on = '2026-12-05';
    const other = serializeEtf2(x);
    assert.match(append(gdir, other).problems.join('\n'), /2026-12-03 bott-arkq is already published with SHA-256 [a-f0-9]{64}; a published group is never rewritten/);
    assert.match(append(gdir, raw, 'a'.repeat(64)).problems.join('\n'), /the payload's SHA-256 is [a-f0-9]{64}, not the a{64}/);
    const compact = `${JSON.stringify(JSON.parse(raw))}\n`;
    assert.match(append(gdir, compact).problems.join('\n'), /not in canonical form/);
    const y = JSON.parse(raw);
    y.as_of = '2026-12-10';
    assert.match(append(gdir, serializeEtf2(y)).problems.join('\n'), /schema 3: .*holdings_as_of 2026-12-03 must be the group's as_of 2026-12-10/);
    assert.deepEqual(files(gdir), before);
    // An unlisted file with other bytes at the target is never overwritten.
    const z = JSON.parse(RAW['2026-12-03/bott-arkq']);
    const { gdir: g2, dir: d2 } = scratch({ groups: false });
    try {
      writeFileSync(join(d2, 'stub'), '');
      cpSync(join(gdir, '2026-12-03'), join(g2, '2026-12-03'), { recursive: true });
      writeFileSync(join(g2, '2026-12-03', 'bott-arkq.json'), `${serializeEtf2(z)} `);
      assert.match(append(g2, raw).problems.join('\n'), /exists, unlisted and with other bytes/);
    } finally { rmSync(d2, { recursive: true, force: true }); }
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('one fact per date: a fund, pair or security shown twice on one date must agree; an issuer file reused on another date is stale', () => {
  const a = JSON.parse(RAW['2026-12-02/koid-botz-robo-robt']);
  const b = JSON.parse(RAW['2026-12-02/botz-robt']);
  assert.deepEqual(crossGroupProblems([{ name: 'A', x: a }, { name: 'B', x: b }]), []);
  const fund = JSON.parse(JSON.stringify(b));
  fund.funds.BOTZ.top_five[0].weight_u += 1;
  assert.match(crossGroupProblems([{ name: 'A', x: a }, { name: 'B', x: fund }]).join('\n'), /BOTZ on 2026-12-02 differs between A and B; one fact per date/);
  const pair = JSON.parse(JSON.stringify(b));
  pair.pairs[0].overlap_u += 1;
  assert.match(crossGroupProblems([{ name: 'A', x: a }, { name: 'B', x: pair }]).join('\n'), /the pair BOTZ–ROBT on 2026-12-02 differs between A and B/);
  const source = JSON.parse(JSON.stringify(b));
  source.classification_sources[0].locator = 'another page';
  assert.match(crossGroupProblems([{ name: 'A', x: a }, { name: 'B', x: source }]).join('\n'), /the classification of .* on 2026-12-02 differs between A and B/);
  const later = JSON.parse(RAW['2026-12-03/bott-arkq']);
  later.funds.ARKQ.holdings_sha256 = a.funds.BOTZ.holdings_sha256;
  const stale = { ...JSON.parse(JSON.stringify(a)), as_of: '2026-12-03' };
  assert.match(crossGroupProblems([{ name: 'A', x: a }, { name: 'S', x: stale }]).join('\n'), /KOID: the issuer file of S \(2026-12-03\) has the SHA-256 of A \(2026-12-02\); a fund still at another holdings date is a stale file/);
  // Through append: a group whose fund disagrees with the weekly cut of the same date is refused.
  const { dir, gdir } = scratch({ groups: false });
  try {
    const y = JSON.parse(RAW['2026-12-02/botz-robt']);
    y.funds.BOTZ.holdings_sha256 = 'b'.repeat(64);
    assert.match(append(gdir, serializeEtf2(y)).problems.join('\n'), /BOTZ on 2026-12-02 differs between the four-fund cut of 2026-12-02 and the new group 2026-12-02 botz-robt/);
    assert.ok(!existsSync(join(gdir, 'index.json')), 'nothing written');
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('one writer: a held lock refuses, a stale plan is refused and writes nothing', () => {
  const { dir, gdir } = scratch({ groups: false });
  try {
    append(gdir, RAW['2026-12-02/koid-botz-robo-robt']);
    const lock = join(gdir, LOCK_FILE);
    writeFileSync(lock, JSON.stringify({ pid: process.pid, host: hostname(), started: '2026-12-03T10:00:00Z' }));
    assert.throws(() => append(gdir, RAW['2026-12-03/bott-arkq']), /locked by another append/);
    rmSync(lock);
    const cat = { deskKeys: new Set([...Object.keys(JSON.parse(RAW['2026-12-03/bott-arkq']).profile_weights), ...Object.keys(JSON.parse(RAW['2026-12-02/botz-robt']).profile_weights)]), isinOf: () => null };
    const p1 = planGroupAppend({ dir: gdir, raw: RAW['2026-12-03/bott-arkq'], given: sha256(RAW['2026-12-03/bott-arkq']), catalogue: cat });
    const p2 = planGroupAppend({ dir: gdir, raw: RAW['2026-12-02/botz-robt'], given: sha256(RAW['2026-12-02/botz-robt']), catalogue: cat });
    assert.equal(p1.action, 'append');
    assert.equal(p2.action, 'append');
    writeGroupAppend(p1, gdir);
    assert.throws(() => writeGroupAppend(p2, gdir), /index\.json changed since this group \(2026-12-02 botz-robt\) was planned/);
    assert.ok(!existsSync(join(gdir, '2026-12-02', 'botz-robt.json')), 'the stale plan wrote nothing');
    assert.deepEqual(readGroups(gdir).map((g) => g.group_id), ['koid-botz-robo-robt', 'bott-arkq']);
    assert.equal(append(gdir, RAW['2026-12-02/botz-robt']).action, 'append', 'planned again, it is appended');
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('immutability against a base: a changed, removed or rewritten group fails; a new group passes', () => {
  const base = new Map([[`${GROUPS_DIR}/index.json`, read(`${GROUPS_DIR}/index.json`)], ...readGroups().map((g) => [g.file, g.raw])]);
  const readBase = (m) => (path) => (m.has(path) ? m.get(path) : null);
  assert.deepEqual(groupsImmutabilityProblems({ base: 'fake', readBase: readBase(base) }).problems, []);
  assert.deepEqual(groupsImmutabilityProblems({ base: 'fake', readBase: readBase(new Map()) }).problems, [], 'groups added since the base');
  const edited = new Map(base);
  const f = readGroups()[1].file;
  edited.set(f, `${base.get(f)} `);
  assert.match(groupsImmutabilityProblems({ base: 'fake', readBase: readBase(edited) }).problems.join('\n'), /bott-arkq\.json differs from fake/);
  const removed = new Map(base);
  const idx = JSON.parse(base.get(`${GROUPS_DIR}/index.json`));
  removed.set(`${GROUPS_DIR}/index.json`, `${JSON.stringify({ ...idx, groups: [...idx.groups, { as_of: '2026-11-30', group_id: 'botz-robt', funds: ['BOTZ', 'ROBT'], file: '2026-11-30/botz-robt.json', sha256: 'a'.repeat(64) }] }, null, 2)}\n`);
  assert.match(groupsImmutabilityProblems({ base: 'fake', readBase: readBase(removed) }).problems.join('\n'), /group 2026-11-30 botz-robt of fake was changed or removed/);
});

// ---------- pages ----------
test('pages: one page per group, linked from the comparator and the history, readable and navigable without JavaScript', async () => {
  process.env.ETF_OVERLAP_DIR = HISTORY_DIR;
  try {
    const { buildPages } = await import('./build-pages.mjs?groups');
    const { files: out, registry } = buildPages();
    const page = (p) => out.get(`${p.slice(1)}index.html`);
    const gs = readGroups(groupsDirOf(HISTORY_DIR));
    const inv = page('/investment/');
    const hist = page('/investment/etf-overlap/');
    for (const g of gs) {
      const path = groupPath(g.as_of, g.group_id);
      const html = page(path);
      assert.ok(html, path);
      assert.ok(registry.investment.includes(path), `${path} registered`);
      assert.ok(out.get('sitemap.xml').includes(`<loc>https://whyhumanoid.com${path}</loc>`), `${path} in the sitemap`);
      assert.ok(inv.includes(`<a href="${path}">`), `${path} from the comparator`);
      assert.ok(hist.includes(`href="${path}"`), `${path} from the history`);
      assert.ok(html.includes(renderEtfGroup(g.x, { pathOf: () => null, groups: gs, dataPath: `/${g.file}` }).slice(0, 200)), 'the group section');
      assert.match(html, new RegExp(`<h1>ETF Holdings &amp; Overlap: [^<]+, holdings of ${new Date(`${g.as_of}T00:00:00Z`).getUTCDate()} December 2026</h1>`));
      assert.match(html, /the same issuer-reported holdings date for every fund/);
      assert.doesNotMatch(html, /same close/);
      assert.ok(html.includes(`<a href="${path}" aria-current="page">`), 'marked as the current page');
      assert.ok(html.includes('href="/investment/#etf-comparator"') && html.includes('href="/investment/etf-overlap/"'), 'links back to the comparator and the history');
      assert.ok(html.includes(`href="/${g.file}"`), 'links its data');
      for (const f of g.funds) assert.ok(html.includes(`data-holdings-as-of="${g.as_of}"`) && html.includes(`>${f}<`), `${path}: ${f} with its date`);
      for (const q of g.x.pairs) assert.ok(html.includes(`<b data-overlap-u="${q.overlap_u}">`), `${path}: ${q.funds.join('-')}`);
      // The matrix is a named, focusable scroll region, so it stays readable on a narrow screen.
      assert.match(html, /<div class="scroll" tabindex="0" role="region" aria-labelledby="etf-matrix-cap"><table class="dir etf-matrix" id="etf-matrix">/);
    }
    const seven = page(groupPath('2026-12-04', 'koid-botz-robo-rbot-bott-arkq-robt'));
    assert.match(seven, /Seven funds: KOID/);
    assert.equal((seven.match(/<b data-overlap-u="/g) ?? []).length >= 21, true, 'all 21 pairs');
  } finally { delete process.env.ETF_OVERLAP_DIR; }
});

test('pages: the published build lists both real groups and keeps the weekly comparator as the active view', () => {
  const inv = read('investment/index.html');
  const sec = inv.slice(inv.indexOf('<section id="etf-comparator"'), inv.indexOf('<section id="funding-history"'));
  assert.match(sec, /Portfolios at the 1 December 2026 close/);
  for (const k of Object.keys(PUBLISHED)) {
    const [asOf, id] = k.split('/');
    assert.ok(sec.includes(`<a href="${groupPath(asOf, id)}">`), k);
    assert.ok(existsSync(new URL(`${groupPath(asOf, id).slice(1)}index.html`, root)), `${k}: page written`);
  }
  const permalinks = JSON.parse(read('tools/permalinks.json')).investment;
  for (const k of Object.keys(PUBLISHED)) assert.ok(permalinks.includes(groupPath(...k.split('/'))));
});
