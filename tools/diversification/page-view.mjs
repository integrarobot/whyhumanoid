import { campaignBody } from '../report-campaign-view.mjs';
// Body of the bilingual industrial diversification service pages (draft, revision 2). Static and readable without
// JavaScript. Copy lives in offer.mjs and the cases in cases.json; tools/build-pages.mjs wraps the body in the
// shared layout with the page language and its hreflang alternates.
import { COPY, GATES, PATHS, orderUrl, PDF_PATHS, PRICE, SAMPLE_PDF } from './offer.mjs';
import { loadSheets } from './sheets-view.mjs';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));


export function diversificationPageBody(lang, { pdfHref = PDF_PATHS[lang], sampleHref = SAMPLE_PDF } = {}) {
  const t = COPY[lang];
  const map = t.competitors;
  const suppliers = map.rows.map(([company, url, location, role, detail]) => {
    return `<li><div><a href="${esc(url)}" hreflang="en">${esc(company)} ↗</a><small>${esc(location)}</small></div><div><strong>${esc(role)}</strong><p>${esc(detail)}</p></div></li>`;
  }).join('');
  const cases = loadSheets(lang);
  const other = t.other.lang;
  const es = lang === 'es';
  const slugs = 'schaeffler maxon harting rls stabilus igus faulhaber infineon st hexagon'.split(' ');
  const button = (href, label, secondary = false, attrs = '') => `<a class="svc-button${secondary ? ' secondary' : ''}" href="${esc(href)}"${attrs}>${esc(label)}</a>`;
  // The sample is Spanish only; the ten-sheet PDF is linked only once its gate opens (no button to a missing asset).
  const pdf = button(sampleHref, t.casebookCta, GATES.spanishForm, ` type="application/pdf" hreflang="es" download`);
  const order = GATES.spanishForm ? button(orderUrl(lang), t.orderCta) : '';
  const orderNote = GATES.spanishForm ? `<p class="svc-small">${es ? 'La consulta inicial no tiene coste ni pone en marcha el plazo de entrega. Si tu empresa tiene alguna particularidad fiscal, la revisamos por correo.' : 'The initial enquiry carries no charge and does not start the delivery period. We clarify any special tax arrangements by email.'} <a href="https://estudios.integrarobot.com/privacidad/" hreflang="es">${es ? 'Privacidad del formulario' : 'Form privacy notice in Spanish'}</a></p>` : `<p class="svc-small">${esc(t.notOrderable)}</p>`;
  const rows = cases.map((c,i) => `<a class="dv-sheet" href="/assets/industrial-cases/${slugs[i]}-${lang}.pdf" type="application/pdf" download><img loading="lazy" src="/assets/industrial-cases/${slugs[i]}.webp" width="82" height="116" alt=""><span><b>${esc(c.empresa)}</b>${esc(c.titular)}<small>↓ PDF · ${es?'1 página':'1 page'}</small></span></a>`).join('');
  const gallery = [1,4,15,18].map((n,i)=>`<a href="${esc(sampleHref)}#page=${n}"><img src="/assets/industrial-cases/muestra-${n}.webp" width="224" height="317" alt="" loading="lazy"><b>${String(n).padStart(2,'0')} / ${(es?['La fábrica','La pieza','Los costes','El plan de trabajo']:['Decision','Part','Costs','Action plan'])[i]}</b></a>`).join('');
  const feature = `<a class="dv-feature" href="/assets/industrial-cases/schaeffler-${lang}.pdf"><img src="/assets/industrial-cases/actuador.webp" width="118" height="82" alt=""><span><small>SCHAEFFLER · PDF ↗</small>${es?'De los rodamientos al actuador de un robot':'From bearings to a robot actuator'}</span></a>`;
  const intro = `<div class="dv-map-intro"><strong>${esc(map.title)}</strong><span>${esc(t.intro)}</span><a href="#competitors"><b>${esc(map.link)} ↓</b></a></div>`;
  const mapSection = `<section id="competitors" class="dv-map" aria-labelledby="dv-map-heading">
<p class="kicker">${esc(map.title)}</p><h2 id="dv-map-heading">${esc(map.heading)}</h2>
<p>${esc(map.body)}</p>
<h3>${esc(map.example)}</h3><p>${esc(map.caption)}</p>
<ul>${suppliers}</ul>
<p class="svc-small">${esc(map.limit)}</p>
<div class="svc-actions">${button(sampleHref+'#page=21',map.pdf,true,' type="application/pdf" hreflang="es"')}${order}</div>
</section>`;
  // The Planner's machining example is another fictional plant, not Valdeoliva: the text says so.
  const demo = `<div class="report-example" id="planner-demo"><p>${es?'¿Quieres comparar piezas por tu cuenta? El Planner industrial incluye otra planta ficticia de mecanizado, distinta de Valdeoliva, con dos fichas separadas: un eje estriado y un alojamiento de rodamientos. Se abre sin cuenta, en inglés, y puedes cambiar a español. Las cifras son ilustrativas y no representan pedidos ni demuestran que una pieza sea viable.':'Want to compare parts yourself? The Industrial Planner has another fictional machining plant, separate from Valdeoliva, with two part cards: a splined shaft and a bearing housing. It opens without an account. The figures are illustrative; they are not orders and do not show that a part is viable.'}</p>
<div class="svc-actions">${button('/app/#industrial/example-machining',es?'Explorar un ejemplo de mecanizado':'Explore a machining example',true)}</div></div>`;
  return campaignBody({lang,t,intro,mapSection,calculator:demo,alternate:PATHS[other],amount:es ? PRICE.full.es : PRICE.display.en,order,pdf,orderNote,feature,rows,gallery});
}

// Draft pages stay out of search until every gate is open.
// Launch (Javier, 17 Dec 2026): indexed once the scope request is open; payment stays closed server-side.
export const diversificationIndexable = () => GATES.scopeRequest;
