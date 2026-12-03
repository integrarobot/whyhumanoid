// Public manufacturing contract shared by web export, API and MCP. No filesystem, database or conversions.
export const TAB = 'Manufacturing Evidence';
export const FILE = 'data/companies/manufacturing.json';
export const HEADERS = 'CLAIM ID|COMPANY ID|COMPANY NAME|COMPANY PATH|COMPANY URL|FACILITY|MODELS|METRIC|VALUE|QUALIFIER|UNIT|PERIOD|FACILITY STATUS|AS OF|TARGET PERIOD|EVIDENCE|SOURCE URL|SOURCE PUBLISHER|SOURCE DATE|SOURCE LOCATOR|LIMITATIONS|REVIEWED ON'.split('|');
const fields = HEADERS.map((h) => h.toLowerCase().replaceAll(' ', '_'));
export const METRICS = { capacity: 'Stated capacity', capacity_target: 'Capacity target', production_total: 'Cumulative production', production_rate: 'Reported production rate', production_target: 'Production target', shipments_target: 'Shipments target', cycle_time_target: 'Cycle time target', production_period: 'Production in a period', shipments_period: 'Shipments in a period', cycle_time: 'Cycle time', manufacturing_partnership: 'Manufacturing partnership', disclosure: 'Capacity not quantified', unverified_claim: 'Unsubstantiated third-party claim', identity: 'Manufacturer identity' };
export const STATUS = { reported_operating: 'Reported operating', ramping: 'Ramping', planned: 'Planned / under construction', not_established: 'Not established by this source' };
export const EVIDENCE = { company_statement: 'Company statement', company_statement_via_press: 'Company statement reported by press', public_authority_report: 'Public authority report', press_report: 'Press report; not independently verified', third_party_unverified: 'Third-party claim; not substantiated' };
const date = (v) => typeof v === 'string' && /^\d{4}(?:-(?:0[1-9]|1[0-2])(?:-(?:0[1-9]|[12]\d|3[01]))?)?$/.test(v) && (!/^\d{4}-\d{2}-\d{2}$/.test(v) || new Date(v).toISOString().slice(0, 10) === v);
const url = (v) => { try { const u = new URL(v); return u.protocol === 'https:' && !u.username && !u.password && !/[\s<>"'`]/.test(v) && !/docs\.google\.com|drive\.google\.com/.test(u.hostname); } catch { return false; } };
const nonNumeric = new Set(['identity', 'disclosure', 'manufacturing_partnership']);
export function manufacturingProblems(s) {
  if (!s || s.version !== 1 || !Array.isArray(s.claims)) return ['Invalid manufacturing snapshot'];
  const problems = [], ids = new Set(), companies = new Map(), paths = new Map();
  if (Object.keys(s).sort().join() !== ['version', 'exported_at', 'claims'].sort().join()) problems.push('Unexpected snapshot fields');
  if (s.claims.length > 5000) return ['Too many manufacturing claims'];
  if (s.claims.length && (typeof s.exported_at !== 'string' || !/^\d{4}-\d{2}-\d{2}T/.test(s.exported_at) || Number.isNaN(Date.parse(s.exported_at)))) problems.push('Missing export date');
  for (const c of s.claims) {
    if (!c || typeof c !== 'object' || Array.isArray(c)) { problems.push('Invalid manufacturing claim'); continue; }
    for (const f of fields.filter(f => f !== 'value')) if (typeof c[f] !== 'string' || c[f].length > 4000 || /[<>\u0000-\u0008]/.test(c[f])) problems.push('Invalid manufacturing field type or size');
    const p = (m) => problems.push(`${c.claim_id || 'claim'}: ${m}`);
    if (Object.keys(c).sort().join() !== [...fields].sort().join()) p('Unexpected or missing fields');
    if (!/^mfg_[a-z0-9_]+$/.test(c.claim_id) || ids.has(c.claim_id)) p('Invalid or duplicate claim id');
    ids.add(c.claim_id);
    if (!/^(mfr|orm|org|lst|mfg)_[a-z0-9_]+$/.test(c.company_id)) p('Invalid company id');
    if (!/^\/companies\/[a-z0-9]+(?:-[a-z0-9]+)*\/$/.test(c.company_path)) p('Invalid company path');
    const identity = JSON.stringify([c.company_name, c.company_path, c.company_url]);
    if (companies.has(c.company_id) && companies.get(c.company_id) !== identity) p('Conflicting company identity');
    companies.set(c.company_id, identity);
    if (paths.has(c.company_path) && paths.get(c.company_path) !== c.company_id) p('Ambiguous company path');
    paths.set(c.company_path, c.company_id);
    if (!Object.hasOwn(METRICS, c.metric) || !Object.hasOwn(STATUS, c.facility_status) || !Object.hasOwn(EVIDENCE, c.evidence)) p('Unknown vocabulary');
    if (!['exact', 'up_to', 'more_than', 'at_least', 'approximately', 'not_disclosed'].includes(c.qualifier)) p('Unknown qualifier');
    if (nonNumeric.has(c.metric)) { if (c.value !== null || c.qualifier !== 'not_disclosed' || c.unit !== '') p('Unknown quantity must be null, never zero'); }
    else if (!Number.isFinite(c.value) || c.value <= 0 || !c.unit || c.qualifier === 'not_disclosed') p('Quantity must be positive with unit and qualifier');
    if (['capacity', 'capacity_target'].includes(c.metric) && !['robots/year', 'robots/month', 'robots/day', 'robots'].includes(c.unit)) p('Capacity requires original robot units or rate');
    if (['production_total', 'production_period', 'shipments_period'].includes(c.metric) && c.unit !== 'robots') p('Output requires robot units');
    if (['production_rate', 'production_target'].includes(c.metric) && !['robots/year', 'robots/month', 'robots/day', ...(c.metric === 'production_target' ? ['robots'] : [])].includes(c.unit)) p('Production rate or target requires original units');
    if (c.metric === 'shipments_target' && c.unit !== 'robots') p('Shipments target requires robot units');
    if (['cycle_time', 'cycle_time_target'].includes(c.metric) && !['hours/robot', 'minutes/robot'].includes(c.unit)) p('Cycle requires time per robot');
    if ((c.metric === 'unverified_claim') !== (c.evidence === 'third_party_unverified')) p('Unverified claims must remain explicitly unverified');
    if (!url(c.source_url) || !url(c.company_url)) p('Invalid public https URL');
    if ((c.as_of !== '' && !date(c.as_of)) || (c.source_date !== '' && !date(c.source_date)) || !/^\d{4}-\d{2}-\d{2}$/.test(c.reviewed_on) || !date(c.reviewed_on)) p('Invalid date');
    if (c.as_of > c.reviewed_on || c.source_date > c.reviewed_on) p('Source or event after review');
    for (const k of fields.filter((f) => !['value', 'unit', 'target_period', 'as_of', 'source_date'].includes(f))) if (typeof c[k] !== 'string' || !c[k].trim() || /[<>\u0000-\u0008]/.test(c[k])) p(`Invalid text ${k}`);
  }
  return problems;
}
