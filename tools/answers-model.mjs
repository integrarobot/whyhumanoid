// Answers (Javier, 7 Dec 2026): five public, source-linked answers at /answers/, derived at build time from the existing
// public snapshots. This module is pure: it receives the public inputs and the reviewed editorial file
// (tools/answers-review.json) and returns one answer model shared by the HTML pages, the Markdown copies and the JSON
// projection (data/answers/answers.json). It reads no paid field: Deployments arrives as its public preview rows only.
//
// Rules kept here, not in prose:
// - Every count is derived from the inputs, with its filter and denominator; nothing is averaged or estimated.
// - Unknown stays unknown: a component a source does not mention is "not stated", never included or zero.
// - Spain is explicit or it is not established: an EU storefront, a headquarters, one project or a worldwide claim is
//   never confirmed delivery or support in Spain.
// - Robot scope is conservative: exact model, model line (family) or unresolved, from the public relations graph.
// - Excerpts in the review file must still appear literally in the cited public field; a stale one fails the build.

import { createHash } from 'node:crypto';
import { tieNote } from './deployments-view.mjs';
import { buildVerificationView } from '../server/src/verification/standard.js';

export const ANSWERS_PATH = '/answers/';
export const answerPath = (a) => `${ANSWERS_PATH}${a.slug}/`;
export const answerMarkdownPath = (a) => `${ANSWERS_PATH}${a.slug}.md`;
export const ANSWERS_JSON = 'data/answers/answers.json';

const NA = /^(not\b|n\/a\b|unknown\b|undisclosed\b|none\b|no\b|tbd\b|to be\b|pending\b|unverified\b)/i;
const nz = (v) => v !== null && v !== undefined && String(v).trim() !== '';
const known = (v) => nz(v) && !NA.test(String(v).trim());
const uniq = (xs) => [...new Set(xs)];
const byDateDesc = (a, b) => String(b ?? '').localeCompare(String(a ?? ''));
const range = (dates) => { const d = dates.filter(Boolean).map((x) => String(x).slice(0, 10)).sort(); return d.length ? { from: d[0], to: d.at(-1) } : null; };
const httpsUrl = (u) => { try { const x = new URL(u); return x.protocol === 'https:' && !x.username && !x.password ? x.href : null; } catch { return null; } };

// ---------- shared vocabularies ----------
export const COMPONENTS = Object.freeze({
  equipment: 'Equipment and configuration',
  software: 'Software and developer access',
  tax: 'Tax (VAT)',
  shipping: 'Shipping and delivery',
  import: 'Import charges and duties',
  support: 'Support and warranty',
  installation: 'Installation and integration',
  operation: 'Operation',
});
export const COMPONENT_STATUS = Object.freeze({
  stated: 'Stated by the source',
  included: 'Included',
  excluded: 'Excluded',
  separate: 'Charged separately',
  optional: 'Optional extra',
  quote_required: 'Requires a quotation',
  not_in_configuration: 'Not in this configuration',
  not_stated: 'Not stated by the source',
});
export const MODALITIES = Object.freeze({ equipment_purchase: 'Purchase', equipment_rental: 'Equipment rental', raas: 'Robots as a service (RaaS)', robotized_service: 'Robot-delivered service' });
export const KEY_ACTIVITIES = Object.freeze(['asset_ownership', 'day_to_day_operation', 'installation', 'maintenance', 'supervision', 'charging']);
export const ACTIVITY_LABELS = Object.freeze({ asset_ownership: 'Owns the robots', day_to_day_operation: 'Day-to-day operation', installation: 'Installation', maintenance: 'Maintenance', supervision: 'Supervision', charging: 'Charging' });
export const PARTY_LABELS = Object.freeze({ provider: 'Provider', customer: 'Customer', shared: 'Shared', third_party: 'Third party', unknown: 'Not established', not_recorded: 'Not recorded' });
export const SPAIN_BASIS = Object.freeze({
  stated: 'Spain named in the provider’s stated service coverage (a provider statement, not confirmed delivery or support)',
  project_only: 'A named project, trial or facility in Spain; wider service coverage is not established',
});
export const LISTING_SPAIN = Object.freeze({
  explicit: 'The listing’s territory names Spain',
  storefront: 'Spanish or EU storefront; delivery to Spain is not confirmed',
});
export const EDITIONS = Object.freeze({
  base_named: 'Base or Basic named by the listing',
  edu: 'EDU configuration named by the listing',
  application_variant: 'Application variant (Comp or Boxing) named by the listing',
  other_named: 'Other named configuration; base or EDU not stated',
  unidentified: 'Configuration not identified as base or EDU by the listing',
  accessory: 'Accessory for the G1, not a robot',
});
export const ROBOT_REASONS = Object.freeze({
  maker_not_in_catalogue: 'maker not in the Humanoids catalogue',
  model_not_in_catalogue: 'model not in the Humanoids catalogue',
  model_not_disclosed: 'model not disclosed by the source',
  maker_not_disclosed: 'maker not disclosed by the source',
  several_makers: 'several makers named',
});
// What the catalogue link next to a recorded robot means. The robot is identified by what its source records
// (manufacturer, model, version); the catalogue page is a reference, and a model-line page may describe another
// generation than the one the source deployed (Codex review, 7 Dec 2026).
export const SCOPE_LABELS = Object.freeze({ model: 'Catalogue page for this exact model', family: 'Catalogue model-line page; it may describe another generation than the one deployed' });
export const LEDGER_HISTORY = Object.freeze({ superseded: 'Superseded by a later ledger entry', retracted: 'Retracted by the maker', conflicting: 'Conflicting parallel claims; not shown as a value', not_in_effect: 'Not in effect on the ledger date' });
export const CASE_STATUS = Object.freeze({ op: 'In operation', pilot: 'Pilot or trial', ann: 'Announced', unc: 'Unconfirmed' });

// ---------- helpers ----------
// The territory text of a commercial link names Spain itself (at its start), or is a Spanish/EU storefront.
export function listingSpain(territory) {
  const t = String(territory ?? '').trim();
  if (/^spain\b/i.test(t)) return 'explicit';
  if (/^spanish or eu storefront\b/i.test(t)) return 'storefront';
  return null;
}
// Configuration a G1 listing names. Order matters: an "Edu-Standard" or "Edu-Plus" is EDU before anything else.
export function editionOf(link) {
  const s = `${link.source_locator ?? ''}`;
  if (/\b(dock|expansion|battery|charger|accessor(y|ies))\b/i.test(s)) return 'accessory';
  if (/\bedu\b|g1edu|edu[-_ ]/i.test(s)) return 'edu';
  if (/\b(comp|boxing)\b/i.test(s)) return 'application_variant';
  if (/\b(pro|plus)\b/i.test(s)) return 'other_named';
  if (/\b(base|basic)\b/i.test(s)) return 'base_named';
  return 'unidentified';
}
const normOrg = (s) => String(s ?? '').toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/\b(inc|ltd|llc|gmbh|ag|sa|plc|co|corp|corporation|group|logistics|holdings?)\b\.?/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
// The publisher is the named organisation itself only on an exact normalised name match; otherwise another party.
export const publisherIsOrganisation = (r) => nz(r.source_publisher) && nz(r.organization_name) && normOrg(r.source_publisher) === normOrg(r.organization_name);

function excerptProblem(where, value, excerpt) {
  if (!nz(excerpt)) return `${where}: empty excerpt`;
  if (!String(value ?? '').includes(excerpt)) return `${where}: excerpt "${excerpt}" no longer appears in the public field`;
  return null;
}

// ---------- the five answers ----------
function priceAnswer(input, review, problems) {
  const robotById = new Map(input.robots.map((r) => [r.id, r]));
  const linkById = new Map(input.links.links.map((l) => [l.link_id, l]));
  const ix = input.offerIndex;
  const examples = [];
  for (const [i, ex] of review.price_examples.entries()) {
    const where = `price_examples[${i}]`;
    let subject, fields;
    if (ex.kind === 'catalogue') {
      const rb = robotById.get(ex.robot_id);
      if (!rb) { problems.push(`${where}: robot ${ex.robot_id} is not a published Humanoids page`); continue; }
      fields = rb.record;
      subject = { kind: 'catalogue', id: String(rb.id), robot: { id: rb.id, name: `${rb.name} by ${rb.lab}`, path: rb.path }, price: fields['Price / availability'] ?? null, seller: `${rb.lab} (manufacturer page, as recorded)`, url: rb.checks.urls[0] ?? null, territory: null, reviewed_at: rb.checks.date ?? null, date_meaning: 'catalogue record last checked', limitations: fields['Buyer checks'] ?? null };
    } else if (ex.kind === 'link') {
      const l = linkById.get(ex.link_id);
      if (!l) { problems.push(`${where}: commercial link ${ex.link_id} is not in the published snapshot`); continue; }
      const rb = robotById.get(Number(l.robot_id));
      if (!rb) { problems.push(`${where}: link ${ex.link_id} is not for a published humanoid robot`); continue; }
      fields = l;
      subject = { kind: 'link', id: l.link_id, robot: { id: rb.id, name: `${rb.name} by ${rb.lab}`, path: rb.path }, price: l.observed_price || null, listing: l.source_locator, seller: hostOf(l.target_url), url: httpsUrl(l.target_url), territory: l.territory || null, reviewed_at: l.reviewed_at, date_meaning: 'listing reviewed', action: l.action, limitations: l.limitations };
    } else if (ex.kind === 'offer') {
      const v = currentOffer(ix, ex.offer_id);
      if (!v) { problems.push(`${where}: offer ${ex.offer_id} is not in the published snapshot`); continue; }
      const charges = ix.charges.get(v.offer_version_id) ?? [];
      const resp = ix.responsibilities.get(v.offer_version_id) ?? [];
      const human = (v.model_refs ?? []).find((m) => m.kind === 'humanoid');
      const rb = human ? robotById.get(Number(human.id)) : null;
      const eq = charges.filter((c) => c.charge_kind === 'equipment');
      const comp = {};
      comp.equipment = eq.length ? { status: eq.some((c) => c.price_status === 'fixed') ? 'stated' : 'quote_required', text: eq.map((c) => c.description).join('; ') } : { status: 'not_stated' };
      const tax = uniq(charges.map((c) => c.tax_basis));
      comp.tax = tax.length === 1 && tax[0] === 'included' ? { status: 'included' } : tax.length === 1 && tax[0] === 'excluded' ? { status: 'excluded' } : { status: 'not_stated', text: 'Tax basis not established for the stated charges' };
      const act = (a) => resp.filter((r) => r.activity === a);
      for (const [key, a] of [['installation', 'installation'], ['support', 'support'], ['operation', 'day_to_day_operation'], ['software', 'software']]) {
        const rows = act(a);
        const inc = uniq(rows.map((r) => r.inclusion_status));
        comp[key] = !rows.length ? { status: 'not_stated' } : inc.length === 1 && inc[0] === 'included' ? { status: 'included', text: rows.map((r) => r.scope_notes).join(' ') } : inc.length === 1 && inc[0] === 'excluded' ? { status: 'excluded', text: rows.map((r) => r.scope_notes).join(' ') } : inc.length === 1 && inc[0] === 'optional' ? { status: 'optional', text: rows.map((r) => r.scope_notes).join(' ') } : { status: 'not_stated', text: rows.map((r) => r.scope_notes).join(' ') };
      }
      examples.push({
        label: ex.label, kind: 'offer', id: v.offer_id, offer: { id: v.offer_id, version: v.offer_version_id, title: v.title, path: input.offerPath(v.offer_id), modality: v.modality },
        robot: rb ? { id: rb.id, name: `${rb.name} by ${rb.lab}`, path: rb.path } : null,
        price: eq.filter((c) => c.price_status === 'fixed').map((c) => `${c.currency} ${c.amount}`).join('; ') || null,
        charges: charges.map((c) => ({ kind: c.charge_kind, description: c.description, price_status: c.price_status, amount: c.amount, currency: c.currency, tax_basis: c.tax_basis })),
        seller: v.provider_name, url: httpsUrl(v.enquiry_url ?? v.provider_url), territory: (v.territories ?? []).join(', ') || null, reviewed_at: v.last_checked_at, date_meaning: 'offer last checked', limitations: v.limitations,
        components: Object.fromEntries(Object.keys(COMPONENTS).map((k) => [k, comp[k] ?? { status: 'not_stated' }])),
        sources: uniq((ix.evidence.get(v.offer_version_id) ?? []).map((e) => httpsUrl(e.source_url)).filter(Boolean)),
      });
      continue;
    } else { problems.push(`${where}: unknown kind ${ex.kind}`); continue; }
    const components = {};
    for (const k of Object.keys(COMPONENTS)) {
      const c = ex.components?.[k];
      if (!c) { components[k] = { status: 'not_stated' }; continue; }
      if (!COMPONENT_STATUS[c.status] || c.status === 'not_stated') problems.push(`${where}.${k}: invalid status ${c.status}`);
      const p = excerptProblem(`${where}.${k}`, fields[c.field], c.excerpt);
      if (p) problems.push(p);
      components[k] = { status: c.status, excerpt: c.excerpt, field: c.field };
    }
    for (const k of Object.keys(ex.components ?? {})) if (!COMPONENTS[k]) problems.push(`${where}: unknown component ${k}`);
    examples.push({ label: ex.label, ...subject, components, sources: uniq([subject.url, ...(ex.kind === 'catalogue' ? robotById.get(ex.robot_id).checks.urls : [httpsUrl(fields.source_url)])].filter(Boolean)) });
  }
  // Denominators over the whole public input, without averaging anything.
  const humanoids = input.robots.filter((r) => !r.flagged);
  const amount = /\d/;
  const currency = /(USD|EUR|CNY|RMB|JPY|GBP|KRW|\$|€|¥|£)/;
  const priced = humanoids.filter((r) => amount.test(r.record['Price / availability'] ?? '') && currency.test(r.record['Price / availability'] ?? ''));
  const humanoidLinks = input.links.links.filter((l) => input.robotIds.has(Number(l.robot_id)));
  const listed = humanoidLinks.filter((l) => nz(l.observed_price));
  const notStated = Object.fromEntries(Object.keys(COMPONENTS).map((k) => [k, examples.filter((e) => e.components[k].status === 'not_stated').length]));
  const counts = { catalogue_robots: humanoids.length, catalogue_with_amount: priced.length, humanoid_links: humanoidLinks.length, humanoid_links_with_price: listed.length, examples: examples.length, not_stated_by_component: notStated };
  return {
    counts, examples,
    short: `A published humanoid robot price usually covers one hardware configuration and little else that is certain. In the ${examples.length} attributed examples below, tax and shipping are sometimes included, sometimes excluded and sometimes charged separately; developer software can be a different configuration or an optional extra; and ${notStated.import === examples.length ? 'none of them states import charges' : `import charges are stated in ${examples.length - notStated.import} of them`}. Installation, integration and operation are rarely priced. A list price is not the installed or operating cost.`,
    filters: [
      `Catalogue denominator: ${humanoids.length} robot records in the Humanoids catalogue (records the catalogue itself flags as an unnamed or uncertain model excluded); ${priced.length} of them contain a currency amount in Price / availability. The count includes order totals and estimates. Only a price tied to a specific configuration can tell you what one robot costs.`,
      `Listing denominator: ${humanoidLinks.length} reviewed commercial links for catalogue humanoids, ${listed.length} with an observed price and its currency. Prices are as observed on the review date, in their original currency; nothing is converted, averaged or ranked.`,
      'Examples: selected to show different inclusions, not a sample of the market; every inclusion shown is quoted from the record it cites.',
    ],
    dates: { links_reviewed: range(examples.filter((e) => e.kind === 'link').map((e) => e.reviewed_at)) },
  };
}
const hostOf = (u) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return null; } };
const currentOffer = (ix, id) => ix.offers.get(id)?.at(-1) ?? null;

function spainAnswer(input, review, problems) {
  const robotById = new Map(input.robots.map((r) => [r.id, r]));
  const humanoidLink = (l) => input.robotIds.has(Number(l.robot_id));
  const spanish = input.links.links.filter((l) => listingSpain(l.territory));
  const humanoidSpanish = spanish.filter(humanoidLink);
  const adjacent = spanish.filter((l) => !humanoidLink(l));
  const listing = (l) => {
    const rb = robotById.get(Number(l.robot_id));
    return { id: l.link_id, robot: { id: rb.id, name: `${rb.name} by ${rb.lab}`, path: rb.path }, action: l.action, role: l.role, scope: l.scope, availability: l.availability, seller: hostOf(l.target_url), url: httpsUrl(l.target_url), listing: l.source_locator, price: l.observed_price || null, territory: l.territory, spain: listingSpain(l.territory), reviewed_at: l.reviewed_at, limitations: l.limitations };
  };
  const listings = humanoidSpanish.map(listing).sort((a, b) => a.robot.name.localeCompare(b.robot.name) || a.spain.localeCompare(b.spain) || a.seller.localeCompare(b.seller) || a.id.localeCompare(b.id));
  // Providers: every Integrators provider whose territory tags or SERVICE COVERAGE mention Spain needs a reviewed basis.
  const reviewed = review.spain_providers ?? {};
  // General robotics providers answer another question: this page is about humanoid robots.
  const mentions = input.integrators.providers.filter((p) => p.status !== 'general').filter((p) => (p.tags?.territories ?? []).includes('spain') || /spain/i.test(p.fields?.service_coverage ?? ''));
  for (const p of mentions) if (!reviewed[p.id]) problems.push(`spain_providers: ${p.id} mentions Spain in its service coverage but has no reviewed basis`);
  for (const id of Object.keys(reviewed)) if (!mentions.some((p) => p.id === id)) problems.push(`spain_providers: ${id} no longer mentions Spain or is not in the Integrators snapshot`);
  const providers = mentions.filter((p) => reviewed[p.id]).map((p) => {
    const r = reviewed[p.id];
    if (!SPAIN_BASIS[r.basis]) problems.push(`spain_providers.${p.id}: unknown basis ${r.basis}`);
    const pr = excerptProblem(`spain_providers.${p.id}`, p.fields.service_coverage, r.excerpt);
    if (pr) problems.push(pr);
    const roles = p.tags?.roles ?? [];
    return {
      id: p.id, name: p.display_name ?? p.name, path: input.providerPath(p.id), url: httpsUrl(p.url), status: p.status, group: p.group,
      basis: r.basis, coverage: p.fields.service_coverage, excerpt: r.excerpt, roles, roles_text: p.fields.roles,
      supply_role: roles.includes('distribution'), software_only: roles.length > 0 && roles.every((x) => x === 'software'),
      platforms: (p.tags?.platforms ?? []).filter((x) => x !== 'none'), platforms_text: p.fields.humanoid_platforms, reviewed_at: p.fields.reviewed_at, limitations: p.fields.limitations,
    };
  }).sort((a, b) => a.name.localeCompare(b.name));
  // Offers: current versions; exact humanoid model and explicit Spain (ES named, on a stated basis) are separate tests.
  const ix = input.offerIndex;
  const offers = [...ix.offers.keys()].sort().map((id) => currentOffer(ix, id)).map((v) => {
    const humanoid = (v.model_refs ?? []).some((m) => m.kind === 'humanoid' && m.scope === 'exact_model' && input.robotIds.has(Number(m.id)));
    const terr = v.territories ?? [];
    const spain = terr.includes('ES') && !['documented_projects', 'not_established'].includes(v.territory_basis) ? 'explicit' : terr.includes('ES') ? 'project_country' : terr.some((t) => t === 'region:eu' || t === 'region:europe') ? 'region' : terr.includes('region:worldwide') ? 'worldwide' : 'none';
    return { id: v.offer_id, version: v.offer_version_id, title: v.title, path: input.offerPath(v.offer_id), provider: v.provider_name, modality: v.modality, status: v.offer_status, humanoid_exact: humanoid, model_scope: v.model_scope, territories: terr, territory_basis: v.territory_basis, spain, last_checked_at: v.last_checked_at };
  });
  const byModality = Object.fromEntries(Object.keys(MODALITIES).map((m) => {
    const os = offers.filter((o) => o.modality === m);
    return [m, { offers: os.length, humanoid_exact: os.filter((o) => o.humanoid_exact).length, spain_explicit: os.filter((o) => o.spain === 'explicit').length, both: os.filter((o) => o.humanoid_exact && o.spain === 'explicit').map((o) => o.id) }];
  }));
  const rentalBoth = offers.filter((o) => ['equipment_rental', 'raas'].includes(o.modality) && o.humanoid_exact && o.spain === 'explicit');
  const humanoidRentalElsewhere = offers.filter((o) => ['equipment_rental', 'raas'].includes(o.modality) && (o.humanoid_exact || /humanoid/i.test(o.title)) && o.spain !== 'explicit');
  const explicitBuy = listings.filter((l) => l.spain === 'explicit' && l.action === 'buy');
  const counts = {
    links_total: input.links.links.length, spanish_links: spanish.length, humanoid_spanish_links: listings.length,
    humanoid_explicit: listings.filter((l) => l.spain === 'explicit').length, humanoid_storefront: listings.filter((l) => l.spain === 'storefront').length,
    humanoid_explicit_buy: explicitBuy.length, humanoid_robots: uniq(listings.map((l) => l.robot.id)).length, adjacent_spanish_links: adjacent.length,
    providers_mentioning_spain: providers.length,
    providers_humanoid_stated: providers.filter((p) => p.status === 'humanoid' && p.basis === 'stated').length,
    providers_humanoid_stated_supply: providers.filter((p) => p.status === 'humanoid' && p.basis === 'stated' && p.supply_role).length,
    providers_project_only: providers.filter((p) => p.status === 'humanoid' && p.basis === 'project_only').length,
    providers_not_counted: providers.filter((p) => p.status !== 'humanoid').length,
    offers_total: offers.length, rental_humanoid_spain: rentalBoth.length,
  };
  const explicitRobots = uniq(explicitBuy.map((l) => l.robot.name));
  return {
    counts, listings, providers, offers, by_modality: byModality, rental_humanoid_spain: rentalBoth, humanoid_rental_elsewhere: humanoidRentalElsewhere,
    adjacent: { links: adjacent.length, robots: uniq(adjacent.map((l) => l.robot)).sort() },
    short: `To buy: ${explicitBuy.length} reviewed store listing${explicitBuy.length === 1 ? '' : 's'} for ${explicitRobots.length} catalogue humanoid${explicitRobots.length === 1 ? '' : 's'} state${explicitBuy.length === 1 ? 's' : ''} Spain as the territory${explicitRobots.length ? ` (${explicitRobots.join(', ')})` : ''}, and ${counts.humanoid_storefront} more are Spanish or EU storefronts where delivery to Spain still has to be confirmed. A listing is not stock or authorised-reseller status. ${counts.providers_humanoid_stated} humanoid providers name Spain in their own stated coverage (${counts.providers_humanoid_stated_supply} with a distribution role); ${counts.providers_project_only} more only document a project or facility in Spain. To rent: ${rentalBoth.length ? `${rentalBoth.length} rental or RaaS offer${rentalBoth.length === 1 ? '' : 's'} for an exact humanoid model state Spain.` : 'no rental or RaaS offer for an exact humanoid model with explicit Spain coverage is established in the reviewed offers.'}`,
    filters: [
      `Listings: the ${input.links.links.length} reviewed commercial links, kept only when the robot is a catalogue humanoid and the territory text either begins with “Spain” (explicit) or is a Spanish or EU storefront (delivery to Spain not confirmed). Listings with no territory, or a territory elsewhere, are excluded: their delivery to Spain is not established.`,
      `Providers: Integrators providers whose recorded territories or stated service coverage mention Spain (${providers.length}), each with a reviewed basis quoted from that coverage. Only providers the catalogue counts as humanoid-specific are counted; unconfirmed and exception records are listed separately with their scope. A headquarters, office or single project in Spain is not counted as service coverage.`,
      `Offers: the current version of each of the ${offers.length} commercial offers (${input.offers.offers.length} recorded offer versions). Explicit Spain means “ES” in the offer’s territories on a provider, partner or contractual basis; a project country, a European or worldwide region, or a headquarters does not count. Exact humanoid means a reference to an exact catalogue humanoid model.`,
    ],
    dates: { listings_reviewed: range(listings.map((l) => l.reviewed_at)), providers_reviewed: range(providers.map((p) => p.reviewed_at)), offers_checked: range(offers.map((o) => o.last_checked_at)) },
  };
}

function customerAnswer(input) {
  const robotById = new Map(input.robots.map((r) => [r.id, r]));
  const graph = new Map(input.graphRecords.map((g) => [g.record_id, g]));
  const rows = input.deployments.rows;
  const cases = input.cases;
  const ccRows = rows.filter((r) => r.verification_status === 'customer_confirmed');
  const ccCaseIds = new Set(ccRows.map((r) => r.deployment_id || `record:${r.record_id}`));
  const resolved = (r) => { const g = graph.get(r.record_id); const rb = g && g.robot !== null && g.robot !== undefined ? robotById.get(g.robot) : null; return rb && !rb.flagged ? { rb, level: g.level } : null; };
  const out = { humanoid: [], unresolved: [] };
  for (const c of cases) {
    if (!ccCaseIds.has(c.id)) continue;
    const cc = rows.filter((r) => (r.deployment_id || `record:${r.record_id}`) === c.id && r.verification_status === 'customer_confirmed');
    const res = cc.map((r) => ({ r, x: resolved(r) }));
    const hit = res.filter((y) => y.x);
    // Identity is what the customer-classified source records; the catalogue page is only a reference to it.
    const recorded = [];
    for (const { r, x } of res) {
      const identity = { manufacturer: known(r.manufacturer) ? r.manufacturer : null, model: known(r.robot_model) ? r.robot_model : null, version: nz(r.robot_version) ? r.robot_version : null };
      const ref = x ? { id: x.rb.id, name: `${x.rb.name} by ${x.rb.lab}`, path: x.rb.path, level: x.level } : null;
      const key = JSON.stringify([identity, ref?.id ?? null, ref?.level ?? null]);
      if (!recorded.some((y) => y.key === key)) recorded.push({ key, ...identity, text: [identity.manufacturer, identity.model].filter(Boolean).join(' ') || 'Robot not recorded', catalogue_reference: ref });
    }
    const robots = [];
    for (const { x } of hit) if (!robots.some((y) => y.id === x.rb.id)) robots.push({ id: x.rb.id, name: `${x.rb.name} by ${x.rb.lab}`, path: x.rb.path, level: x.level });
    for (const rbt of robots) if (hit.some((y) => y.x.rb.id === rbt.id && y.x.level === 'model')) rbt.level = 'model';
    const entry = {
      id: c.id, path: input.casePath(c), records: c.records, records_customer: cc.length,
      organisations: c.organisations.map((o) => ({ name: o.name, role: o.role, path: input.companyPath(o.id) })),
      // The case status exactly as Deployments reads it (order, tie and latest sources kept), with the same caveat.
      status: { key: c.status.key, label: c.status.label, detail: c.status.detail, as_of: c.status.as_of ?? null, dated: c.status.dated, order: c.status.order ?? null, tie: Boolean(c.status.tie), latest: (c.status.latest ?? []).map((l) => ({ date: l.date ?? null, key: l.key })), caveat: tieNote(c) },
      catalogue_references: robots, scope: robots.some((x) => x.level === 'model') ? 'model' : robots.length ? 'family' : null,
      recorded_robots: recorded.map(({ key: _k, ...y }) => y),
      unresolved_reasons: uniq(cc.map((r) => graph.get(r.record_id)?.robot_reason).filter(Boolean)),
      customer_sources: cc.map((r) => ({ record_id: r.record_id, publisher: r.source_publisher || null, title: r.source_title || null, url: httpsUrl(r.source_url), date: nz(r.publication_date) ? r.publication_date : null, status_recorded: r.operational_status || null, publisher_is_organisation: publisherIsOrganisation(r), organisation: r.organization_name || null, robot_level: resolved(r)?.level ?? null })).sort((a, b) => byDateDesc(a.date, b.date)),
      other_classifications: Object.entries(rows.filter((r) => (r.deployment_id || `record:${r.record_id}`) === c.id && r.verification_status !== 'customer_confirmed').reduce((m, r) => { m[r.verification_status || 'not_recorded'] = (m[r.verification_status || 'not_recorded'] ?? 0) + 1; return m; }, {})).sort(),
    };
    entry.latest_customer_date = entry.customer_sources.find((s) => s.date)?.date ?? null;
    (hit.length ? out.humanoid : out.unresolved).push(entry);
  }
  const order = (a, b) => byDateDesc(a.latest_customer_date, b.latest_customer_date) || a.id.localeCompare(b.id);
  out.humanoid.sort(order); out.unresolved.sort(order);
  const hRecords = out.humanoid.flatMap((c) => c.customer_sources.filter((s) => s.robot_level));
  const statusCounts = Object.fromEntries(Object.keys(CASE_STATUS).map((k) => [k, out.humanoid.filter((c) => c.status.key === k).length]));
  const counts = {
    cases_total: cases.length, records_total: rows.length,
    customer_records_all: ccRows.length, customer_cases_all: ccCaseIds.size,
    humanoid_cases: out.humanoid.length, humanoid_cases_exact: out.humanoid.filter((c) => c.scope === 'model').length, humanoid_cases_family: out.humanoid.filter((c) => c.scope === 'family').length,
    humanoid_customer_records: hRecords.length, humanoid_records_publisher_is_org: hRecords.filter((s) => s.publisher_is_organisation).length,
    unresolved_cases: out.unresolved.length, unresolved_records: out.unresolved.reduce((n, c) => n + c.records_customer, 0),
    humanoid_status: statusCounts, humanoid_undated_status: out.humanoid.filter((c) => !c.status.dated).length,
  };
  return {
    counts, cases: out.humanoid, unresolved: out.unresolved,
    short: `${counts.humanoid_cases} deployment cases have at least one public record classified as “reported by the customer or operator” that resolves to a robot in the Humanoids catalogue: ${counts.humanoid_cases_exact} to an exact model and ${counts.humanoid_cases_family} to a model line only. Their current status as recorded: ${Object.entries(statusCounts).filter(([, n]) => n).map(([k, n]) => `${n} ${CASE_STATUS[k].toLowerCase()}`).join(', ')}. Another ${counts.unresolved_cases} cases carry that classification but their robot does not resolve to a catalogue humanoid; they include quadrupeds and other automation and are listed separately, not counted. This is not an exhaustive list of commercial humanoid deployments, and a customer report of a pilot does not establish payment, autonomy, throughput or reliability.`,
    filters: [
      `Universe: all ${rows.length} public Deployments records in ${cases.length} cases (one case per deployment id). ${ccRows.length} records in ${ccCaseIds.size} cases carry the classification “customer_confirmed”, shown as “Reported by the customer or operator”. That unfiltered universe includes quadrupeds, conventional systems and unresolved robots and is not a humanoid total.`,
      `Humanoid filter: a case is counted when at least one of its customer-classified records resolves, through the public relations graph, to a robot listed in the Humanoids catalogue (records the catalogue flags as an unnamed or uncertain model excluded). Each robot is shown as its source records it (manufacturer, model and version); the catalogue page is linked as a reference: an exact model page when the record names that model, otherwise a model-line page that may describe another generation.`,
      'Case status: read with the same rule as Deployments, from the most recent dated source of the case. When the latest sources disagree, or their dates overlap so their order is not known, the same caveat is shown.',
      'Classification as recorded: the label comes from the catalogue and is not an audit. The source publisher is shown as recorded; it is the named organisation itself only when the names match exactly, otherwise another party (media, maker or partner) that reports or quotes it.',
      'Order: by the date of the most recent customer-classified source, undated last. It is not a ranking.',
    ],
    dates: { sources: range(out.humanoid.flatMap((c) => c.customer_sources.map((s) => s.date))) },
  };
}

function g1Answer(input, review, problems) {
  const spec = review.g1;
  const rb = input.robots.find((r) => r.id === spec.robot_id);
  if (!rb) { problems.push(`g1: robot ${spec.robot_id} is not a published Humanoids page`); return null; }
  if (rb.lab !== spec.lab) problems.push(`g1: robot ${spec.robot_id} is by ${rb.lab}, not ${spec.lab}`);
  const statements = spec.statements.map((s) => {
    const p = excerptProblem(`g1.${s.id}`, rb.record[s.field], s.excerpt);
    if (p) problems.push(p);
    return { ...s, value: rb.record[s.field] };
  });
  // Same name, different robot: every other catalogue record named G1 is listed so it is not confused.
  const namesakes = input.robots.filter((r) => r.id !== rb.id && /^(genie\s+)?g1\b/i.test(String(r.recordName ?? r.name).trim())).map((r) => ({ id: r.id, name: `${r.name} by ${r.lab}`, path: r.path, platform: r.record['Platform / mobility'] ?? null }));
  const links = input.links.links.filter((l) => Number(l.robot_id) === rb.id);
  const configs = links.map((l) => ({ id: l.link_id, edition: editionOf(l), listing: l.source_locator, seller: hostOf(l.target_url), url: httpsUrl(l.target_url), role: l.role, action: l.action, price: l.observed_price || null, territory: l.territory || null, reviewed_at: l.reviewed_at, limitations: l.limitations }))
    .sort((a, b) => Object.keys(EDITIONS).indexOf(a.edition) - Object.keys(EDITIONS).indexOf(b.edition) || a.seller.localeCompare(b.seller) || a.id.localeCompare(b.id));
  const editions = Object.fromEntries(Object.keys(EDITIONS).map((k) => [k, configs.filter((c) => c.edition === k).length]));
  const quoteRoutes = configs.filter((c) => c.role !== 'marketplace');
  const software = input.software.profiles.flatMap((p) => (p.robot_relations ?? []).filter((x) => /\bunitree\s+g1\b/i.test(x.robot)).map((x) => ({ profile: p.id, name: p.name, provider: p.provider, path: input.softwarePath(p.id), version_scope: p.version_scope, robot: x.robot, relationship: x.relationship, evidence: x.evidence, reviewed_at: p.reviewed_at, sources: (x.source_ids ?? []).map((sid) => p.sources.find((s) => s.id === sid)).filter(Boolean).map((s) => ({ title: s.title, url: httpsUrl(s.url), accessed: s.accessed ?? null })) })));
  // Attributed values follow the ledger's own effective rule (buildVerificationView, as on the robot page): only the
  // current, non-retracted, unconflicted claim of each attribute is a present value with a citation. Superseded,
  // retracted, conflicting or out-of-interval events are kept only as labelled history, never as a present value.
  const ledgerView = buildVerificationView(rb.path.split('/')[2], input.verification.events, input.verification.as_of ?? '2026-11-27');
  const ledgerValue = (e) => ({ id: e.event_id, field: e.field, value: e.value, unit: e.unit, conditions: e.conditions, configuration: e.hardware_generation, tier: e.verification_tier, source_url: httpsUrl(e.source_url), source_locator: e.source_locator, source_kind: e.source_kind, verified_at: e.verified_at, recorded_at: e.recorded_at, change_type: e.change_type });
  const metricOf = (field) => (field === 'hrl_status' ? ledgerView.hrl_status : ledgerView.metrics[field]);
  const verification = [];
  const verificationHistory = [];
  for (const e of ledgerView.changelog) {
    const m = metricOf(e.field);
    const supersededBy = ledgerView.changelog.find((x) => x.supersedes_event_id === e.event_id)?.event_id ?? null;
    if (e.current && m?.status === 'source_reported' && m.event_id === e.event_id) { verification.push(ledgerValue(e)); continue; }
    const state = supersededBy ? 'superseded' : e.current && m?.status === 'retracted' ? 'retracted' : e.current && m?.status === 'conflicting_evidence' ? 'conflicting' : 'not_in_effect';
    verificationHistory.push({ ...ledgerValue(e), state, superseded_by: supersededBy });
  }
  const integrators = input.integrators.providers.filter((p) => (p.tags?.platforms ?? []).includes('unitree-g1')).map((p) => ({ id: p.id, name: p.display_name ?? p.name, status: p.status, path: input.providerPath(p.id), roles: p.tags.roles, platforms_text: p.fields.humanoid_platforms }));
  const hardware = input.hardwareFacts.filter((f) => f.robot_model_id === rb.id).length;
  const counts = { listings: configs.length, editions, quote_routes: quoteRoutes.length, software_relations: software.length, software_profiles: uniq(software.map((s) => s.profile)).length, integrators_humanoid: integrators.filter((p) => p.status === 'humanoid').length, verification_current: verification.length, verification_history: verificationHistory.length, hardware_facts: hardware, namesakes: namesakes.length };
  return {
    robot: { id: rb.id, name: `${rb.name} by ${rb.lab}`, path: rb.path, checked: rb.checks.date, sources: rb.checks.urls.map(httpsUrl).filter(Boolean), model_checked: rb.record['Model checked'] ?? null },
    statements, namesakes, configs, editions, quote_routes: quoteRoutes, software, verification, verification_history: verificationHistory, integrators, counts,
    short: `Secondary development (programming with the Unitree SDK) is supported on the G1 EDU configuration, as the catalogue records it from the maker’s page; the catalogue also records that the base G1 does not support secondary development. Which configuration a listing sells matters: of ${configs.length} reviewed store and quote routes for the Unitree G1, ${editions.edu} name an EDU configuration, ${editions.base_named} name the base, and ${editions.unidentified + editions.other_named} do not say which. ${counts.software_profiles} reviewed software profiles document work with the G1 at their own scope; none of them grants a licence or SDK rights for a particular unit. Confirm the configuration, SDK rights and support with the seller before buying.`,
    filters: [
      `Robot: Humanoids catalogue record ${rb.id} (${rb.name} by ${rb.lab}). ${namesakes.length ? `Separate catalogue records with a similar name are not included: ${namesakes.map((n) => n.name).join(', ')}.` : ''}`,
      `Configurations: every reviewed commercial link for record ${rb.id} (${configs.length}), classified by the configuration its listing name states: EDU named, Base or Basic named, application variant, another named configuration, not identified, or an accessory. A listing that does not name the configuration is never assumed to be EDU.`,
      'Software: reviewed Software profiles whose robot relations name the Unitree G1, with the relationship and evidence they record. A repository, model checkpoint or simulation asset documents that work exists; it does not establish a licence, SDK rights or an operating capability for a purchased unit.',
    ],
    dates: { catalogue_checked: rb.checks.date, listings_reviewed: range(configs.map((c) => c.reviewed_at)), software_reviewed: range(software.map((s) => s.reviewed_at)), verification: range(verification.map((v) => v.verified_at)) },
  };
}

function modalitiesAnswer(input, review, problems) {
  const ix = input.offerIndex;
  const robotIds = input.robotIds;
  const current = [...ix.offers.keys()].sort().map((id) => currentOffer(ix, id));
  const kind = (v) => ((v.model_refs ?? []).some((m) => m.kind === 'humanoid' && robotIds.has(Number(m.id))) ? 'humanoid' : (v.model_refs ?? []).some((m) => m.kind === 'other_robot_model') ? 'adjacent' : 'not_disclosed');
  const party = (v, a) => {
    const rows = (ix.responsibilities.get(v.offer_version_id) ?? []).filter((r) => r.activity === a);
    if (!rows.length) return 'not_recorded';
    const roles = uniq(rows.map((r) => r.party_role));
    return roles.length === 1 ? roles[0] : 'shared';
  };
  const modalities = Object.keys(MODALITIES).map((m) => {
    const os = current.filter((v) => v.modality === m);
    const activities = Object.fromEntries(KEY_ACTIVITIES.map((a) => [a, Object.fromEntries(Object.keys(PARTY_LABELS).map((p) => [p, os.filter((v) => party(v, a) === p).length]))]));
    const units = uniq(os.flatMap((v) => (ix.charges.get(v.offer_version_id) ?? []).map((c) => c.billing_unit)).filter((u) => u && u !== 'not_established')).sort();
    const priced = os.filter((v) => (ix.charges.get(v.offer_version_id) ?? []).some((c) => ['fixed', 'from', 'range'].includes(c.price_status))).length;
    return { modality: m, label: MODALITIES[m], offers: os.length, humanoid: os.filter((v) => kind(v) === 'humanoid').length, adjacent: os.filter((v) => kind(v) === 'adjacent').length, not_disclosed: os.filter((v) => kind(v) === 'not_disclosed').length, activities, billing_units: units, with_public_price: priced, minimum_term_known: os.filter((v) => v.minimum_term_months !== null && v.minimum_term_months !== undefined).length, acceptance_stated: os.filter((v) => nz(v.acceptance_criteria)).length };
  });
  const examples = [];
  for (const [m, ids] of Object.entries(review.modality_examples ?? {})) {
    if (!MODALITIES[m]) { problems.push(`modality_examples: unknown modality ${m}`); continue; }
    for (const id of ids) {
      const v = currentOffer(ix, id);
      if (!v) { problems.push(`modality_examples.${m}: offer ${id} is not in the published snapshot`); continue; }
      if (v.modality !== m) problems.push(`modality_examples.${m}: offer ${id} is ${v.modality}`);
      const charges = (ix.charges.get(v.offer_version_id) ?? []).map((c) => ({ kind: c.charge_kind, description: c.description, price_status: c.price_status, amount: c.amount, currency: c.currency, billing_unit: c.billing_unit, billing_period: c.billing_period, tax_basis: c.tax_basis }));
      examples.push({ id: v.offer_id, version: v.offer_version_id, modality: m, title: v.title, provider: v.provider_name, path: input.offerPath(v.offer_id), robot_kind: kind(v), task: v.task_description, last_checked_at: v.last_checked_at, minimum_term_months: v.minimum_term_months ?? null, territories: v.territories ?? [], territory_basis: v.territory_basis, activities: Object.fromEntries(KEY_ACTIVITIES.map((a) => [a, party(v, a)])), charges, limitations: v.limitations });
    }
  }
  const counts = { offers: current.length, humanoid: current.filter((v) => kind(v) === 'humanoid').length, adjacent: current.filter((v) => kind(v) === 'adjacent').length, not_disclosed: current.filter((v) => kind(v) === 'not_disclosed').length };
  const raas = modalities.find((x) => x.modality === 'raas');
  return {
    counts, modalities, examples,
    short: `They differ in who owns the robot, who runs it and what you pay for, but only as far as each offer says. In a purchase the customer normally ends up owning the equipment; a rental lends it for a term; RaaS bills for robot access over time; a robot-delivered service bills for work done. RaaS does not by itself mean the provider operates the robot or guarantees a result: of ${raas.offers} RaaS offers in the snapshot, ${raas.activities.day_to_day_operation.provider} assign day-to-day operation to the provider and ${raas.activities.day_to_day_operation.unknown + raas.activities.day_to_day_operation.not_recorded} leave it not established. Only ${counts.humanoid} of the ${counts.offers} offers name an exact humanoid model; the rest are adjacent robots or undisclosed hardware. No offer establishes a total customer cost, and there is no winner.`,
    filters: [
      `Offers: the current version of each of the ${counts.offers} offers in the commercial offers snapshot (${input.offers.offers.length} recorded versions; an earlier version is never counted twice), grouped by modality as the offer records it. Robot kind: humanoid when it references a catalogue humanoid, adjacent robot when it references another robot model, not disclosed otherwise.`,
      'Responsibilities: for each offer and activity, the party the offer’s responsibility rows assign (provider, customer, shared, third party), “not established” when the rows say the source does not allocate it, and “not recorded” when the offer has no row for that activity. Unknown is never counted as provider or as zero cost.',
      'Examples: selected to show each modality, not a sample of the market; adjacent robots are labelled as such.',
    ],
    dates: { offers_checked: range(current.map((v) => v.last_checked_at)) },
  };
}

// ---------- the model ----------
export function answersModel(input, review) {
  const problems = [];
  if (review?.version !== 1 || !Array.isArray(review.answers)) problems.push('tools/answers-review.json: version 1 with an answers list required');
  const meta = new Map((review.answers ?? []).map((a) => [a.id, a]));
  for (const a of review.answers ?? []) {
    if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(a.slug ?? '')) problems.push(`answers.${a.id}: invalid slug`);
    if (!nz(a.reviewer) || !/^\d{4}-\d{2}-\d{2}$/.test(a.reviewed_at ?? '')) problems.push(`answers.${a.id}: reviewer and reviewed_at (YYYY-MM-DD) required`);
    if (!nz(a.question) || !nz(a.description)) problems.push(`answers.${a.id}: question and description required`);
  }
  const derive = { 'price-includes': priceAnswer, spain: spainAnswer, 'customer-evidence': customerAnswer, 'unitree-g1': g1Answer, modalities: modalitiesAnswer };
  for (const id of Object.keys(derive)) if (!meta.has(id)) problems.push(`answers: ${id} missing from the review file`);
  const inputs = [
    { id: 'humanoids', label: 'Humanoids catalogue', date: String(input.catalogue.snapshot ?? '').slice(0, 10) || null, meaning: 'catalogue export (snapshot) date' },
    { id: 'deployments', label: 'Deployments public records', date: String(input.deployments.snapshot ?? '').slice(0, 10) || null, meaning: 'public preview export date' },
    { id: 'commercial-links', label: 'Robot commercial links', date: String(input.links.exported_at ?? '').slice(0, 10) || null, meaning: 'snapshot export date' },
    { id: 'offers', label: 'Commercial offers', date: String(input.offers.exported_at ?? '').slice(0, 10) || null, meaning: 'snapshot export date', hash: input.offers.content_sha256 ?? null },
    { id: 'integrators', label: 'Integrators', date: String(input.integrators.snapshot ?? '').slice(0, 10) || null, meaning: 'snapshot date' },
    { id: 'software', label: 'Software profiles', date: String(input.software.snapshot ?? '').slice(0, 10) || null, meaning: 'snapshot export date' },
    { id: 'verification', label: 'Attribute verification ledger', date: input.verification.as_of ?? null, meaning: 'ledger as-of date' },
  ];
  const uses = { 'price-includes': ['humanoids', 'commercial-links', 'offers'], spain: ['humanoids', 'commercial-links', 'integrators', 'offers'], 'customer-evidence': ['humanoids', 'deployments'], 'unitree-g1': ['humanoids', 'commercial-links', 'software', 'integrators', 'verification'], modalities: ['offers', 'humanoids'] };
  const answers = [];
  for (const [id, fn] of Object.entries(derive)) {
    const m = meta.get(id);
    if (!m) continue;
    const body = fn(input, review, problems);
    if (!body) continue;
    answers.push({ id, slug: m.slug, path: answerPath(m), markdown: answerMarkdownPath(m), question: m.question, description: m.description, reviewer: m.reviewer, reviewed_at: m.reviewed_at, inputs: inputs.filter((x) => uses[id].includes(x.id)), ...body });
  }
  const content = { version: 1, answers };
  const snapshotId = `answers-${createHash('sha256').update(JSON.stringify(content)).digest('hex').slice(0, 12)}`;
  return { problems, snapshot_id: snapshotId, inputs, answers };
}

// The machine-readable public projection: the same model the pages render, nothing more.
export function answersProjection(m, site) {
  return {
    title: 'Why Humanoid? answers',
    note: 'Source-linked answers derived at build time from the public snapshots listed in inputs. Counts carry their filters; unknown values stay null or are stated as not stated. Records are claims as their sources state them, not verified facts. The same model renders the HTML pages and the Markdown copies.',
    version: 1, snapshot_id: m.snapshot_id, inputs: m.inputs,
    answers: m.answers.map((a) => ({ ...a, url: `${site}${a.path}`, markdown_url: `${site}${a.markdown}` })),
  };
}
