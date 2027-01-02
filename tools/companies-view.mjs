// Companies directory (/companies/) and the role and component sections of a company page (26 Dec 2026). Static and
// complete without JavaScript; assets/companies.js only filters the rows. Roles come from tools/company-roles.mjs.
import { PUBLIC_TEXT_RULES } from '../server/src/public/text.js';
import { COUNTRY_BASIS, FILTER_ROLES, INTEGRATOR_SCOPES, MAKER_STATES, PRODUCT_KINDS, hasRole, kindHeading } from './company-roles.mjs';
import { relationsOfComponent } from './components-view.mjs';
import { SCOPES, renderCompanyProfiles } from './component-manufacturing.mjs';

const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const external = (u, label) => `<a href="${esc(u)}" rel="noopener noreferrer">${esc(label)} ↗</a>`;
const clip = (v, n) => { const s = String(v ?? '').trim(); return s.length > n ? `${s.slice(0, n - 1).replace(/\s+\S*$/, '')}…` : s; };
const by = (xs, key) => { const m = new Map(); for (const x of xs) m.set(key(x), [...(m.get(key(x)) ?? []), x]); return m; };
const profilesOf = (cm, parts) => [...new Set(parts.filter((p) => p.made).map((p) => cm.manufacturing?.byId.get(p.id)).filter(Boolean))];

// ---------- company page: roles ----------
export function renderRoles(entry) {
  if (!entry.roles.length) return '';
  return `<section id="roles" class="co-roles"><h2>Roles and evidence</h2><dl class="kv">${entry.roles.map((r) => `<dt>${esc(r.label)}</dt><dd>${r.bases.map((b) => (b.href ? `<a href="${esc(b.href)}">${esc(b.text)}</a>` : esc(b.text))).join('<br>')}</dd>`).join('')}</dl><p class="key">Each role rests on the record linked beside it. A role that is not listed has not been established here.</p></section>`;
}

// ---------- company page: components ----------
const MAX_SPECS = 5;
const scopesOf = (r) => String(r.evidence_scope ?? '').split(';').map((x) => x.trim()).filter(Boolean);
const specLabel = (W, x) => { const regime = [x.qualifier ? W.QUALIFIER_LABEL[x.qualifier] ?? x.qualifier : null, x.variant].filter(Boolean).join(', '); return `${W.metricLabel(x.metric)}${regime ? ` (${regime})` : ''}`; };
// The family's own figures first, then the common ones, then the record's order. Every figure keeps its conditions.
export function keySpecs(W, product) {
  const specs = W.parseSpecs(product.technical_specifications);
  const order = [...(W.FAMILIES[W.familyOf(product)]?.metrics ?? []), ...W.COMMON_METRICS];
  const rank = (x) => { const i = order.indexOf(x.metric); return i < 0 ? order.length : i; };
  return specs.map((x, i) => [x, i]).sort((a, b) => rank(a[0]) - rank(b[0]) || a[1] - b[1]).slice(0, MAX_SPECS).map(([x]) => x);
}
// Limitations as recorded. A clause worded as an instruction to editors stays on the product page, which is linked.
export function readerLimits(value) {
  const all = String(value ?? '').split(/(?<=[.;])\s+/).filter(Boolean);
  const kept = all.filter((x) => !PUBLIC_TEXT_RULES.some(([, rule]) => rule.test(x)));
  return { text: kept.join(' ').replace(/;$/, '.'), complete: kept.length === all.length };
}
function limitsHtml(W, p) {
  const recorded = p.product.limitations || p.product.drawbacks;
  if (!recorded) return '<span class="na">Not recorded</span>';
  const { text, complete } = readerLimits(recorded);
  const more = complete && text.length <= 320 ? '' : ` <a href="${W.pathOf(p.id)}">All limitations</a>`;
  return `${esc(clip(text, 320))}${more}`.trim();
}
function productHtml(W, cm, p) {
  const r = p.product;
  const specs = keySpecs(W, r);
  const total = W.parseSpecs(r.technical_specifications).length;
  const uses = relationsOfComponent(cm, p.id);
  const scope = scopesOf(r).map((k) => W.EVIDENCE_LABEL[k] ?? k).join('; ');
  const profile = p.made ? cm.manufacturing?.byId.get(p.id) : null;
  const sources = [...new Map(specs.map((s) => [s.source_url, s])).values()];
  const main = /^https:\/\//.test(r.main_source_url ?? '') && !sources.some((s) => s.source_url === r.main_source_url) ? r.main_source_url : null;
  return `<li class="co-prod" id="${esc(p.id.toLowerCase())}"><h4><a href="${W.pathOf(p.id)}">${esc(p.name)}</a></h4>
<p class="meta">${esc(p.id)}${p.role === 'Manufacturer' ? '' : ` · Role as recorded: ${esc(p.role)}`}${r.status ? ` · ${esc(clip(r.status, 140))}` : ''}</p>
<p>${r.function || r.principle ? esc(clip(r.function ?? r.principle, 260)) : '<span class="na">Function not recorded</span>'}</p>
${specs.length ? `<table class="co-specs"><caption>Selected figures as the source states them${total > specs.length ? ` (${specs.length} of ${total})` : ''}</caption><thead><tr><th scope="col">Figure</th><th scope="col">Value</th><th scope="col">Conditions</th></tr></thead><tbody>${specs.map((s) => `<tr><th scope="row">${esc(specLabel(W, s))}</th><td>${esc([s.value, s.unit].filter(Boolean).join(' '))}</td><td>${s.conditions ? esc(s.conditions) : '<span class="na">Not stated</span>'}</td></tr>`).join('')}</tbody></table>` : '<p class="na">No structured figures recorded.</p>'}
<dl class="kv co-ev">${[
    ['Evidence', scope ? esc(scope) : '<span class="na">Not classified</span>'],
    ['Checked', r.checked_at ? esc(r.checked_at) : '<span class="na">Not recorded</span>'],
    ...(sources.length || main ? [['Sources', [...sources.map((s) => `${external(s.source_url, new URL(s.source_url).hostname.replace(/^www\./, ''))}${s.locator ? ` <span class="dim">${esc(s.locator)}</span>` : ''}`), ...(main ? [external(main, new URL(main).hostname.replace(/^www\./, ''))] : [])].join('<br>')]] : []),
    ['Limits', limitsHtml(W, p)],
    ...(p.made ? [['Production', profile ? `<a href="#${esc(profile.key)}">${esc(SCOPES[profile.scope].label)}</a>` : '<span class="na">Site and process not established here</span>']] : []),
    ['Documented use in robots', uses.length ? uses.map((u) => `<a href="${esc(u.robot_path ?? W.pathOf(p.id))}#${esc(u.relation_id)}">${esc(u.robot_name)}</a> <span class="dim">${esc([u.joint_or_subsystem, cm.linkVocab?.configuration_kind?.find((v) => v.id === u.configuration_kind)?.label].filter(Boolean).join(' · '))}</span>`).join('<br>') : '<span class="na">None recorded</span>'],
  ].map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl></li>`;
}
export function renderCompanyComponents(entry, cm, W) {
  const { c, parts } = entry;
  const software = (c.components ?? []).filter((r) => r.software);
  if (!parts.length && !software.length) return '';
  const kinds = by(parts, (p) => p.state ?? p.kind);
  const groups = [...Object.keys(MAKER_STATES), ...Object.keys(PRODUCT_KINDS)].filter((k) => kinds.has(k)).map((k) => {
    const families = [...by(kinds.get(k), (p) => p.product.family ?? 'Family not recorded')].sort((a, b) => a[0].localeCompare(b[0]));
    return `<h3>${esc(MAKER_STATES[k] ?? kindHeading(k))} (${kinds.get(k).length})</h3>${families.map(([family, xs]) => {
      const compare = xs.length > 1 && xs.length <= 3 ? `<p class="links"><a href="/components/?cmp=${xs.map((p) => esc(p.id)).join(',')}#compare">Compare these ${xs.length}</a></p>` : '';
      return `<details class="co-fam"${parts.length <= 3 ? ' open' : ''}><summary>${esc(family)} <span class="dim">${plural(xs.length, 'product')}</span></summary>${compare}<ul>${[...xs].sort((a, b) => a.name.localeCompare(b.name, 'en', { numeric: true })).map((p) => productHtml(W, cm, p)).join('')}</ul></details>`;
    }).join('')}`;
  }).join('\n');
  const profiles = profilesOf(cm, parts);
  return `<section id="components" class="co-components"><h2>Components</h2><p class="key">Records from the <a href="/components/">Components</a> category, grouped by the role each one states. Figures are source claims, not independent tests; compare them only under the same conditions.</p>
${groups}
${software.length ? `<h3>Related software</h3><ul class="links">${software.map((r) => `<li><a href="${W.pathOf(r.id)}">${esc(r.name)}</a> <span class="dim">${esc(r.role)}</span></li>`).join('')}</ul>` : ''}</section>
${profiles.length ? `<section id="component-production"><h2>Component production</h2><p class="key">Sites, processes and capacity as reviewed sources describe them. Family and company context does not say where one part number is made.</p>${renderCompanyProfiles(profiles, { pathOf: W.pathOf })}</section>` : ''}`;
}
export const companyComponentsHead = (assetVersion, entry, cm) => `<link rel="stylesheet" href="/assets/companies.css?v=${assetVersion('assets/companies.css')}">\n${profilesOf(cm, entry.parts).length ? `<link rel="stylesheet" href="/assets/component-manufacturing.css?v=${assetVersion('assets/component-manufacturing.css')}">\n` : ''}`;

// ---------- directory ----------
const MAX_NAMES = 4;
const more = (n, href) => (n > 0 ? ` <a href="${esc(href)}">and ${n} more</a>` : '');
function offerCell({ c, parts, others, planned }) {
  const out = [];
  const robots = [...c.robotList.filter((rb) => !planned.includes(rb)).map((rb) => [rb.name, rb.path]), ...others.map((x) => [[x.name, x.version].filter(Boolean).join(' '), x.path])];
  if (robots.length) out.push(`<b>Robots:</b> ${robots.slice(0, MAX_NAMES).map(([n, p]) => `<a href="${esc(p)}">${esc(n)}</a>`).join(', ')}${more(robots.length - MAX_NAMES, c.robotList.length ? `${c.path}#robots` : `${c.path}#other-robots-from-this-maker`)}`);
  if (planned.length) out.push(`<b>Planned, model not confirmed:</b> ${planned.map((rb) => `<a href="${esc(rb.path)}">${esc(rb.name)}</a>`).join(', ')}`);
  for (const [kind, xs] of by(parts, (p) => (p.state === 'discontinued' ? 'discontinued' : p.kind))) {
    const families = [...new Set(xs.map((p) => p.product.family).filter(Boolean))];
    out.push(`<b>${kind === 'maker' ? 'Components' : kind === 'discontinued' ? 'Discontinued components' : esc(PRODUCT_KINDS[kind])}:</b> ${xs.length <= 2 ? xs.map((p) => `<a href="/components/${esc(p.id.toLowerCase())}/">${esc(p.name)}</a>`).join(', ') : `<a href="${c.path}#components">${xs.length} products</a> <span class="dim">${esc(families.slice(0, 3).join(', '))}${families.length > 3 ? ` and ${plural(families.length - 3, 'other family', 'other families')}` : ''}</span>`}`);
  }
  if (c.integrator) out.push(`<b>Services:</b> <a href="${c.path}#integrator">${esc(clip(c.integrator.fields.services, 110))}</a>`);
  return out.join('<br>') || '<span class="na">No product record</span>';
}
function rolesCell({ roles, scope, former }) {
  if (!roles.length) return '<span class="na">Not established</span>';
  const main = FILTER_ROLES.filter((r) => hasRole(roles, r.key));
  const rest = roles.filter((r) => !main.some((m) => m.key === r.key));
  return `${main.map((r) => `<span class="co-role">${esc(r.key === 'component_maker' && former ? 'Former component maker' : r.label)}</span>${r.key === 'integrator' ? ` <span class="dim">${esc(INTEGRATOR_SCOPES.find((s) => s.key === scope).label)}</span>` : ''}`).join(' ')}${main.length && rest.length ? '<br>' : ''}${rest.length ? `<span class="dim">${esc(rest.map((r) => r.label).join('; '))}</span>` : ''}`;
}
const countryCell = (countries) => (countries.length ? countries.map((x) => `${esc(x.name)}${x.basis === 'company' ? '' : ` <span class="dim">(${esc(COUNTRY_BASIS[x.basis])})</span>`}`).join('<br>') : '<span class="na">Not recorded</span>');

export function renderCompanyDirectory(dir, data, { otherIntegrators = [], cm, W, newsCells, productionCell }) {
  const n = dir.entries.length;
  const rows = dir.entries.map((e) => {
    const { c } = e;
    const profiles = profilesOf(cm, e.parts);
    const production = [productionCell(c), ...profiles.map((p) => `<a href="${c.path}#${esc(p.key)}">${esc(SCOPES[p.scope].label)}: components</a>`)].filter(Boolean);
    return `<tr><td><a href="${c.path}">${esc(c.name)}</a></td><td>${rolesCell(e)}</td><td>${offerCell(e)}</td><td>${countryCell(e.countries)}</td><td>${(c.as_organisation?.records ?? 0) + (c.as_maker?.records ?? 0)}</td>${newsCells(c)}<td>${production.join('<br>') || '<span class="na">None added</span>'}</td></tr>`;
  }).join('\n');
  const countries = [...data.countries].sort((a, b) => a.localeCompare(b));
  // Families as the product records name them, under the class of the Components catalogue.
  const used = new Map();
  for (const p of data.products) used.set(p[2], (used.get(p[2]) ?? 0) + 1);
  const classes = W.FAMILY_ORDER.map((cls) => [cls, data.families.map((f, i) => [f, i]).filter(([f]) => f[1] === cls)]).filter(([, fs]) => fs.length);
  const familyOptions = classes.map(([cls, fs]) => {
    const all = fs.reduce((s, [, i]) => s + used.get(i), 0);
    const each = [...fs].sort((a, b) => a[0][0].localeCompare(b[0][0])).map(([f, i]) => `<option value="${esc(f[0])}">${esc(f[0])} (${used.get(i)})</option>`).join('');
    return `<optgroup label="${esc(W.FAMILIES[cls].plural)}">${fs.length > 1 ? `<option value="class:${esc(cls)}">All ${esc(W.FAMILIES[cls].plural.toLowerCase())} (${all})</option>` : ''}${each}</optgroup>`;
  }).join('');
  const json = JSON.stringify(data).replace(/</g, '\\u003c');
  return `<h1>Companies</h1>
<p class="lede">${n} companies, one profile each. Robot makers here span the robot catalogues and deployment records. The maker count in Status covers only companies in the deployment data. Integrators here explicitly list integration as a role.</p>
<ul class="co-counts">${FILTER_ROLES.map((r) => `<li><a href="/companies/?role=${r.key}"><b>${dir.count[r.key]}</b> ${esc(r.label.toLowerCase())}s</a>${r.key === 'component_maker' && dir.former ? ` <span class="dim">(${dir.former} historical)</span>` : ''}</li>`).join('')}<li><b>${dir.several}</b> with more than one of these roles</li></ul>
<p class="links"><a href="/components/">Components catalogue</a> <a href="/integrators/">Integrators directory</a> <a href="#manufacturing-coverage">Robot manufacturing evidence</a> <a href="#reading">How roles are assigned</a></p>
<form class="co-filter" id="co-filter" hidden aria-label="Filter companies">
<label class="co-q">Search <input type="search" name="q" maxlength="120" autocomplete="off" placeholder="Company, product, code or robot"></label>
<fieldset><legend>Roles</legend>${FILTER_ROLES.map((r) => `<label><input type="checkbox" name="role" value="${r.key}"> ${esc(r.label)}</label>`).join('')}</fieldset>
<label>Integrator scope <select name="scope"><option value="">Any robot</option>${INTEGRATOR_SCOPES.map((s) => `<option value="${s.key}">${esc(s.label)} (${dir.scopes[s.key]})</option>`).join('')}</select></label>
<label>Country <select name="country"><option value="">Any country</option>${countries.map((x) => `<option>${esc(x)}</option>`).join('')}</select></label>
<label>Component family <select name="family"><option value="">Any family</option>${familyOptions}</select></label>
<button type="reset">Clear</button>
</form>
<p class="co-status" id="co-status" role="status">${n} companies</p>
<div class="co-table"><table><thead><tr><th scope="col">Company</th><th scope="col">Roles</th><th scope="col">Robots, components and services</th><th scope="col">Country</th><th scope="col">Deployment records</th><th scope="col">Integrarobot news</th><th scope="col">Latest coverage</th><th scope="col">Production evidence</th></tr></thead><tbody id="co-rows">${rows}</tbody></table></div>
<p id="co-empty" hidden>No company matches these filters. With Component maker selected, a product counts only for the company recorded as making it.</p>
<button type="button" class="co-more" id="co-more" hidden>Show more</button>
<section id="reading"><h2>How roles are assigned</h2><dl class="kv">
<dt>Robot maker</dt><dd>A maker in the Humanoids catalogue, a documented maker in Other Robots, or the single maker named in a deployment record. A label that joins several companies gives none of them the role.</dd>
<dt>Component maker</dt><dd>The product record names the company as its manufacturer. Designers, researchers, developers and commercial partners keep their own role. A maker that no longer exists is labelled as former, and a product without a classified manufacturer source says so.</dd>
<dt>Integrator</dt><dd>The provider states an integration role in the Integrators directory. Integrators of any robot are counted, and each one shows whether humanoid work or an offering is documented, its scope is other robotics, or its humanoid scope is not confirmed. OEM-led delivery is labelled.${otherIntegrators.length ? ` ${otherIntegrators.length} more ${otherIntegrators.length === 1 ? 'integrator is' : 'integrators are'} recorded in Other Robots without a company profile: ${otherIntegrators.map((p) => `<a href="${esc(p.path)}">${esc(p.name)}</a>`).join(', ')}.` : ''}</dd>
<dt>Country</dt><dd>The company country as recorded. Where only a product record or a provider’s stated location gives one, the table says so. It is not a factory location or a service territory.</dd>
<dt>Several roles</dt><dd>Selecting more than one role shows companies that hold all of them.</dd></dl>
<p class="key">The table is alphabetical, not a ranking. An empty cell means the information has not been established here.</p></section>
<script type="application/json" id="co-data">${json}</script>`;
}
export const directoryDescription = (dir) => `${dir.entries.length} companies in humanoid robotics: ${dir.count.robot_maker} robot makers, ${dir.count.component_maker} component makers and ${dir.count.integrator} integrators, with products, countries and sources.`;
