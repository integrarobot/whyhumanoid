// Company news histories (Javier, 2 Dec 2026): the Integrarobot news section of a company page (#news), the two
// columns of the Companies directory and the Related companies list of a News item page. The relations come from the
// reviewed sidecar editorial/news-companies.json (tools/news-companies.mjs); item text goes through the same safe
// renderer as the News pages and is shown in full, with its sources and any correction. Static: the older items sit in
// native <details> by year, so everything works without JavaScript. No ranking: newest first, ties in source order.
import { correctionNote, editionPath, esc, itemPath, longDate, newsText, renderMarkdown } from './editorial-view.mjs';

export const RECENT_NEWS = 5;
export const EMPTY_NEWS = 'No Integrarobot news linked to this company yet.';

const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

// Where and when the item was published: the newsletter edition (first published in Spanish) or the English roundup.
function publication(news) {
  const g = news.group;
  const when = `<time datetime="${news.published_on}">${esc(longDate(news.published_on))}</time>`;
  return g.publication
    ? `Published on ${when} in the roundup ${esc(g.title)}`
    : `Published on ${when} in the newsletter edition <a href="${editionPath(g.id)}">${esc(g.title)}</a> (first published in Spanish)`;
}

function newsItem(link) {
  const x = link.news;
  return `<article class="co-news-item">
<h3><a href="${itemPath(x)}">${esc(x.headline)}</a></h3>
<p class="meta">${publication(x)} · <span class="co-news-rel">${esc(link.label)}</span>${link.robot ? ` · Robot: <a href="${link.robot.path}">${esc(link.robot.name)}</a>` : ''}</p>
${x.correction ? `${correctionNote(x.correction)}\n` : ''}<div class="ed-body">
${renderMarkdown(newsText(x.item))}
</div>
</article>`;
}

// The jump link under the company's intro, with the number of linked items.
export const companyNewsJump = (links = []) => (links.length ? `<p class="co-news-jump"><a href="#news">Integrarobot news: ${plural(links.length, 'item')}</a></p>` : '');

// The section: the five most recent items, then every older one grouped by year in native disclosures.
export function renderCompanyNews(company, links = []) {
  const head = `<section id="news" class="co-news"><h2>Integrarobot news</h2>`;
  if (!links.length) return `${head}<p class="na">${EMPTY_NEWS}</p></section>`;
  const recent = links.slice(0, RECENT_NEWS);
  const older = links.slice(RECENT_NEWS);
  const years = new Map();
  for (const l of older) { const y = l.news.published_on.slice(0, 4); years.set(y, [...(years.get(y) ?? []), l]); }
  const latest = links[0].news.published_on;
  return `${head}
<p class="key">${esc(company.name)} in ${plural(links.length, 'Integrarobot News item')}, latest published on <time datetime="${latest}">${esc(longDate(latest))}</time>. Each item is shown in full as published, with its sources; the label says how it relates to ${esc(company.name)}. Links are reviewed item by item; an item that does not name this company is not linked.</p>
${recent.map(newsItem).join('\n')}
${[...years].map(([y, list]) => `<details class="co-news-year"><summary>${esc(y)}: ${plural(list.length, 'older item')}</summary>
${list.map(newsItem).join('\n')}
</details>`).join('\n')}
</section>`;
}

// The Companies directory cells: the count, linked to the section, and the latest publication date.
export function directoryNewsCells(company, links = []) {
  if (!links.length) return '<td>0</td><td class="dim">None</td>';
  const latest = links[0].news.published_on;
  return `<td><a href="${company.path}#news">${links.length}</a></td><td><time datetime="${latest}">${esc(longDate(latest))}</time></td>`;
}

// Related companies of one News item page, outside its text.
export function relatedCompaniesHtml(links = []) {
  if (!links.length) return '';
  return `<section class="ed-related"><h2>Related companies</h2><ul>${links.map((l) => `<li><a href="${l.company.path}#news">${esc(l.company.name)}</a> <span class="dim">${esc(l.label)}${l.robot ? ` · <a href="${l.robot.path}">${esc(l.robot.name)}</a>` : ''}</span></li>`).join('')}</ul></section>`;
}
