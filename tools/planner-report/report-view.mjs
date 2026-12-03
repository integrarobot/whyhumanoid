import { readFileSync } from 'node:fs';
import { AGENTE_URL, chapters, DEMO_URL } from './palletising-chapters.mjs';
import { palletisingDemo } from '../planner-demo.mjs';
import { esc } from '../editorial-view.mjs';
import { renderAgenteOverview } from '../agente-view.mjs';

export const REPORT_TITLE = 'Why Humanoid? | Palletising sample report';
export const REPORT_PAGES = chapters.length + 2;
const code = (page) => String(page).padStart(2, '0');

const files = [
  ['Instrument Serif', 400, 'InstrumentSerif-Regular.woff2', 'woff2'],
  ['Instrument Sans', 400, 'InstrumentSans-latin-400.ttf', 'truetype'],
  ['Instrument Sans', 600, 'InstrumentSans-latin-600.ttf', 'truetype'],
  ['JetBrains Mono', 400, 'JetBrainsMono-Regular.ttf', 'truetype'],
];

const embeddedFonts = () => files.map(([family, weight, file, format]) => {
  const b64 = readFileSync(new URL(`./fonts/${file}`, import.meta.url)).toString('base64');
  return `@font-face{font-family:'${family}';font-weight:${weight};font-style:normal;font-display:block;src:url(data:font/${format === 'woff2' ? 'woff2' : 'ttf'};base64,${b64}) format('${format}');}`;
}).join('\n');

function sheet(page, group, content, extra = '') {
  return `<section class="sheet ${extra}" id="page-${code(page)}">
<header class="running"><b>Why Humanoid?</b><span>AGENTE · ${esc(group)}</span></header>
<div class="content">${content}</div>
<footer class="footer"><span>Fictional example · ${esc(palletisingDemo.caseId)}</span><span>${code(page)} / ${REPORT_PAGES}</span></footer>
</section>`;
}
const toc = (pages, offset) => `<div class="toc-col">${pages.map(({title}, i) =>
  `<a href="#page-${code(i + offset + 3)}"><span>${code(i + offset + 1)} ${esc(title)}</span><span>${code(i + offset + 3)}</span></a>`
).join('')}</div>`;

export function renderDemoReportHtml() {
  const name = palletisingDemo.scope.answers.company_name;
  const cover = sheet(1, 'Robot integration diagnostic', `
<h1 class="cover-title">Palletising<br>the packing line</h1>
<p class="cover-subtitle">A deployment decision<br>and pilot proposal</p>
<p class="lead">${esc(name)}</p>
<p>Robot integration diagnostic by Why Humanoid? and Integrarobot.</p>
<p class="cover-facts">Public sample · ${esc(palletisingDemo.date)}<br>${esc(palletisingDemo.caseId)} · revision ${palletisingDemo.scope.case_revision}</p>
<aside class="callout"><strong>Proposed decision</strong><p>${esc(palletisingDemo.content.summary)}</p></aside>
<div class="report-links"><a href="${DEMO_URL}">Open the same Planner case</a></div>
${renderAgenteOverview(undefined, { methodUrl: AGENTE_URL })}
<p class="cover-note">This public sample applies AGENTE to a fictional case. The company, costs and operating inputs are illustrative.</p>`, 'cover');

  const split = Math.ceil(chapters.length / 2);
  const index = sheet(2, 'Guide to the report', `
<h1>Guide to the report</h1>
<p class="lead">Start with the decision, then work through the evidence, the options and the tests the case needs before a commitment.</p>
<nav class="toc" aria-label="Report contents">${toc(chapters.slice(0, split), 0)}${toc(chapters.slice(split), split)}</nav>
<aside class="callout"><strong>One case in two formats</strong><p>The public Planner demo shows the same task, options, unit costs and pilot. The report adds the assumptions, economic sensitivities, site-readiness checks and decision gates behind them.</p></aside>
<div class="report-links"><a href="${DEMO_URL}">Open the Planner demo</a></div>`);

  const body = chapters.map(({title, group, lead, html}, i) => sheet(i + 3, group, `
<h1>${code(i + 1)} ${esc(title)}</h1>
<p class="lead">${esc(lead)}</p>
${html}`
  )).join('\n');

  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>${REPORT_TITLE}</title><style>
${embeddedFonts()}
${readFileSync(new URL('./report.css', import.meta.url), 'utf8')}
</style></head>
<body><main>${cover}\n${index}\n${body}</main></body></html>\n`;
}
