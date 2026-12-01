// Deterministic operations over an explicitly public projection. No model or arbitrary SQL.
import contract from './contract.json' with { type: 'json' };
import { sha256Hex } from '../crypto.js';
export { contract };
export class ContractError extends Error {}
const fail = (code) => { throw new ContractError(code); };
const object = (v) => v && typeof v === 'object' && !Array.isArray(v);
const nonempty = (v) => typeof v === 'string' && v.trim() && v.length <= 256;
const unique = (v) => [...new Set(v)].sort();
const compare = (a, b) => a == null ? (b == null ? 0 : -1) : b == null ? 1 : a < b ? -1 : a > b ? 1 : 0;
export function isoDate(v) {
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v) || v.startsWith('0000-') || !Number.isFinite(Date.parse(v)) || new Date(v).toISOString().slice(0, 10) !== v) fail('invalid_iso_date');
  return v;
}
function precision(v) {
  if (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v)) { isoDate(v); return 'day'; }
  if (typeof v === 'string' && /^\d{4}(?:-\d{2})?$/.test(v)) { isoDate(v + (v.length === 4 ? '-01-01' : '-01')); return 'partial'; }
  if (v == null || ['', 'unknown', 'not disclosed', 'not recorded'].includes(String(v).toLowerCase())) return 'unknown';
  fail('invalid_source_date');
}
function project(rows, fields) {
  return rows.map((r) => Object.fromEntries(fields.map((f) => {
    const aliases = contract.field_aliases[f] ?? [f];
    const actual = aliases.filter((a) => Object.hasOwn(r, a));
    if (actual.length !== 1) fail('missing_or_ambiguous_field:' + f);
    return [f, r[actual[0]]];
  })));
}
export async function makeEngine(snapshot) {
  if (Object.values(contract.capabilities).some(Boolean)) fail('unsupported_capability_without_adapter');
  const evidence = project(snapshot.evidence, contract.evidence_fields).sort((a,b) => compare(a.record_id,b.record_id));
  const catalogue = project(snapshot.catalogue, contract.catalogue_fields).sort((a,b) => compare(a.catalogue_id,b.catalogue_id));
  for (const [rows,key] of [[evidence,'record_id'],[catalogue,'catalogue_id']]) {
    if (rows.some((r) => r[key] == null || !String(r[key]).trim()) || new Set(rows.map((r) => String(r[key]))).size !== rows.length) fail('invalid_record_identity:' + key);
  }
  for (const r of evidence) { if (!nonempty(r.deployment_id)) fail('missing_case_identity'); precision(r.publication_date); }
  const trace = { contract_version: contract.version, contract_sha256: await sha256Hex(JSON.stringify(contract)), snapshot_sha256: await sha256Hex(JSON.stringify({ evidence, catalogue })), scope: contract.scope, snapshots: snapshot.snapshots ?? null };
  function filtered(filters = {}) {
    if (!object(filters)) fail('filters_must_be_object');
    for (const [field,v] of Object.entries(filters)) {
      if (!contract.filter_fields.includes(field)) fail('unsupported_filter:' + field);
      const values = Array.isArray(v) ? v : [v];
      if (!values.length || values.length > 100 || !values.every(nonempty)) fail('invalid_filter_value');
    }
    return evidence.filter((r) => Object.entries(filters).every(([f,v]) => (Array.isArray(v) ? v : [v]).includes(r[f])));
  }
  function resolveEntity(phrase, role = null) {
    if (!nonempty(phrase)) fail('empty_entity');
    const p = phrase.trim().toLowerCase();
    const matches = (role ? [role] : ['organization_name','manufacturer']).map((field) => [field, unique(evidence.map((r) => r[field]).filter((v) => typeof v === 'string' && (v.toLowerCase() === p || v.toLowerCase().startsWith(p+' ') || v.toLowerCase().startsWith(p+'('))))]).filter(([,values]) => values.length);
    if (matches.length !== 1) fail('unknown_or_ambiguous_entity');
    return matches[0];
  }
  function resolveRobot(name) {
    if (!nonempty(name)) fail('robot_required');
    const tokens = name.toLowerCase().match(/[a-z0-9]+/g) ?? [];
    const matches = catalogue.filter((r) => typeof r.robot_label === 'string' && tokens.length && tokens.every((t) => (r.robot_label.toLowerCase().match(/[a-z0-9]+/g) ?? []).includes(t)));
    if (matches.length !== 1) fail('unknown_or_ambiguous_robot');
    return matches[0];
  }
  function execute(request) {
    const allowed = {
      aggregate: ['metrics','dimensions','filters'], latest_evidence: ['deployment_id','fields','published_on_or_before'],
      assess_version_transfer: ['evidence_robot_model','catalogue_id','filters'],
      assess_delivery_autonomy: ['robot','country','delivery_before','without_remote_intervention'],
      assess_task: ['robot','load_kg','bilateral','repeated','protocol'], known_at: ['organization','known_on'],
    };
    if (!object(request) || !Object.hasOwn(allowed,request.operation)) fail('unsupported_operation');
    const op = request.operation;
    if (Object.keys(request).some((k) => k !== 'operation' && !allowed[op].includes(k))) fail('unsupported_request_fields');
    const result = { status:'answerable', operation:op, rows:null, reason_codes:[], explanation:'', requirements:[], provenance:{record_ids:[],case_ids:[],sources:[],catalogue_ids:[]}, trace:{...trace,request:structuredClone(request)} };
    const attach = (rows = [], robots = []) => { result.provenance = { record_ids:unique(rows.map((r) => r.record_id)), case_ids:unique(rows.map((r) => r.deployment_id)), sources:rows.map((r) => ({record_id:r.record_id,url:r.source_url,publication_date:r.publication_date,verification_status:r.verification_status})), catalogue_ids:unique(robots.map((r) => r.catalogue_id)) }; };
    const gap = (code,explanation,requirements=[]) => Object.assign(result,{status:'insufficient_evidence',reason_codes:[code],explanation,requirements});
    if (op === 'aggregate') {
      const metrics = request.metrics, dims = request.dimensions ?? [];
      if (!Array.isArray(metrics) || !metrics.length || metrics.some((m) => !Object.hasOwn(contract.metrics,m)) || new Set(metrics).size !== metrics.length) fail('invalid_metrics');
      if (!Array.isArray(dims) || dims.some((d) => !contract.dimensions.includes(d)) || new Set(dims).size !== dims.length) fail('invalid_dimensions');
      const rows = filtered(request.filters), groups = new Map();
      if (!dims.length) groups.set('[]', []);
      for (const row of rows) { const key = JSON.stringify(dims.map((d) => row[d])); if (!groups.has(key)) groups.set(key,[]); groups.get(key).push(row); }
      result.rows = [...groups].map(([key,records]) => ({...Object.fromEntries(dims.map((d,i) => [d,JSON.parse(key)[i]])),...Object.fromEntries(metrics.map((m) => [m,new Set(records.map((r) => r[contract.metrics[m].field])).size]))})).sort((a,b) => { for (const d of dims) { const c = compare(a[d],b[d]); if (c) return c; } return 0; });
      result.trace.groups_are_not_additive = Boolean(dims.length);
      result.explanation = 'Each deployment case is counted once after filtering its evidence. Source records are counted separately. A case may appear in multiple groups or statuses, so group totals are not necessarily additive. Recorded status is a source claim, not a current-state assessment.';
      attach(rows); return result;
    }
    if (op === 'latest_evidence') {
      if (!nonempty(request.deployment_id)) fail('case_id_required');
      const fields = request.fields ?? contract.latest_fields;
      if (!Array.isArray(fields) || !fields.length || fields.some((f) => !contract.latest_fields.includes(f)) || new Set(fields).size !== fields.length) fail('invalid_latest_fields');
      const cutoff = request.published_on_or_before == null ? null : isoDate(request.published_on_or_before);
      const all = filtered({deployment_id:request.deployment_id});
      if (all.some((r) => precision(r.publication_date) !== 'day')) { attach(all); return gap('insufficient_publication_date_precision','A matching source has a partial or unknown publication date. A unique latest record at day precision cannot be established.'); }
      const rows = all.filter((r) => !cutoff || r.publication_date <= cutoff).sort((a,b) => compare(b.publication_date,a.publication_date) || compare(a.record_id,b.record_id)).slice(0,1);
      attach(rows); result.trace.time_basis = 'source_publication';
      if (!rows.length) return gap('no_matching_evidence','No source matches this case and publication cutoff in this snapshot. This does not establish incapacity.');
      result.rows = rows.map((r) => Object.fromEntries(fields.map((f) => [f,r[f]])));
      result.explanation = 'Latest source publication, with the source-record identifier ascending for ties. Publication time is not catalogue knowledge time.'; return result;
    }
    if (op === 'known_at') {
      const date = isoDate(request.known_on), [field,values] = resolveEntity(request.organization,'organization_name');
      const rows = filtered({[field]:values}); attach(rows);
      return gap('missing_knowledge_time_ledger',`This public deployment projection contains ${rows.length} source records for the organization, but no deployment ingestion/knowledge-time ledger. It cannot establish what was known on ${date}; publication dates do not supply that history.`);
    }
    if (op === 'assess_version_transfer') {
      if (!nonempty(request.evidence_robot_model) || !(nonempty(request.catalogue_id) || Number.isSafeInteger(request.catalogue_id))) fail('source_model_and_catalogue_id_required');
      if (!object(request.filters ?? {})) fail('filters_must_be_object');
      if (request.filters?.robot_model && request.filters.robot_model !== request.evidence_robot_model) fail('conflicting_model_filter');
      const rows = filtered({...request.filters,robot_model:request.evidence_robot_model}), robots = catalogue.filter((r) => String(r.catalogue_id) === String(request.catalogue_id));
      attach(rows,robots);
      if (!rows.length || !robots.length) return gap('missing_source_or_target_in_snapshot','The requested source evidence or catalogue target is absent from this public snapshot. This does not establish global absence.');
      return gap('unapproved_exact_version_transfer',`Source evidence (${rows.length} records) and catalogue target ${robots[0].robot_label} both exist. This public projection has no approved exact-version transfer. Shared names or manufacturers do not establish another model/version’s performance.`);
    }
    const robot = resolveRobot(request.robot); attach([], [robot]);
    if (op === 'assess_delivery_autonomy') {
      const deadline = isoDate(request.delivery_before);
      if (!nonempty(request.country) || request.without_remote_intervention !== true) fail('explicit_delivery_and_autonomy_requirements_required');
      result.observed_catalogue_text = Object.fromEntries(['robot_label','availability_text','autonomy_text','sources_checked'].map((f) => [f,robot[f]]));
      return gap('delivery_and_autonomy_not_established',`Catalogue entry ${robot.robot_label} exists. Its availability and autonomy notes do not establish a dated delivery offer in ${request.country} or task operation without remote intervention. Missing proof does not establish incapacity.`,[
        {requirement:'dated_territory_delivery',country:request.country,deadline,status:'insufficient_evidence',reason_code:'missing_dated_offer_adapter'},
        {requirement:'without_remote_intervention',status:'insufficient_evidence',reason_code:'missing_task_specific_autonomy_evidence'},
      ]);
    }
    if (typeof request.load_kg !== 'number' || !Number.isFinite(request.load_kg) || request.load_kg <= 0 || request.bilateral !== true || request.repeated !== true || !nonempty(request.protocol)) fail('explicit_valid_task_requirements_required');
    result.observed_catalogue_text = Object.fromEntries(['robot_label','model_checked','payload_carry_text','sources_checked'].map((f) => [f,robot[f]]));
    return gap('missing_compatible_task_protocol_evidence',`Catalogue entry ${robot.robot_label} exists. Free-text payload specifications do not establish repeated bilateral handling under the requested protocol. No capability conclusion is inferred from a maximum or a different condition.`,[
      {requirement:'repeated_bilateral_load',load_kg:request.load_kg,protocol:request.protocol,status:'insufficient_evidence',reason_code:'missing_structured_protocol_claims'},
    ]);
  }
  return { execute, resolveEntity, evidence, catalogue, trace };
}
