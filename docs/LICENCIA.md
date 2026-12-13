# Licencia de RaspiGames y decisión tomada (2026-12-13)

**Decisión:** el repo es **público** y la app es **gratuita y de código abierto (GPLv3)**, sin Pro. Solo se mantienen las propinas voluntarias.
La app enlaza a su código en Ajustes → Acerca de → «Código fuente» y en la hoja de la cuenta. Lo que sigue es el análisis que llevó a esa decisión.

# ¿Puede RaspiGames estar en un repo privado? (2026-12-13)

**Respuesta corta: sí mientras la app no la reciba nadie más; en cuanto la compartas con alguien, no (sin cambiar de arquitectura).**
No es una opinión legal; es lo que dice la GPL y las preguntas frecuentes de la FSF, aplicado a este proyecto.

## Qué dice la GPLv3
- **Uso privado:** la GPL no te obliga a publicar nada. Puedes modificar Moonlight, compilarlo y usarlo sin liberar el código
  ([FAQ de la FSF](https://www.gnu.org/licenses/gpl-faq.html)).
- **Distribuir:** darle una copia (la APK) a **cualquier otra persona**, aunque sea una sola, cuenta como distribución. No hay un
  número mínimo de usuarios. En ese caso hay que ofrecerles el **código fuente completo correspondiente** bajo GPLv3, no solo la APK.
- Eso incluye código **sin modificar**: aunque no tocaras nada de Moonlight, distribuir su binario te obliga a ofrecer su fuente
  (para lo no modificado basta apuntar a la versión exacta del repo público).
- «Solo he puesto la interfaz por encima» no cambia nada: la interfaz web, `RaspiActivity` y el puente nativo van **dentro de la misma
  app** y se enlazan con el código de Moonlight (JNI, servicios, manifiesto). Es un único trabajo derivado, así que **todo** es GPLv3.
  Además sí se ha tocado código y manifiesto de Moonlight (la app arranca con `RaspiActivity`, `Covers`, `Widgets`, el actualizador).
- `moonlight-common-c` (el motor de red/vídeo) también es GPLv3, así que no se puede esquivar usando «solo la librería».

## Qué cuenta como «distribuir» aquí
- Que **tú solo** descargues la APK de `davidsmh.es` en tus móviles: **no es distribuir** (uso propio). Hoy las rutas de descarga son solo para el admin.
- Dársela a un amigo, subirla a Play/GitHub Releases públicas, o abrir la descarga a usuarios: **sí**. Entonces el repo (o un `.zip` del código)
  debe estar accesible para esas personas.
- Un repo **privado** no impide cumplir: basta con dar acceso al código a quienes reciban la app (por ejemplo una descarga del fuente junto a la APK).
  Lo que no vale es repartir la APK y no dar el código a nadie.

## Opciones
1. **Seguir privada y de uso propio** (lo actual). Sin obligaciones. No se comparte la APK. Es lo que dice `NOTICE.md`.
2. **Publicarla en GPLv3** (repo público o fuente descargable junto a la APK) y poder compartirla/venderla. Sigue siendo tuya: el código que tú
   escribes lo puedes licenciar como quieras *además*, pero aquí va unido al de Moonlight, así que sale GPLv3.
3. **Cambiar de arquitectura para poder cerrar tu parte**: hacer tu interfaz como una **app aparte** (sin código de Moonlight) que lanza Moonlight por
   Intent. Dos programas separados que se comunican por mecanismos normales no forman un trabajo combinado y la tuya puede ser privada. Es la opción que
   descartaste por exigir dos apps instaladas.
4. **Reescribir el cliente** desde el protocolo (sin copiar Moonlight): mucho trabajo y riesgo, y `moonlight-common-c` es GPL.

## Sobre mover el trabajo al repo privado `raspi-apps`
No cambia la respuesta: `raspi-apps` también es privado, y el problema no es dónde vive el código sino si repartes la APK. Si solo la usas tú, no hace falta
moverlo. Si algún día la repartes, el código de RaspiGames (con el de Moonlight) tendría que poder recibirlo quien reciba la app. Además, meter el código de
Moonlight dentro de `raspi-apps` mezclaría código GPL con el núcleo de RaspiMusic y RaspiMovie, que hoy no lo es: conviene que sigan en repos separados
(como ahora, que solo comparten CSS y recursos de `core/web`). Por eso **no he migrado nada**.

## ¿APK pública desde mi servidor, sin las funciones Pro y con el código privado? (2026-12-13)
- **Sí se puede repartir.** La GPL obliga a dar el código fuente *de lo que repartes*. Si la APK pública no lleva el código Pro, ese código puede seguir
  privado. El repo puede seguir siendo privado, pero junto a la descarga de la APK hay que ofrecer el `.zip` del código fuente de **esa** APK
  (GPLv3 §6: si se reparte desde un servidor, el fuente se ofrece desde el mismo sitio). Lo de Moonlight sin tocar puede apuntar a su repo público.
- **El Pro no puede ir cerrado dentro de la misma app.** Una APK con Pro que se entregue (a compradores) también lleva derecho al fuente, y el comprador puede compartirlo.
- **Pro que sí puede ser tuyo:** (1) *servicio de tu servidor* (sincronizar colecciones, copia de seguridad, datos en caché, estadísticas): es otro programa
  que se comunica por red, y la app gratuita solo llama a tu API; (2) *candado de licencia* en la app gratuita validado por tu servidor: legal, pero el
  candado es visible y se puede quitar en una copia propia; (3) una *segunda app* sin código de Moonlight.
- Las funciones puramente visuales (paletas, iconos, widgets) van dentro de la app y son GPL: solo se pueden proteger con el candado (2).

## Riesgos con el Pro
Ver `docs/PLAN_PRO.md` §6: Pro dentro de la app es GPLv3 igualmente (cobrar es legal, pero el comprador puede recibir y modificar el código), y Google Play
Billing es una librería propietaria (zona gris con GPLv3; F-Droid ya la rechaza). Marcas: «Moonlight», «Sunshine», «GameStream» no se pueden usar para
sugerir afiliación (ya está en `NOTICE.md`).
