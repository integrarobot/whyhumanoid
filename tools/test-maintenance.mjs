import test from 'node:test';
import assert from 'node:assert/strict';
import { secretRule, reviewRule, lockProblem } from './check-maintenance.mjs';

test('synthetic credentials are classified without returning their values', () => {
  for (const [prefix, rule] of [['ghp_', 'github'], ['whsec_', 'payment'], ['sk-proj-', 'provider'], ['ADMIN_TOKEN=', 'assignment']]) {
    assert.equal(secretRule(prefix+'0'.repeat(40)), rule);
  }
  assert.equal(secretRule('-----BEGIN '+'PRIVATE KEY-----'), 'private-key');
  assert.equal(secretRule('env.ADMIN_TOKEN || ""'), undefined);
});
test('new action sources, write grants and unpinned simulator packages require review', () => {
  const workflow = '.github/workflows/ci.yml';
  assert.equal(reviewRule(workflow,'  - uses: actions/checkout@v4'), undefined);
  assert.equal(reviewRule(workflow,'  - uses: unknown/example@main'), 'review-action');
  assert.equal(reviewRule(workflow,'  packages: write'), 'review-permissions');
  const file = 'ops/simulators/tasks/requirements.txt';
  assert.equal(reviewRule(file,'pybullet==3.2.7'), undefined);
  assert.equal(reviewRule(file,'example==1.0'), 'review-python-version');
  assert.equal(reviewRule(file,'example>=1'), 'python-source-or-pin');
});
test('both npm trees must retain registry provenance and integrity', () => {
  const entry = {resolved:'https://registry.npmjs.org/example/-/example.tgz',integrity:'sha512-'+'a'.repeat(86)+'=='};
  const check = obj => lockProblem(JSON.stringify({packages:{'':{},'node_modules/example':obj}}));
  assert.equal(check(entry),false);
  assert.equal(check({...entry,integrity:undefined}),true);
  assert.equal(check({...entry,resolved:'https://example.invalid/x'}),true);
});
