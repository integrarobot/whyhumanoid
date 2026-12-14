// node --no-warnings --test tools/test-benchmark-identity.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildIdentity, validateRegistry, gradeFor, REGISTRY, ATLAS, OUT } from './benchmark-identity.mjs';

const root = new URL('../', import.meta.url);
const read = (p) => JSON.parse(readFileSync(new URL(p, root), 'utf8'));
const fresh = () => ({ reg: read(REGISTRY), atlas: read(ATLAS) });

test('the reviewed registry is valid and the export is current', () => {
  const { reg, atlas } = fresh();
  const { problems, out } = buildIdentity(reg, atlas);
  assert.deepEqual(problems, []);
  assert.equal(readFileSync(new URL(OUT, root), 'utf8'), `${JSON.stringify(out, null, 1)}\n`);
  assert.equal(out.results.length, atlas.results.length);
  assert.equal(out.counts.results_resolved + out.counts.results_unresolved, out.counts.results);
});

test('export carries no result values and only Atlas ids', () => {
  const { reg, atlas } = fresh();
  const { out } = buildIdentity(reg, atlas);
  const ids = new Set(atlas.results.map((r) => r.id));
  for (const r of out.results) {
    assert.deepEqual(Object.keys(r), ['id', 'checkpoint_id', 'reporter_id', 'grade', 'grade_reason']);
    assert.ok(ids.has(r.id));
  }
});

test('an alias must name an existing Atlas result', () => {
  const { reg, atlas } = fresh();
  reg.checkpoints[0].aliases.push({ benchmark_id: 'bm-roboarena', model: 'pi0_invented', basis: 'same_label' });
  assert.ok(validateRegistry(reg, atlas).some((p) => p.includes('no Atlas result')));
});

test('one source name maps to one checkpoint only', () => {
  const { reg, atlas } = fresh();
  reg.checkpoints[1].aliases.push({ ...reg.checkpoints[0].aliases[0] });
  assert.ok(validateRegistry(reg, atlas).some((p) => p.includes('already mapped')));
});

test('every result is covered by exactly one reporter rule', () => {
  const { reg, atlas } = fresh();
  reg.reporters.push({ ...reg.reporters[0], id: 'rp_duplicate' });
  assert.ok(validateRegistry(reg, atlas).some((p) => p.includes('matched by 2 reporter rules')));
  const r2 = read(REGISTRY);
  r2.reporters = r2.reporters.filter((r) => r.id !== 'rp_libero');
  assert.ok(validateRegistry(r2, atlas).some((p) => p.includes('matched by 0 reporter rules')));
});

test('closed vocabularies and id prefixes', () => {
  const { reg, atlas } = fresh();
  reg.reporters[0].role = 'trusted';
  reg.checkpoints[0].adaptation = 'tuned';
  reg.families[0].id = 'family_pi';
  const p = validateRegistry(reg, atlas);
  assert.ok(p.some((x) => x.includes('role trusted')));
  assert.ok(p.some((x) => x.includes('adaptation tuned')));
  assert.ok(p.some((x) => x.includes('invalid family id')));
});

test('editorial wording is refused in public text', () => {
  const { reg, atlas } = fresh();
  reg.reporters[0].basis = 'Do not infer anything from the master.';
  assert.ok(validateRegistry(reg, atlas).some((p) => p.includes('editor instruction')));
});

test('grades follow who ran and reported the evaluation', () => {
  const base = { conflict_of_interest: null, per_trial_records: null };
  assert.equal(gradeFor({ ...base, role: 'not_reviewed' }, {}).grade, null);
  assert.equal(gradeFor({ ...base, role: 'method_authors' }, {}).grade, 'E1');
  assert.equal(gradeFor({ ...base, role: 'leaderboard_submissions' }, {}).grade, 'E1');
  assert.equal(gradeFor({ ...base, role: 'benchmark_authors' }, {}).grade, 'E2');
  assert.equal(gradeFor({ ...base, role: 'central_evaluator' }, {}).grade, 'E2');
  assert.equal(gradeFor({ ...base, role: 'central_evaluator', conflict_of_interest: true }, {}).grade, 'E2');
  assert.equal(gradeFor({ ...base, role: 'central_evaluator', conflict_of_interest: false }, { n_evals: 900 }).grade, 'E3');
  assert.equal(gradeFor({ role: 'central_evaluator', conflict_of_interest: false, per_trial_records: true }, { n_evals: 29 }).grade, 'E3');
  assert.equal(gradeFor({ role: 'central_evaluator', conflict_of_interest: false, per_trial_records: true }, { n_evals: 30 }).grade, 'E4');
  assert.equal(gradeFor({ role: 'central_evaluator', conflict_of_interest: false, per_trial_records: true }, { n_evals: null }).grade, 'E3');
});

test('conflict_of_interest false is reserved for a central evaluator', () => {
  const { reg, atlas } = fresh();
  reg.reporters.find((r) => r.role === 'benchmark_authors').conflict_of_interest = false;
  assert.ok(validateRegistry(reg, atlas).some((p) => p.includes('only to a central evaluator')));
});

test('the /benchmarks/ section sits above the existing views and keeps them', async () => {
  const html = readFileSync(new URL('benchmarks/index.html', root), 'utf8');
  const at = (s) => html.indexOf(s);
  assert.ok(at('id="evidence-grades"') > 0);
  for (const id of ['class="atlas-counts"', 'id="cov-h"', 'id="evolution"', 'id="evolution-results"', 'id="industrial-gaps"', 'id="results"', 'id="landscape"', 'id="compare"', 'id="observations"', 'id="resources"', 'id="atlas-method"']) {
    const earlier = ['class="atlas-counts"','id="cov-h"','id="evolution"','id="evolution-results"'].includes(id);
    assert.ok(earlier ? at(id) < at('id="evidence-grades"') : at(id) > at('id="evidence-grades"'), `${id} is in its intended reading level`);
  }
  const { renderIdentitySection } = await import('./benchmark-identity-view.mjs');
  const section = renderIdentitySection(read(OUT), read(ATLAS));
  assert.ok(html.includes(section));
  assert.doesNotMatch(section, /<script/);
  assert.doesNotMatch(section, /\b(?:ranking|ranked|winner|best model|leader)\b/i);
});
