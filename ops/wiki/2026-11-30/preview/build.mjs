import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const input = path.resolve(process.argv[2] || path.join(here, '../articles.en.json'));
const output = path.resolve(process.argv[3] || path.join(here, 'site'));
const raw = JSON.parse(await fs.readFile(input, 'utf8'));
const articles = Array.isArray(raw) ? raw : raw.articles;
if (!Array.isArray(articles) || !articles.length) throw new Error('articles must be a nonempty array');
const escape = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const slugRE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const ids = new Set();
const globalSources = raw.sources || [];
const sourceArray = value => Array.isArray(value) ? value : Object.entries(value || {}).map(([id, ref]) => ({ id, ...ref }));
const globalReferences = sourceArray(globalSources);
const map = new Map(articles.map(article => [article.slug, article]));
const assert = (condition, message) => { if (!condition) throw new Error(message); };
const safeURL = value => {
  const url = new URL(value);
  assert(url.protocol === 'https:' && !url.username && !url.password, `Invalid source URL: ${value}`);
  return escape(url.href);
};
const getReferences = article => sourceArray(article.references || globalReferences);
const getParagraphs = section => section.paragraphs || section.blocks || [];
const getCategory = article => article.categories || [article.slug === 'actuator' || article.slug.endsWith('-actuator') ? 'Actuation' : 'Mechanical transmissions'];
const categorySlug = title => title.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
const date = raw.reviewedOn || raw.checkedAt || raw.reviewedAt || raw.updatedAt || '2026-11-30';

for (const article of articles) {
  assert(slugRE.test(article.slug), `Invalid article slug: ${article.slug}`);
  assert(!ids.has(article.slug), `Duplicate article: ${article.slug}`); ids.add(article.slug);
  assert(typeof article.title === 'string' && article.title.length > 1, `Missing title: ${article.slug}`);
  assert(typeof article.summary === 'string' && article.summary.length > 25, `Missing summary: ${article.slug}`);
  assert(Array.isArray(article.sections) && article.sections.length, `No sections: ${article.slug}`);
  const refs = getReferences(article); const refIds = new Set();
  for (const ref of refs) {
    assert(ref.id && !refIds.has(ref.id), `Missing or duplicate reference in ${article.slug}`);
    assert(ref.title, `Untitled reference: ${ref.id}`); safeURL(ref.url); refIds.add(ref.id);
  }
  for (const sourceId of article.summarySourceIds || []) assert(refIds.has(sourceId), `Unknown summary source: ${article.slug}/${sourceId}`);
  for (const field of Array.isArray(article.infobox) ? article.infobox : []) {
    assert(typeof field.label === 'string' && typeof field.value === 'string', `Invalid infobox field: ${article.slug}`);
    for (const sourceId of field.sourceIds || []) assert(refIds.has(sourceId), `Unknown infobox source: ${article.slug}/${sourceId}`);
  }
  const sectionIds = new Set();
  for (const section of article.sections) {
    assert(slugRE.test(section.id) && !sectionIds.has(section.id), `Invalid section id: ${article.slug}#${section.id}`);
    sectionIds.add(section.id); assert(section.title, `Missing section title: ${article.slug}`);
    assert(getParagraphs(section).length, `Empty section: ${article.slug}#${section.id}`);
    for (const sourceId of section.sourceIds || []) assert(refIds.has(sourceId), `Unknown source: ${article.slug}/${sourceId}`);
    for (const paragraph of getParagraphs(section)) {
      if (typeof paragraph === 'string') continue;
      assert(['paragraph','equation','list'].includes(paragraph.type), `Unknown block type in ${article.slug}: ${paragraph.type}`);
      if (paragraph.type === 'list') assert(Array.isArray(paragraph.items) && paragraph.items.every(item=>typeof item === 'string'), `Invalid list block: ${article.slug}`);
      else assert(typeof paragraph.text === 'string' && paragraph.text.length > 0, `Invalid text block: ${article.slug}`);
      for (const sourceId of paragraph.citations || paragraph.sourceIds || []) assert(refIds.has(sourceId), `Unknown block source: ${sourceId}`);
    }
  }
  for (const slug of article.relatedSlugs || []) assert(map.has(slug), `Unknown article relation ${article.slug} -> ${slug}`);
}

const href = (currentSlug, slug) => currentSlug ? `../${slug}/` : `${slug}/`;
const plainText = value => String(value).replace(/\[\[([a-z0-9-]+)(?:\|([^\]]+))?\]\]/g, (_,slug,label)=>label || map.get(slug)?.title || slug);
const sectionLink = (id, label) => `<a href="#${escape(id)}">${escape(label)}</a>`;
const relatedLinks = (article, currentSlug) => (article.relatedSlugs || []).map(slug => `<a href="${href(currentSlug, slug)}">${escape(map.get(slug).title)}</a>`);
const inline = (text, currentSlug) => {
  let result = escape(text);
  // A small explicit wiki-link syntax, never arbitrary HTML or Markdown.
  return result.replace(/\[\[([a-z0-9-]+)(?:\|([^\]]+))?\]\]/g, (_, slug, label) => {
    assert(map.has(slug), `Unknown inline article relation: ${slug}`);
    return `<a href="${href(currentSlug, slug)}">${label || escape(map.get(slug).title)}</a>`;
  });
};
const brand = root => `<header class="site-header"><a class="wordmark" href="${root}" aria-label="Why Humanoid? Wiki main page"><img class="brand-logo" src="${root}assets/whyhumanoid-logo.svg" alt="" width="32" height="32"><span><strong>Why Humanoid?</strong><small>The robotics encyclopedia</small></span></a><nav aria-label="Site navigation"><a href="${root}">Wiki main page</a><a href="https://whyhumanoid.com/">Catalogue</a></nav></header>`;
const shell = (title, description, body, root, extraClass = '') => `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>${escape(title)} | Why Humanoid? Wiki</title><meta name="description" content="${escape(plainText(description))}"><meta name="color-scheme" content="dark"><link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link href="https://fonts.googleapis.com/css2?family=Instrument+Sans:wdth,wght@75..100,400..700&amp;family=Instrument+Serif:ital@0;1&amp;family=JetBrains+Mono:wght@300..600&amp;display=swap" rel="stylesheet"><link rel="stylesheet" href="${root}assets/wiki.css"><script defer src="${root}assets/wiki.js"></script></head><body class="${extraClass}"><a class="skip-link" href="#content">Skip to content</a><div class="preview-note">Local preview <span>·</span> Not published</div>${brand(root)}${body}<footer class="site-footer"><p>Why Humanoid? <span>·</span> Robotics concepts, with traceable sources.</p><p>Content checked ${escape(date)}. This prototype is not the live website.</p></footer></body></html>`;

function renderArticle(article) {
  const refs = getReferences(article); const ordered = []; const refMap = new Map(refs.map(ref => [ref.id, ref])); const backlinks = new Map();
  const cite = sourceIds => (sourceIds || []).map(id => {
    assert(refMap.has(id), `Unknown citation ${id}`);
    if (!ordered.includes(id)) ordered.push(id);
    const index = ordered.indexOf(id) + 1;
    const mentions = backlinks.get(id) || []; const occurrence = mentions.length + 1;
    const anchor = `cite-${index}-${occurrence}`; mentions.push(anchor); backlinks.set(id, mentions);
    return `<sup class="citation" id="${anchor}"><a href="#ref-${index}" aria-label="Reference ${index}">[${index}]</a></sup>`;
  }).join('');
  const paragraph = block => {
    if (typeof block === 'string') return `<p>${inline(block, article.slug)}</p>`;
    if (block.type === 'equation') return `<p class="equation">${escape(block.text)}${cite(block.citations || block.sourceIds)}</p>`;
    if (block.type === 'list') return `<ul>${block.items.map(item => `<li>${inline(item, article.slug)}</li>`).join('')}</ul>${cite(block.citations || block.sourceIds)}`;
    return `<p>${inline(block.text, article.slug)}${cite(block.citations || block.sourceIds)}</p>`;
  };
  const infobox = Array.isArray(article.infobox) ? article.infobox : Object.entries(article.infobox || {}).map(([label,value]) => ({ label, value }));
  const infoboxHTML = infobox.length ? `<aside class="infobox" aria-label="${escape(article.title)} overview"><h2>${escape(article.title)}</h2><div class="mechanism-diagram" aria-hidden="true">${diagram(article.slug)}</div><p class="diagram-caption">Conceptual schematic, not to scale</p><dl>${infobox.map(field => `<div><dt>${escape(field.label || field.name)}</dt><dd>${escape(field.value)}${cite(field.sourceIds)}</dd></div>`).join('')}</dl></aside>` : '';
  const lead = `<p class="lead">${inline(article.summary, article.slug)}${cite(article.sourceIds || article.summarySourceIds || [])}</p>`;
  const sections = article.sections.map(section => `<section aria-labelledby="${section.id}"><h2 id="${section.id}">${escape(section.title)}</h2>${getParagraphs(section).map(paragraph).join('\n')}${cite(section.sourceIds)}</section>`).join('\n');
  const seeAlso = `<section class="see-also" aria-labelledby="see-also"><h2 id="see-also">See also</h2><ul>${relatedLinks(article, article.slug).map(link => `<li>${link}</li>`).join('')}</ul></section>`;
  const bibliography = `<section class="references" aria-labelledby="references"><h2 id="references">References</h2><ol>${ordered.map((id, index) => {
    const ref = refMap.get(id); const links = backlinks.get(id).map((anchor, n) => `<a href="#${anchor}" aria-label="Back to citation ${index+1}, occurrence ${n+1}">${n ? String.fromCharCode(97+n) : '↑'}</a>`).join(' ');
    return `<li id="ref-${index+1}"><span class="reference-backlinks">${links}</span> ${escape(ref.author || ref.publisher || ref.organization || '')}${ref.author || ref.publisher || ref.organization ? '. ' : ''}<a href="${safeURL(ref.url)}">${escape(ref.title)}</a>${ref.published || ref.date ? ` (${escape(ref.published || ref.date)})` : ''}. <span class="access-date">Accessed ${escape(ref.accessedAt || ref.accessed || date)}.</span>${/manufacturer/i.test(ref.kind || '') ? ' Manufacturer source.' : ''}</li>`;
  }).join('')}</ol></section>`;
  const categories = `<nav class="categories" aria-label="Article categories"><span>Categories:</span> ${getCategory(article).map(category => `<a href="../category/${categorySlug(category)}/">${escape(category)}</a>`).join('<span aria-hidden="true"> · </span>')}</nav>`;
  const toc = `<aside class="contents"><details open><summary>Contents</summary><nav aria-label="Contents"><ul><li>${sectionLink('top','Beginning')}</li>${article.sections.map(section=>`<li>${sectionLink(section.id,section.title)}</li>`).join('')}<li>${sectionLink('see-also','See also')}</li><li>${sectionLink('references','References')}</li></ul></nav></details></aside>`;
  return shell(article.title, article.summary, `<div class="page-layout">${toc}<main id="content" class="article" tabindex="-1"><div class="article-heading"><div><p class="eyebrow">Robotics concepts</p><h1 id="top">${escape(article.title)}</h1></div><button class="print-button" type="button">Print article</button></div><p class="subtitle">From Why Humanoid?, the robotics encyclopedia</p>${infoboxHTML}${lead}${sections}${seeAlso}${bibliography}<div class="article-clear"></div>${categories}<p class="article-date">Last checked: ${escape(article.reviewedOn || article.checkedAt || date)}.</p></main></div>`, '../');
}

function diagram(slug) {
  const style = 'fill="none" stroke="currentColor" stroke-width="2"';
  const common = body => `<svg viewBox="0 0 280 120" role="presentation">${body}</svg>`;
  if (slug === 'planetary-gearbox') return common(`<circle cx="140" cy="60" r="48" ${style}/><circle cx="140" cy="60" r="15" ${style}/><circle cx="140" cy="27" r="13" ${style}/><circle cx="111" cy="77" r="13" ${style}/><circle cx="169" cy="77" r="13" ${style}/><path d="M140 27L111 77H169Z" ${style}/>`);
  if (/linear|screw/.test(slug)) return common(`<path d="M30 60H250" ${style}/><rect x="90" y="35" width="80" height="50" rx="3" ${style}/><path d="M40 48l12 24 12-24 12 24 12-24m90 24 12-24 12 24 12-24 12 24M205 28h40m-10-8 10 8-10 8" ${style}/>`);
  if (slug === 'strain-wave-gearing') return common(`<circle cx="140" cy="60" r="47" ${style}/><ellipse cx="140" cy="60" rx="43" ry="29" ${style}/><ellipse cx="140" cy="60" rx="29" ry="17" ${style}/><circle cx="140" cy="60" r="4" fill="currentColor"/>`);
  if (slug === 'cycloidal-drive') return common(`<circle cx="140" cy="60" r="47" ${style}/><path d="M113 30q12-12 24-5t22 5 18 21-5 23-15 14-25 1-18-20-1-23Z" ${style}/><circle cx="147" cy="60" r="11" ${style}/>`);
  return common(`<rect x="20" y="34" width="66" height="52" rx="3" ${style}/><path d="M86 60h30m48 0h30m50 0h21" ${style}/><circle cx="140" cy="60" r="24" ${style}/><circle cx="218" cy="60" r="24" ${style}/><path d="M128 60h24m-12-12v24m66-12h24" ${style}/>`);
}

function renderIndex(subset = articles, category = null) {
  const root = category ? '../../' : './';
  const title = category || 'Robotics encyclopedia';
  const cards = subset.map(article => `<li class="concept-card" data-search="${escape(`${article.title} ${plainText(article.summary)}`.toLowerCase())}"><h2><a href="${category ? '../../' : ''}${article.slug}/">${escape(article.title)}</a></h2><p>${escape(plainText(article.summary))}</p><span>${article.sections.length} sections</span></li>`).join('');
  const introduction = category ? `<p>Concepts filed under ${escape(category.toLowerCase())}.</p>` : `<p class="index-intro">Understand the mechanisms that make humanoid robots move. Start with actuators, then explore the transmissions that shape torque, speed and force.</p><div class="seed-note"><strong>First collection: humanoid robot actuators</strong><p>Inspired by Cern Basher’s <a href="https://x.com/CernBasher/status/2126545405399679111">The Muscles of the Machine</a>, with original explanations checked against engineering and manufacturer sources. Manufacturer statements describe their own technologies; they are not independent performance tests.</p></div>`;
  return shell(title, 'An encyclopedia of robotics concepts, starting with humanoid robot actuators and mechanical transmissions.', `<main id="content" class="wiki-index" tabindex="-1"><p class="eyebrow">Why Humanoid? Wiki</p><h1>${escape(title)}</h1>${introduction}<div class="search-box"><label for="concept-search">Search this collection</label><input id="concept-search" type="search" autocomplete="off" placeholder="Actuator, planetary gearbox, backdrivability…"><p id="search-status" role="status" aria-live="polite">${subset.length} concepts</p></div><ul class="concept-grid">${cards}</ul><p class="no-results" hidden>No concepts match your search. Try a mechanism or a more general term.</p>${category ? '' : `<nav class="browse-categories" aria-label="Browse categories"><h2>Browse by category</h2>${[...new Set(articles.flatMap(getCategory))].map(item=>`<a href="category/${categorySlug(item)}/">${escape(item)}</a>`).join('')}</nav>`}<p class="collection-date">Technical content checked ${escape(date)}. Every article includes its own references.</p></main>`, root, 'index-page');
}

await fs.mkdir(path.join(output, 'wiki', 'assets'), { recursive: true });
await fs.copyFile(path.join(here, 'wiki.css'), path.join(output, 'wiki', 'assets', 'wiki.css'));
await fs.copyFile(path.join(here, 'wiki.js'), path.join(output, 'wiki', 'assets', 'wiki.js'));
await fs.copyFile(path.join(here, 'whyhumanoid-logo.svg'), path.join(output, 'wiki', 'assets', 'whyhumanoid-logo.svg'));
await fs.writeFile(path.join(output, 'index.html'), '<!doctype html><html lang="en"><meta charset="utf-8"><meta http-equiv="refresh" content="0;url=wiki/"><title>Why Humanoid? Wiki preview</title><a href="wiki/">Open the wiki preview</a></html>');
await fs.writeFile(path.join(output, 'wiki', 'index.html'), renderIndex());
for (const article of articles) {
  await fs.mkdir(path.join(output, 'wiki', article.slug), { recursive: true });
  await fs.writeFile(path.join(output, 'wiki', article.slug, 'index.html'), renderArticle(article));
}
for (const category of new Set(articles.flatMap(getCategory))) {
  const dest = path.join(output, 'wiki', 'category', categorySlug(category));
  await fs.mkdir(dest, { recursive: true });
  await fs.writeFile(path.join(dest, 'index.html'), renderIndex(articles.filter(article=>getCategory(article).includes(category)), category));
}
console.log(JSON.stringify({ articles: articles.length, categories: new Set(articles.flatMap(getCategory)).size, input, output, deployment: 'none: local preview' }, null, 2));
