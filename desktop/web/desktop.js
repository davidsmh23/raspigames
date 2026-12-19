/* RaspiGames de escritorio: capa SOLO para la app de PC (la inyecta desktop/main.js después de los scripts de la web;
 * la APK no la carga y ningún fichero de la web cambia por ella).
 *  - marca la página con html.dsk-app y cada .page con data-route (para desktop.css)
 *  - textos: «móvil» → «ordenador», «Toca» → «Haz clic»…
 *  - Ajustes: sección «Ordenador» (tamaño de la interfaz, pantalla completa, minimizar al jugar); fuera los widgets
 *  - Streaming: resoluciones de PC y ultrapanorámicas, 144/165/240 fps, modo de ventana, decodificador, teclas del sistema…;
 *    fuera lo que solo tiene sentido en el móvil (controles en pantalla, vibrar, trackpad táctil, imagen en imagen)
 *  - navegación con teclado y mando (flechas/cruceta, Enter/A, Esc/B), botón «atrás» del ratón y flechas en los carruseles */
'use strict';
(function () {
  const N = window.RaspiNative;
  if (!N || !N.dskInfo) return;   // solo dentro de la app de escritorio
  const root = document.documentElement;
  root.classList.add('dsk-app');
  root.dataset.platform = (window.RaspiDesktop && window.RaspiDesktop.platform) || '';
  const T = (es, en) => (typeof LANG !== 'undefined' && LANG === 'en' ? en : es);   // textos de esta capa en el idioma de la app
  const info = () => { try { return JSON.parse(N.dskInfo()); } catch { return {}; } };

  /* ------------------------------------------------------------ data-route en cada página */
  const tagPage = el => { const h = el && el._pg && el._pg.hash; if (h) el.dataset.route = h.split('/')[1] || 'home'; };
  const stackEl = document.getElementById('stack');
  if (stackEl) {
    stackEl.querySelectorAll('.page').forEach(tagPage);
    new MutationObserver(ms => { for (const m of ms) for (const n of m.addedNodes) if (n.nodeType === 1 && n.classList.contains('page')) tagPage(n); }).observe(stackEl, { childList: true });
  }

  /* ------------------------------------------------------------ textos pensados para el móvil */
  const REPL = [
    [/\bmóviles\b/g, 'ordenadores'], [/Móviles/g, 'Ordenadores'], [/móvil/g, 'ordenador'], [/Móvil/g, 'Ordenador'],
    [/\bToca\b/g, 'Haz clic'], [/\btoca\b/g, 'haz clic'], [/\bTocar\b/g, 'Hacer clic'], [/\bpulsa\b/g, 'haz clic'], [/\bPulsa\b/g, 'Haz clic'],
    [/\bphones\b/g, 'computers'], [/\bphone\b/g, 'computer'], [/\bPhone\b/g, 'Computer'], [/\bTap\b/g, 'Click'], [/\btap\b/g, 'click'],
  ];
  const fixText = s => { let o = s; for (const [re, to] of REPL) o = o.replace(re, to); return o; };
  const NEEDS = /móvil|Móvil|\bToca\b|\btoca\b|\bTocar\b|\bpulsa\b|\bPulsa\b|phone|Phone|\bTap\b|\btap\b/;
  const SKIP = 'input, textarea, .g-card b, .g-title, .e-title, .d-desc, .pin-code, code, [data-notr-dsk]';
  function fixTree(n) {
    if (n.nodeType === 3) { if (NEEDS.test(n.data) && !(n.parentElement && n.parentElement.closest(SKIP))) { const t = fixText(n.data); if (t !== n.data) n.data = t; } return; }
    if (n.nodeType !== 1 || n.matches(SKIP)) return;
    if (n.placeholder && NEEDS.test(n.placeholder)) n.placeholder = fixText(n.placeholder);
    const w = document.createTreeWalker(n, NodeFilter.SHOW_TEXT);
    for (let t = w.nextNode(); t; t = w.nextNode()) if (NEEDS.test(t.data) && !(t.parentElement && t.parentElement.closest(SKIP))) { const x = fixText(t.data); if (x !== t.data) t.data = x; }
  }
  fixTree(document.body);
  new MutationObserver(ms => { for (const m of ms) { if (m.type === 'characterData') fixTree(m.target); else m.addedNodes.forEach(fixTree); } })
    .observe(document.body, { childList: true, subtree: true, characterData: true });

  /* ------------------------------------------------------------ opciones de streaming de PC */
  try {
    SOPT.list_resolution.splice(0, SOPT.list_resolution.length,
      ['1280x720', '720p'], ['1600x900', '900p'], ['1920x1080', '1080p (Full HD)'], ['2560x1440', '1440p (QHD)'], ['3840x2160', '2160p (4K)'],
      ['2560x1080', T('2560×1080 (ultrapanorámica 21:9)', '2560×1080 (ultrawide 21:9)')], ['3440x1440', T('3440×1440 (ultrapanorámica 21:9)', '3440×1440 (ultrawide 21:9)')], ['3840x1600', T('3840×1600 (ultrapanorámica 24:10)', '3840×1600 (ultrawide 24:10)')],
      ['5120x1440', T('5120×1440 (super ultrapanorámica 32:9)', '5120×1440 (super ultrawide 32:9)')], ['5120x2160', T('5120×2160 (5K ultrapanorámica)', '5120×2160 (5K ultrawide)')],
      ['Native', T('La de tu pantalla', 'Your screen’s')]);
    SOPT.list_fps.splice(0, SOPT.list_fps.length, ['30', '30 fps'], ['60', '60 fps'], ['90', '90 fps'], ['120', '120 fps'], ['144', '144 fps'], ['165', '165 fps'], ['240', '240 fps']);
    Object.assign(SOPT, {
      display_mode: [['embedded', T('Dentro de la ventana de RaspiGames', 'Inside the RaspiGames window')], ['fullscreen', T('Pantalla completa exclusiva (cambia la resolución)', 'Exclusive full screen (changes resolution)')], ['borderless', T('Ventana sin bordes (pantalla completa)', 'Borderless window (full screen)')], ['windowed', T('En una ventana', 'Windowed')]],
      video_decoder: [['auto', T('Automático', 'Automatic')], ['hardware', T('Por hardware (GPU)', 'Hardware (GPU)')], ['software', T('Por software (CPU)', 'Software (CPU)')]],
      capture_system_keys: [['fullscreen', T('Solo en pantalla completa', 'Only in full screen')], ['always', T('Siempre', 'Always')], ['never', T('Nunca', 'Never')]],
    });
  } catch { /* la web cambió: se queda con sus opciones */ }
  const DPICK_T = { display_mode: T('Ventana del juego', 'Game window'), video_decoder: T('Decodificador de vídeo', 'Video decoder'), capture_system_keys: T('Atajos del sistema (Alt+Tab, Windows…)', 'System shortcuts (Alt+Tab, Windows key…)') };
  const MOBILE_ONLY = ['checkbox_show_onscreen_controls', 'checkbox_vibrate_fallback', 'checkbox_touchscreen_trackpad', 'checkbox_enable_pip', 'checkbox_stretch_video', 'checkbox_unlock_fps'];

  const rerender = view => { const pg = view._page; if (!pg) return; const y = pg.el.scrollTop; Promise.resolve(renderPage(pg)).then(() => { pg.el.scrollTop = y; }); };
  const findSection = (view, title) => [...view.querySelectorAll('.set-h')].find(h => h.textContent.trim().toLowerCase() === String(title).toLowerCase());
  const afterSection = h => { let n = h.nextElementSibling; if (n && n.classList.contains('group')) { const f = n.nextElementSibling; if (f && f.classList.contains('set-foot')) n = f; } return n; };

  if (typeof vStreaming === 'function') {
    const orig = vStreaming;
    vStreaming = function (a, b, view) {   // eslint-disable-line no-global-assign
      const r = orig.apply(this, arguments);
      try {
        for (const k of MOBILE_ONLY) view.querySelector(`[data-a="sw:${k}"]`)?.remove();
        view.querySelectorAll('.group').forEach(g => { if (!g.children.length) { const h = g.previousElementSibling, f = g.nextElementSibling; if (f?.classList.contains('set-foot')) f.remove(); if (h?.classList.contains('set-h')) h.remove(); g.remove(); } });
        const P = sPrefs(), on = k => !!P[k];
        const pk = (k, ic, label, sub = '') => row('dpick:' + k, ic, label, meta(esc(sName(k, P[k]))) + chev, '', sub);
        const sr = (k, ic, label, sub = '') => row('sw:' + k, ic, label, sw(on(k)), '', sub);
        const html = sec(T('Ordenador', 'Computer'),
          pk('display_mode', 'screen', T('Ventana del juego', 'Game window')) +
          pk('video_decoder', 'chip', T('Decodificador de vídeo', 'Video decoder'), T('Automático usa la tarjeta gráfica si puede', 'Automatic uses the graphics card when it can')) +
          pk('capture_system_keys', 'pad', T('Atajos del sistema', 'System shortcuts'), T('Alt+Tab, tecla Windows… van al juego en vez de a este ordenador', 'Alt+Tab, Windows key… go to the game instead of this computer')) +
          sr('checkbox_mute_on_focus_loss', 'sound', T('Silenciar al cambiar de ventana', 'Mute when switching windows'), T('Con la partida dentro de la ventana, el sonido puede no volver al regresar', 'With the game inside the window, sound may not come back when you return')) +
          sr('checkbox_background_gamepad', 'pad', T('Mando aunque la ventana no esté activa', 'Controller works in the background')) +
          sr('checkbox_keep_awake', 'screen', T('No apagar la pantalla mientras juegas', 'Keep the display awake while playing')) +
          sr('checkbox_absolute_mouse', 'monitor', T('Ratón para escritorio remoto', 'Remote desktop mouse'), T('El puntero va donde está el tuyo; para juegos, mejor apagado', 'The pointer follows yours; turn it off for games')),
          T('Durante el juego: Ctrl+Alt+Mayús+Q sale de la partida, Ctrl+Alt+Mayús+Z suelta el ratón y Ctrl+Alt+Mayús+S muestra las estadísticas.', 'While playing: Ctrl+Alt+Shift+Q leaves the session, Ctrl+Alt+Shift+Z releases the mouse and Ctrl+Alt+Shift+S shows the stats.'));
        const tail = view.lastElementChild;
        if (tail && !tail.className && /height/.test(tail.getAttribute('style') || '')) tail.insertAdjacentHTML('beforebegin', html); else view.insertAdjacentHTML('beforeend', html);
        if (!view._dskWired) {
          view._dskWired = true;
          view.addEventListener('click', e => {
            const b = e.target.closest('[data-a^="dpick:"]'); if (!b) return;
            const k = b.dataset.a.slice(6), cur = sPrefs()[k];
            choose(DPICK_T[k] || k, SOPT[k], cur, v => { setPref(k, v); rerender(view); });
          });
        }
      } catch (e) { console.error(e); }
      return r;
    };
  }

  /* ------------------------------------------------------------ vibración: lo que vio moonlight-qt en la última partida + prueba local */
  function padRow(d) {
    const lp = d.lastPads; if (!lp || !lp.pads || !lp.pads.length) return '';
    const p = lp.pads[lp.pads.length - 1];
    const v = p.rumble ? T('admite vibración', 'supports vibration') : T('SIN vibración en este ordenador', 'NO vibration on this computer');
    const sub = p.rumble ? T('Si no vibra en el juego, el juego o el equipo no la están enviando', 'If it does not vibrate in a game, the game or the host is not sending it')
      : T('Windows no deja hacerlo vibrar así conectado: prueba por cable USB o con el adaptador inalámbrico de Xbox, o actualiza el mando con la app Accesorios de Xbox', 'Windows cannot make it vibrate this way: try a USB cable or the Xbox Wireless Adapter, or update the controller with the Xbox Accessories app');
    return row('dsk:padinfo', 'controller', T('Mando de la última partida', 'Controller in the last game'), meta(esc(`${p.name} · ${v}`)), '', sub);
  }
  async function testRumble() {
    const pads = [...(navigator.getGamepads ? navigator.getGamepads() : [])].filter(Boolean);
    if (!pads.length) { toast(T('No se ve ningún mando: pulsa un botón del mando y vuelve a probar', 'No controller found: press a controller button and try again'), 'alert', 3600); return; }
    let ok = 0;
    for (const g of pads) {
      const va = g.vibrationActuator;
      if (!va) continue;
      try { await va.playEffect(va.type || 'dual-rumble', { duration: 1000, strongMagnitude: 1, weakMagnitude: 1 }); ok++; } catch { /* */ }
    }
    toast(ok ? T('Vibración enviada al mando. Si no lo has notado, el fallo está en Windows o en el mando, no en el juego', 'Vibration sent. If you did not feel it, the problem is in Windows or the controller, not the game')
      : T('Este mando no admite vibración en este ordenador así conectado', 'This controller does not support vibration on this computer as connected'), ok ? 'controller' : 'alert', 5200);
  }

  /* ------------------------------------------------------------ Ajustes: sección «Ordenador» */
  const ZOOMS = [['auto', T('Automático (según la pantalla)', 'Automatic (by screen)')], ['0.9', '90 %'], ['1', '100 %'], ['1.1', '110 %'], ['1.25', '125 %'], ['1.5', '150 %'], ['1.75', '175 %'], ['2', '200 %']];
  const zoomName = d => d.zoom === 'auto' ? `${T('Automático', 'Automatic')} · ${Math.round((d.zoomNow || 1) * 100)} %` : `${Math.round(+d.zoom * 100)} %`;
  if (typeof vSettings === 'function') {
    const orig = vSettings;
    vSettings = function (a, b, view) {   // eslint-disable-line no-global-assign
      const r = orig.apply(this, arguments);
      try {
        view.querySelector('[data-a="widgets"]')?.remove();
        view.querySelector('[data-a$="/raspigames/#pc"]')?.remove();   // «RaspiGames para PC»: ya estás en ella
        const d = info();
        const html = sec(T('Ordenador', 'Computer'),
          row('dsk:zoom', 'screen', T('Tamaño de la interfaz', 'Interface size'), meta(esc(zoomName(d))) + chev, '', T('También con Ctrl + y Ctrl − (Ctrl 0 vuelve a automático)', 'Also Ctrl + and Ctrl − (Ctrl 0 goes back to automatic)')) +
          row('dsk:fullscreen', 'monitor', T('Pantalla completa', 'Full screen'), sw(!!d.fullscreenNow), '', T('F11 · para la tele o un monitor grande', 'F11 · for the TV or a big monitor')) +
          row('dsk:minimize', 'controller', T('Minimizar RaspiGames al jugar', 'Minimise RaspiGames while playing'), sw(d.minimize !== false)) +
          row('dsk:folder', 'folder', T('Carpeta de datos', 'Data folder'), chev, '', T('Equipos emparejados, ajustes y caché de imágenes', 'Paired PCs, settings and image cache')) +
          padRow(d) +
          row('dsk:rumble', 'controller', T('Probar vibración del mando', 'Test controller vibration'), chev, '', T('Pulsa un botón del mando y luego aquí: debería vibrar 1 segundo', 'Press a controller button, then here: it should vibrate for 1 second')) +
          (d.moonlight ? '' : row('dsk:nomoon', 'alert', T('Falta el motor de streaming', 'Streaming engine missing'), '', '', T('No se encuentra moonlight-qt: vuelve a instalar RaspiGames', 'moonlight-qt not found: reinstall RaspiGames'))),
          T('En pantallas grandes (1440p, 4K, ultrapanorámicas o la tele) la interfaz crece sola para que se lea bien desde lejos.', 'On big screens (1440p, 4K, ultrawide or a TV) the interface grows by itself so it reads well from a distance.'));
        const h = findSection(view, tr('Streaming')) || findSection(view, 'Streaming');
        const at = h ? afterSection(h) : null;
        if (at) at.insertAdjacentHTML('afterend', html); else view.insertAdjacentHTML('afterbegin', html);
        const moonRow = [...view.querySelectorAll('[data-a^="url:https://github.com/moonlight-stream/moonlight-android"]')][0];
        if (moonRow) moonRow.dataset.a = 'url:https://github.com/moonlight-stream/moonlight-qt';
        if (!view._dskWired) {
          view._dskWired = true;
          view.addEventListener('click', e => {
            const b = e.target.closest('[data-a^="dsk:"]'); if (!b) return;
            const k = b.dataset.a.slice(4);
            if (k === 'zoom') { const d2 = info(); choose(T('Tamaño de la interfaz', 'Interface size'), ZOOMS, String(d2.zoom), v => { N.dskSet('zoom', v); setTimeout(() => rerender(view), 120); }); }
            else if (k === 'fullscreen') { N.dskFullscreen(); setTimeout(() => rerender(view), 400); }
            else if (k === 'minimize') { const d2 = info(); N.dskSet('minimize', String(d2.minimize === false)); rerender(view); }
            else if (k === 'folder') N.dskOpenFolder();
            else if (k === 'rumble') testRumble();
          });
        }
      } catch (e) { console.error(e); }
      return r;
    };
  }
  /* ------------------------------------------------------------ partida DENTRO de la ventana (main.js mete ahí la ventana de moonlight-qt en Windows)
     Arriba queda esta barra (46 px de CSS, los mismos que reserva main.js) con el juego y los botones; debajo, el vídeo. */
  const sbar = document.createElement('div'); sbar.id = 'dsk-sbar'; sbar.hidden = true;
  const sback = document.createElement('div'); sback.id = 'dsk-sback'; sback.hidden = true;
  document.body.append(sback, sbar);
  let SINFO = null;
  function renderBar(d) {
    SINFO = d;
    const on = !!(d && d.on);
    root.classList.toggle('dsk-streaming', on);
    sbar.hidden = sback.hidden = !on;
    if (!on) return;
    const h = typeof HOSTS !== 'undefined' && HOSTS.get(d.uuid);
    sbar.innerHTML = `<i class="run-dot"></i><b>${esc(d.name || '')}</b><small>${esc(h ? hostName(h) : '')}${d.inside && !d.local ? ' · ' + T('Ctrl+Alt+Mayús+Z suelta el ratón', 'Ctrl+Alt+Shift+Z releases the mouse') : ''}</small><span class="sp"></span>
      <button data-x="full">${I('screen')}<span>${T('Pantalla completa', 'Full screen')}</span></button>
      ${d.local ? '' : `<button data-x="end">${I('chevL')}<span>${T('Salir de la partida', 'Leave session')}</span></button>`}
      <button data-x="quit" class="danger">${I('stop')}<span>${T('Cerrar el juego', 'Close game')}</span></button>`;
    sback.innerHTML = d.inside
      ? (d.local ? (d.ready ? '' : `<div><span class="spinner"></span><p>${T('Abriendo el juego…', 'Opening the game…')}</p></div>`) : `<div><span class="spinner"></span><p>${T('Conectando con el equipo…', 'Connecting to your PC…')}</p></div>`)
      : `<div>${I('screen')}<p>${T('El juego se ve en su propia ventana.', 'The game is showing in its own window.')}</p><small>${T('Para tenerlo dentro de RaspiGames hace falta Windows. Ciérralo con los botones de arriba o con Ctrl+Alt+Mayús+Q.', 'Showing it inside RaspiGames needs Windows. Close it with the buttons above or Ctrl+Alt+Shift+Q.')}</small></div>`;
  }
  sbar.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b || !SINFO) return;
    if (b.dataset.x === 'full') { N.dskFullscreen(); setTimeout(() => N.dskStreamFocus(), 300); }
    else if (b.dataset.x === 'end') N.dskStreamEnd();
    else if (b.dataset.x === 'quit') {
      if (!b.classList.contains('armed')) { b.classList.add('armed'); b.querySelector('span').textContent = T('¿Seguro? Pulsa otra vez', 'Sure? Click again'); setTimeout(() => { if (b.isConnected) { b.classList.remove('armed'); b.querySelector('span').textContent = T('Cerrar el juego', 'Close game'); } }, 3500); return; }
      const u = SINFO.uuid; N.dskStreamEnd(); setTimeout(() => { try { N.quit(u); } catch { /* */ } }, 1200);
    }
  });
  sback.addEventListener('click', () => N.dskStreamFocus());
  try { HANDLERS.dskstream = renderBar; renderBar(JSON.parse(N.dskStream() || '{}')); } catch { /* */ }

  /* ------------------------------------------------------------ actualizaciones (main.js mira las Releases de GitHub al abrir y cada 6 h) */
  const mb = n => n ? ` · ${(n / 1048576).toFixed(0)} MB` : '';
  try {
    HANDLERS.dskupdate = d => {
      if (d.error) return toast(T('No se pudo comprobar: ', 'Could not check: ') + d.error, 'alert', 3200);
      if (d.none) return toast(T(`Tienes la última versión (${d.version})`, `You have the latest version (${d.version})`), 'check', 2600);
      const kind = { setup: T('el instalador', 'the installer'), portable: T('el .exe portátil', 'the portable .exe'), appimage: 'la AppImage', targz: 'el .tar.gz' }[d.variant] || '';
      // d.auto: la app se actualiza sola en su sitio (descarga, comprueba y se reinicia); si no puede (carpeta sin permiso de escritura), descarga a mano
      const how = d.auto ? T('Se descarga y se instala sola encima de esta; RaspiGames se reinicia.', 'It downloads and installs itself over this one; RaspiGames restarts.')
        : d.variant === 'setup' ? T('Ábrelo y se instala encima de esta versión.', 'Open it and it installs over this version.')
        : d.variant === 'portable' ? T('Sustituye tu .exe por el nuevo.', 'Replace your .exe with the new one.')
        : d.variant === 'appimage' ? T('Sustituye tu AppImage por la nueva (y dale permiso de ejecución).', 'Replace your AppImage with the new one (and make it executable).')
        : T('Descomprímelo encima de la carpeta actual.', 'Extract it over the current folder.');
      openSheet(`<div class="sgroup"><div class="s-head"><span class="avatar">${I('bolt')}</span><span class="r-text dsk-upd"><b>${T('Hay una versión nueva', 'A new version is available')} · ${esc(d.version)}</b><small>${T('Tienes la', 'You have')} ${esc(d.current)}. ${esc(how)}</small></span></div>
        ${d.auto ? item('upd', 'bolt', T('Actualizar ahora', 'Update now'), `<span class="meta">${mb(d.size).replace(/^ · /, '')}</span>`) : item('dl', 'bolt', T('Descargar', 'Download'), `<span class="meta">${esc(kind)}${mb(d.size)}</span>`)}
        ${item('page', 'info', T('Ver las novedades', 'What’s new'), '<span class="meta">GitHub</span>')}
        ${item('skip', 'close', T('Saltar esta versión', 'Skip this version'))}</div>` + cancelGroup(), a => {
        if (a === 'upd') { closeSheet(); N.dskUpdate(); }
        else if (a === 'dl') { closeSheet(); N.openUrl(d.download); toast(T('Descargando en tu navegador…', 'Downloading in your browser…'), 'bolt', 3000); }
        else if (a === 'page') { closeSheet(); N.openUrl(d.page); }
        else if (a === 'skip') { closeSheet(); N.dskSet('skip', d.version); }
      });
    };
    let lastPct = -1;
    HANDLERS.dskupdprog = d => {   // progreso de «Actualizar ahora» (main.js installUpdate)
      if (d.error) { lastPct = -1; return toast(T('No se pudo actualizar: ', 'Could not update: ') + d.error, 'alert', 4200); }
      if (d.stage === 'install') return toast(T(`Instalando la ${d.version}… RaspiGames se reinicia`, `Installing ${d.version}… RaspiGames will restart`), 'bolt', 8000);
      const pct = Math.floor((d.p || 0) * 100 / 5) * 5;
      if (pct !== lastPct) { lastPct = pct; toast(T(`Descargando la ${d.version}… ${pct} %`, `Downloading ${d.version}… ${pct}%`), 'bolt', 2500); }
    };
  } catch { /* */ }

  try { HANDLERS.dsk = () => { const pg = topPage(); if (pg && /^#\/settings/.test(pg.hash)) refreshPage(pg); }; } catch { /* */ }

  /* ------------------------------------------------------------ ruleta en la barra lateral (en PC no va en el Inicio) */
  try {
    const rail = document.querySelector('.rail');
    if (rail && typeof wheelSvg === 'function' && typeof surpriseSheet === 'function') {
      const r = document.createElement('button');
      r.className = 'dsk-roul';
      r.innerHTML = `<span class="m-roul-art" aria-hidden="true">${wheelSvg('dskw')}</span><span><small>${T('Ruleta', 'Roulette')}</small><b>${T('¿No sabes a qué jugar?', 'Not sure what to play?')}</b><span class="m-roul-go">${I('dice')}<span>${T('Girar', 'Spin')}</span></span></span>`;
      r.addEventListener('click', () => { if (typeof games === 'function' && !games().length) return toast(T('Aún no hay juegos', 'No games yet'), 'controller'); surpriseSheet(); });
      rail.append(r);
    }
  } catch (e) { console.error(e); }

  /* ------------------------------------------------------------ carruseles: fundido en el borde por donde siguen (en vez de cortarse en seco) */
  const SCROLLERS = '.hscroll, .e-snap, .e-row, .e-chart, .e-flow';
  function fades(root0) {
    for (const el of (root0 || document).querySelectorAll(SCROLLERS)) {
      const more = el.scrollWidth > el.clientWidth + 4;
      el.classList.toggle('dsk-fl', more && el.scrollLeft > 4);
      el.classList.toggle('dsk-fr', more && el.scrollLeft + el.clientWidth < el.scrollWidth - 4);
    }
  }
  let fadeT = 0;
  const fadesSoon = () => { if (!fadeT) fadeT = requestAnimationFrame(() => { fadeT = 0; const pg = typeof topPage === 'function' && topPage(); fades(pg ? pg.el : document); }); };
  document.addEventListener('scroll', e => { if (e.target.matches && e.target.matches(SCROLLERS)) fadesSoon(); }, true);
  addEventListener('resize', fadesSoon);
  if (stackEl) new MutationObserver(fadesSoon).observe(stackEl, { childList: true, subtree: true });

  /* ------------------------------------------------------------ ficha del juego en PC: carátula al lado y fondo panorámico de calidad
     El fondo de la APK está pensado para un móvil en vertical (póster o captura pequeña ampliada): en una pantalla ancha se veía borroso.
     Aquí: la imagen «hero» oficial de Steam (3840 px) si existe; si no, la «hero» de SteamGridDB (1920 px, con la clave del usuario);
     si no, la carátula desenfocada como ambiente (y la carátula nítida a la izquierda). */
  const HERO = (() => { try { return JSON.parse(localStorage.getItem('rgdsk:hero') || '{}'); } catch { return {}; } })();
  const saveHero = () => { try { localStorage.setItem('rgdsk:hero', JSON.stringify(HERO)); } catch { /* */ } };
  async function sgdbHero(g) {
    const a = typeof artOf === 'function' && artOf(g);
    if (!a || !a.id || !hasSgdbKey()) return '';
    const c = HERO[g.key];
    if (c && Date.now() - c.t < (c.u ? 30 : 3) * 864e5) return c.u;
    let u = '';
    try {
      const r = await sgdbGet(`/heroes/game/${a.id}?nsfw=false&humor=false&types=static`);
      const j = r.status === 200 ? JSON.parse(r.text) : null;
      const list = (j && Array.isArray(j.data) ? j.data : []).filter(x => x && /^https:\/\/[a-z0-9.-]*steamgriddb\.com\//i.test(x.url || ''));
      list.sort((x, y) => (y.width || 0) - (x.width || 0) || (y.score || 0) - (x.score || 0));
      u = list[0] ? list[0].url : '';
    } catch { /* */ }
    HERO[g.key] = { u, t: Date.now() }; saveHero();
    return u;
  }
  function decorateGame(view, key) {
    const wrap = view.querySelector('.d-wrap'), g = key && typeof LIB !== 'undefined' && LIB.get(key);
    if (!wrap || !g) return;
    const { u } = coverSrc(g);
    let cv = wrap.querySelector(':scope > .dsk-cover');
    if (!cv) { cv = document.createElement('div'); cv.className = 'dsk-cover'; wrap.prepend(cv); }
    if (cv.dataset.u !== u) { cv.dataset.u = u || ''; cv.innerHTML = u ? `<img src="${u}" alt="" decoding="async">` : art(g); }
    const m = metaOf(g), bg = wrap.querySelector('.m-hero-bg');
    const setHero = src => {
      if (!bg) return;
      let im = bg.querySelector('img.dsk-hero');
      if (!im) { im = document.createElement('img'); im.className = 'dsk-hero'; im.alt = ''; im.decoding = 'async'; im.onload = () => wrap.classList.add('dsk-hero-ok'); im.onerror = () => { wrap.classList.remove('dsk-hero-ok'); }; bg.append(im); }
      if (im.getAttribute('src') !== src) { wrap.classList.remove('dsk-hero-ok'); im.src = src; } else if (im.complete && im.naturalWidth) wrap.classList.add('dsk-hero-ok');
    };
    if (m && m.hero) setHero(xi(m.hero));
    else sgdbHero(g).then(src => { if (src && wrap.isConnected) setHero(xi(src)); });
  }
  if (typeof vGame === 'function') {
    const orig = vGame;
    vGame = function (a, b, view) {   // eslint-disable-line no-global-assign
      const r = orig.apply(this, arguments);
      Promise.resolve(r).then(() => { try { decorateGame(view, a); } catch (e) { console.error(e); } });
      return r;
    };
  }

  /* ------------------------------------------------------------ menús: desplegables junto al botón que los abre
   La web abre las hojas (openSheet) igual en el móvil y aquí; en PC, si se abren con un botón pequeño (engranaje, «⋯», «Más»),
   se colocan pegadas a ese botón en vez de en mitad de la pantalla. Avisos y confirmaciones (sin botón pequeño) siguen centrados. */
  let trigger = null, triggerAt = 0;
  document.addEventListener('click', e => {
    const b = e.target.closest && e.target.closest('button, a, [data-a], [data-account]');
    if (b && !b.closest('#sheet-wrap')) { trigger = b; triggerAt = performance.now(); }
  }, true);
  const wrap = document.getElementById('sheet-wrap'), sheetEl = document.getElementById('sheet');
  function placeSheet() {
    if (!wrap || wrap.hidden || !sheetEl) return;
    const t = trigger, fresh = t && t.isConnected && performance.now() - triggerAt < 800;
    const r = fresh ? t.getBoundingClientRect() : null;
    if (!r || r.width > 170 || r.height > 70 || innerWidth < 960) { sheetEl.classList.remove('dsk-anchor'); return; }
    const W = 320, gap = 8, vh = innerHeight;
    const right = r.left + r.width / 2 > innerWidth / 2;   // botón a la derecha: el menú se alinea por la derecha
    const x = Math.max(12, Math.min(innerWidth - W - 12, right ? r.right - W : r.left));
    const below = vh - r.bottom > Math.min(420, r.top);   // abajo si cabe (o si hay más sitio abajo que arriba)
    const y = below ? r.bottom + gap : null;
    sheetEl.style.setProperty('--ax', x + 'px');
    sheetEl.style.setProperty('--aox', right ? 'right' : 'left');
    sheetEl.style.setProperty('--aoy', below ? 'top' : 'bottom');
    if (below) { sheetEl.style.setProperty('--ay', y + 'px'); sheetEl.style.setProperty('--amh', (vh - y - 16) + 'px'); }
    else {
      sheetEl.style.setProperty('--amh', (r.top - gap - 16) + 'px');
      sheetEl.classList.add('dsk-anchor');
      const h = Math.min(sheetEl.scrollHeight, r.top - gap - 16);
      sheetEl.style.setProperty('--ay', (r.top - gap - h) + 'px');
    }
    sheetEl.classList.add('dsk-anchor');
  }
  if (wrap) new MutationObserver(() => { if (!wrap.hidden) placeSheet(); }).observe(wrap, { attributes: true, attributeFilter: ['hidden'] });
  if (sheetEl) new MutationObserver(() => { if (wrap && !wrap.hidden && !wrap.classList.contains('closing')) placeSheet(); }).observe(sheetEl, { childList: true });

  /* ------------------------------------------------------------ atrás: botón del ratón, Alt+←, Retroceso */
  const back = () => { if (typeof overlays !== 'undefined' && overlays.length) return history.back(); if (history.length > 1) history.back(); };
  window.addEventListener('mouseup', e => { if (e.button === 3) { e.preventDefault(); back(); } });
  window.addEventListener('keydown', e => {
    if (e.altKey && e.key === 'ArrowLeft') { e.preventDefault(); back(); }
    else if (e.key === 'Backspace' && !e.target.closest('input, textarea')) { e.preventDefault(); back(); }
  });

  /* ------------------------------------------------------------ flechas en los carruseles */
  const svg = d => `<svg viewBox="0 0 24 24"><path d="${d}"/></svg>`;
  const L = document.createElement('button'), R = document.createElement('button');
  L.className = R.className = 'dsk-arrow'; L.innerHTML = svg('m15 5-7 7 7 7'); R.innerHTML = svg('m9 5 7 7-7 7');
  L.setAttribute('aria-label', 'Anterior'); R.setAttribute('aria-label', 'Siguiente'); L.tabIndex = R.tabIndex = -1;
  document.body.append(L, R);
  let cur = null;
  const scrollers = () => '.hscroll, .e-chart, .e-flow, .e-track';
  function place() {
    if (!cur || !cur.isConnected) { L.classList.remove('on'); R.classList.remove('on'); return; }
    const r = cur.getBoundingClientRect(), y = r.top + r.height * 0.42;
    L.style.left = (r.left + 8) + 'px'; R.style.left = (r.right - 52) + 'px'; L.style.top = R.style.top = y + 'px';
    L.classList.toggle('on', cur.scrollLeft > 4);
    R.classList.toggle('on', cur.scrollLeft + cur.clientWidth < cur.scrollWidth - 4);
  }
  document.addEventListener('mouseover', e => {
    if (e.target === L || e.target === R || L.contains(e.target) || R.contains(e.target)) return;
    const s = e.target.closest(scrollers());
    const ok = s && s.scrollWidth > s.clientWidth + 8 ? s : null;
    if (ok !== cur) { if (cur) cur.removeEventListener('scroll', place); cur = ok; if (cur) cur.addEventListener('scroll', place, { passive: true }); }
    place();
  });
  document.addEventListener('scroll', e => { if (e.target !== cur) { if (cur) cur.removeEventListener('scroll', place); cur = null; } place(); }, true);
  const by = dir => { if (!cur) return; cur.scrollBy({ left: dir * cur.clientWidth * 0.85, behavior: 'smooth' }); };
  L.addEventListener('click', e => { e.stopPropagation(); by(-1); });
  R.addEventListener('click', e => { e.stopPropagation(); by(1); });

  /* ------------------------------------------------------------ teclado y mando: foco espacial */
  const FOCUSABLE = 'a[href], button:not([disabled]), [data-a], input, .g-card, [tabindex]:not([tabindex="-1"])';
  let focusEl = null;
  const visible = el => {
    if (!el.isConnected || el.closest('[hidden], .off, .dsk-arrow')) return false;
    const r = el.getBoundingClientRect();
    if (r.width < 4 || r.height < 4) return false;
    return r.bottom > 0 && r.right > 0 && r.top < innerHeight && r.left < innerWidth && getComputedStyle(el).visibility !== 'hidden';
  };
  const scope = () => {
    const sh = document.getElementById('sheet-wrap');
    if (sh && !sh.hidden) return sh;
    const top = typeof topPage === 'function' && topPage();
    return [top && top.el, document.querySelector('.rail')].filter(Boolean);
  };
  function candidates() {
    const s = scope(), list = [];
    for (const r of Array.isArray(s) ? s : [s]) for (const el of r.querySelectorAll(FOCUSABLE)) {
      if (el.closest('.g-card') && el.closest('.g-card') !== el) continue;   // la tarjeta entera, no sus partes
      if (visible(el)) list.push(el);
    }
    return list;
  }
  function setFocus(el) {
    if (focusEl) focusEl.classList.remove('dsk-focus');
    focusEl = el;
    if (!el) return;
    el.classList.add('dsk-focus');
    if (!el.hasAttribute('tabindex') && !/^(A|BUTTON|INPUT)$/.test(el.tagName)) el.tabIndex = -1;
    try { el.focus({ preventScroll: true }); } catch { /* */ }
    el.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: REDUCED ? 'auto' : 'smooth' });
  }
  function move(dx, dy) {
    root.classList.add('dsk-kbd');
    const list = candidates();
    if (!focusEl || !list.includes(focusEl)) {
      const top = typeof topPage === 'function' && topPage();
      return setFocus(list.find(el => top && top.el.contains(el)) || list[0] || null);
    }
    const a = focusEl.getBoundingClientRect(), ax = a.left + a.width / 2, ay = a.top + a.height / 2;
    let best = null, bestScore = Infinity;
    for (const el of list) {
      if (el === focusEl || el.contains(focusEl) || focusEl.contains(el)) continue;
      const b = el.getBoundingClientRect(), bx = b.left + b.width / 2, by2 = b.top + b.height / 2;
      const ddx = bx - ax, ddy = by2 - ay;
      const main = dx ? ddx * dx : ddy * dy;   // avance en la dirección pedida
      if (main <= 2) continue;
      const cross = dx ? Math.abs(ddy) : Math.abs(ddx);
      const overlap = dx ? Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top)) : Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left));
      const score = main + cross * (overlap > 0 ? 0.3 : 2.5);
      if (score < bestScore) { bestScore = score; best = el; }
    }
    if (best) setFocus(best);
    else if (dy) { const top = topPage && topPage(); top?.el.scrollBy({ top: dy * innerHeight * 0.6, behavior: 'smooth' }); }
  }
  const activate = () => { if (focusEl && focusEl.isConnected) { if (focusEl.tagName === 'INPUT') focusEl.focus(); else focusEl.click(); } };
  window.addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const inInput = e.target.closest && e.target.closest('input, textarea');
    const dirs = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
    if (dirs[e.key] && !(inInput && (e.key === 'ArrowLeft' || e.key === 'ArrowRight'))) { e.preventDefault(); if (inInput) e.target.blur(); move(...dirs[e.key]); }
    else if (e.key === 'Enter' && focusEl && !inInput && root.classList.contains('dsk-kbd')) { e.preventDefault(); activate(); }
    else if (e.key === 'Tab') root.classList.add('dsk-kbd');
  }, true);
  window.addEventListener('mousemove', () => { if (root.classList.contains('dsk-kbd')) { root.classList.remove('dsk-kbd'); setFocus(null); } }, { passive: true });

  // mando (API Gamepad): cruceta/stick = mover, A = entrar, B = atrás, LB/RB = pestaña anterior/siguiente, Start = Ajustes
  const held = {}; let last = 0;
  const TABS = ['home', 'collections', 'hosts', 'search'];
  function poll(t) {
    const pads = navigator.getGamepads ? [...navigator.getGamepads()].filter(Boolean) : [];
    if (pads.length && document.hasFocus()) {
      const p = pads[0], bt = i => !!(p.buttons[i] && p.buttons[i].pressed), ax = i => p.axes[i] || 0;
      const st = {
        up: bt(12) || ax(1) < -0.6, down: bt(13) || ax(1) > 0.6, left: bt(14) || ax(0) < -0.6, right: bt(15) || ax(0) > 0.6,
        a: bt(0), b: bt(1), lb: bt(4), rb: bt(5), start: bt(9),
      };
      for (const [k, on] of Object.entries(st)) {
        const was = held[k];
        const rep = on && was && t - was > 420 && t - last > 110 && ['up', 'down', 'left', 'right'].includes(k);
        if (on && (!was || rep)) {
          if (!was) held[k] = t; last = t;
          if (k === 'up') move(0, -1); else if (k === 'down') move(0, 1); else if (k === 'left') move(-1, 0); else if (k === 'right') move(1, 0);
          else if (k === 'a') { root.classList.add('dsk-kbd'); activate(); }
          else if (k === 'b') back();
          else if (k === 'lb' || k === 'rb') { try { const i = TABS.indexOf(curTab); switchTab(TABS[(i + (k === 'rb' ? 1 : TABS.length - 1)) % TABS.length]); setFocus(null); } catch { /* */ } }
          else if (k === 'start') { try { go('#/settings'); } catch { /* */ } }
        }
        if (!on) held[k] = 0;
      }
    }
    requestAnimationFrame(poll);
  }
  addEventListener('gamepadconnected', () => { root.classList.add('dsk-kbd'); toast && toast(T('Mando conectado', 'Controller connected'), 'pad'); }, { once: false });
  requestAnimationFrame(poll);
})();
