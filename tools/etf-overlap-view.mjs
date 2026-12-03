// ETF Holdings & Overlap views (tools/etf-overlap.mjs): the section on /investment/#etf-comparator (fund cards, the
// weighted overlap with its coverage, the shared holdings table, the five largest positions and the classification
// sources) and the small #etf-holdings section on the company profile of each exact security. Static HTML, readable
// without JavaScript; styles in assets/etf-overlap.css on top of the page and Investment styles.
import { CATEGORY_IDS, FUNDS, formatBp } from './etf-overlap.mjs';
import { FUNDS4, FUND_REGISTRY, NPORT_FORMAT, REGISTRY_ORDER, U_PER_PP, formatExactU, formatU, numberWord, pairId, sumU } from './etf-overlap-schema2.mjs';
import { HISTORY_PATH, cutChange, cutDataPath, cutPath, cutSummary } from './etf-overlap-history.mjs';
import { groupPath } from './etf-overlap-groups.mjs';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const host = (u) => new URL(u).hostname.replace(/^www\./, '');
const ext = (u, label) => `<a href="${esc(u)}" rel="noopener noreferrer">${esc(label)} ↗</a>`;
const pct = (bp) => esc(formatBp(bp));
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const longDate = (iso) => { const [y, m, d] = iso.split('-').map(Number); return `${d} ${MONTHS[m - 1]} ${y}`; };
export const shortDate = (iso) => { const [y, m, d] = iso.split('-').map(Number); return `${d} ${MONTHS[m - 1].slice(0, 3)} ${y}`; };
export const NO_POSITION = (x) => `no position in this exact security in that fund's ${longDate(x.as_of)} portfolio`;
export const PROFILE_HEADING = (x) => `ETF holdings (${shortDate(x.as_of)})`;
// Every category bar in both cards is on one fixed scale, 0–100% of the fund's net assets: width = bp / 10000 × 100%,
// written from the integer bp (243 bp → "2.43%"), so equal weights draw equal widths in the two cards.
export const barWidth = (bp) => formatBp(bp);
// A horizontally scrollable table: a focusable region named by its caption, so it can be scrolled from the keyboard.
const scroller = (id, cls = '') => `<div class="scroll${cls}" tabindex="0" role="region" aria-labelledby="${id}">`;
const label = (x, id) => x.categories.find((c) => c.id === id).label;

function fundCard(x, f) {
  const fd = x.funds[f];
  const s = fd.stats;
  const rows = CATEGORY_IDS.map((k) => {
    const v = fd.category_bp[k];
    return `<tr class="etf-cat-${esc(k)}"><th scope="row">${esc(label(x, k))}</th><td class="num">${pct(v)}</td><td class="etf-bar-cell" aria-hidden="true"><span class="etf-bar"><span class="etf-bar-fill" style="width:${barWidth(v)}" data-bp="${v}"></span></span></td></tr>`;
  }).join('');
  return `<article class="etf-fund" id="etf-fund-${esc(f.toLowerCase())}" aria-labelledby="etf-fund-${esc(f.toLowerCase())}-h">
<h4 id="etf-fund-${esc(f.toLowerCase())}-h"><span class="etf-tk">${esc(f)}</span> ${esc(fd.name)}</h4>
<p class="etf-links">${ext(fd.issuer_url, `Issuer page (${host(fd.issuer_url)})`)} ${ext(fd.holdings_url, `Full portfolio, ${longDate(x.as_of)} (CSV)`)}</p>
<dl class="etf-stats">
<div><dt>Positions</dt><dd>${s.rows} rows · ${s.equity_rows} equity</dd></div>
<div><dt>Total reported weight</dt><dd>${pct(s.weight_bp)}</dd></div>
<div><dt>Equity weight</dt><dd>${pct(s.equity_bp)}</dd></div>
<div><dt>Top-five concentration</dt><dd>${pct(s.top_five_bp)}</dd></div>
<div><dt>Classified rows</dt><dd>${s.classified_rows} of ${s.equity_rows} equity rows</dd></div>
</dl>
<table class="etf-cats"><caption>${esc(f)}: weight by business role, percent of net assets</caption><thead><tr><th scope="col">Category</th><th scope="col" class="num">Weight</th><th scope="col"><span class="etf-sr">Bar, 0–100% of net assets</span></th></tr></thead><tbody>${rows}</tbody><tfoot><tr><th scope="row">Total</th><td class="num">${pct(s.weight_bp)}</td><td></td></tr></tfoot></table>
<p class="etf-scale">Bar scale: 0–100% of the fund's net assets, the same in both cards.</p>
</article>`;
}

function coverageTable(x) {
  const pair = x.pairs[0];
  const cell = (f, k) => `<td class="num">${pct(x.funds[f].stats[k])}</td>`;
  const row = (head, k, note = '') => `<tr><th scope="row">${head}${note}</th>${FUNDS.map((f) => cell(f, k)).join('')}</tr>`;
  return `${scroller('etf-cov-cap')}<table class="dir etf-cov"><caption id="etf-cov-cap">Coverage of the comparison, percent of each fund's net assets</caption><thead><tr><th scope="col">Weight</th>${pair.funds.map((f) => `<th scope="col" class="num">${esc(f)}</th>`).join('')}</tr></thead><tbody>
${row('Shared equity <span class="dim">(held by both funds)</span>', 'shared_bp')}
${row('Unshared equity <span class="dim">(held by this fund only)</span>', 'unshared_equity_bp')}
${row('Unresolved equity <span class="dim">(no share-class FIGI)</span>', 'unresolved_equity_bp')}
${row('Excluded: cash &amp; other lines', 'excluded_bp', '<span class="dim etf-sub">cash, FX, receivables and payables, futures</span>')}
<tr><th scope="row">of which futures</th>${FUNDS.map((f) => cell(f, 'derivative_bp')).join('')}</tr>
</tbody><tfoot><tr><th scope="row">Total reported weight</th>${FUNDS.map((f) => cell(f, 'weight_bp')).join('')}</tr></tfoot></table></div>`;
}

function sharedTable(x, pathOf, hash = '#etf-holdings') {
  const pair = x.pairs[0];
  const [a, b] = pair.funds;
  const row = (r) => {
    const path = pathOf(r.profile_key);
    return `<tr data-figi="${esc(r.figi)}"><th scope="row"><span class="etf-nm">${esc(r.name)}</span>${path ? `<a class="etf-co" href="${esc(path)}${hash}">Company page</a>` : ''}</th><td class="etf-tk">${esc(r.tickers[a])}</td><td class="etf-tk">${esc(r.tickers[b])}</td><td class="etf-ids"><span><abbr title="International Securities Identification Number">ISIN</abbr> ${esc(r.isin)}</span><span>SEDOL ${esc(r.sedol)}</span><span>FIGI ${esc(r.figi)}</span></td><td>${esc(label(x, r.category))}</td><td class="num">${pct(r.weights_bp[a])}</td><td class="num">${pct(r.weights_bp[b])}</td><td class="num etf-min">${pct(r.min_bp)}</td></tr>`;
  };
  return `${scroller('etf-shared-cap', ' etf-scroll')}<table class="dir etf-shared" id="etf-shared"><caption id="etf-shared-cap">The ${pair.shared.length} securities held by both ${esc(a)} and ${esc(b)}, by the smaller of the two weights (percent of net assets)</caption><thead><tr><th scope="col">Security</th><th scope="col">${esc(a)} ticker</th><th scope="col">${esc(b)} ticker</th><th scope="col">Identifiers</th><th scope="col">Category</th><th scope="col" class="num">${esc(a)} weight</th><th scope="col" class="num">${esc(b)} weight</th><th scope="col" class="num">Minimum</th></tr></thead><tbody>${pair.shared.map(row).join('')}</tbody><tfoot><tr class="etf-total"><th scope="row" colspan="5">Total, ${pair.shared.length} shared securities</th><td class="num" data-total="${esc(a)}">${pct(x.funds[a].stats.shared_bp)}</td><td class="num" data-total="${esc(b)}">${pct(x.funds[b].stats.shared_bp)}</td><td class="num etf-min" data-total="min">${pct(pair.overlap_bp)}</td></tr></tfoot></table></div>`;
}

function topFive(x, pathOf, hash = '#etf-holdings') {
  return `<div class="etf-tops">${FUNDS.map((f) => {
    const fd = x.funds[f];
    return `<div class="etf-top"><h4 id="etf-top-${esc(f.toLowerCase())}">${esc(f)} <span class="dim">(${pct(fd.stats.top_five_bp)} together)</span></h4><ol aria-labelledby="etf-top-${esc(f.toLowerCase())}">${fd.top_five.map((r) => {
      const path = r.profile_key ? pathOf(r.profile_key) : null;
      return `<li><span class="etf-nm">${path ? `<a href="${esc(path)}${hash}">${esc(r.name)}</a>` : esc(r.name)}</span> <span class="num">${pct(r.weight_bp)}</span><span class="dim etf-id">${esc(r.local_ticker)} · ${esc(r.identifier_type)} ${esc(r.identifier)}</span></li>`;
    }).join('')}</ol></div>`;
  }).join('')}</div>`;
}

function sources(x) {
  const groups = x.categories.filter((c) => x.classification_sources.some((s) => s.category === c.id));
  return `<details class="etf-sources" id="etf-classification"><summary>Classification sources <span class="dim">(${x.classification_sources.length} labels)</span></summary>
<p class="key">Each label is the local ticker of a classified security in this snapshot, used here only as a label: it is not an identifier, and the overlap never matches on it. One primary source per label documents the business role used for its category.</p>
${groups.map((c) => {
    const list = x.classification_sources.filter((s) => s.category === c.id);
    return `<h4>${esc(c.label)} <span class="dim">(${list.length})</span></h4><ul class="etf-src">${list.map((s) => `<li><span class="etf-tk">${esc(s.label)}</span> ${ext(s.url, host(s.url))}</li>`).join('')}</ul>`;
  }).join('\n')}
</details>`;
}

// The pair of a two-fund snapshot (schema 1), as the selector shows it once both funds are chosen: its date, overlap,
// coverage and shared holdings, exactly as the archive published them.
function pairResult1(x, pathOf, hash, { others = [], note = '' } = {}) {
  const pair = x.pairs[0];
  const [a, b] = pair.funds;
  const id = pairAnchor(pair);
  return `<section class="etf-pair etf-sel-pair" id="${id}" aria-labelledby="${id}-h" data-as-of="${esc(x.as_of)}"><h4 id="${id}-h">${esc(a)} and ${esc(b)}, portfolios at the ${esc(longDate(x.as_of))} close</h4>
${sourceDate(x.as_of, `the two-fund comparison at the ${longDate(x.as_of)} close, archived as published`, others, note)}
<p class="etf-headline"><span data-announce>Weighted overlap: <b data-overlap-bp="${pair.overlap_bp}">${pct(pair.overlap_bp)}</b> of net assets, from ${pair.shared.length} shared securities.</span></p>
<ul class="etf-pair-src">${pair.funds.map((f) => `<li><span class="etf-tk">${esc(f)}</span> ${esc(x.funds[f].name)}: ${ext(x.funds[f].holdings_url, `full portfolio, ${longDate(x.as_of)} (CSV)`)}</li>`).join('')}</ul>
<p class="key">For every security that both funds hold in the same share class, take the smaller of its two weights; the overlap is the sum of those smaller weights over the ${pair.shared.length} shared securities. It is the part of each fund's net assets invested in the same securities at the same weight in both. Weights are used exactly as reported, never rescaled to 100%; a security held by only one fund adds nothing, and cash, currency, receivables, payables and futures are never matched.</p>
${coverageTable(x)}
<p class="key">${FUNDS.map((f) => `${esc(f)}: ${pct(x.funds[f].stats.shared_bp)} shared and ${pct(x.funds[f].stats.unshared_equity_bp)} unshared equity, ${pct(x.funds[f].stats.excluded_bp)} in cash &amp; other lines${x.funds[f].stats.derivative_bp ? ` (including ${pct(x.funds[f].stats.derivative_bp)} of futures, as the issuer displays it)` : ''}`).join('; ')}. Unresolved equity: 0 bp in both funds; every equity row resolved to a share-class FIGI. Totals are as reported and may differ from 100% by rounding.</p>
<h5 id="etf-shared-h">Shared holdings <span class="dim">(${pair.shared.length})</span></h5>
<p class="key">Matched by identifier only: the exact share-class FIGI that OpenFIGI returns for the ISIN in the ${esc(a)} file and for the SEDOL in the ${esc(b)} file. Each fund's local ticker is shown as the issuer gives it. A company's other share classes, ADRs or local listings are different securities and are never merged.</p>
${sharedTable(x, pathOf, hash)}
</section>`;
}

// pathOf(key): the company profile of that exact security (a /companies/<slug>/ path), or null. archive: render the
// snapshot as the dated archive page of /investment/etf-overlap/<as_of>/ once a four-fund snapshot is current; its
// company links then point at the profile itself (its #etf-holdings section shows the current snapshot), and its last
// note points back to the comparator. Without archive the output is the comparator section as published since 3 Dec.
export function renderEtfOverlap(x, { pathOf = () => null, archive = false } = {}) {
  const hash = archive ? '' : '#etf-holdings';
  const pair = x.pairs[0];
  const [a, b] = pair.funds;
  return `<section id="etf-comparator" class="etf" aria-labelledby="etf-comparator-h"><h2 id="etf-comparator-h">${esc(x.title)} <span class="dim">(${esc(a)} and ${esc(b)})</span></h2>
<p class="etf-scope"><b>Portfolios at the ${esc(longDate(x.as_of))} close.</b> Two US-listed share classes, ${esc(a)} and ${esc(b)}; the UCITS fund with the same BOTZ symbol is excluded. Weights are the issuers' as reported, in percent of net assets: not live, and not a recommendation.</p>
<div class="etf-funds">
${FUNDS.map((f) => fundCard(x, f)).join('\n')}
</div>
<h3 id="etf-overlap">Weighted overlap</h3>
${renderPairSelector({ funds: FUNDS.map((f) => ({ ticker: f, name: x.funds[f].name })), results: [{ key: pairId(pair.funds), html: pairResult1(x, pathOf, hash) }], intro: `Choose the two funds to see their weighted overlap and shared holdings at the ${esc(longDate(x.as_of))} close.` })}
<h3 id="etf-top-five">Five largest positions in each fund</h3>
${topFive(x, pathOf, hash)}
<h3 id="etf-categories">Categories</h3>
<dl class="etf-defs">${x.categories.map((c) => `<div><dt>${esc(c.label)}</dt><dd>${esc(c.definition)}</dd></div>`).join('')}</dl>
<p class="key">${esc(x.method.classification)}</p>
${sources(x)}
<p class="key"><b>Method.</b> ${esc(x.method.matching)} ${esc(x.method.excluded)} ${ext(x.method.method_url, 'OpenFIGI API documentation')}. Verified ${esc(x.verified_on)} against the two dated issuer files linked above; only these excerpts and our own totals are published here. ${archive ? 'This dated comparison of two funds is archived as published and is never combined with the four-fund comparison now on <a href="/investment/#etf-comparator">ETF Holdings &amp; Overlap</a>.' : 'The “ETF membership” column of the directory above is a separate, older list from our research.'}</p>
</section>`;
}

// The section on the company profile of an exact security in profile_weights; '' for any other security.
export function renderEtfHoldings(x, key, { name = null } = {}) {
  const w = x.profile_weights[key];
  if (!w) return '';
  const row = (f) => {
    const fd = x.funds[f];
    const v = w[f];
    return `<tr><th scope="row"><span class="etf-tk">${esc(f)}</span> <span class="dim">${esc(fd.name)}</span></th><td class="num">${v === null ? `<span aria-hidden="true">—</span><span class="na etf-none">${esc(NO_POSITION(x))}</span>` : pct(v)}</td><td>${ext(fd.holdings_url, `Portfolio, ${shortDate(x.as_of)}`)}</td></tr>`;
  };
  return `<section id="etf-holdings" class="etf etf-profile" aria-labelledby="etf-holdings-h"><h2 id="etf-holdings-h">${esc(PROFILE_HEADING(x))}</h2>
<p class="key">Weight of this exact security${name ? ` (${esc(name)}, ${esc(key)})` : ` (${esc(key)})`} in two US-listed ETFs at the ${esc(longDate(x.as_of))} close, in percent of each fund's net assets as reported by the issuer. Not live, and not a recommendation.</p>
${scroller('etf-hold-cap')}<table class="dir etf-hold"><caption id="etf-hold-cap">Weight in each fund's full portfolio, ${esc(longDate(x.as_of))}</caption><thead><tr><th scope="col">Fund</th><th scope="col" class="num">Weight</th><th scope="col">Dated portfolio</th></tr></thead><tbody>${FUNDS.map(row).join('')}</tbody></table></div>
<p class="key">Compare both funds, their shared holdings and their weighted overlap in <a href="/investment/#etf-comparator">ETF Holdings &amp; Overlap</a>. The “ETF membership” tags in the listing above are a separate, older list from our research, not these weights.</p>
</section>`;
}

// ---------- four funds (schema 2, tools/etf-overlap-schema2.mjs) ----------
// Weights stay integers of u (0.00001 percentage point) until display. Per-position weights are shown exactly, at the
// precision the issuer publishes; computed results (overlaps, totals, category sums) are rounded to two decimals only
// here, after calculation, and each pair states the issuer rounding bound. Every pair's shared securities are a
// section of their own with an anchor, all present in the HTML: nothing depends on JavaScript.
export const INSTRUMENT_LABELS = { common: 'Common share', preferred: 'Preferred share', adr: 'ADR', gdr: 'GDR', other_equity: 'Other equity' };
const DECIMALS_TEXT = ['no decimals', 'one decimal', 'two decimals', 'three decimals', 'four decimals', 'five decimals'];
export const precisionText = (d) => `${DECIMALS_TEXT[d]} (${d ? `0.${'0'.repeat(d - 1)}1` : '1'} percentage point)`;
const r2 = (u) => esc(formatU(u, 2));
const exact = (u) => esc(formatExactU(u));
const pp = (u) => `${esc(formatExactU(u, { unit: '' }))} percentage point${u === U_PER_PP ? '' : 's'}`;
export const pairAnchor = (q) => `etf-pair-${pairId(q.funds)}`;
const fundsList = (fs) => (fs.length <= 1 ? fs.join('') : `${fs.slice(0, -1).join(', ')} and ${fs.at(-1)}`);
const retrieved = (iso) => `${longDate(iso.slice(0, 10))}, ${iso.slice(11, 16)} UTC`;
// The funds of a snapshot, in its own order: the four of the weekly cross, or the funds of an exact-date group.
const fundsOf = (x) => Object.keys(x.funds);
// The link text of a fund's dated source: the issuer's file, or its official Form N-PORT filing (holdings_format xml).
const portfolioText = (fd, asOf) => (fd.holdings_format === NPORT_FORMAT ? `Form N-PORT filing, ${longDate(asOf)} (XML)` : `Full portfolio, ${longDate(asOf)} (${fd.holdings_format.toUpperCase()})`);

function fundCard4(x, f) {
  const fd = x.funds[f];
  const s = fd.stats;
  const id = `etf-fund-${f.toLowerCase()}`;
  const rows = CATEGORY_IDS.map((k) => {
    const v = fd.category_u[k];
    return `<tr class="etf-cat-${esc(k)}"><th scope="row">${esc(label(x, k))}</th><td class="num">${r2(v)}</td><td class="etf-bar-cell" aria-hidden="true"><span class="etf-bar"><span class="etf-bar-fill${v < 0 ? ' etf-neg' : ''}" style="width:${esc(formatExactU(Math.max(0, v)))}" data-u="${v}"></span></span></td></tr>`;
  }).join('');
  return `<article class="etf-fund" id="${id}" aria-labelledby="${id}-h">
<h4 id="${id}-h"><span class="etf-tk">${esc(f)}</span> ${esc(fd.name)}</h4>
<p class="etf-listing">${esc(fd.listing)}${fd.isin_fund ? ` · fund ISIN ${esc(fd.isin_fund)}` : ''} · ${esc(fd.issuer)}</p>
<p class="etf-links">${ext(fd.issuer_url, `Issuer page (${host(fd.issuer_url)})`)} ${ext(fd.holdings_url, portfolioText(fd, x.as_of))}</p>
<dl class="etf-stats">
${fd.holdings_as_of ? `<div><dt>Portfolio date</dt><dd data-holdings-as-of="${esc(fd.holdings_as_of)}">${esc(longDate(fd.holdings_as_of))}, as the issuer's file states it (${esc(fd.holdings_date_locator)})</dd></div>\n` : ''}<div><dt>Published precision</dt><dd data-decimals="${fd.published_decimals}">${esc(precisionText(fd.published_decimals))}</dd></div>
<div><dt>Positions</dt><dd>${s.rows} rows · ${s.equity_rows} equity · ${s.non_equity_rows} other lines</dd></div>
<div><dt>Total reported weight</dt><dd>${r2(s.weight_u)}${fd.holdings_format === NPORT_FORMAT ? ' <span class="dim">(the investment lines of the Form N-PORT filing, without cash and other assets less liabilities)</span>' : ''}</dd></div>
<div><dt>Equity weight</dt><dd>${r2(s.equity_u)}</dd></div>
<div><dt>Cash &amp; other lines</dt><dd>${r2(s.non_equity_u)}</dd></div>
<div><dt>Unresolved equity</dt><dd>${r2(s.unresolved_equity_u)}</dd></div>
<div><dt>Top-five concentration</dt><dd>${r2(s.top_five_u)}</dd></div>
<div><dt>Classified rows</dt><dd>${s.classified_rows} of ${s.equity_rows} equity rows</dd></div>
</dl>
<table class="etf-cats"><caption>${esc(f)}: weight by business role, percent of net assets</caption><thead><tr><th scope="col">Category</th><th scope="col" class="num">Weight</th><th scope="col"><span class="etf-sr">Bar, 0–100% of net assets</span></th></tr></thead><tbody>${rows}</tbody><tfoot><tr><th scope="row">Total</th><td class="num">${r2(s.weight_u)}</td><td></td></tr></tfoot></table>
<p class="etf-scale">Bar scale: 0–100% of the fund's net assets, the same in all ${numberWord(fundsOf(x).length)} cards. Portfolio retrieved ${esc(retrieved(fd.holdings_retrieved_at))}.</p>
</article>`;
}

// ---------- the pair selector ----------
// No pair figure is in the visible page or its accessibility tree until two different funds are chosen: each pair's
// result is server-rendered inside a <template> (inert, outside the document tree) and assets/etf-selector.js clones the
// one chosen into the result region and announces it. Without JavaScript the form stays hidden and the page lists the
// funds and their dated pages instead; the JSON data of each date holds every pair figure.
// A pair is always shown from one source date, for both funds: the snapshot (weekly cut, exact-date group or two-fund
// archive) whose date is the newest on which both are verified; at one date a weekly cut, then a group, then the archive.
const SOURCE_RANK = { weekly: 0, group: 1, archive: 2 };
export const pairKeyOf = (a, b) => pairId(REGISTRY_ORDER.indexOf(a) <= REGISTRY_ORDER.indexOf(b) ? [a, b] : [b, a]);
const SOURCE_KIND = { weekly: 'weekly cut', group: 'exact-date comparison', archive: 'two-fund archive' };

// Every verified source of every pair: pair key → sources, newest date first. archive: { path, x } (schema 1); cuts:
// the weekly cuts, oldest first (each { as_of, file, x }); groups: the exact-date groups (each { as_of, group_id, file, x }).
export function etfPairSources({ archive = null, cuts = [], groups = [], cutDataPathOf = (c) => `/${c.file}`, groupDataPathOf = (g) => `/${g.file}` } = {}) {
  const m = new Map();
  const add = (funds, src) => { const k = pairKeyOf(...funds); if (!m.has(k)) m.set(k, []); m.get(k).push(src); };
  if (archive) add(archive.x.pairs[0].funds, { kind: 'archive', as_of: archive.x.as_of, x: archive.x, q: archive.x.pairs[0], path: archive.path, dataPath: null });
  cuts.forEach((c, i) => { for (const q of c.x.pairs) add(q.funds, { kind: 'weekly', as_of: c.as_of, x: c.x, q, path: cutPath(c.as_of), dataPath: cutDataPathOf(c), previous: i > 0 ? cuts[i - 1].x : null }); });
  for (const g of groups) for (const q of g.x.pairs) add(q.funds, { kind: 'group', as_of: g.as_of, x: g.x, q, path: groupPath(g.as_of, g.group_id), dataPath: groupDataPathOf(g) });
  for (const list of m.values()) list.sort((p, q) => (p.as_of === q.as_of ? SOURCE_RANK[p.kind] - SOURCE_RANK[q.kind] : p.as_of < q.as_of ? 1 : -1));
  return m;
}
const overlapOf = (src) => (src.kind === 'archive' ? src.q.overlap_bp * 1000 : src.q.overlap_u);
const describeSource = (src) => (src.kind === 'weekly'
  ? `the weekly cut of ${fundsList(fundsOf(src.x))} at the ${longDate(src.as_of)} close`
  : src.kind === 'group' ? `the exact-date comparison of ${fundsList(fundsOf(src.x))} on the issuer-reported holdings date of ${longDate(src.as_of)}`
    : `the two-fund comparison at the ${longDate(src.as_of)} close, archived as published`);
// The source date of a pair result: one date for both funds, and the other verified dates of the pair, if any.
function sourceDate(asOf, what, others = null, note = '') {
  const more = others?.length ? ` Other verified dates for this pair: ${others.map((o) => `<a href="${esc(o.path)}#${esc(pairKeyOf(...o.q.funds) && `etf-pair-${pairKeyOf(...o.q.funds)}`)}">${esc(shortDate(o.as_of))}</a> <span class="dim">(${esc(SOURCE_KIND[o.kind])})</span>`).join(', ')}.` : '';
  return `<p class="etf-pair-date"><b>Source date: ${esc(longDate(asOf))}.</b> Every figure for this pair below is from ${esc(what)}; figures from different dates are never combined.${note ? ` ${note}` : ''}${more}</p>`;
}

// One pair of a four-fund cut or an exact-date group (schemas 2 and 3), as the selector shows it: the source date, the
// two issuer sources, the exact-class weighted overlap with its rounding bound, the change since the previous weekly cut,
// the shared securities, and the two funds' weight by role. self: the result sits on the source's own dated page.
function pairResult(src, pathOf, { self = false, others = [], note = '' } = {}) {
  const { x, q } = src;
  const [a, b] = q.funds;
  const id = pairAnchor(q);
  const row = (r) => {
    const path = r.profile_key ? pathOf(r.profile_key) : null;
    return `<tr data-isin="${esc(r.isin)}"><th scope="row"><span class="etf-nm">${esc(r.name)}</span>${path ? `<a class="etf-co" href="${esc(path)}#etf-holdings">Company page</a>` : ''}</th><td class="etf-tk">${esc(r.tickers[a] ?? '')}</td><td class="etf-tk">${esc(r.tickers[b] ?? '')}</td><td class="etf-ids"><span><abbr title="International Securities Identification Number">ISIN</abbr> ${esc(r.isin)}</span><span>${r.figi ? `FIGI ${esc(r.figi)}` : 'FIGI not resolved'}</span><span>${esc(INSTRUMENT_LABELS[r.instrument])}</span></td><td>${esc(label(x, r.category))}</td><td class="num">${exact(r.weights_u[a])}</td><td class="num">${exact(r.weights_u[b])}</td><td class="num etf-min">${exact(r.min_u)}</td></tr>`;
  };
  const sumOf = (f) => sumU(q.shared.map((r) => r.weights_u[f]));
  const table = q.shared.length
    ? `${scroller(`${id}-cap`, ' etf-scroll')}<table class="dir etf-shared"><caption id="${id}-cap">The ${q.shared_count} securities held by both ${esc(a)} and ${esc(b)}, by the smaller of the two weights (percent of net assets, as published)</caption><thead><tr><th scope="col">Security</th><th scope="col">${esc(a)} ticker</th><th scope="col">${esc(b)} ticker</th><th scope="col">Identifiers</th><th scope="col">Category</th><th scope="col" class="num">${esc(a)} weight</th><th scope="col" class="num">${esc(b)} weight</th><th scope="col" class="num">Minimum</th></tr></thead><tbody>${q.shared.map(row).join('')}</tbody><tfoot><tr class="etf-total"><th scope="row" colspan="5">Total, ${q.shared_count} shared securities (rounded)</th><td class="num" data-total="${esc(a)}">${r2(sumOf(a))}</td><td class="num" data-total="${esc(b)}">${r2(sumOf(b))}</td><td class="num etf-min" data-total="min">${r2(q.overlap_u)}</td></tr></tfoot></table></div>`
    : `<p class="key etf-none-shared">No security is held by both ${esc(a)} and ${esc(b)} in the same listed share class.</p>`;
  const fund = (f) => { const fd = x.funds[f]; return `<li><span class="etf-tk">${esc(f)}</span> ${esc(fd.name)} · ${esc(fd.issuer)}: ${ext(fd.holdings_url, portfolioText(fd, x.as_of))}${fd.holdings_as_of ? ` <span class="dim">(the date as the file states it: ${esc(fd.holdings_date_locator)})</span>` : ''}</li>`; };
  const ch = src.previous ? cutChange(src.previous, x).pairs.find((c) => c.id === pairId(q.funds)) : null;
  const change = ch ? `<p class="etf-pair-chg" data-change-u="${ch.change_u}">Change since the previous weekly cut (<a href="${esc(cutPath(src.previous.as_of))}#${id}">${esc(longDate(src.previous.as_of))}</a>): ${r2(ch.from_u)} to ${r2(ch.to_u)}, ${signedPp(ch.change_u)} percentage points; shared securities ${ch.from_count} to ${ch.to_count}${ch.entered.length || ch.left.length ? ` (${ch.entered.length} in, ${ch.left.length} out)` : ''}. Each figure is computed exactly from the two published cuts and keeps the rounding bound stated on its page.</p>\n` : '';
  const cats = `${scroller(`${id}-cats-cap`)}<table class="dir etf-pair-cats"><caption id="${id}-cats-cap">${esc(a)} and ${esc(b)}: weight by business role, percent of net assets, rounded to two decimals after calculation</caption><thead><tr><th scope="col">Category</th><th scope="col" class="num">${esc(a)}</th><th scope="col" class="num">${esc(b)}</th></tr></thead><tbody>${CATEGORY_IDS.map((k) => `<tr class="etf-cat-${esc(k)}"><th scope="row">${esc(label(x, k))}</th><td class="num">${r2(x.funds[a].category_u[k])}</td><td class="num">${r2(x.funds[b].category_u[k])}</td></tr>`).join('')}</tbody><tfoot><tr><th scope="row">Total reported weight</th><td class="num">${r2(x.funds[a].stats.weight_u)}</td><td class="num">${r2(x.funds[b].stats.weight_u)}</td></tr></tfoot></table></div>`;
  const links = [self ? null : `<a href="${esc(src.path)}">${esc(SOURCE_KIND[src.kind][0].toUpperCase() + SOURCE_KIND[src.kind].slice(1))}, ${esc(longDate(src.as_of))}</a>`, src.dataPath ? `<a href="${esc(src.dataPath)}">data of this date (JSON)</a>` : null].filter(Boolean);
  return `<section class="etf-pair etf-sel-pair" id="${id}" aria-labelledby="${id}-h" data-as-of="${esc(x.as_of)}"><h4 id="${id}-h">${esc(a)} and ${esc(b)}, holdings of ${esc(longDate(x.as_of))}</h4>
${sourceDate(x.as_of, describeSource(src), others, note)}
<p class="etf-pair-sum"><span data-announce>Weighted overlap: <b data-overlap-u="${q.overlap_u}">${r2(q.overlap_u)}</b> of net assets, from ${q.shared_count} shared ${q.shared_count === 1 ? 'security' : 'securities'}.</span> ${q.rounding_bound_u ? `Issuer rounding bound: ±${pp(q.rounding_bound_u)} (up to ${esc(formatExactU(q.rounding_bound_u / q.shared_count, { unit: '' }))} per shared security).` : 'Both funds publish five decimals: no issuer rounding bound is stated.'}</p>
<ul class="etf-pair-src">${[a, b].map(fund).join('')}</ul>
${change}${table}
<h5 id="${id}-cats-h">Weight by business role in the two funds</h5>
${cats}
${links.length ? `<p class="etf-pair-links">${links.join(' · ')}</p>\n` : ''}</section>`;
}

// The two labelled selectors, the status line, the result region and one template per pair. funds: [{ ticker, name }]
// in register order; results: [{ key, html }]; none: a pair without a template has no verified shared date (said, never
// shown as zero); nojs: what the page offers without JavaScript.
export function renderPairSelector({ funds, results, none = false, intro = '', nojs = 'Choosing two funds needs JavaScript. Without it, the data of this date (JSON) holds every pair figure.', id = 'etf-selector' }) {
  const opt = funds.map((f) => `<option value="${esc(f.ticker.toLowerCase())}">${esc(f.ticker)}, ${esc(f.name)}</option>`).join('');
  const sel = (n, lab) => `<div class="etf-sel-field"><label for="${id}-${n}">${lab}</label><select id="${id}-${n}" name="${n}"><option value="">Choose a fund</option>${opt}</select></div>`;
  const noneTpl = none ? `<template data-none><section class="etf-pair etf-sel-pair etf-pair-none"><h4><span data-fund-a></span> and <span data-fund-b></span>: no verified shared date</h4><p class="key"><span data-announce>No overlap is shown for these two funds: no holdings date is verified for both of them.</span> A pair is compared only on a date that both issuers' files or filings state, and figures from different dates are never combined; the fund directory lists the dated pages of each fund.</p></section></template>\n` : '';
  return `<div class="etf-sel" id="${id}" data-etf-selector>
${intro ? `<p class="key">${intro}</p>\n` : ''}<form class="etf-sel-form" hidden autocomplete="off" aria-label="Choose two funds to compare">
<div class="etf-sel-fields">${sel('a', 'First fund')}${sel('b', 'Second fund')}</div>
<p class="etf-sel-status" role="status" aria-atomic="true">Choose two different funds to compare them.</p>
</form>
<p class="key etf-sel-nojs">${nojs}</p>
<div class="etf-sel-result" id="${id}-result"></div>
${noneTpl}${results.map((r) => `<template data-pair="${esc(r.key)}">${r.html}</template>`).join('\n')}
</div>`;
}

// The selector of one snapshot's own funds, every pair at the snapshot's date. src: the source fields of the snapshot
// (kind, as_of, x, path, dataPath, previous); pairs: every source of every pair, for the links to their other dates.
function snapshotSelector(src, pathOf, pairs = null) {
  const { x } = src;
  const results = x.pairs.map((q) => {
    const key = pairId(q.funds);
    const others = (pairs?.get(key) ?? []).filter((o) => !(o.as_of === src.as_of && o.path === src.path));
    return { key, html: pairResult({ ...src, q }, pathOf, { self: true, others }) };
  });
  return renderPairSelector({
    funds: fundsOf(x).map((f) => ({ ticker: f, name: x.funds[f].name })),
    results,
    intro: `Choose two of the ${numberWord(fundsOf(x).length)} funds of this ${src.kind === 'weekly' ? 'cut' : 'comparison'} to see their weighted overlap, their shared securities and their weight by role on ${esc(longDate(x.as_of))}.`,
    nojs: `Choosing two funds needs JavaScript. Without it, the fund cards and tables on this page cover each fund${src.dataPath ? `, and the <a href="${esc(src.dataPath)}">data of this date (JSON)</a> holds every pair figure` : ''}.`,
  });
}

// Each registered fund with its verified dates: plain links, no pair figure, readable without JavaScript.
function fundDirectory(pairs, { id = 'etf-directory' } = {}) {
  const dated = new Map(REGISTRY_ORDER.map((f) => [f, new Map()]));
  for (const list of pairs.values()) for (const src of list) for (const f of src.q.funds) dated.get(f)?.set(`${src.as_of} ${src.path}`, src);
  const row = (f) => {
    const r = FUND_REGISTRY[f];
    const ds = [...dated.get(f).values()].sort((p, q) => (p.as_of === q.as_of ? SOURCE_RANK[p.kind] - SOURCE_RANK[q.kind] : p.as_of < q.as_of ? 1 : -1));
    return `<tr data-fund="${esc(f)}"><th scope="row"><span class="etf-tk">${esc(f)}</span> <span class="etf-nm">${esc(r.name)}</span></th><td>${esc(r.issuer)}<span class="dim etf-sub">${esc(r.listing)} · fund ISIN ${esc(r.isin_fund)}</span></td><td>${ds.length ? `<ul class="etf-dir-dates">${ds.map((d) => `<li><a href="${esc(d.path)}">${esc(shortDate(d.as_of))}</a> <span class="dim">(${esc(SOURCE_KIND[d.kind])})</span></li>`).join('')}</ul>` : '<span class="na">No verified holdings date yet</span>'}</td></tr>`;
  };
  return `${scroller(`${id}-cap`)}<table class="dir etf-directory" id="${id}"><caption id="${id}-cap">The ${numberWord(REGISTRY_ORDER.length)} registered funds and the dates on which their holdings are verified, newest first</caption><thead><tr><th scope="col">Fund</th><th scope="col">Issuer and listing</th><th scope="col">Verified holdings dates</th></tr></thead><tbody>${REGISTRY_ORDER.map(row).join('')}</tbody></table></div>`;
}

// The selector of the Investment page: every registered fund, each pair from the newest date on which both funds are
// verified (the weekly cut, an exact-date group or the two-fund archive), and the fund directory without JavaScript.
// pairs: etfPairSources(...); pathOfSource(src): the company-profile paths of that source's snapshot.
export function renderEtfLandingSelector(pairs, { pathOfSource = () => () => null } = {}) {
  const results = [...pairs.entries()].sort(([a], [b]) => (a < b ? -1 : 1)).map(([key, list]) => {
    const [src, ...others] = list;
    const note = 'It is the newest date on which both funds are verified.';
    return { key, html: src.kind === 'archive' ? pairResult1(src.x, pathOfSource(src), '', { others, note }) : pairResult(src, pathOfSource(src), { others, note }) };
  });
  return `${renderPairSelector({
    funds: REGISTRY_ORDER.map((f) => ({ ticker: f, name: FUND_REGISTRY[f].name })),
    results,
    none: true,
    intro: `Choose two of the ${numberWord(REGISTRY_ORDER.length)} registered funds. A comparison always uses one source date for both funds: the newest date on which the holdings of both are verified for that same date. A fund first verified from an earlier official filing is compared on that earlier date until a later common date is verified, and a pair with no common date shows no figure.`,
    nojs: 'Choosing two funds needs JavaScript. Without it, the directory below links every dated page of each fund, and the data of each date (JSON, linked from its page) holds every pair figure.',
  })}
<h4 id="etf-directory-h">Fund directory</h4>
${fundDirectory(pairs)}`;
}

function categoryCompare(x) {
  const fs = fundsOf(x);
  return `${scroller('etf-catcmp-cap')}<table class="dir etf-catcmp"><caption id="etf-catcmp-cap">Weight by business role in each fund, percent of net assets, rounded to two decimals after calculation</caption><thead><tr><th scope="col">Category</th>${fs.map((f) => `<th scope="col" class="num">${esc(f)}</th>`).join('')}</tr></thead><tbody>${CATEGORY_IDS.map((k) => `<tr class="etf-cat-${esc(k)}"><th scope="row">${esc(label(x, k))}</th>${fs.map((f) => `<td class="num">${r2(x.funds[f].category_u[k])}</td>`).join('')}</tr>`).join('')}</tbody><tfoot><tr><th scope="row">Total reported weight</th>${fs.map((f) => `<td class="num" data-total="${esc(f)}">${r2(x.funds[f].stats.weight_u)}</td>`).join('')}</tr></tfoot></table></div>`;
}

function topFive4(x, pathOf) {
  return `<div class="etf-tops etf-tops4">${fundsOf(x).map((f) => {
    const fd = x.funds[f];
    return `<div class="etf-top"><h4 id="etf-top-${esc(f.toLowerCase())}">${esc(f)} <span class="dim">(${r2(fd.stats.top_five_u)} together)</span></h4><ol aria-labelledby="etf-top-${esc(f.toLowerCase())}">${fd.top_five.map((r) => {
      const path = r.profile_key ? pathOf(r.profile_key) : null;
      const tk = r.local_ticker ? `${esc(r.local_ticker)} · ` : '';
      const id = r.isin ? `${tk}ISIN ${esc(r.isin)}` : r.figi ? `${tk}FIGI ${esc(r.figi)} (no ISIN found; never matched)` : 'unresolved: no identifier found, never matched';
      return `<li><span class="etf-nm">${path ? `<a href="${esc(path)}#etf-holdings">${esc(r.name)}</a>` : esc(r.name)}</span> <span class="num">${exact(r.weight_u)}</span><span class="dim etf-id">${id}</span></li>`;
    }).join('')}</ol></div>`;
  }).join('')}</div>`;
}

// Every classified security once, under its category: its primary source (address and locator) and the funds that hold
// it, in the fixed fund order. Membership only: no weight is shown here.
function sources4(x) {
  const groups = x.categories.filter((c) => x.classification_sources.some((s) => s.category === c.id));
  const counts = fundsOf(x).map((f) => `${esc(f)} ${x.classification_sources.filter((s) => s.funds.includes(f)).length}`).join(', ');
  const item = (s) => {
    const key = s.isin ?? `FIGI ${s.figi}`;
    const id = s.isin ? `ISIN ${esc(s.isin)}` : `FIGI ${esc(s.figi)}`;
    return `<li data-key="${esc(key)}" data-funds="${esc(s.funds.join(' '))}"><span class="etf-src-nm">${esc(s.label)}</span> <span class="dim etf-isin">${id}</span> <span class="etf-held">Held by ${esc(s.funds.join(', '))}</span> <span class="etf-cite">${ext(s.url, host(s.url))}${s.locator ? `, ${esc(s.locator)}` : ''}</span></li>`;
  };
  return `<details class="etf-sources" id="etf-classification"><summary>Classification sources and fund membership <span class="dim">(${x.classification_sources.length} securities)</span></summary>
<p class="key">One primary source per classified security, keyed by its ISIN, or by its share-class FIGI where no ISIN was found; the label is only a label and never an identifier. “Held by” names the funds holding that exact security ${x.group_id ? `on the issuer-reported holdings date of ${esc(longDate(x.as_of))}` : `at the ${esc(longDate(x.as_of))} close`} (classified securities per fund: ${counts}); weights are in the tables above and on the company pages.</p>
${groups.map((c) => {
    const list = x.classification_sources.filter((s) => s.category === c.id);
    return `<h4 id="etf-src-${esc(c.id)}">${esc(c.label)} <span class="dim">(${list.length})</span></h4><ul class="etf-src" aria-labelledby="etf-src-${esc(c.id)}">${list.map(item).join('')}</ul>`;
  }).join('\n')}
</details>`;
}

// pathOf(key): the company profile of that exact security, or null. archive: { path, x } of the earlier two-fund
// snapshot (schema 1), linked as a separate dated page and never combined with this cross. history: { cuts, previous }
// from tools/etf-overlap-history.mjs: the list of dated four-fund cuts (links that work without JavaScript) and, when
// there is an earlier cut, the change from it. dated: the section sits on a dated cut page, not on /investment/.
// selector: the pair selector to show (the Investment page passes renderEtfLandingSelector); by default the selector of
// this cut's own funds at its own date. pairs: etfPairSources(...), for the links to each pair's other dates.
export function renderEtfOverlap4(x, { pathOf = () => null, archive = null, history = null, dated = false, selector = null, pairs = null, dataPath = null } = {}) {
  const us = FUNDS4.filter((f) => x.funds[f].listing === 'US-listed');
  const others = FUNDS4.filter((f) => x.funds[f].listing !== 'US-listed');
  return `<section id="etf-comparator" class="etf etf4" aria-labelledby="etf-comparator-h"><h2 id="etf-comparator-h">${esc(x.title)} <span class="dim">(${esc(fundsList(FUNDS4))})</span></h2>
<p class="etf-scope"><b>Portfolios at the ${esc(longDate(x.as_of))} close.</b> Four funds: ${esc(fundsList(us))}, US-listed; ${others.map((f) => `${esc(f)}, ${esc(x.funds[f].name)} (${esc(x.funds[f].listing)}; fund ISIN ${esc(x.funds[f].isin_fund)})`).join('; ')}. Weights are the issuers' as reported, in percent of net assets: not live, and not a recommendation.</p>
${archive ? `<p class="key etf-archive-link">Earlier two-fund comparison: <a href="${esc(archive.path)}">${esc(fundsList(archive.x.pairs[0].funds))} at the ${esc(longDate(archive.x.as_of))} close</a>, archived as published and never combined with this one.</p>\n` : ''}${history ? `${renderEtfDates(history.cuts, { here: x.as_of, archive: history.archive ?? null, onPage: dated, groups: history.groups ?? [] })}\n${history.previous ? `${renderEtfChange(cutChange(history.previous, x), x)}\n` : ''}` : ''}${crossBody(x, pathOf, { title: dated ? undefined : 'Compare Robotics ETFs', titleClass: dated ? '' : 'etf-title', selector: selector ?? snapshotSelector({ kind: 'weekly', as_of: x.as_of, x, path: cutPath(x.as_of), dataPath: dataPath ?? cutDataPath(x.as_of), previous: history?.previous ?? null }, pathOf, pairs) })}
<p class="key">Verified ${esc(x.verified_on)} against the four dated issuer portfolios linked above; only these excerpts and our own totals are published here, never the complete files.${dated ? ' This dated cut is kept as published; later cuts never change it.' : ' The “ETF membership” column of the directory above is a separate, older list from our research.'}</p>
</section>`;
}

// The funds, pair overlaps, shared securities, weight by role, five largest positions, categories, sources and method of
// a snapshot: the weekly four-fund cross or an exact-date group, over the snapshot's own funds. pending: say, below the
// weight by role, how much equity of each fund still awaits a reviewed role (a group shows it explicitly).
// title: the heading of the pair selector; the main Investment page names its comparator (Javier, 3 Dec 2026), while
// dated cuts and exact-date groups keep their published heading. titleClass: a class on that heading only (the main
// page's prominent amber title, assets/etf-selector.css).
function crossBody(x, pathOf, { pending = false, selector = '', title = 'Weighted overlap of two funds', titleClass = '' } = {}) {
  const fs = fundsOf(x);
  return `<h3 id="etf-funds-h">The ${numberWord(fs.length)} funds</h3>
<div class="etf-funds etf-funds4">
${fs.map((f) => fundCard4(x, f)).join('\n')}
</div>
<h3 id="etf-overlap"${titleClass ? ` class="${esc(titleClass)}"` : ''}>${esc(title)}</h3>
<p class="key">For every security that two funds hold in the same listed share class, take the smaller of its two weights; a pair's overlap is the sum of those smaller weights. Weights are used exactly as reported, never rescaled to 100% of equity. Results are rounded to two decimals only for display. Where a fund publishes two decimals, each shared security carries up to 0.005 percentage point of issuer rounding, so each pair states that bound.</p>
${selector}
<p class="key">Matched by identifier only: the ISIN of the exact listed share class and its instrument type, cross-checked with the FIGI where both funds give one of the same kind. Each fund's ticker is shown as the issuer gives it. A company's other share classes, ADRs and local listings are different securities and are never merged.</p>
<h3 id="etf-categories-cmp">Weight by business role</h3>
${categoryCompare(x)}
${pending ? `${pendingNote(x)}\n` : ''}<h3 id="etf-top-five">Five largest positions in each fund</h3>
${topFive4(x, pathOf)}
<h3 id="etf-categories">Categories</h3>
<dl class="etf-defs">${x.categories.map((c) => `<div><dt>${esc(c.label)}</dt><dd>${esc(c.definition)}</dd></div>`).join('')}</dl>
<p class="key">${esc(x.method.classification)}</p>
${sources4(x)}
<h3 id="etf-method">Method</h3>
<dl class="etf-defs etf-method">${[['Basis', x.method.basis], ['Precision', x.method.precision], ['Matching', x.method.matching], ['Excluded from matching', x.method.excluded], ['Classification', x.method.classification]].map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>`;
}

// The section on the company profile of an exact security in the four-fund profile weights; '' for any other.
// cuts: the number of published four-fund cuts; with more than one, the section links the dated history, where each
// earlier cut keeps the weights it published.
export function renderEtfHoldings4(x, key, { name = null, cuts = 1 } = {}) {
  const w = x.profile_weights[key];
  if (!w) return '';
  const row = (f) => {
    const fd = x.funds[f];
    const v = w[f];
    return `<tr><th scope="row"><span class="etf-tk">${esc(f)}</span> <span class="dim">${esc(fd.name)} · ${esc(fd.listing)}</span></th><td class="num">${v === null ? `<span aria-hidden="true">—</span><span class="na etf-none">${esc(NO_POSITION(x))}</span>` : exact(v)}</td><td>${ext(fd.holdings_url, `Portfolio, ${shortDate(x.as_of)}`)}</td></tr>`;
  };
  return `<section id="etf-holdings" class="etf etf-profile" aria-labelledby="etf-holdings-h"><h2 id="etf-holdings-h">${esc(PROFILE_HEADING(x))}</h2>
<p class="key">Weight of this exact security${name ? ` (${esc(name)}, ${esc(key)}; ISIN ${esc(w.isin)})` : ` (${esc(key)}; ISIN ${esc(w.isin)})`} in four ETFs at the ${esc(longDate(x.as_of))} close, in percent of each fund's net assets as reported by the issuer, at the precision each publishes. Not live, and not a recommendation.</p>
${scroller('etf-hold-cap')}<table class="dir etf-hold"><caption id="etf-hold-cap">Weight in each fund's full portfolio, ${esc(longDate(x.as_of))}</caption><thead><tr><th scope="col">Fund</th><th scope="col" class="num">Weight</th><th scope="col">Dated portfolio</th></tr></thead><tbody>${FUNDS4.map(row).join('')}</tbody></table></div>
<p class="key">Compare the four funds, their shared securities and their weighted overlap in <a href="/investment/#etf-comparator">ETF Holdings &amp; Overlap</a>.${cuts > 1 ? ` These are the weights of the newest cut; earlier cuts keep theirs in the <a href="${HISTORY_PATH}">dated history</a>.` : ''} The “ETF membership” tags in the listing above are a separate, older list from our research, not these weights.</p>
</section>`;
}

// The equity of each fund that still awaits a reviewed role, stated as a weight and never spread over the roles.
function pendingNote(x) {
  const fs = fundsOf(x);
  const items = fs.map((f) => { const s = x.funds[f].stats; return `${esc(f)} ${r2(x.funds[f].category_u.unclassified)} (${s.equity_rows - s.classified_rows} of ${s.equity_rows} equity rows)`; });
  return `<p class="key etf-pending" id="etf-pending"><b>Classification pending.</b> Unclassified is the equity whose role is not yet documented with a reviewed source, shown as its own weight and never spread over the roles above: ${items.join('; ')}. It is not a finding that those companies are unrelated to robotics.</p>`;
}

// ---------- exact-date comparison groups (tools/etf-overlap-groups.mjs) ----------
// Links to the groups, newest date first and by id within a date. here: { as_of, group_id } of the page that shows the
// list (marked as the current page). Plain links: nothing depends on JavaScript.
export function renderEtfGroupList(groups, { here = null } = {}) {
  const dates = [...new Set(groups.map((g) => g.as_of))].sort().reverse();
  const item = (g) => {
    const current = here && here.as_of === g.as_of && here.group_id === g.group_id;
    return `<li><a href="${esc(groupPath(g.as_of, g.group_id))}"${current ? ' aria-current="page"' : ''}>${esc(fundsList(g.funds))}</a> <span class="dim">(${g.funds.length} funds)</span></li>`;
  };
  return dates.map((d) => `<p class="key etf-group-date">${esc(longDate(d))}</p><ul class="etf-dates-list etf-groups-list">${groups.filter((g) => g.as_of === d).map(item).join('')}</ul>`).join('\n');
}

// An exact-date group page: every fund at one close, as its issuer's file states it, with links back to the weekly
// comparator and its history, the other groups and the group's own data. groups: every listed group; dataPath: its JSON.
export function renderEtfGroup(x, { pathOf = () => null, groups = [], dataPath = null, pairs = null } = {}) {
  const fs = fundsOf(x);
  const others = groups.filter((g) => !(g.as_of === x.as_of && g.group_id === x.group_id));
  const fundText = fs.map((f) => `${esc(f)}, ${esc(x.funds[f].name)} (${esc(x.funds[f].listing)}; fund ISIN ${esc(x.funds[f].isin_fund)})`).join('; ');
  return `<section id="etf-comparator" class="etf etf4 etf-group" aria-labelledby="etf-comparator-h" data-group="${esc(x.group_id)}" data-as-of="${esc(x.as_of)}"><h2 id="etf-comparator-h">${esc(x.title)} <span class="dim">(${esc(fundsList(fs))})</span></h2>
<p class="etf-scope"><b>Holdings as each issuer reports them for ${esc(longDate(x.as_of))}: the same issuer-reported holdings date for every fund.</b> ${esc(numberWord(fs.length)[0].toUpperCase() + numberWord(fs.length).slice(1))} funds: ${fundText}. Each issuer's own file states this date, as each fund card shows; no figure here mixes dates. Weights are the issuers' as reported, in percent of net assets: not live, and not a recommendation.</p>
<nav class="etf-dates" id="etf-dates" aria-labelledby="etf-dates-h"><h3 id="etf-dates-h">Exact-date comparisons <span class="dim">(${groups.length})</span></h3>
<p class="key">An exact-date comparison is kept as published and is separate from the weekly comparison of the four funds in <a href="/investment/#etf-comparator">ETF Holdings &amp; Overlap</a> and its <a href="${HISTORY_PATH}">dated history</a>; the two are never combined.${dataPath ? ` The data of this comparison: <a href="${esc(dataPath)}">JSON</a>.` : ''}${others.length ? '' : ' There is no other exact-date comparison yet.'}</p>
${renderEtfGroupList(groups, { here: x })}
</nav>
${crossBody(x, pathOf, { pending: true, selector: snapshotSelector({ kind: 'group', as_of: x.as_of, x, path: groupPath(x.as_of, x.group_id), dataPath: dataPath ?? `/data/investment/etf-overlap/groups/${x.as_of}/${x.group_id}.json` }, pathOf, pairs) })}
<p class="key">Verified ${esc(x.verified_on)} against the ${numberWord(fs.length)} dated issuer portfolios linked above; only these excerpts and our own totals are published here, never the complete files. This comparison is kept as published; later comparisons never change it.</p>
</section>`;
}

// ---------- dated history of the four-fund cross (tools/etf-overlap-history.mjs) ----------
const signedPp = (u) => `${u > 0 ? '+' : ''}${esc(formatU(u, 2, { unit: '' }))}`;

// The dated cuts as plain links, newest first, the one shown marked as current; the two-fund archive apart.
// onPage: the list sits on the dated page of `here` (marked as the current page); otherwise `here` is the cut shown in
// the section, on another address.
export function renderEtfDates(cuts, { here = null, archive = null, onPage = false, groups = [] } = {}) {
  const newest = cuts.at(-1)?.as_of;
  const item = (c) => {
    const notes = [c.as_of === newest ? 'newest' : null, c.as_of === here && !onPage ? 'shown here' : null].filter(Boolean);
    const tag = notes.length ? ` <span class="dim">(${notes.join(', ')})</span>` : '';
    return `<li><a href="${esc(cutPath(c.as_of))}"${c.as_of === here && onPage ? ' aria-current="page"' : ''}>${esc(longDate(c.as_of))}</a>${tag}</li>`;
  };
  return `<nav class="etf-dates" id="etf-dates" aria-labelledby="etf-dates-h"><h3 id="etf-dates-h">Dated cuts of the four funds <span class="dim">(${cuts.length})</span></h3>
<p class="key">Each cut keeps the portfolios, weights and six overlaps it published. ${here === newest ? 'This is the newest cut.' : `Shown: ${esc(longDate(here))}; the newest is ${esc(longDate(newest))}.`} Compare all dates in the <a href="${HISTORY_PATH}">dated history</a>.</p>
<ul class="etf-dates-list">${[...cuts].reverse().map(item).join('')}</ul>${archive ? `\n<p class="key">Two-fund archive, a separate comparison: <a href="${esc(archive.path)}">${esc(fundsList(archive.x.pairs[0].funds))}, ${esc(longDate(archive.x.as_of))}</a>.</p>` : ''}${groups.length ? `\n<h4 id="etf-groups-h">Other exact-date comparisons <span class="dim">(${groups.length})</span></h4>\n<p class="key">Other sets of funds, each compared on one issuer-reported holdings date, kept apart from this comparison.</p>\n${renderEtfGroupList(groups)}` : ''}
</nav>`;
}

// The change from the previous cut to this one: the six overlaps and the weight by role in each fund, exact in u and
// rounded to two decimals only for display. Each figure keeps the issuer rounding bound stated on its dated page.
export function renderEtfChange(ch, x) {
  const id = 'etf-change';
  const catRow = (k) => `<tr class="etf-cat-${esc(k)}"><th scope="row">${esc(label(x, k))}</th>${ch.funds.map((f) => { const c = f.categories.find((y) => y.id === k); return `<td class="num" data-change-u="${c.change_u}">${r2(c.to_u)} <span class="etf-chg">${signedPp(c.change_u)}</span></td>`; }).join('')}</tr>`;
  return `<section class="etf-change" id="${id}" aria-labelledby="${id}-h"><h3 id="${id}-h">Change since ${esc(longDate(ch.from))}</h3>
<p class="key">From the previous cut (<a href="${esc(cutPath(ch.from))}">${esc(longDate(ch.from))}</a>) to this one (${esc(longDate(ch.to))}): each figure is computed exactly from the two published cuts and rounded to two decimals only for display; changes are in percentage points. Weights move with prices as well as with trades, and each figure keeps the issuer rounding bound stated on its dated page. The change in a pair's overlap is shown with that pair once two funds are chosen below.</p>
${scroller(`${id}-cats-cap`)}<table class="dir etf-change-cats"><caption id="${id}-cats-cap">Weight by business role at ${esc(shortDate(ch.to))}, with the change since ${esc(shortDate(ch.from))} in percentage points</caption><thead><tr><th scope="col">Category</th>${ch.funds.map((f) => `<th scope="col" class="num">${esc(f.fund)}</th>`).join('')}</tr></thead><tbody>${CATEGORY_IDS.map(catRow).join('')}</tbody></table></div>
</section>`;
}

// The history page: every dated cut with its page and its public data, the six overlaps across all cuts and, per fund,
// the weight by role across all cuts. Built only from the published snapshots.
export function renderEtfHistory(cuts, { archive = null, dataPathOf = (c) => cutDataPath(c.as_of), groups = [], groupDataPathOf = null } = {}) {
  const sums = cuts.map((c) => cutSummary(c.x));
  const newestFirst = [...sums].reverse();
  const x = cuts.at(-1).x;
  const list = `<ul class="etf-hist-list">${[...cuts].reverse().map((c, i) => `<li><a href="${esc(cutPath(c.as_of))}">${esc(longDate(c.as_of))}</a>${i === 0 ? ' <span class="dim">(newest, also shown in <a href="/investment/#etf-comparator">ETF Holdings &amp; Overlap</a>)</span>' : ''} · <a href="${esc(dataPathOf(c))}">data (JSON)</a> <span class="dim">SHA-256 ${esc(c.sha256.slice(0, 12))}…</span></li>`).join('')}</ul>`;
  const pairs = etfPairSources({ archive, cuts, groups, cutDataPathOf: dataPathOf, groupDataPathOf: groupDataPathOf ?? ((g) => `/${g.file}`) });
  const fundTable = (f) => `<details class="etf-hist-fund" id="etf-hist-${esc(f.toLowerCase())}"${cuts.length <= 4 ? ' open' : ''}><summary>${esc(f)}: weight by business role at each cut</summary>
${scroller(`etf-hist-${esc(f.toLowerCase())}-cap`)}<table class="dir etf-hist-cats"><caption id="etf-hist-${esc(f.toLowerCase())}-cap">${esc(f)}: weight by business role, percent of net assets</caption><thead><tr><th scope="col">Close</th>${CATEGORY_IDS.map((k) => `<th scope="col" class="num">${esc(label(x, k))}</th>`).join('')}<th scope="col" class="num">Total</th></tr></thead><tbody>${newestFirst.map((s) => `<tr data-as-of="${esc(s.as_of)}"><th scope="row"><a href="${esc(cutPath(s.as_of))}#etf-fund-${esc(f.toLowerCase())}">${esc(shortDate(s.as_of))}</a></th>${CATEGORY_IDS.map((k) => `<td class="num">${r2(s.funds[f].category_u[k])}</td>`).join('')}<td class="num">${r2(s.funds[f].weight_u)}</td></tr>`).join('')}</tbody></table></div>
</details>`;
  return `<section id="etf-history" class="etf etf4 etf-history" aria-labelledby="etf-history-h"><h2 id="etf-history-h">Dated cuts of ${esc(fundsList(FUNDS4))} <span class="dim">(${cuts.length})</span></h2>
<p class="etf-scope"><b>One cut per common close of the four funds.</b> A cut is added only when all four issuers publish the same close; each is kept exactly as published, with its fund cards, shared securities, five largest positions and classification sources on its own page. Weights are the issuers' as reported, in percent of net assets: not live, and not a recommendation.</p>
${list}
${groups.length ? `${historyGroups(groups, groupDataPathOf)}\n` : ''}<h3 id="etf-hist-overlap">Weighted overlap of two funds over time</h3>
${renderPairSelector({
    funds: REGISTRY_ORDER.map((f) => ({ ticker: f, name: FUND_REGISTRY[f].name })),
    results: [...pairs.entries()].sort(([a], [b]) => (a < b ? -1 : 1)).map(([key, srcs]) => ({ key, html: historyPairResult(srcs) })),
    none: true,
    intro: `Choose two of the ${numberWord(REGISTRY_ORDER.length)} registered funds to see their weighted overlap on every date on which both are verified. Each row is one source date for both funds; rows are never combined or rescaled.`,
    nojs: 'Choosing two funds needs JavaScript. Without it, the directory below and the lists above link every dated page, and the data of each date (JSON) holds every pair figure.',
  })}
<h4 id="etf-directory-h">Fund directory</h4>
${fundDirectory(pairs)}
<h3 id="etf-hist-roles">Weight by business role over time</h3>
${FUNDS4.map(fundTable).join('\n')}
<p class="key">Each figure is computed from the cut's own published snapshot and keeps the issuer rounding bound stated on its page; cuts are never rescaled or merged.${archive ? ` The two-fund comparison of ${esc(fundsList(archive.x.pairs[0].funds))} at the ${esc(longDate(archive.x.as_of))} close is a separate archive: <a href="${esc(archive.path)}">${esc(longDate(archive.x.as_of))}, two funds</a>.` : ''}</p>
</section>`;
}

// A pair on the history page: every verified source date, newest first, each from its own snapshot.
function historyPairResult(srcs) {
  const [a, b] = srcs[0].q.funds;
  const id = pairAnchor(srcs[0].q);
  const fig = (src) => (src.kind === 'archive' ? pct(src.q.overlap_bp) : r2(src.q.overlap_u));
  const count = (src) => (src.kind === 'archive' ? src.q.shared.length : src.q.shared_count);
  const bound = (src) => (src.kind === 'archive' ? '<span class="dim">not stated</span>' : src.q.rounding_bound_u ? `±${esc(formatExactU(src.q.rounding_bound_u, { unit: '' }))}` : '0');
  const row = (src) => `<tr data-as-of="${esc(src.as_of)}" data-kind="${esc(src.kind)}"><th scope="row"><a href="${esc(src.path)}#${id}">${esc(shortDate(src.as_of))}</a></th><td>${esc(SOURCE_KIND[src.kind])}</td><td class="num" data-overlap-u="${overlapOf(src)}">${fig(src)}</td><td class="num">${count(src)}</td><td class="num">${bound(src)}</td>${src.dataPath ? `<td><a href="${esc(src.dataPath)}">JSON</a></td>` : '<td><span class="dim">on its page</span></td>'}</tr>`;
  return `<section class="etf-pair etf-sel-pair etf-hist-pair" id="${id}" aria-labelledby="${id}-h"><h4 id="${id}-h">${esc(a)} and ${esc(b)} on every verified date</h4>
<p class="etf-pair-sum"><span data-announce>${srcs.length} verified ${srcs.length === 1 ? 'date' : 'dates'}, the newest ${esc(longDate(srcs[0].as_of))}: weighted overlap ${srcs[0].kind === 'archive' ? pct(srcs[0].q.overlap_bp) : r2(srcs[0].q.overlap_u)} of net assets.</span> Each row is computed from that date's own snapshot, for both funds on that same date; the dated page has the shared securities and the two issuer sources.</p>
${scroller(`${id}-hist-cap`)}<table class="dir etf-hist-pairs"><caption id="${id}-hist-cap">${esc(a)} and ${esc(b)}: weighted overlap on each verified date, percent of net assets, rounded to two decimals after calculation; bound in percentage points</caption><thead><tr><th scope="col">Date</th><th scope="col">Comparison</th><th scope="col" class="num">Weighted overlap</th><th scope="col" class="num">Shared securities</th><th scope="col" class="num">Rounding bound</th><th scope="col">Data</th></tr></thead><tbody>${srcs.map(row).join('')}</tbody></table></div>
</section>`;
}

// The exact-date comparisons on the history page: by date, newest first, each with its page and its public data.
function historyGroups(groups, dataPathOf) {
  const dates = [...new Set(groups.map((g) => g.as_of))].sort().reverse();
  const item = (g) => `<li><a href="${esc(groupPath(g.as_of, g.group_id))}">${esc(fundsList(g.funds))}</a> <span class="dim">(${g.funds.length} funds)</span>${dataPathOf ? ` · <a href="${esc(dataPathOf(g))}">data (JSON)</a> <span class="dim">SHA-256 ${esc(g.sha256.slice(0, 12))}…</span>` : ''}</li>`;
  return `<section class="etf-hist-groups" id="etf-hist-groups" aria-labelledby="etf-hist-groups-h"><h3 id="etf-hist-groups-h">Exact-date comparisons <span class="dim">(${groups.length})</span></h3>
<p class="key">Other sets of funds, each compared on one issuer-reported holdings date that every issuer's file states; kept as published and never combined with the four-fund cuts above or with each other.</p>
${dates.map((d) => `<h4 id="etf-hist-groups-${esc(d)}">${esc(longDate(d))}</h4><ul class="etf-hist-list">${groups.filter((g) => g.as_of === d).map(item).join('')}</ul>`).join('\n')}
</section>`;
}
