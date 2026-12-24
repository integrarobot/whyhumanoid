# Autorización de Javier desde el móvil

No hagas nada de esto hasta que Codex haya revisado el PR y esté fusionado. Cada parte se autoriza por separado. Nunca pegues una clave en un chat: van solo en las pantallas de GitHub o Cloudflare.

## Antes: una decisión

GitHub no dejará que apruebes una publicación que haya lanzado tu misma cuenta, y Claude actúa en GitHub como `integrarobot`, que es la tuya. Hace falta **una segunda cuenta de GitHub, de alguien de confianza, con permiso de escritura**, que pulse el botón de lanzar. Tú solo apruebas. Sin esa cuenta, la parte A se queda en los pasos 1 a 6.

## Parte A. Ensayo del Worker, sin claves y sin publicar

En el navegador del móvil, con «Sitio de escritorio» activado:

1. Abre `github.com/integrarobot/whyhumanoid/settings/environments` y pulsa **New environment**. Nombre: `worker-test`.
2. Marca **Required reviewers**, añade `integrarobot` y marca **Prevent self-review**.
3. Desmarca **Allow administrators to bypass configured protection rules**.
4. En **Deployment branches and tags**, elige **Selected branches and tags** y añade solo `main`.
5. En **Environment variables**, crea `APPROVED_WORKER_SHA` con el código de 40 caracteres que te dé Codex tras su revisión.
6. Repite los pasos 1 a 5 con el nombre `worker-production`.
7. La segunda cuenta abre **Actions → Worker release (rehearsal while closed) → Run workflow**, deja `main`, pega el mismo código y lanza.
8. Te llegará un aviso de GitHub. Comprueba que el código coincide y aprueba `worker-test`. Cuando termine en verde, aprueba `worker-production`.

Resultado esperado: dos líneas `DRY_ONLY` y «No release: nothing was uploaded or activated». Si `main` ha cambiado entretanto, se detiene y hay que empezar con un código nuevo.

## Parte B. Ensayo del escritor, con una hoja vacía

El editor de Apps Script puede no funcionar bien en el móvil. Sirve el navegador de cualquier ordenador; no hace falta tu Mac.

1. Crea una hoja de Google nueva, vacía y sin compartir. Nombre: `WH-SYNTHETIC-ONLY`. Deja una sola pestaña y llámala `Synthetic`. No copies el libro maestro.
2. En **Extensiones → Apps Script**, pega `writer.js` y `manual.gs` en dos archivos y sustituye el manifiesto por `appsscript.json` (se ve al activarlo en **Configuración del proyecto**).
3. Ejecuta `setUpFixture`. Google pedirá permiso para ver tu correo y para hojas de cálculo. Ese permiso alcanza a todas tus hojas, aunque el código solo usa esta. Si no te convence, para aquí.
4. Ejecuta `manualCopy` dos veces. La primera debe decir `verified` y la segunda, `already verified`.
5. Al terminar, retira el permiso en `myaccount.google.com/connections`.

No crees activadores. Si aparece cualquier error, no lo repitas: envía a Codex solo el mensaje.

## Parte C. Publicar de verdad

Todavía no se puede y no hay nada que pulsar. Necesita otro PR revisado, los datos pendientes de `README.md` y tu autorización expresa. Entonces recibirás los pasos exactos para crear las claves de Cloudflare.

## Para detenerlo todo

En **Settings → Environments**, borra la variable `APPROVED_WORKER_SHA` de los dos entornos. Desde ese momento no pasa ninguna publicación.
