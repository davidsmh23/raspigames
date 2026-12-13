/* RaspiGames — ficha de un juego («Escena»): toma los colores de su portada (tint.js), con descripción, datos y capturas (meta.js),
 * y la lógica de jugar: elegir equipo, despertar uno apagado, cerrar el juego que estuviera en marcha y abrir el pedido. */
'use strict';

const coverUrl = g => { const b = bestSource(g); return b ? `/__cover/${enc(b.s.uuid)}/${b.s.id}` : ''; };
const TINTS = new Map();   // clave del juego → paleta calculada con su portada (solo si se pudo leer)
const platPalette = g => { const c = L.platformOf(g.platform).c; return { h1: RGTint.hueOfHex(c[0]), h2: RGTint.hueOfHex(c[1]) }; };
/** Tiñe la página con los colores de la portada. Al momento, con los de la consola; cuando se lee la portada, con los suyos. */
async function tintGame(view, g) {
  const el = view._page?.el; if (!el) return;
  const known = TINTS.get(g.key);
  RGTint.paint(el, known || platPalette(g));
  if (known) return;
  const url = coverUrl(g); if (!url) return;
  const pal = await RGTint.fromImage(url);
  if (pal) { TINTS.set(g.key, pal); if (el.isConnected) RGTint.paint(el, pal); }
}

const fact = (label, value) => value ? `<div><em>${esc(label)}</em><b>${esc(value)}</b></div>` : '';

function vGame(key, _b, view) {
  const g = LIB.get(key);
  if (!g) { setHeader(view, ''); view.innerHTML = emptyBox('alert', 'Juego no encontrado', 'Puede que ya no esté en tu equipo.'); return; }
  const m = metaOf(g), pl = L.platformOf(g.platform), c = pl.c, isG = playable(g);
  setHeader(view, g.name);
  const srcs = g.sources.map(s => ({ s, h: HOSTS.get(s.uuid) })).filter(x => x.h);
  const searching = isG && !m && wantMeta(g) && !!NATIVE?.http;
  if (isG && NATIVE?.http && wantMeta(g)) enrich([g], true);   // ver la ficha pasa el juego al principio de la cola de datos
  const tags = `<span class="d-tag">${esc(pl.name)}</span>` + srcs.map(x => `<span class="d-tag"><i class="st-dot ${x.h.state === 'online' ? 'online' : x.h.state === 'offline' ? 'offline' : 'unknown'}"></i>${esc(hostName(x.h))}</span>`).join('');
  const fav = USER.isFav(g.key), running = isRunning(g);
  const metaLine = [m?.year, (m?.genres || []).slice(0, 2).join(', '), m?.rating ? `★ ${(m.rating / 10).toFixed(1)}` : ''].filter(Boolean).join(' · ');
  // portada de fondo (la imagen panorámica del juego; sin ella, la carátula ampliada) y, por delante, su logo o su nombre grande con los colores de la carátula
  const hm = heroMedia(g);   // fondo para móvil en vertical: póster de Steam, o captura entera sobre su copia desenfocada, o la carátula
  const desc = m?.desc
    ? `<p class="d-desc clamp" id="dd">${esc(m.desc)}</p>${m.desc.length > 230 ? `<button class="d-more" data-a="more">Leer más</button>` : ''}`
    : searching ? `<div class="d-skel" aria-label="Buscando información"><i></i><i></i><i style="width:62%"></i></div>`
    : isG ? `<p class="d-none">Aún no hay información de este juego. La app lo vuelve a buscar sola.</p>`
    : `<p class="d-none">${esc(pl.id === 'minecraft' ? 'Un mundo de Minecraft de tu catálogo.' : 'Una aplicación de tu equipo.')}</p>`;
  const facts = m ? [fact('Año', m.year ? String(m.year) : ''), fact('Género', (m.genres || []).join(', ')), fact('Desarrollador', m.dev), fact('Editor', m.pub && m.pub !== m.dev ? m.pub : ''), fact('Valoración', m.rating ? `${m.rating}/100 · Metacritic` : ''), fact('Consola', pl.name)].filter(Boolean).join('') : fact('Consola', pl.name);
  const shots = (m?.shots || []).length ? `<section class="d-sec"><h3>Capturas</h3><div class="d-shots">${m.shots.map(s => `<img src="${esc(s.t)}" alt="" loading="lazy">`).join('')}</div></section>` : '';
  const sim = similarTo(g, 12);
  view.innerHTML = `<div class="d-wrap" style="--ga:${c[0]};--gb:${c[1]}">
    <section class="m-hero g-hero d-hero${hm.cls}"><div class="m-hero-bg">${hm.html}</div><div class="m-hero-sh"></div><div class="m-hero-fill"></div>
      <div class="m-hero-in">${(lg => lg ? `<img class="m-logo e-in" style="--d:1" src="${esc(lg.src)}"${lg.ck ? ' data-ck="1"' : ''} alt="${esc(g.name)}">` : '')(logoOf(g))}<h1 class="e-title m-ft g-title d-title"><span class="e-grad">${words(g.name)}</span></h1>
        ${g.sub ? `<p class="d-sub">${esc(g.sub)}</p>` : ''}${metaLine ? `<p class="d-meta">${esc(metaLine)}</p>` : ''}
        <div class="d-tags">${running ? '<span class="d-tag run"><i class="run-dot"></i>En juego</span>' : ''}${tags}</div></div></section>
    <div class="d-play"><button class="pill solid" data-a="play">${I('play')}${running ? 'Volver al juego' : 'Jugar'}</button></div>
    <div class="d-acts"><button data-a="fav" class="${fav ? 'on' : ''}">${I('heart')}<span>${fav ? 'En favoritos' : 'Favorito'}</span></button><button data-a="cols">${I('folder')}<span>Colecciones</span></button><button data-a="more2">${I('more')}<span>Más</span></button></div>
    <section class="d-sec"><h3>Acerca del juego</h3>${desc}</section>
    <section class="d-sec"><h3>Datos</h3><div class="d-facts">${facts}</div></section>
    ${shots}
    ${sim.length >= 3 ? `<section class="d-sec"><h3>Más como este</h3></section><div class="hscroll g">${sim.map(gameCard).join('')}</div>` : ''}
    ${m ? `<p class="d-src">Datos de ${m.url ? `<a href="${esc(m.url)}" data-ext>${esc(m.src)}</a>` : esc(m.src)}. Las imágenes y textos son de sus autores.${artOf(g) ? ' Póster y logo de <a href="https://www.steamgriddb.com" data-ext>SteamGridDB</a>.' : ''}</p>` : artOf(g) ? `<p class="d-src">Póster y logo de <a href="https://www.steamgriddb.com" data-ext>SteamGridDB</a>.</p>` : ''}
    <div style="height:30px"></div></div>`;
  tintGame(view, g);
  const open = u => NATIVE ? NATIVE.openUrl(u) : window.open(u, '_blank', 'noopener');
  view.querySelectorAll('[data-ext]').forEach(a => a.addEventListener('click', e => { e.preventDefault(); open(e.currentTarget.getAttribute('href')); }));
  wireActions(view, {
    play: () => play(g),
    fav: () => { const on = USER.toggleFav(g.key); toast(on ? 'Añadido a favoritos' : 'Quitado de favoritos', 'heart'); repaint(); },
    cols: () => collectionsSheet(g),
    more: b => { const p = $('#dd', view); if (!p) return; const open2 = p.classList.toggle('clamp') === false; b.textContent = open2 ? 'Leer menos' : 'Leer más'; },
    retrymeta: () => { delete META[g.key]; saveMeta(); toast('Buscando información…', 'search'); enrich([g], true); repaint(); },
    more2: () => openSheet(`<div class="sgroup"><div class="s-title">${esc(g.name)}</div>${item('plat', 'swap', 'Cambiar de consola', `<span class="meta">${esc(pl.name)}</span>`)}${item('hide', 'eyeoff', 'Ocultar este juego')}</div>${cancelGroup()}`, a => {
      closeSheet();
      if (a === 'plat') setTimeout(() => platformSheet(g), 330);
      else if (a === 'hide') { USER.setHidden(g.key, true); toast('Juego oculto. Puedes mostrarlo en Ajustes.', 'eyeoff', 3200); history.back(); repaint(); }
    }),
  });
}

function collectionsSheet(g) {
  const render = () => `<div class="sgroup"><div class="s-title">Añadir a una colección</div>${USER.cols.map(c => `<button class="item" data-a="t:${esc(c.id)}">${I(USER.inCollection(c.id, g.key) ? 'check' : 'folder')}<span class="grow">${esc(c.name)}</span></button>`).join('')}${item('new', 'plus', 'Nueva colección…')}</div>${cancelGroup()}`;
  openSheet(render(), a => {
    if (a.startsWith('t:')) { const on = USER.toggleInCollection(a.slice(2), g.key); SH.innerHTML = render(); toast(on ? 'Añadido a la colección' : 'Quitado de la colección', on ? 'check' : 'close', 1600); repaint(); }
    else if (a === 'new') { closeSheet(); setTimeout(() => newCollectionDialog(id => { USER.toggleInCollection(id, g.key); toast('Colección creada con este juego', 'check'); repaint(); }), 330); }
  });
}
function platformSheet(g) {
  const cur = USER.ov[g.key] || '';
  openSheet(`<div class="sgroup"><div class="s-title">Consola de «${esc(g.name)}»</div>${item('auto', cur ? 'refresh' : 'check', 'Automática', `<span class="meta">${esc(L.platformOf(g.auto).name)}</span>`)}${L.PLATFORMS.map(p => item('p:' + p.id, p.id === cur ? 'check' : p.icon, esc(p.name))).join('')}</div>${cancelGroup()}`, a => {
    closeSheet();
    if (a === 'auto') USER.setPlatform(g.key, null); else if (a.startsWith('p:')) USER.setPlatform(g.key, a.slice(2)); else return;
    rebuild(); toast('Consola actualizada', 'check'); repaint();
  });
}

/* ================================================================ jugar */
function play(g) {
  const all = g.sources.map(s => ({ s, h: HOSTS.get(s.uuid) })).filter(x => x.h);
  const ready = all.filter(x => x.h.state === 'online' && isPaired(x.h));
  if (!NATIVE) return toast('Solo disponible en la app', 'alert');
  if (ready.length === 1) return startGame(g, ready[0]);
  if (ready.length > 1) {
    return openSheet(`<div class="sgroup"><div class="s-title">¿En qué equipo quieres jugar?</div>${ready.map((x, i) => item('h' + i, 'monitor', esc(hostName(x.h)), x.h.running ? '<span class="meta">ocupado</span>' : '')).join('')}</div>${cancelGroup()}`, a => { closeSheet(); const x = ready[+a.slice(1)]; if (x) setTimeout(() => startGame(g, x), 330); });
  }
  const unpaired = all.filter(x => x.h.state === 'online' && !isPaired(x.h));
  if (unpaired.length) return pairSheet(unpaired[0].h);
  const wake = all.filter(x => x.h.mac);
  if (wake.length) {
    return openSheet(`<div class="sgroup"><div class="s-title">El equipo está apagado</div>${wake.map((x, i) => item('w' + i, 'power', `Despertar ${esc(hostName(x.h))}`)).join('')}</div>${cancelGroup()}`, a => { closeSheet(); const x = wake[+a.slice(1)]; if (x) NATIVE.wake(x.h.uuid); });
  }
  toast('Ningún equipo con este juego está disponible', 'alert', 3200);
}
async function startGame(g, { s, h }) {
  if (h.running && h.running !== s.id) {
    const other = appNameOf(h.uuid, h.running) || 'otro juego';
    if (!await confirmDialog('Hay otro juego en marcha', `${hostName(h)} está ejecutando «${other}». Para abrir «${g.name}» hay que cerrarlo (se perderá lo no guardado).`, 'Cerrar y abrir', true)) return;
    PENDING = { uuid: h.uuid, id: s.id, name: g.full, hdr: s.hdr };
    USER.pushRecent(g.key);
    NATIVE.quit(h.uuid);
    return;
  }
  USER.pushRecent(g.key);
  NATIVE.launch(h.uuid, s.id, g.full, s.hdr);
}
