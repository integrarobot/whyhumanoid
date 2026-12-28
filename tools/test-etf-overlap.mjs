// ETF Holdings & Overlap (3 Dec 2026): the four-fund snapshot of KOID, BOTZ, ROBO and RBOT at the 1 December 2026 close
// on /investment/#etf-comparator and the #etf-holdings section of the 28 company profiles; the audited two-fund excerpt
// of KOID and BOTZ at the 2 December 2026 close, its validator and its dated archive page; the overlap formula on
// synthetic holdings; the four-fund validator, view and both paths of the build on synthetic fixtures.
//   node --no-warnings --test tools/test-etf-overlap.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { CATEGORY_IDS, FUNDS, etfProblems, formatBp, isFigi, isIsin, isSedol, readEtf, repositoryProblems, weightedOverlap } from './etf-overlap.mjs';
import { NO_POSITION, barWidth, etfPairSources, pairAnchor, renderEtfHoldings, renderEtfHoldings4, renderEtfOverlap, renderEtfOverlap4 } from './etf-overlap-view.mjs';
import { readHistory } from './etf-overlap-history.mjs';
import { readGroups } from './etf-overlap-groups.mjs';
import { FUNDS4, FUND_REGISTRY, PAIRS4, REGISTRY_ORDER, boundPerPosition, etf2DirectoryProblems, etf2Problems, etf2RepositoryProblems, formatExactU, formatU, parsePct, readActiveEtf2, serializeEtf2 } from './etf-overlap-schema2.mjs';

const root = new URL('../', import.meta.url);
const read = (p) => readFileSync(new URL(p, root), 'utf8');
const x = readEtf();
const desk = JSON.parse(read('data/investment/desk.json'));
const deskKeys = new Set(desk.securities.map((s) => s.key));
const pair = x.pairs[0];
// A section up to its own closing tag: the pair results inside its selector templates are sections too.
const between = (html, start) => {
  const at = html.indexOf(start);
  if (at < 0) return '';
  const re = /<section[\s>]|<\/section>/g;
  re.lastIndex = at + 1;
  for (let depth = 1, m; (m = re.exec(html));) if ((depth += m[0] === '</section>' ? -1 : 1) === 0) return html.slice(at, m.index + 10);
  return '';
};
const outsideTemplates = (html) => html.replace(/<template[\s>][\s\S]*?<\/template>/g, '');
const templateOf = (html, key) => { const i = html.indexOf(`<template data-pair="${key}">`); return i < 0 ? '' : html.slice(i, html.indexOf('</template>', i)); };
// The four-fund section holds a section per pair: everything up to the next section of the page.
const comparator4 = (html) => html.slice(html.indexOf('<section id="etf-comparator"'), html.indexOf('<section id="funding-history"'));
// The 28 profiles: exact security → company page, as the directory of /investment/ maps them.
const SLUGS = {
  'HKG:1810': 'xiaomi', 'HKG:2432': 'dobot', 'HKG:9660': 'horizon-robotics', 'HKG:9880': 'ubtech', 'KOSDAQ:108490': 'robotis', 'KOSDAQ:277810': 'rainbow-robotics',
  'KRX:000150': 'doosan', 'KRX:454910': 'doosan-robotics', 'NASDAQ:ALNT': 'allient', 'NASDAQ:CGNX': 'cognex', 'NASDAQ:ISRG': 'intuitive-surgical', 'NASDAQ:NOVT': 'novanta',
  'NASDAQ:NVDA': 'nvidia', 'NASDAQ:SYM': 'symbotic', 'NASDAQ:TSLA': 'tesla', 'NYSE:MOG.A': 'moog', 'NYSE:XPEV': 'xpeng', 'SHA:601689': 'ningbo-tuopu-group',
  'SHA:603662': 'keli-sensing-technology', 'SHA:688017': 'leader-harmonious-drive-systems', 'SHA:688836': 'unitree', 'SHE:300124': 'shenzhen-inovance-technology',
  'SWX:ABBN': 'abb', 'TPE:2049': 'hiwin-technologies', 'TYO:6324': 'harmonic-drive-systems', 'TYO:6481': 'thk', 'TYO:6861': 'keyence', 'TYO:6954': 'fanuc',
};
const pathOf = (k) => (SLUGS[k] ? `/companies/${SLUGS[k]}/` : null);

test('data: the audited totals, exactly', () => {
  assert.deepEqual(repositoryProblems(), []);
  assert.equal(x.as_of, '2026-12-02');
  assert.equal(x.verified_on, '2026-12-03');
  assert.equal(x.method.unit, 'bp');
  assert.equal(x.method.method_url, 'https://www.openfigi.com/api/documentation');
  assert.deepEqual(x.categories.map((c) => c.id), CATEGORY_IDS);
  assert.deepEqual(x.funds.KOID.stats, { rows: 60, equity_rows: 50, weight_bp: 9998, equity_bp: 9955, shared_bp: 3319, unshared_equity_bp: 6636, excluded_bp: 43, derivative_bp: 0, unresolved_equity_bp: 0, top_five_bp: 1360, classified_rows: 50 });
  assert.deepEqual(x.funds.BOTZ.stats, { rows: 87, equity_rows: 80, weight_bp: 9999, equity_bp: 9926, shared_bp: 3427, unshared_equity_bp: 6499, excluded_bp: 73, derivative_bp: 37, unresolved_equity_bp: 0, top_five_bp: 4130, classified_rows: 80 });
  assert.deepEqual(x.funds.KOID.category_bp, { humanoids: 1488, components: 5225, compute: 2023, adjacent_automation: 621, other: 598, unclassified: 0, cash_other: 43 });
  assert.deepEqual(x.funds.BOTZ.category_bp, { humanoids: 1286, components: 2584, compute: 758, adjacent_automation: 5219, other: 79, unclassified: 0, cash_other: 73 });
  assert.equal(pair.overlap_bp, 2140);
  assert.equal(pair.shared.length, 17);
  assert.deepEqual(pair.shared.map((r) => r.min_bp), [243, 240, 222, 213, 186, 158, 154, 146, 125, 104, 94, 92, 77, 40, 25, 12, 9]);
  assert.equal(pair.shared.reduce((a, r) => a + r.weights_bp.KOID, 0), 3319);
  assert.equal(pair.shared.reduce((a, r) => a + r.weights_bp.BOTZ, 0), 3427);
  assert.equal(Object.keys(x.profile_weights).length, 28);
  assert.equal(x.classification_sources.length, 113);
  // Full classification (3 Dec 2026): every equity row has one role; 113 labels support the 130 classified positions (17 shared).
  for (const f of FUNDS) assert.equal(x.funds[f].stats.classified_rows, x.funds[f].stats.equity_rows);
  assert.equal(x.funds.KOID.stats.equity_rows + x.funds.BOTZ.stats.equity_rows - pair.shared.length, 113);
  // The 52 sources of the first release keep their place and their bytes; the 61 new ones follow.
  assert.equal(createHash('sha256').update(JSON.stringify(x.classification_sources.slice(0, 52))).digest('hex'), 'e68ca4191304ed164a065f29be904b3e045a645a78d96b99765a55eabda3ac3e');
  assert.equal(new Set(x.classification_sources.map((s) => s.label)).size, 113);
  assert.equal(x.classification_sources.find((s) => s.label === '2252').url, 'https://www1.hkexnews.hk/listedco/listconews/sehk/2026/0326/2026032603342.pdf#page=1');
  assert.match(x.method.classification, /verified business activity weighted at the full position, never a revenue allocation or a certification of commercial scale/);
  assert.deepEqual(Object.fromEntries(['humanoids', 'components', 'compute', 'adjacent_automation', 'other'].map((c) => [c, x.classification_sources.filter((s) => s.category === c).length])), { humanoids: 18, components: 36, compute: 11, adjacent_automation: 43, other: 5 });
  assert.deepEqual(x.funds.KOID.top_five.map((r) => r.weight_bp), [341, 289, 246, 243, 241]);
  assert.deepEqual(x.funds.BOTZ.top_five.map((r) => r.weight_bp), [1009, 880, 861, 776, 604]);
  assert.equal(x.funds.KOID.holdings_sha256, 'cbd6a8baa12e15ae6f4f96bb923325851d0dc372835c746eb72c1bac0abea416');
  assert.equal(x.funds.BOTZ.holdings_sha256, 'd16621c4e5bd27fd205ecec01e79c14538d2aa2b5748ec4fdcae2f6e6268bd3e');
  for (const k of Object.keys(x.profile_weights)) assert.ok(deskKeys.has(k), k);
  // Held by one fund only: a dash on the profile, never a zero.
  assert.deepEqual(Object.entries(x.profile_weights).filter(([, w]) => w.BOTZ === null).map(([k]) => k), ['KRX:000150', 'SHA:601689', 'SHA:603662', 'SHA:688836']);
  assert.deepEqual(Object.entries(x.profile_weights).filter(([, w]) => w.KOID === null).map(([k]) => k), ['HKG:1810', 'HKG:2432', 'KRX:454910', 'NASDAQ:ISRG', 'NYSE:XPEV', 'SWX:ABBN', 'TYO:6954']);
});

test('data: excerpts only, every URL https, identifiers well formed', () => {
  const raw = read('data/investment/etf-overlap.json');
  for (const f of FUNDS) assert.equal(x.funds[f].top_five.length, 5);
  const urls = [...raw.matchAll(/"(https?:[^"]+)"/g)].map((m) => m[1]);
  assert.equal(urls.length, 2 * 2 + 1 + 113);
  for (const u of urls) assert.match(u, /^https:\/\//);
  for (const r of pair.shared) { assert.ok(isIsin(r.isin), r.isin); assert.ok(isSedol(r.sedol), r.sedol); assert.ok(isFigi(r.figi), r.figi); }
  assert.doesNotMatch(raw, /docs\.google|drive\.google/);
});

test('identifiers: ISIN and SEDOL check digits, FIGI form', () => {
  assert.ok(isIsin('US88160R1014'));
  assert.ok(!isIsin('US88160R1015'));
  assert.ok(isSedol('B616C79') && isSedol('2379504'));
  assert.ok(!isSedol('2379505') && !isSedol('A616C79'));
  assert.ok(isFigi('BBG001SQKGD7') && !isFigi('BBG001SQKGA7') && !isFigi('US88160R1014'));
});

test('formula: Σ min on synthetic holdings, no renormalisation', () => {
  const A = [{ id: 'BBG000000001', kind: 'equity', weight_bp: 500 }, { id: 'BBG000000002', kind: 'equity', weight_bp: 300 }, { id: 'BBG000000003', kind: 'equity', weight_bp: 100 }];
  const B = [{ id: 'BBG000000001', kind: 'equity', weight_bp: 200 }, { id: 'BBG000000002', kind: 'equity', weight_bp: 700 }];
  const o = weightedOverlap(A, B);
  assert.equal(o.overlap_bp, 200 + 300);
  assert.deepEqual(o.shared.map((s) => s.id), ['BBG000000001', 'BBG000000002']);
  assert.equal(o.a_shared_bp, 800);
  assert.equal(o.b_shared_bp, 900);
  // A fund at 9 bp of total equity is not rescaled to 100%: the overlap stays in percent of net assets as reported.
  assert.equal(weightedOverlap([{ id: 'BBG000000001', kind: 'equity', weight_bp: 9 }], [{ id: 'BBG000000001', kind: 'equity', weight_bp: 4000 }]).overlap_bp, 9);
});

test('formula: cash, FX and futures are never matched, even with the same identifier', () => {
  const A = [{ id: 'USD', kind: 'cash', weight_bp: 50 }, { id: 'ESZ6', kind: 'future', weight_bp: 30 }, { id: 'FX-JPY', kind: 'fx', weight_bp: 5 }, { id: 'BBG000000001', kind: 'equity', weight_bp: 100 }];
  const B = [{ id: 'USD', kind: 'cash', weight_bp: 80 }, { id: 'ESZ6', kind: 'future', weight_bp: 37 }, { id: 'FX-JPY', kind: 'fx', weight_bp: 9 }, { id: 'BBG000000001', kind: 'equity', weight_bp: 60 }];
  const o = weightedOverlap(A, B);
  assert.equal(o.overlap_bp, 60);
  assert.deepEqual(o.shared.map((s) => s.id), ['BBG000000001']);
});

test('formula: the same issuer in another share class or listing does not match', () => {
  // Same company: a Hong Kong H share against its Shanghai A share, and a US ADR against its local ordinary share.
  const A = [{ id: 'BBG00000000H', kind: 'equity', weight_bp: 150, name: 'EXAMPLE CO-H', ticker: '1234' }, { id: 'BBG0000000AD', kind: 'equity', weight_bp: 90, name: 'EXAMPLE ADR', ticker: 'EXM' }];
  const B = [{ id: 'BBG00000000A', kind: 'equity', weight_bp: 120, name: 'EXAMPLE CO-A', ticker: '1234' }, { id: 'BBG0000000LO', kind: 'equity', weight_bp: 70, name: 'EXAMPLE ADR', ticker: 'EXM' }];
  assert.equal(weightedOverlap(A, B).overlap_bp, 0, 'a shared name or ticker never matches');
  assert.deepEqual(weightedOverlap(A, B).shared, []);
});

test('formula: a missing weight in one fund contributes nothing; non-integer weights and duplicates are refused', () => {
  const A = [{ id: 'BBG000000001', kind: 'equity', weight_bp: 400 }, { id: 'BBG000000002', kind: 'equity', weight_bp: 250 }];
  const B = [{ id: 'BBG000000001', kind: 'equity', weight_bp: 100 }];
  assert.equal(weightedOverlap(A, B).overlap_bp, 100);
  assert.equal(weightedOverlap(A, []).overlap_bp, 0);
  assert.equal(weightedOverlap([{ id: null, kind: 'equity', weight_bp: 300 }], [{ id: null, kind: 'equity', weight_bp: 300 }]).overlap_bp, 0, 'unresolved equity is never matched');
  assert.throws(() => weightedOverlap([{ id: 'BBG000000001', kind: 'equity', weight_bp: 2.43 }], B), /integer/);
  assert.throws(() => weightedOverlap([{ id: 'BBG000000001', kind: 'equity', weight_bp: 1 }, { id: 'BBG000000001', kind: 'equity', weight_bp: 2 }], B), /twice/);
  // The real shared rows, recomputed from their FIGIs alone: 2140 bp.
  const side = (f) => pair.shared.map((r) => ({ id: r.figi, kind: 'equity', weight_bp: r.weights_bp[f] }));
  assert.deepEqual([weightedOverlap(side('KOID'), side('BOTZ')).overlap_bp, weightedOverlap(side('KOID'), side('BOTZ')).a_shared_bp, weightedOverlap(side('KOID'), side('BOTZ')).b_shared_bp], [2140, 3319, 3427]);
});

test('formatting: integers to percentages, no floating drift', () => {
  assert.equal(formatBp(243), '2.43%');
  assert.equal(formatBp(2140), '21.40%');
  assert.equal(formatBp(9), '0.09%');
  assert.equal(formatBp(0), '0.00%');
  assert.equal(formatBp(9999), '99.99%');
  assert.equal(formatBp(29), '0.29%');
  assert.throws(() => formatBp(2.5));
});

test('validator: rejects unknown fields, non-integer weights and every broken total', () => {
  const bad = (f) => { const y = structuredClone(x); f(y); return etfProblems(y, { deskKeys }); };
  const has = (ps, re) => assert.ok(ps.some((p) => re.test(p)), `${re} in ${ps.join(' | ')}`);
  assert.deepEqual(etfProblems(x, { deskKeys }), []);
  has(bad((y) => { y.extra = 1; }), /unknown field extra/);
  has(bad((y) => { y.funds.KOID.stats.score = 1; }), /unknown field score/);
  has(bad((y) => { y.pairs[0].shared[0].note = 'x'; }), /unknown field note/);
  has(bad((y) => { y.pairs[0].shared[0].weights_bp.KOID = 243.5; }), /positive integer/);
  has(bad((y) => { y.funds.BOTZ.category_bp.other = '0'; }), /non-negative integer/);
  has(bad((y) => { y.pairs[0].overlap_bp = 2141; }), /overlap_bp 2141 differs/);
  has(bad((y) => { y.pairs[0].shared[0].min_bp = 266; }), /min_bp 266 must be the smaller/);
  has(bad((y) => { y.funds.KOID.stats.shared_bp = 3320; }), /shared_bp 3320 differs/);
  has(bad((y) => { y.funds.KOID.stats.unshared_equity_bp = 6635; }), /unshared_equity_bp must be/);
  has(bad((y) => { y.funds.BOTZ.stats.excluded_bp = 36; }), /excluded_bp must be/);
  has(bad((y) => { y.funds.BOTZ.category_bp.unclassified -= 1; }), /category weights sum to/);
  has(bad((y) => { y.funds.KOID.category_bp.cash_other += 1; y.funds.KOID.category_bp.unclassified -= 1; }), /cash_other must equal excluded_bp/);
  has(bad((y) => { y.funds.BOTZ.stats.top_five_bp = 4129; }), /top_five_bp 4129 differs/);
  has(bad((y) => { y.pairs[0].shared[1].figi = y.pairs[0].shared[0].figi; }), /figi .* is not unique/);
  has(bad((y) => { y.pairs[0].shared[1].isin = y.pairs[0].shared[0].isin; }), /isin .* is not unique/);
  has(bad((y) => { y.pairs[0].shared[1].sedol = y.pairs[0].shared[0].sedol; }), /sedol .* is not unique/);
  has(bad((y) => { y.pairs[0].shared[0].isin = 'US88160R1015'; }), /invalid ISIN/);
  has(bad((y) => { y.pairs[0].shared[0].profile_key = 'NASDAQ:NOPE'; }), /not a security of data\/investment\/desk\.json/);
  has(bad((y) => { y.profile_weights['NYSE:NOPE'] = { KOID: 1, BOTZ: null }; }), /not a security/);
  has(bad((y) => { y.funds.KOID.top_five[0].profile_key = 'SHA:000000'; }), /not a security/);
  has(bad((y) => { y.profile_weights['NASDAQ:TSLA'].BOTZ = 265; }), /weights differ from profile_weights NASDAQ:TSLA/);
  has(bad((y) => { y.profile_weights['SHA:688836'].BOTZ = 5; }), /held by both funds if and only if/);
  has(bad((y) => { y.funds.KOID.holdings_url = 'http://kraneshares.com/csv/12_02_2026_koid_holdings.csv'; }), /must be https/);
  has(bad((y) => { y.classification_sources[0].url = 'http://www.unitree.com/g1/'; }), /must be https/);
  has(bad((y) => { y.method.method_url = 'https://example.org/'; }), /OpenFIGI/);
  has(bad((y) => { y.pairs[0].shared[0].category = 'compute'; }), /differs from its classification source/);
  has(bad((y) => { y.funds.KOID.stats.unresolved_equity_bp = 1; }), /unresolved_equity_bp must be 0/);
  has(bad((y) => { y.funds.KOID.top_five.push({ ...y.funds.KOID.top_five[4] }); }), /five positions/);
  has(bad((y) => { y.as_of = '2026-12-03'; }), /as_of/);
  has(bad((y) => { [y.pairs[0].shared[0], y.pairs[0].shared[1]] = [y.pairs[0].shared[1], y.pairs[0].shared[0]]; }), /descending order of the minimum/);
  // An ISIN that is valid but belongs to another share class than the recorded one is refused.
  assert.ok(etfProblems(x, { deskKeys, isinOf: (k) => (k === 'NASDAQ:TSLA' ? 'US0000000002' : null) }).some((p) => /not the ISIN recorded for NASDAQ:TSLA/.test(p)));
});

// ---------- the published site: the four-fund snapshot of 1 Dec 2026 and the dated two-fund archive ----------
const FX = 'tools/fixtures/etf-overlap';
const y4 = JSON.parse(read(`${FX}/site/2026-12-01.json`));
const sha = (s) => createHash('sha256').update(s).digest('hex');
const ARCHIVE = 'investment/etf-overlap/2026-12-02/index.html';
const x4 = readActiveEtf2()?.x;

test('archive page: the two-fund section as published, its nav link on /investment/ and the totals as the data give them', () => {
  const inv = read('investment/index.html');
  assert.ok(inv.includes('<a href="#theses">Investment theses (') && inv.includes('</a><a href="#etf-comparator">ETF holdings &amp; overlap</a><a href="#funding-history">'));
  assert.ok(inv.indexOf('<section id="theses">') < inv.indexOf('<section id="etf-comparator"') && inv.indexOf('<section id="etf-comparator"') < inv.indexOf('<section id="funding-history"'));
  const html = read(ARCHIVE);
  const sec = between(html, '<section id="etf-comparator"');
  assert.ok(sec);
  assert.equal(sec, renderEtfOverlap(x, { pathOf, archive: true }));
  assert.match(html, /<title>ETF Holdings &amp; Overlap: KOID and BOTZ at the 2 December 2026 close \(archive\) · whyhumanoid<\/title>/);
  assert.match(sec, /<h2 id="etf-comparator-h">ETF Holdings &amp; Overlap/);
  assert.match(sec, /Portfolios at the 2 December 2026 close\./);
  assert.match(sec, /UCITS fund with the same BOTZ symbol is excluded/);
  assert.match(sec, /not live, and not a recommendation/);
  assert.match(sec, /Weighted overlap: <b data-overlap-bp="2140">21\.40%<\/b> of net assets/);
  assert.match(sec, /<td class="num" data-total="KOID">33\.19%<\/td><td class="num" data-total="BOTZ">34\.27%<\/td><td class="num etf-min" data-total="min">21\.40%<\/td>/);
  assert.equal((sec.match(/<tr data-figi="/g) ?? []).length, 17);
  for (const r of pair.shared) {
    const row = sec.slice(sec.indexOf(`<tr data-figi="${r.figi}">`), sec.indexOf('</tr>', sec.indexOf(`<tr data-figi="${r.figi}">`)));
    assert.ok(row.includes(`<td class="num etf-min">${formatBp(r.min_bp)}</td>`), r.name);
    assert.ok(row.includes(`<td class="num">${formatBp(r.weights_bp.KOID)}</td><td class="num">${formatBp(r.weights_bp.BOTZ)}</td>`), r.name);
    for (const id of [r.isin, r.sedol, r.figi]) assert.ok(row.includes(id), `${r.name}: ${id}`);
    assert.ok(row.includes(`href="/companies/${SLUGS[r.profile_key]}/"`), `${r.name}: profile link`);
  }
  for (const [f, s] of Object.entries({ KOID: ['60 rows · 50 equity', '99.98%', '99.55%', '13.60%', '50 of 50'], BOTZ: ['87 rows · 80 equity', '99.99%', '99.26%', '41.30%', '80 of 80'] })) {
    const card = sec.slice(sec.indexOf(`id="etf-fund-${f.toLowerCase()}"`), sec.indexOf('</article>', sec.indexOf(`id="etf-fund-${f.toLowerCase()}"`)));
    for (const v of s) assert.ok(card.includes(v), `${f}: ${v}`);
    assert.equal((card.match(/<tr class="etf-cat-/g) ?? []).length, 7);
    for (const c of x.categories) assert.ok(card.includes(`<tr class="etf-cat-${c.id}"><th scope="row">${c.label.replace('&', '&amp;')}</th><td class="num">${formatBp(x.funds[f].category_bp[c.id])}</td>`), `${f}: ${c.id}`);
    assert.ok(card.includes(`href="${x.funds[f].holdings_url}"`) && card.includes(`href="${x.funds[f].issuer_url}"`));
  }
  assert.match(sec, /0\.37% of futures/);
  assert.match(sec, /Unresolved equity: 0 bp in both funds/);
  assert.match(sec, /<caption id="etf-shared-cap">The 17 securities held by both KOID and BOTZ/);
  // Column headers: three in each category table, three in the coverage table, eight in the shared holdings table.
  assert.equal((sec.match(/<th scope="col"/g) ?? []).length, 3 + 3 + 3 + 8);
  const det = sec.slice(sec.indexOf('<details class="etf-sources"'), sec.indexOf('</details>'));
  assert.equal((det.match(/<li><span class="etf-tk">/g) ?? []).length, 113);
  assert.match(det, /not an identifier/);
  for (const u of [...sec.matchAll(/href="([^"]+)"/g)].map((m) => m[1])) assert.ok(/^https:\/\//.test(u) || /^\/companies\/[a-z0-9-]+\/$/.test(u) || u === '/investment/#etf-comparator', u);
  assert.doesNotMatch(sec, /<script|recommend(?!ation)|return(s)? (of|on)|buy|sell|live feed|real-time/i);
});

test('profiles: the 28 exact securities carry #etf-holdings with the four weights or a dated dash, and no other page does', () => {
  assert.deepEqual(Object.keys(x4.profile_weights).sort(), Object.keys(SLUGS).sort());
  for (const [key, slug] of Object.entries(SLUGS)) {
    const html = read(`companies/${slug}/index.html`);
    const sec = between(html, '<section id="etf-holdings"');
    assert.ok(sec, `${slug}: section`);
    assert.match(sec, /<h2 id="etf-holdings-h">ETF holdings \(23 Dec 2026\)<\/h2>/);
    assert.ok(sec.includes(`, ${key}; ISIN ${x4.profile_weights[key].isin})`) || sec.includes(`(${key}; ISIN ${x4.profile_weights[key].isin})`), `${slug}: names its exact security`);
    assert.ok(html.includes('<a href="#etf-holdings">ETF holdings</a>'), `${slug}: jump link`);
    assert.ok(sec.includes('href="/investment/#etf-comparator"'));
    assert.match(sec, /separate, older list/);
    for (const f of FUNDS4) {
      assert.ok(sec.includes(`href="${x4.funds[f].holdings_url.replace(/&/g, '&amp;')}"`), `${slug}: ${f} portfolio link`);
      const w = x4.profile_weights[key][f];
      const row = sec.slice(sec.indexOf(`<span class="etf-tk">${f}</span>`), sec.indexOf('</tr>', sec.indexOf(`<span class="etf-tk">${f}</span>`)));
      if (w === null) assert.ok(row.includes('—') && row.includes(NO_POSITION(x4).replace("'", '&#39;')) && !/\d+\.\d\d+%/.test(row), `${slug}: ${f} dash`);
      else assert.ok(row.includes(`<td class="num">${formatExactU(w)}</td>`), `${slug}: ${f} ${formatExactU(w)}`);
    }
    assert.equal(sec, renderEtfHoldings4(x4, key, { name: sec.match(/exact security \(([^,]+), /)[1].replace(/&amp;/g, '&'), cuts: readHistory().length }));
  }
  const pages = readdirSync(new URL('companies/', root)).filter((s) => existsSync(new URL(`companies/${s}/index.html`, root)) && read(`companies/${s}/index.html`).includes('id="etf-holdings"'));
  assert.deepEqual(pages.sort(), Object.values(SLUGS).sort());
  assert.equal(renderEtfHoldings4(x4, 'ETR:SHA0'), '', 'a security outside profile_weights gets no section');
  assert.equal(renderEtfHoldings(x, 'ETR:SHA0'), '');
  assert.match(NO_POSITION(x4), /^no position in this exact security in that fund's 23 December 2026 portfolio$/);
  assert.match(NO_POSITION(x), /^no position in this exact security in that fund's 2 December 2026 portfolio$/);
});

test('category bars: one fixed scale, 0–100% of net assets, width = bp / 10000 in both archived cards', () => {
  const sec = between(read(ARCHIVE), '<section id="etf-comparator"');
  for (const f of FUNDS) {
    const card = sec.slice(sec.indexOf(`id="etf-fund-${f.toLowerCase()}"`), sec.indexOf('</article>', sec.indexOf(`id="etf-fund-${f.toLowerCase()}"`)));
    const bars = [...card.matchAll(/<span class="etf-bar-fill" style="width:(\d+)\.(\d\d)%" data-bp="(\d+)"><\/span>/g)];
    assert.equal(bars.length, 7, `${f}: seven bars`);
    assert.deepEqual(bars.map((m) => Number(m[3])), CATEGORY_IDS.map((k) => x.funds[f].category_bp[k]), `${f}: bars in category order with their audited bp`);
    // width% × 100 = bp exactly, i.e. width = bp / 10000 of the full bar, from integers.
    for (const m of bars) assert.equal(Number(m[1]) * 100 + Number(m[2]), Number(m[3]), `${f}: ${m[0]}`);
    assert.match(card, /<p class="etf-scale">Bar scale: 0–100% of the fund's net assets, the same in both cards\.<\/p>/);
    assert.match(card, /<span class="etf-sr">Bar, 0–100% of net assets<\/span>/);
  }
  assert.ok(sec.includes('style="width:52.25%" data-bp="5225"') && sec.includes('style="width:52.19%" data-bp="5219"'), 'KOID Components and BOTZ Adjacent automation drawn at their own weights on the shared scale');
  assert.doesNotMatch(sec, /style="width:100(\.00)?%"/);
  // One bp value draws the same width in both cards: give BOTZ KOID's Components weight and compare the two bars.
  const y = structuredClone(x);
  y.funds.BOTZ.category_bp.components = x.funds.KOID.category_bp.components;
  const html = renderEtfOverlap(y, { pathOf });
  const width = (f) => html.slice(html.indexOf(`id="etf-fund-${f}"`)).match(/<tr class="etf-cat-components">.*?style="width:([^"]+)"/)[1];
  assert.equal(width('koid'), width('botz'));
  assert.equal(width('koid'), '52.25%');
  assert.equal(barWidth(0), '0.00%');
  assert.equal(barWidth(10000), '100.00%');
  // The four-fund cards draw u on the same 0–100% scale: width = u / 100000 %, from the published category totals.
  const four = comparator4(read('investment/index.html'));
  for (const f of FUNDS4) {
    const card = four.slice(four.indexOf(`id="etf-fund-${f.toLowerCase()}"`), four.indexOf('</article>', four.indexOf(`id="etf-fund-${f.toLowerCase()}"`)));
    const bars = [...card.matchAll(/<span class="etf-bar-fill(?: etf-neg)?" style="width:([^"]+)" data-u="(-?\d+)"><\/span>/g)];
    assert.deepEqual(bars.map((m) => Number(m[2])), CATEGORY_IDS.map((k) => x4.funds[f].category_u[k]), `${f}: seven bars in category order`);
    for (const m of bars) assert.equal(m[1], formatExactU(Math.max(0, Number(m[2]))), `${f}: ${m[0]}`);
  }
});

test('scrollable tables: focusable regions named by their captions', () => {
  const sec = between(read(ARCHIVE), '<section id="etf-comparator"');
  for (const id of ['etf-cov-cap', 'etf-shared-cap']) {
    assert.ok(sec.includes(`tabindex="0" role="region" aria-labelledby="${id}"`), id);
    assert.ok(sec.includes(`<caption id="${id}">`), `${id}: caption`);
  }
  assert.equal((sec.match(/class="scroll[^"]*"/g) ?? []).length, (sec.match(/class="scroll[^"]*" tabindex="0" role="region" aria-labelledby="/g) ?? []).length);
  const four = comparator4(read('investment/index.html'));
  // Shown at once: the change by role since the previous cut, the weight by role of the four funds and the fund directory; each pair's tables wait in its template.
  assert.equal((outsideTemplates(four).match(/class="scroll[^"]*"/g) ?? []).length, 3);
  assert.match(outsideTemplates(four), /aria-labelledby="etf-change-cats-cap"><table/);
  assert.match(outsideTemplates(four), /aria-labelledby="etf-catcmp-cap"><table/);
  assert.match(outsideTemplates(four), /aria-labelledby="etf-directory-cap"><table/);
  assert.equal((four.match(/class="scroll[^"]*"/g) ?? []).length, (four.match(/class="scroll[^"]*" tabindex="0" role="region" aria-labelledby="[^"]+"><table[^>]*><caption id="/g) ?? []).length, 'every table region, in a template or not, is named by its caption');
  const prof = between(read('companies/tesla/index.html'), '<section id="etf-holdings"');
  assert.ok(prof.includes('<div class="scroll" tabindex="0" role="region" aria-labelledby="etf-hold-cap"><table class="dir etf-hold"><caption id="etf-hold-cap">'));
  assert.match(read('assets/etf-overlap.css'), /\.etf \.scroll\[role=region\]:focus-visible\{outline:2px solid var\(--amber\)/);
});

test('coverage of the archive: every equity row classified, Unclassified 0 bp in both funds and still a valid category', () => {
  for (const f of FUNDS) {
    const s = x.funds[f].stats;
    assert.equal(x.funds[f].category_bp.unclassified, 0);
    assert.equal(s.classified_rows, s.equity_rows);
    assert.equal(CATEGORY_IDS.slice(0, 5).reduce((a, k) => a + x.funds[f].category_bp[k], 0), s.equity_bp, `${f}: the five roles cover all equity`);
    assert.equal(CATEGORY_IDS.reduce((a, k) => a + x.funds[f].category_bp[k], 0), s.weight_bp, `${f}: all groups sum to the reported total`);
  }
  const bad = (f) => { const y = structuredClone(x); f(y); return etfProblems(y, { deskKeys }); };
  // One way only: complete coverage requires 0 bp Unclassified.
  assert.ok(bad((y) => { y.funds.BOTZ.category_bp.adjacent_automation -= 4; y.funds.BOTZ.category_bp.unclassified += 4; }).some((p) => /Unclassified must be 0 bp when all 80 equity rows are classified/.test(p)));
  // A partial release may still show 0 bp: one unreviewed position the issuer rounds to 0.00% (classified_rows 49, 0 bp).
  assert.deepEqual(bad((y) => { y.funds.KOID.stats.classified_rows = 49; }), []);
  assert.ok(bad((y) => { y.funds.KOID.category_bp.components -= 1; y.funds.KOID.category_bp.cash_other += 1; y.funds.KOID.stats.excluded_bp += 1; }).length > 0, 'equity weight cannot move into Cash & other lines');
  // A later release with positions not yet reviewed stays valid: one 4 bp position back to Unclassified.
  assert.deepEqual(bad((y) => { y.funds.BOTZ.category_bp.adjacent_automation -= 4; y.funds.BOTZ.category_bp.unclassified += 4; y.funds.BOTZ.stats.classified_rows = 79; }), []);
  const sec = between(read(ARCHIVE), '<section id="etf-comparator"');
  for (const [f, n] of [['koid', 50], ['botz', 80]]) {
    const card = sec.slice(sec.indexOf(`id="etf-fund-${f}"`), sec.indexOf('</article>', sec.indexOf(`id="etf-fund-${f}"`)));
    assert.ok(card.includes(`<dd>${n} of ${n} equity rows</dd>`), `${f}: complete coverage shown`);
    assert.ok(card.includes('<tr class="etf-cat-unclassified"><th scope="row">Unclassified</th><td class="num">0.00%</td>'), `${f}: Unclassified 0.00%`);
  }
  // Every source is in the static disclosure, under its category, with its https link: no JavaScript needed.
  const det = sec.slice(sec.indexOf('<details class="etf-sources"'), sec.indexOf('</details>'));
  for (const s of x.classification_sources) assert.ok(det.includes(`<li><span class="etf-tk">${s.label.replace(/&/g, '&amp;')}</span> <a href="${s.url.replace(/&/g, '&amp;')}" rel="noopener noreferrer">`), `${s.label}: listed and linked`);
  assert.match(det, /<summary>Classification sources <span class="dim">\(113 labels\)<\/span><\/summary>/);
});

test('the published four-fund snapshot: the 23 Dec 2026 weekly cut listed, current, rendered on /investment/, with the 1, 2, 9 and 16 Dec 2026 cuts and the 2 Dec 2026 two-fund file unchanged', () => {
  assert.equal(sha(read('data/investment/etf-overlap.json')), '2a32b6a6a3d8352c09996d80fe0a7a6e42c3af273a348d32a02242b623de94ab');
  const active = readActiveEtf2();
  assert.equal(active.file, 'data/investment/etf-overlap/2026-12-23.json');
  assert.equal(JSON.parse(read('data/investment/etf-overlap/index.json')).snapshots.at(-1).sha256, sha(read('data/investment/etf-overlap/2026-12-23.json')));
  assert.equal(JSON.parse(read('data/investment/etf-overlap/index.json')).snapshots[3].sha256, sha(read('data/investment/etf-overlap/2026-12-16.json')), 'the 16 Dec 2026 cut stays listed, unchanged');
  assert.equal(JSON.parse(read('data/investment/etf-overlap/index.json')).snapshots[2].sha256, sha(read('data/investment/etf-overlap/2026-12-09.json')), 'the 9 Dec 2026 cut stays listed, unchanged');
  assert.equal(JSON.parse(read('data/investment/etf-overlap/index.json')).snapshots[1].sha256, sha(read('data/investment/etf-overlap/2026-12-02.json')), 'the 2 Dec 2026 cut stays listed, unchanged');
  assert.equal(JSON.parse(read('data/investment/etf-overlap/index.json')).snapshots[0].sha256, sha(read('data/investment/etf-overlap/2026-12-01.json')), 'the 1 Dec 2026 cut stays listed, unchanged');
  assert.deepEqual(etf2DirectoryProblems(), []);
  assert.equal(readActiveEtf2(`${FX}/empty`), null, 'an index with no snapshot');
  assert.equal(readActiveEtf2(`${FX}/blank`), null, 'a blank index');
  assert.deepEqual(etf2DirectoryProblems(`${FX}/empty`), []);
  const html = read('investment/index.html');
  // The section as rendered around its selector, which is checked on its own below.
  const SEL = '\u0000selector\u0000';
  for (const part of renderEtfOverlap4(x4, { pathOf, archive: { path: '/investment/etf-overlap/2026-12-02/', x }, history: { cuts: readHistory(), previous: readHistory().at(-2).x, archive: null, groups: readGroups() }, selector: SEL }).split(SEL)) assert.ok(html.includes(part));
  assert.ok(html.includes('/assets/etf-overlap-funds.css?v='));
  // No pair figure until two funds are chosen: every overlap waits in an inert template of the selector.
  assert.doesNotMatch(outsideTemplates(comparator4(html)), /data-overlap-bp|data-overlap-u|21\.40%|21\.52%|etf-matrix/);
  const pairs = etfPairSources({ archive: { path: ARCHIVE, x }, cuts: readHistory(), groups: readGroups() });
  assert.equal((comparator4(html).match(/<template data-pair="/g) ?? []).length, pairs.size, 'one template per pair with a verified shared date');
  assert.match(comparator4(html), /<template data-none>/, 'a pair without a verified shared date says so');
  for (const f of REGISTRY_ORDER) assert.ok(comparator4(html).includes(`<option value="${f.toLowerCase()}">${f}, ${FUND_REGISTRY[f].name.replace(/&/g, '&amp;')}</option>`), `${f} offered`);
  // Each pair from its newest verified date; at one date a weekly cut, then a group, then the two-fund archive.
  for (const [key, overlap, date] of [['koid-botz', '21.06%', '23 December 2026'], ['koid-rbot', '7.30%', '23 December 2026'], ['humn-wdrn', '35.67%', '30 September 2026'], ['humn-ibot', '14.70%', '30 September 2026'], ['wdrn-ibot', '19.85%', '30 September 2026'], ['rbot-ibot', '31.89%', '30 September 2026'], ['bott-arkq', '11.49%', '3 December 2026']]) {
    const t = templateOf(comparator4(html), key);
    assert.match(t, new RegExp(`<span data-announce>Weighted overlap: <b data-overlap-u="\\d+">${overlap.replace('.', '\\.')}</b>`), `${key} ${overlap}`);
    assert.ok(t.includes(`holdings of ${date}</h4>`), `${key} on ${date}`);
  }
  assert.equal(templateOf(comparator4(html), 'humn-robo'), '', 'HUMN and ROBO: no official shared date');
  assert.ok(existsSync(new URL(ARCHIVE, root)));
  assert.match(read('sitemap.xml'), /<loc>https:\/\/whyhumanoid\.com\/investment\/etf-overlap\/2026-12-02\/<\/loc>/);
  assert.deepEqual(JSON.parse(read('tools/permalinks.json')).investment, ['/investment/etf-overlap/2026-12-02/', '/investment/etf-overlap/', '/investment/etf-overlap/four-funds/2026-12-01/', '/investment/etf-overlap/groups/2026-12-02/koid-botz-robo-robt/', '/investment/etf-overlap/groups/2026-12-03/bott-arkq/', '/investment/etf-overlap/groups/2026-09-30/koid-botz-rbot-bott-robt-humn-wdrn-ibot/', '/investment/etf-overlap/four-funds/2026-12-02/', '/investment/etf-overlap/four-funds/2026-12-09/', '/investment/etf-overlap/four-funds/2026-12-16/', '/investment/etf-overlap/four-funds/2026-12-23/']);
  assert.match(read('_config.yml'), /^\s+- tools$/m, 'fixtures under tools/ are never served');
  // The six pairs as the reviewer's cross-checks give them, reproduced exactly (Σ min, no renormalisation): first the frozen 1 Dec 2026 cut, then the 2 Dec 2026 cut, then the 9 Dec 2026 cut, then the 16 Dec 2026 cut, then the active 23 Dec 2026 cut.
  const first = readHistory()[0].x;
  assert.equal(first.as_of, '2026-12-01');
  assert.deepEqual(first.pairs.map((q) => [q.funds.join('–'), q.shared_count, formatU(q.overlap_u, 5)]), [
    ['KOID–BOTZ', 17, '21.52000%'], ['KOID–ROBO', 16, '19.80000%'], ['KOID–RBOT', 11, '7.53859%'], ['BOTZ–ROBO', 28, '28.80000%'], ['BOTZ–RBOT', 25, '17.57023%'], ['ROBO–RBOT', 39, '26.04863%'],
  ]);
  assert.deepEqual(FUNDS4.map((f) => [first.funds[f].stats.rows, first.funds[f].stats.equity_rows]), [[60, 50], [85, 80], [80, 79], [201, 158]]);
  assert.deepEqual([first.funds.ROBO.category_u.humanoids, first.funds.ROBO.category_u.adjacent_automation], [1083000, 5166000]);
  const second = readHistory()[1].x;
  assert.equal(second.as_of, '2026-12-02');
  assert.deepEqual(second.pairs.map((q) => [q.funds.join('–'), q.shared_count, formatU(q.overlap_u, 5)]), [
    ['KOID–BOTZ', 17, '21.40000%'], ['KOID–ROBO', 16, '19.81000%'], ['KOID–RBOT', 11, '7.56412%'], ['BOTZ–ROBO', 28, '28.87000%'], ['BOTZ–RBOT', 25, '17.70418%'], ['ROBO–RBOT', 39, '26.13415%'],
  ]);
  assert.deepEqual(FUNDS4.map((f) => [second.funds[f].stats.rows, second.funds[f].stats.equity_rows]), [[60, 50], [87, 80], [80, 79], [202, 158]]);
  assert.deepEqual([second.funds.ROBO.category_u.humanoids, second.funds.ROBO.category_u.adjacent_automation], [1077000, 5172000]);
  const third = readHistory()[2].x;
  assert.equal(third.as_of, '2026-12-09');
  assert.deepEqual(third.pairs.map((q) => [q.funds.join('–'), q.shared_count, formatU(q.overlap_u, 5)]), [
    ['KOID–BOTZ', 17, '20.81000%'], ['KOID–ROBO', 16, '19.50000%'], ['KOID–RBOT', 11, '7.42380%'], ['BOTZ–ROBO', 28, '28.61000%'], ['BOTZ–RBOT', 25, '17.59239%'], ['ROBO–RBOT', 39, '26.30178%'],
  ]);
  assert.deepEqual(FUNDS4.map((f) => [third.funds[f].stats.rows, third.funds[f].stats.equity_rows]), [[60, 50], [85, 80], [80, 79], [189, 158]]);
  assert.deepEqual([third.funds.ROBO.category_u.humanoids, third.funds.ROBO.category_u.adjacent_automation], [1058000, 5174000]);
  const fourth = readHistory()[3].x;
  assert.equal(fourth.as_of, '2026-12-16');
  assert.deepEqual(fourth.pairs.map((q) => [q.funds.join('–'), q.shared_count, formatU(q.overlap_u, 5)]), [
    ['KOID–BOTZ', 17, '21.04000%'], ['KOID–ROBO', 16, '19.75000%'], ['KOID–RBOT', 11, '7.22478%'], ['BOTZ–ROBO', 28, '28.66000%'], ['BOTZ–RBOT', 25, '17.62036%'], ['ROBO–RBOT', 39, '26.05303%'],
  ]);
  assert.deepEqual(FUNDS4.map((f) => [fourth.funds[f].stats.rows, fourth.funds[f].stats.equity_rows]), [[59, 50], [85, 80], [80, 79], [216, 158]]);
  assert.deepEqual([fourth.funds.ROBO.category_u.humanoids, fourth.funds.RBOT.category_u.other], [1100000, 2559979]);
  assert.equal(x4.as_of, '2026-12-23');
  assert.deepEqual(x4.pairs.map((q) => [q.funds.join('–'), q.shared_count, formatU(q.overlap_u, 5)]), [
    ['KOID–BOTZ', 17, '21.06000%'], ['KOID–ROBO', 16, '22.15000%'], ['KOID–RBOT', 11, '7.30490%'], ['BOTZ–ROBO', 28, '29.06000%'], ['BOTZ–RBOT', 25, '18.18973%'], ['ROBO–RBOT', 39, '25.11336%'],
  ]);
  assert.deepEqual(FUNDS4.map((f) => [x4.funds[f].stats.rows, x4.funds[f].stats.equity_rows]), [[60, 50], [85, 80], [78, 77], [189, 158]]);
  assert.deepEqual(Object.fromEntries(FUNDS4.map((f) => [f, x4.funds[f].category_u])), {
    KOID: { humanoids: 1344000, components: 5414000, compute: 2041000, adjacent_automation: 584000, other: 578000, unclassified: 0, cash_other: 37000 },
    BOTZ: { humanoids: 1267000, components: 2636000, compute: 738000, adjacent_automation: 5228000, other: 82000, unclassified: 0, cash_other: 49000 },
    ROBO: { humanoids: 1216000, components: 2480000, compute: 1181000, adjacent_automation: 4898000, other: 221000, unclassified: 0, cash_other: 4000 },
    RBOT: { humanoids: 240925, components: 864873, compute: 1927351, adjacent_automation: 4403530, other: 2545276, unclassified: 0, cash_other: 18045 },
  });
  assert.deepEqual(Object.fromEntries(FUNDS4.map((f) => [f, fourth.funds[f].category_u])), {
    KOID: { humanoids: 1440000, components: 5415000, compute: 1979000, adjacent_automation: 578000, other: 547000, unclassified: 0, cash_other: 44000 },
    BOTZ: { humanoids: 1303000, components: 2643000, compute: 696000, adjacent_automation: 5230000, other: 80000, unclassified: 0, cash_other: 49000 },
    ROBO: { humanoids: 1100000, components: 2265000, compute: 1186000, adjacent_automation: 5080000, other: 342000, unclassified: 0, cash_other: 23000 },
    RBOT: { humanoids: 242377, components: 857566, compute: 1892130, adjacent_automation: 4411253, other: 2559979, unclassified: 0, cash_other: 36700 },
  });
});

test('the published four-fund snapshot: one primary citation per equity security, with its category and the funds that hold it', () => {
  const srcs = x4.classification_sources;
  // 365 equity rows of 268 securities, every one classified: one source each, keyed by ISIN or by share-class FIGI.
  assert.equal(srcs.length, 268);
  assert.equal(new Set(srcs.map((c) => c.isin ?? `FIGI ${c.figi}`)).size, 268);
  for (const c of srcs) {
    assert.deepEqual(Object.keys(c), ['isin', 'figi', 'label', 'category', 'url', 'locator', 'funds'], 'membership entries carry no weight');
    assert.ok(['humanoids', 'components', 'compute', 'adjacent_automation', 'other'].includes(c.category));
    assert.ok(c.url.startsWith('https://') && (c.locator === null || c.locator.length > 0));
    assert.ok(c.funds.length > 0 && c.funds.every((f, i) => FUNDS4.includes(f) && (i === 0 || FUNDS4.indexOf(f) > FUNDS4.indexOf(c.funds[i - 1]))), `${c.label}: funds in the fixed order`);
  }
  // Membership summed over securities equals each fund's equity rows: KOID 50, BOTZ 80, ROBO 77, RBOT 158.
  assert.deepEqual(FUNDS4.map((f) => srcs.filter((c) => c.funds.includes(f)).length), [50, 80, 77, 158]);
  assert.deepEqual(FUNDS4.map((f) => x4.funds[f].stats.equity_rows), [50, 80, 77, 158]);
  assert.deepEqual(FUNDS4.map((f) => x4.funds[f].stats.classified_rows), [50, 80, 77, 158]);
  assert.ok(FUNDS4.every((f) => x4.funds[f].category_u.unclassified === 0 && x4.funds[f].stats.unresolved_equity_u === 0));
  // No ISIN found for 57 securities (40 BOTZ, 17 ROBO): classified through the FIGI, each held by one fund only.
  const figiOnly = srcs.filter((c) => c.isin === null);
  assert.equal(figiOnly.length, 57);
  assert.deepEqual([figiOnly.filter((c) => c.funds.join() === 'BOTZ').length, figiOnly.filter((c) => c.funds.join() === 'ROBO').length], [40, 17]);
  // A security in two funds is in that pair's shared list, and the reverse.
  for (const q of x4.pairs) assert.equal(srcs.filter((c) => q.funds.every((f) => c.funds.includes(f))).length, q.shared_count, q.funds.join('–'));
  // The reviewed SoftBank Group citation (held by ROBO only).
  const sb = srcs.find((c) => c.figi === 'BBG001S82FT2');
  assert.deepEqual([sb.category, sb.url, sb.locator, sb.funds], ['humanoids', 'https://www.softbankrobotics.com/brand-strategy/', 'Pepper product and registered intellectual property', ['ROBO']]);
  // The page lists every source with its citation and funds, as static HTML.
  const det = comparator4(read('investment/index.html'));
  const items = [...det.matchAll(/<li data-key="([^"]+)" data-funds="([^"]+)">(.*?)<\/li>/g)];
  assert.equal(items.length, 268);
  for (const [i, m] of items.entries()) {
    const c = srcs.find((s) => (s.isin ?? `FIGI ${s.figi}`) === m[1]);
    assert.ok(c, m[1]);
    assert.equal(m[2], c.funds.join(' '));
    assert.ok(m[3].includes(`<span class="etf-held">Held by ${c.funds.join(', ')}</span>`) && m[3].includes(`href="${c.url.replace(/&/g, '&amp;')}"`), `${c.label}: funds and citation`);
    if (c.locator) assert.ok(m[3].includes(`, ${c.locator.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/'/g, '&#39;')}</span>`), `${c.label}: locator`);
    if (i === 0) assert.match(m[3], /^<span class="etf-src-nm">/);
  }
  assert.doesNotMatch(det.slice(det.indexOf('<details class="etf-sources"')), /data-u=|weight_u/);
});

// The private audit is never in Git. When it is at hand (ETF_OVERLAP_AUDIT=<path>), the snapshot must be its exact build.
test('the published four-fund snapshot is the exact build of the reviewed audit (when ETF_OVERLAP_AUDIT is set)', { skip: !process.env.ETF_OVERLAP_AUDIT }, async () => {
  const { buildFromFiles } = await import('./etf-overlap-build.mjs');
  assert.equal(sha(readFileSync(process.env.ETF_OVERLAP_AUDIT, 'utf8')), '840a4b881f9c9d14337efba3ff213a320f2d6a80e8b186733ca9c9f7f8909738');
  assert.equal(serializeEtf2(buildFromFiles([process.env.ETF_OVERLAP_AUDIT])), read('data/investment/etf-overlap/2026-12-01.json'));
});

test('schema 1 path (in memory): with no four-fund snapshot listed, the comparator and the profiles show the two-fund snapshot', async () => {
  process.env.ETF_OVERLAP_DIR = `${FX}/empty`;
  const { buildPages } = await import('./build-pages.mjs?schema1');
  const { files, registry } = buildPages();
  delete process.env.ETF_OVERLAP_DIR;
  const inv = files.get('investment/index.html');
  assert.ok(inv.includes(renderEtfOverlap(x, { pathOf })));
  assert.doesNotMatch(outsideTemplates(inv), /etf-overlap-funds\.css|etf-pair-|data-overlap-bp/);
  for (const [key, slug] of Object.entries(SLUGS)) {
    const html = files.get(`companies/${slug}/index.html`);
    assert.ok(html.includes(renderEtfHoldings(x, key, { name: between(html, '<section id="etf-holdings"').match(/exact security \(([^,]+), /)[1].replace(/&amp;/g, '&') })), slug);
  }
  // An archive address once published keeps answering.
  // The registry is append-only: addresses published by the four-fund build stay registered (and keep answering).
  assert.deepEqual(registry.investment, ['/investment/etf-overlap/2026-12-02/', '/investment/etf-overlap/', '/investment/etf-overlap/four-funds/2026-12-01/', '/investment/etf-overlap/groups/2026-12-02/koid-botz-robo-robt/', '/investment/etf-overlap/groups/2026-12-03/bott-arkq/', '/investment/etf-overlap/groups/2026-09-30/koid-botz-rbot-bott-robt-humn-wdrn-ibot/', '/investment/etf-overlap/four-funds/2026-12-02/', '/investment/etf-overlap/four-funds/2026-12-09/', '/investment/etf-overlap/four-funds/2026-12-16/', '/investment/etf-overlap/four-funds/2026-12-23/']);
  assert.ok(files.get('investment/etf-overlap/2026-12-02/index.html').includes(renderEtfOverlap(x, { pathOf, archive: true })));
});

test('units: exact conversion from decimal strings, rounding only for display', () => {
  assert.equal(parsePct('3.89001'), 389001);
  assert.equal(parsePct('2.43'), 243000);
  assert.equal(parsePct('0'), 0);
  assert.equal(parsePct('-0.00000'), 0);
  for (const bad of ['3.890011', '1e2', '+1.0', ' 1.0', '01.5', '1.', '.5', '1,5']) assert.throws(() => parsePct(bad), bad);
  assert.equal(formatU(389001), '3.89%');
  assert.equal(formatU(622457), '6.22%');
  assert.equal(formatU(500), '0.01%', 'half away from zero');
  assert.equal(formatU(499), '0.00%');
  assert.equal(formatU(-1234), '−0.01%');
  assert.equal(formatU(-400), '0.00%', 'no sign on a value that rounds to zero');
  assert.equal(formatU(10005566), '100.06%');
  assert.equal(formatU(389001, 5), '3.89001%');
  assert.equal(formatExactU(389001), '3.89001%');
  assert.equal(formatExactU(200000), '2.00%');
  assert.equal(formatExactU(50001), '0.50001%');
  assert.equal(formatExactU(1500, { unit: '' }), '0.015');
  assert.throws(() => formatU(1.5));
  assert.equal(boundPerPosition(2, 5), 500);
  assert.equal(boundPerPosition(2, 2), 500);
  assert.equal(boundPerPosition(5, 5), 0);
});

test('four funds: the fixture snapshot validates, and every broken derived field is refused', () => {
  assert.deepEqual(etf2Problems(y4, { deskKeys }), []);
  assert.deepEqual(etf2DirectoryProblems(`${FX}/site`), []);
  const bad = (f) => { const y = structuredClone(y4); f(y); return etf2Problems(y, { deskKeys }); };
  const has = (ps, re) => assert.ok(ps.some((p) => re.test(p)), `${re} in ${ps.join(' | ')}`);
  const pr = (a, b) => (y) => y.pairs.find((q) => q.funds.join() === `${a},${b}`);
  has(bad((y) => { y.extra = 1; }), /unknown field extra/);
  has(bad((y) => { y.schema_version = 1; }), /schema_version must be 2/);
  has(bad((y) => { y.unit_definition = '0.0001 percentage point'; }), /unit_definition/);
  has(bad((y) => { y.method.precision = 'Rounded.'; }), /method\.precision must be the reviewed text/);
  has(bad((y) => { y.pairs.pop(); }), /six pairs/);
  has(bad((y) => { y.pairs[1] = structuredClone(y.pairs[0]); }), /pairs must be distinct/);
  has(bad((y) => { y.pairs.reverse(); }), /in that order/);
  has(bad((y) => { pr('KOID', 'RBOT')(y).overlap_u += 1; }), /overlap_u 622458 differs from the sum of the minimum weights \(622457\)/);
  has(bad((y) => { pr('KOID', 'RBOT')(y).shared[0].min_u = 400000; }), /min_u 400000 must be the smaller/);
  has(bad((y) => { pr('ROBO', 'RBOT')(y).shared.reverse(); }), /descending order of the minimum, then ascending ISIN/);
  has(bad((y) => { pr('KOID', 'BOTZ')(y).shared_count = 3; }), /shared_count 3 differs/);
  has(bad((y) => { pr('KOID', 'BOTZ')(y).rounding_bound_u = 0; }), /rounding_bound_u must be 500 u × 2 shared securities \(1000\)/);
  has(bad((y) => { y.funds.RBOT.published_decimals = 2; }), /finer than/);
  has(bad((y) => { y.funds.KOID.category_u.components += 1000; }), /category totals sum to/);
  has(bad((y) => { y.funds.KOID.category_u.components -= 1000; y.funds.KOID.category_u.cash_other += 1000; }), /cash_other must equal non_equity_u/);
  has(bad((y) => { y.funds.ROBO.category_u.unclassified -= 60000; y.funds.ROBO.category_u.other += 60000; }), /unresolved equity .* is part of Unclassified/);
  has(bad((y) => { y.funds.KOID.stats.weight_u += 1000; }), /weight_u must be equity_u \+ non_equity_u/);
  has(bad((y) => { y.funds.KOID.stats.rows += 1; }), /rows must be equity_rows \+ non_equity_rows/);
  has(bad((y) => { y.funds.KOID.stats.top_five_u -= 1000; }), /top_five_u .* differs from the sum of the five/);
  has(bad((y) => { y.funds.KOID.top_five.reverse(); }), /descending order of weight/);
  has(bad((y) => { y.funds.RBOT.isin_fund = 'US0000000002'; }), /isin_fund must be IE00BYZK4552/);
  has(bad((y) => { y.funds.RBOT.listing = 'US-listed'; }), /listing must be London Stock Exchange, USD accumulating share class/);
  has(bad((y) => { y.funds.KOID.holdings_url = 'http://example.com/x.csv'; }), /must be https/);
  has(bad((y) => { y.funds.KOID.holdings_retrieved_at = '2026-11-30T09:00:00Z'; }), /retrieved before the 2026-12-01 close/);
  // Coherence across the snapshot: a security shown in two funds is in that pair's list, with one identity everywhere.
  has(bad((y) => { const q = pr('KOID', 'BOTZ')(y); const r = q.shared.pop(); q.shared_count -= 1; q.overlap_u -= r.min_u; q.rounding_bound_u -= 500; }), /is shown in KOID and in BOTZ but is not a shared security of that pair/);
  has(bad((y) => { pr('KOID', 'BOTZ')(y).shared[0].figi = 'BBGFX0000099'; }), /is published with FIGI BBGFX0000099/);
  has(bad((y) => { pr('KOID', 'BOTZ')(y).shared[1].figi = 'BBGFX0000001'; }), /FIGI BBGFX0000001 names/);
  has(bad((y) => { pr('KOID', 'BOTZ')(y).shared[0].weights_u.KOID = 410000; pr('KOID', 'BOTZ')(y).shared[0].weights_u.KOID = 410000; }), /has 410000 u in KOID here and 400000 u elsewhere/);
  has(bad((y) => { pr('KOID', 'BOTZ')(y).shared[0].instrument = 'adr'; }), /is common here and adr elsewhere/);
  has(bad((y) => { pr('KOID', 'BOTZ')(y).shared[0].isin = 'ZZ0FX0000016'; }), /invalid ISIN ZZ0FX0000016/);
  has(bad((y) => { pr('KOID', 'BOTZ')(y).shared[0].category = 'compute'; }), /category differs from its classification source/);
  has(bad((y) => { pr('KOID', 'BOTZ')(y).shared[0].figi_kind = 'figi'; }), /figi_kind must be share_class or composite/);
  has(bad((y) => { y.profile_weights['NASDAQ:TSLA'].ROBO = null; }), /ROBO weight null differs from 210000/);
  has(bad((y) => { y.profile_weights['NASDAQ:TSLA'].isin = 'ZZ0FX0000023'; }), /linked to ZZ0FX0000023 here and ZZ0FX0000015 elsewhere/);
  has(bad((y) => { y.profile_weights['NYSE:NOPE'] = { isin: 'ZZ0FX0000080', KOID: 110000, BOTZ: null, ROBO: 330000, RBOT: 200000 }; }), /not a security of data\/investment\/desk\.json/);
  has(bad((y) => { y.profile_weights['NASDAQ:ISRG'].KOID = 1000; }), /is shown in KOID and in BOTZ but is not a shared security/);
  has(bad((y) => { y.classification_sources.reverse(); }), /ascending ISIN order/);
  has(bad((y) => { y.classification_sources.push({ ...y.classification_sources[0] }); }), /a second source for one security/);
  // Fund membership of each source: the funds shown holding the security, in the fixed order, never a weight.
  const src = (y, label) => y.classification_sources.find((c) => c.label === label);
  has(bad((y) => { src(y, 'FXALP').funds = ['KOID', 'BOTZ', 'ROBO']; }), /ZZ0FX0000015 is shown in RBOT but its classification source does not list RBOT/);
  has(bad((y) => { src(y, 'FXALP').funds = ['BOTZ', 'KOID', 'ROBO', 'RBOT']; }), /funds must be distinct, from KOID, BOTZ, ROBO, RBOT, in that order/);
  has(bad((y) => { src(y, 'FXKAP').funds = []; }), /funds must list the funds that hold the security/);
  has(bad((y) => { src(y, 'FXKAP').funds = ['KOID', 'BOTZ']; }), /held by KOID and BOTZ but not a shared security of that pair/);
  has(bad((y) => { src(y, 'FXTAU').funds = ['BOTZ', 'ROBO']; }), /a security without an ISIN is never matched, so only one fund can hold it/);
  has(bad((y) => { src(y, 'FXTAU').funds = ['KOID']; }), /2 classification sources list .*|classification sources list (KOID|BOTZ)/);
  has(bad((y) => { src(y, 'FXKAP').weight_u = 4500000; }), /unknown field weight_u/);
  has(bad((y) => { src(y, 'FXTAU').figi = null; }), /keyed by an ISIN or, without one, by a share-class FIGI/);
  has(bad((y) => { src(y, 'FXALP').locator = ''; }), /locator must be text or null/);
  has(bad((y) => { y.funds.KOID.top_five[0].isin = null; }), /a position without an ISIN is identified by its share-class FIGI and has no profile|category differs/);
  has(bad((y) => { y.classification_sources[0].url = 'http://example.com/'; }), /must be https/);
  has(bad((y) => { y.classification_sources[0].note = 'x'; }), /unknown field note/);
  has(bad((y) => { y.funds.KOID.top_five[0].weight_u = 4500001; }), /finer than/);
  // A recorded ISIN of the Investment snapshot that differs from the profile's ISIN is refused.
  assert.ok(etf2Problems(y4, { deskKeys, isinOf: (k) => (k === 'NASDAQ:TSLA' ? 'US88160R1014' : null) }).some((p) => /not the ISIN recorded for NASDAQ:TSLA/.test(p)));
  // Fixture text never passes as the published snapshot.
  assert.ok(etf2RepositoryProblems({ x: y4, raw: read(`${FX}/site/2026-12-01.json`), file: 'data/investment/etf-overlap/2026-12-01.json', dir: 'data/investment/etf-overlap', fixture: false }).some((p) => /fixture or synthetic text/.test(p)));
});

test('four funds: the view, without JavaScript, every pair present with its own anchor', () => {
  const html = renderEtfOverlap4(y4, { pathOf, archive: { path: '/investment/etf-overlap/2026-12-02/', x } });
  assert.doesNotMatch(html, /<script|recommend(?!ation)|buy|sell|live feed|real-time/i);
  assert.match(html, /<h2 id="etf-comparator-h">ETF Holdings &amp; Overlap <span class="dim">\(KOID, BOTZ, ROBO and RBOT\)<\/span><\/h2>/);
  assert.match(html, /Portfolios at the 1 December 2026 close\./);
  assert.match(html, /RBOT, Fixture fund RBOT \(synthetic\) \(London Stock Exchange, USD accumulating share class; fund ISIN IE00BYZK4552\)/);
  assert.match(html, /Earlier two-fund comparison: <a href="\/investment\/etf-overlap\/2026-12-02\/">KOID and BOTZ at the 2 December 2026 close<\/a>, archived as published and never combined with this one\./);
  // Four fund cards with dated portfolios and their published precision.
  for (const f of FUNDS4) {
    const card = html.slice(html.indexOf(`id="etf-fund-${f.toLowerCase()}"`), html.indexOf('</article>', html.indexOf(`id="etf-fund-${f.toLowerCase()}"`)));
    assert.ok(card.includes(`href="${y4.funds[f].holdings_url}"`) && card.includes('Full portfolio, 1 December 2026'), f);
    assert.ok(card.includes(f === 'RBOT' ? 'five decimals (0.00001 percentage point)' : 'two decimals (0.01 percentage point)'), `${f} precision`);
    assert.equal((card.match(/<tr class="etf-cat-/g) ?? []).length, 7);
    for (const k of CATEGORY_IDS) assert.ok(card.includes(`<td class="num">${formatU(y4.funds[f].category_u[k])}</td>`), `${f} ${k}`);
  }
  // No pair figure until two funds are chosen: two labelled selectors of the four funds and one inert template per pair.
  assert.doesNotMatch(outsideTemplates(html), /data-overlap-u|etf-matrix|class="etf-pair/);
  for (const n of ['a', 'b']) assert.match(html, new RegExp(`<select id="etf-selector-${n}" name="${n}"><option value="">Choose a fund</option>${FUNDS4.map((f) => `<option value="${f.toLowerCase()}">${f}, [^<]+</option>`).join('')}</select>`));
  assert.match(html, /<form class="etf-sel-form" hidden autocomplete="off"/);
  assert.match(html, /<p class="etf-sel-status" role="status" aria-atomic="true">Choose two different funds to compare them\.<\/p>/);
  assert.deepEqual([...html.matchAll(/<template data-pair="([a-z]+-[a-z]+)">/g)].map((m) => `etf-pair-${m[1]}`), PAIRS4.map(([a, b]) => `etf-pair-${a.toLowerCase()}-${b.toLowerCase()}`));
  assert.ok(templateOf(html, 'koid-rbot').includes('<b data-overlap-u="622457">6.22%</b>') && templateOf(html, 'koid-rbot').includes('Issuer rounding bound: ±0.015 percentage points'), 'KOID and RBOT: 6.22457% shown as 6.22% with its bound');
  // Each pair: its own section with an anchor, its summary and every shared security at the published precision.
  for (const q of y4.pairs) {
    const id = pairAnchor(q);
    const sec = templateOf(html, id.slice('etf-pair-'.length));
    assert.ok(sec.includes(`<section class="etf-pair etf-sel-pair" id="${id}"`), `${id}: its own anchor`);
    assert.ok(sec, id);
    assert.ok(sec.includes(`<b data-overlap-u="${q.overlap_u}">${formatU(q.overlap_u)}</b>`), `${id} summary`);
    assert.ok(sec.includes(`aria-labelledby="${id}-cap"`) && sec.includes(`<caption id="${id}-cap">`), `${id} region`);
    const rows = [...sec.matchAll(/<tr data-isin="([A-Z0-9]+)">(.*?)<\/tr>/g)];
    assert.deepEqual(rows.map((m) => m[1]), q.shared.map((r) => r.isin), `${id} rows in order`);
    for (const [i, m] of rows.entries()) {
      const r = q.shared[i];
      assert.ok(m[2].endsWith(`<td class="num">${formatExactU(r.weights_u[q.funds[0]])}</td><td class="num">${formatExactU(r.weights_u[q.funds[1]])}</td><td class="num etf-min">${formatExactU(r.min_u)}</td>`), `${id} ${r.name}`);
    }
    assert.ok(sec.includes(`<td class="num etf-min" data-total="min">${formatU(q.overlap_u)}</td>`), `${id} total`);
  }
  assert.ok(html.includes('<td class="num">3.89001%</td>'), 'RBOT keeps its five decimals');
  assert.ok(html.includes('Issuer rounding bound: ±0.02 percentage points (up to 0.005 per shared security).'), 'ROBO and RBOT: four shared securities, 2000 u');
  // Method: precision, matching, exclusions, no renormalisation, one source per security, the role at the full position.
  for (const re of [/never rescaled to 100% of equity/, /not renormalised to 100%/, /an ADR never matches the local share/, /two share classes of one company stay apart/, /one primary source per security keyed by its ISIN/, /weighted at the full position, not a revenue split/, /rounded to two decimals only for display/, /swaps, warrants, money market funds, collateral and margins/, /share-class FIGI where no ISIN was found/]) assert.match(html, re);
  // Classification sources: every classified security once, its citation (address and locator) and its funds.
  const det = html.slice(html.indexOf('<details class="etf-sources"'), html.indexOf('</details>', html.indexOf('<details class="etf-sources"')));
  const items = [...det.matchAll(/<li data-key="([^"]+)" data-funds="([^"]+)">(.*?)<\/li>/g)];
  assert.deepEqual(items.map((m) => [m[1], m[2]]).sort(), y4.classification_sources.map((c) => [c.isin ?? `FIGI ${c.figi}`, c.funds.join(' ')]).sort());
  assert.ok(det.includes('<li data-key="FIGI BBGFX0000020" data-funds="BOTZ"><span class="etf-src-nm">FXTAU</span> <span class="dim etf-isin">FIGI BBGFX0000020</span> <span class="etf-held">Held by BOTZ</span> <span class="etf-cite"><a href="https://example.com/fixture/sources/fxtau" rel="noopener noreferrer">example.com ↗</a>, Fixture annual report, page 1</span></li>'));
  assert.ok(det.includes('<span class="etf-held">Held by KOID, BOTZ, ROBO, RBOT</span>'));
  assert.ok(det.includes('<span class="etf-cite"><a href="https://example.com/fixture/sources/fxups" rel="noopener noreferrer">example.com ↗</a></span>'), 'a source without a locator is cited by its address');
  assert.match(det, /classified securities per fund: KOID 7, BOTZ 8, ROBO 8, RBOT 7/);
  assert.equal((html.match(/<section class="etf-pair etf-sel-pair"/g) ?? []).length, 6);
  // Every scroll wrapper is a focusable region named by its caption.
  assert.equal((html.match(/class="scroll[^"]*"/g) ?? []).length, (html.match(/class="scroll[^"]*" tabindex="0" role="region" aria-labelledby="[^"]+"><table[^>]*><caption id="/g) ?? []).length);
  for (const u of [...html.matchAll(/href="([^"]+)"/g)].map((m) => m[1])) assert.ok(/^https:\/\//.test(u) || /^#etf-/.test(u) || /^\/companies\/[a-z0-9-]+\/#etf-holdings$/.test(u) || u === '/investment/etf-overlap/2026-12-02/' || /^\/data\/investment\/etf-overlap\/\d{4}-\d{2}-\d{2}\.json$/.test(u), u);
  // Profiles: all four funds, or no position in this exact security, with the date.
  const isrg = renderEtfHoldings4(y4, 'NASDAQ:ISRG', { name: 'Intuitive Surgical' });
  assert.match(isrg, /<h2 id="etf-holdings-h">ETF holdings \(1 Dec 2026\)<\/h2>/);
  assert.match(isrg, /Intuitive Surgical, NASDAQ:ISRG; ISIN ZZ0FX0000098/);
  assert.equal((isrg.match(/no position in this exact security in that fund&#39;s 1 December 2026 portfolio/g) ?? []).length, 3);
  assert.ok(isrg.includes('<td class="num">0.90%</td>'));
  assert.equal(renderEtfHoldings4(y4, 'HKG:9880'), '');
});

test('four funds: the build with a listed snapshot (fixture, in memory) switches the comparator, profiles and archive', async () => {
  process.env.ETF_OVERLAP_DIR = `${FX}/site`;
  const { buildPages, ETF_ARCHIVE_PATH } = await import('./build-pages.mjs?fixture');
  const { files, registry } = buildPages();
  assert.equal(ETF_ARCHIVE_PATH, '/investment/etf-overlap/2026-12-02/');
  const inv = files.get('investment/index.html');
  const sec = between(inv, '<section id="etf-comparator"');
  // The section around its selector (the Investment page's selector of every registered fund, checked on its own).
  const SEL = '\u0000selector\u0000';
  const [head4, tail4] = renderEtfOverlap4(y4, { pathOf, archive: { path: ETF_ARCHIVE_PATH, x }, history: { cuts: readHistory(`${FX}/site`), previous: null, archive: null }, selector: SEL }).split(SEL);
  assert.ok(sec.startsWith(head4) && inv.includes(tail4));
  assert.match(sec, /<div class="etf-sel" id="etf-selector" data-etf-selector>/);
  assert.doesNotMatch(outsideTemplates(sec), /data-overlap-u|data-overlap-bp/);
  assert.ok(inv.includes('/assets/etf-overlap-funds.css?v='));
  assert.ok(inv.indexOf('<section id="theses">') < inv.indexOf('<section id="etf-comparator"') && inv.indexOf('<section id="etf-comparator"') < inv.indexOf('<section id="funding-history"'));
  // The two-fund snapshot: its own dated page, rendered as published, never mixed into the four-fund cross.
  const arch = files.get('investment/etf-overlap/2026-12-02/index.html');
  assert.ok(arch.includes(renderEtfOverlap(x, { pathOf, archive: true })));
  assert.match(arch, /<title>ETF Holdings &amp; Overlap: KOID and BOTZ at the 2 December 2026 close \(archive\) · whyhumanoid<\/title>/);
  assert.match(arch, /Weighted overlap: <b data-overlap-bp="2140">21\.40%<\/b>/);
  assert.doesNotMatch(arch, /#etf-holdings"/, 'archive links go to the profile, whose section shows the current snapshot');
  assert.doesNotMatch(outsideTemplates(sec), /21\.40%|data-overlap-bp/);
  assert.deepEqual(registry.investment, [ETF_ARCHIVE_PATH, '/investment/etf-overlap/', '/investment/etf-overlap/four-funds/2026-12-01/', '/investment/etf-overlap/groups/2026-12-02/koid-botz-robo-robt/', '/investment/etf-overlap/groups/2026-12-03/bott-arkq/', '/investment/etf-overlap/groups/2026-09-30/koid-botz-rbot-bott-robt-humn-wdrn-ibot/', '/investment/etf-overlap/four-funds/2026-12-02/', '/investment/etf-overlap/four-funds/2026-12-09/', '/investment/etf-overlap/four-funds/2026-12-16/', '/investment/etf-overlap/four-funds/2026-12-23/']);
  assert.ok(files.get('sitemap.xml').includes(`<loc>https://whyhumanoid.com${ETF_ARCHIVE_PATH}</loc>`));
  // Profiles follow the four-fund snapshot: its three securities, all four weights or the dated dash.
  const withSection = [...files.keys()].filter((f) => /^companies\/[^/]+\/index\.html$/.test(f) && files.get(f).includes('id="etf-holdings"')).sort();
  assert.deepEqual(withSection, ['companies/intuitive-surgical/index.html', 'companies/tesla/index.html', 'companies/unitree/index.html']);
  for (const [slug, key] of [['tesla', 'NASDAQ:TSLA'], ['unitree', 'SHA:688836'], ['intuitive-surgical', 'NASDAQ:ISRG']]) {
    const html = files.get(`companies/${slug}/index.html`);
    assert.ok(html.includes(renderEtfHoldings4(y4, key, { name: between(html, '<section id="etf-holdings"').match(/exact security \(([^,]+), /)[1].replace(/&amp;/g, '&') })), slug);
    assert.ok(html.includes('<a href="#etf-holdings">ETF holdings</a>') && html.includes('/assets/etf-overlap-funds.css?v='), slug);
  }
  assert.doesNotMatch(files.get('companies/nvidia/index.html'), /id="etf-holdings"/, 'a two-fund profile without a four-fund weight has no section');
  delete process.env.ETF_OVERLAP_DIR;
});

// Javier, 3 Dec 2026: the comparator on /investment/ is titled "Compare Robotics ETFs", with the pair selector right below
// and both choices blank; dated cuts and exact-date groups keep their published heading.
test('the main Investment comparator: titled "Compare Robotics ETFs", selector blank; dated pages keep their heading', () => {
  const inv = read('investment/index.html');
  const heads = [...inv.matchAll(/<h3 id="etf-overlap" class="etf-title">([^<]*)<\/h3>/g)].map((m) => m[1]);
  assert.deepEqual(heads, ['Compare Robotics ETFs'], 'one comparator heading, renamed');
  assert.doesNotMatch(inv, /Weighted overlap of two funds/);
  const after = inv.slice(inv.indexOf('<h3 id="etf-overlap" class="etf-title">'));
  const sel = after.indexOf('<div class="etf-sel" id="etf-selector" data-etf-selector>');
  assert.ok(sel > 0 && !after.slice(0, sel).includes('<h3', 4), 'the selector sits under the new heading, before the next heading');
  for (const n of ['a', 'b']) {
    const m = new RegExp(`<select id="etf-selector-${n}" name="${n}">(.*?)</select>`).exec(inv);
    assert.ok(m, `selector ${n}`);
    assert.match(m[1], /^<option value="">Choose a fund<\/option>/, `selector ${n}: blank first choice`);
    assert.doesNotMatch(m[1], /\sselected\b/, `selector ${n}: nothing preselected`);
  }
  assert.match(inv, /<p class="etf-sel-status" role="status" aria-atomic="true">Choose two different funds to compare them\.<\/p>/);
  const dated = ['investment/etf-overlap/four-funds/', 'investment/etf-overlap/groups/'].flatMap((d) => readdirSync(new URL(d, root), { recursive: true }).filter((f) => String(f).endsWith('index.html')).map((f) => `${d}${f}`));
  assert.ok(dated.length >= 2, 'dated cut and group pages exist');
  for (const p of dated) {
    assert.match(read(p), /<h3 id="etf-overlap">Weighted overlap of two funds<\/h3>/, p);
    assert.doesNotMatch(read(p), /etf-title/, `${p}: no prominent title class`);
  }
});

// Javier, 3 Dec 2026: the main title is a prominent golden yellow, scoped to its class; the amber tokens stay as they are.
test('the prominent Investment title: one scoped golden-yellow rule in the site serif, amber tokens unchanged', () => {
  const css = read('assets/etf-selector.css');
  const rules = [...css.matchAll(/([^{}]*etf-title[^{}]*)\{([^}]*)\}/g)];
  assert.equal(rules.length, 1, 'one rule');
  assert.equal(rules[0][1].trim().split('\n').pop().trim(), '.etf h3.etf-title');
  const d = rules[0][2];
  assert.match(d, /--etf-title-yellow:#FFD45C;/);
  assert.match(d, /color:var\(--etf-title-yellow\)/);
  assert.match(d, /font-family:var\(--f-serif\)/);
  assert.match(d, /font-size:clamp\(28px,4\.2vw,38px\)/);
  assert.match(d, /text-transform:none/);
  assert.match(d, /letter-spacing:0;/);
  assert.match(d, /scroll-margin-top:100px/);
  assert.match(read('assets/pages.css'), /--amber:#F0A23B;/, 'the amber token is unchanged');
});
