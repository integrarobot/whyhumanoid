import {renderRobotComparisons} from './benchmark-robot-view.mjs';
// Source-linked visual entry to the existing Atlas. No new observations, identity guesses or global index.
import { createRequire } from 'node:module';
const core = createRequire(import.meta.url)('../assets/atlas-core.js');
const esc = core.esc;
const fmt = (n, digits = 1) => Number(n).toLocaleString('en-GB', { maximumFractionDigits: digits });
const key = (r) => JSON.stringify([r.model, r.model_configuration, r.benchmark_version, r.embodiment]);
export function explorerData(atlas, identity) {
  const grades = new Map(identity.results.map((r) => [r.id, r.grade]));
  const checkpoint = new Map(identity.checkpoints.map((c) => [c.id, c]));
  const resolved = new Map(identity.results.filter((r) => r.checkpoint_id).map((r) => [r.id, checkpoint.get(r.checkpoint_id)?.model_id]));
  const aa = atlas.results.filter((r) => r.benchmark_id === 'bm-aa-robotics-sim');
  const scores = aa.filter((r) => r.metric === 'AA-Robotics-Sim index' && r.comparability_group === 'aa-robotics-sim-v01-index-score');
  const costs = aa.filter((r) => r.metric === 'Mean model cost per evaluation episode');
  const times = aa.filter((r) => r.metric === 'Mean agent elapsed time per evaluation episode');
  const performance = scores.map((score) => {
    const matching = costs.filter((r) => key(r) === key(score));
    const timing = times.filter((r) => key(r) === key(score));
    if (matching.length > 1 || timing.length > 1) throw Error(`Ambiguous telemetry for ${score.id}`);
    return { score, cost: matching[0] ?? null, time: timing[0] ?? null, grade: grades.get(score.id) ?? null };
  });
  const polaris = atlas.results.filter((r) => r.benchmark_id === 'bm-polaris');
  const pairKey = (r) => JSON.stringify([key(r), r.task_scope, r.metric, r.unit, r.source_url]);
  const sim = polaris.filter((r) => r.environment === 'Simulation');
  const real = polaris.filter((r) => r.environment === 'Real robot');
  const pairs = sim.flatMap((s) => {
    const matches = real.filter((r) => pairKey(r) === pairKey(s));
    if (matches.length > 1) throw Error(`Ambiguous real counterpart for ${s.id}`);
    return matches.length ? [{ sim: s, real: matches[0], grade: grades.get(s.id) ?? null }] : [];
  });
  const models = identity.models.map((m) => {
    const rows = atlas.results.filter((r) => resolved.get(r.id) === m.id);
    const cells = new Map();
    for (const r of rows) {
      if (!cells.has(r.benchmark_id)) cells.set(r.benchmark_id, []);
      cells.get(r.benchmark_id).push(r);
    }
    return { ...m, rows, cells, checkpoints: identity.checkpoints.filter((c) => c.model_id === m.id) };
  }).sort((a, b) => a.name.localeCompare(b.name));
  return { performance, pairs, models, grades, locations: core.locate(atlas) };
}
const grade = (g) => `<span class="bex-grade ${g ? `g${g.slice(1)}` : 'g0'}">${esc(g ?? 'NG')}</span>`;
const resultLink = (m, r, label) => `<a href="${esc(`${m.locations[r.id]}#${r.id}`)}">${esc(label)}</a>`;
const table = (heads, rows) => `<div class="bex-scroll" role="region" aria-label="Source-linked chart values" tabindex="0"><table><thead><tr>${heads.map((h) => `<th scope="col">${h}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table></div>`;
function scatter({ id, points, x, y, xDomain, yDomain, log = false, xLabel, yLabel, title, description, label, href, diagonal = false, tasks = [], xTicks = null }) {
  if(points.some(p=>!Number.isFinite(x(p))||!Number.isFinite(y(p))||x(p)<xDomain[0]||x(p)>xDomain[1]||y(p)<yDomain[0]||y(p)>yDomain[1]))throw new Error(`${id}: values outside the chart domain`);
  const w = 640, h = 380, left = 60, right = 20, top = 25, bottom = 65;
  const scale = (v, d, length) => ((log ? Math.log10(v) - Math.log10(d[0]) : v - d[0]) / (log ? Math.log10(d[1]) - Math.log10(d[0]) : d[1] - d[0])) * length;
  const px = (p) => left + scale(x(p), xDomain, w - left - right);
  const py = (p) => top + (1 - (y(p) - yDomain[0]) / (yDomain[1] - yDomain[0])) * (h - top - bottom);
  const xticks = xTicks ?? (log ? [0.5, 1, 2, 5, 10] : [0, .25, .5, .75, 1]);
  const grid = [0, .25, .5, .75, 1].map((t) => {
    const yy = top + (1 - t) * (h - top - bottom);
    return `<line x1="${left}" x2="${w-right}" y1="${yy}" y2="${yy}" class="bex-grid"/><text x="${left-10}" y="${yy+4}" text-anchor="end">${fmt(yDomain[0]+t*(yDomain[1]-yDomain[0]),yDomain[1]<=1?2:1)}</text>`;
  }).join('');
  const ticks = xticks.map((t) => {const xx=left+scale(t,xDomain,w-left-right);return `<text x="${xx}" y="${h-bottom+24}" text-anchor="middle">${fmt(t,2)}</text>`;}).join('');
  const marks = points.map((p, index) => {
    const task = tasks.indexOf(p.sim?.task_scope);
    return `<a href="${esc(href(p))}" aria-label="${esc(label(p))}"${task>=0?` data-bex-task="${task}"`:''}><circle cx="${px(p).toFixed(2)}" cy="${py(p).toFixed(2)}" r="${diagonal?6:9}" class="bex-point bex-color-${Math.max(task,0)}"><title>${esc(label(p))}</title></circle>${!diagonal?`<text class="bex-number" x="${px(p).toFixed(2)}" y="${(py(p)+4).toFixed(2)}" text-anchor="middle">${index+1}</text>`:''}</a>`;
  }).join('');
  return `<svg class="bex-plot" viewBox="0 0 ${w} ${h}" role="img" aria-labelledby="${id}-title ${id}-desc"><title id="${id}-title">${esc(title)}</title><desc id="${id}-desc">${esc(description)}</desc>${grid}${ticks}<line x1="${left}" x2="${w-right}" y1="${h-bottom}" y2="${h-bottom}" class="bex-axis"/>${diagonal?`<line x1="${left}" y1="${h-bottom}" x2="${w-right}" y2="${top}" class="bex-diagonal"/>`:''}${marks}<text class="bex-axis-label" x="${(w+left-right)/2}" y="${h-10}" text-anchor="middle">${esc(xLabel)}</text><text class="bex-axis-label" x="16" y="${(h+top-bottom)/2}" text-anchor="middle" transform="rotate(-90 16 ${(h+top-bottom)/2})">${esc(yLabel)}</text></svg>`;
}
function performanceView(m) {
  const points = m.performance.filter((p) => p.cost && p.cost.value > 0);
  const missing = m.performance.filter((p) => !p.cost);
  const chart = scatter({ id: 'bex-cost', points, x:p=>p.cost.value, y:p=>p.score.value, xDomain:[.5,10], yDomain:[0,100], log:true,
    title:'AA-Robotics-Sim: score and reported model cost', description:'Each point links to the score record. Score covers 100 core episodes; telemetry populations are source-specific and recorded separately. Numbers correspond to the table below. No deployment costs or cross-benchmark comparison.',
    xLabel:'Reported model cost · USD / episode · log scale', yLabel:'AA index · points / 100',
    label:p=>`${p.score.model} (${p.score.model_configuration}): ${p.score.value} points; USD ${p.cost.value}/episode; ${p.grade??'not graded'}`,
    href:p=>`${m.locations[p.score.id]}#${p.score.id}` });
  const timePoints=m.performance.filter(p=>p.time);
  const timeChart=scatter({id:'bex-time',points:timePoints,x:p=>p.time.value,y:p=>p.score.value,xDomain:[0,45],yDomain:[0,100],xTicks:[0,15,30,45],title:'AA-Robotics-Sim: score and elapsed agent time',description:'Source-reported elapsed agent time versus index across 100 core episodes. Telemetry populations are recorded separately. Agent time includes reasoning, code, observations and waiting. It is not physical task cycle time.',xLabel:'Elapsed agent time · min / episode',yLabel:'AA index · points / 100',label:p=>`${p.score.model} (${p.score.model_configuration}): ${p.score.value} points; ${p.time.value} min/episode`,href:p=>`${m.locations[p.time.id]}#${p.time.id}`});
  const evidence=[...new Set(points.map(p=>p.grade))].map(grade).join(' ');
  const rows=points.map((p,i)=>`<tr><th scope="row">${i+1}. ${esc(p.score.model)}<small>${esc(p.score.model_configuration)}</small></th><td>${grade(p.grade)}</td><td>${resultLink(m,p.score,fmt(p.score.value))}<small>${esc(p.score.uncertainty??'Uncertainty not reported')}</small></td><td>${resultLink(m,p.cost,`$${fmt(p.cost.value,2)}`)}<small>n=${p.cost.n_evals??'not reported'}</small></td><td>${p.time?resultLink(m,p.time,fmt(p.time.value)):'Not reported'}</td></tr>`);
  return `<section class="bex-panel" id="performance-cost" aria-labelledby="bex-cost-h"><div class="bex-eyebrow">01 / efficiency · simulation</div><h3 id="bex-cost-h">What does performance cost?</h3><p>Use this view to plan the model budget for a simulated pilot. Higher points indicate better task scores; points further left use less inference spend. The same simulated G1 and harness are used, and each point is a named model configuration. ${evidence}</p>${chart}<div class="bex-legend bex-model-key">${points.map((p,i)=>`<span>${i+1} · ${esc(p.score.model)}</span>`).join('')}</div><details class="bex-data"><summary>View score versus elapsed agent time</summary>${timeChart}<p class="bex-caveat">Elapsed agent time includes observation, reasoning, code and waiting; it is not robot cycle time.</p></details><p class="bex-caveat">Score: 100 core episodes. Earlier cost and elapsed agent time records cover 110 episodes including the bonus task; practice excluded. New Sol Max telemetry has no confirmed model-specific trial count. Different populations: this is a descriptive view, not cost per successful task or a measured efficiency frontier. Inference cost is not robot operating cost.</p><details class="bex-data"><summary>Values, configurations and sources (${points.length} plotted)</summary>${table(['Configuration','Evidence','Score / 100','USD / episode','Agent min / episode'],rows)}${missing.map(p=>`<p>${resultLink(m,p.score,`${p.score.model} (${p.score.model_configuration}): ${p.score.value} points`)}. Cost not reported; omitted from the plot.</p>`).join('')}</details><a class="bex-more" href="/benchmarks/aa-robotics-sim/">Read the protocol and task-level results →</a></section>`;
}
function pairedView(m) {
  const tasks=[...new Set(m.pairs.map(p=>p.sim.task_scope))].sort();
  const chart=scatter({id:'bex-pairs',points:m.pairs,x:p=>p.sim.value,y:p=>p.real.value,xDomain:[0,1],yDomain:[0,1],diagonal:true,tasks,
    title:'POLARIS: paired simulated and real-robot task progression',description:'Thirty policy-task pairs. Normalized staged progression is not full task success. The diagonal marks equal scores; every point links to its real-robot observation. Tasks have different staged scoring rules.',
    xLabel:'Simulated task progression · 0–1',yLabel:'Real-robot progression · 0–1',label:p=>`${p.sim.task_scope}: ${p.sim.model}; simulation ${fmt(p.sim.value,3)}, real ${fmt(p.real.value,3)}; ${p.grade??'not graded'}`,href:p=>`${m.locations[p.real.id]}#${p.real.id}`});
  const rows=m.pairs.map(p=>`<tr><th scope="row">${esc(p.sim.model)}<small>${esc(p.sim.task_scope)}</small></th><td>${grade(p.grade)}</td><td>${resultLink(m,p.sim,fmt(p.sim.value,3))} · n=${p.sim.n_evals??'not reported'}</td><td>${resultLink(m,p.real,fmt(p.real.value,3))} · n=${p.real.n_evals??'not reported'}</td></tr>`);
  return `<section class="bex-panel" id="simulation-real" aria-labelledby="bex-pairs-h"><div class="bex-eyebrow">02 / transfer · paired evidence</div><h3 id="bex-pairs-h">Does simulation match the robot?</h3><p>Use paired results to see where a simulation-based shortlist needs physical validation. Above the diagonal, the real robot progressed further; below it, simulation was more optimistic. POLARIS provides ${m.pairs.length} matched policy–task pairs on DROID / Franka. ${[...new Set(m.pairs.map(p=>p.grade))].map(grade).join(' ')}</p><label class="bex-filter" hidden data-bex-filter>Highlight a task <select id="bex-task"><option value="all">All ${tasks.length} tasks</option>${tasks.map((t,i)=>`<option value="${i}">${esc(t)}</option>`).join('')}</select></label>${chart}<div class="bex-legend">${tasks.map((t,i)=>`<span><i class="bex-key bex-color-${i}"></i>${esc(t)}</span>`).join('')}</div><p class="bex-caveat">Task-specific normalized progression, not success rate. Each pair uses the same named policy and task, with trial counts recorded separately in the table. Scoring stages differ by task; the combined plot does not establish simulator validity or transfer to a humanoid. No uncertainty intervals are recorded for these paired values. The source's correlation files disagree, so no correlation headline is used.</p><details class="bex-data"><summary>Paired values and sources</summary>${table(['Policy and task','Evidence','Simulation','Real robot'],rows)}</details></section>`;
}
function coverageView(m,atlas,identity) {
  const benchmarks=atlas.benchmarks.filter(b=>m.models.some(x=>x.cells.has(b.id)));
  const rows=m.models.map(model=>`<tr><th scope="row"><a href="#model-${esc(model.id)}">${esc(model.name)}</a><small>${model.checkpoints.length} checkpoints · <a href="/benchmarks/models/${esc(model.id)}/">Full passport</a></small></th>${benchmarks.map(b=>{
    const rs=model.cells.get(b.id);
    if(!rs)return '<td class="bex-empty"><span aria-label="No linked observation">—</span></td>';
    const gs=[...new Set(rs.map(r=>m.grades.get(r.id)??'NG'))].sort();
    return `<td class="bex-cell ${gs.length===1&&gs[0]!=='NG'?`g${gs[0].slice(1)}`:'bex-mixed'}"><a href="${esc(`${m.locations[rs[0].id]}#${rs[0].id}`)}" title="${esc(`${model.name} · ${b.name}: ${rs.length} observations; ${gs.join(', ')}; checkpoints may differ`)}">${gs.join('/')}</a></td>`;
  }).join('')}</tr>`);
  const other=atlas.benchmarks.filter(b=>!benchmarks.some(x=>x.id===b.id));
  return `<section class="bex-panel bex-wide" id="model-coverage" aria-labelledby="bex-coverage-h"><div class="bex-eyebrow">03 / evidence coverage · ${m.models.length} named releases</div><h3 id="bex-coverage-h">Where has each model been tested?</h3><p>Find models with evidence on the capabilities and robot types you need, and identify missing tests to request from a supplier. The matrix shows model releases × benchmarks, with the evidence grade of linked observations. Alphabetical models; no performance score. A release can include several incompatible fine-tunes.</p><div class="bex-legend">${identity.grades.map(g=>`<span>${grade(g.id)} ${esc(g.label)}</span>`).join('')}<span>${grade(null)} Not graded</span><span>— No linked observation</span></div><div class="bex-scroll bex-matrix" role="region" aria-label="Model coverage matrix, horizontally scrollable" tabindex="0"><table><thead><tr><th scope="col">Model release</th>${benchmarks.map(b=>`<th scope="col"><a href="#${esc(b.id)}">${esc(b.name)}</a></th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table></div><p class="bex-caveat">Only ${identity.counts.results_resolved} of ${identity.counts.results} observations currently have a checkpoint mapping. A dash means no mapped evidence, not zero performance and not proof the model was never tested. Mixed grades stay mixed. This registry is proposed, under review. ${other.length} benchmarks currently have no mapped model release: ${other.map(b=>esc(b.name)).join(', ')}.</p><a class="bex-more" href="#evidence-grades">Explore each model, checkpoint and original source name →</a></section>`;
}
export function renderBenchmarkExplorer(atlas,identity) {
  const m=explorerData(atlas,identity);
  const count=(setting)=>atlas.results.filter(r=>atlas.vocabulary.settings.find(s=>s.key===setting)?.environments.includes(r.environment)).length;
  return `${renderRobotComparisons(atlas)}<section class="bex" id="physical-ai-explorer" aria-labelledby="bex-h"><div class="bex-intro"><span class="bex-eyebrow">Model performance and test coverage</span><h2 id="bex-h">What do the benchmark results tell you?</h2><p>Use performance and cost to shortlist model configurations, paired trials to assess simulation limits, and coverage to decide what evidence your pilot still needs. Open any chart point for its result, conditions and source.</p><p class="bex-date">Evidence updated: ${esc(String(atlas.snapshot.built_at).slice(0,10))} · Source-reported results, not independently replicated · Evidence grades under review</p></div><div class="bex-metrics">${[['Real-robot observations',count('real'),'Several observations can describe the same trials.'],['Simulation observations',count('sim'),'Recorded scores, not hardware validation.'],['Mapped evidence',`${identity.counts.results_resolved} / ${identity.counts.results}`,'Observations linked to named checkpoints.'],['Independent replications',identity.counts.by_grade.E5,'Recorded E5 results in this snapshot.']].map(([label,note,detail])=>`<div><span>${label}</span><strong>${fmtValue(note)}</strong><small>${detail}</small></div>`).join('')}</div><nav class="bex-nav" aria-label="Evidence explorer views"><a href="#performance-cost">Performance &amp; cost</a><a href="#simulation-real">Simulation vs real</a><a href="#model-coverage">Model coverage</a><a href="/benchmarks/configurations/">Compare configurations</a><a href="#evidence-grades">Model evidence</a><a href="#industrial-gaps">Evidence for a task</a></nav><div class="bex-panels">${performanceView(m)}${pairedView(m)}${coverageView(m,atlas,identity)}</div><p class="bex-caveat bex-end">Choose a model within a relevant protocol, then validate it on your hardware and task. Scores across different benchmarks have different meanings and are kept on their original scales.</p></section>`;
}
const fmtValue=(v)=>typeof v==='number'?fmt(v,0):esc(v);
