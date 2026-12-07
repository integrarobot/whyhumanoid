// Development history on humanoid robot pages (Javier, 7 Dec 2026): the published Robot History of one robot
// (data/robots/history.json, tools/export-robot-history.mjs) as a horizontal,
// chronological rail of cards grouped by year. Plain HTML, readable without JavaScript: the rail is a keyboard-focusable
// scroll region, each card keeps its limitations and sources in a native <details>, and a list of year links jumps
// along it. Layout in assets/robot-history.css. Also the robot's Markdown section and the public history JSON.

import { EVIDENCE_CLASSES, SOURCE_KINDS, SOURCE_STATUSES } from '../server/src/robots/history.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const day = (s) => { const [y, m, d] = String(s ?? '').split('-').map(Number); return `${d} ${MONTHS[m - 1]} ${y}`; };
// The date at the precision the source establishes: never a day that was not established.
export function eventDate(e) {
  if (e.date_precision === 'day') return day(e.date);
  if (e.date_precision === 'month') return `${MONTHS[Number(e.date.slice(5)) - 1]} ${e.date.slice(0, 4)}`;
  if (e.date_precision === 'quarter') return `${e.date.slice(5)} ${e.date.slice(0, 4)}`;
  return e.date;
}
const PRECISION_NOTE = { day: '', month: 'month only', quarter: 'quarter only', year: 'year only' };
const EVIDENCE_SHORT = { shown: 'Shown', statement: 'Statement', plan: 'Plan or target' };
export const historyJsonPath = (robotPath) => `${robotPath}history.json`;

function sourceHtml(s) {
  const kind = SOURCE_KINDS[s.kind];
  const pub = s.published_at ? `published ${day(s.published_at)}` : 'publication date not checked';
  return `<li><a href="${esc(s.url)}" rel="noopener" target="_blank">${esc(s.title)}</a> <span class="rh-dim">${esc(s.publisher)} · ${esc(kind.label)}${kind.tier === 'primary' ? '' : ` (${kind.tier})`} · ${esc(pub)}</span><br><span class="rh-loc">${esc(s.locator)}</span></li>`;
}

function cardHtml(e, sources) {
  const primary = e.source_status === 'primary-source-linked';
  const dates = [`Event: ${eventDate(e)}${PRECISION_NOTE[e.date_precision] ? ` (${PRECISION_NOTE[e.date_precision]})` : ''}`];
  if (e.article_update_date) dates.push(`Integrarobot dossier entry: ${day(e.article_update_date)}`);
  dates.push(`Checked ${day(e.checked_at)}`);
  return `<li class="rh-ev rh-${esc(e.evidence)}${primary ? '' : ' rh-pending'}" id="history-${esc(e.id)}">
<p class="rh-date"><time datetime="${esc(e.date)}">${esc(eventDate(e))}</time></p>
<h4 class="rh-title">${esc(e.title)}</h4>
<p class="rh-tags"><span class="rh-gen">${esc(e.generation)}</span> <span class="rh-kind">${esc(e.kind_label)}</span> <span class="rh-ev-class" title="${esc(EVIDENCE_CLASSES[e.evidence])}">${esc(EVIDENCE_SHORT[e.evidence])}</span></p>
<p class="rh-sum">${esc(e.summary)}</p>
${primary ? '' : `<p class="rh-status"><b>Check status:</b> ${esc(SOURCE_STATUSES[e.source_status])}.</p>\n`}<details class="rh-more"><summary>Limits and sources</summary>
<p class="rh-lim">${esc(e.limitations)}</p>
<p class="rh-dates">${dates.map(esc).join('<br>')}</p>
<ul class="rh-srcs">${e.source_ids.map((id) => sourceHtml(sources.get(id))).join('')}</ul>
</details>
</li>`;
}

// The section for one robot's history, or '' when it has none (the page then shows nothing for it).
export function renderRobotHistory(history) {
  if (!history?.events?.length) return '';
  const sources = new Map(history.sources.map((s) => [s.id, s]));
  const years = new Map();
  for (const e of history.events) {
    const y = e.date.slice(0, 4);
    if (!years.has(y)) years.set(y, []);
    years.get(y).push(e);
  }
  const plans = history.events.filter((e) => e.evidence === 'plan').length;
  return `<section class="rh" id="history" aria-labelledby="history-h">
<h2 id="history-h">Development history</h2>
<p class="rh-intro">${esc(history.scope)} ${history.counts.events} milestones in date order: ${history.counts.primary_linked} linked to an original source and ${history.counts.pending} still relying on an editorial record or awaiting a content check, labelled on each card. ${plans} ${plans === 1 ? 'is a plan or target' : 'are plans or targets'}, not results. Manufacturer footage and statements are not independent tests.</p>
<nav class="rh-years" aria-label="Jump to a year"><ol>${[...years.keys()].map((y) => `<li><a href="#history-${y}">${y}</a></li>`).join('')}</ol></nav>
<div class="rh-rail" role="region" aria-label="Development history, scroll sideways" tabindex="0">
<ol class="rh-track">
${[...years].map(([y, events]) => `<li class="rh-year" id="history-${y}"><h3 class="rh-y">${y}</h3><ol class="rh-evs">
${events.map((e) => cardHtml(e, sources)).join('\n')}
</ol></li>`).join('\n')}
</ol>
</div>
<p class="rh-key"><b>Shown</b>: what a source shows, in selected footage, not a measured result. <b>Statement</b>: a disclosure, announcement or claim. <b>Plan or target</b>: an intention or projection, not an achieved result. Event dates are given at the precision a source establishes; the date of the Integrarobot dossier entry and each source’s own publication date are listed apart. The same events as data: <a href="${esc(historyJsonPath(history.robot_path))}">history.json</a>.</p>
</section>`;
}

// The public JSON of one robot's history: the same events, sources and fields as the page.
export function robotHistoryJson(history, { site, exportedAt }) {
  return {
    title: 'Robot History', version: 1, robot_id: history.robot_id, page: `${site}${history.robot_path}`, scope: history.scope,
    exported_at: exportedAt, checked_at: history.checked_at,
    evidence_classes: EVIDENCE_CLASSES, source_statuses: SOURCE_STATUSES,
    source_kinds: Object.fromEntries(Object.entries(SOURCE_KINDS).map(([k, v]) => [k, { label: v.label, tier: v.tier }])),
    counts: history.counts, events: history.events, sources: history.sources,
  };
}

// Markdown section for the robot's .md page.
export function robotHistoryMarkdown(history, { site }) {
  if (!history?.events?.length) return '';
  const sources = new Map(history.sources.map((s) => [s.id, s]));
  const lines = ['## Development history', '', history.scope, '', `Data: ${site}${historyJsonPath(history.robot_path)}`, ''];
  for (const e of history.events) {
    lines.push(`### ${eventDate(e)}: ${e.title}`, '');
    lines.push(`- Generation: ${e.generation}`, `- Kind: ${e.kind_label} (${EVIDENCE_CLASSES[e.evidence]})`, `- Check status: ${SOURCE_STATUSES[e.source_status]}`);
    if (e.article_update_date) lines.push(`- Integrarobot dossier entry: ${e.article_update_date}`);
    lines.push(`- Summary: ${e.summary}`, `- Limitations: ${e.limitations}`, '- Sources:');
    for (const id of e.source_ids) {
      const s = sources.get(id);
      lines.push(`  - [${s.title}](${s.url}), ${s.publisher}, ${SOURCE_KINDS[s.kind].label}, ${s.published_at ? `published ${s.published_at}` : 'publication date not checked'}. ${s.locator}`);
    }
    lines.push('');
  }
  return lines.join('\n');
}
