// Spanish request page of the industrial diversification package (Javier, 17 Dec 2026). The fields come from the same
// definition the server validates (server/src/orders/intake-es.js), so the page and the API cannot drift. Static and
// readable without JavaScript; assets/dv-solicitud.js signs in, loads the private request, saves and submits it, all
// on this page and in Spanish. Submitting never charges anything: payment stays closed on the server.
import { PAID_ES_FIELDS as DV_ES_FIELDS } from '../../server/src/orders/intake-es.js';
import { GATES, PATHS, PRICE, REQUEST_PATH_ES, SAMPLE_PDF } from './offer.mjs';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const LIMITS = { text: 200, url: 300, paragraph: 4000 };
export const REQUEST_TITLE = 'Compra y cuestionario del informe de diversificación industrial · whyhumanoid';
export const REQUEST_DESCRIPTION = 'Tras el pago, completa el cuestionario privado para preparar tu informe de diversificación industrial.';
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
<header class="dv-request-head"><p class="kicker">Informes · Diversificación industrial</p><h1>Tu informe de diversificación industrial</h1>
<p class="lede">Tras confirmar el pago, te enviaremos el enlace al cuestionario privado. Accede con el correo que utilizaste para comprar.</p>
<p>Precio del paquete: <b>${esc(PRICE.full.es)}</b> por empresa, pago único. IVA del 21 % (210 €). Total de 1.210 €. Solo para empresas de la Península y Baleares. Entrega en siete días desde la confirmación del pago. Completa el cuestionario cuanto antes. ${GATES.eurCheckout ? "" : "La compra en línea aún no está disponible."}</p>
<p class="svc-small"><a href="${PATHS.es}">Volver al paquete</a> · <a href="${esc(SAMPLE_PDF)}" type="application/pdf" download>Descargar la muestra del informe (PDF, 20 páginas)</a></p></header>
<div id="dv-request" class="dv-request-box" aria-busy="true">
<p id="dv-status" role="status" aria-live="polite">Comprobando tu sesión…</p>
<form id="dv-login" hidden><label for="dv-email">Correo electrónico</label>
<input id="dv-email" name="email" type="email" autocomplete="email" maxlength="254" required aria-describedby="dv-email-help">
<p id="dv-email-help" class="dv-hint">Te enviaremos un enlace seguro para entrar. Funciona una vez y caduca en 15 minutos.</p>
<button type="submit" class="svc-button">Enviarme el enlace de acceso</button></form>
<button id="dv-confirm" type="button" class="svc-button" hidden>Continuar con el acceso</button>
<p id="dv-account" hidden></p>
<div id="dv-area" hidden><label for="dv-postcode">Código postal del domicilio fiscal</label>
<input id="dv-postcode" inputmode="numeric" autocomplete="billing postal-code" maxlength="5">
<label><input id="dv-business" type="checkbox"> Confirmo que compro en nombre de una empresa con domicilio fiscal en la España peninsular o en Baleares.</label></div>
<button id="dv-buy" class="svc-button" type="button" hidden>Pagar 1.210 € con IVA</button>
<form id="dv-form" novalidate hidden>${groups}
<p class="svc-small">No incluyas información confidencial de terceros. El plazo de siete días se cuenta desde la confirmación del pago.</p>
<div class="svc-actions"><button type="submit" class="svc-button" id="dv-submit">Enviar cuestionario</button><button type="button" class="svc-button secondary" id="dv-save">Guardar borrador</button></div>
<p id="dv-form-status" class="dv-form-status" role="status" aria-live="polite"></p></form>
<button id="dv-signout" type="button" class="dv-link" hidden>Usar otro correo</button>
</div>
<noscript><p>Activa JavaScript para entrar con tu correo y enviar el formulario. También puedes escribir a soporte desde la página de <a href="/contact/" hreflang="en">contacto</a> (en inglés).</p></noscript>
<p class="svc-small">Tus respuestas son privadas: solo las ve tu cuenta y el equipo que revisa la solicitud. <a href="/privacy/" hreflang="en">Privacidad</a> (en inglés).</p>
</article>`;
}
