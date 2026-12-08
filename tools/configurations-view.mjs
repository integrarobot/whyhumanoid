// Evaluated configurations (WH-EVAL3, 7 Dec 2026): the static page /benchmarks/configurations/, readable without
// JavaScript, built only from the public snapshot data/benchmarks/configurations.json. Protocol lineage, each evaluated
// configuration with its eleven factors (stated, not established or not applicable), its dates kept apart, its results
// on the source's scale, the comparisons the source documents and one pair that cannot be compared, with the reasons
// from the same function the API and MCP use (compareResults). No ranking, no score, no causal attribution unless the
// source isolates one factor. Each result links to a private Planner acceptance-trial draft with only its public id.
import { compareResults, fmtValue } from '../server/src/benchmarks/configurations.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
export const CONFIGURATIONS_PAGE = '/benchmarks/configurations/';
export const acceptanceLink = (resultId) => `/app/#planner/acceptance/${resultId}`;

function factorsTable(cfg, vocab) {
  const rows = vocab.factors.map(({ key, label }) => {
    const f = cfg.factors[key];
    const detail = f.basis === 'source_stated' ? `${esc(f.value)}${f.locator ? ` <span class="dim">(${esc(f.locator)})</span>` : ''}` : `<span class="dim">${esc(f.missing_reason ?? '')}</span>`;
    return `<tr><th scope="row">${esc(label)}</th><td data-label="Basis"><span class="cfg-basis cfg-${esc(f.basis)}">${esc(vocab.bases[f.basis])}</span></td><td data-label="${f.basis === 'source_stated' ? 'Value' : 'Why it is missing'}">${detail}</td></tr>`;
  }).join('');
  return `<div class="cfg-factors-wrap"><table class="cfg-factors"><caption class="dim">Eleven factors. “Not established” means the source does not say; it is not a zero, a default or equal to anything.</caption><thead><tr><th scope="col">Factor</th><th scope="col">Basis</th><th scope="col">Value or why it is missing</th></tr></thead><tbody>${rows}</tbody></table></div>`;
}

function resultItem(r, vocab) {
  return `<li id="${esc(r.id)}"><b>${esc(r.metric)}: ${esc(fmtValue(r))}</b> <span class="dim">${esc(vocab.measure_kinds[r.measure_kind] ?? r.measure_kind)}${r.n_evals && !(r.measure_kind === 'full_success' && r.unit !== '%') ? `; n = ${esc(r.n_evals)}` : ''}; ${r.direction === 'lower' ? 'lower' : 'higher'} is better</span><br>
${esc(r.model)}${r.model_configuration ? ` · ${esc(r.model_configuration)}` : ''} · ${esc(r.task_scope ?? r.track)}<br>
<span class="dim">Comparability group <code>${esc(r.comparability_group)}</code>. ${esc(r.limitations ?? '')}</span><br>
<a href="${esc(r.source_url)}" rel="noopener">Source</a> <span class="dim">${esc(r.source_locator ?? '')}</span> · <a href="${esc(acceptanceLink(r.id))}">Plan an acceptance trial from this result</a> <span class="dim">(private, in Planner; it never accepts or validates your task)</span></li>`;
}

function configurationCard(cfg, snapshot) {
  const v = snapshot.vocabulary;
  const results = snapshot.results.filter((r) => r.configuration_id === cfg.id);
  const d = cfg.dates;
  return `<article class="cfg-card" id="${esc(cfg.id)}">
<h4>${esc(cfg.label)}</h4>
${factorsTable(cfg, v)}
<dl class="cfg-dates"><dt>Run date</dt><dd>${d.run_date ? `${esc(d.run_date)} <span class="dim">(${esc(d.run_date_precision)})</span>` : '<span class="dim">Not stated</span>'}${d.run_date_note ? ` <span class="dim">${esc(d.run_date_note)}</span>` : ''}</dd>
<dt>Source publication</dt><dd>${esc(d.source_publication_date ?? 'Not stated')}</dd>
<dt>Checked by Why Humanoid?</dt><dd>${esc(d.checked_at)}</dd>
<dt>First published here</dt><dd class="dim">${esc(d.product_publication)}</dd></dl>
<p class="dim">${esc(cfg.limitations ?? '')}${cfg.supersedes ? ` Supersedes <code>${esc(cfg.supersedes)}</code>: ${esc(cfg.correction_reason)}` : ''}</p>
<p><a href="${esc(cfg.source_url)}" rel="noopener">Source</a> <span class="dim">${esc(cfg.source_locator ?? '')}</span></p>
<h5>Results of this configuration</h5>
<ul class="cfg-results">${results.map((r) => resultItem(r, v)).join('')}</ul>
<details><summary>Technical identifiers</summary><p><code>${esc(cfg.id)}</code> · protocol <code>${esc(cfg.protocol_id)}</code> · benchmark <code>${esc(cfg.benchmark_id)}</code></p></details>
</article>`;
}

function comparisonBlock(cmp, snapshot) {
  const [a, b] = cmp.configuration_ids.map((id) => snapshot.results.find((r) => r.configuration_id === id && r.comparability_group === cmp.comparability_group));
  const out = a && b ? compareResults(snapshot, a.id, b.id) : null;
  const label = (k) => snapshot.vocabulary.factors.find((f) => f.key === k)?.label ?? k;
  return `<article class="cfg-cmp" id="${esc(cmp.id)}">
<h4>${esc(out?.status_label ?? 'Documented comparison')}</h4>
<p>${esc(cmp.summary)}</p>
${out ? `<p><b>Observed:</b> ${esc(out.observed_difference)}</p>` : ''}
<ul><li>Changed: ${esc(cmp.changed_factors.map(label).join(', ') || 'none stated')}</li><li>Not established for one or both: ${esc(cmp.unknown_factors.map(label).join(', ') || 'none')}</li><li>${esc(cmp.isolation_label)}</li></ul>
<p class="dim">${esc(out?.causal_attribution ?? out?.attribution_note ?? '')} ${esc(cmp.limitations ?? '')} ${esc(out?.transfer ?? '')} No ranking or winner.</p>
<p><a href="${esc(cmp.source_url)}" rel="noopener">Source</a> <span class="dim">${esc(cmp.source_locator)}</span></p>
</article>`;
}

// One pair that must not be compared: an adaptation's result against its original protocol's result.
function incompatibleBlock(snapshot) {
  const child = snapshot.protocols.find((p) => p.lineage.parent_id && snapshot.results.some((r) => r.protocol_id === p.id && r.configuration_id));
  if (!child) return '';
  const a = snapshot.results.find((r) => r.protocol_id === child.id && r.configuration_id);
  const b = snapshot.results.find((r) => r.protocol_id === child.lineage.parent_id);
  if (!a || !b) return '';
  const out = compareResults(snapshot, a.id, b.id);
  return `<article class="cfg-cmp cfg-not" id="not-comparable">
<h4>${esc(out.status_label)}: ${esc(out.a.protocol)} and ${esc(out.b.protocol)}</h4>
<p>${esc(out.a.model)}, ${esc(out.a.metric)} ${esc(out.a.reported)}; ${esc(out.b.model)}, ${esc(out.b.metric)} ${esc(out.b.reported)}.</p>
<ul>${out.reasons.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>
<p class="dim">${esc(out.transfer)}</p>
</article>`;
}

export function renderConfigurations(snapshot) {
  const v = snapshot.vocabulary;
  const byId = new Map(snapshot.protocols.map((p) => [p.id, p]));
  const withCfg = snapshot.protocols.filter((p) => snapshot.configurations.some((c) => c.protocol_id === p.id));
  const lineage = snapshot.protocols.map((p) => `<li><b>${esc(p.name)}</b> <span class="dim">(${esc(p.version)})</span>: ${esc(p.lineage.relation_label)}${p.lineage.parent_id ? ` of ${esc(byId.get(p.lineage.parent_id)?.name)}` : ''}. ${esc(p.lineage.note)}${p.saturation ? ` <span class="dim">${esc(p.saturation.attribution)} “${esc(p.saturation.statement)}” (<a href="${esc(p.saturation.source_url)}" rel="noopener">source</a>, ${esc(p.saturation.date)}).</span>` : ''}</li>`).join('');
  const sections = withCfg.map((p) => `<section class="cfg-protocol" id="${esc(p.id)}"><h3>${esc(p.name)}</h3>
<p class="dim">${esc(p.lineage.relation_label)}${p.lineage.parent_id ? ` of ${esc(byId.get(p.lineage.parent_id)?.name)}` : ''}. Factors that must match for a comparison: ${esc(p.comparison_factors.map((k) => v.factors.find((f) => f.key === k)?.label ?? k).join(', '))}.</p>
${snapshot.configurations.filter((c) => c.protocol_id === p.id).map((c) => configurationCard(c, snapshot)).join('\n')}
</section>`).join('\n');
  const n = snapshot.counts;
  return `<header class="cfg-head"><h1>Evaluated configurations</h1>
<p class="lede">What exactly was evaluated behind a benchmark result: robot, hands, sensors, model, reasoning, harness, tools, adaptation, budgets, task and objects, and what each result can and cannot be compared with.</p>
<p class="dim">${esc(snapshot.note)}</p>
<p class="dim">${n.protocols} protocols, ${n.configurations} configurations, ${n.comparisons} documented ${n.comparisons === 1 ? 'comparison' : 'comparisons'}; ${n.results_with_configuration} of ${n.results} results in these protocols have a documented configuration. Snapshot exported ${esc(snapshot.snapshot.exported_at.slice(0, 10))}. Also as <a href="/data/benchmarks/configurations.json">JSON</a>, over HTTP (<code>/v1/atlases/evaluated-configurations</code>, <code>/v1/evaluations/compare</code>) and in MCP (<code>get_evaluated_configurations</code>, <code>compare_evaluated_results</code>); see <a href="/agents/">For agents</a>.</p></header>
<section id="lineage"><h2>Protocols and lineage</h2><ul>${lineage}</ul></section>
<section id="configurations"><h2>Configurations</h2>${sections}</section>
<section id="comparisons"><h2>What can and cannot be compared</h2>
<p>Results are compared only inside one protocol, one comparability group and one measure kind. A progress score is not a completion rate, and a preference rating is not a success.</p>
${snapshot.comparisons.map((c) => comparisonBlock(c, snapshot)).join('\n')}
${incompatibleBlock(snapshot)}
</section>
<section id="acceptance"><h2>From a result to your own acceptance trial</h2><p>Each result links to a private acceptance-trial draft in your <a href="/deployment-planner/">Deployment Planner</a>. The draft keeps a frozen reference to the published result and tells you when it changes or is withdrawn; your threshold, conditions and notes are yours and never leave your workspace. A draft never accepts or validates a task, and a benchmark result does not transfer to your robot or site. Drafts open with an active Planner.</p></section>`;
}
