// Pruebas de flujos de la interfaz contra el puente simulado (tools/test-flows.sh). No va en la APK.
(async () => {
  const R = []; const ok = (c, m) => R.push((c ? 'ok   ' : 'FAIL ') + m);
  const wait = ms => new Promise(r => setTimeout(r, ms));
  // cambia de página y espera a que la cola de navegación (con sus transiciones) termine
  const nav = async h => { location.hash = h; await wait(60); await busy; await wait(120); };
  const sent = window.__sent, calls = () => sent.filter(x => x[0] !== 'http' && x[0] !== 'widgetData').length, last = () => [...sent].reverse().find(x => x[0] !== 'http' && x[0] !== 'widgetData') || [];   // las peticiones de datos de juegos (http) llegan en cualquier momento
  const U0 = '11111111-aaaa-4bbb-8ccc-000000000001', U1 = '22222222-aaaa-4bbb-8ccc-000000000002';
  try {
    await wait(700);
    // --- biblioteca unida de varios equipos
    ok(games().length === 24, 'biblioteca: 24 juegos únicos (Heather está en 2 equipos) → ' + games().length);
    ok(LIB.get('heather').sources.length === 2, 'Heather tiene 2 fuentes');
    const cs = cols();
    ok(cs.find(c => c.id === 'p:switch').games.length === 4, 'colección automática Switch con 4 juegos');
    ok(['p:pc', 'p:ps2', 'p:ps3', 'p:gba', 'p:genesis', 'p:nes', 'p:gb', 'p:3ds', 'p:atari', 'p:windows', 'p:minecraft', 'p:apps'].every(id => cs.some(c => c.id === id)), 'aparecen las colecciones por consola esperadas');
    ok(cs.find(c => c.id === 'p:minecraft').games.length === 2, 'Minecraft: 2 (BMC4 y Habbercraft)');

    // --- jugar: un solo equipo listo → lanza directo con los datos correctos
    play(LIB.get('heather'));
    await wait(50);
    const l = last();
    ok(l[0] === 'launch' && l[1] === U0 && l[3] === 'Heather' && l[4] === false, 'play(Heather) lanza en el equipo en línea: ' + JSON.stringify(l));
    ok(USER.recent[0]?.k === 'heather', 'queda en «Seguir jugando»');

    // --- hay otro juego en marcha: pide confirmar, cierra y luego abre
    HOSTS.get(U0).running = 100;   // Zelda en marcha
    const mario = LIB.get(L.keyOf('Super Mario Odyssey · Switch')); const n0 = calls();
    play(mario); await wait(400);
    ok(!SW.hidden && /otro juego en marcha/i.test(SH.textContent), 'avisa de que hay otro juego en marcha');
    ok(calls() === n0, 'todavía no se ha lanzado ni cerrado nada');
    SH.querySelector('[data-a="ok"]').click(); await wait(100);
    ok(last()[0] === 'quit' && last()[1] === U0, 'tras confirmar, cierra el juego en marcha');
    await wait(1200);   // el mock avisa del cierre y la web abre el nuevo
    ok(last()[0] === 'launch' && last()[3] === 'Super Mario Odyssey · Switch', 'y después abre el juego pedido: ' + JSON.stringify(last()));
    HOSTS.get(U0).running = 0;

    // --- volver al mismo juego en marcha no pregunta
    HOSTS.get(U0).running = 100; const z = LIB.get(L.keyOf('Zelda - Breath of the Wild · Switch')); const n1 = calls();
    play(z); await wait(100);
    ok(last()[0] === 'launch' && calls() === n1 + 1, 'reanudar el juego en marcha lanza sin preguntar');
    HOSTS.get(U0).running = 0;

    // --- juego solo en un equipo apagado → ofrece despertar
    const pit = LIB.get(L.keyOf('Pitfall · Atari')); ok(pit.sources.length === 1, 'Pitfall solo está en el Mini-PC (apagado)');
    play(pit); await wait(400);
    ok(!SW.hidden && /apagado/i.test(SH.textContent) && /Despertar/.test(SH.textContent), 'equipo apagado: ofrece despertarlo');
    SH.querySelector('[data-a="w0"]').click(); await wait(100);
    ok(last()[0] === 'wake' && last()[1].startsWith('33333333'), 'wake enviado al Mini-PC');
    await wait(400);

    // --- añadir equipo: bien y mal
    let busy = [], err = '', done = false;
    addHost('192.168.1.99', { busy: b => busy.push(b), err: m => { err = m; }, done: () => { done = true; } });
    ok(last()[0] === 'add' && last()[1] === '192.168.1.99' && busy[0] === true, 'add envía la IP y muestra «buscando»');
    await wait(700);
    ok(done && busy.includes(false), 'add correcto: se cierra');
    done = false; err = '';
    addHost('bad.host', { busy: () => {}, err: m => { err = m; }, done: () => { done = true; } }); await wait(700);
    ok(!done && /No se pudo conectar/.test(err), 'add fallido: muestra el motivo → ' + err.slice(0, 40));
    err = ''; addHost('   ', { busy: () => {}, err: m => { err = m; }, done: () => {} });
    ok(/Escribe la IP/.test(err), 'IP vacía: no llama a la parte nativa');

    // --- emparejar: PIN y resultado
    pairSheet(HOSTS.get(U1)); await wait(600);
    ok(last()[0] === 'pair' && last()[1] === U1, 'pair enviado');
    ok($$('#pin-box .pin-code span').map(s => s.textContent).join('') === '4821', 'enseña el PIN 4821');
    ok(/47989\/pin/.test($('#pin-box').textContent), 'explica dónde escribirlo (Wolf/Sunshine)');
    RG.ev('pair', { uuid: U1, ok: false, msg: 'wrong_pin' }); await wait(100);
    ok(/PIN incorrecto/.test($('#pin-box').textContent) && SH.querySelector('[data-a="retry"]'), 'PIN incorrecto: mensaje y botón Reintentar');
    SH.querySelector('[data-a="retry"]').click(); await wait(700);
    RG.ev('pair', { uuid: U1, ok: true, msg: 'ok' }); await wait(500);
    ok($('#toast').classList.contains('show') && /emparejado/i.test($('#toast').textContent), 'emparejado: aviso de éxito');

    // --- eventos de equipos: aparece/desaparece y marca de juego en marcha
    const hs = JSON.parse(NATIVE.hosts()); hs[0].running = 105; RG.ev('hosts', hs); await wait(300);
    ok(isRunning(LIB.get(L.keyOf(APPS[U0][5].name))), 'evento hosts: marca el juego en marcha');
    RG.ev('hosts', hs.slice(0, 1)); await wait(300);
    ok(HOSTS.size === 1 && !APPS['33333333-aaaa-4bbb-8ccc-000000000003'], 'equipo que desaparece: se quitan también sus juegos');
    ok(LIB.get('heather').sources.length === 1, '… y Heather queda con 1 fuente');
    RG.ev('hosts', JSON.parse(NATIVE.hosts())); await wait(300);

    // --- colecciones del usuario
    const id = USER.newCollection('Con amigos'); USER.toggleInCollection(id, 'heather'); USER.toggleInCollection(id, L.keyOf('Hades'));
    await nav('#/collection/' + encodeURIComponent(id));
    ok(topPage().hash.includes(id) && $$('.g-card', topPage().el).length === 2, 'página de la colección propia con 2 juegos');
    ok(/Añadir juegos/.test(topPage().el.textContent), 'tiene el botón Añadir juegos');
    await nav('#/pick/' + encodeURIComponent(id));
    ok($$('.pk-row', topPage().el).length === 24 && $$('.pk-row.on', topPage().el).length === 2, 'selector: 24 juegos, 2 marcados → filas ' + $$('.pk-row', topPage().el).length + ', hash ' + topPage().hash + ', texto: ' + topPage().el.textContent.slice(0, 160));
    topPage().el.querySelector('.pk-row:not(.on)').click(); await wait(50);
    ok(USER.col(id).keys.length === 3, 'marcar un juego lo añade a la colección');
    history.back(); await wait(60); await busy; await wait(150);
    ok(topPage().hash.startsWith('#/collection/'), 'atrás vuelve a la colección (pila de navegación)');
    ok($$('.g-card', topPage().el).length === 3, '… y ya enseña 3 juegos');

    // --- ficha, favorito y búsqueda
    await nav('#/game/' + encodeURIComponent('heather'));
    ok(/Heather/.test(topPage().el.textContent) && topPage().el.querySelector('[data-a="play"]'), 'ficha del juego con botón Jugar');
    topPage().el.querySelector('[data-a="fav"]').click(); await wait(400);
    ok(USER.isFav('heather') && cols()[0].id === 'fav', 'favorito: aparece la colección Favoritos arriba');
    await nav('#/search');
    const q = $('#sq', topPage().el); q.value = 'switch'; q.dispatchEvent(new Event('input')); await wait(100);
    ok($$('.g-card', topPage().el).length === 5, 'búsqueda «switch» encuentra los 4 juegos de Switch y el de Switch 2 → ' + $$('.g-card', topPage().el).length);
    q.value = 'zzzz'; q.dispatchEvent(new Event('input')); await wait(100);
    ok(/Sin resultados/.test(topPage().el.textContent), 'búsqueda sin resultados');
    q.value = ''; q.dispatchEvent(new Event('input')); await wait(100);
    ok(topPage().el.querySelectorAll('.con-row .c-card').length >= 2, 'buscar sin escribir: accesos a las consolas en vez de una pantalla vacía');
    await nav('#/home'); await wait(300);
    repaint(); await wait(300);   // el primero puede traer los colores de la portada, que se calculan después de pintarla
    { let n = 0; const mo = new MutationObserver(r => { n += r.length; }); mo.observe(topPage().body, { subtree: true, childList: true, attributes: true, characterData: true }); repaint(); await wait(300); mo.disconnect(); ok(n === 0, 'repintar sin datos nuevos no toca la pantalla → ' + n + ' cambios'); }

    // --- ocultar y consola corregida
    USER.setHidden('heather', true); rebuild(); ok(!games().some(g => g.key === 'heather'), 'ocultar quita el juego de la biblioteca'); USER.unhideAll();
    const hd = LIB.get('hades'); USER.setPlatform('hades', 'switch'); rebuild(); ok(cols().find(c => c.id === 'p:switch').games.length === 5, 'corregir consola mueve el juego a Switch');
    // --- botón de perfil (ajustes arriba a la derecha) y menú de cuenta
    await nav('#/home');
    ok(!!$('.page:not(.off) .pnav .avatar[data-account]'), 'el botón de ajustes está arriba a la derecha (como la foto de perfil)');
    ok($$('#tabs .tab').length === 3 && !$('#tabs .tab[data-tab="settings"]'), 'el dock tiene 3 pestañas: Ajustes ya no está en el dock');
    $('.page:not(.off) .pnav .avatar').click(); await wait(300);
    ok(!SW.hidden && /Ajustes/.test(SH.textContent) && /Streaming/.test(SH.textContent) && /Equipos/.test(SH.textContent) && /Apoyar RaspiGames/.test(SH.textContent), 'el menú de cuenta ofrece Ajustes, Streaming, Equipos y Apoyar');
    SH.querySelector('[data-a="settings"]').click(); await wait(300); await busy; await wait(200);
    ok(topPage().hash === '#/settings', 'Ajustes se abre desde el menú');
    const st = topPage().el.textContent;
    ok(/Streaming/.test(st) && /Biblioteca/.test(st) && /Apoyar/.test(st) && /Más de RaspiHub/.test(st) && /Acerca de/.test(st), 'Ajustes: Streaming, Biblioteca, Apoyar, Más de RaspiHub y Acerca de');
    ok(/RaspiMusic/.test(st) && /RaspiMovie/.test(st) && /davidsmh\.es/.test(st) && /Ver el tutorial/.test(st) && /Privacidad/.test(st) && /Contacto/.test(st), 'Más de RaspiHub (RaspiMusic, RaspiMovie, web) y Acerca de (tutorial, privacidad, contacto)');
    ok(!/clásica|classic/i.test(st), 'ya no hay «interfaz clásica» de Moonlight');
    ok(/v0\.2\.0-preview/.test(st), 'muestra la versión');
    topPage().el.querySelector('[data-a^="raspihub:es.davidsmh.raspimusic"]').click();
    ok(last()[0] === 'openApp' && /es\.davidsmh\.raspimusic/.test(last()[1]), 'RaspiMusic: abre la app de la suite');
    topPage().el.querySelector('[data-a="update"]').click(); ok(last()[0] === 'checkUpdate', 'Buscar actualizaciones');
    topPage().el.querySelector('[data-a="privacy"]').click(); await wait(300);
    ok(!SW.hidden && /no recoge datos/i.test(SH.textContent) && /Steam y Wikipedia/.test(SH.textContent), 'privacidad: dice qué se consulta'); SH.querySelector('[data-a="cancel"]').click(); await wait(400);
    // --- propinas («tips») como en las otras apps
    topPage().el.querySelector('[data-a="support"]').click(); await wait(300);
    ok(!SW.hidden && /Un café/.test(SH.textContent) && /Una comida/.test(SH.textContent), 'Apoyar: propinas (café, desayuno, comida)');
    SH.querySelector('[data-a="tip:tip_small"]').click(); await wait(200); ok(last()[0] === 'buy' && last()[1] === 'tip_small', 'una propina llama a buy()'); await wait(400);

    // --- Streaming: los ajustes de Moonlight, en nuestra interfaz
    await nav('#/streaming');
    const ss = topPage().el.textContent;
    ok(/Resolución/.test(ss) && /1080p/.test(ss) && /60 fps/.test(ss) && /25 Mbps/.test(ss) && /HDR/.test(ss) && /Códec/.test(ss) && /Varios mandos/.test(ss), 'Streaming muestra los valores actuales de Moonlight');
    topPage().el.querySelector('[data-a="sw:checkbox_enable_hdr"]').click(); await wait(500);
    ok(sent.some(x => x[0] === 'pref' && x[1] === 'checkbox_enable_hdr' && x[2] === 'true'), 'el interruptor HDR guarda el ajuste');
    ok(topPage().el.querySelector('[data-a="sw:checkbox_enable_hdr"] .switch.on'), '… y se ve activado');
    topPage().el.querySelector('[data-a="sw:checkbox_enable_hdr"]').click(); await wait(300);
    ok(sent.filter(x => x[0] === 'pref' && x[1] === 'checkbox_enable_hdr').length === 2, 'un clic = una escritura (no se acumulan manejadores al repintar)');
    topPage().el.querySelector('[data-a="pick:list_resolution"]').click(); await wait(300);
    SH.querySelector('[data-v="2560x1440"]').click(); await wait(500);
    const pr = sent.filter(x => x[0] === 'pref').map(x => x[1] + '=' + x[2]);
    ok(pr.includes('list_resolution=2560x1440') && pr.includes('seekbar_bitrate_kbps=40000'), 'cambiar la resolución guarda también el bitrate recomendado: ' + pr.slice(-2).join(', '));
    ok(/1440p/.test(topPage().el.textContent), '… y la pantalla se actualiza');
    const br = $('#br', topPage().el); br.value = 33; br.dispatchEvent(new Event('change')); ok(sent.some(x => x[1] === 'seekbar_bitrate_kbps' && x[2] === '33000'), 'el deslizador de bitrate guarda en kbps');

    // --- datos de los juegos (Steam y Wikipedia simulados): llegan por la cola, de uno en uno
    for (let i = 0; i < 80 && (ENR.on || ENR.queue.length); i++) await wait(250);
    ok(!!META['hades'] && META['hades'].genres.includes('Acción') && META['hades'].dev === 'Supergiant Games' && META['hades'].rating === 93, 'Hades: datos de Steam guardados (géneros, desarrollador, nota)');
    const zk = L.keyOf('Zelda - Breath of the Wild · Switch');
    ok(!!META[zk] && META[zk].year === 2017 && /Nintendo EPD/.test(META[zk].dev), 'Zelda: datos de Wikipedia (año y desarrollador)');
    ok(META['pitfall · atari'] && META['pitfall · atari'].none === 1, 'un juego sin datos queda marcado «no encontrado» (para no insistir)');
    ok(sent.filter(x => x[0] === 'http').every(x => /^https:\/\/(store\.steampowered\.com|es\.wikipedia\.org|en\.wikipedia\.org|davidsmh\.es\/app\/sgdb\?)/.test(x[1])), 'solo se consulta Steam, Wikipedia y las imágenes de davidsmh.es/app/sgdb');

    // --- ficha con los colores de la portada, descripción y datos
    await nav('#/game/hades'); await wait(800);
    const gp = topPage().el;
    ok(gp.classList.contains('tinted') && gp.style.getPropertyValue('--tint'), 'la ficha toma los colores (clase tinted y --tint)');
    ok(/Desafía al dios de los muertos/.test(gp.textContent) && /Supergiant Games/.test(gp.textContent) && /93\/100/.test(gp.textContent), 'la ficha trae la descripción y los datos');
    ok($$('.d-shots img', gp).length === 4, 'y 4 capturas');
    ok($$('.hscroll .g-card', gp).length >= 3, '«Más como este»');
    const tintA = gp.style.getPropertyValue('--tint'); await nav('#/game/' + encodeURIComponent(zk)); await wait(800);
    ok(topPage().el.style.getPropertyValue('--tint') !== tintA, 'otra portada, otros colores');

    // --- Inicio: juego del día, secciones dinámicas y barra «en juego»
    await nav('#/home'); await wait(500);
    const hp = topPage().el, day = dailyPick();
    ok(!!day && /Juego del día/.test(hp.textContent) && hp.textContent.includes(day.name), 'portada con el juego del día: ' + day.name);
    ok(dailyPick().key === day.key, 'el juego del día es estable durante el día');
    ok(/¿Qué te apetece\?/.test(hp.textContent) && /Acción/.test(hp.textContent), 'sección de géneros (sale de los datos)');
    ok(/Viaje en el tiempo/.test(hp.textContent) && $$('.e-dec', hp).length >= 2, 'sección de décadas (sale de los datos)');
    ok(/Para esta noche/.test(hp.textContent) && /Por consola/.test(hp.textContent) && /Ruleta/.test(hp.textContent) && !!$('.m-roul .rw-svg', hp), 'secciones: Para esta noche, Por consola y la Ruleta (con su rueda)');
    ok(!/Buenos días|Buenas tardes|Buenas noches/.test(hp.textContent), 'la portada no lleva saludo');
    ok(!!$('.m-hero .m-ft .e-grad', hp), 'el nombre del juego va grande y de colores (e-grad)');
    ok(/--tint:/.test($('.m-hero', hp).getAttribute('style') || ''), 'y con los colores de su portada (--tint en la portada)');
    const mini = $('#mini');
    ok(mini.hidden && !$('.run-bar', hp), 'sin juego en marcha, no hay cápsula «En juego»');
    HOSTS.get(U0).running = 105; repaint(); await wait(600);
    ok(!mini.hidden && /Gran Turismo 4/.test(mini.textContent) && /En juego/.test(mini.textContent) && document.body.classList.contains('has-mini'), 'con un juego en marcha sale la cápsula «En juego» (en el dock)');
    ok(!$('.run-bar', topPage().el), 'y ya no hay barra dentro del Inicio (la cápsula la sustituye)');
    ok(mini.querySelectorAll('button').length === 2 && !mini.querySelector('button').textContent.trim(), 'dos botones y solo iconos (sin texto)');
    $('#mini-play').click(); await wait(80);
    ok(last()[0] === 'launch' && last()[2] === 105 && last()[3] === 'Gran Turismo 4 · PS2', 'volver al juego: reanuda el juego en marcha');
    const endBtn = $('#mini-next'); const nq = sent.filter(x => x[0] === 'quit').length;
    endBtn.click(); await wait(80);
    ok(endBtn.classList.contains('armed') && sent.filter(x => x[0] === 'quit').length === nq, 'terminar, 1.ª pulsación: se arma (no cierra todavía)');
    endBtn.click(); await wait(80);
    ok(sent.filter(x => x[0] === 'quit').length === nq + 1 && last()[0] === 'quit', 'terminar, 2.ª pulsación: cierra el juego');
    for (const h of ['#/collections', '#/hosts', '#/settings']) { await nav(h); await wait(700); const cs = getComputedStyle(mini); ok(!mini.hidden && getComputedStyle($('#dock')).opacity !== '0' && cs.visibility !== 'hidden' && cs.pointerEvents !== 'none', 'la cápsula está también en ' + h + (mini.hidden ? ' [oculta]' : ' [' + cs.opacity + ' ' + cs.pointerEvents + ' ' + document.body.className + ' ' + $('#dock').className + ']')); }
    await nav('#/home'); await wait(300);
    mini.querySelector('.mini-text').click(); await wait(600);
    ok(/^#\/game\//.test(topPage().hash), 'tocar la cápsula abre la ficha del juego');
    ok(!mini.hidden, 'y en la ficha del juego sigue estando');
    await nav('#/home'); await wait(300);
    HOSTS.get(U0).running = 0; repaint(); await wait(500);
    ok(mini.hidden && !document.body.classList.contains('has-mini'), 'al cerrarse el juego desaparece la cápsula');
    HOSTS.get(U0).running = 105; repaint(); await wait(500); $('#mini-next').classList.remove('armed'); $('#mini-next').click(); await wait(3900);
    ok(!$('#mini-next').classList.contains('armed'), 'si no se confirma, se desarma solo'); HOSTS.get(U0).running = 0; repaint(); await wait(300);

    // --- repintado sin parpadeos: los nodos se conservan (imágenes, animaciones y scroll no se reinician)
    await nav('#/home'); await wait(400);
    HOSTS.get(U0).running = 0; repaint(); await wait(500);   // estado limpio (sin barra «en juego»)
    const pgH = topPage(), heroEl = $('.m-hero', pgH.el), imgEl = heroEl.querySelector('img'), card0 = pgH.el.querySelector('.g-card');
    pgH.el.scrollTop = 350; await wait(100);
    // aparece una barra «en juego» arriba: las demás secciones NO se sustituyen (emparejadas por clave)
    HOSTS.get(U0).running = 105; repaint(); await wait(700);
    ok(!$('#mini').hidden, 'aparece la cápsula «en juego» al repintar');
    ok($('.m-hero', topPage().el) === heroEl && heroEl.querySelector('img') === imgEl, 'repintar no sustituye la portada ni su imagen (no hay «refresh» completo)');
    ok(!card0 || topPage().el.querySelector('.g-card') === card0, '… ni las tarjetas');
    ok(Math.abs(topPage().el.scrollTop - 350) < 3, '… y el scroll no salta');
    pgH.el.scrollTop = 0; HOSTS.get(U0).running = 0;

    // --- la barra de arriba: sin título pequeño con el scroll en 0; solo al bajar
    await nav('#/settings'); await wait(300);
    const pS = topPage(); ok(pS.el.scrollTop === 0 && !pS.nav.classList.contains('solid') && getComputedStyle(pS.nav.querySelector('.nav-title')).opacity === '0', 'Ajustes arriba del todo: la barra no es sólida y no muestra el título');
    pS.el.scrollTop = 160; onPageScroll(pS); await wait(100);   // (el navegador de pruebas no emite fotogramas: se llama a lo que haría el rAF del scroll)
    ok(pS.nav.classList.contains('solid'), 'al bajar, sí aparece el título en la barra');
    pS.el.scrollTop = 0; onPageScroll(pS); await wait(100);
    ok(!pS.nav.classList.contains('solid'), 'al volver arriba, desaparece');
    pS.nav.classList.add('solid'); pS._solid = true; onPageScroll(pS, true); ok(!pS.nav.classList.contains('solid'), 'aunque quedara sólida por error, con scroll 0 se corrige al recalcular');
    ok(/Color de la app/.test(pS.el.textContent) && /Widgets/.test(pS.el.textContent), 'Ajustes tiene «Color de la app» y «Widgets»');

    // --- paletas de color
    ok(ACCENTS.length >= 8 && !document.documentElement.style.getPropertyValue('--tint'), 'hay 8 paletas y la de casa no deja variables en <html>');
    pS.el.querySelector('[data-a="accent"]').click(); await wait(300);
    ok(!SW.hidden && /Eléctrico/.test(SH.textContent) && /Neón/.test(SH.textContent) && /Fuego/.test(SH.textContent) && $$('.accents .accent .sw', SH).length === ACCENTS.length && /Según el juego/.test(SH.textContent), 'selector de color como el de RaspiMusic (círculos) y con «Según el juego»');
    SH.querySelector('[data-a="ac:fuego"]').click(); await wait(400);
    ok(document.documentElement.style.getPropertyValue('--tint') === '#ff6a3d' && LS.getItem('rg:accent') === 'fuego', 'elegir «Fuego» cambia el color de toda la app y se recuerda');
    ok(widgetsData().t1 === '#ff6a3d', 'los widgets reciben el acento elegido');
    LS.setItem('rg:accent', 'electrico'); applyAccent(); ok(!document.documentElement.style.getPropertyValue('--tint'), 'volver a «Eléctrico» limpia las variables');

    // --- «Según el juego»: colores naturales y, con un juego en marcha, los de su portada
    LS.setItem('rg:accent', 'juego'); ACC.run = null; applyAccent(false); await wait(300);
    ok(!document.documentElement.style.getPropertyValue('--tint'), 'sin juego en marcha: los colores naturales de las Raspi apps');
    HOSTS.get(U0).running = 105; repaint(); await wait(1500);
    const tj = document.documentElement.style.getPropertyValue('--tint'); ok(!!tj && tj !== '#4f8cff', 'con un juego en marcha: los colores de su portada (' + tj + ')');
    HOSTS.get(U0).running = 0; repaint(); await wait(1500);
    ok(!document.documentElement.style.getPropertyValue('--tint'), 'al cerrarse el juego, vuelven los naturales');
    LS.setItem('rg:accent', 'electrico'); applyAccent(false);

    // --- ruleta (como la de RaspiMovie)
    await nav('#/home'); await wait(300);
    topPage().el.querySelector('[data-a="surprise"]').click(); await wait(400);
    ok(!SW.hidden && !!$('.rl-stage', SH) && $$('.rl-track .rl-p', SH).length === 9 && !!$('.rl-frame', SH), 'la ruleta abre una hoja con la cinta de carátulas y su marco');
    SH.querySelector('[data-a="spin"]').click(); await wait(900);
    ok($$('.rl-track .rl-p', SH).length > 30 && !!$('.rl-p.hit', SH) && $('#rl-res b', SH).textContent.length > 1 && /Ver ficha/.test(SH.textContent), 'al girar frena en un juego, lo resalta y ofrece verlo o jugarlo');
    const rlName = $('#rl-res b', SH).textContent;
    SH.querySelector('[data-a="play"]').click(); await wait(700);
    ok(last()[0] === 'launch' && last()[3].startsWith(rlName.split(' ')[0]), 'jugar desde la ruleta lanza el juego que salió: ' + rlName);

    // --- ficha: la portada de fondo y el título por delante, sin tarjeta
    await nav('#/game/hades'); await wait(800);
    const dp = topPage().el;
    ok(!!$('.d-hero .m-hero-bg img', dp) && !$('.d-art', dp) && !$('.d-top', dp), 'la ficha tiene la portada de fondo y ya no la tarjeta de carátula');
    ok(!!$('.d-hero .e-grad', dp) && /Hades/.test($('.d-title', dp).textContent) && /--e-grad/.test(dp.getAttribute('style') || ''), 'el título va por delante con los colores adaptados a la portada');

    // --- portadas verticales de Steam e imagen promocional en la ficha
    const hc = cover(LIB.get('hades')), tc = cover(LIB.get('tetris · game boy'));
    ok(/library_600x900\.jpg/.test(hc) && /data-alt="\/__cover\//.test(hc), 'juego de Steam: la tarjeta usa el póster vertical oficial, con la carátula del equipo de respaldo');
    ok(/src="\/__cover\//.test(tc) && !/data-alt/.test(tc), 'juego sin póster: la carátula del equipo, como antes');
    const mk = 'mario kart 7 · 3ds'; META[mk] = { ...(META[mk] || { src: 'Wikipedia', desc: 'x' }), hero: '', hero2: '/__cover/shot/mk7', v: 2, t: Date.now() };
    await nav('#/game/' + encodeURIComponent(mk)); await wait(500);
    const pg7 = topPage().el;
    ok(/\/__cover\/shot\/mk7/.test($('.d-hero .m-hero-bg img', pg7)?.getAttribute('src') || '') && !$('.d-hero.nocap', pg7), 'juego sin panorámica pero con captura: la ficha usa esa imagen promocional (no la carátula)');
    // fondo de la portada para móvil en vertical: póster de Steam a pantalla completa; captura entera (sin ampliar) para el resto
    await nav('#/game/hades'); await wait(500);
    const hpi = $('.d-hero .m-hero-bg img.hp', topPage().el);
    ok(!!hpi && /library_600x900_2x\.jpg$/.test(hpi.getAttribute('src')) && /library_600x900\.jpg$/.test(hpi.dataset.alt) && !!$('.d-hero .m-hero-bg img.hb', topPage().el), 'juego de Steam: el fondo es su póster VERTICAL (2x, con el 1x de respaldo) sobre la panorámica de respaldo');
    const keepArt = ART[mk]; delete ART[mk];   // sin imágenes de SteamGridDB: solo la captura
    await nav('#/game/' + encodeURIComponent(mk)); await wait(500);
    ok(!!$('.d-hero .m-hero-bg img.hf.land', topPage().el) && !$('.d-hero .m-hero-bg img.hp', topPage().el), 'juego con solo una captura: se ve entera (sin ampliar) sobre su copia desenfocada');
    if (keepArt) ART[mk] = keepArt;
    // SteamGridDB con la clave PROPIA del usuario (Ajustes, lo primero): sin clave no se consulta nada; con ella, póster SIN título de fondo + logo encima
    ART = {}; store.set('sgdbBad', 0); window.__SGDB_KEY = false;
    const nSg0 = sent.filter(x => x[0] === 'sgdb').length; await artPass();
    ok(sent.filter(x => x[0] === 'sgdb').length === nSg0 && Object.keys(ART).length === 0, 'sin clave: no se consulta SteamGridDB y la app funciona igual');
    await nav('#/settings'); await wait(300);
    const stx = topPage().el.textContent;
    ok(stx.indexOf('Clave de SteamGridDB') > 0 && stx.indexOf('Clave de SteamGridDB') < stx.indexOf('Streaming') && /Sin clave/.test(stx), 'Ajustes: «Clave de SteamGridDB» es lo primero (sin clave)');
    topPage().el.querySelector('[data-a="sgdb"]').click(); await wait(500);
    const sf = $('#sg-form', SH); ok(!!sf && sf.k.type === 'password', 'la hoja de la clave pide pegarla (campo oculto)');
    sf.k.value = 'abc'; sf.dispatchEvent(new Event('submit', { cancelable: true })); await wait(200);
    ok(/no parece válida/.test($('#sg-err', SH).textContent) && !window.__SGDB_KEY, 'una clave con formato raro se rechaza sin guardarla');
    sf.k.value = 'invalidinvalidinvalid1'; sf.dispatchEvent(new Event('submit', { cancelable: true })); await wait(400);
    ok(/no acepta/.test($('#sg-err', SH).textContent) && !window.__SGDB_KEY, 'SteamGridDB rechaza la clave (401): no se queda guardada');
    sf.k.value = 'validvalidvalidvalid1'; sf.dispatchEvent(new Event('submit', { cancelable: true })); await wait(1500);
    ok(!!window.__SGDB_KEY && SW.hidden && /Configurada/.test(topPage().el.textContent), 'clave válida: se guarda, la hoja se cierra y Ajustes dice «Configurada»');
    ok(!sent.some(x => x[0] === 'http' && /steamgriddb/.test(x[1])) && sent.some(x => x[0] === 'sgdb'), 'las consultas a SteamGridDB las hace la parte nativa (la web solo pega la clave una vez y nunca la lee de vuelta)');
    ok(ART[mk] && ART[mk].nl === 'https://cdn2.steamgriddb.com/grid/nl.png' && ART[mk].logo === 'https://cdn2.steamgriddb.com/logo/l.png' && ART['tetris · game boy'].none === 1, 'SteamGridDB: se guarda el póster sin título y el logo (el blanco, no el negro); los que no están, como «no encontrado»');
    const bad = ART; ART = {}; window.__SGDB_KEY = 'invalidinvalidinvalid1'; await artPass();
    ok(store.get('sgdbBad', 0) === 1 && Object.keys(ART).length === 0, 'si SteamGridDB deja de aceptar la clave: se avisa y se deja de insistir');
    store.set('sgdbBad', 0); window.__SGDB_KEY = 'validvalidvalidvalid1'; ART = bad;
    ok(/steamgriddb\.com\/grid\/p\.png/.test(cover(LIB.get(mk))), 'tarjeta de un juego sin Steam: el póster vertical de SteamGridDB');
    await nav('#/home'); await wait(200); await nav('#/game/' + encodeURIComponent(mk)); repaint(); await wait(700);
    const pg5 = topPage().el, lg5 = $('.d-hero .m-logo', pg5);
    ok(!!$('.d-hero .m-hero-bg img.hp.nl', pg5), 'ficha: póster vertical SIN título de fondo (hp.nl)');
    ok(!!lg5 && /steamgriddb\.com\/logo\//.test(lg5.getAttribute('src') || ''), 'ficha: el logo del juego (SteamGridDB) por encima: ' + (lg5 && lg5.getAttribute('src')));
    ok(!$('.d-hero.poster', pg5), 'ficha: con póster sin título no se oculta el título (' + ($('.d-hero', pg5) || {}).className + ')');
    // datos de versiones anteriores: los de Steam se mejoran al instante y sin red; los de Wikipedia quedan marcados para pedir sus imágenes en lotes
    META.zs = { src: 'Steam', url: 'https://store.steampowered.com/app/1145360/', desc: 'x', v: 1, t: Date.now() };
    META.zw = { src: 'Wikipedia', url: 'https://es.wikipedia.org/wiki/Super_Mario_Odyssey', desc: 'x', v: 1, t: Date.now() };
    const nHttp = sent.filter(x => x[0] === 'http').length; upgradeMeta();
    ok(META.zs.poster === 'https://cdn.cloudflare.steamstatic.com/steam/apps/1145360/library_600x900.jpg' && META.zs.v === 3 && sent.filter(x => x[0] === 'http').length === nHttp, 'Steam: el póster vertical se deduce del ID, sin ninguna petición');
    ok(META.zw.needImg === 1 && META.zw.wl === 'es' && META.zw.wt === 'Super Mario Odyssey' && META.zw.v === 1, 'Wikipedia: queda marcado con su idioma y título para pedir las imágenes en lote');
    delete META.zs; delete META.zw;

    // --- editar datos (ficha → ⋯ → Editar datos): buscar otro juego, usar sus datos y su nombre, portada a mano y restablecer
    const ek = LIB.get('hades') ? 'hades' : [...LIB.keys()][0];
    await nav('#/game/' + encodeURIComponent(ek)); await wait(300);
    $('[data-a="more2"]', topPage().el).click(); await wait(250);
    ok(!!document.querySelector('.sheet [data-a="edit"], [data-a="edit"]'), 'ficha → Más: tiene «Editar datos»');
    closeSheet(); await wait(350);
    await nav('#/edit/' + encodeURIComponent(ek)); await wait(300);
    const ep = topPage().el;
    ok(/Editar datos/.test(ep.textContent) && $('#ed-q', ep).value === LIB.get(ek).name, 'Editar datos: parte del nombre actual en el buscador');
    $('#ed-q', ep).value = 'Celeste'; $('#ed-f', ep).dispatchEvent(new Event('submit', { cancelable: true })); await wait(900);
    const r0 = $('.ed-r', ep); ok(!!r0 && ED.res.some(r => r.kind === 'steam' && /Celeste/.test(r.name)), 'Editar datos: resultados de la búsqueda (Steam)');
    r0.click(); await wait(250); const dn = document.querySelector('[data-a="dn"]'); ok(!!dn, 'al elegir un resultado se puede usar también su nombre'); dn.click(); await wait(1200);
    ok(LIB.get(ek).name === 'Celeste' && META[ek].pin === 1 && /504230/.test(META[ek].url) && !wantMeta(LIB.get(ek)), 'datos de «Celeste» fijados (la búsqueda automática ya no los cambia) y nombre cambiado: ' + LIB.get(ek).name);
    const pk = [...ep.querySelectorAll('.ed-pk')].pop(); pk.click(); await wait(100);
    ok(EDIT[ek] && EDIT[ek].poster && coverSrc(LIB.get(ek)).u === EDIT[ek].poster.u, 'portada elegida a mano: la usan las tarjetas');
    [...ep.querySelectorAll('.ed-lg')].find(b => b.dataset.a === 'lg:none').click(); await wait(50);
    ok(logoOf(LIB.get(ek)) === null, '«Sin logo»: la ficha enseña el nombre en grande');
    // Ajustes → Logos de los títulos: apagado, solo letras (salvo un logo elegido a mano)
    setEdit(ek, { logo: null }); META[ek].logo = 'https://cdn.cloudflare.steamstatic.com/steam/apps/1/logo.png'; META[ek].src = 'Steam';
    ok(!!logoOf(LIB.get(ek)), 'con los logos activados, el juego usa su logo');
    store.set('logos', false); ok(logoOf(LIB.get(ek)) === null, 'Logos de los títulos apagado: el nombre en letras');
    setEdit(ek, { logo: 'https://cdn2.steamgriddb.com/logo/x.png' }); ok(!!logoOf(LIB.get(ek)), '…salvo el logo elegido a mano para ese juego');
    store.set('logos', true); setEdit(ek, { logo: null });
    await nav('#/settings'); await wait(300); ok(!!topPage().el.querySelector('[data-a="logos"] .switch.on'), 'Ajustes: interruptor «Logos de los títulos»');
    await nav('#/edit/' + encodeURIComponent(ek)); await wait(300);
    const resetDone = confirmDialog; confirmDialog = async () => true; ep.querySelector('[data-a="reset"]').click(); await wait(400); confirmDialog = resetDone;
    ok(!EDIT[ek] && !(META[ek] && META[ek].pin) && LIB.get(ek).name !== 'Celeste', 'Restablecer: se quitan los cambios y vuelve el nombre del equipo');

    // --- ajustes: sin «Actualizar datos» (se hace solo)
    await nav('#/settings'); await wait(300);
    ok(!/Actualizar datos/.test(topPage().el.textContent), 'Ajustes ya no tiene el botón de actualizar datos de los juegos');
    ok(/Código fuente/.test(topPage().el.textContent) && !!topPage().el.querySelector('[data-a^="url:https://github.com/davidsmh23/raspigames"]'), 'Ajustes → Acerca de enlaza al código fuente en GitHub');

    // --- idioma (Automático / Español / English): la fila de Ajustes y su hoja
    await nav('#/settings'); await wait(300);
    ok(LANG === 'es' && LANG_PREF === 'es' && !!topPage().el.querySelector('[data-a="lang"]') && /Español/.test(topPage().el.querySelector('[data-a="lang"]').textContent), 'Ajustes → Idioma: muestra el idioma actual');
    langSheet(); await wait(400);
    const lopts = $$('[data-a^="lg:"]', SH).map(b => b.dataset.a);
    ok(lopts.join() === 'lg:auto,lg:es,lg:en' && /Español/.test(SH.textContent) && /English/.test(SH.textContent) && !!SH.querySelector('[data-a="lg:es"] svg'), 'la hoja de idioma ofrece Automático, Español y English (con el actual marcado)');
    closeSheet(); await wait(400);

    // --- variantes: «home» (actualizador, sin propinas) y «play» (propinas con Google Play, sin actualizador)
    const [cT, cU] = [NATIVE.canTip, NATIVE.canUpdate];
    await nav('#/settings'); await wait(300);
    ok(!!topPage().el.querySelector('[data-a="support"]') && !!topPage().el.querySelector('[data-a="update"]'), 'sin información de variante (navegador): se enseñan las propinas y «Buscar actualizaciones»');
    NATIVE.canTip = () => false; NATIVE.canUpdate = () => true; refreshPage(topPage()); await wait(300);
    ok(!topPage().el.querySelector('[data-a="support"]') && !!topPage().el.querySelector('[data-a="update"]'), 'APK de casa: actualizador sí, propinas no');
    NATIVE.canTip = () => true; NATIVE.canUpdate = () => false; refreshPage(topPage()); await wait(300);
    ok(!!topPage().el.querySelector('[data-a="support"]') && !topPage().el.querySelector('[data-a="update"]'), 'versión de Google Play: propinas sí, sin «Buscar actualizaciones» (Play actualiza la app)');
    HANDLERS.store({ ready: true, thanks: true, products: [{ id: 'tip_small', price: '1,99 € (Play)' }] }); await wait(200);
    supportSheet(); await wait(300);
    ok(/1,99 € \(Play\)/.test(SH.textContent) && /Gracias por la propina/.test(document.body.textContent), 'propinas: precio real de Google Play y agradecimiento al recibirlas');
    closeSheet(); await wait(400); [NATIVE.canTip, NATIVE.canUpdate] = [cT, cU]; STORE = { products: [] };

    // --- widgets
    await wait(2800);
    const wd = sent.filter(x => x[0] === 'widgetData'); ok(wd.length >= 1, 'la web manda datos a los widgets');
    const wj = JSON.parse(wd[wd.length - 1][1]);
    ok(wj.continue.length >= 1 && wj.continue.every(x => /^#\/game\//.test(x.href) && /^[A-Za-z0-9-]{8,64}$/.test(x.uuid) && Number.isInteger(x.id)) && !!wj.daily && typeof wj.t1 === 'string', 'datos de widgets: seguir jugando, juego del día y acento, con enlace y carátula en caché');
    await nav('#/widgets'); await wait(400);
    ok($$('.wg-item', topPage().el).length === 3 && /Seguir jugando/.test(topPage().el.textContent) && /Juego del día/.test(topPage().el.textContent) && /En juego/.test(topPage().el.textContent), 'pantalla de widgets: los tres con vista previa');
    topPage().el.querySelectorAll('[data-a="add"]')[1].click(); await wait(100); ok(last()[0] === 'pinWidget' && last()[1] === 'daily', 'añadir un widget pide colocarlo al lanzador');
    window.__openLink('#/game/hades'); await wait(500); await busy; ok(topPage().hash === '#/game/hades', 'un toque de widget abre la ficha del juego (__openLink)');
    window.__openLink('javascript:alert(1)'); window.__openLink('#/' + 'x'.repeat(500)); await wait(300); ok(topPage().hash === '#/game/hades', '__openLink ignora lo que no es una ruta válida');

    // --- carátulas a todo el ancho
    await nav('#/home'); await wait(300);
    const art = $('.g-art img.cv'); const acs = art && getComputedStyle(art);
    ok(!!art && acs.objectFit === 'fill' && !!art.closest('.g-art').querySelector('img.cv-bg') && Math.abs(parseFloat(acs.width) - art.closest('.g-art').getBoundingClientRect().width) < 1.5, 'la carátula ocupa todo el ancho de la tarjeta (con su copia atenuada detrás)');

    // --- colecciones con la ilustración de su consola
    await nav('#/collections'); await wait(400);
    ok($$('.c-con .plat-logo img', topPage().el).length >= 10 && $$('.c-con .plat-logo img', topPage().el).every(i => /^\/static\/logos\/[a-z0-9]+\.svg$/.test(i.getAttribute('src'))), 'cada colección de consola lleva su logo oficial (static/logos)');
    await nav('#/collection/p:switch'); await wait(300);
    ok(!!$('.col-hero .col-hero-art .plat-logo img', topPage().el), 'la colección de una consola tiene su logo grande');

    // --- tutorial
    ok(!$('.tr-wrap'), 'el tutorial no sale solo si ya se vio');
    tour(true); await wait(500);
    ok($$('.tr-slide').length === 5 && /Añade tus equipos/.test($('.tr-wrap').textContent), 'tutorial de 5 tarjetas');
    $('.tr-skip').click(); await wait(500); ok(!$('.tr-wrap'), 'se puede saltar');
  } catch (e) { R.push('FAIL excepción: ' + (e && e.stack || e)); }
  document.body.dataset.res = JSON.stringify(R);
  document.body.dataset.done = '1';
})();
