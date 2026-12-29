// Robot Agent Lab, build-time content (WH-RAL-20261229). Everything here is readable without JavaScript and is
// generated from the engine-computed fixtures, never typed in: the measured example, every recorded decision with
// what the actor could see, and the method. simulators/assets/robot-agent-lab/lab.js enhances it in the browser.
import { readFileSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const read = (p) => readFileSync(new URL(p, root), 'utf8');
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const mm = (n) => `${n < 0 && n > -0.5 ? '≈0' : n.toFixed(2)} mm`;
const signed = (n) => `${n.toFixed(3)} mm`;
const N = (n) => `${n.toFixed(3)} N`;

export const gripFixture = () => JSON.parse(read('simulators/assets/robot-agent-lab/fixtures/grip-reference.json'));

// Sections in page order. Only sections that exist are linked.
const PATHS = [['watch', 'Watch an agent'], ['try', 'Try it yourself'], ['method', 'Method and limits']];
export const renderPaths = () => `<nav class="ral-paths" aria-label="Robot Agent Lab paths">${PATHS.map(([id, label]) => `<a href="#${id}">${esc(label)}</a>`).join('')}</nav>`;

const verdict = (v) => `<span class="${v.pass ? 'ral-pass' : 'ral-fail'}">${v.pass ? '✓ Held' : '✗ Not held'}</span>`;
const actorLine = (a) => `${esc(a.name)} · ${esc({ rule: 'deterministic rule', 'model-recorded': 'recorded model decisions', human: 'human', 'model-live': 'live model' }[a.type])} · version ${esc(a.version)} · identity ${esc(a.identity)}`;

function visibleBefore(task, attempts, k) {
  const base = `Mass ${task.params.massKg.toFixed(3)} kg, offset ${task.params.offsetMm} mm, ${task.actionSpace.fields[0].min} to ${task.actionSpace.fields[0].max} N, ${task.budget.attempts - k} of ${task.budget.attempts} attempts left.`;
  const earlier = attempts.slice(0, k).map((a) => `${a.action.forceN} N: min lift ${mm(a.measurements.minLiftMm)}, ${a.verdict.pass ? 'held' : 'not held'}`);
  return `${base}${earlier.length ? ` Earlier: ${earlier.join('; ')}.` : ' No earlier attempts.'} Friction hidden.`;
}

export function renderEpisodeTable(ep, { caption } = {}) {
  return `<div class="ral-scroll"><table class="ral-table"><caption>${esc(caption ?? ep.actor.name)}</caption><thead><tr><th scope="col">Attempt</th><th scope="col">Visible before deciding</th><th scope="col">Action</th><th scope="col">Observation after the trial</th><th scope="col">Independent verdict</th></tr></thead><tbody>${ep.attempts.map((a, k) => `<tr><th scope="row">${k + 1}</th><td>${esc(visibleBefore(ep.task, ep.attempts, k))}</td><td>${a.action.forceN} N per jaw</td><td>Min lift ${mm(a.measurements.minLiftMm)} (signed ${signed(a.measurements.minLiftMm)}); min contact ${N(Math.min(...a.measurements.minContactN))}; jaws rose ${a.measurements.jawRiseMm[0].toFixed(1)} mm${a.measurements.firstFailure ? `; first failure at ${a.measurements.firstFailure.tS.toFixed(3)} s (sample ${a.measurements.firstFailure.sample})` : ''}</td><td>${verdict(a.verdict)}</td></tr>`).join('')}</tbody></table></div>
<p class="ral-meta">${actorLine(ep.actor)}. ${ep.outcome.success ? `Lowest successful force it tried: ${ep.outcome.bestSuccessfulForceN} N, in ${ep.outcome.attemptsUsed} attempt${ep.outcome.attemptsUsed === 1 ? '' : 's'}.` : `No hold in ${ep.outcome.attemptsUsed} attempt${ep.outcome.attemptsUsed === 1 ? '' : 's'}.`} Revealed after the episode: friction ${ep.revealed.friction} on ${esc(ep.revealed.appliesTo)}. Episode <code>${esc(ep.id)}</code>.</p>`;
}

function watchSection(fx) {
  const { codex, fixed, interval } = fx.episodes;
  return `<section class="ral-section" id="watch" aria-labelledby="watch-title" data-ral-watch>
<h2 id="watch-title">Watch an agent</h2>
<p>Each row is one decision: what the actor could see, the force it chose, what the trial measured and the evaluator's verdict, failures included. Actions and measurements only; no private reasoning is requested, stored or shown.</p>
<h3>Recorded model decisions: Codex, 8, 16, then 12 N</h3>
<p>Codex chose these forces on 29 December 2026 using only between-trial measurements, as reported in the assignment; a fixed controller moved the jaws. Here the decisions are played back and every robot outcome is recomputed with the pinned engine. Replaying them does not call a model.</p>
${renderEpisodeTable(codex, { caption: 'Codex · recorded decisions, outcomes recomputed' })}
<details><summary>Deterministic rules on the same case</summary>
<p>${esc(fx.episodes.fixed.actor.name)}: always 10 N; a repeat would be the identical trial, so it stops after one attempt.</p>
${renderEpisodeTable(fixed, { caption: 'Fixed 10 N rule' })}
<p>Interval search: middle first, the maximum after a failure, then halve the gap. A heuristic that assumes more force never loses the hold; that is not verified. On this case it chooses the same three forces as Codex.</p>
${renderEpisodeTable(interval, { caption: 'Interval search' })}
</details>
<div class="ral-watch-live" data-ral-watch-live hidden></div>
</section>`;
}

function methodSection(fx) {
  const [a, b] = fx.comparison;
  const row = (r) => `<tr><th scope="row">${esc(r.label)}</th><td>${r.measurements.jawRiseMm.map((v) => v.toFixed(2)).join(' / ')} mm</td><td>${signed(r.measurements.minLiftMm)} at ${r.measurements.minLiftAtS.toFixed(3)} s</td><td>${N(Math.min(...r.measurements.minContactN))}</td><td>${signed(r.measurements.peakLiftMm)}</td><td>${verdict(r.verdict)}${r.measurements.firstFailure ? ` at ${r.measurements.firstFailure.tS.toFixed(3)} s` : ''}</td></tr>`;
  const t = fx.task;
  return `<section class="ral-section" id="method" aria-labelledby="method-title">
<h2 id="method-title">Method and limits</h2>
<h3 id="measured-example">Measured example</h3>
<div class="ral-scroll"><table class="ral-table"><caption>Recorded simulation, ${esc(fx.engine.build)}. Mass ${t.params.massKg.toFixed(3)} kg, offset ${t.params.offsetMm} mm, friction ${t.hidden.friction} on the cube and both pads.</caption><thead><tr><th scope="col">Run</th><th scope="col">Jaw rise (left / right)</th><th scope="col">Minimum cube lift, final 0.5 s</th><th scope="col">Minimum contact, final 0.5 s</th><th scope="col">Peak lift</th><th scope="col">Verdict</th></tr></thead><tbody>${row(a)}${row(b)}</tbody></table></div>
<p>The jaws rise about 180 mm in both runs, so watching the gripper says nothing. At ${a.action.forceN} N the cube rises but slips to ${mm(a.measurements.minLiftMm)} by the start of the hold window: a near miss with contact kept. At ${b.action.forceN} N it holds at ${mm(b.measurements.minLiftMm)}.</p>
<h3>What is graded</h3>
<p>${esc(t.acceptance.rule)} The grade uses the engine's unrounded values at all ${t.acceptance.windowSamples} samples and reports the first failing instant, not only the peak. The engine's own held flag must agree, or the record is rejected.</p>
<p>Each attempt is a fresh 3.0 s trial at ${(1 / fx.engine.dtS).toFixed(0)} Hz (${t.engine.samples} samples), never a continuation. ${esc(t.engine.controller)} The actor chooses one whole-newton force per attempt and never sees the friction until the episode ends.</p>
<details><summary>Full sweep of the reference case (answers)</summary><p>Every allowed force, computed separately from any actor. Passes only at ${fx.sweep.rows.filter((r) => r.pass).map((r) => r.forceN).join(', ')} N. Sweep answers never enter an actor's observation.</p>
<div class="ral-scroll"><table class="ral-table"><thead><tr><th scope="col">Force</th><th scope="col">Minimum lift in window</th><th scope="col">Minimum contact</th><th scope="col">Verdict</th></tr></thead><tbody>${fx.sweep.rows.map((r) => `<tr><th scope="row">${r.forceN} N</th><td>${signed(r.minLiftMm)}</td><td>${N(Math.min(...r.minContactN))}</td><td>${verdict({ pass: r.pass })}</td></tr>`).join('')}</tbody></table></div></details>
<h3>Times</h3>
<p>Simulated time is the 3.0 s trial. Playback speed only changes how fast you watch it. Engine wall time is measured in your browser for fresh runs and is not recorded for the fixtures.</p>
<h3>Limits</h3>
<p>One rigid cube, two guided jaws and a programmed lift in a Rapier 3D simulation. Friction is one model coefficient, not a measured surface; there is no pad deformation, wear, sensing or actuator model beyond the closing force. A simulated hold is not a gripper rating, a supplier result or a safety, throughput or reliability claim. Keeping hidden inputs out of an actor's observation is local separation for teaching, not tamper-proof certification.</p>
<h3>Reproduce</h3>
<pre><code>node --no-warnings tools/robot-agent-lab.mjs --check
node --no-warnings tools/robot-agent-lab.mjs sweep --mass 0.5 --friction 0.23 --offset 0</code></pre>
<p>Fixture: <a href="/simulators/assets/robot-agent-lab/fixtures/grip-reference.json">grip-reference.json</a> (task <code>${esc(t.id)}</code>). Related: <a href="/simulators/labs/rapier/">Rapier grip test</a> · <a href="/benchmarks/#atlas-method">how whyhumanoid reads benchmark results</a> · <a href="/benchmarks/configurations/#not-comparable">when results are not comparable</a>.</p>
</section>`;
}

export function renderStatic() {
  const fx = gripFixture();
  return `${watchSection(fx)}\n${methodSection(fx)}`;
}
