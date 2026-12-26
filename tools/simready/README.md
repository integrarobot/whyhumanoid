# Planner · cargas de ejemplo

Prototipo de Codex (26/12/2026) integrado en el visor de la simulación conceptual (#1138) sobre 7282182be5fb0225a376503893ce02f501bdfbc4. Solo en los ejemplos sintéticos: nunca en la escena congelada de un informe. Los originales USD (unos 90 MB) no están en el repositorio: `USD.sha256` y los listados `*.json` permiten volver a descargarlos y comprobarlos.

Desde Planner, abre el diagnóstico de un caso de prueba entregado y el enlace al ejemplo. Selecciona español y Contenedor en transporte móvil, o Caja en estación fija. Al cambiar de ejemplo, el visor vuelve al idioma de la ruta. Puedes volver a elegir español. Prueba Acercar, reproducir, pausar y reiniciar. Ajusta las tres dimensiones exteriores en mm. Se trata de una escala visual local que puede deformar los detalles. Los valores incompletos recuperan el tamaño original. El bloque inicial se mantiene si falla la descarga. El modo de ejemplo no guarda medidas en el expediente ni modifica informes congelados.

## Procedencia y derechos

NVIDIA SimReady Assets, revisión c87614185fef57102b9c9dc1d44b5fa7a2a5d844. Cada paquete incluye .metadata/LICENSE.txt y metadatos CC-BY-4.0. Licencia [Creative Commons Atribución 4.0](https://creativecommons.org/licenses/by/4.0/). Permite adaptación y uso comercial con atribución, enlace de licencia e indicación de cambios. Mantener estos créditos al redistribuir, sin sugerir aval ni añadir restricciones a los modelos. El texto de licencia común acompaña a los GLB.

| Fuente NVIDIA | Paquete completo | Ancho × fondo × alto mm aprox. | GLB bytes |
|---|---:|---|---:|
| [box_cube_a06](https://huggingface.co/datasets/nvidia/simready-assets/tree/c87614185fef57102b9c9dc1d44b5fa7a2a5d844/box_cube_a06) | 15 439 067 B | 413 × 414 × 418 | 134 836 |
| [storage_crate_plasticBlack_a01](https://huggingface.co/datasets/nvidia/simready-assets/tree/c87614185fef57102b9c9dc1d44b5fa7a2a5d844/storage_crate_plasticBlack_a01) | 74 923 936 B | 402 × 601 × 227 | 724 152 |

Adaptaciones para el navegador por Why Humanoid? en este prototipo. Mallas trianguladas, centradas en metros con eje Y vertical, vértices indexados y normales cuantizadas. Materiales simplificados sin texturas. Cada GLB se solicita localmente al seleccionar la carga. Sin descarga del USD durante la visita.

## Reproducción

Con Node 24, dependencias de server instaladas, Playwright 1.62.1 en tools y Chromium local, desde la raíz:

```sh
node --no-warnings --test tools/test-task-replay.mjs
(cd server && node --no-warnings --test test/planner-task-replay.test.js)
WH_CHROMIUM=/usr/bin/chromium node --no-warnings tools/verify-task-replay.mjs --shots /tmp/capturas
```

Regeneración opcional con Python 3.12 y curl. Requiere acceso a Hugging Face para 82 archivos de dos carpetas completas. Ejecutar sin optimización Python para conservar las aserciones.

```sh
set -e
repo=$PWD
cd "$(mktemp -d)"
python3 -m venv venv
venv/bin/pip install usd-core==26.11 numpy==2.5.5
venv/bin/python "$repo/tools/simready/fetch.py"
venv/bin/python "$repo/tools/simready/convert.py"
npm install --no-save gltf-validator@2.0.0-dev.3.10
NODE_PATH="$PWD/node_modules" node "$repo/tools/simready/validate.cjs"
git -C "$repo" diff --exit-code -- simulators/assets/task-replay/cargo tools/simready/audit.json
```

USD.sha256 cubre todos los originales. audit.json contiene las rutas raíz relativas a originals/, los hashes, las dependencias resueltas y los atributos USD de masa, aproximación de colisión y materiales. Para Isaac o Blender conservar la jerarquía completa y abrir el USD raíz indicado. Para CAD sirve de referencia geométrica. Hace falta verificar qué atributos admite cada importador.

El GLB solo representa la geometría. La animación no comprueba contacto, agarre, capacidad, ciclo, seguridad ni colisiones de la carga. No se ha ejecutado Isaac ni medido rendimiento. Antes de diseñar la herramienta, medir el bulto cargado, su masa y centro de gravedad y comprobar deformación y holguras. Después ensayar agarre, retención y descarga con la pieza real en una celda protegida bajo supervisión técnica.
