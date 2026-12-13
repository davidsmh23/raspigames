# RaspiGames

Cliente de streaming de juegos de la suite Raspi (RaspiMusic, RaspiMovie…). **Motor de Moonlight** (protocolo
GameStream: funciona con servidores **Sunshine** y **Wolf**) con la interfaz «Escena» de la suite y una biblioteca que
ordena los juegos en **colecciones por consola**.

> Derivado de [Moonlight Android](https://github.com/moonlight-stream/moonlight-android) · GPLv3 · ver [NOTICE.md](NOTICE.md).
> Repositorio **privado**; la APK es de uso propio. Si se comparte con otras personas, hay que publicar el código.

## Qué hace

- **Equipos por IP**: se añaden escribiendo la IP (o el nombre); puede haber **varios a la vez**. Estado en línea/apagado,
  emparejamiento con PIN, **Wake-on-LAN** y cerrar el juego en marcha.
- **Biblioteca unida**: los juegos de todos los equipos en un solo sitio (un juego que está en dos equipos sale una vez).
- **Colecciones**
  - **Automáticas por consola**, deducidas del título: el catálogo de Wolf ya añade la consola (`Zelda · Switch`,
    `Sonic · Mega Drive`…); sin marca → «PC»; Minecraft y apps del escritorio se reconocen por palabras clave.
  - **Propias**: crear, renombrar, borrar y elegir juegos. **Favoritos**, «Seguir jugando» y ocultar juegos.
  - **Correcciones manuales** de consola que la sincronización nunca pisa.
- **Streaming**: el de Moonlight sin tocar (HEVC/H.264/AV1, HDR, mandos, teclado/ratón, PiP…). Sus ajustes siguen en
  Ajustes → «Ajustes de streaming»; la interfaz clásica de Moonlight queda accesible como salida de emergencia.

## Cómo está hecha

```
app/src/main/java/com/limelight/…                 Moonlight (sin tocar, salvo build/manifest)
app/src/main/java/es/davidsmh/raspigames/
  RaspiActivity.java   WebView (https://appassets.androidplatform.net), bordes del sistema, puente JS «RaspiNative»
  Hosts.java           envoltorio de ComputerManagerService: equipos, emparejar, apps, lanzar, cerrar, Wake-on-LAN
  Covers.java          carátulas de los juegos para el WebView (/__cover/<uuid>/<appId>), con caché
  Updater.java         actualización desde davidsmh.es (como la app de davidsmh.es)   AppLogin.java  login de Pocket ID en Chrome
app/src/main/assets/                              interfaz web: index.html + static/{style,escena}.css (base común de la suite),
                                                  games.css, lib.js (biblioteca/colecciones, sin DOM), app.js
tools/test-lib.js      pruebas de la clasificación y las colecciones (Node)
tools/test-flows.sh    pruebas de los flujos de la interfaz en Chromium contra un puente nativo simulado
tools/preview/         servidor + puente simulado para ver la interfaz en un navegador (shot.sh hace capturas)
```

La web habla con la parte nativa por `window.RaspiNative.*` y recibe eventos en `window.RG.ev(tipo, datos)`.
Los cambios sobre Moonlight se limitan a: `app/build.gradle` (applicationId `es.davidsmh.raspigames`, firma, versión),
`AndroidManifest.xml` (lanzador → `RaspiActivity`), recursos propios y `proguard-rules.pro`.

## Compilar y publicar

Se compila **solo en GitHub Actions** (la Pi no tiene SDK de Android).

```
git tag raspigames-v0.1.0 && git push origin raspigames-v0.1.0     # → Release con RaspiGames.apk firmada
```

- `versionName` = el tag sin prefijo; `versionCode` = nº de ejecución del workflow (siempre crece).
- Secretos del repo: `RASPIGAMES_KEYSTORE_B64`, `RASPIGAMES_KEYSTORE_PASSWORD`, `RASPIGAMES_KEY_ALIAS`, `RASPIGAMES_KEY_PASSWORD`.
  La clave vive también en `~/.raspigames-release.jks` (+ `.pass`) en la Pi: **sin ella no se puede actualizar una APK ya instalada. Haz copia.**
- Comprobar la interfaz en local: `tools/test-lib.js`, `tools/test-flows.sh`, `tools/preview/shot.sh '#/home' salida.png`.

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
