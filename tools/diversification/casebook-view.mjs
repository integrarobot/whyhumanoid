// Print HTML of the free casebook "Ten European industrial diversification cases", in English and Spanish, from the
// editable source cases.json. Same visual system as the public sample reports (tools/planner-report): A4 sheets,
// Instrument Serif and Sans, JetBrains Mono, black paper and the brand amber. The approved logo is embedded as is.
import { readFileSync } from 'node:fs';
import { companyName, loadCases } from './model.mjs';
import { CAMPAIGN_ID, PATHS } from './offer.mjs';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const SITE = 'https://whyhumanoid.com';

export const CASEBOOK_TITLE = {
  en: 'Why Humanoid? | Ten European industrial diversification cases',
  es: 'Why Humanoid? | Diez casos europeos de diversificación industrial',
};

const T = {
  en: {
    coverTitle: 'From the factory<br>to the humanoid',
    coverSub: 'Ten European industrial<br>diversification cases',
    coverLead: 'How established manufacturers moved their competence into robotics, and what a smaller supplier can learn from each move.',
    coverFacts: (d) => `Free casebook · sources checked ${d}`,
    coverNote: 'Public sources only. Each case separates what was announced, offered, documented or planned. No sales, margins or volumes are estimated.',
    running: 'Industrial diversification',
    footer: 'Why Humanoid? by Integrarobot · free casebook',
    guideH: 'How to read the cases',
    guideLead: 'Each case follows the same order: original competence, how it was adapted, the named product or partnership, its maturity, the limits of the evidence and a practical lesson.',
    relationsH: 'Four kinds of relation',
    relationsP: 'Robotics-adjacent cases (a company building its own robot) are kept apart from supply to humanoids. An offer on a website is not a sale, and a plan is not a delivery.',
    summaryH: 'The ten cases',
    tableHead: ['Company', 'Country', 'Relation'],
    method: 'Sources are company pages, press releases and case studies, opened and checked on the date shown. Dates are publication dates as the source gives them. Where a page has no date, the casebook says so.',
    fields: { competence: 'Original competence', adaptation: 'Adaptation', product: 'Named product or partnership', maturity: 'Maturity', limits: 'Limits of the evidence', lesson: 'Lesson for a smaller supplier' },
    sourcesH: 'Sources',
    published: 'published',
    undated: 'no date on the page',
    checked: 'checked',
    lessonsH: 'What the ten cases have in common',
    lessonsLead: 'Patterns a manufacturer can use before deciding whether to enter.',
    lessons: [
      ['Start from a subsystem, not from the robot', 'Joints, hands, sensing, power and structure each buy different parts and processes. Choose one.'],
      ['Separate the stages', 'Offered, announced, documented in a named robot, and planned are different levels of evidence. Plan your investment on the level you can verify.'],
      ['The transferable asset is often a capability', 'Industrialisation at automotive quality, inspection or micro-precision can matter more than the original product.'],
      ['Look for a first reference', 'A documented case with one robot maker or research group opened doors for a catalogue product.'],
      ['Watch your own customers', 'Several large manufacturers are both buyers and suppliers of humanoid technology. What they test today shapes what their suppliers will be asked for.'],
      ['Set a stop criterion before the first test', 'Agree in advance which result, cost or silence from buyers ends the attempt.'],
    ],
    nextH: 'Apply the analysis to your company',
    nextP: 'The industrial diversification report applies this kind of analysis privately to your processes, capacity and constraints, and ranks the routes worth testing first.',
    nextLink: 'Read about the report',
    replacedH: 'Candidates considered and replaced',
    replacedP: 'These were reviewed and left out because the sources found did not show humanoid-specific supply.',
    checkedAll: (d) => `All sources checked on ${d}.`,
    pageOf: (a, b) => `${a} / ${b}`,
  },
  es: {
    coverTitle: 'De la fábrica<br>al humanoide',
    coverSub: 'Diez casos europeos de<br>diversificación industrial',
    coverLead: 'Cómo fabricantes consolidados llevaron su competencia a la robótica y qué puede aprender un proveedor más pequeño de cada paso.',
    coverFacts: (d) => `Casos gratuitos · fuentes comprobadas el ${d}`,
    coverNote: 'Solo fuentes públicas. Cada caso separa lo anunciado, lo ofrecido, lo documentado y lo planeado. No se estiman ventas, márgenes ni volúmenes.',
    running: 'Diversificación industrial',
    footer: 'Why Humanoid? de Integrarobot · casos gratuitos',
    guideH: 'Cómo leer los casos',
    guideLead: 'Cada caso sigue el mismo orden: competencia original, cómo se adaptó, el producto o la alianza con nombre, su madurez, los límites de la evidencia y una lección práctica.',
    relationsH: 'Cuatro tipos de relación',
    relationsP: 'Los casos adyacentes a la robótica (una empresa que fabrica su propio robot) se separan del suministro a humanoides. Una oferta en una web no es una venta y un plan no es una entrega.',
    summaryH: 'Los diez casos',
    tableHead: ['Empresa', 'País', 'Relación'],
    method: 'Las fuentes son páginas de empresa, notas de prensa y casos de éxito, abiertas y comprobadas en la fecha indicada. Las fechas son las de publicación que da la fuente. Si una página no tiene fecha, se dice.',
    fields: { competence: 'Competencia original', adaptation: 'Adaptación', product: 'Producto o alianza con nombre', maturity: 'Madurez', limits: 'Límites de la evidencia', lesson: 'Lección para un proveedor más pequeño' },
    sourcesH: 'Fuentes',
    published: 'publicada',
    undated: 'la página no tiene fecha',
    checked: 'comprobada',
    lessonsH: 'Qué tienen en común los diez casos',
    lessonsLead: 'Pautas que un fabricante puede usar antes de decidir si entra.',
    lessons: [
      ['Empieza por un subsistema, no por el robot', 'Articulaciones, manos, sensores, energía y estructura compran piezas y procesos distintos. Elige uno.'],
      ['Separa las fases', 'Ofrecido, anunciado, documentado en un robot concreto y planeado son niveles de evidencia distintos. Planifica la inversión según el nivel que puedas comprobar.'],
      ['Lo transferible suele ser una capacidad', 'Industrializar con calidad de automoción, inspeccionar o trabajar con microprecisión puede importar más que el producto original.'],
      ['Busca una primera referencia', 'Un caso documentado con un fabricante de robots o un grupo de investigación abrió puertas a un producto de catálogo.'],
      ['Observa a tus propios clientes', 'Varios grandes fabricantes son a la vez compradores y proveedores de tecnología para humanoides. Lo que prueban hoy marca lo que pedirán mañana a sus proveedores.'],
      ['Fija un criterio de parada antes de la primera prueba', 'Acuerda de antemano qué resultado, qué coste o qué silencio de los compradores pone fin al intento.'],
    ],
    nextH: 'Aplica el análisis a tu empresa',
    nextP: 'El informe de diversificación industrial aplica este tipo de análisis, de forma privada, a tus procesos, tu capacidad y tus límites, y ordena las vías que merece la pena probar primero.',
    nextLink: 'Más información sobre el informe',
    replacedH: 'Candidatos revisados y sustituidos',
    replacedP: 'Se revisaron y se dejaron fuera porque las fuentes encontradas no mostraban suministro específico para humanoides.',
    checkedAll: (d) => `Todas las fuentes comprobadas el ${d}.`,
    pageOf: (a, b) => `${a} / ${b}`,
  },
};

const MONTHS = {
  en: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
  es: ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'],
};
export function formatDate(d, lang) {
  if (!d) return null;
  const [y, m, day] = d.split('-').map(Number);
  const month = MONTHS[lang][m - 1];
  if (!day) return lang === 'es' ? `${month} de ${y}` : `${month} ${y}`;
  return lang === 'es' ? `${day} de ${month} de ${y}` : `${day} ${month} ${y}`;
}

const fonts = [
  ['Instrument Serif', 400, 'InstrumentSerif-Regular.woff2', 'woff2'],
  ['Instrument Sans', 400, 'InstrumentSans-latin-400.ttf', 'truetype'],
  ['Instrument Sans', 600, 'InstrumentSans-latin-600.ttf', 'truetype'],
  ['JetBrains Mono', 400, 'JetBrainsMono-Regular.ttf', 'truetype'],
];
const embeddedFonts = () => fonts.map(([family, weight, file, format]) => {
  const b64 = readFileSync(new URL(`../planner-report/fonts/${file}`, import.meta.url)).toString('base64');
  return `@font-face{font-family:'${family}';font-weight:${weight};font-style:normal;font-display:block;src:url(data:font/${format === 'woff2' ? 'woff2' : 'ttf'};base64,${b64}) format('${format}');}`;
}).join('\n');
const logo = () => `data:image/svg+xml;base64,${readFileSync(new URL('../../assets/whyhumanoid-logo.svg', import.meta.url)).toString('base64')}`;

const EXTRA_CSS = `
.content { font-size: 9.7pt; line-height: 1.46; }
.content h1 { font-size: 25pt; }
.brandline { display: flex; align-items: center; gap: 4mm; margin-bottom: 12mm; font: 400 15pt var(--serif); }
.brandline img { width: 13mm; height: 13mm; }
.case-head { display: flex; justify-content: space-between; gap: 6mm; align-items: baseline; margin-bottom: 2mm; color: var(--muted); font: 8.5pt var(--mono); }
.relation { display: inline-block; margin: 0 0 4mm; padding: 1.2mm 2.4mm; border: 1px solid var(--amber); color: var(--amber); font: 8.2pt/1.3 var(--mono); }
.relation.robot_maker { border-color: var(--green); color: var(--green); }
.fields { display: grid; grid-template-columns: 1fr 1fr; gap: 0 7mm; }
.fields div { padding: 2.4mm 0; border-top: 1px solid var(--line); break-inside: avoid; }
.fields div.wide { grid-column: 1 / -1; }
.fields h3 { margin: 0 0 1mm; color: var(--amber); font: 600 8.6pt/1.3 var(--sans); letter-spacing: .02em; }
.fields p { margin: 0; }
.fields .lesson { border-left: 2.5pt solid var(--green); background: #151b15; padding: 2.6mm 3.6mm; border-top: 0; margin-top: 2mm; }
.fields .lesson h3 { color: var(--green); }
.srcs { margin: 3mm 0 0; padding: 0; list-style: none; font: 7.8pt/1.45 var(--mono); color: var(--muted); }
.srcs li { margin: 0 0 1.4mm; overflow-wrap: anywhere; }
.srcs a { color: var(--paper); }
.rel-list { margin: 3mm 0; padding: 0; list-style: none; }
.rel-list li { display: grid; grid-template-columns: 6mm 1fr; gap: 2mm; margin: 1.6mm 0; }
.rel-list i { display: block; width: 4mm; height: 4mm; margin-top: .8mm; border: 1.3pt solid var(--amber); }
.rel-list i.robot_maker { border-color: var(--green); }
.lesson-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 3.5mm 7mm; margin: 4mm 0; }
.lesson-grid div { border-top: 1px solid var(--line); padding-top: 2.5mm; }
.lesson-grid b { display: block; color: var(--amber); margin-bottom: 1mm; }
.all-sources { font: 7pt/1.38 var(--mono); color: var(--muted); column-count: 2; column-gap: 7mm; }
.all-sources > div { break-inside: avoid; }
.all-sources h3 { margin: 3mm 0 1mm; color: var(--paper); font: 600 8.6pt var(--sans); }
.all-sources p { margin: 0 0 1mm; overflow-wrap: anywhere; }
.all-sources a { color: var(--paper); }
`;

export function casebookPageCount() {
  return loadCases().cases.length + 4;
}

export function renderCasebookHtml(lang) {
  const t = T[lang];
  const book = loadCases();
  const total = casebookPageCount();
  const code = (n) => String(n).padStart(2, '0');
  const sheet = (n, content, extra = '') => `<section class="sheet ${extra}" id="page-${code(n)}">
<header class="running"><b>Why Humanoid?</b><span>${esc(t.running)}</span></header>
<div class="content">${content}</div>
<footer class="footer"><span>${esc(t.footer)}</span><span>${t.pageOf(code(n), code(total))}</span></footer>
</section>`;
  const checked = formatDate(book.checked_at, lang);
  const pageUrl = `${SITE}${PATHS[lang]}`;
  const srcLine = (s) => `<a href="${esc(s.url)}">${esc(s.publisher)}: ${esc(s.title)}</a> · ${s.published ? `${t.published} ${esc(formatDate(s.published, lang))}` : esc(t.undated)} · ${t.checked} ${esc(formatDate(s.checked, lang))}`;

  const cover = sheet(1, `
<div class="brandline"><img src="${logo()}" alt="Why Humanoid? logo"><span>Why Humanoid?</span></div>
<h1 class="cover-title">${t.coverTitle}</h1>
<p class="cover-subtitle">${t.coverSub}</p>
<p class="lead">${esc(t.coverLead)}</p>
<p class="cover-facts">${esc(t.coverFacts(checked))}<br>${esc(CAMPAIGN_ID)}</p>
<aside class="callout"><strong>${esc(t.relationsH)}</strong><p>${esc(t.relationsP)}</p></aside>
<p class="cover-note">${esc(t.coverNote)}</p>`, 'cover');

  const summaryRows = book.cases.map((c, i) => `<tr><th scope="row"><a href="#page-${code(i + 3)}">${code(i + 1)} ${esc(companyName(c, lang))}</a></th><td>${esc(c.country[lang])}</td><td>${esc(book.relations[c.relation][lang])}</td></tr>`).join('');
  const guide = sheet(2, `
<h1>${esc(t.guideH)}</h1>
<p class="lead">${esc(t.guideLead)}</p>
<ul class="rel-list">${Object.entries(book.relations).map(([k, v]) => `<li><i class="${k}"></i><span>${esc(v[lang])}</span></li>`).join('')}</ul>
<h2>${esc(t.summaryH)}</h2>
<table><colgroup><col style="width:43%"><col style="width:20%"><col></colgroup><thead><tr>${t.tableHead.map((h) => `<th scope="col">${esc(h)}</th>`).join('')}</tr></thead><tbody>${summaryRows}</tbody></table>
<p>${esc(t.method)}</p>`);

  const cases = book.cases.map((c, i) => sheet(i + 3, `
<p class="case-head"><span>${code(i + 1)} / ${code(book.cases.length)}</span><span>${esc(c.country[lang])}</span></p>
<h1>${esc(companyName(c, lang))}</h1>
<p class="lead">${esc(c.headline[lang])}</p>
<p class="relation ${c.relation}">${esc(book.relations[c.relation][lang])}</p>
<div class="fields">
<div><h3>${esc(t.fields.competence)}</h3><p>${esc(c.competence[lang])}</p></div>
<div><h3>${esc(t.fields.adaptation)}</h3><p>${esc(c.adaptation[lang])}</p></div>
<div class="wide"><h3>${esc(t.fields.product)}</h3><p>${esc(c.product[lang])}</p></div>
<div><h3>${esc(t.fields.maturity)}</h3><p>${esc(c.maturity[lang])}</p></div>
<div><h3>${esc(t.fields.limits)}</h3><p>${esc(c.limits[lang])}</p></div>
<div class="wide lesson"><h3>${esc(t.fields.lesson)}</h3><p>${esc(c.lesson[lang])}</p></div>
</div>
<h2 style="font-size:13pt;margin-top:4mm">${esc(t.sourcesH)}</h2>
<ul class="srcs">${c.sources.map((s) => `<li>${srcLine(s)}</li>`).join('')}</ul>`)).join('\n');

  const n = book.cases.length;
  const lessons = sheet(n + 3, `
<h1>${esc(t.lessonsH)}</h1>
<p class="lead">${esc(t.lessonsLead)}</p>
<div class="lesson-grid">${t.lessons.map(([h, p]) => `<div><b>${esc(h)}</b>${esc(p)}</div>`).join('')}</div>
<aside class="callout"><strong>${esc(t.nextH)}</strong><p>${esc(t.nextP)}</p><p><a href="${esc(pageUrl)}">${esc(t.nextLink)}: ${esc(pageUrl.replace('https://', ''))}</a></p></aside>`);

  const sources = sheet(n + 4, `
<h1>${esc(t.sourcesH)}</h1>
<div class="all-sources">${book.cases.map((c, i) => `<div><h3>${code(i + 1)} ${esc(companyName(c, lang))}</h3>${c.sources.map((s) => `<p>${esc(s.publisher)}, ${s.published ? esc(formatDate(s.published, lang)) : esc(t.undated)}<br><a href="${esc(s.url)}">${esc(s.url)}</a></p>`).join('')}</div>`).join('')}
<div><h3>${esc(t.replacedH)}</h3><p>${esc(t.replacedP)}</p>${book.considered_and_replaced.map((r) => `<p><a href="${esc(r.url)}">${esc(r.company)}</a>: ${esc(r.reason[lang])}</p>`).join('')}</div></div>
<p class="srcs">${esc(t.checkedAll(checked))}</p>`);

  return `<!doctype html>
<html lang="${lang}"><head><meta charset="utf-8"><title>${esc(CASEBOOK_TITLE[lang])}</title><style>
${embeddedFonts()}
${readFileSync(new URL('../planner-report/report.css', import.meta.url), 'utf8')}
${EXTRA_CSS}
</style></head>
<body><main>${cover}\n${guide}\n${cases}\n${lessons}\n${sources}</main></body></html>\n`;
}
