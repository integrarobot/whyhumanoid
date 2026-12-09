// Benchmark profiles (Javier, 30 Nov 2026): one reusable page per benchmark at /benchmarks/<slug>/, built only from the
// public Robotics Evaluation Atlas (data/benchmarks/atlas.json) and a reviewed selection (tools/benchmark-profiles.json).
//
// Contract:
// - the profile spec holds no result values; every number is read from the Atlas observation it cites (result id);
// - a configuration is identified by model AND model_configuration (two settings of one model are two columns);
// - a section is shown only if the spec asks for it; a selected comparability group that is absent is reported as a
//   coverage gap, and an absent observation is shown as "Not reported", never as zero;
// - values stay on the source's scale; nothing is ranked across comparability groups or benchmarks.
// The pilot is AA-Robotics-Sim; tools/test-benchmark-profile.mjs proves a second, synthetic benchmark renders too.

import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

// The static results page of each Atlas observation (assets/atlas-core.js): every cited value links there, readable
// without JavaScript, instead of to a view of /benchmarks/ that loads the whole snapshot.
const atlasCore = createRequire(import.meta.url)('../assets/atlas-core.js');
let located = {};
const resultsOf = (bm) => atlasCore.pagePath(atlasCore.slugOf(bm.id), 1);

const root = new URL('../', import.meta.url);
export const PROFILE_SPECS = 'tools/benchmark-profiles.json';
export const readProfileSpecs = () => JSON.parse(readFileSync(new URL(PROFILE_SPECS, root), 'utf8')).profiles;
export const benchmarkProfilePath = (slug) => `/benchmarks/${slug}/`;

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const longDate = (d) => { const [y, m, day] = String(d).split('-').map(Number); return `${day} ${MONTHS[m - 1]} ${y}`; };
const host = (u) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return u; } };

// Identity of a model configuration inside one benchmark.
export const configKey = (r) => `${r.model}\u0001${r.model_configuration ?? ''}`;
const configLabel = (r) => {
  const [setting, provider] = String(r.model_configuration ?? '').split(/;\s*/);
  return { model: r.model, setting: setting || 'Configuration not recorded', provider: provider ?? null };
};

// Everything a profile page needs, resolved from the Atlas; `problems` lists anything a reader could not follow.
export function profileModel(atlas, spec) {
  const problems = [];
  const p = (m) => problems.push(m);
  if (!spec || !SLUG.test(spec.slug ?? '')) p(`profile ${spec?.benchmark_id}: invalid slug`);
  const bm = atlas.benchmarks.find((b) => b.id === spec.benchmark_id || b.benchmark_id === spec.benchmark_id);
  if (!bm) { p(`profile ${spec.slug}: benchmark ${spec.benchmark_id} is not in the Atlas`); return { problems }; }
  const results = atlas.results.filter((r) => r.benchmark_id === spec.benchmark_id);
  const byGroup = new Map();
  for (const r of results) (byGroup.get(r.comparability_group) ?? byGroup.set(r.comparability_group, []).get(r.comparability_group)).push(r);
  const gaps = [];
  // A selected group: its observations keyed by configuration. A group the Atlas does not hold is a gap, not an error,
  // unless it belongs to another benchmark (then the selection is wrong).
  const group = (g, label) => {
    if (!g) return null;
    const rows = byGroup.get(g);
    if (!rows) {
      if (atlas.results.some((r) => r.comparability_group === g)) p(`profile ${spec.slug}: ${label} ${g} belongs to another benchmark`);
      else gaps.push({ group: g, label });
      return null;
    }
    const map = new Map();
    for (const r of rows) {
      if (map.has(configKey(r))) p(`profile ${spec.slug}: ${g} has two observations for ${r.model} (${r.model_configuration})`);
      map.set(configKey(r), r);
    }
    const units = new Set(rows.map((r) => r.unit));
    if (units.size > 1) p(`profile ${spec.slug}: ${g} mixes units ${[...units].join(', ')}`);
    return { group: g, rows, map, first: rows[0] };
  };

  const headline = spec.protocol?.headline ? { score: group(spec.protocol.headline.score_group, 'headline score'), success: group(spec.protocol.headline.success_group, 'headline successes') } : null;
  const tasks = (spec.matrix?.tasks ?? []).map((t, i) => {
    const score = group(t.score_group, `task ${i + 1} score`);
    const success = group(t.success_group, `task ${i + 1} successes`);
    const label = (score ?? success)?.first.track ?? t.label ?? null;
    if (!label) p(`profile ${spec.slug}: task ${i + 1} has no observations and no label`);
    if (score && success && score.first.track !== success.first.track) p(`profile ${spec.slug}: task ${i + 1} pairs ${score.first.track} with ${success.first.track}`);
    return { label, score, success };
  });
  // Capability groups name their tasks in task_scope ("Toy piano, Chess, Abacus"); a task outside every group is listed
  // under "Other tasks".
  const capabilities = (spec.matrix?.capability_groups ?? []).map((g) => group(g, 'capability group')).filter(Boolean).map((c) => ({ label: c.first.track, members: c.first.task_scope.split(/,\s*/) }));
  const sections = [];
  for (const c of capabilities) {
    const rows = tasks.filter((t) => c.members.includes(t.label));
    if (rows.length) sections.push({ label: c.label, rows });
  }
  const placed = new Set(sections.flatMap((s) => s.rows));
  const rest = tasks.filter((t) => !placed.has(t));
  if (rest.length) sections.push({ label: capabilities.length ? 'Other tasks' : null, rows: rest });

  const outcomes = spec.outcomes ? { success: group(spec.outcomes.success_group, 'outcome successes'), incident: group(spec.outcomes.incident_group, 'outcome incidents') } : null;
  const featured = spec.featured ? {
    ...spec.featured,
    success: results.find((r) => r.id === spec.featured.success_id),
    progress: results.find((r) => r.id === spec.featured.progress_id),
  } : null;
  if (featured) {
    const { success, progress } = featured;
    const key = success && configKey(success);
    if (success?.unit !== 'episodes' || success.value == null || !success.n_evals || progress?.value == null
      || !tasks.some((t) => t.success?.map.get(key) === success && t.score?.map.get(key) === progress)) {
      p(`profile ${spec.slug}: featured success and progress must select the same task and configuration in the matrix`);
    }
  }

  // Columns: every configuration with an observation in the selected groups, ordered by the headline score (one
  // comparability group, higher first by the source's direction); configurations without a headline value go last.
  const selected = [headline?.score, headline?.success, ...tasks.flatMap((t) => [t.score, t.success]), outcomes?.success, outcomes?.incident].filter(Boolean);
  const configs = new Map();
  for (const s of selected) for (const r of s.rows) if (!configs.has(configKey(r))) configs.set(configKey(r), { key: configKey(r), ...configLabel(r) });
  const hs = headline?.score;
  const order = (c) => { const r = hs?.map.get(c.key); return r?.value == null ? -Infinity : hs.first.direction === 'lower' ? -r.value : r.value; };
  const columns = [...configs.values()].sort((a, z) => order(z) - order(a));
  const used = new Set(selected.flatMap((s) => s.rows.map((r) => r.id)));
  // Stage observations stay separate: the profile does not turn a changed simulator, cohort or redesign budget into
  // a model leaderboard. Numeric values and denominators are resolved only from the public atlas.
  const stages = (spec.evidence_stages ?? []).map((s) => {
    const observation = results.find((r) => r.id === s.result_ref);
    if (!observation) p(`profile ${spec.slug}: missing stage observation ${s.result_ref}`);
    else used.add(observation.id);
    return { ...s, observation };
  });
  const data = spec.data_evidence ? JSON.parse(readFileSync(new URL('data/datasets/atlas.json', root), 'utf8')) : null;
  const quantities = (spec.data_evidence?.metrics ?? []).map((q) => {
    const observation = data.quantities.find((r) => r.id === q.metric_ref && r.dataset_id === spec.data_evidence.dataset_id);
    if (!observation || !bm.related_datasets.some((d) => d.id === observation.dataset_id)) p(`profile ${spec.slug}: missing or unrelated data observation ${q.metric_ref}`);
    return { ...q, observation };
  });
  return { problems, bm, spec, results, headline, tasks, sections, outcomes, columns, gaps, used, featured, stages, quantities };
}

// ---------- rendering ----------
const fmtNumber = (v, decimals) => (decimals == null ? String(v) : Number(v).toFixed(decimals));
const isCount = (r) => r.unit === 'episodes';
const resHref = (r) => (located[r.id] ? `${located[r.id]}#${r.id}` : `/benchmarks/?res=${r.id}#results`);
const resLink = (r, inner) => `<a href="${esc(resHref(r))}" data-res="${esc(r.id)}" title="${esc(`${r.metric}. Source: ${r.source_locator ?? host(r.source_url)}. Result ${r.id}`)}">${inner}</a>`;
const notReported = '<span class="bp-na">Not reported</span>';
const measureLabel = (r) => r ? `${r.metric} (${r.unit})` : 'Not reported';
const scoreValue = (r, decimals) => `${resLink(r, esc(fmtNumber(r.value, decimals)))}<span class="bp-of"> ${esc(r.unit)}</span>`;

// One cell: a score with its episode count, or a count over its denominator; absent stays "Not reported".
function cell(r, decimals) {
  if (!r) return notReported;
  if (r.value === null) return notReported;
  if (isCount(r)) return `${resLink(r, `${esc(r.value)}<span class="bp-of">/${esc(r.n_evals ?? '?')}</span>`)}`;
  return `${resLink(r, esc(fmtNumber(r.value, decimals)))}<small>n=${esc(r.n_evals ?? 'not reported')}</small>`;
}
const colHead = (c) => `<th scope="col"><span class="bp-m">${esc(c.model)}</span><small>${esc(c.setting)}</small></th>`;
// The sources of a set of observations, once each (address and locator).
const sourcesOf = (rows) => {
  const seen = new Map();
  for (const r of rows.filter(Boolean)) { const k = `${r.source_url}\u0001${r.source_locator}`; if (!seen.has(k)) seen.set(k, r); }
  return [...seen.values()].map((r) => `<span class="bp-s"><a href="${esc(r.source_url)}" rel="noopener noreferrer">${esc(host(r.source_url))}</a>${r.source_locator ? `<small>${esc(r.source_locator)}</small>` : ''}</span>`).join('');
};

function protocolSection(m) {
  const { bm, spec, headline } = m;
  const points = (spec.protocol?.points ?? []).map((x) => {
    const source = x.source_url ?? bm.source_url ?? bm.url;
    return `<div><dt>${esc(x.label)}</dt><dd>${esc(x.text)} <span class="bp-cite">Source: <a href="${esc(source)}" rel="noopener noreferrer">${esc(host(source))}</a>, ${esc(x.source_locator)}</span></dd></div>`;
  }).join('');
  const dated = m.results.filter((r) => r.result_date);
  const runDates = spec.protocol?.run_dates ?? (dated.length ? `${dated.length} of ${m.results.length} observations carry a result date from their source.` : `Not disclosed: none of the ${m.results.length} observations carries a run date from the source.${bm.public_date ? ` ${longDate(bm.public_date)} is when the results were announced, not when the episodes were run.` : ''}`);
  const top = headline?.score && m.columns[0] ? m.columns[0] : null;
  const topScore = top ? headline.score.map.get(top.key) : null;
  const topSuccess = top && headline.success ? headline.success.map.get(top.key) : null;
  const decimals = spec.score_decimals ?? null;
  const cards = topScore ? `<div class="bp-cards" role="group" aria-label="${topScore.direction === 'lower' ? 'Lowest' : 'Highest'} ${esc(topScore.metric)}: ${esc(top.model)}, ${esc(top.setting)}">
<div class="bp-card"><p class="bp-k">${esc(topScore.metric)}</p><p class="bp-v">${scoreValue(topScore, decimals)}</p><p class="bp-d">${esc(topScore.metric)}, n=${esc(topScore.n_evals ?? 'not reported')}. ${esc(topScore.uncertainty ?? '')}</p></div>
<div class="bp-card"><p class="bp-k">${esc(topSuccess?.metric ?? 'Full successes')}</p><p class="bp-v">${cell(topSuccess)}</p><p class="bp-d">Full successes under the source’s success criterion, counted separately from the score.</p></div>
<p class="bp-cards-cap">${esc(top.model)} (${esc(top.setting)}), ${topScore.direction === 'lower' ? 'the lowest' : 'the highest'} ${esc(topScore.metric)} among the ${headline.score.rows.length} configurations with a reported score. Sample sizes are shown for each measure; see the linked conditions.</p>
</div>` : '';
  const headRows = headline?.score ? m.columns.map((c) => {
    const s = headline.score.map.get(c.key); const f = headline.success?.map.get(c.key);
    return `<tr><th scope="row"><span class="bp-m">${esc(c.model)}</span><small>${esc(c.setting)}${c.provider ? ` · ${esc(c.provider)}` : ''}</small></th><td class="num">${cell(s, decimals)}</td><td class="num">${cell(f, decimals)}</td><td>${s?.uncertainty ? esc(s.uncertainty) : '<span class="bp-na">Not reported</span>'}</td></tr>`;
  }).join('') : '';
  return `<section class="bp-sec" id="protocol" aria-labelledby="h-protocol">
<h2 id="h-protocol">Protocol</h2>
<p class="bp-sim"><b>Environment.</b> ${esc(bm.environment ?? 'Environment not recorded')} · ${esc(spec.protocol?.embodiment ?? bm.embodiment ?? 'Embodiment not recorded')}.${bm.setting === 'sim' ? ' Results describe this simulated stack; they are not measurements of a physical robot.' : ''}</p>
<dl class="bp-points">${points}</dl>
<dl class="kv bp-dates">
<dt>Announced</dt><dd>${bm.public_date ? `${esc(longDate(bm.public_date))} (${esc(String(bm.public_date_meaning ?? '').replace(/_/g, ' '))}), <a href="${esc(bm.public_date_source_url)}" rel="noopener noreferrer">${esc(host(bm.public_date_source_url))}</a>` : 'Not recorded'}</dd>
<dt>Evaluation run dates</dt><dd>${esc(runDates)}</dd>
<dt>Methodology</dt><dd><a href="${esc(bm.source_url ?? bm.url)}" rel="noopener noreferrer">${esc(spec.version ?? bm.name)}, ${esc(host(bm.source_url ?? bm.url))}</a>${bm.source_locator ? `<small>${esc(bm.source_locator)}</small>` : ''}</dd>
<dt>Review</dt><dd>${esc(bm.review_status ?? 'Not recorded')}</dd>
<dt>Limitations</dt><dd>${esc(bm.limitations ?? 'Not recorded')}</dd>
</dl>
${cards}
${headRows ? `<div class="scroll bp-wrap" tabindex="0" role="region" aria-labelledby="cap-index"><table class="bp-table bp-index"><caption id="cap-index">${esc(headline.score.first.metric)} and full successes, by model configuration (${esc(headline.score.first.task_scope)})</caption>
<thead><tr><th scope="col">Model and configuration</th><th scope="col">${esc(measureLabel(headline.score.first))}</th><th scope="col">Full successes</th><th scope="col">Uncertainty as published</th></tr></thead><tbody>${headRows}</tbody></table></div>
<p class="key">Source: ${sourcesOf([headline.score.first, headline.success?.first])}. Order: ${headline.score.first.direction === 'lower' ? 'lower' : 'higher'} score first, inside this one comparability group.</p>` : ''}
</section>`;
}

function matrixTable(m, view) {
  const decimals = m.spec.score_decimals ?? null;
  const field = view === 'score' ? 'score' : 'success';
  const measures = [...new Set(m.tasks.flatMap((t) => t[field] ? [measureLabel(t[field].first)] : []))];
  const caption = `${view === 'score' ? 'Task scores' : 'Full successes'}, by task and model configuration. ${measures.length ? measures.join('; ') : 'Not reported'}.`;
  const body = m.sections.map((s, i) => `<tbody>${s.label ? `<tr class="bp-group"><th scope="rowgroup" colspan="${m.columns.length + 2}">${esc(s.label)}</th></tr>` : ''}${s.rows.map((t) => {
    const g = t[field];
    return `<tr><th scope="row">${esc(t.label)}</th>${m.columns.map((c) => `<td class="num">${cell(g?.map.get(c.key) ?? null, decimals)}</td>`).join('')}<td class="bp-src">${g ? sourcesOf([g.first]) : notReported}</td></tr>`;
  }).join('')}</tbody>`).join('');
  return `<div class="bp-view" data-bp-view="${view}" id="matrix-${view}">
<h3>${view === 'score' ? 'Mean task score' : 'Full successes'}</h3>
<div class="scroll bp-wrap" tabindex="0" role="region" aria-labelledby="cap-${view}"><table class="bp-table bp-matrix"><caption id="cap-${view}">${esc(caption)}</caption>
<thead><tr><th scope="col">Task</th>${m.columns.map(colHead).join('')}<th scope="col">Source</th></tr></thead>${body}</table></div></div>`;
}

function matrixSection(m) {
  if (!m.tasks.length) return '';
  return `<section class="bp-sec" id="matrix" aria-labelledby="h-matrix">
<h2 id="h-matrix">Task by model configuration</h2>
<p>${m.tasks.length} tasks × ${m.columns.length} model configurations. Each cell shows a source-reported observation and its own sample size. Select a value to open it, with its conditions and citation, on the Atlas <a href="${esc(resultsOf(m.bm))}">results pages</a>. Two settings of one model are separate columns. A missing observation reads “Not reported”; 0 is an observed result.</p>
<div class="bp-switch" role="group" aria-label="Matrix view" hidden><button type="button" data-bp-show="score" aria-pressed="true">Mean score</button><button type="button" data-bp-show="success" aria-pressed="false">Full successes</button></div>
${matrixTable(m, 'score')}
${matrixTable(m, 'success')}
</section>`;
}

function outcomesSection(m) {
  const o = m.outcomes;
  if (!o) return '';
  const spec = m.spec.outcomes;
  const first = (o.success ?? o.incident)?.first;
  const label = first?.track ?? 'Outcomes';
  if (!first) return `<section class="bp-sec" id="outcomes" aria-labelledby="h-outcomes"><h2 id="h-outcomes">Outcomes and failures</h2><p>${notReported}. The selected outcome groups have no observations in the Atlas. Missing evidence is not zero.</p></section>`;
  const rows = m.columns.map((c) => {
    const s = o.success?.map.get(c.key) ?? null;
    const x = o.incident?.map.get(c.key) ?? null;
    const notDone = s && isCount(s) && Number.isFinite(s.value) && Number.isFinite(s.n_evals) && s.value >= 0 && s.value <= s.n_evals ? `<span title="Derived: episodes minus full successes">${esc(s.n_evals - s.value)}<span class="bp-of">/${esc(s.n_evals)}</span></span>` : notReported;
    return `<tr><th scope="row"><span class="bp-m">${esc(c.model)}</span><small>${esc(c.setting)}</small></th><td class="num">${cell(s)}</td><td class="num">${notDone}</td><td class="num">${cell(x)}</td><td class="bp-src">${[...new Map([s, x].filter(Boolean).map((r) => [r.source_url, r])).values()].map((r) => `<a href="${esc(r.source_url)}" rel="noopener noreferrer">${esc(host(r.source_url))}</a>`).join(' ') || notReported}</td></tr>`;
  }).join('');
  return `<section class="bp-sec" id="outcomes" aria-labelledby="h-outcomes">
<h2 id="h-outcomes">Outcomes and failures: ${esc(label)}</h2>
<p>${esc(spec.explanation)} <span class="bp-cite">Source: <a href="${esc(first.source_url)}" rel="noopener noreferrer">${esc(host(first.source_url))}</a>, ${esc(spec.source_locator)}</span></p>
<ul class="bp-legend">
<li><b>Completed</b>: episodes the source counts as full successes.</li>
<li><b>Not completed</b>: the other episodes of the same denominator (derived: episodes minus full successes). This is a derived complement, not a separate incident category.</li>
<li><b>${esc(spec.incident_label)}</b>: episodes with the incident the source reports. ${esc(spec.incident_relationship ?? 'No overlap between incidents and completions is inferred. Do not add these columns.')}</li>
<li><b>Not reported</b>: no observation in the Atlas. Missing evidence, never zero.</li>
</ul>
<div class="scroll bp-wrap" tabindex="0" role="region" aria-labelledby="cap-outcomes"><table class="bp-table bp-outcomes"><caption id="cap-outcomes">${esc(label)}: completed, not completed and ${esc(spec.incident_label.toLowerCase())} episodes by model configuration (${esc(first.task_scope)})</caption>
<thead><tr><th scope="col">Model and configuration</th><th scope="col">Completed</th><th scope="col">Not completed (derived)</th><th scope="col">${esc(spec.incident_label)}</th><th scope="col">Source</th></tr></thead><tbody>${rows}</tbody></table></div>
<p class="key">Completed: ${sourcesOf([o.success?.first])}. ${esc(spec.incident_label)}: ${sourcesOf([o.incident?.first])}. Reported values link to their Atlas observations. Not completed is derived from the linked full-success count and its denominator.</p>
</section>`;
}

function coverageSection(m) {
  const other = m.results.filter((r) => !m.used.has(r.id));
  const groups = [...new Set(other.map((r) => r.track ?? r.metric))];
  return `<section class="bp-sec" id="coverage" aria-labelledby="h-coverage">
<h2 id="h-coverage">Coverage of this profile</h2>
<p>This page shows ${m.used.size} of the ${m.results.length} ${esc(m.bm.name)} observations in the Atlas.${other.length ? ` The other ${other.length} (${esc(groups.join(', '))}) are on the Atlas <a href="${esc(resultsOf(m.bm))}">results pages</a>.` : ''}${m.gaps.length ? ` Selected but not in the Atlas: ${esc(m.gaps.map((g) => g.group).join(', '))}; shown as “Not reported”.` : ''} ${m.featured ? 'Each result links to its original source. Why Humanoid? did not rerun these trials.' : `Reported values are as published by ${esc(host(m.bm.source_url ?? m.bm.url))}, not replicated by Why Humanoid?.`}</p>
</section>`;
}

function featuredSection(m) {
  const { featured, spec } = m;
  if (!featured) return '';
  const { success, progress } = featured;
  return `<section class="bp-sec" id="featured-result" aria-labelledby="h-featured-result">
<h2 id="h-featured-result">${esc(featured.title)}</h2>
<p>${esc(success.model)} · ${esc(success.embodiment)} · ${esc(success.model_configuration)}</p>
<div class="bp-cards">
<div class="bp-card"><p class="bp-k">${esc(success.metric)}</p><p class="bp-v">${cell(success)}</p><p class="bp-d">${esc(success.uncertainty ?? '')}</p>
<nav class="bp-toc" aria-label="Featured result evidence"><a href="#protocol">Read the protocol</a><a href="${esc(success.source_url)}" rel="noopener noreferrer">Open official result source</a></nav></div>
<div class="bp-card"><p class="bp-k">${esc(progress.metric)}</p><p class="bp-v">${scoreValue(progress, spec.score_decimals)}</p><p class="bp-d">Average share of scored steps completed across the ${esc(progress.n_evals)} trials.</p></div>
</div>
<p>${esc(success.n_evals - success.value)} of ${esc(success.n_evals)} trials did not complete the task (total trials minus full successes).</p>
<p>${esc(featured.evidence)}</p>
<p><a href="${esc(featured.trials_url)}" rel="noopener noreferrer">Open official trial records</a> · <a href="${esc(featured.video_url)}" rel="noopener noreferrer">Watch the organizer’s example</a></p>
</section>`;
}

function pairedExample(m) {
  const e = m.spec.paired_example;
  if (!e) return '';
  return `<section class="bp-sec" id="paired-example" aria-labelledby="h-paired-example">
<h2 id="h-paired-example">${esc(e.title)}</h2>
<p>${esc(e.context)}</p>
<div class="bp-evidence-grid">${e.views.map((v) => `<article class="bp-card"><h3>${esc(v.label)}</h3><p>${esc(v.text)}</p>${v.url ? `<p><a href="${esc(v.url)}" rel="noopener noreferrer">${esc(v.link_label ?? 'Open official example')}</a></p>` : ''}</article>`).join('')}</div>
<p><a href="${esc(e.example_url)}" rel="noopener noreferrer">${esc(e.example_label ?? 'Watch the official paired example')}</a> · <a href="${esc(e.source_url)}" rel="noopener noreferrer">Read ${esc(e.source_locator)}</a></p>
<p class="note">${esc(e.redesign)}</p></section>`;
}

function evidenceStages(m) {
  if (!m.stages.length) return '';
  return `<section class="bp-sec" id="evidence-stages" aria-labelledby="h-evidence-stages"><h2 id="h-evidence-stages">Physical results under separate conditions</h2>
<p>${esc(m.spec.stages_note)}</p>
<div class="bp-evidence-grid">${m.stages.map(({ title, explanation, observation: r }) => `<article class="bp-card"><h3>${esc(title)}</h3><p class="bp-v">${r.value === null ? notReported : resLink(r, esc(r.value))}<span class="bp-of"> / ${esc(r.n_evals ?? 'not reported')} ${esc(r.unit)}</span></p><p><b>${esc(r.metric)}</b></p><p>${esc(explanation)}</p><p>${esc(r.conditions)}</p><p class="note">${esc(r.limitations)}</p><p class="key">${sourcesOf([r])}</p></article>`).join('')}</div></section>`;
}

function dataEvidence(m) {
  if (!m.quantities.length) return '';
  const s = m.spec.data_evidence;
  return `<section class="bp-sec" id="paired-data" aria-labelledby="h-paired-data"><h2 id="h-paired-data">Paired data and release scope</h2>
<p>${esc(s.explanation)}</p><p><a href="/datasets/#${esc(s.dataset_id)}">${esc(m.bm.name)} data passport and all quantity records</a> · <a href="${esc(s.url)}" rel="noopener noreferrer">Pinned dataset release</a></p>
<dl class="bp-points">${m.quantities.map(({ label, observation: q }) => `<div><dt>${esc(label)}</dt><dd><b>${q.value === null ? notReported : esc(Number(q.value).toLocaleString('en-GB'))} ${esc(q.unit)}</b>. ${esc(q.scope)}. <span class="bp-cite">Source: <a href="${esc(q.source_url)}" rel="noopener noreferrer">${esc(q.data_version)}</a>, ${esc(q.source_locator)}</span></dd></div>`).join('')}</dl>
<p class="note">${esc(s.limitations)}</p></section>`;
}

export function renderBenchmarkProfile(atlas, spec) {
  const m = profileModel(atlas, spec);
  if (m.problems.length) throw new Error(`Benchmark profile ${spec.slug}: ${m.problems.join('; ')}`);
  located = atlasCore.locate(atlas);
  const { bm } = m;
  const html = `<p class="kicker">${esc(spec.label ?? 'Benchmark profile')} · ${esc(spec.version ?? bm.name)}<span class="badge">Free</span></p>
<h1>${esc(spec.title ?? bm.name)}</h1>
<p class="lede">${esc(spec.summary)}</p>${pairedExample(m)}${m.featured ? `\n${featuredSection(m)}` : ''}
<p class="note">Source: <a href="${esc(bm.source_url ?? bm.url)}" rel="noopener noreferrer">${esc(bm.name)}, ${esc(host(bm.source_url ?? bm.url))}</a>. Reported results below link to their observations on the <a href="${esc(resultsOf(bm))}">results pages</a> of the Robotics Evaluation Atlas, and derived counts are labelled. Why Humanoid? did not rerun the benchmark. Checked ${esc(longDate(bm.checked_at))}.</p>
<nav class="bp-toc" aria-label="On this page"><a href="#protocol">Protocol</a>${m.tasks.length ? '<a href="#matrix">Task by model</a>' : ''}${m.outcomes ? '<a href="#outcomes">Outcomes and failures</a>' : ''}${m.stages.length ? '<a href="#evidence-stages">Physical results</a>' : ''}${m.quantities.length ? '<a href="#paired-data">Paired data</a>' : ''}<a href="#coverage">Coverage</a><a href="/benchmarks/#${esc(bm.id)}">In the Atlas</a></nav>
${protocolSection(m)}
${matrixSection(m)}
${outcomesSection(m)}
${evidenceStages(m)}
${dataEvidence(m)}
${coverageSection(m)}`;
  return { html, model: m, description: `${bm.name} ${spec.version ?? ''}: protocol, task by model results and failures, from source-reported observations with their citations.`.replace(/\s+/g, ' ') };
}
