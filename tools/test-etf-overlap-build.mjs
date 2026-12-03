// Builder of the four-fund ETF snapshot (tools/etf-overlap-build.mjs): typed JSON Lines in, derived public fields out.
// Synthetic fixtures only (tools/fixtures/etf-overlap/: invented securities, valid ISIN check digits, invented FIGIs).
//   node --no-warnings --test tools/test-etf-overlap-build.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { AuditRefused, auditFiles, buildEtf2, buildFromFiles, nextIndex, parseAuditJsonl } from './etf-overlap-build.mjs';
import { FUNDS4, PAIRS4, etf2Problems, parsePct, serializeEtf2, sha256 } from './etf-overlap-schema2.mjs';

const root = new URL('../', import.meta.url);
const FX = 'tools/fixtures/etf-overlap';
const path = (p) => new URL(p, root).pathname;
const read = (p) => readFileSync(new URL(p, root), 'utf8');
const auditDir = path(`${FX}/audit`);
const sources = () => auditFiles([auditDir]).map((f) => ({ name: f.split('/').pop(), text: readFileSync(f, 'utf8') }));
// The fixture's records (without chunk lines), mutated and built again: one refusal at a time.
const records = () => sources().flatMap((s) => s.text.split('\n')).filter((l) => l.trim() && !l.startsWith('#')).map((l) => JSON.parse(l)).filter((r) => r.t !== 'chunk');
const jsonl = (rs) => [{ name: 'mutated.jsonl', text: rs.map((r) => JSON.stringify(r)).join('\n') }];
const build = (mutate) => { const rs = records(); mutate(rs); return buildEtf2(parseAuditJsonl(jsonl(rs))); };
const refused = (mutate, re) => {
  try { build(mutate); } catch (e) {
    assert.ok(e instanceof AuditRefused, e.message);
    assert.ok(e.problems.some((p) => re.test(p)), `${re} in:\n${e.problems.join('\n')}`);
    return e.problems;
  }
  assert.fail(`not refused: ${re}`);
};
const row = (rs, fund, name) => rs.find((r) => r.t === 'row' && r.fund === fund && r.issuer_name.startsWith(name));
const fund = (rs, f) => rs.find((r) => r.t === 'fund' && r.fund === f);
const x = buildFromFiles([auditDir]);
const pair = (a, b) => x.pairs.find((q) => q.funds.join('|') === `${a}|${b}`);

test('the fixture builds to the committed snapshot, byte for byte, and records its digest in the index', () => {
  const raw = serializeEtf2(x);
  assert.equal(raw, read(`${FX}/site/2026-12-01.json`));
  assert.equal(nextIndex('', raw, x.as_of), read(`${FX}/site/index.json`));
  assert.equal(JSON.parse(read(`${FX}/site/index.json`)).snapshots[0].sha256, sha256(raw));
  assert.deepEqual(etf2Problems(x), []);
  // A directory is read in name order; one concatenated file builds the same snapshot.
  assert.deepEqual(readdirSync(auditDir).filter((f) => f.endsWith('.jsonl')), ['01-meta-funds.jsonl', '02-rows-koid-botz.jsonl', '03-rows-robo-rbot.jsonl', '04-review.jsonl']);
  assert.equal(serializeEtf2(buildEtf2(parseAuditJsonl([{ name: 'all.jsonl', text: sources().map((s) => s.text).join('') }]))), raw);
  // Deterministic: the order of the records does not change the output.
  const rs = records().reverse();
  assert.equal(serializeEtf2(buildEtf2(parseAuditJsonl(jsonl(rs)))), raw);
});

test('the synthetic cases: exact arithmetic, the six pairs and what never matches', () => {
  assert.deepEqual(x.pairs.map((q) => q.funds), PAIRS4);
  assert.deepEqual(x.pairs.map((q) => [q.shared_count, q.overlap_u, q.rounding_bound_u]), [[2, 590000, 1000], [3, 500000, 1500], [3, 622457, 1500], [2, 335000, 1000], [3, 572221, 1500], [4, 472346, 2000]]);
  // Held by all four funds: in every pair, at each fund's own weight; RBOT keeps its five decimals.
  const alpha = x.pairs.map((q) => q.shared.find((r) => r.name === 'FIXTURE ALPHA ROBOTICS INC'));
  assert.ok(alpha.every(Boolean));
  assert.deepEqual(pair('KOID', 'RBOT').shared[0].weights_u, { KOID: 400000, RBOT: 389001 });
  assert.equal(pair('KOID', 'RBOT').shared[0].min_u, 389001);
  // The ADR in KOID never matches the local share that BOTZ and RBOT hold; the local share matches between them.
  const names = (q) => q.shared.map((r) => r.name);
  assert.ok(!names(pair('KOID', 'BOTZ')).some((n) => n.startsWith('FIXTURE DELTA')));
  assert.ok(!names(pair('KOID', 'RBOT')).some((n) => n.startsWith('FIXTURE DELTA')));
  assert.ok(names(pair('BOTZ', 'RBOT')).includes('FIXTURE DELTA DYNAMICS CORP'));
  // Two share classes of one company never match each other: BOTZ holds class A, RBOT class B, ROBO both.
  assert.ok(!names(pair('BOTZ', 'RBOT')).some((n) => n.startsWith('FIXTURE EPSILON')));
  assert.deepEqual(names(pair('BOTZ', 'ROBO')).filter((n) => n.startsWith('FIXTURE EPSILON')), ['FIXTURE EPSILON MOTORS CLASS A']);
  assert.deepEqual(names(pair('ROBO', 'RBOT')).filter((n) => n.startsWith('FIXTURE EPSILON')), ['FIXTURE EPSILON MOTORS CLASS B']);
  // Unresolved equity (no ISIN) is shown and never matched; the warrant both ROBO and RBOT list is never matched.
  assert.equal(x.funds.ROBO.stats.unresolved_equity_u, 60000);
  assert.equal(x.funds.RBOT.stats.unresolved_equity_u, 4321);
  assert.ok(x.pairs.every((q) => q.shared.every((r) => r.isin && !/WARRANT|IOTA|SIGMA/.test(r.name))));
  // Signed non-equity lines are summed as reported, never renormalised: RBOT 100.05566% in all.
  assert.equal(x.funds.RBOT.stats.non_equity_u, 95000 + 30000 + 2000 + 800 - 1234 - 10000 + 0);
  assert.equal(x.funds.RBOT.stats.weight_u, 10005566);
  assert.equal(x.funds.RBOT.stats.non_equity_rows, 7);
  assert.equal(x.funds.RBOT.category_u.cash_other, x.funds.RBOT.stats.non_equity_u);
  // FIGI kinds: share class preferred; composite only where no share-class FIGI is recorded.
  const byName = (n) => x.pairs.flatMap((q) => q.shared).find((r) => r.name === n);
  assert.deepEqual([byName('FIXTURE ZETA COMPUTE INC').figi, byName('FIXTURE ZETA COMPUTE INC').figi_kind], ['BBGFX0000008', 'share_class']);
  assert.deepEqual([byName('FIXTURE GAMMA SENSORS LTD').figi, byName('FIXTURE GAMMA SENSORS LTD').figi_kind], ['BBGFXC000003', 'composite']);
  assert.deepEqual([byName('FIXTURE THETA VISION AG').figi, byName('FIXTURE THETA VISION AG').figi_kind], ['BBGFX0000010', 'share_class']);
  // Public classification sources: isin, figi, label, category, url, locator and the funds holding the security; the
  // rationale stays private, and a source cited by its URL alone has a null locator.
  for (const c of x.classification_sources) assert.deepEqual(Object.keys(c), ['isin', 'figi', 'label', 'category', 'url', 'locator', 'funds']);
  const raw = serializeEtf2(x);
  assert.doesNotMatch(raw, /rationale|sedol|cusip|identity_|weight_pct|"row"|WARRANT|IOTA|Net receivables/);
  assert.equal(x.classification_sources.find((c) => c.label === 'FXUPS').locator, null);
  assert.equal(x.classification_sources.find((c) => c.label === 'FXALP').locator, 'Fixture annual report, page 1');
  // A profile on a security held by one fund only, outside its top five, still names its exact ISIN.
  assert.deepEqual(x.profile_weights['NASDAQ:ISRG'], { isin: 'ZZ0FX0000098', KOID: null, BOTZ: 90000, ROBO: null, RBOT: null });
  // The issuer's +00:00 is published as Z; a blank ticker on a cash line reads as null.
  assert.equal(x.funds.RBOT.holdings_retrieved_at, '2026-12-02T09:00:00Z');
  assert.ok(records().some((r) => r.t === 'row' && r.issuer_ticker === ''));
});

test('FIGI-only securities and fund membership of every classified security', () => {
  // No ISIN found: keyed and classified by the share-class FIGI (class records with isin null), held by one fund only,
  // never in a pair; the source lists after the ISIN-keyed ones.
  const tau = x.classification_sources.find((c) => c.label === 'FXTAU');
  const ups = x.classification_sources.find((c) => c.label === 'FXUPS');
  assert.deepEqual([tau.isin, tau.figi, tau.category, tau.funds], [null, 'BBGFX0000020', 'components', ['BOTZ']]);
  assert.deepEqual([ups.isin, ups.figi, ups.category, ups.funds], [null, 'BBGFX0000021', 'adjacent_automation', ['ROBO']]);
  assert.deepEqual(x.classification_sources.slice(-2), [tau, ups]);
  assert.ok(x.pairs.every((q) => q.shared.every((r) => r.isin !== null)));
  // Membership: each classified security once, its funds in the fixed order; per fund, the count of sources that list
  // it is its count of classified rows. No weight on a membership entry.
  for (const c of x.classification_sources) assert.deepEqual(c.funds, FUNDS4.filter((f) => c.funds.includes(f)));
  assert.deepEqual(FUNDS4.map((f) => x.classification_sources.filter((c) => c.funds.includes(f)).length), FUNDS4.map((f) => x.funds[f].stats.classified_rows));
  assert.deepEqual(FUNDS4.map((f) => x.funds[f].stats.classified_rows), [7, 8, 8, 7]);
  assert.deepEqual(x.classification_sources.find((c) => c.label === 'FXALP').funds, FUNDS4);
  assert.ok(x.classification_sources.every((c) => !Object.keys(c).some((k) => /weight|_u$/.test(k))));
  // The FIGI fallback: a class record without its ISIN finds the security through its FIGI, with the same output.
  assert.equal(serializeEtf2(build((rs) => { rs.find((r) => r.t === 'class' && r.label === 'FXALP').isin = null; })), serializeEtf2(x));
  // A row without an ISIN that matches a security held by another fund is refused: only an ISIN matches.
  refused((rs) => { row(rs, 'RBOT', 'FIXTURE RHO').figi = 'BBGFX0000020'; }, /BOTZ row 8, FIXTURE TAU GRIPPERS\): a row without an ISIN matches a security held by RBOT \(FIGI BBGFX0000020\)/);
  refused((rs) => { Object.assign(row(rs, 'ROBO', 'FIXTURE UPSILON'), { figi: 'BBGFX0000020' }); }, /a row without an ISIN matches a security held by (BOTZ|ROBO)/);
  refused((rs) => { row(rs, 'BOTZ', 'FIXTURE TAU').figi_kind = 'composite'; }, /identified only by a share-class FIGI; a composite FIGI is not enough/);
  refused((rs) => { Object.assign(row(rs, 'BOTZ', 'FIXTURE TAU'), { figi: null, figi_kind: null }); }, /no fund holds a security with FIGI BBGFX0000020 as identified equity/);
  // Conflicts: a FIGI with two ISINs in the rows or the class records, two classes for one security.
  refused((rs) => { rs.find((r) => r.t === 'class' && r.label === 'FXALP').figi = 'BBGFX0000002'; }, /FIGI BBGFX0000002 belongs to ZZ0FX0000023, not ZZ0FX0000015/);
  refused((rs) => { rs.push({ ...rs.find((r) => r.t === 'class' && r.label === 'FXALP'), isin: null }); }, /a second classification for ZZ0FX0000015/);
  refused((rs) => { rs.push({ ...rs.find((r) => r.t === 'class' && r.label === 'FXTAU') }); }, /a second classification for FIGI BBGFX0000020/);
  refused((rs) => { rs.find((r) => r.t === 'class' && r.label === 'FXTAU').figi = 'BBGFX0000099'; }, /no fund holds a security with FIGI BBGFX0000099/);
  refused((rs) => { Object.assign(rs.find((r) => r.t === 'class' && r.label === 'FXTAU'), { figi: null }); }, /names an ISIN or, without one, a FIGI/);
  refused((rs) => { row(rs, 'KOID', 'FIXTURE BETA').figi = 'BBGFX0000020'; }, /a row without an ISIN matches a security held by KOID/);
});

test('reviewer cross-checks and chunk markers: the two refused fixtures fail', () => {
  assert.throws(() => buildFromFiles([path(`${FX}/refused/wrong-expect.jsonl`)]), /expected overlap 6\.22458%, the build finds 6\.22457% \(622457 u\)/);
  assert.throws(() => buildFromFiles([path(`${FX}/refused/wrong-chunk.jsonl`)]), /chunk c03 declares 9 records, 10 were read since the previous chunk line/);
  refused((rs) => { rs.find((r) => r.t === 'expect').shared_count = 3; }, /expected 3 shared securities, the build finds 2/);
  refused((rs) => { rs.push({ t: 'expect', pair: ['KOID', 'KOID'], shared_count: 0, overlap_pct: '0' }); }, /pair must be two of/);
  refused((rs) => { rs.push({ ...rs.find((r) => r.t === 'expect') }); }, /expected twice/);
  // Records after the last chunk line are an unclosed chunk.
  const text = sources().map((s) => s.text).join('') + JSON.stringify({ t: 'profile', isin: 'ZZ0FX0000080', profile_key: 'HKG:9880' });
  assert.throws(() => buildEtf2(parseAuditJsonl([{ name: 'x.jsonl', text }])), /records after the last chunk line/);
  assert.throws(() => buildEtf2(parseAuditJsonl([{ name: 'x.jsonl', text: `${sources().map((s) => s.text).join('')}{"t":"chunk","id":"c01","lines":0}\n` }])), /chunk c01 closed twice/);
  // Blank lines and comments are ignored.
  assert.equal(serializeEtf2(buildEtf2(parseAuditJsonl([{ name: 'x.jsonl', text: sources().map((s) => s.text.replace(/\n/g, '\n\n# note\n')).join('') }]))), serializeEtf2(x));
});

test('refusals: structure of the input', () => {
  assert.throws(() => buildEtf2(parseAuditJsonl([{ name: 'x.jsonl', text: '{"t":"row"' }])), /x\.jsonl:1: not JSON/);
  refused((rs) => { rs.push({ t: 'note', text: 'x' }); }, /unknown record type "note"/);
  refused((rs) => { row(rs, 'KOID', 'FIXTURE ALPHA').comment = 'x'; }, /unknown field comment in a row record/);
  refused((rs) => { delete row(rs, 'KOID', 'FIXTURE ALPHA').figi_kind; }, /missing field figi_kind/);
  refused((rs) => { rs.splice(rs.findIndex((r) => r.t === 'meta'), 1); }, /exactly one meta record/);
  refused((rs) => { rs.push({ ...rs.find((r) => r.t === 'meta') }); }, /exactly one meta record is required \(2 found\)/);
  refused((rs) => { rs.splice(rs.findIndex((r) => r.t === 'fund' && r.fund === 'ROBO'), 1); }, /fund records missing for ROBO/);
  refused((rs) => { rs.push({ ...fund(rs, 'KOID') }); }, /a second fund record for KOID/);
  refused((rs) => { fund(rs, 'RBOT').isin_fund = 'IE00B1FZS350'; }, /isin_fund must be IE00BYZK4552/);
  refused((rs) => { fund(rs, 'RBOT').listing = 'US-listed'; }, /listing must be London Stock Exchange, USD accumulating share class/);
  refused((rs) => { rs.find((r) => r.t === 'meta').verified_on = '2026-11-30'; }, /verified_on cannot precede as_of/);
});

test('refusals: counts, totals and weights', () => {
  refused((rs) => { rs.splice(rs.indexOf(row(rs, 'BOTZ', 'FIXTURE ETA')), 1); }, /fund BOTZ: 9 rows, the issuer file reports 10/);
  refused((rs) => { rs.splice(rs.indexOf(row(rs, 'BOTZ', 'FIXTURE ETA')), 1); }, /fund BOTZ: 7 equity rows, the audit reports 8/);
  refused((rs) => { row(rs, 'KOID', 'FIXTURE ALPHA').row = 99; }, /rows must run 1\.\.9; missing 1/);
  refused((rs) => { row(rs, 'KOID', 'FIXTURE BETA').row = 1; }, /row number repeated in KOID/);
  refused((rs) => { fund(rs, 'KOID').reported_weight_pct = '99.97'; }, /fund KOID: rows sum to 99\.98000%, the reported total is 99\.97000%/);
  refused((rs) => { row(rs, 'RBOT', 'FIXTURE PI').weight_pct = '45.111111'; }, /more than five decimals/);
  refused((rs) => { row(rs, 'KOID', 'FIXTURE ALPHA').weight_pct = '4.001'; }, /more decimals than the 2 that KOID publishes/);
  refused((rs) => { row(rs, 'KOID', 'FIXTURE ALPHA').weight_pct = '-4.00'; }, /an equity weight cannot be negative/);
  refused((rs) => { row(rs, 'KOID', 'FIXTURE ALPHA').weight_pct = '4,00'; }, /not a plain decimal/);
  refused((rs) => { row(rs, 'KOID', 'FIXTURE ALPHA').weight_pct = 4; }, /not a decimal string/);
  refused((rs) => { row(rs, 'KOID', 'FIXTURE ALPHA').instrument = 'stock'; }, /instrument must be one of/);
  // Signed non-equity lines, a zero-weight warrant among them, are accepted as reported.
  assert.equal(build((rs) => { row(rs, 'RBOT', 'FX forward').weight_pct = '-0.50000'; }).funds.RBOT.stats.non_equity_u, x.funds.RBOT.stats.non_equity_u - 50000 + 1234);
  assert.equal(parsePct('3.89001'), 389001);
  assert.equal(parsePct('2.43'), 243000);
  assert.equal(parsePct('-0.01234'), -1234);
});

test('refusals: identity of securities', () => {
  refused((rs) => { row(rs, 'KOID', 'FIXTURE ALPHA').isin = 'ZZ0FX0000016'; }, /invalid ISIN ZZ0FX0000016 \(check digit\)/);
  refused((rs) => { rs.push({ ...row(rs, 'KOID', 'FIXTURE ALPHA'), row: 10 }); fund(rs, 'KOID').reported_rows = 10; fund(rs, 'KOID').reported_equity_rows = 8; delete fund(rs, 'KOID').reported_weight_pct; }, /duplicate \(fund, ISIN, instrument\) KOID ZZ0FX0000015 common/);
  // Share-class FIGIs that disagree for one ISIN stop the match.
  refused((rs) => { row(rs, 'BOTZ', 'FIXTURE ALPHA').figi = 'BBGFX0000099'; }, /ISIN ZZ0FX0000015: share_class FIGIs disagree \(KOID BBGFX0000001, BOTZ BBGFX0000099/);
  refused((rs) => { row(rs, 'ROBO', 'FIXTURE GAMMA').figi = 'BBGFXC000099'; }, /composite FIGIs disagree/);
  // A share-class FIGI on one side and a composite FIGI on the other are not compared: the ISIN alone decides.
  const mixed = build((rs) => { Object.assign(row(rs, 'ROBO', 'FIXTURE GAMMA'), { figi: 'BBGFX0000003', figi_kind: 'share_class' }); rs.find((r) => r.t === 'class' && r.isin === 'ZZ0FX0000031').figi = 'BBGFX0000003'; });
  const gamma = mixed.pairs.find((q) => q.funds.join() === 'KOID,ROBO').shared.find((r) => r.isin === 'ZZ0FX0000031');
  assert.deepEqual([gamma.figi, gamma.figi_kind], ['BBGFX0000003', 'share_class']);
  refused((rs) => { row(rs, 'KOID', 'FIXTURE ALPHA').figi_kind = null; }, /figi must be a FIGI with figi_kind/);
  refused((rs) => { row(rs, 'KOID', 'FIXTURE BETA').figi = 'BBGFX0000001'; }, /FIGI BBGFX0000001 names two ISINs/);
  refused((rs) => { row(rs, 'BOTZ', 'FIXTURE ALPHA').instrument = 'adr'; }, /ISIN ZZ0FX0000015 is typed common in KOID and adr in BOTZ/);
  refused((rs) => { row(rs, 'ROBO', 'FIXTURE IOTA').isin = 'ZZ0FX0000015'; }, /an unresolved equity line has no ISIN and no FIGI/);
  refused((rs) => { row(rs, 'KOID', 'FIXTURE ALPHA').identity_source = 'guess'; }, /identity_source must be one of issuer, openfigi, filing/);
  refused((rs) => { row(rs, 'KOID', 'FIXTURE ALPHA').identity_url = 'http://example.com/x'; }, /identity_url must be https/);
});

test('refusals: classifications, profiles and fund identity', () => {
  refused((rs) => { rs.find((r) => r.t === 'class').isin = 'ZZ0FX0000197'; }, /no fund holds ZZ0FX0000197 as identified equity/);
  refused((rs) => { rs.push({ ...rs.find((r) => r.t === 'class') }); }, /a second classification for/);
  refused((rs) => { rs.find((r) => r.t === 'class').category = 'unclassified'; }, /category must be one of/);
  refused((rs) => { rs.find((r) => r.t === 'class').locator = ''; }, /locator must be text or null/);
  refused((rs) => { rs.find((r) => r.t === 'class').label = null; }, /label required/);
  refused((rs) => { rs.find((r) => r.t === 'class' && r.label === 'FXGAM').figi = 'BBGFX0000003'; }, /figi BBGFX0000003 is not a FIGI recorded for ZZ0FX0000031/);
  refused((rs) => { rs.find((r) => r.t === 'class').url = 'http://example.com/x'; }, /must be https/);
  refused((rs) => { rs.push({ t: 'profile', isin: 'ZZ0FX0000080', profile_key: 'NASDAQ:TSLA' }); }, /given to ZZ0FX0000015 and ZZ0FX0000080; one exact security per profile/);
  refused((rs) => { rs.push({ t: 'profile', isin: 'ZZ0FX0000015', profile_key: 'HKG:9880' }); }, /already has the profile NASDAQ:TSLA/);
  refused((rs) => { rs.push({ t: 'profile', isin: 'ZZ0FX0000197', profile_key: 'HKG:9880' }); }, /no fund holds ZZ0FX0000197/);
  for (const f of FUNDS4) assert.ok(x.funds[f].holdings_url.startsWith('https://'));
});
