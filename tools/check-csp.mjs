// Content-Security-Policy guard (security CY-05 follow-up, 1 Dec 2026). The policy Cloudflare enforces for whyhumanoid.com
// lives in ops/security/csp-policy.json; this check renders its header text (general and per-path), requires
// ops/security/csp.md to show exactly that text, and scans every published HTML page: an inline executable script, an
// inline event handler, an external script host or a frame host that the policy does not approve fails the build, so
// a page change can never silently break the enforced policy. 'unsafe-eval' is allowed only by a path override.
//   node tools/check-csp.mjs              check the built site
//   node tools/check-csp.mjs --hashes     print the inline hashes found (for an approved policy update)
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, relative } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { realpathSync } from 'node:fs';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const EXECUTABLE_TYPES = new Set(['', 'text/javascript', 'application/javascript', 'module']);
export const cspHash = (text) => `sha256-${createHash('sha256').update(text, 'utf8').digest('base64')}`;

export function readPolicy(root = ROOT) {
  return JSON.parse(readFileSync(join(root, 'ops/security/csp-policy.json'), 'utf8'));
}

// The header text for a path, as the edge sends it.
export function renderPolicy(policy, path = '/') {
  const extra = {};
  for (const o of policy.path_overrides ?? []) if (path.startsWith(o.prefix)) for (const [d, v] of Object.entries(o.add)) extra[d] = [...(extra[d] ?? []), ...v];
  return policy.directives.map(([name, values]) => {
    const vals = values.flatMap((v) => (v === '@inline-hashes' ? [...policy.inline_scripts, ...policy.inline_handlers].map((x) => `'${x.hash}'`) : [v]));
    const all = name === 'script-src' && extra[name] ? [vals[0], ...extra[name], ...vals.slice(1)] : [...vals, ...(extra[name] ?? [])];
    return all.length ? `${name} ${all.join(' ')}` : name;
  }).join('; ');
}

// Problems of the policy itself.
export function policyProblems(policy) {
  const out = [];
  const general = renderPolicy(policy, '/');
  if (/'unsafe-eval'/.test(general)) out.push("'unsafe-eval' must never be in the general policy");
  for (const o of policy.path_overrides ?? []) {
    if (!/^\/[a-z0-9-]+\/$/.test(o.prefix)) out.push(`override prefix ${o.prefix} must be one top-level section`);
    for (const [d, v] of Object.entries(o.add)) if (d !== 'script-src' || v.some((x) => x !== "'unsafe-eval'")) out.push(`override ${o.prefix} may only add 'unsafe-eval' to script-src`);
    if (!o.why) out.push(`override ${o.prefix} needs a reason`);
  }
  for (const x of [...policy.inline_scripts, ...policy.inline_handlers]) {
    if (!/^sha256-[A-Za-z0-9+/]{43}=$/.test(x.hash)) out.push(`malformed hash ${x.hash}`);
    if (!x.purpose || !x.source) out.push(`${x.hash}: purpose and source are required`);
  }
  for (const h of policy.inline_handlers) if (h.hash !== cspHash(h.value)) out.push(`handler ${h.attribute}="${h.value}" does not hash to ${h.hash}`);
  const dup = [...policy.inline_scripts, ...policy.inline_handlers].map((x) => x.hash).filter((h, i, a) => a.indexOf(h) !== i);
  if (dup.length) out.push(`repeated hashes ${dup.join(', ')}`);
  const src = policy.directives.find(([n]) => n === 'script-src')?.[1] ?? [];
  for (const h of policy.script_hosts) if (!src.includes(h)) out.push(`script host ${h} is not in script-src`);
  const frames = policy.directives.find(([n]) => n === 'frame-src')?.[1] ?? [];
  for (const h of policy.frame_hosts) if (!frames.includes(h)) out.push(`frame host ${h} is not in frame-src`);
  return out;
}

// Inline scripts and handlers, external script and frame hosts of one HTML document.
export function scanHtml(html) {
  const scripts = [], handlers = [], scriptHosts = [], frameHosts = [], jsUrls = [];
  for (const m of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)) {
    const attrs = m[1];
    const src = /\bsrc\s*=\s*["']?([^"'\s>]+)/i.exec(attrs)?.[1];
    if (src) { if (/^(https?:)?\/\//i.test(src)) scriptHosts.push(new URL(src, 'https://whyhumanoid.com/').origin); continue; }
    const type = (/\btype\s*=\s*["']?([^"'\s>]+)/i.exec(attrs)?.[1] ?? '').toLowerCase();
    if (!EXECUTABLE_TYPES.has(type)) continue; // JSON, JSON-LD and other data blocks never run
    scripts.push(cspHash(m[2]));
  }
  for (const m of html.matchAll(/<[a-z][^>]*>/gi)) {
    for (const a of m[0].matchAll(/\s(on[a-z]+)\s*=\s*("([^"]*)"|'([^']*)'|([^\s>]+))/gi)) handlers.push({ attribute: a[1].toLowerCase(), value: a[3] ?? a[4] ?? a[5], hash: cspHash(a[3] ?? a[4] ?? a[5]) });
    for (const a of m[0].matchAll(/\s(?:href|src|action|formaction)\s*=\s*["']?\s*javascript:/gi)) jsUrls.push(a[0].trim());
  }
  for (const m of html.matchAll(/<iframe\b[^>]*\bsrc\s*=\s*["']?([^"'\s>]+)/gi)) if (/^(https?:)?\/\//i.test(m[1])) frameHosts.push(new URL(m[1], 'https://whyhumanoid.com/').origin);
  return { scripts, handlers, scriptHosts, frameHosts, jsUrls };
}

// Published HTML pages under root (what GitHub Pages serves: Jekyll's exclusions and dependencies are left out).
export function publishedPages(root = ROOT) {
  const cfg = existsSync(join(root, '_config.yml')) ? readFileSync(join(root, '_config.yml'), 'utf8') : '';
  const excluded = new Set([...cfg.matchAll(/^\s+-\s+(\S+)\s*$/gm)].map((m) => m[1].replace(/\/$/, '')));
  for (const d of ['node_modules', '.git', '.github', '_site']) excluded.add(d);
  const out = [];
  (function walk(dir) {
    for (const f of readdirSync(dir)) {
      const p = join(dir, f);
      const rel = relative(root, p);
      if (excluded.has(rel) || f.startsWith('.')) continue;
      if (statSync(p).isDirectory()) walk(p);
      else if (f.endsWith('.html')) out.push(rel);
    }
  })(root);
  return out.sort();
}

export function checkSite(root = ROOT, policy = readPolicy(root)) {
  const problems = [...policyProblems(policy)];
  const okScripts = new Set(policy.inline_scripts.map((x) => x.hash));
  const okHandlers = new Set(policy.inline_handlers.map((x) => x.hash));
  const used = new Set();
  const pages = publishedPages(root);
  for (const rel of pages) {
    const path = `/${rel.replace(/index\.html$/, '')}`;
    const { scripts, handlers, scriptHosts, frameHosts, jsUrls } = scanHtml(readFileSync(join(root, rel), 'utf8'));
    for (const h of scripts) { if (okScripts.has(h)) used.add(h); else problems.push(`${path}: inline script ${h} is not approved`); }
    for (const h of handlers) { if (okHandlers.has(h.hash)) used.add(h.hash); else problems.push(`${path}: inline handler ${h.attribute}="${h.value}" (${h.hash}) is not approved`); }
    for (const h of scriptHosts) if (h !== 'https://whyhumanoid.com' && !policy.script_hosts.includes(h)) problems.push(`${path}: script host ${h} is not in script-src`);
    for (const h of frameHosts) if (!policy.frame_hosts.includes(h)) problems.push(`${path}: frame host ${h} is not in frame-src`);
    for (const u of jsUrls) problems.push(`${path}: javascript: URL (${u})`);
  }
  const unused = [...okScripts, ...okHandlers].filter((h) => !used.has(h));
  // The documented header texts are exactly the rendered policy.
  const doc = existsSync(join(root, 'ops/security/csp.md')) ? readFileSync(join(root, 'ops/security/csp.md'), 'utf8') : '';
  for (const [label, path] of [['General', '/'], ['Simulators', '/simulators/']]) {
    const block = new RegExp(`### ${label} policy\\n\\n\`\`\`text\\n([^\\n]*)\\n\`\`\``).exec(doc)?.[1];
    if (block !== renderPolicy(policy, path)) problems.push(`ops/security/csp.md: the ${label.toLowerCase()} policy text differs from ops/security/csp-policy.json (run node tools/check-csp.mjs --print)`);
  }
  return { problems, pages: pages.length, unused };
}

if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) {
  if (process.argv.includes('--print')) {
    const p = readPolicy();
    console.log(`### General policy\n\n\`\`\`text\n${renderPolicy(p, '/')}\n\`\`\`\n\n### Simulators policy\n\n\`\`\`text\n${renderPolicy(p, '/simulators/')}\n\`\`\``);
    process.exit(0);
  }
  if (process.argv.includes('--hashes')) {
    const found = new Map();
    for (const rel of publishedPages()) { const s = scanHtml(readFileSync(join(ROOT, rel), 'utf8')); for (const h of [...s.scripts, ...s.handlers.map((x) => x.hash)]) found.set(h, (found.get(h) ?? 0) + 1); }
    for (const [h, n] of found) console.log(`${h}  ${n} page(s)`);
    process.exit(0);
  }
  const { problems, pages, unused } = checkSite();
  for (const h of unused) console.warn(`warning: approved hash ${h} is not used by any page (remove it in a policy update)`);
  if (problems.length) { console.error(`CSP check FAILED:\n- ${problems.slice(0, 50).join('\n- ')}${problems.length > 50 ? `\n- … and ${problems.length - 50} more` : ''}`); process.exit(1); }
  console.log(`CSP check passed: ${pages} published pages use only approved inline scripts and handlers, script hosts and frame hosts.`);
}
