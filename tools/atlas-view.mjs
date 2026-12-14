// Robotics Evaluation Atlas (23 Nov 2026): the static HTML of /benchmarks/ and of its results pages, built from
// data/benchmarks/atlas.json. Since 1 Dec 2026 /benchmarks/ is a summary (panels, landscape, one comparison, selected
// observations, every resource) and does not embed the dataset: every observation is on exactly one static results page,
// /benchmarks/results/<resource>/[<n>/] (assets/atlas-core.js decides which), readable without JavaScript. assets/atlas.js
// adds selection, filters, the comparison picker and shareable URL state, loading data/benchmarks/atlas.json on demand.
//
// Rules carried into the view (see server/src/benchmarks/atlas.js):
// - capability marks say what a resource covers, never how well a model does;
// - evaluation settings are kinds (shape-coded), not a ladder;
// - values stay on the source's native scale; missing stays "not reported"; no error bars are drawn from prose;
// - nothing is ranked across comparability groups or across benchmarks; no global score.

import { createRequire } from 'node:module';
import { renderEvidenceSummary } from './evidence-summary-view.mjs';

const core = createRequire(import.meta.url)('../assets/atlas-core.js');
const { esc, ext, axis, axisRow, groupLabel, compareGroup: coreCompare, obsRow, OBS_HEAD, paginate, locate } = core;
export { paginate as resultPages, locate as resultLocations };
export const resultsPaths = (atlas) => core.resultsPaths(atlas);
export const compareGroup = coreCompare;
const fmtDate = (d) => {
  if (!d) return 'not recorded';
  const [y, m, day] = d.split('-').map(Number);
  return `${day} ${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][m - 1]} ${y}`;
};
export const fmtValue = core.fmtValue;
const pct = core.pct;
const REAL_ROBOT_ANCHOR = 'real-robot-results';
const REAL_ROBOT_PATH = `${core.RESULTS_PATH}#${REAL_ROBOT_ANCHOR}`;

const resultsCutoff = (atlas) => {
  const date = String(atlas.snapshot.exported_at ?? '').slice(0, 10);
  return date ? `Data as of <time datetime="${esc(date)}">${esc(fmtDate(date))}</time>` : 'Snapshot date not recorded';
};
// Select by the result's environment. A benchmark can contain both robot and simulated trials.
const realRobotRows = (atlas) => atlas.results.filter((r) => r.environment?.trim().toLowerCase() === 'real robot');

export function renderHomeBenchmarkResults(atlas) {
  return renderEvidenceSummary({
    id: 'benchmark-results-summary', title: 'Benchmark results', action: 'View results',
    cutoff: `${resultsCutoff(atlas)} · ${atlas.counts.resources_with_results} of ${atlas.counts.resources} benchmarks with results`,
    metrics: [
      { key: 'all', href: core.RESULTS_PATH, count: atlas.results.length, label: 'Source-reported observations',
        meaning: 'Every recorded result, grouped by benchmark and protocol.' },
      { key: 'real', href: REAL_ROBOT_PATH, count: realRobotRows(atlas).length, label: 'Observations on real robots',
        meaning: 'Results whose recorded evaluation environment is Real robot.' },
    ],
  });
}

// Panel structure for the two extracted benchmarks: exact track and version values of the Benchmark Results tab.
const PAW = { id: 'bm-paw', conditions: [['Nominal', 'nom'], ['Interpolation', 'int'], ['Extrapolation', 'ext']], overall: 'Overall' };
const PIQ_MODES = { i2v: { key: 'i2v', label: 'Image to video (i2v)' }, 'multiframe (v2v)': { key: 'v2v', label: 'Multiframe, video to video (v2v)' } };
const PIQ_VARIANTS = { Original: 'original', Verified: 'verified' };

const settingGlyph = (atlas, key, withLabel = false) => {
  const s = atlas.vocabulary.settings.find((x) => x.key === key);
  return `<span class="set set-${esc(key)}" ${withLabel ? 'aria-hidden="true"' : `role="img" aria-label="${esc(s?.label ?? 'Setting not recorded')}" title="${esc(s?.label ?? '')}"`}></span>${withLabel ? `<span class="set-l">${esc(s?.label)}</span>` : ''}`;
};

// ---------- header: title, coverage strip, counts ----------
function head(atlas, c) {
  const n = atlas.counts;
  const real = realRobotRows(atlas).length;
  const tiles = atlas.benchmarks.map((b) => `<li><a class="tile${b.observations ? ' has' : ''}" href="#${esc(b.id)}" data-bm="${esc(b.id)}" title="${esc(b.name)}: ${b.observations ? `${b.observations} observations` : 'awaiting extraction'}">${settingGlyph(atlas, b.setting)}<span class="tl">${esc(b.name)}</span></a></li>`).join('');
  return `<header class="atlas-head">
<p class="kicker">Category ${c.index} of ${c.total} · Benchmarks${c.badge ?? ''}</p>
<h1>Humanoid robotics benchmark aggregator</h1>
<p class="lede">Explore benchmarks for humanoid robots and physical AI. Compare model results, robot capabilities, inference cost and test conditions to choose the software and trials for your next robotics project.</p>
<dl class="atlas-counts">
<div><dt>Benchmarks with numerical results</dt><dd>${n.resources_with_results}</dd></div>
<div><dt>Source-reported observations</dt><dd><a href="${core.RESULTS_PATH}" aria-label="View all ${n.observations} source-reported observations">${n.observations}</a></dd></div>
<div><dt>Observations on real robots</dt><dd><a href="${REAL_ROBOT_PATH}" aria-label="View ${real} observations on real robots">${real}</a></dd></div>
${n.resources_awaiting_results ? `<div><dt>Awaiting extraction</dt><dd>${n.resources_awaiting_results}</dd></div>` : `<div><dt>Simulation observations</dt><dd>${atlas.results.filter(r => r.environment === 'Simulation').length}</dd></div>`}
</dl>
<div class="cov" id="benchmark-index" aria-labelledby="cov-h"><p class="cov-h" id="cov-h"><span class="cov-title">Browse all ${n.resources} benchmarks</span> <span class="cov-key"><span class="tile-key has" aria-hidden="true"></span> numerical results${n.resources_awaiting_results ? ' · <span class="tile-key" aria-hidden="true"></span> awaiting extraction' : ' available'}</span></p>
<ol class="tiles">${tiles}</ol></div>
<p class="prov">${resultsCutoff(atlas)}. Source-reported results, with protocols and citations. A score describes the tested configuration and tasks.</p>
<nav class="views" aria-label="Atlas views"><a href="#benchmark-index">1 · Benchmark index</a><a href="#benchmark-analysis">2 · Results &amp; analysis</a><a href="#benchmark-details">3 · Benchmark details</a>${c.identitySection ? '<a href="#evidence-grades">Evidence grades</a>' : ''}${c.gapMap ? '<a href="#industrial-gaps">Industrial evidence gaps</a>' : ''}<a href="#results">Results</a><a href="#landscape">Landscape</a><a href="#compare">Compare</a><a href="#observations">Observations</a><a href="${core.RESULTS_PATH}">All ${n.observations} observations</a><a href="#resources">All ${n.resources} resources</a></nav>
</header>`;
}

// ---------- results: PAW and Physics-IQ panels ----------
// The source's done declarations against recorded verdicts: counts of episodes pooled over the six agents, with their
// population. They are not success rates and belong to no model; each opens its own conditions and source.
function verdictCounts(counts) {
  if (!counts.length) return '';
  const c0 = counts[0];
  const cells = counts.map((r) => `<li><button type="button" class="v" data-res="${esc(r.id)}" aria-label="${esc(r.metric)}: ${esc(fmtValue(r))}, conditions and source">${esc(fmtValue(r))}</button> ${esc(r.metric)}</li>`).join('');
  return `<li class="paw-verdicts"><b>Done declarations against recorded verdicts</b>: counts of episodes, ${esc(c0.model.toLowerCase())}, over the ${esc(c0.n_evals ?? 'unstated number of')} episodes with a recorded verdict (${esc(c0.benchmark_version)}). Not success rates and not attributable to any one model.<ul>${cells}</ul>The share of done declarations with a failure verdict is computed on the <a href="/benchmarks/configurations/#dm-paw-agentic-false-done-share">evaluated configurations</a> page, with how each outcome was verified. ${ext(c0.source_url, 'Source')}</li>
`;
}

function pawPanel(atlas) {
  const b = atlas.benchmarks.find((x) => x.id === PAW.id);
  // The chart holds the leaderboard's success rows (%); the pooled verdict counts (episodes) are a separate table below,
  // never a model row and never a success rate.
  const cond = (r) => String(r.track ?? '').split(' / ').pop();
  const placement = new Set([PAW.overall, ...PAW.conditions.map(([name]) => name)]);
  const all = atlas.results.filter((r) => r.benchmark_id === PAW.id);
  const rows = all.filter((r) => r.unit === '%' && placement.has(cond(r)));
  const counts = all.filter((r) => !rows.includes(r) && r.unit !== '%');
  const others = all.filter((r) => !rows.includes(r) && !counts.includes(r));
  if (!b || !rows.length) return '';
  const models = [...new Set(rows.map((r) => r.model))].map((m) => {
    const of = (name) => rows.find((r) => r.model === m && cond(r) === name) ?? null;
    return { model: m, overall: of(PAW.overall), by: Object.fromEntries(PAW.conditions.map(([name]) => [name, of(name)])) };
  });
  // Order as published: by the Overall value of the same table (one comparability group).
  models.sort((a, z) => (z.overall?.value ?? -1) - (a.overall?.value ?? -1));
  const version = rows[0].benchmark_version;
  const any = rows.find((r) => cond(r) === PAW.overall);
  const dot = (r, cls, name, model) => (r && r.value !== null
    ? `<button type="button" class="dot ${cls}" style="left:${pct(r.value)}" data-res="${esc(r.id)}" aria-label="${esc(model)}, ${esc(name)}: ${esc(fmtValue(r))}"></button>`
    : '');
  const body = models.map(({ model, overall, by }) => {
    const nom = by.Nominal, ex = by.Extrapolation, it = by.Interpolation;
    const lo = Math.min(nom?.value ?? 0, ex?.value ?? 0), hi = Math.max(nom?.value ?? 0, ex?.value ?? 0);
    const gap = nom?.value !== null && nom?.value !== undefined && ex?.value !== null && ex?.value !== undefined ? ex.value - nom.value : null;
    return `<li class="pr" data-model="${esc(model)}">
<button type="button" class="pr-name" data-model="${esc(model)}">${esc(model)}</button>
<div class="track">${nom && ex ? `<span class="span" style="left:${pct(lo)};width:${hi - lo}%"></span>` : ''}${dot(it, 'int', 'Interpolation', model)}${dot(nom, 'nom', 'Nominal', model)}${dot(ex, 'ext', 'Extrapolation', model)}</div>
<span class="v nom">${nom ? esc(fmtValue(nom)) : '—'}</span><span class="v int">${it ? esc(fmtValue(it)) : '—'}</span><span class="v ext">${ex ? esc(fmtValue(ex)) : '—'}</span>
<span class="v dg">${gap === null ? '—' : `${gap > 0 ? '+' : gap < 0 ? '−' : '±'}${Math.abs(gap)} pp`}</span>
${overall ? `<button type="button" class="v ovr" data-res="${esc(overall.id)}" aria-label="${esc(model)}, Overall summary: ${esc(fmtValue(overall))}">${esc(fmtValue(overall))}</button>` : '<span class="v ovr">—</span>'}
</li>`;
  }).join('');
  return `<article class="panel paw" id="panel-paw" aria-labelledby="paw-h">
<header class="panel-h"><p class="eyebrow">${settingGlyph(atlas, b.setting, true)} · ${esc(b.embodiment ?? '')}</p>
<h3 id="paw-h">${esc(b.name)} <span>${esc(String(version).split(';')[0])}, D10</span></h3>
<p class="sub">Six agentic models writing robot code, not necessarily VLA policies. Success: episodes rated Ok or Excellent, 10 demonstrations per environment.</p></header>
<div class="legend"><span><i class="k nom"></i>Nominal</span><span><i class="k ext"></i>Extrapolation</span><label class="tg"><input type="checkbox" id="paw-int"> <i class="k int"></i>Interpolation</label></div>
<div class="chart paw-chart" data-show-int="false">
<div class="pr pr-head" aria-hidden="true"><span class="pr-name">Model</span>${axis()}<span class="v nom">Nom.</span><span class="v int">Int.</span><span class="v ext">Extr.</span><span class="v dg">Gap</span><span class="v ovr">Overall</span></div>
<ol class="prs">${body}</ol></div>
<ul class="fine">
<li><b>Gap</b> is extrapolation minus nominal, in percentage points, for the same model.</li>
<li><b>Overall</b> is the source's separate summary over n = ${esc(any?.n_evals ?? 'not recorded')} episodes. It is not another dataset to add; the conditions' own sample counts are not published.</li>
<li>The source mentions 95% confidence intervals. Their bounds were not extracted, so no error bars are drawn.</li>
<li>Leaderboard export ${esc(fmtDate(any?.result_date))} (${esc(any?.date_meaning ?? '')}); transcribed ${esc(fmtDate(any?.checked_at))}. ${any?.source_url ? ext(any.source_url, 'Source') : ''}</li>
${verdictCounts(counts)}${others.length ? `<li class="paw-other"><b>Other observations</b>, outside the placement chart: <ul>${others.map((r) => `<li><button type="button" class="v" data-res="${esc(r.id)}" aria-label="${esc(r.metric)}: ${esc(fmtValue(r))}, conditions and source">${esc(fmtValue(r))}</button> ${esc(r.model)} · ${esc(r.track ?? '')} · ${esc(r.metric)}</li>`).join('')}</ul></li>` : ''}</ul></article>`;
}

function piqPanel(atlas) {
  const b = atlas.benchmarks.find((x) => x.id === 'bm-physics-iq');
  const rows = atlas.results.filter((r) => r.benchmark_id === 'bm-physics-iq');
  if (!b || !rows.length) return '';
  const facets = [];
  for (const [version, vkey] of Object.entries(PIQ_VARIANTS)) {
    for (const [track, mode] of Object.entries(PIQ_MODES)) {
      const sel = rows.filter((r) => r.benchmark_version === version && r.track === track).sort((a, z) => (z.value ?? -1) - (a.value ?? -1));
      facets.push({ version, vkey, mode, rows: sel });
    }
  }
  const facet = ({ version, vkey, mode, rows: sel }) => `<section class="facet" data-variant="${vkey}" data-mode="${mode.key}" aria-label="${esc(`${version}, ${mode.label}`)}">
<h4>${esc(version)} <span>${esc(mode.label)}</span></h4>
${sel.length ? `<div class="chart">${axisRow(['', ''])}<ol class="prs">${sel.map((r) => `<li class="pr" data-model="${esc(r.model)}">
<button type="button" class="pr-name" data-model="${esc(r.model)}">${esc(r.model)}</button>
<div class="track">${r.value === null ? '' : `<button type="button" class="dot piq" style="left:${pct(r.value)}" data-res="${esc(r.id)}" aria-label="${esc(r.model)}, ${esc(version)} ${esc(mode.key)}: ${esc(fmtValue(r))}"></button>`}</div>
<span class="v">${esc(fmtValue(r))}</span>${/±/.test(r.uncertainty ?? '') ? `<span class="v pm">${esc(String(r.uncertainty).match(/±\s*[\d.]+/)[0])}</span>` : '<span class="v pm"></span>'}
</li>`).join('')}</ol></div>` : `<p class="empty">No ${esc(version)} ${esc(mode.key)} entries in this extraction.</p>`}
</section>`;
  const any = rows[0];
  return `<article class="panel piq" id="panel-piq" aria-labelledby="piq-h">
<header class="panel-h"><p class="eyebrow">${settingGlyph(atlas, b.setting, true)} · video models, not physical robots</p>
<h3 id="piq-h">${esc(b.name)} <span>selected base entries</span></h3>
<p class="sub">Physics-IQ score, higher is better. Original and Verified are different scoring and prompting variants: never one leaderboard, never a time series.</p></header>
<div class="ctl" role="group" aria-label="Physics-IQ variant and input mode">
<fieldset><legend>Variant</legend><label><input type="radio" name="piq-v" value="original" checked> Original</label><label><input type="radio" name="piq-v" value="verified"> Verified</label></fieldset>
<fieldset><legend>Input mode</legend><label><input type="radio" name="piq-m" value="all" checked> Both</label><label><input type="radio" name="piq-m" value="i2v"> i2v</label><label><input type="radio" name="piq-m" value="v2v"> v2v</label></fieldset>
</div>
<div class="facets">${facets.map(facet).join('')}</div>
<ul class="fine">
<li>Verified uses model-specific best-practice prompting (bpp) by default; the configuration is kept with each value.</li>
<li>Published ± values are shown as written. Whether they are confidence intervals or standard deviations was not extracted.</li>
<li>Dates are when an entry was added to the leaderboard, not when it was run. Transcribed ${esc(fmtDate(any.checked_at))}. ${any.source_url ? ext(any.source_url, 'Source') : ''}</li>
</ul></article>`;
}

// ---------- landscape: capability matrix ----------
function landscape(atlas) {
  const groups = atlas.vocabulary.capability_groups;
  const n = atlas.counts;
  const SHORT = { manipulation: 'Manipulation', 'whole-body': 'Whole-body', navigation: 'Navigation', reasoning: 'Reasoning', physics: 'Physics' };
  const head = groups.map((g) => `<th scope="col" class="cap"><button type="button" class="cap-f" data-cap="${esc(g.key)}" aria-pressed="false" aria-label="${esc(`${g.label}: ${n.by_capability[g.key]} resources. Show only these`)}" title="${esc(g.label)}"><span class="cl">${esc(g.label)}</span><span class="cs" aria-hidden="true">${esc(SHORT[g.key] ?? g.label)}</span> <span class="cn">${n.by_capability[g.key]}</span></button></th>`).join('');
  const rows = atlas.benchmarks.map((b) => `<tr id="row-${esc(b.id)}" data-bm="${esc(b.id)}" data-set="${esc(b.setting)}" data-caps="${esc(b.capabilities.join(' '))}" data-res="${b.observations ? 1 : 0}">
<th scope="row"><a class="bm-sel" href="#${esc(b.id)}" data-bm="${esc(b.id)}">${esc(b.name)}</a></th>
<td class="st">${settingGlyph(atlas, b.setting)}</td>
${groups.map((g) => `<td class="cv">${b.capabilities.includes(g.key) ? `<span class="g on" role="img" aria-label="Covers ${esc(g.label.toLowerCase())}"></span>` : '<span class="g" aria-hidden="true"></span>'}</td>`).join('')}
<td class="rs">${b.observations ? `<span class="has">${b.observations}</span>` : '<span class="na" title="Awaiting extraction">—</span>'}</td>
</tr>`).join('');
  const settings = atlas.vocabulary.settings.map((s) => `<button type="button" class="set-f" data-set="${esc(s.key)}" aria-pressed="false">${settingGlyph(atlas, s.key, true)} <span class="cn">${n.by_setting[s.key]}</span></button>`).join('');
  return `<section class="atlas-sec" id="landscape" aria-labelledby="land-h">
<div class="sec-h"><h2 id="land-h">Which benchmarks cover your task?</h2><p>Use this capability map to find tests for manipulation, mobility, whole-body control or physical reasoning. What each of the ${n.resources} resources tests, and where. A mark says a resource covers a capability, not that any model is good at it. A resource can cover several capabilities, so the counts do not add up to ${n.resources}.</p></div>
<div class="filters"><div class="frow" role="group" aria-label="Filter by setting"><span class="fl">Setting</span>${settings}</div>
<div class="frow"><label class="tg"><input type="checkbox" id="only-res"> Only resources with numerical results</label><button type="button" class="clear-f" hidden>Clear filters</button></div></div>
<div class="land">
<div class="matrix-wrap"><table class="matrix" id="matrix"><caption class="sr">Capability coverage of the benchmark resources. Choose a capability heading to filter.</caption>
<thead><tr><th scope="col" class="nm">Resource</th><th scope="col" class="st"><span class="sr">Setting</span></th>${head}<th scope="col" class="rs">Results</th></tr></thead>
<tbody>${rows}</tbody></table>
<p class="empty" id="matrix-empty" hidden>No resource matches these filters.</p></div>
<aside class="detail" id="bm-detail" aria-live="polite" tabindex="-1"><p class="hint">Choose a resource to see what it evaluates, its protocol, limitations, links and any extracted results.</p></aside>
</div></section>`;
}

// ---------- compare: one comparability group at a time ----------
// The first group is drawn in the page; the others are built on demand from data/benchmarks/atlas.json by assets/atlas.js
// with the same function (assets/atlas-core.js). Without JavaScript every group is on the results pages.
function compareSection(atlas) {
  const groups = [...new Set(atlas.results.map((r) => r.comparability_group))];
  const def = groups[0];
  const opts = groups.map((g) => `<option value="${esc(g)}"${g === def ? ' selected' : ''}>${esc(groupLabel(atlas, g))}</option>`).join('');
  return `<section class="atlas-sec" id="compare" aria-labelledby="cmp-h">
<div class="sec-h"><h2 id="cmp-h">Compare software under the same test</h2><p>Build a shortlist within a relevant protocol, then check whether differences in the robot, training or tools affect the comparison. Model configurations side by side only where the benchmark, version, track and metric are the same. Comparability groups are an editorial aid, not proof of equal compute, data or statistical significance. Success percentages from different benchmarks are never compared, and there is no cross-benchmark score: the data does not overlap enough for one.</p><p>For selected benchmarks, <a href="/benchmarks/configurations/">evaluated configurations</a> record the eleven factors behind a result (robot, hands, sensors, model, reasoning, harness, tools, adaptation, budgets, task and objects) and what it can and cannot be compared with.</p></div>
<label class="pick">Comparison <select id="cmp-group">${opts}</select></label>
<div id="cmp-out" aria-live="polite">${compareGroup(atlas, def)}</div>
<p class="fine cmp-all">All ${groups.length} comparability groups, each with its observations, conditions and sources, are listed on the <a href="${core.RESULTS_PATH}#groups">results pages</a>.</p></section>`;
}

// ---------- selected observations; every observation is on the results pages ----------
// The first observation of up to three comparability groups per resource, in the order of the source table: a sample of
// what the data looks like, never the best results.
export const SAMPLE_GROUPS = 3;
export function sampleResults(atlas) {
  return atlas.benchmarks.flatMap((b) => core.groupedRows(atlas, b.id).slice(0, SAMPLE_GROUPS).map((g) => g.rows[0]));
}
function observations(atlas) {
  const name = new Map(atlas.benchmarks.map((b) => [b.id, b.name]));
  const at = locate(atlas);
  const pages = paginate(atlas);
  const sample = sampleResults(atlas);
  const n = atlas.counts;
  return `<section class="atlas-sec" id="observations" aria-labelledby="obs-h">
<div class="sec-h"><h2 id="obs-h">Observations</h2><p>Every value with its protocol and source, as a table. ${n.observations} source-reported observations from ${n.resources_with_results} resources; related observations of one table (such as Poke and Wiggle's Overall and its conditions) are separate rows, not separate evaluations. Below, ${sample.length} selected observations: the first of up to ${SAMPLE_GROUPS} comparability groups of each resource, in the order of its source. They are not the best results and not a leaderboard. Choose a benchmark to see all of its observations here, or open its <a href="${core.RESULTS_PATH}">results pages</a>.</p></div>
<nav class="res-pages" aria-label="Results pages by resource"><p class="fl">Every observation, one resource at a time</p><ul>${pages.map((r) => `<li><a href="${esc(r.path)}">${esc(r.name)}</a> <span class="cn">${r.total}</span></li>`).join('')}</ul></nav>
<div class="filters"><label class="pick">Benchmark <select id="obs-bm"><option value="">Selected observations</option>${pages.map((r) => `<option value="${esc(r.benchmark_id)}">${esc(r.name)} (${r.total})</option>`).join('')}</select></label></div>
<p class="fine obs-note" id="obs-note">Showing ${sample.length} selected observations of ${n.observations}.</p>
<div class="scroll obs-wrap"><table class="obs" id="obs"><caption class="sr">Source-reported benchmark observations</caption>
${OBS_HEAD}
<tbody>${sample.map((r) => obsRow(r, name.get(r.benchmark_id), `${at[r.id]}#${r.id}`)).join('')}</tbody></table></div></section>`;
}

// ---------- every resource, as a static card (anchor #bm-<id>) ----------
export function resourceDetail(atlas, b, profiles = {}) {
  const groups = atlas.vocabulary.capability_groups.filter((g) => b.capabilities.includes(g.key));
  const kv = (k, v) => (v ? `<dt>${esc(k)}</dt><dd>${v}</dd>` : '');
  const t = (v) => (v ? esc(v) : null);
  const links = [['Project', b.url], ['Leaderboard', b.leaderboard_url], ['Code', b.code_url], ['Source', b.source_url]].filter(([, u]) => u).map(([l, u]) => ext(u, l)).join(' · ');
  return `<p class="d-k">${settingGlyph(atlas, b.setting, true)}${b.category ? ` · ${esc(b.category)}` : ''}</p>
<h3 class="d-t">${esc(b.name)}</h3>
${b.description ? `<p class="d-d">${esc(b.description)}</p>` : ''}
${b.key_finding ? `<p class="d-f"><b>Key finding as recorded:</b> ${esc(b.key_finding)}</p>` : ''}
<p class="d-caps">${groups.map((g) => `<span class="chip on">${esc(g.label)}</span>`).join('')}${b.aspects.map((a) => `<span class="chip">${esc(a)}</span>`).join('')}</p>
<dl class="d-kv">
${kv('Evaluates', t(b.evaluates))}${kv('Embodiment', t(b.embodiment))}${kv('Environment', t(b.environment))}${kv('Tasks', t(b.tasks))}${kv('Metrics', t(b.metrics))}${kv('Protocol', t(b.protocol))}${kv('Limitations', t(b.limitations))}
${kv('Results', b.observations ? `${b.observations} source-reported observations, ${b.models} models, ${b.groups} comparability groups. <a href="${esc(core.pagePath(core.slugOf(b.id), 1))}" data-goto-res="${esc(b.id)}">See them</a>` : 'Results not yet added.')}
${kv('Coverage', t(b.results_coverage))}${kv('Profile', profiles[b.id] ? `<a class="bp-link" href="${esc(profiles[b.id])}">Protocol, task by model results and failures</a>` : null)}
${kv('Related datasets', b.related_datasets.length ? b.related_datasets.map((d) => `<a href="/datasets/#${esc(d.id)}">${esc(d.name ?? d.id)}</a>${d.url ? ` (${ext(d.url)})` : ''}`).join(', ') : null)}
${kv('Links', links || null)}${kv('Source checked', `${esc(fmtDate(b.checked_at))}${b.source_locator ? ` · ${esc(b.source_locator)}` : ''}`)}${kv('Review', t(b.review_status))}
</dl>`;
}

function resources(atlas, profiles) {
  return `<section class="atlas-sec" id="resources" aria-labelledby="all-h">
<div class="sec-h"><h2 id="all-h">All ${atlas.counts.resources} resources</h2><p>Protocols, robot types, metrics, numerical results and source links for every benchmark in the index.</p></div>
<div class="res-list">${atlas.benchmarks.map((b) => `<details class="res-card" id="${esc(b.id)}"><summary>${settingGlyph(atlas, b.setting)}<span class="rn">${esc(b.name)}</span><span class="rc">${b.observations ? `${b.observations} observations` : 'awaiting extraction'}</span></summary><div class="res-body">${resourceDetail(atlas, b, profiles)}</div></details>`).join('')}</div></section>`;
}

function method(atlas) {
  const n = atlas.counts;
  const tags = atlas.vocabulary.capability_groups.map((g) => `<li><b>${esc(g.label)}</b>: ${g.tags.map(esc).join(', ')}</li>`).join('');
  return `<section class="atlas-sec atlas-method" id="atlas-method" aria-labelledby="am-h">
<div class="sec-h"><h2 id="am-h">How to read the atlas</h2></div>
<div class="cols">
<div><h3>Counting</h3><ul class="fine">
<li>${n.resources} resources in the catalogue; ${n.resources_with_results} have numerical results extracted, ${n.resources_awaiting_results} are awaiting a source and protocol check before any value is added. No gap is filled with an estimate.</li>
<li>${n.observations} observations, each a value as reported by its source, for ${n.models} model names in ${n.comparability_groups} comparability groups. Missing values stay missing, never zero.</li>
<li>Percentages use the source's native 0 to 100 scale.</li></ul></div>
<div><h3>Capabilities</h3><ul class="fine">${tags}</ul><p class="fine">Mapped from each resource's editorial capability tags with this reviewed list; other tags (such as ${atlas.vocabulary.aspect_tags.slice(0, 4).map(esc).join(', ')}) describe how it evaluates and are shown as such.</p></div>
<div><h3>Settings</h3><ul class="fine">${atlas.vocabulary.settings.map((s) => `<li>${settingGlyph(atlas, s.key, true)}</li>`).join('')}</ul><p class="fine">Kinds of evaluation, not a ranking of quality.</p></div>
</div></section>`;
}

// c.dataUrl: the cached public snapshot that assets/atlas.js loads on demand (never embedded in the page).
export function renderAtlas(atlas, c) {
  return `<div class="atlas" id="atlas" data-atlas="${esc(c.dataUrl ?? '/data/benchmarks/atlas.json')}">
${head(atlas, c)}
<section class="atlas-sec atlas-level" id="benchmark-analysis" aria-labelledby="analysis-h"><div class="sec-h"><p class="eyebrow">02 / Results &amp; analysis</p><h2 id="analysis-h">Choose what to test for your robotics project</h2><p>Start with the capabilities your task needs, then examine performance, inference cost and the evidence on your robot type. Each analysis links to the underlying values and conditions.</p></div>
<!--benchmark-evolution-->
${c.explorerSection ?? ''}
${c.identitySection ?? ''}
${(c.featuredProfiles ?? []).map((p) => `<p><a class="bp-featured-link" href="${esc(c.profiles[p.benchmark_id])}">${esc(p.entry_label)}</a></p>`).join('')}
${c.gapMap ?? ''}
<section class="atlas-sec" id="results" aria-labelledby="res-h">
<div class="sec-h"><h2 id="res-h">Robustness and physical reasoning</h2><p>Poke and Wiggle shows how manipulation changes with task conditions; Physics IQ tests physical understanding in generated video. Use the first to examine generalization and the second to investigate a model capability. What models achieved, on each source's own scale and protocol. Selected source-reported observations: not full leaderboards, not the current state of the art, not replicated by Why Humanoid?. Choose a mark or a model for its conditions and citation.</p></div>
<div class="panels">${pawPanel(atlas)}${piqPanel(atlas)}</div>
<div class="detail res-detail" id="res-detail" aria-live="polite" tabindex="-1" hidden></div>
</section>
${landscape(atlas)}
${compareSection(atlas)}
${method(atlas)}
</section>
<section class="atlas-sec atlas-level" id="benchmark-details" aria-labelledby="details-h"><div class="sec-h"><p class="eyebrow">03 / Benchmark details</p><h2 id="details-h">Inspect the full evidence</h2><p>Open the result tables and benchmark records to check tasks, hardware, protocols, limitations and original sources before choosing a system for a pilot.</p></div>
${observations(atlas)}
${resources(atlas, c.profiles ?? {})}
</section>
<p class="sr" id="atlas-status" role="status"></p>
<p class="atlas-error" id="atlas-error" hidden>The interactive views could not load their data. Every value, condition and source is on the <a href="${core.RESULTS_PATH}">results pages</a>.</p>
</div>`;
}

// ---------- results pages: every observation exactly once ----------
const pager = (res, p) => (res.pages.length < 2 ? '' : `<nav class="pager" aria-label="${esc(res.name)} result pages">${p.n > 1 ? `<a href="${esc(res.pages[p.n - 2].path)}" rel="prev">Previous</a>` : '<span class="off">Previous</span>'}<ol>${res.pages.map((q) => `<li>${q.n === p.n ? `<a href="${esc(q.path)}" aria-current="page">${q.n}</a>` : `<a href="${esc(q.path)}">${q.n}</a>`}</li>`).join('')}</ol>${p.n < res.pages.length ? `<a href="${esc(res.pages[p.n].path)}" rel="next">Next</a>` : '<span class="off">Next</span>'}</nav>`);

function renderRealRobotIndex(atlas) {
  const rows = realRobotRows(atlas);
  const groups = Map.groupBy(rows, (r) => r.benchmark_id);
  const locations = locate(atlas);
  const benchmarks = atlas.benchmarks.filter((b) => groups.has(b.id));
  return `<section class="atlas-sec" id="${REAL_ROBOT_ANCHOR}" aria-labelledby="real-robot-results-h">
<div class="sec-h"><h2 id="real-robot-results-h" tabindex="-1">${rows.length} observations on real robots</h2>
<p>${resultsCutoff(atlas)} · ${benchmarks.length} benchmarks. Includes each result whose recorded evaluation environment is Real robot. A model or protocol can contribute several observations.</p></div>
${rows.length ? `<div class="res-list">${benchmarks.map((b, i) => {
    const observations = groups.get(b.id);
    return `<details class="res-card"${i === 0 ? ' open' : ''}><summary><span class="rn">${esc(b.name)}</span><span class="rc">${observations.length} observations</span></summary>
<div class="res-body"><ol class="benchmark-result-links">${observations.map((r) => {
      const protocol = [r.benchmark_version, r.track, r.task_scope].filter(Boolean).join(' · ') || 'Not recorded';
      const source = r.source_url ? ext(r.source_url) : 'Link not recorded';
      return `<li><a href="${esc(`${locations[r.id]}#${r.id}`)}">${esc(r.model)} · ${esc(r.metric)} ${esc(fmtValue(r))}</a>
<p class="fine"><b>Protocol:</b> ${esc(protocol)} · <b>Environment:</b> ${esc(r.environment)}</p>
<p class="fine"><b>Source:</b> ${source}${r.source_locator ? ` · ${esc(r.source_locator)}` : ''}${r.result_date ? ` · ${esc(core.fmtDate(r.result_date))}${r.date_meaning ? ` (${esc(r.date_meaning)})` : ''}` : ''}</p></li>`;
    }).join('')}</ol></div></details>`;
  }).join('')}</div>` : '<p>No observations have this environment in the snapshot.</p>'}
</section>`;
}

// The index /benchmarks/results/: resources and their pages, the real-robot evidence and every comparability group.
export function renderResultsIndex(atlas) {
  const pages = paginate(atlas);
  const n = atlas.counts;
  const groupsOf = (res) => res.pages.flatMap((p) => p.runs.filter((run) => run.from === 0).map((run) => ({ run, p })));
  return `<p class="kicker">Robotics Evaluation Atlas · Results<span class="badge">Free</span></p>
<h1>Benchmark results <em>every source-reported observation</em></h1>
<p class="lede">All ${n.observations} observations of the <a href="/benchmarks/">Robotics Evaluation Atlas</a>, one resource at a time: ${n.resources_with_results} resources, ${n.comparability_groups} comparability groups and ${n.models} model names. Each value is shown on its source's own scale, with its conditions, comparability group and citation.</p>
<p class="prov">${resultsCutoff(atlas)}. <a href="#${REAL_ROBOT_ANCHOR}">Observations on real robots</a></p>
<p class="note">Values are transcribed from public sources and not independently replicated. Within a page, observations are grouped by comparability group in the order of the source, not ranked; values from different groups or benchmarks are never compared. A missing value reads “Not reported”, never zero.</p>
<section class="atlas-sec" id="by-resource" aria-labelledby="rr-h"><div class="sec-h"><h2 id="rr-h">By resource</h2></div>
<div class="scroll"><table class="rr"><caption class="sr">Results pages of each benchmark resource</caption><thead><tr><th scope="col">Resource</th><th scope="col">Observations</th><th scope="col">Comparability groups</th><th scope="col">Pages</th></tr></thead>
<tbody>${pages.map((res) => `<tr><th scope="row"><a href="${esc(res.path)}">${esc(res.name)}</a></th><td class="num">${res.total}</td><td class="num">${groupsOf(res).length}</td><td>${res.pages.map((p) => `<a href="${esc(p.path)}" aria-label="${esc(`${res.name}, page ${p.n}`)}">${p.n}</a>`).join(' ')}</td></tr>`).join('')}</tbody></table></div></section>
${renderRealRobotIndex(atlas)}
<section class="atlas-sec" id="groups" aria-labelledby="rg-h"><div class="sec-h"><h2 id="rg-h">Every comparability group</h2><p>A group holds observations with the same benchmark, version, track and metric. Groups are an editorial aid, not proof of equal compute, data or statistical significance.</p></div>
${pages.map((res) => `<h3 id="g-${esc(res.slug)}">${esc(res.name)}</h3><ul class="rg">${groupsOf(res).map(({ run, p }) => `<li><a href="${esc(p.path)}#grp-${esc(run.group)}">${esc(groupLabel(atlas, run.group))}</a> <span class="cn">${run.size}</span></li>`).join('')}</ul>`).join('\n')}
</section>`;
}

// One results page: a resource's observations p.first to p.last, grouped by comparability group.
export function renderResultsPage(atlas, res, p, profiles = {}) {
  const b = atlas.benchmarks.find((x) => x.id === res.benchmark_id);
  const body = p.runs.map((run) => {
    const r0 = run.rows[0];
    const cont = run.from > 0 ? ' (continued)' : run.from + run.rows.length < run.size ? ' (continues on the next page)' : '';
    return `<tbody id="grp-${esc(run.group)}"><tr class="grp-h"><th colspan="11" scope="rowgroup"><span class="gl">${esc(groupLabel(atlas, run.group))}</span> · ${esc(r0.direction === 'lower' ? 'lower is better' : 'higher is better')} · ${run.size} observation${run.size === 1 ? '' : 's'}${cont}<small>Comparability group ${esc(run.group)} · <a href="/benchmarks/?grp=${esc(run.group)}#compare">Compare in the Atlas</a></small></th></tr>
${run.rows.map((r) => obsRow(r, b.name, `#${r.id}`)).join('\n')}</tbody>`;
  }).join('\n');
  return `<p class="kicker">Robotics Evaluation Atlas · Results<span class="badge">Free</span></p>
<h1>${esc(b.name)} <em>source-reported results${res.pages.length > 1 ? `, page ${p.n} of ${res.pages.length}` : ''}</em></h1>
<p class="lede">${res.total} observation${res.total === 1 ? '' : 's'} of ${esc(b.name)} as reported by their sources${res.pages.length > 1 ? `; this page lists ${p.first} to ${p.last}` : ''}. Each value stays on its source's own scale, with its conditions, comparability group and citation.</p>
<p class="prov">${resultsCutoff(atlas)}.</p>
<p class="note">Grouped by comparability group in the order of the source, not ranked. Values from different groups are never compared, and none is replicated by Why Humanoid?. A missing value reads “Not reported”, never zero. About this resource: <a href="/benchmarks/#${esc(b.id)}">${esc(b.name)} in the Atlas</a>${profiles[b.id] ? ` · <a href="${esc(profiles[b.id])}">benchmark profile</a>` : ''} · <a href="${core.RESULTS_PATH}">all resources</a>.</p>
${pager(res, p)}
<nav class="grp-toc" aria-label="Comparability groups on this page"><p class="fl">${p.runs.length} comparability group${p.runs.length === 1 ? '' : 's'} on this page</p><ul>${p.runs.map((run) => `<li><a href="#grp-${esc(run.group)}">${esc(groupLabel(atlas, run.group).replace(`${b.name} · `, ''))}</a> <span class="cn">${run.rows.length}</span></li>`).join('')}</ul></nav>
<div class="scroll obs-wrap"><table class="obs results" id="obs"><caption class="sr">${esc(b.name)}: source-reported observations ${p.first} to ${p.last} of ${res.total}</caption>
${OBS_HEAD}
${body}</table></div>
${pager(res, p)}`;
}
