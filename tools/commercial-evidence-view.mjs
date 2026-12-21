// Buyers and orders (21 Dec 2026): /deployments/buyers/, its entry on /deployments/ and the commercial line of each
// reviewed case page. Rendered only from data/deployments/commercial.json (server/src/deployments/commercial.js).
// Complete without JavaScript: assets/commercial-evidence.js only filters and counts what is already in the HTML.
import { OUTCOME_STAGES, PRICE_BASES, outcomeFlags, COMMERCIAL_FILE, COMMERCIAL_PATH, COMMITMENT_ORDER, EVENT_KINDS, MODELS, NO_COMMITMENT, QUANTITY_STAGES, ROLES, SPEAKERS } from '../server/src/deployments/commercial.js';
import { PROGRAM_PHASES } from '../server/src/deployments/programs.js';
import { STATUS_KEYS, STATUS_LABELS } from '../server/src/public/projection.js';
import { dayText } from './deployments-view.mjs';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const human = (v) => { const s = String(v ?? '').replace(/_/g, ' '); return s.charAt(0).toUpperCase() + s.slice(1); };
export const commitmentLabel = (k) => EVENT_KINDS[k]?.label ?? NO_COMMITMENT[k] ?? 'Not established';
const link = (url, label) => (url ? `<a href="${esc(url)}" rel="noopener noreferrer">${esc(label)}</a>` : `${esc(label)} (no link)`);
const speaker = (k) => (k ? SPEAKERS[k] : 'Source type not established');
const CONTRACT = ['order', 'signed_agreement', 'award'];
const commitmentClass = (k) => (CONTRACT.includes(k) ? 'cx-firm' : COMMITMENT_ORDER.includes(k) ? 'cx-soft' : 'cx-none');
const badge = (k) => `<span class="cx-b ${commitmentClass(k)}">${esc(commitmentLabel(k))}</span>`;
const attrs = (o) => Object.entries(o).map(([k, v]) => ` data-${k}="${esc(v)}"`).join('');
const fold = (xs) => [...new Set(xs.filter(Boolean))].join(' | ').toLowerCase();

const quantityHtml = (q) => `<li><b>${esc(q.text)}</b> <span class="cx-q cx-q-${esc(q.stage)}">${esc(QUANTITY_STAGES[q.stage])}</span></li>`;
const sourceHtml = (s) => `${link(s.url, s.publisher)} · ${esc(dayText(s.published))} · ${esc(speaker(s.speaker))}${s.customer_quoted ? ', quoting the buyer' : ''}`;
const evidenceHtml = (e) => `${esc(e.label)} · ${link(e.url, e.publisher ?? 'Source')} · ${e.published ? esc(dayText(e.published)) : 'date not recorded'} · ${esc(speaker(e.speaker))}`;

function eventHtml(e) {
  const facts = [
    e.model ? `<div><dt>Commercial model</dt><dd>${esc(MODELS[e.model])}</dd></div>` : '',
    e.value ? `<div><dt>Value</dt><dd>${esc(e.value.text)}</dd></div>` : '',
    e.terms ? `<div><dt>Terms</dt><dd>${esc(e.terms)}</dd></div>` : '',
  ].join('');
  return `<li id="${esc(e.event_id)}" class="cx-ev cx-ax-${esc(e.axis)}"><p class="cx-ev-h"><b>${esc(EVENT_KINDS[e.kind].label)}</b> ${e.source.published ? `<time datetime="${esc(e.source.published)}">${esc(dayText(e.source.published))}</time>` : 'Undated source'}</p>
<p>${esc(e.statement)}</p>${facts ? `<dl class="dc-kv">${facts}</dl>` : ''}${e.quantities.length ? `<ul class="cx-qs">${e.quantities.map(quantityHtml).join('')}</ul>` : ''}
<p class="dim">Source: ${sourceHtml(e.source)}</p></li>`;
}

function relationshipHtml(r, caseNames) {
  const head = r.events.find((e) => e.event_id === r.commitment.event_id);
  const quantities = r.events.flatMap((e) => e.quantities);
  const values = r.events.filter((e) => e.value);
  const terms = r.events.filter((e) => e.terms);
  const changes = r.events.filter((e) => e.axis === 'change');
  const data = { buyer: fold([r.buyer, ...r.parties.filter((p) => p.role !== 'supplier').map((p) => p.name)]), supplier: fold([r.supplier, ...r.parties.filter((p) => ['supplier', 'prime_contractor'].includes(p.role)).map((p) => p.name)]), status: [...new Set(r.cases.map((c) => c.status))].join(' '), commitment: r.commitment.state, change: r.changes.join(' ') };
  return `<li class="cx-rel" id="${esc(r.relationship_id)}"${attrs(data)}>
<h3 class="dc-h"><a href="#${esc(r.relationship_id)}">${esc(r.buyer)}${r.context === 'own_operations' ? '' : ` <span class="dim">and</span> ${esc(r.supplier)}`}</a></h3>
<div class="cx-axes">
<div><h4>Commitment</h4><p>${badge(r.commitment.state)}</p>${head ? `<p class="dim">${sourceHtml(head.source)}</p>` : `<p class="dim">${r.commitment.state === 'own_operations' ? 'No outside buyer is involved.' : 'The public sources reviewed do not state one.'}</p>`}</div>
<div><h4>Operation</h4><ul class="cx-ops">${r.cases.map((c) => `<li><span class="st ${esc(c.status)}">${esc(c.status_detail)}</span> <a href="${esc(c.path)}">${esc(caseNames.get(c.case_id))}</a>${c.outside_programme ? ' (separate case outside the listed programme)' : ''} <span class="dim cx-when">${c.status_as_of ? esc(dayText(c.status_as_of)) : 'source date unknown'}</span></li>`).join('')}</ul></div>
<div><h4>What changed</h4>${changes.length ? `<ul class="cx-ops">${changes.map((e) => `<li><a href="#${esc(e.event_id)}">${esc(EVENT_KINDS[e.kind].label)}</a> <span class="dim">${esc(dayText(e.source.published))}</span></li>`).join('')}</ul>` : '<p class="dim">No extension, renewal, closure or replacement found.</p>'}</div>
</div>
<dl class="dc-kv cx-facts">
<div><dt>Robots</dt><dd>${quantities.length ? `<ul class="cx-qs">${quantities.map(quantityHtml).join('')}</ul>` : 'Number not stated'}</dd></div>
<div><dt>Value</dt><dd>${values.length ? values.map((e) => esc(e.value.text)).join('; ') : 'Not stated'}</dd></div>
<div><dt>Terms</dt><dd>${terms.length ? terms.map((e) => esc(e.terms)).join(' ') : 'Not stated'}</dd></div>
<div><dt>Who does what</dt><dd>${r.parties.map((p) => `${esc(p.name)} <span class="dim">(${esc(ROLES[p.role].charAt(0).toLowerCase() + ROLES[p.role].slice(1))})</span>`).join('<br>')}</dd></div>
</dl>
<dl class="cx-proof"><div><dt>Strongest evidence from the buyer</dt><dd>${r.strongest_customer_evidence ? evidenceHtml(r.strongest_customer_evidence) : 'No public statement by the buyer in the case records.'}</dd></div><div><dt>Latest report</dt><dd>${r.latest_report ? evidenceHtml(r.latest_report) : 'No dated report.'}</dd></div></dl>
<details class="dc-more"><summary>Evidence, gaps and next checks</summary>
${r.events.length ? `<h4>Reviewed statements</h4><ol class="cx-evs">${r.events.map(eventHtml).join('')}</ol>` : '<p>No commercial statement could be confirmed for this relationship yet. The case records are listed below.</p>'}
${r.programme_markers.length ? `<h4>Programme history</h4><ul class="cx-prog">${r.programme_markers.map((m) => `<li><b>${esc(PROGRAM_PHASES[m.phase])}</b> · ${m.evidence.map((e) => `${link(e.url, e.publisher ?? 'Source')}, ${e.published ? esc(dayText(e.published)) : 'undated'}`).join('; ')}</li>`).join('')}</ul><p><a href="/deployments/#${esc(r.programme_id)}">Open this programme in the progress matrix</a></p>` : ''}
<h4>Still to verify</h4><ul>${r.gaps.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>
<h4>Next checks</h4><ul>${r.next_checks.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></details>
</li>`;
}

const orgNames = (c) => c.organisations.map((o) => o.name).filter(Boolean).join(' / ') || 'Organisation not recorded';
const robotNames = (c) => [...new Set([c.suppliers.join(', '), c.robots.join(', ')].filter(Boolean))].join(' ') || 'Robot not recorded';
const proof = { result: 'Result reported', reason: 'Reason given', buyer: 'Buyer or operator account', amount: 'Amount disclosed' };
function outcomeHtml(o) {
  if (!o) return '';
  const row = (label, value) => `<div><dt>${esc(label)}</dt><dd>${esc(value)}</dd></div>`;
  return `<div class="cx-out">
<p><b>${esc(OUTCOME_STAGES[o.stage])}</b> · ${esc(o.after)}</p>
<dl>${row('Customer outcome', o.result || 'No specific result located.')}${row(PRICE_BASES[o.price_type], o.price || 'No customer price verified.')}${row('Decision', o.reason || 'No reason for expansion or exit established.')}</dl>
<p class="dim">Main account · ${esc(speaker(o.support))} · Checked ${dayText(o.checked_on)}</p>
<p class="cx-sources">${o.sources.map(s => link(s.url, s.publisher) + ' · ' + esc(dayText(s.date))).join(' / ')}</p></div>`;
}
function caseHtml(c, rel) {
  const slug = c.path.split('/')[2];
  const data = { relationship: rel?.relationship_id || '', stage: c.outcome?.stage || '', price: c.outcome?.price_type || '', evidence: outcomeFlags(c.outcome).join(' '), buyer: fold([...c.organisations.map((o) => o.name), rel?.buyer]), supplier: fold([...c.suppliers, rel?.supplier]), status: c.status, commitment: c.commitment, change: c.changes.join(' ') };
  return `<li class="cx-case" id="case-${esc(slug)}"${attrs(data)}><p class="cx-c-n"><a href="${esc(c.path)}">${esc(orgNames(c))}</a><span class="dim">${esc(robotNames(c))}${c.countries.length ? ` · ${esc(c.countries.join(', '))}` : ''}</span></p>
<p><span class="cx-l">Operation</span> <span class="st ${esc(c.status)}">${esc(c.status_detail)}</span> <span class="dim cx-when">${c.status_as_of ? esc(dayText(c.status_as_of)) : 'source date unknown'}</span></p>
<p><span class="cx-l">Commitment</span> ${badge(c.commitment)}${rel ? ` <a href="#${esc(rel.relationship_id)}">Evidence</a>` : ''}${c.changes.length ? ` <span class="dim">${esc(c.changes.map((k) => EVENT_KINDS[k].label).join(', '))}</span>` : ''}</p>${outcomeHtml(c.outcome)}</li>`;
}

const changeKeys = Object.keys(EVENT_KINDS).filter((k) => EVENT_KINDS[k].axis === 'change');
export function renderCommercialPage(s) {
  const relById = new Map(s.relationships.map((r) => [r.relationship_id, r]));
  const caseNames = new Map(s.cases.map((c) => [c.case_id, `${orgNames(c)} · ${c.robots.join(', ') || 'robot not recorded'}`]));
  // Same buyer and robot at several sites: the public case address tells them apart.
  const dup = new Map(); for (const n of caseNames.values()) dup.set(n, (dup.get(n) ?? 0) + 1);
  for (const c of s.cases) if (dup.get(caseNames.get(c.case_id)) > 1) caseNames.set(c.case_id, `${caseNames.get(c.case_id)} (${c.path.split('/')[2]})`);
  const cases = [...s.cases].sort((a, b) => orgNames(a).localeCompare(orgNames(b), 'en') || a.case_id.localeCompare(b.case_id));
  const contracts = CONTRACT.reduce((n, k) => n + s.counts.commitment[k], 0);
  const tally = (xs, k) => xs.filter((c) => c === k).length;
  const states = [...COMMITMENT_ORDER, ...Object.keys(NO_COMMITMENT)];
  const names = (f) => [...new Set([...s.cases.flatMap(f)].filter(Boolean))].sort((a, b) => a.localeCompare(b, 'en')).map((x) => `<option value="${esc(x)}"></option>`).join('');
  const opt = (k, l, n) => `<option value="${esc(k)}">${esc(l)} (${n})</option>`;
  const outcomes = s.cases.map(c => c.outcome).filter(Boolean);
  const choices = (labels, key) => Object.entries(labels).map(([k,l]) => opt(k,l,outcomes.filter(o => key ? o[key] === k : outcomeFlags(o).includes(k)).length)).join('');
  return `<p class="kicker">Deployments</p>
<h1>Buyers and orders</h1>
<p class="lede">See who has committed to using robots, what they agreed, and whether the robots are working. Search all ${s.counts.cases} public cases, or read the ${s.counts.relationships} buyer and supplier relationships reviewed so far.</p>
<ul class="cx-score"><li><b>${contracts}</b><span>relationships with a contract, order or award stated</span></li><li><b>${s.counts.changes.extension}</b><span>with an extension reported</span></li><li><b>${s.counts.changes.planned_expansion}</b><span>with an expansion plan reported</span></li><li><b>${s.relationships.filter(r => r.changes.includes('renewal') || r.changes.includes('repeat_purchase')).length}</b><span>with a renewal or repeat purchase stated by the buyer</span></li></ul>
<p class="key">Groups can overlap. A relationship may describe a trial, internal use or an unnamed customer group. A reported contract can cover services or capacity. It does not by itself establish a robot sale. Letters of intent, targets and “up to” figures are not orders, and robot numbers are never added together. Some contracts are known only from the supplier. Reviewed ${esc(dayText(s.reviewed_on))}.</p>
<nav class="views dc-jump" aria-label="On this page"><a href="#outcomes">Pilot outcomes</a><a href="#relationships">Relationships</a><a href="#all-cases">All ${s.counts.cases} cases</a><a href="#supplier-totals">Supplier totals</a><a href="#reading">How to read this</a></nav>
<section class="cx-overview" id="outcomes" aria-labelledby="outcomes-heading">
<h2 id="outcomes-heading">What happened after the pilot?</h2>
<p>Follow the last reported step in ${outcomes.length} cases, including announcements and internal projects. A trial can finish successfully without a rollout. Silence leaves the outcome open.</p>
<ul class="cx-score">${[['result','with a reported result'],['reason','with a stated reason for a decision'],['amount','with a monetary figure of any kind']].map(([key,label]) => `<li><b>${outcomes.filter(o => outcomeFlags(o).includes(key)).length}</b><span>${label}</span></li>`).join('')}<li><b>${outcomes.filter(o => o.price_type === 'paid').length}</b><span>with a reported payment</span></li></ul>
<details class="dc-more"><summary>How to read the money · three examples</summary>
<div class="cx-money"><div><h3>Digit v5 · model</h3><p>Agility modelled $8,500 a month including software and maintenance, plus about $25,000 to deploy a unit. That works out to $127,000 for the first 12 months. A customer’s negotiated rate may differ.</p><a href="https://www.sec.gov/Archives/edgar/data/2074973/000121390026090791/filename1.htm">Digit v5 assumptions, p. 132</a></div>
<div><h3>Walmart · commitment</h3><p>Symbotic disclosed about $6 billion in additional spending commitments across sites and years, including development. This figure cannot tell us what one installation cost.</p><a href="https://www.sec.gov/Archives/edgar/data/1837240/000119312526437874/d182210d8k.htm">Symbotic filing</a></div>
<div><h3>Kroger · exit</h3><p>Kroger reported a cash termination payment of about $350 million to Ocado covering closures and a cancellation. It is a single network charge. The share for each centre is unknown.</p><a href="https://www.sec.gov/Archives/edgar/data/56873/000110465926037723/kr-20260131x10k.htm">Kroger annual report, note 19</a></div></div>
<p><a href="/deployments/#deal-model">Model a project with your own assumptions</a></p></details>
<p class="links"><a href="?stage=expanded#outcomes">Use expanded</a> <a href="?stage=ended#outcomes">Phase ended</a> <a href="?evidence=reason#outcomes">Reasons given</a> <a href="?evidence=amount#outcomes">Reported amounts</a></p>
<p class="dim">The catalogue status and follow-up may refer to different dates. Only “Payment reported” identifies money paid. Contract values, estimates and quoted rates have different meanings. One agreement may cover multiple cases. Adding amounts across cases can double-count a single agreement. These counts cannot establish a conversion rate.</p>
</section>
<form class="dc-filters" id="cx-filters" hidden role="search" aria-label="Filter buyers and orders">
<label class="dcf"><span>Buyer or operator</span><input type="search" name="buyer" list="cx-buyers" autocomplete="off" placeholder="e.g. GXO"></label>
<label class="dcf"><span>Supplier</span><input type="search" name="supplier" list="cx-suppliers" autocomplete="off" placeholder="e.g. Agility"></label>
<label class="dcf"><span>Operation</span><select name="status"><option value="">Any status</option>${STATUS_KEYS.map((k) => opt(k, STATUS_LABELS[k], tally(s.cases.map((c) => c.status), k))).join('')}</select></label>
<label class="dcf"><span>Commitment</span><select name="commitment"><option value="">Any commitment</option>${states.map((k) => opt(k, commitmentLabel(k), tally(s.cases.map((c) => c.commitment), k))).join('')}</select></label>
<label class="dcf"><span>What changed</span><select name="change"><option value="">Any change</option>${changeKeys.map((k) => opt(k, EVENT_KINDS[k].label, s.cases.filter((c) => c.changes.includes(k)).length)).join('')}</select></label>
<label class="dcf"><span>Follow-up</span><select name="stage"><option value="">All stages</option>${choices(OUTCOME_STAGES,'stage')}</select></label>
<label class="dcf"><span>Price basis</span><select name="price"><option value="">Any basis</option>${choices(PRICE_BASES,'price_type')}</select></label>
<label class="dcf"><span>Evidence</span><select name="evidence"><option value="">Any evidence</option>${choices(proof)}</select></label>
<button type="reset" class="dcf-clear">Clear</button><p class="dcf-count" id="cx-count" role="status" aria-live="polite"></p>
<datalist id="cx-buyers">${names((c) => c.organisations.map((o) => o.name))}</datalist><datalist id="cx-suppliers">${names((c) => c.suppliers)}</datalist></form>
<section id="all-cases" aria-labelledby="all-cases-h"><h2 id="all-cases-h">All ${s.counts.cases} public cases</h2><p>“Not reviewed” means we have not checked the commercial terms of that case yet. It does not mean there is no contract.</p>
<ol class="cx-cases">${cases.map((c) => caseHtml(c, relById.get(c.relationship_id))).join('\n')}</ol><p class="empty" id="cx-cases-empty" hidden>No case matches every filter. Clear a filter to see more.</p></section>
<section id="relationships" aria-labelledby="relationships-h"><h2 id="relationships-h">Reviewed relationships</h2>
<ol class="cx-rels">${s.relationships.map((r) => relationshipHtml(r, caseNames)).join('\n')}</ol><p class="empty" id="cx-rels-empty" hidden>No reviewed relationship matches. The case list above may still have results.</p></section>
<section id="supplier-totals" aria-labelledby="supplier-totals-h"><h2 id="supplier-totals-h">Supplier totals without named buyers</h2><p>These company-wide figures are kept apart because they cannot be matched to a customer.</p><ul>${s.supplier_statements.map((x) => `<li id="${esc(x.statement_id)}">${esc(x.statement)} ${esc(x.limitation)} <span class="dim">${sourceHtml(x.source)}</span></li>`).join('')}</ul></section>
<section id="reading" aria-labelledby="reading-h"><h2 id="reading-h">How to read this</h2><p><b>Commitment</b> is what the parties say they agreed. <b>Operation</b> is the latest reported status of each case. A signed contract does not show that robots are working, and working robots do not show that anyone bought them.</p><p><b>Extension</b> means that more sites or a larger scale are reported. <b>Expansion planned</b> means that nothing is reported there yet. A renewal or repeat purchase is recorded only when the buyer says so. A closed pilot is not necessarily a failure.</p><p>Each statement keeps its publication date and who made it. The strongest evidence from the buyer may be older than the latest report, so both are shown. We have not checked contracts or sites ourselves.</p><p>Download the <a href="/${COMMERCIAL_FILE}">same reviewed data as JSON</a>.</p></section>`;
}

export function renderCommercialEntry(s) {
  const contracts = CONTRACT.reduce((n, k) => n + s.counts.commitment[k], 0);
  return `<section class="cx-entry" id="buyers" aria-labelledby="buyers-h"><h2 id="buyers-h">Buyers and orders</h2><p>Find out which companies have signed for robots, which are still planning, and what happened next. ${contracts} of ${s.counts.relationships} reviewed relationships have a contract, order or award stated.</p><p class="links"><a href="${COMMERCIAL_PATH}#outcomes">Pilot outcomes, prices and decisions</a><a href="${COMMERCIAL_PATH}">Search buyers, suppliers and orders</a><a href="${COMMERCIAL_PATH}?commitment=letter_of_intent">Letters of intent</a><a href="${COMMERCIAL_PATH}?change=extension">Extensions</a></p></section>`;
}

// One line for a reviewed case page, inside its public summary list. A case without a review keeps its page unchanged.
export function commercialCaseLine(s, caseId) {
  const c = s.cases.find((x) => x.case_id === caseId);
  if (!c?.relationship_id) return '';
  return `<dt>Buyer commitment</dt><dd>${esc(commitmentLabel(c.commitment))}. <a href="${COMMERCIAL_PATH}#${esc(c.relationship_id)}">See the evidence and what is missing</a></dd>${c.outcome ? `<dt>Follow-up</dt><dd>${esc(OUTCOME_STAGES[c.outcome.stage])} · ${esc(c.outcome.after)} <a href="${COMMERCIAL_PATH}#case-${esc(c.path.split('/')[2])}">Review price, result, decision and sources</a></dd>` : ''}\n`;
}
