// A published benchmark without curated configurations is a coverage gap, not an invalid or unknown id
// (answerEvaluations in server/src/benchmarks/public.js). Service only; HTTP and MCP parity is in evaluations-public.test.js.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CONFIGURATIONS_PATH, EVENTS_PATH, answerEvaluations, queryEvaluations } from '../src/benchmarks/public.js';

const read = (p) => JSON.parse(readFileSync(new URL(`../..${p}`, import.meta.url), 'utf8'));
const configurations = read(CONFIGURATIONS_PATH);
const events = read(EVENTS_PATH);
const GAP = 'bm-se3-robodojo-real';
// Serves the given files and records which paths were read.
function source(files = { [CONFIGURATIONS_PATH]: configurations, [EVENTS_PATH]: events }) {
  const calls = [];
  const fetchPublic = async (path) => {
    calls.push(path);
    return files[path] ? new Response(JSON.stringify(files[path]), { headers: { 'content-type': 'application/json' } }) : new Response('not found', { status: 404 });
  };
  return { calls, fetchPublic };
}

test('a published benchmark without curated configurations returns an explicit gap and nothing inferred', async () => {
  assert.ok(!configurations.protocols.some((p) => p.benchmark_id === GAP), 'the case is still uncurated');
  const s = source();
  const r = await answerEvaluations(s.fetchPublic, { benchmark: GAP });
  assert.equal(r.coverage_gap.code, 'no_curated_configuration_snapshot');
  assert.deepEqual(r.coverage_gap.benchmark, { id: GAP, name: 'SE3 RoboDojo Real' });
  assert.deepEqual(r.filter, { benchmark: GAP });
  for (const k of ['protocols', 'configurations', 'comparisons', 'results', 'verification_methods', 'derived_metrics']) assert.deepEqual(r[k], [], k);
  // The same shape as a covered benchmark, plus the gap.
  const { coverage_gap: _gap, ...rest } = r;
  assert.deepEqual(Object.keys(rest).sort(), Object.keys(queryEvaluations(configurations, { benchmark: 'bm-robodojo-rc-tier1' })).sort());
  assert.deepEqual(s.calls, [CONFIGURATIONS_PATH, EVENTS_PATH], 'the full benchmarks atlas is never fetched');
});

test('covered and unfiltered answers are unchanged and never read the benchmark index', async () => {
  for (const params of [{}, { benchmark: 'bm-robodojo-rc-tier1' }, { protocol: 'bp-robodojo' }, { configuration: 'cfg-set-astra-codex' }]) {
    const s = source();
    assert.deepEqual(await answerEvaluations(s.fetchPublic, params), queryEvaluations(configurations, params));
    assert.deepEqual(s.calls, [CONFIGURATIONS_PATH]);
  }
});

test('malformed, unknown and other missing ids keep their errors', async () => {
  const cases = [
    [{ benchmark: 'se3' }, 'invalid_id', 1],
    [{ benchmark: 'bm-does-not-exist' }, 'not_found', 2],
    [{ benchmark: 'bm-constructor' }, 'not_found', 2],
    [{ protocol: 'bp-missing' }, 'not_found', 1],
    [{ configuration: 'cfg-missing' }, 'not_found', 1],
    [{ result: 'res-missing' }, 'not_found', 1],
    [{ benchmark: GAP, protocol: 'bp-robodojo' }, 'one_filter_only', 1],
    [{ sql: '1' }, 'unsupported_parameter', 1],
  ];
  for (const [params, code, reads] of cases) {
    const s = source();
    await assert.rejects(() => answerEvaluations(s.fetchPublic, params), (e) => e.code === code, JSON.stringify(params));
    assert.equal(s.calls.length, reads, JSON.stringify(params));
  }
});

test('an unreadable source is unavailable, never a gap or an unknown benchmark', async () => {
  const unavailable = (files, params) => assert.rejects(() => answerEvaluations(source(files).fetchPublic, params), (e) => e.status === 503 && e.code === 'atlas_unavailable');
  await unavailable({ [CONFIGURATIONS_PATH]: configurations }, { benchmark: GAP });
  await unavailable({ [CONFIGURATIONS_PATH]: configurations }, { benchmark: 'bm-does-not-exist' });
  await unavailable({ [CONFIGURATIONS_PATH]: configurations, [EVENTS_PATH]: { ...events, private_notes: 'x' } }, { benchmark: GAP });
  await unavailable({ [EVENTS_PATH]: events }, { benchmark: GAP });
});
