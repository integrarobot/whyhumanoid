// Commercial offers (Javier, 2 Dec 2026): /offers/ and one permanent page per offer, /offers/<slug>/, from the validated
// public snapshot data/commercial-offers/atlas.json (server/src/offers/). Static HTML, readable without JavaScript:
// filters and the interactive comparison (assets/offers.js, through /v1/offers/compare) only add to what the page
// already shows. No ranking, no checkout, no contact form: every external link goes to the provider or the source.
import { existsSync, readFileSync } from 'node:fs';
import { ACTIVITIES, BILLING_PERIODS, BILLING_UNITS, CHARGE_KINDS, COMMITMENT_KINDS, EVIDENCE_KINDS, INCLUSION, MODALITIES, MODEL_SCOPES, OFFER_STATUS, PARTY_ROLES, PRICE_STATUS, SOURCE_ROLES, SUPPORT_RELATIONS, TAX_BASIS, taskLabel, TERRITORY_BASIS, TERRITORY_REGIONS } from '../server/src/offers/contract.js';
import { currentVersion, offerGaps, offerIndex, offerPath, offerSummary, versionNumber } from '../server/src/offers/service.js';

const root = new URL('../', import.meta.url);
export const OFFERS_FILE = 'data/commercial-offers/atlas.json';
export const OFFERS_PATH = '/offers/';
export const readOffersAtlas = () => (existsSync(new URL(OFFERS_FILE, root)) ? JSON.parse(readFileSync(new URL(OFFERS_FILE, root), 'utf8')) : null);

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const fmtDate = (s) => { if (!s) return ''; const [y, m, d] = String(s).slice(0, 10).split('-').map(Number); return d ? `${d} ${MONTHS[m - 1]} ${y}` : m ? `${MONTHS[m - 1]} ${y}` : String(y); };
const ext = (url, label) => `<a href="${esc(url)}" rel="noopener noreferrer">${esc(label)}</a>`;
const na = (t) => `<span class="na">${esc(t)}</span>`;
const regionName = (t) => TERRITORY_REGIONS[t] ?? t;
let countryNames = null;
const country = (code) => { try { countryNames ??= new Intl.DisplayNames(['en'], { type: 'region' }); return countryNames.of(code) ?? code; } catch { return code; } };
const territoryText = (v) => (v.territories?.length ? v.territories.map((t) => (t.startsWith('region:') ? regionName(t) : country(t))).join(', ') : '');
const money = (n, cur) => `${cur ? `${cur} ` : ''}${Number(n).toLocaleString('en-US', { maximumFractionDigits: 2 })}`;

export function priceText(c) {
  const unit = c.billing_unit && c.billing_unit !== 'not_established' ? ` ${BILLING_UNITS[c.billing_unit]}` : '';
  const period = c.billing_period && !['not_established', 'one_time', 'per_use'].includes(c.billing_period) ? `, billed ${BILLING_PERIODS[c.billing_period]}` : c.billing_period === 'one_time' ? ', one time' : '';
  if (c.price_status === 'fixed') return `${money(c.amount, c.currency)}${unit}${period}`;
  if (c.price_status === 'from') return `From ${money(c.amount, c.currency)}${unit}${period}`;
  if (c.price_status === 'range') return `${money(c.amount, c.currency)} to ${money(c.amount_max, null)}${unit}${period}`;
  return `${PRICE_STATUS[c.price_status]}${c.currency ? ` (currency stated: ${c.currency})` : ''}`;
}
const chargeConditions = (c) => [
  c.unit_definition && `Unit: ${c.unit_definition}`,
  c.included_quantity !== null && `Includes ${c.included_quantity}`,
  c.minimum_billable_quantity !== null && `Minimum billable quantity ${c.minimum_billable_quantity}`,
  c.minimum_charge_amount !== null && `Minimum charge ${money(c.minimum_charge_amount, c.currency)} (a floor, not an extra fee)`,
  c.tier_conditions && `Tiers: ${c.tier_conditions}`,
  TAX_BASIS[c.tax_basis] && c.tax_basis !== 'unknown' ? TAX_BASIS[c.tax_basis] : 'Tax basis not established',
  c.refundable === true && `Refundable${c.refund_conditions ? `: ${c.refund_conditions}` : ''}`,
  c.refundable === false && 'Not refundable',
  c.applies_when && `Applies when: ${c.applies_when}`,
].filter(Boolean);

// The page model: the snapshot index plus site links for references.
export function offersModel(snap, { modelPath = () => null, providerPath = () => null } = {}) {
  const ix = offerIndex(snap);
  const offers = [...ix.offers.keys()].sort().map((id) => {
    const v = currentVersion(ix, id);
    return { id, v, summary: offerSummary(ix, v), path: offerPath(id) };
  });
  return { snap, ix, offers, modelPath, providerPath };
}
export const offersPaths = (m) => (m ? [OFFERS_PATH, ...m.offers.map((o) => o.path)] : []);

const badge = (v) => `<span class="ofr-mode ofr-mode-${esc(v.modality)}">${esc(MODALITIES[v.modality])}</span>`;
const statusBadge = (v) => (v.offer_status === 'provider_advertised' ? '' : `<span class="ofr-status">${esc(OFFER_STATUS[v.offer_status])}</span>`);
function partyText(p) {
  if (!p.recorded) return 'Not recorded';
  return p.party_role.split('+').map((r) => PARTY_ROLES[r] ?? r).join(' + ') + (p.inclusion_status && !p.inclusion_status.split('+').includes('included') ? ` (${p.inclusion_status.split('+').map((s) => INCLUSION[s]?.toLowerCase() ?? s).join(', ')})` : '');
}
function card(m, o) {
  const v = o.v;
  const s = o.summary;
  const price = s.price.status === 'priced' ? 'Prices stated' : s.price.status === 'partly_priced' ? 'Some prices stated' : s.price.status === 'not_priced' ? 'No public price in the sources read' : 'No charge recorded';
  return `<li class="ofr-card" id="${esc(o.id)}" data-offer="${esc(o.id)}" data-task="${esc(v.task_ref ?? '')}" data-modality="${esc(v.modality)}" data-territories="${esc((v.territories ?? []).join(' '))}" data-basis="${esc(v.territory_basis)}" data-provider="${esc(v.provider_ref)}" data-status="${esc(v.offer_status)}">
<div class="ofr-card-head">${badge(v)}${statusBadge(v)}</div>
<h3><a href="${o.path}">${esc(v.title)}</a></h3>
<p class="ofr-provider">${esc(v.provider_name)}</p>
<dl class="ofr-mini">
<div><dt>Task</dt><dd>${esc(taskLabel(v.task_ref) ?? 'Not classified')}</dd></div>
<div><dt>Operation and handoffs</dt><dd>${esc(partyText(s.day_to_day_operation))}</dd></div>
<div><dt>Owns the robots</dt><dd>${esc(partyText(s.asset_ownership))}</dd></div>
<div><dt>Territory</dt><dd>${v.territory_basis === 'not_established' ? na('Not established') : `${esc(territoryText(v))} <span class="dim">(${esc(TERRITORY_BASIS[v.territory_basis].toLowerCase())})</span>`}</dd></div>
<div><dt>Price</dt><dd>${esc(price)}</dd></div>
</dl>
<label class="ofr-pick" hidden><input type="checkbox" name="compare" value="${esc(o.id)}"> Compare</label>
</li>`;
}

// /offers/
function commercialPrecedents(m) {
  const file = new URL('../data/deployments/commercial.json',import.meta.url);
  if (!existsSync(file)) return '';
  const cases = JSON.parse(readFileSync(file,'utf8')).cases;
  const links = [['Spot','Boston Dynamics',['off_boston_dynamics_spot_lease','off_boston_dynamics_spot_purchase']],['Moxi','Diligent Robotics',['off_diligent_moxi_hospital_raas']]];
  return `<details id="offer-precedents"><summary>Compare published offers with field evidence for Spot and Moxi</summary>
  <p>These are model-family examples. A case does not establish that the operator bought this version or paid the advertised rate. Unknown dates and territories need supplier confirmation.</p>
  ${links.map(([model,maker,ids])=>{
    const offers=m.offers.filter(o=>ids.includes(o.id));
    const sites=cases.filter(c=>c.robots.includes(model)&&c.suppliers.includes(maker));
    return `<h3>${esc(maker)} · ${esc(model)}</h3><ul>${offers.map(({path,v})=>`<li><a href="${esc(path)}">${esc(v.title)}</a> · ${esc(v.offer_version_id)} · Territory: ${esc(v.territories.join(', ')||'unknown')} · From ${esc(v.valid_from||'unknown')} to ${esc(v.valid_to||'unknown')}</li>`).join('')}</ul><ul>${sites.map(c=>`<li><a href="${esc(c.path)}">${esc(c.organisations.map(o=>o.name).join(', '))}</a> · ${esc(c.countries.join(', ')||'country unknown')} · Source date: ${esc(c.status_as_of||'unknown')}</li>`).join('')}</ul>`;
  }).join('')}</details>`;
}

export function renderOffersIndex(m) {
  const tasks = [...new Set(m.offers.map((o) => o.v.task_ref).filter(Boolean))].sort();
  const countries = [...new Set(m.offers.flatMap((o) => (o.v.territories ?? []).filter((t) => !t.startsWith('region:'))))].sort((a, b) => country(a).localeCompare(country(b)));
  const providers = [...new Map(m.offers.map((o) => [o.v.provider_ref, o.v.provider_name])).entries()].sort((a, b) => a[1].localeCompare(b[1]));
  const sel = (name, label, opts) => `<label>${esc(label)}<select name="${name}"><option value="">All</option>${opts.map(([v, l]) => `<option value="${esc(v)}">${esc(l)}</option>`).join('')}</select></label>`;
  // Groups with the most offers first (Javier, 2 Dec 2026); ties keep the task order (Array.prototype.sort is stable).
  // The filter dropdown keeps its own alphabetical order.
  const byTask = [...tasks, null].map((t) => [t, m.offers.filter((o) => (t ? o.v.task_ref === t : !o.v.task_ref))]).filter(([, list]) => list.length).sort((a, b) => b[1].length - a[1].length);
  return `<p class="kicker">Commercial offers</p>
<h1>Ways to get robot work done</h1>
<p class="lede">Buy the equipment, rent it, subscribe to robots as a service, or pay a provider for the result: each offer as its sources state it, with its charges, who does what, the territory it claims and what is still unknown. Free to read; not a quotation, an availability check or a recommendation.</p>
<p><a href="/deployments/#deal-model">Model the fee both sides can afford</a> · <a href="/deployments/#commercial-alerts">Look for evidence of customer commitments</a>. Match the territory, version and effective date before using a published price. A quoted tariff need not be the negotiated fee.</p>
${commercialPrecedents(m)}
<section class="ofr-read" aria-labelledby="ofr-read-h"><h2 id="ofr-read-h">How to read an offer</h2>
<ul class="ofr-modes">${['equipment_purchase', 'equipment_rental', 'raas', 'robotized_service'].map((k) => `<li>${badge({ modality: k })}<span>${esc({ equipment_purchase: 'You own the robots; the offer says who maintains them.', equipment_rental: 'You use the robots for an agreed term; ownership and end-of-term options depend on the agreement.', raas: 'A recurring fee for robots and services; who operates them is stated separately.', robotized_service: 'The provider delivers a result with robots; you pay for the result or the service.' }[k])}</span></li>`).join('')}</ul>
<p class="key">Ownership, operation and billing are separate questions: robots as a service does not mean the provider operates them, and an hourly price does not mean a rental. An empty price is unknown, never zero. Territory is what the provider states; a country where a project is documented is not service coverage. Cost comparisons sit next to <a href="/deployments/#economics">deployment economics</a>.</p>
</section>
<form class="ofr-filters" hidden aria-label="Filter offers">
${sel('task', 'Task', tasks.map((t) => [t, taskLabel(t)]))}
${sel('modality', 'How you get it', Object.keys(MODALITIES).filter((k) => m.offers.some((o) => o.v.modality === k)).map((k) => [k, MODALITIES[k]]))}
${sel('territory', 'Country', countries.map((c) => [c, country(c)]))}
${sel('provider', 'Provider', providers)}
<p class="ofr-count" aria-live="polite"></p>
</form>
${byTask.map(([t, list]) => `<section class="ofr-group" aria-labelledby="ofr-task-${esc(t ?? 'other')}"><h2 id="ofr-task-${esc(t ?? 'other')}">${esc(t ? taskLabel(t) : 'Task not classified')} <span class="dim">${list.length} offer${list.length === 1 ? '' : 's'}</span></h2>
<ul class="ofr-cards">${list.map((o) => card(m, o)).join('\n')}</ul></section>`).join('\n')}
<section class="ofr-compare" id="compare" aria-labelledby="ofr-compare-h"><h2 id="ofr-compare-h">Compare offers</h2>
<p class="key">Pick two to four offers above, then state the task, country, period and volume. The comparison keeps three answers apart: whether the hardware fits the task, whether the offer is open to you, and whether the supplier charges can be compared. It shows a supplier charge subtotal only when every offer is complete for your task, period and volume, in one currency and tax basis, with known minimum commitments; that subtotal is what the provider bills, not your total cost. What you keep doing (operating, supervising, charging...) is listed as a cost not modelled, never as zero. There is no winner. Without JavaScript, use <a href="/agents/">the API or the MCP tool compare_offers</a>.</p>
<form class="ofr-compare-form" hidden>
${sel('task', 'Task', tasks.map((t) => [t, taskLabel(t)]))}
<label>Country (ISO code)<input name="territory" maxlength="2" autocomplete="off" pattern="[A-Za-z]{2}"></label>
<label>Period (months)<input name="period_months" type="number" min="1" max="240" inputmode="numeric"></label>
<label>Robots or systems<input name="robots" type="number" min="1" max="10000" inputmode="numeric"></label>
<label>Accepted outputs over the period<input name="output_quantity" type="number" min="1" inputmode="numeric"></label>
<label>Output unit<select name="output_unit"><option value="">None</option><option value="accepted_inspection">Accepted inspections</option><option value="accepted_output">Accepted outputs</option></select></label>
<label>System hours over the period<input name="operating_hours" type="number" min="1" inputmode="numeric"></label>
<label>As of (date)<input name="as_of" type="date"></label>
<button type="submit">Compare selected</button>
<p class="ofr-compare-msg" aria-live="polite"></p>
</form>
<div class="ofr-compare-out"></div>
</section>
<p class="meta">Snapshot of ${esc(fmtDate(m.snap.exported_at))}: ${m.offers.length} offers, ${m.snap.counts.charges} charges, ${m.snap.counts.evidence} source statements. Every offer page lists its sources and the date each was checked. The same data: <code>GET /v1/offers</code>, <code>/v1/offers/compare</code>, the MCP tools <code>find_offers</code>, <code>get_offer</code>, <code>compare_offers</code> and <code>offer_changes</code>, and <a href="/data/commercial-offers/atlas.json">the snapshot</a>.</p>`;
}

// One offer.
export function renderOfferPage(m, o) {
  const { ix } = m;
  const v = o.v;
  const charges = ix.charges.get(v.offer_version_id) ?? [];
  const resp = ix.responsibilities.get(v.offer_version_id) ?? [];
  const evidence = ix.evidence.get(v.offer_version_id) ?? [];
  const history = ix.offers.get(o.id);
  const gaps = offerGaps(ix, v);
  const respById = new Map(resp.map((r) => [r.responsibility_id, r]));
  const providerLink = m.providerPath(v.provider_ref);
  const models = (v.model_refs ?? []).map((r) => { const t = m.modelPath(r); const label = t?.label ?? `${r.kind === 'humanoid' ? 'Humanoid' : 'Robot'} ${r.id}`; return `${t?.path ? `<a href="${t.path}">${esc(label)}</a>` : esc(label)} <span class="dim">${esc(MODEL_SCOPES[r.scope].toLowerCase())}${r.note ? `; ${esc(r.note)}` : ''}</span>`; });
  const fact = (k, val) => (val ? `<div><dt>${esc(k)}</dt><dd>${val}</dd></div>` : '');
  const list = (xs) => (xs?.length ? `<ul class="ofr-list">${xs.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : '');
  const evFor = (type, id) => evidence.filter((e) => e.subject_type === type && e.subject_id === id);
  const evRef = (type, id) => evFor(type, id).map((e) => `<a href="#${esc(e.evidence_id)}" class="ofr-ref">source</a>`).join(' ');
  const activityRows = Object.keys(ACTIVITIES).map((a) => {
    const rows = resp.filter((r) => r.activity === a);
    if (!rows.length) return `<tr><th scope="row">${esc(ACTIVITIES[a])}</th><td colspan="3">${na('Not recorded')}</td></tr>`;
    return rows.map((r) => `<tr><th scope="row">${esc(ACTIVITIES[a])}</th><td>${esc(PARTY_ROLES[r.party_role])}</td><td>${esc(INCLUSION[r.inclusion_status])}${r.scope_notes ? `<br><span class="dim">${esc(r.scope_notes)}</span>` : ''}</td><td>${r.commitment_kind ? `${esc(COMMITMENT_KINDS[r.commitment_kind])}${r.commitment_value !== null ? `: ${esc(r.commitment_value)} ${esc(r.commitment_unit)}` : ''}${r.commitment_conditions ? ` <span class="dim">(${esc(r.commitment_conditions)})</span>` : ''}<br><span class="dim">A promise in the offer, not measured performance.</span>` : ''} ${evRef('responsibility', r.responsibility_id)}</td></tr>`).join('');
  }).join('\n');
  const chargeRows = charges.map((c) => `<tr id="${esc(c.charge_id)}"><th scope="row">${esc(CHARGE_KINDS[c.charge_kind])}<br><span class="dim">${esc(c.description)}</span></th><td>${esc(priceText(c))}</td><td>${chargeConditions(c).map(esc).join('<br>')}${(c.covers_responsibility_ids ?? []).length ? `<br><span class="dim">Covers: ${(c.covers_responsibility_ids).map((id) => esc(ACTIVITIES[respById.get(id)?.activity] ?? id)).join(', ')}</span>` : ''}${c.limitations ? `<br><span class="dim">${esc(c.limitations)}</span>` : ''}</td><td>${evRef('charge', c.charge_id)}</td></tr>`).join('\n');
  const evRows = evidence.map((e) => `<li id="${esc(e.evidence_id)}"><p>${esc(e.claim_text)}</p>
<p class="dim">${esc(SUPPORT_RELATIONS[e.support_relation])} · ${esc(e.subject_type === 'offer' ? 'the offer' : e.subject_type === 'charge' ? `charge: ${CHARGE_KINDS[charges.find((c) => c.charge_id === e.subject_id)?.charge_kind] ?? e.subject_id}` : `responsibility: ${ACTIVITIES[respById.get(e.subject_id)?.activity] ?? e.subject_id}`)}${e.field_name !== '*' ? ` (${esc(e.field_name.replace(/_/g, ' '))})` : ''} · ${esc(EVIDENCE_KINDS[e.evidence_kind])} · ${esc(SOURCE_ROLES[e.source_role])}</p>
<p>${ext(e.source_url, e.source_publisher)}${e.source_locator ? ` <span class="dim">${esc(e.source_locator)}</span>` : ''}${e.source_publication_date ? ` · published ${esc(fmtDate(e.source_publication_date))}` : ''} · checked ${esc(fmtDate(e.checked_at))}</p>
<p class="dim">Scope: ${esc(e.claim_scope)}${e.limitations ? ` · ${esc(e.limitations)}` : ''}${e.supersedes_evidence_id ? ` · replaces an earlier statement` : ''}</p></li>`).join('\n');
  const gapText = { territory_not_established: 'Territory not established', only_project_countries_documented: 'Only countries of documented projects; no stated coverage', hardware_not_disclosed: 'Robot model not disclosed', hardware_not_established: 'Robot model not established', no_charge_recorded: 'No charge recorded', tax_basis_unknown: 'Tax basis not established', not_recorded: 'Not recorded', not_established: 'Not established', not_stated: 'Not stated', publication_time_not_recorded: 'First publication on Why Humanoid? not yet recorded' };
  const gapRows = gaps.map((g) => {
    const [kind, id] = g.field.split(':');
    const label = kind === 'responsibility' ? `Responsibility: ${ACTIVITIES[id]}` : kind === 'charge' ? `Charge: ${CHARGE_KINDS[charges.find((c) => c.charge_id === id)?.charge_kind] ?? id}` : g.field.replace(/_/g, ' ');
    return `<li><b>${esc(label.charAt(0).toUpperCase() + label.slice(1))}</b>: ${esc(gapText[g.reason] ?? (g.reason.startsWith('price_') ? PRICE_STATUS[g.reason.slice(6)] : g.reason.replace(/_/g, ' ')))}</li>`;
  }).join('');
  return `<article class="ofr-page">
<p class="kicker">Commercial offer</p>
<div class="ofr-card-head">${badge(v)}${statusBadge(v)}</div>
<h1>${esc(v.title)}</h1>
<p class="lede">${esc(v.provider_name)}${v.modality_label ? `: ${esc(v.modality_label)}` : ''}. ${esc(taskLabel(v.task_ref) ?? '')}${v.task_description ? `${v.task_ref ? ': ' : ''}${esc(v.task_description)}` : ''}</p>
<p class="ofr-actions">${ext(v.provider_url, `${v.provider_name} website`)}${providerLink ? ` <a href="${providerLink}">Provider on Why Humanoid?</a>` : ''}${v.enquiry_url ? ` ${ext(v.enquiry_url, 'Provider enquiry page')}` : ''}</p>
<section aria-labelledby="ofr-terms-h"><h2 id="ofr-terms-h">The offer</h2>
<dl class="kv">
${fact('How you get it', `${esc(MODALITIES[v.modality])}${v.modality_label ? ` <span class="dim">(the provider says: ${esc(v.modality_label)})</span>` : ''}`)}
${fact('Status', esc(OFFER_STATUS[v.offer_status]))}
${fact('Task described', esc(v.task_description))}
${fact('Task', esc(taskLabel(v.task_ref) ?? 'Not classified'))}
${fact('Sector', esc(v.sector))}
${fact('Environment', esc(v.environment))}
${fact('What is delivered', esc(v.deliverable))}
${fact('Acceptance', v.acceptance_criteria ? esc(v.acceptance_criteria) : ['robotized_service', 'raas'].includes(v.modality) ? na('Not stated') : '')}
${fact('Robots', `${models.length ? models.join('<br>') : esc(MODEL_SCOPES[v.model_scope])}${v.configuration_notes ? `<br><span class="dim">${esc(v.configuration_notes)}</span>` : ''}`)}
${fact('Territory', v.territory_basis === 'not_established' ? na('Not established') : `${esc(territoryText(v))}<br><span class="dim">${esc(TERRITORY_BASIS[v.territory_basis])}</span>`)}
${fact('Who can buy', esc(v.customer_eligibility))}
${fact('Site requirements', list(v.site_requirements))}
${fact('What the customer provides', list(v.customer_inputs))}
${fact('Minimum term', v.minimum_term_months ? `${esc(v.minimum_term_months)} months` : '')}
${fact('Exit terms', esc(v.exit_terms))}
${fact('Ownership terms', esc(v.asset_ownership_terms))}
${fact('Valid', v.valid_from || v.valid_to ? `${v.valid_from ? `from ${esc(fmtDate(v.valid_from))}` : ''}${v.valid_to ? ` to ${esc(fmtDate(v.valid_to))}` : ''}` : '')}
</dl></section>
<section aria-labelledby="ofr-charges-h"><h2 id="ofr-charges-h">Charges</h2>
${charges.length ? `<div class="scroll"><table class="ofr-table"><thead><tr><th scope="col">Charge</th><th scope="col">Price as stated</th><th scope="col">Conditions</th><th scope="col">Source</th></tr></thead><tbody>${chargeRows}</tbody></table></div>` : `<p class="na">No charge recorded.</p>`}
<p class="key">Amounts as the source states them, in its currency; nothing is converted, totalled or completed. A minimum is a floor on what is billed, not another fee; a refundable deposit is not a cost.</p></section>
<section aria-labelledby="ofr-resp-h"><h2 id="ofr-resp-h">Who does what</h2>
<div class="scroll"><table class="ofr-table ofr-matrix"><thead><tr><th scope="col">Activity</th><th scope="col">Party</th><th scope="col">In the offer</th><th scope="col">Commitment and source</th></tr></thead><tbody>${activityRows}</tbody></table></div></section>
<section aria-labelledby="ofr-gaps-h"><h2 id="ofr-gaps-h">Still unknown</h2>${gapRows ? `<ul class="ofr-gaps">${gapRows}</ul>` : '<p>No gap recorded for this offer.</p>'}</section>
<section aria-labelledby="ofr-sources-h"><h2 id="ofr-sources-h">Sources</h2><ol class="ofr-sources">${evRows}</ol></section>
<section aria-labelledby="ofr-history-h"><h2 id="ofr-history-h">Versions</h2><ul class="ofr-list">${history.map((x) => `<li>Version ${versionNumber(x)}: ${esc(OFFER_STATUS[x.offer_status])}, recorded ${esc(fmtDate(x.recorded_at))}; ${x.first_published_at ? `first published on Why Humanoid? ${esc(fmtDate(x.first_published_at))}` : 'first publication on Why Humanoid? not yet recorded'}${x === v ? ' <span class="dim">(shown)</span>' : ''}</li>`).join('')}</ul></section>
<p class="note">${esc(v.limitations)}</p>
<p class="meta">Last checked ${esc(fmtDate(v.last_checked_at))}${v.review_due_at ? `; next review due ${esc(fmtDate(v.review_due_at))}` : ''}. Offer <code>${esc(v.offer_id)}</code>, version <code>${esc(v.offer_version_id)}</code>. What the cited sources state on these dates; not a quotation, an availability check or a recommendation. <a href="${OFFERS_PATH}#compare">Compare it with other offers</a>.</p>
</article>`;
}
