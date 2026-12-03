import { esc } from './editorial-view.mjs';
import { DEMO_PDF_PATH, demoCosts, palletisingDemo } from './planner-demo.mjs';

const currency = new Intl.NumberFormat('en-US', { style: 'currency', currency: palletisingDemo.content.economics.currency });
const quote = new Intl.NumberFormat('en-US', { style: 'currency', currency: palletisingDemo.content.economics.currency, maximumFractionDigits: 0 });
const rows = (items) => `<dl class="planner-demo-fields">${items.map(([label, value]) => `<dt>${esc(label)}</dt><dd>${esc(value)}</dd>`).join('')}</dl>`;
const panel = (title, body, open = false) => `<details name="palletising-demo"${open ? ' open' : ''}><summary>${esc(title)}</summary><div class="planner-demo-panel">${body}</div></details>`;

export function renderPalletisingDemo(pdfVersion) {
  const { scope: { answers }, content, caseId } = palletisingDemo;
  const { economics, pilot, alternatives, actions } = content;
  const { scenario } = economics;
  const costRows = demoCosts().map(({ label, cost }) => `<tr><th scope="row">${esc(label)}</th><td>${esc(currency.format(cost))}</td></tr>`).join('');
  const context = rows([
    ['Task', scenario.task.name],
    ['Decision', answers.decision],
    ['Work today', answers.tasks[0]],
    ['Site conditions', answers.rules_and_exceptions],
    ['Accepted result', scenario.task.acceptance],
    ['Evidence to collect', content.visual_findings],
    ['Baseline inputs', answers.context_sources],
  ]);
  const options = `<p>${esc(economics.notes)}</p>
<table class="planner-demo-costs"><thead><tr><th scope="col">Option</th><th scope="col">Cost per accepted pallet</th></tr></thead><tbody>${costRows}</tbody></table>
<div class="planner-demo-options">${alternatives.map((option) => `<article><h4>${esc(option.title)}</h4><p>${esc(option.proposal)}</p>${rows([
    ...(option.quote_amount == null ? [] : [['Quote assumption', `${quote.format(option.quote_amount)} · ${option.quote_scope}`]]),
    ['Setup', option.setup_scope], ['Operation', option.operating_scope], ['Owner', option.responsibility], ['To verify', option.proof_needed],
  ])}</article>`).join('')}</div>`;
  const plan = rows([
    ['Scope', pilot.scope], ['Measures', pilot.measures], ['Target', pilot.targets],
    ['Acceptance', pilot.acceptance], ['Review', pilot.review_criteria], ['Stop conditions', pilot.stop_criteria],
  ]);
  const decision = `<p><b>${esc(content.summary)}</b></p><p>${esc(content.recommendation_rationale)}</p>
<ul>${actions.map((action) => `<li><b>${esc(action.owner_label)}</b> · ${esc(action.title)}. ${esc(action.details)}</li>`).join('')}</ul>
<p>${esc(pilot.next_decisions)}</p>`;
  return `<section id="planner-example" aria-labelledby="planner-demo-title">
<h2 id="planner-demo-title">Try the palletising demo</h2>
<p>Explore a fictional packing line case and open the Custom Report generated from it. Both use the same inputs, options and pilot criteria. No account or payment is needed.</p>
<div class="planner-demo-layout">
<div class="planner-demo-case">
<header><h3>${esc(answers.company_name)}</h3><span>${esc(caseId)} · sample case</span></header>
${panel('Task and evidence', context, true)}
${panel('Options and cost', options)}
${panel('Pilot and acceptance', plan)}
${panel('Decision and next actions', decision)}
</div>
<aside class="planner-report planner-demo-report" aria-label="Custom Report sample">
<h3>Sample Custom Report</h3>
<p>See the decision summary, comparison and proposed pilot for this same case, in the format used for a Robot integration diagnostic.</p>
<a class="planner-primary" href="${DEMO_PDF_PATH}?v=${esc(pdfVersion)}">Open sample PDF</a>
<p class="planner-demo-note">Fictional example with illustrative numbers.</p>
</aside>
</div>
</section>`;
}
