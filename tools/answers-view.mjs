// Answers (Javier, 7 Dec 2026): HTML pages and Markdown copies of the answer model (tools/answers-model.mjs). Every
// sentence that carries a number reads it from the model; the prose here explains scope, never counts by hand. Pages
// are complete without JavaScript; the only script is the citation component's (assets/citation.js).
import { ACTIVITY_LABELS, ANSWERS_PATH, CASE_STATUS, COMPONENTS, COMPONENT_STATUS, EDITIONS, KEY_ACTIVITIES, LEDGER_HISTORY, LISTING_SPAIN, MODALITIES, PARTY_LABELS, ROBOT_REASONS, SCOPE_LABELS, SPAIN_BASIS } from './answers-model.mjs';
import { mdText, renderCitation } from './citation-view.mjs';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const ext = (u, label) => (u ? `<a href="${esc(u)}" rel="noopener noreferrer">${esc(label)}</a>` : esc(label));
const int = (path, label) => (path ? `<a href="${esc(path)}">${esc(label)}</a>` : esc(label));
const na = (t = 'Not stated') => `<span class="na">${esc(t)}</span>`;
const pl = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const ACTIONS = { buy: 'Buy', request_quote: 'Request a quote', reserve: 'Reserve', contact_sales: 'Contact sales', check_availability: 'Check availability' };
const rangeText = (r) => (r ? (r.from === r.to ? r.from : `${r.from} to ${r.to}`) : 'not recorded');
const table = (head, rows) => `<div class="scroll"><table><thead><tr>${head.map((h) => `<th scope="col">${esc(h)}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table></div>`;
const tr = (cells) => `<tr>${cells.map((c) => `<td>${c}</td>`).join('')}</tr>`;
const ul = (items) => `<ul>${items.map((i) => `<li>${i}</li>`).join('')}</ul>`;

export const answerTitle = (a) => `${a.question} · whyhumanoid`;

function inputsTable(a, m) {
  return `<section id="dates"><h2>Dates and inputs</h2>
<p class="key">Three kinds of date, kept apart: each input’s export or snapshot date; the date a record or listing was last checked by a reviewer (shown beside it); and this answer’s editorial review. Building the page does not re-verify any source.</p>
${table(['Input', 'Date', 'Meaning'], [
    ...a.inputs.map((i) => tr([esc(i.label), esc(i.date ?? 'not recorded'), esc(i.meaning)])),
    tr(['Answer text', esc(a.reviewed_at), `editorial review by ${esc(a.reviewer)}`]),
    tr(['Answer snapshot', `<code>${esc(m.snapshot_id)}</code>`, 'identifier of this build of all five answers (a content hash, not an archive)']),
  ])}</section>`;
}
const derivation = (a) => `<section id="method"><h2>How this answer is derived</h2>${ul(a.filters.map(esc))}<p class="key">Records are claims as their sources state them, not facts verified by Why Humanoid?. Download the same answer as <a href="${esc(a.markdown)}">Markdown</a> or all answers as <a href="/data/answers/answers.json">JSON</a>.</p></section>`;

// ---------- 1. price ----------
function priceBody(a) {
  const keys = Object.keys(COMPONENTS);
  const cell = (c) => (c.status === 'not_stated' ? na() : `<b>${esc(COMPONENT_STATUS[c.status])}</b>${c.excerpt ? `<br><q>${esc(c.excerpt)}</q>` : c.text ? `<br><span class="dim">${esc(c.text)}</span>` : ''}`);
  const cards = a.examples.map((e) => `<article class="ans-card" id="ex-${esc(e.id)}"><h3>${esc(e.label)}</h3>
<p>${e.robot ? int(e.robot.path, e.robot.name) : na('Robot not linked')}${e.offer ? ` · offer ${int(e.offer.path, e.offer.title)}` : ''}${e.listing ? ` · listing “${esc(e.listing)}”` : ''}</p>
<p class="dim">Price as recorded: ${e.price ? esc(e.price) : na('not stated')} · seller or source: ${ext(e.url, e.seller ?? 'source')}${e.territory ? ` · territory as stated: ${esc(e.territory)}` : ''} · ${esc(e.date_meaning)} ${esc(e.reviewed_at ?? 'not recorded')}</p>
${table(['Component', 'What the source establishes'], keys.map((k) => tr([esc(COMPONENTS[k]), cell(e.components[k])])))}
${e.limitations ? `<p class="key">Limitations as recorded: ${esc(e.limitations)}</p>` : ''}
${e.charges?.length ? `<p class="key">Charges recorded: ${e.charges.map((c) => `${esc(c.description)} (${c.amount !== null ? `${esc(c.currency)} ${esc(c.amount)}` : esc(c.price_status.replace(/_/g, ' '))})`).join('; ')}.</p>` : ''}
<p class="key">Sources: ${e.sources.map((u) => ext(u, new URL(u).hostname.replace(/^www\./, ''))).join(', ') || na('none linked')}</p></article>`).join('\n');
  const c = a.counts;
  return `<section id="examples"><h2>Documented examples</h2><p>Each example shows only what its own record establishes. A component the record does not mention is <em>not stated</em>: it may be included, excluded or unavailable.</p>
${cards}</section>
<section id="coverage"><h2>Amounts in the catalogue and prices in listings</h2>${ul([
    `${c.catalogue_with_amount} of ${c.catalogue_robots} Humanoids catalogue records contain a currency amount in Price / availability. This count includes order totals and estimates. A total for several years of orders tells you little about the cost of one robot.`,
    `${c.humanoid_links_with_price} of ${c.humanoid_links} reviewed commercial links for catalogue humanoids carry an observed price, in its own currency and on its own review date.`,
    `Across the ${c.examples} examples, import charges are not stated in ${c.not_stated_by_component.import}, installation in ${c.not_stated_by_component.installation} and operation in ${c.not_stated_by_component.operation}.`,
  ])}<p class="key">No average, typical or total price is calculated: configurations, currencies, taxes and dates differ, and an unknown inclusion is not zero.</p></section>
<section id="gaps"><h2>What a buyer still has to confirm</h2>${ul([
    'The exact configuration and what ships in the box (hands, compute module, batteries, charger).',
    'Whether developer software or SDK access is included, a different configuration or an optional extra.',
    'VAT for your country, shipping, import duties and customs handling.',
    'Warranty terms, spare parts, support channel and response times.',
    'Installation, integration with your systems, training, safety assessment and day-to-day operation: these are rarely in a list price.',
  ])}</section>
<section id="next"><h2>Next step</h2><p>Compare listings on each robot page (for example ${a.examples.find((e) => e.robot)?.robot ? int(a.examples.find((e) => e.robot).robot.path, a.examples.find((e) => e.robot).robot.name) : 'a robot page'}), read who pays for what in the <a href="/offers/">commercial offers</a>, and model the cost of the work itself with the <a href="/deployments/#economics">deployment economics calculator</a>, which keeps unknown costs unknown.</p></section>`;
}

// ---------- 2. Spain ----------
function spainBody(a) {
  const c = a.counts;
  const byRobot = new Map();
  for (const l of a.listings) { if (!byRobot.has(l.robot.id)) byRobot.set(l.robot.id, []); byRobot.get(l.robot.id).push(l); }
  const listingRows = (ls) => ls.map((l) => tr([ext(l.url, l.seller), esc(l.listing ?? ''), esc(ACTIONS[l.action] ?? l.action), l.price ? esc(l.price) : na(), `${esc(LISTING_SPAIN[l.spain])}<br><span class="dim">${esc(l.territory)}</span>`, esc(l.reviewed_at), esc(l.limitations ?? '')]));
  const robots = [...byRobot.values()].map((ls) => `<h3>${int(ls[0].robot.path, ls[0].robot.name)}</h3>${table(['Seller', 'Listing', 'Action', 'Observed price', 'Spain', 'Reviewed', 'Limitations as recorded'], listingRows(ls))}`).join('\n');
  const prov = (ps) => table(['Provider', 'Status', 'Roles as recorded', 'Spain basis', 'Coverage as recorded', 'Reviewed'], ps.map((p) => tr([int(p.path, p.name), esc(p.status === 'humanoid' ? 'Humanoid-specific' : p.status === 'exception' ? 'Specialist exception (not counted)' : 'Humanoid scope unconfirmed (not counted)'), `${esc(p.roles_text)}${p.software_only ? '<br><span class="dim">Software only: not a supply route</span>' : ''}`, esc(SPAIN_BASIS[p.basis]), `${esc(p.coverage)}<br><span class="dim">Platforms as recorded: ${esc(p.platforms_text ?? 'not recorded')}</span>`, esc(p.reviewed_at)])));
  const counted = a.providers.filter((p) => p.status === 'humanoid');
  const modRows = Object.entries(a.by_modality).map(([m, x]) => tr([esc(MODALITIES[m]), String(x.offers), String(x.humanoid_exact), String(x.spain_explicit), String(x.both.length)]));
  return `<section id="buy"><h2>Buy: store listings that name Spain</h2>
<p>${c.humanoid_spanish_links} reviewed listings for ${pl(c.humanoid_robots, 'catalogue humanoid')}: ${c.humanoid_explicit} state Spain as their territory and ${c.humanoid_storefront} are Spanish or EU storefronts where delivery to Spain is not confirmed. A listing is a public offer seen on its review date, not stock, a delivery date or authorised-reseller status.</p>
${robots}
<p class="key">${c.adjacent_spanish_links} further listings that name Spain are for robots outside the Humanoids catalogue (${esc(a.adjacent.robots.join(', '))}); they are not humanoids and are not listed here.</p></section>
<section id="providers"><h2>Providers that name Spain</h2>
<p>${c.providers_humanoid_stated} humanoid-specific providers name Spain in their stated service coverage, ${c.providers_humanoid_stated_supply} of them with a distribution role. ${c.providers_project_only} more document only a named project, trial or facility in Spain. A provider statement is not confirmed delivery, stock or support.</p>
${prov(counted)}
${a.providers.some((p) => p.status !== 'humanoid') ? `<h3>Listed separately, not counted</h3><p class="key">The Integrators catalogue does not count these as humanoid providers: humanoid scope unconfirmed, or a requested specialist exception.</p>${prov(a.providers.filter((p) => p.status !== 'humanoid'))}` : ''}</section>
<section id="rent"><h2>Rent, RaaS or a robot-delivered service</h2>
<p>${a.rental_humanoid_spain.length ? `${pl(a.rental_humanoid_spain.length, 'rental or RaaS offer')} for an exact humanoid model state Spain: ${a.rental_humanoid_spain.map((o) => int(o.path, o.title)).join(', ')}.` : '<b>No rental or RaaS offer for an exact humanoid model with explicit Spain coverage is established</b> in the reviewed commercial offers. An adjacent robot or a provider’s headquarters is not offered as a substitute.'}</p>
${table(['Modality', 'Offers', 'Exact humanoid model', 'Spain explicit', 'Both'], modRows)}
${a.humanoid_rental_elsewhere.length ? `<p>Humanoid rental or RaaS offers that exist elsewhere, for reference only: ${a.humanoid_rental_elsewhere.map((o) => `${int(o.path, o.title)} <span class="dim">(territory: ${esc(o.territories.join(', ') || 'not established')}, ${esc(o.territory_basis.replace(/_/g, ' '))}${o.humanoid_exact ? '' : '; hardware not an exact catalogue model'})</span>`).join('; ')}. None establishes Spain.</p>` : ''}</section>
<section id="gaps"><h2>What to confirm before you rely on a route</h2>${ul([
    'Delivery to your address in Spain, lead time and who imports the robot.',
    'The exact model and configuration, and whether developer access is included.',
    'Warranty, repairs and support in Spain, and in which language.',
    'For rental or RaaS: who operates, maintains and supervises the robot, the minimum term and what happens at the end.',
  ])}<p class="key">Why Humanoid? does not sell robots, make enquiries or promise availability.</p></section>
<section id="next"><h2>Next step</h2><p>Open the robot pages above for every reviewed purchase route, compare providers in <a href="/integrators/">Integrators</a> (filter by Spain) and read the <a href="/integrators/evidence-review/">integrator evidence review</a>. For a specific project, the <a href="/reports/">Robot integration diagnostic</a> shortlists three providers for your task.</p></section>`;
}

// ---------- 3. customer-reported deployments ----------
// The robot as its source records it: manufacturer and model, with the version as recorded (also when not disclosed).
export const recordedText = (r) => `${r.text}${r.version ? ` (version as recorded: ${r.version})` : ''}`;
function caseRow(k, unresolved = false) {
  const src = k.customer_sources.map((s) => `${s.url ? ext(s.url, s.title ?? s.publisher ?? 'Source') : esc(s.title ?? 'Source')}<br><span class="dim">Publisher as recorded: ${esc(s.publisher ?? 'not recorded')}${s.publisher_is_organisation ? ' (the named organisation)' : ''} · ${s.date ? `published ${esc(s.date)}` : 'undated'} · status in this record: ${esc((s.status_recorded ?? 'not recorded').replace(/_/g, ' '))}</span>`).join('<br>');
  const robot = unresolved ? `${esc(k.recorded_robots.map(recordedText).join('; '))}<br><span class="dim">${esc(k.unresolved_reasons.map((r) => ROBOT_REASONS[r] ?? r).join('; ') || 'not resolved')}</span>` : k.recorded_robots.map((r) => `<b>${esc(recordedText(r))}</b>${r.catalogue_reference ? `<br><span class="dim">${esc(SCOPE_LABELS[r.catalogue_reference.level])}: </span>${int(r.catalogue_reference.path, r.catalogue_reference.name)}` : '<br><span class="dim">Not resolved to a catalogue page</span>'}`).join('<br>');
  return tr([int(k.path, k.organisations.map((o) => o.name).filter(Boolean).join(' and ') || k.id), robot, `${esc(k.status.label)}${k.status.as_of ? `<br><span class="dim">as of ${esc(k.status.as_of)}</span>` : '<br><span class="dim">undated</span>'}${k.status.caveat ? `<br><span class="dim">${esc(k.status.caveat)}</span>` : ''}`, src, `${k.records_customer} of ${k.records}${k.other_classifications.length ? `<br><span class="dim">others: ${esc(k.other_classifications.map(([x, n]) => `${n} ${x.replace(/_/g, ' ')}`).join(', '))}</span>` : ''}`]);
}
function customerBody(a) {
  const c = a.counts;
  return `<section id="cases"><h2>Cases with a customer-reported record and a catalogue humanoid</h2>
<p>${c.humanoid_cases} cases (${c.humanoid_customer_records} customer-classified records): ${c.humanoid_cases_exact} resolve to an exact catalogue model and ${c.humanoid_cases_family} to a model line only. In ${c.humanoid_records_publisher_is_org} of those ${c.humanoid_customer_records} records the publisher is the named organisation itself; the others were published by another party (media, maker or partner) that reports or quotes it.</p>
${table(['Case', 'Robot as recorded, with catalogue reference', 'Case status as recorded', 'Customer-classified sources', 'Records'], a.cases.map((k) => caseRow(k)))}
<p class="key">“Robot as recorded” is the manufacturer, model and version the customer-classified source states. The catalogue link is a reference: a model-line page may describe another generation than the one deployed. “Case status as recorded” is the status of the case’s most recent dated source, read as on Deployments, which may be a different record from the customer-classified one; when those latest sources disagree or their order is not known, the note under the status says so. Undated statuses stay undated.</p></section>
<section id="unresolved"><h2>Listed separately: robot not resolved to a catalogue humanoid</h2>
<p>${c.unresolved_cases} more cases (${c.unresolved_records} records) carry the same classification, but the robot in those records is a quadruped, a conventional system, an undisclosed model or a model the Humanoids catalogue does not list. They are not counted above.</p>
<details><summary>Show the ${c.unresolved_cases} cases</summary>${table(['Case', 'Robot as recorded', 'Case status as recorded', 'Customer-classified sources', 'Records'], a.unresolved.map((k) => caseRow(k, true)))}</details></section>
<section id="gaps"><h2>What customer-reported evidence does and does not establish</h2>${ul([
    'It establishes that a source classified as the customer’s or operator’s own account describes the deployment, at the stage that record states.',
    'It does not establish payment, a purchase order, autonomy, throughput, uptime, safety or reliability; a customer report of a pilot is a pilot.',
    'The classification is the catalogue’s label as recorded, not an audit by Why Humanoid?, and not a quality scale.',
    'Cases only appear here when a public source was found and reviewed; the list is not every commercial humanoid deployment.',
  ])}</section>
<section id="next"><h2>Next step</h2><p>Open any case for its public summary and every source. Sites, task descriptions, metrics, timelines and evidence relations of each case are free in its full detail, linked from every case in <a href="/deployments/">Deployments</a>; the <a href="/evidence/">evidence checks</a> count cases and typed gaps by robot and task.</p></section>`;
}

// ---------- 4. Unitree G1 ----------
function g1Body(a, m, valueCitations) {
  const c = a.counts;
  const st = a.statements.map((s) => `<li>${esc(s.meaning)} <span class="dim">Catalogue field ${esc(s.field)}: <q>${esc(s.excerpt)}</q></span></li>`).join('');
  const editionRows = Object.entries(EDITIONS).map(([k, label]) => tr([esc(label), String(a.editions[k])]));
  const configRows = a.configs.map((x) => tr([esc(EDITIONS[x.edition]), ext(x.url, x.seller), esc(x.listing ?? ''), x.price ? esc(x.price) : na(), esc(x.territory ?? 'not stated'), esc(x.reviewed_at)]));
  const sw = a.software.map((s) => tr([int(s.path, s.name), esc(s.robot), esc(s.relationship.replace(/-/g, ' ')), `${esc(s.evidence)}<br><span class="dim">${s.sources.map((x) => ext(x.url, x.title)).join(', ')}</span>`, esc(s.reviewed_at)]));
  return `<section id="documented"><h2>What the catalogue record documents</h2>
<p>From ${int(a.robot.path, a.robot.name)}, catalogue record ${a.robot.id}, initially reviewed ${esc(a.robot.checked)} against ${a.robot.sources.map((u) => ext(u, new URL(u).hostname.replace(/^www\./, '') + new URL(u).pathname)).join(', ')}:</p><ul>${st}</ul>
<p class="key">Model identity as recorded: ${esc(a.robot.model_checked)}</p>
${a.namesakes.length ? `<p class="note"><b>Separate catalogue records with a similar name, not covered by this answer:</b> ${a.namesakes.map((n) => `${int(n.path, n.name)} (${esc(n.platform ?? 'platform not recorded')})`).join('; ')}. Nothing on this page applies to ${a.namesakes.length === 1 ? 'it' : 'them'}; the AgiBot and Galbot G1 are different robots.</p>` : ''}</section>
${a.verification.length ? `<section id="values"><h2>Attributed values with conditions</h2><p>Values from the attribute verification ledger, each with its configuration and the conditions its source states. Each has its own citation.</p>${a.verification.map((v, i) => `<div class="ans-value"><p><b>${esc(v.field.replace(/_/g, ' '))}:</b> ${esc(v.value)}${v.unit && v.unit !== 'text' ? ` ${esc(v.unit)}` : ''} <span class="dim">· ${esc(v.configuration)} · ${esc(v.conditions)} · ${ext(v.source_url, v.source_locator)} (${esc(v.tier.replace(/_/g, ' '))}, checked ${esc(v.verified_at)})</span></p>${valueCitations[i] ?? ''}</div>`).join('')}</section>` : ''}
${a.verification_history.length ? `<section id="value-history"><h2>Ledger history, not current values</h2><p class="key">Earlier or inactive ledger entries for this robot, kept for the record. They are not present values and have no value citation.</p>${ul(a.verification_history.map((v) => `<b>${esc(LEDGER_HISTORY[v.state])}${v.superseded_by ? ` (${esc(v.superseded_by)})` : ''}:</b> ${esc(v.field.replace(/_/g, ' '))}, ${esc(v.value)}${v.unit && v.unit !== 'text' ? ` ${esc(v.unit)}` : ''} <span class="dim">· recorded ${esc(v.recorded_at)} · ${ext(v.source_url, v.source_locator)}</span>`))}</section>` : ''}
<section id="configurations"><h2>Which configuration is on sale</h2>
<p>${c.listings} reviewed store and quotation routes for the Unitree G1, by the configuration their listing names. ${c.quote_routes ? `${pl(c.quote_routes, 'route')} ${c.quote_routes === 1 ? 'is a provider quotation' : 'are provider quotations'}: ${a.quote_routes.map((q) => `${ext(q.url, q.seller)} <span class="dim">(${esc(q.limitations)})</span>`).join('; ')}.` : ''}</p>
${table(['Configuration named', 'Routes'], editionRows)}
<details><summary>Show all ${c.listings} routes</summary>${table(['Configuration', 'Seller', 'Listing', 'Observed price', 'Territory', 'Reviewed'], configRows)}</details>
<p class="key">A listing that does not name the configuration is not assumed to be EDU. Prices are as observed on each review date; a base price is not an EDU price.</p></section>
<section id="software"><h2>Software that documents work with the G1</h2>
<p>${c.software_relations} relations in ${c.software_profiles} reviewed software profiles name the Unitree G1. They show that work exists at the stated scope; they do not grant a licence, SDK rights or a capability for your unit, and provider demonstrations were not reproduced.</p>
${table(['Profile', 'Robot as stated', 'Relationship', 'Evidence and sources', 'Reviewed'], sw)}
<p class="key">${c.integrators_humanoid} humanoid-specific providers in <a href="/integrators/">Integrators</a> name the G1 among their platforms; ${c.hardware_facts} sourced internal-hardware facts are on the <a href="${esc(a.robot.path)}#hardware">robot page</a>.</p></section>
<section id="gaps"><h2>What a buyer still has to confirm</h2>${ul([
    'Which configuration you are buying (base, EDU and which EDU level, or an application variant) and its hands and compute module.',
    'That SDK access and secondary development are included for that unit, under which licence and for how long.',
    'Firmware and SDK versions, update policy and whether low-level control is available.',
    'Warranty and support for development use, and who supports you locally.',
  ])}</section>
<section id="next"><h2>Next step</h2><p>Read the ${int(a.robot.path, 'Unitree G1 page')} for specifications, sources and every purchase route; compare the software in <a href="/software/">Software</a>; and see <a href="/answers/where-to-buy-or-rent-a-humanoid-robot-in-spain/">where to buy in Spain</a>.</p></section>`;
}

// ---------- 5. modalities ----------
function modalitiesBody(a) {
  const party = (x, act) => Object.entries(x.activities[act]).filter(([, n]) => n).map(([p, n]) => `${n} ${PARTY_LABELS[p].toLowerCase()}`).join(', ');
  const rows = KEY_ACTIVITIES.map((act) => tr([esc(ACTIVITY_LABELS[act]), ...a.modalities.map((x) => esc(party(x, act) || '—'))]));
  const exRows = a.examples.map((e) => tr([`${int(e.path, e.title)}<br><span class="dim">${esc(e.provider)} · ${esc(e.robot_kind === 'humanoid' ? 'Humanoid' : e.robot_kind === 'adjacent' ? 'Adjacent robot (not a humanoid)' : 'Hardware not disclosed')}</span>`, esc(MODALITIES[e.modality]), ...KEY_ACTIVITIES.slice(0, 4).map((act) => esc(PARTY_LABELS[e.activities[act]])), e.charges.length ? e.charges.map((c) => `${esc(c.description)}: ${c.amount !== null ? `${esc(c.currency)} ${esc(c.amount)}` : esc(c.price_status.replace(/_/g, ' '))}`).join('<br>') : na('No charge recorded'), esc(e.last_checked_at)]));
  return `<section id="contrast"><h2>Who does what, offer by offer</h2>
<p>For each modality, how many current offers assign each activity to the provider, the customer or both, and how many leave it not established. ${a.counts.offers} offers: ${a.counts.humanoid} name an exact humanoid model, ${a.counts.adjacent} an adjacent robot and ${a.counts.not_disclosed} do not disclose the hardware.</p>
${table(['Activity', ...a.modalities.map((x) => `${x.label} (${x.offers})`)], rows)}
${table(['', ...a.modalities.map((x) => x.label)], [
    tr(['Billing units seen', ...a.modalities.map((x) => esc(x.billing_units.map((u) => u.replace(/_/g, ' ')).join(', ') || 'none recorded'))]),
    tr(['Offers with a public price', ...a.modalities.map((x) => `${x.with_public_price} of ${x.offers}`)]),
    tr(['Minimum term stated', ...a.modalities.map((x) => `${x.minimum_term_known} of ${x.offers}`)]),
    tr(['Acceptance criteria stated', ...a.modalities.map((x) => `${x.acceptance_stated} of ${x.offers}`)]),
  ])}</section>
<section id="examples"><h2>Examples</h2>${table(['Offer', 'Modality', ...KEY_ACTIVITIES.slice(0, 4).map((k) => ACTIVITY_LABELS[k]), 'Charges as recorded', 'Last checked'], exRows)}
<p class="key">Adjacent robots are shown because few humanoid offers are public; their terms say nothing about a humanoid offer.</p></section>
<section id="gaps"><h2>What no offer here establishes</h2>${ul([
    'A total customer cost: unpriced items, the customer’s own work and site costs are not modelled, and unknown is never zero.',
    'That RaaS includes operation or a guaranteed result, unless that offer says so.',
    'That an hourly or monthly price means a rental, or that a rental includes maintenance.',
    'A ranking or a winner between modalities.',
  ])}</section>
<section id="next"><h2>Next step</h2><p>Filter and compare offers in <a href="/offers/">Commercial offers</a>, then test your own numbers in the <a href="/deployments/#economics">deployment economics calculator</a>. Plan a specific deployment in the <a href="/deployment-planner/">Deployment Planner</a>.</p></section>`;
}

// ---------- page assembly ----------
export function answerCitation(a, m, site) {
  return { site, path: a.path, title: a.question, scope: 'page', record: null, snapshots: [{ label: 'Answer snapshot', id: m.snapshot_id, date: null }, ...a.inputs.map((i) => ({ label: i.label, date: i.date, meaning: i.meaning }))], checked: { label: 'Editorial review of the answer text', date: a.reviewed_at }, note: 'A page citation of a Why Humanoid? answer derived from its public snapshots; the original sources it links are the evidence and were not all independently verified. The URL loads the current page, not an archived copy.' };
}
export function g1ValueCitation(v, a, site) {
  return { site, path: a.path, anchor: 'values', title: `Unitree G1: ${v.field.replace(/_/g, ' ')}`, scope: 'value', record: `ledger event ${v.id}`, snapshots: [], checked: null, claim: { value: `${v.value}${v.unit && v.unit !== 'text' ? ` ${v.unit}` : ''}`, configuration: v.configuration, conditions: v.conditions, source_url: v.source_url, source_locator: v.source_locator, source_kind: `${v.tier.replace(/_/g, ' ')}, ${v.source_kind.replace(/_/g, ' ')}`, checked: v.verified_at }, note: 'The value is the original source’s claim under the stated conditions, not an independent test. The URL loads the current page, not an archived copy.' };
}

export function renderAnswerBody(a, m, site) {
  const valueCitations = a.id === 'unitree-g1' ? a.verification.map((v, i) => `<details class="cite-value"><summary>Cite this value</summary>${renderCitation(g1ValueCitation(v, a, site), { id: `cite-v${i + 1}`, heading: 'Cite this value', level: 3, compact: true })}</details>`) : [];
  const body = { 'price-includes': priceBody, spain: spainBody, 'customer-evidence': customerBody, 'unitree-g1': g1Body, modalities: modalitiesBody }[a.id](a, m, valueCitations);
  return `<article class="entity answer">
<p class="kicker">Answer · source-linked</p>
<h1>${esc(a.question)}</h1>
<p class="lede">${esc(a.short)}</p>
<p class="meta">Editorial review ${esc(a.reviewed_at)} by ${esc(a.reviewer)} · answer snapshot <code>${esc(m.snapshot_id)}</code> · <a href="#dates">input dates</a> · <a href="#method">how it is derived</a> · <a href="#cite">cite this page</a></p>
${body}
${derivation(a)}
${inputsTable(a, m)}
${renderCitation(answerCitation(a, m, site), { id: 'cite', heading: 'Cite this answer' })}
</article>`;
}

export function renderAnswersIndex(m) {
  return `<article class="entity answer">
<p class="kicker">Answers</p>
<h1>Answers</h1>
<p class="lede">Short, source-linked answers to questions buyers ask about humanoid robots, derived from the public Why Humanoid? catalogue. Each answer shows its filters, denominators, dates and gaps, and links every record to its source.</p>
<ul class="ans-index">${m.answers.map((a) => `<li><h2><a href="${esc(a.path)}">${esc(a.question)}</a></h2><p>${esc(a.description)}</p><p class="dim">Editorial review ${esc(a.reviewed_at)} · inputs ${esc(a.inputs.map((i) => `${i.label} ${i.date ?? ''}`.trim()).join('; '))}</p></li>`).join('')}</ul>
<p class="key">Answer snapshot <code>${esc(m.snapshot_id)}</code>. Machine-readable: <a href="/data/answers/answers.json">all answers as JSON</a>, or each answer as Markdown from its page. Answers are explanations of public records, not recommendations, quotations or verification.</p>
</article>`;
}

// ---------- Markdown ----------
export function renderAnswerMarkdown(a, m, site) {
  const link = (path, label) => (path ? `[${mdText(label)}](<${path.startsWith('http') ? path : site + path}>)` : mdText(label));
  const lines = [`# ${mdText(a.question)}`, `[Canonical page](<${site}${a.path}>) · Answer snapshot \`${m.snapshot_id}\` · Editorial review ${a.reviewed_at} by ${mdText(a.reviewer)}`, mdText(a.short)];
  const bullets = (xs) => xs.map((x) => `- ${x}`).join('\n');
  if (a.id === 'price-includes') {
    lines.push('## Documented examples');
    for (const e of a.examples) lines.push(`### ${mdText(e.label)}`, bullets([`Robot: ${e.robot ? link(e.robot.path, e.robot.name) : 'not linked'}`, `Price as recorded: ${mdText(e.price ?? 'not stated')} (${mdText(e.date_meaning)} ${e.reviewed_at ?? 'not recorded'})`, ...Object.keys(COMPONENTS).map((k) => `${mdText(COMPONENTS[k])}: ${mdText(COMPONENT_STATUS[e.components[k].status])}${e.components[k].excerpt ? ` (“${mdText(e.components[k].excerpt)}”)` : ''}`), `Sources: ${e.sources.map((u) => `<${u}>`).join(', ')}`]));
  } else if (a.id === 'spain') {
    lines.push('## Buy: listings that name Spain', bullets(a.listings.map((l) => `${link(l.robot.path, l.robot.name)}: ${link(l.url, l.seller)}, ${mdText(l.listing ?? '')}, ${mdText(l.price ?? 'price not stated')}, ${mdText(LISTING_SPAIN[l.spain])}, reviewed ${l.reviewed_at}`)));
    lines.push('## Providers that name Spain', bullets(a.providers.map((p) => `${link(p.path, p.name)} (${mdText(p.status)}): ${mdText(SPAIN_BASIS[p.basis])}. Coverage as recorded: ${mdText(p.coverage)}`)));
    lines.push('## Rent, RaaS or service', mdText(a.rental_humanoid_spain.length ? `${a.rental_humanoid_spain.length} offers for an exact humanoid model state Spain.` : 'No rental or RaaS offer for an exact humanoid model with explicit Spain coverage is established in the reviewed commercial offers.'));
  } else if (a.id === 'customer-evidence') {
    lines.push('## Cases with a customer-reported record and a catalogue humanoid', bullets(a.cases.map((k) => `${link(k.path, k.organisations.map((o) => o.name).filter(Boolean).join(' and ') || k.id)}: robot as recorded: ${k.recorded_robots.map((r) => `${mdText(recordedText(r))}${r.catalogue_reference ? ` (${mdText(SCOPE_LABELS[r.catalogue_reference.level])}: ${link(r.catalogue_reference.path, r.catalogue_reference.name)})` : ''}`).join('; ')}; case status as recorded: ${mdText(k.status.label)}${k.status.as_of ? ` as of ${k.status.as_of}` : ', undated'}${k.status.caveat ? ` (${mdText(k.status.caveat)})` : ''}; customer-classified sources: ${k.customer_sources.map((s) => `${link(s.url, s.title ?? 'source')} (publisher as recorded: ${mdText(s.publisher ?? 'not recorded')}, ${s.date ?? 'undated'})`).join('; ')}`)));
    lines.push('## Listed separately (robot not resolved to a catalogue humanoid)', bullets(a.unresolved.map((k) => `${link(k.path, k.organisations.map((o) => o.name).filter(Boolean).join(' and ') || k.id)}: ${mdText(k.recorded_robots.map(recordedText).join('; '))}`)));
  } else if (a.id === 'unitree-g1') {
    lines.push('## What the catalogue record documents', bullets(a.statements.map((s) => `${mdText(s.meaning)} (${mdText(s.field)}: “${mdText(s.excerpt)}”)`)));
    if (a.namesakes.length) lines.push(`Separate catalogue records with a similar name, not covered: ${a.namesakes.map((n) => link(n.path, n.name)).join('; ')}.`);
    lines.push('## Attributed values', bullets(a.verification.map((v) => `${mdText(v.field.replace(/_/g, ' '))}: ${mdText(String(v.value))} (${mdText(v.configuration)}; ${mdText(v.conditions)}; source <${v.source_url}>, checked ${v.verified_at})`)));
    if (a.verification_history.length) lines.push('## Ledger history, not current values', bullets(a.verification_history.map((v) => `${mdText(LEDGER_HISTORY[v.state])}${v.superseded_by ? ` (${mdText(v.superseded_by)})` : ''}: ${mdText(v.field.replace(/_/g, ' '))}, ${mdText(String(v.value))} (recorded ${v.recorded_at}; source <${v.source_url}>)`)));
    lines.push('## Configurations named by reviewed routes', bullets(Object.entries(EDITIONS).map(([k, l]) => `${mdText(l)}: ${a.editions[k]}`)));
    lines.push('## Software that documents work with the G1', bullets(a.software.map((s) => `${link(s.path, s.name)}, ${mdText(s.robot)}: ${mdText(s.relationship)}. ${mdText(s.evidence)}`)));
  } else if (a.id === 'modalities') {
    lines.push('## Who does what, by modality', bullets(a.modalities.map((x) => `${mdText(x.label)} (${x.offers} offers): ${KEY_ACTIVITIES.map((act) => `${mdText(ACTIVITY_LABELS[act])}: ${Object.entries(x.activities[act]).filter(([, n]) => n).map(([p, n]) => `${n} ${PARTY_LABELS[p].toLowerCase()}`).join(', ')}`).join('; ')}`)));
    lines.push('## Examples', bullets(a.examples.map((e) => `${link(e.path, e.title)} (${mdText(MODALITIES[e.modality])}, ${e.robot_kind === 'humanoid' ? 'humanoid' : e.robot_kind === 'adjacent' ? 'adjacent robot' : 'hardware not disclosed'}), last checked ${e.last_checked_at}`)));
  }
  lines.push('## How this answer is derived', bullets(a.filters.map(mdText)));
  lines.push('## Dates', bullets([...a.inputs.map((i) => `${mdText(i.label)}: ${i.date ?? 'not recorded'} (${mdText(i.meaning)})`), `Answer text: ${a.reviewed_at} (editorial review by ${mdText(a.reviewer)})`]));
  lines.push(`Records are claims as their sources state them, not facts verified by Why Humanoid?. The canonical URL loads the current page, not an archived copy. [All answers](<${site}${ANSWERS_PATH}>)`);
  return `${lines.join('\n\n')}\n`;
}
export { CASE_STATUS };
