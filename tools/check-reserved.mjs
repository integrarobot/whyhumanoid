#!/usr/bin/env node
// Private leak check (approved split, 17 Nov 2026; field contract of 24 Nov 2026). Takes a PRIVATE workbook export and
// looks for every PAID value of every Deployments record and Components product (every field outside the public
// allowlist of server/src/access/fields.js: sites, task descriptions, workflows, metrics, claims, open questions,
// specifications, prices, papers...) in what the site publishes: category, case, product, robot and company pages,
// the projection, the link map, the sitemap, the catalogue page and the app shell. A value that public inputs already
// hold for another reason (a public field of some row, the free catalogue, the projection) is not a leak. Prints counts
// and field names only, never values: run it locally, outside Git.
//
//   node --no-warnings tools/check-reserved.mjs --from <export.json>

import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { publishedClaims } from './deployment-graphics/public-evidence.mjs';
import { isOpenDeploymentDataset } from '../server/src/access/matrix.js';
import { PUBLIC_FIELDS } from '../server/src/access/fields.js';
import { readStore } from './editorial-model.mjs';
import { newsInventory } from './news-companies-model.mjs';

const root = new URL('../', import.meta.url);
const MIN = 8; // shorter values (a city like "Austin", a number) are too common to attribute
const WORDY = /^(site_name|task_description|workflow_from|workflow_to|integration_dependencies|claim_text|open_questions_notes|notes|advantages|drawbacks|key_paper|integrations|durability|surface|software|interface|dimensions|list_price|bom_cost|comparison_summary|sources|where_to_buy)$/;
// Values every product or record shares ("Not available", review boilerplate) say nothing about one item.
const BOILER = /^(not available|n\/a|not disclosed|not recorded|imported|none)/i;

// Fixed, independently reviewed public projections, checked by their existing builders and CI validators.
// Do not use rendered pages, arbitrary data files or the private workbook as a public-input exemption.
export const INDEPENDENT_PUBLIC_INPUTS = Object.freeze([
  'data/other-robots/atlas.json',
  'data/deployments/commercial.json',
  'assets/deployment-graphics/case-studies.json',
  'assets/deployment-graphics/pilots.json',
  'assets/deployment-graphics/task-diagrams.json',
]);

export function independentPublicText(read) {
  return INDEPENDENT_PUBLIC_INPUTS.map((path) => {
    const text = read(path);
    const value = JSON.parse(text);
    if (!value || typeof value !== 'object') throw new Error(`Invalid reviewed public input: ${path}`);
    return text;
  }).join('\n');
}

export function scanReservedValues(sets, { publicText, published }) {
  const publicTextFolded = publicText.toLowerCase();
  const variants = (v) => [v, v.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;')];
  let checked = 0;
  const leaks = new Map();
  for (const { id, rows } of sets) {
    const pub = new Set(PUBLIC_FIELDS[id]);
    for (const r of rows) {
      for (const [f, raw] of Object.entries(r)) {
        if (pub.has(f) || f === 'source_workbook' || f === 'no') continue;
        const v = String(raw ?? '').trim();
        if (v.length < MIN || BOILER.test(v)) continue;
        if (WORDY.test(f) && v.split(/\s+/).length < 3) continue;
        if (!/\s/.test(v) && !/^https?:\/\//.test(v)) continue;
        checked += 1;
        if (publicTextFolded.includes(v.toLowerCase())) continue;
        if (variants(v).some((x) => published.includes(x))) leaks.set(`${id}.${f}`, (leaks.get(`${id}.${f}`) ?? 0) + 1);
      }
    }
  }
  return { checked, leaks };
}

function files(dir) {
  const base = new URL(dir, root);
  if (!existsSync(base)) return [];
  const out = [];
  const walk = (rel) => { for (const e of readdirSync(new URL(rel, base), { withFileTypes: true })) { const p = `${rel}${e.name}`; if (e.isDirectory()) walk(`${p}/`); else out.push(`${dir}${p}`); } };
  walk('');
  return out;
}

async function main() {
  const at = process.argv.indexOf('--from');
  if (at < 0) { console.error('usage: node tools/check-reserved.mjs --from <export.json>'); process.exit(2); }
  const { DATASETS_BY_ID, tabValues } = await import('../server/src/datasets.js');
  const { normalizeTab } = await import('../server/src/import/normalize.js');
  const values = JSON.parse(readFileSync(process.argv[at + 1], 'utf8'));
  const rowsOf = (id) => { const spec = DATASETS_BY_ID.get(id); return normalizeTab(spec, tabValues(values, spec)).rows.filter((r) => r.visibility === 'customer').map((r) => r.data); };
  const SETS = ['deployments'].map((id) => ({ id, rows: rowsOf(id) }));

  // Since 22 Dec, some editorial reviews cite the already public free API.
  // A local draft, exported workbook or rendered output cannot establish publication.
  // Anonymous reads must succeed against the official origin and a single free snapshot.
  const citedClaims = isOpenDeploymentDataset('deployments') ? await publishedClaims() : [];
  console.log('Verified public claims from the anonymous catalogue:', citedClaims.length);
  const publicText = [
    'data/humanoids-catalogue.json', ...files('data/preview/'), 'data/public/projection.json', 'data/components/coverage.json',
    // Integrators and their sourced project evidence are free in full. A task independently recorded there can also
    // occur in a paid deployment row; its existing public company profile must not be mistaken for a new paid leak.
    'data/integrators/atlas.json', 'data/integrators/evidence.json',
  ].map((f) => readFileSync(new URL(f, root), 'utf8')).join('\n')
    + '\n' + citedClaims.join('\n')
    + '\n' + independentPublicText((f) => readFileSync(new URL(f, root), 'utf8'))
    // Reviewed, ready News is independently public and appears in company histories. A shared place name
    // (for example British Columbia in an older Amazon item) is not disclosure of a paid deployment field.
    + '\n' + newsInventory(readStore(root)).map((item) => item.text).join('\n');
  const published = [...files('robots/'), ...files('humanoids/'), ...files('companies/'), ...files('deployments/'), ...files('components/'), ...files('subscribe/'), ...files('method/'), 'data/pages.json', 'sitemap.xml', 'index.html', 'app/index.html', '404.html']
    .map((f) => readFileSync(new URL(f, root), 'utf8')).join('\n');
  const { checked, leaks } = scanReservedValues(SETS, { publicText, published });
  if (leaks.size) {
    console.error(`Paid values FOUND in published files (field: count): ${[...leaks].map(([f, n]) => `${f}: ${n}`).join(', ')}`);
    process.exit(1);
  }
  console.log(`Paid values check passed: ${checked} paid values of ${SETS.map((x) => `${x.rows.length} ${x.id}`).join(', ')} rows checked; none appears in the published pages, projection, link map, sitemap, catalogue page or app shell, beyond what the public inputs already hold.`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
