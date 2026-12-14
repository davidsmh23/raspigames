# Publicar RaspiGames en Google Play — qué poner en cada apartado

Paquete: `es.davidsmh.raspigames` · gratis · sin anuncios · sin analítica · **compras en la aplicación: solo propinas** (Google Play Billing) · software libre GPLv3.
Lo ya hecho: AAB de la variante **play** (con propinas y sin actualizador), firmado con la clave de subida del repo y compilado en GitHub Actions: `RaspiGames-play.aab` en cada Release `raspigames-v*` (hoy lo genera otro proceso). Descarga: https://github.com/davidsmh23/raspigames/releases (el AAB **no** va en el repo, solo en la Release).
Páginas públicas: web https://davidsmh.es/raspigames/ · privacidad https://davidsmh.es/raspigames/privacidad/ · términos https://davidsmh.es/raspigames/terminos/ · código https://github.com/davidsmh23/raspigames (GPLv3).
Textos y gráficos de la ficha: `FICHA.md` y `play-store/out/` (también en https://admin.davidsmh.es/tienda-apps/raspigames/).

## 0. Antes de empezar
- El correo `contacto@davidsmh.es` ya existe (lo usan RaspiMusic y RaspiMovie y la propia app en Ajustes → Contacto). No hace falta crear alias nuevo. Si prefieres uno propio: Cloudflare → davidsmh.es → *Email* → *Email Routing* → *Create address* → `raspigames` y cámbialo en la web, la ficha y la app.
- Crea el Grupo de Google `raspigames-testers` (groups.google.com → Crear grupo; «Quién puede unirse»: cualquiera puede solicitar unirse).
- Perfil de pagos / cuenta de comerciante de Google Play (hace falta para cobrar propinas): *Configuración → Perfil de pagos*. Es el mismo que usarías para RaspiMovie.
- Haz el cambio de nginx de `/raspigames/` y publica la web antes de enviar la ficha (Play comprueba que la URL de la política de privacidad responde).

## 1. Ficha de Play Store principal (Crecer → Presencia en la tienda)
- Nombre `RaspiGames` · descripción breve y completa: `FICHA.md` (es-ES predeterminado; añade en-US en *Gestionar traducciones*).
- Icono 512 · gráfico de funciones 1024×500 · **8** capturas de teléfono en el orden 1-8 · vídeo = enlace de YouTube «No listado» (el de `RaspiGames-es.mp4`; en la traducción en-US, el `-en`).
- Categoría: **Aplicación → Entretenimiento** (la misma que Moonlight y Steam Link) · Etiquetas: las de streaming de juegos que ofrezca Play.
- Datos de contacto: correo `contacto@davidsmh.es` · web `https://davidsmh.es/raspigames/`.

## 2. Compras en la aplicación (propinas)
RaspiGames tiene **propinas voluntarias con Google Play Billing** (librería `billing:8.0.0`, solo en la variante play). No desbloquean nada.
1. Sube antes el AAB (paso 4): Play solo deja crear productos en una app que ya tiene una versión con la librería de facturación.
2. *Monetizar con Play → Productos → Productos únicos (In-app products) → Crear producto*. Crea **siete** productos, con **estos ID exactos** (la app los pide por ese nombre; no se pueden cambiar después):

| ID del producto | Nombre sugerido (es / en) | Precio por defecto |
|---|---|---|
| `tip_099` | Propina de 0,99 € / 0.99 tip | 0,99 € |
| `tip_small` | Un café / A coffee | 1,99 € |
| `tip_299` | Propina de 2,99 € / 2.99 tip | 2,99 € |
| `tip_medium` | Un desayuno / A breakfast | 4,99 € |
| `tip_large` | Una comida / A meal | 9,99 € |
| `tip_1999` | Propina de 19,99 € / 19.99 tip | 19,99 € |
| `tip_4999` | Propina de 49,99 € / 49.99 tip | 49,99 € |

3. Descripción de cada uno: «Propina voluntaria para apoyar RaspiGames. No desbloquea nada.» / «Voluntary tip to support RaspiGames. It unlocks nothing.» Estado: **Activo**.
4. Son productos **de un solo uso (consumibles)**: la app los consume tras cobrar para poder dar otra propina. La app lee el precio real de Play (los de la tabla son los orientativos que enseña antes de que respondan).
5. En *Contenido de la aplicación* marca que **contiene compras en la aplicación**. Las pruebas con testers de licencia (*Configuración → Pruebas de licencia*) no cobran.

## 3. Contenido de la app (Política → Contenido de la aplicación)
| Apartado | Qué poner |
|---|---|
| **Política de privacidad** | `https://davidsmh.es/raspigames/privacidad/` |
| **Acceso a la aplicación** | «Toda o parte de la funcionalidad está restringida» → instrucciones de abajo |
| **Anuncios** | No, mi aplicación no contiene anuncios |
| **Clasificación de contenido** | Correo `contacto@davidsmh.es` · categoría «Utilidad / Entretenimiento» (o «Todas las demás»; no es un juego en sí) · Violencia, sexo, lenguaje soez, drogas, juegos de azar: **No** · ¿Los usuarios interactúan o intercambian contenido? **No** · ¿Comparte la ubicación? **No** · ¿Compras de productos digitales? **Sí** (propinas) · ¿Navegador web sin restricciones? **No** · Si el cuestionario pregunta por contenido en línea de terceros: la app solo muestra la biblioteca del propio usuario y fichas de Steam/Wikipedia |
| **Público objetivo** | 18 años o más · no atrae a niños (lo que se juega depende por completo de los juegos del usuario) |
| **Apps de noticias / COVID-19 / gubernamental / financieras / salud** | No a todo |
| **ID de publicidad** | No la usa |
| **Compras en la aplicación** | Sí, propinas (sección 2) |
| **Seguridad de los datos** | Ver abajo |
| **Permisos de servicio en primer plano / fotos y vídeos / ubicación** | No aplica. Permisos de la app: INTERNET, ACCESS_NETWORK_STATE, ACCESS_WIFI_STATE, WAKE_LOCK (mantener la pantalla encendida mientras juegas), VIBRATE (vibración del mando), CHANGE_WIFI_MULTICAST_STATE (descubrir equipos en la red, solo hasta Android 13), CAPTURE_KEYBOARD y los de canales de Android TV heredados de Moonlight (no se usan en el móvil) |
| **Aplicación de TV / wear** | No es una app de TV |

### Seguridad de los datos
- ¿La app recoge o comparte alguno de los tipos de datos necesarios? **No.**
- Por qué: RaspiGames no tiene servidores propios, cuentas, anuncios ni analítica. Tus equipos, favoritos, colecciones y ajustes se guardan en el móvil. El vídeo, el sonido y los mandos van directamente del móvil al PC del usuario (Sunshine/Wolf).
- Lo único que sale del móvil hacia terceros son consultas públicas con **el título de un juego** (no es dato personal ni se vincula con el usuario): a **Steam** (store.steampowered.com) y **Wikipedia** para la descripción, año, géneros y capturas, y —solo si el usuario pone su clave propia— a **SteamGridDB** (steamgriddb.com) para el póster y el logo. **La clave de SteamGridDB se guarda solo en el móvil** y la añade la parte nativa a la consulta. Las compras (propinas) las gestiona Google Play: el desarrollador no recibe datos de pago.
- Si el revisor de Play lo discutiera: lo más cercano sería «Actividad en la aplicación → Otras acciones» (títulos de juegos de la biblioteca enviados a servicios públicos de catálogo), no vinculado al usuario, **no compartido**, finalidad «funcionalidad de la app», opcional. Pero lo correcto es **«No recoge datos»** (los datos del equipo y los juegos nunca llegan al desarrollador).
- Cifrado en tránsito: Sunshine/Wolf cifran el streaming con su propio protocolo; las consultas a Steam/Wikipedia/SteamGridDB son por https. La app permite conectar a un equipo por IP de red local sin https (propio de Sunshine).
- Borrado: no hay datos del usuario en servidores del desarrollador; desinstalar la app borra todo.

### Acceso a la aplicación (instrucciones para el revisor, en inglés)
Marca «Toda o parte de la funcionalidad está restringida» (la app necesita un PC con Sunshine o Wolf del usuario; no hay inicio de sesión):
- Nombre: `No login — needs the user's own Sunshine/Wolf PC`
- Usuario/contraseña: *(vacíos; no hay cuentas)*
- Instrucciones:
```
RaspiGames is a game-streaming client (based on Moonlight): it streams games from the USER'S OWN PC running a Sunshine or Wolf server. There is no sign-in and no developer server, so full streaming needs such a PC on the same network.
What you can test without one:
1. Open the app: the Home tab invites you to add your first computer. (The interface follows your device language: Spanish or English.) Open the tutorial from Settings → "See the tutorial", and browse Settings (top-right gear): Streaming (resolution, fps, bitrate, HDR, controllers), Color de la app (9 colours), Widgets, Apoyar (optional tips via Google Play Billing) and Privacidad.
2. Equipos tab → "Añadir equipo" → type any IP address (e.g. 192.168.1.50): the app tries to reach a Sunshine/Wolf server and shows a clear error when there is none.
The promo video on the store listing (https://davidsmh.es/raspigames/) shows the app with a library from a Sunshine/Wolf host, including the Roulette, game pages, collections, colours and widgets. The streaming itself is Moonlight's unmodified engine.
If you need to test the streaming, contact contacto@davidsmh.es and a temporary Sunshine test host will be set up.
```
> La última frase solo si estás dispuesto a dejar un PC con Sunshine accesible (por VPN/IP) durante la revisión; si no, quítala. El vídeo de la ficha enseña la interfaz; **cuando tengas la APK en un móvil con Sunshine, graba un clip de una partida real y súbelo al vídeo de YouTube**: es lo que mejor demuestra el streaming.

## 4. Prueba cerrada (obligatoria en cuentas personales)
1. *Probar y publicar → Pruebas → Prueba cerrada → Crear canal* (o el canal «Alpha»).
2. *Testers*: **Grupos de Google** → `raspigames-testers@googlegroups.com` (no hace falta lista de correo). Mínimo **12 testers inscritos 14 días seguidos** (si la cuenta de desarrollador es personal; las cuentas de organización no lo necesitan).
3. *Crear versión* → acepta **Firma de aplicaciones de Play** → sube `RaspiGames-play.aab` (de la Release `raspigames-v…` en GitHub: https://github.com/davidsmh23/raspigames/releases).
4. Notas de la versión (es-ES / en-US, máx. 500 caracteres cada una): en `FICHA.md`.
5. *Revisar versión* → *Iniciar lanzamiento*. Enlace para los testers: `https://play.google.com/apps/testing/es.davidsmh.raspigames` (tras unirse al grupo).
6. Pasados 14 días con 12 testers: *Panel → Solicitar acceso a producción*.

## 5. Licencia y código fuente (GPLv3)
RaspiGames es **software libre (GPLv3)**, derivado de Moonlight Android: https://github.com/davidsmh23/raspigames (con `NOTICE.md` y `docs/LICENCIA.md`) y el proyecto original https://github.com/moonlight-stream/moonlight-android. La ficha, la web y la app (Ajustes → Acerca de → «Código fuente») enlazan al repo; la Release de GitHub lleva el AAB/APK de cada versión, así que quien reciba la app puede obtener el código exacto. Al publicar en Play se cumple la GPL ofreciendo ese código en la misma ficha (enlace en la descripción).

## 6. Si Play marca la política «Inyección de la interfaz JavaScript» o de «Propiedad intelectual»
- JavaScript: el WebView solo carga `https://appassets.androidplatform.net` (recursos locales de la app) y el puente `RaspiNative` solo lo ve la propia interfaz. Las consultas a Steam/Wikipedia/SteamGridDB las hace la parte nativa, no el WebView.
- Propiedad intelectual: ver el aviso de arte de terceros en `FICHA.md` (carteles de juegos y logos de consola en las capturas). Si la revisión lo objeta, regenerar las capturas con otra biblioteca de demostración (`tools/preview/demo-library.json`) y quitar los logos de las composiciones.
