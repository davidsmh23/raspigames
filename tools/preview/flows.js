// Pruebas de flujos de la interfaz contra el puente simulado (tools/test-flows.sh). No va en la APK.
(async () => {
  const R = []; const ok = (c, m) => R.push((c ? 'ok   ' : 'FAIL ') + m);
  const wait = ms => new Promise(r => setTimeout(r, ms));
  // cambia de página y espera a que la cola de navegación (con sus transiciones) termine
  const nav = async h => { location.hash = h; await wait(60); await busy; await wait(120); };
  const sent = window.__sent, last = () => sent[sent.length - 1] || [];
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
    const mario = LIB.get(L.keyOf('Super Mario Odyssey · Switch')); const n0 = sent.length;
    play(mario); await wait(400);
    ok(!SW.hidden && /otro juego en marcha/i.test(SH.textContent), 'avisa de que hay otro juego en marcha');
    ok(sent.length === n0, 'todavía no se ha lanzado ni cerrado nada');
    SH.querySelector('[data-a="ok"]').click(); await wait(100);
    ok(last()[0] === 'quit' && last()[1] === U0, 'tras confirmar, cierra el juego en marcha');
    await wait(1200);   // el mock avisa del cierre y la web abre el nuevo
    ok(last()[0] === 'launch' && last()[3] === 'Super Mario Odyssey · Switch', 'y después abre el juego pedido: ' + JSON.stringify(last()));
    HOSTS.get(U0).running = 0;

    // --- volver al mismo juego en marcha no pregunta
    HOSTS.get(U0).running = 100; const z = LIB.get(L.keyOf('Zelda - Breath of the Wild · Switch')); const n1 = sent.length;
    play(z); await wait(100);
    ok(last()[0] === 'launch' && sent.length === n1 + 1, 'reanudar el juego en marcha lanza sin preguntar');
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
    // --- ajustes
    await nav('#/settings');
    ok(/Basada en Moonlight/.test(topPage().el.textContent) && /v0\.1\.0-preview/.test(topPage().el.textContent), 'ajustes: versión y créditos de Moonlight');
    topPage().el.querySelector('[data-a="stream"]').click(); ok(last()[0] === 'streamSettings', 'ajustes de streaming abre los de Moonlight');
    topPage().el.querySelector('[data-a="classic"]').click(); ok(last()[0] === 'classic', 'interfaz clásica accesible');
  } catch (e) { R.push('FAIL excepción: ' + (e && e.stack || e)); }
  document.body.dataset.res = JSON.stringify(R);
  document.body.dataset.done = '1';
})();
