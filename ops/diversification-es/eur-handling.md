# Paquete de diversificación a 1.000 €: auditoría frente al cobro en USD y propuesta acotada

Encargo WH-DIVERSIFICATION-ES-20261216, revisión 2 (Javier, 16/12/2026). Borrador para revisión de Codex. No cambia código de pago, backend, Stripe ni producción.

## Recorrido actual del servicio `component-manufacturing-study` (comprobado en el código el 16/12/2026)

| Paso | Dónde | Idioma | Moneda e importe | Diferencia con el paquete en euros |
| --- | --- | --- | --- | --- |
| Tarjeta en `/reports/#report-component-manufacturing-study` y en Components | `tools/services-view.mjs`, `tools/build-pages.mjs` | Inglés | `REPORT_PRICE.display` = US$1,000 | El paquete nuevo cuesta 1.000 €. La tarjeta sigue en USD y ahora enlaza a las páginas nuevas (borrador). |
| Formulario privado de la empresa | `server/src/orders/questionnaire.js` (`DIVERSIFICATION`, `SHARED_FIELDS`) | Etiquetas solo en inglés; respuestas en inglés o español; idioma del informe elegible | Ninguno | Un visitante de la página española llega a un formulario en inglés. |
| Texto previo al pago en la app | `BEFORE_PAYMENT` en `server/src/orders/services.js`, servido por `server/src/app.js:888-895` | Inglés | «US$1,000 · one-off payment…» | Contradice un precio en euros. |
| Correo de recepción al cliente y aviso al operador | `server/src/orders/requests.js:86-88` | Inglés | Sin importe | Sin diferencia de importe; solo idioma. |
| Correo de aprobación con el enlace de pago | `server/src/orders/requests.js:132` | Inglés | «pay US$1,000» literal | Contradice un precio en euros. |
| Creación del pedido y Checkout | `server/src/orders/orders.js:87-160`, `server/src/billing.js:54-72` | Stripe sin `locale`, así que usa el idioma del navegador | Precio `REPORT_PRICE_ID_DIVERSIFICATION`; `checkReportPrice` exige `usd` y 100000 | Un precio de Stripe en EUR fallaría la comprobación (`price_mismatch`). |
| Webhook y conciliación | `server/src/orders/orders.js:189-200` | No aplica | Compara `amount_total` y `currency` de la sesión con el pedido | Funciona con cualquier moneda guardada en el pedido. |
| Recibo y correo de pedido pagado | `server/src/orders/orders.js:240` | Inglés (`Intl.NumberFormat('en-GB')`) | Moneda del pedido | Mostraría «€1,000» con formato inglés. |
| Contrato público del servicio | `server/src/access/matrix.js:134-140` | Inglés | `price: 'US$1,000'` | Lo leen API y MCP. |
| Plazo | `reportDeliveryHours` = 24 horas desde el pago confirmado | | | El paquete añade el informe general y el agente: falta verificar capacidad antes de prometer 24 horas para todo. |

Conclusión: hoy no existe ningún punto del recorrido que pueda cobrar 1.000 € sin cambios de código. Por eso las páginas nuevas no enlazan al formulario mientras `GATES.eurCheckout` sea `false` (`tools/diversification/offer.mjs`). Ningún enlace en USD se presenta como euros.

## Propuesta acotada (no implementada)

Objetivo: cobrar 1.000 € solo a las solicitudes nuevas del paquete de diversificación que entren por las páginas de la campaña, sin tocar la suscripción, los otros informes ni los pedidos existentes en USD.

1. **Precio por servicio y moneda en el servidor.** Añadir en `services.js` un término `DIVERSIFICATION_EUR = { currency: 'eur', unitAmount: 100000, display: '1.000 €' }` y que `reportPrice(service, currency)` devuelva USD por defecto y EUR solo para `component-manufacturing-study` con `currency === 'eur'`. El navegador nunca decide el importe: solo elige entre las dos ofertas declaradas.
2. **La moneda se fija en la solicitud, antes del pago.** Guardar la oferta elegida (`offer: 'diversification-eur-2026-12'`) en la solicitud al crearla desde la página de la campaña (`/app/#reports?service=component-manufacturing-study&offer=…`). Las solicitudes y pedidos existentes conservan USD. Requiere una columna aditiva en D1 o reutilizar un campo existente; Codex decide.
3. **Precio de Stripe aparte.** Variables nuevas `REPORT_PRICE_ID_DIVERSIFICATION_EUR` (test y live), creadas por Javier o Codex en Stripe como precio único en EUR. `checkReportPrice` comprueba la moneda y el importe de la oferta guardada. Ningún precio actual se modifica.
4. **Textos dependientes de la oferta.** Un `BEFORE_PAYMENT` en euros para esta oferta y el importe del correo de aprobación (`requests.js:132`) leído del término, no literal. Formatear con `es-ES` cuando el idioma del informe sea español.
5. **Contrato público.** `matrix.js` seguiría anunciando US$1,000 para el servicio general; si la oferta en euros es pública, añadirla como variante con su ámbito, sin cambiar la existente.
6. **Pruebas.** Casos en `server/test/orders.test.js` y `report-requests.test.js`: solicitud EUR aprobada genera sesión EUR; solicitud sin oferta sigue en USD; precio EUR con importe o moneda distintos da `price_mismatch`; webhook concilia EUR. Primero en modo test de Stripe, después verificación real.
7. **Impuestos.** Fuera de alcance: el checkout actual no calcula impuestos y cualquier cambio fiscal lo decide Javier. Las páginas no prometen tratamiento del IVA.

Hasta que existan los puntos 1 a 4 verificados en TEST, `GATES.eurCheckout` debe seguir en `false`.
