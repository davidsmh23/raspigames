# Aviso de licencia y atribución

**RaspiGames** es un trabajo derivado de **Moonlight para Android**
(<https://github.com/moonlight-stream/moonlight-android>), © Cameron Gutman y colaboradores de Moonlight,
distribuido bajo la **GNU General Public License v3** (ver `LICENSE.txt`).

RaspiGames conserva el código de streaming de Moonlight (protocolo, decodificación, entrada, emparejamiento) y su
librería nativa `moonlight-common-c` (GPLv3), y le añade:

- una interfaz propia (web, en un WebView) y su puente nativo: `app/src/main/java/es/davidsmh/raspigames/`
  y `app/src/main/assets/`;
- la biblioteca y las colecciones por consola (`assets/static/lib.js`);
- el actualizador de la APK de casa.

Todo el conjunto se distribuye bajo la **GPLv3**. Quien reciba una copia de la aplicación tiene derecho a recibir
también el código fuente completo correspondiente. Mientras el repositorio sea privado y la APK solo la use su autor,
no hay distribución a terceros; **si algún día se comparte la APK con otras personas, hay que publicar este repositorio
(o entregar su código fuente a quien la reciba)**.

El nombre y el logo «Moonlight», «Sunshine» y «GameStream» pertenecen a sus respectivos titulares. RaspiGames no está
afiliada a ellos ni a NVIDIA; solo es compatible con sus servidores.

La tipografía Inter (`assets/static/fonts/`) se distribuye bajo la SIL Open Font License 1.1 (`LICENSE-Inter.txt`).

## Logos de consolas y marcas
Los logos de `app/src/main/assets/static/logos/` son los de las propias marcas y se usan solo para identificar cada consola o plataforma:
los de Nintendo, PlayStation, Sega, Atari y Steam proceden de [Simple Icons](https://simpleicons.org) (CC0, recoloreados con el color de marca) y
los de N64, Game Boy (Advance), NES, SNES, Mega Drive, Windows y Minecraft, de Wikimedia Commons. Las marcas pertenecen a sus titulares;
RaspiGames no está afiliada a ellos. Las imágenes y textos de cada juego (Steam, Wikipedia) son de sus autores y se muestran sin guardarse fuera del móvil.
