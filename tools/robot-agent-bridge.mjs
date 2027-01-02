#!/usr/bin/env node
// Robot Agent Lab offline bridge (WH-RAL-20261229). An external actor (a person, a script or a model run by its
// operator) drives one episode through JSON lines on stdin and stdout: start, observe, act, finish. Numeric or enum
// actions only. No code, shell input, model endpoints, uploads, network or robot connections; nothing here calls a
// model. Hidden case inputs stay inside this process until finish.
//
//   node --no-warnings tools/robot-agent-bridge.mjs [--out episode.json] [--seed N]   (serve one episode)
//   node --no-warnings tools/robot-agent-bridge.mjs verify episode.json               (recompute and check)
//   node --no-warnings tools/robot-agent-bridge.mjs compare a.json [b.json ...] --vs c.json [d.json ...]
//
// Example:
//   printf '%s\n' '{"op":"start","task":"grip","case":"hidden","actor":{"type":"human","name":"Me","version":"1"}}' \
//     '{"op":"act","index":0,"action":{"forceN":8}}' '{"op":"finish"}' | node --no-warnings tools/robot-agent-bridge.mjs
import { createInterface } from 'node:readline';
import { readFileSync, writeFileSync, statSync } from 'node:fs';
import { randomInt } from 'node:crypto';
import { ContractError, createEpisode, makeTask, verifyEpisode, comparePaired, checkActor, MAX_IMPORT_BYTES } from '../simulators/assets/robot-agent-lab/contract.js';
import * as grip from '../simulators/assets/robot-agent-lab/grip.js';
import { gripEngine } from './robot-agent-lab.mjs';

export const LIMITS = Object.freeze({ lineBytes: 4096, messages: 40, sessions: 1 });
const FIELDS = { start: ['op', 'task', 'case', 'actor'], observe: ['op'], act: ['op', 'index', 'action'], finish: ['op', 'report'], help: ['op'] };
const TEMPLATES = { grip: { adapter: grip.adapter } };

/** A bridge session. `handle(line)` returns one response object; it never throws. */
export function createBridge({ engine, seed = null, onFinish } = {}) {
  let episode = null, task = null, messages = 0, finished = false;
  const fail = (code, message) => { throw new ContractError(code, message); };
  // What an actor may see: the observation without ids or seeds that could reveal hidden inputs.
  const observation = () => episode.observe();
  async function dispatch(msg) {
    if (!msg || typeof msg !== 'object' || Array.isArray(msg)) fail('invalid_message', 'Each line must be one JSON object.');
    const allowed = FIELDS[msg.op];
    if (!allowed) fail('unsupported_op', `Unknown op. Use ${Object.keys(FIELDS).join(', ')}.`);
    for (const k of Object.keys(msg)) if (!allowed.includes(k)) fail('unsupported_field', `Field "${k}" is not accepted by ${msg.op}.`);
    if (msg.op === 'help') return { ok: true, op: 'help', ops: FIELDS, limits: LIMITS, templates: Object.keys(TEMPLATES), cases: ['reference', 'hidden'] };
    if (finished) fail('episode_ended', 'This bridge served one episode and has finished.');
    if (msg.op === 'start') {
      if (episode) fail('session_limit', 'One episode per bridge process.');
      const t = TEMPLATES[msg.task]; if (!t) fail('unsupported_task', 'Only the grip task is available.');
      const actor = checkActor(msg.actor, { imported: true });
      if (msg.case === 'reference') task = makeTask(grip.adapter, grip.REFERENCE);
      else if (msg.case === 'hidden') {
        const s = seed ?? randomInt(0, 2 ** 32);
        task = makeTask(grip.adapter, { ...grip.REFERENCE, title: 'Grip a cube (bridge hidden case)', caseId: 'grip-bridge-hidden', seed: s, friction: grip.sampleFriction(s) });
      } else fail('unsupported_case', 'case must be "reference" or "hidden".');
      episode = createEpisode({ adapter: t.adapter, task, actor, engine, createdAt: new Date().toISOString().slice(0, 10) });
      return { ok: true, op: 'started', observation: observation() };
    }
    if (!episode) fail('not_started', 'Send start first.');
    if (msg.op === 'observe') return { ok: true, op: 'observation', observation: observation() };
    if (msg.op === 'act') {
      if (!Number.isInteger(msg.index)) fail('invalid_action', 'index must be the whole-number attempt index.');
      const { attempt } = await episode.act(msg.action, { index: msg.index });
      return { ok: true, op: 'attempt', attempt, observation: episode.observe().budget.attemptsLeft > 0 ? observation() : null };
    }
    if (msg.op === 'finish') {
      if (msg.report !== undefined && (typeof msg.report !== 'object' || JSON.stringify(msg.report).length > 500)) fail('invalid_report', 'report must be a small object.');
      const record = episode.finish(msg.report ?? {});
      finished = true; onFinish?.(record);
      return { ok: true, op: 'finished', episode: record };
    }
  }
  return {
    async handle(line) {
      try {
        if (++messages > LIMITS.messages) fail('message_limit', `At most ${LIMITS.messages} messages per bridge.`);
        if (Buffer.byteLength(line) > LIMITS.lineBytes) fail('too_large', `A line may hold at most ${LIMITS.lineBytes} bytes.`);
        let msg; try { msg = JSON.parse(line); } catch { fail('invalid_json', 'The line is not valid JSON.'); }
        return await dispatch(msg);
      } catch (error) {
        return { ok: false, code: error.code ?? 'engine_error', message: error.message };
      }
    },
    get finished() { return finished; },
  };
}

const readEpisode = (file) => {
  const bytes = statSync(file).size;
  if (bytes > MAX_IMPORT_BYTES) throw new ContractError('too_large', `${file} is ${bytes} bytes; the limit is ${MAX_IMPORT_BYTES}.`);
  return { text: readFileSync(file, 'utf8'), bytes };
};

if (import.meta.url === `file://${process.argv[1]}`) {
  const argv = process.argv.slice(2);
  const opt = (n) => (argv.includes(n) ? argv[argv.indexOf(n) + 1] : null);
  const engine = await gripEngine();
  const ctx = { adapters: { grip: grip.adapter }, engines: { grip: engine } };
  if (argv[0] === 'verify') {
    const { text, bytes } = readEpisode(argv[1]);
    const r = await verifyEpisode(text, { ...ctx, bytes }).catch((e) => ({ status: 'invalid', problems: [`${e.code}: ${e.message}`] }));
    console.log(JSON.stringify({ file: argv[1], status: r.status, problems: r.problems, actor: r.episode?.actor ?? null, outcome: r.episode?.outcome ?? null }, null, 2));
    process.exit(r.status === 'invalid' ? 1 : 0);
  } else if (argv[0] === 'compare') {
    const split = argv.indexOf('--vs');
    if (split < 2) throw new Error('Usage: compare a.json [...] --vs b.json [...]');
    const load = async (files) => Promise.all(files.map(async (f) => { const { text, bytes } = readEpisode(f); const r = await verifyEpisode(text, { ...ctx, bytes }); if (r.status === 'invalid') throw new Error(`${f}: ${r.problems.join('; ')}`); return r.episode; }));
    console.log(JSON.stringify(comparePaired(grip.adapter, await load(argv.slice(1, split)), await load(argv.slice(split + 1))), null, 2));
  } else {
    const out = opt('--out');
    const seed = opt('--seed') === null ? null : Number(opt('--seed'));
    if (seed !== null && !(Number.isInteger(seed) && seed >= 0 && seed < 2 ** 32)) throw new Error('--seed must be a whole number from 0 to 4294967295.');
    const bridge = createBridge({ engine, seed, onFinish: (rec) => { if (out) writeFileSync(out, JSON.stringify(rec, null, 2) + '\n'); } });
    const rl = createInterface({ input: process.stdin, crlfDelay: Infinity });
    for await (const line of rl) {
      if (!line.trim()) continue;
      process.stdout.write(JSON.stringify(await bridge.handle(line)) + '\n');
      if (bridge.finished) break;
    }
    rl.close();
    process.exit(0);
  }
}
