import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { PUBLIC_TEXT_RULES } from '../server/src/public/text.js';
const root = new URL('../', import.meta.url);
export function textProblems(text) {
  return PUBLIC_TEXT_RULES.filter(([, rule]) => rule.test(text)).map(([label, rule]) => `${label}: ${text.match(rule)[0]}`);
}
const files = execFileSync('git', ['ls-files', '-z'], { cwd: root }).toString().split('\0').filter(Boolean);
const failures = [];
for (const path of files) {
  if (!/^(?:index\.html|(?:humanoids|companies|deployments|integrators)\/.*\.html|data\/(?:humanoids-catalogue\.json|integrators\/.*\.json|preview\/(?:deployments|integrators)\.json))$/.test(path)) continue;
  let value = readFileSync(new URL(path, root), 'utf8');
  if (path.endsWith('.html')) value = value.replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, '').replace(/<!--[^]*?-->/g, '').replace(/<[^>]+>/g, ' ');
  for (const problem of textProblems(value)) failures.push(`${path}: ${problem}`);
}
if (failures.length) throw new Error(`Internal editorial wording in public content:\n${failures.join('\n')}`);
console.log('Public catalogue copy contains no prohibited editorial wording.');
