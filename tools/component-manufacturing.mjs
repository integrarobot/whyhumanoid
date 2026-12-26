// Components manufacturing evidence (Javier, 18 Dec 2026): reviewed, sourced profiles of where and how documented
// products are made. Static presentation only: the main page section, the product page details and the same-maker
// links. Exact component ids are authoritative; a maker string is a label and never matches a product by itself.
// Company and family profiles are context and never state where a given part is made. A country is never a factory.
import { existsSync, readFileSync } from 'node:fs';

const root = new URL('../', import.meta.url);
export const FILE = 'tools/component-manufacturing.json';
export const KEYS = Object.freeze(['maker', 'ids', 'scope', 'location', 'process', 'capacity', 'checks', 'reviewed', 'sources']);
export const SCOPES = Object.freeze({
  model: { label: 'Exact model', short: 'Exact model', note: 'The source addresses this exact part number.' },
  family: { label: 'Product family context', short: 'Family context', note: 'The source describes a product family. It does not say where this exact part is made.' },
  company: { label: 'Company context', short: 'Company context', note: 'The source describes the maker as a whole. It does not say where this part is made.' },
});
const SCOPE_ORDER = ['model', 'family', 'company'];
const TEXT_FIELDS = ['location', 'process', 'capacity', 'checks'];
const MAX_TEXT = 400;
const UNKNOWN_NAME = /^(?:unknown|not (?:disclosed|recorded|stated|known)|n\/?a|none|tbd|-+|—+|\?+)$/i;

export const esc = (x) => String(x ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const day = (x) => { const t = Date.parse(`${x}T00:00:00Z`); return typeof x === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(x) && Number.isFinite(t) && new Date(t).toISOString().slice(0, 10) === x; };
const todayUtc = () => new Date().toISOString().slice(0, 10);
// Public https only: no credentials, no whitespace or control characters, no private workbook or Drive links.
export const safeHttps = (x) => {
  if (typeof x !== 'string' || !x || /[\s\u0000-\u001f\u007f]/.test(x)) return false;
  try { const u = new URL(x); return u.protocol === 'https:' && !u.username && !u.password && !!u.hostname && !/^(?:docs|drive)\.google\.com$/i.test(u.hostname); } catch { return false; }
};
const plainText = (x) => typeof x === 'string' && !/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(x);
export const isKnownName = (x) => typeof x === 'string' && x.trim() !== '' && !UNKNOWN_NAME.test(x.trim());

export const readManufacturing = (file = FILE) => (existsSync(new URL(file, root)) ? JSON.parse(readFileSync(new URL(file, root), 'utf8')) : null);

// products: the public hardware products ({ component_id, name }). Software is not manufactured and is refused.
export function manufacturingProblems(profiles, products, { today = todayUtc() } = {}) {
  if (!Array.isArray(profiles)) return ['Manufacturing data must be a JSON array of profiles'];
  const problems = [];
  const publicIds = new Map(products.map(r => [r.component_id, r.manufacturer]));
  const mapped = new Map();
  profiles.forEach((p, i) => {
    const at = `profile ${i + 1}${p && typeof p.maker === 'string' && p.maker.trim() ? ` (${p.maker.trim()})` : ''}`;
    if (!p || typeof p !== 'object' || Array.isArray(p)) { problems.push(`${at}: must be an object`); return; }
    for (const k of Object.keys(p)) if (!KEYS.includes(k)) problems.push(`${at}: unknown field ${k}`);
    for (const k of KEYS) if (!(k in p)) problems.push(`${at}: missing ${k}`);
    if (!plainText(p.maker) || !p.maker.trim() || p.maker.length > 120) problems.push(`${at}: maker must be a short non-empty string`);
    else if (!isKnownName(p.maker)) problems.push(`${at}: maker must name an organisation, not an unknown`);
    if (!Object.hasOwn(SCOPES, p.scope)) problems.push(`${at}: scope must be company, family or model`);
    if (!Array.isArray(p.ids) || !p.ids.length) problems.push(`${at}: ids must be a non-empty list of component ids`);
    else {
      if (new Set(p.ids).size !== p.ids.length) problems.push(`${at}: duplicate id in ids`);
      for (const id of p.ids) {
        if (typeof id !== 'string' || id !== id.trim() || !id) { problems.push(`${at}: ids must be exact component id strings`); continue; }
        if (!publicIds.has(id)) problems.push(`${at}: ${id} is not a public hardware product`);
        if (publicIds.get(id) && publicIds.get(id) !== p.maker) problems.push(`${at}: maker mismatch on ${id}`);
        if (mapped.has(id) && mapped.get(id) !== i) problems.push(`${at}: ${id} is already mapped by profile ${mapped.get(id) + 1}`);
        else mapped.set(id, i);
      }
      // An exact-model claim names one part number; a list of parts is family or company context.
      if (p.scope === 'model' && p.ids.length !== 1) problems.push(`${at}: scope model must map exactly one component id`);
    }
    for (const k of TEXT_FIELDS) {
      if (typeof p[k] !== 'string' || !plainText(p[k])) problems.push(`${at}: ${k} must be a string`);
      else if (p[k].length > MAX_TEXT) problems.push(`${at}: ${k} is longer than ${MAX_TEXT} characters`);
    }
    if (TEXT_FIELDS.slice(0, 3).every((k) => typeof p[k] !== 'string' || !p[k].trim())) problems.push(`${at}: location, process or capacity must state something`);
    if (typeof p.checks === 'string' && !p.checks.trim()) problems.push(`${at}: checks must say what to confirm`);
    if (!day(p.reviewed)) problems.push(`${at}: reviewed must be a calendar date YYYY-MM-DD`);
    else if (p.reviewed > today) problems.push(`${at}: reviewed ${p.reviewed} is in the future`);
    if (!Array.isArray(p.sources) || !p.sources.length) problems.push(`${at}: sources required`);
    else {
      const urls = new Set();
      for (const s of p.sources) {
        if (!s || typeof s !== 'object' || Array.isArray(s)) { problems.push(`${at}: source must be an object`); continue; }
        for (const k of Object.keys(s)) if (!['url', 'label'].includes(k)) problems.push(`${at}: unknown source field ${k}`);
        if (!safeHttps(s.url)) problems.push(`${at}: source url must be public https without credentials`);
        else if (urls.has(s.url)) problems.push(`${at}: duplicate source ${s.url}`);
        else urls.add(s.url);
        if (!plainText(s.label) || !s.label.trim() || s.label.length > 200) problems.push(`${at}: source label required`);
      }
    }
    if (/[\w.+-]+@[\w-]+\.[\w.-]+/.test(JSON.stringify(p))) problems.push(`${at}: contact data is not allowed`);
  });
  return problems;
}

const t = (x) => String(x ?? '').trim();
const byText = (a, b) => a.localeCompare(b, 'en', { sensitivity: 'base' });

// The validated profiles joined to their products. Filter values are the stated texts, trimmed, never merged.
export function manufacturingModel(profiles, products) {
  const byProduct = new Map(products.map((r) => [r.component_id, r]));
  const list = profiles.map((p, i) => ({
    key: `mf-${i + 1}`, maker: t(p.maker), scope: p.scope, location: t(p.location), process: t(p.process), capacity: t(p.capacity), checks: t(p.checks), reviewed: p.reviewed,
    sources: p.sources.map((s) => ({ url: s.url, label: t(s.label) })),
    products: p.ids.map((id) => byProduct.get(id)).filter(Boolean).sort((a, b) => byText(a.name ?? '', b.name ?? '')),
  })).sort((a, b) => byText(a.maker, b.maker) || SCOPE_ORDER.indexOf(a.scope) - SCOPE_ORDER.indexOf(b.scope) || a.key.localeCompare(b.key, 'en', { numeric: true }));
  const byId = new Map(list.flatMap((p) => p.products.map((r) => [r.component_id, p])));
  const uniq = (k) => [...new Set(list.map((p) => p[k]).filter(Boolean))].sort(byText);
  const makers = uniq('maker');
  const counts = Object.fromEntries(SCOPE_ORDER.map((s) => [s, list.filter((p) => p.scope === s).length]));
  return { profiles: list, byId, makers, locations: uniq('location'), processes: uniq('process'), counts, productCount: byId.size };
}

const NS = '<span class="na">Not stated</span>';
const val = (x) => (x ? esc(x) : NS);
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
const badge = (scope) => `<span class="cmf-scope cmf-scope-${esc(scope)}">${esc(SCOPES[scope].short)}</span>`;
const sourcesHtml = (p) => `<ul class="cmf-src">${p.sources.map((s) => `<li><a href="${esc(s.url)}" rel="noopener noreferrer">${esc(s.label)}</a></li>`).join('')}</ul>`;
const reviewedHtml = (p) => `<time datetime="${esc(p.reviewed)}">${esc(p.reviewed)}</time>`;
const locationLabel = (scope) => (scope === 'model' ? 'Location stated' : 'Location and scope');

function cardHtml(p, pathOf) {
  return `<article class="cmf-card" id="${esc(p.key)}" data-maker="${esc(p.maker)}" data-term="${esc([p.location,p.process,p.maker,p.capacity,...p.products.map(r=>r.name)].join(' '))}" data-scope="${esc(p.scope)}">
<p class="cmf-card-h">${badge(p.scope)} <span class="fine">${esc(SCOPES[p.scope].note)}</span></p>
<dl class="pp-kv cmf-kv"><dt>${locationLabel(p.scope)}</dt><dd>${val(p.location)}</dd><dt>Process</dt><dd>${val(p.process)}</dd><dt>Capacity</dt><dd>${val(p.capacity)}</dd><dt>What to check</dt><dd>${val(p.checks)}</dd></dl>
<p class="cmf-prods"><b>${p.products.length === 1 ? 'Product' : `Products (${p.products.length})`}:</b> ${p.products.map((r) => `<a href="${esc(pathOf(r.component_id))}">${esc(r.name ?? r.component_id)}</a>`).join(' · ')}</p>
<p class="fine">Reviewed ${reviewedHtml(p)} · Sources: </p>${sourcesHtml(p)}
</article>`;
}

// The same cards on the page of the company that makes the products (tools/companies-view.mjs).
export const renderCompanyProfiles = (profiles, { pathOf }) => profiles.map((p) => cardHtml(p, pathOf)).join('\n');

const options = (values, all) => `<option value="">${esc(all)}</option>${values.map((v) => `<option value="${esc(v)}">${esc(v)}</option>`).join('')}`;

// The compact section near the top of /components/. Readable without JavaScript: grouped by maker in closed <details>;
// the filters appear only when the script runs.
export function renderManufacturingSection(model, { pathOf }) {
  if (!model?.profiles.length) return '';
  const groups = model.makers.map((m) => [m, model.profiles.filter((p) => p.maker === m)]);
  const c = model.counts;
  return `<link rel="stylesheet" href="/assets/component-manufacturing.css">
<section class="atlas-sec cmf" id="manufacturing" aria-labelledby="manufacturing-h">
<div class="sec-h"><h2 id="manufacturing-h">Manufacturing</h2><p>Find production sites, manufacturing processes and supplier capacity. ${plural(model.profiles.length, 'profile', 'profiles')} cover ${plural(model.productCount, 'product', 'products')} from ${plural(model.makers.length, 'maker', 'makers')}.</p></div>
<ul class="cmf-sum" aria-label="Profiles by scope"><li><b>${c.model}</b> exact model</li><li><b>${c.family}</b> product family context</li><li><b>${c.company}</b> company context</li></ul>
<p class="fine">An exact model links a part number to a source. A family or company profile gives broader context. Check the plant for your order, especially when the source lists an office address.</p>
<form class="cmf-filter" id="cmf-filter" hidden aria-label="Filter manufacturing evidence">
<label>Maker <select name="maker">${options(model.makers, 'All makers')}</select></label>
<label>Evidence <select name="scope"><option value="">All levels</option><option value="model">Exact model</option><option value="family">Product family</option><option value="company">Company</option></select></label>
<label>Location, process or product <input name="term" type="search" placeholder="Try Japan, heat treatment or P50B"></label>
<button type="reset">Clear</button>
<output class="fine" id="cmf-status" aria-live="polite"></output>
</form>
<div class="cmf-list">${groups.map(([m, ps]) => `<details class="cmf-maker" data-maker="${esc(m)}"><summary><span class="cmf-name">${esc(m)}</span> <span class="fine">${ps.map(p => SCOPES[p.scope].short).join(' / ')} · ${plural(new Set(ps.flatMap((p) => p.products.map((r) => r.component_id))).size, 'product', 'products')}</span></summary>
${ps.map((p) => cardHtml(p, pathOf)).join('\n')}
</details>`).join('\n')}</div>
<p class="cmf-empty" id="cmf-empty" hidden>No profile matches these filters.</p>
</section>
<script src="/assets/component-manufacturing.js" defer></script>`;
}

// The concise details near the top of one product page, when a profile maps this exact id.
export function renderProductManufacturing(model, id, { pathOf }) {
  const p = model?.byId.get(id);
  if (!p) return '';
  const others = p.products.filter((r) => r.component_id !== id);
  const lead = p.scope === 'model'
    ? `The source addresses this exact part number from ${esc(p.maker)}.`
    : `${esc(SCOPES[p.scope].label)} for ${esc(p.maker)}. It does not say where this part number is made.`;
  return `<link rel="stylesheet" href="/assets/component-manufacturing.css">
<section class="pp-sec cmf-prod" id="sec-manufacturing" aria-labelledby="sec-manufacturing-h"><h2 id="sec-manufacturing-h">Manufacturing ${badge(p.scope)}</h2>
<p class="fine">${lead}</p>
<dl class="pp-kv cmf-kv"><dt>${locationLabel(p.scope)}</dt><dd>${val(p.location)}</dd><dt>Process</dt><dd>${val(p.process)}</dd><dt>Capacity</dt><dd>${val(p.capacity)}</dd><dt>What to check</dt><dd>${val(p.checks)}</dd></dl>
${others.length ? `<details class="cmf-more"><summary>Same profile covers ${plural(others.length, 'other product', 'other products')}</summary><ul>${others.map((r) => `<li><a href="${esc(pathOf(r.component_id))}">${esc(r.name ?? r.component_id)}</a></li>`).join('')}</ul></details>` : ''}
<p class="fine">Reviewed ${reviewedHtml(p)} · <a href="/components/#manufacturing">All manufacturing evidence</a> · Sources:</p>${sourcesHtml(p)}
</section>`;
}

// Other part numbers by the same reviewed maker, on every product page. A maker matches only by its exact reviewed
// name; roles stay distinct (a design role is never merged with a manufacturing role); unknown names link nothing.
export function sameMakerGroups(makers, products, id) {
  const own = (makers[id] ?? []).filter((m) => isKnownName(m?.name));
  const seen = new Set();
  const groups = [];
  for (const m of own) {
    const name = m.name.trim();
    if (seen.has(name)) continue;
    seen.add(name);
    const roles = new Map();
    for (const r of products) {
      if (r.component_id === id) continue;
      for (const e of makers[r.component_id] ?? []) {
        if (!isKnownName(e?.name) || e.name.trim() !== name) continue;
        const role = t(e.role) || 'Role not recorded';
        if (!roles.has(role)) roles.set(role, []);
        if (!roles.get(role).some((x) => x.component_id === r.component_id)) roles.get(role).push(r);
      }
    }
    if (!roles.size) continue;
    const ownRoles = own.filter((x) => x.name.trim() === name).map((x) => t(x.role) || 'Role not recorded');
    const ordered = [...roles.entries()].sort(([a], [b]) => (ownRoles.includes(b) - ownRoles.includes(a)) || byText(a, b))
      .map(([role, rows]) => ({ role, same: ownRoles.includes(role), products: rows.sort((a, b) => byText(a.name ?? '', b.name ?? '')) }));
    groups.push({ name, ownRoles, roles: ordered, count: new Set(ordered.flatMap((g) => g.products.map((r) => r.component_id))).size });
  }
  return groups;
}

export function renderSameMakerLinks(makers, products, id, { pathOf, companyPath = () => null } = {}) {
  const groups = sameMakerGroups(makers, products, id);
  if (!groups.length) return '';
  return `<section class="pp-sec cmf-same" id="sec-same-maker" aria-labelledby="sec-same-maker-h"><h2 id="sec-same-maker-h">More from the same maker</h2>
<p class="fine">Other part numbers that list the same reviewed organisation. Each role is listed apart: the same name in another role is a different relationship.</p>
${groups.map((g) => {
    const path = companyPath(g.name);
    return `<details class="cmf-more"><summary>${esc(g.name)} <span class="fine">(${esc(g.ownRoles.join(', '))}) · ${plural(g.count, 'other product', 'other products')}</span></summary>
${g.roles.map((r) => `<p class="fine">${r.same ? 'Same role' : 'Different role'}: ${esc(r.role)}</p><ul>${r.products.map((p) => `<li><a href="${esc(pathOf(p.component_id))}">${esc(p.name ?? p.component_id)}</a></li>`).join('')}</ul>`).join('')}
${path ? `<p class="fine"><a href="${esc(path)}">${esc(g.name)} company profile</a></p>` : ''}</details>`;
  }).join('\n')}
</section>`;
}
