// Integrarobot's AGENTE framework, adapted to company integration decisions (Javier, 1 Dec 2026).
// Text and decorative inline icons remain readable without JavaScript or remote assets.
import { AGENTE_ICONS, AGENTE_LINK, AGENTE_PATH, AGENTE_STEPS } from '../server/src/planner/agente-method.js';

export function renderMethodGlyph(glyph) {
  const elements = glyph.map(([tag, attrs]) =>
    `<${tag} ${Object.entries(attrs).map(([key, value]) => `${key}="${value}"`).join(' ')}/>`,
  );
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${elements.join('')}</svg>`;
}

const icon = (name) => renderMethodGlyph(AGENTE_ICONS[name]);
const details = {
  'agente-goal': ['Decision, baseline, value', 'Define the business decision, the process it affects and the result worth pursuing. Compare options with today’s workflow, including changes elsewhere in the process.', 'Which business outcome justifies the change?', 'Decision brief and success criteria.'],
  'agente-context': ['Processes, rules, evidence', 'Build shared context from process knowledge, rules, exceptions and deployment evidence. Record sources, owners, validity and gaps so the next decision starts with what is known.', 'What must we know and keep up to date?', 'Process map and reviewed context.'],
  'agente-tools': ['Tools, connections, permissions', 'Connect useful tools and existing systems. Keep company knowledge portable, choose replaceable models and set access and approval limits for each action.', 'What can act, with which permissions?', 'Tool, connection and access plan.'],
  'agente-tests': ['Signals, tests, stop conditions', 'Act, observe and revise within agreed limits. Define signals that trigger review, record what changed and stop when progress, evidence or authority runs out.', 'What tells us to review or stop?', 'Test plan with review triggers.'],
  'agente-coordination': ['People, systems, AI agents', 'Coordinate research, calculations, review and execution. Make clear who proposes, approves, acts, stops and answers for each decision across people, systems and agents.', 'Who owns each decision and action?', 'Responsibilities and handoff map.'],
  'agente-outcomes': ['Accepted tasks, cost, learning', 'Compare accepted results with the baseline, including supervision and incidents. Decide whether to proceed, change or stop, then review what should update the shared context.', 'What value is proven, and what changes next?', 'Value scorecard and next decision.'],
};
const steps = AGENTE_STEPS.map(({ id, letter, title, symbol, colour }) => [letter, title, symbol, colour, ...details[id], id]);

function stepIcon(step, className) {
  return `<span class="${className} ${className}-${step.colour}" aria-hidden="true">${icon(step.symbol)}</span>`;
}

export function renderAgenteTemplate() {
  const items = AGENTE_STEPS.map((step) =>
    `<li data-agente-step="${step.id}">${stepIcon(step, 'pl-agente-icon')}<span>${step.title}</span></li>`,
  );
  return `<template id="wh-agente-icons" data-method-url="${AGENTE_PATH}" data-method-label="${AGENTE_LINK}">${items.join('')}</template>`;
}

export function renderAgenteOverview(descriptions, { methodUrl = AGENTE_PATH } = {}) {
  const items = AGENTE_STEPS.map((step) => `<li>${stepIcon(step, 'agente-compact-icon')}<div><b>${step.title}</b>${descriptions ? `<p>${descriptions[step.id]}</p>` : ''}</div></li>`);
  return `<ol class="agente-compact${descriptions ? ' agente-compact-detail' : ''}" aria-label="The six steps of AGENTE">${items.join('')}</ol><p><a href="${methodUrl}">${AGENTE_LINK}</a></p>`;
}

export function renderAgenteFramework() {
  return `<section class="agente" id="agente" aria-labelledby="agente-h">
<header class="agente-head"><p class="agente-kicker">A framework by Integrarobot</p><h2 id="agente-h"><span>AGENTE</span> From business goals to robot integration</h2><p>AGENTE helps companies decide where robots can create value and plan their integration into everyday operations. We combine your process knowledge with deployment evidence, then coordinate people, AI agents and tools to design tests, assess available results and inform the next decision. It guides our <a href="/robot-deployment-report/">Robot integration diagnostic</a>.</p></header>
<ol class="agente-steps" aria-label="The six steps of AGENTE">${steps.map(([letter, title, symbol, colour, keywords, description, question, output, id], i) => `<li class="agente-step agente-${colour}" id="${id}"><div class="agente-top"><span class="agente-icon">${icon(symbol)}</span><span class="agente-number">0${i + 1}</span></div><h3><span class="agente-letter">${letter}</span>${title}</h3><p class="agente-keywords">${keywords}</p><p class="agente-description">${description}</p><p class="agente-question">${question}</p><p class="agente-output"><span>You leave with</span>${output}</p></li>`).join('')}</ol>
<div class="agente-notes">
<article class="agente-note agente-yellow">${icon('loop')}<div><h3>Learn from each test</h3><p>Keep reviewed evidence, rules and lessons from each test. Update the process map and test plan, with a source and owner for each change.</p></div></article>
<article class="agente-note agente-green">${icon('graph')}<div><h3>Coordinate decisions</h3><p>Your knowledge map explains the process and its rules. Your work map assigns people, systems and agents to propose, approve, act and stop.</p></div></article>
<article class="agente-note agente-white">${icon('robot')}<div><h3>Deploy in stages</h3><p>Move from information and design to simulation, bench tests, a supervised pilot and deployment. Use existing systems and keep people responsible for increasing autonomy.</p></div></article>
</div>
<ol class="agente-flow" aria-label="From a business goal to outcomes">${['Goal', 'Context', 'Tools', 'Tests', 'Coordination', 'Outcomes'].map((label, i) => `<li class="agente-${steps[i][3]}">${icon(steps[i][2])}<span>${label}</span></li>`).join('')}</ol>
<div class="agente-feedback" aria-label="Outcomes feed the next cycle">${icon('loop')}<p><b>Outcomes feed the next cycle.</b> Review what each test shows, <a href="#agente-context">update the context</a> and <a href="#agente-goal">revisit the goal</a> when the evidence changes the decision.</p></div>
<div class="agente-report"><div><h3>How we use it in your report</h3><p>Your report applies the six steps to your company: the decision and baseline, shared context, tools and permissions, a test plan, responsibilities and a value scorecard. It identifies what to test, what to resolve first and when to stop.</p><p><b>Measure value per accepted task.</b> Compare costs and tasks over the same period and conditions, including the robot, integration, software, energy, maintenance, supervision and incidents. Keep estimates separate from measured results. Frame your own scenarios with the <a href="#economics">robot economics guide and ROI calculator</a>.</p><p>The report plans the tests and assesses the evidence available. Each reviewed finding can update a rule, a test or the next decision; a saved conversation alone does not establish learning.</p></div><div class="agente-links"><a class="agente-report-link" href="/robot-deployment-report/">Explore the integration report</a><a href="https://www.integrarobot.com/p/agente-un-framework-para-usar-la" lang="en">Read the original framework (Spanish)</a></div></div>
</section>`;
}
