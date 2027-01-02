#!/usr/bin/env node
// Verify the published HTML against the reviewed, enforced Cloudflare CSP. Does not deploy rules or approve hashes.
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { parse } from 'parse5';

const root = new URL('../', import.meta.url);
export const readPolicy = () => JSON.parse(readFileSync(new URL('ops/security/csp-policy.json', root), 'utf8'));
export const cspHash = (text) => `'sha256-${createHash('sha256').update(text).digest('base64')}'`;
const directives = (text) => new Map(text.split(';').map((s) => s.trim().split(/\s+/)).filter(([k]) => k).map(([k, ...v]) => [k, v]));
const marketWidgets = ['advanced-chart', 'symbol-info', 'financials', 'symbol-profile', 'timeline'];
const marketScriptSources = marketWidgets.map((widget) => `https://s3.tradingview.com/external-embedding/embed-widget-${widget}.js`);
const marketFrameSources = marketWidgets.map((widget) => `https://www.tradingview-widget.com/embed-widget/${widget}/`);

export function policyProblems(policy) {
  const problems = [];
  if (policy.schema_version !== 1 || policy.header !== 'Content-Security-Policy') problems.push('enforced CSP contract required');
  if (JSON.stringify(policy.hosts) !== JSON.stringify(['whyhumanoid.com', 'www.whyhumanoid.com'])) problems.push('unexpected host scope');
  const general = directives(policy.general ?? ''), simulator = directives(policy.simulators?.policy ?? '');
  const script = general.get('script-src') ?? [];
  for (const text of [policy.neo?.policy ?? '', policy.general ?? '', policy.simulators?.policy ?? '', policy.market?.policy ?? '']) {
    const names = text.split(';').map((s) => s.trim().split(/\s+/)[0]).filter(Boolean);
    if (new Set(names).size !== names.length) problems.push('duplicate CSP directive');
  }
  if (general.has('script-src-elem') || general.has('script-src-attr')) problems.push('script overrides require a separately reviewed checker contract');
  if (script.includes("'unsafe-inline'") || script.includes("'unsafe-eval'") || script.includes('*')) problems.push('general script-src must stay strict');
  const hash = /^'sha256-[A-Za-z0-9+/]{43}='$/;
  const safeSource = (v) => {
    if (["'self'", "'wasm-unsafe-eval'", "'unsafe-hashes'"].includes(v) || hash.test(v)) return true;
    try { const u = new URL(v); return u.protocol === 'https:' && u.origin === v && !v.includes('*'); } catch { return false; }
  };
  if (script.some((v) => !safeSource(v))) problems.push('script sources must be explicit HTTPS origins or reviewed hashes');
  if (!script.includes("'self'") || !script.some((v) => /^'sha256-[A-Za-z0-9+/]{43}='$/.test(v))) problems.push('explicit script sources and reviewed hashes required');
  for (const [name, expected] of [['base-uri', ["'none'"]], ['object-src', ["'none'"]], ['frame-ancestors', ["'none'"]], ['form-action', ["'self'"]]]) {
    if (JSON.stringify(general.get(name)) !== JSON.stringify(expected)) problems.push(`unexpected ${name}`);
  }
  if (policy.simulators?.path_prefix !== '/simulators/') problems.push('eval exception must be limited to /simulators/');
  if (!simulator.get('script-src')?.includes("'unsafe-eval'")) problems.push('simulators need the reviewed Emscripten eval exception');
  const withoutEval = new Map([...simulator].map(([k, v]) => [k, k === 'script-src' ? v.filter((x) => x !== "'unsafe-eval'") : v]));
  if (JSON.stringify([...general]) !== JSON.stringify([...withoutEval])) problems.push('simulator policy may differ only by unsafe-eval');
  if (policy.market?.company_path_prefix !== '/companies/' ||
      JSON.stringify(policy.market?.investment_paths) !== JSON.stringify(['/investment/', '/investment/index.html'])) {
    problems.push('market policy must be limited to company pages and the investment comparator');
  }
  const expectedMarket = new Map(general);
  expectedMarket.set('script-src', [...script, ...marketScriptSources]);
  expectedMarket.set('frame-src', [...(general.get('frame-src') ?? []), ...marketFrameSources]);
  if (JSON.stringify([...directives(policy.market?.policy ?? '')]) !== JSON.stringify([...expectedMarket])) {
    problems.push('market policy may add only the reviewed TradingView scripts and frames');
  }
  const expectedNeo = new Map(general);
  expectedNeo.set('frame-src', [...(general.get('frame-src') ?? []), 'https://www.youtube-nocookie.com/embed/']);
  if (JSON.stringify(policy.neo?.paths) !== JSON.stringify(['/neo/', '/neo/index.html']) ||
      JSON.stringify([...directives(policy.neo?.policy ?? '')]) !== JSON.stringify([...expectedNeo]) ||
      [policy.general, policy.simulators?.policy, policy.market?.policy, policy.planner?.policy].some(p => /youtube/i.test(p))) {
    problems.push('only NEO may add the YouTube privacy-enhanced embed path to frame-src');
  }
  const expectedPlanner = new Map(general);
  expectedPlanner.set('img-src', [...(general.get('img-src') ?? []), 'blob:']);
  expectedPlanner.set('media-src', ["'self'", 'blob:']);
  if (JSON.stringify(policy.planner?.paths) !== JSON.stringify(['/app/', '/app/index.html']) ||
      JSON.stringify([...directives(policy.planner?.policy ?? '')]) !== JSON.stringify([...expectedPlanner])) {
    problems.push('planner policy may add only local blob images and media on the app paths');
  }
  return problems;
}

// HTML parsing, rather than a tag regex, handles quoted >, entity-decoded attributes, CRLF and template contents.
// The only exempt inline script blocks are non-executable JSON data. All other types are checked conservatively.
export function htmlProblems(html, policy, file = 'index.html') {
  const path = `/${file}`;
  const companyPage = path.startsWith(policy.market?.company_path_prefix) &&
    /^[^/]+\/index\.html$/.test(path.slice(policy.market.company_path_prefix.length));
  const market = companyPage || policy.market?.investment_paths?.includes(path);
  const problems = [], tree = parse(html), script = directives(market ? policy.market.policy : policy.general).get('script-src') ?? [];
  const approved = new Set(script.filter((v) => /^'sha256-/.test(v)));
  const origins = new Set(script.filter((v) => /^https:\/\//.test(v)));
  const queue = [tree];
  let executableInline = 0, handlers = 0;
  while (queue.length) {
    const node = queue.pop(), attrs = new Map((node.attrs ?? []).map((a) => [a.prefix ? `${a.prefix}:${a.name}` : a.name, a.value]));
    queue.push(...(node.childNodes ?? []));
    if (node.content) queue.push(node.content);
    if (node.tagName === 'iframe' && (/youtube/i.test(attrs.get('src') ?? '') || path === '/neo/index.html')) {
      problems.push('video frames must be created only on explicit playback');
    }
    if (node.tagName === 'base' && attrs.has('href')) problems.push('base href conflicts with base-uri none');
    for (const [name, value] of attrs) {
      if (/^on/i.test(name) || /^(?:href|xlink:href|action|formaction)$/i.test(name) && /^\s*javascript:/i.test(value)) {
        handlers++;
        const code = /^on/i.test(name) ? value : value.replace(/^\s*javascript:/i, '');
        if (!script.includes("'unsafe-hashes'") || !approved.has(cspHash(code))) problems.push(`unapproved inline handler ${name} (${cspHash(code)})`);
      }
    }
    if (node.tagName !== 'script') continue;
    const src = node.namespaceURI === 'http://www.w3.org/2000/svg'
      ? attrs.get('href') ?? attrs.get('xlink:href') : attrs.get('src');
    if (src !== undefined) {
      let url;
      try { url = new URL(src, `https://whyhumanoid.com/${file}`); } catch { problems.push('invalid external script URL'); continue; }
      const allowed = url.origin === 'https://whyhumanoid.com' || origins.has(url.origin) || origins.has(url.origin + url.pathname);
      if (url.protocol !== 'https:' || url.username || url.password || !allowed) problems.push(`script source outside CSP (${url.origin})`);
      continue;
    }
    const type = (attrs.get('type') ?? '').trim().toLowerCase();
    if (['application/json', 'application/ld+json'].includes(type)) continue;
    const code = (node.childNodes ?? []).map((n) => n.value ?? '').join('');
    if (!code.trim()) continue;
    executableInline++;
    if (!approved.has(cspHash(code))) problems.push(`unapproved inline script (${cspHash(code)})`);
  }
  return { problems, executableInline, handlers };
}

export function checkRepository(policy = readPolicy()) {
  const problems = policyProblems(policy);
  const config = readFileSync(new URL('_config.yml', root), 'utf8');
  const list = (name) => [...(config.match(new RegExp(`^${name}:\\n((?:[ \\t]+.*\\n)*)`, 'm'))?.[1] ?? '').matchAll(/^\s*-\s*(\S+)\s*$/gm)].map((m) => m[1].replace(/\/$/, ''));
  const excluded = list('exclude'), included = list('include');
  if (!excluded.includes('ops') || !excluded.includes('tools') || !excluded.includes('server')) problems.push('operational code must stay excluded from Pages');
  const files = publishedHtmlFiles(execFileSync('git', ['ls-files', '-z'], { cwd: root }).toString().split('\0'), { included, excluded });
  let executableInline = 0, handlers = 0;
  for (const file of files) {
    const result = htmlProblems(readFileSync(new URL(file, root), 'utf8'), policy, file);
    executableInline += result.executableInline; handlers += result.handlers;
    problems.push(...result.problems.map((p) => `${file}: ${p}`));
  }
  return { problems, files: files.length, executableInline, handlers };
}

export function publishedHtmlFiles(tracked, { included, excluded }) {
  const under = (file, prefix) => file === prefix || file.startsWith(`${prefix}/`);
  return tracked.filter((f) => /\.html?$/i.test(f) && (!f.startsWith('.') || included.some((i) => under(f, i))) && !excluded.some((e) => under(f, e)));
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  const result = checkRepository();
  for (const problem of result.problems) console.error(problem);
  console.log(`CSP check: ${result.files} published HTML files, ${result.executableInline} executable inline scripts, ${result.handlers} inline handlers; ${result.problems.length} problems`);
  process.exitCode = result.problems.length ? 1 : 0;
}
