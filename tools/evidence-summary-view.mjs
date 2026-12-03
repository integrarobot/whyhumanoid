const escape = (text) => String(text ?? '').replace(/[&<>"']/g, (char) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
})[char]);
const number = new Intl.NumberFormat('en-US');

export function renderEvidenceSummary({ id, title, cutoff, action, metrics }) {
  return `<section class="evidence-summary ${escape(id)}" aria-labelledby="${escape(id)}-h">
<header><h2 id="${escape(id)}-h">${escape(title)}</h2><p>${cutoff}</p></header>
<ul class="evidence-summary-metrics">${metrics.map(({ key, href, count, label, meaning }) => `<li>
<a href="${escape(href)}" aria-describedby="${escape(id)}-${escape(key)}-meaning"><strong>${number.format(count)}</strong><span>${escape(label)}<small>${escape(action)} <span aria-hidden="true">→</span></small></span></a>
<p id="${escape(id)}-${escape(key)}-meaning">${escape(meaning)}</p>
</li>`).join('')}</ul>
</section>`;
}
