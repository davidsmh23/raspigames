// Pruebas de meta.js (datos de los juegos) con respuestas simuladas, sin red:  node tools/test-meta.js
const assert = require('assert');
const L = require('../app/src/main/assets/static/lib.js'); globalThis.RGLib = L;
const M = require('../app/src/main/assets/static/meta.js');
let n = 0; const ok = (c, m) => { assert(c, m); n++; };

// parecido de títulos (el catálogo de Wolf cambia «:» por « - »)
ok(M.sim('Zelda - Breath of the Wild', 'The Legend of Zelda: Breath of the Wild') >= .6, 'Zelda ≈ título de Wikipedia');
ok(M.sim('Hades', 'Hades (videojuego)') === 1 || M.sim('Hades', 'Hades (videojuego)') > .9, 'paréntesis ignorados');
ok(M.sim('Hades', 'Hades II') < .8, 'Hades ≠ Hades II');
ok(M.sim('Mario Kart 7', 'Mario Kart 8') < .8, 'Mario Kart 7 ≠ 8');
ok(M.sim('Sonic The Hedgehog', 'Sonic the Hedgehog (videojuego de 1991)') > .9, 'mayúsculas y artículos');
// géneros
ok(M.genresIn('Acción, Aventura, Indie').join() === 'Acción,Aventura,Indie', 'géneros de Steam');
ok(M.genresIn('videojuego de acción-aventura').join() === 'Acción,Aventura', 'géneros del resumen de Wikipedia');
ok(M.genresIn('role-playing game').includes('Rol') && M.genresIn('racing game').includes('Carreras'), 'géneros en inglés');
ok(M.genresIn('nada que ver').length === 0, 'sin géneros');
// texto
ok(M.plain('Hola <b>mundo</b>&amp;<br>fin') === 'Hola mundo& fin', 'html fuera');
ok(M.trim('Una frase larga. Otra frase que sigue y sigue.', 25) === 'Una frase larga.' && M.trim('palabra '.repeat(10), 20).endsWith('…') && M.trim('Corto.', 50) === 'Corto.', 'recorte: por frase, con puntos suspensivos o sin tocar');
ok(M.yearIn('videojuego de 2017') === 2017 && M.yearIn('sin año') === 0 && M.yearIn('1234') === 0, 'años');
// Steam
const search = { items: [{ id: 1, name: 'Hades II', type: 'app' }, { id: 2, name: 'Hades', type: 'app' }, { id: 3, name: 'Hades OST', type: 'dlc' }] };
ok(M.pickSteam(search, 'Hades').id === 2, 'Steam: elige Hades y no Hades II ni la banda sonora');
ok(M.pickSteam({ items: [{ id: 9, name: 'Otra cosa', type: 'app' }] }, 'Hades') === null, 'Steam: sin parecido, nada');
const det = { 2: { success: true, data: { type: 'game', short_description: 'Desc <b>x</b>', genres: [{ description: 'Acción' }], developers: ['SG'], publishers: ['SG'], release_date: { date: '17 sep 2020' }, metacritic: { score: 93 }, header_image: 'h.jpg', screenshots: [{ path_thumbnail: 't1', path_full: 'f1' }] } } };
const sm = M.parseSteam(det, 2);
ok(sm.desc === 'Desc x' && sm.year === 2020 && sm.rating === 93 && sm.shots.length === 1 && sm.src === 'Steam', 'Steam: parseo completo');
ok(M.parseSteam({ 2: { success: false } }, 2) === null && M.parseSteam({ 2: { success: true, data: { type: 'dlc' } } }, 2) === null, 'Steam: DLC o fallo → null');
// Wikipedia (una sola petición: búsqueda + extracto + imagen)
const page = { index: 1, title: 'Super Mario Odyssey', description: 'videojuego de 2017', extract: 'Mario es un videojuego de plataformas desarrollado y publicado por Nintendo para Switch.', original: { source: 'img.png' }, fullurl: 'https://es.wikipedia.org/wiki/SMO' };
const w = M.parseWiki(page, 'es');
ok(w.year === 2017 && w.dev === 'Nintendo' && w.pub === 'Nintendo' && w.genres.includes('Plataformas') && w.art === 'img.png' && w.url.includes('wikipedia'), 'Wikipedia: año, desarrollador, género, imagen y enlace');
ok(M.parseWiki({ description: 'ciudad de España', extract: 'Una ciudad.' }, 'es') === null, 'Wikipedia: una página que no es un juego se descarta');
const wj = { query: { pages: { 7: { index: 2, title: 'Mario Kart 8', description: 'videojuego de 2014', extract: 'Es un videojuego de carreras.' }, 3: { ...page, index: 1 } } } };
ok(M.pickWiki(wj, 'Super Mario Odyssey', 'es').year === 2017, 'Wikipedia: de las páginas devueltas elige la que se parece al título');
ok(M.pickWiki(wj, 'Pokémon Esmeralda', 'es') === null, 'Wikipedia: si ninguna se parece, null (no se inventa)');
ok(M.pickWiki({ query: {} }, 'X', 'es') === null && M.pickWiki(null, 'X', 'es') === null, 'Wikipedia: respuesta vacía');
ok(/generator=search/.test(M.wikiUrl('es', 'Tetris', 'Game Boy')) && !/summary/.test(M.wikiUrl('es', 'Tetris', 'Game Boy')), 'una sola URL por idioma');
ok(/steam\/apps\/\d+\/library_600x900\.jpg$/.test(sm.poster) && sm.v === 2, 'Steam: póster VERTICAL oficial (600×900)');
ok(sm.hero.includes('library_hero.jpg') && sm.logo.includes('/logo.png') && sm.hero2 === 'f1', 'Steam: imagen panorámica y logo oficiales, con captura de respaldo');

// lookup: decide por plataforma y distingue «no encontrado» de «no pude preguntar»
(async () => {
  const urls = [];
  const fake = map => async u => { urls.push(u); for (const [k, v] of Object.entries(map)) if (u.includes(k)) return v; return { status: 200, text: '{"items":[],"query":{"search":[]}}' }; };
  const steamOk = fake({ storesearch: { status: 200, text: JSON.stringify(search) }, appdetails: { status: 200, text: JSON.stringify(det) } });
  let m = await M.lookup({ name: 'Hades', platform: 'pc' }, steamOk);
  ok(m && m.src === 'Steam' && urls.every(u => u.includes('steampowered')), 'un juego de PC se busca en Steam y, si está, no toca Wikipedia');
  urls.length = 0; await M.lookup({ name: 'Tetris', platform: 'gb' }, fake({}));
  ok(urls.length && urls.every(u => u.includes('wikipedia')), 'un juego de consola va directo a Wikipedia (es y en)');
  // un juego de consola con artículo: la búsqueda marca que faltan sus imágenes (se piden después, en lotes)
  urls.length = 0; const tm = await M.lookup({ name: 'Tetris', platform: 'gb' }, fake({ 'generator=search': { status: 200, text: JSON.stringify({ query: { pages: { 1: { index: 1, title: 'Tetris', description: 'videojuego de 1984', extract: 'Tetris es un videojuego de puzle.', fullurl: 'https://es.wikipedia.org/wiki/Tetris' } } } }) } }));
  ok(tm && tm.needImg === 1 && tm.wl === 'es' && tm.wt === 'Tetris' && urls.every(u => !/prop=images|imageinfo/.test(u)), 'lookup: una sola petición por juego (las imágenes van aparte, en lotes)');
  // elección de ficheros: captura y logo DEL JUEGO (no de la consola ni de la empresa); nunca carátulas, banderas ni iconos
  const files = ['File:Tetris cover.jpg', 'File:Flag of Russia.svg', 'File:Nintendo Switch logo.svg', 'File:Tetris logo.png', 'File:Tetris gameplay screenshot.png', 'File:Commons-logo.svg', 'File:Otro juego screenshot.jpg'];
  const pn = M.pickNames('Tetris', files);
  ok(pn.logo === 'File:Tetris logo.png' && pn.shot === 'File:Tetris gameplay screenshot.png', 'imágenes: elige el logo del juego y una captura; descarta carátula, bandera, logo de consola y de Commons');
  ok(M.pickNames('Super Mario Odyssey', ['File:Nintendo Switch logo.svg', 'File:Mario cover.jpg']).logo === '', 'un logo que no es del juego no vale');
  ok(M.usable({ imageinfo: [{ width: 1280, height: 720, thumburl: 'u' }] }, 'shot') === 'u' && M.usable({ imageinfo: [{ width: 600, height: 900, thumburl: 'c' }] }, 'shot') === '' && M.usable({ imageinfo: [{ width: 120, height: 40, url: 'x' }] }, 'logo') === '' && M.usable({ imageinfo: [{ width: 800, height: 200, url: 'l' }] }, 'logo') === 'l', 'validación: capturas apaisadas ≥640 px; logos ≥160 px');
  // fetchImages: lotes de 12 juegos → 1 petición de listas + 1 de datos por lote (no 2 por juego)
  const calls = [], many = Array.from({ length: 30 }, (_, i) => ({ key: 'k' + i, lang: 'es', title: 'Juego' + i }));
  const fakeImg = async u => { calls.push(u); const dec = decodeURIComponent(u);
    if (/prop=images/.test(dec)) { const ts = dec.match(/titles=(.*)$/)[1].split('|'); return { status: 200, text: JSON.stringify({ query: { pages: Object.fromEntries(ts.map((t, i) => [i + 1, { title: t, images: [{ title: `File:${t} screenshot.jpg` }, { title: `File:${t} logo.png` }] }])) } }) }; }
    const fs = dec.match(/titles=(.*?)$/)[1].split('|'); return { status: 200, text: JSON.stringify({ query: { pages: Object.fromEntries(fs.map((f, i) => [i + 1, { title: f, imageinfo: [{ width: /logo/.test(f) ? 800 : 1280, height: /logo/.test(f) ? 200 : 720, thumburl: 'https://up/' + f.replace(/ /g, '_') }] }])) } }) }; };
  const got = {}; await M.fetchImages(many, fakeImg, map => Object.assign(got, map));
  ok(Object.keys(got).length === 30 && got.k7.shot === 'https://up/File:Juego7_screenshot.jpg' && got.k7.logo === 'https://up/File:Juego7_logo.png', 'fetchImages devuelve captura y logo de cada juego');
  ok(calls.length <= 3 * 2 + 3, `30 juegos en ${calls.length} peticiones (antes, 60)`);
  let le = null; try { await M.fetchImages(many, async () => ({ status: 429, text: '' }), () => {}); } catch (e) { le = e; }
  ok(le instanceof M.LimitError, 'fetchImages: 429 → LimitError (se reintenta)');
  urls.length = 0; ok(await M.lookup({ name: 'Desktop', platform: 'apps' }, fake({})) === null && urls.length === 0, 'las apps y Minecraft no se buscan');
  urls.length = 0; ok(await M.lookup({ name: 'BMC4', platform: 'minecraft' }, fake({})) === null && urls.length === 0, '(Minecraft tampoco)');
  // 429 / sin red: NO es «no encontrado»: lanza LimitError para reintentar más tarde
  let err = null; try { await M.lookup({ name: 'Tetris', platform: 'gb' }, async () => ({ status: 429, text: 'too many' })); } catch (e) { err = e; }
  ok(err instanceof M.LimitError, '429 → LimitError (se reintenta, no se da por perdido)');
  err = null; try { await M.lookup({ name: 'Tetris', platform: 'gb' }, async () => { throw new Error('offline'); }); } catch (e) { err = e; }
  ok(err instanceof M.LimitError, 'sin red → LimitError');
  err = null; try { await M.lookup({ name: 'Tetris', platform: 'gb' }, async () => ({ status: 404, text: '{}' })); } catch (e) { err = e; }
  ok(!err, '404 sí es «no encontrado» (sin error)');
  ok(await M.lookup({ name: 'Tetris', platform: 'gb' }, async () => ({ status: 200, text: 'no es json' })) === null, 'respuesta rota → null, sin romper');
  console.log(`OK · ${n} comprobaciones de meta.js`);
})().catch(e => { console.error(e); process.exit(1); });
