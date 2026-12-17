// Body of the bilingual industrial diversification service pages (draft, revision 2). Static and readable without
// JavaScript. Copy lives in offer.mjs and the cases in cases.json; tools/build-pages.mjs wraps the body in the
// shared layout with the page language and its hreflang alternates.
import { COPY, GATES, PATHS, orderUrl, PDF_PATHS, PRICE, SAMPLE_PDF } from './offer.mjs';
import { loadSheets } from './sheets-view.mjs';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
// FAQ answers and the related line hold a few reviewed links; everything else is escaped.
const trusted = (s) => String(s);

export function diversificationPageBody(lang, { pdfHref = PDF_PATHS[lang], sampleHref = SAMPLE_PDF } = {}) {
  const t = COPY[lang];
  const cases = loadSheets(lang);
  const other = t.other.lang;
  const es = lang === 'es';
  const slugs = 'schaeffler maxon harting rls stabilus igus faulhaber infineon st hexagon'.split(' ');
  const button = (href, label, secondary = false, attrs = '') => `<a class="svc-button${secondary ? ' secondary' : ''}" href="${esc(href)}"${attrs}>${esc(label)}</a>`;
  // The sample is Spanish only; the ten-sheet PDF is linked only once its gate opens (no button to a missing asset).
  const pdf = button(sampleHref, t.casebookCta, GATES.eurCheckout, ` type="application/pdf" hreflang="es" download`);
  const order = GATES.eurCheckout ? button(orderUrl(lang), t.orderCta) : '';
  const orderNote = GATES.eurCheckout ? '<p class="svc-small">'+(lang==='es'?'Solo para empresas de la Península y Baleares. IVA del 21 % (210 €). Total con IVA incluido, 1.210 €.':'Only for businesses in mainland Spain and the Balearic Islands. EUR 1,210 including 21% VAT. Checkout in Spanish.')+'</p>' : `<p class="svc-small">${esc(t.notOrderable)}</p>`;
  const rows = cases.map((c,i) => `<a class="dv-sheet" href="/assets/industrial-cases/${slugs[i]}-${lang}.pdf" type="application/pdf" download><img loading="lazy" src="/assets/industrial-cases/${slugs[i]}.webp" width="82" height="116" alt=""><span><b>${esc(c.empresa)}</b>${esc(c.titular)}<small>↓ PDF · ${es?'1 página':'1 page'}</small></span></a>`).join('');
  const gallery = [1,4,15,18].map((n,i)=>`<a href="${esc(sampleHref)}#page=${n}"><img src="/assets/industrial-cases/muestra-${n}.webp" width="224" height="317" alt="" loading="lazy"><b>${String(n).padStart(2,'0')} / ${(es?['Decisión','Pieza','Costes','Plan de acción']:['Decision','Part','Costs','Action plan'])[i]}</b></a>`).join('');
  return `<article class="svc-page dv-page" lang="${lang}">
<p class="dv-lang"><a href="${PATHS[other]}" hreflang="${other}" lang="${other}">${esc(t.other.label)}</a></p>
<header class="svc-hero"><div><p class="kicker dv-question">${esc(t.kicker)}</p><h1>${esc(t.h1)}</h1>
<p class="lede">${esc(t.lede)}</p><p>${esc(t.intro)}</p>
<div class="svc-actions">${order}${pdf}</div><p><a href="#casebook">${esc(t.casebookH2)} ↓</a></p>${orderNote}</div>
<aside class="svc-price"><p class="kicker">${esc(t.priceKicker)}</p><p class="svc-amount">${esc(PRICE.display[lang])}</p><p>${esc(t.priceUnit)}</p><ul>${t.priceList.map((x) => `<li>${esc(x)}</li>`).join('')}</ul><p class="svc-small">${esc(t.priceNote)}</p><a class="dv-feature" href="/assets/industrial-cases/schaeffler-${lang}.pdf"><img src="/assets/industrial-cases/actuador.webp" width="118" height="82" alt=""><span><small>SCHAEFFLER · PDF ↗</small>${es?'De los rodamientos al actuador de un robot':'From bearings to a robot actuator'}</span></a></aside></header>
<div class="dv-gallery">${gallery}</div>
<nav class="svc-jump" aria-label="${esc(t.kicker)}">${t.jump.map(([h, l]) => `<a href="${h}">${esc(l)}</a>`).join('')}</nav>
<section id="deliverables"><p class="kicker">${esc(t.deliverablesKicker)}</p><h2>${esc(t.deliverablesH2)}</h2>
<div class="svc-grid">${t.deliverables.map((d, i) => `<div class="dv-deliverable${i === 3 ? ' dv-profiles' : ''}"><span class="svc-number">0${i + 1}</span><p class="dv-tag">${esc(d.tag)}</p><h3>${esc(d.title)}</h3><p>${esc(d.body)}</p>${i === 3 ? `<p><a href="#casebook">${esc(t.casebookH2)}</a></p>` : ''}</div>`).join('')}</div>
<p class="report-example">${esc(t.privateValue)}</p></section>
<section id="example"><p class="kicker">${esc(t.exampleKicker)}</p><h2>${esc(t.exampleH2)}</h2><p class="svc-small">${esc(t.exampleIntro)}</p><div class="svc-actions">${pdf}</div>
<ol class="dv-flow">${t.example.map(([k, v]) => `<li><b>${esc(k)}</b><span>${esc(v)}</span></li>`).join('')}</ol>
<h3>${esc(t.planH3)}</h3><ol class="svc-steps">${t.plan.map(([k, v]) => `<li><b>${esc(k)}.</b> ${esc(v)}</li>`).join('')}</ol></section>
<section id="pathways"><p class="kicker">${esc(t.pathwaysKicker)}</p><h2>${esc(t.pathwaysH2)}</h2><div class="svc-grid two">${t.pathways.map((x) => `<div><h3>${esc(x.title)}</h3><p>${esc(x.body)}</p></div>`).join('')}</div></section>
<section id="process"><p class="kicker">${esc(t.processKicker)}</p><h2>${esc(t.processH2)}</h2><ol class="svc-steps">${t.process.map((x) => `<li>${esc(x)}</li>`).join('')}</ol></section>
<section id="information"><p class="kicker">${esc(t.infoKicker)}</p><h2>${esc(t.infoH2)}</h2><ul class="dv-info">${t.info.map((x) => `<li>${esc(x)}</li>`).join('')}</ul><p class="svc-small">${esc(t.infoNote)}</p></section>
<section id="casebook"><p class="kicker">${esc(t.casebookKicker)}</p><h2>${esc(t.casebookH2)}</h2><p>${esc(t.casebookP)}</p>
<div class="dv-sheets">${rows}</div></section>
<section id="questions" class="svc-faq"><h2>${esc(t.faqH2)}</h2>${t.faq.map(([q, a]) => `<details><summary>${esc(q)}</summary><p>${trusted(a)}</p></details>`).join('')}</section>
<section id="request" class="svc-finish"><h2>${esc(t.finishH2)}</h2><div class="svc-actions">${order}${pdf}</div>${orderNote}</section>
<aside class="svc-cross"><p>${trusted(t.related)}</p></aside>
</article>`;
}

// Draft pages stay out of search until every gate is open.
// Launch (Javier, 17 Dec 2026): indexed once the scope request is open; payment stays closed server-side.
export const diversificationIndexable = () => GATES.scopeRequest;
