// Compiles the exact bytes a publication would serve into one deterministic archive. It reads Git objects of one
// commit, never the working tree, holds no key and can publish nothing.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { notPublic, POLICY_ID } from './policy.mjs';

export const sha256 = (b) => createHash('sha256').update(b).digest('hex');
const refuse = (reason, path = '') => { throw Error(`package refused: ${reason}${path ? ` (${path})` : ''}`); };

// Reviewed top-level names of the published site. A new one is refused until it is added here.
export const ROOTS = new Set(['.well-known', '404.html', 'CNAME', ...('about agents agents.md answers app assets benchmarks blog community companies ' +
  'components contact data datasets deployment-planner deployments es evidence humanoids index.html industrial-diversification ' +
  'integrators investment llms.txt method news newsletter offers other-robots planner privacy regulations reports research ' +
  'robot-deployment-report robots robots.txt simulators sitemap.xml software subscribe terms wiki').split(' ')]);
// Source folders and files that the site has never served (_config.yml).
const NOT_SERVED = new Set(['server', 'tools', 'ops', 'editorial', 'knowledge', '.github', '.claude', '.gitignore', '.gitattributes', '_config.yml',
  'README.md', 'SECURITY.md', 'DEPLOYMENT.md', 'AGENTS.md', 'CLAUDE.md']);
const HIDDEN = /(^|\/)[._](?!well-known(\/|$))/;

const inOrder = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

// files: [{ path, bytes }]. Refuses anything that could serve something else, or serve it twice.
export function checked(files) {
  const exact = new Set();
  const routes = new Map();
  for (const { path, bytes } of files) {
    if (typeof path !== 'string' || !/^[\x21-\x7e]+$/.test(path) || /[\\:*?"<>|%#]/.test(path)) refuse('unsafe path', path);
    if (path.startsWith('/') || path.split('/').some((p) => p === '' || p === '.' || p === '..')) refuse('unsafe path', path);
    if (!ROOTS.has(path.split('/')[0])) refuse('not in the reviewed site roots', path);
    if (HIDDEN.test(path)) refuse('hidden file', path);
    if (!Buffer.isBuffer(bytes)) refuse('no bytes', path);
    const reason = notPublic(path, bytes);
    if (reason) refuse(reason, path);
    if (exact.has(path)) refuse('duplicate file', path);
    exact.add(path);
    // One address, one file: letter case, "x/index.html" and "x.html" must not compete.
    const route = path.toLowerCase().replace(/(^|\/)index\.html$/, '').replace(/\.html$/, '');
    if (routes.has(route)) refuse(`ambiguous route with ${routes.get(route)}`, path);
    routes.set(route, path);
  }
  if (!exact.has('index.html')) refuse('no index.html');
  for (const p of exact) for (let i = p.indexOf('/'); i > 0; i = p.indexOf('/', i + 1)) if (exact.has(p.slice(0, i))) refuse('file and folder with one name', p);
  return [...files].sort((a, b) => inOrder(a.path, b.path));
}

// Identity of a package: its files and the policy that accepted them.
export const packageId = (files) => sha256(JSON.stringify([POLICY_ID, manifestOf(files)]));
export const manifestOf = (files) => checked(files).map(({ path, bytes }) => [path, bytes.length, sha256(bytes)]);

const field = (buf, text, at, size) => buf.write(text, at, size, 'latin1');
function header(path, size) {
  const h = Buffer.alloc(512);
  let name = path, prefix = '';
  if (name.length > 100) {
    const cut = path.indexOf('/', path.length - 101);
    if (cut < 1 || cut > 155) refuse('path too long', path);
    prefix = path.slice(0, cut); name = path.slice(cut + 1);
  }
  field(h, name, 0, 100); field(h, '0000644\0', 100, 8); field(h, '0000000\0', 108, 8); field(h, '0000000\0', 116, 8);
  field(h, `${size.toString(8).padStart(11, '0')}\0`, 124, 12); field(h, '00000000000\0', 136, 12); field(h, '        ', 148, 8);
  field(h, '0', 156, 1); field(h, 'ustar\u000000', 257, 8); field(h, prefix, 345, 155);
  field(h, `${h.reduce((a, b) => a + b, 0).toString(8).padStart(6, '0')}\0 `, 148, 8);
  return h;
}
export function archive(files) {
  const parts = [];
  for (const { path, bytes } of checked(files)) parts.push(header(path, bytes.length), bytes, Buffer.alloc((512 - (bytes.length % 512)) % 512));
  return Buffer.concat([...parts, Buffer.alloc(1024)]);
}
// Reads back only what archive() writes: any other entry type, metadata or trailing byte is refused by re-encoding.
export function unpack(tar) {
  const files = [];
  let at = 0;
  const text = (a, n) => tar.toString('latin1', at + a, at + a + n).split('\0')[0];
  while (at + 512 <= tar.length && tar[at] !== 0) {
    const size = parseInt(text(124, 12), 8), prefix = text(345, 155);
    if (!Number.isSafeInteger(size) || at + 512 + size > tar.length) refuse('damaged archive');
    files.push({ path: (prefix ? `${prefix}/` : '') + text(0, 100), bytes: tar.subarray(at + 512, at + 512 + size) });
    at += 512 + Math.ceil(size / 512) * 512;
  }
  if (sha256(archive(files)) !== sha256(tar)) refuse('archive is not canonical');
  return files;
}

// The one page whose address comes from Jekyll front matter: agents/guide.txt is served as /agents.md.
export function siteFiles(files) {
  return files.flatMap(({ path, bytes }) => {
    if (path !== 'agents/guide.txt') return [{ path, bytes }];
    const m = /^---\npermalink: \/agents\.md\nlayout: null\n---\n/.exec(bytes.toString('utf8'));
    if (!m) refuse('unexpected front matter', path);
    return [{ path: 'agents.md', bytes: bytes.subarray(Buffer.byteLength(m[0])) }];
  });
}

export function fromCommit(repo, sha) {
  if (!/^[0-9a-f]{40}$/.test(sha)) refuse('a full commit id is required');
  const git = (args, input) => execFileSync('git', ['-C', repo, ...args], { input, maxBuffer: 2 ** 31 - 1 });
  const entries = git(['ls-tree', '-r', '-z', sha]).toString('utf8').split('\0').filter(Boolean).map((l) => {
    const [, mode, type, id, path] = /^(\d+) (\w+) ([0-9a-f]+)\t([^]*)$/.exec(l);
    return { mode, type, id, path };
  }).filter((e) => !NOT_SERVED.has(e.path.split('/')[0]) && !/(^|\/)\.gitattributes$/.test(e.path));
  for (const e of entries) if (e.type !== 'blob' || !['100644', '100755'].includes(e.mode)) refuse('link or submodule', e.path);
  const out = git(['cat-file', '--batch'], entries.map((e) => `${e.id}\n`).join(''));
  let at = 0;
  return siteFiles(entries.map((e) => {
    const nl = out.indexOf(10, at), size = Number(out.toString('latin1', at, nl).split(' ')[2]);
    const bytes = out.subarray(nl + 1, nl + 1 + size);
    at = nl + 2 + size;
    return { path: e.path, bytes };
  }));
}

export function difference(before, after) {
  const a = new Map(before.map((r) => [r[0], r[2]])), b = new Map(after.map((r) => [r[0], r[2]]));
  return [...new Set([...a.keys(), ...b.keys()])].filter((p) => a.get(p) !== b.get(p)).sort(inOrder);
}
// Which files each kind of publication may change. Only 'data' may touch the data outputs.
const EDITORIAL = /^(blog|news|newsletter|companies)\/|^sitemap\.xml$/;
export function allowedChange(kind, before, after) {
  const changed = difference(before, after);
  const bad = kind === 'editorial' ? changed.filter((p) => !EDITORIAL.test(p))
    : kind === 'code' ? changed.filter((p) => p.startsWith('data/') && p !== 'data/public/release.json')
      : kind === 'data' ? [] : refuse('unknown kind', kind);
  if (bad.length) refuse(`a ${kind} publication cannot change ${bad.length} file(s)`, bad[0]);
  return changed;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const files = fromCommit(process.argv[2], process.argv[3]);
  const tar = archive(files);
  console.log(JSON.stringify({ commit: process.argv[3], files: files.length, bytes: tar.length, sha256: sha256(tar), policy: POLICY_ID, package: packageId(files) }));
}
