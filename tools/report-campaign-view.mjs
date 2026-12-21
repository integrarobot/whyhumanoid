const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
// FAQ answers and the related line hold a few reviewed links; everything else is escaped.
const trusted = (s) => String(s);

export function campaignBody({lang,t,alternate,amount,order,pdf,orderNote,feature,rows,gallery,intro='',mapSection='',calculator='',book='',inquiry='',caseStudy=''}) {
  const other = t.other.lang;
  const paths=[
    'M12 1V5M12 19V23M1 12H5M19 12H23M4 4L6 6M18 18L20 20M4 20L6 18M18 6L20 4M20 12A8 8 0 1 1 4 12A8 8 0 1 1 20 12M15 12A3 3 0 1 1 9 12A3 3 0 1 1 15 12',
    'M9 4H5V22H19V4H15M9 2H15V6H9ZM8 10L9 11L11 9M13 10H16M8 16L9 17L11 15M13 16H16',
    'M6 5H18M5 7L11 18M19 7L13 18M6 6L10 10M18 6L14 10M12 13V18M6 5a2 2 0 1 1-4 0a2 2 0 1 1 4 0M22 5a2 2 0 1 1-4 0a2 2 0 1 1 4 0M14 20a2 2 0 1 1-4 0a2 2 0 1 1 4 0M14 11a2 2 0 1 1-4 0a2 2 0 1 1 4 0',
    'M2 3V21H22M6 15L11 10L14 13L21 5M16 5H21V10'
  ];
  const icon=i=>`<svg class="dv-icon" aria-hidden="true" width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[i%4]}"/></svg>`;
  return `<article class="svc-page dv-page" lang="${lang}">
<p class="dv-lang"><a href="${alternate}" hreflang="${other}" lang="${other}">${esc(t.other.label)}</a></p>
<header class="svc-hero"><div><p class="kicker dv-question">${esc(t.kicker)}</p><h1>${esc(t.h1)}</h1>
<p class="lede">${esc(t.lede)}</p>${intro || `<p>${esc(t.intro)}</p>`}
<div class="svc-actions">${order}${pdf}</div><p><a href="#casebook">${esc(t.casebookH2)} ↓</a></p>${orderNote}</div>
<aside class="svc-price"><p class="kicker">${esc(t.priceKicker)}</p><p class="svc-amount">${esc(amount)}</p><p>${esc(t.priceUnit)}</p><ul>${t.priceList.map((x) => `<li>${mapSection && x === t.competitors.title ? `<a href="#competitors">${esc(x)}</a>` : esc(x)}</li>`).join('')}</ul><p class="svc-small">${esc(t.priceNote)}</p>${feature}</aside></header>
${mapSection ? '' : `<div class="dv-gallery">${gallery}</div>`}
<nav class="svc-jump" aria-label="${esc(t.kicker)}">${t.jump.map(([h, l]) => `<a href="${h}">${esc(l)}</a>`).join('')}</nav>
${caseStudy}${mapSection ? mapSection + `\n<div class="dv-gallery">${gallery}</div>\n` : ''}<section id="deliverables"><p class="kicker">${esc(t.deliverablesKicker)}</p><h2>${esc(t.deliverablesH2)}</h2>
<div class="svc-grid">${t.deliverables.map((d, i) => `<div class="dv-deliverable${i === 3 ? ' dv-profiles' : ''}">${icon(i)}<p class="dv-tag">${esc(d.tag)}</p><h3>${esc(d.title)}</h3><p>${esc(d.body)}</p>${i === 3 ? `<p><a href="#casebook">${esc(t.casebookH2)}</a></p>` : ''}</div>`).join('')}</div>
<p class="report-example">${esc(t.privateValue)}</p></section>
<section id="example"><p class="kicker">${esc(t.exampleKicker)}</p><h2>${esc(t.exampleH2)}</h2><p class="svc-small">${esc(t.exampleIntro)}</p><div class="svc-actions">${pdf}</div>
<ol class="dv-flow">${t.example.map(([k, v],i) => `<li><b>${icon(i)}${esc(k)}</b><span>${esc(v)}</span></li>`).join('')}</ol>
${calculator}<h3>${esc(t.planH3)}</h3><ol class="svc-steps">${t.plan.map(([k, v]) => `<li><b>${esc(k)}.</b> ${esc(v)}</li>`).join('')}</ol></section>
<section id="pathways"><p class="kicker">${esc(t.pathwaysKicker)}</p><h2>${esc(t.pathwaysH2)}</h2><div class="svc-grid two">${t.pathways.map((x) => `<div><h3>${esc(x.title)}</h3><p>${esc(x.body)}</p></div>`).join('')}</div></section>
<section id="process"><p class="kicker">${esc(t.processKicker)}</p><h2>${esc(t.processH2)}</h2><ol class="svc-steps">${t.process.map((x) => `<li>${esc(x)}</li>`).join('')}</ol></section>
<section id="information"><p class="kicker">${esc(t.infoKicker)}</p><h2>${esc(t.infoH2)}</h2><ul class="dv-info">${t.info.map((x) => `<li>${esc(x)}</li>`).join('')}</ul><p class="svc-small">${esc(t.infoNote)}</p></section>
<section id="casebook"><p class="kicker">${esc(t.casebookKicker)}</p><h2>${esc(t.casebookH2)}</h2><p>${esc(t.casebookP)}</p>
${book}<div class="dv-sheets">${rows}</div></section>
<section id="questions" class="svc-faq"><h2>${esc(t.faqH2)}</h2>${t.faq.map(([q, a]) => `<details><summary>${esc(q)}</summary><p>${trusted(a)}</p></details>`).join('')}</section>
${inquiry}<section id="request" class="svc-finish"><h2>${esc(t.finishH2)}</h2><div class="svc-actions">${order}${pdf}</div>${orderNote}</section>
<aside class="svc-cross"><p>${trusted(t.related)}</p></aside>
</article>`;
}
