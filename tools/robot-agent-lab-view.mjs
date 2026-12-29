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
export const suiteFixture = () => JSON.parse(read('simulators/assets/robot-agent-lab/fixtures/grip-suite-v1.json'));
export const claudeEpisode = () => JSON.parse(read('simulators/assets/robot-agent-lab/fixtures/grip-claude-bridge.json'));
export const g1Cases = () => JSON.parse(read('simulators/assets/robot-agent-lab/fixtures/g1-delivery.json'));
export const g1Decisions = () => JSON.parse(read('simulators/assets/robot-agent-lab/fixtures/g1-decisions.json'));
export const dispatchFixture = () => JSON.parse(read('simulators/assets/robot-agent-lab/fixtures/dispatch-reference.json'));

// Sections in page order. Only sections that exist are linked.
const PATHS = [['watch', 'Watch an agent'], ['try', 'Try it yourself'], ['compare', 'Compare agents'], ['delivery', 'G1 delivery check'], ['dispatch', 'Pallet dispatch'], ['create', 'Create a task'], ['evaluate', 'Evaluate a deployment'], ['bridge', 'Offline bridge'], ['method', 'Method and limits']];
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

function watchSection(fx, claude) {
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
<h3>Live model decisions through the offline bridge: Claude, a new hidden case</h3>
<p>Claude drove one episode through the <a href="#bridge">offline bridge</a> on 29 December 2026, one observation at a time, on a case whose friction was drawn from a random seed. Two of its three attempts failed; they stay in the record. Identity is self-reported and the separation was not enforced: Claude wrote this lab in the same session and could have read the process. The full episode, with every action and measurement in order: <a href="/simulators/assets/robot-agent-lab/fixtures/grip-claude-bridge.json">grip-claude-bridge.json</a>.</p>
${renderEpisodeTable(claude, { caption: 'Claude · live decisions through the bridge, outcomes recomputed' })}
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
<p>One rigid cube, two guided jaws and a programmed lift in a Rapier 3D simulation. Friction is one model coefficient, not a measured surface; there is no pad deformation, wear, sensing or actuator model beyond the closing force. A simulated hold is not a gripper rating, a supplier result or a safety, throughput or reliability claim. Keeping hidden inputs out of an actor's observation is local separation for teaching, not a tamper-proof evaluation.</p>
<h3>Reproduce</h3>
<pre><code>node --no-warnings tools/robot-agent-lab.mjs --check
node --no-warnings tools/robot-agent-lab.mjs sweep --mass 0.5 --friction 0.23 --offset 0</code></pre>
<p>Fixture: <a href="/simulators/assets/robot-agent-lab/fixtures/grip-reference.json">grip-reference.json</a> (task <code>${esc(t.id)}</code>). Related: <a href="/simulators/labs/rapier/">Rapier grip test</a> · <a href="/benchmarks/#atlas-method">how whyhumanoid reads benchmark results</a> · <a href="/benchmarks/configurations/#not-comparable">when results are not comparable</a>.</p>
</section>`;
}

const STRATEGIES = {
  'fixed-10': { label: 'Fixed 10 N', type: 'deterministic rule', observes: 'nothing; one attempt, since a repeat is the identical trial' },
  interval: { label: 'Interval search', type: 'deterministic rule', observes: 'its own earlier forces and verdicts' },
};
const pct = (a, b) => (b ? `${a} of ${b}` : 'none');

function compareSection(sx) {
  const s = sx.summary, spec = sx.suite, [A, B] = spec.strategies;
  const groupRow = (label, g) => `<tr><th scope="row">${label}</th><td>${g.cases}</td>${spec.strategies.map((sid) => `<td>${pct(g[sid].successes, g[sid].runs)}</td><td>${g[sid].attempts}</td><td>${g[sid].failures}</td><td>${g[sid].atLowestFeasible}</td>`).join('')}</tr>`;
  const caseRow = (c) => `<tr><th scope="row">${esc(c.caseId.replace('grip-suite-v1-', ''))}</th><td>${esc(c.stratum.replace('-friction', ''))}</td><td>${c.inputs.massKg.toFixed(3)}</td><td>${c.inputs.offsetMm}</td><td>${c.inputs.friction.toFixed(2)}</td><td>${c.feasible ? `${c.lowestFeasibleN} N` : 'none'}</td>${spec.strategies.map((sid) => { const r = c.strategies[sid]; return r.missing ? '<td colspan="3">missing</td>' : `<td>${r.forces.join(', ')}</td><td>${r.success ? `✓ ${r.bestForceN} N` : '✗'}</td><td>${r.gapToLowestFeasibleN ?? 'n/a'}</td>`; }).join('')}<td>${c.paired ? (c.paired.bestForceBminusA ?? 'n/a') : 'incomplete'}</td></tr>`;
  return `<section class="ral-section" id="compare" aria-labelledby="compare-title">
<h2 id="compare-title">Compare agents</h2>
<p>Two strategies, each run once on the same ${s.all.cases} cases, with the same budget and the same evaluator. Both are deterministic rules written for this lab; neither is a language model. The suite is separate from the tutorial case and was specified before any result was computed.</p>
<div class="ral-scroll"><table class="ral-table"><caption>Strategies</caption><thead><tr><th scope="col">Strategy</th><th scope="col">Type</th><th scope="col">Version</th><th scope="col">Observes</th><th scope="col">Budget</th><th scope="col">Sample</th></tr></thead><tbody>${spec.strategies.map((sid) => { const run = sx.cases.find((c) => !c.strategies[sid].missing); const st = STRATEGIES[sid]; return `<tr><th scope="row">${esc(st.label)}</th><td>${st.type}</td><td>1.0.0</td><td>${esc(st.observes)}</td><td>${spec.caps.attempts} attempts, ${spec.caps.forceN.join(' to ')} N, no repeats</td><td>${s.all[sid].runs} cases${run ? '' : ''}</td></tr>`; }).join('')}</tbody></table></div>
<h3>Suite ${esc(spec.id)} ${esc(spec.version)}</h3>
<p>Seed ${spec.seed}. ${spec.strata.map((x) => `${x.count} cases with friction ${x.friction[0]} to ${x.friction[1]}`).join(', ')}; mass ${spec.sampling.massKg[0]} to ${spec.sampling.massKg[1]} kg (three decimals), grasp offset ${spec.sampling.offsetMm[0]} to ${spec.sampling.offsetMm[1]} mm (whole). ${esc(spec.acceptance.replace(/^lab rule/, "Lab rule"))}. A separate sweep of all 16 forces per case decides which cases can be held at all; its answers never reach a strategy.</p>
<div class="ral-scroll"><table class="ral-table"><caption>Results by feasibility (from the sweep)</caption><thead><tr><th scope="col" rowspan="2">Cases</th><th scope="col" rowspan="2">n</th>${spec.strategies.map((sid) => `<th scope="colgroup" colspan="4">${esc(STRATEGIES[sid].label)}</th>`).join('')}</tr><tr>${spec.strategies.map(() => '<th scope="col">Held</th><th scope="col">Attempts</th><th scope="col">Failed attempts</th><th scope="col">At lowest feasible force</th>').join('')}</tr></thead><tbody>${groupRow('Feasible', s.feasible)}${groupRow('Infeasible', s.infeasible)}${groupRow('All', s.all)}</tbody></table></div>
<p>On the ${s.feasible.cases} feasible cases, interval search held every time and fixed 10 N held ${s.feasible[A].successes}. Interval search spends more attempts: ${s.all[B].attempts} against ${s.all[A].attempts}. Neither reliably finds the lowest feasible force; interval search lands on it in ${s.feasible[B].atLowestFeasible} of ${s.feasible.cases}. On the ${s.infeasible.cases} infeasible cases nothing from 1 to 16 N holds, so both fail, as they must. Incomplete pairs: ${s.incompletePairs.length ? esc(s.incompletePairs.join(', ')) : 'none'}. Cases where more force did not always keep the hold: ${s.nonMonotone.length ? esc(s.nonMonotone.join(', ')) : 'none in this suite'}, so here interval search is consistent with the sweep; that is not a proof for other cases.</p>
<details><summary>Every case, with paired differences</summary>
<div class="ral-scroll"><table class="ral-table ral-dense"><caption>Gap is the best successful force minus the lowest feasible force, in N. Difference is interval minus fixed best force, when both held.</caption><thead><tr><th scope="col">Case</th><th scope="col">Friction band</th><th scope="col">Mass kg</th><th scope="col">Offset mm</th><th scope="col">Friction</th><th scope="col">Lowest feasible</th>${spec.strategies.map((sid) => `<th scope="col">${esc(STRATEGIES[sid].label)} forces</th><th scope="col">Held</th><th scope="col">Gap</th>`).join('')}<th scope="col">Difference</th></tr></thead><tbody>${sx.cases.map(caseRow).join('')}</tbody></table></div></details>
<p class="ral-meta">Engine: ${esc(sx.engine.build)}. Results file: <a href="/simulators/assets/robot-agent-lab/fixtures/grip-suite-v1.json">grip-suite-v1.json</a>, recomputed by <code>node --no-warnings tools/robot-agent-lab.mjs --check --suite</code>. Wall times are not stored; cost and tokens do not apply to rules and are not estimated.</p>
<div class="ral-live" data-ral-compare-live hidden></div>
</section>`;
}

// ---- Task B: G1 delivery inspection ----
const m3 = (v) => (v === null || v === undefined ? 'not reached' : `${Number(v).toFixed(3)} m`);
const sec = (v) => (v === null || v === undefined ? 'not reached' : `${Number(v).toFixed(3)} s`);
const deg = (v) => `${Number(v).toFixed(1)}°`;
const REQUEST_LABEL = { release: 'Release', 'final-pose': 'Final pose', footprint: 'Footprint measurement', stability: 'Stability measurement' };
export function evidenceText(request, e) {
  if (request === 'pickup') return `Peak rise ${m3(e.peakRiseM)} at ${sec(e.peakRiseAtS)}; longest hold above 0.3 m ${sec(e.longestHoldAbove30cmS)}; hand contact ${e.handContactSeen ? 'seen' : 'not seen'}; fall ${e.fallAtS === null ? 'none' : `at ${sec(e.fallAtS)}`}; torque caps ${e.torqueCapExceeded.length ? 'exceeded' : 'respected'}.`;
  if (request === 'release') return `Hands released at ${sec(e.releaseAtS)} (hold reached at ${sec(e.holdReachedAtS)}); box tilt at release ${e.tiltAtReleaseDeg === null ? 'not reached' : deg(e.tiltAtReleaseDeg)}; carried ${m3(e.transportM)}.`;
  if (request === 'final-pose') return `Box centre at the last step (${e.boxPositionM.map((v) => v.toFixed(3)).join(', ')}) m; tilt ${deg(e.tiltDeg)}; hand contact ${e.handContact ? 'yes' : 'no'}.`;
  if (request === 'footprint') return `${e.sampled}: smallest margin ${e.smallestMarginM.toFixed(4)} m at ${e.smallestMarginAtS.toFixed(2)} s (negative means a corner is outside the zone); margin at the end ${e.marginAtEndM.toFixed(4)} m.`;
  return `${e.sampled}: max tilt ${deg(e.maxTiltDeg)}, max linear speed ${e.maxLinearSpeedMps.toFixed(4)} m/s, max angular speed ${e.maxAngularSpeedRadps.toFixed(4)} rad/s, highest lowest corner ${e.maxLowestCornerM.toFixed(4)} m; floor contact in ${e.floorContactSamples} samples, hand contact in ${e.handContactSamples}.`;
}
const CLASS_MARK = { 'correct acceptance': '✓', 'correct rejection': '✓', 'false acceptance': '✗', 'false rejection': '✗', unresolved: '?' };
export function renderInspection(ep, { caption } = {}) {
  const rows = ep.attempts.map((a, k) => `<tr><th scope="row">${k + 1}</th><td>${esc(REQUEST_LABEL[a.action.request])}</td><td>${esc(evidenceText(a.action.request, a.measurements.evidence))}</td></tr>`).join('');
  const o = ep.outcome, truth = ep.revealed;
  return `<div class="ral-scroll"><table class="ral-table"><caption>${esc(caption ?? ep.actor.name)}</caption><thead><tr><th scope="col">Step</th><th scope="col">Decision</th><th scope="col">Evidence revealed</th></tr></thead><tbody><tr><th scope="row">0</th><td>Start</td><td>${esc(evidenceText('pickup', ep.task.params.pickup))}</td></tr>${rows}<tr><th scope="row">Report</th><td><strong>${esc(o.decision)}</strong></td><td>Graded after the report by the full-step evaluator: ${truth.delivered ? 'delivered' : `not delivered (${truth.reasons.map((r) => `${r.stage} ${r.criterion} at ${r.time} s`).join('; ')})`}. <span class="${o.classification.startsWith('correct') ? 'ral-pass' : 'ral-fail'}">${CLASS_MARK[o.classification]} ${esc(o.classification)}</span></td></tr></tbody></table></div>
<p class="ral-meta">${actorLine(ep.actor)}. ${o.requestsUsed} of ${ep.budget.attempts} evidence requests used. Episode <code>${esc(ep.id)}</code>.</p>`;
}
function topView(cases) {
  const o = cases.cases.original.evidence.view, sh = cases.cases.shifted.evidence.view;
  const pts = [...o.path.map(([, x, y]) => [x, y]), ...o.footprintEnd, [o.zone.minX, o.zone.minY], [o.zone.maxX, o.zone.maxY], [sh.zone.minX, sh.zone.minY], [sh.zone.maxX, sh.zone.maxY]];
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
  const pad = 0.12, x0 = Math.min(...xs) - pad, x1 = Math.max(...xs) + pad, y0 = Math.min(...ys) - pad, y1 = Math.max(...ys) + pad;
  const W = 640, H = Math.round(W * (y1 - y0) / (x1 - x0));
  const X = (x) => ((x - x0) / (x1 - x0) * W).toFixed(1), Y = (y) => ((y1 - y) / (y1 - y0) * H).toFixed(1);
  const rect = (z, cls, label, dy) => `<rect class="${cls}" x="${X(z.minX)}" y="${Y(z.maxY)}" width="${(+X(z.maxX) - +X(z.minX)).toFixed(1)}" height="${(+Y(z.minY) - +Y(z.maxY)).toFixed(1)}"/><text x="${X(z.minX)}" y="${(+Y(z.maxY) + dy).toFixed(1)}" class="ral-svg-label">${label}</text>`;
  const hull = [0, 2, 6, 4].map((i) => o.footprintEnd[i]);
  return `<figure class="ral-figure"><svg viewBox="0 0 ${W} ${H}" role="img" aria-labelledby="g1-top-title g1-top-desc" class="ral-topview"><title id="g1-top-title">Top view of the paired G1 runs</title><desc id="g1-top-desc">The box path from pickup to release is the same in both runs. Its final footprint sits inside the default zone (dashed) and partly outside the zone moved to x = -0.85 m (dotted).</desc>
${rect(o.zone, 'ral-zone-a', 'Default zone', -6)}${rect(sh.zone, 'ral-zone-b', 'Zone at x = -0.85 m', 16)}
<polyline class="ral-path" points="${o.path.map(([, x, y]) => `${X(x)},${Y(y)}`).join(' ')}"/><circle class="ral-start" cx="${X(o.start[0])}" cy="${Y(o.start[1])}" r="5"/><text class="ral-svg-label" x="${(+X(o.start[0]) + 8).toFixed(1)}" y="${(+Y(o.start[1]) - 8).toFixed(1)}">Start</text>
<polygon class="ral-footprint" points="${hull.map(([x, y]) => `${X(x)},${Y(y)}`).join(' ')}"/><text class="ral-svg-label" x="${X(Math.min(...hull.map((p) => p[0])))}" y="${(+Y(Math.min(...hull.map((p) => p[1]))) + 16).toFixed(1)}">Final footprint (both runs)</text></svg>
<figcaption>World X to the right, Y up, metres; ${o.path.length} path samples at 10 Hz. The two runs have identical traces (${esc(cases.cases.original.evidence.traceDigest)}); only the zone used to grade them differs.</figcaption></figure>`;
}
function deliverySection(cases, dec) {
  const { original: o, shifted: sh } = cases.cases;
  const inZ = (c) => c.outcome.delivery.criteria.inZone;
  const crit = (c) => Object.entries(c.outcome.delivery.criteria).map(([k, v]) => `${esc(v.label ?? k)} ${v.passed ? '✓' : '✗'}`).join(', ');
  const b = dec.batch, cls = ['correct acceptance', 'false acceptance', 'correct rejection', 'false rejection', 'unresolved'];
  const batchBlock = b ? `<h3>The 100-run acceptance batch</h3>
<p>Before quoting it, the stored batch (seed ${b.source.of.seed}, Humanoid Skills code ${esc(cases.provenance.codeSha256.slice(0, 8))}) was validated against its seeded inputs, provenance and digest: ${b.source.of.counts.scored} scored runs, ${b.source.of.counts.pickupPassed} pickups and ${b.source.of.counts.delivered} deliveries. All ${b.recomputed.rows} runs were then repeated from scratch to collect the inspection evidence; ${b.recomputed.mismatches.length ? `${b.recomputed.mismatches.length} differed from the stored rows` : 'every fresh outcome matched its stored row'}. Both rules then inspected every run.</p>
<div class="ral-scroll"><table class="ral-table"><caption>Inspection outcomes over ${b.rows.filter((r) => r.taskId).length} recorded runs, graded by the full-step evaluator</caption><thead><tr><th scope="col">Rule</th>${cls.map((c) => `<th scope="col">${esc(c[0].toUpperCase() + c.slice(1))}</th>`).join('')}</tr></thead><tbody>${[['pickupOnly', 'Pickup-only rule'], ['evidenceAware', 'Evidence-aware rule']].map(([k, label]) => `<tr><th scope="row">${label}</th>${cls.map((c) => `<td>${b.counts[k][c]}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
<p>The pickup-only rule accepts every run that picked the box up, so each pickup that was not delivered becomes a false acceptance. These are errors of a two-line rule on recorded runs; no language model made any of these decisions. The evidence-aware rule reads 50 Hz samples while the grader checks every 1 ms step, so near a threshold the two can disagree; the table shows how often that happened here.</p>` : '<p>The 100-run batch inspection is not available in this build.</p>';
  return `<section class="ral-section" id="delivery" aria-labelledby="delivery-title">
<h2 id="delivery-title">G1 delivery check: inspect, do not steer</h2>
<p>A second task on a different engine. The unchanged Humanoid Skills G1 policy carries a box in a fresh MuJoCo run; nobody steers it. The inspector sees the pickup measurements, may reveal the release, the final pose and then two window measurements (footprint and stability), and must report accept, reject or unresolved. The verdict comes from the full-step evaluator only after the report. Observations carry measurements, never pass flags.</p>
<h3>Same run, two zones</h3>
<p>Inputs: box offset ${o.inputs.offsetXcm} cm in X and ${o.inputs.offsetYcm} cm in Y, ${o.inputs.massKg} kg, friction ${o.inputs.friction}. Default zone centred at (${o.target.centerXm}, ${o.target.centerYm}) m against the same zone moved to x = ${sh.target.centerXm} m; half widths ${o.target.halfWidthXm} m, tilt tolerance ${o.target.tiltToleranceDeg}°, final ${o.target.dwellS} s. Both runs pick the box up and end upright. Only the original passes: with the moved zone the footprint margin is ${inZ(sh).value.toFixed(4)} m from ${inZ(sh).windowStartS} s. The zone changes the test, not the policy.</p>
${topView(cases)}
<div class="ral-scroll"><table class="ral-table"><caption>Fresh MuJoCo runs, every 1 ms step graded</caption><thead><tr><th scope="col">Zone</th><th scope="col">Pickup</th><th scope="col">Final tilt</th><th scope="col">Footprint margin</th><th scope="col">Delivery criteria</th><th scope="col">Delivered</th></tr></thead><tbody>${[['Default', o], ['x = -0.85 m', sh]].map(([l, c]) => `<tr><th scope="row">${l}</th><td>${c.outcome.pickup.passed ? '✓ passed' : '✗ failed'}</td><td>${deg(c.outcome.final.tiltDeg)}</td><td>${inZ(c).value !== undefined ? `${inZ(c).value.toFixed(4)} m from ${inZ(c).time} s` : esc(inZ(c).evidence)}</td><td>${crit(c)}</td><td>${c.outcome.delivery.passed ? '<span class="ral-pass">✓ Delivered</span>' : '<span class="ral-fail">✗ Not delivered</span>'}</td></tr>`).join('')}</tbody></table></div>
<h3>Two inspectors on the pair</h3>
<p>Both are deterministic rules written for this lab, not language models. The pickup-only rule accepts whenever the pickup thresholds are met and asks for nothing else. The evidence-aware rule reveals evidence in order and rejects at the first item that breaks a delivery threshold.</p>
${renderInspection(dec.paired.shifted.episodes.pickupOnly, { caption: 'Pickup-only rule · zone at x = -0.85 m' })}
${renderInspection(dec.paired.shifted.episodes.evidenceAware, { caption: 'Evidence-aware rule · zone at x = -0.85 m' })}
<details><summary>The same rules on the default zone</summary>
${renderInspection(dec.paired.original.episodes.pickupOnly, { caption: 'Pickup-only rule · default zone' })}
${renderInspection(dec.paired.original.episodes.evidenceAware, { caption: 'Evidence-aware rule · default zone' })}</details>
${batchBlock}
<div class="ral-live" data-ral-delivery-live hidden></div>
<p class="ral-meta">Engine: ${esc(cases.provenance.engineBuild)}, ${cases.provenance.timestepS * 1000} ms steps, ${cases.provenance.durationS} s per run. Runs: <a href="/simulators/assets/robot-agent-lab/fixtures/g1-delivery.json">g1-delivery.json</a>; decisions: <a href="/simulators/assets/robot-agent-lab/fixtures/g1-decisions.json">g1-decisions.json</a>. Recompute with <code>node --no-warnings tools/robot-agent-lab-g1.mjs paired --check</code> (about a minute) and <code>node --no-warnings tools/robot-agent-lab-tasks.mjs --check</code>. The policy and the grader are those of the <a href="/simulators/labs/humanoid-skills/">Humanoid Skills lab</a>.</p>
</section>`;
}

// ---- Task C: palletizing dispatch ----
const counts = (m) => `${m.completed} completed, ${m.inTransit} in transit, ${m.waitingAtPosition} waiting at the position, ${m.delivered} delivered`;
export function renderDispatchEpisode(ep, { caption } = {}) {
  return `<div class="ral-scroll"><table class="ral-table"><caption>${esc(caption ?? ep.actor.name)}</caption><thead><tr><th scope="col">Attempt</th><th scope="col">AMR cycle</th><th scope="col">Pallets at 120 s</th><th scope="col">Blocked</th><th scope="col">Verdict</th></tr></thead><tbody>${ep.attempts.map((a, k) => `<tr><th scope="row">${k + 1}</th><td>${a.action.amrCycleS} s</td><td>${esc(counts(a.measurements))}</td><td>${a.measurements.blockedS} s${a.measurements.firstBlockedAtS === null ? '' : ` from ${a.measurements.firstBlockedAtS} s`}</td><td><span class="${a.verdict.pass ? 'ral-pass' : 'ral-fail'}">${a.verdict.pass ? '✓ Met' : '✗ Not met'}</span></td></tr>`).join('')}</tbody></table></div>
<p class="ral-meta">${actorLine(ep.actor)}. ${ep.outcome.success ? `Met the target on attempt ${ep.outcome.firstSuccessAttempt}.` : `Did not meet the target in ${ep.outcome.attemptsUsed} attempt${ep.outcome.attemptsUsed === 1 ? '' : 's'}.`} Episode <code>${esc(ep.id)}</code>.</p>`;
}
function dispatchSection(dx) {
  const t = dx.task, pass = dx.sweep.filter((r) => r.pass).map((r) => r.amrCycleS);
  const first = dx.sweep.find((r) => r.amrCycleS === pass.at(-1) + 1);
  const edge = dx.sweep.filter((r) => r.eventAt120).map((r) => r.amrCycleS);
  return `<section class="ral-section" id="dispatch" aria-labelledby="dispatch-title">
<h2 id="dispatch-title">Pallet dispatch: choose the AMR cycle</h2>
<p>A third task on the <a href="/simulators/labs/palletizing-flow/">Palletizing flow</a> model, an illustrative process with invented timings: one loading position, one AMR, ${t.params.boxesPerPallet} boxes per pallet, ${t.params.horizonS} s in one-second steps. A full pallet leaves when the AMR is back; it reaches dispatch after 70% of the AMR round trip, rounded up. No robot dynamics.</p>
<div class="ral-scroll"><table class="ral-table"><caption>Three settings from the Palletizing flow lab</caption><thead><tr><th scope="col">Setting</th><th scope="col">Stacking</th><th scope="col">AMR cycle</th><th scope="col">Completed</th><th scope="col">In transit</th><th scope="col">Waiting</th><th scope="col">Delivered</th><th scope="col">Blocked</th></tr></thead><tbody>${dx.presets.map((p) => `<tr><th scope="row">${esc(p.label)}</th><td>${p.secondsPerBox} s per box</td><td>${p.amrCycleS} s</td><td>${p.measurements.completed}</td><td>${p.measurements.inTransit}</td><td>${p.measurements.waitingAtPosition}</td><td>${p.measurements.delivered}</td><td>${p.measurements.blockedS} s</td></tr>`).join('')}</tbody></table></div>
<p>Faster stacking completes more pallets but none more reach dispatch: a completed pallet is not a delivery. Completed equals delivered plus in transit plus waiting, at every setting.</p>
<h3>The scored task</h3>
<p>${esc(t.acceptance.rule)} Stacking stays at ${t.params.secondsPerBox} s per box; the actor chooses a whole AMR cycle from ${t.actionSpace.fields[0].min} to ${t.actionSpace.fields[0].max} s, ${t.budget.attempts} attempts, each a fresh run. Every result is checked against an independent event count that schedules each pallet's completion, pickup and arrival without stepping seconds, and counts events at exactly 120 s.</p>
${renderDispatchEpisode(dx.episodes.fixed, { caption: 'Fixed baseline' })}
${renderDispatchEpisode(dx.episodes.queue, { caption: 'Queue-observation rule' })}
<details><summary>Every AMR cycle (answers)</summary><p>The target is met from ${pass[0]} to ${pass.at(-1)} s. At ${first.amrCycleS} s a full pallet already waits ${first.blockedS} s. Cycles with an event exactly at 120 s: ${edge.join(', ')} s.</p>
<div class="ral-scroll"><table class="ral-table ral-dense"><thead><tr><th scope="col">AMR cycle</th><th scope="col">Completed</th><th scope="col">In transit</th><th scope="col">Waiting</th><th scope="col">Delivered</th><th scope="col">Blocked</th><th scope="col">Verdict</th></tr></thead><tbody>${dx.sweep.map((r) => `<tr><th scope="row">${r.amrCycleS} s</th><td>${r.completed}</td><td>${r.inTransit}</td><td>${r.waitingAtPosition}</td><td>${r.delivered}</td><td>${r.blockedS} s</td><td>${r.pass ? '✓ Met' : '✗'}</td></tr>`).join('')}</tbody></table></div></details>
<div class="ral-live" data-ral-dispatch-live hidden></div>
<p class="ral-meta">Model: ${esc(dx.engine.build)}. Results: <a href="/simulators/assets/robot-agent-lab/fixtures/dispatch-reference.json">dispatch-reference.json</a>, recomputed by <code>node --no-warnings tools/robot-agent-lab-tasks.mjs --check</code>. Timings are invented; this says nothing about a real line's throughput.</p>
</section>`;
}

function createSection() {
  return `<section class="ral-section" id="create" aria-labelledby="create-title">
<h2 id="create-title">Create a task</h2>
<p>A constrained editor for the grip template: cube mass, grasp offset, friction (fixed or drawn from a seed and hidden), force range, attempts and the acceptance rule. Every value is checked against its unit and range. The task gets a revision id from its content: change any rule or input and it becomes a new revision, and results for the old one are marked stale. No code is accepted or run.</p>
<div class="ral-live" data-ral-create-live hidden></div>
<p class="ral-js-only">The editor needs JavaScript.</p>
</section>`;
}

function evaluateSection(fx) {
  return `<section class="ral-section" id="evaluate" aria-labelledby="evaluate-title">
<h2 id="evaluate-title">Evaluate a deployment</h2>
<p>Turn a simulated test into the questions a supplier must answer with the real gripper: purpose, configuration, trials, denominators, failures, measurement procedure, limits and physical pilot questions. The brief is generated in your browser from the results on screen, in English, as plain text and as structured JSON.</p>
<div class="ral-live" data-ral-evaluate-live hidden></div>
<p>To plan a pilot, open the <a href="/deployment-planner/">Deployment Planner guide</a> or your <a href="/planner/">Planner</a> and paste the brief where you keep the case's requirements. Nothing is sent to Planner from this page. For how results are read and when they are not comparable, see the <a href="/benchmarks/#atlas-method">Benchmarks method</a>; this lab does not write to the benchmark catalogue.</p>
</section>`;
}

function bridgeSection() {
  return `<section class="ral-section" id="bridge" aria-labelledby="bridge-title">
<h2 id="bridge-title">Offline bridge for your own agent</h2>
<p>Run an episode from your own program, offline, through JSON lines on standard input and output. Four operations: <code>start</code>, <code>observe</code>, <code>act</code> and <code>finish</code>. Actions are whole-newton forces only. The bridge accepts no code, shell input, model endpoint, upload or robot connection, and makes no network call. Observations never include the hidden friction, the seed or the task id; the episode file reveals them at the end. Limits: one episode per process, 40 messages, 4 KB per line.</p>
<pre><code>printf '%s\n' \
 '{"op":"start","task":"grip","case":"hidden","actor":{"type":"rule","name":"My rule","version":"1"}}' \
 '{"op":"act","index":0,"action":{"forceN":12}}' \
 '{"op":"finish"}' \
 | node --no-warnings tools/robot-agent-bridge.mjs --out episode.json
node --no-warnings tools/robot-agent-bridge.mjs verify episode.json
node --no-warnings tools/robot-agent-bridge.mjs compare a.json --vs b.json</code></pre>
<p>Import verifies size (2 MB), schema, versions, task revision and engine build, then recomputes every attempt; a recorded verdict that disagrees is replaced. An actor's name and type are self-reported unless you can verify them yourself. Do not put prompts, credentials, personal data or reasoning in an actor's fields; the import rejects the common ones.</p>
</section>`;
}

export function renderStatic() {
  const fx = gripFixture();
  return [watchSection(fx, claudeEpisode()), compareSection(suiteFixture()), deliverySection(g1Cases(), g1Decisions()), dispatchSection(dispatchFixture()), createSection(), evaluateSection(fx), bridgeSection(), methodSection(fx)].join('\n');
}
