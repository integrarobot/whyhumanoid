// Manufacturing Evidence: one attributed, dated claim per row. No annualisation or capacity/output totals.
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { TAB, FILE, HEADERS, METRICS, STATUS, EVIDENCE, manufacturingProblems } from '../server/src/manufacturing/contract.js';
export { TAB, FILE, HEADERS, METRICS, STATUS, EVIDENCE, manufacturingProblems } from '../server/src/manufacturing/contract.js';
const fields = HEADERS.map((h) => h.toLowerCase().replaceAll(' ', '_'));
const root = new URL('../', import.meta.url);
export const readManufacturing = () => existsSync(new URL(FILE, root)) ? JSON.parse(readFileSync(new URL(FILE, root), 'utf8')) : { version: 1, exported_at: null, claims: [] };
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
