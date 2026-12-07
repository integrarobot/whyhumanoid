// Integrator evidence review page (Javier, 7 Dec 2026): /integrators/evidence-review/, rendered from the validated
// export data/integrators/decision-assessments.json (tools/integrator-assessments.mjs). Static and complete without
// JavaScript: a compact provider x criterion matrix, then every provider's eight records in native <details>.
// assets/integrator-assessments.js only adds provider, criterion and coverage filters. Alphabetical, never ranked.

import { readFileSync } from 'node:fs';

export const ASSESSMENTS_PATH = '/integrators/evidence-review/';
export const ASSESSMENTS_JSON = '/data/integrators/decision-assessments.json';
const esc = (x) => String(x ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const SHORT = { limited: 'Limited', stated_only: 'Stated only', unknown: 'Unknown' };

export function readAssessments() {
  return JSON.parse(readFileSync(new URL('../data/integrators/decision-assessments.json', import.meta.url), 'utf8'));
}
export const assessmentAnchor = (providerId, criterion) => `p-${providerId.replace(/^int_/, '').replace(/_/g, '-')}${criterion ? `-${criterion.replace(/_/g, '-')}` : ''}`;

const safeUrl = (u) => { try { const x = new URL(u); return x.protocol === 'https:' && !x.username && !x.password ? x.href : null; } catch { return null; } };
const sourceLinks = (sources) => sources.map((s) => { const u = safeUrl(s.url); const host = u ? new URL(u).hostname.replace(/^www\./, '') : s.url; return u ? `<a href="${esc(u)}" rel="noopener nofollow">${esc(host)}</a>${s.locator ? ` <span class="dim">(${esc(s.locator)})</span>` : ''}` : esc(s.url); }).join('; ');

function recordHtml(p, r, a) {
  const c = a.criteria.find((x) => x.id === r.criterion);
  const claim = (id) => a.claim_kinds.find((x) => x.id === id)?.label ?? id;
  const attr = (id) => a.attributions.find((x) => x.id === id)?.label ?? id;
  const ev = r.evidence.map((e, i) => `<li id="${assessmentAnchor(p.id, r.criterion)}-e${i + 1}"><span class="ar-n">[${i + 1}]</span> <q>${esc(e.excerpt)}</q><br><span class="dim">${esc(claim(e.claim))} · Attributed to: ${esc(attr(e.attribution))} · ${esc(e.source_kind === 'catalogue' ? 'Catalogue record' : e.source_kind === 'capability' ? 'Capability statement' : 'Project record')} excerpt, not a verbatim quote from the original source${e.record_checked_at ? ` · sources last checked for the catalogue ${esc(e.record_checked_at)}` : ''}${e.record_dates ? ` · dates in the record: ${esc(e.record_dates)}` : ''}</span>${e.sources.length ? `<br><span class="dim">Sources: ${sourceLinks(e.sources)}</span>` : ''}</li>`).join('');
  const refs = (list) => list.map((n) => `<a href="#${assessmentAnchor(p.id, r.criterion)}-e${n + 1}">[${n + 1}]</a>`).join(' ');
  return `<details class="ar-rec" id="${assessmentAnchor(p.id, r.criterion)}" data-criterion="${esc(r.criterion)}" data-coverage="${esc(r.coverage)}">
<summary><span>${esc(c.label)}</span> <span class="ar-cov ar-${esc(r.coverage)}">${esc(SHORT[r.coverage])}</span></summary>
<p>${esc(r.summary)}</p>
${r.addressed.length ? `<h5>What the sources address</h5><ul>${r.addressed.map((x) => `<li><b>${esc(x.label)}</b> <span class="dim">(${x.basis === 'reported' ? 'reported, attributed' : 'offered, planned or described'})</span>: ${esc(x.note)} ${refs(x.evidence)}</li>`).join('')}</ul>` : ''}
<h5>Still unknown</h5><ul>${r.unresolved.map((u) => `<li><b>${esc(u.labels.join('; '))}</b>: ${esc(u.reason)}</li>`).join('')}</ul>
<p class="ar-q"><b>Question to ask:</b> ${esc(r.next_question)}</p>
${r.evidence.length ? `<h5>Cited excerpts</h5><ol class="ar-ev">${ev}</ol>` : ''}
</details>`;
}

export function renderAssessmentsPage(a, { companyPath = () => null } = {}) {
  const crit = a.criteria;
  const cov = a.coverage_states;
  const groups = [...new Map(a.providers.map((p) => [p.group, p.group_label])).entries()];
  const matrix = `<div class="ar-scroll" role="region" aria-label="Evidence coverage by provider and criterion" tabindex="0"><table class="ar-matrix"><caption>Evidence coverage by provider and criterion (alphabetical; coverage is not quality)</caption>
<thead><tr><th scope="col">Provider</th>${crit.map((c) => `<th scope="col" data-criterion="${esc(c.id)}">${esc(c.label)}</th>`).join('')}</tr></thead>
<tbody>${a.providers.map((p) => `<tr data-provider="${esc(p.id)}"><th scope="row"><a href="#${assessmentAnchor(p.id)}">${esc(p.name)}</a><br><span class="dim">${esc(p.group_label)}</span></th>${p.criteria.map((r) => `<td data-criterion="${esc(r.criterion)}" data-coverage="${esc(r.coverage)}"><a class="ar-cov ar-${esc(r.coverage)}" href="#${assessmentAnchor(p.id, r.criterion)}">${esc(SHORT[r.coverage])}</a></td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
  const filters = `<form class="ar-filters" id="ar-filters" hidden aria-label="Filter the review"><label>Provider <select id="ar-provider"><option value="">All providers</option>${a.providers.map((p) => `<option value="${esc(p.id)}">${esc(p.name)}</option>`).join('')}</select></label><label>Criterion <select id="ar-criterion"><option value="">All criteria</option>${crit.map((c) => `<option value="${esc(c.id)}">${esc(c.label)}</option>`).join('')}</select></label><label>Coverage <select id="ar-coverage"><option value="">Any coverage</option>${cov.map((c) => `<option value="${esc(c.id)}">${esc(c.label)}</option>`).join('')}</select></label><label>Catalogue group <select id="ar-group"><option value="">All groups</option>${groups.map(([id, label]) => `<option value="${esc(id)}">${esc(label)}</option>`).join('')}</select></label><button type="button" id="ar-open">Expand shown records</button><p id="ar-count" role="status" aria-live="polite"></p></form>`;
  const providers = a.providers.map((p) => {
    const path = companyPath(p.id);
    return `<section class="ar-provider" id="${assessmentAnchor(p.id)}" data-provider="${esc(p.id)}" data-group="${esc(p.group)}" aria-labelledby="${assessmentAnchor(p.id)}-h">
<h3 id="${assessmentAnchor(p.id)}-h">${esc(p.name)}</h3>
<p class="dim">${esc(p.group_label)} · ${esc(p.catalogue_status)} · catalogue record reviewed ${esc(p.catalogue_reviewed_at)}${path ? ` · <a href="${esc(path)}#integrator">Provider profile</a>` : ''}</p>
${p.criteria.map((r) => recordHtml(p, r, a)).join('\n')}
</section>`;
  }).join('\n');
  const n = a.counts;
  return `<article class="entity atlas-page integrator-review">
<h1>Integrator evidence review</h1>
<p class="lede">What the catalogue's public sources say about each of the ${n.providers} providers in Integrators, against the eight criteria of the <a href="/integrators/#decision-framework">integrator decision method</a>. Use it to prepare questions, not to pick a supplier.</p>
<div class="ar-key">
<p><b>This is not a project assessment.</b> Your task, site, mandatory gates and suitability are not assessed here: they depend on your scope. Nothing on this page means a requirement is met. Unknown means the reviewed sources do not show it, not that the provider fails. Evidence coverage describes the sources, not supplier quality, and providers are listed alphabetically with no scores or ranking.</p>
<p>Every statement keeps its attribution (this provider, a customer, a partner or a joint statement) and is not independently verified by Why Humanoid?. An offer, plan, target or agreement is never shown as an achieved result. Excerpts are quoted exactly from the catalogue's curated records, not from the original web pages; follow the source links to read the originals. Review cut-off ${esc(a.cutoff)}. Each excerpt shows when its sources were last checked for the catalogue; the original pages were not re-read for this review.</p>
<p>Adjacent, exception and unconfirmed records are included and labelled. OEMs, specialists and independent integrators keep their role.</p>
</div>
<dl class="ar-legend">${cov.map((c) => `<dt><span class="ar-cov ar-${esc(c.id)}">${esc(SHORT[c.id])}</span></dt><dd>${esc(c.note)}</dd>`).join('')}</dl>
<p><a href="${ASSESSMENTS_JSON}" download>Download the review (JSON)</a> · <a href="/integrators/#decision-framework">Decision method and private worksheet</a> · <a href="/integrators/">Integrators directory</a></p>
${filters}
<h2 id="matrix">Matrix</h2>
${matrix}
<h2 id="providers">Providers</h2>
<p class="dim">Open a criterion to see what the sources address, what stays unknown, the question to ask and the cited excerpts with their sources.</p>
${providers}
<noscript><p>All providers and records are shown. Enable JavaScript to filter by provider, criterion, coverage or catalogue group.</p></noscript>
</article>`;
}

export function assessmentsDescription(a) {
  return `What public sources say about each of the ${a.counts.providers} providers in Integrators against the eight integrator decision criteria: attributed evidence, unknowns and buyer questions. Not a project assessment, score or ranking. Free.`;
}

// Compact block for a supplier's company profile: coverage per criterion with links into the full review.
export function renderProfileAssessment(a, providerId) {
  const p = a?.providers.find((x) => x.id === providerId);
  if (!p) return '';
  return `<h3 id="evidence-review">Evidence review against the decision criteria</h3>
<p class="dim">What the catalogue's sources say for each criterion of the <a href="/integrators/#decision-framework">decision method</a>. Not a project assessment, a score or a judgement of suitability; unknown means not shown in the reviewed sources.</p>
<ul class="ar-profile">${p.criteria.map((r) => `<li><a href="${ASSESSMENTS_PATH}#${assessmentAnchor(p.id, r.criterion)}">${esc(a.criteria.find((c) => c.id === r.criterion).label)}</a>: ${esc(a.coverage_states.find((c) => c.id === r.coverage).label)}</li>`).join('')}</ul>
<p><a href="${ASSESSMENTS_PATH}#${assessmentAnchor(p.id)}">Read the full evidence review for ${esc(p.name)}</a></p>`;
}
