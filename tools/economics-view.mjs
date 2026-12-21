// Robot deployment economics on /deployments/#economics (Javier, 1 Dec 2026): a short guide that reads without
// JavaScript and a deterministic scenario calculator (assets/economics-core.js for the calculation, assets/economics.js
// for the form). The form is generated from the core's field list, so labels, units and constraints cannot drift.
// Normative basis: cost per accepted task (ops/agente-robot-integration.md). Nothing here is a measured robot result:
// the calculator starts empty, the example is fictional, and every result is labelled as a scenario of the inputs.

import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const core = require('../assets/economics-core.js');
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

export const ECONOMICS_ANCHOR = 'economics';
// A plain calculator: body, display and a 3 × 4 keypad. Decorative; the card's text names the control.
const CALCULATOR_ICON = `<svg viewBox="0 0 48 48" width="44" height="44" focusable="false"><rect x="9" y="4" width="30" height="40" rx="4" fill="none" stroke="currentColor" stroke-width="2.5"/><rect x="14" y="9" width="20" height="8" rx="1.5" fill="none" stroke="currentColor" stroke-width="2"/>${[0, 1, 2, 3].map((r) => [0, 1, 2].map((k) => `<rect x="${14 + k * 7.5}" y="${22 + r * 5.5}" width="5" height="3.5" rx="1" fill="currentColor"/>`).join('')).join('')}</svg>`;

// Short help for each input, shown under its label.
const HELP = {
  'task.demand': 'Accepted units the process must deliver per year. The same for every scenario.',
  'task.horizon_years': 'Whole years compared; cash flows are monthly.',
  'baseline.hours_per_unit': 'Labour hours per accepted unit today, already including today’s rejects and rework.',
  'baseline.labour_rate': 'Loaded cost of one labour hour for this task.',
  'baseline.other_costs': 'Optional. Other attributable costs that continue in every scenario. Blank: excluded and listed.',
  'capacity.hours': 'Hours per year the robot is scheduled for this task.',
  'capacity.availability': 'Share of scheduled hours the robot is available (0 to 1).',
  'capacity.use': 'Share of available hours spent on productive attempts (0 to 1).',
  'capacity.attempts_per_hour': 'Attempts per productive hour, with retry time already reflected here or in U, not in both.',
  'capacity.accepted_fraction': 'Share of attempts that meet the acceptance criteria (0 to 1).',
  'capacity.accepted_per_hour': 'Accepted units per scheduled hour, observed under these conditions. Not multiplied by A, U or Y again.',
  'support.hours_per_unit': 'All people’s time per accepted unit, whoever provides it: supervision, remote help, resets and rework. It limits capacity. Enter 0 only if none is needed.',
  'support.internal_share': 'Share of that support time done by staff already paid (0 to 1). It is valued at the loaded labour cost and deducted from released hours. The rest is done by new staff paid from the staffing cash below.',
  'support.available_hours': 'Optional. Support hours people can provide per year. Blank: feasibility not checked.',
  'support.incremental_staffing': 'New cash per year for staff hired for this project, including the support time not done by existing staff. Counted once, as cash.',
  'purchase.equipment': 'Robot and equipment purchase price.',
  'purchase.setup': 'Integration, setup, tooling and commissioning.',
  'purchase.other_initial': 'Training, safety work and site changes.',
  'purchase.refundable_deposit': 'Optional. Paid with the initial cash and returned in its refund month: it changes cash required and recovery, not cost or ROI.',
  'purchase.deposit_refund_month': 'Needed with a deposit. Month of the horizon when it is returned; a later month leaves it outstanding.',
  'purchase.useful_life_years': 'Years over which the initial cost is allocated per task. At least one month (0.0833 years); fractions are allowed.',
  'purchase.residual_value': 'Optional. Lowers the allocated cost per task only; no resale receipt is added to cash flow in this version.',
  'purchase.replacement': 'Optional. Spent in the month after each useful life ends (life × 12 months, rounded down, plus one), inside the horizon.',
  'raas.setup_fee': 'One-off setup fee not covered by the subscription.',
  'raas.annual_fees': 'Recurring fees per year, for the hours the task needs.',
  'raas.minimum_term_years': 'Optional. Spreads the setup fee in the cost per task; blank uses the horizon.',
  'operation.software': 'Incremental software and AI usage not included in fees.',
  'operation.maintenance': 'Maintenance and support not already included in a subscription.',
  'operation.energy': 'Energy and consumables.',
  'operation.other': 'Insurance and any other incremental operating cost.',
  'economics.realization': 'Support-adjusted: share of the gross released labour cost actually avoided in cash (0 to 1), after internal support and rework time, reassignment and staffing limits. Explain its basis.',
  'economics.other_benefits': 'Optional. Justified incremental cash per year, for example contribution after variable costs. Not the same work twice.',
  'economics.ramp_months': 'Optional. Months before benefits start; spending runs from month 1.',
  'economics.realization_low': 'Optional. Low realization for the sensitivity table.',
  'economics.realization_high': 'Optional. High realization for the sensitivity table.',
};
const BASIS_LABELS = { measured: 'Measured', quoted: 'Quoted', vendor_claim: 'Vendor claim', user_assumption: 'Your assumption', illustrative: 'Illustrative' };
const GROUPS = [
  ['capacity', 'Capacity', 'How many accepted units the robot can deliver. Choose one way to enter it.'],
  ['support', 'Human support', 'People’s time and new staff the scenario needs. Support can limit capacity; it never adds output.'],
  ['purchase', 'Purchase costs', 'Initial cash and how it is allocated per task.'],
  ['raas', 'Robots as a service costs', 'Setup and recurring fees. Enter only costs the fees do not include.'],
  ['operation', 'Operation', 'Incremental yearly costs, without overlapping services already in fees.'],
  ['economics', 'Cash benefits and sensitivity', 'What turns released time into cash, and alternative realizations.'],
];

function fieldRow(spec, scope) {
  const id = scope === 'task' || scope === 'base' ? `econ-${spec.path.replace('.', '-')}` : `econ-${scope}-${spec.path.replace('.', '-')}`;
  const unit = spec.unit.replace(/\bC\b/, '<span data-econ-cur>EUR</span>');
  const optional = spec.optional ? ' <span class="econ-opt">optional</span>' : '';
  const mode = /^capacity\.(availability|use|attempts_per_hour|accepted_fraction)$/.test(spec.path) ? ' data-econ-mode="factored"' : spec.path === 'capacity.accepted_per_hour' ? ' data-econ-mode="observed"' : '';
  const step = spec.check === 'fraction' ? '0.01' : 'any';
  const max = spec.check === 'fraction' ? ' max="1"' : '';
  return `<div class="econ-field"${mode} data-path="${esc(spec.path)}" data-scope="${esc(scope)}">
<label for="${id}">${esc(spec.label)}${optional}</label>
<div class="econ-in"><input id="${id}" type="number" inputmode="decimal" step="${step}" min="0"${max} data-econ-value aria-describedby="${id}-h ${id}-e"><span class="econ-unit">${unit}</span></div>
<p class="econ-help" id="${id}-h">${esc(HELP[spec.path] ?? '')}</p>
<p class="econ-err" id="${id}-e" data-econ-error hidden></p>
<details class="econ-prov"><summary>Basis and source</summary><div class="econ-prov-in">
<label for="${id}-b">Basis</label><select id="${id}-b" data-econ-basis>${core.BASES.map((b) => `<option value="${b}"${b === 'user_assumption' ? ' selected' : ''}>${BASIS_LABELS[b]}</option>`).join('')}</select>
<label for="${id}-s">Source or reference</label><input id="${id}-s" type="text" maxlength="500" data-econ-meta="source">
<label for="${id}-d">Date</label><input id="${id}-d" type="text" maxlength="40" placeholder="e.g. 2026-11-30" data-econ-meta="date">
<label for="${id}-c">Conditions</label><input id="${id}-c" type="text" maxlength="500" data-econ-meta="conditions">
<label for="${id}-lo">Range, low</label><input id="${id}-lo" type="number" inputmode="decimal" step="any" data-econ-range="0">
<label for="${id}-hi">Range, high</label><input id="${id}-hi" type="number" inputmode="decimal" step="any" data-econ-range="1">
</div></details>
</div>`;
}

function scenarioForm(id, i) {
  const groups = GROUPS.map(([key, title, intro]) => {
    const fields = core.SCENARIO_FIELDS.filter((s) => s.path.startsWith(`${key}.`));
    const extra = key === 'capacity'
      ? `<fieldset class="econ-radio"><legend>Capacity input</legend><label><input type="radio" name="econ-${id}-mode" value="observed" checked data-econ-mode-input> Observed accepted units per hour</label><label><input type="radio" name="econ-${id}-mode" value="factored" data-econ-mode-input> Factored: A × U × R × Y</label></fieldset>`
      : key === 'support' ? `<div class="econ-field econ-text"><label for="econ-${id}-notes">Response and queue constraints <span class="econ-opt">optional</span></label><textarea id="econ-${id}-notes" rows="2" maxlength="1000" data-econ-notes></textarea></div>` : '';
    return `<fieldset class="econ-group" data-econ-group="${key}"${key === 'raas' ? ' data-econ-kind="raas"' : key === 'purchase' ? ' data-econ-kind="purchase"' : ''}><legend>${esc(title)}</legend><p class="econ-intro">${esc(intro)}</p>${extra}${fields.map((s) => fieldRow(s, id)).join('')}</fieldset>`;
  }).join('');
  return `<details class="econ-scenario" data-econ-scenario="${id}"${i === 0 ? ' open' : ''}><summary><span data-econ-title>Scenario ${id}</span></summary>
<div class="econ-field econ-text"><label for="econ-${id}-label">Scenario name</label><input id="econ-${id}-label" type="text" maxlength="120" value="Scenario ${id}" data-econ-label></div>
<fieldset class="econ-radio"><legend>How the robot is paid for</legend><label><input type="radio" name="econ-${id}-kind" value="purchase"${i === 0 ? ' checked' : ''} data-econ-kind-input> Purchase</label><label><input type="radio" name="econ-${id}-kind" value="raas"${i === 0 ? '' : ' checked'} data-econ-kind-input> Robots as a service</label></fieldset>
${groups}
</details>`;
}

// offersPath (2 Dec 2026): once commercial offers are published, a link to them, where real charges and conditions sit.
export function renderEconomics({ offersPath = null } = {}) {
  return `<details id="deal-model" class="econ-calc">
<summary>Can both buyer and provider break even?</summary>
<p>Model a fee per accepted task in one currency for one year. Compare a first site with the same work at a second site. Only engineering effort changes. The example is fictional. Figures stay in this browser.</p>
<p>Count only costs that disappear. Value released capacity separately. Include downtime and rejects in the accepted rate. Exclude remote assistance from the other costs. For peak cover, add standby costs to fixed service. Include removal costs in the capital charge and avoid double counting depreciation.</p>
<form hidden autocomplete="off"><div class="econ-actions"><button type="button">Load fictional contract</button><button type="reset">Clear contract</button></div>
<div class="deal-fields">${require('../assets/deal-economics.js').fields.map(([id,label])=>`<div class="econ-field"><label for="deal-${id}">${esc(label)}</label><input id="deal-${id}" name="${id}" type="number" step="any" min="0" required></div>`).join('')}</div>
<div class="econ-actions"><button type="submit">Calculate both sides</button></div></form>
<output aria-live="polite"></output>
<p>Break-even tasks assume constant unit costs. Compare thresholds with feasible volume. Cash is upfront outlay less advance plus variable and field costs spread evenly until payment. Include prepaid engineering in cash outlay. Results are partial contributions before tax, excluding unmet work. Only include net data proceeds with documented rights. <a href="#deployment-data">Check data terms</a>.</p>
<noscript>For each side divide annual fixed cost by positive contribution per accepted task to find break-even volume. Enable JavaScript for the interactive model.</noscript>
</details>
<section class="econ" id="${ECONOMICS_ANCHOR}" aria-labelledby="econ-h">
<header class="econ-head"><p class="econ-kicker">Guide and calculator</p><h2 id="econ-h">Robot economics: cost per accepted task and scenario ROI</h2>
<p>A robot is worth evaluating when it delivers accepted work at a lower total cost than today’s process, under the same conditions. Use this guide to frame the comparison, then build your own scenarios. The calculator runs in your browser: nothing you enter is sent or stored.</p>${offersPath ? `<p>Published offers with their charges, responsibilities and sources, compared per request without a winner: <a href="${offersPath}">commercial offers</a>.</p>` : ''}</header>
<div class="econ-guide">
<article><h3>1. Start from one accepted task</h3><p>Define the unit of work, what counts as accepted, the yearly demand, the period and the currency. Every option, including today’s process and non-humanoid automation, must serve the same demand under the same criteria.</p><p class="econ-formula">Cost per accepted task = attributable costs for the period / accepted tasks in the period</p><p>No accepted output means no ratio: the result is not estimable, never a guess.</p></article>
<article><h3>2. Count capacity once</h3><p>Either enter the accepted units per scheduled hour you have observed, or build capacity from its factors: scheduled hours × availability × productive use × attempts per hour × accepted fraction. Count each loss once. Capacity cannot exceed demand.</p><p>People’s supervision, remote help, resets and rework can limit what a robot delivers; a staffing ratio never creates output. Demand the robot does not serve is delivered by today’s process and costed in the scenario.</p></article>
<article><h3>3. Count every cost, once</h3><p>Purchase: equipment, integration, setup, training, safety work and site changes, allocated over a useful life. Robots as a service: setup and recurring fees, plus only the costs they do not include. Both: software and AI, maintenance, energy, insurance and new staff.</p><p>Support time counts once: time from people already paid is an allocated cost, and new staff are a cash cost. Cash flow counts initial cash when it is spent; cost per task allocates it. A refundable deposit is cash tied up until it is returned, not a cost.</p></article>
<article><h3>4. Released hours are not savings</h3><p>Hours the robot takes over are capacity: <b>net released hours</b> subtract the support and rework existing staff still do, and can be negative. They become cash only when spending actually falls: fewer hires, less overtime or agency work. The calculator asks for that cash realization explicitly, already adjusted for support time, and keeps other benefits separate.</p></article>
<article><h3>5. Read results as scenarios</h3><p>Results depend entirely on your inputs. Scenario ROI is net benefit divided by total incremental cash cost over the horizon; recovery is the month cumulative cash turns positive. VAT, taxes, financing and discounting are excluded. Replacements count only if you enter them; residual value lowers the allocated cost per task but adds no resale cash.</p><p>A positive result does not establish technical or safety feasibility. Test it in stages, as in <a href="#agente-outcomes">AGENTE: Evaluate and evolve</a>.</p></article>
<details class="econ-calc" id="economics-calculator">
<summary><span class="econ-calc-icon" aria-hidden="true">${CALCULATOR_ICON}</span><span class="econ-calc-title">Open the ROI Calculator</span><small>Two editable scenarios, purchase or robots as a service, with JSON export</small></summary>
<p class="econ-nojs" data-econ-nojs>The calculator needs JavaScript. The guide and formulas above work without it.</p>
<form class="econ-form" id="econ-form" hidden novalidate aria-describedby="econ-form-note">
<p class="econ-note" id="econ-form-note">Start empty, or load a fictional example. Unknown values stay blank: outputs that need them say what is missing. Each value can carry its basis (measured, quoted, vendor claim, your assumption or illustrative), a source, a date, conditions and a range.</p>
<div class="econ-actions"><button type="button" data-econ-action="example">Load fictional example</button><button type="button" data-econ-action="clear">Clear all</button><button type="button" data-econ-action="export">Download JSON</button><label class="econ-file">Import JSON<input type="file" accept="application/json,.json" data-econ-action="import"></label></div>
<div class="econ-errors" id="econ-errors" role="alert" hidden></div>
<fieldset class="econ-group econ-task"><legend>Task and today’s process</legend>
<div class="econ-field econ-text"><label for="econ-task-name">Task</label><input id="econ-task-name" type="text" maxlength="500" placeholder="e.g. visual inspection of one assembly" data-econ-task="name"></div>
<div class="econ-field econ-text"><label for="econ-task-unit">Unit of work</label><input id="econ-task-unit" type="text" maxlength="500" placeholder="e.g. inspected assembly" data-econ-task="unit"></div>
<div class="econ-field econ-text"><label for="econ-task-acceptance">Acceptance criteria</label><input id="econ-task-acceptance" type="text" maxlength="500" placeholder="e.g. inspection complete, result recorded, defects flagged correctly" data-econ-task="acceptance"></div>
<div class="econ-field econ-text"><label for="econ-currency">Currency</label><input id="econ-currency" type="text" maxlength="3" value="EUR" autocapitalize="characters" pattern="[A-Z]{3}" aria-describedby="econ-currency-h" data-econ-currency><p class="econ-help" id="econ-currency-h">Three-letter code. Every amount uses it; nothing is converted.</p></div>
${core.TASK_FIELDS.map((s) => fieldRow(s, 'task')).join('')}${core.BASELINE_FIELDS.map((s) => fieldRow(s, 'base')).join('')}
</fieldset>
<div class="econ-scenarios">${['A', 'B'].map(scenarioForm).join('')}</div>
</form>
<section class="econ-results" id="econ-results" aria-labelledby="econ-res-h" aria-live="polite" hidden>
<h3 id="econ-res-h">Results <span class="econ-badge">Scenario based on your inputs</span></h3>
<p class="econ-excl">Not a measured deployment result, recommendation or validation of any robot. VAT, taxes, financing and discounting excluded.</p>
<div id="econ-out"></div>
</section>
</details>
</div>
<details class="econ-sources"><summary>Further reading and calculation version</summary><ul>
<li><a href="https://corematter.com/topics/robot-deployment-reality" rel="noopener noreferrer">CoreMatter: robot deployment reality</a></li>
<li><a href="https://read.corematter.com/p/home-robot-economics-101-what-1x" rel="noopener noreferrer">CoreMatter: home robot economics 101</a></li>
<li><a href="https://www.humanityslastmachine.com/geopolitics" rel="noopener noreferrer">Humanity’s Last Machine: geopolitics</a></li>
<li><a href="https://www.sec.gov/Archives/edgar/data/2074973/000121390026107259/ea030784201ex99-1.htm" rel="noopener noreferrer">Agility Robotics investor presentation, filed with the SEC</a>, slide 45: an illustrative investor scenario, not a measured deployment result.</li>
</ul><p class="econ-fine">The guidance above is our own summary of the method; these sources are context, not inputs to the calculator. Calculation model ${esc(core.MODEL_VERSION)}, file format ${esc(core.SCHEMA_VERSION)}.</p></details>
</section>`;
}
