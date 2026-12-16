// One A4 portrait sheet per company for the ten European diversification cases (WH-DIVERSIFICATION-ES-20261216,
// draft). Texts: casos-es.json (Javier, final) and casos-en.json (translation). fecha_prevista is internal and is never
// rendered. Logos: the companies' original files in logos/, embedded unchanged on a white panel; provenance in
// logos/provenance.json. Same visual system as the site: black, amber, bone, Instrument Serif and Sans, JetBrains Mono.
import { readFileSync, existsSync } from 'node:fs';

const here = (p) => new URL(p, import.meta.url);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const font = (f) => `url(data:font/ttf;base64,${readFileSync(here(`../planner-report/fonts/${f}`)).toString('base64')})`;

export const LOGOS = JSON.parse(readFileSync(here('./logos/provenance.json'), 'utf8'));
export const loadSheets = (lang) => JSON.parse(readFileSync(here(`./casos-${lang}.json`), 'utf8'));

const T = {
  es: {
    context: 'Contexto', change: 'Qué cambia', test: 'Qué probaría en tu fábrica', evidence: 'Qué acredita la fuente',
    question: 'Pregunta para tu equipo', sources: 'Fuentes', series: 'Diez casos europeos de diversificación industrial',
    independent: 'Caso independiente, sin patrocinio.', logo: 'Logotipo de', title: 'Diversificación industrial',
  },
  en: {
    context: 'Context', change: 'What changes', test: 'What I would test in your factory', evidence: 'What the source shows',
    question: 'A question for your team', sources: 'Sources', series: 'Ten European industrial diversification cases',
    independent: 'Independent case, not sponsored.', logo: 'Logo of', title: 'Industrial diversification',
  },
};

export const slug = (empresa) => empresa.toLowerCase().replace(/[^a-z0-9]+/g, '');
const pad = (n) => String(n).padStart(2, '0');
const shortUrl = (u) => { const x = new URL(u); return (x.host.replace(/^www\./, '') + x.pathname).replace(/\/$/, '') + (x.search.length < 20 ? x.search : ''); };

function logoImg(c, t) {
  const meta = LOGOS[slug(c.empresa)];
  if (!meta) throw new Error(`No logo provenance for ${c.empresa}`);
  const file = here(`./logos/${meta.file}`);
  if (!existsSync(file)) return `<div class="logo logo-missing" style="height:${meta.height_mm}mm">${esc(t.logo)} ${esc(c.empresa)}: pendiente del archivo original</div>`;
  const mime = meta.file.endsWith('.svg') ? 'image/svg+xml' : 'image/png';
  let bytes = readFileSync(file);
  // Some logos were saved from the page's inline markup without the SVG namespace, which an <img> needs. The namespace
  // is added at embed time only; the drawing and the stored file are unchanged.
  if (mime === 'image/svg+xml' && !/<svg[^>]*xmlns=/.test(bytes.toString())) bytes = Buffer.from(bytes.toString().replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg"'));
  const src = `data:${mime};base64,${bytes.toString('base64')}`;
  return `<img class="logo" style="height:${meta.height_mm}mm" src="${src}" alt="${esc(t.logo)} ${esc(c.empresa)}">`;
}

function band(items) {
  return items.map((s) => {
    const [a, b] = s.split(' • ');
    return b ? `<div><b>${esc(a)}</b><span>${esc(b)}</span></div>` : `<div><b class="solo">${esc(a)}</b></div>`;
  }).join('');
}

export function renderSheet(c, lang, total) {
  const t = T[lang];
  return `<section class="sheet" id="caso-${pad(c.numero)}">
  <header class="head">${logoImg(c, t)}<div class="meta"><span>${pad(c.numero)} / ${pad(total)}</span><span>${esc(c.pais)}</span></div></header>
  <p class="kicker">${t.title}</p>
  <h1>${esc(c.titular)}</h1>
  <div class="cols top"><p class="lead">${esc(c.entrada)}</p><div><h2>${t.context}</h2><p>${esc(c.contexto)}</p></div></div>
  <div class="band">${band(c.franja)}</div>
  <div class="cols"><div><h2>${t.change}</h2><p>${esc(c.cambio)}</p></div><div class="test"><h2>${t.test}</h2><p>${esc(c.prueba_propuesta)}</p></div></div>
  <div class="evidence"><h2>${t.evidence}</h2><p>${esc(c.evidencia)}</p></div>
  <div class="question"><h2>${t.question}</h2><p>${esc(c.pregunta)}</p></div>
  <div class="sources"><h2>${t.sources}</h2><ol>${c.fuentes.map((u) => `<li><a href="${esc(u)}">${esc(shortUrl(u))}</a></li>`).join('')}</ol></div>
  <footer class="foot"><img src="BRAND" alt="Why Humanoid?"><span>whyhumanoid.com · ${t.series}</span><span>${t.independent}</span></footer>
</section>`;
}

export function renderSheetsHtml(lang, only) {
  const cases = loadSheets(lang);
  const list = only ? cases.filter((c) => only.includes(c.numero)) : cases;
  const brand = `data:image/svg+xml;base64,${readFileSync(here('../../assets/whyhumanoid-logo.svg')).toString('base64')}`;
  const body = list.map((c) => renderSheet(c, lang, cases.length)).join('\n').replaceAll('src="BRAND"', `src="${brand}"`);
  return `<!doctype html><html lang="${lang === 'es' ? 'es-ES' : 'en-GB'}"><head><meta charset="utf-8"><title>${T[lang].title}</title><style>${css()}</style></head><body>${body}</body></html>`;
}

function css() {
  return `
@font-face { font-family: 'Instrument Serif'; src: ${font('InstrumentSerif-Regular.ttf')}; }
@font-face { font-family: 'Instrument Sans'; font-weight: 400; src: ${font('InstrumentSans-latin-400.ttf')}; }
@font-face { font-family: 'Instrument Sans'; font-weight: 600; src: ${font('InstrumentSans-latin-600.ttf')}; }
@font-face { font-family: 'JetBrains Mono'; src: ${font('JetBrainsMono-Regular.ttf')}; }
@page { size: A4; margin: 0; }
:root { --ink: #0b0c0e; --paper: #eae6dd; --amber: #f0a23b; --muted: #a8a9a3; --line: #343638; }
* { box-sizing: border-box; }
html, body { margin: 0; background: var(--ink); color: var(--paper); font-family: 'Instrument Sans', sans-serif; }
a { color: var(--amber); text-decoration: none; }
.sheet { position: relative; display: flex; flex-direction: column; width: 210mm; height: 297mm; padding: 0 16mm 26mm; overflow: hidden; break-after: page;
  background: var(--ink); print-color-adjust: exact; -webkit-print-color-adjust: exact; }
.head { display: flex; align-items: center; justify-content: space-between; margin: 0 -16mm; padding: 9mm 16mm;
  height: 40mm; background: #ffffff; border-bottom: 2.4mm solid var(--amber); }
.logo-missing { display: flex; align-items: center; padding: 0 4mm; border: 1px dashed #c00; color: #c00; font: 8pt 'JetBrains Mono', monospace; }
.logo { display: block; max-width: 120mm; object-fit: contain; }
.meta { display: flex; flex-direction: column; align-items: flex-end; gap: 1.5mm; color: #0b0c0e; font: 9pt 'JetBrains Mono', monospace; letter-spacing: .06em; }
.meta span:first-child { font-size: 15pt; color: #0b0c0e; }
.kicker { margin: 8mm 0 2mm; color: var(--amber); font: 9pt 'JetBrains Mono', monospace; letter-spacing: .1em; text-transform: uppercase; }
h1 { margin: 0 0 6mm; font: 400 31pt/1.06 'Instrument Serif', serif; }
h2 { margin: 0 0 1.6mm; color: var(--amber); font: 400 8pt 'JetBrains Mono', monospace; letter-spacing: .08em; text-transform: uppercase; }
p { margin: 0; font: 10.2pt/1.48 'Instrument Sans', sans-serif; }
.cols { display: grid; grid-template-columns: 1fr 1fr; gap: 8mm; }
.top .lead { font: 400 15pt/1.3 'Instrument Serif', serif; color: var(--paper); }
.band { display: grid; grid-template-columns: repeat(3, 1fr); margin: 10mm -16mm; padding: 5mm 16mm; background: #17191b;
  border-block: 1px solid var(--line); }
.band div { padding: 0 3.5mm; }
.band div + div { border-left: 1px solid var(--line); }
.band div:first-child { padding-left: 0; }
.band b { display: block; color: var(--amber); font: 400 16pt/1.12 'Instrument Serif', serif; }
.band span { display: block; margin-top: 1.4mm; color: var(--muted); font: 8.4pt/1.35 'JetBrains Mono', monospace; }
.test { border-left: 2.5pt solid var(--amber); padding-left: 4mm; }
.evidence { margin-top: 9mm; padding-top: 4mm; border-top: 1px solid var(--line); }
.evidence p { color: var(--muted); }
.question { margin-top: 7mm; }
.question p { font: 400 19pt/1.18 'Instrument Serif', serif; color: var(--paper); }
.sources { margin-top: auto; padding-top: 5mm; }
.sources ol { margin: 0; padding-left: 4.5mm; color: var(--muted); font: 7.4pt/1.45 'JetBrains Mono', monospace; }
.sources li { overflow-wrap: anywhere; }
.foot { position: absolute; left: 16mm; right: 16mm; bottom: 8mm; display: flex; align-items: center; gap: 3mm; padding-top: 3mm;
  border-top: 1px solid var(--line); color: var(--muted); font: 7.6pt 'JetBrains Mono', monospace; }
.foot img { width: 7mm; height: 7mm; }
.foot span:last-child { margin-left: auto; }
`;
}
