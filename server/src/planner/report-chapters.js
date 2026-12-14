import E from '../../../assets/economics-core.js';
import { KINDS } from './model.js';

const editions = {
  executive: {
    title: 'Deployment decision', audience: 'Business decision-makers', summary: 'The decision and its business impact',
    operation: 'Where the work gets stuck', options: 'Choices and what they would cost', economics: 'What each accepted unit could cost',
    pilot: 'What to prove before committing', prepare: 'Changes to make first',
    basis: 'How the costs were estimated', detail: 'What the supplier and your team would take on',
  },
  technical: {
    title: 'Deployment engineering diagnostic', audience: 'Engineering and operations', summary: 'Engineering assessment',
    operation: 'Operating baseline and process envelope', options: 'Technical alternatives and integration scope', economics: 'Unit economics and sensitivity',
    pilot: 'Pilot protocol and acceptance', prepare: 'Prerequisites and dependencies',
    basis: 'Scenario inputs and provenance', detail: 'Integration scope and verification',
  },
  mixed: {
    title: 'Robot integration diagnostic', audience: 'Business and technical teams', summary: 'Decision summary',
    operation: 'Current operation and baseline', options: 'Alternatives and investment', economics: 'Cost per accepted task',
    pilot: 'Pilot and acceptance', prepare: 'Preparation and dependencies',
    basis: 'Assumptions behind the comparison', detail: 'Setup, operation and proof',
  },
};

const decisions = {
  pilot: 'Run a first pilot', prepare: 'Prepare before a pilot', investigate: 'Investigate further first',
  other_approach: 'Use another approach', postpone: 'Postpone the investment',
};
const label = (kind, field, value) => KINDS[kind].fields.find((f) => f.id === field)?.options?.find(([key]) => key === value)?.[1];
const human = (value) => String(value ?? '').replaceAll('_', ' ').replace(/^./, c => c.toUpperCase());
const join = (...parts) => parts.filter(Boolean).join(' · ');
const entries = (record, fields) => fields.map(([field, title]) => [title, record?.[field]]);
const lines = (text) => typeof text === 'string' ? text.split(/\r?\n/).filter(line => line.trim()) : [];
const number = new Intl.NumberFormat('en', { maximumFractionDigits: 2 });
const pretty = (n) => number.format(n);
const money = (currency, n) => n == null ? 'Not estimable' : `${currency} ${pretty(n)}`;
const measured = (output, format) => output?.status === 'ok' ? format(output.value) : 'Not estimable';
const fieldsByLeaf = new Map([...E.TASK_FIELDS, ...E.BASELINE_FIELDS, ...E.SCENARIO_FIELDS].map(field => [field.path.split('.').at(-1), field.label]));

const table = (headers, rows, widths) => ({ headers, rows, widths });
const sources = (links) => ({ links });
const callout = (label, text) => ({ label, text });

function costChapters(economics, edition, technical) {
  const file = economics?.scenario;
  const result = file ? E.computeAll(file) : null;
  const basis = entries(economics, [['notes', 'Assumptions and limits'], ['currency', 'Declared currency'], ['period', 'Declared period']]);
  if (!result?.ok || !result.results.length) {
    return { comparison: [...basis, ['Comparison pending', 'A comparable estimate needs the same accepted output, period, workload and attributable costs for each option.']], inputs: [] };
  }
  const { task, currency } = file;
  const unit = task.unit || 'accepted task';
  const cost = (out) => measured(out, n => money(currency, n));
  const units = (out) => measured(out, n => pretty(n));
  const outputs = result.results.map(entry => entry.outputs);
  const costs = [
    { label: 'Current process', output: outputs[0].baseline_cost_per_accepted_task, reference: true },
    ...result.results.map(entry => ({ label: entry.label, output: entry.outputs.total_cost_per_accepted_task })),
  ];
  const comparison = [
    ['Comparable output', join(task.name, task.acceptance, task.demand?.value == null ? '' : `${pretty(task.demand.value)} units/year`, task.horizon_years?.value == null ? '' : `${task.horizon_years.value} years`)],
    table(['Scenario', `Cost per accepted unit (${currency})`, technical ? 'Annual net cash' : 'Annual cash impact'], [
      ['Current process', cost(outputs[0].baseline_cost_per_accepted_task), 'Reference case'],
      ...result.results.map(entry => [entry.label, cost(entry.outputs.total_cost_per_accepted_task), cost(entry.outputs.annual_net_cash)]),
    ], [0.42, 0.32, 0.26]),
    { bars: costs.filter(({ output }) => output.status === 'ok' && output.value >= 0)
      .map(({ label, output, reference }) => ({ label, value: output.value, display: cost(output), reference })) },
    callout('How to read the comparison', `The unit is ${unit}. The model uses the same demand and quality target for each option. The cost includes the share of demand still served by the current process. The model excludes taxes, financing and discounting. A quote may cover only one part of the rollout.`),
    ...(result.results.some(entry => entry.sensitivity.length) ? [
      ['If the cash benefit is lower or higher', 'These estimates vary the share of released staff time that becomes a cash benefit. The capacity and quality assumptions stay fixed.'],
      table(['Scenario', 'Time converted to cash', 'Annual net cash'], result.results.flatMap(entry => entry.sensitivity.map(s => [
        `${entry.label} / ${human(s.case)}`, `${pretty(s.realization * 100)}%`, money(currency, s.annual_net_cash),
      ])), [0.43, 0.29, 0.28]),
    ] : []),
  ];
  const get = (record, path) => path.split('.').reduce((value, key) => value?.[key], record);
  const describeInput = (spec, input) => [
    spec.label,
    join(`${pretty(input.value)} ${E.unitOf(spec, currency)}`, human(input.basis || 'unknown'), input.source, input.date, input.conditions,
      input.range ? `Range ${pretty(input.range[0])} to ${pretty(input.range[1])}` : ''),
  ];
  const usedInputs = (record, specs) => specs.flatMap(spec => {
    const input = get(record, spec.path);
    return input?.value == null ? [] : [describeInput(spec, input)];
  });
  const baseline = usedInputs(file, [...E.TASK_FIELDS, ...E.BASELINE_FIELDS]);
  const inputs = [...basis, table(['Baseline input', 'Value and basis'], baseline, [0.41, 0.59])];
  const scenarios = result.results.map((entry, index) => {
    const o = entry.outputs;
    const missing = (o.total_cost_per_accepted_task.missing ?? []).map(path => {
      const leaf = path.split('.').at(-1);
      return fieldsByLeaf.get(leaf) || human(leaf);
    });
    const assumptions = usedInputs(file.scenarios[index], E.SCENARIO_FIELDS.filter(spec => !entry.ignored_inputs.includes('scenario.' + spec.path)));
    return {
      title: entry.label,
      fresh: assumptions.length > 10,
      items: [
        [technical ? 'Capacity, fallback and support' : 'What the site and the supplier need to cover',
          join(money(currency, entry.initial_cash_required) + ' upfront cash required',
            `${units(o.supported_capacity)} supported units/year`, `${units(o.demand_served_by_baseline)} units/year left to the current process`,
            `${units(o.support_and_rework_hours)} hours/year of support and rework`)],
        ['Cost allocation', entry.allocation_basis],
        ['Missing inputs', missing.join(', ') || o.total_cost_per_accepted_task.reason],
        table(['Scenario input', 'Value and basis'], assumptions, [0.41, 0.59]),
      ],
    };
  });
  return { comparison, inputs, scenarios, inputTitle: edition.basis };
}

export function reportChapters(scope, content) {
  const a = scope.answers ?? {};
  const audience = Object.hasOwn(editions, a.report_audience) ? a.report_audience : 'mixed';
  const edition = editions[audience];
  const technical = audience === 'technical';
  const chapters = [];
  function chapter(step, title, items, fresh = false) {
    const present = items.filter(item => Array.isArray(item) ? item[1] : (item.rows ?? item.links ?? item.bars)?.length || Boolean(item.text));
    if (present.length) chapters.push({ step, title, items: present, fresh });
  }

  const costs = costChapters(content.economics, edition, technical);
  const economics = () => chapter(5, edition.economics, costs.comparison, true);
  chapter(0, edition.summary, [
    ['', (technical ? content.technical_summary : content.business_summary) || content.summary],
    ['Decision to support', a.decision],
    callout('Why this is the next step', content.recommendation_rationale),
    ...(audience === 'mixed' ? [['Technical considerations', content.technical_summary]] : []),
  ], true);
  if (audience === 'executive') economics();

  chapter(1, edition.operation, entries(a, [
    ['activity', 'Business activity'], ['process_problem', 'Problem described by the company'],
    ['workflow', 'Workflow and handoffs'], ['people', 'People, shifts and time'], ['pain_points', 'Current performance'],
    ['rules_and_exceptions', 'Quality rules and exceptions'], ['past_attempts', 'Previous attempts and lessons'],
  ]), true);

  const recorded = scope.operation_evidence?.records ?? [];
  const media = recorded.filter(r => r.kind === 'media');
  const observations = recorded.filter(r => r.kind === 'observation');
  chapter(1, 'Photo, video and process evidence', [
    ...(a.uploaded_media_manifest ? [['Private uploaded photos and videos', a.uploaded_media_manifest]] : []),
    ['Private links submitted in the case', a.report_language==='es'?`${lines(a.site_photos).length} enlaces a fotos y ${lines(a.site_videos).length} enlaces a vídeos. Los originales permanecen en el caso privado o en poder de la empresa.`:`${lines(a.site_photos).length} photo link(s) and ${lines(a.site_videos).length} video link(s). Links and original media are held in the private case or by the company.`],
    ...entries(a, [['visual_evidence_notes', 'What the company asks us to look for'], ['process_evidence', 'Material available and gaps'], ['context_sources', 'Where the baseline comes from']]),
    callout('Professional visual findings', content.visual_findings || 'The release contains no separate professional visual assessment.'),
    ['Frozen evidence from the approved case', recorded.length ? `${media.length} recorded source(s) and ${observations.length} observation(s). See the evidence notes at the end of the report.` : 'No media observations are stored in the frozen scope.'],
  ], true);
  chapter(0, 'Tasks and priorities', [
    ...(a.tasks ?? []).map((task, i) => [`Approved task ${i + 1}`, task]),
    ...(content.priorities ?? []).map(p => [p.task, join(human(p.priority), p.rationale)]),
  ], true);
  chapter(2, 'Site, systems and safety', entries(a, [
    ['workspace', 'Workspace and access'], ['safety', 'Known safety constraints'], ['existing_systems', 'Equipment and systems'],
    ['flexibility', 'What can change'], ['permissions', 'Access and action limits'],
  ]), true);

  chapter(2, 'Requirements to satisfy', (content.requirements ?? []).flatMap(r => [
    [r.title, join(human(r.level), label('requirement', 'fit', r.fit), label('requirement', 'provenance', r.provenance), r.source)],
    ...entries(r, [['evidence', 'Evidence'], ['unknowns', 'Still unknown'], ['validation_questions', 'How to verify']]),
  ]));
  const options = content.alternatives ?? [];
  const quote = (o) => o.quote_amount == null ? 'Amount pending' : join(
    money(o.quote_currency || 'Currency pending:', o.quote_amount), o.quote_scope, label('option', 'quote_basis', o.quote_basis), o.quote_date);
  chapter(2, edition.options, [
    table(['Option', 'Commercial model', 'Investment category'], options.map((o, i) => [
      `${i + 1}. ${o.title}`, label('option', 'commercial_mode', o.commercial_mode) || label('option', 'approach', o.approach) || 'To establish',
      label('option', 'investment', o.investment) || 'To establish',
    ]), [0.40, 0.32, 0.28]),
    callout('Comparison basis', 'Compare what is included in each option. Equipment, integration, training, safety, servicing and exit costs may be priced separately.'),
  ], true);
  for (const [i, o] of options.entries()) {
    chapter(2, `${i + 1}. ${o.title}`, [
      [edition.detail, join(label('option', 'approach', o.approach), label('option', 'commercial_mode', o.commercial_mode), o.provider)],
      ['Comparison scope',label('option','selection_scope',o.selection_scope)],
      ...entries(o,[['configuration','Configuration'],['purchase_conditions','Purchase conditions'],['checked_at','Checked']]),sources(o.purchase_url?[o.purchase_url]:[]),
      ...entries(o, [['proposal', 'What changes'], ['constraints', 'Conditions and limits'], ['setup_scope', 'Setup, training and safety'],
        ['operating_scope', 'Operation, maintenance and exit'], ['responsibility', 'Who is responsible'], ['dependencies', 'Dependencies and overlap'],
        ['proof_needed', 'What needs to be proven'], ['evidence', 'Evidence']]),
      ['Quote or cost reference', quote(o)],
      ...entries(o, [['notes', 'Notes']]), sources(o.source_urls),
    ], options.length <= 6 && [o.proposal, o.setup_scope, o.operating_scope, o.proof_needed, o.dependencies, o.constraints].filter(Boolean).join('').length > 330);
  }
  const physical = recorded.filter(r => r.data?.schema === 'whyhumanoid.physical-comparison/1');
  if (physical.length) chapter(3, 'Physical comparisons in the approved evidence', [
    callout('Experimental evidence', 'Team-recorded browser computation, not hardware acceptance. Scene geometry, controller and grasp assumptions must be calibrated before the physical pilot. Simulated elapsed time is not a production cycle measurement.'),
    ...physical.slice(0, 4).flatMap(({data: d, source_changed, runtime_changed}) => [
      [d.inputs.title, join(d.summary, source_changed ? 'Linked evidence had changed: revisit the comparison.' : '', runtime_changed ? 'The runtime had changed: revisit the comparison.' : '')],
      ['Load and provenance', `${pretty(d.inputs.mass.value)} kg; bounds ${pretty(d.inputs.mass.low)} to ${pretty(d.inputs.mass.high)} kg. ${human(d.inputs.mass.basis)}: ${d.inputs.mass.source_note}`],
      ['Friction and provenance', `${pretty(d.inputs.friction.value)}; bounds ${pretty(d.inputs.friction.low)} to ${pretty(d.inputs.friction.high)}. ${human(d.inputs.friction.basis)}: ${d.inputs.friction.source_note}`],
      ['Scene differences', d.inputs.scene_note],
      ...d.results.flatMap(run => {
        const alternative = d.inputs.alternatives.find(a => a.id === run.alternative_id);
        return [
          [join(alternative.label, human(run.condition)), join(human(run.status), alternative.model.name, alternative.engine, run.reported_engine_version)],
          ['Source configuration and gaps', alternative.mapping_note],
          ['Recorded numerical outcome', run.metrics ? `Travel ${run.metrics.maximumObjectTravelM.toFixed(3)} m; lift ${run.metrics.maximumLiftM.toFixed(3)} m; elapsed ${run.metrics.elapsed_s.toFixed(2)} simulated seconds.` : run.error],
          sources([alternative.model.source]),
        ];
      }),
      ['Comparison limits', join(d.comparability.note, d.fall_detection_note)],
      ['Recorded runtime revision', d.runtime_revision],
    ]),
    ...(physical.length > 4 ? [['Additional comparisons', 'The complete private approved scope preserves the remaining comparisons; this chapter shows the first four.']] : []),
  ], true);
  if (audience !== 'executive') economics();
  chapter(5, costs.inputTitle ?? edition.basis, costs.inputs, true);
  for (const scenario of costs.scenarios ?? []) {
    chapter(5, `${technical ? 'Inputs' : 'Cost assumptions'} · ${scenario.title}`, scenario.items, scenario.fresh);
  }
  chapter(4, 'Provider coverage and responsibilities', [
    ...entries(a, [['owner', 'Internal owner and maintenance capacity'], ['team_readiness', 'Team readiness and training'], ['decision_rights', 'Approval and stop authority']]),
    ...(content.providers ?? []).flatMap(p => [[p.name, join(p.role, p.coverage, p.confidence ? `${human(p.confidence)} confidence` : '')], ['Eligibility and evidence', p.rationale], sources(p.source_urls)]),
    ['Shortlist coverage', content.provider_scope_note],
  ], true);
  chapter(2, edition.prepare, (content.preparation ?? []).map(p => [p.title, p.details || 'Listed as required preparation.']));
  chapter(3, edition.pilot, [
    ...entries(content.pilot, [['scope', 'Scope'], ['measures', 'Measures'], ['targets', 'Provisional targets'], ['acceptance', 'Acceptance criteria'],
      ['review_criteria', 'When to review'], ['next_decisions', 'Decision after the test']]),
    callout('When to stop', content.pilot?.stop_criteria),
    ...entries(a, [['pilot_criteria', 'The company’s success criteria'], ['simulation_and_tests', 'Tests requested by the company'], ['review_triggers', 'Review triggers raised by the company']]),
  ], true);
  chapter(4, 'Actions and milestones', [
    ...(content.actions ?? []).flatMap(p => [[p.title, join(p.owner_label, p.due_on, human(p.priority), p.details) || 'See the private Planner.'], ['Blocked by', p.blocked_reason]]),
    ...(content.milestones ?? []).map(m => [m.title, join(m.due_on, m.details) || 'See the private Planner.']),
  ], true);
  chapter(5, 'Open questions and what to learn', entries(a, [
    ['budget', 'Budget and time horizon'], ['costs', 'Costs described by the company'], ['cost_basis', 'Cost period and accepted output'],
    ['learning_and_gaps', 'What to learn or check'], ['additional', 'Additional approved context and answers to review questions'],
  ]));
  chapter(1, 'Notes on recorded evidence', [
    ['Coverage of the approved scope', scope.operation_evidence?.note],
    ...media.slice(0, 10).map(r => [r.data.title, join(r.data.source_context, r.data.sampling)]),
    ...observations.slice(0, 20).flatMap(({ data: d }) => [
      [d.title, join(d.basis === 'computer_vision' ? `OpenCV visual pattern matching · ${d.model}` : d.basis === 'ai_interpretation' ? 'AI interpretation · OpenAI' : 'Manual observation', human(d.status), `${d.start_s} to ${d.end_s} s`, d.statement)],
      ['Limitations', d.limitations], ['Review', d.review_note || 'Not reviewed'],
    ]),
    ...(media.length > 10 || observations.length > 20 ? [['Additional records', 'This appendix lists the first ten sources and twenty observations. The private approved scope preserves the remaining records.']] : []),
  ], true);

  if(content.report_sections?.length)chapters.splice(1,0,{step:0,title:'Detailed assessment',items:content.report_sections.map(section=>[section.heading,section.body]),fresh:true});
  chapter(1,'Sources and evidence',[...(content.sources??[]).flatMap(source=>[[`${source.id} · ${source.title}`,source.checked_at],sources([source.url])]),...(content.claims??[]).map(claim=>[`${claim.source_id} · ${claim.statement}`,`${scope.answers?.report_language==='es'?({vendor_claim:'Declaración del fabricante',research:'Investigación',observed:'Evidencia observada'}[claim.evidence_type]??claim.evidence_type):claim.evidence_type}\n${claim.quote}`,{raw:true}])],true);
  return { edition, decision: decisions[content.recommendation], chapters };
}
