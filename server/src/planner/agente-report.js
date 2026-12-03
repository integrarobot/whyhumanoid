// The report is a projection of the approved intake and the same release used to populate the Planner.
import { LineCapStyle, PDFDocument, PDFString, StandardFonts, rgb } from 'pdf-lib';
import E from '../../../assets/economics-core.js';
import { sha256Hex } from '../crypto.js';
import { AGENTE_ICONS, AGENTE_LINK, AGENTE_STEPS, AGENTE_URL } from './agente-method.js';

// Regenerate generated drafts when the layout changes. Issued releases retain their stored file.
const REPORT_LAYOUT_VERSION = 2;
const iconInk = rgb(11 / 255, 12 / 255, 14 / 255);
const iconColours = {
  yellow: rgb(1, 186 / 255, 94 / 255),
  green: rgb(185 / 255, 250 / 255, 105 / 255),
  white: rgb(234 / 255, 230 / 255, 221 / 255),
};

function drawMethodIcon(page, step, x, y) {
  const scale = 0.62;
  const borderColor = iconColours[step.colour];
  const stroke = { borderColor, borderWidth: 1.5 * scale };
  page.drawCircle({ x: x + 10, y: y - 10, size: 10, color: iconInk, borderColor, borderWidth: 0.7 });
  const left = x + 10 - 12 * scale;
  const top = y - 10 + 12 * scale;
  for (const [type, shape] of AGENTE_ICONS[step.symbol]) {
    if (type === 'path') {
      page.drawSvgPath(shape.d, { x: left, y: top, scale, ...stroke, borderLineCap: LineCapStyle.Round });
    } else {
      page.drawEllipse({
        x: left + shape.cx * scale, y: top - shape.cy * scale,
        xScale: (shape.rx ?? shape.r) * scale, yScale: (shape.ry ?? shape.r) * scale,
        ...stroke,
      });
    }
  }
}

function addTextLink(page, text, url, { x, y, font, size, color }) {
  page.drawText(text, { x, y, font, size, color });
  const right = x + font.widthOfTextAtSize(text, size);
  page.drawLine({ start: { x, y: y - 1.5 }, end: { x: right, y: y - 1.5 }, color, thickness: 0.45 });
  const context = page.doc.context;
  page.node.addAnnot(context.register(context.obj({
    Type: 'Annot', Subtype: 'Link',
    Rect: [x, y - 3, right, y + size + 2], Border: [0, 0, 0],
    A: { S: 'URI', URI: PDFString.of(url) },
  })));
}

export async function agenteReportName(scopeJson, contentJson) {
  const digest = await sha256Hex(JSON.stringify([REPORT_LAYOUT_VERSION, scopeJson, contentJson]));
  return `agente-release-${digest}.pdf`;
}

const language = {
  executive: {
    title: 'Deployment decision', summary: 'Decision and business impact',
    options: 'Choices and investment', economics: 'What each accepted unit could cost',
    tests: 'What must be proven before committing', prepare: 'Changes to make first',
  },
  technical: {
    title: 'Deployment engineering diagnostic', summary: 'Engineering assessment',
    options: 'Technical alternatives and integration scope', economics: 'Unit economics and scenario inputs',
    tests: 'Pilot protocol and acceptance', prepare: 'Prerequisites and dependencies',
  },
  mixed: {
    title: 'Robot integration diagnostic', summary: 'Decision summary',
    options: 'Alternatives and investment', economics: 'Cost per accepted task',
    tests: 'Pilot and acceptance', prepare: 'Preparation and dependencies',
  },
};

const choices = {
  pilot: 'Run a first pilot', prepare: 'Prepare before a pilot', investigate: 'Investigate further first',
  other_approach: 'Use another approach', postpone: 'Postpone the investment',
};
const investment = { no_capex: 'No new capital investment', capex: 'Capital investment', recurring: 'Recurring commitment', unknown: 'Investment to establish' };
const mode = { current_process: 'Current process', process_improvement: 'Process improvement', purchase: 'Purchase', raas: 'Robots as a service', managed_service: 'Operated service' };
const readable = (s) => String(s ?? '').replace(/_/g, ' ');
const value = (o) => o?.status === 'ok' ? new Intl.NumberFormat('en', { maximumFractionDigits: 2 }).format(o.value) : 'Not estimable';

function economicsLines(economics, technical) {
  const file = economics?.scenario;
  const lines = economics?.notes ? [['Basis and limits', economics.notes]] : [];
  if (!file) return [...lines, ['Comparison pending', 'Add comparable task, workload and cost inputs to estimate the full cost.']];
  const result = E.computeAll(file);
  if (!result.ok || !result.results.length) return [...lines, ['Comparison pending', 'Comparable scenario results are not available.']];
  const unit = file.task.unit || 'accepted task';
  const fmt = (v) => v?.status === 'ok' ? `${file.currency} ${value(v)} per ${unit}` : 'Not estimable';
  lines.push(['Comparable scope', [file.task.name, file.task.acceptance, file.task.demand?.value == null ? null : `${file.task.demand.value} units/year`, file.task.horizon_years?.value == null ? null : `${file.task.horizon_years.value} years`].filter(Boolean).join(' · ')]);
  lines.push(['Current process', fmt(result.results[0].outputs.baseline_cost_per_accepted_task)]);
  for (const entry of result.results) {
    const output = entry.outputs.total_cost_per_accepted_task;
    lines.push([entry.label, fmt(output)]);
    if (technical && output?.missing?.length) lines.push(['Missing inputs', output.missing.map((path) => readable(path.split('.').at(-1))).join(', ')]);
    if (technical && entry.outputs.support_and_rework_hours?.status === 'ok') {
      lines.push(['Support and rework', `${value(entry.outputs.support_and_rework_hours)} hours/year`]);
    }
  }
  lines.push(['How to read this', 'Scenario estimates use the same demand and quality target. A quote may cover only one part of the rollout. Taxes, financing and discounting are excluded.']);
  return lines;
}

function reportBlocks(scope, content) {
  const answers = scope.answers ?? {};
  const audience = Object.hasOwn(language, answers.report_audience) ? answers.report_audience : 'mixed';
  const copy = language[audience];
  const blocks = [];
  const block = (title, entries) => blocks.push({ title, entries: entries.filter((entry) => entry[1]) });
  block(copy.summary, [['Recommendation', choices[content.recommendation]], ['', (audience === 'executive' ? content.business_summary : audience === 'technical' ? content.technical_summary : content.business_summary) || content.summary], ['Why', content.recommendation_rationale]]);
  if (audience === 'executive') block(copy.economics, economicsLines(content.economics, false));
  block('Current operation and evidence', [
    ['Decision to support', answers.decision], ['Work described by the company', answers.tasks?.join('\n\n')],
    ['Operating and quality conditions', answers.rules_and_exceptions], ['Line baseline and sources', answers.context_sources],
    ['Visual evidence submitted', answers.site_photos || answers.site_videos ? `${(answers.site_photos || '').split('\n').filter(Boolean).length} photo link(s) and ${(answers.site_videos || '').split('\n').filter(Boolean).length} video link(s). References are in the private case.` : 'No photo or video links in the approved scope.'],
    ['Professional visual findings', content.visual_findings || 'No separate professional visual assessment is recorded in this release.'],
  ]);
  if (scope.operation_evidence?.records?.length) {
    const evidence = scope.operation_evidence.records;
    const sources = evidence.filter(r => r.kind === 'media');
    const observations = evidence.filter(r => r.kind === 'observation');
    block('Recorded operation evidence in the approved scope', [
      ['Scope', scope.operation_evidence.note],
      ['Coverage', `${sources.length} source(s), ${observations.length} observation(s). Original media stays with the company. Complete records are in the private scope.`],
      ...sources.slice(0, 10).map(r => [r.data.title, `${r.data.source_context}\nSample coverage: ${r.data.sampling}`]),
      ...observations.slice(0, 20).map(r => [r.data.title, `${r.data.basis === 'ai_interpretation' ? 'AI interpretation' : 'Manual observation'}; ${r.data.status}; ${r.data.start_s}-${r.data.end_s} s. ${r.data.statement}\nLimits: ${r.data.limitations}\nReview: ${r.data.review_note || 'Not reviewed'}`]),
      ...(sources.length > 10 || observations.length > 20 ? [['Display limit', 'The complete private scope preserves additional records; this appendix lists the first ten sources and twenty observations.']] : []),
    ]);
  }
  const physical = (scope.operation_evidence?.records ?? []).filter(r => r.data?.schema === 'whyhumanoid.physical-comparison/1');
  if (physical.length) block('Physical comparisons in the approved evidence', physical.slice(0, 4).flatMap(r => [
    [r.data.inputs.title, `${r.data.summary} Runtime ${r.data.runtime_revision}. Recorded by the team; not hardware acceptance.${r.source_changed ? ' Linked evidence had changed: revisit the comparison.' : ''}`],
    ['Input provenance and scene gaps', `Mass: ${r.data.inputs.mass.basis}, ${r.data.inputs.mass.source_note}. Friction: ${r.data.inputs.friction.basis}, ${r.data.inputs.friction.source_note}. ${r.data.inputs.scene_note}`],
    ...r.data.results.map(run => { const a = r.data.inputs.alternatives.find(a => a.id === run.alternative_id); return [a.label + ' / ' + run.condition, `${run.status}. ${a.model.name}, ${a.engine}. ${a.mapping_note}. ${run.metrics ? `Simulated travel ${run.metrics.maximumObjectTravelM.toFixed(3)} m; lift ${run.metrics.maximumLiftM.toFixed(3)} m; elapsed ${run.metrics.elapsed_s.toFixed(2)} s.` : run.error}`]; }),
    ['Comparison limits', r.data.comparability.note],
  ]));
  block(copy.prepare, (content.preparation ?? []).map((p) => [p.title, p.details || p.title]));
  const alternatives = content.alternatives ?? [];
  for (const group of [
    { title: 'Changes without new capital investment', rows: alternatives.filter((x) => x.investment === 'no_capex') },
    { title: copy.options, rows: alternatives.filter((x) => x.investment !== 'no_capex') },
  ]) {
    if (group.rows.length) block(group.title, group.rows.flatMap((o, i) => [
      [`${i + 1}. ${o.title}`, [mode[o.commercial_mode], investment[o.investment], o.provider].filter(Boolean).join(' · ') || readable(o.approach) || 'Option under consideration'],
      ['What changes', o.proposal], ['Evidence', o.evidence], ['Constraints', o.constraints],
      ['Setup, training and safety', o.setup_scope], ['Operation, maintenance and exit', o.operating_scope],
      ['Who is responsible', o.responsibility], ['Dependencies and overlap', o.dependencies], ['What to verify', o.proof_needed],
      ['Quote', o.quote_amount != null ? [o.quote_amount, o.quote_currency, o.quote_scope, readable(o.quote_basis), o.quote_date].filter(Boolean).join(' · ') : 'Amount pending'],
      ['Sources', o.source_urls?.join('\n')],
    ]));
  }
  if (audience !== 'executive') block(copy.economics, economicsLines(content.economics, audience === 'technical'));
  block('Task priorities and requirements', [
    ...(content.priorities ?? []).map((p) => [p.task, `${readable(p.priority)} · ${p.rationale}`]),
    ...(content.requirements ?? []).map((r) => [r.title, [r.level, r.evidence, r.unknowns, r.validation_questions].filter(Boolean).join(' · ')]),
  ]);
  block('Provider options', [
    ...(content.providers ?? []).map((p) => [p.name, [p.role, p.coverage, p.rationale, p.source_urls?.join('\n')].filter(Boolean).join('\n')]),
    ['Coverage of the shortlist', content.provider_scope_note],
  ]);
  if (content.pilot) block(copy.tests, [
    ['Scope', content.pilot.scope], ['Measures', content.pilot.measures], ['Targets', content.pilot.targets],
    ['Acceptance', content.pilot.acceptance], ['When to review', content.pilot.review_criteria],
    ['Stop criteria', content.pilot.stop_criteria], ['Next decisions', content.pilot.next_decisions],
  ]);
  block('Actions and milestones', [
    ...(content.actions ?? []).map((a) => [a.title, [a.owner_label, a.due_on, a.details, a.blocked_reason].filter(Boolean).join(' · ') || 'Details in the private Planner.']),
    ...(content.milestones ?? []).map((m) => [m.title, [m.due_on, m.details].filter(Boolean).join(' · ') || 'See the private Planner.']),
  ]);
  return { copy, audience, blocks };
}

// Standard PDF fonts support all Western European characters in WinAnsi. Substitute only glyphs they cannot encode.
function printable(text, font) {
  const substitutions = { 'π': 'pi', '≥': '>=', '≤': '<=', '−': '-', '→': ' to ' };
  return [...String(text).normalize('NFC')].map((c) => {
    try { font.encodeText(c); return c; }
    catch { return substitutions[c] || '?'; }
  }).join('');
}

export async function renderAgenteReport({ scope, content, releaseId, date, publicSampleUrl }) {
  const document = await PDFDocument.create({ updateMetadata: false });
  document.setTitle(publicSampleUrl ? 'Why Humanoid? | AGENTE sample report' : 'Why Humanoid? | AGENTE');
  document.setAuthor('Why Humanoid?');
  document.setCreationDate(new Date(`${date}T00:00:00Z`));
  const regular = await document.embedFont(StandardFonts.Helvetica);
  const bold = await document.embedFont(StandardFonts.HelveticaBold);
  const { copy, blocks } = reportBlocks(scope, content);
  const width = 595, height = 842, margin = 52;
  const ink = rgb(0.1, 0.13, 0.15), muted = rgb(0.34, 0.4, 0.43), accent = rgb(0.37, 0.28, 0.07);
  let page, y;
  function nextPage() {
    page = document.addPage([width, height]);
    page.drawRectangle({ x: 0, y: 0, width, height, color: rgb(1, 1, 1) });
    page.drawText('WHY HUMANOID?  /  AGENTE', { x: margin, y: 799, font: bold, size: 10, color: accent });
    page.drawLine({ start: { x: margin, y: 786 }, end: { x: width - margin, y: 786 }, color: accent, thickness: 0.7 });
    y = 762;
  }
  function wrapLine(text, font, size) {
    const max = width - margin * 2;
    const rows = [];
    let row = '';
    for (const word of printable(text, font).trim().split(/\s+/)) {
      const withWord = row ? row + ' ' + word : word;
      if (font.widthOfTextAtSize(withWord, size) <= max) { row = withWord; continue; }
      if (row) rows.push(row);
      row = '';
      for (const c of word) {
        if (font.widthOfTextAtSize(row + c, size) > max) { rows.push(row); row = ''; }
        row += c;
      }
    }
    if (row) rows.push(row);
    return rows;
  }
  function write(text, { font = regular, size = 10.5, color = ink } = {}) {
    for (const paragraph of String(text).split(/\r?\n/)) {
      if (!paragraph.trim()) { y -= size; continue; }
      for (const row of wrapLine(paragraph, font, size)) {
        if (y < 66) nextPage();
        page.drawText(row, { x: margin, y, font, size, color });
        y -= size * 1.37;
      }
    }
  }
  nextPage();
  write(copy.title, { font: bold, size: 24 });
  if (scope.answers?.company_name) write(scope.answers.company_name, { size: 15 });
  write(`${publicSampleUrl ? 'Public sample · fictional case' : 'Private report'} · ${date} · ${releaseId}`, { color: muted });
  if (scope.case_revision != null) write(`${publicSampleUrl ? 'Sample case revision' : 'Approved case revision'} ${scope.case_revision}`, { color: muted });
  if (publicSampleUrl) {
    addTextLink(page, 'Open this case in the Planner demo', publicSampleUrl, { x: margin, y, font: bold, size: 10, color: accent });
    y -= 13;
  }
  y -= 10;
  write('Same AGENTE method as the Deployment Planner', { font: bold, size: 11, color: accent });
  let top = y - 2;
  const column = (width - 2 * margin) / 3;
  for (const [i, step] of AGENTE_STEPS.entries()) {
    const x = margin + (i % 3) * column;
    if (i === 3) top -= 25;
    drawMethodIcon(page, step, x, top);
    page.drawText(step.title, { x: x + 26, y: top - 13, font: regular, size: 10, color: ink });
  }
  y = top - 35;
  addTextLink(page, AGENTE_LINK, AGENTE_URL, { x: margin, y, font: bold, size: 10, color: accent });
  y -= 8;
  for (const { title, entries } of blocks) {
    if (!entries.length) continue;
    if (y < 145) nextPage();
    y -= 18;
    write(title, { font: bold, size: 15, color: accent });
    y -= 5;
    for (const [label, text] of entries) {
      if (label && y < 95) nextPage();
      if (label) write(label, { font: bold, size: 10.5 });
      write(text);
      y -= 6;
    }
  }
  for (const [index, sheet] of document.getPages().entries()) {
    sheet.drawText(`${publicSampleUrl ? 'Fictional example · public sample' : 'Private deployment diagnostic'}   |   ${index + 1} / ${document.getPageCount()}`, { x: margin, y: 33, font: regular, size: 9, color: muted });
  }
  return document.save();
}
