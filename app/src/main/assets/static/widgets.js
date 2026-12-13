/* RaspiGames — widgets de la pantalla de inicio: «Seguir jugando», «Juego del día» y «En juego». La parte nativa (Widgets.java) los dibuja; aquí se
 * calculan sus datos y se le mandan con setWidgetData (con espera y solo si cambiaron) y se ofrece la pantalla para añadirlos (requestPinAppWidget).
 * Las carátulas las pone la parte nativa desde la caché de la app (no se manda ninguna imagen). Se carga después de app.js/views.js. */
'use strict';

const widgetsAvailable = () => { try { return !!NATIVE?.widgetsSupported?.(); } catch { return false; } };
const WIDGET_KINDS = [
  ['continue', 'play', 'Seguir jugando', 'Tus últimos juegos con su carátula; toca uno para abrir su ficha.'],
  ['daily', 'star', 'Juego del día', 'El juego que te proponemos hoy, con su carátula.'],
  ['running', 'controller', 'En juego', 'Lo que se está ejecutando ahora en tu equipo; toca para volver.'],
];

/** Un juego tal como lo entiende la parte nativa: enlace a su ficha y dónde está su carátula en caché (equipo + id de app). */
function widgetItem(g) {
  const b = g && bestSource(g); if (!b) return null;
  return { href: gameHref(g), title: g.name, sub: [L.platformOf(g.platform).name, metaOf(g)?.year].filter(Boolean).join(' · '), uuid: b.s.uuid, id: b.s.id };
}
function widgetsData() {
  const out = { continue: L.recentGames(LIB, USER, 6).map(widgetItem).filter(Boolean) };
  const acc = accentColors();
  out.t1 = acc[0]; out.t2 = acc[1];   // el color de la app (el de la portada del juego en marcha, en «Según el juego»)
  const day = dailyPick(); if (day) out.daily = widgetItem(day);
  const run = runningGames().find(r => r.g); if (run) out.running = { ...widgetItem(run.g), host: hostName(run.h) };
  return out;
}
let wpT = 0, wpLast = '';
/** Manda los datos a los widgets (con espera; solo si cambiaron). now = ya. */
function widgetsPush(now) {
  if (!NATIVE?.setWidgetData) return;
  clearTimeout(wpT);
  wpT = setTimeout(() => {
    try { const j = JSON.stringify(widgetsData()); if (j === wpLast) return; wpLast = j; NATIVE.setWidgetData(j); } catch { /* sin datos aún */ }
  }, now ? 50 : 2500);
}

/** Pantalla «Widgets»: cada uno con una vista previa hecha con tus propios juegos y el botón de añadirlo a la pantalla de inicio. */
function vWidgets(_a, _b, view) {
  setHeader(view, tr('Widgets'));
  const pin = widgetsAvailable(), gs = games().filter(playable);
  let rec = L.recentGames(LIB, USER, 3); if (rec.length < 3) rec = rec.concat(gs.filter(g => !rec.includes(g)).slice(0, 3 - rec.length));
  const day = dailyPick() || gs[0], run = runningGames().find(r => r.g);
  const th = c => (g) => `<span class="gp-poster" style="--ga:${L.platformOf(g.platform).c[0]};--gb:${L.platformOf(g.platform).c[1]}">${cover(g, true)}</span>`;
  const poster = th();
  const prev = {
    continue: `<div class="gp"><div class="gp-h"><i></i>Seguir jugando</div><div class="gp-row">${rec.map(g => `<div class="gp-c">${poster(g)}<b>${esc(g.name)}</b></div>`).join('') || '<em>Nada reciente</em>'}</div></div>`,
    daily: `<div class="gp gp-w">${day ? poster(day) : ''}<div class="gp-t"><small>Juego del día</small><b>${esc(day?.name || 'Sin propuesta')}</b><em>${esc(day ? L.platformOf(day.platform).name : '')}</em></div><span class="gp-go">${I('play')}</span></div>`,
    running: `<div class="gp gp-w">${run ? poster(run.g) : ''}<div class="gp-t"><small class="on"><i></i>En juego</small><b>${esc(run ? run.g.name : 'Nada en marcha')}</b><em>${esc(run ? hostName(run.h) : 'Cuando abras un juego saldrá aquí')}</em></div><span class="gp-go">${I('play')}</span></div>`,
  };
  view.innerHTML = lt(tr('Widgets'), 'Para tu pantalla de inicio') +
    WIDGET_KINDS.map(([k, , n, d]) => `<div class="wg-item"><div class="wg-wall">${prev[k]}</div><div class="wg-info"><div class="wg-name">${esc(n)}</div><p>${esc(d)}</p><button class="pill solid wg-add" data-a="add" data-k="${k}">${I('plus')}Añadir a la pantalla de inicio</button></div></div>`).join('') +
    `<div class="set-foot" style="padding:0 20px 20px">${pin ? 'Los widgets se actualizan cuando abres la app. Las carátulas son las que la app ya tiene guardadas.' : 'Tu lanzador no deja añadir widgets desde la app: mantén pulsada la pantalla de inicio → Widgets → RaspiGames.'}</div>`;
  wireActions(view, {
    add: b => {
      let ok = false; try { ok = !!NATIVE.pinWidget(b.dataset.k); } catch { /* */ }
      widgetsPush(true);
      toast(ok ? 'Confirma en el aviso y se colocará en un hueco libre' : 'Tu lanzador no deja añadir widgets desde la app: mantén pulsada la pantalla de inicio → Widgets → RaspiGames', ok ? 'check' : 'alert', 3600);
    },
  });
}
