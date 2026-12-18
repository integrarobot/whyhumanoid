#!/usr/bin/env node
// Optional supplier records supplement Components products; they never become hardware rows.
import { existsSync, readFileSync, writeFileSync, realpathSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const root = new URL('../', import.meta.url);
export const TAB = 'Component Suppliers';
export const FILE = 'data/components/suppliers.json';
export const PAGE = '/components/suppliers/';
export const CONTRACT = 'whyhumanoid/component-suppliers@1';
export const HEADERS = Object.freeze(['SUPPLIER_ID', 'NAME', 'WEBSITE', 'OFFERING_KIND', 'AREAS', 'OFFERING', 'NAMED_PRODUCTS', 'COMPONENT_IDS', 'HUMANOID_SCOPE', 'LIMITATIONS', 'SOURCES', 'REVIEWED_AT', 'STATUS']);
export const KINDS = Object.freeze({ product_range: 'Component range', custom_manufacturing: 'Custom manufacturing', engineering_and_manufacturing: 'Engineering and manufacturing' });
export const AREAS = Object.freeze({ motion: 'Motion and transmission', sensing: 'Sensing', manipulation: 'Hands and gripping', energy: 'Energy', electronics: 'Electronics and control', connectivity: 'Connectivity', structures: 'Structures and mechanical parts', thermal: 'Thermal and fluid systems' });
const LISTS = ['areas', 'named_products', 'component_ids', 'sources'];
const KEYS = HEADERS.map(h => h.toLowerCase());
const read = p => JSON.parse(readFileSync(new URL(p, root), 'utf8'));
const json = x => `${JSON.stringify(x, null, 1)}\n`;
const day = x => { const t = Date.parse(`${x}T00:00:00Z`); return /^\d{4}-\d{2}-\d{2}$/.test(x ?? '') && Number.isFinite(t) && new Date(t).toISOString().slice(0, 10) === x; };
const https = x => { try { const u = new URL(x); return u.protocol === 'https:' && !u.username && !u.password && !/^(docs|drive)\.google\.com$/.test(u.hostname); } catch { return false; } };
const identity = x => x.toLowerCase().replace(/[^a-z0-9]/g, '');
export const productRows = () => read('data/preview/hardware.json').rows;
// A supplier is an association listing only with association provenance. Otherwise it may be published
// solely as a documented potential custom supplier: first-party sources, explicit scope, no product claims.
export const POTENTIAL_SCOPE = 'Potential supplier for humanoid robots.';
export const POTENTIAL_LABEL = 'Potential supplier for humanoids';
export const POTENTIAL_MIN_SOURCES = 2;
const bareHost = u => new URL(u).hostname.toLowerCase().replace(/\.$/, '').replace(/^www\./, '');
function firstParty(url, website) {
  try {
    const host = bareHost(url), site = bareHost(website);
    return !!site && (host === site || host.endsWith(`.${site}`));
  } catch {
    return false;
  }
}
export const supplierBasis = r => (Array.isArray(r?.sources) ? r.sources : []).some(s => s?.kind === 'association_profile') ? 'association' : 'potential';
export const supplierCounts = snap => { const list = snap?.suppliers ?? []; const potential = list.filter(r => supplierBasis(r) === 'potential').length; return { total: list.length, association: list.length - potential, potential }; };
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
function potentialProblems(r, at, sources) {
  const problems = [];
  if (!String(r.humanoid_scope ?? '').startsWith(POTENTIAL_SCOPE)) return [`${at}: association provenance required, or a potential supplier scope starting "${POTENTIAL_SCOPE}"`];
  if (r.offering_kind !== 'custom_manufacturing') problems.push(`${at}: a potential supplier must offer custom_manufacturing`);
  if (r.named_products?.length || r.component_ids?.length) problems.push(`${at}: a potential supplier must not list named products or component IDs`);
  if (sources.some(s => s?.kind !== 'manufacturer_webpage')) problems.push(`${at}: a potential supplier may cite only manufacturer webpages`);
  if (sources.some(s => !https(s?.url) || !firstParty(s.url, r.website))) problems.push(`${at}: potential supplier sources must be on the supplier website`);
  const distinct = new Set(sources.filter(s => https(s?.url) && firstParty(s.url, r.website)).map(s => { const u = new URL(s.url); return bareHost(s.url) + u.pathname.replace(/\/$/, ''); }));
  if (distinct.size < POTENTIAL_MIN_SOURCES) problems.push(`${at}: a potential supplier needs at least ${POTENTIAL_MIN_SOURCES} distinct first-party sources`);
  return problems;
}

export function supplierProblems(rows, products = productRows()) {
  const problems = [], ids = new Set(), names = new Set(), components = new Set(products.map(r => r.component_id));
  for (const r of rows) {
    if (!r || typeof r !== 'object' || Array.isArray(r)) { problems.push('Supplier must be an object'); continue; }
    const at = r.supplier_id || 'supplier';
    for (const k of Object.keys(r)) if (!KEYS.includes(k)) problems.push(`${at}: unknown field ${k}`);
    for (const k of KEYS) if (!(k in r)) problems.push(`${at}: missing ${k}`);
    if (!/^csp_[a-z0-9]+(?:_[a-z0-9]+)*$/.test(r.supplier_id ?? '')) problems.push(`${at}: invalid supplier_id`);
    if (ids.has(at)) problems.push(`${at}: duplicate supplier_id`); ids.add(at);
    const nameKey = identity(String(r.name ?? ''));
    if (!nameKey || names.has(nameKey)) problems.push(`${at}: empty or duplicate name`); names.add(nameKey);
    if (!https(r.website)) problems.push(`${at}: website must be public https`);
    if (!KINDS[r.offering_kind]) problems.push(`${at}: unknown offering_kind`);
    if (!['published', 'draft'].includes(r.status)) problems.push(`${at}: invalid status`);
    for (const k of ['name', 'offering', 'humanoid_scope', 'limitations']) if (typeof r[k] !== 'string' || !r[k].trim()) problems.push(`${at}: ${k} is required`);
    if (!day(r.reviewed_at)) problems.push(`${at}: invalid reviewed_at`);
    for (const k of LISTS) if (!Array.isArray(r[k])) problems.push(`${at}: ${k} must be a JSON list`);
    for (const k of ['areas', 'named_products', 'component_ids']) if (Array.isArray(r[k]) && (r[k].some(v => typeof v !== 'string' || !v.trim()) || new Set(r[k]).size !== r[k].length)) problems.push(`${at}: invalid or duplicate ${k}`);
    if (!Array.isArray(r.areas) || !r.areas.length || r.areas.some(a => !AREAS[a])) problems.push(`${at}: unknown or missing area`);
    for (const id of Array.isArray(r.component_ids) ? r.component_ids : []) if (!components.has(id)) problems.push(`${at}: unpublished component ${id}`);
    const sources = Array.isArray(r.sources) ? r.sources : [];
    if (!sources.length) problems.push(`${at}: sources required`);
    for (const s of sources) {
      if (!s || typeof s !== 'object' || Array.isArray(s)) { problems.push(`${at}: source must be an object`); continue; }
      for (const k of Object.keys(s)) if (!['url', 'title', 'locator', 'kind'].includes(k)) problems.push(`${at}: unknown source field ${k}`);
      if (!https(s.url)) problems.push(`${at}: source must be public https`);
      if (!s.title?.trim() || !s.locator?.trim() || !['association_profile', 'manufacturer_webpage'].includes(s.kind)) problems.push(`${at}: source provenance incomplete`);
    }
    if (supplierBasis(r) === 'association') { if (String(r.humanoid_scope ?? '').startsWith(POTENTIAL_SCOPE)) problems.push(`${at}: an association listing cannot be labelled a potential supplier`); }
    else problems.push(...potentialProblems(r, at, sources));
    if (r.named_products?.length && !sources.some(s => s?.kind === 'manufacturer_webpage')) problems.push(`${at}: named products require a manufacturer source`);
    if (/@|(?:spreadsheet|sheet)_?id|sediment:\/\//i.test(JSON.stringify(r))) problems.push(`${at}: private or contact data is not allowed`);
  }
  return problems;
}

export function suppliersFromExport(book, { exportedAt, products = productRows() } = {}) {
  const tab = book[TAB];
  if (!tab) throw new Error(`${TAB} is absent; the existing snapshot is preserved`);
  if (JSON.stringify(tab[0]) !== JSON.stringify(HEADERS)) throw new Error(`${TAB}: headers differ from contract 1`);
  const rows = tab.slice(1).filter(r => r.some(v => String(v ?? '').trim())).map((row, i) => {
    if (row.length > HEADERS.length && row.slice(HEADERS.length).some(v => String(v ?? '').trim())) throw new Error(`${TAB}: extra values at row ${i + 2}`);
    const r = Object.fromEntries(KEYS.map((k, j) => [k, String(row[j] ?? '')]));
    for (const k of LISTS) { try { r[k] = JSON.parse(r[k]); } catch { throw new Error(`${r.supplier_id}: ${k} must be a JSON list`); } }
    return r;
  });
  const problems = supplierProblems(rows, products);
  if (problems.length) throw new Error(problems.join('\n'));
  if (!exportedAt || !Number.isFinite(Date.parse(exportedAt))) throw new Error('exportedAt is required');
  return { contract: CONTRACT, exported_at: new Date(exportedAt).toISOString(), suppliers: rows.filter(r => r.status === 'published') };
}
export const readSuppliers = () => existsSync(new URL(FILE, root)) ? read(FILE) : null;
export function snapshotProblems(snap, products = productRows()) {
  if (!snap || snap.contract !== CONTRACT || !Number.isFinite(Date.parse(snap.exported_at)) || !Array.isArray(snap.suppliers)) return ['Invalid component supplier snapshot'];
  const problems = Object.keys(snap).filter(k => !['contract', 'exported_at', 'suppliers'].includes(k)).map(k => `Unknown snapshot field ${k}`);
  return [...problems, ...supplierProblems(snap.suppliers, products), ...snap.suppliers.filter(r => r.status !== 'published').map(r => `${r.supplier_id}: unpublished record in snapshot`)];
}
const esc = x => String(x ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[c]));
export const supplierAnchor = r => r.supplier_id.replace(/^csp_/, '').replace(/_/g, '-');
const basisLabel = r => supplierBasis(r) === 'potential' ? POTENTIAL_LABEL : '';
function cohort({ association, potential }, directory = false) {
  const source = directory ? '<a href="https://anima-humanoides.es/asociados">ÁNIMA’s directory</a>' : 'ÁNIMA’s directory';
  return [
    association ? `${plural(association, 'component manufacturer', 'component manufacturers')} from ${source}` : '',
    potential ? `${plural(potential, 'potential supplier', 'potential suppliers')} of custom parts for humanoid robots identified through manufacturer sources` : '',
  ].filter(Boolean).join(' and ');
}
export function supplierPageMeta(snap) {
  return {
    title: 'Component supplier directory · whyhumanoid',
    description: `Explore ${cohort(supplierCounts(snap))}. Compare capabilities, sources and evidence limits.`,
  };
}
export function renderSupplierSummary(snap) {
  if (!snap?.suppliers.length) return '';
  const c = supplierCounts(snap);
  return `<section class="atlas-sec cs-suppliers" id="suppliers" aria-labelledby="suppliers-h"><div class="sec-h"><h2 id="suppliers-h">Component suppliers</h2><p>Explore ${cohort(c)}. Supplier profiles are counted separately from hardware products.</p></div><p><a class="cs-directory-link" href="${PAGE}">Explore all ${c.total} supplier profiles and their sources →</a></p><ul class="cs-supplier-index">${snap.suppliers.map(r => `<li><a href="${PAGE}#${supplierAnchor(r)}">${esc(r.name)}</a><span>${esc([r.areas.map(a => AREAS[a]).join(' · '), basisLabel(r)].filter(Boolean).join(' · '))}</span></li>`).join('')}</ul></section>`;
}
export function renderSupplierDirectory(snap, products = productRows()) {
  const problems = snapshotProblems(snap, products); if (problems.length) throw new Error(problems.join('\n'));
  const byId = new Map(products.map(r => [r.component_id, r]));
  const c = supplierCounts(snap);
  const caveats = [
    c.association ? 'An association listing does not establish a supply contract, a qualified robot integration or independently tested performance.' : '',
    c.potential ? 'Potential suppliers describe capabilities that may suit humanoid robots. Their profiles show possible applications based on manufacturer sources.' : '',
  ].filter(Boolean).join(' ');
  return `<header class="cx-head"><p class="kicker">Components · Supplier directory</p><h1>Component suppliers</h1><p class="lede">Find the companies behind the building blocks.</p><p class="ask">This directory covers ${cohort(c, true)}. Each profile includes sources and a review date.</p><p class="cx-access">${caveats} Confirm the exact part, specification, suitability, availability and commercial terms with its supplier.</p><p><a href="/components/#catalogue">Explore the hardware product catalogue</a> · Supplier profiles are separate from product counts.</p></header><nav class="cs-jump" aria-label="Supplier index">${snap.suppliers.map(r => `<a href="#${supplierAnchor(r)}">${esc(r.name)}${basisLabel(r) ? ` <small>(${esc(basisLabel(r))})</small>` : ''}</a>`).join('')}</nav><div class="cs-supplier-cards">${snap.suppliers.map(r => `<article class="cs-supplier-card" id="${supplierAnchor(r)}"><p class="kicker">${esc([KINDS[r.offering_kind], basisLabel(r)].filter(Boolean).join(' · '))}</p><h2>${esc(r.name)}</h2><p class="cs-areas">${esc(r.areas.map(a => AREAS[a]).join(' · '))}</p><p>${basisLabel(r) ? '<b>From the manufacturer’s website</b><br>' : ''}${esc(r.offering)}</p>${r.named_products.length ? `<p><b>Named ranges:</b> ${esc(r.named_products.join('; '))}.</p>` : ''}<dl><dt>${basisLabel(r) ? 'Possible humanoid application' : 'Humanoid evidence'}</dt><dd>${esc(r.humanoid_scope)}</dd><dt>What remains open</dt><dd>${esc(r.limitations)}</dd></dl>${r.component_ids.length ? `<p><b>Products already in this catalogue:</b> ${r.component_ids.map(id => `<a href="/components/${id.toLowerCase()}/">${esc(byId.get(id).name)}</a>`).join(' · ')}</p>` : ''}<p><a href="${esc(r.website)}" rel="noopener noreferrer">${esc(r.name)} official website ↗</a></p><details><summary>Sources · reviewed ${esc(r.reviewed_at)}</summary><ul>${r.sources.map(s => `<li><a href="${esc(s.url)}" rel="noopener noreferrer">${esc(s.title)}</a> · ${esc(s.locator)}${s.kind === 'association_profile' ? ' · association profile' : ' · manufacturer source'}</li>`).join('')}</ul></details></article>`).join('')}</div>`;
}

if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) {
  const arg = n => process.argv.includes(n) ? process.argv[process.argv.indexOf(n) + 1] : null;
  try {
    const from = arg('--from'), current = readSuppliers();
    if (process.argv.includes('--check')) {
      if (!current) { if (from) throw new Error('No supplier snapshot to compare'); console.log('Component suppliers not yet published.'); }
      else { const errors = snapshotProblems(current); if (errors.length) throw new Error(errors.join('\n')); if (from && json(suppliersFromExport(JSON.parse(readFileSync(from)), { exportedAt: current.exported_at })) !== json(current)) throw new Error('Supplier snapshot differs from the native source'); console.log(`${current.suppliers.length} supplier profiles valid.`); }
    } else if (from) {
      const snap = suppliersFromExport(JSON.parse(readFileSync(from)), { exportedAt: arg('--exported-at') });
      writeFileSync(new URL(FILE, root), json(snap)); console.log(`Exported ${snap.suppliers.length} supplier profiles.`);
    } else throw new Error('Usage: component-suppliers.mjs --from <private export> --exported-at <ISO> | --check [--from <private export>]');
  } catch (e) { console.error(e.message); process.exitCode = 1; }
}
