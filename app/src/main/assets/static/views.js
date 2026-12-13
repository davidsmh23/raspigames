/* RaspiGames — Inicio «Escena» y colecciones. Mismo planteamiento que el Inicio de RaspiMovie/RaspiMusic: portada con el juego del día a sangre,
 * barra de «en juego» arriba, y secciones distintas (imán, bento, décadas, cintas…) que se sortean una vez por sesión y se rellenan con los datos
 * de cada juego (meta.js) a medida que llegan: sin datos solo salen las que no los necesitan (seguir jugando, para esta noche, por consola…). */
'use strict';

/* ================================================================ utilidades */
const words = s => String(s).split(' ').map(w => `<span class="w">${esc(w)}</span>`).join(' ');
function eReveal(view) {
  const io = new IntersectionObserver(es => es.forEach(e => {
    if (e.target.classList.contains('e-ribbon')) e.target.classList.toggle('run', e.isIntersecting);
    else if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); }
  }), { rootMargin: '0px 0px -8% 0px', threshold: 0.05 });
  view.querySelectorAll('.e-rv, .e-ribbon').forEach(el => io.observe(el));
  view.querySelectorAll('.e-st').forEach(g => [...g.children].forEach((c, i) => c.style.setProperty('--i', Math.min(i, 8))));
}
const hashStr = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
const mulberry = a => () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const SESSION = Math.random().toString(36).slice(2);   // las secciones «Hecho para ti» se sortean una vez por sesión
/** Orden estable durante la sesión (no cambia al repintar) pero distinto en cada sesión. */
const shuffled = (list, salt) => list.map(g => [hashStr(g.key + SESSION + salt), g]).sort((a, b) => a[0] - b[0]).map(x => x[1]);
const todayKey = () => { const d = new Date(); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; };
const playable = g => !['apps', 'minecraft'].includes(g.platform);

/** Juego del día: uno por día, fijo hasta mañana (se guarda). Prefiere los que ya tienen imagen y datos y los que llevan tiempo sin jugarse. */
function dailyPick() {
  const gs = games().filter(playable);
  if (!gs.length) return null;
  const st = store.get('daily', null);
  if (st && st.d === todayKey()) { const g = LIB.get(st.k); if (g && !USER.isHidden(g.key)) return g; }
  const rnd = mulberry(hashStr(todayKey())), recent = new Set(USER.recent.slice(0, 6).map(r => r.k));
  const w = gs.map(g => { const m = metaOf(g); return Math.max(.05, 1 + (m?.hero ? 2 : 0) + (m?.desc ? .5 : 0) + ((m?.rating || 0) >= 80 ? 1 : 0) + (recent.has(g.key) ? -.8 : .6)); });
  let r = rnd() * w.reduce((a, b) => a + b, 0), i = 0;
  for (; i < gs.length - 1; i++) { r -= w[i]; if (r <= 0) break; }
  store.set('daily', { d: todayKey(), k: gs[i].key });
  return gs[i];
}

/** Juegos parecidos a g: de su misma consola o con algún género en común (los que comparten género, primero). */
function similarTo(g, n = 14) {
  const mg = metaOf(g)?.genres || [];
  return games().filter(x => x.key !== g.key && playable(x)).map(x => {
    const xg = metaOf(x)?.genres || [], common = xg.filter(t => mg.includes(t)).length;
    return [common * 2 + (x.platform === g.platform ? 1 : 0), x];
  }).filter(([s]) => s > 0).sort((a, b) => b[0] - a[0] || L.byName(a[1], b[1])).slice(0, n).map(([, x]) => x);
}

const greetWord = () => { const h = new Date().getHours(); return h < 7 ? 'Buenas noches' : h < 14 ? 'Buenos días' : h < 21 ? 'Buenas tardes' : 'Buenas noches'; };
const GENRE_COLORS = [['#4f8cff', '#8b6cff'], ['#3fd0ff', '#4f8cff'], ['#8b6cff', '#ff5fa2'], ['#34d399', '#3fd0ff'], ['#ffb05c', '#ff5f7a'], ['#4f8cff', '#34d399'], ['#ff5f7a', '#8b6cff'], ['#3fd0ff', '#8b6cff']];
const GENRE_ICONS = { 'Acción': 'bolt', 'Aventura': 'globe', 'Rol': 'star', 'Plataformas': 'play', 'Carreras': 'bolt', 'Lucha': 'bolt', 'Deportes': 'dice', 'Puzles': 'dice', 'Estrategia': 'grid', 'Simulación': 'monitor', 'Disparos': 'bolt', 'Terror': 'alert', 'Mundo abierto': 'globe', 'Supervivencia': 'alert' };

/* ================================================================ en marcha */
/** Juegos que se están ejecutando ahora mismo en algún equipo. */
function runningGames() {
  const out = [];
  for (const h of HOSTS.values()) if (h.running) { const name = appNameOf(h.uuid, h.running), g = name ? LIB.get(L.keyOf(name)) : null; out.push({ h, g, name: g ? g.name : (name || 'Un juego') }); }
  return out;
}
const runBarHtml = r => `<div class="run-bar" data-sec="run-${esc(r.h.uuid)}" role="group" aria-label="Juego en marcha"><span class="run-art">${r.g ? art(r.g) : `<span class="g-art" data-i="▶"></span>`}</span>
  <span class="run-tx"><small><i class="run-dot"></i>En juego · ${esc(hostName(r.h))}</small><b>${esc(r.name)}</b></span>
  <button class="run-btn go" data-a="runcont" data-u="${esc(r.h.uuid)}" aria-label="Continuar">${I('play')}</button>
  <button class="run-btn end" data-a="runend" data-u="${esc(r.h.uuid)}" aria-label="Terminar">${I('stop')}</button></div>`;

/** Terminar necesita pulsar dos veces: la primera arma el botón (rojo, con un ✓) y la segunda confirma. Se desarma solo a los 3,5 s. */
function runEnd(b) {
  if (b.classList.contains('armed')) { clearTimeout(b._t); b.classList.remove('armed'); NATIVE?.quit(b.dataset.u); toast('Terminando el juego…', 'stop'); return; }
  b.classList.add('armed'); b.innerHTML = I('check'); haptic('long');
  toast('Pulsa otra vez para terminar el juego', 'alert', 2800);
  b._t = setTimeout(() => { b.classList.remove('armed'); b.innerHTML = I('stop'); }, 3500);
}
function runContinue(b) {
  const h = HOSTS.get(b.dataset.u); if (!h || !NATIVE) return;
  const a = (APPS[h.uuid] || []).find(x => x.id === h.running);
  if (a) NATIVE.launch(h.uuid, a.id, a.name, !!a.hdr);   // el mismo id que está en marcha: Moonlight reanuda
}

/* ================================================================ Inicio */
function consoleChip(c) {
  return `<a class="c-card con" href="#/collection/${enc(c.id)}"><span class="c-con" style="--ga:${L.platformOf(c.platform).c[0]};--gb:${L.platformOf(c.platform).c[1]}">${RGArt.consoleArt(c.platform)}</span><b>${esc(c.name)}</b><em>${plural(c.games.length, 'juego', 'juegos')}</em></a>`;
}
function bigCard(g) {
  const m = metaOf(g), pl = L.platformOf(g.platform), hue = Math.round(RGTint.hueOfHex(pl.c[0]));
  return `<a class="e-big" href="${gameHref(g)}" data-k="${esc(g.key)}" style="--h:${hue}">${cover(g) || `<span class="ph">${I('controller')}</span>`}<span class="e-big-sh"></span>
    <span class="e-tag">${m?.rating ? '★ ' + (m.rating / 10).toFixed(1) : esc((pl.short || pl.name).toUpperCase().slice(0, 12))}</span>
    <span class="e-big-t"><b>${esc(g.name)}</b><em>${esc([m?.year, (m?.genres || [])[0], pl.name].filter(Boolean).join(' · '))}</em></span>
    <span class="e-play sm" data-a="playit" data-k="${esc(g.key)}" role="button" aria-label="Jugar">${I('play')}</span></a>`;
}

function homeData() {
  const gs = games().filter(playable), rec = L.recentGames(LIB, USER, 16), recSet = new Set(USER.recent.map(r => r.k));
  const cs = cols();
  const withMeta = gs.filter(g => metaOf(g));
  const unplayed = gs.filter(g => !recSet.has(g.key));
  const tonight = shuffled(unplayed.length >= 4 ? unplayed : gs, 'tonight').slice(0, 10);
  const gems = shuffled(withMeta.filter(g => (metaOf(g).rating || 0) >= 80 && !recSet.has(g.key)), 'gems').slice(0, 24);
  const last = USER.recent.map(r => LIB.get(r.k)).find(g => g && !USER.isHidden(g.key));
  const fresh = gs.filter(g => FIRST && FIRST[g.key] && FIRST[g.key] > Date.now() - 14 * 864e5).sort((a, b) => FIRST[b.key] - FIRST[a.key]).slice(0, 14);
  const gc = new Map();
  for (const g of withMeta) for (const t of metaOf(g).genres || []) gc.set(t, (gc.get(t) || 0) + 1);
  const genres = [...gc].filter(([, n]) => n >= 2).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([name, n], i) => ({ name, n, c: GENRE_COLORS[i % GENRE_COLORS.length], art: shuffled(withMeta.filter(g => metaOf(g).genres.includes(name)), 'g' + name).slice(0, 3) }));
  const dc = new Map();
  for (const g of withMeta) { const y = metaOf(g).year; if (y) { const d = Math.floor(y / 10) * 10; dc.set(d, (dc.get(d) || 0) + 1); } }
  const decades = [...dc].filter(([, n]) => n >= 2).sort((a, b) => b[0] - a[0]).map(([d, n], i) => ({ d, n, h: [215, 260, 190, 330, 25, 10, 200, 350][i % 8], cover: shuffled(withMeta.filter(g => Math.floor(metaOf(g).year / 10) * 10 === d), 'd' + d)[0] }));
  return { gs, rec, tonight, gems, last, fresh, genres, decades, consoles: cs.filter(c => c.kind === 'auto'), favs: gs.filter(g => USER.isFav(g.key)), played: recSet.size };
}

function vHome(_a, _b, view) {
  setHeader(view, tr('Inicio'));
  const hs = [...HOSTS.values()], D = homeData(), daily = dailyPick(), runs = runningGames();
  const online = hs.filter(h => h.state === 'online').length;
  const sec = (title, body, { more = '', eyebrow = '', cls = '' } = {}) => body ? `<section class="e-sec e-rv ${cls}" data-sec="s-${esc(title)}">${eHead(title, more, eyebrow)}${body}</section>` : '';
  const link = (kind, n) => D[kind] && D[kind].length > n ? `<a class="e-link" href="#/list/${kind}">Ver todo</a>` : '';

  // 1) barra de «en juego»: continuar o terminar (solo iconos)
  const runHtml = runs.map(runBarHtml).join('');

  // 2) portada: el juego del día a sangre (su imagen panorámica si hay datos; si no, la carátula) con su título grande y de colores (como el logo de
  // la película destacada de RaspiMovie): el logo del juego si lo tiene y, si no, el nombre con los colores de su carátula. Sin saludo.
  let hero;
  if (daily) {
    const m = metaOf(daily), pl = L.platformOf(daily.platform), c = pl.c, pal = TINTS.get(daily.key) || platPalette(daily);
    const img = m?.hero ? `<img src="${esc(m.hero)}" ${m.hero2 ? `data-alt="${esc(m.hero2)}" ` : ''}alt="">` : cover(daily, true).replace('class="cv"', 'class="cv cover-bg"');
    const meta = [m?.year, (m?.genres || []).slice(0, 2).join(', '), esc(pl.name), m?.rating ? `<span class="star">★ ${(m.rating / 10).toFixed(1)}</span>` : ''].filter(Boolean);
    const tv = RGTint.vars(pal), accent = ['--tint', '--e-tint2', '--e-warm', '--e-soft', '--tint-soft', '--e-glow', '--m1', '--m2', '--m3', '--e-grad', '--e-btn'].map(k => `${k}:${tv[k]}`).join(';');
    hero = `<section class="m-hero g-hero${m?.hero ? '' : ' nocap'}" data-sec="hero" data-k="${esc(daily.key)}" style="--ga:${c[0]};--gb:${c[1]};${accent}"><div class="m-hero-bg">${img}</div><div class="m-hero-sh"></div>
      <div class="m-hero-fill"></div>
      <div class="m-hero-in"><span class="e-eyebrow e-in" style="--d:0">Juego del día</span>
      ${m?.logo ? `<img class="m-logo e-in" style="--d:2" src="${esc(m.logo)}" alt="${esc(daily.name)}">` : ''}<h2 class="e-title m-ft g-title"><span class="e-grad">${words(daily.name)}</span></h2>
      <div class="m-meta e-in" style="--d:3">${meta.map(x => `<span>${x}</span>`).join('<i class="dot"></i>')}</div>
      <div class="e-chips e-in" style="--d:5"><button class="e-chip solid" data-a="featplay">${I('play')}Jugar</button><a class="e-chip" href="${gameHref(daily)}">${I('info')}Más información</a></div></div></section>`;
  } else hero = `<section class="e-hero m-greet" data-sec="hero"><div class="e-mesh" aria-hidden="true"><i></i><i></i><i></i></div><div class="e-hero-in"><h1 class="e-title"><span class="e-grad">${words('RaspiGames')}</span></h1><p class="hero-sub">${esc(hs.length ? `${plural(hs.length, 'equipo', 'equipos')}${online ? ` · ${online} en línea` : ''}` : 'Tus juegos, en cualquier pantalla')}</p></div></section>`;

  // 3) avisos: equipos sin emparejar
  const attention = hs.filter(x => x.state === 'online' && !isPaired(x)).map(x => `<div class="h-list" data-sec="att-${esc(x.uuid)}" style="padding-top:0"><button class="h-card" data-a="pair" data-u="${esc(x.uuid)}"><div class="h-top"><span class="h-ic">${I('monitor')}</span><span class="h-tx"><b><span>Empareja ${esc(hostName(x))}</span></b><small>Toca para empezar: necesita un PIN</small></span>${I('chevR')}</div></button></div>`).join('');

  let body = '';
  if (!hs.length) body = emptyBox('monitor', 'Añade tu primer equipo', 'Escribe la IP del PC con Sunshine o Wolf y tus juegos aparecerán aquí, ordenados por consola.', `<button class="pill solid" data-a="add">${I('plus')}Añadir equipo</button>`);
  else if (!D.gs.length) body = emptyBox('controller', 'Aún no hay juegos', online ? 'Empareja el equipo y aparecerán aquí.' : 'Enciende el equipo o despiértalo desde la pestaña Equipos.');
  else {
    body += sec('Seguir jugando', D.rec.length ? `<div class="hscroll g e-st">${D.rec.map(gameCard).join('')}</div>` : '');
    body += sec('Para esta noche', D.tonight.length >= 2 ? `<div class="e-snap e-st">${D.tonight.slice(0, 8).map(bigCard).join('')}</div>` : '', { eyebrow: 'Hecho para ti', more: link('tonight', 8) });
    if (D.gs.length >= 4) body += `<section class="e-sec e-rv" data-sec="surprise"><button class="g-surprise" data-a="surprise"><span class="g-surprise-ic">${I('dice')}</span><span class="g-surprise-t"><small>Sorpréndeme</small><b>¿No sabes a qué jugar?</b><em>Deja que elija por ti</em></span>${I('chevR')}</button></section>`;
    body += sec('Joyas por descubrir', D.gems.length >= 4 ? `<div class="hscroll g e-st">${D.gems.slice(0, 14).map(gameCard).join('')}</div>` : '', { eyebrow: 'Muy valorados y sin jugar', more: link('gems', 14) });
    body += sec(`Porque jugaste «${D.last ? D.last.name : ''}»`, D.last && similarTo(D.last).length >= 3 ? `<div class="hscroll g e-st">${similarTo(D.last).map(gameCard).join('')}</div>` : '');
    body += sec('Recién llegados', D.fresh.length >= 1 ? `<div class="hscroll g e-st">${D.fresh.map(gameCard).join('')}</div>` : '', { eyebrow: 'Novedades en tu biblioteca' });
    body += sec('Tus favoritos', D.favs.length >= 2 ? `<div class="hscroll g e-st">${D.favs.slice(0, 14).map(gameCard).join('')}</div>` : '', { more: `<a class="e-link" href="#/collection/fav">Ver todo</a>` });
    body += sec('¿Qué te apetece?', D.genres.length >= 3 ? `<div class="e-bento e-st">${D.genres.map((g, k) => `<a class="e-vibe${k === 0 || (k === D.genres.length - 1 && D.genres.length % 2 === 0) ? ' wide' : ''}" href="#/genre/${enc(g.name)}" style="--a:${g.c[0]};--b:${g.c[1]}">
      <span class="e-vibe-ic">${I(GENRE_ICONS[g.name] || 'controller')}</span><b>${esc(g.name)}</b><em>${plural(g.n, 'juego', 'juegos')}</em>
      <span class="e-stack">${g.art.map(x => cover(x, true).replace('class="cv"', 'class="cv" style="height:57px;width:38px;object-fit:cover"')).join('')}</span></a>`).join('')}</div>` : '', { eyebrow: 'Géneros' });
    body += sec('Viaje en el tiempo', D.decades.length >= 2 ? `<div class="e-row e-decs e-st">${D.decades.map(d => `<a class="e-dec" href="#/decade/${d.d}" style="--h:${d.h}">${d.cover ? cover(d.cover, true) : ''}<span class="e-dec-sh"></span><b>${d.d >= 2000 ? d.d : "'" + String(d.d).slice(2)}<small>s</small></b><em>${plural(d.n, 'juego', 'juegos')}</em></a>`).join('')}</div>` : '', { eyebrow: 'Décadas' });
    body += sec('Por consola', D.consoles.length >= 2 ? `<div class="hscroll con-row e-st">${D.consoles.map(consoleChip).join('')}</div>` : '', { more: `<a class="e-link" href="#/collections">Ver todo</a>` });
    body += `<section class="e-sec e-rv" data-sec="stats"><div class="e-stats e-st"><div><b class="e-grad">${D.gs.length.toLocaleString('es')}</b><em>juegos</em></div><div><b class="e-grad">${D.consoles.length}</b><em>consolas y plataformas</em></div><div><b class="e-grad">${hs.length}</b><em>${hs.length === 1 ? 'equipo' : 'equipos'}</em></div><div><b class="e-grad">${D.played}</b><em>jugados con la app</em></div></div></section>`;
  }
  view.innerHTML = `<div class="e-home${runs.length ? ' has-run' : ''}">${runHtml}${hero}${attention}${body}<div style="height:24px"></div></div>`;
  view._page.el.classList.add('e-page');
  wireActions(view, {
    add: addSheet, pair: b => pairSheet(HOSTS.get(b.dataset.u)),
    runcont: runContinue, runend: runEnd,
    featplay: () => daily && play(daily),
    playit: b => { const g = LIB.get(b.dataset.k); if (g) play(g); },
    surprise: () => surpriseSheet(),
  });
  eReveal(view);
  if (daily && !TINTS.has(daily.key)) tintHero(daily);   // colores de su carátula (se leen del canvas) → título de la portada
}

/** Colores reales de la carátula del juego del día: se calculan una vez y se pintan en la portada (y se guardan para la ficha). */
async function tintHero(g) {
  const url = coverUrl(g); if (!url) return;
  const pal = await RGTint.fromImage(url);
  if (!pal) return;
  TINTS.set(g.key, pal);
  const el = document.querySelector(`.g-hero[data-k="${CSS.escape(g.key)}"]`);
  if (el) { const tv = RGTint.vars(pal); for (const k of ['--tint', '--e-tint2', '--e-warm', '--e-soft', '--tint-soft', '--e-glow', '--m1', '--m2', '--m3', '--e-grad', '--e-btn']) el.style.setProperty(k, tv[k]); }
}

/** «Sorpréndeme»: propone un juego al azar (mejor uno que no se haya jugado) con opción de jugarlo, ver su ficha u otro. */
function surpriseSheet(prev) {
  const recent = new Set(USER.recent.map(r => r.k));
  let pool = games().filter(g => playable(g) && g.key !== prev && !recent.has(g.key));
  if (pool.length < 2) pool = games().filter(g => playable(g) && g.key !== prev);
  if (!pool.length) return toast('Aún no hay juegos', 'alert');
  const g = pool[Math.floor(Math.random() * pool.length)], pl = L.platformOf(g.platform), m = metaOf(g);
  openSheet(`<div class="sgroup"><div class="s-head"><span class="g-art" style="width:54px;flex:none;--ga:${pl.c[0]};--gb:${pl.c[1]}" data-i="${esc(L.initials(g.name))}">${cover(g)}</span><div class="r-text"><div class="r-title">${esc(g.name)}</div><div class="r-sub">${esc([m?.year, (m?.genres || [])[0], pl.name].filter(Boolean).join(' · '))}</div></div></div>
    ${item('play', 'play', 'Jugar ahora')}${item('info', 'info', 'Ver la ficha')}${item('again', 'dice', 'Otro')}</div>${cancelGroup()}`, a => {
    closeSheet();
    if (a === 'play') setTimeout(() => play(g), 330); else if (a === 'info') go(gameHref(g)); else if (a === 'again') setTimeout(() => surpriseSheet(g.key), 330);
  });
}

/* ================================================================ colecciones */
/** Tarjeta de colección: las de consola llevan su ilustración; las propias y favoritos, un mosaico de carátulas. */
function colCard(c) {
  if (c.kind === 'auto') return consoleChip(c);
  const top = c.games.slice(0, 4), pc = ['#243056', '#131a33'];
  const cells = [0, 1, 2, 3].map(i => `<span>${top[i] ? cover(top[i], true) : ''}</span>`).join('');
  return `<a class="c-card" href="#/collection/${enc(c.id)}"><span class="c-mos" style="--ga:${pc[0]};--gb:${pc[1]}">${cells}${top.length ? '' : `<span class="c-glyph">${I(c.icon || 'folder')}</span>`}</span><b>${esc(c.name)}</b><em>${plural(c.games.length, 'juego', 'juegos')}</em></a>`;
}

function vCollections(_a, _b, view) {
  setHeader(view, tr('Colecciones'));
  const cs = cols(), mine = cs.filter(c => c.kind !== 'auto'), auto = cs.filter(c => c.kind === 'auto');
  let h = lt(tr('Colecciones'), games().length ? 'Se ordenan solas por consola según el título de cada juego. Crea también las tuyas.' : '');
  h += eHead('Mis colecciones') + `<div class="c-grid">${mine.map(colCard).join('')}<button class="c-new" data-a="new">${I('plus')}Nueva colección</button></div>`;
  if (auto.length) h += eHead('Por consola') + `<div class="c-grid">${auto.map(colCard).join('')}</div>`;
  else h += emptyBox('grid', 'Sin juegos todavía', 'Añade un equipo y empareja para que se creen las colecciones por consola.');
  view.innerHTML = h;
  wireActions(view, { new: () => newCollectionDialog() });
}

function vCollection(id, _b, view) {
  const c = cols().find(x => x.id === id);
  if (!c) { setHeader(view, ''); view.innerHTML = emptyBox('folder', 'Esta colección no tiene juegos', 'Quizá se vació o la eliminaste.'); return; }
  const user = c.kind === 'user';
  setHeader(view, c.name, { right: user ? `<button class="icon-round" data-a="menu" aria-label="Más">${I('more')}</button>` : avatarBtn() });
  let h;
  if (c.kind === 'auto') {   // la consola, con su ilustración, a toda la cabecera
    const pl = L.platformOf(c.platform);
    h = `<section class="col-hero" style="--ga:${pl.c[0]};--gb:${pl.c[1]}"><div class="col-hero-art">${RGArt.consoleArt(c.platform)}</div><h1 class="e-title col-t">${words(c.name)}</h1><p class="col-s">${plural(c.games.length, 'juego', 'juegos')} · se ordena sola por el título</p></section>`;
  } else h = lt(c.name, plural(c.games.length, 'juego', 'juegos'));
  if (user) h += `<button class="addsongs" data-a="pick">${I('plus')}<span>Añadir juegos</span></button>`;
  h += c.games.length ? gameRow(c.games) : emptyBox('folder', 'Colección vacía', 'Añade juegos desde su ficha o elígelos aquí.', user ? `<button class="pill solid" data-a="pick">Añadir juegos</button>` : '');
  view.innerHTML = h;
  wireActions(view, {
    pick: () => go(`#/pick/${enc(id)}`),
    menu: () => openSheet(`<div class="sgroup"><div class="s-title">${esc(c.name)}</div>${item('pick', 'plus', 'Añadir o quitar juegos')}${item('rename', 'pencil', 'Cambiar el nombre')}${item('del', 'trash', 'Eliminar colección')}</div>${cancelGroup()}`, async a => {
      closeSheet();
      if (a === 'pick') go(`#/pick/${enc(id)}`);
      else if (a === 'rename') setTimeout(() => promptDialog('Cambiar el nombre', '', c.name, 'Guardar', n => { if (USER.renameCollection(id, n)) { toast('Nombre cambiado', 'check'); repaint(); } }), 330);
      else if (a === 'del') setTimeout(async () => { if (await confirmDialog('¿Eliminar «' + c.name + '»?', 'Los juegos no se borran, solo la colección.', 'Eliminar')) { USER.deleteCollection(id); toast('Colección eliminada', 'check'); history.back(); repaint(); } }, 330);
    }),
  });
}

/* ================================================================ género, década y listas del Inicio */
function listPage(view, title, sub, list, empty) {
  setHeader(view, title);
  view.innerHTML = lt(title, sub) + (list.length ? gameRow(list) : emptyBox('controller', 'Todavía no hay nada aquí', empty || 'Cuando haya datos de los juegos aparecerán.'));
}
function vGenre(name, _b, view) { const list = games().filter(g => (metaOf(g)?.genres || []).includes(name)); listPage(view, name, plural(list.length, 'juego', 'juegos'), list, 'Los géneros salen de los datos de cada juego, que se van descargando poco a poco.'); }
function vDecade(d, _b, view) { const n = +d, list = games().filter(g => { const y = metaOf(g)?.year; return y && y >= n && y < n + 10; }); listPage(view, `${n >= 2000 ? n : "'" + String(n).slice(2)}s`, plural(list.length, 'juego', 'juegos'), list, 'Los años salen de los datos de cada juego, que se van descargando poco a poco.'); }
function vList(kind, _b, view) {
  const D = homeData();
  const T = { tonight: ['Para esta noche', 'tonight'], gems: ['Joyas por descubrir', 'gems'], recent: ['Seguir jugando', 'rec'], fresh: ['Recién llegados', 'fresh'] }[kind] || ['Juegos', 'gs'];
  const list = kind === 'tonight' ? shuffled(D.gs.filter(g => !USER.recent.some(r => r.k === g.key)), 'tonight').slice(0, 40) : kind === 'gems' ? D.gems : D[T[1]] || [];
  listPage(view, T[0], plural(list.length, 'juego', 'juegos'), list);
}
