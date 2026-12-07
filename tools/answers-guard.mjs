// Public data guard for the answers projection (data/answers/answers.json, 7 Dec 2026). The file is a new public
// projection of public snapshots only, so it is checked narrowly instead of being exempted:
// - every key belongs to the answer model's own vocabulary (an unexpected key is a new field that needs review);
// - no key is a paid Deployments field (server/src/access/fields.js);
// - every premium-style identifier it holds is a public Deployments record or case id (data/preview/deployments.json);
// - every link is https without credentials;
// - its bytes are exactly the build of tools/build-pages.mjs from the public inputs (when the build is supplied).
// Used by tools/check-public.mjs; negative regressions in tools/test-answers.mjs.

export const ANSWERS_PUBLIC_KEYS = Object.freeze(new Set([
  'acceptance_stated', 'accessed', 'accessory', 'action', 'activities', 'adjacent', 'adjacent_spanish_links',
  'amount', 'ann', 'answers', 'application_variant', 'as_of', 'asset_ownership', 'availability', 'base_named',
  'basis', 'billing_period', 'billing_unit', 'billing_units', 'both', 'by_modality', 'cases', 'cases_total',
  'catalogue_checked', 'catalogue_reference', 'catalogue_references', 'catalogue_robots', 'catalogue_with_amount',
  'caveat', 'change_type', 'charges', 'charging', 'checked', 'components', 'conditions', 'configs', 'configuration',
  'counts', 'coverage', 'currency', 'customer', 'customer_cases_all', 'customer_records_all', 'customer_sources',
  'date', 'date_meaning', 'dated', 'dates', 'day_to_day_operation', 'description', 'detail', 'edition', 'editions',
  'edu', 'equipment', 'equipment_purchase', 'equipment_rental', 'evidence', 'examples', 'excerpt', 'field',
  'filters', 'from', 'group', 'hardware_facts', 'hash', 'humanoid', 'humanoid_cases', 'humanoid_cases_exact',
  'humanoid_cases_family', 'humanoid_customer_records', 'humanoid_exact', 'humanoid_explicit',
  'humanoid_explicit_buy', 'humanoid_links', 'humanoid_links_with_price', 'humanoid_records_publisher_is_org',
  'humanoid_rental_elsewhere', 'humanoid_robots', 'humanoid_spanish_links', 'humanoid_status', 'humanoid_storefront',
  'humanoid_undated_status', 'id', 'import', 'inputs', 'installation', 'integrators', 'integrators_humanoid', 'key',
  'kind', 'label', 'last_checked_at', 'latest', 'latest_customer_date', 'level', 'limitations', 'links',
  'links_reviewed', 'links_total', 'listing', 'listings', 'listings_reviewed', 'maintenance', 'manufacturer',
  'markdown', 'markdown_url', 'meaning', 'minimum_term_known', 'minimum_term_months', 'modalities', 'modality',
  'model', 'model_checked', 'model_scope', 'name', 'namesakes', 'not_disclosed', 'not_recorded',
  'not_stated_by_component', 'note', 'offer', 'offers', 'offers_checked', 'offers_total', 'op', 'operation', 'order',
  'organisation', 'organisations', 'other_classifications', 'other_named', 'path', 'pilot', 'platform', 'platforms',
  'platforms_text', 'price', 'price_status', 'profile', 'provider', 'providers', 'providers_humanoid_stated',
  'providers_humanoid_stated_supply', 'providers_mentioning_spain', 'providers_not_counted',
  'providers_project_only', 'providers_reviewed', 'publisher', 'publisher_is_organisation', 'question',
  'quote_routes', 'raas', 'record_id', 'recorded_at', 'recorded_robots', 'records', 'records_customer',
  'records_total', 'relationship', 'rental_humanoid_spain', 'reviewed_at', 'reviewer', 'robot', 'robot_kind',
  'robot_level', 'robotized_service', 'robots', 'role', 'roles', 'roles_text', 'scope', 'seller', 'shared',
  'shipping', 'short', 'slug', 'snapshot_id', 'software', 'software_only', 'software_profiles', 'software_relations',
  'software_reviewed', 'source_kind', 'source_locator', 'source_url', 'sources', 'spain', 'spain_explicit',
  'spanish_links', 'state', 'statements', 'status', 'status_recorded', 'superseded_by', 'supervision', 'supply_role',
  'support', 'task', 'tax', 'tax_basis', 'territories', 'territory', 'territory_basis', 'text', 'third_party', 'tie',
  'tier', 'title', 'to', 'unc', 'unidentified', 'unit', 'unknown', 'unresolved', 'unresolved_cases',
  'unresolved_reasons', 'unresolved_records', 'url', 'value', 'verification', 'verification_current',
  'verification_history', 'verified_at', 'version', 'version_scope', 'with_public_price',
]));
export const PREMIUM_ID = /\b(?:rec|clm|dep|lnk|src|mdl|res)_[a-z0-9]+_[a-z0-9_]+\b/g;
const URL_KEYS = new Set(['url', 'source_url', 'markdown_url']);

export function answersPublicProblems(json, { publicIds, paidKeys = [], expected = null, text = null } = {}) {
  const problems = [];
  const paid = new Set(paidKeys);
  const walk = (v, where) => {
    if (Array.isArray(v)) { v.forEach((x, i) => walk(x, `${where}[${i}]`)); return; }
    if (v && typeof v === 'object') {
      for (const [k, x] of Object.entries(v)) {
        if (paid.has(k)) problems.push(`${where}.${k}: paid Deployments field`);
        else if (!ANSWERS_PUBLIC_KEYS.has(k)) problems.push(`${where}.${k}: unexpected key`);
        if (URL_KEYS.has(k) && x !== null) {
          let ok = false;
          try { const u = new URL(x); ok = u.protocol === 'https:' && !u.username && !u.password; } catch { ok = false; }
          if (!ok) problems.push(`${where}.${k}: not an https link without credentials`);
        }
        walk(x, `${where}.${k}`);
      }
    }
  };
  walk(json, '$');
  const serialised = text ?? JSON.stringify(json);
  for (const id of new Set(serialised.match(PREMIUM_ID) ?? [])) if (!publicIds?.has(id)) problems.push(`identifier ${id} is not a public Deployments record or case`);
  if (expected !== null && text !== null && text !== expected) problems.push('differs from the build of public inputs (node tools/build-pages.mjs)');
  return problems;
}
