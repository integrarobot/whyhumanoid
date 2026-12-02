#!/usr/bin/env node
// Company news histories: the commands. The model, validation and candidates are in tools/news-companies-model.mjs;
// the contract is in ops/editorial/README.md, "Company news histories".
//   node tools/news-companies.mjs check | candidates [--all] | incremental | coverage [--out <file>]
//   node tools/news-companies.mjs apply --from <decisions.json> --reviewer <name> [--date YYYY-MM-DD]
import { readFileSync, writeFileSync } from 'node:fs';
import { madridToday, readStore, urlsIn } from './editorial-model.mjs';
import { publicModel } from './build-pages.mjs';
import { NEWS_COMPANIES_FILE, applyDecisions, candidateIndex, companyNews, coverageReport, incremental, itemCandidates, newsCompanyProblems, newsInventory, readNewsCompanies } from './news-companies-model.mjs';

const root = new URL('../', import.meta.url);
const [cmd = 'check'] = process.argv.slice(2);
const arg = (n) => (process.argv.includes(n) ? process.argv[process.argv.indexOf(n) + 1] : null);
const out = (text) => { const f = arg('--out'); if (f) writeFileSync(f, text); else process.stdout.write(text); };
const model = publicModel();
const inventory = newsInventory(readStore(root));
const sidecar = readNewsCompanies(root);
const problems = newsCompanyProblems(sidecar, inventory, model);
if (cmd === 'check') {
  for (const e of problems.errors.slice(0, 40)) console.error(`ERROR ${e}`);
  if (problems.errors.length > 40) console.error(`... and ${problems.errors.length - 40} more`);
  for (const r of problems.needsReview) console.log(`needs_review ${r.id}: ${r.note}`);
  for (const m of problems.mappingChanges) console.log(`mapping changed ${m.id}: ${m.company} ${m.reviewed} -> ${m.now}`);
  const news = companyNews(sidecar, inventory, model);
  console.log(`News company relations ${problems.errors.length ? 'FAILED' : 'pass'}: ${inventory.length} ready items, ${problems.errors.length} errors, ${problems.needsReview.length} needs_review, ${problems.mappingChanges.length} changed mappings, ${news.byCompany.size} companies with news.`);
  process.exit(problems.errors.length ? 1 : 0);
} else if (cmd === 'candidates') {
  const aliases = JSON.parse(readFileSync(new URL('tools/relations-aliases.json', root), 'utf8'));
  const index = candidateIndex(model, aliases);
  const inc = incremental(sidecar, inventory, model, problems);
  const want = process.argv.includes('--all') ? null : new Set([...inc.new, ...inc.changed, ...inc.newly_resolvable.map((r) => r.id)]);
  const list = inventory.filter((x) => !want || want.has(x.id)).map((x) => ({
    id: x.id, published_on: x.published_on, group: x.group.title, headline: x.headline, text: x.text, correction: x.correction,
    links: urlsIn(x.text), candidates: itemCandidates(x, index), current: sidecar?.items?.[x.id] ?? null,
  }));
  out(`${JSON.stringify({ generated_for: madridToday(), items: list.length, list }, null, 2)}\n`);
} else if (cmd === 'incremental') {
  const inc = incremental(sidecar, inventory, model, problems);
  out(`${JSON.stringify(inc, null, 2)}\n`);
  console.error(`To review: ${inc.new.length} new, ${inc.changed.length} changed, ${inc.newly_resolvable.length} with names that now resolve, ${inc.mapping_changed.length} changed mappings, ${inc.needs_review.length} needs_review.`);
} else if (cmd === 'coverage') {
  out(coverageReport(sidecar, inventory, model, problems, companyNews(sidecar, inventory, model)));
} else if (cmd === 'apply') {
  const from = arg('--from');
  const reviewer = arg('--reviewer');
  const date = arg('--date') ?? madridToday();
  if (!from || !reviewer) { console.error('apply needs --from <decisions.json> and --reviewer <name>'); process.exit(2); }
  const decisions = JSON.parse(readFileSync(from, 'utf8'));
  const next = applyDecisions(sidecar, decisions, inventory, model, { reviewer, date });
  writeFileSync(new URL(NEWS_COMPANIES_FILE, root), `${JSON.stringify(next, null, 2)}\n`);
  const p = newsCompanyProblems(next, inventory, model);
  console.log(`Recorded ${decisions.length} assessments; ${Object.keys(next.items).length} in the sidecar; ${p.errors.length} errors.`);
} else {
  console.error(`unknown command ${cmd}`);
  process.exit(2);
}
