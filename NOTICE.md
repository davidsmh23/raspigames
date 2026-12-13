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

Todo el conjunto se distribuye bajo la **GPLv3** y su código fuente completo es público:
<https://github.com/davidsmh23/raspigames>. Quien reciba una copia de la aplicación tiene derecho a ese código, a modificarlo y a
compartirlo bajo la misma licencia. La app es gratuita y sin funciones de pago; solo admite propinas voluntarias.

El nombre y el logo «Moonlight», «Sunshine» y «GameStream» pertenecen a sus respectivos titulares. RaspiGames no está
afiliada a ellos ni a NVIDIA; solo es compatible con sus servidores.

La tipografía Inter (`assets/static/fonts/`) se distribuye bajo la SIL Open Font License 1.1 (`LICENSE-Inter.txt`).

## Logos de consolas y marcas
Los logos de `app/src/main/assets/static/logos/` son los de las propias marcas y se usan solo para identificar cada consola o plataforma:
los de Nintendo, PlayStation, Sega, Atari y Steam proceden de [Simple Icons](https://simpleicons.org) (CC0, recoloreados con el color de marca) y
los de N64, Game Boy (Advance), NES, SNES, Mega Drive, Windows y Minecraft, de Wikimedia Commons. Las marcas pertenecen a sus titulares;
RaspiGames no está afiliada a ellos. Las imágenes y textos de cada juego (Steam, Wikipedia) son de sus autores y se muestran sin guardarse fuera del móvil.

## Imágenes de SteamGridDB (opcional)
Si cada persona pone su propia clave gratuita de [SteamGridDB](https://www.steamgriddb.com) en Ajustes, la app pide a SteamGridDB el póster vertical y el logo de
cada juego. Las imágenes son de sus autores y de SteamGridDB (se muestran con su crédito en la ficha) y no se guardan fuera del móvil. La clave se guarda solo en el
móvil (fuera de las copias de seguridad) y la app no depende de ningún servidor propio para esto.
