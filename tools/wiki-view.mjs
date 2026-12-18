// Why Humanoid? Wiki pages (Javier, 30 Nov 2026), rendered inside the shared page shell of tools/build-pages.mjs: the
// site header with the catalogue categories, the approved logo, the shared footer and the native black design of
// assets/pages.css. Wikipedia informs the reading structure only: lead, contents, infobox, sections, see also, numbered
// references with links back to every citation, categories and the review date. Every page reads in full without
// JavaScript; assets/wiki.js only filters the article list, prints and closes the contents on narrow screens.
// Content comes from tools/wiki-model.mjs (validated). Text is escaped; the only markup a source may carry is the
// explicit [[slug|label]] concept link, resolved at build time.

import { ANATOMY_WIKI_SLUGS, anatomyBacklink } from './anatomy-view.mjs';
import { WIKI_BASE, WIKI_CATEGORIES, WIKI_FIRST_SLUGS, articlePath, categoriesOf, categoryPath, plainText, safeUrl } from './wiki-model.mjs';
import { SITE_URL, jsonLdScript, organization, websiteRef } from './structured-data.mjs';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const LINK = /\[\[([^\]|]*)(?:\|([^\]]*))?\]\]/g;
const byTitle = (a, b) => a.title.localeCompare(b.title, 'en');
const firstSentence = (s) => { const m = s.match(/^(.+?[.!?])(\s|$)/); return m ? m[1] : s; };
const clip = (s, n = 158) => { s = s.replace(/\s+/g, ' ').trim(); if (s.length <= n) return s; const cut = s.slice(0, n - 1); return `${cut.slice(0, cut.lastIndexOf(' ') > 80 ? cut.lastIndexOf(' ') : cut.length).replace(/[,;:.\s]+$/, '')}…`; };

// Original conceptual schematics (from the approved preview): not to scale, decorative, the text carries the meaning.
// They depict actuation mechanisms, so only the first collection's actuation articles carry one; the other articles have
// no figure rather than a drive-train drawing that would not show their concept.
const DIAGRAM_SLUGS = new Set(['actuator', 'rotary-actuator', 'linear-actuator', 'mechanical-transmission', 'gear-ratio', 'strain-wave-gearing', 'planetary-gearbox', 'planetary-roller-screw', 'cycloidal-drive', 'backdrivability']);
function diagram(slug) {
  const st = 'fill="none" stroke="currentColor" stroke-width="2"';
  const svg = (body) => `<svg viewBox="0 0 280 120" focusable="false">${body}</svg>`;
  if (slug === 'planetary-gearbox') return svg(`<circle cx="140" cy="60" r="48" ${st}/><circle cx="140" cy="60" r="15" ${st}/><circle cx="140" cy="27" r="13" ${st}/><circle cx="111" cy="77" r="13" ${st}/><circle cx="169" cy="77" r="13" ${st}/><path d="M140 27L111 77H169Z" ${st}/>`);
  if (/linear|screw/.test(slug)) return svg(`<path d="M30 60H250" ${st}/><rect x="90" y="35" width="80" height="50" rx="3" ${st}/><path d="M40 48l12 24 12-24 12 24 12-24m90 24 12-24 12 24 12-24 12 24M205 28h40m-10-8 10 8-10 8" ${st}/>`);
  if (slug === 'strain-wave-gearing') return svg(`<circle cx="140" cy="60" r="47" ${st}/><ellipse cx="140" cy="60" rx="43" ry="29" ${st}/><ellipse cx="140" cy="60" rx="29" ry="17" ${st}/><circle cx="140" cy="60" r="4" fill="currentColor"/>`);
  if (slug === 'cycloidal-drive') return svg(`<circle cx="140" cy="60" r="47" ${st}/><path d="M113 30q12-12 24-5t22 5 18 21-5 23-15 14-25 1-18-20-1-23Z" ${st}/><circle cx="147" cy="60" r="11" ${st}/>`);
  return svg(`<rect x="20" y="34" width="66" height="52" rx="3" ${st}/><path d="M86 60h30m48 0h30m50 0h21" ${st}/><circle cx="140" cy="60" r="24" ${st}/><circle cx="218" cy="60" r="24" ${st}/><path d="M128 60h24m-12-12v24m66-12h24" ${st}/>`);
}

export function wikiPages(model, { page, crumbs, assetVersion }) {
  const files = new Map();
  const titles = new Map(model.articles.map((a) => [a.slug, a.title]));
  const sources = new Map(model.sources.map((s) => [s.id, s]));
  const cats = categoriesOf(model);
  const catByName = new Map(WIKI_CATEGORIES.map((c) => [c.name, c]));
  const articles = [...model.articles].sort(byTitle);
  const head = (extra = '') => `<link rel="stylesheet" href="/assets/wiki.css?v=${assetVersion('assets/wiki.css')}">\n${extra}`;
  const tail = `\n<script src="/assets/wiki.js?v=${assetVersion('assets/wiki.js')}" defer></script>`;
  const inline = (text) => esc(text).replace(LINK, (_, slug, label) => `<a href="${articlePath(slug)}">${label ? label : esc(titles.get(slug))}</a>`);
  const plain = (text) => plainText(text, titles);
  const searchForm = (id, label, { query = false, placeholder = 'Actuator, lidar, imitation learning…' } = {}) => `<form class="wiki-search" action="${WIKI_BASE}" method="get" role="search"><label for="${id}">${esc(label)}</label><div class="wiki-search-row"><input id="${id}" name="q" type="search" autocomplete="off" spellcheck="false" placeholder="${esc(placeholder)}"${query ? ' data-wiki-filter' : ''}><button type="submit">Search</button></div></form>`;
  const searchKey = (a) => [a.title, ...a.aliases, plain(a.summary), ...a.categories].join(' ');

  // ---------- article ----------
  const renderArticle = (a) => {
    const order = [];
    const occurrences = new Map();
    // Numbered by first occurrence in reading order (infobox, lead, sections); each occurrence has its own anchor.
    const cite = (ids) => ids.map((id) => {
      if (!order.includes(id)) order.push(id);
      const n = order.indexOf(id) + 1;
      const list = occurrences.get(id) ?? [];
      const anchor = `cite-${n}-${list.length + 1}`;
      list.push(anchor);
      occurrences.set(id, list);
      return `<sup class="wiki-cite" id="${anchor}"><a href="#ref-${n}" aria-label="Reference ${n}">[${n}]</a></sup>`;
    }).join('');
    const figure = DIAGRAM_SLUGS.has(a.slug) ? `<figure class="wiki-diagram"><div aria-hidden="true">${diagram(a.slug)}</div><figcaption>Conceptual schematic, not to scale</figcaption></figure>` : '';
    const infobox = `<aside class="wiki-infobox" aria-labelledby="infobox-title"><p class="wiki-infobox-title" id="infobox-title">${esc(a.title)}</p>${figure}<dl>${a.infobox.map((r) => `<div><dt>${esc(r.label)}</dt><dd>${esc(r.value)}${cite(r.sourceIds)}</dd></div>`).join('')}</dl></aside>`;
    const lead = `<p class="wiki-lead">${inline(a.summary)}${cite(a.summarySourceIds)}</p>`;
    const sections = a.sections.map((s) => {
      const h = s.level === 3 ? 'h3' : 'h2';
      const link = s.resourceLink;
      const resource = link ? `\n<a class="wiki-resource-link" href="${esc(safeUrl(sources.get(link.sourceId).url))}">${esc(link.text)}</a>` : '';
      return `<section class="wiki-section" aria-labelledby="${s.id}"><${h} id="${s.id}">${esc(s.title)}</${h}>\n${s.blocks.map((b) => `<p>${inline(b.text)}${cite(b.citations)}</p>`).join('\n')}${resource}</section>`;
    }).join('\n');
    const seeAlso = `<section class="wiki-section wiki-see-also" aria-labelledby="see-also"><h2 id="see-also">See also</h2><ul>${a.relatedSlugs.map((r) => `<li><a href="${articlePath(r)}">${esc(titles.get(r))}</a></li>`).join('')}</ul></section>`;
    const refs = `<section class="wiki-section wiki-references" aria-labelledby="references"><h2 id="references">References</h2><ol>${order.map((id, i) => {
      const s = sources.get(id);
      const anchors = occurrences.get(id);
      const back = anchors.length === 1
        ? `<a href="#${anchors[0]}" aria-label="Back to citation ${i + 1}">↑</a>`
        : `<span aria-hidden="true">↑</span> ${anchors.map((x, k) => `<a href="#${x}" aria-label="Back to citation ${i + 1}, occurrence ${k + 1}">${String.fromCharCode(97 + k)}</a>`).join(' ')}`;
      return `<li id="ref-${i + 1}"><span class="wiki-back">${back}</span> ${esc(s.author)}. <a href="${esc(safeUrl(s.url))}" rel="noopener noreferrer">${esc(s.title)}</a>${s.published ? ` (${esc(s.published)})` : ''}.${s.locator ? ` ${esc(s.locator)}.` : ''} <span class="wiki-kind">${esc(s.kind)}.</span> <span class="wiki-accessed">Accessed ${esc(s.accessed)}.</span>${s.accessNote ? ` <span class="wiki-access-note">${esc(s.accessNote)}</span>` : ''}</li>`;
    }).join('')}</ol></section>`;
    const categories = `<nav class="wiki-categories" aria-label="Categories"><span>Categories</span> ${a.categories.map((c) => `<a href="${categoryPath(catByName.get(c).slug)}">${esc(c)}</a>`).join(' ')}</nav>`;
    const toc = `<div class="wiki-toc"><details open><summary>Contents</summary><nav aria-label="Contents"><ol><li><a href="#top">Beginning</a></li>${a.sections.map((s) => `<li><a href="#${s.id}">${esc(s.title)}</a></li>`).join('')}<li><a href="#see-also">See also</a></li><li><a href="#references">References</a></li></ol></nav></details></div>`;
    const description = clip(plain(a.summary));
    // TechArticle: headline is the H1; citations are its references. No dateModified: "Content checked" (reviewedOn) is a
    // review date, shown on the page, not a record of when the content last changed.
    const ld = { '@context': 'https://schema.org', '@type': 'TechArticle', headline: a.title, description, inLanguage: 'en', url: `${SITE_URL}${articlePath(a.slug)}`, isPartOf: websiteRef(), publisher: organization(), citation: order.map((id) => safeUrl(sources.get(id).url)) };
    const body = `<div class="wh-wiki wiki-article">
${crumbs([[WIKI_BASE, 'Wiki'], [null, a.title]])}
<header class="wiki-head"><p class="kicker">Wiki · ${esc(a.categories[0])}</p><h1 id="top">${esc(a.title)}</h1><p class="wiki-from">From Why Humanoid?, the robotics encyclopedia</p><div class="wiki-actions"><a href="#references">References</a><button type="button" class="wiki-print" hidden>Print</button></div></header>
<div class="wiki-rail">${searchForm(`wiki-q-${a.slug}`, 'Search the wiki', { placeholder: 'Title or term' })}${toc}</div>
<article class="wiki-body">
${infobox}
${lead}
${sections}
${ANATOMY_WIKI_SLUGS.includes(a.slug) ? `${anatomyBacklink()}\n` : ''}${seeAlso}
${refs}
${categories}
<p class="wiki-date">Content checked ${esc(a.reviewedOn)}. General technical explanation with its own sources; catalogue records are in <a href="/components/">Components</a> and <a href="/humanoids/">Humanoids</a>.</p>
</article>
</div>`;
    return page({ title: `${a.title} · whyhumanoid Wiki`, description, path: articlePath(a.slug), body, type: 'article', head: head(`${jsonLdScript(ld)}\n`), tail });
  };

  // ---------- main page and categories ----------
  const list = (items) => `<ul class="wiki-list" data-wiki-list>${items.map((a) => `<li data-search="${esc(searchKey(a))}"><a class="wiki-list-title" href="${articlePath(a.slug)}">${esc(a.title)}</a>${a.aliases.length ? `<span class="wiki-aka">Also: ${esc(a.aliases.join(', '))}</span>` : ''}<p>${esc(plain(firstSentence(a.summary)))}</p></li>`).join('')}</ul>
<p class="wiki-status" role="status" aria-live="polite" data-wiki-status>${items.length} articles</p>
<p class="wiki-empty" data-wiki-empty hidden>No article matches this search. Search looks at titles, alternative names, summaries and categories; try a broader term such as actuator, sensor or learning.</p>`;
  const catNav = `<nav class="wiki-cat-nav" aria-labelledby="wiki-cats"><h2 id="wiki-cats">Categories</h2><ul>${cats.map((c) => `<li><a href="${categoryPath(c.slug)}">${esc(c.name)}</a> <span class="wiki-count">${model.articles.filter((a) => a.categories.includes(c.name)).length} articles</span></li>`).join('')}</ul></nav>`;
  const seed = sources.get(model.seedSourceId);
  // The seed note concerns the first collection only; later articles may also be in Actuation (quasi-direct drive, magnets).
  const firstCollection = model.articles.filter((a) => WIKI_FIRST_SLUGS.includes(a.slug));
  const indexBody = `<div class="wh-wiki wiki-index">
<p class="kicker">Wiki</p>
<h1>Robotics concepts</h1>
<p class="lede">Understand how humanoid robots are built, sense, move, learn and are deployed: from actuators and transmissions to sensors, balance, teleoperation, robot learning, world models, reliability and service contracts.</p>
<p class="wiki-scope">${model.articles.length} articles in ${cats.length} categories; the collection is growing and is not a complete map of robotics. Each article has numbered references to its own sources, and manufacturer or research statements describe their own technologies and experiments rather than independent tests.</p>
<div class="wiki-seed"><p class="wiki-seed-title">History: the first collection, humanoid robot actuators</p><p>The topics of the first ${firstCollection.length} articles, on actuation, follow ${esc(seed.author)}’s <a href="${esc(safeUrl(seed.url))}" rel="noopener noreferrer">${esc(seed.title)}</a>. Their explanations are original and checked against engineering and manufacturer sources; those articles cite those sources, not this one, and it does not support the articles added later.</p><p class="wiki-seed-source">${esc(seed.kind)}. Accessed ${esc(seed.accessed)}. ${esc(seed.accessNote ?? '')}</p></div>
${searchForm('wiki-q', 'Search the wiki', { query: true })}
<section aria-labelledby="wiki-all"><h2 id="wiki-all">All articles, A to Z</h2>
${list(articles)}
</section>
${catNav}
<p class="wiki-date">Content checked ${esc(model.articles.map((a) => a.reviewedOn).sort().at(-1))}. For real products and robots, see <a href="/components/">Components</a> and <a href="/humanoids/">Humanoids</a>.</p>
</div>`;
  files.set('wiki/index.html', page({ title: 'Wiki: robotics concepts for humanoid robots · whyhumanoid', description: 'A free encyclopedia of robotics concepts: actuation, robot mechanics, perception and sensing, locomotion and control, robot learning, and deployment and operations, with numbered references to public sources.', path: WIKI_BASE, body: indexBody, head: head(), tail }));

  for (const c of cats) {
    const items = articles.filter((a) => a.categories.includes(c.name));
    const body = `<div class="wh-wiki wiki-index">
${crumbs([[WIKI_BASE, 'Wiki'], [null, c.name]])}
<p class="kicker">Wiki category</p>
<h1>${esc(c.name)}</h1>
<p class="lede">${esc(c.description)}</p>
${searchForm(`wiki-q-${c.slug}`, `Search ${c.name.toLowerCase()}`, { query: true })}
<section aria-labelledby="wiki-in"><h2 id="wiki-in">${items.length} articles in this category</h2>
${list(items)}
</section>
<nav class="wiki-cat-nav" aria-label="Other categories"><h2>Other categories</h2><ul>${cats.filter((x) => x !== c).map((x) => `<li><a href="${categoryPath(x.slug)}">${esc(x.name)}</a></li>`).join('')}<li><a href="${WIKI_BASE}">All articles</a></li></ul></nav>
</div>`;
    files.set(`${categoryPath(c.slug).slice(1)}index.html`, page({ title: `${c.name} · whyhumanoid Wiki`, description: clip(`${c.description} ${items.length} articles with numbered references.`), path: categoryPath(c.slug), body, head: head(), tail }));
  }
  for (const a of model.articles) files.set(`${articlePath(a.slug).slice(1)}index.html`, renderArticle(a));
  return files;
}

// llms.txt entries: the wiki and its articles, each with its first sentence.
export const wikiLlmsEntries = (model) => {
  const titles = new Map(model.articles.map((a) => [a.slug, a.title]));
  return [...model.articles].sort(byTitle).map((a) => ({ label: a.title, path: articlePath(a.slug), summary: firstSentence(plainText(a.summary, titles)) }));
};
