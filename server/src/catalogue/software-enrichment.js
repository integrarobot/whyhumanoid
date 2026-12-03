// Software enrichment block (Javier, 30 Nov 2026): an additive block in columns H:W of the Software tab, prepared by Codex
// from the public catalogue and official public documentation. It classifies catalogue entries by task and resource type
// and carries the ten reviewed resource profiles. The list blocks in A:C (software) and E:F (world models) are read as
// before (server/src/catalogue/directory.js); a workbook without this block stays valid.
//
// Rules:
//   - An enrichment row names its catalogue entry by the exact list, name and URL as written, never by a row position.
//     A row that matches no entry, or more than one, stops the import; so does a second enrichment of one entry.
//   - Every JSON cell must parse to the documented shape; task, type, access, fact and relationship values come from
//     the closed vocabularies below; every source id a fact, relation or classification cites must exist in the row.
//   - A task or type is an editorial classification of the catalogue description, not a primary-source verification.
//   - The type of the catalogue entry (a company such as Physical Intelligence) is kept apart from the type of its reviewed
//     profile (the π0.5 / openpi model): both are stored, and type filters may use either.
//   - Unknown stays unknown: an empty task list and the type "unknown" are valid values, never filled.

export const LIST_HEADERS = ['SOFTWARE', 'URL', 'DESCRIPTION', '', 'WORLD MODEL', 'URL'];
export const ENRICHMENT_HEADERS = ['ENRICHMENT_ID', 'CATALOGUE_LIST', 'CATALOGUE_NAME', 'CATALOGUE_URL', 'TASK_IDS', 'RESOURCE_TYPE',
  'CLASSIFICATION_BASIS_JSON', 'PROFILE_ID', 'PROFILE_NAME', 'PROVIDER', 'VERSION_SCOPE', 'SUMMARY', 'FACTS_JSON',
  'ROBOT_RELATIONS_JSON', 'SOURCES_JSON', 'REVIEWED_AT'];
// Column G stays empty between the list blocks and the enrichment block (H is index 7).
export const ENRICHMENT_START = LIST_HEADERS.length + 1;
export const SOFTWARE_HEADERS = [...LIST_HEADERS, '', ...ENRICHMENT_HEADERS];

export const LISTS = ['software', 'world_model'];
export const TASK_IDS = ['simulation', 'robot-learning', 'motion-control', 'data-collection', 'fleet-operations', 'development', 'evaluation-safety'];
export const RESOURCE_TYPES = {
  model: 'Model',
  framework: 'Framework or library',
  simulator: 'Simulator',
  'simulation-asset': 'Simulation asset',
  'data-tool': 'Data tool',
  'operations-platform': 'Operations platform',
  company: 'Company',
  'research-project': 'Research project',
  'research-paper': 'Research paper',
  'hardware-project': 'Hardware project',
  directory: 'Directory or list',
  unknown: 'Type not established',
};
// Source code, weights, an application download, a hosted service and a gated dependency are distinct, non-exclusive tags.
export const ACCESS_TAGS = {
  'provider-system': 'Provider-controlled system',
  'source-code': 'Source code',
  'sdk-source-code': 'SDK source code',
  package: 'Installable package',
  cli: 'Command-line client',
  application: 'Application download',
  'hosted-service': 'Hosted service',
  'self-hosted': 'Self-hosted option',
  'model-weights': 'Model weights',
  'gated-dependency': 'Gated dependency',
};
export const BASIS_KINDS = ['catalogue-description', 'unclassified'];
export const FACT_SECTIONS = {
  purpose: 'Purpose',
  best_for: 'Best for',
  requirements: 'Requirements',
  availability: 'Access',
  license: 'Licence scope',
  evidence: 'Evidence',
  limitations: 'Limits',
};
export const FACT_KINDS = {
  documented: 'Documented',
  'editorial-inference': 'Editorial inference',
  'not-verified': 'Not verified',
  'research-demo': 'Research demonstration',
  'provider-claim': 'Provider claim',
};
export const SCOPE_RELATIONSHIPS = {
  'versioned-profile-of-catalogue-resource': 'Versioned profile of this catalogue entry',
  'specific-model-release-related-to-catalogue-entry': 'Named model or release related to this catalogue entry',
};
// What a documented robot relationship establishes: a virtual asset or simulated example, a documented hardware
// integration or embodiment, a provider's demonstration on a physical robot, or a published adapted checkpoint.
export const RELATION_CLASSES = {
  virtual: 'Virtual asset or simulation',
  hardware: 'Documented hardware integration',
  demo: 'Provider demonstration on a physical robot',
  checkpoint: 'Published adapted checkpoint',
};
export const ROBOT_RELATIONSHIPS = {
  'simulation-example': { label: 'Simulation example', classes: ['virtual'] },
  'simulation-asset': { label: 'Simulation asset', classes: ['virtual'] },
  'documented-simulation-model': { label: 'Documented simulation model', classes: ['virtual'] },
  'documented-hardware-integration': { label: 'Documented hardware integration', classes: ['hardware'] },
  'documented-hardware-and-simulation-integration': { label: 'Documented hardware and simulation integration', classes: ['hardware', 'virtual'] },
  'documented-hardware-integration-with-feature-limits': { label: 'Documented hardware integration, with feature limits', classes: ['hardware'] },
  'documented-embodiment-and-provider-demo': { label: 'Documented embodiment and provider demonstration', classes: ['hardware', 'demo'] },
  'published-adapted-checkpoint': { label: 'Published adapted checkpoint', classes: ['checkpoint'] },
  'simulation-assets-and-provider-hardware-demo': { label: 'Simulation assets and provider hardware demonstration', classes: ['virtual', 'demo'] },
};
// /software/<slug>/ pages: a profile id may not take an address the section already uses.
const RESERVED_SLUGS = new Set(['compare', 'index', 'data', 'assets']);

const blank = (v) => v === null || v === undefined || String(v).trim() === '';
const str = (v) => (blank(v) ? '' : String(v).trim());
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const nonEmpty = (v) => typeof v === 'string' && v.trim() !== '';
// Vocabulary membership by own keys only: inherited names such as "constructor" or "toString" are not values.
const own = (vocab, key) => typeof key === 'string' && Object.hasOwn(vocab, key);
const httpsUrl = (v) => { try { return new URL(v).protocol === 'https:'; } catch { return false; } };

export class EnrichmentError extends Error {
  constructor(problems) {
    super(`Software enrichment: ${problems.length} problem${problems.length === 1 ? '' : 's'}:\n- ${problems.join('\n- ')}`);
    this.problems = problems;
  }
}

// Does the header row carry the enrichment block? Absent (old workbook): null. Present: it must be exactly the 16
// headers after an empty column G, with nothing beyond.
export function hasEnrichmentBlock(header) {
  return (header ?? []).slice(LIST_HEADERS.length).some((h) => !blank(h));
}
export function checkEnrichmentHeader(header) {
  const actual = (header ?? []).map(str);
  const got = actual.slice(ENRICHMENT_START, ENRICHMENT_START + ENRICHMENT_HEADERS.length);
  const ok = str(actual[LIST_HEADERS.length]) === '' && ENRICHMENT_HEADERS.every((h, i) => got[i] === h)
    && actual.slice(ENRICHMENT_START + ENRICHMENT_HEADERS.length).every((h) => h === '');
  if (!ok) throw new EnrichmentError([`header drift in H:W. Expected ${JSON.stringify(ENRICHMENT_HEADERS)} after an empty column G, got ${JSON.stringify(actual.slice(LIST_HEADERS.length))}`]);
}

function parseJson(cell, at, field, problems) {
  try {
    return JSON.parse(String(cell));
  } catch (error) {
    problems.push(`${at}: ${field} is not valid JSON (${error.message})`);
    return undefined;
  }
}
const taskList = (v, at, field, problems) => {
  if (!Array.isArray(v) || v.some((t) => typeof t !== 'string')) { problems.push(`${at}: ${field} must be a JSON array of task ids`); return []; }
  for (const t of v) if (!TASK_IDS.includes(t)) problems.push(`${at}: ${field} has an unknown task "${t}"`);
  if (new Set(v).size !== v.length) problems.push(`${at}: ${field} repeats a task`);
  return v;
};
const tagList = (v, at, field, problems) => {
  if (!Array.isArray(v) || v.some((t) => typeof t !== 'string')) { problems.push(`${at}: ${field} must be an array of access tags`); return []; }
  for (const t of v) if (!own(ACCESS_TAGS, t)) problems.push(`${at}: ${field} has an unknown access tag "${t}"`);
  if (new Set(v).size !== v.length) problems.push(`${at}: ${field} repeats a tag`);
  return v;
};

// One enrichment row (16 cells, H:W) -> a parsed record, or problems.
export function parseEnrichmentRow(cells, at, problems) {
  const c = Object.fromEntries(ENRICHMENT_HEADERS.map((h, i) => [h, str(cells[i])]));
  const id = c.ENRICHMENT_ID;
  if (!/^swe_[0-9a-f]{16}$/.test(id)) problems.push(`${at}: ENRICHMENT_ID "${id}" is not swe_ followed by 16 hex digits`);
  if (!LISTS.includes(c.CATALOGUE_LIST)) problems.push(`${at}: CATALOGUE_LIST "${c.CATALOGUE_LIST}" is not one of ${LISTS.join(', ')}`);
  if (!c.CATALOGUE_NAME) problems.push(`${at}: CATALOGUE_NAME is empty`);
  if (!c.CATALOGUE_URL) problems.push(`${at}: CATALOGUE_URL is empty`);
  // JSON null is not a task list: only a parse failure (already reported) falls back to an empty list.
  const parsedTasks = parseJson(c.TASK_IDS, at, 'TASK_IDS', problems);
  const taskIds = taskList(parsedTasks === undefined ? [] : parsedTasks, at, 'TASK_IDS', problems);
  if (!own(RESOURCE_TYPES, c.RESOURCE_TYPE)) problems.push(`${at}: RESOURCE_TYPE "${c.RESOURCE_TYPE}" is not in the vocabulary`);
  if (!ISO_DATE.test(c.REVIEWED_AT)) problems.push(`${at}: REVIEWED_AT "${c.REVIEWED_AT}" is not a YYYY-MM-DD date`);

  const basis = parseJson(c.CLASSIFICATION_BASIS_JSON, at, 'CLASSIFICATION_BASIS_JSON', problems);
  const b = isObject(basis) ? basis : {};
  if (basis !== undefined && !isObject(basis)) problems.push(`${at}: CLASSIFICATION_BASIS_JSON must be an object`);
  if (!BASIS_KINDS.includes(b.kind)) problems.push(`${at}: classification kind "${b.kind}" is not one of ${BASIS_KINDS.join(', ')}`);
  if (typeof b.excerpt !== 'string') problems.push(`${at}: classification excerpt must be a string`);
  if (b.kind === 'catalogue-description' && !nonEmpty(b.excerpt)) problems.push(`${at}: a catalogue-description classification needs its excerpt`);
  if (!nonEmpty(b.reason)) problems.push(`${at}: classification reason is empty`);
  if (typeof b.canonical !== 'boolean') problems.push(`${at}: classification canonical must be true or false`);
  const accessTags = isObject(basis) ? tagList(b.access_tags, at, 'access_tags', problems) : [];

  const record = {
    id,
    list: c.CATALOGUE_LIST,
    name: c.CATALOGUE_NAME,
    url: c.CATALOGUE_URL,
    task_ids: taskIds,
    resource_type: c.RESOURCE_TYPE,
    basis: { kind: b.kind, excerpt: b.excerpt ?? '', reason: b.reason ?? '' },
    canonical: b.canonical,
    reviewed_at: c.REVIEWED_AT,
    profile: null,
  };

  const PROFILE_FIELDS = ['PROFILE_ID', 'PROFILE_NAME', 'PROVIDER', 'VERSION_SCOPE', 'SUMMARY', 'FACTS_JSON', 'ROBOT_RELATIONS_JSON', 'SOURCES_JSON'];
  const PROFILE_BASIS = ['profile_resource_type', 'profile_filter_type', 'profile_task_ids', 'profile_classification_source_ids', 'profile_scope_relationship'];
  if (!c.PROFILE_ID) {
    for (const f of PROFILE_FIELDS) if (c[f]) problems.push(`${at}: ${f} is filled but PROFILE_ID is empty`);
    for (const f of PROFILE_BASIS) if (b[f] !== undefined) problems.push(`${at}: ${f} without a profile`);
    if (accessTags.length) problems.push(`${at}: access tags are reviewed only with a profile`);
    return record;
  }

  const slug = c.PROFILE_ID;
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug) || RESERVED_SLUGS.has(slug)) problems.push(`${at}: PROFILE_ID "${slug}" is not a usable address slug`);
  for (const f of ['PROFILE_NAME', 'PROVIDER', 'VERSION_SCOPE', 'SUMMARY']) if (!c[f]) problems.push(`${at}: ${f} is empty for profile ${slug}`);

  const sourcesRaw = parseJson(c.SOURCES_JSON, at, 'SOURCES_JSON', problems);
  const sources = Array.isArray(sourcesRaw) ? sourcesRaw : [];
  if (sourcesRaw !== undefined && !Array.isArray(sourcesRaw)) problems.push(`${at}: SOURCES_JSON must be an array`);
  if (!sources.length) problems.push(`${at}: profile ${slug} has no sources`);
  const sourceIds = new Set();
  for (const s of sources) {
    if (!isObject(s) || !nonEmpty(s.id)) { problems.push(`${at}: a source without an id`); continue; }
    if (sourceIds.has(s.id)) problems.push(`${at}: source id "${s.id}" is repeated`);
    sourceIds.add(s.id);
    if (!httpsUrl(s.url)) problems.push(`${at}: source ${s.id} has no https URL`);
    if (!nonEmpty(s.title)) problems.push(`${at}: source ${s.id} has no title`);
    if (!ISO_DATE.test(String(s.accessed ?? ''))) problems.push(`${at}: source ${s.id} has no YYYY-MM-DD access date`);
    if (!nonEmpty(s.locator)) problems.push(`${at}: source ${s.id} has no locator`);
  }
  const cite = (ids, what) => {
    if (!Array.isArray(ids) || !ids.length || ids.some((x) => typeof x !== 'string')) { problems.push(`${at}: ${what} cites no source`); return; }
    for (const x of ids) if (!sourceIds.has(x)) problems.push(`${at}: ${what} cites a source that is not in SOURCES_JSON: "${x}"`);
  };

  const factsRaw = parseJson(c.FACTS_JSON, at, 'FACTS_JSON', problems);
  const facts = isObject(factsRaw) ? factsRaw : {};
  if (factsRaw !== undefined && !isObject(factsRaw)) problems.push(`${at}: FACTS_JSON must be an object`);
  for (const k of Object.keys(facts)) if (!own(FACT_SECTIONS, k)) problems.push(`${at}: FACTS_JSON has an unknown section "${k}"`);
  for (const k of Object.keys(FACT_SECTIONS)) {
    const items = facts[k];
    if (!Array.isArray(items) || !items.length) { problems.push(`${at}: FACTS_JSON section ${k} is missing or empty`); continue; }
    items.forEach((f, i) => {
      if (!isObject(f) || !nonEmpty(f.text)) problems.push(`${at}: ${k}[${i}] has no text`);
      if (!own(FACT_KINDS, f?.kind)) problems.push(`${at}: ${k}[${i}] has an unknown kind "${f?.kind}"`);
      cite(f?.source_ids, `${k}[${i}]`);
    });
  }

  const relRaw = parseJson(c.ROBOT_RELATIONS_JSON, at, 'ROBOT_RELATIONS_JSON', problems);
  const relations = Array.isArray(relRaw) ? relRaw : [];
  if (relRaw !== undefined && !Array.isArray(relRaw)) problems.push(`${at}: ROBOT_RELATIONS_JSON must be an array`);
  relations.forEach((r, i) => {
    if (!isObject(r) || !nonEmpty(r.robot)) problems.push(`${at}: robot relation ${i} names no robot`);
    if (!own(ROBOT_RELATIONSHIPS, r?.relationship)) problems.push(`${at}: robot relation ${i} has an unknown relationship "${r?.relationship}"`);
    if (!nonEmpty(r?.evidence)) problems.push(`${at}: robot relation ${i} has no evidence text`);
    cite(r?.source_ids, `robot relation ${i}`);
  });

  if (!nonEmpty(b.profile_resource_type)) problems.push(`${at}: profile_resource_type is empty for profile ${slug}`);
  if (!own(RESOURCE_TYPES, b.profile_filter_type) || b.profile_filter_type === 'unknown') problems.push(`${at}: profile_filter_type "${b.profile_filter_type}" is not a reviewed type`);
  const profileTasks = taskList(b.profile_task_ids ?? null, at, 'profile_task_ids', problems);
  cite(b.profile_classification_source_ids, 'profile classification');
  if (!own(SCOPE_RELATIONSHIPS, b.profile_scope_relationship)) problems.push(`${at}: profile_scope_relationship "${b.profile_scope_relationship}" is not in the vocabulary`);
  if (!accessTags.length) problems.push(`${at}: profile ${slug} has no reviewed access tags`);

  record.profile = {
    id: slug,
    name: c.PROFILE_NAME,
    provider: c.PROVIDER,
    version_scope: c.VERSION_SCOPE,
    summary: c.SUMMARY,
    resource_type_label: b.profile_resource_type ?? '',
    filter_type: b.profile_filter_type ?? null,
    task_ids: profileTasks,
    classification_source_ids: Array.isArray(b.profile_classification_source_ids) ? b.profile_classification_source_ids : [],
    scope_relationship: b.profile_scope_relationship ?? null,
    access_tags: accessTags,
    facts: Object.fromEntries(Object.keys(FACT_SECTIONS).map((k) => [k, (facts[k] ?? []).map((f) => ({ text: f.text, kind: f.kind, source_ids: f.source_ids }))])),
    robot_relations: relations.map((r) => ({ robot: r.robot, relationship: r.relationship, evidence: r.evidence, source_ids: r.source_ids })),
    sources: sources.map((s) => ({ id: s.id, url: s.url, title: s.title, accessed: s.accessed, locator: s.locator })),
  };
  return record;
}

// The two accepted forms of the Software tab, and nothing else (Codex review, 30 Nov 2026): the legacy lists A:F, or the
// lists A:F plus the enrichment block H:W. Columns D and G separate the blocks and stay blank in every row; no value may
// sit outside the header's columns. The header row itself is checked by the import's strict header check.
export function checkSoftwareBlocks(values) {
  const header = values?.[0] ?? [];
  const enriched = hasEnrichmentBlock(header);
  if (enriched) checkEnrichmentHeader(header);
  const width = enriched ? SOFTWARE_HEADERS.length : LIST_HEADERS.length;
  const separators = enriched ? [3, LIST_HEADERS.length] : [3];
  const problems = [];
  values.slice(1).forEach((row, i) => {
    for (const c of separators) if (!blank(row?.[c])) problems.push(`sheet row ${i + 2}: column ${String.fromCharCode(65 + c)} separates the blocks and must be blank`);
    const outside = (row ?? []).slice(width).findIndex((v) => !blank(v));
    if (outside >= 0) problems.push(`sheet row ${i + 2}: a value in column ${String.fromCharCode(65 + width + outside)}, outside the ${enriched ? 'A:W' : 'A:F'} form`);
  });
  if (problems.length) throw new EnrichmentError(problems);
  return enriched;
}

// The enrichment rows of the Software tab values (header row first). Returns null when the workbook has no block.
// rows: [{ sheetRow, cells }] are kept in workbook order; a row is empty when all 16 cells are blank.
export function enrichmentRowsFromValues(values) {
  if (!checkSoftwareBlocks(values)) return null;
  const rows = [];
  values.slice(1).forEach((row, i) => {
    const cells = ENRICHMENT_HEADERS.map((_, j) => (row ?? [])[ENRICHMENT_START + j] ?? '');
    if (cells.every(blank)) return;
    rows.push({ sheetRow: i + 2, cells: cells.map((v) => (blank(v) ? '' : String(v))) });
  });
  return rows;
}

// Parse every row and match it to the canonical directory entries ({ list, name, url, canonical, ... }) by exact list,
// name and URL. Throws EnrichmentError on any problem. Returns { records, byEntry: Map(entryIndex -> record) }.
export function readSoftwareEnrichment(rows, entries) {
  const problems = [];
  const records = [];
  const ids = new Set();
  const profiles = new Set();
  for (const { sheetRow, cells } of rows) {
    const at = sheetRow ? `sheet row ${sheetRow}` : `enrichment row ${records.length + 1}`;
    const r = parseEnrichmentRow(cells, at, problems);
    if (ids.has(r.id)) problems.push(`${at}: duplicate ENRICHMENT_ID ${r.id}`);
    ids.add(r.id);
    if (r.profile) {
      if (profiles.has(r.profile.id)) problems.push(`${at}: duplicate PROFILE_ID ${r.profile.id}`);
      profiles.add(r.profile.id);
    }
    r.at = at;
    records.push(r);
  }
  const byEntry = new Map();
  for (const r of records) {
    const hits = [];
    entries.forEach((e, i) => { if (e.list === r.list && str(e.name) === r.name && str(e.url) === r.url) hits.push(i); });
    if (hits.length === 0) { problems.push(`${r.at}: ${r.list} "${r.name}" <${r.url}> matches no catalogue entry (exact list, name and URL)`); continue; }
    if (hits.length > 1) { problems.push(`${r.at}: ${r.list} "${r.name}" <${r.url}> is ambiguous: ${hits.length} catalogue entries match`); continue; }
    const i = hits[0];
    if (byEntry.has(i)) { problems.push(`${r.at}: ${r.list} "${r.name}" already has enrichment ${byEntry.get(i).id}`); continue; }
    if (typeof r.canonical === 'boolean' && r.canonical !== (entries[i].canonical !== false)) problems.push(`${r.at}: canonical ${r.canonical} disagrees with the catalogue entry`);
    if (entries[i].canonical === false && r.profile) problems.push(`${r.at}: a profile must sit on a canonical entry, not on a membership`);
    // The classification rests on the catalogue description as it stands: a non-empty excerpt must occur in it verbatim,
    // and an empty excerpt (nothing recorded) is valid only while the entry still has no description. A changed or
    // removed description stops the import until the classification is reviewed again; old tags are never kept silently.
    const description = str(entries[i].description);
    if (r.basis.excerpt !== '' && !description.includes(r.basis.excerpt)) problems.push(`${r.at}: the classification excerpt no longer occurs in the catalogue description of ${r.list} "${r.name}": review the classification`);
    if (r.basis.excerpt === '' && description !== '') problems.push(`${r.at}: ${r.list} "${r.name}" now has a description but its classification rests on none: review the classification`);
    byEntry.set(i, r);
  }
  if (problems.length) throw new EnrichmentError(problems);
  for (const r of records) delete r.at;
  return { records, byEntry };
}
