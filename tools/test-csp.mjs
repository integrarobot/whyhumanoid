// CSP guard (tools/check-csp.mjs): approved and unknown inline code on synthetic sites, never frozen site data.
//   node --no-warnings --test tools/test-csp.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { checkSite, cspHash, policyProblems, readPolicy, renderPolicy, scanHtml } from './check-csp.mjs';

const APPROVED = 'console.log("approved")';
function policy(extra = {}) {
  return {
    directives: [['default-src', ["'self'"]], ['script-src', ["'self'", "'unsafe-hashes'", 'https://static.cloudflareinsights.com', '@inline-hashes']], ['frame-src', ['https://viewer.example.org']], ['upgrade-insecure-requests', []]],
    path_overrides: [{ prefix: '/simulators/', add: { 'script-src': ["'unsafe-eval'"] }, why: 'Emscripten' }],
    inline_scripts: [{ hash: cspHash(APPROVED), purpose: 'test', source: 'test' }],
    inline_handlers: [{ hash: cspHash('return false'), attribute: 'onsubmit', value: 'return false', purpose: 'test', source: 'test' }],
    script_hosts: ['https://static.cloudflareinsights.com'],
    frame_hosts: ['https://viewer.example.org'],
    ...extra,
  };
}
function site(pages, p = policy()) {
  const root = mkdtempSync(join(tmpdir(), 'csp-'));
  writeFileSync(join(root, '_config.yml'), 'exclude:\n  - tools\n  - ops\n');
  mkdirSync(join(root, 'ops/security'), { recursive: true });
  writeFileSync(join(root, 'ops/security/csp-policy.json'), JSON.stringify(p));
  writeFileSync(join(root, 'ops/security/csp.md'), `### General policy\n\n\`\`\`text\n${renderPolicy(p, '/')}\n\`\`\`\n\n### Simulators policy\n\n\`\`\`text\n${renderPolicy(p, '/simulators/')}\n\`\`\`\n`);
  for (const [path, html] of Object.entries(pages)) { mkdirSync(join(root, path, '..'), { recursive: true }); writeFileSync(join(root, path), html); }
  return root;
}
const run = (pages, p) => { const root = site(pages, p); try { return checkSite(root, p ?? policy()); } finally { rmSync(root, { recursive: true }); } };

test('approved inline code, data blocks, self and allowed hosts pass', () => {
  const r = run({
    'index.html': `<script>${APPROVED}</script><script type="application/ld+json">{"a":1}</script><script type="application/json" id="d">{}</script><form onsubmit="return false"></form><script src="/assets/x.js"></script><script type='module' src='https://static.cloudflareinsights.com/beacon.min.js'></script><iframe src="https://viewer.example.org/#x"></iframe>`,
    'tools/ignored.html': '<script>alert(1)</script>',
  });
  assert.deepEqual(r.problems, []);
  assert.equal(r.pages, 1, 'Jekyll-excluded folders are not published pages');
});

test('unknown inline scripts and handlers, foreign hosts and javascript: URLs fail with their page', () => {
  const r = run({
    'a/index.html': '<script>console.log("new")</script>',
    'b/index.html': '<button onclick="go()">x</button>',
    'c/index.html': "<script src='https://cdn.example.com/x.js'></script>",
    'd/index.html': '<iframe src="https://evil.example/"></iframe>',
    'e/index.html': '<a href="javascript:alert(1)">x</a>',
    'f/index.html': `<script type="text/javascript">${APPROVED} </script>`,
  });
  const text = r.problems.join('\n');
  assert.match(text, /\/a\/: inline script sha256-\S+ is not approved/);
  assert.match(text, /\/b\/: inline handler onclick="go\(\)"/);
  assert.match(text, /\/c\/: script host https:\/\/cdn\.example\.com/);
  assert.match(text, /\/d\/: frame host https:\/\/evil\.example/);
  assert.match(text, /\/e\/: javascript: URL/);
  assert.match(text, /\/f\/: inline script/, 'one extra space is a different script');
});

test('the policy: unsafe-eval only through a section override; consistent hashes and hosts; documented text', () => {
  const p = policy();
  assert.doesNotMatch(renderPolicy(p, '/'), /unsafe-eval/);
  assert.doesNotMatch(renderPolicy(p, '/simulatorsx/'), /unsafe-eval/);
  assert.match(renderPolicy(p, '/simulators/mujoco/'), /script-src 'self' 'unsafe-eval' /);
  assert.match(renderPolicy(p, '/'), new RegExp(`'${cspHash(APPROVED).replace(/[+/=]/g, '\\$&')}'`));
  assert.deepEqual(policyProblems(p), []);
  assert.match(policyProblems(policy({ directives: [['script-src', ["'self'", "'unsafe-eval'", '@inline-hashes']]] })).join(), /never be in the general policy/);
  assert.match(policyProblems(policy({ path_overrides: [{ prefix: '/', add: { 'script-src': ["'unsafe-eval'"] }, why: 'x' }] })).join(), /one top-level section/);
  assert.match(policyProblems(policy({ path_overrides: [{ prefix: '/simulators/', add: { 'connect-src': ['https://x.example'] }, why: 'x' }] })).join(), /may only add 'unsafe-eval'/);
  assert.match(policyProblems(policy({ inline_handlers: [{ hash: cspHash('x'), attribute: 'onsubmit', value: 'return false', purpose: 'p', source: 's' }] })).join(), /does not hash/);
  assert.match(policyProblems(policy({ frame_hosts: ['https://other.example'] })).join(), /not in frame-src/);
  // A stale documented text fails.
  const root = site({ 'index.html': '<p>x</p>' });
  writeFileSync(join(root, 'ops/security/csp.md'), '### General policy\n\n```text\nold\n```\n');
  try { assert.match(checkSite(root, p).problems.join(), /general policy text differs/); } finally { rmSync(root, { recursive: true }); }
});

test('scanHtml reads quoted and unquoted handlers and skips data blocks', () => {
  const s = scanHtml(`<div onclick='a()' onmouseover=b()></div><script type="importmap">{}</script><script type="module">m()</script>`);
  assert.deepEqual(s.handlers.map((h) => [h.attribute, h.value]), [['onclick', 'a()'], ['onmouseover', 'b()']]);
  assert.equal(s.scripts.length, 1, 'importmap is data; the module runs');
});

test('the real policy file is valid (its content is checked by the build step, not frozen here)', () => {
  assert.deepEqual(policyProblems(readPolicy()), []);
});
