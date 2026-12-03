// ETF Holdings & Overlap views (tools/etf-overlap.mjs): the section on /investment/#etf-comparator (fund cards, the
// weighted overlap with its coverage, the shared holdings table, the five largest positions and the classification
// sources) and the small #etf-holdings section on the company profile of each exact security. Static HTML, readable
// without JavaScript; styles in assets/etf-overlap.css on top of the page and Investment styles.
import { CATEGORY_IDS, FUNDS, formatBp } from './etf-overlap.mjs';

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

function sharedTable(x, pathOf) {
  const pair = x.pairs[0];
  const [a, b] = pair.funds;
  const row = (r) => {
    const path = pathOf(r.profile_key);
    return `<tr data-figi="${esc(r.figi)}"><th scope="row"><span class="etf-nm">${esc(r.name)}</span>${path ? `<a class="etf-co" href="${esc(path)}#etf-holdings">Company page</a>` : ''}</th><td class="etf-tk">${esc(r.tickers[a])}</td><td class="etf-tk">${esc(r.tickers[b])}</td><td class="etf-ids"><span><abbr title="International Securities Identification Number">ISIN</abbr> ${esc(r.isin)}</span><span>SEDOL ${esc(r.sedol)}</span><span>FIGI ${esc(r.figi)}</span></td><td>${esc(label(x, r.category))}</td><td class="num">${pct(r.weights_bp[a])}</td><td class="num">${pct(r.weights_bp[b])}</td><td class="num etf-min">${pct(r.min_bp)}</td></tr>`;
  };
  return `${scroller('etf-shared-cap', ' etf-scroll')}<table class="dir etf-shared" id="etf-shared"><caption id="etf-shared-cap">The ${pair.shared.length} securities held by both ${esc(a)} and ${esc(b)}, by the smaller of the two weights (percent of net assets)</caption><thead><tr><th scope="col">Security</th><th scope="col">${esc(a)} ticker</th><th scope="col">${esc(b)} ticker</th><th scope="col">Identifiers</th><th scope="col">Category</th><th scope="col" class="num">${esc(a)} weight</th><th scope="col" class="num">${esc(b)} weight</th><th scope="col" class="num">Minimum</th></tr></thead><tbody>${pair.shared.map(row).join('')}</tbody><tfoot><tr class="etf-total"><th scope="row" colspan="5">Total, ${pair.shared.length} shared securities</th><td class="num" data-total="${esc(a)}">${pct(x.funds[a].stats.shared_bp)}</td><td class="num" data-total="${esc(b)}">${pct(x.funds[b].stats.shared_bp)}</td><td class="num etf-min" data-total="min">${pct(pair.overlap_bp)}</td></tr></tfoot></table></div>`;
}

function topFive(x, pathOf) {
  return `<div class="etf-tops">${FUNDS.map((f) => {
    const fd = x.funds[f];
    return `<div class="etf-top"><h4 id="etf-top-${esc(f.toLowerCase())}">${esc(f)} <span class="dim">(${pct(fd.stats.top_five_bp)} together)</span></h4><ol aria-labelledby="etf-top-${esc(f.toLowerCase())}">${fd.top_five.map((r) => {
      const path = r.profile_key ? pathOf(r.profile_key) : null;
      return `<li><span class="etf-nm">${path ? `<a href="${esc(path)}#etf-holdings">${esc(r.name)}</a>` : esc(r.name)}</span> <span class="num">${pct(r.weight_bp)}</span><span class="dim etf-id">${esc(r.local_ticker)} · ${esc(r.identifier_type)} ${esc(r.identifier)}</span></li>`;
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

// pathOf(key): the company profile of that exact security (a /companies/<slug>/ path), or null.
export function renderEtfOverlap(x, { pathOf = () => null } = {}) {
  const pair = x.pairs[0];
  const [a, b] = pair.funds;
  return `<section id="etf-comparator" class="etf" aria-labelledby="etf-comparator-h"><h2 id="etf-comparator-h">${esc(x.title)} <span class="dim">(${esc(a)} and ${esc(b)})</span></h2>
<p class="etf-scope"><b>Portfolios at the ${esc(longDate(x.as_of))} close.</b> Two US-listed share classes, ${esc(a)} and ${esc(b)}; the UCITS fund with the same BOTZ symbol is excluded. Weights are the issuers' as reported, in percent of net assets: not live, and not a recommendation.</p>
<div class="etf-funds">
${FUNDS.map((f) => fundCard(x, f)).join('\n')}
</div>
<h3 id="etf-overlap">Weighted overlap</h3>
<p class="etf-headline">Weighted overlap: <b data-overlap-bp="${pair.overlap_bp}">${pct(pair.overlap_bp)}</b> of net assets</p>
<p class="key">For every security that both funds hold in the same share class, take the smaller of its two weights; the overlap is the sum of those smaller weights over the ${pair.shared.length} shared securities. It is the part of each fund's net assets invested in the same securities at the same weight in both. Weights are used exactly as reported, never rescaled to 100%; a security held by only one fund adds nothing, and cash, currency, receivables, payables and futures are never matched.</p>
${coverageTable(x)}
<p class="key">${FUNDS.map((f) => `${esc(f)}: ${pct(x.funds[f].stats.shared_bp)} shared and ${pct(x.funds[f].stats.unshared_equity_bp)} unshared equity, ${pct(x.funds[f].stats.excluded_bp)} in cash &amp; other lines${x.funds[f].stats.derivative_bp ? ` (including ${pct(x.funds[f].stats.derivative_bp)} of futures, as the issuer displays it)` : ''}`).join('; ')}. Unresolved equity: 0 bp in both funds; every equity row resolved to a share-class FIGI. Totals are as reported and may differ from 100% by rounding.</p>
<h3 id="etf-shared-h">Shared holdings <span class="dim">(${pair.shared.length})</span></h3>
<p class="key">Matched by identifier only: the exact share-class FIGI that OpenFIGI returns for the ISIN in the ${esc(a)} file and for the SEDOL in the ${esc(b)} file. Each fund's local ticker is shown as the issuer gives it. A company's other share classes, ADRs or local listings are different securities and are never merged.</p>
${sharedTable(x, pathOf)}
<h3 id="etf-top-five">Five largest positions in each fund</h3>
${topFive(x, pathOf)}
<h3 id="etf-categories">Categories</h3>
<dl class="etf-defs">${x.categories.map((c) => `<div><dt>${esc(c.label)}</dt><dd>${esc(c.definition)}</dd></div>`).join('')}</dl>
<p class="key">${esc(x.method.classification)}</p>
${sources(x)}
<p class="key"><b>Method.</b> ${esc(x.method.matching)} ${esc(x.method.excluded)} ${ext(x.method.method_url, 'OpenFIGI API documentation')}. Verified ${esc(x.verified_on)} against the two dated issuer files linked above; only these excerpts and our own totals are published here. The “ETF membership” column of the directory above is a separate, older list from our research.</p>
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
