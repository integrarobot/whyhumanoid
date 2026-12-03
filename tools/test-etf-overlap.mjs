// ETF Holdings & Overlap (3 Dec 2026): the audited excerpt of KOID and BOTZ at the 2 December 2026 close, its validator,
// the overlap formula on synthetic holdings, the section on /investment/#etf-comparator and the #etf-holdings section
// on the 28 company profiles of the exact securities.
//   node --no-warnings --test tools/test-etf-overlap.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { CATEGORY_IDS, FUNDS, etfProblems, formatBp, isFigi, isIsin, isSedol, readEtf, repositoryProblems, weightedOverlap } from './etf-overlap.mjs';
import { NO_POSITION, barWidth, renderEtfHoldings, renderEtfOverlap } from './etf-overlap-view.mjs';

const root = new URL('../', import.meta.url);
const read = (p) => readFileSync(new URL(p, root), 'utf8');
const x = readEtf();
const desk = JSON.parse(read('data/investment/desk.json'));
const deskKeys = new Set(desk.securities.map((s) => s.key));
const pair = x.pairs[0];
const between = (html, start) => { const at = html.indexOf(start); return at < 0 ? '' : html.slice(at, html.indexOf('</section>', at) + 10); };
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

test('investment page: the section, its nav link and the totals as the data give them', () => {
  const html = read('investment/index.html');
  const sec = between(html, '<section id="etf-comparator"');
  assert.ok(sec);
  assert.equal(sec, renderEtfOverlap(x, { pathOf }));
  assert.ok(html.includes('<a href="#theses">Investment theses (') && html.includes('</a><a href="#etf-comparator">ETF holdings &amp; overlap</a><a href="#funding-history">'));
  assert.ok(html.indexOf('<section id="theses">') < html.indexOf('<section id="etf-comparator"') && html.indexOf('<section id="etf-comparator"') < html.indexOf('<section id="funding-history"'));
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
    assert.ok(row.includes(`href="/companies/${SLUGS[r.profile_key]}/#etf-holdings"`), `${r.name}: profile link`);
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
  for (const u of [...sec.matchAll(/href="([^"]+)"/g)].map((m) => m[1])) assert.ok(/^https:\/\//.test(u) || /^\/companies\/[a-z0-9-]+\/#etf-holdings$/.test(u), u);
  assert.doesNotMatch(sec, /<script|recommend(?!ation)|return(s)? (of|on)|buy|sell|live feed|real-time/i);
});

test('profiles: the 28 exact securities carry #etf-holdings with both weights or a dash, and no other page does', () => {
  for (const [key, slug] of Object.entries(SLUGS)) {
    const html = read(`companies/${slug}/index.html`);
    const sec = between(html, '<section id="etf-holdings"');
    assert.ok(sec, `${slug}: section`);
    assert.match(sec, /<h2 id="etf-holdings-h">ETF holdings \(2 Dec 2026\)<\/h2>/);
    assert.ok(sec.includes(`(${key})`) || sec.includes(`, ${key})`), `${slug}: names its security`);
    assert.ok(html.includes('<a href="#etf-holdings">ETF holdings</a>'), `${slug}: jump link`);
    assert.ok(sec.includes('href="/investment/#etf-comparator"'));
    assert.match(sec, /separate, older list/);
    for (const f of FUNDS) {
      assert.ok(sec.includes(`href="${x.funds[f].holdings_url}"`), `${slug}: ${f} portfolio link`);
      const w = x.profile_weights[key][f];
      const row = sec.slice(sec.indexOf(`<span class="etf-tk">${f}</span>`), sec.indexOf('</tr>', sec.indexOf(`<span class="etf-tk">${f}</span>`)));
      if (w === null) assert.ok(row.includes('—') && row.includes(NO_POSITION(x).replace("'", '&#39;')) && !/\d+\.\d\d%/.test(row), `${slug}: ${f} dash`);
      else assert.ok(row.includes(`<td class="num">${formatBp(w)}</td>`), `${slug}: ${f} ${formatBp(w)}`);
    }
    assert.equal(sec, renderEtfHoldings(x, key, { name: sec.match(/exact security \(([^,]+), /)[1].replace(/&amp;/g, '&') }));
  }
  const pages = readdirSync(new URL('companies/', root)).filter((s) => existsSync(new URL(`companies/${s}/index.html`, root)) && read(`companies/${s}/index.html`).includes('id="etf-holdings"'));
  assert.deepEqual(pages.sort(), Object.values(SLUGS).sort());
  assert.equal(renderEtfHoldings(x, 'ETR:SHA0'), '', 'a security outside profile_weights gets no section');
  assert.match(NO_POSITION(x), /^no position in this exact security in that fund's 2 December 2026 portfolio$/);
});

test('category bars: one fixed scale, 0–100% of net assets, width = bp / 10000 in both cards', () => {
  const sec = between(read('investment/index.html'), '<section id="etf-comparator"');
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
});

test('scrollable tables: focusable regions named by their captions', () => {
  const sec = between(read('investment/index.html'), '<section id="etf-comparator"');
  for (const id of ['etf-cov-cap', 'etf-shared-cap']) {
    assert.ok(sec.includes(`tabindex="0" role="region" aria-labelledby="${id}"`), id);
    assert.ok(sec.includes(`<caption id="${id}">`), `${id}: caption`);
  }
  assert.equal((sec.match(/class="scroll[^"]*"/g) ?? []).length, (sec.match(/class="scroll[^"]*" tabindex="0" role="region" aria-labelledby="/g) ?? []).length);
  const prof = between(read('companies/tesla/index.html'), '<section id="etf-holdings"');
  assert.ok(prof.includes('<div class="scroll" tabindex="0" role="region" aria-labelledby="etf-hold-cap"><table class="dir etf-hold"><caption id="etf-hold-cap">'));
  assert.match(read('assets/etf-overlap.css'), /\.etf \.scroll\[role=region\]:focus-visible\{outline:2px solid var\(--amber\)/);
});

test('coverage: every equity row classified, Unclassified 0 bp in both funds and still a valid category', () => {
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
  const sec = between(read('investment/index.html'), '<section id="etf-comparator"');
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
