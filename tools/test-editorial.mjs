// Newsletter and News (editorial/): store validation, idempotent ingestion, item identity, safe rendering and the
// publication switch. Synthetic fixtures only (tools/fixtures/editorial/); they never enter editorial/ or the site.
//   node --no-warnings --test tools/test-editorial.mjs
import { test } from 'node:test';
import './test-source-radar.mjs'; // runs in CI with this file
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { DEFAULT_YEARS, HEADLINE_REVIEW_LENGTH, contentHash, coverage, editionProblems, findLinks, headlineProblems, headlineTextProblems, inventoryProblems, isLive, itemId, itemTextSha, madridToday, markdownProblems, readStore, readyEditions, readyNewsGroups, reviewedHeadline, storeProblems, urlsIn, yearsOf } from './editorial-model.mjs';
import { planIngest, planRoundup, storeFiles, stateOf } from './editorial.mjs';
import { editorialPages, editorialUrls, excerpt, inline, renderMarkdown, withoutImages } from './editorial-view.mjs';

const root = new URL('../', import.meta.url);
const read = (p) => readFileSync(new URL(p, root), 'utf8');
const fixture = () => JSON.parse(read('tools/fixtures/editorial/package.synthetic.json'));
const emptyStore = () => ({ config: { published: false, embargo_until: '2026-11-27', scope: { years: [2025, 2026] } }, inventory: { source: {}, pagination: { pages: [], exhausted: false }, complete: false, completeness: null, editions: [] }, editions: new Map(), originals: new Map() });
const ingested = (pkg = fixture()) => {
  const r = planIngest(emptyStore(), pkg);
  assert.deepEqual(r.problems, [], 'the synthetic package is valid');
  return r.next;
};
// A page frame like build-pages' own, enough to inspect what the editorial view puts in it.
const page = ({ title, path, body, noindex }) => `<title>${title}</title>${noindex ? '<meta name="robots" content="noindex">' : ''}<link rel="canonical" href="https://whyhumanoid.com${path}"><main>${body}</main>`;
const crumbs = (items) => `<nav class="crumbs">${items.map(([h, l]) => (h ? `<a href="${h}">${l}</a>` : `<span>${l}</span>`)).join('/')}</nav>`;
const redirect = (to, label) => `<meta name="robots" content="noindex"><meta http-equiv="refresh" content="0; url=${to}"><a href="${to}">${label}</a>`;
// A synthetic store has no reviewed headlines: give each of its newsletter items one, as a reviewed file would.
const syntheticHeadlines = (store) => ({
  version: 1,
  review: { written_by: 'Synthetic writer', reviewed_by: 'Synthetic reviewer', reviewed_on: '2026-11-30', method: 'SYNTHETIC FIXTURE' },
  headlines: Object.fromEntries([...store.editions].flatMap(([id, e]) => (e.more_news?.items ?? []).map((it) => [itemId(id, it.position), { headline: `Synthetic reviewed headline for item ${it.position} of ${id}`, body_sha256: itemTextSha(it) }]))),
});
const withHeadlines = (store) => (store.headlines ? store : { ...store, headlines: syntheticHeadlines(store) });
const views = (store, today = '2026-11-26', withRedirects = false) => editorialPages(withHeadlines(store), { page, crumbs, assetVersion: () => 'test', today, ...(withRedirects ? { redirect } : {}) });
// The historical items (tools/editorial-history.json, 787 on 1 Dec 2026) keep their addresses and texts; the feed adds
// items, so no test freezes the current count.
const HISTORY = JSON.parse(read('tools/editorial-history.json')).items;
function assertHistoryKept(store) {
  const ready = readyEditions(store);
  const current = new Map(readyNewsGroups(store, ready, madridToday()).flatMap((g) => g.items).map((it) => [it.id, it]));
  for (const [id, sha] of Object.entries(HISTORY)) {
    assert.ok(current.has(id), `${id}: a historical News item is still published`);
    assert.equal(itemTextSha(current.get(id)), sha, `${id}: its published text is unchanged`);
  }
  const editions = new Set(Object.keys(HISTORY).filter((id) => id.startsWith('nl-')).map((id) => id.split('/')[0]));
  for (const id of editions) assert.ok(ready.some((e) => e.id === id), `${id}: the historical Blog article is still published`);
}

test('the committed store is valid, published from the embargo date, and claims completeness only with evidence', () => {
  const store = readStore(root);
  assert.deepEqual(storeProblems(store), []);
  assert.equal(store.config.published, true, 'publication authorised by Javier on 2026-11-27');
  assert.equal(store.config.embargo_until, '2026-11-27');
  assert.deepEqual(store.state, stateOf(store, null) && { ...stateOf(store, null), last_package_sha256: store.state.last_package_sha256 }, 'state.json matches the store');
  const c = coverage(store);
  if (c.complete) assert.ok(store.inventory.pagination.exhausted && store.inventory.pagination.pages.length && store.inventory.completeness.evidence);
  assert.equal(readyEditions(store).length, [...store.editions.values()].filter((e) => e.translation.status === 'reviewed').length, 'every reviewed edition is ready');
  for (const e of store.editions.values()) assert.doesNotMatch(JSON.stringify(e), /docs\.google|drive\.google|sheets\.google|spreadsheets\/d\//, `${e.edition_id}: no Google document link`);
  for (const o of store.originals.values()) assert.doesNotMatch(JSON.stringify(o), /docs\.google|drive\.google|sheets\.google|spreadsheets\/d\//, `${o.edition_id}: no Google document link in the archived original`);
});

test('no synthetic fixture text reaches the store or the generated pages', () => {
  const files = [];
  const walk = (dir) => { for (const e of readdirSync(new URL(dir, root), { withFileTypes: true })) { const p = `${dir}${e.name}`; if (e.isDirectory()) walk(`${p}/`); else files.push(p); } };
  for (const d of ['editorial/', 'blog/', 'newsletter/', 'news/']) walk(d);
  for (const f of files) assert.doesNotMatch(read(f), /SYNTHETIC FIXTURE|example\.com|Synthetic fixture/i, f);
});

test('live sections: Blog and News pages are indexable, in the sitemap and linked from the home page and every footer', () => {
  const store = readStore(root);
  const today = madridToday();
  const built = views(store, today, true);
  const ready = readyEditions(store);
  const items = [...ready, ...store.roundups.values()].reduce((n, e) => n + e.items.length, 0);
  const pages = [...built.keys()].filter((f) => !f.startsWith('newsletter/')).sort();
  const years = yearsOf(store.config);
  const sectionPaths = ['/blog/', '/news/', ...years.flatMap((y) => [`/blog/${y}/`, `/news/${y}/`])];
  assert.equal(pages.length, sectionPaths.length + ready.length + items + (store.daily ?? []).length, 'index and year pages, one page per article and per news item');
  for (const f of pages) assert.doesNotMatch(built.get(f), /noindex/, `${f} is indexable once live`);
  if (!ready.length) for (const f of pages) assert.match(built.get(f), /are published here yet\. They appear once their English text has been reviewed\./, `${f}: honest while no edition is ready`);
  assert.match(built.get('blog/index.html'), /<h1>Blog<\/h1>/);
  assert.equal([...built.keys()].filter((f) => f.startsWith('newsletter/')).length, 1 + years.length + ready.length, 'one alias per Blog address');
  assert.deepEqual(editorialUrls(store, { today }).slice(0, sectionPaths.length), sectionPaths);
  assert.equal(editorialUrls(store, { today }).length, sectionPaths.length + ready.length + items + (store.daily ?? []).length);
  assert.deepEqual(editorialUrls(store, { today: '2026-11-26' }), [], 'nothing before the embargo date');
  const sitemap = read('sitemap.xml');
  for (const u of sectionPaths) assert.ok(sitemap.includes(`<loc>https://whyhumanoid.com${u}</loc>`), `${u} in the sitemap`);
  assert.doesNotMatch(sitemap, /\/newsletter\//, 'the former addresses are not in the sitemap');
  for (const f of ['index.html', 'about/index.html', 'method/index.html', 'blog/index.html', 'companies/tesla/index.html', 'app/index.html']) {
    const footer = read(f).match(/<nav class="site-foot"[^>]*>(.*?)<\/nav>/)?.[1] ?? '';
    const firstLinks = [...footer.matchAll(/<a href="([^"]+)">/g)].slice(0, 6).map((match) => match[1]);
    assert.deepEqual(firstLinks, ['/about/', '/answers/', '/contact/', '/blog/', '/news/', '/wiki/'], `${f}: About, Answers and Contact lead the footer, followed by the editorial links`);
  }
  assert.match(read('index.html'), /Also: <a href="\/blog\/">Blog<\/a> · <a href="\/news\/">News<\/a>/, 'the home page points to both sections');
});

test('the former /newsletter/ addresses redirect to /blog/, noindex, and only for the Blog', () => {
  const built = views(ingested(), '2026-11-27', true);
  assert.match(built.get('newsletter/index.html'), /url=\/blog\/"/);
  assert.match(built.get('newsletter/2025/index.html'), /url=\/blog\/2025\/"/);
  assert.match(built.get('newsletter/nl-2025-03-12-synthetic-first/index.html'), /noindex[\s\S]*url=\/blog\/nl-2025-03-12-synthetic-first\/"/);
  assert.equal(built.has('newsletter/nl-2026-01-20-synthetic-second/index.html'), false, 'no alias for an unpublished article');
  assert.equal([...built.keys()].filter((f) => f.startsWith('newsletter/')).length, 4);
  for (const f of ['newsletter/index.html', 'newsletter/2025/index.html', 'newsletter/2026/index.html']) assert.match(read(f), /<meta http-equiv="refresh" content="0; url=\/blog\//, `${f} committed as a redirect`);
});

test('the existing company headlines (assets/news.js, GET /v1/news) are a separate feature, untouched', () => {
  assert.match(read('assets/news.js'), /\/v1\/news\?security=/);
  assert.doesNotMatch(read('tools/editorial-view.mjs'), /v1\/news|news\.js/);
});

test('ingestion is idempotent: the same package twice writes the same files and changes nothing', () => {
  const pkg = fixture();
  const text = JSON.stringify(pkg);
  const first = ingested(pkg);
  const again = planIngest(first, pkg);
  assert.deepEqual(again.problems, []);
  assert.deepEqual(again.changes, { added: [], changed: [], unchanged: ['nl-2025-03-12-synthetic-first', 'nl-2026-01-20-synthetic-second'], originals: [], item_identity_changed: [] });
  assert.deepEqual([...storeFiles(again.next, text)], [...storeFiles(first, text)]);
  assert.equal(first.originals.size, 1, 'the Spanish original is archived separately when supplied');
  assert.equal(first.editions.get('nl-2025-03-12-synthetic-first').original_sha256, contentHash(first.originals.get('nl-2025-03-12-synthetic-first')));
  assert.equal(first.editions.get('nl-2026-01-20-synthetic-second').original_sha256, null, 'an English-only edition is accepted without a Spanish original');
});

test('ingestion is incremental and never drops an edition already ingested', () => {
  const store = ingested();
  const onlyNew = { ...fixture(), inventory: [], editions: [] };
  assert.deepEqual(planIngest(store, onlyNew).problems, [], 'a package without the old editions keeps them');
  const demote = { ...fixture(), editions: [], inventory: [{ ...fixture().inventory[0], status: 'pending' }] };
  assert.ok(planIngest(store, demote).problems.some((p) => /already ingested; the inventory may not mark it pending/.test(p)));
});

test('news items are identified by edition and position, never deduplicated by headline', () => {
  const ready = readyEditions(ingested());
  assert.deepEqual(ready.map((e) => e.id), ['nl-2025-03-12-synthetic-first'], 'only the reviewed edition is ready');
  assert.deepEqual(ready[0].items.map((i) => i.id), ['nl-2025-03-12-synthetic-first/01', 'nl-2025-03-12-synthetic-first/02']);
  const both = fixture();
  both.editions[1].translation = { ...both.editions[1].translation, status: 'reviewed', reviewed_by: 'Synthetic reviewer', reviewed_on: '2026-11-23', review_evidence: 'SYNTHETIC FIXTURE: compared.' };
  const items = readyEditions(ingested(both)).flatMap((e) => e.items);
  assert.equal(items.filter((i) => i.headline === 'Same headline in two editions').length, 2, 'the same headline in two editions stays two items');
  assert.equal(itemId('nl-2026-01-20-x', 3), 'nl-2026-01-20-x/03');
});

test('a reviewed edition, or a change of News order, needs an explicit --accept-change', () => {
  const store = ingested();
  const edited = fixture();
  edited.editions[0].title = 'Synthetic fixture edition one, corrected';
  assert.ok(planIngest(store, edited).problems.some((p) => /already reviewed; pass --accept-change nl-2025-03-12-synthetic-first/.test(p)));
  assert.deepEqual(planIngest(store, edited, { accept: ['nl-2025-03-12-synthetic-first'] }).problems, []);
  const draft = fixture();
  draft.editions[1].body_markdown += ' A draft may be corrected freely.';
  assert.deepEqual(planIngest(store, draft).problems, []);
  const reordered = fixture();
  reordered.editions[1].more_news.items.push({ position: 2, headline: 'An extra item', body_markdown: '' });
  assert.ok(planIngest(store, reordered).problems.some((p) => /change count, order or identity; pass --accept-item-change/.test(p)));
});

test('validation: identity, dates, scope, the More news split, safe Markdown, translation state', () => {
  const base = fixture();
  const bad = (mutate, pattern) => {
    const pkg = fixture();
    mutate(pkg);
    const { problems } = planIngest(emptyStore(), pkg);
    assert.ok(problems.some((p) => pattern.test(p)), `${pattern} in ${JSON.stringify(problems)}`);
  };
  bad((p) => { p.editions[1].edition_id = p.editions[0].edition_id; p.inventory[1].edition_id = p.inventory[0].edition_id; }, /listed twice/);
  bad((p) => { p.inventory[1].source_url = p.inventory[0].source_url; }, /source_url .*listed twice/);
  bad((p) => { p.editions[0].published_on = '2025-03-13'; }, /date in edition_id differs/);
  bad((p) => { p.editions[0].edition_id = 'nl-2024-03-12-old'; p.editions[0].published_on = '2024-03-12'; p.inventory[0].edition_id = 'nl-2024-03-12-old'; p.inventory[0].published_on = '2024-03-12'; }, /outside the scope years 2025, 2026|in the scope years 2025, 2026/);
  bad((p) => { p.editions[0].body_markdown += '\n\n## More news\n\n- item'; }, /still contains the More news block/);
  bad((p) => { p.editions[0].body_markdown += '\n\n<script>alert(1)</script>'; }, /raw HTML/);
  bad((p) => { p.editions[0].body_markdown += ' [x](javascript:alert(1))'; }, /not an http\(s\) URL/);
  bad((p) => { p.editions[1].body_markdown = 'Este es el texto de la edición que no está traducido para los lectores con más noticias de robótica.'; }, /looks untranslated/);
  bad((p) => { p.editions[0].translation.reviewed_by = null; }, /names reviewed_by and reviewed_on/);
  bad((p) => { p.editions[0].translation.translated_on = '2025-03-01'; }, /translated before the original was published/);
  bad((p) => { p.inventory[2].note = null; }, /inaccessible edition needs a note/);
  bad((p) => { p.editions[1].more_news.status = 'absent'; }, /is absent but lists items/);
  bad((p) => { p.editions[1].more_news = { status: 'inaccessible', note: null, items: [] }; }, /inaccessible More news block needs a note/);
  bad((p) => { p.editions[0].more_news.items[1].position = 3; }, /positions must run 1, 2, 3/);
  bad((p) => { p.editions[0].body_markdown = p.editions[0].body_markdown.replace('https://example.com/one', 'https://example.com/other'); }, /does not keep exactly the links of the original/);
  bad((p) => { p.editions[0].more_news.items.pop(); }, /2 in the original|More news items for/);
  bad((p) => { p.editions[0].original_sha256 = 'f'.repeat(64); }, /does not match the original it carries/);
  bad((p) => { p.complete = true; }, /complete needs pagination\.exhausted/);
  bad((p) => { p.editions[0].extra = 1; }, /unknown fields extra/);
  assert.ok(base.editions.length === 2);
});

test('a stale original (changed after translation) keeps the edition out of publication', () => {
  const store = ingested();
  const o = store.originals.get('nl-2025-03-12-synthetic-first');
  store.originals.set(o.edition_id, { ...o, title: 'Edición cambiada' });
  assert.ok(editionProblems(store.editions.get(o.edition_id), { original: store.originals.get(o.edition_id) }).some((p) => /stale/.test(p)));
  assert.equal(readyEditions(store).length, 0);
});

test('the renderer escapes everything and only builds safe links', () => {
  assert.equal(inline('<b>x</b> & "y"'), '&lt;b&gt;x&lt;/b&gt; &amp; &quot;y&quot;');
  assert.equal(inline('[t](javascript:alert(1))'), '[t](javascript:alert(1))');
  assert.match(inline('[a **b**](https://example.com/?q=1&r=2)'), /^<a href="https:\/\/example\.com\/\?q=1&amp;r=2" rel="noopener noreferrer">a <strong>b<\/strong><\/a>$/);
  assert.match(inline('see https://example.com/x.'), /<a href="https:\/\/example\.com\/x" rel="noopener noreferrer">https:\/\/example\.com\/x<\/a>\.$/);
  assert.equal(inline('![alt](https://example.com/i.png)'), '', 'an image is never rendered, not even as a link');
  const html = renderMarkdown('# Top\n\ntext\n\n### Sub\n\n- a\n- b\n\n1. one\n2. two\n\n> quoted');
  assert.equal(html, '<h2>Top</h2>\n<p>text</p>\n<h3>Sub</h3>\n<ul><li>a</li><li>b</li></ul>\n<ol><li>one</li><li>two</li></ol>\n<blockquote><p>quoted</p></blockquote>');
  assert.doesNotMatch(renderMarkdown('<img src=x onerror=alert(1)>'), /<img/);
});

test('pages: original and translation dates apart, source links, items in order with their parent, search markup', () => {
  const store = ingested();
  const built = views(store);
  const edition = built.get('blog/nl-2025-03-12-synthetic-first/index.html');
  assert.match(edition, /First published in Spanish on <time datetime="2025-03-12">12 March 2025<\/time> · English translation dated <time datetime="2026-11-20">20 November 2026<\/time>/);
  assert.match(edition, /<a href="https:\/\/newsletter\.example\.com\/p\/synthetic-first" rel="noopener noreferrer">Original edition<\/a>/);
  assert.doesNotMatch(edition, /ed-news|News in this edition|news roundup|Same headline in two editions|\/news\//, 'the Blog article carries no generated news section or list');
  assert.doesNotMatch(edition, /Edición sintética|FIXTURE SINTÉTICO/, 'the Spanish original is never rendered');
  const item = built.get('news/nl-2025-03-12-synthetic-first/02/index.html');
  assert.match(item, /<h1>Synthetic reviewed headline for item 2 of nl-2025-03-12-synthetic-first<\/h1>/, 'the reviewed headline heads the item page (Javier, 1 Dec 2026)');
  assert.match(item, /<title>Synthetic reviewed headline for item 2 of nl-2025-03-12-synthetic-first · News · whyhumanoid<\/title>/, 'and titles it');
  assert.match(item, /first published in Spanish on <time datetime="2025-03-12">12 March 2025<\/time>/, 'the date stays in the metadata');
  assert.doesNotMatch(item, /<h1>News, /, 'no date-only heading');
  assert.throws(() => editorialPages({ ...store, headlines: { ...syntheticHeadlines(store), headlines: {} } }, { page, crumbs, assetVersion: () => 'test', today: '2026-11-26' }), /without a reviewed headline/, 'the build refuses an item without a reviewed headline');
  assert.match(item, /Item 2 of 2 from the Blog article <a href="\/blog\/nl-2025-03-12-synthetic-first\/">Synthetic fixture edition one<\/a>/);
  assert.match(item, /rel="prev">Previous item<\/a><span><\/span>/);
  assert.equal(built.has('blog/nl-2026-01-20-synthetic-second/index.html'), false, 'a draft translation is not published');
  const list = built.get('blog/index.html');
  assert.match(list, /<form class="ed-search" role="search" hidden/);
  assert.match(list, /<h3 id="m-2025-03">March 2025<\/h3>/);
  assert.match(list, /data-ed-text="synthetic fixture edition one/);
  assert.match(built.get('blog/2026/index.html'), /No blog articles are published here yet/);
  const news = built.get('news/2025/index.html');
  assert.doesNotMatch(news, /<ol|<li value=|ed-items/, 'no automatic numbered list');
  assert.match(news, /<article class="ed-entry" data-ed-text="synthetic fixture item with a source\."><div class="ed-body">\n<p>SYNTHETIC FIXTURE item with a <a href="https:\/\/example\.com\/item-a" rel="noopener noreferrer">source<\/a>\.<\/p>\n<\/div><a class="ed-permalink" href="\/news\/nl-2025-03-12-synthetic-first\/01\/" aria-label="Permalink to news item 1 of 2, 12 March 2025">Permalink<\/a><\/article>/, 'the full body once, its source link, a separate permalink');
  assert.doesNotMatch(news, /Same headline in two editions/, 'the stored headline is not repeated over its body');
  assert.match(news, /<p>Second synthetic item<\/p>/, 'an item with no body shows its headline as its text');
  for (const html of built.values()) assert.match(html, /noindex/);
  assert.deepEqual(editorialUrls(store), []);
  const published = { ...store, config: { ...store.config, published: true } };
  assert.deepEqual(editorialUrls(published, { today: '2026-11-26' }), [], 'the switch alone does not publish before the embargo date');
  for (const html of views(published, '2026-11-26').values()) assert.match(html, /noindex/);
  assert.ok(editorialUrls(published, { today: '2026-11-27' }).includes('/news/nl-2025-03-12-synthetic-first/01/'));
  for (const html of views(published, '2026-11-27').values()) assert.doesNotMatch(html, /noindex/);
});

test('coverage counts by year, exceptions included, and never declares completeness by itself', () => {
  const c = coverage(ingested());
  assert.deepEqual([c.years[2025].ingested, c.years[2026].ingested, c.years[2026].inaccessible], [1, 1, 1]);
  assert.deepEqual(c.years[2025].translations, { reviewed: 1, draft: 0 });
  assert.equal(c.years[2025].ready_news_items, 2);
  assert.equal(c.complete, false);
});

test('embargo: the switch is refused before embargo_until (Europe/Madrid) and the date must be valid', () => {
  // The store as it stood on the embargo date: a roundup published later (30 Nov 2026) is rightly future on 27 Nov.
  const current = readStore(root);
  const store = { ...current, editions: new Map([...current.editions].filter(([, e]) => e.published_on <= '2026-11-27' && e.translation.translated_on <= '2026-11-27')), roundups: new Map([...current.roundups].filter(([, r]) => r.published_on <= '2026-11-27')) };
  store.inventory = { ...current.inventory, editions: current.inventory.editions.filter(e => store.editions.has(e.edition_id)) };
  store.originals = new Map([...current.originals].filter(([id]) => store.editions.has(id)));
  assert.ok(storeProblems(current, { today: '2026-11-27' }).some((p) => /roundup-2026-11-30-qualia-robot-data: publication date is outside the live scope/.test(p)), 'a roundup is never published before its own date');
  assert.ok(storeProblems(store, { today: '2026-11-26' }).some((p) => /published before the embargo date/.test(p)), 'the committed switch would be refused a day early');
  const on = { ...store, config: { ...store.config, published: true } };
  assert.ok(storeProblems(on, { today: '2026-11-26' }).some((p) => /published before the embargo date 2026-11-27/.test(p)));
  assert.deepEqual(storeProblems(on, { today: '2026-11-27' }), []);
  assert.ok(storeProblems({ ...store, config: { ...store.config, embargo_until: '27/11/2026' } }).some((p) => /embargo_until must be YYYY-MM-DD/.test(p)));
  assert.equal(isLive(on.config, '2026-11-26'), false);
  assert.equal(isLive(on.config, '2026-11-27'), true);
  assert.equal(isLive(store.config, '2026-11-26'), false, 'the committed switch waits for the embargo date');
  assert.equal(isLive(store.config, '2026-11-27'), true, 'and is live from it');
  assert.equal(madridToday(new Date('2026-11-26T23:30:00Z')), '2026-11-27', 'midnight in Madrid, not UTC');
});

test('a complete inventory needs evidence: listing pages, source, files, every edition accounted for, a reviewer', () => {
  const bare = { source: {}, editions: [], pagination: { pages: [], exhausted: true }, complete: true, completeness: { declared_by: 'reviewer', declared_on: '2026-11-26' } };
  const p = inventoryProblems(bare);
  for (const re of [/complete needs the listing pages read/, /complete needs source\.listing_url/, /complete needs source\.retrieved_on/, /complete needs source\.files/, /complete with no edition listed/, /complete needs completeness\.evidence/]) assert.ok(p.some((x) => re.test(x)), `${re}`);
  const pkg = fixture();
  pkg.inventory = pkg.inventory.filter((e) => e.status !== 'pending');
  pkg.source.pagination.exhausted = true;
  pkg.complete = true;
  pkg.completeness = { declared_by: 'Codex', declared_on: '2026-11-26', evidence: 'SYNTHETIC FIXTURE: every listing page read, each edition matched to a URL.' };
  const { problems, next } = planIngest(emptyStore(), pkg);
  assert.deepEqual(problems, []);
  assert.deepEqual(next.inventory.source.files, pkg.source.files, 'the converted documents and their hashes are kept as provenance');
  assert.equal(coverage(next).complete, true);
  const early = { ...pkg, completeness: { ...pkg.completeness, declared_on: '2026-11-25' } };
  assert.ok(planIngest(emptyStore(), early).problems.some((x) => /declared before the listing was read/.test(x)));
  const badHash = { ...fixture(), source: { ...fixture().source, files: [{ name: 'x.md', sha256: 'abc' }] } };
  assert.ok(planIngest(emptyStore(), badHash).problems.some((x) => /source\.files must list/.test(x)));
});

test('a same-count reorder of News items (English and original alike) is an identity change, never silent', () => {
  const draft = fixture();
  draft.editions[0].translation = { ...draft.editions[0].translation, status: 'draft', reviewed_by: null, reviewed_on: null, review_evidence: null };
  const store = ingested(draft);
  const reversed = JSON.parse(JSON.stringify(draft));
  const flip = (items) => items.reverse().map((it, i) => ({ ...it, position: i + 1 }));
  reversed.editions[0].more_news.items = flip(reversed.editions[0].more_news.items);
  reversed.editions[0].original.more_news.items = flip(reversed.editions[0].original.more_news.items);
  const refused = planIngest(store, reversed);
  assert.ok(refused.problems.some((p) => /nl-2025-03-12-synthetic-first: the News items change count, order or identity/.test(p)), JSON.stringify(refused.problems));
  const accepted = planIngest(store, reversed, { acceptItems: ['nl-2025-03-12-synthetic-first'] });
  assert.deepEqual(accepted.problems, []);
  assert.deepEqual(accepted.changes.item_identity_changed, ['nl-2025-03-12-synthetic-first']);
  // A typo fixed in an item's text keeps its identity (its links).
  const typo = JSON.parse(JSON.stringify(draft));
  typo.editions[0].more_news.items[0].body_markdown = typo.editions[0].more_news.items[0].body_markdown.replace('item with', 'item, with');
  assert.deepEqual(planIngest(store, typo).problems, []);
  // Live on the site: no flag moves a story off its address.
  const live = { ...ingested(), config: { published: true, embargo_until: '2000-01-01', scope: { years: [2025, 2026] } } };
  const liveFlip = fixture();
  liveFlip.editions[0].more_news.items = flip(liveFlip.editions[0].more_news.items);
  liveFlip.editions[0].original.more_news.items = flip(liveFlip.editions[0].original.more_news.items);
  assert.ok(planIngest(live, liveFlip, { accept: ['nl-2025-03-12-synthetic-first'], acceptItems: ['nl-2025-03-12-synthetic-first'] }).problems.some((p) => /live on the site/.test(p)));
});

test('the year scope is configurable from 2025 onwards; the historical default is 2025 and 2026', () => {
  assert.deepEqual(DEFAULT_YEARS, [2025, 2026]);
  assert.deepEqual(yearsOf(readStore(root).config).slice(0, 2), DEFAULT_YEARS);
  const pkg = fixture();
  pkg.inventory.push({ edition_id: 'nl-2027-01-06-synthetic-next', source_url: 'https://newsletter.example.com/p/next', published_on: '2027-01-06', status: 'pending', note: null });
  assert.ok(planIngest(emptyStore(), pkg).problems.some((p) => /scope years 2025, 2026/.test(p)), '2027 is refused until the scope is extended');
  const wider = { ...emptyStore(), config: { ...emptyStore().config, scope: { years: [2025, 2026, 2027] } } };
  assert.deepEqual(planIngest(wider, pkg).problems, []);
  assert.ok(Object.keys(coverage(planIngest(wider, pkg).next).years).includes('2027'));
  assert.ok(views(planIngest(wider, pkg).next).has('blog/2027/index.html'));
  const bad = { ...emptyStore(), config: { ...emptyStore().config, scope: { years: [2025, 2027] } } };
  assert.ok(storeProblems(bad).some((p) => /scope\.years must be consecutive years from 2025/.test(p)));
});

test('a reviewed translation names its reviewer (agent or person) and records the review evidence', () => {
  const pkg = fixture();
  pkg.editions[0].translation = { ...pkg.editions[0].translation, reviewed_by: 'Codex', review_evidence: null };
  assert.ok(planIngest(emptyStore(), pkg).problems.some((p) => /records review_evidence/.test(p)));
  pkg.editions[0].translation.review_evidence = 'SYNTHETIC FIXTURE: compared with the archived original.';
  assert.deepEqual(planIngest(emptyStore(), pkg).problems, [], 'an agent reviewer is accepted');
});

test('links keep balanced parentheses and query strings, for validation, hashes and rendering alike', () => {
  const md = 'See the [Official source](https://example.com/a_(b)) and https://example.com/c_(d). Also (https://example.com/e) and [q](https://example.com/?a=1&b=2 "title").';
  assert.deepEqual(urlsIn(md), ['https://example.com/?a=1&b=2', 'https://example.com/a_(b)', 'https://example.com/c_(d)', 'https://example.com/e']);
  assert.deepEqual(findLinks(md).map((l) => l.url), ['https://example.com/a_(b)', 'https://example.com/?a=1&b=2']);
  assert.deepEqual(markdownProblems(md, 'x'), []);
  const html = inline(md);
  assert.match(html, /<a href="https:\/\/example\.com\/a_\(b\)" rel="noopener noreferrer">Official source<\/a> and <a href="https:\/\/example\.com\/c_\(d\)"/);
  assert.match(html, /\(<a href="https:\/\/example\.com\/e" rel="noopener noreferrer">https:\/\/example\.com\/e<\/a>\)/);
  assert.match(html, /<a href="https:\/\/example\.com\/\?a=1&amp;b=2" rel="noopener noreferrer">q<\/a>\.$/);
  assert.doesNotMatch(html, /a_\(b"|\)\)/, 'no truncated URL, no stray parenthesis');
  // Preservation against the original compares full URLs: a parenthesis lost in translation is caught.
  const pkg = fixture();
  pkg.editions[0].body_markdown += ' [x](https://example.com/a_(b))';
  pkg.editions[0].original.body_markdown += ' [x](https://example.com/a_(b))';
  assert.deepEqual(planIngest(emptyStore(), pkg).problems, []);
  pkg.editions[0].body_markdown = pkg.editions[0].body_markdown.replace('a_(b)', 'a_(c)');
  assert.ok(planIngest(emptyStore(), pkg).problems.some((p) => /does not keep exactly the links of the original/.test(p)));
});

test('links: the author business mailto is allowed and rendered; any other mailto or scheme, and Google documents, are refused', () => {
  assert.deepEqual(markdownProblems('Write to [javier@integrarobot.com](mailto:javier@integrarobot.com).', 'x'), []);
  assert.match(inline('[javier@integrarobot.com](mailto:javier@integrarobot.com)'), /^<a href="mailto:javier@integrarobot\.com" rel="noopener noreferrer">javier@integrarobot\.com<\/a>$/);
  for (const bad of ['mailto:someone@example.com', 'mailto:javier@integrarobot.com?subject=x', 'MAILTO:javier@integrarobot.com', 'tel:+34000000000', 'ftp://example.com/x']) {
    assert.ok(markdownProblems(`[x](${bad})`, 'x').length, `${bad} refused`);
    assert.equal(inline(`[x](${bad})`), `[x](${bad})`, `${bad} not rendered as a link`);
  }
  // Built at run time, so this repository never holds a literal Google document URL (tools/check-public.mjs).
  const g0 = (host, path) => `https://${host}.${'goo'}gle.com/${path}`;
  for (const g of [g0('docs', 'spread' + 'sheets/d/abc/edit'), g0('drive', 'file/d/abc/view'), g0('docs', 'forms/d/e/abc/viewform'), g0('sheets', 'x')]) {
    assert.ok(markdownProblems(`[x](${g})`, 'x').some((p) => /links a Google document/.test(p)), g);
  }
  const pkg = fixture();
  pkg.editions[0].body_markdown += ' Contact [javier@integrarobot.com](mailto:javier@integrarobot.com).';
  pkg.editions[0].original.body_markdown += ' Contacto [javier@integrarobot.com](mailto:javier@integrarobot.com).';
  assert.deepEqual(planIngest(emptyStore(), pkg).problems, [], 'the author mailto passes ingestion and the link comparison with the original');
  const source = fixture();
  source.editions[0].source_url = 'mailto:javier@integrarobot.com';
  assert.ok(planIngest(emptyStore(), source).problems.some((p) => /source_url must be the canonical https URL/.test(p)), 'source URLs stay https only');
});

test('teasers skip a leading image, headings and the embedded-video placeholder, and keep the article whole', () => {
  const md = '![Image](https://example.com/cover.png)\n\n[Video embedded in the original article]\n\n## A heading\n\nToday I explain why this **matters**, with a [source](https://example.com/s).\n\nSecond paragraph.';
  assert.equal(excerpt(md), 'Today I explain why this matters, with a source.');
  assert.equal(excerpt('![Image](https://example.com/a.png) ![Image](https://example.com/b.png)\n\nText after two images.'), 'Text after two images.');
  assert.equal(excerpt('![A chart of shipments](https://example.com/c.png)'), '', 'an article made only of an image has no teaser, not its alt text');
  assert.equal(excerpt('A [Video](https://example.com/v) worth seeing.'), 'A Video worth seeing.', 'prose mentioning a video is kept');
  const html = renderMarkdown(md);
  assert.doesNotMatch(html, /cover\.png|Image/, 'the image is not rendered in the article');
  assert.match(html, /<p>\[Video embedded in the original article\]<\/p>/, 'and the placeholder too');
  const pkg = fixture();
  pkg.editions[0].body_markdown = `![Image](https://example.com/cover.png)\n\n${pkg.editions[0].body_markdown}`;
  pkg.editions[0].original.body_markdown = `![Imagen](https://example.com/cover.png)\n\n${pkg.editions[0].original.body_markdown}`;
  const list = views(ingested(pkg)).get('blog/index.html');
  assert.match(list, /<span>SYNTHETIC FIXTURE\. This paragraph tests bold text and a link to the example\.<\/span>/);
  assert.doesNotMatch(list, /<span>Image<\/span>/);
});

// Javier, 27 Nov 2026: News shows each item's own text once, with its source links; the Blog shows the article alone.
test('real corpus: Humyn Labs is one paragraph with its source link and bold, untruncated, in lists and on its page', () => {
  const store = readStore(root);
  const built = views(store, '2026-11-27', true);
  const ready = readyEditions(store);
  assertHistoryKept(store);
  const href = 'https://humynlabs.ai/blog/humyn-labs-raises-usd-47m-in-series-a';
  const para = '<p>💸 <a href="https://humynlabs.ai/blog/humyn-labs-raises-usd-47m-in-series-a" rel="noopener noreferrer">Humyn Labs</a> has announced a <strong>47 million dollar Series A</strong>, with 26 million in equity led by Accel and 21 million in debt led by Lighthouse Canton. The company records how people work in factories, warehouses, farms and homes, and turns those observations into labelled data for training robots.</p>';
  for (const f of ['news/index.html', 'news/2026/index.html', 'news/nl-2026-11-25-why-humanoid/01/index.html']) {
    const html = built.get(f).match(/<main>[\s\S]*<\/main>/)[0];
    assert.equal(html.split(para).length - 1, 1, `${f}: the Humyn Labs paragraph appears exactly once, whole`);
    assert.equal(html.split('Humyn Labs has announced').length + html.split('Humyn Labs</a> has announced').length - 2, 1, `${f}: its text is never repeated as a heading or excerpt`);
    assert.equal(html.split(href).length - 1, 1, `${f}: the source link once, on the company name`);
  }
  const entry = built.get('news/index.html').match(/<article class="ed-entry"[^>]*>(?:(?!<\/article>)[\s\S])*humynlabs\.ai(?:(?!<\/article>)[\s\S])*<\/article>/)[0];
  assert.equal(entry.match(/<p>/g).length, 1, 'one paragraph in the news body');
  assert.match(entry, /<a class="ed-permalink" href="\/news\/nl-2026-11-25-why-humanoid\/01\/" aria-label="[^"]+">Permalink<\/a><\/article>$/, 'a small permalink that does not repeat the sentence');
  assert.doesNotMatch(entry, /<a href="\/news\/[^"]*">[^<]*Humyn/, 'the sentence is never wrapped in an internal link');
  const item = built.get('news/nl-2026-11-25-why-humanoid/01/index.html');
  assert.match(item, /<h1>Humyn Labs announces a \$47 million Series A<\/h1>/, 'the reviewed headline, not the first sentence');
  assert.match(item, /<title>Humyn Labs announces a \$47 million Series A · News · whyhumanoid<\/title>/);
  assert.match(item, /first published in Spanish on <time datetime="2026-11-25">25 November 2026<\/time>/);
  assert.match(item, /rel="next">Next item<\/a>/);
});

test('real corpus: no Blog article carries a news section, list or count; every News item is listed once with its whole text', () => {
  const store = readStore(root);
  const years = yearsOf(store.config);
  const built = views(store, madridToday(), true);
  const ready = readyEditions(store);
  for (const e of ready) {
    const html = built.get(`blog/${e.id}/index.html`);
    assert.doesNotMatch(html, /ed-news|News in this edition|This edition has no news roundup|could not be read from the source|href="\/news\//, `${e.id}: no generated news section`);
    assert.doesNotMatch(e.body_markdown, /^#{1,6}\s*(?:\S+\s+)?(?:m[aá]s noticias|more news)/im, `${e.id}: no More news block left in the body`);
  }
  for (const f of ['blog/index.html', ...years.map((y) => `blog/${y}/index.html`)]) assert.doesNotMatch(built.get(f), /news items?</, `${f}: no news count on the cards`);
  const lists = ['news/index.html', ...years.map((y) => `news/${y}/index.html`)];
  for (const f of lists) assert.doesNotMatch(built.get(f), /<ol|<li value=|class="ed-items"/, `${f}: no numbered list`);
  const all = built.get('news/index.html');
  const perYear = lists.slice(1).map((f) => built.get(f)).join('');
  const groups = [...ready, ...store.roundups.values()];
  for (const e of groups) for (const it of e.items) {
    const id = itemId(e.id, it.position);
    const path = `/news/${id}/`;
    assert.equal(all.split(`class="ed-permalink" href="${path}"`).length - 1, 1, `${path} listed once on /news/`);
    assert.equal(perYear.split(`class="ed-permalink" href="${path}"`).length - 1, 1, `${path} listed once in its year`);
    assert.ok(built.has(`news/${id}/index.html`), `${path} has its page`);
    const body = renderMarkdown(it.body_markdown);
    assert.ok(all.includes(body), `${path}: whole body on /news/, untruncated`);
  }
  assert.equal((all.match(/<article class="ed-entry" data-ed-text="[^"]+"/g) ?? []).length, groups.reduce((total, group) => total + group.items.length, 0), 'every entry searchable');
  for (const alias of ['newsletter/index.html', 'newsletter/2025/index.html', `newsletter/${ready[0].id}/index.html`]) assert.match(built.get(alias), /http-equiv="refresh"/, `${alias} still redirects`);
});

test('standalone roundups keep their source order and can be published without a Blog article', () => {
  const store = readStore(root);
  const id = 'roundup-2026-11-27-humanoid-robots';
  const roundup = store.roundups.get(id);
  const pages = views(store, '2026-11-27', true);
  assert.deepEqual(roundup.items.map((item) => item.headline.split(' ').slice(0, 2).join(' ')), [
    'AGIBOT trials', 'Bigwave validates', 'NEURA and', 'Bleckmann prepares', 'XPENG sets', 'NIOSH requests',
  ]);
  const list = pages.get('news/2026/index.html');
  let last = -1;
  for (const item of roundup.items) {
    const path = `/news/${itemId(id, item.position)}/`;
    const location = list.indexOf(`href="${path}"`, last + 1);
    assert.ok(location > last, `item ${item.position} is listed in order`);
    last = location;
    const details = pages.get(`${path.slice(1)}index.html`);
    assert.ok(details.includes(renderMarkdown(item.body_markdown)), 'the whole item and its source links are visible');
    assert.ok(editorialUrls(store, { today: '2026-11-27' }).includes(path), 'includes the item in the sitemap');
  }
  assert.doesNotMatch(list, new RegExp(`href="/blog/${id}/"`));
  assert.equal(pages.has(`blog/${id}/index.html`), false);
  assert.equal(views(store, '2026-11-26').has(`news/${id}/01/index.html`), false);
});

test('Friday roundups stage once, reject conflicts and roll into a new calendar year', () => {
  const store = readStore(root);
  const original = store.roundups.get('roundup-2026-11-27-humanoid-robots');
  assert.equal(planRoundup(store, original).files.size, 0);
  assert.match(planRoundup(store, { ...original, title: 'Changed title' }).problems[0], /already exists with different content/);
  assert.match(planRoundup(store, { ...original, id: 'roundup-2026-11-27-other' }).problems[0], /Expected Integrarobot roundup/);
  assert.match(planRoundup(store, { ...original, internal_note: 'fixture' }).problems[0], /outside the public editorial format/);

  const date = '2027-01-01';
  const next = { ...original, id: `roundup-${date}-humanoid-robots`, published_on: date };
  const historicStore = { ...emptyStore(), config: { ...store.config, scope: { years: [2025, 2026] } }, roundups: new Map() };
  assert.match(planRoundup(historicStore, next, { today: '2026-12-31' }).problems[0], /on or before today/);
  const plan = planRoundup(historicStore, next, { today: date });
  assert.deepEqual(plan.problems, []);
  assert.deepEqual([...plan.files.keys()], ['editorial/config.json', `editorial/roundups/${next.id}.json`]);
  const config = JSON.parse(plan.files.get('editorial/config.json'));
  assert.deepEqual(config.scope.years, [2025, 2026, 2027]);
  const updated = { ...historicStore, config, roundups: new Map([[next.id, next]]) };
  assert.equal(planRoundup(updated, next, { today: date }).files.size, 0);
  assert.ok(views(updated, date).get('news/2027/index.html').includes(next.title));
});

// Javier, 27 Nov 2026: no images in the Blog or News, and nothing in their place.
test('images: never rendered; prose, emoji, bold and source links around them stay; no empty wrapper is left', () => {
  const img = (alt = 'Image') => `![${alt}](https://cdn.example.com/a_2048x1177.png)`;
  assert.equal(renderMarkdown(`${img()}\n\nFirst paragraph.`), '<p>First paragraph.</p>', 'a leading image-only block is omitted');
  assert.equal(renderMarkdown(img('A humanoid robot folding laundry in a kitchen')), '', 'informative alt text is not turned into a caption');
  assert.equal(renderMarkdown(`🤖 The ${img('chart')} **fleet** grew, says [the report](https://example.com/report.png).`),
    '<p>🤖 The <strong>fleet</strong> grew, says <a href="https://example.com/report.png" rel="noopener noreferrer">the report</a>.</p>',
    'inline image removed; prose, emoji, bold and an explicitly labelled link to an image file kept');
  assert.equal(renderMarkdown(`${img()} Leading prose.`), '<p>Leading prose.</p>');
  assert.equal(renderMarkdown(`- ${img()}\n- kept **item**\n- ${img()} with text`), '<ul><li>kept <strong>item</strong></li><li>with text</li></ul>', 'list entries left empty are dropped');
  assert.equal(renderMarkdown(`> ${img()}\n> quoted`), '<blockquote><p>quoted</p></blockquote>');
  assert.equal(renderMarkdown(`> ${img()}`), '', 'a quote of only an image disappears');
  assert.equal(renderMarkdown(`## ${img()}\n\nText`), '<p>Text</p>', 'a heading of only an image disappears');
  assert.equal(renderMarkdown(`[${img()}](https://example.com/page) then text`), '<p>then text</p>', 'a linked image goes with its link');
  assert.equal(renderMarkdown('Line one\n' + img() + '\nline two'), '<p>Line one line two</p>');
  assert.equal(withoutImages('No image [here](https://example.com/x).'), 'No image [here](https://example.com/x).', 'text without images is unchanged');

  const store = readStore(root);
  const raw = JSON.stringify([...store.editions.values()]);
  assert.equal((raw.match(/!\[Image\]\(/g) ?? []).length, 146, 'the store keeps its 146 images: the data is not edited');
  const built = views(store, '2026-11-27', true);
  for (const [f, html] of built) {
    if (f.startsWith('newsletter/')) continue;
    const main = html.match(/<main>[\s\S]*<\/main>/)[0];
    assert.doesNotMatch(main, /<img|!\[|Image: |substack-post-media|>Image</, `${f}: no image, image Markdown or fallback link`);
    assert.doesNotMatch(main, /<p>\s*<\/p>|<li>\s*<\/li>|<h[23]>\s*<\/h[23]>|<blockquote><p>\s*<\/p><\/blockquote>|<ul><\/ul>|<ol><\/ol>/, `${f}: no empty wrapper`);
  }
  const frenzy = built.get('blog/nl-2026-11-04-furor-con-los-robots-humanoides/index.html');
  assert.match(frenzy, /<h1>Humanoid robot frenzy<\/h1>/);
  assert.doesNotMatch(frenzy, /eda01e4f-0702-47a5-a7eb-706add5075f2/, 'the reported image is gone');
  assert.match(frenzy, /<div class="ed-body">\n<p>This weekend I felt we are living through a frenzy for humanoid robots/, 'the article opens with its prose');
  assert.match(frenzy, /👆 <a href="https:\/\/x\.com\/aelluswamy\/status\/2116214488840183929\?s=46" rel="noopener noreferrer">Ashok Elluswamy<\/a>/, 'emoji and source links kept');
  assertHistoryKept(store);
});

// Javier, 1 Dec 2026: every News item page is headed by a reviewed headline (editorial/news-headlines.json for
// newsletter items, the roundup's own for standalone roundups), used as its only H1 and in its title; the date stays in
// the metadata; the body appears once with its sources; addresses never change.
const htmlEsc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const publishedItems = (store) => readyNewsGroups(store, readyEditions(store), madridToday()).flatMap((g) => g.items.map((it) => ({ ...it, group: g, headline_reviewed: reviewedHeadline(store, g, it) })));

test('reviewed headlines: exactly one per published News item, from one reviewed source, within the review rules', () => {
  const store = readStore(root);
  assert.deepEqual(headlineProblems(store), [], 'tools/editorial.mjs check passes on the headlines');
  const items = publishedItems(store);
  assertHistoryKept(store);
  assert.ok(items.length >= Object.keys(HISTORY).length, 'the historical items and any newer ones');
  assert.equal(new Set(items.map((it) => it.id)).size, items.length, 'one entry per item');
  const entries = store.headlines.headlines;
  const newsletter = items.filter((it) => !it.group.publication);
  assert.deepEqual(Object.keys(entries).sort(), newsletter.map((it) => it.id).sort(), 'one entry per newsletter item, no unknown ids');
  for (const it of items.filter((x) => x.group.publication)) assert.equal(entries[it.id], undefined, `${it.id}: a roundup item keeps its roundup headline only`);
  for (const it of items) {
    const h = it.headline_reviewed;
    assert.ok(h && h === h.trim(), `${it.id}: has a trimmed headline`);
    assert.doesNotMatch(h, /(?:…|\.\.\.)$|[,;:(\-–—]$|\b(?:and|of|the|to|for|with|in|on|by|from)$/, `${it.id}: no clipped or unfinished ending`);
    assert.doesNotMatch(h, /\p{Extended_Pictographic}|[<>*[\]`]|https?:/u, `${it.id}: plain text`);
    if (h.length > HEADLINE_REVIEW_LENGTH) assert.ok(entries[it.id]?.flags?.includes('long'), `${it.id}: over ${HEADLINE_REVIEW_LENGTH} characters only when flagged`);
    if (!it.group.publication) assert.notEqual(h, it.headline, `${it.id}: not the stored first sentence`);
    if (entries[it.id]) assert.equal(entries[it.id].body_sha256, itemTextSha(it), `${it.id}: written from the current text`);
  }
  for (const [id, e] of Object.entries(entries)) for (const other of e.same_story_as ?? []) assert.ok(entries[other].same_story_as.includes(id), `${id} and ${other}: the same story is flagged on both sides`);
});

test(`committed News item pages: every address registered and kept, one H1 each with the reviewed headline, consistent titles, body once with its sources`, () => {
  const store = readStore(root);
  const items = publishedItems(store);
  const registry = JSON.parse(read('tools/permalinks.json')).news;
  for (const id of Object.keys(HISTORY)) assert.ok(registry.includes(`/news/${id}/`), `${id}: historical address registered`);
  assert.deepEqual(items.map((it) => `/news/${it.id}/`).sort(), [...registry].sort(), 'the addresses are the registered ones');
  const sitemap = read('sitemap.xml');
  const titles = new Map();
  for (const it of items) {
    const path = `/news/${it.id}/`;
    const html = read(`news/${it.id}/index.html`);
    const h = htmlEsc(it.headline_reviewed);
    const h1 = html.match(/<h1[\s>][\s\S]*?<\/h1>/g) ?? [];
    assert.deepEqual(h1, [`<h1>${h}</h1>`], `${path}: exactly one H1, the reviewed headline`);
    const title = html.match(/<title>([^<]*)<\/title>/)[1];
    const sameStory = Boolean(store.headlines.headlines[it.id]?.same_story_as);
    const shortDate = new Date(`${it.group.published_on}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).replace('Sept', 'Sep');
    if (title !== `${h} · News · whyhumanoid`) {
      assert.ok(sameStory, `${path}: only a same-story item has a dated title`);
      assert.equal(title, `${h} · News, ${shortDate} · whyhumanoid`, `${path}: the dated title carries the edition date`);
    }
    titles.set(title, [...(titles.get(title) ?? []), path]);
    assert.ok(html.includes(`<meta property="og:title" content="${title}">`), `${path}: og:title matches the title`);
    assert.ok(html.includes(`<link rel="canonical" href="https://whyhumanoid.com${path}">`), `${path}: canonical address unchanged`);
    assert.ok(sitemap.includes(`<loc>https://whyhumanoid.com${path}</loc>`), `${path}: in the sitemap`);
    assert.ok(html.includes(`<time datetime="${it.group.published_on}">`), `${path}: the date in the metadata`);
    if (!it.group.publication) assert.match(html, /English translation dated <time datetime="\d{4}-\d{2}-\d{2}">[^<]+<\/time> · <a href="[^"]+" rel="noopener noreferrer">Original edition<\/a>/, `${path}: translation provenance and original edition`);
    const main = html.slice(html.indexOf('<main'), html.indexOf('</main>'));
    const body = renderMarkdown(String(it.body_markdown ?? '').trim() ? it.body_markdown : it.headline);
    assert.equal(main.split(body).length - 1, 1, `${path}: the whole body exactly once`);
    for (const u of urlsIn(withoutImages(it.body_markdown))) assert.ok(main.includes(`href="${htmlEsc(u)}"`), `${path}: source ${u} linked`);
    if (it.group.items.length > 1) assert.match(main, /rel="(?:prev|next)"/, `${path}: previous or next`);
  }
  const repeated = [...titles].filter(([, paths]) => paths.length > 1);
  assert.deepEqual(repeated, [], 'every News item page has a unique <title>');
});

test('News archives keep their display (whole text once, plain Permalink, no headline added); year descriptions are their own', () => {
  const store = readStore(root);
  const years = yearsOf(store.config);
  const archives = ['news/index.html', ...years.map((y) => `news/${y}/index.html`)];
  const sourceHeadings = new Set([...store.editions.values()].flatMap((ed) => (ed?.more_news?.items ?? []).flatMap((it) => [...String(it.body_markdown ?? '').matchAll(/^#{1,6}\s+(.+)$/gm)].map((m) => htmlEsc(m[1].trim())))));
  for (const f of archives) {
    const html = read(f);
    const entries = html.match(/<article class="ed-entry"[\s\S]*?<\/article>/g) ?? [];
    assert.ok(entries.length, `${f}: lists entries`);
    for (const e of entries) {
      // A section heading of the source kept in the item's own body renders inside .ed-body; nothing is generated around it.
      const body = e.match(/<div class="ed-body">([\s\S]*?)<\/div><a class="ed-permalink"/)?.[1] ?? '';
      assert.doesNotMatch(body ? e.replace(body, '') : e, /<h[1-6][\s>]/, `${f}: no heading over an entry`);
      for (const h of body.match(/<h[1-6]>[\s\S]*?<\/h[1-6]>/g) ?? []) assert.ok(sourceHeadings.has(h.replace(/<[^>]+>/g, '')), `${f}: heading ${h} is a source heading of an item body`);
      assert.match(e, /<a class="ed-permalink" href="\/news\/[^"]+\/\d{2}\/" aria-label="[^"]+">Permalink<\/a><\/article>$/, `${f}: the permalink text stays "Permalink"`);
    }
  }
  const all = read('news/index.html');
  for (const [id, e] of Object.entries(store.headlines.headlines)) assert.ok(!all.includes(`>${htmlEsc(e.headline)}</a></article>`) && !all.includes(`aria-label="${htmlEsc(e.headline)}"`), `${id}: the headline is not added to the archive`);
  const description = (f) => read(f).match(/<meta name="description" content="([^"]*)">/)[1];
  const files = ['blog/index.html', 'news/index.html', ...years.flatMap((y) => [`blog/${y}/index.html`, `news/${y}/index.html`])];
  const texts = files.map(description);
  assert.equal(new Set(texts).size, texts.length, 'every Blog and News list page has its own description');
  for (const y of years) for (const s of ['blog', 'news']) assert.match(description(`${s}/${y}/index.html`), new RegExp(`\\b${y}\\b`), `${s}/${y}: names its year`);
});

test('headline rules refuse missing, unknown, stale, clipped, unfinished, marked-up and repeated headlines', () => {
  const store = ingested();
  const base = syntheticHeadlines(store);
  const first = 'nl-2025-03-12-synthetic-first/01';
  const second = 'nl-2025-03-12-synthetic-first/02';
  const check = (edit) => { const h = structuredClone(base); edit(h.headlines); return headlineProblems({ ...store, headlines: h }, { today: '2026-11-27' }).join('\n'); };
  assert.equal(check(() => {}), '', 'the synthetic headlines pass');
  assert.match(headlineProblems({ ...store, headlines: null }).join('\n'), /missing/);
  assert.match(check((h) => { delete h[first]; }), /has no reviewed headline/);
  assert.match(check((h) => { h['nl-2025-03-12-synthetic-first/09'] = { ...h[first] }; }), /no such News item/);
  assert.match(check((h) => { h[first].body_sha256 = '0'.repeat(64); }), /changed since its headline was reviewed/);
  assert.match(check((h) => { h[first].headline = 'Company presents a new robot that can…'; }), /ellipsis/);
  assert.match(check((h) => { h[first].headline = 'Company presents a new robot for'; }), /unfinished phrase/);
  assert.match(check((h) => { h[first].headline = 'Company presents a new robot,'; }), /unfinished phrase/);
  assert.match(check((h) => { h[first].headline = '**Company** presents a robot'; }), /markup/);
  assert.match(check((h) => { h[first].headline = '🤖 Company presents a robot'; }), /emoji/);
  assert.match(check((h) => { h[first].headline = ' Company presents a robot'; }), /not trimmed/);
  assert.match(check((h) => { h[first].headline = 'SYNTHETIC FIXTURE item with a source'; }), /opening of the item, clipped/);
  assert.match(check((h) => { h[first].headline = 'La empresa presenta el robot para los clientes'; }), /does not read as English/);
  assert.match(check((h) => { h[first].headline = `Company presents ${'a very long and detailed description of a robot '.repeat(3).trim()}`; }), /over the review length/);
  assert.equal(check((h) => { h[first].headline = `Company presents ${'a very long and detailed description of a robot '.repeat(3).trim()}`; h[first].flags = ['long']; h[first].note = 'Kept for meaning.'; }), '', 'a long headline passes when flagged with a note');
  assert.match(check((h) => { h[first].flags = ['ambiguous']; }), /needs a note/);
  assert.match(check((h) => { h[second].headline = h[first].headline; }), /same headline as/);
  assert.equal(check((h) => {
    h[second].headline = h[first].headline;
    for (const [a, b] of [[first, second], [second, first]]) Object.assign(h[a], { flags: ['same_story'], note: 'Same story.', same_story_as: [b] });
  }), '', 'the same headline is allowed for the same story, flagged on both sides');
  assert.match(check((h) => { Object.assign(h[first], { flags: ['same_story'], note: 'Same story.', same_story_as: [second] }); }), /flagged on both sides/, 'a one-sided same-story flag is refused');
  assert.deepEqual(headlineTextProblems('Humyn Labs announces a $47 million Series A', { body_markdown: 'x' }, 'w'), [], '"Series A" is a name, not an unfinished phrase');
});

// Codex review, 1 Dec 2026: a wrong claim in a published item is corrected outside its text, never by rewriting it.
test('a dated, sourced correction is shown outside the unchanged item text (Skild AI and Zebra)', () => {
  const store = readStore(root);
  const id = 'nl-2026-04-22-lo-que-la-nueva-mano-de-optimus-puede/01';
  const item = store.editions.get(id.split('/')[0]).more_news.items[0];
  assert.equal(itemTextSha(item), 'a6439c1d79026e9f32b714b575b78c1f7d962d8c4bec557fc312e0bf790d2ee2', 'the historical body is unchanged');
  const entry = store.headlines.headlines[id];
  assert.equal(entry.body_sha256, itemTextSha(item));
  assert.equal(entry.headline, "Skild AI acquires Zebra's robotics automation business");
  assert.deepEqual(entry.correction.sources, ['https://www.skild.ai/blogs/skild-zebra', 'https://www.zebra.com/us/en/about-zebra/newsroom/press-releases/2026/skild-ai-acquires-zebra-technologies--robotics-automation-busine.html']);
  const page = read(`news/${id}/index.html`);
  const note = "<p class=\"note ed-correction\"><strong>Correction (1 December 2026):</strong> Skild AI acquired Zebra Technologies&#39; robotics automation business (formerly Fetch Robotics), not Zebra Technologies as a whole. Sources: ";
  assert.equal(page.split(note).length - 1, 1, 'the correction is visible once on the item page');
  const main = page.slice(page.indexOf('<main'), page.indexOf('</main>'));
  const body = main.slice(main.indexOf('<div class="ed-body">'), main.indexOf('</div>', main.indexOf('<div class="ed-body">')));
  assert.ok(!body.includes('ed-correction') && body.includes(renderMarkdown(item.body_markdown)), 'the correction sits outside the body, which is rendered as published');
  for (const u of entry.correction.sources) assert.ok(main.includes(`href="${htmlEsc(u)}"`), `source ${u} linked`);
  const head = page.slice(0, page.indexOf('</head>'));
  assert.doesNotMatch(head.match(/<meta name="description" content="([^"]*)">/)[1], /buys Zebra Technologies/, 'the description does not repeat the whole-company claim');
  assert.match(head, /<meta property="og:description" content="Correction \(1 December 2026\): Skild AI acquired/);
  for (const f of ['news/index.html', 'news/2026/index.html']) assert.equal(read(f).split(note).length - 1, 1, `${f}: the correction travels with the item`);
  const others = Object.entries(store.headlines.headlines).filter(([, e]) => e.correction).map(([k]) => k).sort();
  const optimus = 'nl-2025-07-02-why-humaniod/04';
  assert.deepEqual(others, [optimus, id].sort(), 'the two reviewed corrections in the store');
  // Neuralink and Optimus (Codex review, 2 Dec 2026): the source describes a proposed future use, not a collaboration.
  const oItem = store.editions.get(optimus.split('/')[0]).more_news.items[3];
  assert.equal(itemTextSha(oItem), 'a0fe501e4301372fa399dc9a902c95743e56d6ac61dfdf4241ec2741db9bd2c2', 'its historical body is unchanged');
  assert.equal(store.headlines.headlines[optimus].body_sha256, itemTextSha(oItem));
  assert.deepEqual(store.headlines.headlines[optimus].correction, { date: '2026-12-02', text: 'The linked report describes Musk\'s proposed future use of Neuralink to control Optimus. It does not establish that a collaboration was underway.', sources: ['https://officechai.com/ai/neuralink-could-enable-people-to-inhabit-an-optimus-robot-elon-musk/'] });
  const oNote = '<p class="note ed-correction"><strong>Correction (2 December 2026):</strong> The linked report describes Musk&#39;s proposed future use of Neuralink to control Optimus. It does not establish that a collaboration was underway.';
  for (const f of [`news/${optimus}/index.html`, 'news/index.html', 'news/2025/index.html']) assert.equal(read(f).split(oNote).length - 1, 1, `${f}: the correction is shown once`);
  assert.equal(store.headlines.headlines['nl-2026-07-15-por-que-anthropic-ha-empezado-a-experimentar/07'].headline, 'AI² Robotics raises funding to scale its AlphaBot robot', 'no amount without a currency');
  const synthetic = ingested();
  const h = syntheticHeadlines(synthetic);
  h.headlines['nl-2025-03-12-synthetic-first/01'].correction = { date: '2026-13-01', text: '<b>x</b>', sources: ['http://example.com'] };
  const problems = headlineProblems({ ...synthetic, headlines: h }, { today: '2026-11-27' }).join('\n');
  for (const re of [/correction\.date/, /correction\.text/, /correction\.sources/]) assert.match(problems, re);
});

// Codex review, 1 Dec 2026: the feed grows without editing a count in the tests; a new item needs its headline.
test('a new News item can be added without changing any count; a newsletter item without a headline is refused', () => {
  const store = readStore(root);
  const latestDate = [...store.roundups.values()]
    .map((roundup) => roundup.published_on)
    .sort()
    .at(-1) ?? '2026-12-01';
  const nextDate = new Date(`${latestDate}T00:00:00Z`);
  nextDate.setUTCDate(nextDate.getUTCDate() + 1);
  const today = nextDate.toISOString().slice(0, 10);
  const id = `roundup-${today}-humanoid-robots`;
  const roundup = { id, title: 'Humanoid robots radar', publication: 'Integrarobot', published_on: today, language: 'en', review: { status: 'reviewed', by: 'Synthetic reviewer', evidence: 'SYNTHETIC FIXTURE' }, items: [{ position: 1, headline: 'Synthetic maker pilots a humanoid at a test plant', body_markdown: 'SYNTHETIC FIXTURE: a maker [reports](https://example.com/pilot) a pilot.' }] };
  // The in-memory fixture needs the next archive year too, as planRoundup adds at a year boundary.
  const years = [...new Set([...yearsOf(store.config), Number(today.slice(0, 4))])].sort((a, b) => a - b);
  const config = { ...store.config, scope: { ...store.config.scope, years } };
  const grown = { ...store, config, roundups: new Map([...store.roundups, [id, roundup]]) };
  assert.deepEqual(headlineProblems(grown, { today }), [], 'a roundup item brings its own reviewed headline');
  const before = readyNewsGroups(store, readyEditions(store), today).reduce((n, g) => n + g.items.length, 0);
  const pages = editorialPages(grown, { page, crumbs, assetVersion: () => 'test', today });
  const itemPages = [...pages.keys()].filter((f) => /^news\/[^/]+\/\d{2}\/index\.html$/.test(f));
  assert.equal(itemPages.length, before + 1, 'one more item page than before, whatever the count was');
  assert.match(pages.get(`news/${id}/01/index.html`), /<h1>Synthetic maker pilots a humanoid at a test plant<\/h1>/);
  assertHistoryKept(grown);
  // A new newsletter edition ingested without its headlines: check and build refuse it until they are written.
  const { problems, next } = planIngest(store, fixture());
  assert.deepEqual(problems, []);
  const ingestedStore = { ...next, headlines: store.headlines };
  assert.match(headlineProblems(ingestedStore, { today: '2026-12-01' }).join('\n'), /nl-2025-03-12-synthetic-first\/01 has no reviewed headline/);
  assert.throws(() => editorialPages(ingestedStore, { page, crumbs, assetVersion: () => 'test', today: '2026-12-01' }), /without a reviewed headline/);
});
