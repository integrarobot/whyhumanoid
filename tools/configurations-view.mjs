// Evaluated configurations (WH-EVAL3, 7 Dec 2026): the static page /benchmarks/configurations/, readable without
// JavaScript, built only from the public snapshot data/benchmarks/configurations.json. Protocol lineage, each evaluated
// configuration with its eleven factors (stated, not established or not applicable), its dates kept apart, its results
// on the source's scale, the comparisons the source documents and one pair that cannot be compared, with the reasons
// from the same function the API and MCP use (compareResults). No ranking, no score, no causal attribution unless the
// source isolates one factor. Each result links to a private Planner acceptance-trial draft with only its public id.
import { compareResults, fmtValue } from '../server/src/benchmarks/configurations.js';
import { methodForResult } from '../server/src/benchmarks/operations.js';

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

// WH-AGENTIC3: one stated-or-missing cell, as text.
const cellText = (f, bases) => (f.basis === 'source_stated' ? `${esc(f.value)}${f.locator ? ` <span class="dim">(${esc(f.locator)})</span>` : ''}` : `<span class="cfg-basis cfg-${esc(f.basis)}">${esc(bases[f.basis])}</span> <span class="dim">${esc(f.missing_reason ?? '')}</span>`);

// Roles in development and at runtime, and the eight operating dependencies, as the source states them. Unknown stays
// unknown: nothing is inferred from one role or dependency to another.
function operationsBlock(cfg, vocab) {
  const o = cfg.operations;
  if (!o) return '';
  const ov = vocab.operations;
  const role = (f) => (f.basis === 'source_stated' ? `<b>${f.performs ? 'Yes' : 'No'}</b>: ${cellText(f, ov.bases)}` : cellText(f, ov.bases));
  const roles = ov.roles.map(({ key, label }) => `<tr><th scope="row">${esc(label)}</th><td data-label="Development">${role(o.roles[key].development)}</td><td data-label="Runtime">${role(o.roles[key].runtime)}</td></tr>`).join('');
  const deps = ov.dependencies.map(({ key, label }) => `<tr><th scope="row">${esc(label)}</th><td data-label="As the source states it">${cellText(o.dependencies[key], ov.bases)}</td></tr>`).join('');
  return `<h5>What the agent does, and what the run depends on</h5>
<div class="cfg-factors-wrap"><table class="cfg-factors"><caption class="dim">Roles are recorded separately before the evaluated runs (development) and during them (runtime). A role in development does not establish one at runtime.</caption><thead><tr><th scope="col">Role</th><th scope="col">Development</th><th scope="col">Runtime</th></tr></thead><tbody>${roles}</tbody></table></div>
<div class="cfg-factors-wrap"><table class="cfg-factors"><caption class="dim">Operating dependencies. “Not established” is not “none”: no frontier model at runtime does not mean no neural model, and generated code does not make a run offline.</caption><thead><tr><th scope="col">Dependency</th><th scope="col">As the source states it</th></tr></thead><tbody>${deps}</tbody></table></div>
<p class="dim">${esc(o.limitations)} <a href="${esc(o.source_url)}" rel="noopener">Source</a> ${esc(o.source_locator)}; checked ${esc(o.checked_at)}.</p>`;
}

// How the source decided the outcome of a result: assessor, criterion, denominator, attempt policy and retries.
function verificationBlock(m, vocab) {
  if (!m) return '<span class="dim">How the outcome was verified is not documented here, so it is not known to match any other result.</span>';
  const ov = vocab.operations;
  const items = ov.verification_fields.map(({ key, label }) => { const f = m.fields[key]; const kind = f.kind ? `${esc(key === 'assessor' ? ov.assessor_kinds[f.kind] : ov.attempt_policies[f.kind])}: ` : ''; return `<dt>${esc(label)}</dt><dd>${f.basis === 'source_stated' ? kind : ''}${cellText(f, ov.bases)}</dd>`; }).join('');
  return `<details><summary>How the outcome was verified</summary><dl class="cfg-dates">${items}</dl><p class="dim">${esc(m.scope)}. ${esc(m.limitations)} <a href="${esc(m.source_url)}" rel="noopener">Source</a> ${esc(m.source_locator)}.</p></details>`;
}

// The verification method named by the derived metric: who decided each outcome, over which population, with which
// attempt policy, shown next to the ratio (a short visible line, then every field).
function derivedVerification(d, snapshot) {
  const ov = snapshot.vocabulary.operations;
  const m = (snapshot.verification_methods ?? []).find((x) => x.id === d.verification_id) ?? null;
  if (!m) return '<p class="dim">How the outcomes behind these counts were verified is not documented here.</p>';
  const f = m.fields;
  const said = (key, vocab) => (f[key].basis === 'source_stated' ? `${vocab && f[key].kind ? `${esc(vocab[f[key].kind])}: ` : ''}${esc(f[key].value)}` : `not established${f[key].missing_reason ? ` (${esc(f[key].missing_reason)})` : ''}`);
  return `<p><b>Outcome verification</b> <code>${esc(m.id)}</code>: ${esc(m.scope)}.</p>
<ul><li>Who decided each outcome: ${said('assessor', ov.assessor_kinds)}</li><li>Counted over: ${said('metric_denominator')}</li><li>First attempt or retries: ${said('attempt_policy', ov.attempt_policies)}</li></ul>
${verificationBlock(m, snapshot.vocabulary)}`;
}

function derivedBlock(d, snapshot) {
  const cell = (id) => snapshot.results.find((r) => r.id === id);
  const sum = (ids) => ids.map((id) => `${esc(cell(id)?.metric ?? id)} (${esc(cell(id) ? fmtValue(cell(id)) : 'not published')})`).join(' + ');
  return `<article class="cfg-cmp" id="${esc(d.id)}">
<h4>${esc(d.label)}: ${d.status === 'computed' ? `${esc(d.value)} %` : 'not computable'}</h4>
<p>${d.status === 'computed' ? `${esc(d.numerator)} of ${esc(d.denominator)}.` : esc(d.reason)} ${esc(d.formula_label)}.</p>
<ul><li>Numerator: ${sum(d.numerator_result_ids)}</li><li>Denominator: ${sum(d.denominator_result_ids)}</li><li>Population, N = ${esc(d.population_size)}: ${esc(d.population)}. ${esc(d.partition_basis_label)} <span class="dim">(${esc(d.partition_locator)})</span></li></ul>
${derivedVerification(d, snapshot)}
<details><summary>All ${d.partition_result_ids.length} cells of the population</summary><ul class="cfg-results">${d.partition_result_ids.map((id) => { const r = cell(id); return r ? `<li id="${esc(r.id)}"><b>${esc(r.metric)}: ${esc(fmtValue(r))}</b> <span class="dim">${esc(r.model)}; ${r.configuration_id ? `configuration <code>${esc(r.configuration_id)}</code>` : 'not attributed to any configuration'}. ${esc(r.limitations ?? '')}</span></li>` : `<li>${esc(id)}: not published</li>`; }).join('')}</ul></details>
<p class="dim">${esc(d.limitations)} Computed by Why Humanoid? from the source counts; the counts are the source's. <a href="${esc(d.source_url)}" rel="noopener">Source</a> ${esc(d.source_locator)}; checked ${esc(d.checked_at)}.</p>
</article>`;
}

function resultItem(r, vocab, snapshot) {
  return `<li id="${esc(r.id)}"><b>${esc(r.metric)}: ${esc(fmtValue(r))}</b> <span class="dim">${esc(vocab.measure_kinds[r.measure_kind] ?? r.measure_kind)}${r.n_evals && !(r.measure_kind === 'full_success' && r.unit !== '%') ? `; n = ${esc(r.n_evals)}` : ''}; ${r.direction === 'lower' ? 'lower' : 'higher'} is better</span><br>
${esc(r.model)}${r.model_configuration ? ` · ${esc(r.model_configuration)}` : ''} · ${esc(r.task_scope ?? r.track)}<br>
<span class="dim">Comparability group <code>${esc(r.comparability_group)}</code>. ${esc(r.limitations ?? '')}</span><br>
<a href="${esc(r.source_url)}" rel="noopener">Source</a> <span class="dim">${esc(r.source_locator ?? '')}</span> · <a href="${esc(acceptanceLink(r.id))}">Plan an acceptance trial from this result</a> <span class="dim">(private, in Planner; it never accepts or validates your task)</span>${snapshot?.verification_methods ? `<br>${verificationBlock(methodForResult(snapshot, r.id), vocab)}` : ''}</li>`;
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
${operationsBlock(cfg, v)}
<h5>Results of this configuration</h5>
<ul class="cfg-results">${results.map((r) => resultItem(r, v, snapshot)).join('')}</ul>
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
<p class="dim">${n.protocols} protocols, ${n.configurations} configurations, ${n.comparisons} documented ${n.comparisons === 1 ? 'comparison' : 'comparisons'}; ${n.results_with_configuration} of ${n.results} results in these protocols have a documented configuration.${n.verification_methods ? ` ${n.configurations_with_operations} ${n.configurations_with_operations === 1 ? 'configuration has' : 'configurations have'} documented roles and dependencies; ${n.verification_methods} verification ${n.verification_methods === 1 ? 'method' : 'methods'}; ${n.derived_metrics} computed ${n.derived_metrics === 1 ? 'metric' : 'metrics'}.` : ''} Snapshot exported ${esc(snapshot.snapshot.exported_at.slice(0, 10))}. Also as <a href="/data/benchmarks/configurations.json">JSON</a>, over HTTP (<code>/v1/atlases/evaluated-configurations</code>, <code>/v1/evaluations/compare</code>) and in MCP (<code>get_evaluated_configurations</code>, <code>compare_evaluated_results</code>); see <a href="/agents/">For agents</a>.</p></header>
<section id="lineage"><h2>Protocols and lineage</h2><ul>${lineage}</ul></section>
<section id="configurations"><h2>Configurations</h2>${sections}</section>
<section id="comparisons"><h2>What can and cannot be compared</h2>
<p>Results are compared only inside one protocol, one comparability group and one measure kind. A progress score is not a completion rate, and a preference rating is not a success.</p>
${snapshot.comparisons.map((c) => comparisonBlock(c, snapshot)).join('\n')}
${incompatibleBlock(snapshot)}
</section>
${(snapshot.derived_metrics ?? []).length ? `<section id="derived"><h2>Metrics computed from source counts</h2>
<p>A share computed by Why Humanoid? from counts the source reports as mutually exclusive categories of one population. The formula, numerator, denominator and population are shown with it. A pooled count is never attributed to one agent or configuration, and an input that is missing or withdrawn makes the metric not computable, never zero.</p>
${snapshot.derived_metrics.map((d) => derivedBlock(d, snapshot)).join('\n')}
</section>` : ''}
<section id="acceptance"><h2>From a result to your own acceptance trial</h2><p>Each result links to a private acceptance-trial draft in your <a href="/deployment-planner/">Deployment Planner</a>. The draft keeps a frozen reference to the published result and tells you when it changes or is withdrawn; your threshold, conditions and notes are yours and never leave your workspace. A draft never accepts or validates a task, and a benchmark result does not transfer to your robot or site. Drafts open with an active Planner.</p></section>`;
}
