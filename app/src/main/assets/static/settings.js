/* RaspiGames — cuenta (el botón de arriba a la derecha), Ajustes, Streaming, propinas, privacidad y tutorial. Misma estructura que los Ajustes de
 * RaspiMovie/RaspiMusic: secciones .set-h, filas .set-row, notas .set-foot, marcas e interruptores. Los ajustes de streaming son los de Moonlight
 * (se leen y se guardan por la parte nativa), pero con la interfaz de la suite. */
'use strict';

const VER = (() => { try { return NATIVE?.version?.() ? 'v' + NATIVE.version() : ''; } catch { return ''; } })();
const row = (a, ic, label, right = '', cls = '', sub = '') => `<button class="nav-row set-row${cls ? ' ' + cls : ''}" data-a="${a}"><span class="ic">${I(ic)}</span><span class="grow">${label}${sub ? `<small>${sub}</small>` : ''}</span>${right}</button>`;
const chev = `<span class="chev">${I('chevR')}</span>`;
const meta = v => `<span class="meta">${v}</span>`;
const sw = on => `<span class="switch${on ? ' on' : ''}" role="switch" aria-checked="${on}"><i></i></span>`;
const sec = (title, rows, foot = '') => rows ? `<div class="set-h">${title}</div><div class="group">${rows}</div>${foot ? `<div class="set-foot">${foot}</div>` : ''}` : '';
const openUrl = u => { if (u.startsWith('mailto:')) location.href = u; else if (NATIVE?.openUrl) NATIVE.openUrl(u); else window.open(u, '_blank', 'noopener'); };
/** Hoja para elegir un valor de una lista (con la marca en el actual). cb(valor). */
const choose = (title, opts, cur, cb) => openSheet(`<div class="sgroup"><div class="s-title">${title}</div>${opts.map(([v, n]) => `<button class="item" data-a="v" data-v="${esc(v)}"><span class="grow">${esc(n)}</span>${String(v) === String(cur) ? I('check') : ''}</button>`).join('')}</div>` + cancelGroup(), (a, b) => { if (a === 'v') { closeSheet(); cb(b.dataset.v); } });

/* ================================================================ cuenta (el botón de arriba a la derecha) */
const REPO_URL = 'https://github.com/davidsmh23/raspigames';   // el código fuente (GPLv3) es público
/** La versión para ordenador (Windows y Linux): sus descargas están en las Releases «raspigames-desktop-v…» de GitHub. */
const PC_URL = 'https://davidsmh.es/raspigames/#pc';   // la web con los botones de descarga directa (Windows y Linux)
/** Idioma de la app: Automático (el del dispositivo), Español o English. Se guarda y se recarga la web para pintarlo todo de nuevo. */
const LANG_NAMES = { es: 'Español', en: 'English' };
const langName = () => LANG_PREF === 'auto' ? `${tr('Automático')} · ${LANG_NAMES[LANG_DEVICE]}` : LANG_NAMES[LANG_PREF];
function langSheet() {
  const row1 = (k, name, sub = '') => item('lg:' + k, LANG_PREF === k ? 'check' : 'globe', `<span data-notr>${esc(name)}</span>`, sub ? `<span class="meta" data-notr>${esc(sub)}</span>` : '');
  openSheet(`<div class="sgroup"><div class="s-title">${tr('Idioma')}<br><span style="font-weight:400">${tr('El idioma de la app. «Automático» usa el de tu dispositivo.')}</span></div>
    ${item('lg:auto', LANG_PREF === 'auto' ? 'check' : 'globe', tr('Automático'), `<span class="meta" data-notr>${esc(LANG_NAMES[LANG_DEVICE])}</span>`)}${row1('es', 'Español')}${row1('en', 'English')}</div>` + cancelGroup(), a => {
    if (!a.startsWith('lg:')) return;
    const k = a.slice(3); if (!['auto', 'es', 'en'].includes(k)) return;
    LS.setItem('rg:lang', k); closeSheet();
    try { NATIVE?.setLang?.(k === 'auto' ? LANG_DEVICE : k); } catch { /* */ }
    setTimeout(() => location.reload(), 260);   // la web se vuelve a pintar entera en el idioma elegido
  });
}
/** Hoja de la clave de SteamGridDB: se pega, se comprueba contra SteamGridDB y se guarda SOLO en este móvil. */
function sgdbSheet() {
  const has = hasSgdbKey();
  openSheet(`<div class="sgroup"><form class="s-form" id="sg-form"><h3>Clave de SteamGridDB</h3>
    <p>Es gratis. Entra en steamgriddb.com, abre tu perfil → Preferencias → API y copia tu clave. Se guarda solo en este móvil y solo se envía a steamgriddb.com para pedir las imágenes.</p>
    <label class="cn-field">${I('lock')}<input name="k" type="password" placeholder="${has ? 'Ya hay una clave guardada; pega otra para cambiarla' : 'Pega aquí tu clave'}" autocapitalize="none" autocomplete="off" spellcheck="false"></label>
    <div class="s-err" id="sg-err" role="status"></div><button class="cn-btn" type="submit">Guardar y comprobar</button></form>
    ${item('open', 'globe', 'Abrir steamgriddb.com')}${has ? item('clear', 'trash', 'Quitar la clave') : ''}</div>${cancelGroup()}`, a => {
    if (a === 'open') return openUrl('https://www.steamgriddb.com/profile/preferences/api');
    if (a === 'clear') { NATIVE.setSgdbKey(''); store.set('sgdbBad', 0); closeSheet(); toast('Clave quitada', 'check'); if (topPage()?.hash === '#/settings') refreshPage(topPage()); }
  });
  const f = $('#sg-form'), btn = f.querySelector('.cn-btn'), err = $('#sg-err');
  f.addEventListener('submit', async e => {
    e.preventDefault();
    const k = f.k.value.trim(); if (!k) { err.textContent = 'Pega tu clave de SteamGridDB.'; return; }
    if (!NATIVE.setSgdbKey(k)) { err.textContent = 'Esa clave no parece válida (solo letras y números).'; return; }
    btn.classList.add('busy'); btn.textContent = 'Comprobando…'; err.textContent = '';
    const r = await sgdbGet('/search/autocomplete/zelda');
    btn.classList.remove('busy'); btn.textContent = 'Guardar y comprobar';
    if (r.status === 401 || r.status === 403) { NATIVE.setSgdbKey(''); err.textContent = 'SteamGridDB no acepta esa clave. Cópiala de nuevo, completa y sin espacios.'; return; }
    store.set('sgdbBad', 0);
    if (r.status !== 200) toast('Clave guardada (ahora no he podido comprobarla)', 'check', 3200); else toast('Clave válida. Descargando imágenes…', 'check', 3200);
    closeSheet(); artPass();
    if (topPage()?.hash === '#/settings') refreshPage(topPage());
  });
  setTimeout(() => f.k.focus(), 380);
}
function accountSheet() {
  const n = HOSTS.size, g = games().length;
  openSheet(`<div class="sgroup"><div class="s-head"><span class="avatar" style="width:44px;height:44px">${I('gear')}</span><div class="r-text"><div class="r-title">RaspiGames</div><div class="r-sub">${esc(n ? `${plural(n, 'equipo', 'equipos')} · ${plural(g, 'juego', 'juegos')}` : 'Sin equipos todavía')}</div></div></div>` +
    item('settings', 'gear', tr('Ajustes')) + item('stream', 'screen', tr('Streaming'), meta(esc(streamSummary()))) + item('hosts', 'monitor', tr('Equipos'), meta(n ? String(n) : tr('Añadir'))) + '</div>' +
    '<div class="sgroup">' + (canTip() ? item('support', 'heartF', `${tr('Apoyar')} RaspiGames`) : '') + item('source', 'code', 'Código fuente', '<span class="meta">GitHub</span>') + '</div>' + cancelGroup(), a => {
    if (a === 'settings') return closeOverlaysThen(() => go('#/settings'));
    if (a === 'stream') return closeOverlaysThen(() => go('#/streaming'));
    if (a === 'hosts') return closeOverlaysThen(() => go('#/hosts'));
    if (a === 'support') return supportSheet();
    if (a === 'source') { closeSheet(); return openUrl(REPO_URL); }
  });
}
const closeOverlaysThen = fn => { if (!overlays.length) return fn(); afterPop = fn; history.go(-overlays.length); };

/* ================================================================ propinas */
const TIPS = [['tip_small', 'Un café', '1,99 €'], ['tip_medium', 'Un desayuno', '4,99 €'], ['tip_large', 'Una comida', '9,99 €']];
const TIPS_MORE = [['tip_099', '0,99 €'], ['tip_299', '2,99 €'], ['tip_1999', '19,99 €'], ['tip_4999', '49,99 €']];
/** Precio real de Google Play si ya llegó; si no, el orientativo. */
const tipPrice = (id, def) => ((STORE.products || []).find(p => p.id === id) || {}).price || def;
function supportSheet() {
  openSheet(`<div class="sgroup"><div class="s-title">${tr('Apoyar')} RaspiGames<br><span style="font-weight:400">La app es gratis, sin anuncios y hecha por una persona. Si te gusta, puedes invitarme a algo.</span></div>` +
    TIPS.map(([id, n, def]) => item('tip:' + id, 'heartF', esc(n), `<span class="meta">${esc(tipPrice(id, def))}</span>`)).join('') + item('more', 'plus', 'Otra cantidad') + '</div>' + cancelGroup(),
  a => {
    if (a === 'more') return openSheet(`<div class="sgroup"><div class="s-title">Elige cuánto quieres aportar</div>` + TIPS_MORE.map(([id, def]) => item('tip:' + id, 'heartF', esc(tipPrice(id, def)))).join('') + '</div>' + cancelGroup(),
      b => { closeSheet(); if (b.startsWith('tip:')) NATIVE?.buy?.(b.slice(4)); });
    closeSheet(); if (a.startsWith('tip:')) NATIVE?.buy?.(a.slice(4));
  });
}

/* ================================================================ privacidad */
function privacySheet() {
  openSheet(`<div class="sgroup"><div class="alert-box info-box"><h3>Privacidad</h3>
    <p><b>RaspiGames no recoge datos tuyos.</b> No tiene cuentas, ni anuncios, ni analíticas, ni servidor propio.</p>
    <p>Tus equipos, colecciones, favoritos y ajustes se guardan solo en este móvil. El vídeo, el sonido y los mandos van directamente entre tu móvil y tu equipo (Sunshine o Wolf).</p>
    <p>Para mostrar la descripción y los datos de cada juego, la app consulta Steam y Wikipedia enviando únicamente el título del juego.</p>
    <p>Si pones tu clave de SteamGridDB (opcional), la app consulta steamgriddb.com con el título de cada juego para traer su póster y su logo. La clave se guarda solo en este móvil.</p>
    <p>La comprobación de actualizaciones habla con davidsmh.es, y solo con la sesión de su propietario.</p></div>
    <div class="alert-btns one"><button data-a="cancel">Cerrar</button></div></div>`, null, { alert: true });
}

/* ================================================================ colores de la app (como «Color de la app» de RaspiMusic)
   Cambian las variables de color de <html>, con una transición suave. «Según el juego»: los colores naturales de las Raspi apps y, mientras
   hay un juego en marcha, los de su portada. La ficha de un juego se tiñe además con su portada, solo en su página. */
// [clave, nombre, tinte, segundo tono, cálido, muy claro, botón 1, botón 2]  (los botones llevan texto blanco: oscuros). «juego» no lleva colores propios.
const ACCENTS = [
  ['electrico', 'Eléctrico', '#4f8cff', '#8b6cff', '#3fd0ff', '#c6dbff', '#4f8cff', '#8b6cff'],
  ['juego', 'Según el juego'],
  ['neon', 'Neón', '#ff3ec9', '#3fe8ff', '#ffe14d', '#ffc2ee', '#d62aa6', '#1fa9c4'],
  ['fuego', 'Fuego', '#ff6a3d', '#ff3d6e', '#ffb03d', '#ffd2bf', '#e2582a', '#c42352'],
  ['bosque', 'Bosque', '#34d399', '#3fa34d', '#b6ff6b', '#c4ffe3', '#0f9a5a', '#1b7a3a'],
  ['oceano', 'Océano', '#3fa9ff', '#2ee6c8', '#9ad8ff', '#cfeaff', '#1e6fd0', '#12998a'],
  ['violeta', 'Violeta', '#a78bfa', '#f472b6', '#fbcfe8', '#e9ddff', '#7c3aed', '#be185d'],
  ['retro', 'Retro', '#ffb703', '#fb5607', '#ffd166', '#ffe9b0', '#c77d00', '#c2410c'],
  ['mono', 'Monocromo', '#e9eaf0', '#9aa3b8', '#c8cbd6', '#ffffff', '#6b7186', '#343846'],
];
const ACCENT_DEF = ACCENTS[0].slice(2, 8);
const ACCENT_VARS = ['--tint', '--e-tint2', '--e-warm', '--e-soft', '--tint-soft', '--e-glow', '--m1', '--m2', '--m3', '--e-grad', '--e-btn'];
const accentKey = () => { const k = LS.getItem('rg:accent') || 'electrico'; return ACCENTS.some(a => a[0] === k) ? k : 'electrico'; };
// el color cambia en ~1,2 s en pasos de 50 ms (no un fotograma por paso: cada cambio recalcula los estilos de toda la app)
const ACC = { cur: null, from: null, to: null, t0: 0, raf: 0, last: 0, run: null };
const hexRgb = h => { const n = parseInt(h.slice(1), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; };
const rgbHex = c => '#' + c.map(v => Math.round(v).toString(16).padStart(2, '0')).join('');
/** Los colores que están puestos ahora (o a los que va): tinte, segundo tono, cálido, claro, botón 1 y botón 2. */
const accentColors = () => (ACC.to || ACC.cur || ACCENT_DEF.map(hexRgb)).map(rgbHex);
function setAccentColors(cols, smooth = true) {
  const to = cols.map(hexRgb);
  if (!ACC.cur) ACC.cur = ACCENT_DEF.map(hexRgb);
  ACC.to = to;
  if (!smooth || REDUCED) { cancelAnimationFrame(ACC.raf); ACC.raf = 0; ACC.cur = to; return paintAccent(to, true); }
  ACC.from = ACC.cur.map(c => c.slice()); ACC.t0 = performance.now(); ACC.last = 0;
  if (!ACC.raf) ACC.raf = requestAnimationFrame(accentStep);
}
function accentStep(now) {
  const k = Math.min(1, (now - ACC.t0) / 1200), e = 1 - Math.pow(1 - k, 3);
  if (k < 1 && now - ACC.last < 50) { ACC.raf = requestAnimationFrame(accentStep); return; }
  ACC.last = now;
  ACC.cur = ACC.from.map((c, i) => c.map((v, j) => v + (ACC.to[i][j] - v) * e));
  paintAccent(ACC.cur, k >= 1);
  ACC.raf = k < 1 ? requestAnimationFrame(accentStep) : 0;
}
function paintAccent(cols, final) {
  const r = document.documentElement.style, [t1, t2, warm, soft, b1, b2] = cols.map(rgbHex), hx = RGTint.hexA;
  if (final && cols.every((c, i) => rgbHex(c) === ACCENT_DEF[i])) { ACCENT_VARS.forEach(k => r.removeProperty(k)); return; }   // el de la casa: lo que dice games.css
  const v = {
    '--tint': t1, '--e-tint2': t2, '--e-warm': warm, '--e-soft': soft, '--tint-soft': hx(t1, .18), '--e-glow': hx(t1, .6),
    '--m1': hx(t1, .5), '--m2': hx(t2, .5), '--m3': hx(warm, .26),
    '--e-grad': `linear-gradient(100deg, #fff 0%, ${soft} 24%, ${t1} 52%, ${t2} 78%, ${warm})`,
    '--e-btn': `linear-gradient(120deg, ${b1}, color-mix(in srgb, ${b1} 50%, ${b2}) 45%, ${b2})`,
  };
  for (const k in v) r.setProperty(k, v[k]);
}
/** Pone el color elegido. smooth=false: de golpe (arranque). «Según el juego»: ver gameAccent. */
function applyAccent(smooth = true) {
  const k = accentKey(), a = ACCENTS.find(x => x[0] === k) || ACCENTS[0];
  if (k === 'juego') { ACC.run = null; return gameAccent(smooth); }
  ACC.run = null; setAccentColors(a.slice(2, 8), smooth);
}
/** «Según el juego»: sin juego en marcha, los colores de siempre; con uno en marcha, los de su portada (se leen una vez y se guardan). */
async function gameAccent(smooth = true) {
  const run = typeof runningGames === 'function' ? runningGames().find(r => r.g) : null, key = run ? run.g.key : '';
  if (ACC.run === key && ACC.cur) return;   // nada nuevo
  ACC.run = key;
  if (!run) return setAccentColors(ACCENT_DEF, smooth);
  const g = run.g; let pal = TINTS.get(key);
  if (!pal) { const url = coverUrl(g); pal = url ? await RGTint.fromImage(url) : null; if (pal) TINTS.set(key, pal); }
  if (ACC.run !== key || accentKey() !== 'juego') return;   // mientras se leía cambió el juego o el color elegido
  setAccentColors(RGTint.colors(pal || platPalette(g)), smooth);
}
function accentSheet() {
  const cur = accentKey();
  openSheet(`<div class="sgroup"><div class="s-title">Color de la app<br><span style="font-weight:400">Botones, degradados y la malla del Inicio</span></div>
    <div class="accents">${ACCENTS.map(([k, n, a, b, w]) => `<button class="accent${k === cur ? ' on' : ''}" data-a="ac:${k}"><span class="sw" style="${k === 'juego' ? 'background:conic-gradient(#4f8cff,#ff5f97,#ffb36b,#36d27f,#2ec5ff,#4f8cff)' : `background:linear-gradient(135deg,${a},${b} 60%,${w})`}"></span><span>${esc(n)}</span></button>`).join('')}</div>
    <p class="footnote" style="padding:0 20px 14px;margin:0">«Según el juego»: los colores de siempre y, mientras tengas un juego en marcha, los de su carátula.</p></div>` + cancelGroup(), a => {
    if (!a.startsWith('ac:')) return;
    LS.setItem('rg:accent', a.slice(3)); closeSheet(); haptic();
    applyAccent();
    if (typeof widgetsPush === 'function') widgetsPush(true);
  });
}

/* ================================================================ Ajustes */
function vSettings(_a, _b, view) {
  setHeader(view, tr('Ajustes'));
  const nh = USER.hidden.length, no = Object.keys(USER.ov).length;
  view.innerHTML = lt(tr('Ajustes')) +
    sec(tr('Imágenes de los juegos'), (NATIVE?.sgdb ? row('sgdb', 'palette', tr('Clave de SteamGridDB'), meta(esc(hasSgdbKey() ? (store.get('sgdbBad', 0) ? 'No válida' : 'Configurada') : 'Sin clave')) + chev) : '') +
      row('logos', 'star', tr('Logos de los títulos'), sw(logosOn()), '', 'Apagado: el nombre de cada juego en letras'),
      (NATIVE?.sgdb ? 'Con tu clave (gratis) cada juego tiene su póster vertical sin título y su logo, también los de Nintendo, Switch o VTech. Cada persona usa la suya. ' : '') + 'Para un solo juego: su ficha → Más → Editar datos → Logo.') +
    sec(tr('Streaming'), row('stream', 'screen', tr('Streaming'), meta(esc(streamSummary())) + chev),
      'Son los ajustes del motor de streaming. Si el juego va a tirones, baja la resolución o el bitrate; con Wi-Fi 5 GHz o cable, súbelos.') +
    sec(tr('Biblioteca'),
      row('hosts', 'monitor', tr('Equipos'), meta(String(HOSTS.size)) + chev) +
      row('unhide', 'eye', tr('Mostrar juegos ocultos'), meta(nh ? String(nh) : tr('Ninguno'))) +
      row('resetplat', 'swap', tr('Quitar correcciones de consola'), meta(no ? String(no) : tr('Ninguna'))),
      'La consola de cada juego se deduce de su título; si alguno cae en la colección equivocada, cámbialo desde su ficha.') +
    sec(tr('Apariencia'),
      row('lang', 'globe', tr('Idioma'), meta(esc(langName())) + chev) +
      row('accent', 'palette', tr('Color de la app'), meta(esc((ACCENTS.find(a => a[0] === accentKey()) || ACCENTS[0])[1])) + chev) +
      row('widgets', 'grid', tr('Widgets'), chev, '', 'Seguir jugando, juego del día y en juego'),
      '«Según el juego» cambia los colores de la app a los de la carátula del juego que tengas en marcha. La ficha de cada juego toma siempre los de su carátula.') +
    (canTip() ? sec(tr('Apoyar'), row('support', 'heartF', `${tr('Apoyar')} RaspiGames`, chev), 'RaspiGames es gratis y sin anuncios. Una propina ayuda a mantenerla y a que siga mejorando.') : '') +
    sec(tr('Más de RaspiHub'),
      row('raspihub:es.davidsmh.raspimusic,es.davidsmh.vinilo', 'music', 'RaspiMusic', chev, '', 'Tu música de Jellyfin, con el mismo diseño') +
      row('raspihub:es.davidsmh.raspimovie,es.davidsmh.raspimovie.home', 'film', 'RaspiMovie', chev, '', 'Tus películas y series de Jellyfin') +
      row('url:' + PC_URL, 'monitor', 'RaspiGames para PC', chev, '', 'Windows y Linux, con la misma interfaz') +
      row('url:https://davidsmh.es', 'globe', 'davidsmh.es', chev, '', 'Mi web: apps, proyectos y más')) +
    sec(tr('Acerca de'),
      (canUpdate() ? row('update', 'info', tr('Buscar actualizaciones'), meta(esc(VER))) : row('version', 'info', tr('Versión'), meta(esc(VER)))) +
      row('tour', 'info', tr('Ver el tutorial'), chev) +
      row('privacy', 'lock', tr('Privacidad'), chev) +
      row('url:mailto:contacto@davidsmh.es', 'mail', tr('Contacto'), meta('contacto@davidsmh.es')) +
      row('url:' + REPO_URL, 'code', 'Código fuente', meta('GitHub · GPLv3') + chev) +
      row('url:https://github.com/moonlight-stream/moonlight-android', 'code', 'Basada en Moonlight', meta('GPLv3') + chev),
      'RaspiGames es software libre (GPLv3): su código está en GitHub, con el aviso de licencias. Usa el motor de streaming de Moonlight y funciona con servidores Sunshine y Wolf. No está afiliada a NVIDIA, Moonlight ni Sunshine.') +
    '<div style="height:28px"></div>';
  wireActions(view, {
    logos: b => { const on = !logosOn(); store.set('logos', on); b.querySelector('.switch')?.classList.toggle('on', on); toast(on ? 'Logos de los títulos activados' : 'Títulos en letras', 'check'); staleOthers(); },
    accent: () => accentSheet(), lang: () => langSheet(), widgets: () => go('#/widgets'), sgdb: () => sgdbSheet(),
    stream: () => go('#/streaming'), hosts: () => go('#/hosts'), support: () => supportSheet(), privacy: () => privacySheet(), update: () => NATIVE?.checkUpdate(), tour: () => { haptic(); tour(true); },
    unhide: () => { if (!USER.hidden.length) return toast('No hay juegos ocultos', 'eye'); USER.unhideAll(); toast('Juegos mostrados', 'eye'); repaint(); },
    resetplat: () => { if (!no) return toast('No hay correcciones', 'refresh'); USER.ov = {}; USER.save(); rebuild(); toast('Consolas automáticas de nuevo', 'refresh'); repaint(); },
  });
  // filas con parámetro (otras apps, enlaces): un solo manejador, como en RaspiMovie
  view.onclick = e => {
    const b = e.target.closest('[data-a]'); if (!b) return; const a = b.dataset.a;
    if (a.startsWith('url:')) { haptic(); openUrl(a.slice(4)); }
    else if (a.startsWith('raspihub:')) { haptic(); const pk = a.slice(9); if (NATIVE?.openApp) NATIVE.openApp(pk); else openUrl('https://davidsmh.es'); }
  };
}

/* ================================================================ Streaming (los ajustes de Moonlight, con la interfaz de la suite) */
const SOPT = {
  list_resolution: [['640x360', '360p'], ['854x480', '480p'], ['1280x720', '720p'], ['1920x1080', '1080p (Full HD)'], ['2560x1440', '1440p'], ['3840x2160', '2160p (4K)'], ['Native', 'La de la pantalla del móvil']],
  list_fps: [['30', '30 fps'], ['60', '60 fps'], ['90', '90 fps'], ['120', '120 fps']],
  video_format: [['auto', 'Automático'], ['forceav1', 'AV1'], ['forceh265', 'HEVC (H.265)'], ['neverh265', 'H.264']],
  list_audio_config: [['2', 'Estéreo'], ['51', 'Envolvente 5.1'], ['71', 'Envolvente 7.1']],
  frame_pacing: [['latency', 'Menor latencia'], ['balanced', 'Equilibrado'], ['cap-fps', 'Equilibrado, limitando los fps'], ['smoothness', 'Más fluidez']],
};
const sPrefs = () => { try { return JSON.parse(NATIVE?.streamPrefs?.() || '{}'); } catch { return {}; } };
const sName = (k, v) => ((SOPT[k] || []).find(o => o[0] === String(v)) || [v, v ?? '–'])[1];
const sShort = v => ({ '640x360': '360p', '854x480': '480p', '1280x720': '720p', '1920x1080': '1080p', '2560x1440': '1440p', '3840x2160': '4K', Native: 'Nativa' }[v] || v || '720p');
function streamSummary() { const p = sPrefs(); return `${sShort(p.list_resolution)} · ${p.list_fps || 60} fps · ${Math.round((p.seekbar_bitrate_kbps || 10000) / 1000)} Mbps`; }
const setPref = (k, v) => { try { return NATIVE?.setStreamPref?.(k, String(v)); } catch { return false; } };
/** Al cambiar resolución o fps, Moonlight recomienda un bitrate nuevo (lo hace también su pantalla de ajustes). */
function resetBitrate(res, fps) { try { const kb = NATIVE?.defaultBitrate?.(res, fps); if (kb) setPref('seekbar_bitrate_kbps', kb); } catch { /* */ } }

function vStreaming(_a, _b, view) {
  setHeader(view, tr('Streaming'));
  const P = sPrefs(), on = k => !!P[k], mbps = Math.max(1, Math.round((P.seekbar_bitrate_kbps || 10000) / 1000));
  const sRow = (k, ic, label, sub = '') => row('sw:' + k, ic, label, sw(on(k)), '', sub);
  const pick = (k, ic, label, sub = '') => row('pick:' + k, ic, label, meta(esc(sName(k, P[k]))) + chev, '', sub);
  view.innerHTML = lt(tr('Streaming'), 'Los cambios se aplican la próxima vez que abras un juego.') +
    sec('Imagen',
      pick('list_resolution', 'screen', 'Resolución') + pick('list_fps', 'bolt', 'Fotogramas por segundo') +
      `<div class="nav-row set-row set-slider"><span class="ic">${I('wifi')}</span><span class="grow">Calidad (bitrate)<small>Más alto = mejor imagen, pero necesita más red</small></span><span class="meta" id="br-v">${mbps} Mbps</span></div>
       <div class="set-range"><input id="br" type="range" min="1" max="150" step="1" value="${mbps}" aria-label="Bitrate en Mbps"><button class="linkbtn" data-a="brdef">Recomendado</button></div>` +
      pick('video_format', 'chip', 'Códec de vídeo') + sRow('checkbox_enable_hdr', 'star', 'HDR', 'Solo si el móvil y el equipo lo admiten') + sRow('checkbox_stretch_video', 'screen', 'Estirar el vídeo a toda la pantalla'),
      'Para un buen punto de partida: 1080p a 60 fps con el bitrate recomendado. En el móvil, HEVC suele ser lo que mejor va.') +
    sec('Rendimiento', pick('frame_pacing', 'bolt', 'Ritmo de fotogramas') + sRow('checkbox_enable_perf_overlay', 'chip', 'Mostrar estadísticas durante el juego', 'Fps, latencia y red en un rincón de la pantalla')) +
    sec('Sonido', pick('list_audio_config', 'sound', 'Canales de audio') + sRow('checkbox_host_audio', 'sound', 'Reproducir también en el equipo', 'El sonido sale por el móvil y por el PC')) +
    sec('Mando y controles',
      sRow('checkbox_multi_controller', 'pad', 'Varios mandos', 'Un jugador por cada mando conectado') + sRow('checkbox_vibrate_fallback', 'pad', 'Vibrar el móvil si el mando no vibra') +
      sRow('checkbox_show_onscreen_controls', 'pad', 'Controles en pantalla', 'Un mando virtual para jugar sin mando físico') + sRow('checkbox_flip_face_buttons', 'swap', 'Intercambiar A/B y X/Y') +
      sRow('checkbox_touchscreen_trackpad', 'pad', 'Pantalla táctil como trackpad', 'En vez de tocar directamente donde quieres hacer clic')) +
    sec('Otros', sRow('checkbox_enable_pip', 'screen', 'Imagen en imagen', 'Seguir viendo el juego al salir de la app') + sRow('checkbox_enable_sops', 'bolt', 'Optimizar los ajustes del juego', 'El equipo adapta la resolución del juego al stream')) +
    '<div style="height:28px"></div>';
  const again = () => { const y = view._page.el.scrollTop; renderPage(view._page).then(() => { view._page.el.scrollTop = y; }); };
  const r = $('#br', view);
  r.addEventListener('input', () => { $('#br-v', view).textContent = r.value + ' Mbps'; });
  r.addEventListener('change', () => { setPref('seekbar_bitrate_kbps', +r.value * 1000); });
  wireActions(view, { brdef: () => { resetBitrate(P.list_resolution || '1280x720', P.list_fps || '60'); again(); toast('Bitrate recomendado', 'check'); } });
  view.onclick = e => {   // onclick (no addEventListener): la vista se repinta sobre el mismo elemento y los manejadores se acumularían
    const b = e.target.closest('[data-a]'); if (!b) return; const a = b.dataset.a;
    if (a.startsWith('sw:')) { haptic(); const k = a.slice(3); setPref(k, !on(k)); again(); }
    else if (a.startsWith('pick:')) {
      haptic(); const k = a.slice(5), t = { list_resolution: 'Resolución', list_fps: 'Fotogramas por segundo', video_format: 'Códec de vídeo', frame_pacing: 'Ritmo de fotogramas', list_audio_config: 'Canales de audio' }[k];
      choose(t, SOPT[k], P[k], v => { setPref(k, v); if (k === 'list_resolution') resetBitrate(v, P.list_fps || '60'); else if (k === 'list_fps') resetBitrate(P.list_resolution || '1280x720', v); again(); });
    }
 };
}

/* ================================================================ tutorial de bienvenida (mismo mecanismo que el de RaspiMovie: estilos .tr-* de la base común) */
const TOUR_ART = {
  hosts: `<svg viewBox="0 0 220 150"><rect x="30" y="22" width="110" height="74" rx="10" style="fill:var(--tr-card)"/><rect x="38" y="30" width="94" height="52" rx="5" style="fill:var(--e-tint2)" opacity=".85"/><rect x="72" y="96" width="26" height="10" rx="2" style="fill:var(--tr-ink)" opacity=".3"/><rect x="56" y="106" width="58" height="6" rx="3" style="fill:var(--tr-ink)" opacity=".3"/>
    <rect x="150" y="48" width="50" height="86" rx="12" style="fill:var(--tr-card)" stroke-width="2"/><rect x="156" y="58" width="38" height="62" rx="5" style="fill:var(--tint)"/><path d="M143 70q9-6 14 0M143 84q16-12 28 0" fill="none" style="stroke:var(--tint)" stroke-width="3" stroke-linecap="round"/><circle cx="175" cy="128" r="3" fill="#fff" opacity=".7"/></svg>`,
  collections: `<svg viewBox="0 0 220 150"><g transform="rotate(-8 60 80)"><rect x="24" y="30" width="62" height="86" rx="9" style="fill:var(--tint)"/><rect x="32" y="40" width="46" height="46" rx="5" fill="#fff" opacity=".85"/><rect x="32" y="94" width="34" height="6" rx="3" fill="#fff" opacity=".7"/></g>
    <g transform="rotate(7 160 80)"><rect x="118" y="26" width="62" height="86" rx="9" style="fill:var(--e-tint2)"/><rect x="126" y="36" width="46" height="46" rx="5" fill="#fff" opacity=".85"/><rect x="126" y="90" width="34" height="6" rx="3" fill="#fff" opacity=".7"/></g>
    <rect x="84" y="20" width="62" height="92" rx="10" style="fill:var(--tr-card)" stroke-width="2"/><rect x="92" y="30" width="46" height="40" rx="5" style="fill:var(--tint)" opacity=".5"/><path d="M104 84h22M104 94h14" style="stroke:var(--tr-ink)" stroke-width="4" stroke-linecap="round" opacity=".5"/></svg>`,
  home: `<svg viewBox="0 0 220 150"><rect x="20" y="12" width="180" height="70" rx="14" style="fill:var(--e-tint2)" opacity=".9"/><rect x="34" y="46" width="76" height="10" rx="5" fill="#fff"/><rect x="34" y="62" width="44" height="8" rx="4" fill="#fff" opacity=".6"/><circle cx="170" cy="46" r="16" fill="#fff" opacity=".9"/><path d="M165 38l14 8-14 8z" style="fill:var(--tint)"/>
    ${[0, 1, 2, 3].map(i => `<rect x="${20 + i * 46}" y="94" width="40" height="46" rx="8" style="fill:var(--tr-card)"/><rect x="${24 + i * 46}" y="98" width="32" height="26" rx="4" style="fill:var(--tint)" opacity="${.35 + i * .15}"/>`).join('')}</svg>`,
  stream: `<svg viewBox="0 0 220 150"><rect x="14" y="26" width="192" height="100" rx="14" style="fill:var(--tr-card)"/><path d="M30 104q22-34 44-14t44-30 44 8 44-24" fill="none" style="stroke:var(--tint)" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>
    ${[0, 1, 2, 3, 4].map(i => `<rect x="${38 + i * 14}" y="${44 - i * 3}" width="8" height="${12 + i * 5}" rx="3" style="fill:var(--e-tint2)" opacity="${.35 + i * .15}"/>`).join('')}<rect x="150" y="44" width="44" height="16" rx="8" style="fill:var(--tint)"/><rect x="158" y="50" width="28" height="4" rx="2" fill="#fff"/></svg>`,
  support: `<svg viewBox="0 0 220 150"><circle cx="110" cy="75" r="58" style="fill:var(--tint)" opacity=".14"/><path d="M110 120S52 86 52 52a28 28 0 0 1 58-9 28 28 0 0 1 58 9c0 34-58 68-58 68z" style="fill:var(--tint)"/><path d="M90 56a12 12 0 0 1 14-10" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" opacity=".6"/></svg>`,
};
const TOUR = [
  ['hosts', 'Añade tus equipos', 'Escribe la IP de tu PC con Sunshine o Wolf y empareja con un PIN. Puedes tener varios equipos a la vez; sus juegos se juntan en una sola biblioteca.'],
  ['collections', 'Tus juegos, por consola', 'Las colecciones se crean solas según el título de cada juego (Switch, PS2, GBA…). Crea además las tuyas y marca favoritos.'],
  ['home', 'Un inicio hecho para ti', 'El juego del día, lo que estabas jugando, ideas para esta noche, géneros y décadas. Cada ficha toma los colores de la portada y trae su descripción.'],
  ['stream', 'Juega con tu calidad', 'En Streaming eliges resolución, fps, bitrate, códec y mando. Con un juego en marcha, desde el Inicio puedes continuarlo o terminarlo.'],
  ['support', 'Apoya la app', 'RaspiGames es gratis y sin anuncios, hecha por una persona. Si te gusta, en Ajustes → Apoyar puedes dejar una propina.'],
];
/** Tutorial en tarjetas sueltas que pasan una detrás de otra, como «Recién añadidas» de RaspiMovie: la del centro grande y las de los
 *  lados más pequeñas, giradas y atenuadas. Se pasa deslizando (scroll con imán) o con «Siguiente». cards = [[dibujo, título, texto]];
 *  opts: lastLabel, nextLabel, skip, aria, onLast (al acabar), foot (html bajo los puntos), onExtra (botones data-tr del pie). */
function cardsOverlay(name, cards, opts = {}) {
  const T = s => (typeof tr === 'function' ? tr(s) : s);
  const box = document.createElement('div');
  box.className = 'tr-wrap tr-flow';
  box.innerHTML = `<div class="tr-stage" role="dialog" aria-label="${esc(opts.aria || T('Tutorial'))}">
    <button class="tr-skip">${opts.skip || T('Saltar')}</button>
    <div class="tr-rail">${cards.map(([art, title, text], i) => `<section class="tr-slide tr-c" aria-hidden="${i ? 'true' : 'false'}">
      <div class="tr-art">${TOUR_ART[art]}</div><span class="tr-step">${i + 1} / ${cards.length}</span><h2>${esc(title)}</h2><p>${esc(text)}</p></section>`).join('')}</div>
    <div class="tr-foot"><div class="tr-dots">${cards.map(() => '<i></i>').join('')}</div><button class="tr-next"></button></div>${opts.foot || ''}</div>`;
  document.body.appendChild(box);
  const rail = box.querySelector('.tr-rail'), next = box.querySelector('.tr-next'), dots = [...box.querySelectorAll('.tr-dots i')], slides = [...box.querySelectorAll('.tr-c')];
  let k = -1, closed = false, raf = 0;
  const setK = i => {
    if (i === k) return; k = i;
    dots.forEach((d, j) => d.classList.toggle('on', j === k));
    slides.forEach((s, j) => { s.classList.toggle('cur', j === k); s.setAttribute('aria-hidden', j === k ? 'false' : 'true'); });
    next.textContent = k === cards.length - 1 ? (opts.lastLabel || T('Empezar')) : (opts.nextLabel || T('Siguiente'));
    next.classList.toggle('buy', k === cards.length - 1 && !!opts.onLast);
  };
  // cada tarjeta, según lo lejos que esté del centro: tamaño, giro y brillo (como el coverflow de «Recién añadidas»)
  const paint = () => {
    raf = 0;
    const c = rail.scrollLeft + rail.clientWidth / 2; let best = 0, bd = Infinity;
    slides.forEach((s, j) => {
      const m = s.offsetLeft + s.offsetWidth / 2, d = Math.max(-1, Math.min(1, (m - c) / (s.offsetWidth || 1))), a = Math.abs(d);
      s.style.transform = `rotateY(${(-d * 24).toFixed(2)}deg) scale(${(1 - .16 * a).toFixed(3)})`;
      s.style.opacity = (1 - .55 * a).toFixed(3);
      if (Math.abs(m - c) < bd) { bd = Math.abs(m - c); best = j; }
    });
    setK(best);
  };
  rail.addEventListener('scroll', () => { if (!raf) raf = requestAnimationFrame(paint); }, { passive: true });
  const go = i => { const s = slides[Math.max(0, Math.min(cards.length - 1, i))]; rail.scrollTo({ left: s.offsetLeft - (rail.clientWidth - s.offsetWidth) / 2, behavior: 'smooth' }); };
  setK(0);
  requestAnimationFrame(() => { paint(); box.classList.add('in'); });
  const close = () => { if (closed) return; closed = true; box.classList.remove('in'); box.classList.add('out'); setTimeout(() => box.remove(), 320); };
  pushOverlay(name, close);
  const done = () => { haptic(); popOverlay(name); };
  box.querySelector('.tr-skip').onclick = done;
  next.onclick = () => { haptic(); if (k === cards.length - 1) { done(); opts.onLast?.(); } else go(k + 1); };
  dots.forEach((d, j) => d.onclick = () => go(j));
  slides.forEach((s, j) => s.addEventListener('click', () => { if (j !== k) go(j); }));   // tocar una de los lados la trae al centro
  box.querySelectorAll('[data-tr]').forEach(b => b.onclick = () => { haptic(); done(); opts.onExtra?.(b.dataset.tr); });
  // deslizar hacia abajo esconde el tutorial (en horizontal se pasa de tarjeta)
  const stage = box.querySelector('.tr-stage');
  touchDragDown(stage, {
    start: () => { stage.style.transition = 'none'; },
    move: dy => { stage.style.transform = `translateY(${dy}px)`; stage.style.opacity = String(Math.max(.4, 1 - dy / 500)); },
    end: (dy, vy) => { stage.style.transition = ''; stage.style.transform = ''; stage.style.opacity = ''; if (dy > 100 || vy > .5) done(); },
    cancel: () => { stage.style.transition = ''; stage.style.transform = ''; stage.style.opacity = ''; },
  });
  return box;
}
/** Muestra el tutorial. Sin `force`, solo la primera vez; devuelve true si sale. */
function tour(force = false) {
  if (!NATIVE) return false;
  if (LS.getItem('rg:tour') && !force) return false;
  LS.setItem('rg:tour', '1');
  cardsOverlay('tour', TOUR, { lastLabel: '¡A jugar!' });
  return true;
}

applyAccent(false);   // los colores elegidos, antes de pintar nada
