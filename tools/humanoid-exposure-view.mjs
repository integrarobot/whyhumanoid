// Documented Humanoid Exposure on a listed company's profile (/companies/<slug>/#humanoid-exposure), from the reviewed
// reading in tools/humanoid-exposure.mjs: one card per relationship with its role, programme or counterparty, stage as
// the source reports it, disclosed economic scope and dated sources. Static HTML, readable without JavaScript; the
// card styles are the thesis cards of assets/investment.css.
import { NOT_DISCLOSED, STAGE_GROUPS, exposureIndex, roleLabel } from './humanoid-exposure.mjs';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

export function sourceLink(s) {
  const label = [s.publisher, s.date, s.locator].filter(Boolean).join(' · ');
  return `<a href="${esc(s.url)}" rel="noopener noreferrer">${esc(label)} ↗</a>`;
}

export function renderHumanoidExposure(exposure, key) {
  const ix = exposureIndex(exposure);
  const rels = ix.of(key);
  if (!rels.length) return '';
  const card = (r) => `<li class="thesis exp" id="humanoid-exposure-${r.id}"><header><span class="pill">${esc(roleLabel(r.role))}</span><span class="dim">${esc(STAGE_GROUPS[r.stage_group])}</span></header>
<dl>
<dt>Role</dt><dd>${esc(roleLabel(r.role))}</dd>
<dt>Programme or counterparty</dt><dd>${esc(r.counterparty)}</dd>
<dt>Stage, as reported</dt><dd>${esc(r.stage)}</dd>
<dt>Disclosed economic scope</dt><dd>${r.economic_scope ? esc(r.economic_scope) : `<span class="na">${esc(NOT_DISCLOSED)}</span>`}</dd>
${r.limits ? `<dt>Limits stated</dt><dd>${esc(r.limits)}</dd>\n` : ''}<dt>${r.sources.length === 1 ? 'Source' : 'Sources'}</dt><dd>${r.sources.map((k) => sourceLink(ix.src.get(k))).join('<br>')}</dd>
</dl></li>`;
  return `<section id="humanoid-exposure" aria-labelledby="humanoid-exposure-h"><h2 id="humanoid-exposure-h">Documented Humanoid Exposure <span class="dim">(${rels.length})</span></h2>
<p class="key">Statuses are as reported by the cited sources: not verified, no score. Reviewed ${esc(rels.every(r => r.id <= 17) ? '2026-12-03' : exposure.reviewed_on)}.</p>
<ul class="theses exposure">${rels.map(card).join('\n')}</ul>
<p class="key">Each relationship as its dated source states it. Where a source gives no figure, the economic scope reads “${esc(NOT_DISCLOSED)}”; nothing is estimated. Compare listed companies in the <a href="/investment/#comparator">company comparator</a>.</p>
</section>`;
}
