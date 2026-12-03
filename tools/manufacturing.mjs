// Manufacturing Evidence: one attributed, dated claim per row. No annualisation or capacity/output totals.
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
export const TAB = 'Manufacturing Evidence';
export const FILE = 'data/companies/manufacturing.json';
export const HEADERS = 'CLAIM ID|COMPANY ID|COMPANY NAME|COMPANY PATH|COMPANY URL|FACILITY|MODELS|METRIC|VALUE|QUALIFIER|UNIT|PERIOD|FACILITY STATUS|AS OF|TARGET PERIOD|EVIDENCE|SOURCE URL|SOURCE PUBLISHER|SOURCE DATE|SOURCE LOCATOR|LIMITATIONS|REVIEWED ON'.split('|');
const fields = HEADERS.map((h) => h.toLowerCase().replaceAll(' ', '_'));
export const METRICS = { capacity: 'Stated capacity', capacity_target: 'Capacity target', production_total: 'Cumulative production', production_rate: 'Reported production rate', production_target: 'Production target', shipments_target: 'Shipments target', cycle_time_target: 'Cycle time target', production_period: 'Production in a period', shipments_period: 'Shipments in a period', cycle_time: 'Cycle time', manufacturing_partnership: 'Manufacturing partnership', disclosure: 'Capacity not quantified', unverified_claim: 'Unsubstantiated third-party claim', identity: 'Manufacturer identity' };
export const STATUS = { reported_operating: 'Reported operating', ramping: 'Ramping', planned: 'Planned / under construction', not_established: 'Not established by this source' };
export const EVIDENCE = { company_statement: 'Company statement', company_statement_via_press: 'Company statement reported by press', public_authority_report: 'Public authority report', press_report: 'Press report; not independently verified', third_party_unverified: 'Third-party claim; not substantiated' };
const root = new URL('../', import.meta.url);
export const readManufacturing = () => existsSync(new URL(FILE, root)) ? JSON.parse(readFileSync(new URL(FILE, root), 'utf8')) : { version: 1, exported_at: null, claims: [] };
const date = (v) => typeof v === 'string' && /^\d{4}(?:-(?:0[1-9]|1[0-2])(?:-(?:0[1-9]|[12]\d|3[01]))?)?$/.test(v) && (!/^\d{4}-\d{2}-\d{2}$/.test(v) || new Date(v).toISOString().slice(0, 10) === v);
const url = (v) => { try { const u = new URL(v); return u.protocol === 'https:' && !u.username && !u.password && !/[\s<>"'`]/.test(v) && !/docs\.google\.com|drive\.google\.com/.test(u.hostname); } catch { return false; } };
const nonNumeric = new Set(['identity', 'disclosure', 'manufacturing_partnership']);
export function manufacturingProblems(s) {
  if (!s || s.version !== 1 || !Array.isArray(s.claims)) return ['Invalid manufacturing snapshot'];
  const problems = [], ids = new Set(), companies = new Map(), paths = new Map();
  if (Object.keys(s).sort().join() !== ['version', 'exported_at', 'claims'].sort().join()) problems.push('Unexpected snapshot fields');
  if (s.claims.length && (!s.exported_at || Number.isNaN(Date.parse(s.exported_at)))) problems.push('Missing export date');
  for (const c of s.claims) {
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
export function fromWorkbook(book, exportedAt) {
  const rows = book[TAB];
  if (!rows) return { version: 1, exported_at: exportedAt, claims: [] };
  if (JSON.stringify(rows[0]) !== JSON.stringify(HEADERS)) throw new Error(`${TAB}: headers differ`);
  const claims = rows.slice(1).filter((r) => r.some((v) => String(v ?? '').trim())).map((r) => {
    if (r.length > HEADERS.length) throw new Error(`${TAB}: unexpected columns`);
    return Object.fromEntries(fields.map((f, i) => [f, f === 'value' ? (String(r[i] ?? '').trim() === '' ? null : Number(r[i])) : String(r[i] ?? '').trim()]));
  });
  const s = { version: 1, exported_at: exportedAt, claims };
  const p = manufacturingProblems(s); if (p.length) throw new Error(p.join('\n'));
  return s;
}
const esc = (v) => String(v ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#39;');
const a = (u, t) => `<a href="${esc(u)}" target="_blank" rel="noopener noreferrer">${esc(t)} ↗</a>`;
export const quantity = (c) => c.value === null ? 'Not disclosed in this source' : `${({ exact: '', up_to: 'up to ', more_than: 'more than ', at_least: 'at least ', approximately: 'approximately ' })[c.qualifier] ?? ''}${new Intl.NumberFormat('en-US').format(c.value)} ${c.unit}${['capacity', 'capacity_target'].includes(c.metric) && c.unit === 'robots' ? ' (period unspecified)' : ''}`;
export function renderManufacturing(company, snapshot = readManufacturing(), { maker = false } = {}) {
  const claims = snapshot.claims.filter((c) => c.company_id === company.id && c.company_path === company.path);
  if (!claims.length && !maker) return '';
  if (!claims.length) return '<section id="manufacturing"><h2>Manufacturing capacity</h2><p>No sourced manufacturing figures have been added to this profile yet. This does not mean the company has no capacity.</p></section>';
  const shown = claims.filter((c) => c.metric !== 'identity');
  return `<section id="manufacturing"><h2>Manufacturing capacity</h2>
<p>Capacity, completed robots and customer deliveries answer different questions. These are dated source claims, not independently audited output. Different models and factory scopes are kept separate.</p>
${shown.map((c) => `<article class="mfg-claim" id="${esc(c.claim_id)}"><h3>${esc(METRICS[c.metric])}: ${esc(quantity(c))}</h3><dl class="kv"><dt>Facility / scope</dt><dd>${esc(c.facility)}</dd><dt>Models</dt><dd>${esc(c.models)}</dd><dt>Period</dt><dd>${esc(c.period)}${c.target_period ? ` · target: ${esc(c.target_period)}` : ''}</dd><dt>Facility status at source date</dt><dd>${esc(STATUS[c.facility_status])}</dd><dt>As of</dt><dd>${esc(c.as_of || 'Not dated in source')}</dd><dt>Evidence</dt><dd>${esc(EVIDENCE[c.evidence])}</dd><dt>Source</dt><dd>${a(c.source_url, c.source_publisher)} · source date: ${esc(c.source_date || 'not stated')} · ${esc(c.source_locator)}</dd></dl><p class="key">${esc(c.limitations)}</p><p class="meta">Reviewed ${esc(c.reviewed_on)}</p></article>`).join('\n')}
<p class="key">No monthly or hourly figure is annualised. No capacities are summed. <a href="/companies/#manufacturing-coverage">See coverage and definitions</a>.</p></section>`;
}
export function manufacturingSummary(company, snapshot = readManufacturing()) {
  const claims = snapshot.claims.filter((c) => c.company_id === company.id && c.company_path === company.path && c.metric !== 'identity');
  if (!claims.length) return '<span class="na">No figures added</span>';
  const caps = claims.filter((c) => ['capacity', 'capacity_target'].includes(c.metric));
  const out = claims.filter((c) => ['production_total', 'production_period', 'production_rate'].includes(c.metric));
  const c = caps[0] ?? out[0];
  return `<a href="${esc(company.path)}#manufacturing">${c ? `${esc(METRICS[c.metric])}: ${esc(quantity(c))} · ${esc(c.as_of || 'date not stated')}` : 'Sources and disclosure limits'}</a>`;
}
export function renderManufacturingCoverage(snapshot = readManufacturing()) {
  const groups = new Map(); for (const c of snapshot.claims) if (!groups.has(c.company_id)) groups.set(c.company_id, c);
  return `<section id="manufacturing-coverage"><h2>Manufacturing capacity and production</h2><p>Reviewed coverage: ${groups.size} manufacturers, ${snapshot.claims.filter((c) => c.metric !== 'identity').length} sourced manufacturing claims. Coverage is selective, not a census or a ranking. A missing figure means it has not been established here, never zero capacity.</p><p><b>Capacity</b> is a source's stated manufacturing capability; <b>capacity target</b> is an intended level, including ramp plans. <b>production targets</b> and <b>shipments targets</b> are plans, not completed units. <b>Production</b> counts completed robots in its stated period; a <b>reported production rate</b> retains the source’s original time unit; <b>shipments</b> count deliveries as the source defines them. A <b>cycle time</b> is a design or demonstrated cadence, not sustained output; a <b>cycle time target</b> is explicitly planned. Plans, company reports and unsubstantiated third-party claims remain labelled separately.</p><ul>${[...groups.values()].sort((a,b) => a.company_name.localeCompare(b.company_name)).map((c) => `<li><a href="${esc(c.company_path)}#manufacturing">${esc(c.company_name)}</a></li>`).join('')}</ul><p class="key">Reviewed ${esc(snapshot.claims.map((c) => c.reviewed_on).sort().at(-1) ?? 'not yet')}. Claims retain their original dates; review does not make an older figure current. Factory, network and model scopes can differ, so no market total is calculated.</p></section>`;
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const from = process.argv.includes('--from') ? process.argv[process.argv.indexOf('--from') + 1] : null;
    const check = process.argv.includes('--check');
    const snap = readManufacturing();
    if (check) {
      const p = manufacturingProblems(snap); if (p.length) throw new Error(p.join('\n'));
      if (from && JSON.stringify(fromWorkbook(JSON.parse(readFileSync(from)), snap.exported_at)) !== JSON.stringify(snap)) throw new Error('Workbook differs from manufacturing snapshot');
    } else if (from) {
      const at = process.argv[process.argv.indexOf('--exported-at') + 1];
      if (!process.argv.includes('--exported-at') || Number.isNaN(Date.parse(at))) throw new Error('--exported-at required');
      const next = fromWorkbook(JSON.parse(readFileSync(from)), new Date(at).toISOString());
      mkdirSync(new URL('data/companies/', root), { recursive: true }); writeFileSync(new URL(FILE, root), `${JSON.stringify(next, null, 2)}\n`);
    } else throw new Error('Use --check [--from private-export] or --from private-export --exported-at ISO');
    console.log(`Manufacturing Evidence: ${readManufacturing().claims.length} claims valid.`);
  } catch (e) { console.error(e.message); process.exitCode = 1; }
}
