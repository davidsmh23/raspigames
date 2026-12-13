# Vídeo promocional de RaspiGames (es / en)

1920×1080, 30 fps, 30 s, H.264, sin audio. Mismo sistema que los de RaspiMusic y RaspiMovie: una página HTML con línea de tiempo (`window.seek(ms)`,
`window.READY`, `window.DURATION`) que `render.js` graba fotograma a fotograma con puppeteer-core + ffmpeg. `?lang=es|en`; los textos están en el
diccionario `T` de `video.tpl.html`.

| Tiempo | Escena |
|---|---|
| 0–3 s | Icono, «RaspiGames» y «Los juegos de tu PC, en tu móvil» |
| 3–5,5 s | «Tus juegos. Tu PC. Tu móvil.» |
| 5,5–9,5 s | Inicio: la pantalla real se desplaza (juego del día → seguir jugando → para esta noche → ruleta) |
| 9,5–13,5 s | Ficha de un juego (Elden Ring): póster, descripción, datos y capturas |
| 13,5–18,5 s | La Ruleta: la cinta de carátulas gira y frena en el resultado (animación real de la app) |
| 18,5–22 s | Colores: el selector, «Neón», «Fuego» y «Según el juego» |
| 22–25,5 s | Colecciones: mis colecciones y «Por consola» con el logo de cada marca |
| 25,5–27,5 s | Widgets y equipos (Wake-on-LAN) |
| 27,5–30 s | Cierre: «Sin anuncios. Código abierto.», Próximamente en Google Play |

**Todas las pantallas son la interfaz REAL de la app**: `capture.js` abre la web de la app (puente nativo simulado + biblioteca de demostración,
`tools/preview` con `?demo`) y graba fotogramas a 30 fps del desplazamiento del Inicio, la ficha y las colecciones y del giro de la Ruleta
(avanzando la animación real con `getAnimations()[0].currentTime`) en `../out/video-frames/<escena>/`; el resto son capturas fijas de
`../out/screens/`. El **streaming nativo** (la pantalla de juego de Moonlight) no se puede grabar en la Pi: no aparece.

## Regenerar
```
cd ~/docker/raspigames
export NODE_PATH=~/docker/raspi-apps/apps/raspimovie/play-store/video/node_modules     # puppeteer-core ya instalado; no se instala nada
python3 play-store/tools/fetch-demo-art.py            # arte de la biblioteca de demostración (una vez)
node play-store/tools/screens.js                      # capturas fijas → play-store/out/screens/
cd play-store/video
node capture.js                                       # fotogramas reales → ../out/video-frames/  (≈6 min)
python3 build.py                                      # video.tpl.html + nº de fotogramas → video.html
node preview.js es ../out 2000 8000 16000 …           # fotogramas sueltos para revisar (ms)
node render.js es && node render.js en                # → ../out/video/RaspiGames-es.mp4 y -en.mp4 (≈6 min cada uno)
```
