# RaspiGames

Cliente de streaming de juegos de la suite Raspi (RaspiMusic, RaspiMovie…). **Motor de Moonlight** (protocolo
GameStream: funciona con servidores **Sunshine** y **Wolf**) con la interfaz «Escena» de la suite y una biblioteca que
ordena los juegos en **colecciones por consola**.

> Derivado de [Moonlight Android](https://github.com/moonlight-stream/moonlight-android) · GPLv3 · ver [NOTICE.md](NOTICE.md).
> Software libre bajo **GPLv3** (derivado de Moonlight): el código es público, la app es gratuita, sin anuncios ni funciones de pago (solo propinas voluntarias). Ver `NOTICE.md` y `docs/LICENCIA.md`.


## Variantes de compilación
Dos «sabores» (`app/build.gradle`, dimensión `store`), mismo `applicationId` (`es.davidsmh.raspigames`):
- **home** → `RaspiGames.apk`: la APK de davidsmh.es, con actualizador propio (login en Chrome, descarga e instala; permiso `REQUEST_INSTALL_PACKAGES`). Sin propinas.
- **play** → `RaspiGames-play.aab`: para Google Play. Sin actualizador ni permiso de instalar paquetes (Play actualiza la app); con propinas por Google Play Billing.
Las dos salen firmadas con la misma clave en cada Release (`raspigames-vX.Y.Z`). Código específico de cada una: `app/src/home` y `app/src/play` (clase `Flavor`).
Local: `./gradlew :app:assembleNonRootHomeRelease` · `./gradlew :app:bundleNonRootPlayRelease`.

## Qué hace

- **Equipos por IP**: se añaden escribiendo la IP (o el nombre); puede haber **varios a la vez**. Estado en línea/apagado,
  emparejamiento con PIN, **Wake-on-LAN** y cerrar el juego en marcha.
- **Inicio «Escena»** (como RaspiMusic/RaspiMovie): **juego del día** a sangre, **barra «en juego»** arriba con continuar y terminar
  (solo iconos; terminar pide pulsar dos veces), «Seguir jugando», «Para esta noche», «Sorpréndeme», joyas por descubrir, «Porque
  jugaste…», recién llegados, géneros, décadas y consolas. Las secciones se sortean por sesión y se rellenan con los datos de cada juego.
- **Colecciones**: **automáticas por consola** (deducidas del título; el catálogo de Wolf ya añade `· Switch`, `· PS2`…; sin marca → «PC»;
  Minecraft y apps por palabras clave) **con el logo oficial de su consola sobre el color de su marca**; **propias** (crear, renombrar, borrar, elegir juegos),
  favoritos, ocultar juegos y corregir la consola a mano (la sincronización nunca lo pisa).
- **Editar datos** (ficha → ⋯): parte de lo que hay y busca otros títulos en Wikipedia (es/en), Steam y SteamGridDB; al elegir uno sus datos quedan
  fijados. Portada y logo a elegir, y nombre, año, géneros y consola a mano; «Restablecer» vuelve a lo automático (`vEdit` en game.js, `searchAll` en meta.js).
- **Ficha de cada juego**: toma los **colores de su portada**, con descripción, año, géneros, desarrollador, valoración y capturas.
  Los datos salen de **Steam** (PC) y **Wikipedia** (consolas) sin claves: solo se envía el título (`meta.js`, con pausas por el límite de peticiones).
- **Streaming**: el motor de Moonlight sin tocar (HEVC/H.264/AV1, HDR, mandos, PiP…). Sus ajustes se editan en **Ajustes → Streaming**
  con la interfaz de la suite (resolución, fps, bitrate, códec, sonido, mando…).
- **Apariencia**: 8 paletas de color (más «Según el juego»: los colores de la carátula del juego en marcha), la **ruleta** de RaspiMovie y 3 **widgets** (Seguir jugando, Juego del día, En juego) como en RaspiMovie/RaspiMusic.
- **Ajustes** como los de las otras apps (botón arriba a la derecha): Streaming, Biblioteca, Apoyar (propinas), Más de RaspiHub, Acerca de
  (actualizaciones, tutorial, privacidad, contacto).

## Cómo está hecha

```
app/src/main/java/com/limelight/…                 Moonlight (sin tocar, salvo build/manifest)
app/src/main/java/es/davidsmh/raspigames/
  RaspiActivity.java   WebView (https://appassets.androidplatform.net), bordes del sistema, puente JS «RaspiNative» (equipos, ajustes de streaming, datos)
  Hosts.java           envoltorio de ComputerManagerService: equipos, emparejar, apps, lanzar, cerrar, Wake-on-LAN
  Covers.java          carátulas de los juegos para el WebView (/__cover/<uuid>/<appId>), con caché
  ImgCache.java        imágenes de Steam/Wikipedia/SteamGridDB guardadas en el móvil (/__img?u=…; tope 300 MB, borra las menos vistas)
  Widgets.java         widgets de la pantalla de inicio (carátulas de la caché de Covers)
  Updater.java         actualización desde davidsmh.es (como la app de davidsmh.es)   AppLogin.java  login de Pocket ID en Chrome
app/src/main/assets/                              interfaz web: index.html + static/{style,escena}.css (base común de la suite),
                                                  games.css, lib.js (biblioteca/colecciones) y meta.js (datos de los juegos): sin DOM, se prueban en Node;
                                                  art.js (logos de consola, static/logos), tint.js (colores de la portada), app.js (núcleo y repintado por diferencias), views.js (Inicio/colecciones),
                                                  game.js (ficha y jugar), settings.js (cuenta, ajustes, paletas, streaming, tutorial), widgets.js (datos y pantalla de widgets)
tools/test-lib.js, test-meta.js   pruebas de la clasificación, las colecciones y los datos de los juegos (Node)
tools/test-flows.sh    pruebas de los flujos de la interfaz en Chromium contra un puente nativo simulado
tools/preview/         servidor + puente simulado para ver la interfaz en un navegador (shot.sh hace capturas)
```

La web habla con la parte nativa por `window.RaspiNative.*` y recibe eventos en `window.RG.ev(tipo, datos)`.
Los cambios sobre Moonlight se limitan a: `app/build.gradle` (applicationId `es.davidsmh.raspigames`, firma, versión),
`AndroidManifest.xml` (lanzador → `RaspiActivity`), recursos propios y `proguard-rules.pro`.

## Compilar y publicar

Se compila **solo en GitHub Actions** (la Pi no tiene SDK de Android).

```
git tag raspigames-vX.Y.Z && git push origin raspigames-vX.Y.Z     # → Release con RaspiGames.apk y RaspiGames.aab firmados
```

- `versionName` = el tag sin prefijo; `versionCode` = nº de ejecución del workflow (siempre crece).
- Secretos del repo: `RASPIGAMES_KEYSTORE_B64`, `RASPIGAMES_KEYSTORE_PASSWORD`, `RASPIGAMES_KEY_ALIAS`, `RASPIGAMES_KEY_PASSWORD`.
  La clave vive también en `~/.raspigames-release.jks` (+ `.pass`) en la Pi: **sin ella no se puede actualizar una APK ya instalada. Haz copia.**
- Comprobar la interfaz en local: `node tools/test-lib.js`, `node tools/test-meta.js`, `tools/test-flows.sh`, `tools/preview/shot.sh '#/home' salida.png`.

## Actualizaciones desde davidsmh.es

Como la app de davidsmh.es: `web-react` sirve `/app/raspigames.json` (versión) y `/app/RaspiGames.apk` **solo al administrador**
(a cualquiera le responde 404). `Updater` comprueba al abrir (en silencio si no hay sesión) y desde Ajustes → «Buscar
actualizaciones»; sin sesión abre el login de Pocket ID en Chrome (`AppLogin`, con PKCE) y sigue sola. Antes de instalar verifica que la
APK esté firmada con la misma clave. El script `~/scripts/raspigames_apk_sync.sh` (cron) deja la última Release en
`react/modelo-moderno/data/apk/raspigames/`. Lo que falta en el servidor y cómo aplicarlo: [docs/SERVIDOR.md](docs/SERVIDOR.md).

## Traer novedades de Moonlight

```
git fetch upstream && git merge upstream/master        # el remoto upstream no admite push (está desactivado a propósito)
```
