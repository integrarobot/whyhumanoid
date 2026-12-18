// Spanish request page of the industrial diversification package (Javier, 17 Dec 2026). The fields come from the same
// definition the server validates (server/src/orders/intake-es.js), so the page and the API cannot drift. Static and
// readable without JavaScript; assets/dv-solicitud.js signs in, loads the private request, saves and submits it, all
// on this page and in Spanish. Submitting never charges anything: payment stays closed on the server.
import { PAID_ES_FIELDS as DV_ES_FIELDS } from '../../server/src/orders/intake-es.js';
import { GATES, PATHS, PRICE, REQUEST_PATH_ES, SAMPLE_PDF } from './offer.mjs';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const LIMITS = { text: 200, url: 300, paragraph: 4000 };
export const REQUEST_TITLE = 'Solicitud del informe de diversificación industrial · whyhumanoid';
export const REQUEST_DESCRIPTION = 'Solicita tu informe de diversificación industrial. Te enviaremos por correo un cuestionario para conocer tu fábrica.';
export { REQUEST_PATH_ES };

function field(f) {
  const id = `dv-${f.id}`, help = f.hint ? ` aria-describedby="${id}-help"` : '', req = f.required ? ' required aria-required="true"' : '';
  const label = `<label for="${id}">${esc(f.label)}${f.required ? '' : ' <span class="dv-optional">(opcional)</span>'}</label>`;
  const hint = f.hint ? `<p class="dv-hint" id="${id}-help">${esc(f.hint)}</p>` : '';
  const error = `<p class="dv-error" id="${id}-error" hidden></p>`;
  if (f.kind === 'ack') return `<div class="dv-field dv-ack" data-field="${esc(f.id)}"><input id="${id}" name="${esc(f.id)}" type="checkbox"${req}> <label for="${id}">${esc(f.label)}</label>${error}</div>`;
  if (f.kind === 'select') return `<div class="dv-field" data-field="${esc(f.id)}">${label}${hint}<select id="${id}" name="${esc(f.id)}"${req}${help}><option value="">Elige una opción</option>${f.options.map(([v, l]) => `<option value="${esc(v)}">${esc(l)}</option>`).join('')}</select>${error}</div>`;
  if (f.kind === 'paragraph') return `<div class="dv-field" data-field="${esc(f.id)}">${label}${hint}<textarea id="${id}" name="${esc(f.id)}" rows="5" maxlength="${LIMITS.paragraph}"${req}${help}></textarea>${error}</div>`;
  const type = f.kind === 'url' ? 'url' : 'text';
  return `<div class="dv-field" data-field="${esc(f.id)}">${label}${hint}<input id="${id}" name="${esc(f.id)}" type="${type}" maxlength="${LIMITS[f.kind] ?? LIMITS.text}"${type === 'url' ? ' inputmode="url" placeholder="https://"' : ''}${req}${help}>${error}</div>`;
}

export function requestPageBody() {
  const sections = [...new Set(DV_ES_FIELDS.map((f) => f.section))];
  const groups = sections.map((s) => `<fieldset><legend>${esc(s)}</legend>${DV_ES_FIELDS.filter((f) => f.section === s).map(field).join('')}</fieldset>`).join('');
  return `<article class="svc-page dv-page dv-request" lang="es">
<header class="dv-request-head"><p class="kicker">Diversificación industrial</p><h1>Solicita el informe para tu empresa</h1>
<p class="lede">Cuéntanos a qué se dedica tu empresa y déjanos tu correo para que podamos enviarte un cuestionario. Con él conoceremos los productos que fabricáis, los medios de los que disponéis y la inversión que os planteáis hacer. Puedes completarlo con tus compañeros y devolvérnoslo por correo.</p>
<p>El informe cuesta <b>${esc(PRICE.full.es)}</b> por empresa. En cuanto recibamos el cuestionario cumplimentado, empezaremos a preparar el informe y te enviaremos la factura para que puedas pagarla por transferencia. Desde ese día, el plazo máximo de entrega es de 7 días.</p></header>
<div id="dv-inquiry" class="dv-request-box">
<form id="dv-lead" method="post">
<div class="dv-pair">
<label class="dv-field">Persona de contacto<input type="text" name="person" autocomplete="name" maxlength="100" required></label>
<label class="dv-field">Correo de trabajo<input type="email" name="email" autocomplete="email" maxlength="200" required></label>
</div>
<label class="dv-field">A qué se dedica tu empresa<textarea name="activity" rows="3" maxlength="1500" placeholder="Cuéntanos qué fabricáis o qué servicios prestáis y para qué sectores trabajáis." required></textarea></label>
<fieldset><legend>Datos de facturación</legend>
<div class="dv-pair">
<label class="dv-field">Razón social<input type="text" name="company" autocomplete="organization" maxlength="150" required></label>
<label class="dv-field">NIF de la empresa<input type="text" name="tax" maxlength="15" required></label>
</div>
<label class="dv-field">Domicilio fiscal con localidad y provincia<input type="text" name="address" maxlength="250" required></label>
<label class="dv-field">Código postal<input name="postcode" type="text" autocomplete="billing postal-code" inputmode="numeric" pattern="[0-9]{5}" maxlength="5" required></label>
</fieldset>
<label class="dv-field dv-ack"><input type="checkbox" required name="area"> Solicito el informe en nombre de una empresa con domicilio fiscal en la Península o Baleares.</label>
<p class="svc-small">Usaremos estos datos para gestionar tu solicitud y la facturación. <a href="/privacy/" hreflang="en">Política de privacidad</a> (en inglés).</p>
<button type="submit" class="svc-button" disabled>Enviar solicitud</button></form>
<p id="dv-result" tabindex="-1" role="status" aria-live="polite"></p></div>
<p class="svc-small"><a href="${PATHS.es}">Volver a la descripción del informe</a> · <a href="${esc(SAMPLE_PDF)}" type="application/pdf" download>Descargar la muestra (PDF, 20 páginas y anexo de competidores)</a></p>
<div id="dv-request" class="dv-request-box" hidden aria-busy="true">
<p id="dv-status" role="status" aria-live="polite">Comprobando tu sesión…</p>
<form id="dv-login" hidden><label for="dv-email">Correo electrónico</label>
<input id="dv-email" name="email" type="email" autocomplete="email" maxlength="254" required aria-describedby="dv-email-help">
<p id="dv-email-help" class="dv-hint">Te enviaremos un enlace seguro para entrar. Funciona una vez y caduca en 15 minutos.</p>
<button type="submit" class="svc-button">Enviarme el enlace de acceso</button></form>
<button id="dv-confirm" type="button" class="svc-button" hidden>Continuar con el acceso</button>
<p id="dv-account" hidden></p>

<form id="dv-form" novalidate hidden>${groups}
<p class="svc-small">No incluyas información confidencial de terceros.</p>
<div class="svc-actions"><button type="submit" class="svc-button" id="dv-submit">Enviar cuestionario</button><button type="button" class="svc-button secondary" id="dv-save">Guardar borrador</button></div>
<p id="dv-form-status" class="dv-form-status" role="status" aria-live="polite"></p></form>
<button id="dv-signout" type="button" class="dv-link" hidden>Usar otro correo</button>
</div>
<noscript><p>Activa JavaScript para enviar el formulario. También puedes escribir a soporte desde la página de <a href="/contact/" hreflang="en">contacto</a> (en inglés).</p></noscript>

</article>`;
}
