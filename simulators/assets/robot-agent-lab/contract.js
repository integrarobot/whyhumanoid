// Robot Agent Lab: shared execution and evidence contract (WH-RAL-20261229).
// DOM-independent. The same module runs in the browser, in a Web Worker and in Node (tests, the offline
// JSON-lines bridge and the fixture generator). It keeps four things apart:
//   action selection (an actor reads a bounded observation and returns a typed action),
//   simulation (an engine adapter computes a fresh trial from the full case inputs),
//   grading (the task adapter judges the engine record against the task rule), and
//   replay (frames recorded by the engine, played back without recomputing or re-asking an actor).
// Local separation of hidden inputs is for education. It is not tamper-proof certification.

export const SCHEMA = 'whyhumanoid.robot-agent-lab';
export const SCHEMA_VERSION = '1.0.0';
export const MAX_IMPORT_BYTES = 2_000_000;
export const ACTOR_TYPES = ['human', 'rule', 'model-recorded', 'model-live'];
export const STATUSES = ['completed', 'invalid', 'interrupted', 'unsupported', 'unscored'];

export class ContractError extends Error {
  constructor(code, message) { super(message); this.name = 'ContractError'; this.code = code; }
}
const fail = (code, message) => { throw new ContractError(code, message); };

/** Canonical JSON: sorted keys, no undefined, finite numbers only. Used for stable identifiers. */
export function canonical(value) {
  if (value === null || typeof value === 'boolean' || typeof value === 'string') return JSON.stringify(value);
  if (typeof value === 'number') { if (!Number.isFinite(value)) fail('invalid_number', 'Non-finite number in a record.'); return JSON.stringify(value); }
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  if (typeof value === 'object') return `{${Object.keys(value).filter((k) => value[k] !== undefined).sort().map((k) => `${JSON.stringify(k)}:${canonical(value[k])}`).join(',')}}`;
  fail('invalid_value', `Unsupported value of type ${typeof value}.`);
}

/** 64-bit FNV-1a (two lanes) as 16 hex characters. Stable identifiers, not a security hash. */
export function digest(text) {
  let a = 0x811c9dc5, b = 0x01000193 ^ 0x5bd1e995;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    a = Math.imul(a ^ c, 0x01000193) >>> 0;
    b = Math.imul(b ^ c ^ (i & 0xff), 0x01000193) >>> 0;
  }
  return a.toString(16).padStart(8, '0') + b.toString(16).padStart(8, '0');
}
export const idFor = (prefix, value) => `${prefix}_${digest(canonical(value))}`;

/** Deterministic seeded generator (mulberry32). Same seed, same sequence, in every runtime. */
export function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const isInt = (n) => Number.isInteger(n);
export const finite = (n) => typeof n === 'number' && Number.isFinite(n);

/** Validate one action against a task's action space. Returns a normalised copy or throws. */
export function checkAction(space, action) {
  if (!action || typeof action !== 'object' || Array.isArray(action)) fail('invalid_action', 'An action must be an object.');
  const keys = Object.keys(action);
  const allowed = space.fields.map((f) => f.name);
  for (const k of keys) if (!allowed.includes(k)) fail('unsupported_action', `Unsupported action field "${k}". Allowed: ${allowed.join(', ')}.`);
  const out = {};
  for (const f of space.fields) {
    const v = action[f.name];
    if (v === undefined) fail('invalid_action', `Missing action field "${f.name}".`);
    if (f.type === 'integer') {
      if (typeof v !== 'number' || !isInt(v)) fail('invalid_number', `${f.name} must be a whole number${f.unit ? ` of ${f.unit}` : ''}.`);
      if (v < f.min || v > f.max) fail('out_of_range', `${f.name} must be between ${f.min} and ${f.max}${f.unit ? ` ${f.unit}` : ''}.`);
    } else if (f.type === 'enum') {
      if (!f.values.includes(v)) fail('unsupported_action', `${f.name} must be one of ${f.values.join(', ')}.`);
    } else fail('unsupported_action', `Unknown action field type ${f.type}.`);
    out[f.name] = v;
  }
  return out;
}

/** Actor provenance. Imported or bridge actors are self-reported: nothing here verifies who chose the actions. */
export function checkActor(actor, { imported = false } = {}) {
  if (!actor || typeof actor !== 'object') fail('invalid_actor', 'Missing actor.');
  if (!ACTOR_TYPES.includes(actor.type)) fail('invalid_actor', `Actor type must be one of ${ACTOR_TYPES.join(', ')}.`);
  for (const k of ['name', 'version']) if (typeof actor[k] !== 'string' || !actor[k].trim() || actor[k].length > 80) fail('invalid_actor', `Actor ${k} must be a short text.`);
  if (actor.config !== undefined && (typeof actor.config !== 'object' || canonical(actor.config).length > 2000)) fail('invalid_actor', 'Actor config must be a small object.');
  for (const k of ['prompt', 'reasoning', 'apiKey', 'credentials', 'email']) if (k in actor) fail('private_field', `Actor field "${k}" is not recorded: no prompts, reasoning, credentials or personal data.`);
  const identity = imported || actor.type === 'model-recorded' || actor.type === 'model-live' ? 'self-reported' : actor.identity === 'built-in' ? 'built-in' : 'self-reported';
  return { type: actor.type, name: actor.name.trim(), version: actor.version.trim(), config: actor.config ?? {}, identity, ...(actor.source ? { source: String(actor.source).slice(0, 300) } : {}) };
}

/** Make a task revision: the id covers every rule and input, so a change makes a new revision. */
export function makeTask(adapter, spec) {
  const body = adapter.normaliseTask(spec);
  const content = { schema: SCHEMA, schemaVersion: SCHEMA_VERSION, kind: 'task', template: adapter.id, templateVersion: adapter.version, ...body };
  return { id: idFor('task', content), ...content };
}

export function checkTask(adapter, task) {
  if (!task || task.kind !== 'task' || task.schema !== SCHEMA) fail('invalid_task', 'Not a Robot Agent Lab task.');
  if (task.schemaVersion !== SCHEMA_VERSION) fail('version_mismatch', `Task schema ${task.schemaVersion} is not ${SCHEMA_VERSION}.`);
  if (task.template !== adapter.id || task.templateVersion !== adapter.version) fail('version_mismatch', `Task template ${task.template} ${task.templateVersion} does not match adapter ${adapter.id} ${adapter.version}.`);
  const { id, ...content } = task;
  const rebuilt = makeTask(adapter, content);
  if (rebuilt.id !== id) fail('stale_task', 'The task id does not match its rules and inputs. A changed task is a new revision.');
  return rebuilt;
}

const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());

/**
 * One episode: one fixed task revision, one actor, a bounded attempt budget. Each trial is a fresh reset.
 * `engine.run(inputs, {signal})` returns the engine record; the adapter grades it. Hidden case inputs are never
 * placed in an observation; `reveal()` exposes them only after the episode has ended.
 */
export function createEpisode({ adapter, task, actor, engine, clock = now, createdAt = null }) {
  const t = checkTask(adapter, task);
  const who = checkActor(actor);
  const started = clock();
  const state = { decisions: [], attempts: [], status: null, ended: false, report: null, token: 0, interrupted: null, wallMs: 0, simS: 0 };
  let controller = null;
  const episode = {
    task: t, actor: who,
    get ended() { return state.ended; },
    observe() {
      if (state.ended) fail('episode_ended', 'The episode has ended.');
      return adapter.observe(t, state.attempts.map((a) => adapter.visibleAttempt(a)), { attemptsLeft: t.budget.attempts - state.attempts.length });
    },
    async act(rawAction, { index } = {}) {
      if (state.ended) fail('episode_ended', 'The episode has ended.');
      if (controller) fail('busy', 'A trial is already running.');
      const expected = state.attempts.length;
      if (index !== undefined && index !== expected) fail(index < expected ? 'duplicate_action' : 'out_of_order', `Action index ${index} received; the next attempt is ${expected}.`);
      if (expected >= t.budget.attempts) fail('budget_exhausted', `The budget of ${t.budget.attempts} attempts is used.`);
      const action = checkAction(t.actionSpace, rawAction);
      // Some templates constrain a decision by what came before (an evidence item once, in order).
      adapter.checkDecision?.(t, action, state.attempts);
      const observation = episode.observe();
      state.decisions.push({ index: expected, atMs: Math.round(clock() - started), observationDigest: digest(canonical(observation)), action });
      const token = ++state.token;
      controller = typeof AbortController !== 'undefined' ? new AbortController() : { signal: { aborted: false }, abort() { this.signal.aborted = true; } };
      const inputs = adapter.inputs(t, action);
      const t0 = clock();
      let record;
      try { record = await engine.run(inputs, { signal: controller.signal }); }
      catch (error) {
        controller = null;
        if (token !== state.token || error?.name === 'AbortError') fail('interrupted', 'The trial was cancelled.');
        state.decisions.pop();
        throw error;
      }
      controller = null;
      if (token !== state.token) fail('interrupted', 'A late result was discarded.');
      const elapsed = clock() - t0;
      state.wallMs += elapsed; state.simS += adapter.simSeconds(t, record);
      const graded = adapter.grade(t, inputs, record);
      const attempt = { index: expected, action, inputs, measurements: graded.measurements, verdict: graded.verdict, engine: graded.engine, wallMs: Math.round(elapsed) };
      state.attempts.push(attempt);
      return { attempt: adapter.visibleAttempt(attempt), record, observation: state.attempts.length < t.budget.attempts ? episode.observe() : null };
    },
    cancel() { state.token++; controller?.abort(); controller = null; if (!state.ended) { state.interrupted = 'cancelled'; } },
    finish(report = {}) {
      if (state.ended) fail('episode_ended', 'The episode has ended.');
      const status = state.interrupted ? 'interrupted' : 'completed';
      state.report = adapter.checkReport ? adapter.checkReport(t, report, state.attempts) : null;
      state.status = status; state.ended = true;
      return episode.record();
    },
    reveal() { if (!state.ended) fail('not_ended', 'Hidden case inputs are revealed only after the episode.'); return adapter.hidden(t); },
    record() {
      const outcome = adapter.outcome(t, state.attempts, state.report);
      const body = {
        schema: SCHEMA, schemaVersion: SCHEMA_VERSION, kind: 'episode', taskId: t.id, task: state.ended ? t : sealed(t),
        adapter: { id: adapter.id, version: adapter.version }, engine: engine.describe(),
        actor: who, budget: t.budget, decisions: state.decisions, attempts: state.ended ? state.attempts : state.attempts.map(({ inputs, ...visible }) => visible),
        status: state.ended ? state.status : 'interrupted', report: state.report, outcome,
        revealed: state.ended ? adapter.hidden(t) : null,
        timings: { wallMs: Math.round(clock() - started), engineWallMs: Math.round(state.wallMs), simulatedS: Number(state.simS.toFixed(6)) },
        createdAt,
      };
      return { id: idFor('ep', { taskId: t.id, actor: who, decisions: state.decisions.map((d) => [d.index, d.action]), createdAt }), ...body };
    },
  };
  return episode;
}

/** Before the end, hidden case inputs and the seed that derives them are withheld from any record. */
const sealed = (t) => ({ ...t, seed: t.seed === null ? null : 'hidden', hidden: Object.fromEntries(Object.keys(t.hidden ?? {}).map((k) => [k, k === 'appliesTo' ? t.hidden[k] : 'hidden'])) });

/** Run a scripted strategy (rule or recorded decisions) through an episode. The strategy sees observations only. */
export async function runStrategy({ adapter, task, strategy, engine, signal, onAttempt, clock, createdAt = null }) {
  const ep = createEpisode({ adapter, task, actor: strategy.actor, engine, clock, createdAt });
  const memory = strategy.start ? strategy.start() : {};
  while (true) {
    if (signal?.aborted) { ep.cancel(); break; }
    const observation = ep.observe();
    if (observation.budget.attemptsLeft <= 0) break;
    const action = strategy.choose(observation, memory);
    if (action == null) break;
    const result = await ep.act(action, { index: observation.history.length });
    onAttempt?.(result.attempt);
  }
  // The strategy sees its final observation (with every revealed item) before it reports.
  return ep.finish(strategy.report?.(memory, ep.observe()) ?? {});
}

/**
 * Validate an imported episode: size, schema, versions, task revision, ordered in-range decisions, then recompute
 * every attempt with the trusted engine and compare. Returns { status, episode, problems }.
 */
export async function verifyEpisode(text, { adapters, engines, bytes }) {
  const size = bytes ?? (typeof text === 'string' ? new TextEncoder().encode(text).length : 0);
  if (size > MAX_IMPORT_BYTES) fail('too_large', `The file is ${size} bytes; the limit is ${MAX_IMPORT_BYTES}.`);
  let ep;
  try { ep = typeof text === 'string' ? JSON.parse(text) : text; } catch { fail('invalid_json', 'The file is not valid JSON.'); }
  if (ep?.schema !== SCHEMA || ep.kind !== 'episode') fail('invalid_episode', 'Not a Robot Agent Lab episode.');
  if (ep.schemaVersion !== SCHEMA_VERSION) fail('version_mismatch', `Episode schema ${ep.schemaVersion} is not ${SCHEMA_VERSION}.`);
  const adapter = adapters[ep.adapter?.id];
  if (!adapter || ep.adapter.version !== adapter.version) fail('version_mismatch', `Adapter ${ep.adapter?.id} ${ep.adapter?.version} is not supported here.`);
  const task = checkTask(adapter, ep.task);
  if (ep.taskId !== task.id) fail('stale_task', 'The episode refers to another task revision.');
  const engine = engines[adapter.id];
  const engineNow = engine.describe();
  if (ep.engine?.build !== engineNow.build) fail('engine_mismatch', `Recorded with ${ep.engine?.build}; this page runs ${engineNow.build}.`);
  const actor = checkActor(ep.actor, { imported: true });
  if (!Array.isArray(ep.attempts) || !Array.isArray(ep.decisions)) fail('invalid_episode', 'Missing attempts or decisions.');
  if (ep.attempts.length > task.budget.attempts) fail('budget_exhausted', 'More attempts than the budget allows.');
  if (ep.decisions.length !== ep.attempts.length) fail('invalid_episode', 'Every decision must have exactly one attempt.');
  const replay = createEpisode({ adapter, task, actor, engine });
  const problems = [];
  for (const [i, a] of ep.attempts.entries()) {
    if (a.index !== i || ep.decisions[i]?.index !== i) fail(a.index < i ? 'duplicate_action' : 'out_of_order', `Attempt ${i} is out of order or duplicated.`);
    if (canonical(ep.decisions[i].action) !== canonical(a.action)) fail('invalid_episode', `Decision ${i} and attempt ${i} disagree.`);
    await replay.act(a.action, { index: i });
    const recomputed = replay.record().attempts[i];
    const diff = adapter.compareMeasurements(recomputed.measurements, a.measurements);
    if (diff) problems.push(`Attempt ${i + 1}: ${diff}`);
    if (canonical(recomputed.verdict) !== canonical(a.verdict)) problems.push(`Attempt ${i + 1}: the recorded verdict differs from the recomputed one.`);
  }
  const rec = replay.finish(ep.report ?? {});
  const status = problems.length ? 'invalid' : (ep.status === 'completed' ? 'completed' : ep.status);
  return { status, problems, episode: { ...rec, id: ep.id, createdAt: ep.createdAt ?? null, actor, status, importedFrom: ep.id, recomputed: true } };
}

/** Paired comparison of compatible episodes from different actors over the same task revisions. */
export function comparePaired(adapter, aEpisodes, bEpisodes) {
  const byTask = (list) => new Map(list.map((e) => [e.taskId, e]));
  const A = byTask(aEpisodes), B = byTask(bEpisodes);
  const ids = [...new Set([...A.keys(), ...B.keys()])].sort();
  const rows = ids.map((taskId) => {
    const a = A.get(taskId), b = B.get(taskId);
    const row = { taskId, caseId: (a ?? b).task.caseId ?? null, a: a ? a.outcome : null, b: b ? b.outcome : null, complete: Boolean(a && b) };
    if (row.complete) row.difference = adapter.pairDifference(a.outcome, b.outcome);
    return row;
  });
  return { schema: SCHEMA, schemaVersion: SCHEMA_VERSION, kind: 'comparison', adapter: { id: adapter.id, version: adapter.version }, rows, incomplete: rows.filter((r) => !r.complete).map((r) => r.taskId) };
}

/** Spreadsheet-safe CSV: quotes every text cell and neutralises formula prefixes. */
export function csvCell(v) {
  if (v === null || v === undefined) return '';
  if (typeof v === 'number') return Number.isFinite(v) ? String(v) : '';
  let s = String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return `"${s.replace(/"/g, '""')}"`;
}
export const csv = (header, rows) => [header.map(csvCell).join(','), ...rows.map((r) => r.map(csvCell).join(','))].join('\r\n') + '\r\n';
