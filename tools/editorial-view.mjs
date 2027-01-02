// Blog (/blog/) and News (/news/) pages, built by tools/build-pages.mjs with its own page frame. The Blog holds the
// articles of the Integrarobot newsletter (named Blog on the site, Javier, 27 Nov 2026); /newsletter/ addresses are
// kept as noindex redirects to the matching /blog/ address. Edition ids keep their nl- prefix.
// Input: the editions readyEditions() returns (English, reviewed). Spanish originals never reach this module.
//
// Markdown is rendered by a small safe renderer: every character of the source is escaped, and only a fixed set of
// constructs becomes markup (paragraphs, ## and ### headings, lists, quotes, bold, italic, code, http(s) links).
// Raw HTML is refused by validation before it gets here; anything else that slips through is shown as text.
// Images are never shown (Javier, 27 Nov 2026): no picture, alt text, caption or fallback link. The store keeps them.
import { BARE_URL, findLinks, isLive, itemCorrection, linkTarget, madridToday, newsItemText, readyEditions, readyNewsGroups, reviewedHeadline, trimUrl, yearsOf } from './editorial-model.mjs';
import { dailyPath } from './daily-web-model.mjs';
import { renderDailyWeb } from './daily-web-view.mjs';
import { SITE_URL, jsonLdScript, organization, organizationRef, websiteRef } from './structured-data.mjs';

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const longDate = (d) => `${Number(d.slice(8, 10))} ${MONTHS[Number(d.slice(5, 7)) - 1]} ${d.slice(0, 4)}`;
const shortDate = (d) => `${Number(d.slice(8, 10))} ${MONTHS[Number(d.slice(5, 7)) - 1].slice(0, 3)} ${d.slice(0, 4)}`;
const monthLabel = (ym) => `${MONTHS[Number(ym.slice(5, 7)) - 1]} ${ym.slice(0, 4)}`;
const webUrl = (u) => { try { const x = new URL(u); return x.protocol === 'https:' || x.protocol === 'http:'; } catch { return false; } };

// ---------- safe Markdown ----------
function emphasis(escaped) {
  return escaped
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/__([^_]+)__/g, '<strong>$1</strong>')
    .replace(/(^|[\s(])\*([^*\s][^*]*)\*(?=[\s).,;:!?]|$)/g, '$1<em>$2</em>')
    .replace(/(^|[\s(])_([^_\s][^_]*)_(?=[\s).,;:!?]|$)/g, '$1<em>$2</em>');
}
const anchor = (url, label) => `<a href="${esc(url)}" rel="noopener noreferrer">${label}</a>`;
function bare(text) {
  // Text outside Markdown links: escape, link bare http(s) URLs, then emphasis.
  const parts = [];
  let last = 0;
  for (const m of text.matchAll(BARE_URL)) {
    const url = trimUrl(m[0]);
    parts.push(emphasis(esc(text.slice(last, m.index))), anchor(url, esc(url)));
    last = m.index + url.length;
  }
  parts.push(emphasis(esc(text.slice(last))));
  return parts.join('');
}
export function inline(text) {
  const s = String(text ?? '');
  const out = [];
  let last = 0;
  for (const { start, end, image, label, url } of findLinks(s)) {
    out.push(bare(s.slice(last, start)));
    if (image) { /* never rendered: see withoutImages */ } else if (!linkTarget(url)) out.push(esc(s.slice(start, end)));
    else out.push(anchor(url, emphasis(esc(label || url))));
    last = end;
  }
  out.push(bare(s.slice(last)));
  return out.join('');
}
// The Markdown without its images: a linked image goes with its link, an image inside prose goes and the prose stays,
// and a line, list entry, quote or heading left with no text is dropped, then any block left empty. Ordinary links,
// whatever their target, are kept.
const LINKED_IMAGE = /\[\s*!\[[^\]]*\]\([^)\s]*(?:\s+"[^"]*")?\)\s*\]\([^)\s]*(?:\s+"[^"]*")?\)/g;
const MARKER_ONLY = /^\s*(?:[-*+]|\d+[.)]|>|#{1,6})?\s*$/;
export function withoutImages(markdown) {
  return String(markdown ?? '').replace(/\r\n?/g, '\n').split(/\n\s*\n/).map((block) => block
    .split('\n')
    .map((line) => {
      const bare = line.replace(LINKED_IMAGE, '\u0000');
      let out = '';
      let last = 0;
      for (const l of findLinks(bare)) if (l.image) { out += bare.slice(last, l.start) + '\u0000'; last = l.end; }
      out += bare.slice(last);
      if (!out.includes('\u0000')) return line;
      return out.replace(/[ \t]*\u0000[ \t]*/g, (m, i) => (i === 0 ? '' : ' ')).replace(/[ \t]+$/, '');
    })
    .filter((line) => !MARKER_ONLY.test(line))
    .join('\n')
    .trim()).filter(Boolean).join('\n\n');
}
export function renderMarkdown(markdown) {
  const blocks = withoutImages(markdown).split(/\n\s*\n/).map((b) => b.trim()).filter(Boolean);
  return blocks.map((b) => {
    const lines = b.split('\n');
    const h = b.match(/^(#{1,6})\s+(.+)$/);
    if (h && lines.length === 1) return h[1].length <= 2 ? `<h2>${inline(h[2])}</h2>` : `<h3>${inline(h[2])}</h3>`;
    if (lines.every((l) => /^\s*[-*+]\s+/.test(l))) return `<ul>${lines.map((l) => `<li>${inline(l.replace(/^\s*[-*+]\s+/, ''))}</li>`).join('')}</ul>`;
    if (lines.every((l) => /^\s*\d+[.)]\s+/.test(l))) return `<ol>${lines.map((l) => `<li>${inline(l.replace(/^\s*\d+[.)]\s+/, ''))}</li>`).join('')}</ol>`;
    if (lines.every((l) => /^\s*>/.test(l))) return `<blockquote><p>${inline(lines.map((l) => l.replace(/^\s*>\s?/, '')).join(' '))}</p></blockquote>`;
    return `<p>${inline(lines.join(' '))}</p>`;
  }).join('\n');
}
// The first substantive paragraph as plain text, for lists and descriptions. Headings, blocks made only of images
// (whose alt text, often just "Image", is no teaser) and the placeholder left where a video was embedded are skipped;
// the article itself is rendered whole elsewhere.
const VIDEO_PLACEHOLDER = /^\[[^\]]*\b(?:video|audio)\b[^\]]*\]$/i;
const plainText = (block) => {
  let plain = '';
  let last = 0;
  for (const l of findLinks(block)) { plain += block.slice(last, l.start) + (l.image ? ' ' : l.label); last = l.end; }
  return (plain + block.slice(last)).replace(/[*_`>#]/g, '').replace(/\s+/g, ' ').trim();
};
// All the text of a body as one plain line (search index of a News entry).
const fullText = (markdown) => String(markdown ?? '').split(/\n\s*\n/).map((b) => plainText(b.trim())).filter(Boolean).join(' ');
export function excerpt(markdown, max = 220) {
  const blocks = String(markdown ?? '').split(/\n\s*\n/).map((b) => b.trim()).filter(Boolean);
  const text = blocks
    .filter((b) => !/^#{1,6}\s/.test(b) && !VIDEO_PLACEHOLDER.test(b))
    .map(plainText)
    .find((t) => /\p{L}/u.test(t)) ?? '';
  return text.length > max ? `${text.slice(0, max - 1).replace(/\s+\S*$/, '')}…` : text;
}

// ---------- paths ----------
export const editionPath = (id) => `/blog/${id}/`;
export const legacyEditionPath = (id) => `/newsletter/${id}/`;
export const itemPath = (item) => `/news/${item.id}/`;
export const yearPath = (section, y) => `/${section}/${y}/`;

// ---------- pages ----------
const searchForm = (label) => `<form class="ed-search" role="search" hidden onsubmit="return false"><label for="ed-q">${esc(label)}</label><input id="ed-q" type="search" autocomplete="off"><p class="ed-count" aria-live="polite"></p></form>`;
const yearNav = (years, section, current = null) => `<nav class="jump" aria-label="Years">${years.map((y) => (y === current ? `<span aria-current="page">${y}</span>` : `<a href="${yearPath(section, y)}">${y}</a>`)).join('')}</nav>`;
const byMonth = (list, dateOf) => {
  const groups = new Map();
  for (const x of list) { const ym = dateOf(x).slice(0, 7); groups.set(ym, [...(groups.get(ym) ?? []), x]); }
  return [...groups];
};

function editionCards(editions) {
  return byMonth(editions, (e) => e.published_on).map(([ym, list]) => `<section class="ed-month" data-ed-group><h3 id="m-${ym}">${esc(monthLabel(ym))}</h3>
<ul class="cards ed-list">${list.map((e) => `<li data-ed-text="${esc(`${e.title} ${e.subtitle ?? ''} ${excerpt(e.body_markdown, 600)}`.toLowerCase())}"><a href="${editionPath(e.id)}"><b>${esc(e.title)}</b></a><span>${esc(excerpt(e.body_markdown))}</span><span class="dim">First published in Spanish on ${esc(longDate(e.published_on))}</span></li>`).join('')}</ul></section>`).join('\n');
}
function itemGroups(editions) {
  return byMonth(editions.filter((e) => e.items.length), (e) => e.published_on).map(([ym, list]) => `<section class="ed-month" data-ed-group><h3 id="m-${ym}">${esc(monthLabel(ym))}</h3>
${list.map((e) => `<div class="ed-edition"${e.publication ? ` id="${esc(e.id)}"` : ''} data-ed-group><p class="meta">${e.publication
    ? `${/^roundup-\d{4}-\d{2}-\d{2}-why-humanoid-daily$/.test(e.id) ? `<a href="/news/daily/${e.published_on}/">${esc(e.title)}</a>` : esc(e.title)} · ${esc(e.publication)} · ${esc(longDate(e.published_on))}`
    : `From the Blog article <a href="${editionPath(e.id)}">${esc(e.title)}</a>, first published in Spanish on ${esc(longDate(e.published_on))}`}</p>
${e.items.map((it) => newsEntry(it, e)).join('\n')}</div>`).join('\n')}</section>`).join('\n');
}
// One News entry in a list: the whole English body once, as written, with its own source links, and a small separate
// permalink to the item page that does not repeat the text (Javier, 27 Nov 2026). No generated heading, no excerpt,
// no numbering. An item recorded with a headline and no body (allowed by validation) shows its headline as its text.
export const newsText = newsItemText;
function newsEntry(it, e) {
  const label = `Permalink to news item ${it.position} of ${e.items.length}, ${longDate(e.published_on)}`;
  return `<article class="ed-entry" data-ed-text="${esc((fullText(newsText(it)) + (it.correction && it.id.startsWith('roundup-') ? ' ' + it.correction.text : '')).toLowerCase())}"><div class="ed-body">
${renderMarkdown(newsText(it))}
</div>${it.correction ? correctionNote(it.correction) : ''}<a class="ed-permalink" href="${itemPath(it)}" aria-label="${esc(label)}">Permalink</a></article>`;
}
// A dated editorial correction, outside the item's text, which stays as published (editorial/news-headlines.json).
export const correctionNote = (c) => `<p class="note ed-correction"><strong>Correction (${esc(longDate(c.date))}):</strong> ${esc(c.text)} Sources: ${c.sources.map((u, i) => anchor(u, esc(sourceLabel(u)))).join(', ')}.</p>`;
const sourceLabel = (u) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return u; } };
const correctionDescription = (c) => `Correction (${longDate(c.date)}): ${c.text}`;

const BLOG_LEDE = 'Integrarobot on humanoid robots and physical AI, in English: every article of the Integrarobot newsletter from 2025 and 2026, each with the date it first appeared in Spanish and a link to the original.';
const NEWS_LEDE = 'Integrarobot news on robotics and physical AI, in English. Each roundup keeps its original order and links to its sources.';
// Year archives get their own description, with what that year holds (Javier, 1 Dec 2026): never one shared text.
const yearDescription = (isNews, year, list) => {
  const n = list.length;
  if (!n) return isNews ? `Robotics and physical AI news from ${year} in English. No items are published for ${year} yet.` : `Integrarobot newsletter articles from ${year} in English. No articles are published for ${year} yet.`;
  if (!isNews) return `The Integrarobot newsletter articles of ${year} in English: ${n} ${n === 1 ? 'article' : 'articles'} on humanoid robots and physical AI, each with the date it first appeared in Spanish and a link to the original.`;
  const items = list.reduce((t, e) => t + e.items.length, 0);
  const count = (k, one, many) => `${k} ${k === 1 ? one : many}`;
  const letters = list.filter((e) => !e.publication).length;
  const sources = [letters && count(letters, 'Integrarobot newsletter edition', 'Integrarobot newsletter editions'), n - letters && count(n - letters, `standalone ${letters ? '' : 'Integrarobot '}roundup`, `standalone ${letters ? '' : 'Integrarobot '}roundups`)].filter(Boolean).join(' and ');
  return `Robotics and physical AI news from ${year} in English: ${count(items, 'item', 'items')} from ${sources}, each in its original order with links to its sources.`;
};
const NONE = (what) => `<p class="note">No ${what} are published here yet. They appear once their English text has been reviewed.</p>`;

// ---------- structured data (ops/seo/structured-data.md) ----------
// The English page is the article; its headline is the page's H1 (the same value). Dates are only those the page
// states: the original Spanish edition's publication date sits on the original's own node (translationOfWork or
// isBasedOn), the English text's date ("English translation dated") is dateCreated of the English page, and a News
// roundup published in English carries its stated date as datePublished. No date comes from import or review clocks.
const person = (name) => ({ '@type': 'Person', name });
const originalEdition = (e) => ({ '@type': 'BlogPosting', url: e.source_url, inLanguage: 'es', datePublished: e.published_on, author: person(e.author), publisher: organizationRef() });
export function blogPostingLd(e, headline) {
  return { '@context': 'https://schema.org', '@type': 'BlogPosting', headline, inLanguage: 'en', url: `${SITE_URL}${editionPath(e.id)}`, mainEntityOfPage: `${SITE_URL}${editionPath(e.id)}`, author: person(e.author), publisher: organization(), isPartOf: websiteRef(), dateCreated: e.translated_on, translationOfWork: originalEdition(e) };
}
export function newsArticleLd(it, e, headline) {
  const url = `${SITE_URL}${itemPath(it)}`;
  const base = { '@context': 'https://schema.org', '@type': 'NewsArticle', headline, inLanguage: 'en', url, mainEntityOfPage: url, publisher: organization(), isPartOf: websiteRef() };
  // A News roundup is published in English under the publication's name, with no personal byline.
  if (e.publication) return { ...base, author: organizationRef(), datePublished: e.published_on };
  // An item of a Blog article: translated from the original Spanish edition, which the page links.
  return { ...base, author: person(e.author), dateCreated: e.translated_on, isBasedOn: originalEdition(e) };
}

// Every editorial page: path (repository-relative file) -> HTML. page, crumbs, assetVersion and redirect (the moved-page
// template) come from tools/build-pages.mjs.
// While the sections are not live (switch off, or before the embargo date in Europe/Madrid) every page is noindex.
// relatedCompanies (item id -> HTML, tools/news-companies-view.mjs) adds the reviewed Related companies of an item page,
// outside its text; newsTop ({ html, head }, tools/daily-preview-view.mjs) puts the daily briefing preview at the top
// of /news/ only, before the archive. Without them the pages are exactly as before.
export function editorialPages(store, { page, crumbs, assetVersion, redirect = null, today = madridToday(), newsTop = null, relatedCompanies = () => '' }) {
  const noindex = !isLive(store.config, today);
  const years = yearsOf(store.config);
  const editions = readyEditions(store);
  const news = readyNewsGroups(store, editions, today);
  const files = new Map();
  const head = () => `<link rel="stylesheet" href="/assets/editorial.css?v=${assetVersion('assets/editorial.css')}">\n`;
  const tail = `\n<script src="/assets/editorial.js?v=${assetVersion('assets/editorial.js')}" defer></script>`;
  // Every item page is headed by its reviewed headline (Javier, 1 Dec 2026): tools/editorial-model.mjs, reviewedHeadline.
  for (const e of news) e.items = e.items.map((it) => ({ ...it, correction: itemCorrection(store, e, it) }));
  const items = news.flatMap((e) => e.items.map((it) => ({ ...it, edition: e, title: reviewedHeadline(store, e, it) })));
  const untitled = items.filter((it) => !it.title).map((it) => it.id);
  if (untitled.length) throw new Error(`News items without a reviewed headline (editorial/news-headlines.json): ${untitled.slice(0, 10).join(', ')}${untitled.length > 10 ? ` and ${untitled.length - 10} more` : ''}`);
  // The same story told in two editions keeps the same honest H1 (flagged same_story in the headlines file); only its
  // document title carries the edition date, so every page title stays unique (Codex review, 1 Dec 2026).
  const shared = new Map();
  for (const it of items) shared.set(it.title, (shared.get(it.title) ?? 0) + 1);
  for (const it of items) it.docTitle = shared.get(it.title) > 1 ? `${it.title} · News, ${shortDate(it.edition.published_on)} · whyhumanoid` : `${it.title} · News · whyhumanoid`;

  const listPage = (section, year) => {
    const isNews = section === 'news';
    const groups = isNews ? news : editions;
    const list = year ? groups.filter((e) => e.published_on.startsWith(String(year))) : groups;
    const shown = isNews ? list.filter((e) => e.items.length && (year || e.id !== newsTop?.omitGroupId)) : list;
    const title = isNews ? 'Robotics and physical AI news' : 'Blog';
    const top = isNews && !year ? newsTop : null;
    const body = `${year ? crumbs([[`/${section}/`, isNews ? 'News' : 'Blog'], [null, String(year)]]) : ''}<p class="kicker">${isNews ? 'News' : 'Blog'}</p>
<h1>${esc(year ? `${title}, ${year}` : title)}</h1>
<p class="lede">${esc(isNews ? NEWS_LEDE : BLOG_LEDE)}</p>${year ? '' : '\n<p class="pi-link"><a href="/protagonistas/">Industry Voices · Read our robotics interviews →</a></p>'}
${top ? `${top.html}\n` : ''}${yearNav(years, section, year)}
${shown.length ? `${searchForm(isNews ? 'Search the news' : 'Search the blog')}\n${isNews ? itemGroups(shown) : editionCards(shown)}` : NONE(isNews ? 'news items' : 'blog articles')}`;
    const path = year ? yearPath(section, year) : `/${section}/`;
    const description = year ? yearDescription(isNews, year, shown) : (isNews ? NEWS_LEDE : BLOG_LEDE);
    return page({ title: `${year ? `${title}, ${year}` : title} · whyhumanoid`, description, path, body, noindex, head: `${head()}${top?.head ?? ''}`, tail });
  };
  for (const section of ['blog', 'news']) {
    files.set(`${section}/index.html`, listPage(section, null));
    for (const y of years) files.set(`${section}/${y}/index.html`, listPage(section, y));
  }

  for (const e of editions) {
    const year = e.published_on.slice(0, 4);
    // The Blog article is its main body only: no generated list or note about its news roundup (Javier, 27 Nov 2026).
    const headline = e.title;
    const body = `${crumbs([['/blog/', 'Blog'], [yearPath('blog', year), year], [null, e.title]])}<article class="ed-article">
<p class="kicker">Blog</p>
<h1>${esc(headline)}</h1>
${e.subtitle ? `<p class="lede">${esc(e.subtitle)}</p>\n` : ''}<p class="meta">By ${esc(e.author)} · First published in Spanish on <time datetime="${e.published_on}">${esc(longDate(e.published_on))}</time> · English translation dated <time datetime="${e.translated_on}">${esc(longDate(e.translated_on))}</time> · <a href="${esc(e.source_url)}" rel="noopener noreferrer">Original edition</a></p>
<div class="ed-body">
${renderMarkdown(e.body_markdown)}
</div>
</article>`;
    files.set(`blog/${e.id}/index.html`, page({ title: `${e.title} · Blog · whyhumanoid`, description: excerpt(e.subtitle || e.body_markdown, 155) || BLOG_LEDE, path: editionPath(e.id), body, type: 'article', noindex, head: `${head()}${jsonLdScript(blogPostingLd(e, headline))}\n` }));
  }

  for (const record of store.daily ?? []) {
    const e = record.edition;
    if (e.date > today) continue;
    files.set(`${dailyPath(e.date).slice(1)}index.html`, page({ title: `${e.subject} · ${longDate(e.date)} · Why Humanoid? Daily`, description: e.preheader,
      path: dailyPath(e.date), body: `${crumbs([['/news/', 'News'], [null, longDate(e.date)]])}<h1>Why Humanoid? Daily · ${longDate(e.date)}</h1>${renderDailyWeb(record, { corrections: store.corrections, renderCorrection: correctionNote })}`, noindex,
      head: `<link rel="stylesheet" href="/assets/daily-preview.css?v=${assetVersion('assets/daily-preview.css')}">\n` }));
  }

  for (const it of items) {
    const e = it.edition;
    const year = e.published_on.slice(0, 4);
    const prev = e.items[it.position - 2];
    const next = e.items[it.position];
    const trail = [['/news/', 'News'], [yearPath('news', year), year]];
    if (!e.publication) trail.push([editionPath(e.id), e.title]);
    trail.push([null, `Item ${it.position}`]);
    // The reviewed headline (tools/editorial-model.mjs) is the H1 and the JSON-LD headline: one value.
    const headline = it.title;
    const body = `${crumbs(trail)}<article class="ed-article">
<p class="kicker">News</p>
<h1>${esc(headline)}</h1>
<p class="meta">${e.publication
    ? `${esc(e.title)} · ${esc(e.publication)} · <time datetime="${e.published_on}">${esc(longDate(e.published_on))}</time>`
    : `Item ${it.position} of ${e.items.length} from the Blog article <a href="${editionPath(e.id)}">${esc(e.title)}</a> by ${esc(e.author)}, first published in Spanish on <time datetime="${e.published_on}">${esc(longDate(e.published_on))}</time> · English translation dated <time datetime="${e.translated_on}">${esc(longDate(e.translated_on))}</time> · <a href="${esc(e.source_url)}" rel="noopener noreferrer">Original edition</a>`}</p>
${it.correction ? `${correctionNote(it.correction)}\n` : ''}<div class="ed-body">
${renderMarkdown(newsText(it))}
</div>
${relatedCompanies(it.id) ? `${relatedCompanies(it.id)}\n` : ''}<nav class="ed-pager" aria-label="Items in this edition">${prev ? `<a href="${itemPath(prev)}" rel="prev">Previous item</a>` : '<span></span>'}${next ? `<a href="${itemPath(next)}" rel="next">Next item</a>` : '<span></span>'}</nav>
</article>`;
    files.set(`news/${it.id}/index.html`, page({ title: it.docTitle, description: (it.correction ? correctionDescription(it.correction) : excerpt(it.body_markdown, 155)) || `News item ${it.position} of ${e.publication ? 'the roundup' : 'the Blog article'} ${e.title}.`, path: itemPath(it), body, type: 'article', noindex, head: `${head()}${jsonLdScript(newsArticleLd(it, e, headline))}\n` }));
  }
  // Former /newsletter/ addresses: noindex redirects to the matching /blog/ address, never in the sitemap.
  if (redirect) {
    files.set('newsletter/index.html', redirect('/blog/', 'the Blog'));
    for (const y of years) files.set(`newsletter/${y}/index.html`, redirect(yearPath('blog', y), `the Blog, ${y}`));
    for (const e of editions) files.set(`${legacyEditionPath(e.id).slice(1)}index.html`, redirect(editionPath(e.id), e.title));
  }
  return files;
}

// Addresses for the sitemap: none until the sections are live (switch on and embargo date reached, Europe/Madrid).
export function editorialUrls(store, { today = madridToday() } = {}) {
  if (!isLive(store.config, today)) return [];
  const years = yearsOf(store.config);
  const editions = readyEditions(store);
  return ['/blog/', '/news/', ...years.flatMap((y) => [yearPath('blog', y), yearPath('news', y)]), ...editions.map((e) => editionPath(e.id)), ...readyNewsGroups(store, editions, today).flatMap((e) => e.items.map(itemPath)), ...(store.daily ?? []).filter((r) => r.edition.date <= today).map((r) => `/news/daily/${r.edition.date}/`)];
}
