import { readFileSync } from 'node:fs';
import { campaignBody } from '../report-campaign-view.mjs';
import { paths, order as requestPath } from './offer.mjs';

const cases = JSON.parse(readFileSync(new URL('./cases.json',import.meta.url),'utf8'));
const esc = s => s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');

export function deploymentReportBody(lang,t,version) {
  const l = (a,b) => lang === 'es' ? a : b;
  const asset = name => {
    const file = 'assets/deployment-cases/'+name+'-'+lang;
    return ext => '/'+file+'.'+ext+'?v='+version(file+'.'+ext);
  };
  const sample = asset('sample')('pdf');
  const pdf = `<a class="svc-button secondary" href="${sample}" type="application/pdf" download>${t.casebookCta}</a>`;
  const order = `<a class="svc-button" href="${requestPath}">${t.orderCta}</a>`;
  const orderNote = `<p class="svc-small">${t.orderNote} <a href="/contact/">${l('Escríbenos y lo hablamos.','Contact us to discuss your case.')}</a></p>`;
  const gallery = [1,6,15,18].map((n,i)=>`<a href="${sample}#page=${n}"><img src="${asset('sample-'+n)('webp')}" width="224" height="317" alt="" loading="lazy"><b>${String(n).padStart(2,'0')} / ${l(['La tarea','Los robots','Los costes','El plan de trabajo'],['The task','Robot choices','Costs','Action plan'])[i]}</b></a>`).join('');
  const feature = `<a class="dv-feature" href="${asset('gxo')('pdf')}"><img src="${asset('gxo')('webp')}" width="82" height="116" alt=""><span><small>GXO · DIGIT · PDF ↗</small>${l('Cómo pasa una cubeta de un robot móvil a una cinta','How a tote gets from a mobile robot to a conveyor')}</span></a>`;
  const rows = cases.map(c=>`<a class="dv-sheet" href="${asset(c.id)('pdf')}" type="application/pdf" download><img loading="lazy" src="${asset(c.id)('webp')}" width="82" height="116" alt=""><span><b>${esc(c.name)}</b>${esc(c[lang][1])}<small>${esc(c[lang][0])} · ↓ PDF</small></span></a>`).join('');
  const book = `<div class="svc-actions"><a class="svc-button secondary" href="${asset('cases')('pdf')}" download>${l('Descargar las diez fichas en un PDF','Download all ten case studies in one PDF')}</a></div>`;
  const calculator = `<div id="payback" class="dv-request-box" hidden>
    <p class="kicker">${l('Simulación local · Datos ficticios','Local simulation · Illustrative figures')}</p>
    <h3>${l('¿Hasta cuánto podrías invertir?','How much could you invest?')}</h3>
    <p>${l('Cambia los importes de la muestra. Cuenta solo gastos que desaparecerían, como horas extra. Los datos se quedan en tu navegador.','Try your own figures. Count only costs that would disappear, such as overtime. Your inputs stay in this browser.')}</p>
    <div class="dv-pair">${[72000,18000,6000,4].map((n,i)=>`<div class="dv-field"><label for="scenario-${i}">${l(['Coste instalado (€)','Gasto evitable al año (€)','Coste anual de operación (€)','Plazo máximo (años)'],['Installed cost (€)','Avoidable annual spend (€)','Annual running cost (€)','Target payback (years)'])[i]}</label><input id="scenario-${i}" type="text" inputmode="numeric" pattern="[0-9]+" maxlength="9" value="${n}" required></div>`).join('')}</div>
    <p class="report-example" role="status"></p>
    <p class="svc-small">${l('Límite de inversión = ahorro anual neto × años. Cálculo simple con importes constantes, sin impuestos, financiación ni descuento. Introduce números enteros sin separadores.', 'Investment limit = annual net savings × years. Simple calculation with constant amounts, before taxes, financing and discounting. Enter whole numbers without separators.')}</p>
    <button class="dv-link" type="button">${l('Restablecer el ejemplo','Reset example')}</button>
  </div>`;
  const inquiry = `<section id="enquiry"><p class="kicker">${l('Solicitud por correo electrónico','Email request')}</p>
    <h2>${l('Solicita el informe de despliegue','Request your deployment report')}</h2>
    <p>${l('Usa este formulario si tu empresa tiene el domicilio fiscal en la Península o Baleares. Te enviaremos un cuestionario en español. Al recibirlo cumplimentado empezaremos a trabajar y te enviaremos la factura.', 'Use this form if your company has its tax address in mainland Spain or the Balearic Islands. We will email you a questionnaire in English. When we receive your completed questionnaire, we will start work and invoice you.')}</p>
    ${orderNote}
    <form class="dv-request-box" id="deployment-enquiry" method="post" hidden>
    <div class="dv-pair">${['name','email','company','tax','address','postcode'].map((key,i)=>`<div class="dv-field"><label for="lead-${key}">${l(['Persona de contacto','Correo electrónico','Razón social','NIF','Domicilio fiscal y localidad','Código postal'],['Contact name','Email','Legal company name','Tax ID (NIF)','Tax address and town','Postcode'])[i]}</label><input type="${i===1?'email':'text'}" name="${key}" id="lead-${key}" required maxlength="${[100,254,160,40,300,5][i]}"${i===5?' inputmode="numeric" pattern="[0-9]{5}"':''}></div>`).join('')}</div>
    <div class="dv-field"><label for="lead-activity">${l('Actividad de la empresa','Business activity')}</label><textarea id="lead-activity" name="activity" required maxlength="800"></textarea></div>
    <div class="dv-field"><label for="lead-task">${l('¿Qué tarea quieres estudiar? (opcional)','Which task would you like to assess? (optional)')}</label><textarea id="lead-task" name="task" maxlength="1600"></textarea></div>
    <label><input type="checkbox" name="area" required> ${l('Confirmo que la empresa tiene su domicilio fiscal en la Península o Baleares.', 'I confirm the company’s tax address is in mainland Spain or the Balearic Islands.')}</label>
    <p>${t.amount} · ${t.priceUnit}</p><p>${t.priceNote}</p>
    <p class="svc-small"><a href="/privacy/">${l('Privacidad (en inglés)','Privacy')}</a></p>
    <button type="submit" class="svc-button">${l('Solicitar el cuestionario','Request the questionnaire')}</button></form>
    <p role="status" tabindex="-1" id="enquiry-result"></p>
    <noscript><a href="/contact/">${l('Solicita el cuestionario por correo','Request your questionnaire by email')}</a></noscript></section>`;
  return campaignBody({lang,t,alternate:paths[t.other.lang],amount:t.amount,order,pdf,orderNote,feature,rows,gallery,calculator,book,inquiry});
}
