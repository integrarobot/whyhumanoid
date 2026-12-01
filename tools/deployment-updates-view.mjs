// Deployment case history on the public site (1 Dec 2026, ops/deployments/history-contract.md, section 5): the "What
// changed" block of /deployments/ and the latest-update line of each case page. Built only from the public snapshot
// data/deployments/updates.json (the projection of server/src/access/fields.js: ids, change types, record ids, source
// publication dates, origin, first publication time) and the public Deployments rows, through the shared model
// (server/src/deployments/history.js). Summaries, limitations, previous-record links and event dates are not in the
// input, so they can never be rendered here. Without the snapshot nothing is rendered and every page stays as it was.

import { CHANGE_TYPE_LABELS, ORIGIN_LABELS, buildHistory, caseSummary, filterUpdates } from '../server/src/deployments/history.js';
import { CHANGE_TYPES } from '../server/src/deployments/updates.js';
import { caseSlug, robotText } from '../server/src/public/cases.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const dayText = (d) => { const [y, m, day] = String(d ?? '').split('-'); return day ? `${Number(day)} ${MONTHS[m - 1]} ${y}` : m ? `${MONTHS[m - 1]} ${y}` : y || 'date not recorded'; };
export const PRODUCT_FEED_SIZE = 6;

const sortDates = (dates) => [...dates].sort((a, b) => a.localeCompare(b));
export const sourceDateText = (dates) => {
  const d = sortDates(dates ?? []);
  if (!d.length) return 'Source date not recorded';
  if (d.length === 1) return `Source published ${dayText(d[0])}`;
  return `Sources published ${dayText(d[0])} to ${dayText(d.at(-1))}`;
};
const typesText = (types) => (types ?? []).map((t) => CHANGE_TYPE_LABELS[t] ?? t).join(' · ');

// The public model of the snapshot, joined with the public Deployments rows (for case names and the coverage labels).
// Cases the database has under review (their withheld milestones are not in the snapshot) say so.
export function publicHistory(snapshot, depRows) {
  return buildHistory({ updates: snapshot?.updates ?? [], deployments: depRows, publications: [], scope: 'public', underReview: snapshot?.review_state?.under_review_deployment_ids ?? [] });
}
// The complete explorer: the subscriber app's What changed view, which serves public values without signing in.
export const EXPLORER = '/app/#deployment-updates';
export const caseAppLink = (deploymentId) => `/app/#case/${encodeURIComponent(deploymentId)}`;
// One milestone in the app's case history (scrolled to and highlighted). Entries carry data-update, never an id, so the
// product and source lists never repeat a DOM id.
export const milestoneAppLink = (deploymentId, updateId) => `${caseAppLink(deploymentId)}/${encodeURIComponent(updateId)}`;

function entryHtml(row, cases, basis, extra = false) {
  const c = cases.get(row.deployment_id);
  const name = c ? `${c.organisations.map((o) => o.name).filter(Boolean).join(' and ') || 'Organisation not recorded'} · ${robotText(c)}` : row.deployment_id;
  const when = basis === 'product' ? `Published on Why Humanoid? ${dayText(String(row.first_published_at).slice(0, 10))}` : sourceDateText(row.source_publication_dates);
  return `<li class="wc-i${extra ? ' wc-extra' : ''}" data-update="${esc(row.update_id)}" data-types="${esc(row.change_types.join('|'))}"><p class="wc-d"><span class="wc-when">${esc(when)}</span> · <span class="dim">${esc(ORIGIN_LABELS[row.origin] ?? row.origin)}</span></p>` +
    `<p class="wc-c">${c ? `<a href="/deployments/${esc(caseSlug(row.deployment_id))}/">${esc(name)}</a>` : esc(name)}</p>` +
    `<p class="wc-t">${esc(typesText(row.change_types))} <span class="dim">· ${row.record_ids.length} record${row.record_ids.length === 1 ? '' : 's'}</span> · <a class="wc-open" href="${milestoneAppLink(row.deployment_id, row.update_id)}">Open this update</a></p></li>`;
}
const allRows = (model, params) => {
  const out = [];
  for (let offset = 0; ; offset += 100) {
    const r = filterUpdates(model, { ...params, limit: 100, offset });
    if (!r.ok) throw new Error(`What changed: ${r.detail}`);
    out.push(...r.rows);
    if (out.length >= r.total || !r.rows.length) return out;
  }
};

// The "What changed" block: product updates by first publication (the latest six) and the history by source date.
// Readable without JavaScript (both lists shown); assets/deployment-updates.js shows one mode at a time and filters by
// change type, with both in the address (?wc=product|source, ?wct=<change type>).
export function renderWhatChanged(snapshot, depRows, cases) {
  if (!snapshot) return '';
  const model = publicHistory(snapshot, depRows);
  const byId = new Map(cases.map((c) => [c.id, c]));
  // Every product update is rendered, newest first: the client filters the whole set and only then shows the first six,
  // so a matching seventh is never reported as absent. Without JavaScript every one is listed.
  const product = allRows(model, { basis: 'product' });
  const source = allRows(model, { basis: 'source' });
  const used = CHANGE_TYPES.filter((t) => source.some((r) => r.change_types.includes(t)));
  return `<section class="dc-sec wc" id="what-changed" aria-labelledby="wc-h">
<h2 id="wc-h">What changed</h2>
<p class="dim">Reviewed milestones of deployment cases: each groups existing records about one event. Two dates stay apart: when Why Humanoid? first published an update, and when its sources were published. Historical backfill is not news, so it never appears among product updates. Summaries and limitations come with the data subscription.</p>
<form class="dc-filters wc-filters" id="wc-filters" hidden aria-label="Filter what changed">
<fieldset class="dcf wc-basis"><legend>Date basis</legend><label><input type="radio" name="wc" value="product" checked> Published on Why Humanoid?</label> <label><input type="radio" name="wc" value="source"> Source publication date</label></fieldset>
<label class="dcf"><span>Change type</span><select name="wct"><option value="">Any change type</option>${used.map((t) => `<option value="${esc(t)}">${esc(CHANGE_TYPE_LABELS[t])}</option>`).join('')}</select></label>
<p class="dcf-count" id="wc-count" role="status" aria-live="polite"></p>
</form>
<p class="wc-explore"><a id="wc-explore" href="${EXPLORER}?basis=product">Explore all updates and filters</a> <span class="dim">by date, change type, company, robot, sector and country, with every result.</span></p>
<div class="wc-mode" id="wc-product" data-mode="product"><h3>Latest product updates</h3>${product.length
    ? `<ol class="wc-list">${product.map((r, i) => entryHtml(r, byId, 'product', i >= PRODUCT_FEED_SIZE)).join('')}</ol><p class="wc-more-p" id="wc-more-p" hidden><button type="button" class="dcf-clear" id="wc-more" aria-controls="wc-product">Show all matching product updates</button></p>`
    : `<p class="empty wc-none">No product updates published yet. <a href="#wc-source" data-wc-mode="source">See the case history by source date</a>.</p>`}</div>
<div class="wc-mode" id="wc-source" data-mode="source"><h3>History by source publication date</h3>${source.length
    ? `<ol class="wc-list">${source.map((r) => entryHtml(r, byId, 'source')).join('')}</ol>`
    : '<p class="empty">No reviewed case history yet.</p>'}<p class="key">A month or a year covers its whole period, so updates whose source dates overlap are not in an established order.</p></div>
<p class="empty" id="wc-empty" hidden>No update matches this change type.</p>
</section>`;
}

// The public latest-update line and coverage label of one case page (empty without the snapshot).
export function caseHistoryLine(snapshot, model, caseId) {
  if (!snapshot || !model) return '';
  const s = caseSummary(model, caseId);
  let latest = '';
  // Under review, the remaining milestones are not a current history: no latest update is named.
  if (s.latest && s.coverage.key === 'reviewed') {
    const one = (e) => `${typesText(e.change_types)} (${sourceDateText(e.source_publication_dates).toLowerCase()})`;
    latest = s.latest.established
      ? ` Latest update: ${one(s.latest.candidates[0])}.`
      : ` Latest updates, in no established order by their source dates: ${s.latest.candidates.map(one).join('; ')}.`;
  }
  // A contextual route to this case in the app: the timeline and original records (public fields without a subscription).
  const LINK = {
    reviewed: ['Open this case\'s timeline and records', 'The full timeline, with summaries and limitations, comes with the data subscription.'],
    under_review: ['Open this case\'s records', 'Its history is being reviewed again after a source changed.'],
    single_record: ['Open this case\'s record', ''],
    not_reviewed: ['Open this case\'s records', ''],
  }[s.coverage.key];
  return `<dt>History</dt><dd>${esc(s.coverage.label)}.${esc(latest)}${LINK[1] ? ` <span class="dim">${esc(LINK[1])}</span>` : ''} <a class="dc-history" href="${caseAppLink(caseId)}">${esc(LINK[0])} in the app</a></dd>\n`;
}
