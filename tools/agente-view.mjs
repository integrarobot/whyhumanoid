// Integrarobot's AGENTE framework, adapted to company integration decisions (Javier, 1 Dec 2026).
// Text and decorative inline icons remain readable without JavaScript or remote assets.
const icons = {
  brief: '<path d="M14 3H6v18h12V7zM14 3v5h5M9 12h6M9 16h6"/>',
  context: '<ellipse cx="12" cy="5" rx="8" ry="3"/><path d="M4 5v14c0 4 16 4 16 0V5M4 12c0 4 16 4 16 0"/>',
  tools: '<path d="m14 6 4-4a6 6 0 0 1-7 8L4 17a2.1 2.1 0 0 0 3 3l7-7a6 6 0 0 0 8-7l-4 4z"/>',
  loop: '<path d="M20 7a9 9 0 0 0-15-2L2 8m0-6v6h6M4 17a9 9 0 0 0 15 2l3-3m0 6v-6h-6"/>',
  graph: '<circle cx="5" cy="5" r="3"/><circle cx="19" cy="5" r="3"/><circle cx="5" cy="19" r="3"/><circle cx="19" cy="19" r="3"/><path d="M8 5h8M5 8v8M19 8v8M8 19h8M7 7l10 10"/>',
  chart: '<path d="M3 3v18h18M7 16v2M12 12v6M17 8v10M6 10l5-5 4 2 6-5m-5 0h5v5"/>',
  robot: '<path d="M5 21h14M8 21v-4l5-5-4-4m0 0L6 5l3-3 5 5m-5 1 5-1 4 4m-5 1 5-1 3 3-3 3M5 21v-4h6"/><circle cx="9" cy="7" r="2"/><circle cx="14" cy="11" r="2"/>',
};
const icon = (name) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${icons[name]}</svg>`;
const steps = [
  ['A', 'Align the goal', 'brief', 'yellow', 'Decision, baseline, value', 'Define the business decision, the process it affects and the result worth pursuing. Compare options with today’s workflow, including changes elsewhere in the process.', 'Which business outcome justifies the change?', 'Decision brief and success criteria.', 'agente-goal'],
  ['G', 'Gather context', 'context', 'green', 'Processes, rules, evidence', 'Build shared context from process knowledge, rules, exceptions and deployment evidence. Record sources, owners, validity and gaps so the next decision starts with what is known.', 'What must we know and keep up to date?', 'Process map and reviewed context.', 'agente-context'],
  ['E', 'Equip the agent', 'tools', 'white', 'Tools, connections, permissions', 'Connect useful tools and existing systems. Keep company knowledge portable, choose replaceable models and set access and approval limits for each action.', 'What can act, with which permissions?', 'Tool, connection and access plan.', 'agente-tools'],
  ['N', 'Navigate in loops', 'loop', 'yellow', 'Signals, tests, stop conditions', 'Act, observe and revise within agreed limits. Define signals that trigger review, record what changed and stop when progress, evidence or authority runs out.', 'What tells us to review or stop?', 'Test plan with review triggers.', 'agente-tests'],
  ['T', 'Tie agents together', 'graph', 'green', 'People, systems, AI agents', 'Coordinate research, calculations, review and execution. Make clear who proposes, approves, acts, stops and answers for each decision across people, systems and agents.', 'Who owns each decision and action?', 'Responsibilities and handoff map.', 'agente-coordination'],
  ['E', 'Evaluate and evolve', 'chart', 'white', 'Accepted tasks, cost, learning', 'Compare accepted results with the baseline, including supervision and incidents. Decide whether to proceed, change or stop, then review what should update the shared context.', 'What value is proven, and what changes next?', 'Value scorecard and next decision.', 'agente-outcomes'],
];

export function renderPlannerAgenteIcons() {
  const glyphs = steps.map(([, , symbol, colour, , , , , id]) =>
    `<span class="pl-agente-icon pl-agente-${colour}" data-agente-step="${id}" aria-hidden="true">${icon(symbol)}</span>`,
  );
  return `<template id="wh-agente-icons">${glyphs.join('')}</template>`;
}

export function renderAgenteFramework() {
  return `<section class="agente" id="agente" aria-labelledby="agente-h">
<header class="agente-head"><p class="agente-kicker">A framework by Integrarobot</p><h2 id="agente-h"><span>AGENTE</span> From business goals to robot integration</h2><p>AGENTE helps companies decide where robots can create value and plan their integration into everyday operations. We combine your process knowledge with deployment evidence, then coordinate people, AI agents and tools to design tests, assess available results and inform the next decision. It guides our <a href="/subscribe/#reports">Robot integration diagnostic</a>.</p></header>
<ol class="agente-steps" aria-label="The six steps of AGENTE">${steps.map(([letter, title, symbol, colour, keywords, description, question, output, id], i) => `<li class="agente-step agente-${colour}" id="${id}"><div class="agente-top"><span class="agente-icon">${icon(symbol)}</span><span class="agente-number">0${i + 1}</span></div><h3><span class="agente-letter">${letter}</span>${title}</h3><p class="agente-keywords">${keywords}</p><p class="agente-description">${description}</p><p class="agente-question">${question}</p><p class="agente-output"><span>You leave with</span>${output}</p></li>`).join('')}</ol>
<div class="agente-notes">
<article class="agente-note agente-yellow">${icon('loop')}<div><h3>Learn from each test</h3><p>Keep reviewed evidence, rules and lessons from each test. Update the process map and test plan, with a source and owner for each change.</p></div></article>
<article class="agente-note agente-green">${icon('graph')}<div><h3>Coordinate decisions</h3><p>Your knowledge map explains the process and its rules. Your work map assigns people, systems and agents to propose, approve, act and stop.</p></div></article>
<article class="agente-note agente-white">${icon('robot')}<div><h3>Deploy in stages</h3><p>Move from information and design to simulation, bench tests, a supervised pilot and deployment. Use existing systems and keep people responsible for increasing autonomy.</p></div></article>
</div>
<ol class="agente-flow" aria-label="From a business goal to outcomes">${['Goal', 'Context', 'Tools', 'Tests', 'Coordination', 'Outcomes'].map((label, i) => `<li class="agente-${steps[i][3]}">${icon(steps[i][2])}<span>${label}</span></li>`).join('')}</ol>
<div class="agente-feedback" aria-label="Outcomes feed the next cycle">${icon('loop')}<p><b>Outcomes feed the next cycle.</b> Review what each test shows, <a href="#agente-context">update the context</a> and <a href="#agente-goal">revisit the goal</a> when the evidence changes the decision.</p></div>
<div class="agente-report"><div><h3>How we use it in your report</h3><p>Your report applies the six steps to your company: the decision and baseline, shared context, tools and permissions, a test plan, responsibilities and a value scorecard. It identifies what to test, what to resolve first and when to stop.</p><p><b>Measure value per accepted task.</b> Compare costs and tasks over the same period and conditions, including the robot, integration, software, energy, maintenance, supervision and incidents. Keep estimates separate from measured results. Frame your own scenarios with the <a href="#economics">robot economics guide and ROI calculator</a>.</p><p>The report plans the tests and assesses the evidence available. Each reviewed finding can update a rule, a test or the next decision; a saved conversation alone does not establish learning.</p></div><div class="agente-links"><a class="agente-report-link" href="/subscribe/#reports">Explore the integration report</a><a href="https://www.integrarobot.com/p/agente-un-framework-para-usar-la" lang="en">Read the original framework (Spanish)</a></div></div>
</section>`;
}
