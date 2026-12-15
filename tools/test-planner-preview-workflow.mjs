import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync, existsSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';

const workflow = readFileSync(new URL('../.github/workflows/import-workbook.yml', import.meta.url), 'utf8');
function shell(name) {
  const start = workflow.indexOf(`      - name: ${name}\n`);
  assert.ok(start >= 0, name);
  const end = workflow.indexOf('\n      - name:', start + 1);
  const block = workflow.slice(start, end < 0 ? undefined : end);
  const script = block.split('        run: |\n')[1];
  assert.ok(script, name);
  return script.split('\n').map(line => line.startsWith('          ') ? line.slice(10) : line).join('\n');
}
const prepare = shell('Relations config from this commit').split('# Only the scopes')[0];
const configScript = shell('Relations config from this commit');
const scopeStart = configScript.indexOf('case "$SCOPE" in');
const scopeSelector = configScript.slice(scopeStart, configScript.indexOf('case "$DRY_RUN" in', scopeStart)) + '\nprintf "%s" "$datasets"\n';
test('entities scope imports only identities; deployments scope and unknown-scope rejection stay unchanged', () => {
  assert.match(workflow, /options: \[all, datasets, benchmarks-datasets, deployments, entities,/);
  for (const [scope, expected] of [['entities', ['entities']], ['deployments', ['deployments', 'entities', 'evidence-links']]]) {
    const r = spawnSync('bash', ['-eu', '-c', scopeSelector], { encoding: 'utf8', env: { ...process.env, SCOPE: scope } });
    assert.equal(r.status, 0, r.stderr);
    assert.deepEqual(JSON.parse(r.stdout), expected);
  }
  assert.notEqual(spawnSync('bash', ['-eu', '-c', scopeSelector], { env: { ...process.env, SCOPE: 'unknown-scope' } }).status, 0);
});
const route = shell('Import into Cloudflare D1').split('if [ -n "$schema_route" ]; then')[0]
  + '\nprintf "%s\\n%s\\n" "$worker" "$schema_route"\n';
function run(script, extra = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'planner-workflow-'));
  try {
    const r = spawnSync('bash', ['-eu', '-c', script], { cwd: dir, encoding: 'utf8', env: { ...process.env,
      OPERATION: 'schema-0016', TARGET: 'test', SCOPE: 'all', DRY_RUN: 'true', PLANNER_PREVIEW: 'true', INTAKE_PREVIEW: 'false', COMPONENT_IDS: '', BENCHMARK_IDS: '', HUMANOID_IDS: '', DATASET_IDS: '', ...extra } });
    if (r.error) throw r.error;
    return { status: r.status, stdout: r.stdout, stderr: r.stderr,
      body: existsSync(join(dir, 'relations-body.json')) ? JSON.parse(readFileSync(join(dir, 'relations-body.json'))) : null };
  } finally { rmSync(dir, { recursive: true, force: true }); }
}

test('isolated TEST schema requests contain only the fixed operation and the chosen dry-run flag', () => {
  for (const dry of ['true', 'false']) {
    const r = run(prepare, { DRY_RUN: dry });
    assert.equal(r.status, 0, r.stderr);
    assert.deepEqual(r.body, { operation: 'schema-0016', dry_run: dry === 'true' });
  }
});
test('a preview cannot target production, another schema, an import or selected workbook rows', () => {
  for (const extra of [{ TARGET: 'production' }, { OPERATION: 'import' }, { OPERATION: 'schema-0012' },
    { SCOPE: 'deployments' }, { COMPONENT_IDS: 'CMP-EXAMPLE-001' }, { BENCHMARK_IDS: 'bm-example' }, { HUMANOID_IDS: 'hum_1duoLD2yt48taF5T' }, { DATASET_IDS: 'ds-example' }]) {
    const r = run(prepare, extra);
    assert.notEqual(r.status, 0, JSON.stringify(extra));
    assert.equal(r.body, null, JSON.stringify(extra));
  }
});
test('the preview route is one fixed TEST hostname; production and imports are refused before authentication', () => {
  const r = run(route);
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.stdout, 'rfq-560-whyhumanoid-premium-test\nplanner-procurement\n');
  for (const extra of [{ TARGET: 'production' }, { OPERATION: 'import' }, { OPERATION: 'schema-0012' }])
    assert.notEqual(run(route, extra).status, 0);
});
test('ordinary production schema and workbook-import routing retain their original targets', () => {
  const ordinary = { TARGET: 'production', PLANNER_PREVIEW: 'false' };
  assert.deepEqual(run(prepare, ordinary).body, { operation: 'schema-0016', dry_run: true });
  assert.equal(run(route, ordinary).stdout, 'whyhumanoid-premium\nplanner-procurement\n');
  assert.equal(run(prepare, { ...ordinary, OPERATION: 'import' }).status, 0);
  assert.equal(run(route, { ...ordinary, OPERATION: 'import' }).stdout, 'whyhumanoid-premium\n\n');
});


test('intake preview permits only schema 0015 on its fixed TEST hostname and never an import or competing preview', () => {
 const intake={OPERATION:'schema-0015',PLANNER_PREVIEW:'false',INTAKE_PREVIEW:'true'};
 for(const dry of ['true','false'])assert.deepEqual(run(prepare,{...intake,DRY_RUN:dry}).body,{operation:'schema-0015',dry_run:dry==='true'});
 assert.equal(run(route,intake).stdout,'planner-intake-561-whyhumanoid-premium-test\nplanner-agent-intake\n');
 for(const extra of [{TARGET:'production'},{OPERATION:'schema-0016'},{OPERATION:'import'},{PLANNER_PREVIEW:'true'},{SCOPE:'deployments'},{COMPONENT_IDS:'CMP-X-001'},{DATASET_IDS:'ds-example'}]){
  const denied=run(prepare,{...intake,...extra});assert.notEqual(denied.status,0,JSON.stringify(extra));assert.equal(denied.body,null);
 }
 for(const extra of [{TARGET:'production'},{OPERATION:'schema-0016'},{OPERATION:'import'},{PLANNER_PREVIEW:'true'}])assert.notEqual(run(route,{...intake,...extra}).status,0);
});

test('no schema operation accepts dataset_ids, previewed or not, and an unset selector counts as empty', () => {
  const previews = [{ OPERATION: 'schema-0016' }, { OPERATION: 'schema-0015', PLANNER_PREVIEW: 'false', INTAKE_PREVIEW: 'true' },
    { OPERATION: 'schema-0016', PLANNER_PREVIEW: 'false' }, { OPERATION: 'schema-0018', TARGET: 'production', PLANNER_PREVIEW: 'false' }];
  for (const env of previews) {
    const denied = run(prepare, { ...env, DATASET_IDS: 'ds-example' });
    assert.equal(denied.status, 1, JSON.stringify(env));
    assert.match(denied.stdout, /takes only dry_run .*dataset_ids\); nothing was run/, 'refused by the guard, not by a shell error');
    assert.equal(denied.body, null);
    const unset = run(prepare, { ...env, DATASET_IDS: undefined });
    assert.equal(unset.status, 0, unset.stderr);
    assert.deepEqual(unset.body, { operation: env.OPERATION, dry_run: true });
  }
});
