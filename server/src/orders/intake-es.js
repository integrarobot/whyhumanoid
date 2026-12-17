// Spanish request form of the industrial diversification package (Javier, 17 Dec 2026), from the scoping questionnaire
// prepared by Codex. A request started from the Spanish page is stored with this form version, so its validation, its
// emails and its review screen stay in Spanish for every later revision. The English intake (INTAKE_VERSION) and
// every earlier request keep their definition. Nothing here charges or schedules anything.
export const DIVERSIFICATION_ID = 'component-manufacturing-study';
export const INTAKE_VERSION_DV_ES = '2026-12-17.es.1';
export const isSpanishForm = (version) => version === INTAKE_VERSION_DV_ES;

const S1 = 'Empresa y contacto';
const S2 = 'Alcance del estudio';
const S3 = 'Revisión y autorización';
export const DV_ES_FIELDS = Object.freeze([
  { id: 'company_name', section: S1, label: 'Nombre de la empresa', kind: 'text', required: true },
  { id: 'website', section: S1, label: 'Web de la empresa', kind: 'url', required: false },
  { id: 'country', section: S1, label: 'País', kind: 'text', required: true },
  { id: 'site', section: S1, label: 'Planta o unidad que queréis analizar', kind: 'text', required: true },
  { id: 'respondent', section: S1, label: 'Tu nombre y cargo', kind: 'text', required: true },
  { id: 'reviewers', section: S2, label: '¿Quién revisará la recomendación técnica y quién decidirá el presupuesto?', kind: 'paragraph', required: true },
  { id: 'products', section: S2, label: '¿Qué fabricáis hoy y para qué sectores?', kind: 'paragraph', required: true, hint: 'Indicad dos o tres piezas o familias representativas.' },
  { id: 'capabilities', section: S2, label: '¿Qué procesos, máquinas, materiales y medios de medida tenéis?', kind: 'paragraph', required: true, hint: 'Si conocéis rangos, tolerancias o tamaños de lote habituales, incluidlos y señalad qué está medido y qué es orientativo.' },
  { id: 'outsourcing_quality', section: S2, label: '¿Qué operaciones subcontratáis? ¿Qué certificaciones y experiencia de homologación podéis acreditar?', kind: 'paragraph', required: true },
  { id: 'objective', section: S2, label: '¿Buscáis aprovechar capacidad disponible, abrir un mercado, desarrollar producto propio o reducir dependencia de un sector?', kind: 'paragraph', required: true },
  { id: 'target', section: S2, label: '¿Hay alguna pieza, subsistema, fabricante o conversación comercial que queráis contrastar?', kind: 'paragraph', required: false, hint: 'Si no la hay, partiremos de vuestras capacidades.' },
  { id: 'investment', section: S2, label: '¿Qué inversión y dedicación podríais considerar para una primera prueba? ¿Qué restricciones de plazo o capacidad existen?', kind: 'paragraph', required: true },
  { id: 'information_use', section: S2, label: '¿Qué información podemos utilizar en el análisis y qué restricciones tiene? ¿Podemos citar las fuentes públicas de vuestra empresa en el informe privado?', kind: 'paragraph', required: true },
  { id: 'report_language', section: S2, label: 'Idioma del informe', kind: 'select', required: true, options: [['es', 'Español'], ['en', 'Inglés']] },
  { id: 'acknowledgement', section: S3, label: 'He revisado esta información y puedo compartirla para preparar este informe.', kind: 'ack', required: true },
]);
export const DV_ES_INTRO = 'Este cuestionario permite acordar el alcance antes de contratar. No exige facilitar planos confidenciales ni información de terceros que no tengáis autorización para compartir.';
export const DV_ES_OUTRO = 'Con estas respuestas revisaremos si hay base suficiente para el estudio y os propondremos un alcance concreto. La entrega comprometida se cuenta desde la confirmación del pago; los datos mínimos y el alcance deben quedar acordados previamente.';

// Where a Spanish request is read and continued: the Spanish request page of the site, never the English app.
export const DV_ES_PAGE = '/es/diversificacion-industrial/solicitud/';
export const dvEsRequestUrl = (config, id) => `${new URL(config.appUrl).origin}${DV_ES_PAGE}#solicitud=${id}`;
const SERVICE_ES = 'informe de diversificación industrial';

// Emails of a Spanish request, in Spanish. Customer emails never quote the answers; the operator email does, with the
// Spanish labels the customer saw. Nothing is charged and no deadline starts before payment.
export function dvEsSubmissionEmails({ config, account, id, rev, full, support }) {
  return [
    { id, kind: `request_operator_v${rev}`, to: support, subject: `[Why Humanoid?] Información para revisar: ${SERVICE_ES} (${id}, v${rev}, ES)`,
      body: `Nueva información de empresa para revisar ANTES del pago. Solicitud en castellano: responde en castellano.\n\nCorreo del cliente: ${account.email}\nSolicitud: ${id}\nRevisión: ${rev}\nServicio: ${SERVICE_ES}\n\n${full}\n\nRevisa la solicitud, pide la información que falte o apruébala para enviar el enlace de pago.\nNo se ha cobrado nada ni ha empezado ningún plazo de entrega.` },
    { id, kind: `request_customer_v${rev}`, to: account.email, subject: `Información recibida para revisión: ${SERVICE_ES}`,
      body: `Hemos guardado la información de tu empresa para revisarla. Comprobaremos si es suficiente y te pediremos lo que falte antes de enviarte un enlace de pago. Enviar la información no supone ningún cobro ni pone en marcha el plazo de entrega.\n\n${DV_ES_OUTRO}\n\nRevisa tu información: ${dvEsRequestUrl(config, id)}\nSolicitud: ${id}\nDudas: ${support}` },
  ];
}
export function dvEsReviewEmail({ config, id, action, reason, price, period, support }) {
  if (action === 'approve') return { subject: `Enlace de pago disponible: ${SERVICE_ES}`,
    body: `Hemos revisado la información de tu empresa para el ${SERVICE_ES} y es suficiente.\n\nTu enlace de pago: ${dvEsRequestUrl(config, id)}\nEntra con esta dirección de correo para abrir la solicitud aprobada y pagar ${price}. No necesitas suscripción. Enviaremos el informe en un plazo de ${period} desde la confirmación del pago.\n\nSolicitud: ${id}\nDudas: ${support}` };
  const reject = action === 'reject';
  return { subject: `${reject ? 'Revisión de la solicitud' : 'Necesitamos más información'}: ${SERVICE_ES}`,
    body: `${reject ? 'Ahora mismo no podemos preparar este informe.' : 'Necesitamos más información antes de ofrecerte el pago.'}\n\n${reason}\n\n${reject ? 'Revisa tu solicitud' : 'Completa y vuelve a enviar tu información'}: ${dvEsRequestUrl(config, id)}\nNo se ha cobrado nada ni ha empezado ningún plazo de entrega.\nDudas: ${support}` };
}
export const dvEsPrice = (price) => `${(price.unitAmount / 100).toLocaleString('de-DE')} € + impuestos aplicables`;
export const dvEsPeriod = (hours) => (hours > 24 && hours % 24 === 0 ? `${hours / 24} días` : `${hours} horas`);
// A new version keeps earlier requests and their stored answers intact.
export const PAID_ES_VERSION = 'dv-paid.es.1';
export const PAID_ES_FIELDS = Object.freeze([
  ...DV_ES_FIELDS.slice(0,-1),
  ...[
    ['experience','¿Qué sectores atendéis y qué experiencia tenéis adaptando productos a otros mercados?'],
    ['position','¿Qué suministráis directamente al fabricante y qué piezas o servicios aportáis a otros proveedores?'],
    ['plant','¿Cuántas personas trabajan en la planta? ¿Qué capacidad libre, lotes y plazos manejáis?'],
    ['controls','¿Qué tolerancias podéis comprobar, con qué medios y qué registros de trazabilidad conserváis?'],
    ['engineering','¿Qué recursos propios tenéis para diseño, prototipos, ensayos e I+D?'],
    ['partnerships','¿Qué proveedores, socios o contactos en robótica podrían participar? ¿Qué os falta?']
  ].map(([id,label])=>({id,label,section:'Capacidad industrial y experiencia',kind:'paragraph',required:true,hint:'Si no dispones del dato, indica qué queda por confirmar.'})),
  DV_ES_FIELDS.at(-1)
]);
