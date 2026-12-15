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

/* cápsula flotante «En juego» (#mini, en el dock): la misma pieza que el minirreproductor de RaspiMusic. Está en TODAS las páginas mientras haya
 * un juego en marcha (también en la ficha del juego, con el dock recogido, y en Ajustes): ▶ vuelve al juego, ■ lo termina (dos toques), y el
 * resto de la cápsula abre la ficha del juego. Sustituye a la barra que había solo en el Inicio (2026-12-15). */
let RUN_MINI = '';
function syncRunMini() {
  const el = $('#mini'); if (!el) return;
  const runs = runningGames(), r = runs[0];
  document.body.classList.toggle('has-mini', !!r);
  if (!r) { el.hidden = true; RUN_MINI = ''; return; }
  el.hidden = false;
  const sig = [r.h.uuid, r.h.running, r.name, r.g?.key, runs.length, hostName(r.h), LANG].join('|');
  if (sig === RUN_MINI) return;
  RUN_MINI = sig;
  el.dataset.u = r.h.uuid; el.dataset.k = r.g ? r.g.key : '';
  $('#mini-art').innerHTML = r.g ? art(r.g) : `<span class="g-art" data-i="▶"></span>`;
  $('#mini-sub').innerHTML = `<i class="run-dot"></i>${esc(tr('En juego'))} · ${esc(hostName(r.h))}${runs.length > 1 ? ` · +${runs.length - 1}` : ''}`;
  $('#mini-title').textContent = r.name;
  const play = $('#mini-play'), end = $('#mini-next');
  play.dataset.u = end.dataset.u = r.h.uuid;
  play.innerHTML = I('play');
  if (!end.classList.contains('armed')) end.innerHTML = I('stop');
  play.setAttribute('aria-label', tr('Volver al juego')); end.setAttribute('aria-label', tr('Terminar'));
}
function wireRunMini() {
  const el = $('#mini'); if (!el || el._wired) return;
  el._wired = true;
  el.addEventListener('click', e => {
    const b = e.target.closest('button');
    if (b && b.id === 'mini-play') { haptic(); return runContinue(b); }
    if (b && b.id === 'mini-next') return runEnd(b);
    haptic();
    const k = el.dataset.k, g = k && LIB.get(k);
    if (g) go(gameHref(g)); else if (el.dataset.u) go('#/host/' + enc(el.dataset.u));
  });
  syncRunMini();
}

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
  return `<a class="c-card con" href="#/collection/${enc(c.id)}"><span class="c-con" style="--cb:${RGArt.brandBg(c.platform)}">${RGArt.consoleArt(c.platform)}</span><b>${esc(c.name)}</b><em>${plural(c.games.length, 'juego', 'juegos')}</em></a>`;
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
  const hs = [...HOSTS.values()], D = homeData(), daily = dailyPick();
  const online = hs.filter(h => h.state === 'online').length;
  const sec = (title, body, { more = '', eyebrow = '', cls = '' } = {}) => body ? `<section class="e-sec e-rv ${cls}" data-sec="s-${esc(title)}">${eHead(title, more, eyebrow)}${body}</section>` : '';
  const link = (kind, n) => D[kind] && D[kind].length > n ? `<a class="e-link" href="#/list/${kind}">Ver todo</a>` : '';

  // 1) «en juego»: ahora es la cápsula flotante del dock (syncRunMini), en todas las páginas

  // 2) portada: el juego del día a sangre (su imagen panorámica si hay datos; si no, la carátula) con su título grande y de colores (como el logo de
  // la película destacada de RaspiMovie): el logo del juego si lo tiene y, si no, el nombre con los colores de su carátula. Sin saludo.
  let hero;
  if (daily) {
    const m = metaOf(daily), pl = L.platformOf(daily.platform), c = pl.c, pal = TINTS.get(daily.key) || platPalette(daily);
    const hm = heroMedia(daily);
    const meta = [m?.year, (m?.genres || []).slice(0, 2).join(', '), esc(pl.name), m?.rating ? `<span class="star">★ ${(m.rating / 10).toFixed(1)}</span>` : ''].filter(Boolean);
    const tv = RGTint.vars(pal), accent = ['--tint', '--e-tint2', '--e-warm', '--e-soft', '--tint-soft', '--e-glow', '--m1', '--m2', '--m3', '--e-grad', '--e-btn'].map(k => `${k}:${tv[k]}`).join(';');
    hero = `<section class="m-hero g-hero${hm.cls}" data-sec="hero" data-k="${esc(daily.key)}" style="--ga:${c[0]};--gb:${c[1]};${accent}"><div class="m-hero-bg">${hm.html}</div><div class="m-hero-sh"></div>
      <div class="m-hero-fill"></div>
      <div class="m-hero-in"><span class="e-eyebrow e-in" style="--d:0">Juego del día</span>
      ${logoImg(logoOf(daily), daily.name, 2)}<h2 class="e-title m-ft g-title"><span class="e-grad">${words(daily.name)}</span></h2>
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
    if (D.gs.length >= 4) body += rouletteBanner();
    body += sec('Joyas por descubrir', D.gems.length >= 4 ? `<div class="hscroll g e-st">${D.gems.slice(0, 14).map(gameCard).join('')}</div>` : '', { eyebrow: 'Muy valorados y sin jugar', more: link('gems', 14) });
    body += sec(`Porque jugaste «${D.last ? D.last.name : ''}»`, D.last && similarTo(D.last).length >= 3 ? `<div class="hscroll g e-st">${similarTo(D.last).map(gameCard).join('')}</div>` : '');
    body += sec('Recién llegados', D.fresh.length >= 1 ? `<div class="hscroll g e-st">${D.fresh.map(gameCard).join('')}</div>` : '', { eyebrow: 'Novedades en tu biblioteca' });
    body += sec('Tus favoritos', D.favs.length >= 2 ? `<div class="hscroll g e-st">${D.favs.slice(0, 14).map(gameCard).join('')}</div>` : '', { more: `<a class="e-link" href="#/collection/fav">Ver todo</a>` });
    body += sec('¿Qué te apetece?', D.genres.length >= 3 ? `<div class="e-bento e-st">${D.genres.map((g, k) => `<a class="e-vibe${k === 0 || (k === D.genres.length - 1 && D.genres.length % 2 === 0) ? ' wide' : ''}" href="#/genre/${enc(g.name)}" style="--a:${g.c[0]};--b:${g.c[1]}">
      <span class="e-vibe-ic">${I(GENRE_ICONS[g.name] || 'controller')}</span><b>${esc(g.name)}</b><em>${plural(g.n, 'juego', 'juegos')}</em>
      <span class="e-stack">${g.art.map(x => cover(x, true).replace('class="cv"', 'class="cv" style="height:57px;width:38px;object-fit:cover"')).join('')}</span></a>`).join('')}</div>` : '', { eyebrow: 'Géneros' });
    body += sec('Viaje en el tiempo', D.decades.length >= 2 ? `<div class="e-row e-decs e-st">${D.decades.map(d => `<a class="e-dec" href="#/decade/${d.d}" style="--h:${d.h}">${d.cover ? cover(d.cover, true) : ''}<span class="e-dec-sh"></span><b>${d.d >= 2000 ? d.d : "'" + String(d.d).slice(2)}<small>s</small></b><em>${plural(d.n, 'juego', 'juegos')}</em></a>`).join('')}</div>` : '', { eyebrow: 'Décadas' });
    body += sec('Por consola', D.consoles.length >= 2 ? `<div class="hscroll con-row e-st">${D.consoles.map(consoleChip).join('')}</div>` : '', { more: `<a class="e-link" href="#/collections">Ver todo</a>` });
    body += `<section class="e-sec e-rv" data-sec="stats"><div class="e-stats e-st"><div><b class="e-grad">${D.gs.length.toLocaleString(LANG)}</b><em>juegos</em></div><div><b class="e-grad">${D.consoles.length}</b><em>consolas y plataformas</em></div><div><b class="e-grad">${hs.length}</b><em>${hs.length === 1 ? 'equipo' : 'equipos'}</em></div><div><b class="e-grad">${D.played}</b><em>jugados con la app</em></div></div></section>`;
  }
  view.innerHTML = `<div class="e-home">${hero}${attention}${body}<div style="height:24px"></div></div>`;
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

/* ================================================================ la Ruleta (como la de RaspiMovie: rueda en la pancarta y una cinta de carátulas que gira y frena en un juego) */
/* Rueda del banner: ocho cuñas, aro con bombillas, buje con un play y un brillo de cristal. Solo gira la rueda (g.rw-wheel). SVG propio, sin imágenes. */
function wheelSvg(uid) {
  const CX = 60, CY = 68, R = 46, pt = (r, deg) => { const a = (deg - 90) * Math.PI / 180; return [(CX + r * Math.cos(a)).toFixed(2), (CY + r * Math.sin(a)).toFixed(2)]; };
  const COL = [['#ff6f7c', '#c71f38'], ['#232c4d', '#0c1124'], ['#ffc47f', '#e9811f'], ['#232c4d', '#0c1124'], ['#74a9ff', '#2a5fdb'], ['#232c4d', '#0c1124'], ['#74e3ff', '#1596cf'], ['#232c4d', '#0c1124']];
  const defs = COL.map((c, i) => `<radialGradient id="${uid}c${i}" cx="${CX}" cy="${CY}" r="${R}" gradientUnits="userSpaceOnUse"><stop offset=".22" stop-color="${c[1]}"/><stop offset="1" stop-color="${c[0]}"/></radialGradient>`).join('');
  let wedges = '', seps = '', bulbs = '';
  for (let i = 0; i < 8; i++) {
    const a0 = i * 45 - 22.5, a1 = a0 + 45, [x0, y0] = pt(R, a0), [x1, y1] = pt(R, a1);
    wedges += `<path d="M${CX} ${CY}L${x0} ${y0}A${R} ${R} 0 0 1 ${x1} ${y1}Z" fill="url(#${uid}c${i})"/>`;
    seps += `<path d="M${CX} ${CY}L${x0} ${y0}" stroke="rgba(255,255,255,.4)" stroke-width=".9"/>`;
  }
  for (let i = 0; i < 16; i++) { const [x, y] = pt(51.2, i * 22.5), w = i % 2; bulbs += `<circle cx="${x}" cy="${y}" r="3.1" fill="${w ? '#bcdcff' : '#ffd79c'}" opacity=".22"/><circle cx="${x}" cy="${y}" r="1.55" fill="${w ? '#e4f1ff' : '#fff0d2'}"/>`; }
  return `<svg class="rw-svg" viewBox="0 0 120 128" aria-hidden="true"><defs>${defs}
    <linearGradient id="${uid}rim" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#4a5278"/><stop offset=".5" stop-color="#1b2038"/><stop offset="1" stop-color="#0b0e1b"/></linearGradient>
    <linearGradient id="${uid}hub" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ff4d5e"/><stop offset="1" stop-color="#4f8cff"/></linearGradient>
    <linearGradient id="${uid}pin" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ff8a95"/><stop offset="1" stop-color="#ff4d5e"/></linearGradient>
    <linearGradient id="${uid}gl" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".34"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>
    <clipPath id="${uid}cl"><circle cx="${CX}" cy="${CY}" r="${R}"/></clipPath></defs>
    <circle cx="${CX}" cy="${CY}" r="57" fill="rgba(0,0,0,.35)"/>
    <g class="rw-wheel"><circle cx="${CX}" cy="${CY}" r="56" fill="url(#${uid}rim)"/><circle cx="${CX}" cy="${CY}" r="56" fill="none" stroke="rgba(255,255,255,.28)" stroke-width="1"/>
      <circle cx="${CX}" cy="${CY}" r="47.6" fill="#080a14"/>${bulbs}${wedges}${seps}
      <circle cx="${CX}" cy="${CY}" r="${R}" fill="none" stroke="rgba(255,255,255,.3)" stroke-width="1"/><circle cx="${CX}" cy="${CY}" r="24" fill="none" stroke="rgba(255,255,255,.16)" stroke-width=".8"/>
      <circle cx="${CX}" cy="${CY}" r="15.5" fill="url(#${uid}hub)" stroke="rgba(255,255,255,.55)" stroke-width="1"/><circle cx="${CX}" cy="${CY}" r="11.2" fill="#0b0f20"/>
      <path d="M57.4 62.8v10.4L66.2 68z" fill="#fff"/></g>
    <g clip-path="url(#${uid}cl)"><ellipse cx="44" cy="46" rx="34" ry="15" transform="rotate(-38 44 46)" fill="url(#${uid}gl)"/></g>
    <path d="M51.5 3.5h17L60 21.5z" fill="rgba(0,0,0,.4)" transform="translate(0 2)"/><path d="M51.5 3.5h17L60 21.5z" fill="url(#${uid}pin)" stroke="rgba(255,255,255,.75)" stroke-width="1.1" stroke-linejoin="round"/></svg>`;
}
const rouletteBanner = () => `<section class="e-sec e-rv" data-sec="surprise"><button class="m-roul" data-a="surprise"><span class="m-roul-art" aria-hidden="true">${wheelSvg('hw')}</span>
  <span class="m-roul-t"><small>Ruleta</small><b>¿No sabes a qué jugar?</b><em>Gira la ruleta y deja que elija por ti</em><span class="m-roul-go">${I('dice')}<span>Girar</span></span></span></button></section>`;

/** Hoja de la Ruleta: una cinta de carátulas con foco que gira y frena en un juego (la del medio crece y las de los lados se apagan). */
function surpriseSheet() {
  let kind = LS.getItem('rg:rl:kind') || 'both', unseen = LS.getItem('rg:rl:unseen') !== '0', favs = LS.getItem('rg:rl:favs') === '1', chosen = null, busy = false, center = null, anim = null;
  const PW = 128, W = PW + 14, HALF = PW / 2, PRE = 4, STEPS = 30, POST = 4, BASE = PRE * W + HALF;
  const pick = a => a[Math.floor(Math.random() * a.length)];
  const isPC = g => g.platform === 'pc' || g.platform === 'windows';
  const played = new Set(USER.recent.map(r => r.k));
  const pool = () => {
    let p = games().filter(playable);
    if (kind === 'pc') p = p.filter(isPC); else if (kind === 'console') p = p.filter(g => !isPC(g));
    if (unseen) p = p.filter(g => !played.has(g.key));
    if (favs) p = p.filter(g => USER.isFav(g.key));
    return p;
  };
  const $r = q => SH.querySelector(q);
  const seg = (v, label) => `<button data-a="f" data-k="kind" data-v="${v}" class="${kind === v ? 'on' : ''}">${label}</button>`;
  const tg = (k, on, ic, label) => `<button data-a="f" data-k="${k}" class="${on ? 'on' : ''}">${I(ic)}<span>${label}</span></button>`;
  const paintCtl = () => { $r('.rl-ctl').innerHTML = `<div class="rl-seg">${seg('both', 'Todo')}${seg('pc', 'PC')}${seg('console', 'Consolas')}</div><div class="rl-tg">${tg('unseen', unseen, 'eye', 'Sin jugar')}${tg('favs', favs, 'heart', 'Favoritos')}</div>`; };
  const paintBtns = () => {
    $r('.rl-btns').innerHTML = chosen && !busy
      ? `<button class="ic" data-a="spin" aria-label="Girar otra vez">${I('refresh')}</button><button data-a="open">Ver ficha</button><button class="solid" data-a="play">${I('play', 'pl')}<span>Jugar</span></button>`
      : `<button class="solid" data-a="spin"${busy ? ' disabled' : ''}>${I('dice')}<span>Girar</span></button>`;
  };
  const res = html => { $r('#rl-res').innerHTML = html; };
  const idleRes = () => res(`<b>¿A qué jugamos?</b><em>Elige filtros y gira</em>`);
  const sub = g => { const m = metaOf(g); return [m?.year, (m?.genres || [])[0], L.platformOf(g.platform).name].filter(Boolean).join(' · '); };
  // pinta las carátulas según su distancia al centro (cx = posición del centro sobre la cinta)
  const fx = (track, cx) => {
    const k = Math.round((cx - HALF) / W), ch = track.children;
    for (let i = Math.max(0, k - 4); i <= Math.min(ch.length - 1, k + 4); i++) {
      const d = Math.abs(i * W + HALF - cx) / W;
      ch[i].style.transform = `scale(${Math.max(.78, 1 - .11 * d).toFixed(3)})`; ch[i].style.opacity = Math.max(.4, 1 - .24 * d).toFixed(3);
    }
  };
  const setStrip = (list, at) => {
    const track = $r('.rl-track'); track.className = 'rl-track';
    track.innerHTML = list.map(g => `<span class="rl-p">${art(g)}</span>`).join('');
    track.style.transform = `translateX(${-(at * W + HALF)}px)`; fx(track, at * W + HALF);
  };
  const idleStrip = () => {   // cinta quieta con unas carátulas al azar para que la hoja no se vea vacía
    const p = pool(), src = p.length >= 3 ? p : games().filter(playable); if (!src.length) return;
    const list = Array.from({ length: PRE * 2 + 1 }, () => pick(src)); center = list[PRE]; setStrip(list, PRE);
  };
  const spin = async () => {
    const p = pool(); if (!p.length) { res(`<b>Nada con esos filtros</b><em>Prueba a quitar alguno</em>`); return; }
    let hit = pick(p); for (let i = 0; i < 6 && p.length > 1 && hit === center; i++) hit = pick(p);
    const list = [...Array.from({ length: PRE }, () => pick(p)), center || pick(p), ...Array.from({ length: STEPS - 1 }, () => pick(p)), hit, ...Array.from({ length: POST }, () => pick(p))];
    anim?.cancel(); chosen = null; busy = true; setStrip(list, PRE); paintBtns();
    const track = $r('.rl-track'); track.classList.add('go');
    res(`<b>…</b><em>&nbsp;</em>`);
    const x1 = -((PRE + STEPS) * W + HALF);
    let run = null;
    if (!REDUCED) {   // con «reducir movimiento» no gira: sale directamente
      run = anim = track.animate([{ transform: `translateX(${-BASE}px)` }, { transform: `translateX(${x1}px)` }], { duration: 4200, easing: 'cubic-bezier(.1,.72,.08,1)', fill: 'forwards' });
      let last = -1;
      const tick = () => { if (!track.isConnected) return; const m = new DOMMatrix(getComputedStyle(track).transform).m41; fx(track, -m); const k = Math.round((-m - HALF) / W); if (k !== last) { last = k; haptic(); } if (run.playState === 'running') requestAnimationFrame(tick); };
      tick();
      await run.finished.catch(() => {});
    }
    busy = false; if (!track.isConnected) return;
    track.style.transform = `translateX(${x1}px)`; run?.cancel(); anim = null; fx(track, -x1);
    track.classList.remove('go'); track.children[PRE + STEPS]?.classList.add('hit');
    chosen = center = hit; haptic('long');
    res(`<b>${esc(hit.name)}</b><em>${esc(sub(hit))}</em>`);
    paintBtns();
  };
  openSheet(`<div class="sgroup rl"><div class="s-title">Ruleta</div>
    <div class="rl-stage"><i class="rl-frame"><i class="rl-pin t"></i><i class="rl-pin b"></i></i><div class="rl-track"></div></div>
    <div class="rl-res" id="rl-res"></div><div class="rl-ctl"></div><div class="rl-btns"></div></div>`, (a, b) => {
    if (a === 'f') {
      if (busy) return;
      if (b.dataset.k === 'kind') kind = b.dataset.v; else if (b.dataset.k === 'favs') favs = !favs; else unseen = !unseen;
      LS.setItem('rg:rl:kind', kind); LS.setItem('rg:rl:unseen', unseen ? '1' : '0'); LS.setItem('rg:rl:favs', favs ? '1' : '0');
      chosen = null; paintCtl(); idleStrip(); idleRes(); paintBtns(); return;
    }
    if (busy) return;
    if (a === 'open' && chosen) { const g = chosen; closeSheet(); return setTimeout(() => go(gameHref(g)), 330); }
    if (a === 'play' && chosen) { const g = chosen; closeSheet(); return setTimeout(() => play(g), 330); }
    if (a === 'spin') return spin();
  });
  paintCtl(); idleStrip(); idleRes(); paintBtns();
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
    h = `<section class="col-hero" style="--cb:${RGArt.brandBg(c.platform)}"><div class="col-hero-art">${RGArt.consoleArt(c.platform)}</div><h1 class="e-title col-t">${words(c.name)}</h1><p class="col-s">${plural(c.games.length, 'juego', 'juegos')} · se ordena sola por el título</p></section>`;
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
