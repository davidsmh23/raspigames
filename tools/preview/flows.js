// Pruebas de flujos de la interfaz contra el puente simulado (tools/test-flows.sh). No va en la APK.
(async () => {
  const R = []; const ok = (c, m) => R.push((c ? 'ok   ' : 'FAIL ') + m);
  const wait = ms => new Promise(r => setTimeout(r, ms));
  // cambia de página y espera a que la cola de navegación (con sus transiciones) termine
  const nav = async h => { location.hash = h; await wait(60); await busy; await wait(120); };
  const sent = window.__sent, calls = () => sent.filter(x => x[0] !== 'http').length, last = () => [...sent].reverse().find(x => x[0] !== 'http') || [];   // las peticiones de datos de juegos (http) llegan en cualquier momento
  const U0 = '11111111-aaaa-4bbb-8ccc-000000000001', U1 = '22222222-aaaa-4bbb-8ccc-000000000002';
  try {
    await wait(700);
    // --- biblioteca unida de varios equipos
    ok(games().length === 23, 'biblioteca: 23 juegos únicos (Heather está en 2 equipos) → ' + games().length);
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
    ok($$('.pk-row', topPage().el).length === 23 && $$('.pk-row.on', topPage().el).length === 2, 'selector: 23 juegos, 2 marcados → filas ' + $$('.pk-row', topPage().el).length + ', hash ' + topPage().hash + ', texto: ' + topPage().el.textContent.slice(0, 160));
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
    ok($$('.g-card', topPage().el).length === 4, 'búsqueda «switch» encuentra los 4 juegos de Switch');
    q.value = 'zzzz'; q.dispatchEvent(new Event('input')); await wait(100);
    ok(/Sin resultados/.test(topPage().el.textContent), 'búsqueda sin resultados');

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
    ok(sent.filter(x => x[0] === 'http').every(x => /^https:\/\/(store\.steampowered\.com|es\.wikipedia\.org|en\.wikipedia\.org)\//.test(x[1])), 'solo se consulta Steam y Wikipedia');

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
    ok(/Para esta noche/.test(hp.textContent) && /Por consola/.test(hp.textContent) && /Sorpréndeme/.test(hp.textContent), 'secciones: Para esta noche, Por consola, Sorpréndeme');
    ok(!$('.run-bar', hp), 'sin juego en marcha, no hay barra');
    HOSTS.get(U0).running = 105; repaint(); await wait(600);
    const rb = $('.run-bar', topPage().el);
    ok(!!rb && /Gran Turismo 4/.test(rb.textContent) && /En juego/.test(rb.textContent), 'con un juego en marcha sale la barra arriba');
    ok(rb.querySelectorAll('button').length === 2 && !rb.querySelector('button').textContent.trim(), 'dos botones y solo iconos (sin texto)');
    const n2 = sent.length; rb.querySelector('.go').click(); await wait(80);
    ok(last()[0] === 'launch' && last()[2] === 105 && last()[3] === 'Gran Turismo 4 · PS2', 'continuar: reanuda el juego en marcha');
    const endBtn = rb.querySelector('.end'); const nq = sent.filter(x => x[0] === 'quit').length;
    endBtn.click(); await wait(80);
    ok(endBtn.classList.contains('armed') && sent.filter(x => x[0] === 'quit').length === nq, 'terminar, 1.ª pulsación: se arma (no cierra todavía)');
    endBtn.click(); await wait(80);
    ok(sent.filter(x => x[0] === 'quit').length === nq + 1 && last()[0] === 'quit', 'terminar, 2.ª pulsación: cierra el juego');
    HOSTS.get(U0).running = 0; repaint(); await wait(500);
    ok(!$('.run-bar', topPage().el), 'al cerrarse el juego desaparece la barra');
    const endBtn2 = (HOSTS.get(U0).running = 105, repaint(), await wait(500), $('.run-bar .end', topPage().el)); endBtn2.click(); await wait(3900);
    ok(!endBtn2.classList.contains('armed'), 'si no se confirma, se desarma solo'); HOSTS.get(U0).running = 0;

    // --- colecciones con la ilustración de su consola
    await nav('#/collections'); await wait(400);
    ok($$('.c-con svg', topPage().el).length >= 10, 'cada colección de consola lleva su ilustración');
    await nav('#/collection/p:switch'); await wait(300);
    ok(!!$('.col-hero .col-hero-art svg', topPage().el), 'la colección de una consola tiene su ilustración grande');

    // --- tutorial
    ok(!$('.tr-wrap'), 'el tutorial no sale solo si ya se vio');
    tour(true); await wait(500);
    ok($$('.tr-slide').length === 5 && /Añade tus equipos/.test($('.tr-wrap').textContent), 'tutorial de 5 tarjetas');
    $('.tr-skip').click(); await wait(500); ok(!$('.tr-wrap'), 'se puede saltar');
  } catch (e) { R.push('FAIL excepción: ' + (e && e.stack || e)); }
  document.body.dataset.res = JSON.stringify(R);
  document.body.dataset.done = '1';
})();
