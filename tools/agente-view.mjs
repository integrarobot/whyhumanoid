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
  ['A', 'Align the goal', 'brief', 'yellow', 'Objective, role, instructions', 'Define the task, the business outcome and the role of the AI agent. Set the scope and what success would look like.', 'What do we want to achieve?'],
  ['G', 'Gather context', 'context', 'green', 'Documents, memory, history', 'Bring together the workflow, environment, constraints and relevant deployment evidence. Record what is known and what is missing.', 'What does the agent need to know?'],
  ['E', 'Equip the agent', 'tools', 'white', 'Tools, permissions, skills', 'Choose the research tools, simulators and skills the agent needs. Define its access and the actions that require human approval.', 'What can the agent do?'],
  ['N', 'Navigate in loops', 'loop', 'yellow', 'Act, observe, correct', 'Test an approach, compare the result with the goal and revise it. Stop at the agreed limit, lack of progress or need for human review.', 'How does the work keep moving?'],
  ['T', 'Tie agents together', 'graph', 'green', 'Roles, branches, routes, state', 'Organise planning, research, execution and review. Use multiple agents when useful, with clear handoffs and a person accountable for decisions.', 'How is the work coordinated?'],
  ['E', 'Evaluate and evolve', 'chart', 'white', 'Metrics, review, improvement', 'Compare options with the current process. Define a measurable pilot and the evidence needed to continue, change course or stop.', 'How do we know it works?'],
];

export function renderAgenteFramework() {
  return `<section class="agente" id="agente" aria-labelledby="agente-h">
<header class="agente-head"><p class="agente-kicker">From deployment evidence to your company</p><h2 id="agente-h"><span>AGENTE</span> A framework for robot integration</h2><p>Our six-step framework uses AI agents to help a company define a useful task, assess its options and plan a measurable robot pilot. Developed by Integrarobot, it guides our <a href="/subscribe/#reports">Robot integration diagnostic</a>.</p></header>
<ol class="agente-steps" aria-label="The six steps of AGENTE">${steps.map(([letter, title, symbol, colour, keywords, description, question], i) => `<li class="agente-step agente-${colour}"><div class="agente-top"><span class="agente-icon">${icon(symbol)}</span><span class="agente-number">0${i + 1}</span></div><h3><span class="agente-letter">${letter}</span>${title}</h3><p class="agente-keywords">${keywords}</p><p class="agente-description">${description}</p><p class="agente-question">${question}</p></li>`).join('')}</ol>
<div class="agente-notes">
<article class="agente-note agente-yellow">${icon('loop')}<div><h3>Loop</h3><p>An agent works towards a goal until a stop condition is reached: completion, a limit, no progress or human review.</p></div></article>
<article class="agente-note agente-green">${icon('graph')}<div><h3>Graph</h3><p>Agents coordinate research, planning, building and review through explicit roles and handoffs. Add agents where the task benefits.</p></div></article>
<article class="agente-note agente-white">${icon('robot')}<div><h3>Robotics</h3><p>Information, design, simulation, bench tests, pilot, deployment. Increase autonomy in stages as the evidence supports it.</p></div></article>
</div>
<ol class="agente-flow" aria-label="From instructions to evaluation">${['Prompt', 'Context', 'Harness', 'Loop', 'Graph', 'Evaluation'].map((label, i) => `<li class="agente-${steps[i][3]}">${icon(steps[i][2])}<span>${label}</span></li>`).join('')}</ol>
<div class="agente-report"><div><h3>How we use it in your report</h3><p>We apply these six steps to your brief and relevant deployment evidence: a defined use case, operational context, tools and dependencies, a test plan, responsibilities and a pilot scorecard. You receive a recommendation on what to test, what to resolve first and when to stop. Proposed tests and expected benefits stay separate from observed results.</p></div><div class="agente-links"><a class="agente-report-link" href="/subscribe/#reports">Explore the integration report</a><a href="https://www.integrarobot.com/p/agente-un-framework-para-usar-la" lang="en">Read the original framework (Spanish)</a></div></div>
</section>`;
}
