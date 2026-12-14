// Pruebas del traductor (i18n.js) con el diccionario real:  node tools/test-i18n.js
const fs = require('fs'), vm = require('vm'), path = require('path'), assert = require('assert');
const D = path.join(__dirname, '../app/src/main/assets/static/');
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };
function load(search, language = 'en') {
  const win = {}; const store = {};
  const ctx = vm.createContext({ window: win, navigator: { language, languages: [language] }, location: { search }, localStorage: { getItem: k => store[k] ?? null, setItem: (k, v) => { store[k] = v; } },
    document: { documentElement: {}, body: null, addEventListener() {} }, MutationObserver: class { observe() {} }, console, URLSearchParams });
  win.window = win; ctx.globalThis = win;
  for (const f of ['i18n-en.js', 'i18n.js']) vm.runInContext(fs.readFileSync(D + f, 'utf8'), ctx);
  return { w: win, store };
}
// idioma: Automático = el del dispositivo; ?lang manda
let t = load('', 'es-ES'); ok(t.w.LANG === 'es' && t.w.LANG_PREF === 'auto' && t.w.tr('Inicio') === 'Inicio', 'Automático con el dispositivo en español → español (sin tocar nada)');
t = load('', 'en-GB'); ok(t.w.LANG === 'en' && t.w.LANG_PREF === 'auto' && t.w.tr('Inicio') === 'Home', 'Automático con el dispositivo en inglés → inglés');
t = load('', 'fr-FR'); ok(t.w.LANG === 'en', 'Automático con otro idioma → inglés');
t = load('?lang=es', 'en-US'); ok(t.w.LANG === 'es' && t.w.LANG_PREF === 'es', '?lang=es fuerza español aunque el dispositivo esté en inglés');
const pref = load('', 'es-ES'); pref.store['rg:lang'] = 'en';
t = (() => { const win = {}; const ctx = vm.createContext({ window: win, navigator: { language: 'es-ES', languages: ['es-ES'] }, location: { search: '' }, localStorage: { getItem: k => (k === 'rg:lang' ? 'en' : null) }, document: { documentElement: {}, body: null, addEventListener() {} }, MutationObserver: class { observe() {} }, console, URLSearchParams }); win.window = win; ctx.globalThis = win; for (const f of ['i18n-en.js', 'i18n.js']) vm.runInContext(fs.readFileSync(D + f, 'utf8'), ctx); return { w: win }; })();
ok(t.w.LANG === 'en' && t.w.LANG_PREF === 'en', 'la preferencia guardada (rg:lang) manda sobre el dispositivo');
// traducción
t = load('?lang=en'); const T = t.w.RGI18n.translate;
ok(T('Seguir jugando') === 'Continue playing' && T('  Jugar ') === '  Play ', 'frases exactas, conservando los espacios');
ok(T('Hecho.') === 'Done.' && T('Buscando…') === 'Searching…', 'con o sin signos finales');
ok(T('5 juegos') === '5 games' && T('1 juego') === '1 game' && T('3 equipos') === '3 PCs', 'plurales con número');
ok(T('Empareja Torre-Salón') === 'Pair Torre-Salón' && T('Porque jugaste «Hades»') === 'Because you played "Hades"', 'frases con nombres propios (el nombre no se toca)');
ok(T('2020 · Acción, Rol · ★ 9.3') === '2020 · Action, RPG · ★ 9.3', 'metadatos a trozos: año · géneros · nota');
ok(T('En línea · 192.168.1.50:47989 · 28 juegos') === 'Online · 192.168.1.50:47989 · 28 games', 'estado de un equipo a trozos');
ok(T('Hades') === 'Hades' && T('Zelda - Breath of the Wild') === 'Zelda - Breath of the Wild' && T('Mi colección rara') === 'Mi colección rara', 'nombres de juegos y colecciones del usuario: sin tocar');
ok(T('Texto que no está en el diccionario') === 'Texto que no está en el diccionario', 'lo desconocido se deja igual');
ok(T('Cancelar') === 'Cancel' && T('Cancel') === 'Cancel', 'traducir dos veces no cambia nada (lo ya traducido es estable)');
// todo valor del diccionario es estable: no vuelve a «traducirse» a otra cosa
const bad = Object.entries(t.w.RG_EN).filter(([, v]) => T(v) !== v).map(([k, v]) => `${k} → ${v} → ${T(v)}`);
ok(bad.length === 0, 'cada traducción es estable al volver a pasar por el traductor: ' + bad.slice(0, 3).join(' | '));
const empty = Object.entries(t.w.RG_EN).filter(([k, v]) => !v || !String(v).trim()).map(([k]) => k);
ok(empty.length === 0, 'ninguna traducción vacía: ' + empty.join(', '));
// el idioma de los nombres de idioma no se traduce
ok(T('Español') === 'Español' && T('English') === 'English', 'los nombres de los idiomas se quedan como están');
// español: tr es la identidad
t = load('?lang=es'); ok(t.w.tr('Seguir jugando') === 'Seguir jugando' && t.w.RGI18n.translate('5 juegos') === '5 juegos', 'en español no se traduce nada');
console.log(`OK · ${n} comprobaciones del traductor`);
