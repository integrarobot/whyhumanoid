# Deployments by robot type

Encargo WH-DEPLOYMENTS-OTHER-ROBOTS-20261216-01 (Javier, 16/12/2026). Estado: implementación en revisión; publicación retenida.

## Qué es

Tres entradas en Deployments: `/deployments/humanoids/`, `/deployments/other-robots/` y `/deployments/all-robots/`, con filtros por tarea, familia, sector, país y estado, y recuentos sin duplicados. Gratis, estático y legible sin JavaScript (los filtros son una mejora).

## Fuentes y alcance

`data/deployments/robot-scope.json` se genera solo con `node --no-warnings tools/export-robot-scope.mjs` a partir de instantáneas ya publicadas:

- casos públicos de Deployments (`data/preview/deployments.json`, solo campos de `fields.js`);
- casos del atlas Other Robots (`data/other-robots/atlas.json`), con su modelo y familia;
- programas revisados (`data/deployments/programs.json`), para la familia del programa;
- lectura revisada `tools/deployment-robot-classes.json` (estado `proposed`) para lo que no establece ninguna relación.

Cada colección declara su procedencia y alcance en `sources`. Los agregados históricos de Deployments (gráficos de evolución, recuentos de la portada) cubren solo los casos de Deployments, no los casos del atlas, y la página lo dice.

## Reglas

- Una relación del grafo a nivel de familia (versión no indicada) sostiene la clase humanoide (`catalogue_family`) pero nunca enlaza la página de una generación; solo la relación a nivel de modelo enlaza un robot (GXO/SPANX nombra Digit, no Digit 5).
- Precedencia del tipo de robot: relación de catálogo, familia del programa, caso de Other Robots y, por último, lectura revisada. Las tres primeras se rotulan «documented»; la lectura, «reading». Sin ninguna, «not established», nunca deducido de la prosa.
- Clasificación por caso, por modelo y por familia son independientes. El programa agrupa casos; no es un emplazamiento.
- Un caso del atlas con `existing_deployment_url` es el mismo caso: se cuenta una vez.
- Las tareas de un caso no cambian las tareas del modelo: en la ficha del modelo aparecen aparte («in a case»). Un piloto no es disponibilidad comercial general.
- No se copia ni se sirve ningún campo de pago de Deployments.

## API, MCP y CLI

`GET /v1/atlases/deployment-robot-types` (filtros `scope`, `task`, `family`, `sector`, `country`, `status`; un parámetro desconocido devuelve 400), MCP `get_atlas` con `name=deployment-robot-types` y CLI `atlas deployment-robot-types`. Mismo acceso, cuotas y precios.

## Informes y Planner

Implementado: la herramienta `find_other_robots` del asistente de Planner (que también usa la automatización del diagnóstico) devuelve cada caso con los modelos que nombra (`models_named`), su estado, el modo de control y las condiciones tal como constan, y cada modelo con sus casos documentados (`documented_cases`). Un modelo encontrado solo por un caso lleva `match: named_in_documented_case` y conserva sus tareas, capacidades y disponibilidad propias. Pruebas: `server/test/planner-other-robots.test.js`.

No implementado: los informes no leen todavía `data/deployments/robot-scope.json`. La página pública solo explica cómo leer la evidencia y no anuncia funciones de informe.

## Pruebas

`node --no-warnings tools/export-robot-scope.mjs --check`, `node --no-warnings --test tools/test-robot-scope.mjs` (en CI) y `server/test/deployment-robot-types.test.js` y `server/test/planner-other-robots.test.js`. `robotScopeProblems` valida claves y tipos de todas las estructuras anidadas. Revisión de posibles duplicados: `--review`.

## Datos nuevos

El caso Spot + Veho entra por el plan `WP-20261216-veho-spot-delivery-01` (Other Robot Cases, fila 30). Tras el recibo de escritura de Codex, la exportación del atlas debe cambiar solo ese caso; las filas internas retenidas no se publican.
