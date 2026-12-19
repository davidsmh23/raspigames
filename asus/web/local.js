/* RaspiGames Asus: capa SOLO para la versión local (la inyecta asus/main.js después de desktop.js; ni la APK ni la app de PC la cargan).
 *  - La pestaña «Equipos» pasa a ser «Este Asus»: los juegos de este ordenador y de dónde salen (Steam, Heroic, Lutris, accesos,
 *    carpetas de ROMs con su emulador y juegos añadidos a mano).
 *  - Fuera todo lo de streaming (Ajustes → Streaming, añadir/emparejar equipos).
 *  - «Jugar» abre el juego aquí; «Terminar» lo cierra. */
'use strict';
(function () {
  const N = window.RaspiNative;
  if (!N || !N.locInfo) return;
  const root = document.documentElement;
  root.classList.add('loc-app');
  const T = (es, en) => (typeof LANG !== 'undefined' && LANG === 'en' ? en : es);
  const info = () => { try { return JSON.parse(N.locInfo()); } catch { return { sources: {}, count: {}, roms: [], manual: [], systems: {}, emus: {}, suggest: [] }; } };
  const TAB_NAME = T('Este Asus', 'This Asus');

  /* ------------------------------------------------------------ pestaña «Equipos» → «Este Asus» */
  try {
    const t = TABS.find(x => x.id === 'hosts');
    if (t) { t.label = TAB_NAME; t.icon = 'controller'; }
  } catch { /* */ }

  const SRC = [
    ['play', T('Juego remoto (Wolf)', 'Remote play (Wolf)'), T('Los mismos juegos que ven las apps en streaming: catálogo de Wolf de este equipo', 'The same games the streaming apps see: this computer’s Wolf catalog')],
    ['steam', 'Steam', T('Juegos instalados en Steam (también el Flatpak)', 'Games installed in Steam (Flatpak too)')],
    ['heroic', 'Heroic', T('Epic, GOG y Amazon instalados con Heroic', 'Epic, GOG and Amazon installed with Heroic')],
    ['lutris', 'Lutris', T('Juegos instalados en Lutris', 'Games installed in Lutris')],
    ['desktop', T('Accesos del escritorio', 'Desktop shortcuts'), T('Juegos con acceso en el menú de aplicaciones', 'Games with an entry in the app menu')],
  ];
  const sysName = (I0, k) => (I0.systems[k] && I0.systems[k].name) || k;
  const short = p => String(p || '').replace(/^\/home\/[^/]+/, '~');
  const cmdText = c => (c || []).map(a => /[\s'"]/.test(a) ? `"${a.replace(/(["\\$`])/g, '\\$1')}"` : a).join(' ');
  const emuName = c => { const a = c || []; const i = a[0] === 'flatpak' ? 2 : 0; return String(a[i] || '').split(/[/.]/).filter(Boolean).pop() || '?'; };

  function longPrompt(title, text, value, okText, cb) {
    promptDialog(title, text, value, okText, cb);
    const el = document.getElementById('ps-in');
    if (el) { el.maxLength = 1000; el.classList.add('loc-wide'); }
  }

  function vLocal(_a, _b, view) {
    setHeader(view, TAB_NAME);
    const d = info();
    const run = d.running;
    const counts = SRC.map(([k]) => d.count[k] || 0);
    let h = lt(d.name || TAB_NAME, `${plural(d.total || 0, T('juego', 'game'), T('juegos', 'games'))} · ${T('se juegan en este ordenador, sin streaming', 'played on this computer, no streaming')}`);
    if (run) {
      h += `<div class="h-list"><div class="h-card"><div class="h-top"><span class="h-ic">${I('controller')}</span><span class="h-tx"><b><i class="st-dot online"></i><span>${esc(run.name)}</span></b><small>${run.starting ? T('Abriéndose…', 'Starting…') : T('En marcha', 'Running')}</small></span></div>
        <div class="h-act"><button class="pill" data-a="loc:stop">${I('stop')}${T('Cerrar el juego', 'Close game')}</button></div></div></div>`;
    }
    h += sec(T('De dónde salen tus juegos', 'Where your games come from'),
      SRC.map(([k, name, sub], i) => row('loc:src:' + k, k === 'desktop' ? 'grid' : 'controller', esc(name) + (counts[i] ? ` <span class="loc-n">${counts[i]}</span>` : ''), sw(d.sources[k] !== false), '', esc(k === 'play' && d.need && d.need.length ? T('Para jugarlos aquí falta instalar: ', 'To play them here, install: ') + 'sudo pacman -S ' + d.need.join(' ') : sub))).join('') +
      row('loc:scan', 'swap', T('Volver a buscar juegos', 'Search for games again'), d.scanning ? meta(T('Buscando…', 'Searching…')) : chev, '', T('También con Ctrl+R. Se hace sola al abrir y cada 10 minutos', 'Also Ctrl+R. It runs by itself on start and every 10 minutes')),
      T('Si un juego sale repetido en dos sitios, se queda uno. Los que no quieras ver, ocúltalos desde su ficha.', 'If a game shows up in two places only one is kept. Hide the ones you do not want from their page.'));

    const romRows = (d.roms || []).map((r, i) => row('loc:rom:' + i, 'folder', `${esc(sysName(d, r.system))} <span class="loc-n">${r.n || 0}</span>`, meta(esc(emuName(r.cmd))) + chev, '', esc(short(r.dir)))).join('');
    const sugRows = (d.suggest || []).map((s, i) => row('loc:sug:' + i, 'plus', T('Añadir ', 'Add ') + esc(sysName(d, s.system)), meta(d.emus[s.system] ? esc(emuName(d.emus[s.system])) : T('sin emulador', 'no emulator')), '', esc(short(s.dir)))).join('');
    h += sec(T('ROMs y emuladores', 'ROMs and emulators'), romRows + sugRows + row('loc:addrom', 'plus', T('Añadir carpeta de ROMs', 'Add ROM folder'), chev, '', T('Eliges la carpeta y la consola; el emulador se busca solo', 'Pick the folder and the console; the emulator is found automatically')),
      T('Emuladores que se reconocen solos (Flatpak o instalados): Ryujinx/Eden, RPCS3, PCSX2, DuckStation, PPSSPP, Dolphin, Azahar, melonDS y RetroArch con sus núcleos. Puedes cambiar la orden de cada carpeta.', 'Emulators detected automatically (Flatpak or installed): Ryujinx/Eden, RPCS3, PCSX2, DuckStation, PPSSPP, Dolphin, Azahar, melonDS and RetroArch with its cores. You can change each folder’s command.'));

    h += sec(T('Añadidos a mano', 'Added by hand'),
      (d.manual || []).map((m, i) => row('loc:man:' + i, 'controller', esc(m.name), (m.platform ? meta(esc(m.platform)) : '') + chev, '', esc(short(cmdText(m.cmd))))).join('') +
      row('loc:addgame', 'plus', T('Añadir un juego', 'Add a game'), chev, '', T('Un ejecutable, AppImage, script, .desktop o .exe (con Wine/umu)', 'An executable, AppImage, script, .desktop or .exe (with Wine/umu)')));
    h += '<div style="height:28px"></div>';
    view.innerHTML = h;
    view._locD = d;
    if (!view._locWired) {
      view._locWired = true;
      view.addEventListener('click', e => { const b = e.target.closest('[data-a^="loc:"]'); if (b) act(view, b.dataset.a.slice(4)); });
    }
  }
  const redraw = view => { const pg = view._page; if (!pg) return; const y = pg.el.scrollTop; Promise.resolve(renderPage(pg)).then(() => { pg.el.scrollTop = y; }); };
  const redrawSoon = view => { setTimeout(() => redraw(view), 150); setTimeout(() => redraw(view), 2500); };

  function chooseSystem(d, cb) {
    choose(T('¿De qué consola son?', 'Which console are they for?'), Object.entries(d.systems).map(([k, v]) => [k, v.name + (d.emus[k] ? '' : T(' · sin emulador', ' · no emulator'))]), '', cb);
  }
  function addRom(view, dir, sys) {
    const r = N.locAddRom(dir, sys, '');
    if (r === 'ok') { toast(T('Carpeta añadida', 'Folder added'), 'check'); redrawSoon(view); return; }
    if (r === 'noemu') {
      const d = view._locD || info();
      return setTimeout(() => longPrompt(T('No encuentro un emulador', 'No emulator found'),
        T(`Instala uno para ${sysName(d, sys)} (por ejemplo desde Flathub) o escribe la orden para abrir una ROM; %ROM% es el fichero.`, `Install one for ${sysName(d, sys)} (e.g. from Flathub) or type the command to open a ROM; %ROM% is the file.`),
        'flatpak run org.libretro.RetroArch -f -L núcleo %ROM%', T('Guardar', 'Save'), v => {
          if (!v.trim()) return;
          const r2 = N.locAddRom(dir, sys, v.trim());
          toast(r2 === 'ok' ? T('Carpeta añadida', 'Folder added') : T('No se pudo añadir', 'Could not add it'), r2 === 'ok' ? 'check' : 'alert'); redrawSoon(view);
        }), 330);
    }
    toast(String(r || '').replace(/^error:/, '') || T('No se pudo añadir', 'Could not add it'), 'alert', 3200);
  }

  async function act(view, a) {
    const d = view._locD || info();
    if (a === 'stop') {
      if (await confirmDialog(T('¿Cerrar el juego?', 'Close the game?'), T('Se cierra sin guardar lo que no hayas guardado.', 'It closes without saving what you have not saved.'), T('Cerrar juego', 'Close game'))) N.quit(UUID());
      return redrawSoon(view);
    }
    if (a.startsWith('src:')) { const k = a.slice(4); N.locSource(k, String(d.sources[k] === false)); toast(T('Buscando juegos…', 'Searching for games…'), 'swap'); return redrawSoon(view); }
    if (a === 'scan') { N.locScan(); toast(T('Buscando juegos…', 'Searching for games…'), 'swap'); return redrawSoon(view); }
    if (a === 'addrom') {
      const dir = N.locPick('folder'); if (!dir) return;
      return chooseSystem(d, sys => addRom(view, dir, sys));
    }
    if (a.startsWith('sug:')) { const s = d.suggest[+a.slice(4)]; if (s) addRom(view, s.dir, s.system); return; }
    if (a.startsWith('rom:')) {
      const r = d.roms[+a.slice(4)]; if (!r) return;
      return openSheet(`<div class="sgroup"><div class="s-title">${esc(sysName(d, r.system))} · ${esc(short(r.dir))}</div>
        ${item('cmd', 'gear', T('Cambiar el emulador (orden)', 'Change the emulator (command)'), `<span class="meta">${esc(emuName(r.cmd))}</span>`)}
        ${item('open', 'folder', T('Abrir la carpeta', 'Open the folder'))}
        ${item('del', 'trash', T('Quitar esta carpeta', 'Remove this folder'))}</div>${cancelGroup()}`, x => {
        closeSheet();
        if (x === 'open') N.locOpenPath(r.dir);
        else if (x === 'del') { N.locRemoveRom(r.dir); toast(T('Carpeta quitada (no se borra nada del disco)', 'Folder removed (nothing is deleted from disk)'), 'check'); redrawSoon(view); }
        else if (x === 'cmd') setTimeout(() => longPrompt(T('Orden del emulador', 'Emulator command'), T('%ROM% es el fichero del juego', '%ROM% is the game file'), cmdText(r.cmd), T('Guardar', 'Save'), v => {
          if (v.trim() && N.locRomCmd(r.dir, v.trim())) { toast(T('Guardado', 'Saved'), 'check'); redrawSoon(view); }
        }), 330);
      });
    }
    if (a === 'addgame') {
      const f = N.locPick('file'); if (!f) return;
      const id = N.locAddGame(f, '');
      toast(id ? T('Juego añadido', 'Game added') : T('No se pudo añadir ese fichero', 'Could not add that file'), id ? 'check' : 'alert');
      return redrawSoon(view);
    }
    if (a.startsWith('man:')) {
      const m = d.manual[+a.slice(4)]; if (!m) return;
      return openSheet(`<div class="sgroup"><div class="s-title">${esc(m.name)}</div>
        ${item('name', 'gear', T('Cambiar el nombre', 'Rename'))}
        ${item('cmd', 'gear', T('Cambiar la orden', 'Change the command'))}
        ${item('plat', 'controller', T('Consola', 'Console'), `<span class="meta">${esc(m.platform || 'PC')}</span>`)}
        ${item('del', 'trash', T('Quitar de la lista', 'Remove from the list'))}</div>${cancelGroup()}`, x => {
        closeSheet();
        const save = p => { if (N.locEditGame(m.id, JSON.stringify(p))) { toast(T('Guardado', 'Saved'), 'check'); redrawSoon(view); } };
        if (x === 'name') setTimeout(() => longPrompt(T('Nombre del juego', 'Game name'), '', m.name, T('Guardar', 'Save'), v => v.trim() && save({ name: v.trim() })), 330);
        else if (x === 'cmd') setTimeout(() => longPrompt(T('Orden para abrirlo', 'Command to open it'), '', cmdText(m.cmd), T('Guardar', 'Save'), v => v.trim() && save({ cmd: v.trim() })), 330);
        else if (x === 'plat') setTimeout(() => choose(T('Consola', 'Console'), [['', 'PC'], ...Object.values(d.systems).map(s => [s.tag, s.name])], m.platform || '', v => save({ platform: v || null })), 330);
        else if (x === 'del') { N.locRemoveGame(m.id); toast(T('Quitado (no se borra nada del disco)', 'Removed (nothing is deleted from disk)'), 'check'); redrawSoon(view); }
      });
    }
  }
  const UUID = () => { try { return JSON.parse(N.hosts())[0].uuid; } catch { return ''; } };

  try { vHosts = vLocal; } catch (e) { console.error(e); }   // eslint-disable-line no-global-assign
  try {
    HANDLERS.locscan = d => { toast(d.ok ? T(`${d.n} juegos en este equipo`, `${d.n} games on this computer`) : T('No se pudo buscar: ', 'Search failed: ') + (d.msg || ''), d.ok ? 'check' : 'alert'); const pg = topPage(); if (pg && /^#\/hosts/.test(pg.hash)) refreshPage(pg); };
    // al cambiar el juego en marcha o la lista, la página «Este Asus» se repinta
    const origHosts = HANDLERS.hosts;
    HANDLERS.hosts = arr => { origHosts(arr); const pg = typeof topPage === 'function' && topPage('hosts'); if (pg && pg.body && /^#\/hosts$/.test(pg.hash)) redraw(pg.body); };
    HANDLERS.launch = d => { if (!d.ok) toast(errText(d.msg), 'alert', 3600); else if (d.msg === 'started') toast(T('Abriendo el juego…', 'Opening the game…'), 'play', 2600); };
  } catch (e) { console.error(e); }

  /* ------------------------------------------------------------ fuera lo de streaming y equipos */
  if (typeof vSettings === 'function') {
    const orig = vSettings;
    vSettings = function (a, b, view) {   // eslint-disable-line no-global-assign
      const r = orig.apply(this, arguments);
      try {
        const st = view.querySelector('[data-a="stream"]');
        const g = st && st.closest('.group');
        if (g) { const h = g.previousElementSibling, f = g.nextElementSibling; if (f && f.classList.contains('set-foot')) f.remove(); if (h && h.classList.contains('set-h')) h.remove(); g.remove(); }
        const hr = view.querySelector('[data-a="hosts"]');
        if (hr) { const lab = hr.querySelector('.grow'); if (lab && lab.firstChild) lab.firstChild.textContent = TAB_NAME; const m = hr.querySelector('.meta'); if (m) { try { m.textContent = String(info().total || 0); } catch { /* */ } } }
        view.querySelectorAll('[data-a="dsk:padinfo"]').forEach(x => x.remove());
        const mr = view.querySelector('[data-a="dsk:minimize"] .grow');
        if (mr && mr.firstChild) mr.firstChild.textContent = T('Minimizar RaspiGames al abrir un juego', 'Minimise RaspiGames when a game opens');
        const fr = view.querySelector('[data-a="dsk:folder"] small');
        if (fr) fr.textContent = T('Ajustes, fuentes de juegos y caché de imágenes', 'Settings, game sources and image cache');
        view.querySelectorAll('[data-a^="url:https://github.com/moonlight-stream"]').forEach(x => x.remove());
      } catch (e) { console.error(e); }
      return r;
    };
  }
  // menú del avatar (y cualquier hoja): sin «Streaming»; «Equipos» → «Este Asus»
  const sheet = document.getElementById('sheet');
  if (sheet) new MutationObserver(() => {
    sheet.querySelectorAll('button[data-a="stream"]').forEach(x => x.remove());
    const hb = sheet.querySelector('button[data-a="hosts"] .grow');
    if (hb && hb.textContent !== TAB_NAME) { hb.textContent = TAB_NAME; const m = hb.parentElement.querySelector('.meta'); if (m) m.textContent = String(info().total || 0); }
  }).observe(sheet, { childList: true, subtree: true });

  // textos de la web pensados para el streaming
  try {
    if (typeof PAIR_MSG === 'object') PAIR_MSG.offline = T('Este equipo no responde.', 'This computer is not responding.');
  } catch { /* */ }
})();
