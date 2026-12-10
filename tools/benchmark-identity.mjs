#!/usr/bin/env node
// Robotics Evaluation Atlas, phase 1 of the evidence layer (Javier, 10 Dec 2026): model identity and evidence grades.
// Contract: ops/benchmarks/identity-contract.md.
//
// Source of truth: tools/benchmark-identity.json, a reviewed registry that
//   - maps model names exactly as each source writes them (benchmark_id + model) to a checkpoint, a model and a family;
//   - records, per source (benchmark_id + source URL prefix), who reported the results and under what independence.
// It adds no result values and no new facts: every alias must name an existing Atlas result, and every result must be
// covered by exactly one reporter rule. A name that is not mapped stays unresolved and is listed as such.
//
//   node --no-warnings tools/benchmark-identity.mjs           write data/benchmarks/identity.json
//   node --no-warnings tools/benchmark-identity.mjs --check   fail if the registry is invalid or the export is out of date

import { readFileSync, writeFileSync, realpathSync } from 'node:fs';
import { PUBLIC_TEXT_RULES } from '../server/src/public/text.js';

const root = new URL('../', import.meta.url);
const read = (p) => JSON.parse(readFileSync(new URL(p, root), 'utf8'));
export const REGISTRY = 'tools/benchmark-identity.json';
export const ATLAS = 'data/benchmarks/atlas.json';
export const OUT = 'data/benchmarks/identity.json';
export const CONTRACT = 'benchmark-identity/1';

export const FAMILY_KINDS = ['vla_policy', 'generalist_policy', 'policy_method', 'language_model_agent', 'world_action_model', 'reward_model', 'other'];
export const ADAPTATIONS = ['api_model', 'fine_tuned', 'trained_per_benchmark', 'zero_shot', 'not_stated'];
export const ALIAS_BASES = ['same_label', 'label_variant', 'source_description'];
export const ROLES = ['method_authors', 'leaderboard_submissions', 'benchmark_authors', 'central_evaluator', 'independent_replication', 'not_reviewed'];
export const MIN_TRIALS_E4 = 30;

export const GRADES = [
  { id: 'E1', label: 'Self-reported', definition: 'Published by the authors of a method or model that the same source evaluates, or entered on a leaderboard by the team that built the model.' },
  { id: 'E2', label: 'Benchmark-reported', definition: 'Published by the benchmark authors, or by an evaluator whose independence from the evaluated models is not established.' },
  { id: 'E3', label: 'Central evaluation', definition: 'Run by one evaluator, under one published protocol, for every model in the source, with no model of its own in that benchmark.' },
  { id: 'E4', label: 'Central evaluation with trial records', definition: `E3, plus per-trial records published by the evaluator and at least ${MIN_TRIALS_E4} evaluations behind the result.` },
  { id: 'E5', label: 'Independent replication', definition: 'Reproduced by a separate party under the same protocol. No result has this grade yet.' },
];

const ID = { family: /^mf_[a-z0-9_]+$/, model: /^md_[a-z0-9_]+$/, checkpoint: /^ck_[a-z0-9_]+$/, reporter: /^rp_[a-z0-9_]+$/ };
const text = (v) => typeof v === 'string' && v.trim() === v && v.length > 0;

function textProblems(where, value) {
  const out = [];
  for (const [label, re] of PUBLIC_TEXT_RULES) if (typeof value === 'string' && re.test(value)) out.push(`${where}: ${label}`);
  return out;
}

export function reporterFor(registry, r) {
  return registry.reporters.filter((p) => p.benchmark_id === r.benchmark_id
    && (r.source_url ?? '').startsWith(p.source_url_prefix)
    && (!p.model_configuration_includes || (r.model_configuration ?? '').includes(p.model_configuration_includes))
    && (!p.model_configuration_excludes || !(r.model_configuration ?? '').includes(p.model_configuration_excludes)));
}

export function gradeFor(reporter, result) {
  switch (reporter.role) {
    case 'not_reviewed': return { grade: null, reason: 'reporter_not_reviewed' };
    case 'method_authors': return { grade: 'E1', reason: 'reported_by_method_authors' };
    case 'leaderboard_submissions': return { grade: 'E1', reason: 'entered_by_model_team' };
    case 'benchmark_authors': return { grade: 'E2', reason: 'reported_by_benchmark_authors' };
    case 'independent_replication': return { grade: 'E5', reason: 'independent_replication' };
    case 'central_evaluator': {
      if (reporter.conflict_of_interest === true) return { grade: 'E2', reason: 'evaluator_has_interest' };
      if (reporter.conflict_of_interest !== false) return { grade: 'E2', reason: 'evaluator_independence_not_reviewed' };
      if (reporter.per_trial_records === true && Number.isFinite(result.n_evals) && result.n_evals >= MIN_TRIALS_E4) return { grade: 'E4', reason: 'central_with_trial_records' };
      return { grade: 'E3', reason: 'central_evaluation' };
    }
    default: return { grade: null, reason: 'unknown_role' };
  }
}

export function validateRegistry(reg, atlas) {
  const p = [];
  if (reg.contract !== CONTRACT) p.push(`contract must be ${CONTRACT}`);
  for (const k of ['reviewed_by', 'reviewed_at', 'review_status']) if (!text(reg[k])) p.push(`${k} missing`);
  if (!['proposed', 'reviewed'].includes(reg.review_status)) p.push('review_status must be proposed or reviewed');
  const results = atlas.results;
  const benchmarks = new Set(atlas.benchmarks.map((b) => b.benchmark_id ?? b.id));
  const names = new Set(results.map((r) => `${r.benchmark_id}\u0000${r.model}`));
  const seen = new Set();
  const uniq = (kind, id, where) => { if (!ID[kind].test(id ?? '')) p.push(`${where}: invalid ${kind} id ${id}`); if (seen.has(id)) p.push(`${where}: duplicate id ${id}`); seen.add(id); };
  const fam = new Set(); const mod = new Set();
  for (const [i, f] of (reg.families ?? []).entries()) {
    uniq('family', f.id, `families[${i}]`); fam.add(f.id);
    if (!text(f.name)) p.push(`families[${i}]: name missing`);
    if (!FAMILY_KINDS.includes(f.kind)) p.push(`families[${i}]: kind ${f.kind}`);
    p.push(...textProblems(`families[${i}].name`, f.name));
  }
  for (const [i, m] of (reg.models ?? []).entries()) {
    uniq('model', m.id, `models[${i}]`); mod.add(m.id);
    if (!fam.has(m.family_id)) p.push(`models[${i}]: unknown family ${m.family_id}`);
    if (!text(m.name)) p.push(`models[${i}]: name missing`);
    p.push(...textProblems(`models[${i}].name`, m.name));
  }
  const aliasOwner = new Map(); const usedModels = new Set(); const usedFamilies = new Set();
  for (const [i, c] of (reg.checkpoints ?? []).entries()) {
    const w = `checkpoints[${i}]`;
    uniq('checkpoint', c.id, w);
    if (!mod.has(c.model_id)) p.push(`${w}: unknown model ${c.model_id}`); else usedModels.add(c.model_id);
    if (!text(c.label)) p.push(`${w}: label missing`);
    if (!ADAPTATIONS.includes(c.adaptation)) p.push(`${w}: adaptation ${c.adaptation}`);
    p.push(...textProblems(`${w}.label`, c.label));
    if (!Array.isArray(c.aliases) || !c.aliases.length) p.push(`${w}: aliases missing`);
    for (const [j, a] of (c.aliases ?? []).entries()) {
      const key = `${a.benchmark_id}\u0000${a.model}`;
      if (!benchmarks.has(a.benchmark_id)) p.push(`${w}.aliases[${j}]: unknown benchmark ${a.benchmark_id}`);
      if (!names.has(key)) p.push(`${w}.aliases[${j}]: no Atlas result for ${a.benchmark_id} / ${a.model}`);
      if (!ALIAS_BASES.includes(a.basis)) p.push(`${w}.aliases[${j}]: basis ${a.basis}`);
      if (aliasOwner.has(key)) p.push(`${w}.aliases[${j}]: ${a.benchmark_id} / ${a.model} already mapped to ${aliasOwner.get(key)}`);
      aliasOwner.set(key, c.id);
    }
  }
  for (const m of reg.models ?? []) { if (!usedModels.has(m.id)) p.push(`model ${m.id} has no checkpoint`); else usedFamilies.add(m.family_id); }
  for (const f of reg.families ?? []) if (!usedFamilies.has(f.id)) p.push(`family ${f.id} has no model`);
  for (const [i, r] of (reg.reporters ?? []).entries()) {
    const w = `reporters[${i}]`;
    uniq('reporter', r.id, w);
    if (!benchmarks.has(r.benchmark_id)) p.push(`${w}: unknown benchmark ${r.benchmark_id}`);
    if (!/^https:\/\/[^\s@]+$/.test(r.source_url_prefix ?? '')) p.push(`${w}: source_url_prefix must be https without credentials`);
    if (!ROLES.includes(r.role)) p.push(`${w}: role ${r.role}`);
    for (const k of ['conflict_of_interest', 'model_verifiable', 'per_trial_records']) if (![true, false, null].includes(r[k])) p.push(`${w}: ${k} must be true, false or null`);
    if (r.role !== 'central_evaluator' && r.conflict_of_interest === false) p.push(`${w}: conflict_of_interest false applies only to a central evaluator`);
    for (const k of ['evaluator', 'basis']) { if (!text(r[k])) p.push(`${w}: ${k} missing`); p.push(...textProblems(`${w}.${k}`, r[k])); }
    for (const k of ['model_configuration_includes', 'model_configuration_excludes']) if (r[k] !== null && !text(r[k])) p.push(`${w}: ${k} must be text or null`);
  }
  const unused = new Set((reg.reporters ?? []).map((r) => r.id));
  for (const r of results) {
    const m = reporterFor(reg, r);
    if (m.length !== 1) p.push(`result ${r.id}: matched by ${m.length} reporter rules (${m.map((x) => x.id).join(', ') || 'none'})`);
    for (const x of m) unused.delete(x.id);
  }
  for (const id of unused) p.push(`reporter ${id} matches no result`);
  return p;
}

export function buildIdentity(reg, atlas) {
  const problems = validateRegistry(reg, atlas);
  if (problems.length) return { problems, out: null };
  const alias = new Map();
  for (const c of reg.checkpoints) for (const a of c.aliases) alias.set(`${a.benchmark_id}\u0000${a.model}`, c.id);
  const byGrade = Object.fromEntries([...GRADES.map((g) => [g.id, 0]), ['not_graded', 0]]);
  const unresolved = new Map();
  let resolved = 0;
  const results = atlas.results.map((r) => {
    const checkpoint_id = alias.get(`${r.benchmark_id}\u0000${r.model}`) ?? null;
    const [rep] = reporterFor(reg, r);
    const { grade, reason } = gradeFor(rep, r);
    byGrade[grade ?? 'not_graded'] += 1;
    if (checkpoint_id) resolved += 1;
    else { const k = `${r.benchmark_id}\u0000${r.model}`; unresolved.set(k, (unresolved.get(k) ?? 0) + 1); }
    return { id: r.id, checkpoint_id, reporter_id: rep.id, grade, grade_reason: reason };
  });
  const atlasNames = new Set(atlas.results.map((r) => `${r.benchmark_id}\u0000${r.model}`));
  const out = {
    title: 'Robotics Evaluation Atlas: model identity and evidence grades',
    note: 'Maps each model name, exactly as its source writes it, to a reviewed checkpoint, model and family, and records who reported each result. A grade describes who ran and reported an evaluation; it is not a measure of the model. Unmapped names stay unresolved.',
    contract: CONTRACT,
    review: { reviewed_by: reg.reviewed_by, reviewed_at: reg.reviewed_at, status: reg.review_status },
    atlas_snapshot: atlas.snapshot ?? null,
    grades: [...GRADES, { id: null, label: 'Not graded', definition: 'Who ran the evaluation has not been reviewed yet.' }],
    counts: {
      results: results.length,
      results_resolved: resolved,
      results_unresolved: results.length - resolved,
      model_names: atlasNames.size,
      model_names_resolved: alias.size,
      families: reg.families.length, models: reg.models.length, checkpoints: reg.checkpoints.length, reporters: reg.reporters.length,
      by_grade: byGrade,
    },
    families: reg.families,
    models: reg.models,
    checkpoints: reg.checkpoints,
    reporters: reg.reporters.map(({ id, benchmark_id, source_url_prefix, role, evaluator, conflict_of_interest, model_verifiable, per_trial_records, basis }) => ({ id, benchmark_id, source_url_prefix, role, evaluator, conflict_of_interest, model_verifiable, per_trial_records, basis })),
    results,
    unresolved_names: [...unresolved].map(([k, n]) => { const [benchmark_id, model] = k.split('\u0000'); return { benchmark_id, model, results: n }; })
      .sort((a, b) => b.results - a.results || a.benchmark_id.localeCompare(b.benchmark_id) || a.model.localeCompare(b.model)),
  };
  return { problems: [], out };
}

const isMain = (() => { try { return realpathSync(process.argv[1]) === realpathSync(new URL(import.meta.url)); } catch { return false; } })();
if (isMain) {
  const { problems, out } = buildIdentity(read(REGISTRY), read(ATLAS));
  if (problems.length) { console.error(problems.join('\n')); console.error(`${problems.length} problem(s)`); process.exit(1); }
  const body = `${JSON.stringify(out, null, 1)}\n`;
  const summary = `${out.counts.results_resolved}/${out.counts.results} results resolved to a checkpoint; grades ${JSON.stringify(out.counts.by_grade)}`;
  if (process.argv.includes('--check')) {
    let cur = null; try { cur = readFileSync(new URL(OUT, root), 'utf8'); } catch {}
    if (cur !== body) { console.error(`${OUT} is out of date: run node --no-warnings tools/benchmark-identity.mjs`); process.exit(1); }
    console.log(`${OUT} up to date: ${summary}`);
  } else { writeFileSync(new URL(OUT, root), body); console.log(`wrote ${OUT}: ${summary}`); }
}
