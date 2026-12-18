// Why Humanoid? Wiki (30 Nov 2026): the reviewed source, the validator and the generated pages.
// Run: node --no-warnings --test tools/test-wiki.mjs   (CI runs it from tools/, after build-pages --check)

import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { JSDOM } from 'jsdom';
import { RESERVED_IDS, RESERVED_PREFIX, WIKI_CATEGORIES, WIKI_CATEGORIES_PACKET, WIKI_COURSE_CATEGORIES_PACKET, WIKI_FIRST_PACKET, WIKI_FIRST_SLUGS, WIKI_PACKET, WIKI_SOURCE, articlePath, readWikiModel, validateWiki, wikiUrls } from './wiki-model.mjs';
import { buildPages } from './build-pages.mjs';

const root = new URL('../', import.meta.url);
const file = (p) => readFileSync(new URL(p, root), 'utf8');
const model = readWikiModel();
// The concepts glossary (ops/wiki/2026-12-18-concepts/review.md) appends 29 articles to the 33 covered by the R2
// technical review (ops/wiki/2026-12-14-simulation-evaluation/review.md). A content change needs a new review and a new
// hash here. Earlier packets retain their own hashes and their complete articles and sources unchanged, field for
// field, in this append-only collection.
const REVIEWED_SHA = 'd34e5f9b52ff5e536387635a85c853f60270b9f5def96d2a5f24c135959841fb';
const PREVIOUS_PACKET = 'ops/wiki/2026-12-14-simulation-evaluation/articles.en.json';
const PREVIOUS_SHA = '8507a7e969b1c3dc0630edd0508a5064dd45ae79494792be8d8befe2427deed1';
const EXPORT_PACKET = 'ops/wiki/2026-12-10-export-controls/articles.en.json';
const EXPORT_SHA = '25c7c42309a4e7d233f3b235b10aeec80e3dae8829de55902fda75df2deb5446';
const COURSE_SHA = 'fe9030f6440885cc06fa8f58626ba49bd9a4cdb2fcdd53fc8c9c410dab34b914';
const COURSE_PACKET = 'ops/wiki/2026-11-30-course/articles.en.json';
const FIRST_SHA = 'b31348705ea0bd71f94ee0fc055ec993805fd17c7656b2e1d187bb7d5d7e0832';
const FIRST_SLUGS = ['actuator', 'rotary-actuator', 'linear-actuator', 'mechanical-transmission', 'gear-ratio', 'strain-wave-gearing', 'planetary-gearbox', 'planetary-roller-screw', 'cycloidal-drive', 'backdrivability'];
// The robotics concepts glossary (Javier, 18 Dec 2026): 40 supplied concepts. Twelve map to existing articles, which stay
// unchanged; 28 are new, plus a standalone lidar-versus-vision-only comparison that the existing lidar article lacks.
const GLOSSARY_SLUGS = ['quasi-direct-drive', 'amr-and-agv', 'embodiment-gap', 'rgb-d-camera', 'motion-capture', 'payload-and-duty-cycle', 'data-flywheel', 'behavior-cloning', 'collaborative-robot', 'diffusion-policy', 'structured-and-unstructured-environments', 'human-in-the-loop', 'neodymium-iron-boron-magnet', 'edge-inference', 'lidar-versus-vision-only-perception', 'bill-of-materials', 'dexterous-hand', 'mean-time-between-failures', 'moravecs-paradox', 'control-policy', 'proprioception', 'robotics-as-a-service', 'force-torque-sensor', 'tactile-sensing-and-electronic-skin', 'long-horizon-tasks', 'fleet-utilization', 'egocentric-video', 'vision-language-model', 'zero-shot-and-few-shot-generalization'];
const GLOSSARY_EXISTING = ['actuator', 'degrees-of-freedom', 'end-effector', 'lidar', 'imitation-learning', 'reinforcement-learning', 'planetary-roller-screw', 'strain-wave-gearing', 'sim-to-real-transfer', 'teleoperation', 'vision-language-action-model', 'world-model'];
const NEW_SLUGS = ['humanoid-robot', 'degrees-of-freedom', 'end-effector', 'computer-vision', 'inertial-measurement-unit', 'lidar', 'slam', 'bipedal-locomotion', 'center-of-mass', 'support-polygon', 'physical-ai', 'teleoperation', 'imitation-learning', 'reinforcement-learning', 'sim-to-real-transfer', 'domain-randomization', 'vision-language-action-model', 'world-model'];
const CONTROL_SLUGS = ['walking-balance', 'robot-kinematics', 'whole-body-control'];
const CATEGORY_ORDER = ['Humanoids', 'Deployments', 'Components', 'Integrators', 'Software', 'Simulators', 'Datasets', 'Benchmarks', 'Investment', 'Other Robots', 'Research'];
const clone = () => JSON.parse(JSON.stringify(model));
const LINK = /\[\[([^\]|]*)(?:\|([^\]]*))?\]\]/g;

test('the published source is the reviewed packet, unchanged', () => {
  const sha = (p) => createHash('sha256').update(readFileSync(new URL(p, root))).digest('hex');
  assert.equal(sha(WIKI_SOURCE), REVIEWED_SHA);
  assert.equal(sha(WIKI_PACKET), REVIEWED_SHA);
  assert.equal(sha(PREVIOUS_PACKET), PREVIOUS_SHA, 'the reviewed 33-article packet stays immutable');
  assert.equal(sha(EXPORT_PACKET), EXPORT_SHA, 'the 32-article packet stays immutable');
  const exportControls = JSON.parse(file(EXPORT_PACKET));
  assert.deepEqual(model.articles.slice(0, exportControls.articles.length), exportControls.articles);
  assert.deepEqual(model.sources.slice(0, exportControls.sources.length), exportControls.sources);
  const previous = JSON.parse(file(PREVIOUS_PACKET));
  assert.deepEqual(model.articles.slice(0, previous.articles.length), previous.articles, 'all earlier articles unchanged');
  assert.deepEqual(model.sources.slice(0, previous.sources.length), previous.sources, 'all earlier sources unchanged');
  assert.equal(sha(COURSE_PACKET), COURSE_SHA);
  const course = JSON.parse(file(COURSE_PACKET));
  assert.deepEqual(model.articles.slice(0, course.articles.length), course.articles);
  assert.deepEqual(model.sources.slice(0, course.sources.length), course.sources);
  assert.equal(sha(WIKI_FIRST_PACKET), FIRST_SHA, 'the first collection stays as history');
  assert.deepEqual(validateWiki(model), []);
  assert.equal(model.articles.length, 62);
  assert.equal(model.sources.length, 146);
  const texts = model.articles.flatMap((a) => [a.summary, ...a.sections.flatMap((s) => s.blocks.map((b) => b.text))]);
  assert.equal(texts.reduce((n, t) => n + [...t.matchAll(LINK)].length, 0), 121, 'contextual concept links');
  assert.equal(model.articles.reduce((n, a) => n + a.sections.reduce((m, s) => m + s.blocks.length, 0), 0), 344, 'cited paragraph blocks');
  assert.equal(model.articles.reduce((n, a) => n + a.infobox.length, 0), 257, 'infobox fields');
  assert.deepEqual(model.articles.map((a) => a.slug), [...FIRST_SLUGS, ...NEW_SLUGS, ...CONTROL_SLUGS, 'china-legged-robot-export-controls', 'simulation-based-robot-evaluation', ...GLOSSARY_SLUGS]);
  assert.deepEqual(WIKI_FIRST_SLUGS, FIRST_SLUGS);
  // The twelve supplied concepts that already had articles keep them, unchanged (checked above with the reviewed packet).
  for (const slug of GLOSSARY_EXISTING) assert.ok(previous.articles.some((a) => a.slug === slug), `${slug} is an existing reviewed article`);
  assert.equal(GLOSSARY_EXISTING.length + GLOSSARY_SLUGS.length, 41, '40 supplied concepts plus the standalone comparison');
  for (const a of model.articles.slice(previous.articles.length)) {
    assert.equal(a.reviewedOn, '2026-12-18', a.slug);
    assert.doesNotMatch(JSON.stringify(a), /[\u2013\u2014]|\bcrucial\b|Why Humanoid|\.md\b/i, `${a.slug}: house style and no private glossary links`);
  }
  // The first ten articles and seventeen sources are the first collection's, field for field.
  const first = JSON.parse(file(WIKI_FIRST_PACKET));
  assert.deepEqual(model.articles.slice(0, 10), first.articles);
  assert.deepEqual(model.sources.slice(0, first.sources.length), first.sources);
  assert.equal(model.seedSourceId, first.seedSourceId);
  // The category identities: the six reviewed with the course, unchanged and in order, then Deployment and operations.
  assert.deepEqual(WIKI_CATEGORIES.map((c) => ({ ...c })), JSON.parse(file(WIKI_CATEGORIES_PACKET)));
  assert.deepEqual(WIKI_CATEGORIES.slice(0, 6).map((c) => ({ ...c })), JSON.parse(file(WIKI_COURSE_CATEGORIES_PACKET)));
  assert.deepEqual(WIKI_CATEGORIES.map((c) => c.slug).slice(6), ['deployment-and-operations']);
  assert.deepEqual(WIKI_CATEGORIES.slice(0, 2).map((c) => c.slug), ['actuation', 'humanoid-robotics']);
  assert.match(file('_config.yml'), /^\s*-\s*knowledge\s*$/m, 'the source directory is not published');
});

test('the validator fails on anything a reader could not follow', () => {
  const bad = (mutate, pattern) => { const m = clone(); mutate(m); assert.match(validateWiki(m).join('\n'), pattern); };
  bad((m) => { m.articles[1].slug = 'actuator'; }, /duplicate slug/);
  bad((m) => { m.articles[0].slug = 'Actuator'; }, /invalid slug/);
  bad((m) => { m.articles[0].sections[0].blocks[0].citations = ['nope']; }, /unknown source nope/);
  bad((m) => { m.articles[0].sections[0].blocks[0].citations = []; }, /no citation/);
  bad((m) => { m.articles[0].infobox[0].sourceIds = ['emag', 'emag']; }, /repeated citation/);
  bad((m) => { m.sources[1].url = 'http://example.com/'; }, /unsafe or invalid URL/);
  bad((m) => { m.sources[1].url = 'https://user:pw@example.com/'; }, /unsafe or invalid URL/);
  bad((m) => { m.sources[1].url = 'javascript:alert(1)'; }, /unsafe or invalid URL/);
  bad((m) => { m.articles[0].summary += ' [[torque|torque]]'; }, /unknown article "torque"/);
  bad((m) => { m.articles[0].summary += ' [[actuator|itself]]'; }, /links to itself/);
  bad((m) => { m.articles[0].summary += ' [[gear-ratio'; }, /malformed concept link/);
  bad((m) => { m.articles[0].summary += ' <script>x</script>'; }, /markup is not accepted/);
  bad((m) => { m.articles[0].relatedSlugs.push('torque'); }, /related article "torque" does not exist/);
  bad((m) => { m.articles[0].categories = ['Robotics']; }, /unknown category/);
  bad((m) => { m.articles[0].sections[0].id = 'references'; }, /reserved section id/);
  // Codex review of 412dc5b: a section named like the infobox heading would duplicate its id and the contents would
  // point at the infobox. Every renderer-owned id and prefix is refused.
  for (const id of ['infobox-title', 'cat-menu', 'cat-toggle', 'wiki-q-actuator', 'wiki-all', 'cite-1-1', 'ref-2', 'wh-brand-style']) bad((m) => { m.articles[0].sections[0].id = id; }, /reserved section id/);
  bad((m) => { m.articles[0].sections[1].id = m.articles[0].sections[0].id; }, /duplicate section id/);
  bad((m) => { m.articles[0].sections[0].paragraphs = ['old']; }, /legacy field paragraphs/);
  bad((m) => { m.articles[0].sections[0].blocks[0].type = 'html'; }, /unsupported type html/);
  bad((m) => { m.sources.push({ id: 'unused', title: 'T', author: 'A', kind: 'K', url: 'https://example.com/', accessed: '2026-11-30' }); }, /unused: never cited/);
  bad((m) => { m.seedSourceId = 'missing'; }, /seedSourceId/);
});

const pages = wikiUrls(model);
const dom = (path) => new JSDOM(file(`${path.slice(1)}index.html`)).window.document;

test('seventy pages in the shared shell: canonical, indexed, one h1, the confirmed categories in order, Wiki in the footer', () => {
  assert.equal(pages.length, 70);
  assert.equal(pages.filter((p) => p.startsWith('/wiki/category/')).length, 7);
  const generated = [];
  const walk = (rel) => { for (const e of readdirSync(new URL(rel, root), { withFileTypes: true })) { if (e.isDirectory()) walk(`${rel}${e.name}/`); else generated.push(`/${rel}`); } };
  walk('wiki/');
  assert.deepEqual(generated.sort(), [...pages].sort(), 'no stale wiki page');
  for (const path of pages) {
    const d = dom(path);
    assert.equal(d.querySelector('link[rel=canonical]').href, `https://whyhumanoid.com${path}`, path);
    assert.equal(d.querySelector('meta[name=robots]'), null, `${path} is indexed`);
    assert.equal(d.querySelectorAll('h1').length, 1, path);
    assert.equal(d.documentElement.lang, 'en');
    assert.ok(d.querySelector('meta[name=description]').content.length > 40, path);
    assert.deepEqual([...d.querySelectorAll('nav.cats a')].map((a) => a.textContent), CATEGORY_ORDER, `${path}: catalogue order unchanged`);
    assert.ok([...d.querySelectorAll('nav.site-foot a')].some((a) => a.getAttribute('href') === '/wiki/' && a.textContent === 'Wiki'), `${path}: Wiki in the shared footer`);
    assert.ok(d.querySelector('img.wh-logo'), `${path}: approved logo`);
    assert.ok(d.querySelector('link[href^="/assets/pages.css"]') && d.querySelector('link[href^="/assets/wiki.css"]'), `${path}: native stylesheet first, wiki layout second`);
    const text = d.body.textContent;
    assert.doesNotMatch(text, /\b(Edit|Talk|View history|Download PDF|MediaWiki|Local preview|Not published)\b/, `${path}: no copied or nonfunctional controls`);
    // Every in-page link resolves, every id is unique, every internal link is a page of the site.
    const ids = [...d.querySelectorAll('[id]')].map((e) => e.id);
    assert.equal(new Set(ids).size, ids.length, `${path}: duplicate id`);
    for (const a of d.querySelectorAll('a[href^="#"]')) assert.ok(d.getElementById(a.getAttribute('href').slice(1)), `${path}: ${a.getAttribute('href')}`);
    for (const a of d.querySelectorAll('a[href^="/wiki/"]')) assert.ok(existsSync(new URL(`${a.getAttribute('href').slice(1).split('?')[0]}index.html`, root)), `${path}: ${a.getAttribute('href')}`);
  }
  const sitemap = file('sitemap.xml');
  for (const path of pages) assert.ok(sitemap.includes(`<loc>https://whyhumanoid.com${path}</loc>`), `sitemap ${path}`);
  const llms = file('llms.txt');
  assert.ok(llms.includes('(https://whyhumanoid.com/wiki/)'));
  for (const a of model.articles) assert.ok(llms.includes(`(https://whyhumanoid.com${articlePath(a.slug)})`), `llms.txt ${a.slug}`);
  // The registry is append-only: the first collection's thirteen addresses first, in their order, then the new ones.
  const registry = JSON.parse(file('tools/permalinks.json')).wiki;
  assert.deepEqual([...registry].sort(), [...pages].sort(), 'page registry');
  assert.deepEqual(registry.slice(0, 13), ['/wiki/', ...FIRST_SLUGS.map(articlePath), '/wiki/category/actuation/', '/wiki/category/humanoid-robotics/'], 'earlier addresses unchanged');
});

test('articles: lead, infobox, contents, sections, see also, numbered references with every back link, categories', () => {
  const allSources = new Set();
  let concept = 0;
  for (const a of model.articles) {
    const d = dom(articlePath(a.slug));
    const at = a.slug;
    assert.equal(d.querySelector('h1').textContent, a.title);
    assert.ok(d.querySelector('.wiki-lead'), at);
    assert.equal(d.querySelectorAll('.wiki-infobox dl > div').length, a.infobox.length, at);
    assert.ok(d.querySelector('.wiki-toc details[open]'), `${at}: contents open without JavaScript`);
    assert.deepEqual([...d.querySelectorAll('.wiki-toc a')].map((x) => x.getAttribute('href')), ['#top', ...a.sections.map((s) => `#${s.id}`), '#see-also', '#references'], at);
    const blocks = a.sections.flatMap((s) => s.blocks);
    assert.equal(d.querySelectorAll('.wiki-section:not(.wiki-see-also):not(.wiki-references) > p').length, blocks.length, `${at}: every block once`);
    // Citations: one numbered entry per source, numbered by first occurrence; each occurrence links there and back.
    const cites = [...d.querySelectorAll('sup.wiki-cite')];
    const expected = a.infobox.reduce((n, r) => n + r.sourceIds.length, 0) + a.summarySourceIds.length + blocks.reduce((n, b) => n + b.citations.length, 0);
    assert.equal(cites.length, expected, `${at}: every citation rendered`);
    const refs = [...d.querySelectorAll('.wiki-references li')];
    const distinct = new Set([...a.infobox.flatMap((r) => r.sourceIds), ...a.summarySourceIds, ...blocks.flatMap((b) => b.citations)]);
    assert.equal(refs.length, distinct.size, `${at}: one reference per source`);
    let seen = 0;
    for (const c of cites) {
      const n = Number(c.querySelector('a').textContent.slice(1, -1));
      assert.ok(n <= seen + 1, `${at}: numbered by first occurrence`);
      seen = Math.max(seen, n);
      const ref = d.getElementById(`ref-${n}`);
      assert.ok([...ref.querySelectorAll('.wiki-back a')].some((b) => b.getAttribute('href') === `#${c.id}`), `${at}: ${c.id} has its back link`);
    }
    for (const ref of refs) {
      const link = ref.querySelector('a[rel~=noopener]');
      const url = link.getAttribute('href');
      // Two records may cite one page for different passages (the course packet cites intro.html of Underactuated
      // Robotics twice), so a reference is matched by its address and its title.
      const s = model.sources.find((x) => (x.url === url || new URL(x.url).href === url) && x.title === link.textContent);
      assert.ok(s, `${at}: reference ${url} is a packet source`);
      allSources.add(s.id);
      assert.ok(ref.textContent.includes(s.kind) && ref.textContent.includes(`Accessed ${s.accessed}`), `${at}: ${s.id} kind and access date`);
      if (s.locator) assert.ok(ref.textContent.includes(s.locator), `${at}: ${s.id} locator`);
    }
    assert.deepEqual([...d.querySelectorAll('.wiki-see-also a')].map((x) => x.getAttribute('href')), a.relatedSlugs.map(articlePath), at);
    // Every id the renderer or the page shell writes is one the validator refuses for a section.
    const sectionIds = new Set(a.sections.map((s) => s.id));
    for (const el of d.querySelectorAll('[id]')) if (!sectionIds.has(el.id)) assert.ok(RESERVED_IDS.has(el.id) || RESERVED_PREFIX.test(el.id), `${at}: renderer id ${el.id} is not reserved`);
    assert.deepEqual([...d.querySelectorAll('.wiki-categories a')].map((x) => x.textContent), a.categories, at);
    concept += d.querySelectorAll('.wiki-lead a[href^="/wiki/"], .wiki-section:not(.wiki-see-also):not(.wiki-references) > p a[href^="/wiki/"]').length;
    const ld = JSON.parse(d.querySelector('script[type="application/ld+json"]').textContent);
    assert.equal(ld['@type'], 'TechArticle');
    // The review date stays visible ("Content checked") but is not a modification date (ops/seo/structured-data.md).
    assert.equal(ld.dateModified, undefined);
    assert.ok(d.querySelector('.wiki-date').textContent.includes(`Content checked ${a.reviewedOn}.`));
  }
  assert.equal(concept, 121, 'every contextual concept link is rendered');
  // The seed source is not cited by any article; the main page shows it with its access note, verbatim.
  const index = dom('/wiki/');
  const seed = model.sources.find((s) => s.id === model.seedSourceId);
  assert.ok(index.querySelector(`.wiki-seed a[href="${seed.url}"]`));
  assert.ok(index.querySelector('.wiki-seed').textContent.includes(seed.accessNote));
  allSources.add(seed.id);
  assert.equal(allSources.size, 146, 'all 146 sources reach a reader');
  // The seed belongs to the first collection's history: the main page says so and it supports no later article.
  assert.match(index.querySelector('.wiki-seed').textContent, /first collection/i);
  assert.match(index.querySelector('.wiki-seed').textContent, /does not support the articles added later/);
  for (const slug of [...NEW_SLUGS, ...GLOSSARY_SLUGS]) assert.ok(!JSON.stringify(model.articles.find((a) => a.slug === slug)).includes(`"${model.seedSourceId}"`), `${slug} does not cite the seed`);
  // Actuation schematics only on the first collection's articles; no drive-train drawing on a sensing or learning page.
  for (const a of model.articles) assert.equal(Boolean(dom(articlePath(a.slug)).querySelector('.wiki-diagram')), FIRST_SLUGS.includes(a.slug), `${a.slug}: schematic`);
});

test('main page and categories: every article in HTML, search by title, alias, summary and category, honest empty state', () => {
  const run = (path, search = '') => {
    const html = file(`${path.slice(1)}index.html`).replace(/<script[^>]*src="[^"]*"[^>]*><\/script>/g, '');
    const w = new JSDOM(html, { url: `https://whyhumanoid.com${path}${search}`, runScripts: 'outside-only' }).window;
    w.matchMedia = () => ({ matches: false });
    w.eval(file('assets/wiki.js'));
    return w;
  };
  const visible = (w) => [...w.document.querySelectorAll('[data-wiki-list] li')].filter((li) => !li.hidden).map((li) => li.querySelector('a').textContent);
  const type = (w, v) => { const i = w.document.querySelector('[data-wiki-filter]'); i.value = v; i.dispatchEvent(new w.Event('input')); };
  const w = run('/wiki/');
  assert.equal(visible(w).length, 62, 'all sixty-two without a query');
  assert.deepEqual(visible(w), [...model.articles].map((a) => a.title).sort((a, b) => a.localeCompare(b, 'en')), 'A to Z');
  assert.ok(w.document.querySelector('label[for=wiki-q]'), 'labelled search');
  type(w, 'Planetary gearbox');
  assert.deepEqual(visible(w), ['Planetary gearbox']);
  type(w, 'harmonic reducer');
  assert.deepEqual(visible(w), ['Strain-wave gearing'], 'alias');
  type(w, 'épicyclic');
  assert.deepEqual(visible(w), ['Planetary gearbox'], 'accent-insensitive');
  type(w, 'SLAM');
  assert.ok(visible(w).includes('Simultaneous localization and mapping'), 'a new concept by its alias');
  type(w, 'centre of mass');
  assert.deepEqual(visible(w), ['Center of mass'], 'British spelling alias');
  type(w, 'perception and sensing');
  assert.equal(visible(w).length, model.articles.filter((a) => a.categories.includes('Perception and sensing')).length, 'by category');
  type(w, 'Sim-based robot benchmarking');
  assert.deepEqual(visible(w), ['Simulation-based robot evaluation'], 'the new evaluation article resolves by its alias');
  type(w, 'MTBF');
  assert.deepEqual(visible(w), ['Mean time between failures'], 'a glossary concept by its alias');
  type(w, 'QDD');
  assert.deepEqual(visible(w), ['Quasi-direct drive'], 'a glossary actuation concept by its alias');
  type(w, 'deployment and operations');
  assert.equal(visible(w).length, model.articles.filter((a) => a.categories.includes('Deployment and operations')).length, 'the new category');
  type(w, 'zzzz');
  assert.deepEqual(visible(w), []);
  assert.equal(w.document.querySelector('[data-wiki-empty]').hidden, false);
  assert.match(w.document.querySelector('[data-wiki-status]').textContent, /0 articles match/);
  type(w, '');
  assert.equal(visible(w).length, 62);
  assert.equal(w.document.querySelector('[data-wiki-empty]').hidden, true);
  const fromAddress = run('/wiki/', '?q=roller%20screw');
  assert.equal(fromAddress.document.querySelector('[data-wiki-filter]').value, 'roller screw', 'a query in the address is applied');
  assert.ok(visible(fromAddress).includes('Planetary roller screw') && visible(fromAddress).length < 62);
  for (const c of WIKI_CATEGORIES) {
    const d = dom(`/wiki/category/${c.slug}/`);
    assert.equal(d.querySelector('h1').textContent, c.name);
    assert.equal(d.querySelectorAll('[data-wiki-list] li').length, model.articles.filter((a) => a.categories.includes(c.name)).length);
  }
  // The print control exists only with JavaScript.
  const art = new JSDOM(file('wiki/actuator/index.html')).window.document;
  assert.equal(art.querySelector('.wiki-print').hidden, true);
});

test('a withdrawn wiki address keeps answering: a retired, noindex page that points back to the Wiki', () => {
  const registry = JSON.parse(file('tools/permalinks.json'));
  registry.wiki = [...registry.wiki, '/wiki/withdrawn-concept/'];
  const { files, registry: next } = buildPages(registry);
  const html = files.get('wiki/withdrawn-concept/index.html');
  assert.ok(html, 'the retired address is generated');
  const d = new JSDOM(html).window.document;
  assert.equal(d.querySelector('meta[name=robots]')?.content, 'noindex');
  assert.ok(d.querySelector('main a[href="/wiki/"]'), 'links back to the Wiki');
  assert.equal(d.querySelector('main a[href="/companies/"]'), null, 'not to Companies');
  assert.ok(next.wiki.includes('/wiki/withdrawn-concept/'), 'the address stays in the registry');
});

test('walking balance links directly to the simulator from its cited lab section', () => {
  const page = dom('/wiki/walking-balance/');
  const action = page.querySelector('.wiki-section .wiki-resource-link');
  assert.equal(action?.getAttribute('href'), 'https://whyhumanoid.com/simulators/#humanoid');
  assert.equal(action?.textContent, 'Open the perturbation lab');
  const incorrect = clone();
  incorrect.articles.find((a) => a.slug === 'walking-balance').sections.at(-1).resourceLink.sourceId = 'cernbasher';
  assert.match(validateWiki(incorrect).join('\n'), /resource link must cite a simulator source/);
});
