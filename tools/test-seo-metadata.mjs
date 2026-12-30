import './test-publication.mjs';
import './test-protagonistas.mjs';
import { interviews, interviewPath } from './protagonistas-view.mjs';
// Sitemap dates and structured data (1 Dec 2026): ops/seo/sitemap-lastmod.md and ops/seo/structured-data.md.
// Run: node --no-warnings --test tools/test-seo-metadata.mjs   (CI runs it from tools/, after npm ci: it needs jsdom)
//
// These are parsing and shape checks against the site's own rules. They are not Google's Rich Results Test or the
// Schema Markup Validator, which this repository cannot run.

import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';
import { SITE, buildPages, crumbs, pageLastmods, sitemapUrls } from './build-pages.mjs';
import { readWikiModel, articlePath, WIKI_BASE } from './wiki-model.mjs';
import { blogPostingLd, longDate, newsArticleLd } from './editorial-view.mjs';
import { readStore } from './editorial-model.mjs';
import { FOUNDER_NAME, ORG_ID, ORG_NAME, ORG_URL, TERMS_UPDATED, WEBSITE_ID, breadcrumbList, isW3cDate, jsonLdScript, jsonLdText, visibleCrumbs } from './structured-data.mjs';

const root = new URL('../', import.meta.url);
const read = (p) => readFileSync(new URL(p, root), 'utf8');
const publishedRoundups = readStore(root).roundups;
const { files, model } = buildPages();
// Every HTML page of the site: the generated pages (as built, which build-pages --check proves equal to the files) and
// the home page (tools/build-site.mjs).
const pages = new Map([['/', read('index.html')]]);
for (const [f, html] of files) if (f.endsWith('.html')) pages.set(`/${f.replace(/index\.html$/, '')}`, html);
const fragment = (html) => JSDOM.fragment(html);
const textOf = (html) => fragment(html).textContent.replace(/\s+/g, ' ').trim();
const main = (html) => /<main[^>]*>([\s\S]*?)<\/main>/.exec(html)?.[1] ?? '';
const h1 = (html) => { const m = /<h1[^>]*>([\s\S]*?)<\/h1>/.exec(main(html)); return m ? textOf(m[1]) : null; };
const canonical = (html) => /<link rel="canonical" href="([^"]*)">/.exec(html)?.[1];
const LD = /<script type="application\/ld\+json">([\s\S]*?)<\/script>/g;
const blocks = (html) => [...html.matchAll(LD)].map((m) => ({ raw: m[1], value: JSON.parse(m[1]) }));
const walk = (v, fn, key = null) => { fn(v, key); if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) walk(x, fn, k); };

const sitemap = read('sitemap.xml');
const entries = [...sitemap.matchAll(/<url><loc>([^<]+)<\/loc>(?:<lastmod>([^<]+)<\/lastmod>)?<\/url>/g)].map((m) => ({ path: m[1].slice(SITE.length), lastmod: m[2] ?? null }));

// ---------- A. sitemap lastmod ----------
test('sitemap: every URL is a current indexable page; the URL set only grows from the 1 Dec 2026 baseline, except addresses that still answer', () => {
  assert.equal((sitemap.match(/<url>/g) ?? []).length, entries.length, 'every <url> has the expected shape');
  assert.deepEqual(entries.map((e) => e.path), sitemapUrls(model), 'the sitemap is the build of sitemapUrls()');
  for (const { path } of entries) {
    const html = pages.get(path);
    assert.ok(html, `${path}: a built page`);
    assert.equal(canonical(html), SITE + path, `${path}: canonical`);
    assert.doesNotMatch(html, /<meta name="robots" content="noindex">|http-equiv="refresh"/, `${path}: indexable`);
  }
  // No indexable page is left out of the sitemap.
  const listed = new Set(entries.map((e) => e.path));
  for (const [path, html] of pages) if (!/noindex|http-equiv="refresh"/.test(html) && path !== '/404.html') assert.ok(listed.has(path), `${path} is indexable but not in the sitemap`);
  // The sitemap as published before this change (main, 1 Dec 2026; SHA-256 c2234abf… of sitemap.xml): a URL may leave
  // the sitemap only while its address keeps answering with a redirect, a retired page or a noindex page.
  const baseline = read('tools/fixtures/seo/sitemap-paths-2026-12-01.txt').trim().split('\n');
  assert.equal(baseline.length, 2695);
  for (const path of baseline) {
    if (listed.has(path)) continue;
    const html = pages.get(path);
    assert.ok(html && /noindex|http-equiv="refresh"/.test(html), `${path} left the sitemap without a redirect or retired page`);
  }
});

test('sitemap lastmod: only pages with a documented content date, each a valid W3C date equal to the date the page states', () => {
  const policy = pageLastmods();
  const wiki = readWikiModel();
  const dated = entries.filter((e) => e.lastmod);
  assert.deepEqual(new Map(dated.map((e) => [e.path, e.lastmod])), policy, 'lastmod exactly where the policy gives a date');
  assert.deepEqual([...policy.keys()], ['/terms/'], 'the documented page types: the terms only');
  // The Wiki shows a review date ("Content checked"), which is not a modification date: no lastmod on any Wiki page.
  for (const e of entries.filter((x) => x.path.startsWith(WIKI_BASE))) assert.equal(e.lastmod, null, `${e.path}: a review date is not a lastmod`);
  assert.ok(wiki.articles.every((a) => textOf(main(pages.get(articlePath(a.slug)))).includes(`Content checked ${a.reviewedOn}.`)), 'the review date stays visible');
  const snapshot = String(model.snapshot).slice(0, 10);
  for (const e of entries) {
    if (!e.lastmod) continue;
    assert.ok(isW3cDate(e.lastmod), `${e.path}: ${e.lastmod} is a W3C date (YYYY-MM-DD)`);
    // A page dated on the snapshot day is allowed only through its own documented source, never from the snapshot.
    if (e.lastmod === snapshot) assert.ok(policy.has(e.path), `${e.path}: lastmod equals the catalogue snapshot date without a documented source`);
  }
  assert.equal(policy.get('/terms/'), TERMS_UPDATED);
  assert.ok(textOf(main(pages.get('/terms/'))).includes(`Last updated: ${longDate(TERMS_UPDATED)}.`), 'the terms state their date');
  // The terms text this date covers. Changing the terms means a new TERMS_UPDATED (tools/structured-data.mjs) and a new
  // hash here, so the stated date and the sitemap keep telling the truth.
  const terms = /<article class="entity">[\s\S]*?<\/article>/.exec(pages.get('/terms/'))[0];
  assert.equal(createHash('sha256').update(terms).digest('hex'), 'd0eac35ed3f73aaebc2b94dc0888864f6ccc1d340cc78467a278fe33c55d63e2', 'the terms changed: update TERMS_UPDATED and this hash together');
  // No other page carries the global snapshot or build date as lastmod.
  assert.equal(entries.filter((e) => !e.lastmod).length, entries.length - policy.size);
});

// ---------- B. structured data ----------
const interviewPaths = new Set(interviews().map(interviewPath));
const ALLOWED_TOP = new Set(['WebSite', 'BreadcrumbList', 'TechArticle', 'BlogPosting', 'NewsArticle']);
const FORBIDDEN_TYPES = /^(Product|ProductGroup|Offer|AggregateOffer|Demand|AggregateRating|Rating|Review|EmployerAggregateRating|Certification|EducationalOccupationalCredential|PaymentChargeSpecification|PriceSpecification|UnitPriceSpecification)$/;
const FORBIDDEN_KEYS = new Set(['offers', 'aggregateRating', 'review', 'reviews', 'reviewRating', 'availability', 'price', 'priceCurrency', 'priceRange', 'hasCertification', 'hasCredential', 'award', 'isAccessibleForFree', 'hasPart', 'requiresSubscription', 'subscriber', 'potentialAction']);
const all = [...pages].map(([path, html]) => ({ path, html, ld: blocks(html) }));
const typed = (type) => all.filter((p) => p.ld.some((b) => b.value['@type'] === type));
const nodeOf = (p, type) => p.ld.find((b) => b.value['@type'] === type).value;

test('every JSON-LD block parses, is safely escaped, uses schema.org and allowed types and fields only', () => {
  let n = 0;
  for (const { path, ld } of all) {
    const types = ld.map((b) => b.value['@type']);
    assert.equal(new Set(types).size, types.length, `${path}: one block per type`);
    for (const { raw, value } of ld) {
      n += 1;
      assert.doesNotMatch(raw, /[<>&\u2028\u2029]/, `${path}: raw "<", ">", "&" or a line separator in JSON-LD`);
      assert.equal(raw, jsonLdText(value), `${path}: the block is the canonical escaped JSON of its value`);
      assert.equal(value['@context'], 'https://schema.org', path);
      assert.ok(ALLOWED_TOP.has(value['@type']) || ((path === '/neo/' || interviewPaths.has(path)) && value['@type'] === 'Article'), `${path}: top-level type ${value['@type']}`);
      walk(value, (v, k) => {
        if (k !== null) assert.ok(!FORBIDDEN_KEYS.has(k), `${path}: forbidden field ${k}`);
        if (v && typeof v === 'object' && v['@type']) assert.doesNotMatch(String(v['@type']), FORBIDDEN_TYPES, `${path}: forbidden type`);
        if (typeof v === 'string' && /^https?:/.test(v)) assert.ok(/^https:\/\/[^\s@]+$/.test(v), `${path}: ${k} is a plain https URL`);
      });
    }
  }
  assert.ok(n > 2700);
});

test('WebSite only on the home page; one publisher identity, the one About shows', () => {
  assert.deepEqual(typed('WebSite').map((p) => p.path), ['/']);
  const site = nodeOf(all.find((p) => p.path === '/'), 'WebSite');
  assert.equal(site['@id'], WEBSITE_ID);
  assert.equal(site.name, 'whyhumanoid');
  assert.equal(site.url, `${SITE}/`);
  assert.equal(site.inLanguage, 'en');
  assert.equal(site.publisher['@id'], ORG_ID);
  // About: "Why Humanoid? is made by Integrarobot, founded by Javier Martín", linking integrarobot.com.
  const about = pages.get('/about/');
  const aboutText = textOf(main(about));
  assert.ok(aboutText.includes(`Why Humanoid? is made by ${ORG_NAME}, founded by ${FOUNDER_NAME}`));
  assert.ok(fragment(main(about)).querySelector(`a[href="${ORG_URL}"]`));
  assert.match(pages.get('/'), /<meta property="og:site_name" content="whyhumanoid">/);
  // Every organisation node with the publisher @id is the same organisation; its logo is the approved raster logo.
  for (const { path, ld } of all) for (const { value } of ld) walk(value, (v) => {
    if (v && typeof v === 'object' && v['@id'] === ORG_ID) {
      assert.equal(v['@type'], 'Organization', path); assert.equal(v.name, ORG_NAME, path); assert.equal(v.url, ORG_URL, path);
      if (v.founder) assert.equal(v.founder.name, FOUNDER_NAME, path);
      if (v.brand) { assert.equal(v.brand.name, 'whyhumanoid', path); assert.equal(v.brand.logo, `${SITE}/assets/whyhumanoid-icon-256.png`, path); }
    }
    if (v && typeof v === 'object' && v['@id'] === WEBSITE_ID) { assert.equal(v.name, 'whyhumanoid', path); assert.equal(v.url, `${SITE}/`, path); }
  });
  assert.ok(readFileSync(new URL('assets/whyhumanoid-icon-256.png', root)).subarray(1, 4).toString() === 'PNG', 'the logo is a published PNG');
});

test('BreadcrumbList exactly where a breadcrumb is visible, with the same names and links', () => {
  let n = 0;
  for (const { path, html, ld } of all) {
    const nav = /<nav class="crumbs"[\s\S]*?<\/nav>/.exec(html)?.[0];
    const list = ld.filter((b) => b.value['@type'] === 'BreadcrumbList');
    if (!nav) { assert.equal(list.length, 0, `${path}: BreadcrumbList without a visible breadcrumb`); continue; }
    n += 1;
    assert.equal(list.length, 1, `${path}: one BreadcrumbList`);
    const shown = [...fragment(nav).querySelector('nav').children].filter((el) => el.matches('a, [aria-current="page"]'))
      .map((el) => ({ name: el.textContent, item: el.tagName === 'A' ? new URL(el.getAttribute('href'), `${SITE}/`).href : undefined }));
    assert.ok(shown.length >= 1, path);
    assert.deepEqual(list[0].value.itemListElement.map((x, i) => { assert.equal(x['@type'], 'ListItem'); assert.equal(x.position, i + 1); return { name: x.name, item: x.item }; }), shown, `${path}: BreadcrumbList matches the visible breadcrumb`);
  }
  assert.ok(n > 2600, `${n} pages with a breadcrumb`);
});

// Dates in JSON-LD must be shown on the page: a <time datetime>, or the ISO or long form in the visible text.
function assertDatesShown(path, html, value) {
  const m = fragment(main(html));
  const times = new Set([...m.querySelectorAll('time[datetime]')].map((t) => t.getAttribute('datetime')));
  const text = m.textContent.replace(/\s+/g, ' ');
  walk(value, (v, k) => {
    if (k && /^date/.test(k)) {
      assert.ok(isW3cDate(v), `${path}: ${k} ${v}`);
      assert.ok(times.has(v) || text.includes(v) || text.includes(longDate(v)), `${path}: ${k} ${v} is not stated on the page`);
    }
  });
}

test('the NEO report names its publisher, visible dates and exact linked data file', () => {
  const [p] = typed('Article').filter(x => !interviewPaths.has(x.path));
  assert.deepEqual(typed('Article').map(x => x.path).sort(), ['/neo/', ...interviewPaths].sort());
  const a = nodeOf(p,'Article');
  assert.equal(a.headline,h1(p.html));
  assert.equal(a.url,canonical(p.html));
  assert.equal(a.inLanguage,'en');
  assert.equal(a.publisher['@id'],ORG_ID);
  assert.equal(a.author['@id'],ORG_ID);
  assert.equal(a.isPartOf['@id'],WEBSITE_ID);
  assert.equal(a.mentions['@type'],'Dataset');
  assert.equal(a.mentions.distribution.contentUrl,SITE + '/data/robots/1x-neo-home.json');
  assert.ok(p.html.includes('href="/data/robots/1x-neo-home.json"'));
  for (const date of [a.datePublished,a.dateModified]) {
    assert.match(date,/^\d{4}-\d{2}-\d{2}$/);
    assert.ok(p.html.includes('<time datetime="'+date+'">'));
  }
  assert.ok(a.dateModified >= a.datePublished);
  for (const url of a.citation) assert.ok(p.html.includes('href="'+url.replaceAll('&','&amp;')+'"'),url);
});

test('interview metadata describes the visible speaker, publication, photo and links', () => {
  for (const r of interviews()) {
    const path = interviewPath(r);
    const p = all.find((page) => page.path === path);
    const a = nodeOf(p, 'Article');
    assert.equal(a.headline, h1(p.html));
    assert.equal(a.url, canonical(p.html));
    assert.equal(a.genre, 'Interview');
    assert.equal(a.inLanguage, 'en');
    assert.equal(a.publisher['@id'], ORG_ID);
    assert.equal(a.isPartOf['@id'], WEBSITE_ID);
    assert.equal(a.datePublished, r.published);
    assertDatesShown(path, p.html, a);
    const body = fragment(main(p.html));
    assert.equal(a.about.name, body.querySelector('.pi-name strong').textContent);
    assert.equal(a.image, SITE + body.querySelector('.pi-feature img').getAttribute('src'));
    assert.deepEqual(a.citation ?? [], [...body.querySelectorAll('.pi-context li a')].map((x) => x.getAttribute('href')));
  }
});

test('articles: headline is the visible H1, url the canonical, English, publisher and author as shown, dates only as stated', () => {
  const blogs = typed('BlogPosting');
  const news = typed('NewsArticle');
  const wiki = typed('TechArticle');
  const wikiModel = readWikiModel();
  assert.deepEqual(blogs.map((p) => p.path).sort(), [...pages.keys()].filter((p) => /^\/blog\/nl-[^/]+\/$/.test(p)).sort(), 'every Blog post, and only Blog posts');
  assert.deepEqual(news.map((p) => p.path).sort(), [...pages.keys()].filter((p) => /^\/news\/[^/]+\/\d+\/$/.test(p)).sort(), 'every News item page, and only those');
  assert.deepEqual(wiki.map((p) => p.path).sort(), wikiModel.articles.map((a) => articlePath(a.slug)).sort(), 'every Wiki article');
  assert.ok(blogs.length > 100 && news.length > 700);
  for (const p of [...blogs, ...news, ...wiki]) {
    const a = p.ld.find((b) => /Article|BlogPosting/.test(b.value['@type'])).value;
    assert.equal(a.headline, h1(p.html), `${p.path}: headline is the H1`);
    assert.equal(a.url, canonical(p.html), `${p.path}: url`);
    if (a.mainEntityOfPage) assert.equal(a.mainEntityOfPage, a.url, p.path);
    assert.equal(a.inLanguage, 'en', p.path);
    assert.match(p.html, /<html lang="en">/, p.path);
    assert.equal(a.publisher['@id'], ORG_ID, p.path);
    assert.equal(a.isPartOf['@id'], WEBSITE_ID, p.path);
    assertDatesShown(p.path, p.html, a);
    assert.equal(a.dateModified, undefined, `${p.path}: no page records a content-modification date, so no dateModified`);
  }
  const text = (p) => textOf(main(p.html));
  for (const p of blogs) {
    const a = nodeOf(p, 'BlogPosting');
    assert.equal(a.author['@type'], 'Person');
    assert.ok(text(p).includes(`By ${a.author.name} ·`), `${p.path}: the byline names the author`);
    assert.equal(a.datePublished, undefined, `${p.path}: no English publication date is stated`);
    assert.equal(a.dateModified, undefined, p.path);
    assert.ok(text(p).includes(`English translation dated ${longDate(a.dateCreated)}`), `${p.path}: dateCreated is the stated translation date`);
    const o = a.translationOfWork;
    assert.equal(o.inLanguage, 'es');
    assert.ok(text(p).includes(`First published in Spanish on ${longDate(o.datePublished)}`), `${p.path}: original date`);
    const link = [...fragment(main(p.html)).querySelectorAll('a')].find((x) => x.textContent === 'Original edition');
    assert.equal(o.url, link.getAttribute('href'), `${p.path}: the original is the linked edition`);
  }
  for (const p of news) {
    const a = nodeOf(p, 'NewsArticle');
    assert.notEqual(Boolean(a.datePublished), Boolean(a.isBasedOn), `${p.path}: a roundup has its stated date, an edition item its original`);
    assert.equal(a.dateModified, undefined, p.path);
    const link = [...fragment(main(p.html)).querySelectorAll('a')].find((x) => x.textContent === 'Original edition');
    if (a.isBasedOn) {
      assert.equal(a.author['@type'], 'Person');
      assert.ok(text(p).includes(`by ${a.author.name}, first published in Spanish on ${longDate(a.isBasedOn.datePublished)}`), p.path);
      assert.ok(text(p).includes(`English translation dated ${longDate(a.dateCreated)}`), p.path);
      assert.equal(a.isBasedOn.inLanguage, 'es');
      assert.equal(a.isBasedOn.url, link.getAttribute('href'), p.path);
    } else {
      assert.equal(link, undefined, `${p.path}: a roundup page links no original edition`);
      assert.equal(a.author['@id'], ORG_ID, `${p.path}: the publication named on the page`);
      const group = publishedRoundups.get(p.path.split('/')[2]);
      assert.ok(group, `${p.path}: a reviewed publication group`);
      assert.equal(a.datePublished, group.published_on, `${p.path}: recorded publication date`);
      assert.ok(text(p).includes(`${group.title} · ${group.publication} · ${longDate(a.datePublished)}`), `${p.path}: the roundup states its actual title, publication and date`);
    }
  }
  for (const p of wiki) {
    const a = nodeOf(p, 'TechArticle');
    const art = wikiModel.articles.find((x) => articlePath(x.slug) === p.path);
    // A review date is shown, not presented as a modification: no dateModified without a modification-date source.
    assert.equal(a.dateModified, undefined, `${p.path}: no dateModified`);
    assert.equal(a.datePublished, undefined, p.path);
    assert.ok(textOf(main(p.html)).includes(`Content checked ${art.reviewedOn}.`), `${p.path}: the review date stays visible`);
    assert.deepEqual(a.citation, [...fragment(main(p.html)).querySelectorAll('.wiki-references li > a')].map((x) => x.getAttribute('href')), `${p.path}: citations are the references`);
  }
});

test('escaping: a synthetic title with </script>, <!-- and U+2028 stays one inert JSON-LD block that parses back to itself', () => {
  const title = 'Robots </script><script>alert(1)</script> <!-- & \u2028line\u2029para "quoted" </SCRIPT>';
  const e = { id: 'nl-2099-01-01-synthetic', title, author: 'Synthetic Author', translated_on: '2099-01-02', published_on: '2099-01-01', source_url: 'https://example.com/p/synthetic' };
  for (const value of [blogPostingLd(e, title), newsArticleLd({ id: 'nl-2099-01-01-synthetic/01', position: 1 }, e, title), breadcrumbList(visibleCrumbs(crumbs([['/blog/', 'Blog'], [null, title]])))]) {
    const script = jsonLdScript(value);
    assert.equal(script.match(/<\/script/gi).length, 1, 'only the closing tag');
    const inner = script.slice('<script type="application/ld+json">'.length, -'</script>'.length);
    assert.ok(script.startsWith('<script type="application/ld+json">') && script.endsWith('</script>'));
    assert.doesNotMatch(inner, /[<>&\u2028\u2029]/);
    const dom = new JSDOM(`<!doctype html><html><head>${script}</head><body><p>after</p></body></html>`);
    const found = dom.window.document.querySelectorAll('script');
    assert.equal(found.length, 1);
    assert.deepEqual(JSON.parse(found[0].textContent), value);
    assert.equal(dom.window.document.body.textContent, 'after');
    walk(JSON.parse(found[0].textContent), (v, k) => { if (k === 'headline' || k === 'name') assert.ok(v === title || !v.includes('<'), 'value survives'); });
  }
  // The breadcrumb label round-trips through the visible HTML.
  assert.deepEqual(visibleCrumbs(crumbs([['/blog/', 'Blog'], [null, title]])), [['/blog/', 'Blog'], [null, title]]);
  assert.throws(() => visibleCrumbs('<nav class="crumbs" aria-label="Breadcrumb"><a href="/">Home</a> / Page</nav>'), /unknown shape/);
});
