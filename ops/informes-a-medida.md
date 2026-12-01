# Informes a medida: procedimiento del operador

Los dos servicios operativos son de pago único de US$1,000: Robot integration diagnostic y Industrial diversification report. Ninguno exige suscripción ni la da. Desde el 01/12/2026, el cliente primero envía su información, la recibimos por correo y comprobamos que sea suficiente. Tras aprobar esa versión, se le envía el enlace de pago. El PDF se entrega en 24 horas desde el pago confirmado. Los pedidos anteriores y la tesis de inversión mantienen sus condiciones originales.

## Tesis de inversión bajo demanda

Investment thesis on demand es un informe de investigación por empresa cotizada del catálogo, a US$100 de pago único. El plazo de esta tesis es de 72 horas desde el envío del cuestionario completo. El precio y el plazo se aplican también al revisar el pedido y a sus avisos.

El brief recoge empresa, símbolo, mercado, tema de investigación y fuentes opcionales. Verifica la identidad del valor y reúne las tesis accesibles, incluidos los argumentos negativos. Resume cada fuente por separado y explica acuerdos, discrepancias, horizonte e incentivos. Si no hay una tesis verificable, construye el análisis a partir de fuentes primarias. En ambas vías incluye evidencia comercial, competencia, fundamentales, escenarios, dilución, catalizadores, pruebas que invalidarían el caso y fecha de corte. El informe trata de la empresa. Excluye recomendaciones de transacción y de cartera personalizadas.

Para habilitar compras, configura en el entorno de pruebas el precio Stripe propio, USD 100 de pago único, en `REPORT_PRICE_ID_INVESTMENT_THESIS` y `INVESTMENT_THESIS_CHECKOUT_ENABLED=true`. Verifica la compra de prueba, el cuestionario, el plazo de 72 horas y la recepción de los avisos. Configura el precio live y el interruptor equivalente en producción cuando esté operativo el recorrido. El interruptor controla únicamente el inicio de nuevos pagos de este servicio. Usa la misma cola y canal de entrega de los demás informes.

## Tramitación de pedidos

El sistema guarda el pedido, verifica el pago, conserva las respuestas, fija el plazo y avisa. **No redacta ni envía el informe**: eso lo hacéis Javier o Codex, a mano.

## Dónde se ve todo

- **Cola de pedidos:** `https://whyhumanoid.com/app/#ops`. Entras con un enlace de acceso a una dirección de `OPERATOR_EMAILS` (secreto del Worker). Con una suscripción no se entra.
- Por API, con el `ADMIN_TOKEN` existente en la cabecera `x-admin-token`:
  - `GET /v1/ops/orders`;
  - `GET /v1/ops/orders/<id>`;
  - `POST /v1/ops/orders/<id>`;
  - `POST /v1/ops/outbox/retry`.
- **Avisos:** llegan a `OPERATOR_NOTIFY_EMAIL` cuando se paga un pedido y cuando se envía un cuestionario. Los formularios nuevos completos llegan a javier@integrarobot.com antes del pago, además de conservarse en la cola privada. Los avisos de pedidos anteriores siguen remitiendo a la cola.

## Estados de un pedido

| Estado | Qué significa | Qué haces |
|---|---|---|
| `pending_payment` | Pedido creado; Stripe no ha confirmado el pago | Nada. Si el cliente dice que ha pagado, pídele que vuelva a la app: la app reconcilia con Stripe |
| `awaiting_questionnaire` | Pagado; cuestionario abierto, sin plazo todavía | Nada hasta el envío. Puedes ver el borrador |
| `awaiting_report` | Información aprobada y pago confirmado en pedidos nuevos; `due_at` = pago + 24 horas. En pedidos anteriores y tesis: envío + plazo original | Prepara el informe. Pulsa «Start work» |
| `in_progress` | Informe en preparación | Termina y envía el PDF |
| `delivered` | Registro de que el PDF se envió | Nada |
| `cancelled` / `payment_failed` | No se cobró nada | Nada |

## Preparar y entregar un informe

1. Abre el pedido en la cola. Lee el brief enviado; la versión del formulario va con las respuestas.
2. Prepara el informe en PDF, en el idioma elegido (`report_language`).
   - Aplica la plantilla visual de Why Humanoid? al diagnóstico de integración, al informe de diversificación industrial y a la tesis de inversión. Referencia aprobada por Javier el 27/11/2026 en el [PDF de Agility Robotics](../assets/investment/agility-robotics-investment-thesis-why-humanoid.pdf).
   - Conserva el fondo negro, el logotipo oficial, los acentos ámbar, el texto blanco cálido, Instrument Serif para títulos y JetBrains Mono para etiquetas y datos. Adapta la portada, las secciones y las visualizaciones a la pregunta del cliente.
   - Revisa todas las páginas del PDF antes de enviar. Comprueba legibilidad, cifras, orden, paginación y enlaces.
   - Usa la investigación de Why Humanoid? y lo que el cliente ha contado.
   - Para Robot integration diagnostic, aplica los seis resultados de [AGENTE](agente-robot-integration.md): decisión y línea de partida; mapa del proceso y contexto revisado; herramientas, conexiones y permisos; plan de pruebas y señales de revisión; responsables y traspasos; valor y siguiente decisión. Separa el mapa de conocimiento del mapa de trabajo, calcula el coste por tarea aceptada cuando los datos lo permitan y devuelve los hallazgos revisados al contexto o al objetivo. Vincula los casos pertinentes de Deployments y distingue pruebas propuestas, estimaciones y resultados observados.
   - Para Robot integration diagnostic, la sección final presenta tres opciones de integración y una preferida, con las puertas de elegibilidad de [AGENTE](agente-robot-integration.md#integration-options-three-providers) y la [hoja de lista corta](integrator-shortlist/worksheet-template.md), que se queda en el entorno privado del pedido.
   - Sin promesas de retorno ni de contratos.
   - Sin certificación de seguridad in situ.
3. Envía el PDF por correo, desde la dirección de soporte (javier@integrarobot.com; desde el 25/11/2026), a la dirección de la cuenta del pedido.
   - Para usar otra dirección, el cliente tiene que pedirlo por escrito desde la de la cuenta.
4. En la cola, escribe la nota de entrega y pulsa «Record delivery».
   - La nota dice cuándo y a qué dirección se envió.
   - Registrar la entrega no envía nada: es el registro.
5. Si el plazo no se puede cumplir, escribe al cliente antes de que venza. El plazo registrado no cambia.

## Correcciones y documentos

- Un cuestionario enviado no se edita. Si el cliente corrige algo, escribe al soporte: guarda su correo con el pedido (en la nota) y trabaja con ambas cosas. El plazo sigue siendo el mismo.
- Los documentos opcionales llegan por correo después del envío. En la web no hay subida de archivos.

## Correos que no salen

Cada correo pasa por la bandeja duradera (`notification_outbox`).
- Si uno falla, se reintenta con espera creciente: con el cron del Worker y desde la cola («Retry now» o «Retry» en cada correo).
- Un correo en rojo en la cola significa que el cliente o el operador todavía no lo han recibido.

## Abrir y cerrar la venta

- **En pruebas (modo test de Stripe):** `REPORTS_CHECKOUT_ENABLED=true` y los dos `REPORT_PRICE_ID_*` de test en el Worker de pruebas.
- **En producción:** además, `REPORTS_LIVE_OPEN = true` en `server/src/orders/services.js` (abierto el 25/11/2026). Se activó después de que en modo test pasaran:
  - el flujo completo de extremo a extremo;
  - el aviso al operador;
  - la recuperación del pedido.

  Ese cambio va por PR, con CI y revisión de Codex. Para cerrar la venta, se vuelve a `false`; los pedidos existentes no se tocan.
- No se reembolsa, cancela ni cobra nada desde este sistema: cualquier reembolso lo decide Javier y se hace en Stripe.

## Information-first intake and approval (effective 2026-12-01)

Applies to new Robot integration diagnostic and Industrial diversification report requests. No subscription is required. The company signs in with a verified email, fills in the private form, saves drafts and submits for review without payment. The full labelled submission is emailed to javier@integrarobot.com through the durable outbox. The customer receives an acknowledgement. Neither submission nor review starts a delivery deadline.

Open `https://whyhumanoid.com/app/#ops`, then the information request. Review the submitted revision, not an earlier email or a draft. The integration intake follows [AGENTE](agente-robot-integration.md). For diversification, review actual products, processes, equipment, capacity, tolerances, quality, certifications, engineering, evidence, buyer position, transferable capabilities, qualification gaps, investment limits, team and proposed validation. Separate existing contracts and capabilities from enquiries, estimates and hypotheses. Protect the current business; an attractive robotics market does not establish technical or commercial fit.

Check that there is enough context to answer a defined company decision within the report scope. Identify unsupported assumptions and whether a useful recommendation can still be made. Unknowns are allowed; critical missing information must be requested before payment. Video and document links are optional and authorised; the system neither uploads nor automatically fetches them. Do not copy private company information into the public catalogue.

Actions in the private request view:

- **Request more information:** write the precise missing points. The company receives an email, can edit its draft and resubmit. The new revision requires a new review; earlier snapshots remain unchanged.
- **Approve and email payment link:** explicitly confirm information sufficiency. Approval requires the current revision and a successfully sent operator submission email. It sends a stable private account link. Stripe Checkout is created only when the company opens the approved request and chooses to pay, so an unused email link is not tied to a two-hour Checkout expiry.
- **Decline request:** explain why the report cannot proceed. No payment is offered.

Only an authorised operator can review. Requests are `draft`, `submitted`, `needs_information`, `approved`, `paid` or `rejected`. Payment requires the approved revision belonging to that account and service; browser flags cannot bypass this check. On server-verified payment, the approved answers are attached to the order, it moves directly to `awaiting_report`, and the fixed deadline is payment confirmation plus 24 hours. There is no second questionnaire. Repeated notifications do not reset the clock.

The approval email is a payment invitation, not a charge. An unsent email remains visible for retry. A provider acceptance marked `sent` does not prove that the recipient has read the email. Complete the report and delivery record using the existing steps above. Legacy pending orders can finish their existing Checkout; after expiry they must use the new intake. Legacy paid orders and investment theses keep their original questionnaire and deadline rules.

API: `POST/GET /v1/reports/requests`; own `GET /<id>`, `POST /<id>/draft`, `POST /<id>/submit`; operators use `GET /v1/ops/requests/<id>` and `POST /v1/ops/requests/<id>/review` with `action`, `revision`, `sufficient`, `note`. Customer information remains private in D1 and email. Migration `0006_report_requests.sql` is additive and must be applied before activating the new Worker. Preserve all deployed bindings, secrets and retry schedules.

## Integration options in the Robot integration diagnostic (effective 2026-12-01)

Every new Robot integration diagnostic ends with three case-specific integration options and one preferred option, following [AGENTE, Integration options: three providers](agente-robot-integration.md#integration-options-three-providers). Use the reusable [shortlist worksheet](integrator-shortlist/worksheet-template.md) and keep the filled copy in the private order environment with its source cut-off and reviewer. It never goes to Git or the public catalogue.

During the information review, check that the submission gives the site country, the candidate task, any platform constraint, the support capability and whether the client leads integration. If they are missing, request more information before approval.

If the diagnostic recommends another robot class (a conventional robot, an AMR or a cobot), the three options must fit that technology: the humanoid directory and its helper do not cover it, so the shortlist comes from a separately sourced search before payment, with the same checks and its scope stated.

If fewer than three defensible options can be found, resolve it before approving payment, or agree a changed scope with the client in writing and record it. Approval, payment and the 24 hours of confirmed payment are unchanged.

Supplier replies, quotes and availability are a separate phase, only with the client's consent, without disclosing the private brief. The Industrial diversification report may reuse the ecosystem evidence; the three-provider rule applies to the integration diagnostic only.
