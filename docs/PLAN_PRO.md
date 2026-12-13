# RaspiGames Pro · plan (borrador, 2026-12-13)

Mismo esquema que RaspiMovie y RaspiMusic (`apps/raspimovie/PRO-CONTRATO.md`): **un solo pago único**, producto de Google Play `pro`,
dos variantes de la app y la puerta comprobada en la web (`isPro()`) y, donde cuesta recursos, también en nativo.
**Nada de esto está hecho**: es el plan para aprobar. Antes de implementarlo hay que resolver el punto 6 (licencia).

## 1. Qué es gratis y qué es Pro
Regla de la casa: lo que hace falta para jugar es gratis; Pro es lo que adorna o ahorra tiempo.

| Gratis | Pro (3,99 €, pago único) |
|---|---|
| Streaming completo (todos los ajustes), varios equipos por IP, emparejar, despertar | **Colores de la app**: las 7 paletas extra y «Según el juego» (gratis: Eléctrico) |
| Biblioteca, colecciones por consola y las propias, favoritos, buscar | **Iconos alternativos** del lanzador (5 mandos) |
| Ficha con datos, capturas y colores de la carátula | **Widgets** (Seguir jugando, Juego del día, En juego) |
| Ruleta básica (Todo/PC/Consolas, sin jugar, favoritos) | **Ruleta avanzada**: género, década, nota mínima, no repetir + historial de lo que ha salido |
| Barra «en juego», tutorial, tips, actualizaciones | **Tu año jugando**: horas, consolas y géneros del mes/año como historia |
| | **Ajustes de streaming por juego** (resolución/bitrate/HDR propios de cada juego) |
| | **Colecciones inteligentes** (reglas: género + década + consola + «sin jugar») |
| | Insignia PRO junto a la foto de perfil |

Decisión pendiente tuya: si los widgets deben ser gratis (en RaspiMovie son Pro). Propongo Pro por coherencia.

## 2. Variantes
- **`home`** (la APK de davidsmh.es): todo desbloqueado siempre, `Flavor.isPro(ctx)` = true y se ve como Pro comprado.
- **`play`** (solo si algún día se publica en Play): `Flavor.isPro(ctx)` lee la compra (prefs `pro`).
Ahora mismo `app/build.gradle` solo tiene la dimensión `root` (`nonRoot`/`root`, heredada de Moonlight). Se añade una dimensión `store` con
`home` y `play`; el CI sigue construyendo `nonRootHomeRelease` para davidsmh.es.

## 3. Nativo (Java) — clases nuevas, ganchos de pocas líneas
- `Flavor.java` (uno por variante en `src/home` y `src/play`): `isPro(Context)`.
- `ProStore.java` (solo `play`): Google Play Billing (`com.android.billingclient:billing`), consulta y compra de `pro`, `restorePurchases`, guarda en prefs.
- Puente `RaspiNative`: `storeState()` devuelve `{"pro":bool,…}` (ya existen `buy` y `canTip` para las propinas), `buy("pro")`, `restorePurchases()`.
- `AppIcon.java`: alias de actividad para los 5 iconos (`appIcon()`, `setAppIcon(key)`), solo si `isPro`.
- Widgets: sin Pro muestran una versión bloqueada; tocarla abre la app con `EXTRA_PRO`.

## 4. Web — qué cambia en `static/`
- `isPro()` (lee `NATIVE.storeState().pro`; sin nativo, falso), `proSheet(texto)` (la hoja de «esto es parte de RaspiGames Pro», con «Desbloquear» y «Restaurar compra») y la insignia.
- `settings.js`: las paletas Pro salen con candado; elegirlas sin Pro abre `proSheet`. `accentKey()` devuelve `electrico` si no hay Pro.
- `views.js` (ruleta): filtros avanzados y historial detrás de `isPro()`.
- `widgets.js`: la pantalla de widgets y `widgetsPush` solo con Pro.
- Nuevas: «Tu año jugando» (registro local de sesiones: se anota en `startGame` y al terminar), ajustes por juego (en la ficha → «Ajustes de este juego»), colecciones inteligentes.

## 5. Orden de trabajo
1. `Flavor` + dimensión `store` + CI (sin cambios visibles). 2. `isPro()`/`proSheet`/insignia y puertas en paletas, ruleta y widgets.
3. Iconos (elegir uno de los 5 como «por defecto» y los demás como Pro). 4. «Tu año jugando». 5. Ajustes por juego. 6. Colecciones inteligentes.
7. `ProStore` y Play (solo si se publica). Cada paso es una versión pequeña y probada con `tools/test-flows.sh`.

## 6. Bloqueante: la licencia (GPLv3)
**Actualización 2026-12-13:** repartir la APK pública desde `davidsmh.es` sin código Pro y con el repo privado es posible si se ofrece el `.zip` del fuente de esa
APK junto a la descarga (ver `docs/LICENCIA.md`). Un Pro «cerrado» solo cabe como **servicio del servidor** (sincronizar, copia de seguridad, datos en caché,
estadísticas) o como **candado de licencia** validado por el servidor (visible y quitable en una copia propia). Con eso, la variante `play` y Google Play Billing dejan de hacer falta.

Texto original:
RaspiGames es un trabajo derivado de Moonlight (GPLv3) y el código de Pro iría dentro del mismo programa, así que **también sería GPLv3**:
- Quien reciba la app tiene derecho al código fuente **completo**, Pro incluido, y puede quitar la comprobación de Pro. Cobrar es legal;
  impedir que alguien la quite, no. Eso funciona si lo que vendes es comodidad y apoyo, no un candado.
- Google Play Billing es una librería propietaria: usarla dentro de un programa GPLv3 es una zona gris (la «excepción de bibliotecas del sistema»
  no la cubre claramente). Por eso la variante `play` es la más delicada. Moonlight está en Play, pero sin compras.
- Mientras la app solo la uses tú, nada de esto aplica. Con la variante `home` desbloqueada para ti no hay problema; el problema empieza al repartirla.
Ver `docs/LICENCIA.md` para las opciones.
