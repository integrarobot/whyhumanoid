#!/usr/bin/env node
// Robot Agent Lab, G1 delivery inspection cases (WH-RAL-20261229). Fresh MuJoCo runs through the unchanged Humanoid
// Skills simulation and full-step evaluator, one child process per run, turned into staged inspection evidence.
//
//   node --no-warnings tools/robot-agent-lab-g1.mjs paired [--check]      the two paired runs (about a minute)
//   node --no-warnings tools/robot-agent-lab-g1.mjs batch [--concurrency 3] recompute the 100-run acceptance batch
//   node --no-warnings tools/robot-agent-lab-g1.mjs validate               validate the stored batch files (fast)
//   node --no-warnings tools/robot-agent-lab-g1.mjs case '<json {inputs,target}>'
import { readFileSync, writeFileSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import os from 'node:os';

const root = new URL('../', import.meta.url);
const here = fileURLToPath(import.meta.url);
const read = (p) => readFileSync(new URL(p, root), 'utf8');
const core = await import(new URL('simulators/assets/humanoid-skills-core.js', root));
const { evidenceFromRun, EVIDENCE_VERSION } = await import(new URL('simulators/assets/robot-agent-lab/g1-evidence.js', root));

export const PAIRED_FIXTURE = 'simulators/assets/robot-agent-lab/fixtures/g1-delivery.json';
export const BATCH_EVIDENCE = 'simulators/assets/robot-agent-lab/fixtures/g1-batch-evidence.json';
export const HSL_BATCH = 'ops/simulators/humanoid-skills/batches/acceptance-seed20261218-code-44921a4a.json';
export const PAIRED_INPUTS = Object.freeze({ offsetXcm: -5, offsetYcm: 0, massKg: 0.6, friction: 0.6 });
export const PAIRED_TARGETS = Object.freeze({ original: {}, shifted: { centerXm: -0.85 } });

/** The Humanoid Skills provenance, recomputed from the files it lists, so a stale file cannot be quoted. */
export function hslProvenance() {
  const p = JSON.parse(read('simulators/assets/humanoid-skills/provenance.json'));
  const sha = (path) => createHash('sha256').update(readFileSync(new URL(path, root))).digest('hex');
  for (const [k, list] of Object.entries(p.files)) {
    const now = list.map((f) => ({ path: f.path, sha256: sha(f.path) }));
    if (now.some((f, i) => f.sha256 !== list[i].sha256)) throw new Error(`Humanoid Skills ${k} files changed since provenance.json; run its provenance step first.`);
    const group = createHash('sha256').update(now.map((f) => `${f.path}:${f.sha256}`).join('\n')).digest('hex');
    if (group !== p[`${k}Sha256`]) throw new Error(`Humanoid Skills ${k} hash disagrees with provenance.json.`);
  }
  return { coreVersion: p.coreVersion, modelSha256: p.modelSha256, policySha256: p.policySha256, engineSha256: p.engineSha256, codeSha256: p.codeSha256, source: p.source };
}
export const engineBuild = (prov) => `MuJoCo ${core.ENGINE_VERSION} · humanoid-skills code ${prov.codeSha256.slice(0, 8)} · evidence ${EVIDENCE_VERSION}`;

const fetchAsset = async (url) => { const u = new URL(url, 'https://local.invalid'); return new Response(readFileSync(u.protocol === 'file:' ? u : new URL(u.pathname.slice(1), root))); };
async function runCase(spec) {
  const { createSkillRun } = await import(new URL('simulators/assets/humanoid-skills-sim.js', root));
  const t0 = performance.now();
  const run = await createSkillRun({ inputs: spec.inputs, target: spec.target, fetchAsset, recordTrace: true });
  try {
    while (!run.advance(500).done) { /* every step scored */ }
    const r = run.result();
    return { inputs: r.inputs, target: r.target, outcome: r.outcome, evidence: evidenceFromRun(r), engine: run.provenance().engine, simulateMs: Math.round(performance.now() - t0) };
  } finally { run.dispose(); }
}
function child(spec, timeoutMs = 300000) {
  return new Promise((resolve) => {
    const p = spawn(process.execPath, ['--no-warnings', here, 'case', JSON.stringify(spec)], { stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '', err = '';
    const timer = setTimeout(() => p.kill('SIGKILL'), timeoutMs);
    p.stdout.on('data', (d) => { out += d; }); p.stderr.on('data', (d) => { err += d; });
    p.on('close', (code) => {
      clearTimeout(timer);
      if (code !== 0) return resolve({ status: 'error', reason: err.trim().split('\n').at(-1) || `exit ${code}` });
      try { resolve(JSON.parse(out.trim().split('\n').at(-1))); } catch { resolve({ status: 'error', reason: 'unreadable child output' }); }
    });
  });
}
async function pool(items, n, fn, onDone = () => {}) {
  const out = new Array(items.length); let next = 0;
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => { while (next < items.length) { const i = next++; out[i] = await fn(items[i], i); onDone(out[i], i); } }));
  return out;
}
const sha256 = (s) => createHash('sha256').update(s).digest('hex');
const serialise = (v) => `${JSON.stringify(v)}\n`;

export async function buildPaired() {
  const prov = hslProvenance();
  const [original, shifted] = await pool(Object.values(PAIRED_TARGETS), 2, (target) => child({ inputs: PAIRED_INPUTS, target }));
  for (const r of [original, shifted]) if (r.status === 'error') throw new Error(`A paired run failed: ${r.reason}`);
  const strip = ({ simulateMs, ...rest }) => rest;
  return {
    schema: 'whyhumanoid.robot-agent-lab', schemaVersion: '1.0.0', kind: 'g1-cases',
    provenance: { ...prov, engineBuild: engineBuild(prov), engine: original.engine, timestepS: core.TIMESTEP_S, durationS: core.DURATION_S, sampleHz: core.SAMPLE_HZ, generator: 'node --no-warnings tools/robot-agent-lab-g1.mjs paired' },
    note: 'Two fresh runs with the same inputs; only the delivery zone differs. The zone is part of the test, not of the policy.',
    cases: { original: strip(original), shifted: strip(shifted) },
  };
}

/** Pickup-only rule decisions need only pickup measurements, which the stored batch rows carry. */
export function validateStoredBatch() {
  const text = read(HSL_BATCH);
  const prov = hslProvenance();
  const batch = core.readExport(text, { expect: core.BATCH_SCHEMA, provenance: { ...prov, engineVersion: core.ENGINE_VERSION } });
  const counts = core.batchCounts(batch.rows, batch.requested);
  if (core.stableStringify(counts) !== core.stableStringify(batch.counts)) throw new Error('Stored batch counts disagree with its rows.');
  const plan = core.sampleBatch({ seed: batch.seed, count: batch.requested, ranges: batch.ranges });
  for (const row of batch.rows) if (core.stableStringify(core.normalizeInputs(plan.cases[row.index].inputs)) !== core.stableStringify(row.inputs)) throw new Error(`Row ${row.index} inputs are not the seeded sample.`);
  return { batch, counts, sha256: sha256(text) };
}

// The 10 Hz top-view path is drawn only for the paired runs; batch rows keep every measurement but not the path.
const withoutView = ({ view, ...rest }) => rest;

async function buildBatchEvidence(concurrency) {
  const { batch, sha256: fileSha } = validateStoredBatch();
  const prov = hslProvenance();
  const specs = batch.rows.map((row) => ({ index: row.index, inputs: row.inputs, target: {} }));
  const t0 = Date.now();
  const rows = await pool(specs, concurrency, (s) => child({ inputs: s.inputs, target: s.target }), (r, i) => console.error(`${i + 1}/${specs.length} #${specs[i].index}: ${r.status === 'error' ? `error ${r.reason}` : `pickup ${r.outcome.pickup.passed} delivered ${r.outcome.delivery.passed}`}`));
  const mismatches = [];
  const out = rows.map((r, i) => {
    const stored = batch.rows[i];
    if (r.status === 'error') { mismatches.push({ index: stored.index, reason: r.reason }); return { index: stored.index, status: 'error', reason: r.reason }; }
    const same = r.outcome.pickup.passed === stored.pickup && r.outcome.delivery.passed === stored.delivered && core.stableStringify(r.outcome.final.boxPosition) === core.stableStringify(stored.finalBox) && r.outcome.transport.releaseAtS === stored.releaseAtS;
    if (!same) mismatches.push({ index: stored.index, reason: 'fresh outcome differs from the stored row' });
    return { index: stored.index, inputs: r.inputs, evidence: withoutView(r.evidence) };
  });
  return {
    schema: 'whyhumanoid.robot-agent-lab', schemaVersion: '1.0.0', kind: 'g1-batch-evidence',
    provenance: { ...prov, engineBuild: engineBuild(prov), generator: `node --no-warnings tools/robot-agent-lab-g1.mjs batch --concurrency ${concurrency}` },
    source: { file: HSL_BATCH, sha256: fileSha, seed: batch.seed, ranges: batch.ranges, requested: batch.requested, counts: batch.counts },
    recomputed: { rows: out.length, mismatches, wallMinutes: null },
    rows: out, wallMs: Date.now() - t0,
  };
}

const [command] = process.argv.slice(2);
const opt = (name, d) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? process.argv[i + 1] : d; };
if (command === 'case') {
  process.stdout.write(`${JSON.stringify(await runCase(JSON.parse(process.argv[3])))}\n`);
} else if (command === 'paired') {
  const t0 = Date.now();
  const fx = await buildPaired();
  const text = serialise(fx), file = new URL(PAIRED_FIXTURE, root);
  const { original: o, shifted: s } = fx.cases;
  console.log(`Paired runs in ${Math.round((Date.now() - t0) / 1000)} s (not stored). Same physics: ${o.evidence.traceDigest === s.evidence.traceDigest}. Delivered: original ${o.outcome.delivery.passed}, shifted ${s.outcome.delivery.passed}. Shifted smallest margin ${s.evidence.stages.footprint.smallestMarginM} m at ${s.evidence.stages.footprint.smallestMarginAtS} s; evaluator ${JSON.stringify(s.outcome.delivery.criteria?.inZone)}.`);
  if (process.argv.includes('--check')) {
    if (read(PAIRED_FIXTURE) !== text) { console.error(`${PAIRED_FIXTURE} differs from a fresh computation.`); process.exit(1); }
    console.log(`${PAIRED_FIXTURE} matches a fresh computation (sha256 ${sha256(text).slice(0, 16)}).`);
  } else { writeFileSync(file, text); console.log(`Wrote ${PAIRED_FIXTURE} (sha256 ${sha256(text).slice(0, 16)}, ${text.length} bytes).`); }
} else if (command === 'batch') {
  const fx = await buildBatchEvidence(Number(opt('concurrency', Math.max(1, Math.min(3, os.cpus().length)))));
  fx.recomputed.wallMinutes = Math.round(fx.wallMs / 6000) / 10; delete fx.wallMs;
  const text = serialise(fx);
  writeFileSync(new URL(BATCH_EVIDENCE, root), text);
  console.log(`Wrote ${BATCH_EVIDENCE} (sha256 ${sha256(text).slice(0, 16)}). Mismatches with the stored batch: ${fx.recomputed.mismatches.length}. Wall ${fx.recomputed.wallMinutes} min.`);
} else if (command === 'batch-sample') {
  // Recomputes chosen rows of the stored batch evidence (default: first, middle and last) and compares them exactly.
  const stored = JSON.parse(read(BATCH_EVIDENCE));
  const { batch } = validateStoredBatch();
  if (stored.source.sha256 !== sha256(read(HSL_BATCH)) || stored.provenance.codeSha256 !== hslProvenance().codeSha256) { console.error('Batch evidence was recorded from another batch file or Humanoid Skills build.'); process.exit(1); }
  const pick = opt('rows', '0,50,99').split(',').map(Number);
  let bad = 0;
  for (const i of pick) {
    const row = stored.rows.find((r) => r.index === i), src = batch.rows.find((r) => r.index === i);
    if (!row || !src) { console.error(`Row ${i} not found.`); process.exit(1); }
    const r = await child({ inputs: src.inputs, target: {} });
    const same = r.status !== 'error' && serialise(withoutView(r.evidence)) === serialise(row.evidence);
    console.log(`Row ${i}: ${same ? 'identical' : 'DIFFERS'} (pickup ${r.outcome?.pickup.passed}, delivered ${r.outcome?.delivery.passed}).`);
    if (!same) bad++;
  }
  if (bad) process.exit(1);
} else if (command === 'validate') {
  const { counts, sha256: s } = validateStoredBatch();
  console.log(`Stored batch valid (sha256 ${s.slice(0, 16)}): ${counts.scored} scored, ${counts.pickupPassed} pickups, ${counts.delivered} delivered.`);
} else if (command) { console.error('Usage: robot-agent-lab-g1.mjs paired|batch|validate|case'); process.exit(2); }
