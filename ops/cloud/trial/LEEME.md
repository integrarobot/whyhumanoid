# Paquete del ensayo del escritor, abierto

Copia de `32f125c344b6bda7652366169c16ef47dc540c93` con una sola línea distinta: `TRIAL_OPEN = true` en `manual.gs`. Los originales de `ops/cloud/` siguen cerrados. **Esta carpeta es temporal y no debe llegar a `main`.**

Autorización de Javier, 24/12/2026, 21:22 (Madrid): «Sí, haz la prueba en la hoja privada». Vale para un solo ensayo en una hoja nueva, privada y vacía, con datos ficticios y sin coste. No cubre el maestro, D1, producción ni un escritor real.

No se ejecuta hasta que Codex compruebe el commit que contiene esta carpeta.

## Comprobar

Desde la raíz del repositorio:

```bash
(cd ops/cloud/trial && sha256sum -c SHA256SUMS)
```

```bash
for f in writer.js manual.gs appsscript.json; do git diff --no-index ops/cloud/$f ops/cloud/trial/$f; done
```

Solo debe aparecer la línea de `TRIAL_OPEN`.

## Ejecutar

Sigue [`ensayo-escritor.md`](../ensayo-escritor.md) con los tres archivos de esta carpeta. El permiso lo concede el propietario, solo si Google muestra únicamente `drive.file` en el proyecto nuevo y privado. Si pide acceso a todas las hojas o a otra cosa, se cancela.

## Cerrar

1. Guarda las líneas de resultado de `trialPart1` y `trialPart2`. Si alguna no es PASS, ejecuta `trialStatus`, guarda también su línea y no repitas nada.
2. En Apps Script, vuelve a poner `TRIAL_OPEN = false` y guarda.
3. Retira el permiso de este proyecto en `myaccount.google.com/connections` y cierra la sesión de Google en el navegador usado.
4. Conserva el proyecto y la hoja hasta que Codex confirme el resultado; después, el propietario puede borrarlos.
5. En el repositorio, un commit elimina `ops/cloud/trial/`, sea cual sea el resultado y siempre antes de sacar el PR de borrador.
