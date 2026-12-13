// Puente nativo SIMULADO para ver la interfaz en un navegador de escritorio (tools/preview/shot.sh). No va en la APK.
(function () {
  const H = [
    { uuid: '11111111-aaaa-4bbb-8ccc-000000000001', name: 'ASUS-Salon', state: 'online', pair: 'paired', addr: '192.168.1.50:47989', manual: '192.168.1.50:47989', local: null, remote: null, mac: true, running: 0, apps: 1 },
    { uuid: '22222222-aaaa-4bbb-8ccc-000000000002', name: 'Torre-Despacho', state: 'online', pair: 'not_paired', addr: '192.168.1.60:47989', manual: '192.168.1.60:47989', local: null, remote: null, mac: true, running: 0, apps: 0 },
    { uuid: '33333333-aaaa-4bbb-8ccc-000000000003', name: 'Mini-PC', state: 'offline', pair: 'paired', addr: null, manual: '192.168.1.70:47989', local: null, remote: null, mac: true, running: 0, apps: 1 },
  ];
  const names = ['Zelda - Breath of the Wild · Switch', 'Super Mario Odyssey · Switch', 'Mario Kart 8 · Switch', 'Metroid Dread · Switch', 'Crash Bandicoot · PS2', 'Gran Turismo 4 · PS2',
    'Demon\'s Souls · PS3', 'Pokémon Esmeralda · GBA', 'Sonic The Hedgehog · Mega Drive', 'Super Mario Bros · NES', 'Tetris · Game Boy', 'Mario Kart 7 · 3DS',
    'Heather', 'Outer Wilds', 'Red Dead Redemption 2', 'Hades', 'Celeste', 'BMC4 · Better MC (1.20.1 Forge)', 'Habbercraft (26.3 Fabric)', 'Treasure Arcade · Windows', 'Desktop', 'Steam Big Picture'];
  const APPS = {
    [H[0].uuid]: names.map((n, i) => ({ id: 100 + i, name: n, hdr: false })),
    [H[2].uuid]: [{ id: 5, name: 'Heather', hdr: false }, { id: 6, name: 'Pitfall · Atari', hdr: false }],
  };
  const sent = (window.__sent = []);
  const post = (t, d, ms) => setTimeout(() => window.RG && window.RG.ev(t, d), ms || 0);
  window.RaspiNative = {
    version: () => '0.1.0-preview', reveal() {}, haptic() {},
    hosts: () => JSON.stringify(location.search.includes('nohosts') ? [] : H),
    apps: u => JSON.stringify(APPS[u] || []),
    add(a) { sent.push(['add', a]); post('add', { ok: !/bad/.test(a), msg: /bad/.test(a) ? 'unreachable' : 'ok', input: a }, 400); },
    remove(u) { sent.push(['remove', u]); },
    pair(u) { sent.push(['pair', u]); post('pin', { uuid: u, pin: '4821' }, 300); },
    unpair(u) { sent.push(['unpair', u]); }, wake(u) { sent.push(['wake', u]); post('wake', { uuid: u, ok: true, msg: 'sent' }, 200); },
    launch(u, id, n, h) { sent.push(['launch', u, id, n, h]); }, quit(u) { sent.push(['quit', u]); post('quit', { uuid: u, ok: true, msg: 'done' }, 200); },
    streamSettings() { sent.push(['streamSettings']); }, classic() { sent.push(['classic']); }, checkUpdate() { sent.push(['checkUpdate']); }, openUrl(u) { sent.push(['openUrl', u]); },
  };
  // ?do=<código>: ejecuta algo tras cargar (abrir una hoja, pulsar algo) para capturar esa pantalla
  const q = new URLSearchParams(location.search);
  if (q.get('do')) window.addEventListener('load', () => setTimeout(() => { try { (0, eval)(q.get('do')); } catch (e) { console.error(e); } }, 900));
  if (q.has('flows')) window.addEventListener('load', () => { const sc = document.createElement('script'); sc.src = '/__flows.js'; document.body.appendChild(sc); });
  // insets de un móvil con muesca y barra de gestos
  document.documentElement.style.setProperty('--sat', '28px'); document.documentElement.style.setProperty('--sab', '16px');
})();
