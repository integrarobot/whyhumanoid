---
name: whyhumanoid-weekly-update
description: Actualización de Why Humanoid? desde la newsletter de Integrarobot y cierre obligatorio de cualquier entrega del proyecto. Procesa solo la sección de noticias de cada edición nueva, contrasta con fuentes primarias, prepara el plan de escritura en el libro maestro (lo escribe Codex con su conector nativo de Google Sheets) y, tras su recibo, publica whyhumanoid.com e importa a producción por el flujo probado. Úsala en la tarea programada de los miércoles, cuando Javier o Codex pidan la actualización o la publicación de un lote escrito, y al terminar, bloquear o cerrar sin novedades cualquier trabajo de Why Humanoid?, para registrar y presentar su cierre.
---

# Actualización semanal de Why Humanoid?

Ejecuta Claude; coordina Codex; decide Javier. Todo el informe final, en español de España.

La sección «Cierre obligatorio de cada entrega» se aplica a TODO trabajo de Why Humanoid?, no solo a esta actualización: encargos de Javier o de Codex, correcciones de la web, cambios de datos o de código y cualquier tarea programada.

## Reglas que no se negocian

- Acceso (oferta de dos vías, 24/11/2026; sustituye el muro de pago d-0008): Humanoids y las demás categorías son gratis; la suscripción de datos (US$100 al año, sin prueba) abre Deployments y Components completos. La web y Git llevan todas las filas de Deployments y Components solo con sus campos públicos (`server/src/access/fields.js`, en `data/preview/`), y las pestañas gratuitas enteras; las relaciones de evidencia y las pestañas fuera de la oferta solo se cuentan. Las filas completas van SOLO a producción con el workflow «Import private workbook» (target `production`). Nunca escribas filas completas en el repositorio ni en un JSON público; si `tools/check-public.mjs` falla por eso, no lo sortees. No toques la configuración de cobro de Stripe.
- No inventes. Sin ediciones nuevas o sin hechos con fuente, no hay cambios: informa «sin novedades».
- Nunca pongas en Git ni en la web credenciales, enlaces al libro maestro o a Drive, contactos personales ni notas internas. El identificador y la URL del libro van solo en el prompt de la tarea programada.
- Anuncio, piloto y operación son estados distintos. Una demo, un contrato o una nota de prensa del fabricante no son operación real.
- Solo se marca algo como procesado cuando el libro está actualizado y la web publicada y verificada.
- Tres fases con su responsable (Javier, 26/11/2026; contrato en `ops/weekly-update/plan-contract.md`): Claude investiga y planifica en la nube con lectura del libro; Codex escribe y relee con el conector nativo de Google Sheets; Claude publica e importa solo tras el recibo de Codex. Que esta ejecución no pueda escribir en el libro no es un bloqueo: el resultado es un plan completo. Nunca pidas a Javier que copie celdas ni propongas cambios de permisos, identidades o credenciales como paso rutinario.
- Solo la sección de noticias de cada edición (Javier, 18/11/2026; sustituye a la lectura completa de d-0005).
- Ningún trabajo termina sin su cierre registrado y presentado en el chat (sección siguiente).
- Deployments es la sección más importante de la web (Javier, 16/11/2026). Ver «Deployments: criterio de publicación».
- Verification Standard 1.0.0 (27 Nov 2026): new or corrected critical humanoid attributes follow [Verification operations](../../../ops/verification/README.md) and the verification section below. Existing catalogue text never inherits a grade. Preserve and import the verification ledger before building the site, report or API bundle; changing a catalogue row alone does not update that ledger.

## Cierre obligatorio de cada entrega

Decisión d-0006 (16/11/2026). Protocolo completo y referencia de campos: `ops/entregas/README.md`.

**Cuándo.** Cada vez que un trabajo de Why Humanoid? termina (`completado`), se queda bloqueado (`bloqueado`) o es una revisión sin cambios (`sin_novedades`). Un cierre por trabajo. Si una petición incluye varios trabajos independientes, un cierre por cada uno.

**Qué lleva**, en español de España, sin rayas largas ni la palabra «crucial»:

- ID estable y único `WH-AAAAMMDD-HHMM-slug`, fecha y hora de Europe/Madrid (los pone la herramienta);
- tarea y origen (quién lo pidió o qué lo lanzó);
- estado;
- cambios hechos;
- URLs (web, PR, commit, fichero de la ejecución, skill);
- evidencia de despliegue (PR fusionado, commit, CI, Pages, comprobación en producción) o «No aplica» con su motivo;
- verificaciones hechas y su resultado;
- pendientes;
- siguiente acción concreta y quién la hace.

**Cómo.**

1. Escribe el borrador fuera de Git (`/tmp/cierre.json`) con esos campos y un `slug` corto. No pongas `id`, `fecha`, `zona` ni nada sobre avisos o entregas.
2. `node tools/entregas.mjs nuevo --desde /tmp/cierre.json`. Crea `ops/entregas/cierres/<ID>.json` e imprime el informe.
3. `node tools/entregas.mjs --check` y guárdalo en `main` por el flujo de siempre (rama `entregas/<ID>`, PR, CI en verde, fusión). Si el trabajo se despliega, registra el cierre después de verificar producción, para que la evidencia sea la final.
4. Presenta en el chat, al terminar, el informe de `node tools/entregas.mjs informe <ID>` tal cual. Es el informe final de la sesión; en ejecuciones sin nadie mirando, envíalo también como mensaje.

**Lo que no se hace.**

- No marcar «avisado por Codex» ni «entregado a Javier»: lo confirman ellos en `ops/entregas/confirmaciones/`. La herramienta rechaza confirmaciones firmadas por Claude.
- No prometer avisos instantáneos: Codex revisa el registro cada hora y avisa a Javier de los cierres nuevos.
- No editar un cierre ya fusionado: se corrige con un cierre nuevo con `corrige: <ID>`. CI rechaza cambios o borrados.
- No crear tareas programadas nuevas para avisar: la del miércoles es la única.
- Si no puedes escribir en el repositorio, presenta el cierre completo en el chat con su ID, di que el registro queda pendiente y guárdalo en la siguiente sesión con acceso.

## Deployments: criterio de publicación

Prioridad máxima de Javier (16/11/2026). Se aplica a cualquier trabajo que toque esa pestaña o la web, no solo a la actualización semanal.

- Los suscriptores reciben TODO: cada fila, cada columna y cada valor no vacío de la hoja Deployments, íntegro, sin resumir ni recortar textos largos, tareas, ubicaciones, métricas, cantidades, fechas, evidencias, fuentes ni notas. La web pública muestra todas las filas con sus campos públicos; el detalle es de pago.
- No se eliminan filas por parecer duplicadas: distintas afirmaciones o evidencias sobre un mismo despliegue son filas distintas y se conservan. Fuera solo credenciales o datos personales internos, si los hubiera, con exclusión explícita y documentada.
- La tabla resume (estado, organización y robot, tarea, lugar, resultado o métrica, fuente) y cada fila tiene el botón «View all data», que abre la ficha con todos los campos y los enlaces completos. Un campo nuevo en la hoja que no esté en los grupos de la ficha aparece en «Other fields»; añádelo a su grupo (`GROUPS_DEP` en `index.html` y en `server/public/premium.js`) y a la cabecera del importador (`server/src/datasets.js`), que rechaza cabeceras distintas.
- Contar 119 entradas, o las que haya, no basta. Antes de publicar, y otra vez sobre lo publicado:
  1. `node tools/audit-deployments.mjs --from <export>`: hoja contra lo que sirve la importación del backend (todas las filas) y contra la vista previa de la web (todas las filas, solo con los campos públicos y ningún otro), celda por celda. Debe dar 0 diferencias.
  2. `cd tools && node verify-site.mjs`: abre la ficha de cada fila de la vista previa de cada pestaña y comprueba campos, valores y enlaces, y que la página no pide nada fuera de `data/preview/`.
  3. Tras la importación a producción: el recuento de Deployments del backend coincide con la hoja, y en la aplicación de suscriptores las fichas de la primera y la última fila y de las de textos más largos están completas a 390, 768 y 1440 px (con una sesión de suscriptor existente, nunca con un pago nuevo).
- El cierre lleva filas, columnas, valores no vacíos y diferencias (0 o la lista exacta justificada).

## Relaciones de Deployments con robots y empresas

Orden de Javier (17/11/2026): desde cada robot se ve dónde trabaja, haciendo qué y con qué evidencia; cada registro enlaza a su robot, fabricante y organización; cada empresa lista sus robots y registros por rol. Las relaciones no se editan a mano:

- Las genera el servidor en cada importación (`server/src/relations/graph.js`), a partir de las filas importadas y de la configuración revisada que el workflow «Import private workbook» envía desde `main` (`node tools/relations.mjs --config`): alias de `tools/relations-aliases.json` y el índice público del catálogo. Así nunca quedan desfasadas respecto a los datos.
- Identidad: `organization_id` de la hoja para organizaciones; número del catálogo público para robots; id de Entities o id fijo del alias para fabricantes. Nombres solo por igualdad exacta normalizada con el catálogo o con un alias revisado; nunca por subcadenas. Un registro que solo da el fabricante, o un modelo distinto del de la ficha, se queda en el fabricante (`model_not_disclosed`, `model_not_in_catalogue`): jamás se atribuye a un robot. Nivel `model` (nombra el modelo de la ficha) o `family` (misma línea, otra versión o sin versión). Fabricante, operador o cliente, cliente e inversor, y socio tecnológico o integrador son roles distintos.
- `tools/relations-aliases.json` es público: solo nombres de fabricantes y de modelos del catálogo y sus variantes de producto. Nunca organizaciones, lugares, tareas, fuentes ni registros premium.
- Los visitantes ven el grafo público, construido solo con los campos públicos de todas las filas (`/v1/relations/preview` y la sección «Deployments» de cada robot en la web); las completas, con suscripción comprobada en el servidor (`/v1/relations`).

En cada actualización, antes de publicar:

1. `node tools/relations.mjs --from <export>` (solo en pantalla, nunca en Git): cobertura y combinaciones fabricante | modelo | versión con su resultado. Revisa las nuevas en «Makers outside the catalogue» y en `model_not_in_catalogue`: si un nombre es una variante real de un fabricante o modelo del catálogo, añade el alias (solo nombres públicos) y razónalo en el PR; si es ambiguo (como «Star Era»), no lo enlaces y anótalo en el cierre como pendiente.
2. `node tools/relations.mjs --check` (también en CI): los alias coinciden con el catálogo y la página solo enlaza filas de la vista previa. Si cambian la vista previa o el catálogo, `node tools/build-site.mjs`.
3. Tras importar a producción, el registro del job muestra `relations.ok: true` y la cobertura (solo recuentos). Comprueba en la aplicación un robot con registros, uno sin ellos y una empresa, como visitante y con una sesión de suscriptor existente.
4. El cierre lleva la cobertura exacta (registros enlazados a robot por nivel, solo fabricante, sin fabricante, organizaciones enlazadas) y los nombres ambiguos o no enlazados.

## Buscador global y etiquetas

Desde el 17/11/2026 (Javier) la aplicación tiene un buscador sobre las 13 categorías (`/app/#search`, también desde la portada) con etiquetas comunes: sector, tarea, país de despliegue, país de la empresa, tipo o rol, estado del despliegue, nivel de evidencia y plataforma del robot.

- Seguridad: el servidor decide el alcance antes de buscar. Visitantes y cuentas sin suscripción buscan en las pestañas gratuitas enteras y en todas las filas de Deployments y Components con sus campos públicos: resultados, fragmentos, etiquetas y recuentos salen de ese conjunto. Los suscriptores buscan en todo.
- El índice y las etiquetas se regeneran en cada importación (tabla `search_docs`). No hay ningún índice en la web ni en Git.
- Las etiquetas salen solo de campos de la hoja y del vocabulario controlado (`server/src/search/vocabulary.js`): país de sede separado del país de despliegue, estado del despliegue separado de la madurez del producto (que la hoja no recoge, así que no hay etiqueta de madurez). Un valor desconocido no se etiqueta.
- En cada actualización: `node --no-warnings tools/search-tags.mjs --from <export>` (solo en pantalla, nunca en Git) muestra la cobertura y los valores que el vocabulario no conoce. Si uno es un sinónimo real de un término existente (por ejemplo, otra forma de escribir un país), añádelo al vocabulario y explícalo en el PR; si no, se queda sin etiqueta y se anota en el cierre.
- Tras importar a producción, el registro del job muestra `search` (documentos por alcance y valores desconocidos, solo recuentos). Comprueba en producción una búsqueda como visitante y otra como suscriptor (sesión existente, solo lectura).

## Integrators: catálogo de proveedores

Gratis entero (AGENTS.md, regla «Integrators»). Cuando cambie la pestaña Integrators del maestro:

1. `node --no-warnings tools/export-database.mjs --from <export> --only integrators --snapshot <ISO>`. Si falla, la hoja tiene una incoherencia (cabecera, ID, estado de catálogo, URL o fecha): se informa y no se publica.
2. `node tools/export-integrators.mjs`. Si falla porque un extracto citado ya no está en su celda, se actualiza `tools/integrators-review.json` para citar el texto vigente. Nunca se cambia el maestro para encajar en la web. Un proveedor nuevo necesita su grupo de evidencia revisado.
3. `node tools/build-pages.mjs`, `node --no-warnings --test tools/test-integrators.mjs` y, con el sitio servido, `node tools/verify-integrators.mjs --base <url>`.
4. Tras la importación de producción, `node tools/verify-integrators.mjs --base https://whyhumanoid.com --api <worker>` comprueba que la API sirve los mismos proveedores.

## Gráficos de evolución

Siete gráficos, uno por sección (Humanoids, Deployments, Components, Integrators, Datasets, Benchmarks, Reports), y el carrusel de la portada (AGENTS.md, regla «Gráficos de evolución»). Salen de las instantáneas públicas y de `tools/evolution-review.json`:

0. Las fechas de Datasets y Benchmarks están en el maestro, columnas `PUBLIC_DATE` (contrato en `server/src/public-dates.js`): cuando cambia una de esas pestañas, su atlas se regenera con `export-datasets` o `export-benchmarks` desde la exportación actual, nunca desde una anterior. El atlas de una pestaña sin cambios se deja como está (la prueba de Benchmarks fija su hora de exportación).
1. Después de regenerar cualquier instantánea pública (catálogo, `data/preview/`, atlas), `node tools/export-evolution.mjs`. Si falla porque un extracto citado ya no está en su celda, o porque un producto nuevo de Components no tiene decisión de fecha, se actualiza `tools/evolution-review.json` con el texto vigente. Nunca se inventa una fecha ni se usa la de revisión o la de la instantánea como historia.
2. `node tools/build-pages.mjs`, `node tools/build-site.mjs` y `node --no-warnings --test tools/test-evolution.mjs`.
3. Con Playwright, `node tools/verify-evolution.mjs` (local; `--quick` acorta la rotación) y, tras publicar, `node tools/verify-evolution.mjs --base https://whyhumanoid.com`.

## Historial de noticias por empresa (Javier, 02/12/2026)

Las noticias de News se enlazan a las páginas de empresa con `editorial/news-companies.json` (contrato en `ops/editorial/README.md`, «Company news histories»). La construcción falla si una noticia publicada no tiene evaluación vigente, así que:

- **Edición nueva de la newsletter** (feed editorial de Codex) y **resumen de los viernes** (ruta de preparación `node tools/editorial.mjs stage-roundup --file <roundup.json>`): después de preparar la edición o el resumen y sus titulares, y antes de `build-pages`, ejecuta `node tools/news-companies.mjs incremental`, revisa cada noticia listada contra su texto y su corrección (`candidates --out <fichero>` solo propone), registra con `node tools/news-companies.mjs apply --from <decisiones.json> --reviewer <nombre>` y pasa `node tools/news-companies.mjs check`.
- Una corrección nueva o un texto cambiado deja la evaluación obsoleta: se revisa de nuevo. `incremental` también avisa cuando un nombre sin empresa en el catálogo ya tiene página, o cuando cambia la página canónica de una empresa.
- Nunca se enlaza por un dominio o una plataforma, por un nombre genérico sin contexto ni de matriz a filial. Un producto o una marca identifican a su fabricante si una fuente revisada lo establece sin ambigüedad (con la fuente en la nota), sin asignar un modelo o una generación que la noticia no nombra. Un cambio de página canónica hace fallar la construcción hasta revisarlo de nuevo con `apply`. Lo dudoso queda en `needs_review` con su nota, que se informa en el cierre.
- No es una pestaña del libro ni una importación: sin D1, sin Worker y sin cambios en la API o el MCP.

## Verification Standard: mandatory attribute-update workflow

Updated: 2026-11-27. Full procedure and exact column order: [Verification operations](../../../ops/verification/README.md). These requirements belong to the existing three phases and do not create a schedule or promise autonomous physical testing.

1. Research the exact robot and hardware generation. A new payload, runtime, task-performance or HRL assertion needs an attribute-specific source, conditions, source locator and review date. Keep generic carry/lift and battery-runtime claims unclassified. Do not transfer older-generation deployments or turn an OEM declaration, patent, certification, memorandum or edited video into independent proof. Run `validateLedger` against the simulated proposed events before passing a plan to the writer. Rejected evidence stays `pending_verification`, with the missing proof stated.
2. The Google Sheets tables `Verification Claims` (`A:V`, 22 exact headers) and `Verification Changelog` (`A:J`, 10 exact headers) are the historical master. Append one immutable assertion and one change reference, using `event_id` as the key. `value` is typed JSON and `evidence_json` is a public, allowlisted JSON object. Corrections and retractions append new events with `supersedes_event_id`; never update, delete or reorder an older event. Both verification tabs use the existing private HMAC payload and the writer's native readback. Source dates, review dates and unknown effective dates remain distinct.
3. After the writer's receipt, read the workbook afresh and verify all old events are unchanged. Before reports, pages or an API bundle, run `node tools/verification-ledger.mjs import-workbook --from <private export> --as-of <date> --archive-dir <directory outside the repository>`, then `node tools/verification-ledger.mjs check --base <base commit>`. Never overwrite a newer ledger with an older export. New source assertions require preservation attempts; the optional cohort preservation batch also captures consulted sources that produced no accepted assertion. Captured bytes stay outside Git, with only hashes and attempt metadata in the public capture manifest. Failed captures stay explicit and cannot become invented public archive URLs or grade upgrades.
4. Regenerate with `node tools/export-verification-report.mjs`, `node tools/build-pages.mjs` and `node tools/build-site.mjs`. Run `node --no-warnings --test tools/test-verification-ledger.mjs tools/test-verification-ui.mjs`, `node --no-warnings --test server/test/verification.test.js`, the corresponding `--check` commands and existing CI/public-data guards. Keep an unchanged ledger's original `as_of`. Source screening, V2 documentation, independent corroboration and physical audit remain distinct in the report.
5. Publish through the same reviewed PR and CI process. The API bundles the public ledger, so deploy its reviewed snapshot when verification data changes; a D1 catalogue import alone does not refresh verification metadata. No new migration or full D1 import is required just for these two additive verification tables. Verify the changed event and a pending model on the public page, HTTP verification endpoint and existing MCP `get_rows`. Preserve all deployment/component access boundaries, current Worker configuration and six read-only MCP tools. Record versions, readback, captures, failures and evidence gaps in the existing closeout.

## Estado

`ops/weekly-update/state.json` en el repositorio `integrarobot/whyhumanoid`:

- `last_processed_edition`: URL y fecha de la última edición publicada y verificada, con sus casos sin resolver (`unresolved`), que siguen en `known_pending`.
- `known_pending`: hechos pendientes de escritura, de verificación o de decisión, cada uno con su fuente y su plan. Revísalos siempre.
- `handoffs`: un traspaso por plan, con su estado (`awaiting_write`, `written` o `published`), el resumen del recibo de Codex, la relectura propia y la publicación (contrato, sección «Estado del traspaso»).
- `runs`: una línea por ejecución (fecha, ediciones, resultado y cierre).

Cada ejecución deja su detalle en `ops/weekly-update/runs/<AAAA-MM-DD>.json` y cada plan en `ops/weekly-update/plans/<plan_id>.json`.

## Pasos

### Fase 1: investigación y plan (Claude, en la nube, con lectura del libro)

1. **Prepara.** Clona el repositorio con permiso de escritura y lee AGENTS.md, el estado, este skill y `ops/weekly-update/plan-contract.md`. Comprueba el conector de Google Drive (descarga del libro y fichero privado de traspaso). No pidas ni manejes secretos.

2. **Localiza las ediciones nuevas** de https://www.integrarobot.com/, todas las posteriores a `last_processed_edition`. Usa el feed (`/feed`), porque la página de archivo puede estar desfasada. Revisa también los traspasos en `awaiting_write` o `written` y los `known_pending`.

3. **Lee solo la sección de noticias** de cada edición. Su título cambia de una edición a otra («Más noticias sobre IA y robótica», «Más noticias de IA Física y robótica»…). Numera cada pieza en su orden, con su enlace. Candidatos: robots y versiones nuevas, software y modelos (incluidos world models y VLA), datasets, hardware y componentes, despliegues (empresa, robot, lugar, fase) y empresas.

4. **Contrasta con fuentes primarias**: web o nota del fabricante, del cliente o del operador, paper, repositorio, registro oficial. Guarda URL, editor, fecha de publicación y fecha de tu revisión. Si solo hay fuente secundaria, regístralo con evidencia baja; si no hay fuente, queda como `pending_verification`.

5. **Clasifica según el esquema existente**, sin crear columnas:
   - Humanoids, Other Robots, Software (lista software o world_model), Datasets, Components (antes Hardware), Deployments, Investment (antes Stocks), Integrators, Clean Entities (antes Entidades limpias) y Evidence Relations (antes Relaciones evidencia), según corresponda. Títulos de pestaña vigentes desde el 23/11/2026; antes de exportar, `node --no-warnings tools/check-workbook.mjs --from <export>` debe pasar.
   - Deployments: `operational_status` solo con lo que la fuente sostiene: `planned` (anunciado), `pilot` o `testing` (piloto o prueba), `operational` (operación confirmada por cliente u operador), `vendor_claimed_operational` (el fabricante dice que opera, sin confirmar) o `unresolved`. Rellena `claim_type`, `verification_status`, `evidence_level`, `source_*`, `publication_date` y `observed_start` cuando la fuente lo diga.
   - Spot y otros robots no humanoides pueden tener registros en Deployments (ya hay de Spot). Lo que decide es si la fuente nombra cliente, emplazamiento y fase. No confundas nombres parecidos: Orbit, el software de Boston Dynamics, no es Orbit Robotics, la empresa de robótica espacial reclasificada el 23/11/2026.

6. **Compara con el libro y con la web.** Descarga el libro completo con el conector de Google Drive y conviértelo con `tools/workbook-xlsx-to-json.py`. Compara también con `data/` del repositorio y con el catálogo MCP de producción. Detecta duplicados por nombre normalizado, fabricante, URL y alias. Distingue si la entidad ya existe de si la afirmación nueva ya está incorporada. Decide: fila nueva, actualización (solo los campos que cambian, con fuente nueva) o descarte (duplicado, sin fuente, fuera de alcance). Los identificadores existentes no se tocan; los nuevos siguen el patrón de la pestaña y no repiten ninguno. En las listas con encabezados de sección, la fila va dentro de su bloque (`group_expected`), no al final de la lista.

7. **Escribe el plan** según el contrato: un borrador fuera de Git y después `node tools/workbook-plan.mjs split <borrador> --public ops/weekly-update/plans/<plan_id>.json --private <carga fuera de Git>`. Sigue con `check --private`, `preflight --from <export> --private` (0 conflictos, 0 duplicados, grupos correctos) y `summary`. Prueba la publicación sobre una copia con `simulate`: `check-workbook`, `export-database`, los atlas que cambian, `relations --check`, `search-tags` y `check-public`, sin guardar nada.

8. **Entrega el traspaso**:
   - Crea la carga privada en Google Drive con el título exacto `whyhumanoid-private-handoff-<plan_id>.json`, sin compartirla, y comprueba su SHA-256 descargándola.
   - Entrega en privado el identificador y el enlace del fichero de Drive, con `plan_id` y SHA-256, en tu conversación (mensaje directo) y en la nota para Codex; nunca en Git ni en un cierre. La búsqueda por título en Drive puede no encontrar un fichero recién creado (comprobado el 26/11/2026).
   - Guarda en `main` por PR el plan público, el fichero de la ejecución y `state.json`: traspaso `awaiting_write` y piezas en `known_pending` con su `op_id`.
   - Cierra la fase con `completado` («Fase 1 de 3: plan entregado; sin escribir ni publicar»). Si no hay ediciones ni hechos nuevos, `sin_novedades`. `bloqueado` solo si no puedes leer el libro o las fuentes, o si hay celdas privadas y no puedes entregar su carga.
   - La edición no se marca como procesada.
   - Si un bloque de una lista con secciones está lleno (como el primer bloque de Software el 26/11/2026: filas 2 a 80 ocupadas y el título SOFTWARE FOR UNITREE en la 81), no planifiques escrituras sobre un título ni al final de otro bloque. Pide la preparación acotada del contrato («Making space in a list»): el traspaso queda en `awaiting_preparation` con la pestaña, las columnas de esa lista, el bloque y el número de huecos. Cuando Codex dé el recibo de la preparación, descarga el libro de nuevo, comprueba que es una permutación con los huecos pedidos y la lista paralela intacta, y rebasa el plan aún no escrito: filas nuevas, `split` de nuevo, carga privada nueva con su identificador por canal privado y `preflight`. La preparación sola no se publica ni se importa, y un plan ya escrito no se rebasa nunca.

### Fase 2: escritura y relectura (Codex)

La hace Codex con la automatización «Incorporar newsletters a Why Humanoid?» (diaria, 15:00 Europe/Madrid), en su chat de coordinación, con el conector nativo de Google Sheets: preflight en la hoja viva, escritura celda a celda, relectura y recibo (contrato, «Recibo de la fase 2»). Cuando hace falta, antes prepara el hueco en una lista llena: inserción o permutación limitada a las columnas de esa lista, con los metadatos nativos conservados y releídos (contrato, «Making space in a list»). Claude no escribe en el libro, y no publica ni importa antes del recibo explícito de Codex.

### Fase 3: publicación (Claude, solo tras el recibo de Codex)

9. **Relee por tu cuenta**: descarga nueva, `tools/workbook-xlsx-to-json.py --compare` contra la exportación tomada justo antes de escribir y `node tools/workbook-plan.mjs readback <plan> --from <export> --private <carga> --previous <esa exportación>` (`--previous` es obligatorio). Solo pueden cambiar las celdas del plan y los valores de mercado en vivo: 0 diferencias, 0 cambios inesperados, grupos y huecos de lista correctos y cada registro una sola vez. Las reordenaciones de una lista que haga Codex se comprueban como permutación: las mismas filas y nada fuera de las columnas movidas. Si algo no cuadra, no publiques y díselo a Codex con la celda exacta.

10. **Publica por el flujo probado** (README, «Refresh»), un PR por lote:
    1. `node --no-warnings tools/export-database.mjs --from <export> --snapshot <hora de modificación del libro>` (escribe solo las vistas previas en `data/preview/`). Si solo cambia una pestaña, `--only <id>` (por ejemplo `--only software`) y nada más se regenera.
    2. Humanoids: `node --no-warnings tools/sync-humanoids.mjs --from-export <export> --snapshot <ISO>` y `tools/export-humanoids.mjs`; después `node --no-warnings tools/export-public.mjs --from <export>`.
    3. Los atlas de las pestañas que cambian (Datasets, Benchmarks, Integrators, Components) y `node tools/export-evolution.mjs`. Components, clasificación y relaciones con robots: `node --no-warnings tools/export-component-links.mjs --from <export> --exported-at <ISO>` y la importación con el ámbito `component-links`; un producto nuevo con su clasificación, solo por ID (`--add-ids` y `component-links-products`, README «Refresh»), nunca el ámbito `components` mientras el libro y el catálogo publicado difieran. Software: si cambian sus listas (A:F) o su bloque H:W, `node --no-warnings tools/export-database.mjs --from <export> --only software --snapshot <ISO>` y después `node --no-warnings tools/export-software.mjs --from <export> --exported-at <la misma ISO>`, siempre con la misma exportación y antes de las páginas. D1 no guarda H:W: un cambio solo en H:W no toca `data/preview/software.json` y CI sigue en verde, así que lo detecta `node --no-warnings tools/export-software.mjs --check --from <export>` (paso 4). When a verification assertion changes, import and validate the immutable verification ledger and regenerate its report first, following «Verification Standard: mandatory attribute-update workflow». Después `tools/build-pages.mjs`, `tools/build-site.mjs` y `tools/build-app.mjs`, en ese orden. No API bundle may precede that verification import.
    4. Comprueba, como en CI: `node tools/audit-deployments.mjs --from <export>` (0 diferencias), `node tools/relations.mjs --from <export>` y `--check`, `node --no-warnings tools/search-tags.mjs --from <export>`, `node tools/check-public.mjs`, `node tools/workbook-plan.mjs check`, `node tools/export-database.mjs --check`, `node --no-warnings tools/export-software.mjs --check --from <export>` (falla si A:F o H:W difieren de lo publicado), `node --no-warnings tools/export-component-links.mjs --check --from <export>`, todos los `--check` de CI, `cd server && npm test`, `cd tools && node verify-site.mjs && node verify-premium-app.mjs && node verify-pages.mjs` (con `NODE_OPTIONS=--max-old-space-size=6144` si falta memoria) y `node --no-warnings tools/check-reserved.mjs --from <export>`.
    5. Rama `weekly-update/<fecha>-publicacion`, PR contra `main` y CI en verde. Codex revisa el head de forma independiente. Después, fusión y despliegue de Pages.
    6. Si cambió Software, tras Pages: `node tools/verify-software.mjs --base https://whyhumanoid.com` y comprueba en producción el atlas y los perfiles afectados.

11. **Importa a producción una vez por lote**: Actions, «Import private workbook», `main`, target `production`, sin importación de prueba previa (la cuota diaria de filas escritas de D1 es de la cuenta). Antes, comprueba el margen real que queda en el día UTC (Codex lo lee en el panel de Cloudflare) y cuenta las importaciones ya hechas ese día. Estima el coste de esta importación y compáralo con ese margen: con el libro y el catálogo actuales (26/11/2026), una importación completa escribe unas 12.000 filas, unas 32.000 contando índices. Es una estimación, no un límite: con un catálogo mayor escribe más, así que vuelve a estimar. Una segunda importación en el mismo día es válida si el libro ha vuelto a cambiar y el margen la cubre. Nunca hagas importaciones simultáneas ni redundantes: ninguna si el libro no ha cambiado desde la última importación ni por un cambio que no llega a la importación, como el formato de las celdas. En el registro del job comprueba HTTP 200, los recuentos, `relations.ok: true` y `search`. Si falla, el cierre es `bloqueado` con el error exacto; la importación es atómica y la instantánea anterior sigue sirviendo.

12. **Verifica producción**: con el catálogo MCP o la API, la instantánea y cada registro del plan con sus campos públicos; recuentos por categoría iguales a la exportación; todas las filas de Deployments y Components con sus campos públicos; ningún JSON con filas completas en la web; en la aplicación de suscriptores, los recuentos del backend.

13. **Registra y cierra**: en `state.json`, el traspaso pasa a `published` con la publicación; la edición pasa a `last_processed_edition` con sus casos sin resolver, que siguen en `known_pending`; se añade la línea en `runs`. Commit por el mismo flujo y cierre según «Cierre obligatorio de cada entrega».

## Informe de cada ejecución

Es el cierre de la fase. Además de los campos comunes, en `cambios`, `verificaciones` y `pendientes` incluye:
- ediciones leídas (URL, fecha y título de la sección de noticias);
- las piezas en su orden, cada una con su resultado (alta prevista, ya incorporada, fuera de alcance, pendiente de verificación o de decisión), su fuente y si la entidad ya existía;
- el plan (`plan_id`, operaciones, celdas y celdas privadas) y el canal de la carga privada;
- recuentos por categoría antes y después;
- URLs: web, PR, plan y fichero de la ejecución;
- en la fase 3: recibo de Codex, relectura propia, run de Pages, run de importación e instantánea de producción;
- bloqueos y la siguiente acción concreta.
