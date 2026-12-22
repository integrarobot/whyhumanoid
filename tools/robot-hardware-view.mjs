// Internal hardware on humanoid robot pages (Javier, 1 Dec 2026): the published Robot Hardware Facts of one robot
// (data/robots/hardware-facts.json, tools/export-robot-hardware.mjs), grouped by subsystem, each with its version,
// configuration, evidence, source and limits, and the robot's documented Components relations (#components) in the same
// section. Every robot page has the section: a robot without facts says so and points to Components. Plain HTML,
// readable without JavaScript; layout in assets/robot-hardware.css.

import { CONFIGURATION_KINDS, EVIDENCE_TYPES, FACT_STATUSES, HARDWARE_ASPECTS } from '../server/src/robots/hardware-facts.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const day = (s) => { const [y, m, d] = String(s ?? '').split('-').map(Number); return d ? `${d} ${MONTHS[m - 1]} ${y}` : m ? `${MONTHS[m - 1]} ${y}` : y ? String(y) : ''; };
const host = (u) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; } };

function factHtml(f, componentPath) {
  const part = f.named_part
    ? (f.component_id && componentPath(f.component_id)
      ? `<a href="${esc(componentPath(f.component_id))}">${esc(f.named_part)}</a> <span class="hw-dim">in Components</span>`
      : `${esc(f.named_part)} <span class="hw-dim">as the source names it; not a Components product</span>`)
    : '';
  const rows = [
    ['Robot version', f.robot_version ? esc(f.robot_version) : '<span class="hw-na">Not stated</span>'],
    ['Configuration', esc(CONFIGURATION_KINDS[f.configuration_kind] ?? f.configuration_kind)],
    ...(part ? [['Part', part]] : []),
    ['Evidence', f.fact_status === 'documented' ? esc(EVIDENCE_TYPES[f.evidence_type] ?? '') : `<span class="hw-na">${esc(FACT_STATUSES[f.fact_status])}</span>`],
    ['Limits', esc(f.limitations)],
  ];
  return `<li class="hw-fact hw-${esc(f.fact_status)}" id="${esc(f.fact_id)}">
<p class="hw-claim"><span class="hw-aspect">${esc(HARDWARE_ASPECTS[f.hardware_aspect] ?? f.hardware_aspect)}</span> ${esc(f.statement)}</p>
<dl class="hw-kv">${rows.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl>
<p class="hw-src">Source: <a href="${esc(f.source_url)}" rel="noopener noreferrer">${esc(host(f.source_url))}</a> <span class="hw-dim">${esc(f.source_locator)}</span>${f.source_date ? ` · dated ${esc(day(f.source_date))}` : ''} · checked ${esc(day(f.checked_at))}</p>
</li>`;
}

// facts: the robot's published facts; componentsHtml: its documented relations (tools/components-view.mjs), or ''.
export function renderRobotHardware(facts, { hasRadar = false, componentsHtml = '', componentPath = () => null } = {}) {
  const groups = [];
  for (const f of facts) {
    let g = groups.find((x) => x.subsystem === f.subsystem);
    if (!g) groups.push(g = { subsystem: f.subsystem, facts: [] });
    g.facts.push(f);
  }
  const body = facts.length
    ? `<p class="hw-intro">What the cited sources state about this robot's actuators, motors, transmissions, encoders and bearings, for the version, configuration and subsystem each source covers. A checked source is the maker's or the authors' statement, not an independent engineering test, and nothing here applies to another robot or version.</p>
${groups.map((g) => `<div class="hw-group"><h3>${esc(g.subsystem)}</h3><ul class="hw-facts">${g.facts.map((f) => factHtml(f, componentPath)).join('')}</ul></div>`).join('\n')}`
    : hasRadar ? `<p class="hw-empty">A complete parts list for the installed configuration is unavailable here. See the <a href="/humanoids/#technical-radar">technical radar</a> for selected evidence and <a href="/components/">Components</a> for product specifications.</p>`
    : `<p class="hw-empty">The internal hardware of this robot (actuators, motors, transmissions, encoders and bearings) is not documented in Why Humanoid? yet. That is a gap in our sources, not evidence about the robot. <a href="/components/">Browse Components</a> for actuators, reducers, encoders and sensors.</p>`;
  // General education (1 Dec 2026): every robot page links the generic anatomy, which shows no robot's internals.
  const anatomy = `<p class="hw-anatomy">To see where such parts sit in a humanoid and how a geared joint fits together, open the <a href="/components/#anatomy">Anatomy of a humanoid</a>. Its internal parts are generic teaching drawings and do not show this robot's internals.</p>`;
  return `<section class="hw" id="hardware" aria-labelledby="hardware-h"><h2 id="hardware-h">Internal hardware</h2>
${body}
${anatomy}${componentsHtml ? `\n<div class="hw-components" id="components"><h3>Documented components</h3>${componentsHtml}</div>` : ''}
</section>`;
}

export function hardwareCoverage(byRobot, robotIds) {
  const withFacts = robotIds.filter((id) => (byRobot.get(Number(id)) ?? []).length);
  return { robots: robotIds.length, with_facts: withFacts.length, not_documented: robotIds.length - withFacts.length };
}
