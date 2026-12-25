// Humanoid Funding Tracker on /investment/#funding-history (tools/funding-tracker.mjs): the scope note, the quarterly
// totals of counted primary cash per currency (bars and an equivalent table), every event in a static table (newest
// first, one anchor per event: #funding-<event_id>), and the categories that are listed but never summed. Static HTML,
// readable without JavaScript; assets/funding-tracker.js adds the filters, the date sort and the drill-down from a bar.
// Styles: assets/investment.css (Funding tracker block). The data for the script is inline (#inv-funding), as for
// #inv-exposure.
import {
  EMPTY_MESSAGE, EVENT_TYPES, QUALIFIER_LABEL, STATUSES, STATUS_LABEL, TYPE_LABEL, VALUATION_LABEL,
  dateKey, eventDate, excludedGroups, exclusionReason, quarterLabel, quarterlyTotals, sortEvents, totalsCurrencies,
} from './funding-tracker.mjs';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const na = (t) => `<span class="na">${esc(t)}</span>`;
const num = (n) => new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 }).format(n);
export const money = (amount, currency, qualifier = 'exact') => [QUALIFIER_LABEL[qualifier] ?? '', currency, num(amount)].filter(Boolean).join(' ');
export const anchorOf = (id) => `funding-${id}`;
// Dates are shown exactly as stored: a day, a month (YYYY-MM) or a quarter (YYYY Qn); never an invented day.
const dateText = (d) => (/^\d{4}-Q[1-4]$/.test(d) ? quarterLabel(d) : d);

function amountCell(e) {
  const reason = exclusionReason(e);
  const status = reason ? `<span class="fund-not">Not counted: ${esc(reason)}</span>` : '<span class="pill fund-counted">Counted in primary cash</span>';
  const wording = e.amount_text ? `<span class="dim fund-src-text">Source: “${esc(e.amount_text)}”</span>` : '';
  if (e.amount === null) return `${na('Not disclosed')}${wording}${status}`;
  const basis = e.amount_basis === 'incremental' ? 'incremental' : e.amount_basis === 'cumulative' ? 'cumulative (round total to date)' : 'basis not stated';
  return `<span class="fund-amt">${esc(money(e.amount, e.currency, e.amount_qualifier))}</span><span class="dim">${esc(basis)}</span>${wording}${status}`;
}
function valuationCell(v) {
  if (!v) return na('Not stated');
  const fig = v.amount === null ? 'Amount not disclosed' : `${v.basis ? `${VALUATION_LABEL[v.basis]} ` : ''}${money(v.amount, v.currency)}`;
  return `<span class="fund-ctx">Context, not counted</span><span>${esc(fig)}</span>${v.text ? `<span class="dim fund-src-text">“${esc(v.text)}”</span>` : ''}`;
}
function investorsCell(list) {
  if (!list.length) return na('None named in the sources');
  const group = (label, xs) => (xs.length ? `<span>${label ? `<b>${label}:</b> ` : ''}${xs.map((i) => esc(i.name)).join('; ')}</span>` : '');
  return [group('Lead', list.filter((i) => i.role === 'lead')), group('Participants', list.filter((i) => i.role === 'participant')), group(list.some((i) => i.role) ? 'Role not stated' : '', list.filter((i) => !i.role))].filter(Boolean).join('');
}
function sourcesCell(sources) {
  return `<ol class="fund-sources">${sources.map((s, k) => `<li${k === 0 ? ' class="primary"' : ''}><a href="${esc(s.url)}" rel="noopener noreferrer">${esc(s.title ?? s.publisher)} ↗</a><span class="dim">${esc([s.title ? s.publisher : null, s.published_on, s.locator].filter(Boolean).join(' · '))}${k === 0 && sources.length > 1 ? ' · primary document' : ''}</span></li>`).join('')}</ol>`;
}
function notesCell(e) {
  const parts = [];
  if (e.notes) parts.push(`<span>${esc(e.notes)}</span>`);
  if (e.related_paths.length) parts.push(`<span class="fund-related">Related: ${e.related_paths.map((p) => `<a href="${esc(p)}">${esc(p)}</a>`).join(' ')}</span>`);
  parts.push(`<span class="dim">Reviewed ${esc(e.reviewed_on)}</span>`);
  return parts.join('');
}
function makerCell(x, e) {
  const iss = x.issuers[e.issuer_id];
  return `${iss.company_path ? `<a href="${esc(iss.company_path)}">${esc(iss.name)}</a>` : `<span>${esc(iss.name)}</span>`}${iss.catalogue_path ? `<a class="dim fund-cat" href="${esc(iss.catalogue_path)}">Catalogue entry</a>` : ''}`;
}
function dateCell(e) {
  const both = [e.announced_on && `Announced ${dateText(e.announced_on)}`, e.closed_on && `Closed ${dateText(e.closed_on)}`].filter(Boolean).join(' · ');
  const miles = e.milestones.map((m) => `<span class="fund-mile">${esc(m.label)}: ${esc(dateText(m.date))}</span>`).join('');
  return `<a class="fund-date" href="#${esc(anchorOf(e.event_id))}">${esc(dateText(eventDate(e)))}</a><span class="dim">${esc(both)}${e.date_precision === 'day' ? '' : ` (${esc(e.date_precision)} precision)`}</span><span class="dim fund-basis">${esc(e.date_basis)}</span>${miles}`;
}
function eventRow(x, e) {
  const attrs = { currency: e.currency ?? "", round: e.stage_label ?? "", investor: JSON.stringify(e.investors.map(i => i.name)), event: e.event_id, issuer: e.issuer_id, type: e.event_type, status: e.status, date: dateKey(eventDate(e)) };
  return `<tr id="${esc(anchorOf(e.event_id))}" ${Object.entries(attrs).map(([k, v]) => `data-${k}="${esc(v)}"`).join(' ')}><td>${dateCell(e)}</td><td>${makerCell(x, e)}</td><td><span>${esc(TYPE_LABEL[e.event_type])}</span>${e.stage_label ? `<span class="dim">${esc(e.stage_label)}</span>` : ''}</td><td><span class="pill fund-st-${esc(e.status)}">${esc(STATUS_LABEL[e.status])}</span></td><td>${amountCell(e)}</td><td>${valuationCell(e.valuation)}</td><td>${investorsCell(e.investors)}</td><td>${sourcesCell(e.sources)}</td><td>${notesCell(e)}</td></tr>`;
}

const options = (pairs, all) => `<option value="">${esc(all)}</option>${pairs.map(([v, l]) => `<option value="${esc(v)}">${esc(l)}</option>`).join('')}`;

// The data the script needs for the drill-down, inline in the page (no request).
export function fundingSummary(x) {
  return { events: x.events.length, totals: quarterlyTotals(x).map((t) => ({ key: t.key, currency: t.currency, quarter: t.quarter, events: t.events })) };
}
export const fundingSummaryJson = (x) => JSON.stringify(fundingSummary(x)).replace(/</g, '\\u003c');

function chartHtml(x, totals) {
  if (!x.events.length) return `<p class="fund-empty" role="status">${esc(EMPTY_MESSAGE)}</p>`;
  if (!totals.length) return '<p class="fund-empty">No event in this selection meets the counting rule, so there is no total to chart. Every event is listed below.</p>';
  return `<div class="fund-chart">${totalsCurrencies(totals).map((cur) => {
    const series = totals.filter((t) => t.currency === cur);
    const max = Math.max(...series.map((t) => t.total));
    return `<div class="fund-series"><h4 id="fund-series-${esc(cur.toLowerCase())}">${esc(cur)} <span class="dim">(own scale)</span></h4><ol class="fund-bars" aria-labelledby="fund-series-${esc(cur.toLowerCase())}">${series.map((t) => `<li><a class="fund-bar" href="#funding-q-${esc(t.key)}" data-q="${esc(t.key)}"><span class="fund-bar-q">${esc(t.quarter)}</span><span class="fund-bar-track" aria-hidden="true"><span class="fund-bar-fill" style="width:${Math.max(2, Math.round((t.total / max) * 1000) / 10)}%"></span></span><span class="fund-bar-v">${esc(money(t.total, t.currency, t.at_least ? 'at_least' : 'exact'))}</span><span class="fund-bar-n">${t.events.length} ${t.events.length === 1 ? 'event' : 'events'}</span></a></li>`).join('')}</ol></div>`;
  }).join('')}</div>`;
}
function totalsTable(x, totals) {
  const body = !x.events.length || !totals.length
    ? `<tr><td colspan="4">${esc(!x.events.length ? EMPTY_MESSAGE : 'No counted event yet.')}</td></tr>`
    : totals.map((t) => `<tr id="funding-q-${esc(t.key)}"><th scope="row">${esc(t.quarter)}</th><td>${esc(t.currency)}</td><td>${esc(money(t.total, t.currency, t.at_least ? 'at_least' : 'exact'))}</td><td><ul class="fund-ids">${t.events.map((id) => `<li><a href="#${esc(anchorOf(id))}">${esc(id)}</a></li>`).join('')}</ul></td></tr>`).join('');
  return `<div class="scroll"><table class="dir fund-totals"><caption>Counted primary cash by quarter and currency, with the events that make up each total</caption><thead><tr><th scope="col">Quarter</th><th scope="col">Currency</th><th scope="col">Total counted</th><th scope="col">Contributing events</th></tr></thead><tbody>${body}</tbody></table></div>`;
}
function excludedHtml(x) {
  if (!x.events.length) return `<p class="fund-empty">${esc(EMPTY_MESSAGE)}</p>`;
  const groups = excludedGroups(x);
  if (!groups.length) return '<p class="key">Every event in this selection is counted.</p>';
  return groups.map((g) => `<h4>${esc(g.label)} <span class="dim">(${g.events.length})</span></h4><ul class="fund-excluded">${g.events.map((e) => `<li><a href="#${esc(anchorOf(e.event_id))}">${esc(x.issuers[e.issuer_id].name)}, ${esc(dateText(eventDate(e)))}</a>: ${e.amount === null ? 'amount not disclosed' : esc(money(e.amount, e.currency, e.amount_qualifier))}${e.stage_label ? ` <span class="dim">${esc(e.stage_label)}</span>` : ''} <span class="dim">· ${esc(STATUS_LABEL[e.status])} · ${esc(exclusionReason(e))}</span></li>`).join('')}</ul>`).join('');
}

export function renderFundingTracker(x) {
  const events = sortEvents(x.events);
  const totals = quarterlyTotals(x);
  const n = events.length;
  const choices = values => [...new Set(values.filter(Boolean))].sort().map(v => [v,v]);
  const makers = [...new Set(events.map((e) => e.issuer_id))].map((id) => [id, x.issuers[id].name]).sort((a, b) => a[1].localeCompare(b[1]));
  const types = EVENT_TYPES.filter((t) => events.some((e) => e.event_type === t)).map((t) => [t, TYPE_LABEL[t]]);
  const statuses = STATUSES.filter((s) => events.some((e) => e.status === s)).map((s) => [s, STATUS_LABEL[s]]);
  const rows = n ? events.map((e) => eventRow(x, e)).join('') : `<tr class="fund-empty-row"><td colspan="9">${esc(EMPTY_MESSAGE)}</td></tr>`;
  return `<section id="funding-history" class="fund" aria-labelledby="funding-history-h"><h2 id="funding-history-h">${esc(x.title)} <span class="dim">(${n} ${n === 1 ? 'event' : 'events'})</span></h2>
<p class="fund-scope"><b>Scope:</b> ${esc(x.scope_note)}</p>
<ul class="readkey">
<li>Each event as its dated sources state it. Statuses are as publicly verified on the review date${x.reviewed_on ? ` (${esc(x.reviewed_on)})` : ''}; an announcement is not a closing.</li>
<li>Amounts stay in their original currency with the source's qualifier (exact, at least, up to, approximately) and basis (incremental or cumulative), never converted. “Not disclosed” means the sources give no amount: it is never zero.</li>
<li>Valuations are context only and never enter a total. Commitments, estimates, secondary sales, debt, grants and public contributions, IPOs, de-SPAC transactions and acquisitions are listed apart, never summed into primary cash.</li>
</ul>
<h3 id="funding-quarterly">Counted primary cash by quarter</h3>
<p class="key">One series per currency, each on its own scale; currencies are never converted or added together. A quarter is taken from the closing date when the sources give one, otherwise from the announcement date. Only closed, incremental primary equity with an exact or minimum amount counts: each verified cash tranche counts once, and cumulative updates that restate a round are excluded. A total that includes a minimum reads “at least”. A quarter without a bar has no counted event in this selection, which does not mean no funding. Select a bar to see the events behind it.</p>
${chartHtml(x, totals)}
${totalsTable(x, totals)}
<h3 id="funding-events">Events <span class="dim">(newest first)</span></h3>
<form class="inv-filters fund-filters" aria-label="Filter funding events" hidden>
<label>Round<select name="round">${options(choices(events.map(e => e.stage_label)), 'All stages')}</select></label>
<label>Investor<select name="investor">${options(choices(events.flatMap(e => e.investors.map(i => i.name))), 'All named investors')}</select></label>
<label>Currency<select name="currency">${options(choices(events.map(e => e.currency)), 'All currencies')}</select></label>
<label>Maker<select name="issuer">${options(makers, 'All makers')}</select></label>
<label>Type<select name="type">${options(types, 'All types')}</select></label>
<label>Status<select name="status">${options(statuses, 'All statuses')}</select></label>
<span><button type="reset">Clear filters</button></span>
</form>
<p class="inv-bar"><span id="fund-count" aria-live="polite"></span><span class="fund-drill" id="fund-drill" tabindex="-1" hidden><span id="fund-drill-text"></span> <button type="button" id="fund-drill-clear">Show all events</button></span></p>
<div class="scroll fund-scroll"><table class="dir fund-table" id="fund-events"><caption class="fund-caption">Funding events, newest first by closing date (announcement date when no closing date is given)</caption><thead><tr><th scope="col" data-sort="date" aria-sort="descending">Date</th><th scope="col">Maker</th><th scope="col">Type and stage</th><th scope="col">Status</th><th scope="col">Amount, as stated</th><th scope="col">Valuation (context)</th><th scope="col">Named investors</th><th scope="col">Sources</th><th scope="col">Notes</th></tr></thead><tbody>${rows}</tbody></table></div>
<h3 id="funding-excluded">Listed, never summed</h3>
<p class="key">Events outside the counting rule, by category, each with the reason it is not in the totals.</p>
${excludedHtml(x)}
<script type="application/json" id="inv-funding">${fundingSummaryJson(x)}</script>
</section>`;
}
