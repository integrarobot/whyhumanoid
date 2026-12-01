// Benchmark results pages (1 Dec 2026): proves that every observation of data/benchmarks/atlas.json is on exactly one
// static results page (/benchmarks/results/<resource>/[<n>/]) with the same id, model and configuration, benchmark and
// version, track, scope, environment, embodiment, metric, unit, value, direction, sample size, uncertainty, conditions,
// training data, comparability group, source link and locator, date and its meaning, check date, evidence status and
// limitations; that the pages are exactly the published list; that every internal link of the pages resolves; and that
// /benchmarks/ embeds neither the dataset nor the full table.
//   node tools/check-benchmark-results.mjs            reads the built pages of this checkout
// The expected text is derived here from the JSON, independently of the renderer (tools/atlas-view.mjs).
import { readFileSync, existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { JSDOM } from 'jsdom';

const root = new URL('../', import.meta.url);
const read = (f) => readFileSync(new URL(f, root), 'utf8');
const core = createRequire(import.meta.url)('../assets/atlas-core.js');
// Limits for the summary page (decoded bytes); the measured page is about 0.4 MB, the former one 8.9 MB.
export const SUMMARY_MAX_BYTES = 1_000_000;
export const SUMMARY_MAX_ROWS = 200;

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const date = (d) => { if (!d) return 'not recorded'; const [y, m, day] = d.split('-').map(Number); return `${day} ${MONTHS[m - 1]} ${y}`; };
const blank = (v) => v === null || v === undefined || v === '';
const or = (v, t = 'Not recorded') => (blank(v) ? t : String(v));
const valueText = (r) => (r.value === null ? 'Not reported' : `${r.value}${r.unit === '%' ? '%' : r.unit ? ` ${r.unit}` : ''}`);
const fileOf = (path) => `${path.slice(1)}index.html`;

// The text of a cell without its <small> notes, and the notes in order.
const main = (cell) => [...cell.childNodes].filter((n) => n.nodeName !== 'SMALL').map((n) => n.textContent).join('');
const notes = (cell) => [...cell.children].filter((n) => n.nodeName === 'SMALL').map((n) => n.textContent);

export function expectedCells(r, benchName) {
  return [
    [r.model, [or(r.model_configuration, '')]],
    [benchName, [or(r.benchmark_version, 'Version not recorded')]],
    [or(r.track), [`Task scope: ${or(r.task_scope)}`, `Environment: ${or(r.environment)}`, `Embodiment: ${or(r.embodiment)}`]],
    [r.metric, [or(r.unit, 'Unit not recorded')]],
    [valueText(r), [r.direction === 'lower' ? 'lower is better' : 'higher is better']],
    [or(r.n_evals, 'Not reported'), []],
    [or(r.uncertainty), []],
    [or(r.conditions), [`Training data: ${or(r.training_data)}`]],
    [blank(r.source_url) ? 'No link' : null, [or(r.source_locator, ''), `Date: ${date(r.result_date)}${blank(r.date_meaning) ? '' : ` · ${r.date_meaning}`}`]],
    [date(r.checked_at), [or(r.evidence_status), `Limitations: ${or(r.limitations)}`]],
    [r.id, [r.comparability_group]],
  ];
}

// Compares one rendered row with its observation; returns the differences.
export function rowProblems(tr, r, benchName, { grouped = true } = {}) {
  const out = [];
  const cells = [...tr.children];
  if (cells.length !== 11) return [`${r.id}: ${cells.length} cells`];
  expectedCells(r, benchName).forEach(([text, small], i) => {
    const cell = cells[i];
    if (text !== null && main(cell) !== text) out.push(`${r.id} cell ${i}: "${main(cell)}" is not "${text}"`);
    if (JSON.stringify(notes(cell)) !== JSON.stringify(small)) out.push(`${r.id} cell ${i} notes: ${JSON.stringify(notes(cell))} are not ${JSON.stringify(small)}`);
  });
  const ov = cells[4].querySelector('.ov')?.textContent ?? '';
  if (r.value !== null && !(ov === String(r.value) || ov.startsWith(`${r.value}%`) || ov.startsWith(`${r.value} `))) out.push(`${r.id}: value ${ov} is not ${r.value}`);
  const src = cells[8].querySelector('a');
  if (!blank(r.source_url) && src?.getAttribute('href') !== r.source_url) out.push(`${r.id}: source ${src?.getAttribute('href')} is not ${r.source_url}`);
  if (blank(r.source_url) && src) out.push(`${r.id}: a source link where none is recorded`);
  if (tr.id !== r.id || tr.dataset.grp !== r.comparability_group || tr.dataset.bm !== r.benchmark_id) out.push(`${r.id}: row attributes`);
  if (grouped && tr.closest('tbody')?.id !== `grp-${r.comparability_group}`) out.push(`${r.id}: not under its comparability group`);
  return out;
}

export function checkBenchmarkResults({ atlas = JSON.parse(read('data/benchmarks/atlas.json')), readPage = (path) => (existsSync(new URL(fileOf(path), root)) ? read(fileOf(path)) : null) } = {}) {
  const problems = [];
  const names = new Map(atlas.benchmarks.map((b) => [b.id, b.name]));
  const byId = new Map(atlas.results.map((r) => [r.id, r]));
  const paths = core.resultsPaths(atlas);
  const published = new Set(paths);
  const seen = new Map();
  let checkedRows = 0;
  const linkTargets = [];
  for (const path of paths) {
    const html = readPage(path);
    if (html === null) { problems.push(`${path}: page missing`); continue; }
    const d = new JSDOM(html).window.document;
    if (d.querySelector('meta[name=robots][content*=noindex]')) problems.push(`${path}: not indexable`);
    if (d.querySelector('link[rel=canonical]')?.getAttribute('href') !== `https://whyhumanoid.com${path}`) problems.push(`${path}: canonical`);
    if (d.querySelector('script:not([src])[type="application/json"]')) problems.push(`${path}: embeds JSON`);
    for (const a of d.querySelectorAll('main a[href^="/"]')) linkTargets.push([path, a.getAttribute('href')]);
    for (const a of d.querySelectorAll('main a[href^="#"]')) if (!d.getElementById(a.getAttribute('href').slice(1))) problems.push(`${path}: anchor ${a.getAttribute('href')} has no target`);
    for (const tr of d.querySelectorAll('table.obs tbody tr[data-res]')) {
      const r = byId.get(tr.id);
      if (!r) { problems.push(`${path}: ${tr.id} is not in the snapshot`); continue; }
      seen.set(r.id, [...(seen.get(r.id) ?? []), path]);
      problems.push(...rowProblems(tr, r, names.get(r.benchmark_id)).map((p) => `${path}: ${p}`));
      if (path !== core.pagePath(core.slugOf(r.benchmark_id), Number(path.split('/')[4]) || 1)) problems.push(`${path}: ${r.id} is on another resource's page`);
      checkedRows += 1;
    }
  }
  for (const r of atlas.results) {
    const at = seen.get(r.id) ?? [];
    if (at.length !== 1) problems.push(`${r.id}: on ${at.length} results pages${at.length ? ` (${at.join(', ')})` : ''}`);
  }
  // Every internal link of the results pages resolves to a page of this build (or to a published results page).
  for (const [from, href] of linkTargets) {
    const u = new URL(href, 'https://whyhumanoid.com');
    if (u.pathname.startsWith('/benchmarks/results/') && !published.has(u.pathname)) problems.push(`${from}: link to unpublished ${u.pathname}`);
    else if (!/\.[a-z0-9]+$/.test(u.pathname) && !existsSync(new URL(`${u.pathname.slice(1)}index.html`, root)) && u.pathname !== '/') problems.push(`${from}: link ${href} does not resolve`);
    if (u.hash && u.pathname.startsWith('/benchmarks/results/') && u.pathname !== from) {
      const html = readPage(u.pathname);
      if (html && !html.includes(`id="${u.hash.slice(1)}"`)) problems.push(`${from}: ${href} has no target`);
    }
  }
  // The summary: no embedded dataset, no full table, under the size limit; its links into the results pages resolve.
  const summary = readPage('/benchmarks/');
  if (summary !== null) {
    const bytes = Buffer.byteLength(summary);
    if (bytes > SUMMARY_MAX_BYTES) problems.push(`/benchmarks/: ${bytes} bytes, over ${SUMMARY_MAX_BYTES}`);
    if (/<script[^>]*type="application\/json"/.test(summary) || summary.includes('id="atlas-data"')) problems.push('/benchmarks/: embeds the dataset');
    if (/<template id="cmp-/.test(summary)) problems.push('/benchmarks/: pre-renders every comparison');
    const d = new JSDOM(summary).window.document;
    const rows = d.querySelectorAll('#obs tbody tr').length;
    if (rows > SUMMARY_MAX_ROWS || rows >= atlas.results.length) problems.push(`/benchmarks/: ${rows} observation rows up front`);
    for (const a of d.querySelectorAll('a[href^="/benchmarks/results/"]')) {
      const u = new URL(a.getAttribute('href'), 'https://whyhumanoid.com');
      if (!published.has(u.pathname)) problems.push(`/benchmarks/: link to unpublished ${u.pathname}`);
      else if (u.hash && !(readPage(u.pathname) ?? '').includes(`id="${u.hash.slice(1)}"`)) problems.push(`/benchmarks/: ${a.getAttribute('href')} has no target`);
    }
  }
  return { problems, pages: paths.length, rows: checkedRows, observations: atlas.results.length, unique: [...seen.values()].filter((v) => v.length === 1).length };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const { problems, pages, rows, observations, unique } = checkBenchmarkResults();
  if (problems.length) {
    console.error(`Benchmark results check FAILED (${problems.length}):\n- ${problems.slice(0, 30).join('\n- ')}`);
    process.exit(1);
  }
  console.log(`Benchmark results check passed: ${pages} pages, ${rows} rows, ${unique} of ${observations} observations each on exactly one page, every field identical to data/benchmarks/atlas.json, every link resolves.`);
}
