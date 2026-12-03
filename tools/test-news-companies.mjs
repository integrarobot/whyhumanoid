// Manufacturing evidence is part of the company-profile publication contract.
import './test-manufacturing.mjs';
// Company news histories (Javier, 2 Dec 2026): the reviewed sidecar editorial/news-companies.json, its release guard,
// the canonical company resolution, the company page section, the directory columns and Related companies on item
// pages. Synthetic stores and companies in memory (never written to editorial/ or the site), plus checks of the
// committed sidecar against the real store and model.
//   node --no-warnings --test tools/test-news-companies.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { newsContentSha, readStore, itemId, itemTextSha, madridToday, readyEditions, readyNewsGroups } from './editorial-model.mjs';
import { planIngest } from './editorial.mjs';
import { editorialPages, renderMarkdown } from './editorial-view.mjs';
import { applyDecisions, planApply, candidateIndex, companyNews, companyResolver, incremental, itemCandidates, newsCompanyProblems, newsInventory, readNewsCompanies } from './news-companies-model.mjs';
import { EMPTY_NEWS, RECENT_NEWS, directoryNewsCells, relatedCompaniesHtml, renderCompanyNews } from './news-companies-view.mjs';

const root = new URL('../', import.meta.url);
const TODAY = '2026-12-02';

// ---------- synthetic fixtures ----------
const item = (position, body, headline = `Synthetic headline ${position}`) => ({ position, headline, body_markdown: body });
const roundup = (date, slug, items) => ({
  id: `roundup-${date}-${slug}`, title: `Synthetic roundup ${slug}`, publication: 'Integrarobot', published_on: date, language: 'en',
  review: { status: 'reviewed', by: 'Synthetic reviewer', evidence: 'SYNTHETIC FIXTURE' }, items,
});
const storeOf = (roundups, extra = {}) => ({
  config: { published: true, embargo_until: '2026-11-27', scope: { years: [2025, 2026] } },
  inventory: { source: {}, pagination: { pages: [], exhausted: false }, complete: false, completeness: null, editions: [] },
  editions: new Map(), originals: new Map(), roundups: new Map(roundups.map((r) => [r.id, r])), headlines: null, ...extra,
});
const src = (n) => `[source ${n}](https://news.example.com/${n})`;
const ROUNDUPS = [
  roundup('2026-11-20', 'alpha', [
    item(1, `Acme Robotics raises a round led by Beta Capital. ${src(1)}`),
    item(2, `A university lab makes an Acme Walker X1 dance. ${src(2)}`),
    item(3, `Policy makers discuss humanoid safety. ${src(3)}`),
  ]),
  roundup('2026-11-20', 'beta', [item(1, `Acme Robotics opens a plant. ${src(4)}`, 'Repeated headline')]),
  roundup('2026-11-25', 'gamma', [item(1, `Acme Robotics ships units. ${src(5)}`, 'Repeated headline'), item(2, `Figure skating meets robotics. ${src(6)}`)]),
];
const company = (id, name, slug, extra = {}) => ({ id, name, names: [name], path: `/companies/${slug}/`, organization_ids: [], hosts: [], robotList: [], ...extra });
function syntheticModel() {
  const acme = company('mfr_acme', 'Acme Robotics', 'acme', { organization_ids: ['org_acme'], hosts: ['acme.example'] });
  const beta = company('org_beta_capital', 'Beta Capital', 'beta-capital');
  const figure = company('org_figure', 'Figure', 'figure');
  const twinA = company('mfr_twin', 'Twin Robot', 'twin-a', { organization_ids: ['org_twin'] });
  const twinB = company('mfr_twin_b', 'Twin Robot Co', 'twin-b', { organization_ids: ['org_twin'] });
  const walker = { id: 7, name: 'Walker X1', path: '/humanoids/acme-walker-x1-7/', maker: acme };
  acme.robotList = [walker];
  const companies = [acme, beta, figure, twinA, twinB];
  return { companies, robots: [walker], companyByName: (n) => companies.find((c) => c.name.toLowerCase() === String(n).toLowerCase()) ?? null };
}
const decide = (store, model, decisions, reviewer = 'Synthetic reviewer') => applyDecisions(null, decisions, newsInventory(store, TODAY), model, { reviewer, date: TODAY });
const baseDecisions = () => [
  { id: 'roundup-2026-11-25-gamma/01', disposition: 'matched', relations: [{ company: 'mfr_acme', relation: 'subject' }] },
  { id: 'roundup-2026-11-25-gamma/02', disposition: 'not_company_specific' },
  { id: 'roundup-2026-11-20-alpha/01', disposition: 'matched', relations: [{ company: 'org_acme', relation: 'subject' }, { company: 'org_beta_capital', relation: 'participant' }] },
  { id: 'roundup-2026-11-20-alpha/02', disposition: 'matched', relations: [{ company: 'mfr_acme', relation: 'platform_used', robot: 7 }], unmatched_names: ['Example University'] },
  { id: 'roundup-2026-11-20-alpha/03', disposition: 'not_company_specific' },
  { id: 'roundup-2026-11-20-beta/01', disposition: 'matched', relations: [{ company: 'mfr_acme', relation: 'subject' }] },
];
const errorsOf = (sidecar, store, model) => newsCompanyProblems(sidecar, newsInventory(store, TODAY), model, { today: TODAY }).errors;

test('one effective-content hash: text (or headline fallback) plus correction, without touching the editorial hashes', () => {
  const it = item(1, 'Body text.');
  assert.equal(newsContentSha(it), newsContentSha({ ...it }), 'stable');
  assert.notEqual(newsContentSha(it), newsContentSha(it, { date: '2026-12-01', text: 'Fixed.', sources: ['https://a.example.com'] }), 'a correction changes it');
  assert.notEqual(newsContentSha(it), newsContentSha({ ...it, body_markdown: 'Other text.' }), 'a text change changes it');
  assert.equal(newsContentSha({ position: 1, headline: 'Only a headline', body_markdown: '' }), newsContentSha({ position: 1, headline: 'Only a headline', body_markdown: '  ' }), 'headline fallback');
  assert.equal(itemTextSha(it), itemTextSha({ ...it }), 'the body hash of the headlines file is unchanged by this layer');
});

test('canonical aliases, multi-company items, platform_used and equal-date source order', () => {
  const store = storeOf(ROUNDUPS);
  const model = syntheticModel();
  const sidecar = decide(store, model, baseDecisions());
  assert.deepEqual(errorsOf(sidecar, store, model), []);
  const news = companyNews(sidecar, newsInventory(store, TODAY), model);
  const acme = news.byCompany.get('/companies/acme/');
  assert.deepEqual(acme.map((l) => l.news.id), ['roundup-2026-11-25-gamma/01', 'roundup-2026-11-20-alpha/01', 'roundup-2026-11-20-alpha/02', 'roundup-2026-11-20-beta/01'], 'newest first; same date in source order');
  assert.equal(sidecar.items['roundup-2026-11-20-alpha/01'].relations[0].company_path, '/companies/acme/', 'an organisation id resolves to its canonical page');
  assert.deepEqual(news.byItem.get('roundup-2026-11-20-alpha/01').map((l) => [l.company.name, l.relation]), [['Acme Robotics', 'subject'], ['Beta Capital', 'participant']]);
  const platform = acme.find((l) => l.relation === 'platform_used');
  assert.equal(platform.label, 'Third-party work using the Acme Robotics Walker X1');
  assert.equal(platform.robot.id, 7);
  assert.equal(news.byCompany.get('/companies/beta-capital/').length, 1);
  assert.equal(news.byCompany.has('/companies/figure/'), false, 'a generic name in an unrelated story links nothing');
});

test('the guard rejects unknown, duplicate, ambiguous and foreign-robot relations, unknown items, invalid dates and missing reviews', () => {
  const store = storeOf(ROUNDUPS);
  const model = syntheticModel();
  const good = decide(store, model, baseDecisions());
  const mutate = (fn) => { const s = structuredClone(good); fn(s); return errorsOf(s, store, model).join('\n'); };
  assert.match(mutate((s) => { s.items['roundup-2026-11-25-gamma/01'].relations[0].company = 'mfr_nobody'; }), /unknown company id mfr_nobody/);
  assert.match(mutate((s) => { s.items['roundup-2026-11-25-gamma/01'].relations.push({ ...s.items['roundup-2026-11-25-gamma/01'].relations[0] }); }), /duplicate company mfr_acme/);
  assert.match(mutate((s) => { s.items['roundup-2026-11-25-gamma/01'].relations.push({ company: 'org_acme', company_path: '/companies/acme/', relation: 'participant' }); }), /already related to this item/);
  assert.match(mutate((s) => { s.items['roundup-2026-11-25-gamma/01'].relations[0] = { company: 'org_twin', company_path: '/companies/twin-a/', relation: 'subject' }; }), /reaches more than one page/);
  assert.match(mutate((s) => { s.items['roundup-2026-11-25-gamma/01'].relations[0].robot = 99; }), /not a catalogue robot/);
  assert.match(mutate((s) => { s.items['roundup-2026-11-20-alpha/01'].relations[1].robot = 7; }), /not a robot of Beta Capital/);
  assert.match(mutate((s) => { s.items['roundup-2026-11-25-gamma/01'].relations[0].relation = 'mentioned'; }), /relation must be one of/);
  assert.match(mutate((s) => { s.items['roundup-2099-01-01-nope/01'] = s.items['roundup-2026-11-25-gamma/02']; }), /unknown or unpublished News item/);
  assert.match(mutate((s) => { s.items['roundup-2026-11-25-gamma/02'].reviewed_on = '2026-02-30'; }), /reviewed_on must be a real date/);
  assert.match(mutate((s) => { s.items['roundup-2026-11-25-gamma/02'].reviewed_on = '2026-12-03'; }), /reviewed_on must be a real date/);
  assert.match(mutate((s) => { s.items['roundup-2026-11-25-gamma/02'].reviewer = ' '; }), /named reviewer/);
  assert.match(mutate((s) => { delete s.items['roundup-2026-11-25-gamma/02']; }), /no assessment/);
  assert.match(mutate((s) => { s.items['roundup-2026-11-25-gamma/02'].disposition = 'matched'; }), /matched needs at least one relation/);
  assert.match(mutate((s) => { s.items['roundup-2026-11-25-gamma/02'].relations = good.items['roundup-2026-11-25-gamma/01'].relations; }), /only a matched item carries relations/);
  assert.match(mutate((s) => { s.items['roundup-2026-11-25-gamma/02'].disposition = 'no_catalogue_match'; }), /lists the companies it names/);
  assert.match(mutate((s) => { s.items['roundup-2026-11-25-gamma/02'].extra = 1; }), /unknown fields extra/);
  assert.match(mutate((s) => { s.version = 2; }), /expected \{ version: 1/);
  // needs_review is allowed, reported and shows nothing.
  const open = structuredClone(good);
  open.items['roundup-2026-11-25-gamma/01'] = { ...open.items['roundup-2026-11-25-gamma/01'], disposition: 'needs_review', note: 'Which Acme?' };
  delete open.items['roundup-2026-11-25-gamma/01'].relations;
  const p = newsCompanyProblems(open, newsInventory(store, TODAY), model, { today: TODAY });
  assert.deepEqual(p.errors, []);
  assert.deepEqual(p.needsReview, [{ id: 'roundup-2026-11-25-gamma/01', note: 'Which Acme?' }]);
  assert.equal(companyNews(open, newsInventory(store, TODAY), model).byItem.has('roundup-2026-11-25-gamma/01'), false);
});

test('a changed text or a new correction makes the assessment stale; a changed mapping is reported', () => {
  const store = storeOf(ROUNDUPS);
  const model = syntheticModel();
  const sidecar = decide(store, model, baseDecisions());
  const edited = storeOf(ROUNDUPS.map((r) => (r.id.endsWith('gamma') ? { ...r, items: [item(1, `Acme Robotics ships more units. ${src(5)}`, 'Repeated headline'), r.items[1]] } : r)));
  assert.match(errorsOf(sidecar, edited, model).join('\n'), /gamma\/01: stale assessment/);
  assert.equal(companyNews(sidecar, newsInventory(edited, TODAY), model).byItem.has('roundup-2026-11-25-gamma/01'), false, 'a stale relation is never shown');
  const inv = newsInventory(store, TODAY);
  const corrected = inv.map((x) => (x.id === 'roundup-2026-11-25-gamma/02' ? { ...x, content_sha256: newsContentSha(x.item, { date: '2026-12-01', text: 'Fixed.', sources: ['https://a.example.com'] }) } : x));
  assert.match(newsCompanyProblems(sidecar, corrected, model, { today: TODAY }).errors.join('\n'), /gamma\/02: stale assessment/);
  // A company id that now reaches another page than the one reviewed fails the release and is not shown there.
  const moved = structuredClone(sidecar);
  moved.items['roundup-2026-11-25-gamma/01'].relations[0].company_path = '/companies/acme-old/';
  const p = newsCompanyProblems(moved, inv, model, { today: TODAY });
  assert.match(p.errors.join('\n'), /gamma\/01 relation 1: mfr_acme was reviewed for \/companies\/acme-old\/ but now reaches \/companies\/acme\/; review it again/);
  assert.deepEqual(p.mappingChanges, [{ id: 'roundup-2026-11-25-gamma/01', company: 'mfr_acme', reviewed: '/companies/acme-old/', now: '/companies/acme/' }]);
  const shown = companyNews(moved, inv, model);
  assert.equal(shown.byItem.has('roundup-2026-11-25-gamma/01'), false, 'the moved relation is not rendered');
  assert.equal(shown.byCompany.get('/companies/acme/').some((l) => l.news.id === 'roundup-2026-11-25-gamma/01'), false);
  assert.deepEqual(incremental(moved, inv, model, p).mapping_changed, p.mappingChanges, 'and it is listed for review');
  // A new explicit review refreshes it.
  const again = applyDecisions(moved, [{ id: 'roundup-2026-11-25-gamma/01', disposition: 'matched', relations: [{ company: 'mfr_acme', relation: 'subject' }] }], inv, model, { reviewer: 'Synthetic reviewer', date: TODAY });
  assert.deepEqual(newsCompanyProblems(again, inv, model, { today: TODAY }).errors, []);
});

test('apply checks decisions before writing: invalid input records nothing, an exact retry changes nothing', () => {
  const store = storeOf(ROUNDUPS);
  const model = syntheticModel();
  const inv = newsInventory(store, TODAY);
  const sidecar = decide(store, model, baseDecisions());
  const before = JSON.stringify(sidecar);
  const plan = (decisions, opts = {}) => planApply(sidecar, decisions, inv, model, { reviewer: 'Synthetic reviewer', date: TODAY, today: TODAY, ...opts });
  const ok = { id: 'roundup-2026-11-25-gamma/02', disposition: 'not_company_specific' };
  const cases = [
    [[{ ...ok, disposition: 'matched', relations: [{ company: 'mfr_acme', relation: 'mentioned' }] }], /relation must be one of/],
    [[ok], /named reviewer/, { reviewer: ' ' }],
    [[ok], /review date 2026-02-30/, { date: '2026-02-30' }],
    [[ok], /review date 2026-12-31/, { date: '2026-12-31' }],
    [[{ ...ok, extra: 1 }], /unknown fields extra/],
    [[{ ...ok, disposition: 'matched', relations: [{ company: 'mfr_acme', relation: 'subject', path: '/x/' }] }], /unknown relation fields path/],
    [[{ ...ok, id: 'roundup-2099-01-01-nope/01' }], /not a ready News item/],
    [[ok, ok], /decided twice/],
    [[{ ...ok, disposition: 'matched', relations: [{ company: 'mfr_nobody', relation: 'subject' }] }], /company mfr_nobody is unknown/],
    [[{ ...ok, disposition: 'matched', relations: [{ company: 'org_beta_capital', relation: 'subject', robot: 7 }] }], /not a robot of Beta Capital/],
    [[{ ...ok, disposition: 'no_catalogue_match' }], /lists the companies it names/],
    [[], /non-empty list/],
  ];
  for (const [decisions, re, opts] of cases) {
    const r = plan(decisions, opts);
    assert.match(r.problems.join('\n'), re);
    assert.equal(r.next, null, `${re}: nothing to write`);
  }
  assert.equal(JSON.stringify(sidecar), before, 'the current sidecar is untouched');
  const retry = plan(baseDecisions());
  assert.deepEqual(retry.problems, []);
  assert.equal(retry.unchanged, true, 'an exact retry is a no-op');
  // A partial review can still be staged: other items keep their state.
  const partial = planApply(null, [ok], inv, model, { reviewer: 'Synthetic reviewer', date: TODAY, today: TODAY });
  assert.deepEqual(partial.problems, []);
  assert.deepEqual(Object.keys(partial.next.items), ['roundup-2026-11-25-gamma/02']);
});

test('incremental: new and changed items, and unmatched names that now resolve', () => {
  const store = storeOf(ROUNDUPS);
  const model = syntheticModel();
  const decisions = baseDecisions();
  decisions[1] = { id: 'roundup-2026-11-25-gamma/02', disposition: 'no_catalogue_match', unmatched_names: ['Gamma Skating Club'] };
  const sidecar = decide(store, model, decisions.slice(0, 5));
  const inv = newsInventory(store, TODAY);
  let inc = incremental(sidecar, inv, model, newsCompanyProblems(sidecar, inv, model, { today: TODAY }));
  assert.deepEqual(inc.new, ['roundup-2026-11-20-beta/01']);
  assert.deepEqual(inc.newly_resolvable, []);
  const later = { ...model, companies: [...model.companies, company('org_gamma', 'Gamma Skating Club', 'gamma-skating-club')] };
  later.companyByName = (n) => later.companies.find((c) => c.name === n) ?? null;
  inc = incremental(sidecar, inv, later, newsCompanyProblems(sidecar, inv, later, { today: TODAY }));
  assert.deepEqual(inc.newly_resolvable, [{ id: 'roundup-2026-11-25-gamma/02', names: [{ name: 'Gamma Skating Club', company: 'org_gamma', path: '/companies/gamma-skating-club/' }] }], 'an unmatched item is proposed again once its company exists');
  const rematched = applyDecisions(sidecar, [{ id: 'roundup-2026-11-25-gamma/02', disposition: 'matched', relations: [{ company: 'org_gamma', relation: 'subject' }] }], inv, later, { reviewer: 'Synthetic reviewer', date: TODAY });
  assert.equal(companyNews(rematched, inv, later).byCompany.get('/companies/gamma-skating-club/').length, 1, 'unmatched to matched');
});

test('candidates are proposals: generic names need context, platform hosts never identify a company', () => {
  const model = syntheticModel();
  const index = candidateIndex(model);
  const x = (text) => ({ headline: '', text, correction: null });
  const figure = itemCandidates(x('Figure skating meets robotics.'), index).find((c) => c.name === 'Figure');
  assert.equal(figure.generic, true, 'Figure is generic');
  assert.equal(itemCandidates(x('Acme Robotics opens a plant.'), index).find((c) => c.name === 'Acme Robotics').generic, false);
  assert.deepEqual(itemCandidates(x('A repo: [code](https://github.com/acme/walker)'), index), [], 'a GitHub link proposes nothing');
  assert.equal(itemCandidates(x('[site](https://www.acme.example/news)'), index)[0].via[0], 'domain:acme.example', 'an own domain proposes the company');
  assert.equal(companyResolver(model)('org_twin').error, 'ambiguous');
});

test('drafts, embargo and future roundups: only ready items are inventoried, and nothing shows while the section is not live', () => {
  const pkg = JSON.parse(readFileSync(new URL('tools/fixtures/editorial/package.synthetic.json', root), 'utf8'));
  const { next, problems } = planIngest(storeOf([]), pkg);
  assert.deepEqual(problems, []);
  const ready = new Set(newsInventory({ ...next, roundups: new Map() }, TODAY).map((x) => x.group.id));
  assert.equal(ready.has('nl-2026-01-20-synthetic-second'), false, 'a draft translation is not a ready item');
  const future = storeOf([...ROUNDUPS, roundup('2026-12-20', 'later', [item(1, `Acme Robotics later. ${src(9)}`)])]);
  assert.equal(newsInventory(future, TODAY).some((x) => x.id.startsWith('roundup-2026-12-20')), false, 'a roundup dated after today is not ready');
  const model = syntheticModel();
  const sidecar = decide(storeOf(ROUNDUPS), model, baseDecisions());
  assert.deepEqual(errorsOf(sidecar, future, model), [], 'a future roundup needs no assessment yet');
  assert.equal(companyNews(sidecar, newsInventory(storeOf(ROUNDUPS), TODAY), model, { live: false }).byCompany.size, 0, 'embargo: nothing shown');
});

test('company section: five most recent, complete older history by year in native disclosures, full text, no script', () => {
  const items = Array.from({ length: 9 }, (_, i) => item(i + 1, `Acme Robotics news number ${i + 1}. ${src(i + 10)}`, `Acme item ${i + 1}`));
  const store = storeOf([roundup('2026-01-15', 'many', items.slice(0, 4)), roundup('2025-06-10', 'old', items.slice(4).map((it, i) => ({ ...it, position: i + 1 })))]);
  const model = syntheticModel();
  const inv = newsInventory(store, TODAY);
  const sidecar = decide(store, model, inv.map((x) => ({ id: x.id, disposition: 'matched', relations: [{ company: 'mfr_acme', relation: 'subject' }] })));
  const links = companyNews(sidecar, inv, model).byCompany.get('/companies/acme/');
  const html = renderCompanyNews(model.companies[0], links);
  assert.equal((html.match(/<article class="co-news-item">/g) ?? []).length, 9, 'every item is on the page');
  const firstDetails = html.indexOf('<details');
  assert.equal((html.slice(0, firstDetails).match(/<article/g) ?? []).length, RECENT_NEWS, 'five before the disclosures');
  assert.match(html, /<details class="co-news-year"><summary>2025: 4 older items<\/summary>/);
  assert.doesNotMatch(html, /<script|<details[^>]*open/);
  for (const x of inv) assert.ok(html.includes(renderMarkdown(x.text)), `${x.id}: full text through the safe renderer`);
  assert.match(html, /Published on <time datetime="2026-01-15">15 January 2026<\/time> in the roundup/);
  assert.match(renderCompanyNews(model.companies[2], []), new RegExp(EMPTY_NEWS.replace('.', '\\.')));
  assert.match(directoryNewsCells(model.companies[0], links), /href="\/companies\/acme\/#news">9<\/a><\/td><td><time datetime="2026-01-15">/);
  assert.equal(directoryNewsCells(model.companies[2], []), '<td>0</td><td class="dim">None</td>');
});

test('repeated headlines stay separate items with their own links; Related companies sits outside the item text', () => {
  const store = storeOf(ROUNDUPS);
  const model = syntheticModel();
  const sidecar = decide(store, model, baseDecisions());
  const news = companyNews(sidecar, newsInventory(store, TODAY), model);
  const html = renderCompanyNews(model.companies[0], news.byCompany.get('/companies/acme/'));
  assert.ok(html.includes('href="/news/roundup-2026-11-25-gamma/01/">Repeated headline') && html.includes('href="/news/roundup-2026-11-20-beta/01/">Repeated headline'));
  const page = ({ body, path }) => `<link rel="canonical" href="${path}"><main>${body}</main>`;
  const crumbs = () => '';
  const plain = editorialPages(store, { page, crumbs, assetVersion: () => 't', today: TODAY });
  const related = editorialPages(store, { page, crumbs, assetVersion: () => 't', today: TODAY, relatedCompanies: (id) => relatedCompaniesHtml(news.byItem.get(id)) });
  assert.deepEqual([...plain.keys()], [...related.keys()], 'same pages');
  for (const [f, html] of plain) {
    const other = related.get(f);
    const strip = other.replace(/<section class="ed-related">[\s\S]*?<\/section>\n/, '');
    assert.equal(strip, html, `${f}: identical apart from Related companies`);
    if (other !== html) assert.ok(other.indexOf('ed-related') > other.indexOf('</div>', other.indexOf('class="ed-body"')), `${f}: outside the body`);
  }
  assert.match(related.get('news/roundup-2026-11-20-alpha/01/index.html'), /Related companies<\/h2><ul><li><a href="\/companies\/acme\/#news">Acme Robotics<\/a> <span class="dim">About this company<\/span><\/li><li><a href="\/companies\/beta-capital\/#news">Beta Capital<\/a>/);
  assert.equal(related.get('news/index.html'), plain.get('news/index.html'), 'the News index is unchanged');
});

test('applying the same decisions twice gives the same sidecar (idempotent)', () => {
  const store = storeOf(ROUNDUPS);
  const model = syntheticModel();
  const once = decide(store, model, baseDecisions());
  const twice = applyDecisions(once, baseDecisions(), newsInventory(store, TODAY), model, { reviewer: 'Synthetic reviewer', date: TODAY });
  assert.equal(JSON.stringify(twice), JSON.stringify(once));
});

// ---------- the committed sidecar ----------
test('the committed sidecar covers every ready News item, current, with no structural error', async () => {
  const { publicModel } = await import('./build-pages.mjs');
  const model = publicModel();
  const store = readStore(root);
  const inv = newsInventory(store, madridToday());
  const sidecar = readNewsCompanies(root);
  const p = newsCompanyProblems(sidecar, inv, model);
  assert.deepEqual(p.errors, []);
  assert.equal(Object.keys(sidecar.items).length, inv.length, 'one assessment per ready item');
  const groups = readyNewsGroups(store, readyEditions(store), madridToday());
  assert.equal(inv.length, groups.reduce((n, g) => n + g.items.length, 0), 'the same readiness as the News pages');
  assert.doesNotMatch(JSON.stringify(sidecar), /SYNTHETIC FIXTURE|example\.com/);
  const news = companyNews(sidecar, inv, model);
  const rel = (path, id) => news.byCompany.get(path)?.find((l) => l.news.id === id);
  assert.equal(rel('/companies/boston-dynamics/', 'nl-2026-11-25-why-humanoid/04')?.relation, 'subject', 'Boston Dynamics, Spot and Orbit: subject');
  const g1 = rel('/companies/unitree/', 'nl-2026-11-25-why-humanoid/10');
  assert.equal(g1?.relation, 'platform_used', 'AHEADance using a Unitree G1: platform_used');
  assert.equal(g1?.robot?.id, 138);
  for (const path of ['/companies/unitree/', '/companies/boston-dynamics/', '/companies/figure-ai/', '/companies/1x/', '/companies/agibot/', '/companies/ubtech/', '/companies/neura/']) {
    assert.ok((news.byCompany.get(path) ?? []).length > 0, `${path} has linked news`);
  }
  assert.ok([...news.byItem.values()].some((l) => l.length >= 2), 'a multi-party story');
  assert.ok(model.companies.some((c) => !news.byCompany.has(c.path)), 'an empty company');
  for (const [id] of Object.entries(sidecar.items)) assert.ok(id === itemId(id.split('/')[0], Number(id.split('/')[1])), `${id}: a stable item id`);
});
