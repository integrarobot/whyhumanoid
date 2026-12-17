# Lanzamiento en español del informe de diversificación industrial (borrador)

Encargo WH-DIVERSIFICATION-ES-20261216, revisión 2 (Javier, 16/12/2026). Coordina y revisa Codex. Todo es borrador en la rama de trabajo: sin publicación, push a `main`, cambios de producción, pagos, formularios reales, contactos ni cambios del maestro.

## Alcance de la revisión 2

Paquete por empresa a 1.000 €, pago único, con cuatro entregables:

1. Informe personalizado de unas 20 páginas que ordena las vías de entrada en la cadena de suministro de los humanoides (privado).
2. Informe general de oportunidades por sector, neutral entre industrias y sin referencias al cliente original ni a sus socios (privado). **Lo prepara Codex desde la fuente privada; este borrador no la lee ni la publica.**
3. Diez casos europeos, empezando por Schaeffler, descarga gratuita en español e inglés (este borrador).
4. Agente de IA descargable para decidir y ejecutar, con habilidades, plantillas de tareas recurrentes, flujo de trabajo e instrucciones de instalación en la plataforma del cliente (privado). **Responsable: Codex.** Las páginas no afirman compatibilidad universal ni tareas programadas preactivadas.

## Ficheros

| Fichero | Qué es |
| --- | --- |
| `tools/diversification/cases.json` | Fuente editable de los diez casos, bilingüe, con fuentes, fechas y candidatos descartados. |
| `tools/diversification/offer.mjs` | Textos de las páginas en inglés y español, rutas, precio de la campaña y puertas (`GATES`). |
| `tools/diversification/model.mjs` | Validación: diez casos, Schaeffler primero, paridad de traducción (campos y cifras), URL https, fechas, estilo (sin rayas ni «crucial»), sin importes en USD. |
| `tools/diversification/page-view.mjs` | Cuerpo de las páginas `/industrial-diversification/` y `/es/diversificacion-industrial/`. |
| `tools/diversification/casebook-view.mjs` | HTML de impresión de los casos, con el estilo de `tools/planner-report/` y el logo aprobado sin cambios. |
| `tools/build-diversification-pdf.mjs` | Genera los dos PDF (falla si una hoja desborda); `--check` comprueba páginas y huella; `--html es` muestra el HTML. |
| `assets/diversification-campaign.css` | Estilos propios de las páginas. |
| `assets/*-diversificacion-*.pdf`, `assets/industrial-diversification-*.pdf` | Los dos PDF de 14 páginas. |
| `tools/test-diversification.mjs` | Pruebas (7). |
| `tools/build-pages.mjs`, `tools/services-view.mjs`, `tools/service-nav-view.mjs` | `page()` admite `lang` y `alternates` (hreflang); páginas nuevas; enlaces desde la tarjeta de Reports y desde Components; Reports marcado en la navegación. |
| `ops/diversification-es/eur-handling.md` | Auditoría frente al checkout en USD y propuesta acotada para EUR. |

## Puertas antes de publicar o abrir pedidos

`GATES` en `offer.mjs`, todas en `false`. Mientras alguna lo esté, las páginas llevan `noindex`, quedan fuera del sitemap y no enlazan al formulario; muestran «La contratación de este paquete en euros aún no está abierta» y la descarga gratuita.

- `eurCheckout`: cobro en EUR de extremo a extremo (ver `eur-handling.md`).
- `sectorReport`: informe general terminado por Codex.
- `agent`: agente terminado por Codex.
- `deliveryCapacity`: confirmar que el plazo vigente de 24 horas desde el pago confirmado es asumible con el paquete completo. Las páginas solo repiten el plazo vigente para el informe en PDF y no fijan plazo para el informe general ni para el agente.

## Fuentes de los casos

Todas abiertas y comprobadas el 16/12/2026; la lista completa con fechas está en `cases.json` y en la última página de cada PDF. Sustituidos por evidencia débil: HARTING (conectores generales sin cliente humanoide), Festo (demostración en feria con Dobot) y WITTENSTEIN (actuador sin mención a humanoides). Añadidos en su lugar: Hexagon (AEON) y Fagor Arrasate con Funditec (Primus Robotics, ejemplo español). FAULHABER se mantiene como ejemplo de oferta sin cliente nombrado.

## Auditoría del recorrido en español

1. El formulario de la solicitud, sus pistas y la pantalla de revisión están solo en inglés (`questionnaire.js`). Admite respuestas en español y deja elegir el informe en español. Hueco: no hay versión española del formulario.
2. Los correos de recepción, aprobación, pedido pagado y entrega están en inglés (`requests.js`, `orders.js`). Hueco: no hay plantillas en español.
3. El texto previo al pago (`BEFORE_PAYMENT`) y el correo de aprobación citan US$1,000 literal. Hueco: incompatibles con 1.000 €.
4. Stripe Checkout no fija `locale`: se mostrará en español a navegadores en español. El importe sería el del precio en USD.
5. La cabecera, el menú y el pie del sitio siguen en inglés en la página española; la política de privacidad solo existe en inglés (la página lo indica).
6. Sin cambios de lógica de pago ni de backend en este borrador.

## Asuntos abiertos para Codex y Javier

- La tarjeta existente en `/reports/` afirma «more than 30 diversification reports for automotive suppliers». No puedo verificarlo y no se repite en las páginas nuevas; Javier debe confirmarlo o retirarlo.
- La tarjeta de `/reports/` y la de Components siguen en US$1,000 y ahora enlazan a las páginas nuevas en euros. Antes de publicar hay que decidir si conviven las dos ofertas o se retira el enlace.
- Rutas propuestas `/industrial-diversification/` y `/es/diversificacion-industrial/`: fuera de `/reports/<slug>/` para no mezclarse con las publicaciones de Research. Primera ruta en `/es/` del sitio.
- Las cifras de capacidad o implantación de los casos son planes y así se rotulan. Codex debe revisar cada caso contra su fuente.
- Cierre en `ops/entregas/` pendiente: se registrará cuando haya PR, según el procedimiento.

## Comprobaciones hechas

- `node --no-warnings --test tools/test-diversification.mjs`: 7 de 7.
- `node tools/build-diversification-pdf.mjs`: 14 páginas por idioma, sin desbordes; revisión visual de las hojas.
- `node tools/build-pages.mjs --check`, `node --test tools/test-service-entrances.mjs`, `node --test tools/test-csp.mjs`, `node tools/check-csp.mjs`, `node tools/check-public.mjs`, `node tools/check-public-text.mjs`, `test-seo-metadata.mjs`: en verde.
- Navegador sin cabeza (servidor local): ambas páginas 200, `lang` correcto, hreflang en/es/x-default, `noindex`, sin desbordamiento horizontal a 390 y 1440 px, sin enlaces de pedido, sin importes en USD, PDF servidos como `application/pdf`.

## Lanzamiento (WH-DIVERSIFICATION-ES-20261216-LAUNCH, 16/12/2026)

Sustituye a lo anterior donde difiera.

- Casos: textos definitivos de Javier en `tools/diversification/casos-es.json` (Codex los escribe), traducción en `casos-en.json`, logotipos originales recibidos de Javier con su procedencia en `tools/diversification/logos/provenance.json`. Fichas A4: `node tools/build-diversification-sheets.mjs --out <dir>` (con `PW_CHROMIUM=/opt/pw-browsers/chromium` en la nube). El casebook anterior (`cases.json`, `casebook-view.mjs`, sus PDF) queda retirado.
- Puertas (`tools/diversification/offer.mjs`): `scopeRequest` abierta (solicitud privada sin cobro, páginas indexadas y en el sitemap); `eurCheckout`, `sectorReport`, `agent` y `casebookPdf` cerradas. Sin enlace a las fichas en PDF hasta tener el logotipo de Stabilus.
- Muestra: `assets/diversificacion-industrial-muestra-informe-es.pdf` (8 páginas ficticias, preparada y revisada por Codex; originales en `muestra/`).
- Servidor (`server/src/orders/`): los pedidos nuevos de `component-manufacturing-study` usan EUR 1.000 y 7 días desde el pago confirmado. Los pedidos ya creados en USD conservan importe, moneda y 24 horas, y uno sin pagar no se cobra a otro precio (`order_terms_changed`). La aprobación y el pago se niegan (`price_mismatch`) mientras el precio configurado en Stripe para el servicio no sea un precio único de EUR 1.000. El diagnóstico y la tesis no cambian.
- Pendiente de Javier: si 1.000 € es base antes de impuestos o total (no se calcula ningún impuesto); crear el precio EUR en Stripe (test y live) y configurarlo en `REPORT_PRICE_ID_DIVERSIFICATION`; desplegar el Worker tras la revisión de Codex. El formulario de solicitud de la app sigue en inglés.

## Revisión del 17/12/2026: impuestos, bloqueo de cobro y recorrido en castellano

- Precio: 1.000 € + impuestos aplicables / EUR 1,000 excluding applicable taxes (Javier, 17/12/2026). No se indica una tasa universal.
- Bloqueo en servidor: `DIVERSIFICATION_PAYMENT_OPEN = false` en `server/src/orders/services.js`. `reportCheckoutState` devuelve `diversification_payment_closed` para este servicio, de modo que ni la aprobación (sin correo de pago) ni el checkout (ni pedidos heredados) avanzan, aunque el precio EUR esté configurado. Solo un cambio de código revisado lo abre. Pruebas: `server/test/diversification-gate.test.js`.
- `checkReportPrice` exige además `tax_behavior: 'exclusive'` para diversificación.
- Condiciones antes de abrir el cobro (no implementadas aquí): validación del paquete (informe sectorial y agente), configuración fiscal revisada por Javier, y comprobar en el webhook el importe base (`amount_subtotal`) separado del total con impuestos; hoy el webhook compara `amount_total` con el importe del pedido y marcaría para revisión un pago con impuestos añadidos.
- Solicitud en castellano: formulario `2026-12-17.es.1` (`server/src/orders/intake-es.js`), página `/es/diversificacion-industrial/solicitud/` (`tools/diversification/request-view.mjs`, `assets/dv-solicitud.js`), correo de acceso, confirmaciones y correos de revisión en castellano. El formulario inglés y las solicitudes anteriores no cambian (hashes en `server/test/planner-sector.test.js`).
- Requiere desplegar el Worker (lo hacen Javier o Codex) para que el formulario, los correos y el bloqueo funcionen en producción.
- Integración con el commit de Codex 1a7ed05c (17/12): las solicitudes de las dos páginas van por correo (`#request`) hasta desplegar y verificar el Worker con el formulario en castellano; entonces `GATES.spanishForm = true` enlaza `/es/diversificacion-industrial/solicitud/`. Se mantienen los dos bloqueos de cobro: `DIVERSIFICATION_READY` (entorno, Codex) y `DIVERSIFICATION_PAYMENT_OPEN` (código).
