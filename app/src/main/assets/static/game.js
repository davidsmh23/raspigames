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
  setHeader(view, g.name, { right: '' });   // en la ficha no va el botón de Ajustes
  view._page.nav.classList.add('pnav-game');   // barra propia: atrás redondo (sin texto) y el nombre centrado en dos líneas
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
  const shots = (m?.shots || []).length ? `<section class="d-sec"><h3>Capturas</h3><div class="d-shots">${m.shots.map(s => `<img src="${esc(xi(s.t))}" alt="" loading="lazy">`).join('')}</div></section>` : '';
  const sim = similarTo(g, 12);
  view.innerHTML = `<div class="d-wrap" style="--ga:${c[0]};--gb:${c[1]}">
    <section class="m-hero g-hero d-hero${hm.cls}"><div class="m-hero-bg">${hm.html}</div><div class="m-hero-sh"></div><div class="m-hero-fill"></div>
      <div class="m-hero-in">${logoImg(logoOf(g), g.name, 1)}<h1 class="e-title m-ft g-title d-title"><span class="e-grad">${words(g.name)}</span></h1>
        ${g.sub ? `<p class="d-sub">${esc(g.sub)}</p>` : ''}${metaLine ? `<p class="d-meta">${esc(metaLine)}</p>` : ''}
        <div class="d-tags">${running ? '<span class="d-tag run"><i class="run-dot"></i>En juego</span>' : ''}${tags}</div></div></section>
    <div class="d-play"><button class="pill solid" data-a="play">${I('play')}${running ? 'Volver al juego' : 'Jugar'}</button></div>
    <div class="d-acts"><button data-a="fav" class="${fav ? 'on' : ''}">${I('heart')}<span>${fav ? 'En favoritos' : 'Favorito'}</span></button><button data-a="cols">${I('folder')}<span>Colecciones</span></button><button data-a="more2">${I('more')}<span>Más</span></button></div>
    <section class="d-sec"><h3>Acerca del juego</h3>${desc}</section>
    <section class="d-sec"><h3>Datos</h3><div class="d-facts">${facts}</div></section>
    ${shots}
    ${sim.length >= 3 ? `<section class="d-sec"><h3>Más como este</h3></section><div class="hscroll g">${sim.map(gameCard).join('')}</div>` : ''}
    ${m && m.src ? `<p class="d-src">Datos de ${m.url ? `<a href="${esc(m.url)}" data-ext>${esc(m.src)}</a>` : esc(m.src)}. Las imágenes y textos son de sus autores.${artOf(g) ? ' Póster y logo de <a href="https://www.steamgriddb.com" data-ext>SteamGridDB</a>.' : ''}</p>` : artOf(g) ? `<p class="d-src">Póster y logo de <a href="https://www.steamgriddb.com" data-ext>SteamGridDB</a>.</p>` : ''}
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
    more2: () => openSheet(`<div class="sgroup"><div class="s-title">${esc(g.name)}</div>${isG ? item('edit', 'pencil', 'Editar datos', '<span class="meta">nombre, portada, género…</span>') : ''}${item('plat', 'swap', 'Cambiar de consola', `<span class="meta">${esc(pl.name)}</span>`)}${item('hide', 'eyeoff', 'Ocultar este juego')}</div>${cancelGroup()}`, a => {
      closeSheet();
      if (a === 'edit') setTimeout(() => go(`#/edit/${enc(g.key)}`), 330);
      else if (a === 'plat') setTimeout(() => platformSheet(g), 330);
      else if (a === 'hide') { USER.setHidden(g.key, true); toast('Juego oculto. Puedes mostrarlo en Ajustes.', 'eyeoff', 3200); history.back(); repaint(); }
    }),
  });
}

/* ================================================================ editar datos (como en Tapedeck): parte de lo que hay y deja buscar otros títulos
 * Buscar → resultados de Wikipedia (es/en), Steam y, con clave, SteamGridDB. Al elegir uno, sus datos quedan FIJADOS (la búsqueda automática ya no los
 * cambia). Además: portada y logo a elegir entre los encontrados, y nombre, año, géneros y consola a mano. «Restablecer» vuelve a lo automático. */
const ED = { key: '', q: '', res: null, busy: false, sgdb: null, sgdbFor: 0 };
const cleanTitle = t => String(t || '').replace(/\s*\((?:videojuego|video ?game)[^)]*\)\s*$/i, '').replace(/[™®©]/g, '').replace(/\s+/g, ' ').trim();
const sgdbOn = () => !!NATIVE?.sgdb && hasSgdbKey() && !store.get('sgdbBad', 0);
function vEdit(key, _b, view) {
  const g = LIB.get(key);
  if (!g) { setHeader(view, ''); view.innerHTML = emptyBox('alert', 'Juego no encontrado', 'Puede que ya no esté en tu equipo.'); return; }
  if (ED.key !== key) Object.assign(ED, { key, q: cleanTitle(g.name), res: null, busy: false, sgdb: null, sgdbFor: 0 });
  setHeader(view, 'Editar datos', { right: `<button class="linkbtn" data-back style="padding:0 12px;height:44px;font-weight:600;color:var(--tint)">Hecho</button>` });
  const draw = () => {
    const g2 = LIB.get(key) || g, m = metaOf(g2), a = artOf(g2), e = editOf(g2) || {}, pl = L.platformOf(g2.platform), c = pl.c, cs = coverSrc(g2);
    const line = [m?.year, (m?.genres || []).slice(0, 3).join(', ')].filter(Boolean).join(' · ');
    // portada: automática, la del equipo, la de Steam, la de Wikipedia y las de SteamGridDB
    const b = bestSource(g2), host = b ? `/__cover/${enc(b.s.uuid)}/${b.s.id}` : '';
    const posters = [], seenP = new Set(), addP = (u, nl, t) => { if (u && !seenP.has(u)) { seenP.add(u); posters.push({ u, nl: !!nl, t: t || u }); } };
    addP(host, false); addP(m?.poster, false); addP(m?.art, false); if (a) { addP(a.nl, true); addP(a.poster, false); }
    for (const x of (ED.sgdb && ED.sgdb.posters) || []) addP(x.u, x.nl, x.t);
    const curP = e.poster?.u || '';
    const pTile = (u, t, on, lbl) => `<button class="ed-pk${on ? ' on' : ''}" data-a="${u ? 'pp:' + esc(u) : 'pp'}" style="--ga:${c[0]};--gb:${c[1]}">${t ? `<img src="${esc(xi(t))}" alt="" loading="lazy">` : `<span>${esc(lbl)}</span>`}<i>${I('check')}</i></button>`;
    const pRow = pTile('', '', !curP, 'Automática') + posters.map(p => pTile(p.u, p.t, p.u === curP)).join('');
    // logo: automático, ninguno (el nombre en grande), el de los datos y los de SteamGridDB
    const logos = [], seenL = new Set(), addL = (u, t) => { if (u && !seenL.has(u)) { seenL.add(u); logos.push({ u, t: t || u }); } };
    addL(m?.logo); addL(a?.logo); for (const x of (ED.sgdb && ED.sgdb.logos) || []) addL(x.u, x.t);
    const curL = e.logo || '';
    const lTile = (v, t, lbl) => `<button class="ed-lg${(curL || '') === v ? ' on' : ''}" data-a="lg:${esc(v)}">${t ? `<img src="${esc(xi(t))}" alt="" loading="lazy">` : `<span>${esc(lbl)}</span>`}<i>${I('check')}</i></button>`;
    const lRow = lTile('', '', 'Automático') + lTile('none', '', 'Sin logo') + logos.map(l => lTile(l.u, l.t)).join('');
    const res = ED.res, resHtml = ED.busy ? `<div class="d-skel" aria-label="Buscando"><i></i><i></i><i style="width:62%"></i></div>`
      : !res ? '' : !res.length ? `<p class="d-none">Sin resultados. Prueba con otro nombre (en inglés suele haber más).</p>`
      : res.map((r, i) => `<button class="pk-row ed-r" data-a="use:${i}"><span class="pk-th" style="--ga:${c[0]};--gb:${c[1]}">${r.img ? `<img src="${esc(r.img)}" alt="" loading="lazy">` : `<span class="ed-ic">${I(r.kind === 'sgdb' ? 'palette' : r.kind === 'steam' ? 'monitor' : 'globe')}</span>`}</span>`
        + `<span class="pk-tx"><b>${esc(cleanTitle(r.name))}</b><em>${esc([r.kind === 'sgdb' ? 'Solo imágenes · SteamGridDB' : r.sub, r.desc || r.year].filter(Boolean).join(' · '))}</em></span>${I('chevR')}</button>`).join('');
    view.innerHTML = `<div class="ed"><div class="lt"><h1>Editar datos</h1></div>
      <div class="ed-now"><span class="ed-cv" style="--ga:${c[0]};--gb:${c[1]}">${cs.u ? `<img src="${esc(cs.u)}"${cs.alt} alt="">` : ''}</span>
        <div><b>${esc(g2.name)}</b><em>${esc([pl.name, line].filter(Boolean).join(' · '))}</em><small>${m && m.src ? `Datos de ${esc(m.src)}${META[key]?.pin ? ' · elegidos por ti' : ''}` : 'Sin datos todavía'}</small></div></div>
      <div class="set-h">Buscar otro juego</div>
      <form class="searchfield ed-q" id="ed-f">${I('search')}<input id="ed-q" type="search" enterkeyhint="search" value="${esc(ED.q)}" placeholder="Nombre del juego" autocomplete="off" autocapitalize="none" spellcheck="false"><button class="linkbtn" type="submit" style="font-weight:600;padding:0 6px">Buscar</button></form>
      <div id="ed-res">${resHtml}</div>
      <div class="set-h">Portada</div><div class="ed-scroll">${pRow}</div>
      <div class="set-h">Logo</div><div class="ed-scroll">${lRow}</div>
      ${sgdbOn() ? '' : `<div class="set-foot">Con una clave de SteamGridDB (Ajustes → Biblioteca) hay muchas más portadas y logos para elegir.</div>`}
      <div class="set-h">Datos</div><div class="group">
        ${row('name', 'pencil', 'Nombre', `<span class="meta">${esc(g2.name)}</span>`)}
        ${row('year', 'star', 'Año', `<span class="meta">${esc(m?.year ? String(m.year) : '—')}</span>`)}
        ${row('genres', 'grid', 'Género', `<span class="meta">${esc((m?.genres || []).join(', ') || '—')}</span>`)}
        ${row('plat', 'controller', 'Consola', `<span class="meta">${esc(pl.name)}</span>`)}</div>
      <div class="group" style="margin-top:22px">${row('reset', 'refresh', 'Restablecer datos automáticos', '', 'danger')}</div>
      <div style="height:40px"></div></div>`;
    $('#ed-f', view).addEventListener('submit', ev => { ev.preventDefault(); const q = $('#ed-q', view).value.trim(); if (q) { $('#ed-q', view).blur(); doSearch(q); } });
    $('#ed-q', view).addEventListener('input', ev => { ED.q = ev.target.value; });
  };
  const redraw = () => { if (view.isConnected) { const pg = view._page?.el, y = pg ? pg.scrollTop : 0; draw(); if (pg) pg.scrollTop = y; } };
  async function doSearch(q) {
    if (!NATIVE?.http) return toast('Solo disponible en la app', 'alert');
    ED.q = q; ED.busy = true; ED.res = null; redraw();
    const r = await RGMeta.searchAll(q, nativeGet, sgdbOn() ? sgdbGet : null);
    if (ED.key !== key) return;
    ED.busy = false; ED.res = r; redraw();
  }
  async function loadSgdbLists() {   // pósteres y logos del juego de SteamGridDB (para elegir), una vez por juego elegido
    const a = artOf(LIB.get(key) || g);
    if (!sgdbOn() || !a || !a.id || ED.sgdbFor === a.id) return;
    ED.sgdbFor = a.id;
    try { ED.sgdb = await RGMeta.sgdbById(a.id, sgdbGet, true); } catch { ED.sgdb = null; }
    if (ED.key === key) redraw();
  }
  async function useCandidate(r, withName) {
    const now = Date.now(), gg = LIB.get(key) || g;
    if (r.kind === 'sgdb') {
      toast('Cargando imágenes…', 'search');
      let a = null; try { a = await RGMeta.sgdbById(r.id, sgdbGet); } catch { /* */ }
      if (!a) return toast('SteamGridDB no tiene imágenes de ese juego', 'alert');
      ART[key] = { ...a, t: now, pin: 1 }; saveArt(); setEdit(key, { poster: null, logo: null });
      ED.sgdbFor = 0; toast('Imágenes actualizadas', 'check'); loadSgdbLists();
    } else {
      toast('Cargando datos…', 'search');
      const m = await RGMeta.detailsOf(r, nativeGet);
      if (!m) return toast('No se pudieron cargar los datos de ese resultado', 'alert');
      META[key] = { ...m, t: now, pin: 1 }; saveMeta();
      setEdit(key, { year: null, genres: null, poster: null, logo: null, ...(withName ? { name: cleanTitle(r.name) } : {}) });
      if (withName) rebuild();
      // las imágenes de SteamGridDB, con el nombre y el año elegidos (así no se cuela otro juego que se llame igual)
      if (sgdbOn()) { try { const a = await RGMeta.sgdbLookup(cleanTitle(r.name), r.kind === 'steam' ? r.id : '', sgdbGet, m.year || 0); ART[key] = a ? { ...a, t: Date.now(), pin: 1 } : { none: 1, t: Date.now(), pin: 1 }; } catch { /* se queda la anterior */ } }
      else ART[key] = { none: 1, t: now, pin: 1 };
      saveArt(); ED.sgdbFor = 0; ED.sgdb = null;
      if (m.needImg) imgPass();
      toast('Datos actualizados', 'check'); loadSgdbLists();
    }
    TINTS.delete(gg.key); staleOthers(); redraw();
  }
  view._page.refresh = redraw;
  wireActions(view, {
    name: () => promptDialog('Nombre del juego', 'Cómo se llama en la app. Para volver al del equipo, déjalo vacío.', (LIB.get(key) || g).name, 'Guardar', v => { setEdit(key, { name: (v || '').trim() || null }); rebuild(); staleOthers(); redraw(); }),
    year: () => promptDialog('Año', 'Año de lanzamiento. Vacío = el de los datos.', metaOf(LIB.get(key) || g)?.year ? String(metaOf(LIB.get(key) || g).year) : '', 'Guardar', v => {
      const y = parseInt(String(v || '').trim(), 10);
      if (String(v || '').trim() && !(y >= 1970 && y <= 2040)) return toast('Escribe un año entre 1970 y 2040', 'alert');
      setEdit(key, { year: y || null }); staleOthers(); redraw();
    }),
    genres: () => genresSheet(LIB.get(key) || g, () => { staleOthers(); redraw(); }),
    plat: () => platformSheet(LIB.get(key) || g),
    reset: async () => {
      if (!await confirmDialog('Restablecer datos', 'Se borran tus cambios (nombre, portada, logo, año, género y el juego elegido) y se vuelven a buscar solos.', 'Restablecer', true)) return;
      delete META[key]; delete ART[key]; delete EDIT[key]; store.set('edit', EDIT); saveMeta(); saveArt(); TINTS.delete(key);
      Object.assign(ED, { res: null, sgdb: null, sgdbFor: 0 });
      rebuild(); const gg = LIB.get(key); if (gg) enrich([gg], true); artPass(); staleOthers(); redraw(); toast('Datos restablecidos', 'check');
    },
  });
  // las acciones con valor (data-a="use:3", "pp:url", "lg:url") se atienden aquí
  if (!view._edClick) view._edClick = true, view.addEventListener('click', ev => {
    const bt = ev.target.closest('[data-a]'); if (!bt || !view.contains(bt)) return;
    const act = bt.dataset.a;
    if (act.startsWith('use:')) {
      const r = ED.res && ED.res[+act.slice(4)]; if (!r) return;
      const gg = LIB.get(key) || g, nm = cleanTitle(r.name);
      if (r.kind === 'sgdb') return useCandidate(r, false);
      openSheet(`<div class="sgroup"><div class="s-title">${esc(nm)}</div>${item('d', 'check', 'Usar sus datos')}${nm !== gg.name ? item('dn', 'pencil', 'Usar sus datos y su nombre') : ''}</div>${cancelGroup()}`, a => { closeSheet(); if (a === 'd' || a === 'dn') useCandidate(r, a === 'dn'); });
    } else if (act === 'pp' || act.startsWith('pp:')) {
      const u = act === 'pp' ? '' : act.slice(3), all = [...view.querySelectorAll('.ed-pk')];
      const nl = !!(u && ((ED.sgdb?.posters || []).find(x => x.u === u)?.nl || artOf(LIB.get(key) || g)?.nl === u));
      setEdit(key, { poster: u ? { u, nl } : null }); all.forEach(x => x.classList.toggle('on', x === bt)); staleOthers(); haptic();
    } else if (act.startsWith('lg:')) {
      const v = act.slice(3); setEdit(key, { logo: v || null }); view.querySelectorAll('.ed-lg').forEach(x => x.classList.toggle('on', x === bt)); staleOthers(); haptic();
    }
  });
  draw(); loadSgdbLists();
}
function genresSheet(g, then) {
  const cur = new Set(metaOf(g)?.genres || []);
  const render = () => `<div class="sgroup"><div class="s-title">Género de «${esc(g.name)}»</div>${RGMeta.GENRES.map(([n]) => `<button class="item" data-a="g:${esc(n)}">${I(cur.has(n) ? 'check' : 'grid')}<span class="grow">${esc(n)}</span></button>`).join('')}${item('auto', 'refresh', 'Los de los datos')}</div><div class="sgroup"><button class="item" data-a="ok">${I('check')}<span class="grow">Hecho</span></button></div>`;
  openSheet(render(), a => {
    if (a.startsWith('g:')) { const n = a.slice(2); if (cur.has(n)) cur.delete(n); else if (cur.size < 4) cur.add(n); else toast('Como mucho 4 géneros', 'alert', 1600); SH.innerHTML = render(); return; }
    if (a === 'auto') { setEdit(g.key, { genres: null }); closeSheet(); then(); return; }
    if (a === 'ok') { setEdit(g.key, { genres: [...cur] }); closeSheet(); then(); }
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
