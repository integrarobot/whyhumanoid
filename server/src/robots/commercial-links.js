// Robot Commercial Links (Javier, 1 Dec 2026): reader and validator of the optional master tab "Robot Commercial Links",
// one reviewed route per row from a catalogue robot to the place where a reader can act on it: the maker, or a provider
// of the Integrators directory. Shared by the static exporter (tools/export-robot-links.mjs) and its tests. The Worker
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

export const TAB = 'Robot Commercial Links';
export const HEADERS = Object.freeze([
  'LINK ID', 'ROBOT ID', 'ROBOT', 'PROVIDER ID', 'ROLE', 'SCOPE', 'AVAILABILITY', 'ACTION', 'TARGET URL', 'TARGET REDIRECT',
  'SOURCE URL', 'SOURCE LOCATOR', 'SOURCE DATE', 'REVIEWED AT', 'TERRITORY', 'LIMITATIONS',
]);
const field = (h) => h.toLowerCase().replace(/[^a-z0-9]+/g, '_');

export const ROLE = Object.freeze({
  maker: 'Maker',
  distributor: 'Distributor',
  reseller: 'Reseller',
  integrator: 'Integrator',
});
export const SCOPE = Object.freeze({
  exact_model: 'This model',
  model_family: 'Model family; support for this model to be confirmed',
  maker: 'Maker’s robots; support for this model to be confirmed',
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
export const ALLOWED_ACTIONS = Object.freeze({
  orderable: ['buy', 'request_quote', 'contact_sales', 'check_availability', 'product_information'],
  reservation: ['reserve', 'contact_sales', 'check_availability', 'product_information'],
  sales_enquiry: ['request_quote', 'contact_sales', 'check_availability', 'product_information'],
  research_offering: ['request_quote', 'contact_sales', 'check_availability', 'product_information'],
  pilot_programme: ['apply_pilot', 'contact_sales', 'product_information'],
  in_development: ['product_information'],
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
// Affiliate or referral tags are never published.
const TRACKING = /[?&](ref|referral|aff|affiliate|utm_[a-z]+|tag|partner|campaign)=/i;

// Rows of the tab: exact header, then one record per non-empty row. Only this exact title is read: archive copies with
// another title never are. An absent tab returns rows: null.
export function readCommercialLinks(workbook) {
  const values = workbook?.[TAB];
  if (!values) return { rows: null, problems: [] };
  const header = (values[0] ?? []).map(text);
  while (header.length > HEADERS.length && header[header.length - 1] === '') header.pop();
  if (header.length !== HEADERS.length || header.some((h, i) => h !== HEADERS[i])) return { rows: [], problems: [`${TAB}: header must be exactly ${HEADERS.join(' | ')}`] };
  const rows = [];
  const problems = [];
  values.slice(1).forEach((r, i) => {
    const cells = HEADERS.map((_, k) => text(r?.[k]));
    const extra = (r ?? []).slice(HEADERS.length).map(text).filter(Boolean);
    if (cells.every((c) => c === '') && !extra.length) return;
    if (extra.length) problems.push(`${TAB} row ${i + 2}: values beyond the ${HEADERS.length} contract columns`);
    rows.push({ sheet_row: i + 2, ...Object.fromEntries(HEADERS.map((h, k) => [field(h), cells[k]])) });
  });
  return { rows, problems };
}

// Every reason a reader could be misled; empty when the rows can be published.
// catalogue: Map of robot id (string) -> { Robot, Web }; providers: Map of provider id -> { status }.
export function commercialProblems(rows, { catalogue, providers }) {
  const problems = [];
  const p = (m) => problems.push(m);
  const ids = new Set();
  for (const r of rows ?? []) {
    const at = `${TAB} row ${r.sheet_row} (${r.link_id || 'no id'})`;
    if (!LINK_ID.test(r.link_id)) p(`${at}: invalid LINK ID`);
    else if (ids.has(r.link_id)) p(`${at}: duplicate LINK ID`);
    ids.add(r.link_id);
    for (const f of ['robot_id', 'robot', 'role', 'scope', 'availability', 'action', 'target_url', 'source_url', 'source_locator', 'reviewed_at', 'limitations']) if (!r[f]) p(`${at}: ${f.toUpperCase().replace(/_/g, ' ')} is required`);
    const robot = catalogue.get(r.robot_id);
    if (r.robot_id && !/^\d+$/.test(r.robot_id)) p(`${at}: ROBOT ID must be a catalogue record number`);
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
    } else if (r.role) {
      if (!PROVIDER_ID.test(r.provider_id)) p(`${at}: a ${r.role} row needs a PROVIDER ID such as int_example`);
      else if (!providers.has(r.provider_id)) p(`${at}: PROVIDER ID ${r.provider_id} is not in the Integrators atlas`);
      else if (providers.get(r.provider_id).status !== 'humanoid') p(`${at}: PROVIDER ID ${r.provider_id} is not a humanoid-scope provider (status ${providers.get(r.provider_id).status})`);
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
    const key = `${r.robot_id}|${r.role === 'maker' ? 'maker' : r.provider_id}|${r.action}`;
    if (seen.has(key)) p(`${TAB} row ${r.sheet_row}: duplicate route ${key}`);
    seen.add(key);
  }
  return problems;
}

// The public shape, in the tab's order, without workbook row numbers.
export const publicLinks = (rows) => rows.map(({ sheet_row, ...rest }) => ({ ...rest, robot_id: Number(rest.robot_id) }));
