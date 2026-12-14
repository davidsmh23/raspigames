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
  // Zelda: el logo es un SVG de Commons con el nombre del juego (sin la palabra «logo») y las capturas son ficheros LOCALES de en.wikipedia
  const zel = 'The Legend of Zelda: Breath of the Wild';
  const zfiles = ['Archivo:Commons-logo.svg', 'Archivo:The Legend of Zelda Breath of the Wild.svg', 'Archivo:E3 - 2016 (27647046866).jpg', 'Archivo:Star full.svg', 'Archivo:BoTW HyruleMap.svg', 'Archivo:The Legend of Zelda - Breath of the Wild - Mipha cosplay.jpg'];
  ok(M.candidates(zel, zfiles).includes('Archivo:The Legend of Zelda Breath of the Wild.svg') && !M.candidates(zel, zfiles).includes('Archivo:Commons-logo.svg') && !M.candidates(zel, zfiles).includes('Archivo:Star full.svg'), 'candidatos: incluye el SVG con el nombre del juego; fuera Commons, estrellas, etc.');
  const info = (name, repo, w, h) => ({ name, repo, w, h, url: 'u:' + name });
  const ch = M.choose(zel, [info('Archivo:The Legend of Zelda Breath of the Wild.svg', 'shared', 800, 300), info('File:Breath of the Wild paraglide.jpg', 'local', 1280, 720), info('File:E3 - 2016 (27647046866).jpg', 'shared', 1600, 1000), info('File:The Legend of Zelda Breath of the Wild.jpg', 'local', 600, 800), info('File:Masked man.svg', 'shared', 300, 300)]);
  ok(ch.logo === 'u:Archivo:The Legend of Zelda Breath of the Wild.svg' && ch.shot === 'u:File:Breath of the Wild paraglide.jpg', 'Zelda: logo = el SVG del juego; captura = fichero local apaisado (no la foto del E3 ni la carátula)');
  ok(M.choose('Tetris', [info('File:Nintendo Switch logo.svg', 'shared', 800, 300)]).logo === '', 'un logo que no es del juego no vale');
  ok(M.choose('Tetris', [info('File:Tetris cover.jpg', 'local', 800, 1000), info('File:Tetris gameplay screenshot.png', 'shared', 1280, 720)]).shot === 'u:File:Tetris gameplay screenshot.png', 'una captura con «screenshot» en el nombre vale aunque sea de Commons; la carátula (vertical) nunca');
  // fetchImages: lotes de 12 juegos; mira también la Wikipedia inglesa (por los enlaces de idioma)
  const calls = [], many = Array.from({ length: 30 }, (_, i) => ({ key: 'k' + i, lang: 'es', title: 'Juego' + i }));
  const fakeImg = async u => { calls.push(u); const dec = decodeURIComponent(u), lang = dec.match(/\/\/(\w+)\.wikipedia/)[1];
    if (/prop=images/.test(dec)) { const ts = dec.match(/titles=(.*)$/)[1].split('|'); return { status: 200, text: JSON.stringify({ query: { pages: Object.fromEntries(ts.map((t, i) => [i + 1, { title: t, images: lang === 'es' ? [{ title: `Archivo:${t}.svg` }] : [{ title: `File:${t} screenshot.jpg` }], langlinks: lang === 'es' ? [{ lang: 'en', '*': 'Game' + t.replace(/\D/g, '') }] : undefined }])) } }) }; }
    const fs = dec.match(/titles=(.*?)$/)[1].split('|'); return { status: 200, text: JSON.stringify({ query: { pages: Object.fromEntries(fs.map((f, i) => [i + 1, { title: f, imagerepository: 'local', imageinfo: [{ width: /svg/.test(f) ? 800 : 1280, height: /svg/.test(f) ? 200 : 720, thumburl: 'https://up/' + f.replace(/ /g, '_') }] }])) } }) }; };
  const got = {}; await M.fetchImages(many, fakeImg, map => Object.assign(got, map));
  ok(Object.keys(got).length === 30 && got.k7.logo === 'https://up/Archivo:Juego7.svg' && got.k7.shot === 'https://up/File:Game7_screenshot.jpg', 'fetchImages: logo (es, Commons) + captura (en, local) de cada juego');
  ok(calls.length <= 16, `30 juegos en ${calls.length} peticiones (antes, 120 con búsquedas por juego)`);
  let le = null; try { await M.fetchImages(many, async () => ({ status: 429, text: '' }), () => {}); } catch (e) { le = e; }
  ok(le instanceof M.LimitError, 'fetchImages: 429 → LimitError (se reintenta)');
  // SteamGridDB con clave propia: búsqueda (o ID de Steam) → póster sin título, póster, logo
  const sgCalls = [], sgData = {
    '/search/autocomplete/Mario%20Kart%207': [{ id: 7, name: 'Mario Kart 8' }, { id: 5, name: 'Mario Kart 7' }],
    '/grids/game/5?dimensions=600x900&styles=no_logo&nsfw=false&humor=false&types=static': [{ url: 'https://cdn2.steamgriddb.com/grid/nl.png' }],
    '/grids/game/5?dimensions=600x900&nsfw=false&humor=false&types=static': [{ url: 'https://cdn2.steamgriddb.com/grid/p.png' }, { url: 'https://evil.example/x.png' }],
    '/logos/game/5?nsfw=false&humor=false&types=static': [{ url: 'https://cdn2.steamgriddb.com/logo/b.png', style: 'black' }, { url: 'https://cdn2.steamgriddb.com/logo/o.png', style: 'official' }, { url: 'https://cdn2.steamgriddb.com/logo/w.png', style: 'white' }],
    '/games/steam/1145360': { id: 5 } };
  const sgGet = async p => { sgCalls.push(p); return p in sgData ? { status: 200, text: JSON.stringify({ success: true, data: sgData[p] }) } : { status: 404, text: '{}' }; };
  const sg1 = await M.sgdbLookup('Mario Kart 7', '', sgGet);
  ok(sg1 && sg1.id === 5 && sg1.nl.endsWith('/nl.png') && sg1.poster.endsWith('/p.png') && sg1.logo.endsWith('/o.png'), 'sgdbLookup: elige el juego correcto (no Mario Kart 8), el póster sin título y el logo OFICIAL (en color; el blanco salía primero blanco y luego en color)');
  // mismo nombre, distinto juego: el año decide (Battlefront de 2004 para PS2 frente al de 2015)
  const bfGet = async p => p.startsWith('/search/') ? { status: 200, text: JSON.stringify({ success: true, data: [{ id: 15, name: 'Star Wars Battlefront', release_date: 1447200000 }, { id: 4, name: 'Star Wars: Battlefront', release_date: 1095811200 }] }) }
    : p.startsWith('/grids/game/4') ? { status: 200, text: JSON.stringify({ success: true, data: [{ url: 'https://cdn2.steamgriddb.com/grid/bf04.png' }] }) } : { status: 200, text: JSON.stringify({ success: true, data: [] }) };
  ok((await M.sgdbLookup('Star Wars Battlefront', '', bfGet, 2004)).id === 4, 'sgdbLookup: con el año de los datos elige el Battlefront de 2004, no el de 2015');
  const bfl = await M.sgdbById(4, bfGet, true);
  ok(bfl.posters.length === 1 && bfl.posters[0].u.endsWith('bf04.png') && Array.isArray(bfl.logos), 'sgdbById(lists): listas de pósteres y logos para elegir a mano');
  // Wikipedia: gana la página MÁS parecida, no la primera que pase el corte
  const bfw = { query: { pages: { 1: { index: 1, title: 'Star Wars Battlefront: Renegade Squadron', description: 'videojuego de 2007', extract: 'Star Wars Battlefront: Renegade Squadron es un videojuego de disparos.' }, 2: { index: 2, title: 'Star Wars: Battlefront (videojuego de 2004)', description: 'videojuego de 2004', extract: 'Star Wars: Battlefront es un videojuego de disparos desarrollado por Pandemic Studios.' } } } };
  ok(M.pickWiki(bfw, 'Star Wars Battlefront', 'es').year === 2004, 'pickWiki: «Star Wars Battlefront» → el de 2004 y no «Renegade Squadron»');
  // búsqueda a mano: candidatos de Wikipedia (es+en), Steam y SteamGridDB, cada fuente por su cuenta
  const sres = await M.searchAll('Star Wars Battlefront', async u => /storesearch/.test(u) ? { status: 200, text: JSON.stringify({ items: [{ id: 1237950, name: 'STAR WARS™ Battlefront™ II', type: 'app', tiny_image: 'https://x/t.jpg' }] }) }
    : /es\.wikipedia/.test(u) ? { status: 200, text: JSON.stringify(bfw) } : { status: 0, text: '' }, bfGet);
  ok(sres.some(c => c.kind === 'wiki' && c.year === 2004 && c.m && c.m.wl === 'es') && sres.some(c => c.kind === 'steam' && c.id === 1237950) && sres.some(c => c.kind === 'sgdb' && c.id === 4 && c.year === 2004), 'searchAll: Wikipedia + Steam + SteamGridDB (la inglesa sin red no rompe nada)');
  ok(await M.detailsOf(sres.find(c => c.kind === 'wiki'), async () => ({ status: 0 })) === sres.find(c => c.kind === 'wiki').m, 'detailsOf(wiki): los datos ya venían en la búsqueda');
  ok((await M.searchAll('', async () => ({ status: 200, text: '{}' }))).length === 0, 'searchAll: sin texto, nada');
  sgCalls.length = 0; const sg2 = await M.sgdbLookup('Hades', '1145360', sgGet);
  ok(sg2 && sg2.id === 5 && sgCalls[0] === '/games/steam/1145360' && !sgCalls.some(c => c.includes('autocomplete')), 'con el ID de Steam no hace falta buscar por nombre');
  ok(await M.sgdbLookup('Juego Inexistente Xyz', '', sgGet) === null, 'un juego que no está → null');
  ok(await M.sgdbLookup('Mario Kart 7', '', async () => ({ status: 200, text: JSON.stringify({ success: true, data: [{ id: 7, name: 'Mario Kart 8' }] }) })) === null, 'una coincidencia dudosa (otra secuela) se descarta');
  let ke = null; try { await M.sgdbLookup('Mario Kart 7', '', async () => ({ status: 401, text: '' })); } catch (e) { ke = e; }
  ok(ke instanceof M.KeyError, 'clave rechazada (401) → KeyError');
  ke = null; try { await M.sgdbLookup('Mario Kart 7', '', async () => ({ status: 429, text: '' })); } catch (e) { ke = e; }
  ok(ke instanceof M.LimitError, 'límite (429) → LimitError (se reintenta)');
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
