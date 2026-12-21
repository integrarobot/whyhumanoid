import { readCommercial } from '../server/src/deployments/commercial-atlas.js';
import { esc } from './editorial-view.mjs';
import { createHash } from 'node:crypto';
export function commercialAlerts(){
 const {events}=readCommercial();
 const kinds=['order','repeat-purchase','renewal','closure','replacement','planned-expansion','new-task',...events.map(e=>e.type)];
 return `<section class="dc-sec" id="commercial-alerts"><h2>Commercial alerts</h2>
<p><a href="/deployments/buyers/">Review buyer histories</a> · <a href="/offers/#offer-precedents">Check field precedents</a></p><p>Track a buyer, supplier or event on your next visit. Saving replaces the alert in this browser and marks the current snapshot as seen. New or revised research can describe older events. No email is sent. <a href="/app/#watchlists">Private case watchlists</a> · <a href="/agents/#commercial-evidence">API and MCP</a> · <a href="/investment/#deployment-value">Value chain</a></p>
<div data-controls hidden><div class="econ-field"><label>Buyer or supplier<input type="search" maxlength="80"></label><label>Signal <select><option value="">All signals</option>${[...new Set(kinds)].sort().map(k=>`<option value="${esc(k)}">${esc(k.replaceAll('-',' '))}</option>`).join('')}</select></label></div>
<div class="econ-actions"><button type="button" data-save>Save alert and mark seen</button><button type="button" data-clear>Clear alert</button></div></div>
<p role="status"></p><p>Selected evidence by source date. Missing signals are unknown. A new task or location alone does not establish a repeat order.</p>
<details class="commercial-list" open><summary>Review dated signals</summary>
${events.map(e=>`<details data-event="${esc(e.id)}-${createHash('sha256').update(JSON.stringify(e)).digest('hex').slice(0,12)}" data-kind="${esc(e.type)}" data-party="${esc(e.buyer+' '+e.supplier)}"><summary><mark hidden>Changed</mark> ${esc(e.date ?? 'Undated')} · ${esc(e.buyer)} / ${esc(e.supplier)} · ${esc(e.type.replaceAll('-',' '))}</summary><p>${esc(e.evidence)}</p><p>${esc(e.speaker)} · ${esc(e.quantities.map(q=>q.text+' ('+q.stage+')').join(', ') || 'No quantity recorded')} · ${esc(e.value?.text||'Value unknown')}</p><p>Next check: ${esc(e.next)} · <a href="${esc(e.url)}">${esc(e.source)} ↗</a></p></details>`).join('')}
</details></section>`;
}
