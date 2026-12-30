// Routes that could publish without the coordinator. Reads workflow text only. Today's routes are listed with their
// authority; any other workflow that gains one is a problem. This is a check in review, not a barrier: the barriers
// are in the destination (D1 triggers, pointer) and in repository settings.
import { readdirSync, readFileSync } from 'node:fs';

const AUTHORITY = {
  'pages write': /^\s*pages:\s*write\b|permissions:\s*write-all/m,
  'pages deployment': /actions\/deploy-pages|\/pages\/(deployments|builds)\b|wrangler\s+pages\s+(deploy|publish)/,
  'site push': /git\s+push|^\s*contents:\s*write\b|peaceiris\/actions-gh-pages|github-pages-deploy-action/m,
  'worker deployment': /wrangler(@[\w.]+)?\s+(deploy|versions|rollback|triggers)\b|cloudflare\/wrangler-action/,
  'direct database': /wrangler(@[\w.]+)?\s+d1\s+(execute|migrations|import)|\/d1\/database\b/,
  import: /\/v1\/admin\/(import|schema)\b/,
};
export const KNOWN = { 'import-workbook.yml': ['import'] };
export const authorityOf = (text) => {
  const code = text.replace(/^\s*#.*$/gm, '');
  return Object.keys(AUTHORITY).filter((k) => AUTHORITY[k].test(code));
};
export function routeProblems(files, known = KNOWN) {
  return files.flatMap(({ name, text }) => authorityOf(text).filter((a) => !(known[name] ?? []).includes(a)).map((a) => `${name}: ${a}`));
}
export const workflows = (dir) => readdirSync(dir).filter((f) => /\.ya?ml$/.test(f)).map((name) => ({ name, text: readFileSync(`${dir}/${name}`, 'utf8') }));
