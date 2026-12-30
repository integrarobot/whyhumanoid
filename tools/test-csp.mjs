import test from 'node:test';
import assert from 'node:assert/strict';
import { cspHash, htmlProblems, policyProblems, publishedHtmlFiles, readPolicy } from './check-csp.mjs';

const policy = readPolicy();
const custom = (code) => ({ ...policy, general: policy.general.replace('script-src ', `script-src ${cspHash(code)} `) });

test('policy enforces strict scripts globally and the identical eval exception only for simulators', () => {
  assert.deepEqual(policyProblems(policy), []);
  for (const p of [
    { ...policy, header: 'Content-Security-Policy-Report-Only' },
    { ...policy, general: policy.general.replace('script-src ', "script-src 'unsafe-inline' ") },
    { ...policy, general: policy.general.replace('script-src ', "script-src 'unsafe-eval' ") },
    { ...policy, general: policy.general + '; script-src https:' },
    { ...policy, general: policy.general + "; script-src-elem 'unsafe-inline'" },
    { ...policy, general: policy.general.replace('script-src ', 'script-src https: ') },
    { ...policy, simulators: { ...policy.simulators, path_prefix: '/' } },
    { ...policy, simulators: { ...policy.simulators, policy: policy.simulators.policy.replace("object-src 'none'", 'object-src https:') } },
  ]) assert.ok(policyProblems(p).length, 'weakening is refused');
});

test('published HTML includes explicit dot directories and excludes operational trees', () => {
  const files = ['index.html', '.well-known/probe.html', '.github/private.html', 'ops/private.html', 'tools/test.html', 'server/public/index.html', 'assets/site.js'];
  assert.deepEqual(publishedHtmlFiles(files, { included: ['.well-known'], excluded: ['ops', 'tools', 'server'] }), ['index.html', '.well-known/probe.html']);
});

test('unknown scripts are refused; reviewed code and JSON data survive unrelated content changes', () => {
  const code = 'window.reviewed = true;', p = custom(code);
  assert.deepEqual(htmlProblems(`<script>${code}</script><script type="application/json">{"records":1}</script>`, p).problems, []);
  assert.deepEqual(htmlProblems(`<script>${code}</script><script type="application/json">{"records":9000}</script>`, p).problems, []);
  assert.ok(htmlProblems('<script>window.unreviewed = true;</script>', p).problems.length);
  assert.ok(htmlProblems('<script type="Text/JavaScript">window.unreviewed = true;</script>', p).problems.length);
  assert.ok(htmlProblems('<template><script>window.unreviewed = true;</script></template>', p).problems.length);
  assert.ok(htmlProblems('<script type="importmap">{"imports":{}}</script>', p).problems.length);
  assert.ok(htmlProblems('<script href="/assets/approved.js">window.unreviewed = true;</script>', p).problems.length, 'href does not turn an HTML inline script into an external one');
});

test('browser parsing normalizes line endings and decodes handler attributes before hashing', () => {
  const code = '\nwindow.reviewed = true;\n', p = custom(code);
  assert.deepEqual(htmlProblems('<script>\r\nwindow.reviewed = true;\r\n</script>', p).problems, []);
  assert.deepEqual(htmlProblems('<form onsubmit="return&#32;false"></form>', policy).problems, []);
  assert.ok(htmlProblems('<button onclick="steal()">Go</button>', policy).problems.length);
  assert.ok(htmlProblems('<a href="javascript:steal()">Go</a>', policy).problems.length);
  assert.ok(htmlProblems('<form onsubmit="return false"></form>', { ...policy, general: policy.general.replace("'unsafe-hashes'", '') }).problems.length);
});

test('self and reviewed analytics sources work; foreign, insecure and data script sources fail', () => {
  assert.deepEqual(htmlProblems('<script src="/assets/site.js"></script><script src="https://static.cloudflareinsights.com/beacon.min.js"></script>', policy).problems, []);
  for (const src of ['https://unreviewed.example/script.js', '//unreviewed.example/script.js', 'http://whyhumanoid.com/a.js', 'data:text/javascript,steal()', 'javascript:steal()']) assert.ok(htmlProblems(`<script src="${src}"></script>`, policy).problems.length);
  assert.ok(htmlProblems('<base href="https://unreviewed.example/">', policy).problems.length);
});

test('only the reviewed TradingView scripts and frames are allowed on market routes', () => {
  const script = '<script src="https://s3.tradingview.com/external-embedding/embed-widget-advanced-chart.js"></script>';
  for (const file of ['companies/tesla/index.html', 'investment/index.html']) {
    assert.deepEqual(htmlProblems(script, policy, file).problems, []);
    assert.ok(htmlProblems(script.replace('advanced-chart', 'other'), policy, file).problems.length);
  }
  for (const file of ['index.html', 'app/index.html', 'simulators/index.html', 'companies/index.html', 'companies/tesla/research/index.html', 'investment/research/index.html']) {
    assert.ok(htmlProblems(script, policy, file).problems.length);
  }
  for (const market of [
    { ...policy.market, company_path_prefix: '/' },
    { ...policy.market, investment_paths: ['/investment/'] },
    { ...policy.market, policy: policy.market.policy.replace('script-src ', "script-src 'unsafe-eval' ") },
    { ...policy.market, policy: policy.market.policy.replace('frame-src ', 'frame-src https: ') },
    { ...policy.market, policy: policy.market.policy.replace('/embed-widget/timeline/', '/') },
  ]) assert.ok(policyProblems({ ...policy, market }).length);
});

test('local operation media is allowed only by the app-scoped policy', () => {
  assert.deepEqual(policyProblems(policy), []);
  assert.ok(policyProblems({...policy, planner:{...policy.planner,paths:['/']}}).length);
  assert.ok(policyProblems({...policy, planner:{...policy.planner,policy:policy.planner.policy.replace("script-src ","script-src blob: ")}}).length);
  assert.ok(policyProblems({...policy, planner:{...policy.planner,policy:policy.planner.policy.replace("media-src 'self' blob:","media-src *")}}).length);
});

test('NEO may load only privacy-enhanced player frames, on demand and on two paths', () => {
  const { neo } = policy;
  assert.deepEqual(policyProblems(policy), []);
  for (const change of [
    {paths:['/']}, {paths:[...neo.paths, '/humanoids/']},
    {policy:neo.policy.replace('www.youtube-nocookie.com/embed/', 'www.youtube.com')},
    {policy:neo.policy.replace('www.youtube-nocookie.com/embed/', 'www.youtube-nocookie.com')},
    {policy:neo.policy.replace('script-src ', 'script-src https://www.youtube-nocookie.com ')},
    {policy:neo.policy + '; frame-src *'},
  ]) assert.ok(policyProblems({...policy,neo:{...neo,...change}}).length);
  assert.ok(htmlProblems('<iframe src="https://www.youtube-nocookie.com/embed/test"></iframe>', policy, 'neo/index.html').problems.length);
});
