# Ensayo real del escritor: especificación mínima

Estado: **especificado, sin ejecutar y cerrado** (`TRIAL_OPEN = false` en `manual.gs`). Solo se hace si Javier lo aprueba expresamente. Usa una hoja nueva, privada, vacía y con datos ficticios. No toca el libro maestro, D1, el Worker ni ninguna automatización.

## Decisión previa: un permiso de Google

Ningún script puede escribir en una hoja sin que su propietario lo autorice, así que «sin permisos nuevos» no es posible al pie de la letra. Lo que sí se puede es reducirlo al mínimo:

- Se pide **un solo permiso**, `drive.file`: los archivos que **esta aplicación** cree o que tú le autorices de forma expresa.
- **No es un aislamiento técnico a una sola hoja.** El límite de Google es por aplicación, no por identificador. Por eso el proyecto debe ser nuevo, privado y sin permisos anteriores: no reutilices ni copies otro, no lo asocies a otro proyecto de Google Cloud y no le des acceso a ningún archivo. Así solo alcanza lo que él mismo cree.
- El segundo límite es del código, no de Google: el script solo abre el identificador que guardó al crear la hoja.
- Con esas condiciones no alcanza el libro maestro, aunque uses tu cuenta habitual. No pide tu correo, no crea activadores, no publica nada y no comparte la hoja.

Que `drive.file` baste para crear la hoja y escribir en ella está documentado por Google, pero no lo hemos probado. Tampoco el texto exacto de su rechazo: si fuera distinto, el resultado sería INCONCLUSIVE, nunca PASS. Si Google pidiera otro permiso, el ensayo se cancela.

## Qué tiene que hacer el propietario

Solo él puede hacerlo: nadie más puede conceder ese permiso en su nombre. Hace falta un navegador de escritorio, en cualquier ordenador.

1. Abre `script.google.com`, crea un proyecto nuevo y no lo compartas. No reutilices ni copies uno anterior.
2. Pega `writer.js` y `manual.gs`, y sustituye el manifiesto por `appsscript.json` (se ve al activarlo en **Configuración del proyecto**). Usa el commit exacto que indique Codex: será uno posterior a la aprobación, con `TRIAL_OPEN = true`.
3. Comprueba que **Activadores** está vacío. No implementes el proyecto.
4. Ejecuta `trialPart1` una vez. En la pantalla de Google debe aparecer solo el permiso descrito arriba. Si pide acceso a **todas** tus hojas o archivos, cancela.
5. Ejecuta `trialPart2` una vez, como ejecución aparte.
6. Envía a Codex las líneas que empiezan por `{"result"` de las dos ejecuciones, sin capturas de la cuenta.

Hay tres resultados posibles:

- **PASS**: esa parte se ha superado.
- **FAIL**: hay un defecto demostrado.
- **INCONCLUSIVE**, o cualquier otro mensaje: no se sabe. Por ejemplo, un error temporal de Google. No cuenta como superado y bloquea la segunda parte.

Salvo con PASS, no repitas nada ni crees otra hoja. Ejecuta `trialStatus`, que solo lee, y envía su línea a Codex. Si la creación no se confirmó, indica cuántas hojas del ensayo existen. Repetirlo exige otra revisión y un proyecto nuevo.

## Qué se comprueba

| Prueba | Cómo | Se supera si |
|---|---|---|
| Creación única | Bloqueo durante toda la preparación y marca guardada antes de crear | Existe una sola hoja. El solapamiento y el corte se prueban solo en simulación |
| Atomicidad | Una petición con una escritura válida y otra a una pestaña que no existe | Google responde con código 400 y señala esa segunda petición y esa pestaña, y A1:C1 sigue vacío. Cualquier otro error es INCONCLUSIVE |
| Control positivo | La misma escritura válida, sola | Google la acepta: lo rechazado antes era la otra mitad |
| Conflicto | Se pone un `0` en A1 y se intenta escribir | Se detiene con `rebase`, el `0` sigue ahí y la cola no avanza |
| Respuesta perdida | Se escribe de verdad y el ensayo descarta la respuesta | La cola queda en `pending` |
| Reintento sin duplicados | Otra ejecución, con toda escritura prohibida | Reconoce lo escrito y termina en `verified`; repetir da `already verified` |
| Recibo | Se relee la fila | A1 y B1 tienen los dos identificadores ficticios y C1 los mismos identificadores con el digest |
| Retención | Se lee la cola | Queda en `publication-hold`, sin pasar a otro lote |

Resultado esperado: `PART 1 PASS` y `PART 2 PASS`, con el digest `0a085db751009e61fbf87c73bd8d4593de0ef41dcbb908f3fe1041e53978efe0`.

**Comprobación independiente.** El propietario abre en su Drive la hoja `WH-SYNTHETIC-ONLY` que ha creado el script: `atlas-fixture` en A1, `robot-fixture` en B1, el recibo en C1 y nada más. En el historial de versiones no debe haber cambios de nadie más.

## Qué no demuestra

- Un corte real de red o el límite de tiempo de Google: la respuesta se descarta a propósito después de escribir.
- Concurrencia real: el bloqueo frente a dos ejecuciones simultáneas está probado solo en simulación.
- Volumen, cuotas ni lotes grandes: son tres celdas.
- La retirada de los escritores actuales del maestro, ni que el maestro pueda usar este código. Con `drive.file` no podría abrirlo: un uso real necesitaría otro permiso y otra decisión.

Superarlo no autoriza ningún uso real.

## Al terminar

1. Retira el permiso en `myaccount.google.com/connections`.
2. Conserva la hoja hasta que Codex confirme el resultado; después puedes borrarla.
3. `TRIAL_OPEN` vuelve a `false` en otro PR.

## Texto de aprobación

> Apruebo ejecutar una vez el ensayo del escritor descrito en `ops/cloud/ensayo-escritor.md`, en un proyecto de Apps Script nuevo y privado que crea su propia hoja, y conceder solo el permiso `drive.file`, que alcanza los archivos que cree esa aplicación o que yo le autorice.
