// Biblioteca de DEMOSTRACIÓN para las capturas y el vídeo de la ficha de Play (solo con ?demo; tools/preview/server.py lo inyecta).
// Datos: demo-library.json (títulos y appids) + play-store/out/demo-art/ (arte de Steam descargado con play-store/tools/fetch-demo-art.py).
// Se carga en DOS pasos: este fichero va antes de mock.js (define equipos y juegos) y window.__DEMO_SEED() se llama después de meta.js y antes de
// app.js (rellena la caché de datos de los juegos, los favoritos, las colecciones propias y lo reciente). No va en la APK.
(function () {
  const get = u => { const x = new XMLHttpRequest(); x.open('GET', u, false); x.send(); return x.status === 200 ? JSON.parse(x.responseText) : null; };
  const q = new URLSearchParams(location.search);
  // azar con semilla: las secciones «Hecho para ti» del Inicio y la Ruleta salen igual en cada captura (?seed=N)
  let s = (+q.get('seed') || 7) >>> 0;
  Math.random = () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const lib = get('/__demo/library.json');
  // en inglés (?lang=en), los nombres de los equipos y de las colecciones propias de la demostración también van en inglés
  const NAMES_EN = { 'Torre-Salón': 'Living-Room-PC', 'Portátil-Estudio': 'Studio-Laptop', 'Mini-PC-Cocina': 'Kitchen-Mini-PC', 'Torre-Despacho': 'Office-Tower', 'Con amigos': 'With friends', 'Para relajarse': 'To unwind', 'Pendientes': 'Backlog', 'Para rejugar': 'To replay' };
  const nm = n => (q.get('lang') === 'en' && NAMES_EN[n]) || n;
  const uuid = i => `d${i}d${i}d${i}d${i}-aaaa-4bbb-8ccc-00000000000${i}`;
  const hosts = lib.hosts.map((h, i) => ({
    uuid: uuid(i + 1), name: nm(h.name), state: h.state, pair: h.pair, addr: h.state === 'online' ? h.addr : null, manual: h.addr, local: null, remote: null, mac: true, running: 0, apps: 0,
  }));
  if (q.has('nounpaired')) hosts.splice(3);   // sin el equipo que pide emparejarse (el Inicio queda más limpio)
  const apps = {}, idOf = {};
  lib.games.forEach(g => (g.hosts || [0]).forEach(hi => {
    const h = hosts[hi]; if (!h) return;
    const list = apps[h.uuid] || (apps[h.uuid] = []); const id = 100 + list.length;
    list.push({ id, name: g.name, hdr: false }); h.apps = list.length; if (hi === (g.hosts || [0])[0]) idOf[g.name] = [h.uuid, id];
  }));
  window.__DEMO = { hosts, apps, lib, idOf, running: lib.running };

  window.__DEMO_SEED = function () {
    const L = window.RGLib, M = window.RGMeta, now = Date.now(), H = 36e5;
    const key = n => L.keyOf(n), put = (k, v) => localStorage.setItem('rg:' + k, JSON.stringify(v));
    const meta = {}, first = {}, recent = [];
    for (const [gi, g] of lib.games.entries()) {
      const k = key(g.name); first[k] = now - 90 * 864e5;
      if (g.steam) {
        const EN = q.get('lang') === 'en', j = (EN && get(`/__demo-art/${g.steam}/appdetails.en.json`)) || get(`/__demo-art/${g.steam}/appdetails.json`), m = j && M.parseSteam(j, String(g.steam)); if (!m) continue;
        const a = `/__demo-art/${g.steam}/`, n = (j[g.steam].data.screenshots || []).slice(0, 5).length;
        Object.assign(m, { poster: a + 'library_600x900.jpg', hero: a + 'library_hero.jpg', logo: a + 'logo.png', header: a + 'library_hero.jpg', v: 3, t: now });
        m.shots = Array.from({ length: n }, (_, i) => ({ t: `${a}ss${i}.jpg`, f: `${a}ss${i}.jpg` })); m.hero2 = m.shots[0] ? m.shots[0].f : m.hero;
        meta[k] = m;
      } else if (g.wiki) {
        const [t, year, genres, dev, desc, slug] = g.wiki;
        const EN = q.get('lang') === 'en';
        meta[k] = { src: EN ? 'Wikipedia (en)' : 'Wikipedia', url: `https://${EN ? 'en' : 'es'}.wikipedia.org/wiki/${slug}`, desc: EN && g.wiki[6] ? g.wiki[6] : desc, lg: EN ? 'en' : 'es', year, genres: genres.split(','), dev, pub: '', rating: 0, hero: '', header: '', shots: [], art: '', v: 3, wt: t, wl: EN ? 'en' : 'es', t: now, poster: `/__demo-art/covers/${gi}.jpg` };   // carátula dibujada (marcador): ver fetch-demo-art.py
      }
      if (g.ago != null) recent.push({ k, t: now - g.ago * H });
    }
    for (const n of ['Balatro · Switch', 'Dave the Diver · Switch', "Baldur's Gate 3"]) first[key(n)] = now - 3 * 864e5;   // «Recién llegados»
    recent.sort((a, b) => b.t - a.t);
    const d = new Date(), day = `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
    put('meta', meta); put('first', first); put('daily', { d: day, k: key(lib.daily) });
    put('user', { cols: lib.collections.map((c, i) => ({ id: 'ud' + i, name: nm(c.name), keys: c.keys.map(key) })), fav: lib.fav.map(key), hidden: [], ov: {}, recent: recent.slice(0, 40) });
    if (q.get('accent')) localStorage.setItem('rg:accent', q.get('accent'));
  };
})();
