// Benchmark evidence events (WH-EVAL3-20261207, ops/evaluated-configurations/README.md). Pure model shared by the
// generator (tools/benchmark-events.mjs), the Worker (server/src/benchmarks/public.js, watchlists) and the tests.
//
// data/benchmarks/evidence-events.json is append-only:
// - baseline: what the Robotics Evaluation Atlas and the configuration snapshot published before change tracking
//   began (7 Dec 2026), as one historical milestone per benchmark. History, never new.
// - milestones: one per benchmark and publication batch, derived by comparing the previous public snapshots with the
//   new ones: observations added, revised or withdrawn, benchmark, protocol, configuration and comparison changes,
//   factors that became not established (a documented gap), and a measured change only when a withdrawn and an added
//   observation share one comparability group, model and model configuration. Classes: coverage_expansion, revision,
//   correction, withdrawal, measured_change. A milestone enters the review ledger only with a publication receipt
//   (first_published_at), sealed after a verified Pages publication. Source dates, the detection time and the product
//   publication time stay separate.
// - state: the fingerprint of every published benchmark, result, protocol, configuration and comparison, so a snapshot
//   changed without recording its events fails the check.

import { FACTOR_KEYS, MEASURE_KINDS } from './configurations.js';
import { shapeProblems } from './shape.js';

export const EVENTS_CONTRACT = 'benchmark-evidence-events/1';
export const EVENT_ID = /^be_[0-9a-f]{16}$/;
export const EVENTS_NOTE = 'Change events of the published Robotics Evaluation Atlas and evaluated-configuration snapshots. Baseline milestones are history. A product update counts as newly published only once it has a publication receipt (first_published_at). Source publication dates, detection time and product publication time are different dates.';
export const MEASURED_NOTE = 'Same protocol, measure, task, model and recorded configuration factors. Observed change only; no cause is attributed.';
export const MOVEMENTS = Object.freeze(['improved', 'declined', 'unchanged', 'not_ordered']);
export const CHANGE_CLASSES = Object.freeze({
  baseline: 'Published before change tracking began',
  coverage_expansion: 'New evidence published (coverage expansion)',
  revision: 'Published evidence revised',
  correction: 'Correction of published evidence',
  withdrawal: 'Evidence withdrawn',
  measured_change: 'New measurement within one comparability group',
});
export const CHANGE_KINDS = Object.freeze({
  benchmark_added: 'Benchmark added', benchmark_revised: 'Benchmark description, protocol text or limitations revised', benchmark_withdrawn: 'Benchmark withdrawn',
  observation_added: 'Observations added', observation_revised: 'Observations revised', observation_withdrawn: 'Observations withdrawn',
  protocol_added: 'Protocol documented', protocol_revised: 'Protocol revised', protocol_withdrawn: 'Protocol withdrawn',
  configuration_added: 'Evaluated configuration documented', configuration_revised: 'Evaluated configuration revised', configuration_withdrawn: 'Evaluated configuration withdrawn',
  comparison_added: 'Source contrast documented', comparison_revised: 'Source contrast revised', comparison_withdrawn: 'Source contrast withdrawn',
  gap_documented: 'Factor documented as not established',
});

const OBS_FIELDS = ['model', 'model_configuration', 'track', 'task_scope', 'metric', 'value', 'unit', 'n_evals', 'direction', 'comparability_group', 'result_date', 'date_meaning', 'source_url', 'source_locator'];

// FNV-1a 64-bit as hex: a stable, dependency-free fingerprint (identical in Node and the Worker). Not a security hash.
export function fingerprint(value) {
  const s = JSON.stringify(value);
  let h = 0xcbf29ce484222325n;
  for (let i = 0; i < s.length; i += 1) { h ^= BigInt(s.charCodeAt(i)); h = (h * 0x100000001b3n) & 0xffffffffffffffffn; }
  return h.toString(16).padStart(16, '0');
}
export const eventId = (...parts) => `be_${fingerprint(parts.join('|'))}`;
const taskKey = (r) => `${r.benchmark_id}|${r.task_scope ?? r.track ?? ''}`;

// The published state of the two snapshots, keyed by id.
export function stateOf(atlas, configurations) {
  const strip = (b) => Object.fromEntries(Object.entries(b).filter(([k]) => !['observations', 'models', 'groups'].includes(k)));
  return {
    benchmarks: Object.fromEntries(atlas.benchmarks.map((b) => [b.id, fingerprint(strip(b))])),
    results: Object.fromEntries(atlas.results.map((r) => [r.id, fingerprint(r)])),
    protocols: Object.fromEntries((configurations?.protocols ?? []).map((p) => [p.id, fingerprint(p)])),
    // A configuration without documented operations fingerprints as before WH-AGENTIC3 (operations: null is not a change).
    configurations: Object.fromEntries((configurations?.configurations ?? []).map(({ operations, ...c }) => [c.id, fingerprint(operations ? { ...c, operations } : c)])),
    comparisons: Object.fromEntries((configurations?.comparisons ?? []).map((c) => [c.id, fingerprint(c)])),
  };
}

// Names and task keys for targets (watchlist pickers and item labels), from the current snapshots.
export function catalogueOf(atlas, configurations) {
  const tasks = {};
  for (const r of atlas.results) {
    const k = taskKey(r);
    if (!tasks[k]) tasks[k] = { benchmark_id: r.benchmark_id, task: r.task_scope ?? r.track ?? '' };
  }
  return {
    benchmarks: Object.fromEntries(atlas.benchmarks.map((b) => [b.id, { name: b.name }])),
    protocols: Object.fromEntries((configurations?.protocols ?? []).map((p) => [p.id, { name: `${p.name} (${p.version})`, benchmark_id: p.benchmark_id }])),
    configurations: Object.fromEntries((configurations?.configurations ?? []).map((c) => [c.id, { name: c.label, protocol_id: c.protocol_id, benchmark_id: c.benchmark_id }])),
    tasks,
  };
}

const COUNT_KINDS = new Set(['full_success']);
const SAME_FIELDS = ['benchmark_id', 'benchmark_version', 'comparability_group', 'metric', 'unit', 'direction', 'model', 'model_configuration', 'track', 'task_scope'];

// Can a withdrawn observation w (previous snapshots) and an added observation n (next snapshots) be read as one new
// measurement of the same thing? Returns null when they cannot (then the pair is a revision, never a measured change),
// or { limits } when they can: limits that stop the movement being ordered as improved or declined.
export function measuredPair(w, n, prev, next) {
  for (const f of SAME_FIELDS) if ((w[f] ?? null) !== (n[f] ?? null)) return { refused: `${f} differs` };
  const pw = protocolOfResult(prev.configurations, w);
  const pn = protocolOfResult(next.configurations, n);
  if (!pw || pw !== pn) return { refused: 'not under one documented protocol' };
  const kw = (prev.configurations?.results ?? []).find((x) => x.id === w.id)?.measure_kind ?? null;
  const kn = (next.configurations?.results ?? []).find((x) => x.id === n.id)?.measure_kind ?? null;
  if (!kw || kw !== kn) return { refused: 'measure kind differs or is not documented' };
  const cw = (prev.configurations?.configurations ?? []).find((c) => c.result_ids.includes(w.id));
  const cn = (next.configurations?.configurations ?? []).find((c) => c.result_ids.includes(n.id));
  if (!cw || !cn) return { refused: 'a configuration is not documented' };
  const differs = FACTOR_KEYS.filter((k) => cw.factors[k]?.basis !== cn.factors[k]?.basis || (cw.factors[k]?.value ?? null) !== (cn.factors[k]?.value ?? null));
  if (differs.length) return { refused: `configuration factors differ: ${differs.join(', ')}` };
  const limits = [];
  const unknown = FACTOR_KEYS.filter((k) => cn.factors[k]?.basis === 'not_established');
  if (unknown.length) limits.push(`Not established, so not known to be unchanged: ${unknown.join(', ')}.`);
  if (COUNT_KINDS.has(kn) && (w.n_evals === null || n.n_evals === null || w.n_evals !== n.n_evals)) limits.push(`Counts over different or unstated denominators (${w.n_evals ?? 'not stated'} and ${n.n_evals ?? 'not stated'}) are not ordered.`);
  else if (w.n_evals !== n.n_evals) limits.push(`Different numbers of evaluations (${w.n_evals ?? 'not stated'} and ${n.n_evals ?? 'not stated'}).`);
  if (!['higher', 'lower'].includes(n.direction)) limits.push('The measure has no stated better direction.');
  return { limits };
}

const protocolOfResult = (configurations, r) => (configurations?.protocols ?? []).find((p) => p.benchmark_id === r.benchmark_id && p.benchmark_versions.includes(r.benchmark_version))?.id ?? null;
const configurationOfResult = (configurations, id) => (configurations?.configurations ?? []).find((c) => c.result_ids.includes(id))?.id ?? null;
const cfgIn = (side, id) => (side.configurations?.configurations ?? []).find((c) => c.id === id) ?? null;
const cmpIn = (side, id) => (side.configurations?.comparisons ?? []).find((c) => c.id === id) ?? null;
const protIn = (side, id) => (side.configurations?.protocols ?? []).find((p) => p.id === id) ?? null;
const uniq = (xs) => [...new Set(xs.filter(Boolean))].sort();

function baselineMilestones(atlas, configurations, establishedAt) {
  return atlas.benchmarks.map((b) => {
    const rs = atlas.results.filter((r) => r.benchmark_id === b.id);
    const ps = (configurations?.protocols ?? []).filter((p) => p.benchmark_id === b.id);
    const cs = (configurations?.configurations ?? []).filter((c) => c.benchmark_id === b.id);
    return {
      event_id: eventId(b.id, 'baseline'),
      benchmark_id: b.id,
      origin: 'historical_baseline',
      change_class: 'baseline',
      batch: { id: 'baseline', detected_at: establishedAt, atlas_exported_at: atlas.snapshot?.exported_at ?? null },
      first_published_at: null,
      receipt: null,
      changes: [{ kind: 'observation_added', count: rs.length }, ...(ps.length ? [{ kind: 'protocol_added', ids: ps.map((p) => p.id) }] : []), ...(cs.length ? [{ kind: 'configuration_added', ids: cs.map((c) => c.id) }] : [])],
      observations: [],
      measured_changes: [],
      protocol_ids: uniq(ps.map((p) => p.id)),
      configuration_ids: uniq(cs.map((c) => c.id)),
      task_keys: uniq(rs.map(taskKey)),
      source_publication_dates: uniq([b.public_date, ...ps.map((p) => p.source_publication_date)]),
      summary: `${rs.length} observation${rs.length === 1 ? '' : 's'}${ps.length ? `, ${ps.length} protocol record${ps.length === 1 ? '' : 's'}` : ''}${cs.length ? `, ${cs.length} configuration${cs.length === 1 ? '' : 's'}` : ''} published before change tracking began. History, not a new event.`,
    };
  });
}

// The first file: everything in (atlas, configurations) is history.
export function initialEvents({ atlas, configurations, establishedAt }) {
  return {
    contract: EVENTS_CONTRACT,
    note: EVENTS_NOTE,
    baseline: { established_at: establishedAt, atlas_exported_at: atlas.snapshot?.exported_at ?? null },
    catalogue: catalogueOf(atlas, configurations),
    state: stateOf(atlas, configurations),
    milestones: baselineMilestones(atlas, configurations, establishedAt),
  };
}

const obsView = (r, configurations) => ({ result_id: r.id, protocol_id: protocolOfResult(configurations, r), configuration_id: configurationOfResult(configurations, r.id), measure_kind: (configurations?.results ?? []).find((x) => x.id === r.id)?.measure_kind ?? null, fp: fingerprint(r), ...Object.fromEntries(OBS_FIELDS.map((f) => [f, r[f] ?? null])) });

// Append the milestones of one publication batch: prev and next are { atlas, configurations }.
export function recordBatch(file, { prev, next, batchId, detectedAt }) {
  if (!/^[a-z0-9][a-z0-9-]{2,60}$/.test(batchId)) throw new Error('batch id: 3 to 61 lowercase letters, digits and hyphens');
  if (file.milestones.some((m) => m.batch.id === batchId)) throw new Error(`batch ${batchId} already recorded`);
  const before = stateOf(prev.atlas, prev.configurations);
  if (JSON.stringify(before) !== JSON.stringify(file.state)) throw new Error('the previous snapshots are not the state recorded in the events file');
  const after = stateOf(next.atlas, next.configurations);
  const diff = (kind) => {
    const a = before[kind]; const b = after[kind];
    return { added: Object.keys(b).filter((id) => !(id in a)), revised: Object.keys(b).filter((id) => id in a && a[id] !== b[id]), withdrawn: Object.keys(a).filter((id) => !(id in b)) };
  };
  const d = { benchmarks: diff('benchmarks'), results: diff('results'), protocols: diff('protocols'), configurations: diff('configurations'), comparisons: diff('comparisons') };
  const prevRes = new Map(prev.atlas.results.map((r) => [r.id, r]));
  const nextRes = new Map(next.atlas.results.map((r) => [r.id, r]));
  const benchOf = {
    benchmarks: (id) => id,
    results: (id) => (nextRes.get(id) ?? prevRes.get(id)).benchmark_id,
    protocols: (id) => [...(next.configurations?.protocols ?? []), ...(prev.configurations?.protocols ?? [])].find((p) => p.id === id).benchmark_id,
    configurations: (id) => [...(next.configurations?.configurations ?? []), ...(prev.configurations?.configurations ?? [])].find((c) => c.id === id).benchmark_id,
    comparisons: (id) => { const k = [...(next.configurations?.comparisons ?? []), ...(prev.configurations?.comparisons ?? [])].find((c) => c.id === id); return [...(next.configurations?.protocols ?? []), ...(prev.configurations?.protocols ?? [])].find((p) => p.id === k.protocol_id).benchmark_id; },
  };
  const KIND = { benchmarks: 'benchmark', results: 'observation', protocols: 'protocol', configurations: 'configuration', comparisons: 'comparison' };
  const per = new Map();
  const add = (bm, kind, id) => { const m = per.get(bm) ?? new Map(); const l = m.get(kind) ?? []; l.push(id); m.set(kind, l); per.set(bm, m); };
  for (const [k, v] of Object.entries(d)) for (const [op, ids] of Object.entries(v)) for (const id of ids) add(benchOf[k](id), `${KIND[k]}_${op}`, id);
  // Factors that became not established in a revised configuration: a documented gap.
  const prevCfg = new Map((prev.configurations?.configurations ?? []).map((c) => [c.id, c]));
  for (const c of next.configurations?.configurations ?? []) {
    const p = prevCfg.get(c.id) ?? (c.supersedes ? prevCfg.get(c.supersedes) : null);
    if (!p) continue;
    for (const [k, f] of Object.entries(c.factors)) if (f.basis === 'not_established' && p.factors[k]?.basis === 'source_stated') add(c.benchmark_id, 'gap_documented', `${c.id}#${k}`);
  }
  const milestones = [];
  for (const [bm, kinds] of [...per.entries()].sort(([a], [b]) => a.localeCompare(b))) {
    const ids = (k) => (kinds.get(k) ?? []).sort();
    const added = ids('observation_added').map((id) => nextRes.get(id));
    const withdrawn = ids('observation_withdrawn').map((id) => prevRes.get(id));
    const measured = [];
    const refusedPairs = [];
    const used = new Set();
    for (const w of withdrawn) {
      const n = added.find((a) => !used.has(a.id) && a.comparability_group === w.comparability_group && a.model === w.model && (a.model_configuration ?? '') === (w.model_configuration ?? ''));
      if (!n || w.value === null || n.value === null) continue;
      const pair = measuredPair(w, n, prev, next);
      if (pair.refused) { refusedPairs.push(`${w.id} -> ${n.id}: ${pair.refused}`); continue; }
      used.add(n.id);
      const ordered = !pair.limits.length;
      measured.push({
        before: { result_id: w.id, value: w.value, unit: w.unit, n_evals: w.n_evals, source_url: w.source_url, fp: fingerprint(w) },
        after: { result_id: n.id, value: n.value, unit: n.unit, n_evals: n.n_evals, source_url: n.source_url, fp: fingerprint(n) },
        comparability_group: n.comparability_group,
        direction: n.direction,
        movement: n.value === w.value ? 'unchanged' : !ordered ? 'not_ordered' : (n.value > w.value) === (n.direction !== 'lower') ? 'improved' : 'declined',
        limits: pair.limits,
        note: MEASURED_NOTE,
      });
    }
    const corrected = ids('configuration_added').some((id) => (next.configurations?.configurations ?? []).find((c) => c.id === id)?.supersedes) || ids('observation_revised').length > 0;
    const cls = measured.length ? 'measured_change'
      : ids('observation_withdrawn').length && !ids('observation_added').length && !ids('observation_revised').length ? 'withdrawal'
        : corrected || kinds.has('gap_documented') ? 'correction'
          : [...kinds.keys()].some((k) => k.endsWith('_revised') || k.endsWith('_withdrawn')) ? 'revision' : 'coverage_expansion';
    const touched = [...ids('observation_added'), ...ids('observation_revised')].map((id) => nextRes.get(id));
    const changes = [...kinds.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([kind, l]) => ({ kind, ids: l.sort() }));
    const all = [...touched, ...withdrawn];
    // Explicit relationships of protocol, configuration and comparison records changed in this batch (also when no
    // observation value changed): a configuration's protocol, results, tasks and documented source date; a comparison's
    // protocol, configurations and the tasks of their results in its comparability group; a protocol's results through
    // its exact benchmark versions. Nothing is inherited through lineage or assumed for tasks the record does not cover.
    const rel = { protocols: [], configurations: [], results: [], dates: [] };
    const cfgIds = uniq([...ids('configuration_added'), ...ids('configuration_revised'), ...ids('configuration_withdrawn'), ...ids('gap_documented').map((x) => x.split('#')[0])]);
    for (const id of cfgIds) {
      // The documented source date is the current record's; the replaced record's only when it was withdrawn.
      rel.dates.push((cfgIn(next, id) ?? cfgIn(prev, id))?.dates?.source_publication_date);
      for (const c of [cfgIn(next, id), cfgIn(prev, id)].filter(Boolean)) {
        rel.configurations.push(c.id); rel.protocols.push(c.protocol_id);
        rel.results.push(...c.result_ids.map((rid) => nextRes.get(rid) ?? prevRes.get(rid)).filter(Boolean));
      }
    }
    for (const id of [...ids('comparison_added'), ...ids('comparison_revised'), ...ids('comparison_withdrawn')]) {
      for (const [side, k] of [[next, cmpIn(next, id)], [prev, cmpIn(prev, id)]].filter(([, k]) => k)) {
        rel.protocols.push(k.protocol_id);
        for (const cid of k.configuration_ids) {
          const c = cfgIn(side, cid);
          rel.configurations.push(cid);
          if (c) rel.results.push(...c.result_ids.map((rid) => nextRes.get(rid) ?? prevRes.get(rid)).filter((r) => r && r.comparability_group === k.comparability_group));
        }
      }
    }
    for (const id of [...ids('protocol_added'), ...ids('protocol_revised'), ...ids('protocol_withdrawn')]) {
      rel.dates.push((protIn(next, id) ?? protIn(prev, id))?.source_publication_date);
      for (const [side, x] of [[next, protIn(next, id)], [prev, protIn(prev, id)]].filter(([, x]) => x)) {
        rel.protocols.push(x.id);
        rel.results.push(...side.atlas.results.filter((r) => r.benchmark_id === x.benchmark_id && x.benchmark_versions.includes(r.benchmark_version)));
      }
    }
    milestones.push({
      event_id: eventId(bm, batchId),
      benchmark_id: bm,
      origin: 'product_update',
      change_class: cls,
      batch: { id: batchId, detected_at: detectedAt, atlas_exported_at: next.atlas.snapshot?.exported_at ?? null },
      first_published_at: null,
      receipt: null,
      changes,
      observations: touched.map((r) => obsView(r, next.configurations)),
      measured_changes: measured,
      protocol_ids: uniq([...rel.protocols, ...all.map((r) => protocolOfResult(next.configurations, r) ?? protocolOfResult(prev.configurations, r))]),
      configuration_ids: uniq([...rel.configurations, ...all.map((r) => configurationOfResult(next.configurations, r.id) ?? configurationOfResult(prev.configurations, r.id))]),
      task_keys: uniq([...all, ...rel.results].map(taskKey)),
      // Only dates documented as the source's publication: the configuration or protocol record, or the benchmark's
      // public date. An observation's own date (run, leaderboard, capture...) keeps its stated meaning in observations.
      source_publication_dates: uniq([...rel.dates, ...all.map((r) => (next.configurations?.configurations ?? []).find((c) => c.result_ids.includes(r.id))?.dates?.source_publication_date ?? (prev.configurations?.configurations ?? []).find((c) => c.result_ids.includes(r.id))?.dates?.source_publication_date), ...(ids('benchmark_added').length ? [next.atlas.benchmarks.find((b) => b.id === bm)?.public_date] : [])]),
      summary: changes.map((c) => `${CHANGE_KINDS[c.kind]}: ${c.ids.length}`).join('; ') + '.' + (refusedPairs.length ? ` Not read as a measured change: ${refusedPairs.join('; ')}.` : ''),
    });
  }
  return { ...file, catalogue: catalogueOf(next.atlas, next.configurations), state: after, milestones: [...file.milestones, ...milestones] };
}

// Publication receipt for one batch, after its Pages publication was verified. Once only.
export function sealBatch(file, { batchId, publishedAt, pagesRun, commit }) {
  const ms = file.milestones.filter((m) => m.batch.id === batchId && m.origin === 'product_update');
  if (!ms.length) throw new Error(`no product-update milestones in batch ${batchId}`);
  if (ms.some((m) => m.first_published_at)) throw new Error(`batch ${batchId} is already sealed`);
  if (Number.isNaN(Date.parse(publishedAt)) || !/Z$/.test(publishedAt)) throw new Error('published-at must be an ISO UTC time');
  if (!/^\d{6,15}$/.test(String(pagesRun))) throw new Error('pages-run must be the GitHub Actions run id of the verified Pages publication');
  if (!/^[0-9a-f]{40}$/.test(String(commit))) throw new Error('commit must be the full published commit sha');
  return { ...file, milestones: file.milestones.map((m) => (m.batch.id === batchId && m.origin === 'product_update' ? { ...m, first_published_at: new Date(publishedAt).toISOString(), receipt: { pages_run: String(pagesRun), commit, kind: 'github_pages_publication' } } : m)) };
}

// Exact public shape of the events file: every container closed, every field typed (see shape.js).
const DIRECTION = { enum: ['higher', 'lower'] };
const pointSpec = { obj: { result_id: 'result', value: 'num', unit: 'text?', n_evals: 'int?', source_url: 'https', fp: 'hex16' } };
export const EVENTS_SPEC = {
  obj: {
    contract: { equals: EVENTS_CONTRACT },
    note: { equals: EVENTS_NOTE },
    baseline: { obj: { established_at: 'iso', atlas_exported_at: 'iso?' } },
    catalogue: { obj: {
      benchmarks: { map: { obj: { name: 'str' } }, key: 'benchmark' },
      protocols: { map: { obj: { name: 'str', benchmark_id: 'benchmark' } }, key: 'protocol' },
      configurations: { map: { obj: { name: 'str', protocol_id: 'protocol', benchmark_id: 'benchmark' } }, key: 'configuration' },
      tasks: { map: { obj: { benchmark_id: 'benchmark', task: 'text' } }, key: 'taskKey' },
    } },
    state: { obj: {
      benchmarks: { map: 'hex16', key: 'benchmark' },
      results: { map: 'hex16', key: 'result' },
      protocols: { map: 'hex16', key: 'protocol' },
      configurations: { map: 'hex16', key: 'configuration' },
      comparisons: { map: 'hex16', key: 'comparison' },
    } },
    milestones: { list: { obj: {
      event_id: 'event', benchmark_id: 'benchmark',
      origin: { enum: ['historical_baseline', 'product_update'] },
      change_class: { enum: Object.keys(CHANGE_CLASSES) },
      batch: { obj: { id: 'batch', detected_at: 'iso', atlas_exported_at: 'iso?' } },
      first_published_at: 'iso?',
      receipt: { nullable: { obj: { pages_run: 'digits', commit: 'hex40', kind: { equals: 'github_pages_publication' } } } },
      changes: { list: { obj: { kind: { enum: Object.keys(CHANGE_KINDS) }, count: 'int', ids: { list: 'changeRef' } }, optional: ['count', 'ids'] } },
      observations: { list: { obj: {
        result_id: 'result', protocol_id: 'protocol?', configuration_id: 'configuration?', measure_kind: { enum: Object.keys(MEASURE_KINDS), nullOk: true }, fp: 'hex16',
        model: 'str', model_configuration: 'text?', track: 'text?', task_scope: 'text?', metric: 'str', value: 'num?', unit: 'text?', n_evals: 'int?',
        direction: DIRECTION, comparability_group: 'str', result_date: 'day?', date_meaning: 'text?', source_url: 'https', source_locator: 'text?',
      } } },
      measured_changes: { list: { obj: {
        before: pointSpec, after: pointSpec, comparability_group: 'str', direction: DIRECTION, movement: { enum: MOVEMENTS },
        limits: { list: 'str' }, note: { equals: MEASURED_NOTE },
      } } },
      protocol_ids: { list: 'protocol' },
      configuration_ids: { list: 'configuration' },
      task_keys: { list: 'taskKey' },
      source_publication_dates: { list: 'pubDate' },
      summary: 'str',
    } } },
  },
};

export function eventsProblems(file, { atlas, configurations } = {}) {
  if (!file || typeof file !== 'object' || file.contract !== EVENTS_CONTRACT) return ['contract is not benchmark-evidence-events/1'];
  const problems = shapeProblems(file, EVENTS_SPEC);
  if (problems.length) return problems;
  const seen = new Set();
  for (const m of file.milestones) {
    if (seen.has(m.event_id)) problems.push(`milestone ${m.event_id}: duplicate id`);
    seen.add(m.event_id);
    if (m.origin === 'historical_baseline' && (m.first_published_at || m.receipt || m.change_class !== 'baseline')) problems.push(`milestone ${m.event_id}: a baseline milestone is history and never has a publication receipt`);
    if (m.origin === 'product_update' && m.change_class === 'baseline') problems.push(`milestone ${m.event_id}: a product update is never a baseline`);
    if (Boolean(m.first_published_at) !== Boolean(m.receipt)) problems.push(`milestone ${m.event_id}: first_published_at and its receipt go together`);
    for (const c of m.changes) if (('count' in c) === ('ids' in c)) problems.push(`milestone ${m.event_id}: a change has either a count or ids`);
    if (m.measured_changes.length && m.change_class !== 'measured_change') problems.push(`milestone ${m.event_id}: measured changes outside a measured_change milestone`);
    for (const x of m.measured_changes) {
      const ordered = !x.limits.length;
      if (x.movement !== 'unchanged' && x.movement !== 'not_ordered' && !ordered) problems.push(`milestone ${m.event_id}: a change with limits cannot be ordered`);
    }
  }
  if (atlas) {
    const now = stateOf(atlas, configurations);
    for (const k of Object.keys(now)) if (JSON.stringify(now[k]) !== JSON.stringify(file.state?.[k])) problems.push(`state.${k} differs from the published snapshot: record the batch with tools/benchmark-events.mjs record`);
  }
  return problems;
}

// ---- Reading for watchlists ----------------------------------------------------------------------------------------------

// The served view of the file: observations of a milestone that were later revised or withdrawn are not shown with
// stale values (they are listed as superseded); a milestone whose only content was later withdrawn is dropped unless
// it is itself a withdrawal or correction.
export function servedMilestones(file) {
  const current = file.state?.results ?? {};
  const out = [];
  for (const m of file.milestones) {
    const obs = (m.observations ?? []).filter((o) => current[o.result_id] === o.fp);
    const superseded = (m.observations ?? []).filter((o) => current[o.result_id] !== o.fp).map((o) => o.result_id);
    const onlyObservations = (m.changes ?? []).every((c) => c.kind.startsWith('observation_added'));
    if (m.origin === 'product_update' && onlyObservations && (m.observations ?? []).length && !obs.length && !['withdrawal', 'correction'].includes(m.change_class)) continue;
    // A measured change is served only while its new observation is still the published one; once that value is
    // revised or withdrawn, neither value nor movement is shown through this field.
    const measured = (m.measured_changes ?? []).filter((x) => current[x.after.result_id] === x.after.fp);
    const retired = (m.measured_changes ?? []).length - measured.length;
    const served = { ...m, observations: obs, measured_changes: measured, superseded_result_ids: superseded };
    if (retired) {
      served.superseded_result_ids = [...new Set([...superseded, ...(m.measured_changes ?? []).filter((x) => current[x.after.result_id] !== x.after.fp).map((x) => x.after.result_id)])].sort();
      if (!measured.length && m.change_class === 'measured_change') served.change_class = 'revision';
      served.summary = `${m.summary} The measurement reported here was later revised or withdrawn and is no longer shown.`;
    }
    out.push(served);
  }
  return out;
}
