// Evaluated configurations and comparable results (WH-EVAL3-20261207, ops/evaluated-configurations/README.md).
// Contract version 1 of three optional native master tabs, shared by the exporter (tools/export-evaluations.mjs), the
// Worker (server/src/benchmarks/public.js) and the tests. Pure: no I/O.
//
// - Benchmark Protocols: one protocol identity per row (bp-…), its benchmark, the exact BENCHMARK_VERSION values of the
//   Benchmark Results rows it covers, versioned lineage (original, adaptation, revision, independent), the measures it
//   reports with an explicit measure kind, the factors that must match for a plain comparison, and an optional saturation
//   statement that must be attributed to a primary source with a date.
// - Evaluated Configurations: one configuration of one protocol (cfg-…), eleven factors each stated by the source, not
//   established or not applicable, and the ids of the results it produced. It never restates a value: numbers stay in
//   Benchmark Results.
// - Configuration Comparisons: a comparison the source documents (ccmp-…), with changed and unknown factors and whether
//   the source isolates a single factor.
//
// Rules applied everywhere: compare only inside one comparability group of one protocol and one measure kind; progress
// is not completion, preference is not success, missing is null; describe differences, never attribute them unless the
// source isolates one factor; nothing transfers to another robot, to industrial readiness or to a ranking.

import { shapeProblems } from './shape.js';
import { DERIVED_SPEC, OPERATIONS_SPEC, OPERATIONS_VOCABULARY, VERIFICATION_SPEC, methodForResult, normDerived, normOperations, normVerification, operationProblems, operationSnapshotProblems, readOperationTabs, verificationMatch } from './operations.js';

// Version 2 (WH-AGENTIC3) adds operations per configuration, verification methods and derived metrics; a version 1
// snapshot is still read (as having none of them) so a Worker and a site published at different moments agree.
export const CONFIG_CONTRACT = 'evaluated-configurations/2';
export const CONFIG_CONTRACT_V1 = 'evaluated-configurations/1';
export const PROTOCOL_TAB = 'Benchmark Protocols';
export const CONFIGURATION_TAB = 'Evaluated Configurations';
export const COMPARISON_TAB = 'Configuration Comparisons';

export const PROTOCOL_HEADERS = Object.freeze([
  'PROTOCOL_ID', 'BENCHMARK_ID', 'NAME', 'VERSION', 'BENCHMARK_VERSIONS', 'LINEAGE_PARENT_ID', 'LINEAGE_RELATION',
  'LINEAGE_NOTE', 'MEASURES', 'COMPARISON_FACTORS', 'SATURATION_STATEMENT', 'SATURATION_SOURCE_URL', 'SATURATION_DATE',
  'SOURCE_URL', 'SOURCE_LOCATOR', 'SOURCE_PUBLICATION_DATE', 'CHECKED_AT', 'LIMITATIONS', 'STATUS',
]);
export const CONFIGURATION_HEADERS = Object.freeze([
  'CONFIGURATION_ID', 'PROTOCOL_ID', 'LABEL', 'FACTORS', 'RESULT_IDS', 'RUN_DATE', 'RUN_DATE_PRECISION', 'RUN_DATE_NOTE',
  'SOURCE_URL', 'SOURCE_LOCATOR', 'SOURCE_PUBLICATION_DATE', 'CHECKED_AT', 'LIMITATIONS', 'SUPERSEDES_CONFIGURATION_ID',
  'CORRECTION_REASON', 'STATUS',
]);
export const COMPARISON_HEADERS = Object.freeze([
  'COMPARISON_ID', 'PROTOCOL_ID', 'COMPARABILITY_GROUP', 'CONFIGURATION_IDS', 'CHANGED_FACTORS', 'UNKNOWN_FACTORS',
  'ISOLATION', 'SUMMARY', 'SOURCE_URL', 'SOURCE_LOCATOR', 'CHECKED_AT', 'LIMITATIONS', 'STATUS',
]);

export const FACTORS = Object.freeze([
  { key: 'robot_embodiment', label: 'Robot or embodiment' },
  { key: 'end_effectors', label: 'Hands or grippers' },
  { key: 'sensors', label: 'Sensors and views' },
  { key: 'model_policy', label: 'Model or policy and version' },
  { key: 'reasoning_settings', label: 'Reasoning settings' },
  { key: 'harness_runtime', label: 'Agent harness or runtime' },
  { key: 'tools_controller', label: 'Tools and controller' },
  { key: 'adaptation_practice', label: 'Adaptation, training or practice' },
  { key: 'time_budget', label: 'Time budget' },
  { key: 'model_call_budget', label: 'Model-call budget' },
  { key: 'task_objects', label: 'Task and objects' },
]);
export const FACTOR_KEYS = Object.freeze(FACTORS.map((f) => f.key));
export const FACTOR_LABELS = Object.freeze(Object.fromEntries(FACTORS.map((f) => [f.key, f.label])));
export const BASES = Object.freeze({ source_stated: 'Stated by the source', not_established: 'Not established', not_applicable: 'Not applicable' });
const MEASURE_KINDS_V1 = Object.freeze({
  mean_score: 'Mean score with partial credit',
  full_success: 'Full completions (end-to-end successes)',
  success_rate: 'Success rate as the source defines it',
  progress: 'Progress score (partial completion)',
  preference_rating: 'Preference rating between runs',
  other: 'Other measure',
});
// count (version 2): a source count of episodes or verdicts in one category, used as a derived-metric input.
export const MEASURE_KINDS = Object.freeze({ ...MEASURE_KINDS_V1, count: 'Count of episodes in one category' });
export const LINEAGE_RELATIONS = Object.freeze({ original: 'Original protocol', adaptation: 'Adaptation of another protocol', revision: 'Revision of another protocol', independent: 'Independent protocol' });
export const ISOLATIONS = Object.freeze({ single_factor_isolated: 'The source isolates one factor', not_isolated: 'Several factors change; the source does not isolate one' });
export const STATUSES = Object.freeze(['published', 'draft', 'withdrawn']);
export const CONFIG_TITLE = 'Evaluated configurations';
export const CONFIG_NOTE = 'Protocol lineage, evaluated configurations and source-documented comparisons for selected benchmarks. Results are source-reported and not replicated by Why Humanoid?. Compare only within one protocol, comparability group and measure kind; a difference is described, not attributed to a factor unless the source isolates that factor; nothing here transfers to another robot, establishes industrial readiness or ranks models.';
export const PRODUCT_PUBLICATION_NOTE = 'See evidence events: the time Why Humanoid? first published this configuration comes from a publication receipt.';
export const SATURATION_ATTRIBUTION = 'Attributed statement of the cited source, not a Why Humanoid? judgement.';

const ID = { protocol: /^bp-[a-z0-9]+(-[a-z0-9]+)*$/, configuration: /^cfg-[a-z0-9]+(-[a-z0-9]+)*$/, comparison: /^ccmp-[a-z0-9]+(-[a-z0-9]+)*$/, benchmark: /^bm-[a-z0-9]+(-[a-z0-9]+)*$/, result: /^res-[a-z0-9]+(-[a-z0-9]+)*$/ };
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const PRIVATE_LINK = /docs\.google\.com|drive\.google\.com|\/spreadsheets\/d\//i;
const httpsUrl = (v) => { try { const u = new URL(v); return u.protocol === 'https:' && !u.username && !u.password && !PRIVATE_LINK.test(v) && !/\s/.test(v); } catch { return false; } };
// A calendar date that exists. Malformed or impossible dates (2026-99-99, 2026-02-30) are a validation problem, never a throw.
export const validDate = (s) => {
  if (typeof s !== 'string' || !DATE.test(s)) return false;
  const t = Date.parse(`${s}T00:00:00Z`);
  return !Number.isNaN(t) && new Date(t).toISOString().slice(0, 10) === s;
};
const validMonth = (s) => /^\d{4}-(0[1-9]|1[0-2])$/.test(s);
const text = (v) => (v === null || v === undefined ? '' : String(v).trim());
const orNull = (v) => text(v) || null;
const MARKUP = /[<>]/;

function jsonCell(v) {
  const s = text(v);
  if (!s) return { ok: true, value: null };
  try { return { ok: true, value: JSON.parse(s) }; } catch { return { ok: false, value: null }; }
}

// Rows of one optional tab, with exact headers. Returns null when the tab is absent; throws when the headers differ.
export function readTab(values, tab, headers) {
  const rows = values?.[tab];
  if (!rows) return null;
  const head = (rows[0] ?? []).map(text);
  while (head.length && !head.at(-1)) head.pop();
  if (head.join('|') !== headers.join('|')) throw new Error(`${tab}: headers must be exactly ${headers.join(', ')}`);
  return rows.slice(1).filter((r) => (r ?? []).some((c) => text(c))).map((r) => Object.fromEntries(headers.map((h, i) => [h.toLowerCase(), r[i] ?? ''])));
}

// The six tabs of a workbook export (or a receipt holding only them). Absent tabs are empty.
export function readConfigurationTabs(values) {
  return {
    protocols: readTab(values, PROTOCOL_TAB, PROTOCOL_HEADERS) ?? [],
    configurations: readTab(values, CONFIGURATION_TAB, CONFIGURATION_HEADERS) ?? [],
    comparisons: readTab(values, COMPARISON_TAB, COMPARISON_HEADERS) ?? [],
    ...readOperationTabs(values, readTab),
  };
}
const withOperationTabs = (tabs) => ({ operations: [], verification_methods: [], derived_metrics: [], ...tabs });

// ---- Validation and normalisation ---------------------------------------------------------------------------------------

function factorProblems(at, factors) {
  const problems = [];
  if (!factors || typeof factors !== 'object' || Array.isArray(factors)) return [`${at}: FACTORS must be a JSON object keyed by ${FACTOR_KEYS.join(', ')}`];
  const keys = Object.keys(factors);
  for (const k of keys) if (!FACTOR_KEYS.includes(k)) problems.push(`${at}: unknown factor "${k}"`);
  for (const k of FACTOR_KEYS) {
    const f = factors[k];
    if (!f || typeof f !== 'object' || Array.isArray(f)) { problems.push(`${at}: factor ${k} is required (state not_established when the source does not say)`); continue; }
    const extra = Object.keys(f).filter((x) => !['value', 'basis', 'locator', 'missing_reason'].includes(x));
    if (extra.length) problems.push(`${at}: factor ${k} has unsupported fields ${extra.join(', ')}`);
    if (!Object.hasOwn(BASES, f.basis ?? "")) problems.push(`${at}: factor ${k} basis must be one of ${Object.keys(BASES).join(', ')}`);
    if (f.basis === 'source_stated') {
      if (typeof f.value !== 'string' || !f.value.trim() || f.value.length > 400 || MARKUP.test(f.value)) problems.push(`${at}: factor ${k} stated by the source needs a plain-text value of up to 400 characters`);
      if (typeof f.locator !== 'string' || !f.locator.trim()) problems.push(`${at}: factor ${k} stated by the source needs a locator`);
      if (f.missing_reason !== undefined) problems.push(`${at}: factor ${k} is stated; missing_reason does not apply`);
    } else if (f.basis === 'not_established' || f.basis === 'not_applicable') {
      if (f.value !== null && f.value !== undefined) problems.push(`${at}: factor ${k} is ${f.basis}; its value must be null, never a guess or zero`);
      if (typeof f.missing_reason !== 'string' || !f.missing_reason.trim() || f.missing_reason.length > 400) problems.push(`${at}: factor ${k} is ${f.basis}; say why in missing_reason`);
    }
  }
  return problems;
}

const normFactors = (factors) => Object.fromEntries(FACTOR_KEYS.map((k) => {
  const f = factors[k];
  return [k, { label: FACTOR_LABELS[k], basis: f.basis, value: f.basis === 'source_stated' ? f.value.trim() : null, ...(f.locator ? { locator: f.locator.trim() } : {}), ...(f.missing_reason ? { missing_reason: f.missing_reason.trim() } : {}) }];
}));

// atlas: the public Robotics Evaluation Atlas snapshot (data/benchmarks/atlas.json), already validated. Every problem
// that must stop an export. Draft and withdrawn rows are validated too but never published.
export function configurationProblems(allTabs, atlas) {
  const { protocols, configurations, comparisons } = allTabs;
  const problems = [];
  const benchmarks = new Map((atlas?.benchmarks ?? []).map((b) => [b.id, b]));
  const results = new Map((atlas?.results ?? []).map((r) => [r.id, r]));
  const pIds = new Map();
  const versionOwner = new Map();
  for (const p of protocols) {
    const at = `${PROTOCOL_TAB} ${text(p.protocol_id) || '(no id)'}`;
    const id = text(p.protocol_id);
    if (!ID.protocol.test(id)) problems.push(`${at}: PROTOCOL_ID must look like bp-<slug>`);
    if (pIds.has(id)) problems.push(`${at}: duplicate PROTOCOL_ID`);
    pIds.set(id, p);
    if (!STATUSES.includes(text(p.status))) problems.push(`${at}: STATUS must be one of ${STATUSES.join(', ')}`);
    // Withdrawn and draft records keep their history: only a published record must resolve in the published atlas.
    const live = text(p.status) === 'published';
    if (live && !benchmarks.has(text(p.benchmark_id))) problems.push(`${at}: BENCHMARK_ID "${text(p.benchmark_id)}" is not in the published atlas`);
    if (!live && !ID.benchmark.test(text(p.benchmark_id))) problems.push(`${at}: BENCHMARK_ID must look like bm-<slug>`);
    for (const f of ['name', 'version', 'lineage_note', 'limitations']) if (!text(p[f]) || MARKUP.test(text(p[f]))) problems.push(`${at}: ${f.toUpperCase()} is required plain text`);
    if (!Object.hasOwn(LINEAGE_RELATIONS, text(p.lineage_relation))) problems.push(`${at}: LINEAGE_RELATION must be one of ${Object.keys(LINEAGE_RELATIONS).join(', ')}`);
    const parent = text(p.lineage_parent_id);
    if (['adaptation', 'revision'].includes(text(p.lineage_relation)) && !parent) problems.push(`${at}: an ${text(p.lineage_relation)} needs LINEAGE_PARENT_ID`);
    if (['original', 'independent'].includes(text(p.lineage_relation)) && parent) problems.push(`${at}: an ${text(p.lineage_relation)} protocol has no LINEAGE_PARENT_ID`);
    const versions = jsonCell(p.benchmark_versions);
    if (!versions.ok || !Array.isArray(versions.value) || !versions.value.length || versions.value.some((v) => typeof v !== 'string' || !v.trim())) problems.push(`${at}: BENCHMARK_VERSIONS must be a JSON list of exact BENCHMARK_VERSION values`);
    else for (const v of versions.value) {
      const key = `${text(p.benchmark_id)}|${v}`;
      if (text(p.status) === 'published') {
        if (versionOwner.has(key)) problems.push(`${at}: BENCHMARK_VERSION "${v}" is already covered by ${versionOwner.get(key)}`);
        versionOwner.set(key, id);
      }
      if (live && ![...results.values()].some((r) => r.benchmark_id === text(p.benchmark_id) && r.benchmark_version === v)) problems.push(`${at}: no published result of ${text(p.benchmark_id)} has BENCHMARK_VERSION "${v}"`);
    }
    const measures = jsonCell(p.measures);
    if (!measures.ok || !Array.isArray(measures.value) || !measures.value.length) problems.push(`${at}: MEASURES must be a JSON list of { metric, kind, unit, denominator }`);
    else {
      const metrics = new Set();
      for (const [i, m] of measures.value.entries()) {
        if (!m || typeof m !== 'object' || Object.keys(m).some((k) => !['metric', 'kind', 'unit', 'denominator'].includes(k))) { problems.push(`${at}: MEASURES[${i}] has unsupported fields`); continue; }
        if (typeof m.metric !== 'string' || !m.metric.trim()) problems.push(`${at}: MEASURES[${i}].metric is required (the exact METRIC of its results)`);
        if (metrics.has(m.metric)) problems.push(`${at}: MEASURES lists metric "${m.metric}" twice`);
        metrics.add(m.metric);
        if (!Object.hasOwn(MEASURE_KINDS, m.kind ?? "")) problems.push(`${at}: MEASURES[${i}].kind must be one of ${Object.keys(MEASURE_KINDS).join(', ')}`);
        if (typeof m.unit !== 'string' || !m.unit.trim()) problems.push(`${at}: MEASURES[${i}].unit is required`);
        if (typeof m.denominator !== 'string' || !m.denominator.trim()) problems.push(`${at}: MEASURES[${i}].denominator is required ("Not stated" when the source does not give it)`);
      }
      if (versions.ok && Array.isArray(versions.value)) {
        for (const r of results.values()) if (r.benchmark_id === text(p.benchmark_id) && versions.value.includes(r.benchmark_version) && !metrics.has(r.metric)) problems.push(`${at}: result ${r.id} has METRIC "${r.metric}", which MEASURES does not define`);
      }
    }
    const cf = jsonCell(p.comparison_factors);
    if (!cf.ok || !Array.isArray(cf.value) || cf.value.some((k) => !FACTOR_KEYS.includes(k))) problems.push(`${at}: COMPARISON_FACTORS must be a JSON list of factor keys`);
    const sat = [text(p.saturation_statement), text(p.saturation_source_url), text(p.saturation_date)];
    if (sat.some(Boolean) && !(sat.every(Boolean) && httpsUrl(sat[1]) && validDate(sat[2]))) problems.push(`${at}: a saturation statement needs its attributed primary source URL and date together, or all three empty`);
    if (!httpsUrl(text(p.source_url))) problems.push(`${at}: SOURCE_URL must be a public https link`);
    if (!text(p.source_locator)) problems.push(`${at}: SOURCE_LOCATOR is required`);
    if (text(p.source_publication_date) && !validDate(text(p.source_publication_date))) problems.push(`${at}: SOURCE_PUBLICATION_DATE must be YYYY-MM-DD or empty`);
    if (!validDate(text(p.checked_at))) problems.push(`${at}: CHECKED_AT must be YYYY-MM-DD`);
  }
  for (const p of protocols) {
    const parent = text(p.lineage_parent_id);
    if (!parent) continue;
    if (!pIds.has(parent)) problems.push(`${PROTOCOL_TAB} ${text(p.protocol_id)}: LINEAGE_PARENT_ID ${parent} is not a protocol`);
    else if (text(pIds.get(parent).status) !== 'published' && text(p.status) === 'published') problems.push(`${PROTOCOL_TAB} ${text(p.protocol_id)}: its parent ${parent} is not published`);
    // No cycles.
    const seen = new Set([text(p.protocol_id)]);
    let cur = parent;
    while (cur && pIds.has(cur)) {
      if (seen.has(cur)) { problems.push(`${PROTOCOL_TAB} ${text(p.protocol_id)}: lineage forms a cycle`); break; }
      seen.add(cur);
      cur = text(pIds.get(cur).lineage_parent_id);
    }
  }

  const cIds = new Map();
  const resultOwner = new Map();
  for (const c of configurations) {
    const at = `${CONFIGURATION_TAB} ${text(c.configuration_id) || '(no id)'}`;
    const id = text(c.configuration_id);
    if (!ID.configuration.test(id)) problems.push(`${at}: CONFIGURATION_ID must look like cfg-<slug>`);
    if (cIds.has(id)) problems.push(`${at}: duplicate CONFIGURATION_ID`);
    cIds.set(id, c);
    if (!STATUSES.includes(text(c.status))) problems.push(`${at}: STATUS must be one of ${STATUSES.join(', ')}`);
    const p = pIds.get(text(c.protocol_id));
    if (!p) problems.push(`${at}: PROTOCOL_ID "${text(c.protocol_id)}" is not a protocol`);
    else if (text(c.status) === 'published' && text(p.status) !== 'published') problems.push(`${at}: its protocol is not published`);
    if (!text(c.label) || text(c.label).length > 120 || MARKUP.test(text(c.label))) problems.push(`${at}: LABEL is required plain text of up to 120 characters`);
    const factors = jsonCell(c.factors);
    if (!factors.ok) problems.push(`${at}: FACTORS is not valid JSON`);
    else problems.push(...factorProblems(at, factors.value));
    const ids = jsonCell(c.result_ids);
    if (!ids.ok || !Array.isArray(ids.value) || !ids.value.length) problems.push(`${at}: RESULT_IDS must be a non-empty JSON list of result ids`);
    else {
      const versions = p ? (jsonCell(p.benchmark_versions).value ?? []) : [];
      for (const rid of ids.value) {
        const r = results.get(rid);
        if (typeof rid !== 'string' || !ID.result.test(rid)) { problems.push(`${at}: ${JSON.stringify(rid)} is not a result id`); continue; }
        // A withdrawn or draft configuration may refer to results the atlas no longer publishes (the master keeps them).
        if (!r) { if (text(c.status) === 'published') problems.push(`${at}: result ${rid} is not in the published atlas`); continue; }
        if (p && (r.benchmark_id !== text(p.benchmark_id) || !versions.includes(r.benchmark_version))) problems.push(`${at}: result ${rid} is not a result of protocol ${text(c.protocol_id)}`);
        if (text(c.status) === 'published') {
          if (resultOwner.has(rid)) problems.push(`${at}: result ${rid} already belongs to ${resultOwner.get(rid)}`);
          resultOwner.set(rid, id);
        }
      }
    }
    const rd = text(c.run_date);
    const rp = text(c.run_date_precision);
    if (rd) {
      if (!['day', 'month', 'year'].includes(rp)) problems.push(`${at}: RUN_DATE_PRECISION must be day, month or year`);
      else if (!(rp === 'day' ? validDate(rd) : rp === 'month' ? validMonth(rd) : /^\d{4}$/.test(rd))) problems.push(`${at}: RUN_DATE does not match its precision`);
    } else if (rp) problems.push(`${at}: RUN_DATE_PRECISION without RUN_DATE`);
    if (!rd && !text(c.run_date_note)) problems.push(`${at}: without RUN_DATE, RUN_DATE_NOTE must say the source does not state when the runs took place`);
    if (!httpsUrl(text(c.source_url))) problems.push(`${at}: SOURCE_URL must be a public https link`);
    if (!text(c.source_locator)) problems.push(`${at}: SOURCE_LOCATOR is required`);
    if (text(c.source_publication_date) && !validDate(text(c.source_publication_date))) problems.push(`${at}: SOURCE_PUBLICATION_DATE must be YYYY-MM-DD or empty`);
    if (!validDate(text(c.checked_at))) problems.push(`${at}: CHECKED_AT must be YYYY-MM-DD`);
    if (!text(c.limitations)) problems.push(`${at}: LIMITATIONS is required`);
    const sup = text(c.supersedes_configuration_id);
    if (sup && !text(c.correction_reason)) problems.push(`${at}: SUPERSEDES_CONFIGURATION_ID needs CORRECTION_REASON`);
    if (!sup && text(c.correction_reason)) problems.push(`${at}: CORRECTION_REASON without SUPERSEDES_CONFIGURATION_ID`);
  }
  for (const c of configurations) {
    const sup = text(c.supersedes_configuration_id);
    if (sup && !cIds.has(sup)) problems.push(`${CONFIGURATION_TAB} ${text(c.configuration_id)}: SUPERSEDES_CONFIGURATION_ID ${sup} is not a configuration`);
    if (sup && cIds.has(sup) && text(cIds.get(sup).status) === 'published' && text(c.status) === 'published') problems.push(`${CONFIGURATION_TAB} ${text(c.configuration_id)}: the superseded configuration ${sup} must be withdrawn`);
  }

  const kIds = new Set();
  for (const k of comparisons) {
    const at = `${COMPARISON_TAB} ${text(k.comparison_id) || '(no id)'}`;
    const id = text(k.comparison_id);
    if (!ID.comparison.test(id)) problems.push(`${at}: COMPARISON_ID must look like ccmp-<slug>`);
    if (kIds.has(id)) problems.push(`${at}: duplicate COMPARISON_ID`);
    kIds.add(id);
    if (!STATUSES.includes(text(k.status))) problems.push(`${at}: STATUS must be one of ${STATUSES.join(', ')}`);
    if (!pIds.has(text(k.protocol_id))) problems.push(`${at}: PROTOCOL_ID is not a protocol`);
    const group = text(k.comparability_group);
    const groupRows = [...results.values()].filter((r) => r.comparability_group === group);
    const liveK = text(k.status) === 'published';
    if (liveK && !groupRows.length) problems.push(`${at}: COMPARABILITY_GROUP "${group}" is not in the published atlas`);
    const cfgs = jsonCell(k.configuration_ids);
    if (!cfgs.ok || !Array.isArray(cfgs.value) || cfgs.value.length < 2 || new Set(cfgs.value).size !== cfgs.value.length) problems.push(`${at}: CONFIGURATION_IDS must be a JSON list of at least two distinct configurations`);
    else for (const cid of cfgs.value) {
      const c = cIds.get(cid);
      if (!c) { problems.push(`${at}: ${cid} is not a configuration`); continue; }
      if (text(c.protocol_id) !== text(k.protocol_id)) problems.push(`${at}: ${cid} belongs to another protocol`);
      if (liveK && text(c.status) !== 'published') problems.push(`${at}: a published comparison needs published configurations; ${cid} is ${text(c.status)}`);
      const own = jsonCell(c.result_ids).value ?? [];
      if (liveK && !own.some((rid) => results.get(rid)?.comparability_group === group)) problems.push(`${at}: ${cid} has no result in ${group}`);
    }
    const changed = jsonCell(k.changed_factors);
    const unknown = jsonCell(k.unknown_factors);
    if (!changed.ok || !Array.isArray(changed.value) || !changed.value.length || changed.value.some((f) => !FACTOR_KEYS.includes(f))) problems.push(`${at}: CHANGED_FACTORS must be a non-empty JSON list of factor keys`);
    if (!unknown.ok || !Array.isArray(unknown.value) || unknown.value.some((f) => !FACTOR_KEYS.includes(f))) problems.push(`${at}: UNKNOWN_FACTORS must be a JSON list of factor keys (empty list when none)`);
    // The declared changed and unknown factors must be exactly what the compared configurations record: a reviewed row
    // can never hide a missing condition or invent a change.
    if (cfgs.ok && Array.isArray(cfgs.value) && cfgs.value.every((cid) => cIds.has(cid)) && Array.isArray(changed.value) && Array.isArray(unknown.value)) {
      const fs = cfgs.value.map((cid) => jsonCell(cIds.get(cid).factors).value);
      if (fs.every((f) => f && typeof f === 'object')) {
        const actual = factorSets(fs);
        const same = (x, y) => [...new Set(x)].sort().join(',') === [...new Set(y)].sort().join(',');
        if (!same(changed.value, actual.changed)) problems.push(`${at}: CHANGED_FACTORS ${JSON.stringify(changed.value)} differ from the factors that actually differ between the configurations ${JSON.stringify(actual.changed)}`);
        if (!same(unknown.value, actual.unknown)) problems.push(`${at}: UNKNOWN_FACTORS ${JSON.stringify(unknown.value)} differ from the factors not established in the configurations ${JSON.stringify(actual.unknown)}`);
      }
    }
    if (!Object.hasOwn(ISOLATIONS, text(k.isolation))) problems.push(`${at}: ISOLATION must be one of ${Object.keys(ISOLATIONS).join(', ')}`);
    if (text(k.isolation) === 'single_factor_isolated' && (changed.value?.length !== 1 || unknown.value?.length)) problems.push(`${at}: single_factor_isolated needs exactly one changed factor and no unknown factor`);
    if (!text(k.summary) || text(k.summary).length > 600 || MARKUP.test(text(k.summary))) problems.push(`${at}: SUMMARY is required plain text of up to 600 characters`);
    if (!httpsUrl(text(k.source_url))) problems.push(`${at}: SOURCE_URL must be a public https link`);
    if (!text(k.source_locator)) problems.push(`${at}: SOURCE_LOCATOR is required`);
    if (!validDate(text(k.checked_at))) problems.push(`${at}: CHECKED_AT must be YYYY-MM-DD`);
    if (!text(k.limitations)) problems.push(`${at}: LIMITATIONS is required`);
  }

  // WH-AGENTIC3: operations, verification methods and derived metrics, against the protocols, configurations and
  // published results above.
  const protocolOfResult = (r) => {
    const p = protocols.find((x) => text(x.status) === 'published' && text(x.benchmark_id) === r.benchmark_id && (jsonCell(x.benchmark_versions).value ?? []).includes(r.benchmark_version));
    return p ? text(p.protocol_id) : null;
  };
  const measureKind = (pid, metric) => (jsonCell(pIds.get(pid)?.measures).value ?? []).find?.((m) => m?.metric === metric)?.kind ?? null;
  problems.push(...operationProblems(withOperationTabs(allTabs), { protocols: pIds, configurations: cIds, results, protocolOfResult, measureKind, ownerOf: resultOwner }));
  return problems;
}

// Factors that differ between stated values, and factors not established in at least one configuration.
export function factorSets(factorObjects) {
  const changed = [];
  const unknown = [];
  for (const k of FACTOR_KEYS) {
    const fs = factorObjects.map((f) => f?.[k]);
    if (fs.some((f) => !f || f.basis === 'not_established')) unknown.push(k);
    else if (new Set(fs.map((f) => `${f.basis}|${f.value ?? ''}`)).size > 1) changed.push(k);
  }
  return { changed, unknown };
}

// ---- Public snapshot ---------------------------------------------------------------------------------------------------

const RESULT_FIELDS = ['benchmark_id', 'benchmark_version', 'model', 'model_configuration', 'track', 'task_scope', 'metric', 'value', 'unit', 'direction', 'n_evals', 'comparability_group', 'result_date', 'date_meaning', 'source_url', 'source_locator', 'checked_at', 'evidence_status', 'limitations', 'conditions'];

// The public snapshot: published protocols, configurations and comparisons only, and the atlas results of every
// published protocol (copied from the master-exported atlas, never typed by hand), each with its protocol, measure
// kind and configuration. Draft and withdrawn rows never leave the workbook.
export function buildConfigurations(rawTabs, atlas, { exportedAt, builtAt } = {}) {
  const tabs = withOperationTabs(rawTabs);
  const pub = (rows) => rows.filter((r) => text(r.status) === 'published');
  const protocols = pub(tabs.protocols).map((p) => ({
    id: text(p.protocol_id),
    benchmark_id: text(p.benchmark_id),
    benchmark_name: atlas.benchmarks.find((b) => b.id === text(p.benchmark_id))?.name ?? null,
    name: text(p.name),
    version: text(p.version),
    benchmark_versions: jsonCell(p.benchmark_versions).value,
    lineage: { parent_id: orNull(p.lineage_parent_id), relation: text(p.lineage_relation), relation_label: LINEAGE_RELATIONS[text(p.lineage_relation)], note: text(p.lineage_note) },
    measures: jsonCell(p.measures).value.map((m) => ({ metric: m.metric, kind: m.kind, kind_label: MEASURE_KINDS[m.kind], unit: m.unit, denominator: m.denominator })),
    comparison_factors: jsonCell(p.comparison_factors).value,
    saturation: text(p.saturation_statement) ? { statement: text(p.saturation_statement), source_url: text(p.saturation_source_url), date: text(p.saturation_date), attribution: SATURATION_ATTRIBUTION } : null,
    source_url: text(p.source_url),
    source_locator: text(p.source_locator),
    source_publication_date: orNull(p.source_publication_date),
    checked_at: text(p.checked_at),
    limitations: text(p.limitations),
  })).sort((a, b) => a.id.localeCompare(b.id));
  const byProtocol = new Map(protocols.map((p) => [p.id, p]));
  const configurations = pub(tabs.configurations).filter((c) => byProtocol.has(text(c.protocol_id))).map((c) => ({
    id: text(c.configuration_id),
    protocol_id: text(c.protocol_id),
    benchmark_id: byProtocol.get(text(c.protocol_id)).benchmark_id,
    label: text(c.label),
    factors: normFactors(jsonCell(c.factors).value),
    result_ids: jsonCell(c.result_ids).value,
    dates: {
      run_date: orNull(c.run_date),
      run_date_precision: orNull(c.run_date_precision),
      run_date_note: orNull(c.run_date_note),
      source_publication_date: orNull(c.source_publication_date),
      checked_at: text(c.checked_at),
      product_publication: PRODUCT_PUBLICATION_NOTE,
    },
    source_url: text(c.source_url),
    source_locator: text(c.source_locator),
    limitations: text(c.limitations),
    supersedes: orNull(c.supersedes_configuration_id),
    correction_reason: orNull(c.correction_reason),
    operations: (() => { const o = pub(tabs.operations).find((x) => text(x.configuration_id) === text(c.configuration_id)); return o ? normOperations(o) : null; })(),
  })).sort((a, b) => a.id.localeCompare(b.id));
  const cfgOf = new Map(configurations.flatMap((c) => c.result_ids.map((rid) => [rid, c.id])));
  const protocolOf = (r) => protocols.find((p) => p.benchmark_id === r.benchmark_id && p.benchmark_versions.includes(r.benchmark_version));
  const results = atlas.results.filter((r) => protocolOf(r)).map((r) => {
    const p = protocolOf(r);
    const m = p.measures.find((x) => x.metric === r.metric);
    return { id: r.id, protocol_id: p.id, configuration_id: cfgOf.get(r.id) ?? null, measure_kind: m?.kind ?? null, ...Object.fromEntries(RESULT_FIELDS.map((f) => [f, r[f] ?? null])) };
  }).sort((a, b) => a.id.localeCompare(b.id));
  const cfgIds = new Set(configurations.map((c) => c.id));
  const comparisons = pub(tabs.comparisons).filter((k) => byProtocol.has(text(k.protocol_id)) && jsonCell(k.configuration_ids).value.every((id) => cfgIds.has(id))).map((k) => ({
    id: text(k.comparison_id),
    protocol_id: text(k.protocol_id),
    comparability_group: text(k.comparability_group),
    configuration_ids: jsonCell(k.configuration_ids).value,
    changed_factors: jsonCell(k.changed_factors).value,
    unknown_factors: jsonCell(k.unknown_factors).value,
    isolation: text(k.isolation),
    isolation_label: ISOLATIONS[text(k.isolation)],
    summary: text(k.summary),
    source_url: text(k.source_url),
    source_locator: text(k.source_locator),
    checked_at: text(k.checked_at),
    limitations: text(k.limitations),
  })).sort((a, b) => a.id.localeCompare(b.id));
  const resultsById = new Map(results.map((r) => [r.id, r]));
  const verification_methods = pub(tabs.verification_methods).filter((m) => byProtocol.has(text(m.protocol_id))).map(normVerification).sort((a, b) => a.id.localeCompare(b.id));
  const vmIds = new Set(verification_methods.map((m) => m.id));
  const derived_metrics = pub(tabs.derived_metrics).filter((d) => byProtocol.has(text(d.protocol_id)) && (!text(d.verification_id) || vmIds.has(text(d.verification_id)))).map((d) => normDerived(d, resultsById)).sort((a, b) => a.id.localeCompare(b.id));
  const lists = { protocols, configurations, comparisons, results, verification_methods, derived_metrics };
  return {
    contract: CONFIG_CONTRACT,
    title: CONFIG_TITLE,
    note: CONFIG_NOTE,
    snapshot: { exported_at: exportedAt ?? null, built_at: builtAt ?? null, atlas_exported_at: atlas.snapshot?.exported_at ?? null },
    vocabulary: VOCABULARY,
    counts: derivedCounts(lists),
    protocols,
    configurations,
    comparisons,
    results,
    verification_methods,
    derived_metrics,
  };
}

const VOCABULARY_V1 = Object.freeze({ factors: FACTORS, bases: BASES, measure_kinds: MEASURE_KINDS_V1, lineage_relations: LINEAGE_RELATIONS, isolations: ISOLATIONS });
export const VOCABULARY = Object.freeze({ factors: FACTORS, bases: BASES, measure_kinds: MEASURE_KINDS, lineage_relations: LINEAGE_RELATIONS, isolations: ISOLATIONS, operations: OPERATIONS_VOCABULARY });
const derivedCountsV1 = ({ protocols, configurations, comparisons, results }) => ({ protocols: protocols.length, configurations: configurations.length, comparisons: comparisons.length, results: results.length, results_with_configuration: results.filter((r) => r.configuration_id).length });
const derivedCounts = (s) => ({ ...derivedCountsV1(s), configurations_with_operations: s.configurations.filter((c) => c.operations).length, verification_methods: s.verification_methods.length, derived_metrics: s.derived_metrics.length });

// Exact public shape of the committed snapshot (used by CI and by the Worker before serving). Every container is closed
// and every field typed: a private key, an object in place of text or a list item, an unknown enum value, a malformed date
// or a non-https link makes the reader fail closed.
const factorKeyList = { list: { enum: FACTOR_KEYS }, max: FACTOR_KEYS.length };
const factorSpec = (key) => ({ obj: { label: { equals: FACTOR_LABELS[key] }, basis: { enum: Object.keys(BASES) }, value: 'str?', missing_reason: 'str', locator: 'str' }, optional: ['missing_reason', 'locator'] });
const SPEC_V1 = {
  obj: {
    contract: { equals: CONFIG_CONTRACT_V1 },
    title: { equals: CONFIG_TITLE },
    note: { equals: CONFIG_NOTE },
    snapshot: { obj: { exported_at: 'iso?', built_at: 'iso?', atlas_exported_at: 'iso?' } },
    vocabulary: { equals: VOCABULARY_V1 },
    counts: { obj: { protocols: 'int', configurations: 'int', comparisons: 'int', results: 'int', results_with_configuration: 'int' } },
    protocols: { list: { obj: {
      id: 'protocol', benchmark_id: 'benchmark', benchmark_name: 'str?', name: 'str', version: 'str',
      benchmark_versions: { list: 'str' },
      lineage: { obj: { parent_id: 'protocol?', relation: { enum: Object.keys(LINEAGE_RELATIONS) }, relation_label: 'str', note: 'str' } },
      measures: { list: { obj: { metric: 'str', kind: { enum: Object.keys(MEASURE_KINDS) }, kind_label: 'str', unit: 'str', denominator: 'str' } } },
      comparison_factors: factorKeyList,
      saturation: { nullable: { obj: { statement: 'str', source_url: 'https', date: 'day', attribution: { equals: SATURATION_ATTRIBUTION } } } },
      source_url: 'https', source_locator: 'str', source_publication_date: 'day?', checked_at: 'day', limitations: 'str',
    } } },
    configurations: { list: { obj: {
      id: 'configuration', protocol_id: 'protocol', benchmark_id: 'benchmark', label: 'str',
      factors: { obj: Object.fromEntries(FACTOR_KEYS.map((k) => [k, factorSpec(k)])) },
      result_ids: { list: 'result' },
      dates: { obj: { run_date: 'str?', run_date_precision: { enum: ['day', 'month', 'year'], nullOk: true }, run_date_note: 'str?', source_publication_date: 'day?', checked_at: 'day', product_publication: { equals: PRODUCT_PUBLICATION_NOTE } } },
      source_url: 'https', source_locator: 'str', limitations: 'str', supersedes: 'configuration?', correction_reason: 'str?',
    } } },
    comparisons: { list: { obj: {
      id: 'comparison', protocol_id: 'protocol', comparability_group: 'str', configuration_ids: { list: 'configuration' },
      changed_factors: factorKeyList, unknown_factors: factorKeyList, isolation: { enum: Object.keys(ISOLATIONS) }, isolation_label: 'str',
      summary: 'str', source_url: 'https', source_locator: 'str', checked_at: 'day', limitations: 'str',
    } } },
    results: { list: { obj: {
      id: 'result', protocol_id: 'protocol', configuration_id: 'configuration?', measure_kind: { enum: Object.keys(MEASURE_KINDS) },
      benchmark_id: 'benchmark', benchmark_version: 'str', model: 'str', model_configuration: 'text?', track: 'text?', task_scope: 'text?',
      metric: 'str', value: 'num?', unit: 'text?', direction: { enum: ['higher', 'lower'] }, n_evals: 'int?', comparability_group: 'str',
      result_date: 'day?', date_meaning: 'text?', source_url: 'https', source_locator: 'text?', checked_at: 'day?', evidence_status: 'text?',
      limitations: 'text?', conditions: 'text?',
    } } },
  },
};
const v1Results = SPEC_V1.obj.results.list.obj;
const v1Configurations = SPEC_V1.obj.configurations.list.obj;
export const CONFIGURATION_SNAPSHOT_SPEC = {
  obj: {
    ...SPEC_V1.obj,
    contract: { equals: CONFIG_CONTRACT },
    vocabulary: { equals: VOCABULARY },
    counts: { obj: { ...SPEC_V1.obj.counts.obj, configurations_with_operations: 'int', verification_methods: 'int', derived_metrics: 'int' } },
    configurations: { list: { obj: { ...v1Configurations, operations: OPERATIONS_SPEC } } },
    results: { list: { obj: { ...v1Results, measure_kind: { enum: Object.keys(MEASURE_KINDS) } } } },
    verification_methods: { list: VERIFICATION_SPEC },
    derived_metrics: { list: DERIVED_SPEC },
  },
};
export const CONFIGURATION_SNAPSHOT_SPEC_V1 = SPEC_V1;

// A version 1 snapshot read as version 2 with no operations, verification methods or derived metrics.
export function upgradeSnapshot(s) {
  if (s?.contract !== CONFIG_CONTRACT_V1) return s;
  return { ...s, contract: CONFIG_CONTRACT, vocabulary: VOCABULARY, configurations: s.configurations.map((c) => ({ ...c, operations: null })), verification_methods: [], derived_metrics: [], counts: { ...s.counts, configurations_with_operations: 0, verification_methods: 0, derived_metrics: 0 } };
}

export function configurationSnapshotProblems(s) {
  if (!s || typeof s !== 'object' || ![CONFIG_CONTRACT, CONFIG_CONTRACT_V1].includes(s.contract)) return [`contract is not ${CONFIG_CONTRACT} or ${CONFIG_CONTRACT_V1}`];
  const v1 = s.contract === CONFIG_CONTRACT_V1;
  const problems = shapeProblems(s, v1 ? SPEC_V1 : CONFIGURATION_SNAPSHOT_SPEC);
  if (problems.length) return problems;
  const p = new Set(s.protocols.map((x) => x.id));
  const c = new Map(s.configurations.map((x) => [x.id, x]));
  const r = new Map(s.results.map((x) => [x.id, x]));
  const dup = (xs, what) => { if (new Set(xs.map((x) => x.id)).size !== xs.length) problems.push(`duplicate ${what} id`); };
  dup(s.protocols, 'protocol'); dup(s.configurations, 'configuration'); dup(s.comparisons, 'comparison'); dup(s.results, 'result');
  for (const x of s.protocols) {
    if (x.lineage.relation_label !== LINEAGE_RELATIONS[x.lineage.relation]) problems.push(`protocol ${x.id}: relation label differs from the vocabulary`);
    if (x.lineage.parent_id && !p.has(x.lineage.parent_id)) problems.push(`protocol ${x.id}: unknown lineage parent`);
    for (const m of x.measures) if (m.kind_label !== MEASURE_KINDS[m.kind]) problems.push(`protocol ${x.id}: measure label differs from the vocabulary`);
  }
  for (const x of s.configurations) {
    if (!p.has(x.protocol_id)) problems.push(`configuration ${x.id}: unknown protocol`);
    for (const rid of x.result_ids) if (r.get(rid)?.configuration_id !== x.id) problems.push(`configuration ${x.id}: result ${rid} does not point back`);
    for (const k of FACTOR_KEYS) {
      const f = x.factors[k];
      if (f.basis === 'source_stated' && (f.value === null || !f.locator)) problems.push(`configuration ${x.id}: stated factor ${k} needs a value and a locator`);
      if (f.basis !== 'source_stated' && (f.value !== null || !f.missing_reason)) problems.push(`configuration ${x.id}: factor ${k} without a stated value needs a null value and a missing reason`);
    }
    if (x.dates.run_date && !x.dates.run_date_precision) problems.push(`configuration ${x.id}: run date without precision`);
    if (!x.dates.run_date && !x.dates.run_date_note) problems.push(`configuration ${x.id}: no run date and no note`);
    if (x.supersedes && !x.correction_reason) problems.push(`configuration ${x.id}: supersedes without a correction reason`);
  }
  for (const x of s.results) {
    if (!p.has(x.protocol_id)) problems.push(`result ${x.id}: unknown protocol`);
    if (x.configuration_id && !c.has(x.configuration_id)) problems.push(`result ${x.id}: unknown configuration`);
  }
  for (const x of s.comparisons) {
    if (!p.has(x.protocol_id)) problems.push(`comparison ${x.id}: unknown protocol`);
    if (x.isolation_label !== ISOLATIONS[x.isolation]) problems.push(`comparison ${x.id}: isolation label differs from the vocabulary`);
    for (const id of x.configuration_ids) if (!c.has(id)) problems.push(`comparison ${x.id}: unknown configuration ${id}`);
  }
  if (PRIVATE_LINK.test(JSON.stringify(s))) problems.push('holds a private Google link');
  if (JSON.stringify(s.counts) !== JSON.stringify(v1 ? derivedCountsV1(s) : derivedCounts(s))) problems.push('counts are not the counts derived from the lists');
  if (!v1) problems.push(...operationSnapshotProblems(s));
  return problems;
}

// ---- Comparison ----------------------------------------------------------------------------------------------------------

export class CompareInputError extends Error {
  constructor(code, detail) { super(code); this.code = code; this.detail = detail; }
}

const NOT_TRANSFERABLE = 'Applies only to this protocol, setup and task; it does not transfer to another robot, establish industrial readiness, validate a customer task or rank models.';
// A value on the source's scale: "x of n unit" only for a count of full successes; a percentage keeps its sign attached.
export const fmtValue = (r) => {
  if (r.value === null) return 'not reported';
  if (r.measure_kind === 'count') return `${r.value}${r.unit ? ` ${r.unit}` : ''}`;
  if (r.measure_kind === 'full_success' && r.unit !== '%' && Number.isInteger(r.n_evals)) return `${r.value} of ${r.n_evals}${r.unit ? ` ${r.unit}` : ''}`;
  return r.unit === '%' ? `${r.value}%` : `${r.value}${r.unit ? ` ${r.unit}` : ''}`;
};

// Can result a be compared with result b, and how. Returns a deterministic, explained verdict; never a winner, never a
// cause unless the source isolates one factor.
export function compareResults(snapshot, aId, bId) {
  const results = new Map(snapshot.results.map((r) => [r.id, r]));
  const a = results.get(aId);
  const b = results.get(bId);
  if (!a || !b) throw new CompareInputError('not_found', `Choose two result ids of the evaluated-configurations snapshot${!a ? `; ${aId} is not one` : ''}${!b ? `; ${bId} is not one` : ''}.`);
  if (aId === bId) throw new CompareInputError('same_result', 'Choose two different results.');
  const protocols = new Map(snapshot.protocols.map((p) => [p.id, p]));
  const cfgs = new Map(snapshot.configurations.map((c) => [c.id, c]));
  const pa = protocols.get(a.protocol_id);
  const pb = protocols.get(b.protocol_id);
  const view = (r, p) => ({ result_id: r.id, protocol_id: p.id, protocol: `${p.name} (${p.version})`, configuration_id: r.configuration_id, model: r.model, model_configuration: r.model_configuration, task: r.track, metric: r.metric, measure_kind: r.measure_kind, value: r.value, unit: r.unit, n_evals: r.n_evals, reported: fmtValue(r), direction: r.direction, comparability_group: r.comparability_group, source_url: r.source_url, source_locator: r.source_locator });
  const verification = verificationMatch(snapshot, a, b);
  const base = { a: view(a, pa), b: view(b, pb), verification, causal_attribution: null, transfer: NOT_TRANSFERABLE, ranking: 'No ranking or winner is produced.' };
  const reasons = [];
  if (pa.id !== pb.id) {
    const lineage = (x, y) => (x.lineage.parent_id === y.id ? `${x.name} is an ${x.lineage.relation} of ${y.name}` : null);
    reasons.push(`Different protocols: ${pa.name} and ${pb.name}.`);
    const l = lineage(pa, pb) ?? lineage(pb, pa);
    if (l) reasons.push(`${l}; their results are not interchangeable.`);
  }
  if (a.measure_kind !== b.measure_kind) reasons.push(`Different measures: ${MEASURE_KINDS[a.measure_kind] ?? a.measure_kind} and ${MEASURE_KINDS[b.measure_kind] ?? b.measure_kind}. ${a.measure_kind === 'progress' || b.measure_kind === 'progress' ? 'Progress is not completion. ' : ''}${a.measure_kind === 'preference_rating' || b.measure_kind === 'preference_rating' ? 'A preference rating is not a success. ' : ''}`.trim());
  if (a.comparability_group !== b.comparability_group) reasons.push('Different comparability groups: version, track, task, metric or unit differ.');
  // WH-AGENTIC3: a different assessor, attempt policy, retry budget or denominator prevents a direct comparison.
  if (verification.status === 'differs') reasons.push(`Different verification: ${verification.differences.map((d) => `${d.label} (${d.a} / ${d.b})`).join('; ')}.`);
  if (reasons.length) return { status: 'not_comparable', status_label: 'Not comparable', reasons, ...base };
  const verified = verification.status === 'same_method' || verification.status === 'same_declared';
  const verificationReason = verified ? null : 'How the outcomes were verified (assessor, attempt policy, retry budget or denominator) is not established for one or both results, so it is not known to match.';

  const ca = a.configuration_id ? cfgs.get(a.configuration_id) : null;
  const cb = b.configuration_id ? cfgs.get(b.configuration_id) : null;
  if (!ca || !cb) {
    return { status: 'comparable_measure_configuration_unknown', status_label: 'Same measure; configurations not documented', reasons: ['Both results are in one comparability group, but at least one configuration is not documented here, so the conditions behind any difference are unknown.', ...(verificationReason ? [verificationReason] : [])], differences: [], unknown_factors: FACTOR_KEYS, ...base };
  }
  const differences = [];
  const unknown = [];
  for (const k of FACTOR_KEYS) {
    const fa = ca.factors[k];
    const fb = cb.factors[k];
    if (fa.basis === 'not_established' || fb.basis === 'not_established') unknown.push(k);
    else if (fa.basis !== fb.basis || fa.value !== fb.value) differences.push({ factor: k, label: FACTOR_LABELS[k], a: fa.value, b: fb.value });
  }
  const required = pa.comparison_factors;
  const blocking = required.filter((k) => differences.some((d) => d.factor === k) || unknown.includes(k));
  const documented = snapshot.comparisons.find((k) => k.comparability_group === a.comparability_group && k.configuration_ids.includes(ca.id) && k.configuration_ids.includes(cb.id));
  const differenceText = `${a.model} (${ca.label}): ${fmtValue(a)}; ${b.model} (${cb.label}): ${fmtValue(b)}. ${a.direction === 'lower' ? 'Lower' : 'Higher'} is better on this measure.`;
  if (documented) {
    const isolated = verified && documented.isolation === 'single_factor_isolated' && !unknown.length && differences.length === 1 && differences[0].factor === documented.changed_factors[0];
    return {
      status: isolated ? 'controlled_comparison' : 'source_contrast', status_label: isolated ? 'Controlled comparison documented by the source' : 'Source contrast, not a controlled comparison',
      reasons: [documented.summary, differences.length ? `Different: ${differences.map((d) => d.label).join(', ')}.` : 'No stated factor differs.', unknown.length ? `Not established for one or both configurations, so not known to be equal: ${unknown.map((k) => FACTOR_LABELS[k]).join(', ')}.` : 'Every factor is stated for both configurations.', ...(verificationReason ? [verificationReason] : [])],
      comparison_id: documented.id, isolation: documented.isolation, isolation_label: documented.isolation_label,
      differences, unknown_factors: unknown, observed_difference: differenceText,
      ...base,
      causal_attribution: isolated ? `The source isolates ${FACTOR_LABELS[documented.changed_factors[0]]}; the difference is attributed by the source within this setup only.` : null,
      attribution_note: isolated ? null : 'Several factors changed together, so the difference is not attributed to any one of them.',
      source_url: documented.source_url, source_locator: documented.source_locator, limitations: documented.limitations,
    };
  }
  if (blocking.length) {
    return { status: 'not_comparable', status_label: 'Not comparable', reasons: [`The protocol requires ${blocking.map((k) => FACTOR_LABELS[k]).join(', ')} to match, and ${blocking.length === 1 ? 'it differs or is not established' : 'they differ or are not established'}; no source documents this comparison.`], differences, unknown_factors: unknown, ...base };
  }
  if (!verified) {
    return {
      status: 'comparable_measure_verification_unknown', status_label: 'Same measure; verification not known to match',
      reasons: ['Same protocol, comparability group and measure, and the factors the protocol requires to match are the same.', verificationReason, ...(differences.length ? [`The configurations differ in ${differences.map((d) => d.label).join(', ')}; the difference is not attributed to any of them.`] : [])],
      differences, unknown_factors: unknown, observed_difference: differenceText,
      attribution_note: 'Observed difference only: no factor is isolated by the source.',
      ...base,
    };
  }
  return {
    status: 'comparable_within_scope', status_label: 'Comparable within this protocol and group',
    reasons: ['Same protocol, comparability group and measure; the factors the protocol requires to match are the same.', differences.length ? `The configurations differ in ${differences.map((d) => d.label).join(', ')}; the difference is not attributed to any of them.` : 'No documented factor differs.', ...(unknown.length ? [`Not established for one or both configurations, so not known to be equal: ${unknown.map((k) => FACTOR_LABELS[k]).join(', ')}.`] : [])],
    differences, unknown_factors: unknown, observed_difference: differenceText,
    attribution_note: 'Observed difference only: no factor is isolated by the source.',
    ...base,
  };
}
