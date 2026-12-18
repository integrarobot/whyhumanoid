// Static results for the Humanoid Skills Lab (WH-HSL-20261218): readable without JavaScript or WebGL.
// Everything comes from the sealed five-position preset; the zone and footprints use the same core functions
// that score the runs, so the drawing cannot disagree with the result.
import { readFileSync } from 'node:fs';
import * as core from '../simulators/assets/humanoid-skills-core.js';

const root = new URL('../', import.meta.url);
const PRESET = 'simulators/assets/humanoid-skills/preset-x-offsets.json';
const PROVENANCE = 'simulators/assets/humanoid-skills/provenance.json';
// Categorical dark-surface slots 1-5, validated against #101214 (adjacent CVD ΔE ≥ 8.4); every series is also
// labelled directly and listed in the table.
const COLOURS = ['#3987e5', '#d95926', '#199e70', '#c98500', '#d55181'];
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const num = (v, d) => (Number.isFinite(v) ? v.toFixed(d) : '—');
const signedCm = (x) => `${x > 0 ? '+' : x < 0 ? '−' : ''}${Math.abs(x)} cm`;

function hull(points) {
  const pts = points.map((p) => [...p]).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lower = [], upper = [];
  for (const q of pts) { while (lower.length >= 2 && cross(lower.at(-2), lower.at(-1), q) <= 0) lower.pop(); lower.push(q); }
  for (const q of pts.reverse()) { while (upper.length >= 2 && cross(upper.at(-2), upper.at(-1), q) <= 0) upper.pop(); upper.push(q); }
  return lower.slice(0, -1).concat(upper.slice(0, -1));
}

export function loadPreset() {
  const text = readFileSync(new URL(PRESET, root), 'utf8');
  const preset = JSON.parse(text);
  const p = JSON.parse(readFileSync(new URL(PROVENANCE, root), 'utf8'));
  const expected = { modelSha256: p.modelSha256, policySha256: p.policySha256, engineSha256: p.engineSha256, codeSha256: p.codeSha256, engineVersion: core.ENGINE_VERSION };
  if (preset.runs?.length !== 5) throw new Error('Humanoid skills preset: five runs expected.');
  for (const run of preset.runs) core.readExport(run, { provenance: expected });
  return { preset, provenance: p };
}

function rows(preset) {
  return preset.runs.map((r, i) => {
    const o = r.run.outcome, tr = r.trace, last = tr.box.length - 1;
    const finalFootprint = core.footprint(tr.box[last], tr.boxQuat[last]);
    const failed = o.reasons.map((x) => x.criterion);
    return { i, x: r.run.inputs.offsetXcm, colour: COLOURS[i], o, tr, finalFootprint, failed, zone: core.footprintInZone(finalFootprint, o.target) };
  });
}

function tiltChart(rs) {
  const W = 720, H = 300, L = 48, R = 70, T = 16, B = 40, w = W - L - R, h = H - T - B;
  const x = (t) => L + (t / 9.9) * w, y = (deg) => T + h - (Math.min(90, deg) / 90) * h;
  const grid = [0, 30, 60, 90].map((d) => `<line x1="${L}" x2="${L + w}" y1="${y(d)}" y2="${y(d)}" stroke="#2b2e33" stroke-width="1"/><text x="${L - 6}" y="${y(d) + 4}" text-anchor="end" fill="#a8a29a" font-size="11">${d}°</text>`).join('');
  const ticks = [0, 2, 4, 6, 8].map((t) => `<text x="${x(t)}" y="${T + h + 16}" text-anchor="middle" fill="#a8a29a" font-size="11">${t} s</text>`).join('');
  const tol = rs[0].o.target.tiltToleranceDeg;
  const tolLine = `<line x1="${L}" x2="${L + w}" y1="${y(tol)}" y2="${y(tol)}" stroke="#a8a29a" stroke-dasharray="4 4" stroke-width="1"/><text x="${L + 4}" y="${y(tol) - 4}" fill="#a8a29a" font-size="11">Tilt tolerance ${tol}°</text>`;
  // Direct labels at the right edge, nudged apart so they never overlap.
  const ends = rs.map((r) => ({ r, yy: y(core.tiltDeg(r.tr.boxQuat.at(-1))) })).sort((a, b) => a.yy - b.yy);
  for (let k = 1; k < ends.length; k++) if (ends[k].yy - ends[k - 1].yy < 13) ends[k].yy = ends[k - 1].yy + 13;
  const lines = rs.map((r) => {
    const d = r.tr.t.map((t, k) => `${k ? 'L' : 'M'}${x(t).toFixed(1)},${y(core.tiltDeg(r.tr.boxQuat[k])).toFixed(1)}`).join('');
    const rel = r.o.transport.releaseAtS;
    const mark = rel == null ? '' : `<circle cx="${x(rel).toFixed(1)}" cy="${y(r.o.transport.tiltAtReleaseDeg).toFixed(1)}" r="4" fill="${r.colour}" stroke="#101214" stroke-width="2"><title>X ${esc(signedCm(r.x))}: release at ${num(rel, 2)} s, tilt ${num(r.o.transport.tiltAtReleaseDeg, 1)}°</title></circle>`;
    return `<path d="${d}" fill="none" stroke="${r.colour}" stroke-width="2" stroke-linejoin="round"><title>X ${esc(signedCm(r.x))}</title></path>${mark}`;
  }).join('');
  const labels = ends.map(({ r, yy }) => `<text x="${L + w + 6}" y="${(yy + 4).toFixed(1)}" fill="#ddd6cc" font-size="11"><tspan fill="${r.colour}">■</tspan> X ${esc(signedCm(r.x))}</text>`).join('');
  return `<figure><svg viewBox="0 0 ${W} ${H}" role="img" aria-labelledby="hsl-tilt-title"><title id="hsl-tilt-title">Box tilt over time for the five recorded starting positions; dots mark the hand release.</title>${grid}${ticks}${tolLine}${lines}${labels}</svg>
<figcaption>Box tilt from the recorded 50 Hz traces; a dot marks the release. Tilt is the angle between the box's up axis and vertical. The table above lists the same values.</figcaption></figure>`;
}

function topView(rs) {
  const t = rs[0].o.target, z = core.zoneRect(t);
  const pts = rs.flatMap((r) => r.finalFootprint).concat([[z.minX, z.minY], [z.maxX, z.maxY]]);
  const minX = Math.min(...pts.map((p) => p[0])) - 0.08, maxX = Math.max(...pts.map((p) => p[0])) + 0.08;
  const minY = Math.min(...pts.map((p) => p[1])) - 0.08, maxY = Math.max(...pts.map((p) => p[1])) + 0.08;
  const W = 720, s = Math.min((W - 140) / (maxX - minX), 420 / (maxY - minY)), H = Math.round((maxY - minY) * s) + 30;
  const X = (v) => 10 + (v - minX) * s, Y = (v) => 10 + (maxY - v) * s; // world +Y up the page
  const zone = `<rect x="${X(z.minX).toFixed(1)}" y="${Y(z.maxY).toFixed(1)}" width="${((z.maxX - z.minX) * s).toFixed(1)}" height="${((z.maxY - z.minY) * s).toFixed(1)}" fill="none" stroke="#e6b578" stroke-width="2" stroke-dasharray="6 4"/><text x="${X(z.minX).toFixed(1)}" y="${(Y(z.maxY) - 5).toFixed(1)}" fill="#e6b578" font-size="11">Target zone</text>`;
  const shapes = rs.map((r) => {
    const h = hull(r.finalFootprint), c = r.finalFootprint.reduce((a, p) => [a[0] + p[0] / 8, a[1] + p[1] / 8], [0, 0]);
    return `<polygon points="${h.map(([a, b]) => `${X(a).toFixed(1)},${Y(b).toFixed(1)}`).join(' ')}" fill="${r.colour}" fill-opacity=".25" stroke="${r.colour}" stroke-width="2"><title>X ${esc(signedCm(r.x))}: final footprint, ${r.zone.inside ? 'inside' : 'outside'} the zone (margin ${num(r.zone.marginM, 3)} m)</title></polygon><text x="${(X(c[0]) + 4).toFixed(1)}" y="${(Y(c[1]) - 4).toFixed(1)}" fill="#ddd6cc" font-size="11">X ${esc(signedCm(r.x))}</text>`;
  }).join('');
  return `<figure><svg viewBox="0 0 ${W} ${H}" role="img" aria-labelledby="hsl-top-title"><title id="hsl-top-title">Top view of the final box footprints and the target zone.</title>${zone}${shapes}</svg>
<figcaption>Top view at the end of each run (world X to the right, Y up). Each outline is the box's eight corners projected on the floor, the same footprint the delivery criterion checks.</figcaption></figure>`;
}

export function renderStaticResults() {
  const { preset, provenance } = loadPreset();
  const rs = rows(preset);
  const t = rs[0].o.target;
  const yes = (v) => (v ? 'yes' : 'no');
  const body = rs.map((r) => `<tr><th scope="row"><span style="color:${r.colour}" aria-hidden="true">■</span> ${esc(signedCm(r.x))}</th><td>${num(r.o.pickup.criteria.liftOver30cm.value * 100, 1)} cm</td><td>${num(r.o.pickup.criteria.holdOver30cmFor2s.value, 2)} s</td><td>${yes(r.o.pickup.passed)}</td><td>${num(r.o.transport.releaseAtS, 2)} s</td><td>${num(r.o.transport.tiltAtReleaseDeg, 1)}°</td><td>${num(r.o.final.tiltDeg, 1)}°</td><td>${num(r.zone.marginM, 3)} m</td><td>${r.o.delivery.evaluated ? yes(r.o.delivery.passed) : 'not evaluated'}</td><td>${esc(r.failed.join(', ') || 'none')}</td></tr>`).join('');
  return `<section class="hsl-static" id="recorded-results" aria-labelledby="hsl-static-title">
<h2 id="hsl-static-title">Recorded results: five starting positions</h2>
<p>Each row is one full MuJoCo run of 9,900 steps with the box moved along X from its default position; mass ${esc(preset.runs[0].run.inputs.massKg)} kg, friction ${esc(preset.runs[0].run.inputs.friction)}, Y offset 0. Pickup and delivery are scored separately. The target zone is centred at (${t.centerXm}, ${t.centerYm}) m with half widths ${t.halfWidthXm} × ${t.halfWidthYm} m; delivery requires the whole footprint inside it, tilt at most ${t.tiltToleranceDeg}° and a settled box for the final ${t.dwellS} s.</p>
<div class="hsl-table-wrap"><table class="hsl-table"><caption>Five recorded runs (generated by <code>ops/simulators/humanoid-skills/run.mjs preset</code>)</caption>
<thead><tr><th scope="col">Box X offset</th><th scope="col">Peak rise</th><th scope="col">Held above 0.30 m</th><th scope="col">Pickup</th><th scope="col">Release</th><th scope="col">Tilt at release</th><th scope="col">Final tilt</th><th scope="col">Zone margin</th><th scope="col">Delivered</th><th scope="col">Failed criteria</th></tr></thead>
<tbody>${body}</tbody></table></div>
${tiltChart(rs)}
${topView(rs)}
<p class="hsl-small">Model ${esc(provenance.modelSha256.slice(0, 12))}…, policy ${esc(provenance.policySha256.slice(0, 12))}…, engine ${esc(provenance.engineSha256.slice(0, 12))}… (MuJoCo ${esc(core.ENGINE_VERSION)}), code ${esc(provenance.codeSha256.slice(0, 12))}…, scoring ${esc(core.CORE_VERSION)}. A negative zone margin means part of the footprint is outside. These are simulated results of one research policy, not a measure of industrial reliability or safety.</p>
</section>`;
}
