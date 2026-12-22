import companyProfiles from '../../../data/companies/search.json' with { type: 'json' };
// Global search over the 13 categories (Javier, 17 Nov 2026). The index is rebuilt by every import in two scopes:
// 'preview' from the public rows and values only (every row of a free tab; every row of Deployments and Components at
// its public fields, server/src/access/fields.js) and 'full' from every customer row. The API picks the scope from the server-side entitlement check
// BEFORE it searches, filters, counts or builds a snippet, so visitors never get premium content in any form.

import { DATASETS, DATASETS_BY_ID, publicRowLimit, publicRowSql, publicValuesSql } from '../datasets.js';
import { OPEN_DEPLOYMENT_DATASETS, OPEN_FULL_DATASETS } from '../access/matrix.js';
import { norm, normMap, likeEscape } from './normalize.js';
import { COUNTRY_KEYS, FACETS, FACET_LABELS, SYNONYMS, STOPWORDS, isKnownTag, tagLabel, tagsFor } from './vocabulary.js';
import { countriesIn, GEO_ALIASES, REGIONS, geoReasons, integratorInRegion, regionTagSql, reportRegions } from './geo.js';
import { STATUS_LABELS } from '../public/projection.js';
import { REPORTS_CATEGORY, matchesTerms, reportSearchDocs } from '../reports/search.js';
import { providerSearchDocs } from '../data-atlas/search.js';
import { readerValues } from './display.js';
import { verificationForRow } from '../verification/snapshot.js';
import { readPublicOtherRobots } from '../other-robots/public.js';
import { linkedCaseEvidence, namesCaseSiteOrId, otherRobotSearchIndex, stretchDisambiguation } from './other-robots.js';
import { explicitGeneration, identitySql, matchesIdentity, subjectSql, versionSql } from './identity.js';

export const PAGE_SIZE = 20;
const MAX_TERMS = 8;
const INTERNAL = new Set(['identity_status', 'source_rows', 'id']);
const NA = /^(not\b|n\/?a$|unknown$|unspecified$|not_disclosed$)/i;
// Identifier fields: searchable by name or code, never shown to a reader as a snippet.
const IDENTIFIER_FIELDS = new Set(['gf_symbol', 'isin', 'ticker', 'finance_url', 'record_id', 'deployment_id', 'organization_id', 'entity_id', 'provider_id', 'component_id', 'dataset_id', 'metric_id', 'link_id', 'model_id', 'task_id']);
// Reader-facing names for fields whose column name is not English prose.
// evidence_level holds E0-E5 codes that no document defines: never labelled as a level or scale (27 Nov 2026).
const FIELD_LABELS = { evidence_level: 'Legacy evidence code (undefined)', source: 'Source', statement: 'Finding', limits: 'Limits', scope: 'Scope', etf_membership: 'ETF membership', etf_as_of: 'ETF membership as of', verified_at: 'Verified', country: 'Country as recorded', segment: 'Segment' };
const fieldLabel = (field) => FIELD_LABELS[field] ?? human(field);
const nz = (v) => v !== null && v !== undefined && String(v).trim() !== '' && !NA.test(String(v).trim());
const human = (v) => String(v ?? '').replace(/_/g, ' ');
const short = (v, n = 110) => { const s = String(v ?? '').replace(/\s+/g, ' ').trim(); return s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s; };
const host = (u) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; } };
// Company dossiers (approved split, phase 1) are a search category of their own, built from the public projection
// only (server/src/public/projection.js), so the same allowlisted values serve visitors and subscribers.
// Reports (27 Nov 2026) is searched from the reviewed public atlas bundled with the Worker, not from D1.
const CATEGORIES = [{ id: 'companies', title: 'Companies' }, ...DATASETS, REPORTS_CATEGORY];
const CATEGORY_BY_ID = new Map(CATEGORIES.map((d) => [d.id, d]));
const ORDER = new Map(CATEGORIES.map((d, i) => [d.id, i]));
const ROLE_LABELS = { maker: 'Maker', customer_operator: 'Operator or customer', customer_investor: 'Customer and investor', technology_partner: 'Technology partner or integrator' };

// One document per company of the projection. Visitors are sent to the public company page; subscribers to the
// company view of the app.
export function companyDocs(projection, scope) {
  return (projection?.companies ?? []).map((c, i) => {
    const sums = [c.as_organisation, c.as_maker].filter(Boolean);
    const records = sums.reduce((n, x) => n + x.records, 0);
    const roles = Object.keys(c.roles ?? {}).map((k) => ROLE_LABELS[k] || human(k));
    const values = [
      c.name, ...roles, ...(c.countries ?? []), c.entity?.canonical_name, human(c.entity?.entity_type ?? ''),
      ...sums.flatMap((x) => [...x.sectors.map(human), ...x.site_countries, ...x.counterparts.flatMap((p) => [p.name, p.robot_recorded, ...Object.entries(p.status).filter(([, n]) => n).map(([k]) => STATUS_LABELS[k])])]),
    ].filter(nz);
    const tags = new Set();
    for (const x of sums) {
      for (const sector of x.sectors) for (const t of tagsFor('deployments', { sector })) tags.add(t);
      for (const country of x.site_countries) for (const t of tagsFor('deployments', { country })) tags.add(t);
    }
    for (const country of c.countries ?? []) for (const t of tagsFor('deployments', { organization_country: country })) tags.add(t);
    return {
      dataset: 'companies',
      row_id: c.id,
      position: i,
      title: c.name,
      subtitle: [roles.join(', '), (c.countries ?? []).join(', '), records ? `${records} deployment record${records === 1 ? '' : 's'}` : ''].filter(Boolean).join(' · '),
      names: `|${[...new Set([c.name, c.entity?.canonical_name].filter(nz).map(norm))].join('|')}|`,
      haystack: ` ${norm(values.join(' '))} `,
      tags: `|${[...tags].join('|')}|`,
      link: scope === 'full' ? `company/${c.id}` : `/companies/${c.slug}/`,
    };
  });
}

// Title, subtitle, names (for exact matches) and the default context field of a row, per category.
function describe(datasetId, d) {
  const join = (...xs) => xs.filter(nz).map(human).join(' · ');
  switch (datasetId) {
    case 'humanoids': {
      const robot = nz(d.Robot) && d.Robot !== 'Unnamed' ? d.Robot : 'Undisclosed model';
      return { title: `${robot} by ${d.Lab ?? ''}`.trim(), subtitle: join(d.Country), names: [d.Robot, d.Lab], context: 'Buyer checks' };
    }
    case 'deployments': {
      const robot = [d.manufacturer, d.robot_model].filter(nz).join(' ');
      return {
        title: [d.organization_name, robot].filter(nz).join(' · ') || d.record_id,
        subtitle: join(d.site_name, d.city, d.country, d.task_category, d.operational_status),
        names: [d.organization_name, d.manufacturer, d.robot_model, d.site_name, d.record_id],
        context: 'task_description',
      };
    }
    case 'stocks':
      return { title: nz(d.ticker) ? `${d.name} (${d.ticker})` : d.name, subtitle: join(d.exchange, d.country, d.segment), names: [d.name, d.ticker, d.isin], context: 'description' };
    case 'entities':
      return { title: d.canonical_name || d.entity_id, subtitle: join(d.entity_type, d.identity_scope), names: [d.canonical_name, d.source_label, d.entity_id], context: 'notes' };
    case 'evidence-links':
      return { title: short(d.statement, 90) || d.link_id, subtitle: join(d.stage_at_source_date, d.task_relevance), names: [d.link_id], context: 'limitations' };
    case 'task-evaluations':
      return { title: [d.model, d.task_id].filter(nz).map(human).join(' · '), subtitle: short(d.decision_reason, 90), names: [d.model, d.model_id], context: 'decision_reason' };
    case 'container-handling':
      return { title: d.element || d.layer, subtitle: human(d.layer), names: [d.element], context: 'result' };
    case 'datasets':
      return { title: d.name || d.dataset_id, subtitle: join(d.resource_class, d.data_origin, d.embodiment), names: [d.name, d.dataset_id], context: 'description' };
    case 'dataset-metrics': {
      const qual = { more_than: 'more than ', approximate: 'about ' }[d.qualifier] ?? '';
      return { title: [d.dataset_id, nz(d.value) ? `${qual}${d.value} ${d.unit ?? ''}`.trim() : human(d.metric)].filter(nz).join(' · '), subtitle: join(d.metric, d.scope, d.release_status), names: [d.metric_id], context: 'limitations' };
    }
    case 'hardware':
    case 'component-software':
      return { title: d.name || d.component_id, subtitle: join(d.family, d.group, d.principle), names: [d.name, d.component_id], context: 'measured' };
    case 'integrators': {
      // Display name from the canonical name; every name the sheet gives (sheet name, canonical name and its variants) finds it.
      const display = String(d.canonical_name || '').split(/\s+\(|\s+\/\s+/)[0].trim() || d.name;
      const variants = String(d.canonical_name || '').split(/\s*[()/;]\s*/).map((x) => x.replace(/^legacy\s+/i, '').trim()).filter((x) => x.length > 1);
      return { title: display || host(d.url) || '', subtitle: join(d.roles, host(d.url)), names: [display, d.name, d.canonical_name, ...variants], context: 'description' };
    }
    case 'reports':
      // A report (publisher, scope) or a checked finding (statement, source): the title already shows the statement.
      return d.statement
        ? { title: d.statement, subtitle: d.source, names: [d.statement], context: 'limits' }
        : { title: '', subtitle: d.publisher, names: [d.publisher, d.authors], context: 'scope' };
    case 'dataset-providers':
      // Published dataset providers (server/src/data-atlas/search.js): the name is the title; the summary is the context.
      return { title: '', subtitle: '', names: [], context: 'summary' };
    case 'data-space':
      return { title: d.topic || d.record_id, subtitle: join(d.workstream, d.epistemic_status), names: [d.topic, d.record_id], context: 'finding_or_proposal' };
    default: {
      const list = { software: 'Software', world_model: 'World model', edubot: 'Educational robot', other_robot: '', dataset: '', hardware: '', integrator: '' }[d.list] ?? '';
      return { title: d.name || host(d.url) || '', subtitle: [list, host(d.url)].filter(Boolean).join(' · '), names: [d.name], context: 'description' };
    }
  }
}

// One search document per row. Names hold the record's own names and reviewed public aliases; the haystack holds
// every served value plus the labels of its tags, all normalised.
export function searchDoc(datasetId, row, { catalogueId = null, aliases = [] } = {}, unmapped = []) {
  const d = row.data;
  const tags = tagsFor(datasetId, d, unmapped);
  const { title, subtitle, names } = describe(datasetId, d);
  const nameList = [...new Set([...names, ...aliases].filter(nz).map(norm).filter(Boolean))];
  const values = Object.entries(d).filter(([k, v]) => !INTERNAL.has(k) && v !== null && v !== undefined).map(([, v]) => String(v).replace(/https?:\/\//g, ' '));
  const haystack = ` ${norm([...values, ...tags.map(tagLabel), ...aliases].join(' '))} `;
  const link = datasetId === 'humanoids' && catalogueId ? `robot/${catalogueId}` : `${datasetId}/${row.id}`;
  return { dataset: datasetId, row_id: row.id, position: row.position, title: String(title ?? ''), subtitle: String(subtitle ?? ''), names: `|${nameList.join('|')}|`, haystack, tags: `|${tags.join('|')}|`, link };
}

// Statements that replace both scopes. rowsOf(datasetId, scope) gives the imported rows ({ id, position, data });
// config is the reviewed relations config (catalogue index and aliases), used for robot links and aliases.
// Search aliases of a Humanoids row from the reviewed relations config (catalogue id, maker and model names). Shared by
// the full import and the scoped import, so both write the same document for the same row and config.
export function humanoidAliases(config) {
  const catalogue = new Map((config?.catalogue ?? []).map((c) => [`${c.Lab}|${c.Robot}`, c]));
  const makers = config?.aliases?.makers ?? {};
  const robots = config?.aliases?.robots ?? {};
  return (data) => {
    const c = catalogue.get(`${data.Lab}|${data.Robot}`);
    const m = makers[data.Lab];
    const r = c ? robots[String(c.id)] : null;
    return { catalogueId: c?.id ?? null, aliases: [m?.name, ...(m?.names ?? []), ...(r?.model ?? []), ...(r?.family ?? [])].filter(Boolean) };
  };
}

export function searchStatements(db, { rowsOf, config, projection = null }) {
  const humanoidExtra = humanoidAliases(config);
  const unmapped = [];
  const statements = [db.prepare('DELETE FROM search_docs')];
  const counts = {};
  for (const scope of ['full', 'preview']) {
    const docs = companyDocs(projection, scope);
    for (const spec of DATASETS) {
      // Supporting tabs that describe other rows (component classification and relations) are read on those rows' pages.
      if (spec.search === false) continue;
      for (const row of rowsOf(spec.id, scope)) {
        const extra = spec.id === 'humanoids' ? humanoidExtra(row.data) : {};
        docs.push(searchDoc(spec.id, row, extra, scope === 'full' ? unmapped : []));
      }
    }
    counts[scope] = docs.length;
    // D1 binds at most 100 parameters per statement: 10 columns, 9 rows per insert.
    for (let i = 0; i < docs.length; i += 9) {
      const chunk = docs.slice(i, i + 9);
      statements.push(
        db
          .prepare(`INSERT INTO search_docs (scope, dataset, row_id, position, title, subtitle, names, haystack, tags, link) VALUES ${chunk.map(() => '(?, ?, ?, ?, ?, ?, ?, ?, ?, ?)').join(', ')}`)
          .bind(...chunk.flatMap((x) => [scope, x.dataset, x.row_id, x.position, x.title, x.subtitle, x.names, x.haystack, x.tags, x.link])),
      );
    }
  }
  const seen = new Set();
  const distinct = unmapped.filter(([k, v]) => { const key = `${k}|${v}`; if (seen.has(key)) return false; seen.add(key); return true; });
  return { statements, report: { full: counts.full, preview: counts.preview, unmapped_values: distinct.length }, unmapped: distinct };
}

// Query words, phrases first: "estados unidos" and "material handling" stay together. Each term carries its
// alternatives (the word itself and the vocabulary terms it means).
// A region word or phrase (server/src/search/geo.js) becomes a geographic term: it matches recorded geography only,
// never the text of a row, so it carries no text alternatives.
export function parseQuery(q) {
  let text = norm(String(q ?? '').slice(0, 200));
  const terms = [];
  const geoPhrases = [...GEO_ALIASES.keys()].sort((a, b) => b.split(' ').length - a.split(' ').length || b.length - a.length);
  for (const alias of geoPhrases) {
    const re = new RegExp(`(^| )${alias}( |$)`);
    while (re.test(text)) {
      const region = GEO_ALIASES.get(alias);
      if (!terms.some((t) => t.geo === region)) terms.push({ word: alias, alts: [], geo: region });
      text = text.replace(re, ' ');
    }
  }
  for (const phrase of [...SYNONYMS.keys()].filter((k) => k.includes(' ')).sort((a, b) => b.length - a.length)) {
    const re = new RegExp(`(^| )${phrase}( |$)`);
    if (re.test(text)) { terms.push({ word: phrase, alts: [phrase, ...SYNONYMS.get(phrase)] }); text = text.replace(re, ' '); }
  }
  for (const w of text.split(' ')) {
    if (!w || STOPWORDS.has(w) || (w.length < 2 && !/\d/.test(w))) continue;
    if (terms.some((t) => t.word === w)) continue;
    terms.push({ word: w, alts: [w, ...(SYNONYMS.get(w) ?? [])] });
  }
  return terms.slice(0, MAX_TERMS);
}

// A company's published assembly demonstration (only Kepler's generated document carries one: tools/build-pages.mjs,
// keplerAssemblyEvidence). Its text and bounded aliases count only when another query word is one of that company's
// own names, and a result returns exactly these public fields, never any other field of the document.
const ASSEMBLY_FIELDS = ['title', 'note', 'video_url', 'section', 'site_note'];
function assemblyEvidence(doc) {
  const e = doc?.dataset === 'companies' ? doc.assembly_evidence : null;
  if (!e || typeof e !== 'object' || typeof doc.assembly_haystack !== 'string') return null;
  if (!ASSEMBLY_FIELDS.every((k) => typeof e[k] === 'string' && e[k].trim())) return null;
  if (!/^https:\/\/\S+$/.test(e.video_url) || !e.section.startsWith(`${doc.link}#`)) return null;
  return Object.fromEntries(ASSEMBLY_FIELDS.map((k) => [k, e[k]]));
}
// Client trials, 18 Dec 2026: a qualification served beside the reviewed Kepler note, which stays verbatim. It restates
// no fact of the note and is served only while the validated evidence is that section and its note still says the
// robot was not identified, so another company's evidence, or a revised note, never inherits it.
export const ASSEMBLY_SCOPE_SECTION = '/companies/kepler/#assembly-demonstration';
const ASSEMBLY_SCOPE_BASIS = 'did not identify the exact robot version or isolate the model\'s contribution.';
export const ASSEMBLY_SCOPE = Object.freeze({
  qualifies: 'assembly_evidence',
  basis: 'assembly_evidence.note_only',
  exact_robot_version: 'unknown',
  ai_model_role_in_execution: 'unclear',
  exclusive_cause: 'not_established',
  note: 'The note leaves the exact robot version and the AI model’s role at runtime unclear. It does not isolate a single cause.',
});
const assemblyScope = (e) => (e && e.section === ASSEMBLY_SCOPE_SECTION && e.title.includes('GPT-6.3 Astra') && e.note.endsWith(ASSEMBLY_SCOPE_BASIS) ? ASSEMBLY_SCOPE : null);
const namesCompany = (doc, terms) => terms.some((t) => t.alts.some((a) => String(doc.names ?? '').includes(`|${a}|`)));
const withAssembly = (doc, terms) => (assemblyEvidence(doc) && namesCompany(doc, terms) ? { ...doc, haystack: doc.haystack + doc.assembly_haystack } : doc);

const parseTags = (raw) => [...new Set(String(raw ?? '').split(',').map((t) => t.trim()).filter(isKnownTag))].slice(0, 20);

// Relevance: an exact name first, then a name that starts with the query, then names that contain it, then
// any field. Ties keep category order and sheet order.
function rank(doc, phrase, terms) {
  if (!phrase) return 4;
  if (doc.names.includes(`|${phrase}|`)) return 0;
  if (doc.names.includes(`|${phrase}`)) return 1;
  if (doc.names.includes(phrase)) return 2;
  if (terms.length && terms.every((t) => t.alts.some((a) => doc.names.includes(a)))) return 3;
  return 4;
}

// Snippet: the first field (other than the title fields) whose text holds a query word, cut around it, with the
// positions to highlight in the original text. Without such a field, the category's context field, unhighlighted.
function snippet(datasetId, data, terms, tagLabels = []) {
  const { context, names } = describe(datasetId, data);
  const nameSet = new Set(names.filter(nz).map(String));
  const usable = Object.entries(data).filter(([k, v]) => !INTERNAL.has(k) && nz(v) && !nameSet.has(String(v)) && !/^https?:\/\/\S+$/.test(String(v).trim()));
  // Identifiers are never shown as a snippet (27 Nov 2026): a field named *_id, a bare id, a listing symbol or an ISIN
  // tells a reader nothing; when only an identifier matches, the category's context field is shown instead.
  const isId = ([k, v]) => /(^|_)id$|_ids$/.test(k) || IDENTIFIER_FIELDS.has(k) || /^[a-z]+_[a-z0-9_]+$/.test(String(v).trim());
  const entries = usable.filter((e) => !isId(e));
  const alts = terms.flatMap((t) => t.alts).sort((a, b) => b.length - a.length);
  if (tagLabels.length) entries.push(...tagLabels.map(([facet, labelText]) => [`tag:${facet}`, labelText]));
  for (const [field, value] of entries) {
    const m = normMap(value);
    const hits = [];
    for (const a of alts) {
      const re = new RegExp(`(?:^|[^\\p{L}\\p{N}])(${a.split(' ').join('\\s+')})${a.length <= 3 ? '(?![\\p{L}\\p{N}])' : ''}`, 'gu');
      for (let x; (x = re.exec(m.text));) hits.push([x.index + x[0].length - x[1].length, x.index + x[0].length]);
    }
    if (!hits.length) continue;
    hits.sort((p, q) => p[0] - q[0]);
    const start = Math.max(0, m.map[hits[0][0]] - 60);
    const end = Math.min(m.source.length, m.map[hits[0][1] - 1] + 1 + 90);
    const text = (start > 0 ? '…' : '') + m.source.slice(start, end) + (end < m.source.length ? '…' : '');
    const offset = start > 0 ? 1 - start : -start;
    const marks = [];
    for (const [s, e] of hits) {
      const a = m.map[s] + offset;
      const b = m.map[e - 1] + 1 + offset;
      if (a >= 0 && b <= text.length && !marks.some(([x, y]) => a < y && b > x)) marks.push([a, b]);
    }
    return { field, label: field.startsWith('tag:') ? field.slice(4) : fieldLabel(field), text, marks: marks.sort((p, q) => p[0] - q[0]) };
  }
  const v = data[context];
  return nz(v) ? { field: context, label: fieldLabel(context), text: short(v, 160), marks: [] } : null;
}

// scope must come from the entitlement check. Returns results, facet counts and category counts of the accessible
// set only.
export async function search(db, { scope, q = '', tags = '', category = '', page = 1, companyDocuments = companyProfiles.documents, fetchPublic = null }) {
  if (scope !== 'full' && scope !== 'preview') throw new Error('search scope required');
  const phrase = norm(q);
  let terms = parseQuery(q);
  // A published company identity can itself be a stopword (e.g. Deere's ticker DE).
  // Keep the normal language parser for other queries and only restore an exact known identity.
  if (!terms.length && phrase && companyDocuments.some(d => d.names.includes(`|${phrase}|`))) terms = [{ word: phrase, alts: [phrase] }];
  const active = parseTags(tags);
  const cat = CATEGORY_BY_ID.has(category) ? category : '';
  if (!terms.length && !active.length && !cat) return { scope, query: String(q ?? ''), terms: [], total: 0, page: 1, page_size: PAGE_SIZE, results: [], facets: [], categories: [], active: [] };

  // The legacy table does not contain the structured models/cases already published in the atlas. Read that same
  // validated resource at query time so a missing model is fixed without importing or rewriting search_docs.
  let structured = { documents: [] }, otherRobotsSnapshot = null, atlasUnavailable = false, atlasModels = null;
  // An explicit version ("Stretch Gen 2") must be named as such by a result, in every source (identity.js).
  let identity = explicitGeneration(q);
  if (fetchPublic && (!cat || cat === 'other-robots')) {
    try {
      const atlas = await readPublicOtherRobots(fetchPublic);
      structured = otherRobotSearchIndex(atlas, q, identity);
      identity = structured.identity;
      atlasModels = atlas.models;
      otherRobotsSnapshot = { exported_at: atlas.exported_at, content_sha256: atlas.content_sha256 };
    } catch (e) {
      if (e.code !== 'atlas_unavailable') throw e;
      atlasUnavailable = true;
    }
  }

  // Use the full Components index (3 Dec 2026) and the full Deployments index (22 Dec 2026) in public search
  // immediately, without a workbook re-import. Exclude their old preview documents so counts, facets and results never
  // double-count them.
  const OPEN = OPEN_FULL_DATASETS;
  const open = OPEN.map(() => '?').join(', ');
  const where = [scope === 'full' ? 'scope = ?' : `((scope = ? AND dataset NOT IN (${open})) OR (scope = 'full' AND dataset IN (${open})))`];
  const params = scope === 'full' ? [scope] : [scope, ...OPEN, ...OPEN];
  // Access matrix at query time too (24 Nov 2026): outside the full scope, a row of a subscription tab is searchable
  // only while it holds stored public values, whatever an older index holds; a counted-only tab never is. An open
  // Deployments tab is searchable at its full values, but only for a row that is still a published customer row.
  if (scope !== 'full') {
    const gated = DATASETS.filter((d) => d.access !== 'free' && !OPEN.includes(d.id)).map((d) => d.id);
    const listed = DATASETS.filter((d) => d.access !== 'free' && !OPEN.includes(d.id) && publicRowLimit(d) !== 0).map((d) => d.id);
    const openGated = OPEN_DEPLOYMENT_DATASETS;
    where.push(`(dataset NOT IN (${gated.map(() => '?').join(', ')}) OR (dataset IN (${listed.length ? listed.map(() => '?').join(', ') : 'NULL'}) AND row_id IN (SELECT row_id FROM premium_rows WHERE premium_rows.dataset = search_docs.dataset AND visibility = 'customer' AND preview_data IS NOT NULL)))`);
    params.push(...gated, ...listed);
    where.push(`(dataset NOT IN (${openGated.map(() => '?').join(', ')}) OR row_id IN (SELECT row_id FROM premium_rows WHERE premium_rows.dataset = search_docs.dataset AND visibility = 'customer'))`);
    params.push(...openGated);
  }
  // What this scope may search, before any query word: also the set in which an exact version is looked up below.
  const accessible = { where: [...where], params: [...params] };
  // Geographic terms: the integrators whose stated service coverage is in the region (free, the same in both scopes).
  const geoTerms = terms.filter((t) => t.geo);
  // The words of an explicit generation are matched together with the name they qualify, never one by one.
  const textTerms = terms.filter((t) => !t.geo && !identity?.tokens.has(t.word));
  let integratorRows = [];
  if (geoTerms.length) integratorRows = ((await db.prepare("SELECT row_id, data FROM premium_rows WHERE dataset = 'integrators' AND visibility = 'customer'").all()).results ?? []).map((r) => ({ id: r.row_id, data: JSON.parse(r.data) }));
  for (const g of geoTerms) where.push(regionTagSql(g.geo, integratorRows.filter((r) => integratorInRegion(r.data, g.geo)).map((r) => r.id)));
  for (const t of textTerms) {
    where.push(`(${t.alts.map(() => "haystack LIKE ? ESCAPE '\\'").join(' OR ')})`);
    // Words match from their start ("tend" finds "tending", not "attending"); words of up to 3 characters match whole.
    params.push(...t.alts.map((a) => (a.length <= 3 ? `% ${likeEscape(a)} %` : `% ${likeEscape(a)}%`)));
  }
  if (identity) {
    const condition = identitySql(identity);
    where.push(condition.sql);
    params.push(...condition.params);
  }
  const matchesQuery = (doc) => matchesTerms(doc, textTerms) && (!identity || matchesIdentity(doc, identity));
  const { results: fromDb = [] } = await db
    .prepare(`SELECT dataset, row_id, position, title, subtitle, names, tags, link FROM search_docs WHERE ${where.join(' AND ')}`)
    .bind(...params)
    .all();
  // The D1 projection predates directory-only company pages. Supplement company queries
  // from the canonical public pages, before counts and pagination, for every access scope.
  // D1 companies outside the current public-page snapshot retain their existing discovery behaviour.
  const profilesById = new Map(companyDocuments.map(d => [d.row_id, d]));
  const publicCompanies = companyDocuments.filter(doc =>
    matchesQuery(withAssembly(doc, textTerms)) &&
    geoTerms.every(g => countriesIn(g.geo).some(c => doc.tags.includes('|hq:' + c + '|') || doc.tags.includes('|site:' + c + '|'))));
  const companies = new Map(fromDb.filter(d => d.dataset === 'companies').map(d => [d.row_id, { ...d, link: profilesById.get(d.row_id)?.link || d.link }]));
  for (const doc of publicCompanies) companies.set(doc.row_id, doc);
  // Reports documents join before any filter, count, facet, snippet or page is computed: they are free and the same
  // for both scopes, so they pass the access matrix as they are.
  // Published dataset providers (16 Dec 2026) join the same way, under Datasets, from the published Data Atlas. A
  // region term never matches them: collection geography is potential capture, not service coverage. One document per
  // canonical provider: a D1 row that ever carried the same id is dropped rather than listed twice.
  const providers = geoTerms.length ? [] : providerSearchDocs().filter(matchesQuery);
  const providerIds = new Set(providerSearchDocs().map((doc) => doc.row_id));
  // Atlas models and cases were already limited to the requested model or version when their documents were built.
  const structuredMatches = structured.documents.filter((doc) => matchesTerms(doc, textTerms) && geoTerms.every((g) => countriesIn(g.geo).some((c) => doc.tags.includes('|site:' + c + '|'))));
  // Keep legacy-only findings searchable. Suppress a covered directory listing only when this query also finds
  // one of its canonical models; the old record and every old field remain available through get_rows.
  const coveredLegacyNames = new Set(structuredMatches.filter((d) => d.record_type === 'model').map((d) => norm(d.legacy_name)).filter(Boolean));
  // Additive notice for a query about Stretch, from the atlas already read (no other read): adds no result.
  const identityDisambiguation = atlasModels ? stretchDisambiguation(atlasModels, phrase, { identity, matches: structuredMatches }) : null;
  const results = [
    ...fromDb.filter(d => d.dataset !== 'companies' &&
      !(d.dataset === 'datasets' && providerIds.has(d.row_id)) &&
      !(d.dataset === 'other-robots' && coveredLegacyNames.has(norm(d.title)))),
    ...companies.values(),
    ...reportSearchDocs().filter((doc) => matchesQuery(doc) && geoTerms.every((g) => reportRegions(doc.data?.geography, COUNTRY_KEYS).includes(g.geo))),
    ...providers,
    ...structuredMatches,
  ];

  // An exact version that no record names is a stated gap, never another version's result. Only said when every source
  // was read and the name itself is known; looked up without the other query words, so "Proxie Gen 2 unloading" with
  // no match does not claim that Proxie Gen 2 is missing.
  let identityGap = null;
  if (identity && otherRobotsSnapshot && !structured.exact.length) {
    const version = versionSql(identity), subject = subjectSql(identity);
    const row = await db
      .prepare(`SELECT COUNT(*) AS named, COALESCE(SUM(CASE WHEN ${version.sql} THEN 1 ELSE 0 END), 0) AS exact FROM search_docs WHERE ${[...accessible.where, subject.sql].join(' AND ')}`)
      .bind(...version.params, ...accessible.params, ...subject.params)
      .first();
    if (!row.exact && (structured.known.length || row.named)) identityGap = {
      requested: identity.requested,
      status: 'exact_version_not_recorded',
      known_models: structured.known.slice(0, 10),
      note: 'No catalogue record names this exact version. Known models are listed as recorded, not as equivalents; any results only mention the phrase.',
    };
  }

  // Filters: categories and tags. Within one facet any chosen value matches; across facets all must match.
  const byFacet = new Map();
  for (const t of active) { const f = t.split(':')[0]; if (!byFacet.has(f)) byFacet.set(f, []); byFacet.get(f).push(t); }
  const passes = (doc, skipFacet = null, skipCategory = false) =>
    (skipCategory || !cat || doc.dataset === cat) &&
    [...byFacet].every(([f, ts]) => f === skipFacet || ts.some((t) => doc.tags.includes(`|${t}|`)));

  const matched = results.filter((doc) => passes(doc));
  matched.sort((a, b) => rank(a, phrase, terms) - rank(b, phrase, terms) || ORDER.get(a.dataset) - ORDER.get(b.dataset) || a.position - b.position);
  // A query naming one case's site or ID that finds exactly that one atlas case gets its whole public text too.
  const atlasCases = matched.filter((d) => d.dataset === 'other-robots' && d.record_type === 'case');
  const linkedCase = atlasCases.length === 1 && namesCaseSiteOrId(atlasCases[0], phrase) ? atlasCases[0] : null;

  const facets = FACETS.map(([id, label]) => {
    const counts = new Map();
    for (const doc of results) {
      if (!passes(doc, id)) continue;
      for (const t of doc.tags.split('|')) if (t.startsWith(`${id}:`)) counts.set(t, (counts.get(t) ?? 0) + 1);
    }
    for (const t of byFacet.get(id) ?? []) if (!counts.has(t)) counts.set(t, 0);
    const values = [...counts].map(([tag, count]) => ({ id: tag, label: tagLabel(tag), count, active: active.includes(tag) }))
      .sort((a, b) => b.active - a.active || b.count - a.count || a.label.localeCompare(b.label));
    return { id, label, values };
  }).filter((f) => f.values.length);
  const catCounts = new Map();
  for (const doc of results) if (passes(doc, null, true)) catCounts.set(doc.dataset, (catCounts.get(doc.dataset) ?? 0) + 1);
  const categories = CATEGORIES.filter((d) => catCounts.has(d.id) || d.id === cat).map((d) => ({ id: d.id, title: d.title, count: catCounts.get(d.id) ?? 0, active: d.id === cat }));

  const total = matched.length;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const p = Math.min(Math.max(1, Number.parseInt(page, 10) || 1), pages);
  const slice = matched.slice((p - 1) * PAGE_SIZE, p * PAGE_SIZE);

  // Snippets from the same scope's values only: the public values of the public rows, or the full values.
  const dataOf = new Map();
  for (const spec of DATASETS) {
    // Dataset providers and atlas models and cases carry their own public values.
    const ids = slice.filter((x) => x.dataset === spec.id && !x.data).map((x) => x.row_id);
    if (!ids.length) continue;
    // Open Deployments tabs (22 Dec 2026) give their full values in every scope, as their full documents were matched.
    const sql = scope === 'full' || OPEN_DEPLOYMENT_DATASETS.includes(spec.id)
      ? `SELECT row_id, data FROM premium_rows WHERE dataset = ? AND visibility = 'customer' AND row_id IN (${ids.map(() => '?').join(', ')})`
      : `SELECT row_id, ${publicValuesSql(spec)} AS data FROM premium_rows WHERE dataset = ? AND visibility = 'customer' AND ${publicRowSql(spec)} AND row_id IN (${ids.map(() => '?').join(', ')})`;
    const rows = (await db.prepare(sql).bind(spec.id, ...ids).all()).results ?? [];
    for (const r of rows) dataOf.set(`${spec.id}|${r.row_id}`, JSON.parse(r.data));
  }
  for (const doc of slice) if (doc.data) dataOf.set(`${doc.dataset}|${doc.row_id}`, doc.data);
  const out = slice.map((doc) => {
    if (doc.provider) {
      // The provider's limitations and sources are returned whole in `provider`; the snippet only shows where the query matched.
      return { category: doc.dataset, category_title: CATEGORY_BY_ID.get(doc.dataset).title, id: doc.row_id, kind: doc.provider.kind, title: doc.title, subtitle: doc.subtitle, link: doc.link, tags: [], snippet: snippet('dataset-providers', doc.data, textTerms), provider: doc.provider };
    }
    const data = readerValues(doc.dataset, dataOf.get(`${doc.dataset}|${doc.row_id}`));
    const assembly = namesCompany(doc, textTerms) ? assemblyEvidence(doc) : null;
    const qualification = assemblyScope(assembly);
    // Why a geographic term matched: the recorded field and value, with its region.
    const geography = geoTerms.flatMap((g) => geoReasons(doc, g.geo, { data: dataOf.get(`${doc.dataset}|${doc.row_id}`), tagLabel }));
    let snip = data ? snippet(doc.dataset, data, textTerms, doc.tags.split('|').filter(isKnownTag).map((t) => [FACET_LABELS[t.split(':')[0]], tagLabel(t)])) : null;
    if (geography.length && (!snip || !snip.marks.length)) snip = { field: 'geography', label: geography[0].basis, text: geography.map((x) => `${x.value} (${x.region})`).filter((v, i, a) => a.indexOf(v) === i).join(' · '), marks: [] };
    return {
      category: doc.dataset,
      category_title: CATEGORY_BY_ID.get(doc.dataset).title,
      id: doc.row_id,
      title: doc.title,
      subtitle: doc.dataset === 'stocks' && data ? describe('stocks', data).subtitle : doc.subtitle,
      link: doc.link,
      ...(doc.record_type ? { record_type: doc.record_type, identity: doc.identity,
        ...(doc.record_type === 'case' ? { task: doc.task, case_status: doc.case_status, case_evidence: doc.case_evidence,
          ...(doc === linkedCase ? { linked_evidence: linkedCaseEvidence(doc) } : {}) } : {}) } : {}),
      // Only tags of the current vocabulary: an index written before a vocabulary change (the E0-E5 codes, 27 Nov 2026)
      // may still hold retired tags until the next import.
      tags: doc.tags.split('|').filter(isKnownTag).map((t) => ({ id: t, label: tagLabel(t), facet: FACET_LABELS[t.split(':')[0]] })),
      snippet: snip,
      ...(geography.length ? { geography } : {}),
      ...(assembly ? { assembly_evidence: assembly, ...(qualification ? { assembly_scope: qualification } : {}) } : {}),
      ...(doc.dataset === 'humanoids' ? { verification: verificationForRow(dataOf.get(`${doc.dataset}|${doc.row_id}`) ?? {}) } : {}),
    };
  });
  return {
    scope,
    query: String(q ?? ''),
    terms: terms.map((t) => t.word),
    ...(geoTerms.length ? { regions: geoTerms.map((g) => ({ term: g.word, region: g.geo, label: REGIONS[g.geo], basis: 'Recorded company country, deployment country, provider service coverage or report geography (UN M49; European Union: 27 member states)' })) } : {}),
    total,
    page: p,
    pages,
    page_size: PAGE_SIZE,
    results: out,
    facets,
    categories,
    active: active.map((t) => ({ id: t, label: tagLabel(t), facet: FACET_LABELS[t.split(':')[0]] })),
    category: cat || null,
    ...(identityGap ? { identity_gap: identityGap } : {}),
    ...(identityDisambiguation ? { identity_disambiguation: identityDisambiguation } : {}),
    ...(otherRobotsSnapshot ? { other_robots_snapshot: otherRobotsSnapshot } : {}),
    ...(atlasUnavailable ? { incomplete: true, unavailable_sources: [{ category: 'other-robots', error: 'atlas_unavailable' }] } : {}),
  };
}
