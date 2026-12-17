// Evaluated configurations and benchmark evidence events served by the Worker (WH-EVAL3-20261207). Only the two fixed
// published site files are fetched, bounded in size and time, and validated before use; any failure is a bounded 503,
// never a partial or stale answer. Shared by HTTP (app.js), MCP (mcp.js), Watchlists and the Planner evidence resolver.

import { HttpError } from '../http.js';
import { CompareInputError, compareResults, configurationSnapshotProblems, FACTOR_KEYS, upgradeSnapshot } from './configurations.js';
import { methodForResult } from './operations.js';
import { eventsProblems, servedMilestones } from './events.js';

export const CONFIGURATIONS_PATH = '/data/benchmarks/configurations.json';
export const EVENTS_PATH = '/data/benchmarks/evidence-events.json';
export const CONFIGURATIONS_API_PATH = '/v1/atlases/evaluated-configurations';
export const EVENTS_API_PATH = '/v1/atlases/benchmark-evidence-events';
export const COMPARE_API_PATH = '/v1/evaluations/compare';
const MAX_BYTES = 4 * 1024 * 1024;
const TIMEOUT_MS = 15_000;

async function readBounded(fetchPublic, path, validate) {
  if (!fetchPublic) throw new HttpError(503, 'atlas_unavailable');
  const controller = new AbortController();
  let reader;
  let timer;
  const deadline = new Promise((_, reject) => { timer = setTimeout(() => { controller.abort(); reject(new Error('deadline')); }, TIMEOUT_MS); });
  const read = async () => {
    const response = await fetchPublic(path, { signal: controller.signal, headers: { accept: 'application/json', 'cache-control': 'no-cache' }, redirect: 'manual' });
    if (!response.ok || response.status !== 200 || !response.headers.get('content-type')?.toLowerCase().includes('application/json')) throw new Error('invalid upstream response');
    const length = response.headers.get('content-length');
    if (length && (!/^\d+$/.test(length) || Number(length) > MAX_BYTES)) throw new Error('oversized');
    if (!response.body) throw new Error('missing body');
    reader = response.body.getReader();
    const chunks = [];
    let bytes = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > MAX_BYTES) throw new Error('oversized');
      chunks.push(value);
    }
    const body = new Uint8Array(bytes);
    let off = 0;
    for (const c of chunks) { body.set(c, off); off += c.byteLength; }
    const data = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(body));
    if (validate(data).length) throw new Error('invalid snapshot');
    return data;
  };
  try {
    return await Promise.race([read(), deadline]);
  } catch {
    controller.abort();
    reader?.cancel().catch(() => {});
    throw new HttpError(503, 'atlas_unavailable');
  } finally {
    clearTimeout(timer);
    try { reader?.releaseLock(); } catch { /* pending read */ }
  }
}

// Read as contract version 2 whatever version the site serves (a version 1 snapshot has no operations or verification).
export const readEvaluations = async (fetchPublic) => upgradeSnapshot(await readBounded(fetchPublic, CONFIGURATIONS_PATH, configurationSnapshotProblems));
export const readEvidenceEvents = (fetchPublic) => readBounded(fetchPublic, EVENTS_PATH, (f) => eventsProblems(f));

export class EvaluationInputError extends Error {
  constructor(code, detail) { super(code); this.code = code; this.detail = detail; }
}
const ID = { benchmark: /^bm-[a-z0-9-]{1,80}$/, protocol: /^bp-[a-z0-9-]{1,80}$/, configuration: /^cfg-[a-z0-9-]{1,80}$/, result: /^res-[a-z0-9-]{1,120}$/ };

// At most one filter: benchmark, protocol, configuration or result. Returns the matching part of the snapshot with the
// protocols, configurations, comparisons and results it needs, never another snapshot's data.
export function queryEvaluations(snapshot, params = {}) {
  const keys = Object.keys(params).filter((k) => params[k] !== undefined && params[k] !== '');
  const bad = keys.filter((k) => !(k in ID));
  if (bad.length) throw new EvaluationInputError('unsupported_parameter', `use one of ${Object.keys(ID).join(', ')}`);
  if (keys.length > 1) throw new EvaluationInputError('one_filter_only', 'pass at most one of benchmark, protocol, configuration, result');
  const head = { contract: snapshot.contract, note: snapshot.note, snapshot: snapshot.snapshot, vocabulary: snapshot.vocabulary };
  if (!keys.length) return { ...head, counts: snapshot.counts, protocols: snapshot.protocols, configurations: snapshot.configurations, comparisons: snapshot.comparisons, results: snapshot.results, verification_methods: snapshot.verification_methods, derived_metrics: snapshot.derived_metrics };
  const [k] = keys;
  const v = String(params[k]);
  if (!ID[k].test(v)) throw new EvaluationInputError('invalid_id', `${k} is not a valid id`);
  let results;
  if (k === 'benchmark') results = snapshot.results.filter((r) => r.benchmark_id === v);
  else if (k === 'protocol') results = snapshot.results.filter((r) => r.protocol_id === v);
  else if (k === 'configuration') results = snapshot.results.filter((r) => r.configuration_id === v);
  else results = snapshot.results.filter((r) => r.id === v);
  const exists = k === 'benchmark' ? snapshot.protocols.some((p) => p.benchmark_id === v) : k === 'protocol' ? snapshot.protocols.some((p) => p.id === v) : k === 'configuration' ? snapshot.configurations.some((c) => c.id === v) : results.length > 0;
  if (!exists) throw new EvaluationInputError('not_found', `no published ${k} ${v} in the evaluated-configurations snapshot`);
  const cfgIds = new Set([...results.map((r) => r.configuration_id).filter(Boolean), ...(k === 'configuration' ? [v] : [])]);
  const pIds = new Set([...results.map((r) => r.protocol_id), ...(k === 'protocol' ? [v] : []), ...snapshot.configurations.filter((c) => cfgIds.has(c.id)).map((c) => c.protocol_id), ...(k === 'benchmark' ? snapshot.protocols.filter((p) => p.benchmark_id === v).map((p) => p.id) : [])]);
  // Lineage parents travel with their children so an adaptation is never shown without what it adapts.
  for (const id of [...pIds]) { let p = snapshot.protocols.find((x) => x.id === id); while (p?.lineage.parent_id) { pIds.add(p.lineage.parent_id); p = snapshot.protocols.find((x) => x.id === p.lineage.parent_id); } }
  const configurations = snapshot.configurations.filter((c) => cfgIds.has(c.id));
  return {
    ...head,
    filter: { [k]: v },
    protocols: snapshot.protocols.filter((p) => pIds.has(p.id)),
    configurations,
    comparisons: snapshot.comparisons.filter((c) => c.configuration_ids.some((id) => cfgIds.has(id))),
    results,
    // The verification methods and derived metrics of the returned results only (a pooled derived metric travels with
    // its inputs, never with a configuration that does not own them).
    verification_methods: snapshot.verification_methods.filter((m) => m.result_ids.some((id) => results.some((r) => r.id === id))),
    derived_metrics: snapshot.derived_metrics.filter((d) => d.partition_result_ids.some((id) => results.some((r) => r.id === id))),
  };
}

// The answer HTTP and MCP share. A benchmark filter the snapshot does not cover is looked up in the benchmark index of the
// validated evidence-events file (id and name of every published Atlas benchmark; far smaller than the Atlas itself). A
// published benchmark gets an explicit coverage gap; an unpublished one stays not_found. If the index cannot be read the
// answer is 503, because then neither can be said.
export async function answerEvaluations(fetchPublic, params = {}) {
  const snapshot = await readEvaluations(fetchPublic);
  try { return queryEvaluations(snapshot, params); } catch (e) {
    if (!(e instanceof EvaluationInputError) || e.code !== 'not_found' || !params.benchmark) throw e;
    const id = String(params.benchmark);
    const { benchmarks } = (await readEvidenceEvents(fetchPublic)).catalogue;
    if (!Object.hasOwn(benchmarks, id)) throw e;
    return coverageGap(snapshot, { id, name: benchmarks[id].name });
  }
}
// The usual filtered shape with empty lists, and the reason they are empty. No factor, protocol or value is inferred.
function coverageGap(snapshot, benchmark) {
  return {
    contract: snapshot.contract,
    note: snapshot.note,
    snapshot: snapshot.snapshot,
    vocabulary: snapshot.vocabulary,
    filter: { benchmark: benchmark.id },
    coverage_gap: {
      code: 'no_curated_configuration_snapshot',
      benchmark,
      detail: 'This benchmark is published in the Robotics Evaluation Atlas, but its protocol, evaluated configurations and comparisons are not curated in this snapshot. The empty lists mean not documented here: not zero, and not that the benchmark has no published results.',
      benchmark_source: { atlas: 'benchmarks', path: '/data/benchmarks/atlas.json', page: '/benchmarks/' },
    },
    protocols: [],
    configurations: [],
    comparisons: [],
    results: [],
    verification_methods: [],
    derived_metrics: [],
  };
}

export function compareEvaluations(snapshot, a, b) {
  for (const x of [a, b]) if (typeof x !== 'string' || !ID.result.test(x)) throw new EvaluationInputError('invalid_id', 'a and b are result ids');
  try { return { ...compareResults(snapshot, a, b), snapshot: snapshot.snapshot }; } catch (e) {
    if (e instanceof CompareInputError) throw new EvaluationInputError(e.code, e.detail);
    throw e;
  }
}

// The published evidence milestones, newest first, optionally for one benchmark. Public data only.
export function queryEvents(file, { benchmark } = {}) {
  if (benchmark !== undefined && !ID.benchmark.test(String(benchmark))) throw new EvaluationInputError('invalid_id', 'benchmark is not a valid id');
  const ms = servedMilestones(file).filter((m) => !benchmark || m.benchmark_id === benchmark);
  return {
    contract: file.contract,
    note: file.note,
    baseline: file.baseline,
    milestones: ms.sort((x, y) => String(y.first_published_at ?? y.batch.detected_at).localeCompare(String(x.first_published_at ?? x.batch.detected_at)) || x.event_id.localeCompare(y.event_id))
      .map(({ observations, ...m }) => ({ ...m, observations, benchmark_name: file.catalogue.benchmarks[m.benchmark_id]?.name ?? null })),
  };
}

// The canonical evidence reference of one published result, frozen into a Planner acceptance-trial draft. Resolved only
// from the published snapshot: a client never supplies metrics, values or sources.
export function evidenceReference(snapshot, resultId) {
  const r = snapshot.results.find((x) => x.id === resultId);
  if (!r) return null;
  const p = snapshot.protocols.find((x) => x.id === r.protocol_id);
  const c = r.configuration_id ? snapshot.configurations.find((x) => x.id === r.configuration_id) : null;
  const ref = {
    result_id: r.id,
    benchmark_id: r.benchmark_id,
    protocol_id: p.id,
    protocol: `${p.name} (${p.version})`,
    lineage: p.lineage,
    configuration_id: c?.id ?? null,
    configuration_label: c?.label ?? null,
    factors: c ? Object.fromEntries(FACTOR_KEYS.map((k) => [k, { basis: c.factors[k].basis, value: c.factors[k].value }])) : null,
    model: r.model,
    model_configuration: r.model_configuration,
    task: r.track,
    task_scope: r.task_scope,
    metric: r.metric,
    measure_kind: r.measure_kind,
    value: r.value,
    unit: r.unit,
    n_evals: r.n_evals,
    direction: r.direction,
    comparability_group: r.comparability_group,
    source_url: r.source_url,
    source_locator: r.source_locator,
    result_date: r.result_date,
    date_meaning: r.date_meaning,
    checked_at: r.checked_at,
    limitations: r.limitations,
    snapshot_built_at: snapshot.snapshot?.built_at ?? null,
    // The validated public context of this result, frozen with it: the result record, its protocol (definition, lineage,
    // measures, comparison factors, saturation statement, sources, limitations), its configuration (every factor with
    // basis, locator or missing reason, dates, sources, limitations, supersession) and the source-documented comparisons
    // in its comparability group that include its configuration. Lists that grow when other results are added
    // (the protocol's benchmark versions, the configuration's result ids) are left out, so an unrelated addition never
    // changes this reference.
    context: {
      result: r,
      protocol: (({ benchmark_versions: _versions, ...rest }) => rest)(p),
      configuration: c ? (({ result_ids: _ids, operations: _ops, ...rest }) => rest)(c) : null,
      comparisons: c ? snapshot.comparisons.filter((k) => k.comparability_group === r.comparability_group && k.configuration_ids.includes(c.id)) : [],
      // WH-AGENTIC3, only when documented, so a draft frozen before them is unchanged until its own result's context
      // changes: the configuration's roles and dependencies, the verification method of this result (without its
      // growing result list) and the derived metrics that use this result.
      ...(c?.operations ? { operations: c.operations } : {}),
      ...(() => { const m = methodForResult(snapshot, r.id); return m ? { verification: (({ result_ids: _ids, ...rest }) => rest)(m) } : {}; })(),
      // Each derived metric travels with the records of all its partition inputs, so a change to any input (its value,
      // source, locator or limitations), not only to this result, makes the frozen reference changed.
      ...(() => { const d = (snapshot.derived_metrics ?? []).filter((x) => x.partition_result_ids.includes(r.id)); return d.length ? { derived: d.map((x) => ({ ...x, inputs: x.partition_result_ids.map((id) => snapshot.results.find((y) => y.id === id) ?? { id, withdrawn: true }) })) } : {}; })(),
    },
  };
  return ref;
}
