// Reproducible, reviewed presentation migration for already-public inputs. No private or paid source is read.
import { readFileSync, writeFileSync } from 'node:fs';
import { publicText } from '../server/src/public/text.js';
const root = new URL('../', import.meta.url);
export const present = (value) => typeof value === 'string' ? publicText(value) : Array.isArray(value) ? value.map(present)
  : value && typeof value === 'object' ? Object.fromEntries(Object.entries(value).map(([k,v]) => [k, present(v)])) : value;
for (const path of ['data/preview/deployments.json', 'data/preview/integrators.json', 'data/integrators/evidence.json']) {
  const file = new URL(path, root);
  const old = readFileSync(file, 'utf8');
  const value = JSON.parse(old), next = present(value);
  if (JSON.stringify(value) !== JSON.stringify(next)) writeFileSync(file, JSON.stringify(next, null, old.split('\n').length > 2 ? 1 : undefined) + '\n');
}
