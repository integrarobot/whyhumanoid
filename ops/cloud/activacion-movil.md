# Autorización de Javier desde el móvil

No hagas nada de esto hasta que Codex haya revisado el PR y esté fusionado. Cada parte se autoriza por separado. Nunca pegues una clave en un chat: van solo en las pantallas de GitHub o Cloudflare.

## Antes: una decisión

GitHub no dejará que apruebes una publicación que haya lanzado tu misma cuenta, y Claude actúa en GitHub como `integrarobot`, que es la tuya. Hace falta **una segunda cuenta de GitHub, de alguien de confianza, con permiso de escritura**, que pulse el botón de lanzar. Tú solo apruebas.

Si solo tienes tu cuenta, no lances nada y **no desmarques ninguna protección** para salir del paso. Puedes dejar hechos los pasos 1 a 6 de la parte A y todo seguirá en simulación.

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

Está cerrado y necesita tu aprobación expresa. Necesitas un navegador de escritorio, aunque no tu Mac, y conceder un único permiso de Google a un proyecto nuevo y privado, que alcanza los archivos que cree esa aplicación o que tú le autorices. Los pasos, lo que se comprueba y el texto de aprobación están en [`ensayo-escritor.md`](ensayo-escritor.md).

## Parte C. Publicar de verdad

Todavía no se puede y no hay nada que pulsar. Faltan las pruebas de la tabla «Blocked until proved» de `README.md`, otro PR revisado y tu autorización expresa. Entonces recibirás los pasos exactos.

## Para detenerlo todo

Borrar `APPROVED_WORKER_SHA` **no basta**: solo frena las ejecuciones que aún no han pasado ese control. Haz esto, en orden:

1. Abre **Actions**, entra en cada ejecución de **Worker release** que no haya terminado y pulsa **Cancel workflow**. Si te pide aprobar algo, pulsa **Reject**.
2. Borra `APPROVED_WORKER_SHA` de los dos entornos, para que no empiece otra.
3. Solo cuando exista la publicación real: anula también sus claves en Cloudflare. Es lo único que impide escribir a una ejecución que ya las tiene.

Cancelar no deshace lo que ya se haya hecho. Si la ejecución llegó a «Release», avisa a Codex para que compruebe qué versión está activa antes de lanzar otra.
