// Puente nativo SIMULADO para ver la interfaz en un navegador de escritorio (tools/preview/shot.sh). No va en la APK.
(function () {
  const H = [
    { uuid: '11111111-aaaa-4bbb-8ccc-000000000001', name: 'ASUS-Salon', state: 'online', pair: 'paired', addr: '192.168.1.50:47989', manual: '192.168.1.50:47989', local: null, remote: null, mac: true, running: 0, apps: 1 },
    { uuid: '22222222-aaaa-4bbb-8ccc-000000000002', name: 'Torre-Despacho', state: 'online', pair: 'not_paired', addr: '192.168.1.60:47989', manual: '192.168.1.60:47989', local: null, remote: null, mac: true, running: 0, apps: 0 },
    { uuid: '33333333-aaaa-4bbb-8ccc-000000000003', name: 'Mini-PC', state: 'offline', pair: 'paired', addr: null, manual: '192.168.1.70:47989', local: null, remote: null, mac: true, running: 0, apps: 1 },
  ];
  const names = ['Zelda - Breath of the Wild · Switch', 'Super Mario Odyssey · Switch', 'Mario Kart 8 · Switch', 'Metroid Dread · Switch', 'Crash Bandicoot · PS2', 'Gran Turismo 4 · PS2',
    'Demon\'s Souls · PS3', 'Pokémon Esmeralda · GBA', 'Sonic The Hedgehog · Mega Drive', 'Super Mario Bros · NES', 'Tetris · Game Boy', 'Mario Kart 7 · 3DS', 'Mario Kart World · Switch 2',
    'Heather', 'Outer Wilds', 'Red Dead Redemption 2', 'Hades', 'Celeste', 'BMC4 · Better MC (1.20.1 Forge)', 'Habbercraft (26.3 Fabric)', 'Treasure Arcade · Windows', 'Desktop', 'Steam Big Picture'];
  const APPS = {
    [H[0].uuid]: names.map((n, i) => ({ id: 100 + i, name: n, hdr: false })),
    [H[2].uuid]: [{ id: 5, name: 'Heather', hdr: false }, { id: 6, name: 'Pitfall · Atari', hdr: false }],
  };
  if (window.__DEMO) { H.splice(0, H.length, ...window.__DEMO.hosts); for (const k of Object.keys(APPS)) delete APPS[k]; Object.assign(APPS, window.__DEMO.apps); }   // ?demo: biblioteca de demostración (demo.js)
  const sent = (window.__sent = []);
  const post = (t, d, ms) => setTimeout(() => window.RG && window.RG.ev(t, d), ms || 0);
  const q0 = new URLSearchParams(location.search);
  try { if (!q0.has('tour')) localStorage.setItem('rg:tour', '1'); } catch (e) { /* */ }
  if (q0.has('flows')) window.__RG_FAST = true;   // las pruebas no esperan las pausas reales entre peticiones
  if (q0.has('running')) { if (window.__DEMO) { const r = window.__DEMO.idOf[q0.get('running') || window.__DEMO.running]; if (r) H.find(h => h.uuid === r[0]).running = r[1]; } else H[0].running = 105; }   // «Gran Turismo 4 · PS2» en marcha (?demo: ?running=<título>)
  // --- datos de los juegos: respuestas de Steam y Wikipedia simuladas (con capturas locales en /__shot/N.png)
  const STEAM = { hades: [1145360, 'Hades', 2020, 'Acción,Rol,Indie', 'Supergiant Games', 93, 'Desafía al dios de los muertos y protagoniza una salvaje fuga del Inframundo en este juego de exploración de mazmorras de los creadores de Bastion, Transistor y Pyre.'],
    celeste: [504230, 'Celeste', 2018, 'Aventura,Indie,Plataformas', 'Maddy Makes Games', 88, 'Ayuda a Madeline a sobrevivir a los demonios de su interior en su viaje hasta la cima de la Montaña Celeste, en este plataformas ultrarreñido creado a mano.'],
    'outer wilds': [753640, 'Outer Wilds', 2020, 'Aventura', 'Mobius Digital', 85, 'Outer Wilds es un misterio de mundo abierto ambientado en un sistema solar atrapado en un bucle temporal infinito.'],
    'red dead redemption 2': [1174180, 'Red Dead Redemption 2', 2019, 'Acción,Aventura', 'Rockstar Games', 93, 'Arthur Morgan y la banda de Van der Linde se ven obligados a huir. Con agentes federales y cazarrecompensas pisándoles los talones, deben robar, luchar y abrirse camino por el brutal corazón de Estados Unidos.'] };
  const WIKI = { 'zelda: breath of the wild': ['The Legend of Zelda: Breath of the Wild', 'videojuego de 2017', 'The Legend of Zelda: Breath of the Wild es un videojuego de acción-aventura de mundo abierto desarrollado por Nintendo EPD y publicado por Nintendo para Nintendo Switch y Wii U.'],
    'super mario odyssey': ['Super Mario Odyssey', 'videojuego de 2017', 'Super Mario Odyssey es un videojuego de plataformas desarrollado y publicado por Nintendo para Nintendo Switch.'],
    'metroid dread': ['Metroid Dread', 'videojuego de 2021', 'Metroid Dread es un videojuego de acción y aventura desarrollado por MercurySteam y publicado por Nintendo para Nintendo Switch.'],
    'gran turismo 4': ['Gran Turismo 4', 'videojuego de 2004', 'Gran Turismo 4 es un videojuego de carreras desarrollado por Polyphony Digital y publicado por Sony Computer Entertainment para PlayStation 2.'],
    'sonic the hedgehog': ['Sonic the Hedgehog', 'videojuego de 1991', 'Sonic the Hedgehog es un videojuego de plataformas desarrollado por Sonic Team y publicado por Sega para la Mega Drive.'],
    'super mario bros': ['Super Mario Bros.', 'videojuego de 1985', 'Super Mario Bros. es un videojuego de plataformas desarrollado y publicado por Nintendo para la Nintendo Entertainment System.'],
    'mario kart 7': ['Mario Kart 7', 'videojuego de 2011', 'Mario Kart 7 es un videojuego de carreras desarrollado por Nintendo EAD y Retro Studios y publicado por Nintendo para Nintendo 3DS.'] };
  const nrm = x => String(x).toLowerCase().replace(/ - /g, ': ').replace(/[·]/g, '').trim();
  const reply = url => {
    const u = new URL(url);
    if (u.host === 'store.steampowered.com' && u.pathname.includes('storesearch')) { const t = nrm(u.searchParams.get('term')); const e = STEAM[t]; return { status: 200, text: JSON.stringify({ items: e ? [{ id: e[0], name: e[1], type: 'app' }] : [] }) }; }
    if (u.host === 'store.steampowered.com' && u.pathname.includes('appdetails')) {
      const id = u.searchParams.get('appids'), e = Object.values(STEAM).find(x => String(x[0]) === id); if (!e) return { status: 200, text: JSON.stringify({ [id]: { success: false } }) };
      return { status: 200, text: JSON.stringify({ [id]: { success: true, data: { type: 'game', name: e[1], short_description: e[6], genres: e[3].split(',').map(g => ({ description: g })), developers: [e[4]], publishers: [e[4]], release_date: { date: '12 ago 2020' }.date && { date: `1 ene ${e[2]}` }, metacritic: { score: e[5] }, header_image: '/__shot/1.png', screenshots: [1, 2, 3, 4].map(n => ({ path_thumbnail: `/__shot/${n}.png`, path_full: `/__shot/${n}.png` })) } } }) };
    }
    if (/wikipedia\.org$/.test(u.host) && u.pathname.endsWith('api.php')) { const t = nrm(u.searchParams.get('gsrsearch')).replace(/ videojuego.*| video game.*/, ''); const k = Object.keys(WIKI).find(k => t.includes(k)); return { status: 200, text: JSON.stringify({ query: { pages: k ? { 1: { index: 1, title: WIKI[k][0], description: WIKI[k][1], extract: WIKI[k][2], fullurl: 'https://es.wikipedia.org/wiki/x' } } : {} } }) }; }
    return { status: 404, text: '{}' };
  };
  let prefs = { list_resolution: '1920x1080', list_fps: '60', video_format: 'auto', list_audio_config: '2', frame_pacing: 'latency', seekbar_bitrate_kbps: 25000, checkbox_enable_hdr: false, checkbox_stretch_video: false, checkbox_enable_perf_overlay: false, checkbox_show_onscreen_controls: false, checkbox_multi_controller: true, checkbox_vibrate_fallback: false, checkbox_enable_pip: false, checkbox_unlock_fps: false, checkbox_enable_sops: true, checkbox_host_audio: false, checkbox_touchscreen_trackpad: false, checkbox_flip_face_buttons: false };
  window.RaspiNative = {
    version: () => '0.2.0-preview', reveal() {}, haptic() {},
    hosts: () => JSON.stringify(q0.has('nohosts') ? [] : H),
    apps: u => JSON.stringify(APPS[u] || []),
    add(a) { sent.push(['add', a]); post('add', { ok: !/bad/.test(a), msg: /bad/.test(a) ? 'unreachable' : 'ok', input: a }, 400); },
    remove(u) { sent.push(['remove', u]); },
    pair(u) { sent.push(['pair', u]); post('pin', { uuid: u, pin: '4821' }, 300); },
    unpair(u) { sent.push(['unpair', u]); }, wake(u) { sent.push(['wake', u]); post('wake', { uuid: u, ok: true, msg: 'sent' }, 200); },
    launch(u, id, n, h) { sent.push(['launch', u, id, n, h]); }, quit(u) { sent.push(['quit', u]); post('quit', { uuid: u, ok: true, msg: 'done' }, 200); },
    streamPrefs: () => JSON.stringify(prefs), setStreamPref(k, v) { sent.push(['pref', k, v]); if (!(k in prefs)) return false; prefs[k] = typeof prefs[k] === 'boolean' ? v === 'true' : typeof prefs[k] === 'number' ? +v : v; return true; },
    defaultBitrate: (r, f) => ({ '1280x720': 10000, '1920x1080': 20000, '2560x1440': 40000, '3840x2160': 80000 }[r] || 10000) * (+f > 60 ? 1.5 : 1),
    http(id, url) { sent.push(['http', url]); const r = reply(url); setTimeout(() => window.RG.ev('http', { id, status: r.status, text: r.text }), 15); },
    // SteamGridDB con la clave del usuario (window.__SGDB_KEY): solo Mario Kart 7 está; una clave que empiece por «invalid» se rechaza (401)
    hasSgdbKey: () => !!window.__SGDB_KEY,
    setSgdbKey(k) { sent.push(['setSgdbKey', k ? '***' : '']); if (!k) { window.__SGDB_KEY = false; return true; } if (!/^[A-Za-z0-9]{16,64}$/.test(k)) return false; window.__SGDB_KEY = k; return true; },
    sgdb(id, path) {
      sent.push(['sgdb', path]); const key = window.__SGDB_KEY; let st = 200, data = [];
      if (!key || /^invalid/.test(key)) st = 401;
      else if (/^\/search\/autocomplete\/Mario%20Kart%207/.test(path)) data = [{ id: 7, name: 'Mario Kart 8' }, { id: 5, name: 'Mario Kart 7' }];
      else if (/^\/search\/autocomplete\/zelda/.test(path)) data = [{ id: 1, name: 'Zelda' }];
      else if (/^\/grids\/game\/5\?.*styles=no_logo/.test(path)) data = [{ url: 'https://cdn2.steamgriddb.com/grid/nl.png', style: 'no_logo' }];
      else if (/^\/grids\/game\/5\?/.test(path)) data = [{ url: 'https://cdn2.steamgriddb.com/grid/p.png', style: 'alternate' }];
      else if (/^\/logos\/game\/5\?/.test(path)) data = [{ url: 'https://cdn2.steamgriddb.com/logo/black.png', style: 'black' }, { url: 'https://cdn2.steamgriddb.com/logo/l.png', style: 'white' }];
      setTimeout(() => window.RG.ev('http', { id, status: st, text: JSON.stringify({ success: st === 200, data }) }), 15);
    },
    widgetsSupported: () => true, pinWidget(k) { sent.push(['pinWidget', k]); return true; }, setWidgetData(j) { sent.push(['widgetData', j]); },
    openApp(p) { sent.push(['openApp', p]); }, buy(i) { sent.push(['buy', i]); },
    checkUpdate() { sent.push(['checkUpdate']); }, openUrl(u) { sent.push(['openUrl', u]); },
  };
  // ?do=<código>: ejecuta algo tras cargar (abrir una hoja, pulsar algo) para capturar esa pantalla
  const q = new URLSearchParams(location.search);
  if (q.get('do')) window.addEventListener('load', () => setTimeout(() => { try { (0, eval)(q.get('do')); } catch (e) { console.error(e); } }, 900));
  if (q.has('flows')) window.addEventListener('load', () => { const sc = document.createElement('script'); sc.src = '/__flows.js'; document.body.appendChild(sc); });
  // insets de un móvil con muesca y barra de gestos
  document.documentElement.style.setProperty('--sat', '28px'); document.documentElement.style.setProperty('--sab', '16px');
})();
