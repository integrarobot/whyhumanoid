// Robot Commercial Links (Javier, 1 Dec 2026): reader and validator of the optional master tab "Robot Commercial Links",
// one reviewed route per row from a catalogue robot to its maker, a directory provider or a marketplace listing.
// Shared by the static exporter (tools/export-robot-links.mjs) and its tests. The Worker
// import does not read this tab, and a workbook without it stays valid everywhere else.
//
// The tab only adds specific, reviewed actions. Every robot page already shows the maker's website from the catalogue
// and the providers the Integrators atlas establishes (tools/robot-routes.mjs); this tab never replaces those facts.
//
// Rules, enforced here rather than read from prose:
// - Exact headers, ids `rcl_` well formed and unique, closed vocabularies, https URLs without credentials, provenance.
// - ROBOT ID must be a current catalogue robot and ROBOT must equal its Robot cell, so a row cannot drift to another
//   generation. PROVIDER ID, when given, must be a humanoid-scope provider of the Integrators atlas.
// - The action must fit the availability (no Buy for a robot in development, a reservation is labelled a
//   reservation) and the scope (only an exact-model row may carry a purchase or reservation action).
// - Ownership: TARGET URL and TARGET REDIRECT belong to the owner of the route (the catalogue Web host for the maker,
//   the provider's recorded website for a provider; the same host or one of its subdomains, www ignored), and SOURCE URL
//   to that owner or to a source already recorded for the robot or the provider. An external checkout would need its
//   own reviewed authorisation, which this version does not model: it fails.
// - A provider row passes the same eligibility as the automatic routes (tools/robot-routes.mjs): a distributor or
//   reseller has the validated distribution role, an integrator the integration role, and an exact-model or
//   model-family row needs the model among the provider's confirmed platforms or a reviewed citation of it; a maker row
//   needs a confirmed platform of that maker. A reference or roadmap mention never becomes a route.

export const TAB = 'Robot Commercial Links';
export const HEADERS = Object.freeze([
  'LINK ID', 'ROBOT ID', 'ROBOT', 'PROVIDER ID', 'ROLE', 'SCOPE', 'AVAILABILITY', 'ACTION', 'TARGET URL', 'TARGET REDIRECT',
  'SOURCE URL', 'SOURCE LOCATOR', 'SOURCE DATE', 'REVIEWED AT', 'TERRITORY', 'LIMITATIONS',
]);
export const PRICE_HEADER = 'OBSERVED PRICE';
const field = (h) => h.toLowerCase().replace(/[^a-z0-9]+/g, '_');

export const ROLE = Object.freeze({
  maker: 'Maker',
  distributor: 'Distributor',
  reseller: 'Reseller',
  integrator: 'Integrator',
  marketplace: 'Marketplace',
});
export const SCOPE = Object.freeze({
  exact_model: 'This model',
  model_family: 'Model family; exact variant to be confirmed',
  maker: 'Other robots of the maker; support for this model to be confirmed',
});
export const AVAILABILITY = Object.freeze({
  orderable: 'Offered for order',
  reservation: 'Reservation or pre-order (not delivery or stock)',
  sales_enquiry: 'Offered on enquiry',
  research_offering: 'Offered to research and development customers',
  pilot_programme: 'Pilot or early-access programme',
  in_development: 'In development',
  not_for_sale: 'Not offered for sale',
  discontinued: 'Discontinued',
  unknown: 'Not established in the source',
});
export const ACTION = Object.freeze({
  buy: 'Order',
  reserve: 'Reserve',
  request_quote: 'Request a quote',
  contact_sales: 'Contact sales',
  apply_pilot: 'Apply for the programme',
  check_availability: 'Check current availability',
  product_information: 'Product information',
});
// Which actions each availability allows. Anything else fails the export.
// A model in development may carry a documented sales enquiry (the maker's own sales route), never a purchase.
export const ALLOWED_ACTIONS = Object.freeze({
  orderable: ['buy', 'request_quote', 'contact_sales', 'check_availability', 'product_information'],
  reservation: ['reserve', 'contact_sales', 'check_availability', 'product_information'],
  sales_enquiry: ['request_quote', 'contact_sales', 'check_availability', 'product_information'],
  research_offering: ['request_quote', 'contact_sales', 'check_availability', 'product_information'],
  pilot_programme: ['apply_pilot', 'contact_sales', 'product_information'],
  in_development: ['contact_sales', 'product_information'],
  not_for_sale: ['product_information'],
  discontinued: ['product_information'],
  unknown: ['check_availability', 'product_information'],
});
// Purchase-type actions: only for the exact model.
export const TRANSACTIONAL = Object.freeze(['buy', 'reserve']);

const LINK_ID = /^rcl_[a-z0-9]+(?:_[a-z0-9]+)*$/;
const PROVIDER_ID = /^int_[a-z0-9]+(?:_[a-z0-9]+)*$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const text = (v) => (v === null || v === undefined ? '' : String(v).trim());
const validDate = (s) => DATE.test(s) && !Number.isNaN(Date.parse(`${s}T00:00:00Z`)) && new Date(`${s}T00:00:00Z`).toISOString().slice(0, 10) === s;
export function safeUrl(value) {
  let u;
  try { u = new URL(value); } catch { return null; }
  return u.protocol === 'https:' && !u.username && !u.password && !/\s/.test(value) && !/[<>"'`]/.test(value) ? u.href : null;
}
// Ownership of a URL by a site: the same host or a subdomain of it, www ignored.
const bare = (h) => String(h).toLowerCase().replace(/^www\./, '');
export function ownedBy(siteUrl, url) {
  let o, h;
  try { o = bare(new URL(siteUrl).hostname); h = bare(new URL(url).hostname); } catch { return false; }
  return h === o || h.endsWith(`.${o}`);
}
const hostOf = (u) => { try { return bare(new URL(u).hostname); } catch { return null; } };
// A maker name as a comparable key: "Agility Robotics" and "Agility", "Figure AI" and "Figure" meet.
export const makerKey = (s) => String(s ?? '').toLowerCase().replace(/[^a-z0-9]/g, '').replace(/(robotics|robot|technologies|technology|ai|inc)$/, '');
// Affiliate or referral tags are never published.
const TRACKING = /[?&](ref|referral|aff|affiliate|utm_[a-z]+|tag|partner|campaign)=/i;
const CURRENCIES = new Set(Intl.supportedValuesOf('currency'));

export function observedPrice(value) {
  const match = /^(?<currency>[A-Z]{3}) (?<amount>(?:0|[1-9]\d{0,8})\.\d{2})$/.exec(value ?? '');
  if (!match || !CURRENCIES.has(match.groups.currency) || Number(match.groups.amount) <= 0) return null;
  return { currency: match.groups.currency, amount: Number(match.groups.amount) };
}

// Retailer product paths. Query strings are allowed only for a documented product-variant selector.
const STOREFRONTS = [
  ['MediaMarkt Spain', /^https:\/\/www\.mediamarkt\.es\/es\/product\/_[a-z0-9-]+-\d+\.html$/],
  ['Bipedal', /^https:\/\/www\.bipedal\.de\/(?:(?:https\/)?wwwbipedalde\/)?(?:agibot|booster-robotics|galbot|kepler|limx|pndbotics|adam|unitree)-[a-z0-9_-]+$/i],
  ['Robots Nation', /^https:\/\/www\.robotsnation\.com\/robots-(?:humanoides|cuadrupedos)\/[a-z0-9-]+\/\?attribute_pa_modelo=[a-z0-9-]+$/],
  ['Murciadrones', /^https:\/\/www\.murciadrones\.es\/producto\/unitree-[a-z0-9-]+\/$/],
  ['Domo Electra', /^https:\/\/www\.domoelectra\.com\/tiendaonline\/\d+-[a-z0-9-]+$/],
  ['Synergy Tech', /^https:\/\/store\.synergytech\.es\/es\/(?:g1|go2)-series\/\d+-[a-z0-9-]+$/],
  ['MERA SHOP', /^https:\/\/merarobotics\.com\/es\/shop\/(?:humanoid-robots|robot-dogs)\/unitree-[a-z0-9-]+$/],
  ['Reichelt', /^https:\/\/www\.reichelt\.com\/es\/es\/shop\/producto\/[a-z0-9_-]+-\d+$/],
  ['RobotShop', /^https:\/\/eu\.robotshop\.com\/es\/products\/[a-z0-9-]+$/],
  ['Generation Robots', /^https:\/\/www\.generationrobots\.com\/en\/\d+-[a-z0-9-]+\.html$/],
  ['Funduino', /^https:\/\/funduino\.com\/es\/products\/[a-z0-9-]+$/],
  ['RBTX', /^https:\/\/rbtx\.es\/es-ES\/components\/humanoid\/[a-z0-9-]+$/],
  ['PcComponentes', /^https:\/\/www\.pccomponentes\.com\/perro-robot-inteligente-loona-[a-z0-9-]+$/],
  ['KEYi Robot', /^https:\/\/keyirobot\.com\/es-es\/products\/petbot\?variant=\d+$/],
  ['Robotix Market', /^https:\/\/robotixmarket\.es\/products\/(?:agibot|booster|unitree)-[a-z0-9-]+$/],
  ['MYBOTSHOP', /^https:\/\/www\.mybotshop\.de\/Unitree-[a-z0-9_-]+$/i],
  ['Generation Robots', /^https:\/\/www\.generationrobots\.com\/en\/\d{6}-[\p{L}\p{N}%_-]+\.html$/u],
  ['RobotShop', /^https:\/\/eu\.robotshop\.com\/products\/[a-z0-9-]+$/],
  ['Robots Europa', /^https:\/\/www\.robotseuropa\.com\/eu-es\/[a-z0-9_-]+\.htm$/i],
  ['Funduino', /^https:\/\/funduino\.com\/products\/[a-z0-9-]+$/],
  ['Terra Robotics', /^https:\/\/terra-robotics\.de\/products\/[a-z0-9-]+$/],
  ['RoboSavvy', /^https:\/\/robosavvy\.co\.uk\/[a-z0-9-]+\.html$/],
  ['Synergy Tech', /^https:\/\/store\.synergytech\.es\/en\/[a-z0-9-]+\/\d+-[a-z0-9-]+$/],
  ['RoboStore', /^https:\/\/robostore\.com\/products\/[a-z0-9-]+$/],
  ['RobotLAB', /^https:\/\/www\.robotlab\.com\/store\/[a-z0-9-]+\/$/],
  ['Unitree Store', /^https:\/\/shop\.unitree\.com\/products\/unitree-(?:g1|r1|go2|as2|r1-d)\?variant=\d+$/],
  ['RobotShop', /^https:\/\/eu\.robotshop\.com\/fr\/products\/agibot-d1-edu-robot-quadrupede-edition-developpement-1$/],
  ['Aditech', /^https:\/\/www\.aditech-uw\.com\/es\/tienda\/\d+-chasing-robot-submarino-m2[a-z0-9-]+\.html$/],
  ['Esomos', /^https:\/\/tienda\.esomos\.com\/producto\/(?:bellabot|kettybot|pudu-holabot|flashbot)\/$/],
  ['Cybersur', /^https:\/\/cybersur\.es\/robot-camarero-gato-bellabot\/$/],
  ['TPV Center', /^https:\/\/www\.tpvcenter\.com\/robot-camarero\/(?:bellabot|kettybot)\/$/],
  ['Hello Robot', /^https:\/\/hello-robot\.com\/purchase\/$/],
];

export const marketplaceName = (url) => STOREFRONTS.find(([, productPath]) => productPath.test(url))?.[0] ?? null;

// Rows of the tab: exact header, then one record per non-empty row. Only this exact title is read: archive copies with
// another title never are. An absent tab returns rows: null.
export function readCommercialLinks(workbook) {
  const values = workbook?.[TAB];
  if (!values) return { rows: null, problems: [] };
  const header = (values[0] ?? []).map(text);
  while (header.length > HEADERS.length && header[header.length - 1] === '') header.pop();
  const headers = header.length === HEADERS.length + 1 ? [...HEADERS, PRICE_HEADER] : HEADERS;
  if (header.length !== headers.length || header.some((h, i) => h !== headers[i])) return { rows: [], problems: [`${TAB}: header must be exactly ${HEADERS.join(' | ')} with optional ${PRICE_HEADER}`] };
  const rows = [];
  const problems = [];
  values.slice(1).forEach((r, i) => {
    const cells = headers.map((_, k) => text(r?.[k]));
    const extra = (r ?? []).slice(headers.length).map(text).filter(Boolean);
    if (cells.every((c) => c === '') && !extra.length) return;
    if (extra.length) problems.push(`${TAB} row ${i + 2}: values beyond the ${headers.length} contract columns`);
    rows.push({ sheet_row: i + 2, ...Object.fromEntries(headers.map((h, k) => [field(h), cells[k]])) });
  });
  return { rows, problems };
}

// Every reason a reader could be misled; empty when the rows can be published.
// catalogue: Map of robot id (string) -> { Robot, Lab, Web, sources: [url] }
// providers: Map of provider id -> { status, url, sources: [url], roles: [role id], confirmed: [platform id], citedRobots: [robot id] }
// platformRobot: Map of platform id -> catalogue robot id (reviewed mapping); platforms: [{ id, maker }]
export function commercialProblems(rows, { catalogue, otherModels = new Map(), providers, platformRobot = new Map(), platforms = [] }) {
  const problems = [];
  const p = (m) => problems.push(m);
  const ids = new Set();
  for (const r of rows ?? []) {
    const at = `${TAB} row ${r.sheet_row} (${r.link_id || 'no id'})`;
    if (!LINK_ID.test(r.link_id)) p(`${at}: invalid LINK ID`);
    else if (ids.has(r.link_id)) p(`${at}: duplicate LINK ID`);
    ids.add(r.link_id);
    for (const f of ['robot_id', 'robot', 'role', 'scope', 'availability', 'action', 'target_url', 'source_url', 'source_locator', 'reviewed_at', 'limitations']) if (!r[f]) p(`${at}: ${f.toUpperCase().replace(/_/g, ' ')} is required`);
    const marketplace = r.role === 'marketplace';
    if (r.observed_price && (!marketplace || r.action !== 'buy' || !observedPrice(r.observed_price))) p(`${at}: OBSERVED PRICE requires an orderable marketplace listing and an ISO currency and amount such as EUR 1234.56`);
    const otherModel = marketplace && /^OR-M-/.test(r.robot_id);
    const robot = (otherModel ? otherModels : catalogue).get(r.robot_id);
    if (r.robot_id && !otherModel && !/^\d+$/.test(r.robot_id)) p(`${at}: ROBOT ID must be a catalogue record number`);
    else if (r.robot_id && !robot) p(`${at}: ROBOT ID ${r.robot_id} is not a current catalogue robot`);
    else if (robot && r.robot !== robot.Robot) p(`${at}: ROBOT "${r.robot}" is not the catalogue Robot cell "${robot.Robot}" of record ${r.robot_id}`);
    if (r.role && !(r.role in ROLE)) p(`${at}: unknown ROLE "${r.role}"`);
    if (r.scope && !(r.scope in SCOPE)) p(`${at}: unknown SCOPE "${r.scope}"`);
    if (r.availability && !(r.availability in AVAILABILITY)) p(`${at}: unknown AVAILABILITY "${r.availability}"`);
    if (r.action && !(r.action in ACTION)) p(`${at}: unknown ACTION "${r.action}"`);
    if (r.availability in ALLOWED_ACTIONS && r.action in ACTION && !ALLOWED_ACTIONS[r.availability].includes(r.action)) p(`${at}: ACTION ${r.action} is not allowed for AVAILABILITY ${r.availability}`);
    if (TRANSACTIONAL.includes(r.action) && r.scope !== 'exact_model') p(`${at}: ACTION ${r.action} needs SCOPE exact_model`);
    // The maker routes its own model; a provider row names a provider of the Integrators atlas in humanoid scope.
    if (r.role === 'maker') {
      if (r.provider_id) p(`${at}: a maker row has no PROVIDER ID`);
      if (r.scope && r.scope !== 'exact_model') p(`${at}: a maker row is for its exact model`);
    } else if (marketplace) {
      if (r.provider_id) p(`${at}: a marketplace listing has no Integrators PROVIDER ID`);
      const seller = marketplaceName(r.target_url);
      const canOrder = r.action === 'buy' && r.availability === 'orderable';
      const canRequestQuote = seller && seller !== 'MediaMarkt Spain' && r.action === 'request_quote' && r.availability === 'sales_enquiry' && ['exact_model', 'model_family'].includes(r.scope);
      const canReserve = seller && seller !== 'MediaMarkt Spain' && r.action === 'reserve' && r.availability === 'reservation' && r.scope === 'exact_model';
      if (!canOrder && !canRequestQuote && !canReserve) p(`${at}: a marketplace listing must support the stated order, reservation or quotation action`);
      if (!seller || r.target_redirect || r.source_url !== r.target_url) p(`${at}: a marketplace listing needs a direct, canonical product URL as both source and target`);
    } else if (r.role) {
      if (!PROVIDER_ID.test(r.provider_id)) p(`${at}: a ${r.role} row needs a PROVIDER ID such as int_example`);
      else if (!providers.has(r.provider_id)) p(`${at}: PROVIDER ID ${r.provider_id} is not in the Integrators atlas`);
      else if (providers.get(r.provider_id).status !== 'humanoid') p(`${at}: PROVIDER ID ${r.provider_id} is not a humanoid-scope provider (status ${providers.get(r.provider_id).status})`);
      else if (robot) {
        const pv = providers.get(r.provider_id);
        const need = { distributor: 'distribution', reseller: 'distribution', integrator: 'integration' }[r.role];
        if (need && !pv.roles.includes(need)) p(`${at}: ${r.provider_id} has no validated ${need} role in the Integrators atlas, so it cannot be a ${r.role} route`);
        const id = Number(r.robot_id);
        const modelEstablished = pv.citedRobots.includes(id) || [...platformRobot].some(([pl, rid]) => rid === id && pv.confirmed.includes(pl));
        const makerEstablished = platforms.some((pl) => pl.maker && pv.confirmed.includes(pl.id) && makerKey(pl.maker) === makerKey(robot.Lab));
        if ((r.scope === 'exact_model' || r.scope === 'model_family') && !modelEstablished) p(`${at}: ${r.provider_id} does not have ${robot.Robot} among its confirmed platforms or reviewed citations, so SCOPE ${r.scope} is not established`);
        if (r.scope === 'maker' && !makerEstablished && !modelEstablished) p(`${at}: ${r.provider_id} has no confirmed platform of ${robot.Lab}, so SCOPE maker is not established`);
      }
    }
    // Ownership of the destination and of the source.
    const owner = r.role === 'maker' ? (robot && safeUrl(robot.Web ?? '') ? robot.Web : null) : providers.get(r.provider_id)?.url ?? null;
    const known = r.role === 'maker' ? (robot?.sources ?? []) : (providers.get(r.provider_id)?.sources ?? []);
    if (r.role && (r.role === 'maker' ? robot : providers.has(r.provider_id))) {
      if (!owner) p(`${at}: the ${r.role === 'maker' ? 'catalogue Web field' : 'provider website'} is not a secure https address, so ownership of the route cannot be established`);
      else {
        for (const f of ['target_url', 'target_redirect']) if (r[f] && safeUrl(r[f]) && !ownedBy(owner, r[f])) p(`${at}: ${f.toUpperCase().replace(/_/g, ' ')} ${hostOf(r[f])} is not on ${r.role === 'maker' ? 'the maker’s site' : 'the provider’s site'} ${hostOf(owner)}`);
        if (r.source_url && safeUrl(r.source_url) && !ownedBy(owner, r.source_url) && !known.some((k) => hostOf(k) && hostOf(k) === hostOf(r.source_url))) p(`${at}: SOURCE URL ${hostOf(r.source_url)} is neither ${hostOf(owner)} nor a source already recorded for this ${r.role === 'maker' ? 'robot' : 'provider'}`);
      }
    }
    for (const f of ['target_url', 'source_url', 'target_redirect']) {
      if (!r[f]) continue;
      if (!safeUrl(r[f])) p(`${at}: ${f.toUpperCase().replace(/_/g, ' ')} must be https without credentials or markup`);
      else if (TRACKING.test(r[f])) p(`${at}: ${f.toUpperCase().replace(/_/g, ' ')} carries a referral or tracking parameter`);
    }
    for (const f of ['reviewed_at', 'source_date']) if (r[f] && !validDate(r[f])) p(`${at}: ${f.toUpperCase().replace(/_/g, ' ')} must be YYYY-MM-DD`);
    for (const f of ['robot', 'territory', 'limitations', 'source_locator']) if (/[<>]/.test(r[f])) p(`${at}: ${f.toUpperCase().replace(/_/g, ' ')} must be plain text`);
  }
  // One maker route per robot and action, and never the same provider twice for a robot.
  const seen = new Set();
  for (const r of rows ?? []) {
    const key = r.role === 'marketplace' ? r.target_url : `${r.robot_id}|${r.role === 'maker' ? 'maker' : r.provider_id}|${r.action}`;
    if (seen.has(key)) p(`${TAB} row ${r.sheet_row}: duplicate route ${key}`);
    seen.add(key);
  }
  return problems;
}

// The public shape, in the tab's order, without workbook row numbers.
export const publicLinks = (rows) => rows.map(({ sheet_row, observed_price, ...rest }) => ({
  ...rest,
  robot_id: /^\d+$/.test(rest.robot_id) ? Number(rest.robot_id) : rest.robot_id,
  ...(observed_price ? { observed_price } : {}),
}));
