/* RaspiGames — tus juegos en streaming, ordenados por consola. Hermana de RaspiMusic y RaspiMovie: mismo diseño «Escena»,
 * misma navegación (pila de páginas por pestaña, dock flotante que se recoge, hojas y alertas estilo iOS).
 * El streaming lo hace Moonlight (parte nativa); esta web elige equipo y juego y organiza la biblioteca en colecciones
 * (lib.js). Habla con la parte nativa por window.RaspiNative y recibe eventos en window.RG.ev().
 * El núcleo (utilidades, gestos, hojas, pila de páginas, dock) es el de RaspiMusic/RaspiMovie (ver raspi-apps/PLAN.md). */
'use strict';

/* ================================================================ utilidades (núcleo común) */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const sleep = ms => new Promise(r => setTimeout(r, ms));
const tr = s => s;   // sin traducciones aún: la app está en español
const plural = (n, a, b) => `${n.toLocaleString('es')} ${n === 1 ? a : b}`;
const LS = {   // el almacenamiento puede fallar (modo privado, datos borrados): nunca debe romper la app
  getItem(k) { try { return localStorage.getItem(k); } catch { return null; } },
  setItem(k, v) { try { localStorage.setItem(k, v); } catch { /* */ } },
};
const store = {
  get(k, d) { try { const v = LS.getItem('rg:' + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { LS.setItem('rg:' + k, JSON.stringify(v)); },
};
const NATIVE = window.RaspiNative || null;
const APP = 'RaspiGames';
const L = window.RGLib;
const REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches;

function haptic(kind = 'tap') {
  try { if (NATIVE?.haptic) return NATIVE.haptic(kind); } catch { /* */ }
  try { navigator.vibrate?.(kind === 'long' ? 18 : 8); } catch { /* */ }
}

/* iconos (trazo, 24×24) */
const I = (() => {
  const p = {
    home: '<path d="M3 11.5 12 4l9 7.5"/><path d="M5.5 10v9.5h13V10"/>',
    grid: '<rect x="3.5" y="3.5" width="7" height="7" rx="1.6"/><rect x="13.5" y="3.5" width="7" height="7" rx="1.6"/><rect x="3.5" y="13.5" width="7" height="7" rx="1.6"/><rect x="13.5" y="13.5" width="7" height="7" rx="1.6"/>',
    monitor: '<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/>',
    gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
    play: '<path d="M7 4.5v15l12-7.5z"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    chevL: '<path d="m15 5-7 7 7 7"/>',
    chevR: '<path d="m9 5 7 7-7 7"/>',
    check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
    close: '<path d="M6 6l12 12M18 6 6 18"/>',
    heart: '<path d="M12 20s-7-4.4-9-9.2C1.8 7.6 3.8 4.5 7 4.5c2 0 3.5 1.1 5 3 1.5-1.9 3-3 5-3 3.2 0 5.2 3.1 4 6.3-2 4.8-9 9.2-9 9.2z"/>',
    power: '<path d="M12 3v9"/><path d="M6.4 6.4a8 8 0 1 0 11.2 0"/>',
    trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
    pencil: '<path d="m4 20 4-1 11-11-3-3L5 16z"/>',
    folder: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
    alert: '<circle cx="12" cy="12" r="9"/><path d="M12 7.5V13M12 16.5v.1"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8v.1"/>',
    controller: '<path d="M7 7h10a4 4 0 0 1 4 4.2l-.6 5a2.5 2.5 0 0 1-4.3 1.4L14.5 16h-5l-1.6 1.6a2.5 2.5 0 0 1-4.3-1.4l-.6-5A4 4 0 0 1 7 7z"/><path d="M8 10.5v3M6.5 12h3"/><circle cx="15.5" cy="11" r=".7"/><circle cx="17.5" cy="13" r=".7"/>',
    more: '<circle cx="5" cy="12" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="19" cy="12" r="1.3"/>',
    stop: '<rect x="6" y="6" width="12" height="12" rx="2"/>',
    server: '<rect x="3" y="4" width="18" height="6" rx="2"/><rect x="3" y="14" width="18" height="6" rx="2"/><path d="M7 7h.01M7 17h.01"/>',
    refresh: '<path d="M20 11a8 8 0 1 0-2.3 5.7"/><path d="M20 5v6h-6"/>',
    cube: '<path d="M12 3 4 7.5v9L12 21l8-4.5v-9z"/><path d="M4 7.5 12 12l8-4.5M12 12v9"/>',
    eye: '<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7-10-7-10-7z"/><circle cx="12" cy="12" r="3"/>',
    eyeoff: '<path d="M3 3l18 18"/><path d="M10.6 5.1A9.8 9.8 0 0 1 12 5c6.4 0 10 7 10 7a17 17 0 0 1-3.2 4.2M6.3 6.3A17 17 0 0 0 2 12s3.6 7 10 7c1.7 0 3.2-.4 4.5-1"/>',
    swap: '<path d="M5 8h13m0 0-3-3m3 3-3 3M19 16H6m0 0 3-3m-3 3 3 3"/>',
    code: '<path d="m8 8-4 4 4 4M16 8l4 4-4 4M14 5l-4 14"/>',
  };
  const icon = (n, cls = '') => `<svg viewBox="0 0 24 24" class="${cls}" aria-hidden="true">${p[n] || p.controller}</svg>`;
  return icon;
})();

function toast(msg, icon = 'check', ms = 2400) {
  const t = $('#toast'); t.innerHTML = (icon ? I(icon) : '') + `<span>${esc(msg)}</span>`; t.classList.add('show');
  clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.remove('show'), ms);
}

/* ================================================================ gestos (núcleo común) */
let _suppress = 0;
function suppressClick() { _suppress = Date.now(); }
window.addEventListener('click', e => { if (Date.now() - _suppress < 350) { e.stopPropagation(); e.preventDefault(); } }, true);
function gesture(el, o) {
  el.addEventListener('pointerdown', e => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    const t = o.target ? o.target(e) : el; if (!t) return;
    const x0 = e.clientX, y0 = e.clientY, id = e.pointerId;
    let axis = null; const pts = [[x0, y0, e.timeStamp]];
    const mv = ev => {
      if (ev.pointerId !== id) return;
      const dx = ev.clientX - x0, dy = ev.clientY - y0;
      if (!axis) {
        if (Math.hypot(dx, dy) < 8) return;
        axis = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y';
        if (!o.axes.includes(axis) || (o.accept && !o.accept(axis, dx, dy, t))) { done(); axis = null; return; }
        try { t.setPointerCapture(id); } catch { /* */ }
        o.start?.(t, axis);
      }
      pts.push([ev.clientX, ev.clientY, ev.timeStamp]); if (pts.length > 5) pts.shift();
      o.move?.(t, dx, dy, axis);
    };
    const up = ev => {
      if (ev.pointerId !== id) return; done();
      if (!axis) return;
      suppressClick();
      const a = pts[0], b = pts[pts.length - 1], dt = Math.max(1, b[2] - a[2]);
      o.end?.(t, ev.clientX - x0, ev.clientY - y0, (b[0] - a[0]) / dt, (b[1] - a[1]) / dt, axis);
    };
    const cancel = ev => { if (ev.pointerId !== id) return; done(); if (axis) o.cancel?.(t); };
    function done() { removeEventListener('pointermove', mv); removeEventListener('pointerup', up); removeEventListener('pointercancel', cancel); }
    addEventListener('pointermove', mv); addEventListener('pointerup', up); addEventListener('pointercancel', cancel);
  });
}

/* ================================================================ capas superpuestas con «atrás» del sistema (núcleo común) */
const overlays = [];
let afterPop = null, skipPop = 0, pendingPush = 0;
function pushOverlay(name, close) { overlays.push({ name, close }); if (skipPop) pendingPush++; else history.pushState({ overlay: name }, ''); }
window.addEventListener('popstate', () => {
  if (skipPop) { if (!--skipPop) for (; pendingPush; pendingPush--) history.pushState({ overlay: 'x' }, ''); return; }
  if (afterPop) { const fn = afterPop; afterPop = null; while (overlays.length) overlays.pop().close(true); fn(); return; }
  const o = overlays.pop(); if (o) o.close(true);
});
function popOverlay(name) {
  if (!overlays.length || overlays[overlays.length - 1].name !== name) return;
  overlays.pop().close(true);
  skipPop++; history.back();
}

/* ================================================================ hojas de acciones y alertas (núcleo común) */
const SW = $('#sheet-wrap'), SH = $('#sheet');
function openSheet(html, onClick, { alert = false } = {}) {
  SW.classList.remove('closing'); SW.classList.toggle('alert', alert);
  SH.innerHTML = html; SW.hidden = false; SH.style.transform = ''; SH.style.transition = ''; SH.classList.remove('flung');
  SH._onClick = onClick; SH._closed = null;
  if (!overlays.some(o => o.name === 'sheet')) pushOverlay('sheet', closeSheetNow);
}
function closeSheetNow() {
  SW.classList.add('closing');
  const cb = SH._closed; SH._closed = null;
  setTimeout(() => { if (SW.classList.contains('closing')) { SW.hidden = true; SH.innerHTML = ''; SW.classList.remove('closing'); } }, 300);
  cb?.();
}
function closeSheet() { popOverlay('sheet'); }
$('#scrim').addEventListener('click', closeSheet);
SH.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (!b) return; haptic(); if (b.dataset.a === 'cancel') return closeSheet(); SH._onClick?.(b.dataset.a, b, e); });

/** Arrastrar hacia abajo para esconder la hoja (táctil: eventos propios, porque con pan-y el navegador se queda el gesto). */
function touchDragDown(el, o) {
  let x0 = 0, y0 = 0, on = false, drag = false, pts = [];
  el.addEventListener('touchstart', e => {
    on = e.touches.length === 1 && (!o.can || o.can(e)); drag = false;
    if (on) { x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; pts = [[y0, e.timeStamp]]; }
  }, { passive: true });
  el.addEventListener('touchmove', e => {
    if (!on) return;
    const t = e.touches[0], dx = t.clientX - x0, dy = t.clientY - y0;
    if (!drag) {
      if (Math.abs(dx) + Math.abs(dy) < 3) return;
      if (dy <= 0 || Math.abs(dx) > Math.abs(dy) || (o.can && !o.can(e))) { on = false; return; }
      drag = true; o.start?.();
    }
    if (e.cancelable) e.preventDefault();
    pts.push([t.clientY, e.timeStamp]); if (pts.length > 5) pts.shift();
    o.move(Math.max(0, dy));
  }, { passive: false });
  const end = cancelled => {
    if (!on || !drag) { on = false; return; }
    on = false; drag = false;
    const a = pts[0], b = pts[pts.length - 1];
    if (cancelled) return o.cancel?.();
    o.end(b[0] - y0, (b[0] - a[0]) / Math.max(1, b[1] - a[1]));
  };
  el.addEventListener('touchend', () => end(false));
  el.addEventListener('touchcancel', () => end(true));
}
const sheetFling = (dy, vy) => {
  SH.classList.remove('dragging');
  if (dy > 90 || vy > .5) { SH.classList.add('flung'); SH.style.transition = `transform ${vy > 1 ? .18 : .26}s cubic-bezier(.3,.7,.4,1)`; SH.style.transform = 'translateY(calc(100% + 60px))'; closeSheet(); }
  else { SH.style.transition = 'transform .35s var(--spring)'; SH.style.transform = ''; setTimeout(() => { SH.style.transition = ''; }, 380); }
};
touchDragDown(SH, {
  can: e => !(SW.classList.contains('alert') || SH.scrollTop > 0 || e.target.closest?.('input, textarea')),
  start: () => SH.classList.add('dragging'),
  move: dy => { SH.style.transform = `translateY(${dy}px)`; },
  end: sheetFling,
  cancel: () => { SH.classList.remove('dragging'); SH.style.transform = ''; },
});
gesture(SH, {   // con ratón (escritorio) también se arrastra con el puntero
  axes: ['y'],
  target: e => e.pointerType !== 'mouse' || SW.classList.contains('alert') || SH.scrollTop > 0 || e.target.closest?.('input, textarea') ? null : SH,
  accept: (a, dx, dy) => dy > 0,
  start: () => SH.classList.add('dragging'),
  move: (t, dx, dy) => { SH.style.transform = `translateY(${Math.max(0, dy)}px)`; },
  end: (t, dx, dy, vx, vy) => sheetFling(dy, vy),
  cancel: () => { SH.classList.remove('dragging'); SH.style.transform = ''; },
});

const item = (a, icon, label, extra = '') => `<button class="item${a.startsWith('del') ? ' danger' : ''}" data-a="${a}">${I(icon)}<span class="grow">${label}</span>${extra}</button>`;
const cancelGroup = () => `<div class="sgroup"><button class="item cancel" data-a="cancel">${tr('Cancelar')}</button></div>`;
function confirmDialog(title, text, okText = tr('Aceptar'), danger = true) {
  return new Promise(res => {
    openSheet(`<div class="sgroup"><div class="alert-box"><h3>${esc(title)}</h3><p>${esc(text)}</p></div>
      <div class="alert-btns"><button data-a="cancel">${tr('Cancelar')}</button><button class="${danger ? 'danger' : ''}" data-a="ok">${esc(okText)}</button></div></div>`,
    a => { if (a === 'ok') { SH._closed = null; closeSheet(); res(true); } }, { alert: true });
    SH._closed = () => res(false);
  });
}
/** Alerta con un campo de texto (nombre de una colección). cb recibe el texto. */
function promptDialog(title, text, value, okText, cb) {
  openSheet(`<div class="sgroup"><div class="alert-box"><h3>${esc(title)}</h3>${text ? `<p>${esc(text)}</p>` : ''}<input id="ps-in" value="${esc(value)}" maxlength="40" autocomplete="off" spellcheck="false" enterkeyhint="done"></div>
    <div class="alert-btns"><button data-a="cancel">${tr('Cancelar')}</button><button data-a="ok">${esc(okText)}</button></div></div>`,
  a => { if (a === 'ok') { const v = $('#ps-in')?.value || ''; closeSheet(); cb(v); } }, { alert: true });
  setTimeout(() => { const el = $('#ps-in'); if (el) { el.focus(); el.select(); } }, 380);
  $('#ps-in')?.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); SH.querySelector('[data-a="ok"]')?.click(); } });
}

/* ================================================================ datos: equipos, juegos y colecciones */
const HOSTS = new Map();                // uuid → equipo (lo último que dijo Moonlight)
let APPS = store.get('apps', {});       // uuid → [{id,name,hdr}]: se guarda para pintar al instante al abrir
const SIG = {};                         // uuid → huella de su lista (cambia → se vuelve a pedir)
const USER = new L.UserData(LS, 'rg:');
let LIB = new Map();                    // clave → juego (unión de todos los equipos)
let gotHostsEvent = false;
for (const h of store.get('hosts', [])) if (h && h.uuid) HOSTS.set(h.uuid, { ...h, state: 'unknown', running: 0, apps: 0, cached: true });

const rebuild = () => { LIB = L.buildLibrary(APPS, USER.ov); };
const games = () => L.visibleGames(LIB, USER);
const cols = () => L.collections(LIB, USER);
const hostName = h => h?.name || h?.addr || h?.manual || 'Equipo';
const isPaired = h => h && h.pair === 'paired';
const enc = encodeURIComponent;
const gameHref = g => `#/game/${enc(g.key)}`;
const appNameOf = (uuid, id) => (APPS[uuid] || []).find(a => a.id === id)?.name || '';

function saveHosts() { store.set('hosts', [...HOSTS.values()].map(h => ({ uuid: h.uuid, name: h.name, addr: h.addr || h.manual || h.local || null, pair: h.pair, mac: h.mac }))); }
function saveApps() { store.set('apps', APPS); }

function loadApps(uuid) {
  if (!NATIVE) return;
  try { const a = JSON.parse(NATIVE.apps(uuid) || '[]'); if (Array.isArray(a)) { APPS[uuid] = a; rebuild(); saveApps(); repaint(); } } catch (e) { console.error(e); }
}

/* ---- eventos de la parte nativa ---- */
let AWAIT_ADD = false, ADD_UI = null, PAIRING = null, PENDING = null;
const HANDLERS = { hosts: onHosts, pin: onPin, pair: onPair, add: onAdd, unpair: onUnpair, wake: onWake, quit: onQuit, launch: onLaunch, resume: () => repaint() };
window.RG = { ev(type, data) { try { (HANDLERS[type] || (() => {}))(data); } catch (e) { console.error(e); } } };

function onHosts(arr) {
  const prev = new Set(HOSTS.keys());
  const first = !gotHostsEvent; gotHostsEvent = true;
  HOSTS.clear();
  for (const h of arr || []) if (h && h.uuid) HOSTS.set(h.uuid, h);
  let changed = false;
  for (const u of Object.keys(APPS)) if (!HOSTS.has(u)) { delete APPS[u]; delete SIG[u]; changed = true; }   // equipo eliminado
  for (const h of HOSTS.values()) if (isPaired(h) && SIG[h.uuid] !== h.apps) { SIG[h.uuid] = h.apps; loadApps(h.uuid); }
  if (changed) { rebuild(); saveApps(); }
  saveHosts();
  if (AWAIT_ADD) {   // acaba de añadirse un equipo: si no está emparejado, se ofrece emparejarlo ya
    const nuevo = [...HOSTS.values()].find(h => !prev.has(h.uuid) && !isPaired(h) && h.state === 'online');
    if (nuevo) { AWAIT_ADD = false; setTimeout(() => pairSheet(nuevo), 450); }
    else if (first || [...HOSTS.keys()].some(k => !prev.has(k))) AWAIT_ADD = false;
  }
  if (connectEl && HOSTS.size) closeConnect();
  repaint();
}

const PAIR_MSG = {
  wrong_pin: 'PIN incorrecto. Inténtalo de nuevo.', fail: 'No se pudo emparejar. Inténtalo de nuevo.',
  ingame: 'No se puede emparejar con un juego en marcha en el equipo.', inprogress: 'Ya hay un emparejamiento en curso.',
  offline: 'El equipo está apagado o no responde.', notready: 'La app aún se está iniciando; inténtalo de nuevo.',
  unknownhost: 'No se encuentra el equipo en la red.', '404': 'El equipo no responde a esta petición.',
};
const errText = code => PAIR_MSG[code] || (String(code).startsWith('error:') ? String(code).slice(6) : 'No se pudo completar.');

function onPin(d) {
  if (!PAIRING || PAIRING.uuid !== d.uuid) return;
  const box = $('#pin-box'); if (!box) return;
  const h = HOSTS.get(d.uuid), ip = String(h?.addr || h?.manual || 'IP-del-equipo').replace(/:\d+$/, '');
  box.innerHTML = `<h3>Introduce este PIN en tu equipo</h3>
    <div class="pin-code">${[...String(d.pin)].map(c => `<span>${esc(c)}</span>`).join('')}</div>
    <p>Abre la página de PIN de tu servidor y escribe estos números:<br>Wolf <code>http://${esc(ip)}:47989/pin/</code><br>Sunshine <code>https://${esc(ip)}:47990</code> → PIN</p>
    <div class="pin-wait"><i></i><i></i><i></i></div>`;
}
function onPair(d) {
  if (!PAIRING || PAIRING.uuid !== d.uuid) { if (!d.ok) toast(errText(d.msg), 'alert'); return; }
  PAIRING = null;
  if (d.ok) { closeSheet(); toast('Equipo emparejado', 'check'); return; }
  const box = $('#pin-box'); if (!box) { toast(errText(d.msg), 'alert'); return; }
  box.innerHTML = `<h3>No se pudo emparejar</h3><p>${esc(errText(d.msg))}</p>`;
  const h = HOSTS.get(d.uuid);
  if (h) { SH._onClick = a => { if (a === 'retry') pairSheet(h); }; SH.insertAdjacentHTML('beforeend', `<div class="sgroup" style="margin-top:8px"><button class="item" data-a="retry">${I('refresh')}<span class="grow">Reintentar</span></button></div>`); }
}
function onAdd(d) {
  const ui = ADD_UI; ADD_UI = null;
  if (!ui) return;
  ui.busy(false);
  if (d.ok) { ui.done(); toast('Equipo añadido', 'check'); }
  else { AWAIT_ADD = false; ui.err(ADD_MSG[d.msg] || 'No se pudo añadir el equipo.'); }
}
function onUnpair(d) { toast(d.ok ? 'Equipo desemparejado' : errText(d.msg), d.ok ? 'check' : 'alert'); }
function onWake(d) {
  const m = { sent: 'Señal enviada. El equipo puede tardar un minuto en arrancar.', nomac: 'No se conoce la dirección MAC de este equipo, no se puede despertar.', online: 'El equipo ya está encendido.', fail: 'No se pudo enviar la señal de encendido.' };
  toast(m[d.msg] || errText(d.msg), d.ok ? 'power' : 'alert', 3200);
}
function onQuit(d) {
  if (PENDING && PENDING.uuid === d.uuid) { const p = PENDING; PENDING = null; setTimeout(() => NATIVE?.launch(p.uuid, p.id, p.name, p.hdr), 700); return; }
  toast(d.ok ? 'Juego cerrado' : errText(d.msg), d.ok ? 'check' : 'alert');
}
function onLaunch(d) { if (!d.ok) toast(errText(d.msg), 'alert'); }

/* ================================================================ navegación: pestañas y pila de páginas (núcleo común) */
const TABS = [
  { id: 'home', label: tr('Inicio'), icon: 'home', root: '#/home' },
  { id: 'collections', label: tr('Colecciones'), icon: 'grid', root: '#/collections' },
  { id: 'hosts', label: tr('Equipos'), icon: 'monitor', root: '#/hosts' },
  { id: 'settings', label: tr('Ajustes'), icon: 'gear', root: '#/settings' },
];
const TAB_ORDER = ['home', 'collections', 'hosts', 'settings', 'search'];
const ROOTS = { home: '#/home', collections: '#/collections', hosts: '#/hosts', settings: '#/settings', search: '#/search' };
const STACKS = { home: [], collections: [], hosts: [], settings: [], search: [] };
const STACK_EL = $('#stack'), SHADE = $('#shade');
const EASE = 'cubic-bezier(.32,.72,0,1)';
let curTab = 'home', pendingTab = null, busy = Promise.resolve();
const topPage = (t = curTab) => STACKS[t][STACKS[t].length - 1];
const frame = () => new Promise(r => requestAnimationFrame(() => r()));
const settle = (p, ms) => Promise.race([p, sleep(ms)]);
const queueNav = fn => (busy = busy.then(fn).catch(e => console.error(e)));
const NO_DOCK = /^#\/pick\b/;
function syncNoDock(h = topPage()?.hash || location.hash) { document.body.classList.toggle('no-dock', NO_DOCK.test(h || '')); }

function renderNav() {
  const html = TABS.map(t => `<a class="tab" href="${t.root}" data-tab="${t.id}">${I(t.icon)}<span>${t.label}</span></a>`).join('');
  $('#tabs').innerHTML = `<i class="gx" aria-hidden="true"></i><i class="gc" aria-hidden="true" data-expand></i><div class="tabs-in" id="tabs-in"><span class="tab-ind" id="tab-ind"></span>${html}</div>`;
  $('#rail-nav').innerHTML = html + `<a class="tab" href="#/search" data-tab="search">${I('search')}<span>${tr('Buscar')}</span></a>`;
  $('#search-orb').innerHTML = I('search');
  $('#tabs .gc').addEventListener('click', () => { haptic(); dockMin(false); const pg = topPage(); if (pg) pg.lastY = pg.el.scrollTop; });
  $$('.tab, #search-orb').forEach(a => a.addEventListener('click', e => {
    e.preventDefault();
    const d = $('#dock');
    if (a.classList.contains('tab') && d.classList.contains('min')) { haptic(); dockMin(false); const pg = topPage(); if (pg) pg.lastY = pg.el.scrollTop; return; }
    switchTab(a.dataset.tab || 'search');
  }));
}
let lastTab = 'home';
function setTab(id) {
  if (id !== 'search' && $(`#tabs .tab[data-tab="${id}"]`)) lastTab = id;
  $$('.tab').forEach(t => { t.classList.toggle('on', t.dataset.tab === id); t.classList.toggle('last', id === 'search' && t.dataset.tab === lastTab); });
  $('#search-orb').classList.toggle('on', id === 'search');
  const on = $(`#tabs .tab[data-tab="${id}"]`), ind = $('#tab-ind'), c = on || $(`#tabs .tab[data-tab="${lastTab}"]`);
  if (c) $('#tabs-in').style.setProperty('--act-c', (c.offsetLeft + c.offsetWidth / 2) + 'px');
  if (on) { ind.style.width = on.offsetWidth + 'px'; ind.style.transform = `translateX(${on.offsetLeft}px)`; ind.style.opacity = ''; }
  else ind.style.opacity = '0';
}
function go(h) { if (location.hash === h) queueNav(onHash); else location.hash = h; }
window.addEventListener('hashchange', () => { if (!afterPop) queueNav(onHash); });

function makePage(hash, tab) {
  const el = document.createElement('section');
  el.className = 'page off';
  el.innerHTML = '<header class="pnav"><div class="nav-left"></div><div class="nav-title"></div><div class="nav-right"></div></header><div class="pbody"></div>';
  const pg = { hash, tab, el, nav: el.firstElementChild, body: el.lastElementChild, title: '', scroll: 0, lastY: 0, _actions: {} };
  el._pg = pg; pg.body._page = pg;
  el.addEventListener('scroll', () => { if (!pg.tick) { pg.tick = true; requestAnimationFrame(() => { pg.tick = false; onPageScroll(pg); }); } }, { passive: true });
  STACK_EL.appendChild(el);
  return pg;
}
const VIEWS = () => ({ home: vHome, collections: vCollections, collection: vCollection, pick: vPick, hosts: vHosts, host: vHost, game: vGame, search: vSearch, settings: vSettings });
async function renderPage(pg) {
  const [, sec = 'home', a, b] = pg.hash.split('/');
  pg._actions = {}; pg.refresh = null; pg.stale = false;
  try { await (VIEWS()[sec] || vHome)(a && decodeURIComponent(a), b && decodeURIComponent(b), pg.body); }
  catch (e) { console.error(e); pg.body.innerHTML = `<div class="empty">${I('alert')}<b>Algo ha fallado</b>${esc(e.message)}</div>`; }
  onPageScroll(pg, pg === topPage());
}
/** Las demás páginas (no la visible) se repintarán al volver a ellas: para cambios hechos sin repintar la actual (p. ej. el selector de juegos). */
function staleOthers() { for (const pg of Object.values(STACKS).flat()) if (pg !== topPage() && pg.el.isConnected) pg.stale = true; }
function refreshPage(pg) {
  if (pg.refresh) return pg.refresh();
  const y = pg.el.scrollTop;
  return renderPage(pg).then(() => { pg.el.scrollTop = y; });
}
/** Los datos cambiaron (equipos, juegos, colecciones): se repinta la página visible; las demás, al volver a ellas. */
let repaintT = 0;
function repaint() {
  clearTimeout(repaintT);
  repaintT = setTimeout(() => {
    for (const pg of Object.values(STACKS).flat()) { if (!pg.el.isConnected) continue; if (pg === topPage()) refreshPage(pg); else pg.stale = true; }
  }, 120);
}

function anim(el, kf, o = {}) { return el.animate(kf, Object.assign({ duration: 460, easing: EASE, fill: 'both' }, o)); }
async function transition(from, to, kind, dir = 1) {
  to.el.classList.remove('off');
  if (to.scroll) to.el.scrollTop = to.scroll;
  if (!from || from === to) return;
  if (REDUCED) { hidePage(from); return; }
  await frame();
  from.el.classList.add('moving'); to.el.classList.add('moving');
  const runs = [];
  if (kind === 'push' || kind === 'pop') {
    const top = kind === 'push' ? to : from, under = kind === 'push' ? from : to;
    top.el.style.zIndex = 3; SHADE.style.zIndex = 2; under.el.style.zIndex = 1;
    const k = kind === 'push' ? 1 : -1;
    runs.push(anim(top.el, [{ transform: `translate3d(${k > 0 ? 100 : 0}%,0,0)` }, { transform: `translate3d(${k > 0 ? 0 : 100}%,0,0)` }]));
    runs.push(anim(under.el, [{ transform: `translate3d(${k > 0 ? 0 : -30}%,0,0)` }, { transform: `translate3d(${k > 0 ? -30 : 0}%,0,0)` }]));
    runs.push(anim(SHADE, [{ opacity: k > 0 ? 0 : .14 }, { opacity: k > 0 ? .14 : 0 }]));
  } else {
    to.el.style.zIndex = 3; from.el.style.zIndex = 2;
    runs.push(anim(to.el, [{ transform: `translate3d(${dir * 24}%,0,0)`, opacity: 0 }, { transform: 'translate3d(0,0,0)', opacity: 1 }], { duration: 400 }));
    runs.push(anim(from.el, [{ transform: 'translate3d(0,0,0)', opacity: 1 }, { transform: `translate3d(${-dir * 24}%,0,0)`, opacity: 0 }], { duration: 400 }));
  }
  await Promise.all(runs.map(r => r.finished.catch(() => {})));
  from.el.classList.remove('moving'); to.el.classList.remove('moving');
  hidePage(from);
  runs.forEach(r => r.cancel());
  to.el.style.zIndex = ''; SHADE.style.zIndex = '';
}
function hidePage(pg) { if (!pg.el.isConnected) return; pg.scroll = pg.el.scrollTop; pg.el.classList.add('off'); pg.el.style.zIndex = ''; pg.onHide?.(); }
function destroyPage(pg) { pg.onHide?.(); pg.el.remove(); }

async function onHash() {
  const h = location.hash || '#/home';
  syncNoDock(h);
  if (pendingTab) { const t = pendingTab; pendingTab = null; return showTab(t, h); }
  const st = STACKS[curTab];
  if (st.length > 1 && st[st.length - 2].hash === h) return popTo(st.length - 2);
  if (st.length && st[st.length - 1].hash === h) return;
  const other = TAB_ORDER.find(t => t !== curTab && STACKS[t].length && topPage(t).hash === h);
  if (other) return showTab(other, h);
  const rootTab = TAB_ORDER.find(t => ROOTS[t] === h);
  if (rootTab && rootTab !== curTab) return showTab(rootTab, h);
  const i = st.findIndex(p => p.hash === h);
  if (i >= 0) return popTo(i);
  return pushPage(h);
}
async function pushPage(h) {
  const from = topPage(), pg = makePage(h, curTab);
  STACKS[curTab].push(pg);
  await settle(renderPage(pg), 240);
  await transition(from, pg, 'push');
  onPageScroll(pg, true);
}
async function popTo(i) {
  const st = STACKS[curTab]; if (i < 0 || i >= st.length - 1) return;
  const from = st[st.length - 1], to = st[i];
  st.splice(i + 1).forEach(p => { if (p !== from) destroyPage(p); });
  if (to.stale) await settle(renderPage(to), 200);
  await transition(from, to, 'pop');
  (window.requestIdleCallback || setTimeout)(() => destroyPage(from), { timeout: 1000 });
  onPageScroll(to, true);
}
async function showTab(tab, h) {
  const from = topPage(), dir = TAB_ORDER.indexOf(tab) >= TAB_ORDER.indexOf(curTab) ? 1 : -1;
  curTab = tab; setTab(tab);
  const st = STACKS[tab];
  let to = st.find(p => p.hash === h);
  if (to) { st.splice(st.indexOf(to) + 1).forEach(destroyPage); if (to.stale) await settle(renderPage(to), 200); }
  else { to = makePage(h, tab); st.push(to); await settle(renderPage(to), 220); }
  await transition(from, to, 'tab', dir);
  onPageScroll(to, true);
}
function switchTab(tab) {
  haptic();
  if (tab === curTab) {
    if (STACKS[tab].length > 1) return go(ROOTS[tab]);
    return topPage()?.el.scrollTo({ top: 0, behavior: 'smooth' });
  }
  const target = topPage(tab)?.hash || ROOTS[tab];
  if (location.hash === target) return queueNav(() => showTab(tab, target));
  pendingTab = tab; location.hash = target;
}

function setHeader(view, title, { right = '' } = {}) {
  const pg = view._page; pg.title = title;
  const st = STACKS[pg.tab], i = st.indexOf(pg), prev = i > 0 ? st[i - 1] : null;
  pg.nav.querySelector('.nav-title').textContent = title;
  pg.nav.querySelector('.nav-left').innerHTML = prev ? `<button class="nav-back" data-back>${I('chevL')}<span>${esc(prev.title || tr('Atrás'))}</span></button>` : '';
  pg.nav.querySelector('.nav-right').innerHTML = right;
  if (pg === topPage()) document.title = !title || title === tr('Inicio') ? APP : `${title} · ${APP}`;
}
function dockMin(on) { const d = $('#dock'); if (d.classList.contains('min') === on) return; d.classList.toggle('min', on); }
function onPageScroll(pg, reset) {
  if (reset && pg === topPage()) syncNoDock(pg.hash);
  const el = pg.el, y = el.scrollTop;
  if (pg._tTop == null || reset) { const t = pg.body.querySelector('.lt h1, .e-title'); pg._tTop = t ? t.offsetTop + t.offsetHeight - pg.nav.offsetHeight : 4; }
  const solid = y > pg._tTop;
  if (solid !== pg._solid) { pg._solid = solid; pg.nav.classList.toggle('solid', solid); }
  if (pg !== topPage()) return;
  if (reset === true) { dockMin(false); pg.lastY = y; return; }
  if (y > 160 && y > pg.lastY + 6) dockMin(true);
  else if (y < pg.lastY - 6 || y < 60) dockMin(false);
  pg.lastY = y;
}
const wireActions = (view, h) => { view._page._actions = h; };
const lt = (title, sub = '') => `<div class="lt"><h1>${esc(title)}</h1></div>${sub ? `<div class="lt-sub">${sub}</div>` : ''}`;
const eHead = (title, more = '') => `<div class="e-head"><div class="e-head-row"><h2>${esc(title)}</h2>${more}</div></div>`;

/* toques dentro de las páginas: atrás y botones con data-a de la vista */
STACK_EL.addEventListener('click', e => {
  if (e.target.closest('[data-back]')) { haptic(); return history.back(); }
  const b = e.target.closest('[data-a]');
  if (b) { const fn = b.closest('.page')?._pg?._actions?.[b.dataset.a]; if (fn) { e.preventDefault(); haptic(); fn(b); } return; }
  if (e.target.closest('a[href^="#/"]')) haptic();
});

/* ================================================================ piezas de juego */
const rankHost = h => !h ? 9 : h.state === 'online' ? 0 : h.state === 'unknown' ? 1 : 2;
function bestSource(g) {
  return g.sources.map(s => ({ s, h: HOSTS.get(s.uuid) })).sort((a, b) => rankHost(a.h) - rankHost(b.h))[0] || null;
}
function cover(g) {
  const b = bestSource(g);
  return b ? `<img class="cv" src="/__cover/${enc(b.s.uuid)}/${b.s.id}" alt="" loading="lazy" decoding="async">` : '';
}
const art = (g, inner = '') => { const c = L.platformOf(g.platform).c; return `<span class="g-art" style="--pa:${c[0]};--pb:${c[1]}" data-i="${esc(L.initials(g.name))}">${cover(g)}${inner}</span>`; };
const isRunning = g => g.sources.some(s => { const h = HOSTS.get(s.uuid); return h && h.running && h.running === s.id; });
const gameCard = g => `<a class="g-card" href="${gameHref(g)}" data-k="${esc(g.key)}">${art(g, (isRunning(g) ? '<i class="g-run">En juego</i>' : '') + (USER.isFav(g.key) ? `<i class="g-fav">${I('heart')}</i>` : ''))}<b>${esc(g.name)}</b><em>${esc(g.sub || L.platformOf(g.platform).name)}</em></a>`;
const gameRow = (list, cls = 'g-grid') => `<div class="${cls}">${list.map(gameCard).join('')}</div>`;
function colCard(c) {
  const top = c.games.slice(0, 4), pc = c.platform ? L.platformOf(c.platform).c : ['#243056', '#131a33'];
  const cells = [0, 1, 2, 3].map(i => `<span>${top[i] ? cover(top[i]) : ''}</span>`).join('');
  return `<a class="c-card" href="#/collection/${enc(c.id)}"><span class="c-mos" style="--pa:${pc[0]};--pb:${pc[1]}">${cells}${top.length ? '' : `<span class="c-glyph">${I(c.icon || 'folder')}</span>`}</span><b>${esc(c.name)}</b><em>${plural(c.games.length, 'juego', 'juegos')}</em></a>`;
}
const emptyBox = (icon, title, text, btn = '') => `<div class="empty">${I(icon)}<b>${esc(title)}</b><p>${esc(text)}</p>${btn}</div>`;

/* ================================================================ vistas */
function vHome(_a, _b, view) {
  setHeader(view, tr('Inicio'));
  const hs = [...HOSTS.values()], gs = games(), cs = cols(), rec = L.recentGames(LIB, USER, 16);
  const online = hs.filter(h => h.state === 'online').length;
  const sub = hs.length ? `${plural(hs.length, 'equipo', 'equipos')}${online ? ` · ${online} en línea` : ''} · ${plural(gs.length, 'juego', 'juegos')}` : 'Tus juegos, en cualquier pantalla';
  let h = `<div class="e-hero"><div class="e-mesh" aria-hidden="true"><i></i><i></i><i></i></div><div class="e-hero-in"><span class="e-eyebrow">RaspiGames</span><h1 class="e-title"><span class="e-grad">Juega</span><br>donde quieras</h1><p class="hero-sub">${esc(sub)}</p></div></div>`;
  const attention = hs.filter(x => x.state === 'online' && !isPaired(x));
  for (const x of attention) h += `<div class="h-list"><button class="h-card" data-a="pair" data-u="${esc(x.uuid)}"><div class="h-top"><span class="h-ic">${I('monitor')}</span><span class="h-tx"><b><span>Empareja ${esc(hostName(x))}</span></b><small>Toca para empezar: necesita un PIN</small></span>${I('chevR')}</div></button></div>`;
  if (!hs.length) {
    h += emptyBox('monitor', 'Añade tu primer equipo', 'Escribe la IP del PC con Sunshine o Wolf y tus juegos aparecerán aquí, ordenados por consola.', `<button class="pill solid" data-a="add">${I('plus')}Añadir equipo</button>`);
  } else if (!gs.length) {
    h += emptyBox('controller', 'Aún no hay juegos', online ? 'Empareja el equipo y aparecerán aquí.' : 'Enciende el equipo o despiértalo desde la pestaña Equipos.');
  } else {
    if (rec.length) h += eHead('Seguir jugando') + `<div class="hscroll g">${rec.map(gameCard).join('')}</div>`;
    const more = c => `<a href="#/collection/${enc(c.id)}">Ver todo</a>`;
    for (const c of cs.filter(x => x.games.length && !(x.kind === 'user' && !x.games.length)).slice(0, 7)) h += eHead(c.name, more(c)) + `<div class="hscroll g">${c.games.slice(0, 14).map(gameCard).join('')}</div>`;
  }
  view.innerHTML = h;
  wireActions(view, { add: addSheet, pair: b => pairSheet(HOSTS.get(b.dataset.u)) });
}

function vCollections(_a, _b, view) {
  setHeader(view, tr('Colecciones'), { right: `<button class="icon-round" data-a="new" aria-label="Nueva colección">${I('plus')}</button>` });
  const cs = cols(), mine = cs.filter(c => c.kind !== 'auto'), auto = cs.filter(c => c.kind === 'auto');
  let h = lt(tr('Colecciones'), games().length ? `Se ordenan solas por consola según el título de cada juego. Crea las tuyas.` : '');
  h += eHead('Mis colecciones') + `<div class="c-grid">${mine.map(colCard).join('')}<button class="c-new" data-a="new">${I('plus')}Nueva colección</button></div>`;
  if (auto.length) h += eHead('Por consola') + `<div class="c-grid">${auto.map(colCard).join('')}</div>`;
  else h += emptyBox('grid', 'Sin juegos todavía', 'Añade un equipo y empareja para que se creen las colecciones por consola.');
  view.innerHTML = h;
  wireActions(view, { new: () => newCollectionDialog() });
}
function newCollectionDialog(then) {
  promptDialog('Nueva colección', 'Ponle un nombre, por ejemplo «Con amigos» o «Pendientes».', '', 'Crear', name => {
    const id = USER.newCollection(name);
    if (!id) return toast('Escribe un nombre', 'alert');
    repaint();
    if (then) then(id); else { toast('Colección creada', 'check'); go(`#/collection/${enc(id)}`); }
  });
}

function vCollection(id, _b, view) {
  const c = cols().find(x => x.id === id);
  if (!c) { setHeader(view, ''); view.innerHTML = emptyBox('folder', 'Esta colección no tiene juegos', 'Quizá se vació o la eliminaste.'); return; }
  const user = c.kind === 'user';
  setHeader(view, c.name, { right: user ? `<button class="icon-round" data-a="menu" aria-label="Más">${I('more')}</button>` : '' });
  let h = lt(c.name, plural(c.games.length, 'juego', 'juegos') + (c.kind === 'auto' ? ' · automática' : ''));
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

function vPick(id, _b, view) {
  const col = USER.col(id);
  if (!col) { setHeader(view, ''); view.innerHTML = emptyBox('folder', 'Esa colección ya no existe', ''); return; }
  setHeader(view, col.name, { right: `<button class="linkbtn" data-back style="padding:0 12px;height:44px;font-weight:600;color:var(--tint)">Hecho</button>` });
  view.innerHTML = `<div class="lt"><h1>Elegir juegos</h1></div><div class="searchfield">${I('search')}<input id="pk-q" type="search" placeholder="Buscar juegos" autocomplete="off" autocapitalize="none" spellcheck="false"></div><div id="pk-list"></div>`;
  const draw = () => {
    const q = $('#pk-q').value, list = q ? L.search(games(), q) : games();
    $('#pk-list').innerHTML = list.map(g => { const c = L.platformOf(g.platform).c; return `<button class="pk-row${USER.inCollection(id, g.key) ? ' on' : ''}" data-k="${esc(g.key)}"><span class="pk-th" style="--pa:${c[0]};--pb:${c[1]}">${cover(g)}</span><span class="pk-tx"><b>${esc(g.name)}</b><em>${esc(g.sub || L.platformOf(g.platform).name)}</em></span><span class="selck">${I('check')}</span></button>`; }).join('') || emptyBox('search', 'Sin resultados', 'Prueba con otro nombre.');
  };
  view._page.refresh = draw;
  $('#pk-q').addEventListener('input', draw);
  $('#pk-list').addEventListener('click', e => {
    const r = e.target.closest('.pk-row'); if (!r) return;
    haptic(); r.classList.toggle('on', USER.toggleInCollection(id, r.dataset.k)); staleOthers();
  });
  draw();
}

/* ---- equipos ---- */
function hostSub(h) {
  const n = (APPS[h.uuid] || []).length;
  return [h.addr || h.manual || h.local || '', isPaired(h) ? (n ? plural(n, 'juego', 'juegos') : '') : h.state === 'online' ? 'Sin emparejar' : ''].filter(Boolean).join(' · ');
}
function hostCard(h) {
  const u = esc(h.uuid), paired = isPaired(h), st = h.state === 'online' || h.state === 'offline' ? h.state : 'unknown';
  const stText = { online: 'En línea', offline: 'Apagado o sin conexión', unknown: 'Comprobando…' }[st];
  let acts = '';
  if (st === 'online' && !paired) acts = `<button class="pill solid" data-a="pair" data-u="${u}">Emparejar</button>`;
  else if (st === 'online') acts = `<a class="pill solid" href="#/host/${enc(h.uuid)}">${I('play')}Ver juegos</a>`;
  else if (st === 'offline') acts = (h.mac ? `<button class="pill solid" data-a="wake" data-u="${u}">${I('power')}Despertar</button>` : '') + ((APPS[h.uuid] || []).length ? `<a class="pill" href="#/host/${enc(h.uuid)}">Ver juegos</a>` : '');
  const run = h.running ? `<div class="h-run">${I('play')}<span>${esc(appNameOf(h.uuid, h.running) || 'Un juego')} en marcha</span><button data-a="stop" data-u="${u}">Cerrar</button></div>` : '';
  return `<div class="h-card"><div class="h-top"><span class="h-ic">${I('monitor')}</span><span class="h-tx"><b><i class="st-dot ${st}"></i><span>${esc(hostName(h))}</span></b><small>${esc(stText)}${hostSub(h) ? ' · ' + esc(hostSub(h)) : ''}</small></span><button class="h-more" data-a="hmenu" data-u="${u}" aria-label="Más">${I('more')}</button></div>${run}${acts ? `<div class="h-act">${acts}</div>` : ''}</div>`;
}
function vHosts(_a, _b, view) {
  setHeader(view, tr('Equipos'), { right: `<button class="icon-round" data-a="add" aria-label="Añadir equipo">${I('plus')}</button>` });
  const hs = [...HOSTS.values()];
  let h = lt(tr('Equipos'), 'Los PC o servidores desde los que juegas. Puedes tener varios a la vez.');
  h += hs.length ? `<div class="h-list">${hs.map(hostCard).join('')}</div><button class="addsongs" data-a="add">${I('plus')}<span>Añadir otro equipo</span></button>`
    : emptyBox('monitor', 'Sin equipos', 'Añade el PC donde corre Sunshine o Wolf escribiendo su IP.', `<button class="pill solid" data-a="add">${I('plus')}Añadir equipo</button>`);
  view.innerHTML = h;
  wireActions(view, {
    add: addSheet,
    pair: b => pairSheet(HOSTS.get(b.dataset.u)),
    wake: b => NATIVE?.wake(b.dataset.u),
    stop: async b => { const hh = HOSTS.get(b.dataset.u); if (hh && await confirmDialog('¿Cerrar el juego en marcha?', `Se cerrará en ${hostName(hh)} sin guardar.`, 'Cerrar juego')) NATIVE?.quit(hh.uuid); },
    hmenu: b => hostMenu(HOSTS.get(b.dataset.u)),
  });
}
function hostMenu(h) {
  if (!h) return;
  const paired = isPaired(h);
  openSheet(`<div class="sgroup"><div class="s-title">${esc(hostName(h))}</div>
    ${(APPS[h.uuid] || []).length ? item('games', 'controller', 'Ver sus juegos') : ''}
    ${h.state === 'online' && !paired ? item('pair', 'check', 'Emparejar') : ''}
    ${h.state === 'online' && paired ? item('unpair', 'close', 'Desemparejar') : ''}
    ${h.state !== 'online' && h.mac ? item('wake', 'power', 'Despertar (Wake-on-LAN)') : ''}
    ${item('del', 'trash', 'Eliminar equipo')}</div>${cancelGroup()}`, async a => {
    closeSheet();
    if (a === 'games') go(`#/host/${enc(h.uuid)}`);
    else if (a === 'pair') setTimeout(() => pairSheet(h), 330);
    else if (a === 'wake') NATIVE?.wake(h.uuid);
    else if (a === 'unpair') setTimeout(async () => { if (await confirmDialog('¿Desemparejar?', `Tendrás que volver a emparejar ${hostName(h)} para jugar.`, 'Desemparejar')) NATIVE?.unpair(h.uuid); }, 330);
    else if (a === 'del') setTimeout(async () => { if (await confirmDialog('¿Eliminar este equipo?', `${hostName(h)} desaparece de la app (no se borra nada en el equipo).`, 'Eliminar')) { NATIVE?.remove(h.uuid); delete APPS[h.uuid]; HOSTS.delete(h.uuid); rebuild(); saveApps(); saveHosts(); repaint(); toast('Equipo eliminado', 'check'); } }, 330);
  });
}
function vHost(uuid, _b, view) {
  const h = HOSTS.get(uuid);
  if (!h) { setHeader(view, ''); view.innerHTML = emptyBox('monitor', 'Equipo no encontrado', 'Puede que lo hayas eliminado.'); return; }
  setHeader(view, hostName(h));
  const mine = games().filter(g => g.sources.some(s => s.uuid === uuid));
  const present = L.PLATFORMS.filter(p => mine.some(g => g.platform === p.id));
  let f = view._page.filter || 'all';
  view.innerHTML = lt(hostName(h), `${plural(mine.length, 'juego', 'juegos')} · ${h.state === 'online' ? 'en línea' : 'sin conexión'}`) + `<div class="chip-row" id="hf"></div><div id="hg"></div>`;
  const draw = () => {
    $('#hf').innerHTML = [{ id: 'all', name: 'Todos' }, ...present].map(p => `<button class="chip${p.id === f ? ' on' : ''}" data-f="${p.id}">${esc(p.name)}</button>`).join('');
    const list = f === 'all' ? mine : mine.filter(g => g.platform === f);
    $('#hg').innerHTML = list.length ? gameRow(list) : emptyBox('controller', 'Sin juegos', h.state === 'online' && !isPaired(h) ? 'Empareja el equipo para ver sus juegos.' : 'No hay juegos en este filtro.');
  };
  view._page.refresh = draw;
  $('#hf').addEventListener('click', e => { const c = e.target.closest('[data-f]'); if (!c) return; f = view._page.filter = c.dataset.f; haptic(); draw(); });
  draw();
}

/* ---- ficha de un juego ---- */
function vGame(key, _b, view) {
  const g = LIB.get(key);
  if (!g) { setHeader(view, ''); view.innerHTML = emptyBox('alert', 'Juego no encontrado', 'Puede que ya no esté en tu equipo.'); return; }
  const p = L.platformOf(g.platform), c = p.c;
  setHeader(view, g.name);
  const srcs = g.sources.map(s => ({ s, h: HOSTS.get(s.uuid) })).filter(x => x.h);
  const tags = `<span class="d-tag">${esc(p.name)}</span>` + srcs.map(x => `<span class="d-tag"><i class="st-dot ${x.h.state === 'online' ? 'online' : x.h.state === 'offline' ? 'offline' : 'unknown'}"></i>${esc(hostName(x.h))}</span>`).join('');
  const fav = USER.isFav(g.key);
  view.innerHTML = `<div class="d-hero" style="--pa:${c[0]}99;--pb:${c[1]}"><div class="d-art">${art(g, isRunning(g) ? '<i class="g-run">En juego</i>' : '')}</div>
    <h1 class="d-title">${esc(g.name)}</h1>${g.sub ? `<p class="d-sub">${esc(g.sub)}</p>` : ''}<div class="d-tags">${tags}</div></div>
    <div class="d-play"><button class="pill solid" data-a="play">${I('play')}${isRunning(g) ? 'Volver al juego' : 'Jugar'}</button></div>
    <div class="d-acts"><button data-a="fav" class="${fav ? 'on' : ''}">${I('heart')}<span>${fav ? 'En favoritos' : 'Favorito'}</span></button><button data-a="cols">${I('folder')}<span>Colecciones</span></button><button data-a="more">${I('more')}<span>Más</span></button></div>`;
  wireActions(view, {
    play: () => play(g),
    fav: () => { const on = USER.toggleFav(g.key); toast(on ? 'Añadido a favoritos' : 'Quitado de favoritos', 'heart'); repaint(); },
    cols: () => collectionsSheet(g),
    more: () => openSheet(`<div class="sgroup"><div class="s-title">${esc(g.name)}</div>${item('plat', 'swap', 'Cambiar de consola', `<span class="meta">${esc(p.name)}</span>`)}${item('hide', 'eyeoff', 'Ocultar este juego')}</div>${cancelGroup()}`, a => {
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

/* ---- jugar ---- */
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

/* ---- búsqueda ---- */
function vSearch(_a, _b, view) {
  setHeader(view, tr('Buscar'));
  view.innerHTML = `<div class="lt"><h1>${tr('Buscar')}</h1></div><div class="searchfield">${I('search')}<input id="sq" type="search" placeholder="Juegos, consolas…" autocomplete="off" autocapitalize="none" spellcheck="false" enterkeyhint="search" value="${esc(view._page.q || '')}"></div><div id="sr"></div>`;
  const draw = () => {
    const q = $('#sq').value.trim(); view._page.q = q;
    const list = q ? L.search(games(), q) : [];
    $('#sr').innerHTML = !q ? emptyBox('search', 'Busca entre tus juegos', 'Por título o por consola: «zelda», «ps2», «switch»…') : list.length ? gameRow(list) : emptyBox('search', 'Sin resultados', `No hay nada que coincida con «${q}».`);
  };
  view._page.refresh = draw;
  $('#sq').addEventListener('input', draw);
  draw();
}

/* ---- ajustes ---- */
function vSettings(_a, _b, view) {
  setHeader(view, tr('Ajustes'));
  const row = (a, icon, label, meta = '', chev = true) => `<button class="nav-row" data-a="${a}"><span class="ic">${I(icon)}</span><span class="grow">${label}</span>${meta ? `<span class="meta">${esc(meta)}</span>` : ''}${chev ? `<span class="chev">${I('chevR')}</span>` : ''}</button>`;
  const ver = (() => { try { return NATIVE?.version() || ''; } catch { return ''; } })();
  const nh = USER.hidden.length, no = Object.keys(USER.ov).length;
  view.innerHTML = lt(tr('Ajustes')) +
    `<div class="section-h"><h2>Streaming</h2></div><div class="group">${row('stream', 'controller', 'Ajustes de streaming', 'Resolución, bitrate, códec, mando')}${row('classic', 'swap', 'Interfaz clásica de Moonlight')}</div>
     <p class="set-note">La calidad del stream y los controles se configuran con los ajustes de Moonlight, que es el motor de streaming de RaspiGames.</p>
     <div class="section-h"><h2>Biblioteca</h2></div><div class="group">${row('unhide', 'eye', 'Mostrar juegos ocultos', nh ? String(nh) : 'Ninguno', false)}${row('resetplat', 'refresh', 'Quitar correcciones de consola', no ? String(no) : 'Ninguna', false)}</div>
     <div class="section-h"><h2>Aplicación</h2></div><div class="group">${row('update', 'refresh', 'Buscar actualizaciones', ver ? 'v' + ver : '')}</div>
     <div class="section-h"><h2>Acerca de</h2></div><div class="group">${row('src', 'code', 'Basada en Moonlight', 'GPLv3')}</div>
     <p class="set-note">RaspiGames usa el motor de streaming de <b>Moonlight</b> (moonlight-stream, GPLv3) y funciona con servidores Sunshine y Wolf. No está afiliada a NVIDIA, Moonlight ni Sunshine.</p>`;
  wireActions(view, {
    stream: () => NATIVE?.streamSettings(),
    classic: () => NATIVE?.classic(),
    unhide: () => { if (!USER.hidden.length) return toast('No hay juegos ocultos', 'eye'); USER.unhideAll(); toast('Juegos mostrados', 'eye'); repaint(); },
    resetplat: () => { if (!no) return toast('No hay correcciones', 'refresh'); USER.ov = {}; USER.save(); rebuild(); toast('Consolas automáticas de nuevo', 'refresh'); repaint(); },
    update: () => NATIVE?.checkUpdate(),
    src: () => NATIVE ? NATIVE.openUrl('https://github.com/moonlight-stream/moonlight-android') : window.open('https://github.com/moonlight-stream/moonlight-android', '_blank', 'noopener'),
  });
}

/* ================================================================ añadir equipo y emparejar */
const ADD_MSG = {
  invalid: 'Esa dirección no parece válida. Escribe una IP (192.168.1.50) o un nombre de equipo.',
  unreachable: 'No se pudo conectar. Comprueba que el equipo está encendido, que Sunshine o Wolf está en marcha y que estás en la misma red (puertos 47984 y 47989).',
  notready: 'La app aún se está iniciando; vuelve a intentarlo en un momento.', interrupted: 'Cancelado.',
};
function addHost(raw, ui) {
  const v = String(raw || '').trim();
  if (!v) return ui.err('Escribe la IP del equipo.');
  if (!NATIVE) return ui.err('Solo disponible dentro de la app.');
  ADD_UI = ui; AWAIT_ADD = true; ui.busy(true); ui.err('');
  NATIVE.add(v);
}
function addSheet() {
  openSheet(`<div class="sgroup"><form class="s-form" id="add-form"><h3>Añadir equipo</h3><p>Escribe la IP (o el nombre) del PC donde corre Sunshine o Wolf. Puedes añadir todos los que quieras.</p>
    <label class="cn-field">${I('monitor')}<input name="ip" placeholder="192.168.1.50" inputmode="url" autocapitalize="none" autocomplete="off" spellcheck="false" required></label>
    <div class="s-err" id="add-err" role="status"></div><button class="cn-btn" type="submit">Añadir</button></form></div>${cancelGroup()}`, null);
  const f = $('#add-form'), btn = f.querySelector('.cn-btn');
  f.addEventListener('submit', e => {
    e.preventDefault();
    addHost(f.ip.value, { busy: on => { btn.classList.toggle('busy', on); btn.textContent = on ? 'Buscando…' : 'Añadir'; }, err: m => { $('#add-err').textContent = m; }, done: () => closeSheet() });
  });
  setTimeout(() => f.ip.focus(), 380);
}
function pairSheet(h) {
  if (!h) return;
  if (!NATIVE) return toast('Solo disponible dentro de la app', 'alert');
  PAIRING = { uuid: h.uuid };
  openSheet(`<div class="sgroup"><div class="pin-box" id="pin-box"><h3>Emparejar con ${esc(hostName(h))}</h3><p>Preparando el PIN…</p><div class="pin-wait"><i></i><i></i><i></i></div></div></div>${cancelGroup()}`, null);
  SH._closed = () => { /* el emparejamiento sigue en segundo plano; el resultado llega como aviso */ };
  NATIVE.pair(h.uuid);
}

/* ---- primera vez: pantalla de conexión (misma que RaspiMusic/RaspiMovie) ---- */
let connectEl = null;
function showConnect() {
  if (connectEl) return;
  const el = connectEl = document.createElement('div');
  el.className = 'connect';
  el.innerHTML = `<div class="cn-mesh" aria-hidden="true"><i></i><i></i><i></i></div>
    <div class="cn-in">
      <img class="cn-logo" src="/static/icons/icon.svg" alt="">
      <h1 class="cn-title">${tr('Tus juegos.')}<br><span class="cn-grad">${tr('Tu equipo.')}</span></h1>
      <p class="cn-sub">${tr('Juega a tu PC y a tus consolas desde el móvil o la tele, con tus juegos ordenados por consola. Sin anuncios.')}</p>
      <form id="cn-url" class="cn-glass">
        <div class="cn-label">${tr('Añade tu equipo')}</div>
        <div class="cn-chips"><span>Sunshine</span><span>Wolf</span></div>
        <label class="cn-field">${I('monitor')}<input name="u" placeholder="${tr('192.168.1.50')}" inputmode="url" autocapitalize="none" autocomplete="off" spellcheck="false" required></label>
        <button class="cn-btn">${tr('Continuar')}</button>
      </form>
      <p class="cn-msg" id="cn-msg" role="status"></p>
      <p class="cn-foot">${tr('RaspiGames usa el motor de Moonlight y no está afiliada a NVIDIA ni a Moonlight. Todo va directo de tu móvil a tu equipo.')}</p>
    </div>`;
  document.body.appendChild(el);
  const f = $('#cn-url', el), btn = $('.cn-btn', el);
  f.addEventListener('submit', e => {
    e.preventDefault();
    addHost(f.u.value, { busy: on => { btn.classList.toggle('busy', on); }, err: m => { $('#cn-msg', el).textContent = m; }, done: () => { /* se cierra al llegar el equipo (onHosts) */ } });
  });
  setTimeout(() => { if (!/Android/.test(navigator.userAgent)) return; f.u.focus(); }, 500);
}
function closeConnect() { connectEl?.remove(); connectEl = null; }

/* ================================================================ arranque */
function wire() {
  renderNav();
  document.addEventListener('keydown', e => {
    if (e.target.closest('input, textarea, select') || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === 'Escape' && overlays.length) history.back();
    else if (e.key === '/') { e.preventDefault(); switchTab('search'); }
  });
  window.visualViewport?.addEventListener('resize', () => { $('#dock').style.display = visualViewport.height < innerHeight * .75 ? 'none' : ''; });
  addEventListener('resize', () => setTab(curTab));
  // una carátula que no carga (equipo apagado, juego sin imagen) nunca deja un hueco roto: se ve el degradado con las iniciales
  document.addEventListener('error', e => { const t = e.target; if (t && t.tagName === 'IMG') t.classList.add('bad'); }, true);
  document.addEventListener('touchstart', () => {}, { passive: true });
  document.addEventListener('dragstart', e => e.preventDefault());
}
function boot() {
  rebuild();
  wire();
  const h = location.hash || '#/home';
  curTab = ['home', 'collections', 'hosts', 'settings', 'search'].find(t => ROOTS[t] === h || h.startsWith(ROOTS[t] + '/')) || 'home';
  setTab(curTab);
  queueNav(async () => { const pg = makePage(h, curTab); STACKS[curTab].push(pg); pg.el.classList.remove('off'); syncNoDock(h); await renderPage(pg); NATIVE?.reveal?.(); });
  if (NATIVE) {
    try { const arr = JSON.parse(NATIVE.hosts() || '[]'); if (arr.length) onHosts(arr); } catch (e) { console.error(e); }
    for (const u of Object.keys(APPS)) if (HOSTS.has(u)) loadApps(u);   // al momento con la caché de Moonlight; se refresca cuando el equipo responda
  }
  // sin equipos guardados y el servicio sin ninguno: pantalla de conexión
  setTimeout(() => { if (!HOSTS.size && !connectEl) showConnect(); }, NATIVE ? 1600 : 400);
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
