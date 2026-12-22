// Display the historical list alongside its reviewed links. Names alone cannot join a record to an atlas model.
import { legacyRelatedModels, OR_PATHS } from './other-robots-view.mjs';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
export function archiveLink(m, entry) {
  const exact = m?.models.find(x => x.kind === 'legacy' && x.path === entry.path);
  if (exact) return { status: 'profile', label: 'Model profile', id: 'model-profile' };
  const n = m ? legacyRelatedModels(m, entry.path).length : 0;
  if (n) return { status: 'related', label: n + ' related model' + (n === 1 ? '' : 's'), id: 'researched-models' };
  return { status: 'entry', label: 'Archive entry', id: '' };
}

export function archiveView(m, lists, entries, table, columns) {
  const links = new Map(entries.map(r => [r, archiveLink(m, r)]));
  const counts = Array.from(links.values()).reduce((a, x) => { a[x.status]++; return a; }, { profile: 0, related: 0, entry: 0 });
  const col = ['Atlas coverage', r => {
    const { status, label, id } = links.get(r);
    return `<a class="ora-mark" data-ora="${status}" href="${esc(r.path)}${id ? '#' + id : ''}">${label}</a>`;
  }];
  const sections = lists.map(([kind, label]) => {
    const rows = entries.filter(r => r.list === kind);
    return `<section class="ora-list" data-ora-kind="${kind}" id="list-${kind}"><h2>${label} <span class="dim">(${rows.length})</span></h2>${table(rows, [...columns, col])}</section>`;
  }).join('');
  return `<div class="ora">
<dl class="ora-totals">
<div><dt>Model profiles</dt><dd>${counts.profile}</dd><dd>The technical profile is part of this entry.</dd></div>
<div><dt>Related models</dt><dd>${counts.related}</dd><dd>These entries link to separate model profiles.</dd></div>
<div><dt>Archive only</dt><dd>${counts.entry}</dd><dd>The atlas has no model link for these entries.</dd></div>
</dl>
<nav aria-label="Archive sections"><a href="#list-other_robot">Other robots ↓</a><a href="#list-edubot">Educational robots ↓</a><a href="${OR_PATHS.models}">Compare researched models →</a></nav>
<form id="ora-filter" role="search" hidden>
<label>Search the archive<input name="q" type="search" placeholder="Name or description" maxlength="120"></label>
<label>List<select name="list"><option value="">All entries</option>${lists.map(([k, label]) => `<option value="${k}">${label}</option>`).join('')}</select></label>
<label>Atlas coverage<select name="coverage"><option value="">All records</option><option value="profile">Model profile</option><option value="related">Related models</option><option value="entry">Archive only</option></select></label>
<button type="reset">Reset</button>
</form>
<p id="ora-count" role="status" aria-live="polite"></p>
${sections}</div>`;
}

export function archiveNavigation(m, entry, snapshot) {
  const { status, label, id } = archiveLink(m, entry);
  return `<aside class="ora ora-strip" aria-label="Archive record">
<span data-ora="${status}" class="ora-mark">${label}</span>
<span>Directory preview <time datetime="${esc(snapshot)}">${esc(snapshot)}</time></span>
<nav aria-label="Record links">
${id ? `<a href="#${id}">${status === 'profile' ? 'Technical profile' : 'Related models'} ↓</a>` : ''}
<a href="${OR_PATHS.archive}?q=${encodeURIComponent(entry.name)}#list-other_robot">View in archive</a>
<a href="${OR_PATHS.models}">Browse and compare models →</a>
</nav></aside>`;
}
