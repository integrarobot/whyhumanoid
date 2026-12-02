# Why Humanoid? Daily: envío de cada edición

Why Humanoid? Daily es un correo en inglés que sale los días laborables a las 14:00 (Europe/Madrid) por Resend
Broadcasts. Enviar una edición es una operación de contenido: no hay despliegue del Worker, ni D1, ni PR, ni cambio en
Git por edición. Este documento describe el emisor y su procedimiento (Javier, 02/12/2026).

- Contrato de la edición: `tools/daily-edition-model.mjs` (puro, sin E/S).
- Plantilla del correo: `tools/daily-edition-render.mjs`.
- CLI: `tools/daily-send.mjs` (`validate`, `preview`, `draft`, `schedule`, `status`).
- Pruebas: `node --no-warnings --test tools/test-daily-send.mjs` (en CI; Resend falso en memoria, sin red).

Es independiente del registro con doble confirmación (PR aparte, con sus tablas D1): el emisor no lee D1, no tiene
migraciones, no toca el Worker y no depende de esa rama. El registro es el único que escribe contactos; este emisor
nunca llama a ningún endpoint de contactos (`POST /contacts` es un upsert), nunca lee, escribe ni imprime direcciones de
suscriptores y nunca envía a un destinatario real en las pruebas.

Fuera de alcance: publicar ediciones en la web, el Worker, D1, el registro, la tarea programada y el latido de
comprobación (los crea Codex después) y el envío de la primera edición real.

## Reparto

1. **Codex** reúne la información privada (fuera del repositorio; nunca entra en Git) y entrega cada día una «ready
   edition» JSON revisada.
2. **El CLI** la valida, la renderiza, congela los bytes exactos en el directorio privado `WH_DAILY_DIR`, crea el
   borrador del broadcast y lo programa para las 14:00 de ese día.
3. **Codex** envuelve los comandos (clave desde el Llavero al entorno del proceso hijo) y comprueba `status`.

**No sale ninguna edición real** hasta que exista una edición revisada de verdad y una orden explícita en vivo (Javier o
Codex) para ese primer envío. Ni las pruebas ni este PR envían nada.

## La edición («ready edition»), versión 1

Un objeto JSON estricto: ningún campo desconocido, todos obligatorios.

```json
{
  "format": "wh-daily-edition",
  "version": 1,
  "edition_id": "wh-daily-2026-12-03",
  "date": "2026-12-03",
  "subject": "Short English subject line",
  "preheader": "One line shown after the subject in the inbox.",
  "review": { "status": "reviewed", "reviewer": "Codex", "reviewed_at": "2026-12-03T09:40:00Z" },
  "lead": { "id": "lead-slug", "title": "Lead title", "summary": "One paragraph from the sources.", "sources": ["https://source.example-publisher.org/article"] },
  "stories": [
    { "id": "story-slug", "topic": "funding", "title": "Story title", "summary": "One paragraph from the sources.", "sources": ["https://source.example-publisher.org/other"] }
  ]
}
```

(Ejemplo ilustrativo de la forma, con fuentes inventadas: no es una edición y nunca se envía.)

Reglas (todas a la vez: el validador devuelve todos los problemas, cada uno con su ubicación, y no se escribe nada si
hay alguno):

- `date` es YYYY-MM-DD de Europe/Madrid, un día laborable, y `edition_id` es exactamente `wh-daily-<date>`.
- `review.status` debe ser `reviewed`, con `reviewer` y `reviewed_at` (instante ISO con zona), del día de la edición o
  del anterior y nunca en el futuro. Una edición sin revisar se rechaza.
- Una noticia principal (`lead`) y al menos una noticia en un tema (hasta 24). El `lead` aparece una sola vez: ningún
  `id` ni título se repite entre el lead y las noticias.
- Seis temas fijos, en este orden; solo se muestran los que tienen noticias:
  `research` (Research & Models), `industry` (Industry & Products), `funding` (Funding & Deals), `deployments`
  (Deployments & Operations), `hardware` (Hardware & Infrastructure) y `safety` (Safety & Standards). Los cinco
  primeros son las secciones de la maqueta revisada de `/news/` (`tools/daily-preview-view.mjs`); el sexto es Safety &
  Standards porque la maqueta excluye a propósito una sección de Policy.
- Cada noticia: `id` en minúsculas con guiones, `title` (160 caracteres como máximo), `summary` (un párrafo, 1.200; el
  del lead, 2.000) y de una a cuatro `sources`. Los hechos salen solo de las fuentes.
- Fuentes: https, host público con dominio (ni IP, ni puerto, ni `localhost`, ni documentos de Google o Drive), sin
  credenciales, sin comillas ni espacios, sin repetir.
- En todo el contenido, claves incluidas, se rechazan `{{` y `}}`, para que una noticia no pueda inyectar variables del
  proveedor. En los textos se rechazan además marcado HTML, entidades, sintaxis de enlaces o imágenes Markdown,
  direcciones web o de correo, saltos de línea, espacios repetidos y caracteres de control, de ancho cero o
  bidireccionales.
- Se rechazan la maqueta ilustrativa (`editorial/daily-preview.json`, por ruta y por forma), todo objeto con un campo
  `sample`, un asunto que suene a piloto o muestra, y una edición cuyas fuentes sean en su mayoría las de la maqueta.
- `validate` y `preview` aceptan una edición de hoy o futura (se puede preparar la víspera); `draft` y `schedule` solo
  la de hoy. Una edición pasada nunca sale.

## La plantilla

- HTML apto para correo: solo tablas y estilos en línea, sin `<style>`, scripts, clases ni SVG. El icono es el PNG
  `https://whyhumanoid.com/assets/whyhumanoid-icon-256.png`. Versión de texto plano con las URL de las fuentes.
- Todo se escapa. Sin enlace «View this edition online»: las ediciones no se publican en la web.
- El único marcador del proveedor, exactamente `{{{RESEND_UNSUBSCRIBE_URL}}}`, lo escribe el pie de la plantilla, una
  vez en el HTML y una vez en el texto; el renderizador comprueba que no aparece nada parecido por encima del pie.
- Determinista: la misma edición da los mismos bytes. El resumen de contenido (`digest`) es el SHA-256 del JSON
  canónico de la edición (claves ordenadas), el HTML y el texto, cada uno precedido de su longitud.
- Nombre propio y determinista del broadcast: `wh-daily-<date>-<12 primeros caracteres del digest>`.

## Configuración (solo por entorno)

| Variable | Uso |
|---|---|
| `NEWSLETTER_RESEND_API_KEY` | Clave dedicada del boletín. Solo por entorno: nunca como argumento, nunca en un registro, nunca escrita en disco. Se redacta en cualquier salida. Obligatoria en `draft`, `schedule` y `status` (no en los ensayos `--dry-run`). |
| `NEWSLETTER_SEGMENT_ID` | Segmento de Resend. |
| `NEWSLETTER_TOPIC_ID` | Tema de Resend. **Obligatorio**: sin él no se envía nada; nunca se amplía la audiencia a todo el segmento. |
| `NEWSLETTER_FROM` | Remitente, `Name <address>` o una dirección. |
| `NEWSLETTER_API_HOST` | Opcional, por defecto `api.resend.com`. Solo https y solo un nombre de host (sin ruta, puerto, credenciales ni IP). |
| `WH_DAILY_DIR` | Directorio privado de ediciones, ruta absoluta. Se rechaza dentro del repositorio o de cualquier árbol de Git, si es de otro usuario o si otros pueden leerlo o escribirlo. |

Segmento, tema, remitente y host nunca salen del contenido de la edición. El CLI rechaza cualquier opción tipo
`--api-key`, `--topic`, `--segment`, `--from` o `--host`.

## Directorio privado

```
$WH_DAILY_DIR/                 0700
  2026-12-03/                  0700, un directorio por fecha
    edition.json               0600, JSON canónico congelado
    email.html                 0600
    email.txt                  0600
    manifest.json              0600, digest, nombre del broadcast, asunto y SHA-256 de cada archivo
    ledger.json                0600, estado e historial de llamadas
    .lock                      0600, solo mientras corre un comando
    superseded-<digest12>/     copia sustituida con preview --replace (antes de cualquier llamada)
```

Escrituras atómicas (temporal, `fsync` y `rename`), un bloqueo por fecha (`.lock` exclusivo; uno huérfano de un proceso
que ya no existe en la misma máquina se retira solo) y permisos 0600 y 0700 fijados de forma explícita. El directorio
nunca va a Git ni a una copia compartida.

Los pasos posteriores usan exactamente los bytes congelados. Antes de cada paso se comprueban el SHA-256 de cada
archivo, la forma canónica del JSON, que el renderizador vuelve a dar el mismo HTML y texto, y el digest del
manifiesto. Si algo cambió, el comando se detiene (código 3) sin llamar al proveedor. Una edición distinta para un día
ya congelado se rechaza; `preview --replace` la sustituye solo si nunca se ha hecho una llamada al proveedor para ese
día.

## Comandos

```sh
node tools/daily-send.mjs validate <edition.json>            # sin red y sin escribir nada
node tools/daily-send.mjs preview  <edition.json> [--replace] # sin red; congela en WH_DAILY_DIR/<date>/
node tools/daily-send.mjs draft    [<edition.json>] [--dry-run] [--confirm-no-broadcast]
node tools/daily-send.mjs schedule [--dry-run]
node tools/daily-send.mjs status   [--date YYYY-MM-DD]
```

Cada comando escribe un único objeto JSON en la salida estándar (y un resumen en la de errores si falla). Códigos de
salida: 0 hecho, 1 rechazado (validación, configuración, hora o rechazo definitivo del proveedor), 2 uso incorrecto,
3 necesita una persona (resultado desconocido, duplicado, copia congelada alterada o estado del proveedor que no
coincide con el libro).

- `draft` congela la edición si se le pasa el archivo (o usa la de hoy ya congelada) y crea el borrador:
  `POST /broadcasts` con `{segment_id, topic_id, from, subject, html, text, name}`. Guarda el id devuelto.
- `schedule` programa ese id guardado y ningún otro: primero lo lee (`GET /broadcasts/{id}`) y exige que sea un
  borrador con el segmento y el tema configurados (y el nombre propio, si la API lo devuelve); después
  `POST /broadcasts/{id}/send` con `{scheduled_at}`, el instante absoluto ISO de las 14:00 de hoy en Europe/Madrid.
- `--dry-run` imprime las peticiones exactas (método, URL, cabeceras con la clave redactada y cuerpo completo) sin
  ninguna llamada de red y sin escribir nada. No necesita la clave.
- `status` lee el libro y, si hay id, `GET /broadcasts/{id}`. Distingue `not_frozen`, `not_created`, `draft`,
  `scheduled`, `sending` y `sent`, y siempre informa `delivery: "not established"`: «sent» no es entrega, y esta
  herramienta no lee la entrega por destinatario. No escribe en el libro.

### Hora de envío

14:00 Europe/Madrid del día de la edición, calculada con `Intl` (nunca con un desfase fijo): 13:00 UTC en invierno (CET)
y 12:00 UTC en verano (CEST). Las pruebas cubren los últimos domingos de marzo y octubre de 2026 y 2027, los días
laborables de alrededor y los fines de semana del cambio. Se rechazan fines de semana, fechas inválidas, ediciones que
no son de hoy y cualquier `draft` o `schedule` a menos de 10 minutos de las 14:00 (`SCHEDULE_LEAD_MINUTES`), o
después.

## Libro de estado (`ledger.json`)

Un libro por fecha y digest. La intención se escribe **antes** de cada llamada al proveedor (también de las lecturas
de conciliación y de comprobación previa), y el resultado después. Los mensajes de error del proveedor se guardan
recortados, con la clave redactada y sin direcciones.

| Estado | Significado | Siguiente paso |
|---|---|---|
| `frozen` | Congelada, sin llamadas. | `draft`. |
| `draft_intent` | Intención escrita; el proceso terminó antes de conocer la respuesta. | `draft` concilia. |
| `draft_unknown` | Tiempo agotado, error de red, 5xx, 408, 409 o respuesta sin id. | `draft` concilia. |
| `draft_rejected` | Rechazo definitivo (4xx); no se creó nada. | Corrige la causa y repite `draft`. |
| `draft_created` | Borrador creado; id guardado. | `schedule`. |
| `schedule_intent` / `schedule_unknown` | Programación con resultado desconocido. | `schedule` relee el broadcast. |
| `schedule_rejected` | Rechazo definitivo; sigue siendo borrador. | Corrige y repite `schedule`. |
| `scheduled` | Programado para las 14:00. | `status`. |
| `blocked` | Duplicado o broadcast que no coincide con la configuración. | Lo resuelve una persona. |

Conciliación de un borrador dudoso: `draft` lista los broadcasts (`GET /broadcasts?limit=100`, con `after` si hay más
páginas) y busca el nombre propio, que ya incluye fecha y digest. Si los elementos de la lista no traen el nombre, lee
cada uno (hasta 25). Con una coincidencia, la lee, comprueba segmento y tema y la adopta sin crear nada. Con dos o más,
el día queda `blocked`. Sin ninguna, o si la lista falla, se detiene con código 3 y **no crea un segundo broadcast**.
Solo una persona, tras comprobar en el panel de Resend que no existe, puede repetir la creación con
`draft --confirm-no-broadcast`. Codex nunca pasa esa opción de forma automática.

Programación dudosa: `schedule` relee el id guardado. Si ya está programado para el mismo instante, lo registra; si
sigue siendo borrador y aún no es tarde, repite el envío sobre ese mismo id; en cualquier otro caso, se detiene.

## Envoltorio de Codex (Llavero al entorno del proceso hijo)

La clave pasa del Llavero al entorno de un único proceso hijo, por asignación delante del comando (no por argumento,
que se vería en la lista de procesos), sin `export` y sin escribirla en ningún archivo:

```sh
NEWSLETTER_RESEND_API_KEY="$(security find-generic-password -s '<elemento del Llavero>' -w)" \
NEWSLETTER_SEGMENT_ID='<segmento>' NEWSLETTER_TOPIC_ID='<tema>' NEWSLETTER_FROM='<Name <address>>' \
WH_DAILY_DIR="$HOME/<directorio privado fuera de Git>" \
node tools/daily-send.mjs draft "<ruta de la edición revisada>"
```

Secuencia diaria: `validate` y `preview` (revisión visual de `email.html` y `email.txt`), `draft --dry-run`, `draft`,
`schedule --dry-run`, `schedule` y `status`. Un código 3 se escala a una persona; no se reintenta en bucle. Los
identificadores reales del segmento, del tema y del elemento del Llavero no se escriben en Git.

## Qué está verificado y qué falta

Verificado sin red (pruebas, Resend falso en memoria): validación y sus rechazos, plantilla, marcador solo en el pie,
escapado, determinismo, horas de invierno y verano y semanas del cambio, congelación y detección de bytes alterados,
intención antes de cada llamada, conciliación sin segundo `POST`, parada ante duplicado o resultado desconocido,
programación sobre el id guardado, privacidad de la clave, permisos 0600 y 0700, rechazo del directorio dentro del
repositorio, ensayos sin red y ausencia de llamadas a contactos.

Verificado por Codex en la documentación oficial de Resend (02/12/2026): la creación acepta `segment_id` y un
`topic_id` opcional (aquí siempre presente), `html`, `text` y el marcador `{{{RESEND_UNSUBSCRIBE_URL}}}`; primero
borrador y después `POST /broadcasts/{id}/send` con `scheduled_at` absoluto; los borradores reales devuelven
`topic_id` y `segment_id`.

Pendiente de verificación en vivo (Codex), antes del primer envío real:

- **Contrato de la lista** usada en la conciliación: `GET /broadcasts` con `limit` y `after`, la forma `{data,
  has_more}` y si cada elemento trae `name`. El código tolera la ausencia de `name`, pero la paginación y los campos
  necesitan comprobación.
- Campos y valores de `GET /broadcasts/{id}`: `name`, `segment_id` (o el antiguo `audience_id`), `topic_id`, `status`
  (`draft`, `scheduled`, `queued` o `sending`, `sent`), `scheduled_at` (formato devuelto) y `sent_at`.
- La respuesta de la creación (`{id}`) y del envío programado, y los códigos de error reales (4xx, 409, 429).
- Que `scheduled_at` con milisegundos (`2026-12-03T13:00:00.000Z`) se acepta tal cual.
- Una prueba en vivo solo con un borrador (sin programar) o con un segmento interno de prueba, nunca con suscriptores.

## Nunca

- Crear, importar ni actualizar contactos, ni llamar a ningún endpoint de contactos.
- Escribir o imprimir direcciones de suscriptores, ni la clave.
- Enviar a un destinatario real en las pruebas.
- Hacer una compra, añadir un proveedor o añadir un cron (la tarea programada es de Codex, aparte).
- Poner en Git la información privada, las ediciones congeladas, el libro, identificadores reales del segmento o del
  tema, ni el elemento del Llavero.
