// Read-only gate. Run before pushing with node tools/check-maintenance.mjs origin/main
// or pass --staged for the index. CI supplies the base SHA. Never print matched data.
import { execFileSync, spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { pathToFileURL } from 'node:url';
import { once } from 'node:events';

const rules = [
  ['github', /(?:gh[pousr]_[A-Za-z0-9]{36,}|github_pat_[A-Za-z0-9_]{60,})/],
  ['payment', /(?:(?:sk|rk)_(?:live|test)_|whsec_)[A-Za-z0-9]{24,}/],
  ['provider', /(?:sk-(?:proj-|svcacct-)?[A-Za-z0-9_-]{32,}|re_[A-Za-z0-9_]{30,}|AIza[A-Za-z0-9_-]{35})/],
  ['private-key', /-----BEGIN (?:RSA |EC |OPENSSH |ENCRYPTED )?PRIVATE KEY-----/],
  ['assignment', /\b(?:ADMIN_TOKEN|CLOUDFLARE_API_TOKEN|OPENAI_API_KEY|RESEND_API_KEY|STRIPE_SECRET_KEY|STRIPE_WEBHOOK_SECRET)\b["']?\s*[:=]\s*["']?[A-Za-z0-9_./+=-]{24,}/i],
];
export const secretRule = line => rules.find(([, pattern]) => pattern.test(line))?.[0];
export function lockProblem(json) {
  const packages = JSON.parse(json).packages;
  if (!packages || !Object.hasOwn(packages, '')) return true;
  return Object.entries(packages).some(([path, p]) => path && (
    !/^https:\/\/registry\.npmjs\.org\//.test(p.resolved ?? '') ||
    !/^sha512-[A-Za-z0-9+/]{86}==$/.test(p.integrity ?? '')
  ));
}
export function reviewRule(file, line) {
  if (/^\.github\/workflows\/.*\.ya?ml$/.test(file)) {
    if (/^\s*(?:-\s*)?uses\s*:/.test(line) &&
        !/^\s*(?:-\s*)?uses:\s*(?:actions\/(?:checkout|setup-node)@v4|google-github-actions\/auth@v3)\s*(?:#.*)?$/.test(line)) return 'review-action';
    if (/^\s*(?:permissions\s*:|pull_request_target\s*:|[\w-]+\s*:\s*['"]?write\b)/.test(line)) return 'review-permissions';
  }
  if (/^ops\/simulators\/.*\/requirements\.txt$/.test(file) && !/^\s*(?:#|$)/.test(line)) {
    if (!/^[\w.-]+==\d+(?:\.\d+)+\s*$/.test(line)) return 'python-source-or-pin';
    if (!['pybullet==3.2.7', 'newton==1.1.0', 'warp-lang==1.13.0', 'numpy==2.4.4',
      'genesis-world==1.4.6', 'torch==2.15.0', 'matplotlib==3.11.2'].includes(line.trim())) return 'review-python-version';
  }
}
function git(...args) {
  return execFileSync('git', args, { encoding: 'utf8', stdio: ['ignore','pipe','pipe'], maxBuffer: 8*1024*1024 });
}
export async function inspect(base) {
  if (!base || base.startsWith('-') && base !== '--staged') throw new Error();
  const staged = base === '--staged';
  const rev = staged ? 'HEAD' : git('rev-parse','--verify','--end-of-options',base+'^{commit}').trim();
  const findings = new Set();
  const command = staged ? ['diff','--cached'] : ['log','--format=', '--full-history','--diff-merges=first-parent',rev+'..HEAD'];
  const proc = spawn('git',[...command,'-p','-U0','--no-ext-diff','--no-textconv','--no-color','--no-renames','--src-prefix=a/','--dst-prefix=b/','--'],{stdio:['ignore','pipe','ignore']});
  const done = once(proc,'close');
  let file = '', hunk = false;
  for await (const line of createInterface({input:proc.stdout,crlfDelay:Infinity})) {
    if (line.startsWith('diff --git ')) { file=''; hunk=false; }
    else if (!hunk && line.startsWith('+++ ')) file = line.slice(4).replace(/^b\//,'').trimEnd();
    else if (line.startsWith('@@ ')) hunk=true;
    else if (hunk && line.startsWith('+')) {
      const value = line.slice(1);
      const rule = secretRule(value) || reviewRule(file,value);
      if (rule) {
        const path = !secretRule(file) && /^[a-zA-Z0-9._/-]{1,220}$/.test(file) ? file : '[redacted path]';
        findings.add(rule+' in '+path);
      }
    }
  }
  if ((await done)[0] !== 0) throw new Error();
  for (const root of ['server','tools']) {
    const file = root+'/package-lock.json';
    if (lockProblem(git('show',(staged ? '' : 'HEAD')+':'+file))) findings.add('registry or integrity in '+file);
  }
  return [...findings];
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    let base = process.argv[2];
    if (!base && process.env.GITHUB_ACTIONS === 'true') {
      const event = JSON.parse(readFileSync(process.env.GITHUB_EVENT_PATH,'utf8'));
      base = event.pull_request?.base?.sha ?? event.before ?? 'origin/main';
    }
    const issues = await inspect(base);
    if (issues.length) {
      console.error('Maintenance checks require review:', issues.length);
      for (const issue of issues.slice(0,20)) console.error('Review '+issue);
      process.exitCode = 1;
    } else console.log('Maintenance checks passed.');
  } catch {
    console.error('Maintenance checks incomplete. Check the base revision, Git history and lockfiles.');
    process.exitCode = 2;
  }
}
