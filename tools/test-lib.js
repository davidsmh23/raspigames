// Prueba de la lógica de biblioteca/colecciones (sin DOM):  node tools/test-lib.js
const assert = require('assert');
const L = require('../app/src/main/assets/static/lib.js');
let n = 0; const ok = (c, m) => { assert(c, m); n++; };
const t = (raw, title, platform, sub) => { const r = L.parseTitle(raw); ok(r.title === title && r.platform === platform && (sub === undefined || r.sub === sub), `${raw} → ${JSON.stringify(r)} (esperado ${title}/${platform})`); };

// títulos como los genera gen_catalog.py de play-games (sufijo « · <consola>»)
t('The Legend of Zelda - Breath of the Wild · Switch', 'The Legend of Zelda - Breath of the Wild', 'switch');
t('Mario Kart World · Switch 2', 'Mario Kart World', 'switch2');
t('Sonic The Hedgehog · Mega Drive', 'Sonic The Hedgehog', 'genesis');
t('Pokémon Esmeralda · GBA', 'Pokémon Esmeralda', 'gba');
t('Tetris · Game Boy', 'Tetris', 'gb');
t('Super Mario Bros · NES', 'Super Mario Bros', 'nes');
t('Crash Bandicoot · PS2', 'Crash Bandicoot', 'ps2');
t('Demon\'s Souls · PS3', 'Demon\'s Souls', 'ps3');
t('Pokémon Platino · DS', 'Pokémon Platino', 'nds');
t('Mario Kart 7 · 3DS', 'Mario Kart 7', '3ds');
t('Wii Sports · Wii', 'Wii Sports', 'wii');
t('Pitfall · Atari', 'Pitfall', 'atari');
t('Treasure Arcade · Windows', 'Treasure Arcade', 'windows');
t('Juego Infantil · V.Smile', 'Juego Infantil', 'vsmile');
// tiendas (sin sufijo) → PC
t('Heather', 'Heather', 'pc');
t('Outer Wilds', 'Outer Wilds', 'pc');
t('Red Dead Redemption 2', 'Red Dead Redemption 2', 'pc');
// Minecraft: el sufijo no es una consola, pasa a subtítulo
t('BMC4 · Better MC (1.20.1 Forge)', 'BMC4', 'minecraft', 'Better MC (1.20.1 Forge)');
t('Habbercraft (26.3 Fabric)', 'Habbercraft (26.3 Fabric)', 'minecraft');
// apps de Sunshine/Wolf
t('Desktop', 'Desktop', 'apps'); t('Steam Big Picture', 'Steam Big Picture', 'apps'); t('Firefox', 'Firefox', 'apps');
// marca entre corchetes/paréntesis al final
t('Final Fantasy X [PS2]', 'Final Fantasy X', 'ps2'); t('Kirby (GBA)', 'Kirby', 'gba');
// un paréntesis que NO es consola no se toca
t('Hades (Edición Deluxe)', 'Hades (Edición Deluxe)', 'pc');
// robustez
t('', '', 'pc'); t(null, '', 'pc'); t('  · ', '·', 'pc');

// biblioteca: juegos iguales en dos equipos se unen; con distinta consola NO
const lib = L.buildLibrary({ A: [{ id: 1, name: 'Sonic · Mega Drive' }, { id: 2, name: 'Heather' }], B: [{ id: 9, name: 'sonic · mega drive', hdr: true }, { id: 3, name: 'Sonic · GBA' }] }, {});
ok(lib.size === 3, 'unión de equipos: ' + lib.size);
const s = lib.get(L.keyOf('Sonic · Mega Drive'));
ok(s.sources.length === 2 && s.sources[1].hdr === true, 'dos fuentes');
ok(lib.get(L.keyOf('Sonic · GBA')).platform === 'gba', 'misma saga, otra consola');
// override del usuario manda sobre lo automático
const lib2 = L.buildLibrary({ A: [{ id: 2, name: 'Heather' }] }, { [L.keyOf('Heather')]: 'switch' });
ok(lib2.get(L.keyOf('Heather')).platform === 'switch' && lib2.get(L.keyOf('Heather')).auto === 'pc', 'override');
ok(L.buildLibrary({ A: [{ id: 2, name: 'Heather' }] }, { heather: 'inexistente' }).get('heather').platform === 'pc', 'override inválido se ignora');

// datos de usuario con un almacenamiento falso
const mem = {}; const st = { getItem: k => (k in mem ? mem[k] : null), setItem: (k, v) => { mem[k] = String(v); } };
let u = new L.UserData(st);
const id = u.newCollection('  Para jugar con peques  ');
ok(id && u.col(id).name === 'Para jugar con peques', 'crear colección (recorta espacios)');
ok(u.newCollection('   ') === null, 'nombre vacío rechazado');
ok(u.toggleInCollection(id, 'heather') === true && u.inCollection(id, 'heather'), 'añadir a colección');
ok(u.toggleFav('heather') === true && u.isFav('heather'), 'favorito');
u.setHidden(L.keyOf('Sonic · GBA'), true);
u.pushRecent('heather'); u.pushRecent('sonic · mega drive'); u.pushRecent('heather');
ok(u.recent[0].k === 'heather' && u.recent.length === 2, 'recientes sin duplicados, el último primero');
u = new L.UserData(st);   // se recarga del almacenamiento: persiste
ok(u.cols.length === 1 && u.isFav('heather') && u.isHidden(L.keyOf('Sonic · GBA')), 'persistencia');
const all = L.buildLibrary({ A: [{ id: 1, name: 'Sonic · Mega Drive' }, { id: 2, name: 'Heather' }, { id: 4, name: 'Sonic · GBA' }, { id: 5, name: 'Zelda · Switch' }] }, {});
const cols = L.collections(all, u);
ok(cols[0].id === 'fav' && cols[1].kind === 'user' && cols[1].games.length === 1, 'orden: favoritos, propias, consolas');
const autos = cols.filter(c => c.kind === 'auto').map(c => c.id);
ok(autos.join() === 'p:pc,p:switch,p:genesis', 'automáticas solo con juegos y sin los ocultos: ' + autos);
ok(!cols.some(c => c.id === 'p:gba'), 'la colección GBA no aparece (su único juego está oculto)');
ok(L.recentGames(all, u).length === 2, 'recientes');
ok(L.search(L.visibleGames(all, u), 'zel switch').length === 1, 'búsqueda por palabras y consola');
ok(L.search(L.visibleGames(all, u), 'sonic').length === 1, 'búsqueda excluye ocultos');
ok(u.renameCollection(id, 'Peques') && u.col(id).name === 'Peques', 'renombrar');
ok(u.deleteCollection(id) && !u.col(id), 'borrar');
u.setPlatform('heather', 'ps2'); ok(u.ov.heather === 'ps2', 'override guardado'); u.setPlatform('heather', null); ok(!('heather' in u.ov), 'override quitado');
// datos corruptos no rompen
mem['rg:user'] = '{{no es json'; ok(new L.UserData(st).cols.length === 0, 'JSON corrupto');
mem['rg:user'] = JSON.stringify({ cols: [{ id: 'x' }, { id: 'y', name: 'Ok', keys: [1] }], fav: 'no', recent: [null] }); const c = new L.UserData(st);
ok(c.cols.length === 1 && c.cols[0].keys[0] === '1' && c.fav.length === 0, 'datos con forma rara se sanean');
ok(L.initials('Super Mario') === 'SM' && L.initials('Zelda') === 'Z' && L.initials('') === '?', 'iniciales');
console.log(`OK · ${n} comprobaciones`);
