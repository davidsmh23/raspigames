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
// tr() y LANG vienen de i18n.js (Automático / Español / English); los textos se escriben en español y se traducen al pintarlos
const plural = (n, a, b) => `${n.toLocaleString(LANG)} ${n === 1 ? a : b}`;
const LS = {   // el almacenamiento puede fallar (modo privado, datos borrados): nunca debe romper la app
  getItem(k) { try { return localStorage.getItem(k); } catch { return null; } },
  setItem(k, v) { try { localStorage.setItem(k, v); } catch { /* */ } },
};
const store = {
  get(k, d) { try { const v = LS.getItem('rg:' + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { LS.setItem('rg:' + k, JSON.stringify(v)); },
};
const NATIVE = window.RaspiNative || null;
try { NATIVE?.setLang?.(LANG); } catch { /* sin parte nativa */ }   // los widgets y avisos de Android siguen el idioma de la app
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
    palette: '<circle cx="12" cy="12" r="9"/><circle cx="8.5" cy="10.5" r="1.1"/><circle cx="12" cy="7.6" r="1.1"/><circle cx="15.6" cy="10.5" r="1.1"/><path d="M12 21a2.4 2.4 0 0 1 0-4.8h1.4a2 2 0 0 0 0-4"/>',
    music: '<path d="M9 18V6l11-2v12"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="17.5" cy="16" r="2.5"/>',
    film: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M7 4v16M17 4v16M3 9h4M3 15h4M17 9h4M17 15h4"/>',
    globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.5 2.7 3.8 5.7 3.8 9s-1.3 6.3-3.8 9c-2.5-2.7-3.8-5.7-3.8-9S9.5 5.7 12 3z"/>',
    heartF: '<path d="M12 20s-7-4.4-9-9.2C1.8 7.6 3.8 4.5 7 4.5c2 0 3.5 1.1 5 3 1.5-1.9 3-3 5-3 3.2 0 5.2 3.1 4 6.3-2 4.8-9 9.2-9 9.2z" style="fill:currentColor"/>',
    lock: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
    mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/>',
    star: '<path d="m12 3.5 2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9 6.8 19.6l1-5.8L3.5 9.7l5.9-.9z"/>',
    dice: '<rect x="4" y="4" width="16" height="16" rx="3"/><circle cx="9" cy="9" r="1"/><circle cx="15" cy="15" r="1"/><circle cx="15" cy="9" r="1"/><circle cx="9" cy="15" r="1"/>',
    bolt: '<path d="M13 3 5 13h6l-1 8 8-10h-6z"/>',
    wifi: '<path d="M2 9a15 15 0 0 1 20 0M5 12.5a10.5 10.5 0 0 1 14 0M8.5 16a5.5 5.5 0 0 1 7 0"/><path d="M12 19.5h.01"/>',
    sound: '<path d="M4 9v6h4l5 4V5L8 9z"/><path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12"/>',
    chip: '<rect x="6" y="6" width="12" height="12" rx="2"/><path d="M9 2v4M15 2v4M9 18v4M15 18v4M2 9h4M2 15h4M18 9h4M18 15h4"/>',
    screen: '<rect x="3" y="5" width="18" height="12" rx="2"/><path d="M8 21h8M12 17v4"/>',
    pad: '<path d="M7 7h10a4 4 0 0 1 4 4.2l-.6 5a2.5 2.5 0 0 1-4.3 1.4L14.5 16h-5l-1.6 1.6a2.5 2.5 0 0 1-4.3-1.4l-.6-5A4 4 0 0 1 7 7z"/>',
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

/** Datos corregidos a mano por el usuario (ficha → ⋯ → Editar datos): {clave: {name, year, genres, poster:{u,nl}, logo:'url'|'none'}}. La sincronización nunca los pisa. */
let EDIT = store.get('edit', {}) || {};
const editOf = g => (g && EDIT[g.key]) || null;
function setEdit(key, patch) {
  const e = { ...(EDIT[key] || {}), ...patch };
  for (const k of Object.keys(e)) if (e[k] == null || e[k] === '' || (Array.isArray(e[k]) && !e[k].length)) delete e[k];
  if (Object.keys(e).length) EDIT[key] = e; else delete EDIT[key];
  store.set('edit', EDIT);
}
const applyEdits = () => { for (const k in EDIT) { const g = LIB.get(k); if (g && EDIT[k].name) { g.auto0 = g.auto0 || g.name; g.name = EDIT[k].name; } } };
const rebuild = () => { LIB = L.buildLibrary(APPS, USER.ov); applyEdits(); trackFirstSeen(); scheduleMeta(); };
// la lista ordenada se calcula una vez y vale mientras no cambien la biblioteca, los nombres corregidos o los ocultos (cada pantalla la pide varias veces)
let _gs = null, _gsLib = null, _gsKey = '';
const games = () => { const k = USER.hidden.join('\n') + '|' + JSON.stringify(EDIT); if (_gsLib !== LIB || _gsKey !== k) { _gs = L.visibleGames(LIB, USER); _gsLib = LIB; _gsKey = k; } return _gs.slice(); };
const cols = () => L.collections(LIB, USER);
const hostName = h => h?.name || h?.addr || h?.manual || 'Equipo';
const isPaired = h => h && h.pair === 'paired';
const enc = encodeURIComponent;
const gameHref = g => `#/game/${enc(g.key)}`;
const appNameOf = (uuid, id) => (APPS[uuid] || []).find(a => a.id === id)?.name || '';

let _hostsSaved = '';
function saveHosts() { const l = [...HOSTS.values()].map(h => ({ uuid: h.uuid, name: h.name, addr: h.addr || h.manual || h.local || null, pair: h.pair, mac: h.mac })), t = JSON.stringify(l); if (t !== _hostsSaved) { _hostsSaved = t; store.set('hosts', l); } }
function saveApps() { store.set('apps', APPS); }

function loadApps(uuid) {
  if (!NATIVE) return;
  try {
    const a = JSON.parse(NATIVE.apps(uuid) || '[]'); if (!Array.isArray(a)) return;
    if (JSON.stringify(a) === JSON.stringify(APPS[uuid])) return;   // la misma lista de antes (lo normal al abrir): nada que rehacer
    APPS[uuid] = a; rebuild(); saveApps(); repaint();
  } catch (e) { console.error(e); }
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

/* ================================================================ datos de los juegos (meta.js) y novedades */
/* La descripción, el año, los géneros, el desarrollador y las capturas se buscan en Steam/Wikipedia (meta.js) en segundo plano, de uno en uno y
 * con pausas (Wikipedia limita las peticiones), y se guardan en el móvil. Lo que llega alimenta las secciones del Inicio y la ficha de cada juego. */
let META = store.get('meta', {});
const META_OK_DAYS = 60, META_NONE_DAYS = 14;
/** Datos de un juego: los encontrados (META) con lo que el usuario haya corregido a mano encima (año, géneros). */
const metaOf = g => {
  const m0 = g && META[g.key], m = m0 && !m0.none ? m0 : null, e = editOf(g);
  if (!e || (!e.year && !e.genres)) return m;
  return { ...(m || { src: '', desc: '', shots: [], genres: [] }), ...(e.year ? { year: e.year } : {}), ...(e.genres ? { genres: e.genres } : {}) };
};
let metaSaveT = 0;
function saveMeta() { clearTimeout(metaSaveT); metaSaveT = setTimeout(() => store.set('meta', META), 800); }
let rmT = 0;
const repaintMeta = () => { clearTimeout(rmT); rmT = setTimeout(repaint, 1500); };   // los datos nuevos repintan, pero sin parpadear

let HTTP_ID = 0; const HTTP_WAIT = new Map();
/** Tienda de Google Play (solo la variante «play»: propinas): precios y agradecimiento. Sin tienda (APK de casa), STORE queda vacío y las propinas no se ofrecen. */
let STORE = { products: [] };
const canTip = () => { try { return NATIVE?.canTip ? !!NATIVE.canTip() : true; } catch { return true; } };       // sin parte nativa o sin el método (navegador): se enseña
const canUpdate = () => { try { return NATIVE?.canUpdate ? !!NATIVE.canUpdate() : true; } catch { return true; } };
try { if (NATIVE?.storeState) STORE = JSON.parse(NATIVE.storeState()) || STORE; } catch { /* sin tienda */ }
HANDLERS.store = d => { STORE = d || STORE; if (d && d.thanks) toast('¡Gracias por la propina!', 'heartF', 3200); };
HANDLERS.http = d => { const f = HTTP_WAIT.get(d.id); if (f) { HTTP_WAIT.delete(d.id); f(d); } };
/** GET a una web pública por la parte nativa (la web no puede por CORS). Nunca lanza: {status, text}. */
function nativeGet(url, via = 'http') {
  return new Promise(res => {
    if (NATIVE?.[via]) {
      const id = ++HTTP_ID, tm = setTimeout(() => { HTTP_WAIT.delete(id); res({ status: 0, text: 'timeout' }); }, 25000);
      HTTP_WAIT.set(id, d => { clearTimeout(tm); res({ status: d.status, text: d.text }); });
      NATIVE[via](id, url);
    } else res({ status: 0, text: 'sin parte nativa' });
  });
}
/** Consulta a la API de SteamGridDB con la clave del usuario: la añade la parte nativa, la web nunca la ve. */
const sgdbGet = path => nativeGet(path, 'sgdb');
const hasSgdbKey = () => { try { return !!NATIVE?.hasSgdbKey?.(); } catch { return false; } };
/** Logo del título de un juego → {src, ck}: el oficial de Steam; si no, el de SteamGridDB; si no, el de Wikipedia/Commons (ck = hay que comprobar si es oscuro). */
/* Imágenes de Steam, Wikipedia y SteamGridDB guardadas EN EL MÓVIL (ImgCache.java: /__img?u=…): se bajan una vez y luego salen del disco,
   sin conexión y sin volver a pedirlas. En el navegador (pruebas) se usan tal cual. */
const IMGC = (() => { try { return !!NATIVE?.imgCache?.(); } catch { return false; } })();
const xi = u => (IMGC && u && /^https:\/\//.test(u)) ? '/__img?u=' + encodeURIComponent(u) : (u || '');
/** Ajustes → «Logos de los títulos»: apagado, todos los juegos muestran su nombre en letras (salvo el logo que elijas a mano en «Editar datos»). */
const logosOn = () => store.get('logos', true) !== false;
function logoOf(g) {
  const m = metaOf(g), a = artOf(g), e = editOf(g);
  const r = e && e.logo === 'none' ? null : e && e.logo ? { src: e.logo, ck: true }
    : !logosOn() ? null
    : m && m.src === 'Steam' && m.logo ? { src: m.logo, ck: false }
    : a && a.logo ? { src: a.logo, ck: true }
    : m && m.logo ? { src: m.logo, ck: !!m.logoCk } : null;
  if (r) r.src = xi(r.src);
  if (r && r.ck && r.src in LOGO_INV) { r.inv = LOGO_INV[r.src]; r.ck = false; }   // ya comprobado: se pinta directamente bien (sin cambiar de color al cargar)
  return r;
}
/** <img> del logo de un juego (Inicio y ficha). Si hay que comprobar si es oscuro, no se enseña hasta saberlo (antes salía blanco y luego en color). */
const logoImg = (lg, alt, d) => lg ? `<img class="m-logo e-in${lg.inv ? ' inv' : ''}" style="--d:${d}" src="${esc(lg.src)}"${lg.ck ? ' data-ck="1"' : ''} alt="${esc(alt)}">` : '';
/** Logo → ¿hay que pasarlo a blanco? Solo los NEGROS o grises oscuros (sobre la portada oscura no se verían); un logo en color (rojo, azul…) se deja como es. */
let LOGO_INV = store.get('logoInv', {}) || {};
function logoCheck(img) {
  const src = img.getAttribute('src'), done = inv => {
    LOGO_INV[src] = inv; const k = Object.keys(LOGO_INV); if (k.length > 400) delete LOGO_INV[k[0]]; store.set('logoInv', LOGO_INV);
    img.classList.toggle('inv', !!inv); img.classList.add('ok');
  };
  const im = new Image(); im.crossOrigin = 'anonymous';
  im.onload = () => {
    try {
      const c = document.createElement('canvas'); c.width = c.height = 48; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(im, 0, 0, 48, 48);
      const d = x.getImageData(0, 0, 48, 48).data; let lum = 0, sat = 0, n = 0;
      for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 100) {
        const r = d[i] / 255, g = d[i + 1] / 255, b = d[i + 2] / 255, mx = Math.max(r, g, b), mn = Math.min(r, g, b);
        lum += r * .2126 + g * .7152 + b * .0722; sat += mx - mn; n++;
      }
      done(n > 20 && lum / n < .3 && sat / n < .18 ? 1 : 0);
    } catch { img.classList.add('ok'); /* sin permiso para leer la imagen: se deja como está */ }
  };
  im.onerror = () => img.classList.add('ok');
  im.src = src;
}
const HOST_LAST = {};
let WIKI_GAP = 350;   // ms entre peticiones a Wikipedia; sube solo si responde 429
/** Espacia las peticiones por servidor (Steam aguanta más; Wikipedia pide ir despacio y responde 429 si no). Servidores distintos van en paralelo. */
/* window.__RG_FAST solo lo pone el entorno de pruebas (tools/preview/mock.js) */
async function politeGet(url) {
  const h = new URL(url).host, wiki = /wikipedia/.test(h), gap = window.__RG_FAST ? 5 : wiki ? WIKI_GAP : 250, wait = Math.max(0, (HOST_LAST[h] || 0) + gap - Date.now());
  HOST_LAST[h] = Date.now() + wait;
  if (wait) await sleep(wait);
  const r = await nativeGet(url);
  if (r.status === 429 && wiki) WIKI_GAP = Math.min(3000, Math.round(WIKI_GAP * 1.6));   // me pasé de velocidad: más despacio la próxima vez
  return r;
}
const ENR = { queue: [], on: false, pausedUntil: 0 };
const META_VER = 3;   // 3 = póster vertical de Steam; captura y logo de Wikipedia (es+en) (los datos antiguos se mejoran solos: upgradeMeta + imgPass)
const wantMeta = g => { const m = META[g.key]; if (!m) return true; if (m.pin) return false;   // elegido a mano: no se vuelve a buscar
  if (!m.none && m.src && (m.lg || 'es') !== LANG && m.lgTried !== LANG) return true;   // otro idioma de la app: se vuelven a pedir los textos (una vez)
  const age = (Date.now() - (m.t || 0)) / 864e5; return m.none ? age > META_NONE_DAYS : age > META_OK_DAYS; };
/** Mejora los datos de versiones anteriores SIN red: los de Steam sacan su póster del propio ID; los de Wikipedia se marcan para pedir sus imágenes en lotes (imgPass). */
function upgradeMeta() {
  let ch = false;
  for (const m of Object.values(META)) {
    if (!m || m.none || (m.v || 1) >= META_VER) continue;
    ch = true;
    if (m.src === 'Steam') { const id = (String(m.url).match(/\/app\/(\d+)/) || [])[1]; if (id) m.poster = `https://cdn.cloudflare.steamstatic.com/steam/apps/${id}/library_600x900.jpg`; m.v = META_VER; }
    else if (/^Wikipedia/.test(m.src || '')) { const u = String(m.url).match(/^https:\/\/(\w+)\.wikipedia\.org\/wiki\/([^?#]+)/); if (u) { m.wl = u[1]; try { m.wt = decodeURIComponent(u[2]).replace(/_/g, ' '); } catch { m.v = META_VER; } m.needImg = 1; } else m.v = META_VER; }
    else m.v = META_VER;
  }
  if (ch) saveMeta();
}
/** Captura y logo de los juegos con artículo de Wikipedia, en lotes (~12 juegos por petición). Lo que se está viendo, primero. */
/* ---- imágenes de SteamGridDB (póster vertical SIN título, logo y panorámica) con la clave PROPIA del usuario (Ajustes → Clave de SteamGridDB).
   Sin clave no se hace nada y la app funciona igual (Steam y Wikipedia). Una vez por juego; se renueva cada 30 días. ---- */
let ART = store.get('art', null) || {};
const ART_OK_DAYS = 30, ART_NONE_DAYS = 3;
let artSaveT = 0;
const saveArt = () => { clearTimeout(artSaveT); artSaveT = setTimeout(() => store.set('art', ART), 800); };
const artOf = g => { const a = g && ART[g.key]; return a && !a.none ? a : null; };
let artBusy = false;
async function artPass() {
  if (artBusy || !NATIVE?.sgdb || !hasSgdbKey() || store.get('sgdbBad', 0)) return;
  const now = Date.now();
  const hot = new Set(typeof L.recentGames === 'function' ? L.recentGames(LIB, USER, 12).map(g => g.key) : []);
  const todo = games().filter(g => playable(g)).filter(g => { const a = ART[g.key]; if (!a) return true; if (a.pin) return false; if (!a.none && (a.v || 1) < 2) return true;   // v2: logo oficial en color (antes, el blanco)
      const age = (now - (a.t || 0)) / 864e5; return a.none ? age > ART_NONE_DAYS : age > ART_OK_DAYS; })
    .sort((a, b) => hot.has(b.key) - hot.has(a.key));
  if (!todo.length) return;   // nada nuevo: ni peticiones ni repintado
  artBusy = true;
  try {
    let stop = false, since = 0, got = 0;
    const worker = async () => {
      while (todo.length && !stop) {
        const g = todo.shift(), m = META[g.key], steam = m && m.src === 'Steam' ? (String(m.url).match(/\/app\/(\d+)/) || [])[1] : '';
        await sleep(window.__RG_FAST ? 5 : 150);
        try {
          const a = await RGMeta.sgdbLookup(g.name, steam, sgdbGet, metaOf(g)?.year || 0);
          ART[g.key] = a ? { ...a, t: Date.now() } : { none: 1, t: Date.now() };
          if (a) got++;
        } catch (e) {
          todo.unshift(g); stop = true;
          if (e instanceof RGMeta.KeyError) { store.set('sgdbBad', 1); toast('SteamGridDB no acepta tu clave. Revísala en Ajustes.', 'alert', 4200); }
          else if (e instanceof RGMeta.LimitError) setTimeout(artPass, 60000);   // límite o sin red: más tarde
          else console.error(e);
        }
        saveArt(); if (++since >= 6) { since = 0; if (got) repaintMeta(); }
      }
    };
    await Promise.all([worker(), worker(), worker()]);
    if (got) repaintMeta();   // solo si llegó algo que se vea
  } finally { artBusy = false; }
}
let imgBusy = false;
async function imgPass() {
  if (imgBusy || !NATIVE?.http) return;
  imgBusy = true;
  try {
    const hot = new Set(typeof L.recentGames === 'function' ? L.recentGames(LIB, USER, 12).map(g => g.key) : []);
    const pend = Object.entries(META).filter(([, m]) => m && !m.none && m.needImg && m.wt && m.wl).map(([key, m]) => ({ key, lang: m.wl, title: m.wt })).sort((a, b) => hot.has(b.key) - hot.has(a.key));
    if (pend.length) await RGMeta.fetchImages(pend, politeGet, map => {
      for (const k in map) {
        const m = META[k], r = map[k]; if (!m) continue;
        if (r.shot) { m.hero2 = r.shot; if (!(m.shots || []).length) m.shots = [{ t: r.shot, f: r.shot }]; }
        if (r.logo && m.src !== 'Steam') { m.logo = r.logo; m.logoCk = 1; }   // logo de Wikipedia/Commons: se comprueba si es oscuro (logoCheck)
      }
      saveMeta(); repaintMeta();
    });
    for (const it of pend) { const m = META[it.key]; if (m) { delete m.needImg; m.v = META_VER; } }   // revisado (con o sin imágenes)
    if (pend.length) { saveMeta(); repaintMeta(); }
  } catch (e) {
    if (e instanceof RGMeta.LimitError) { ENR.pausedUntil = Date.now() + 45000; setTimeout(imgPass, 46000); } else console.error(e);
  } finally { imgBusy = false; }
}
/** Pone juegos en la cola de datos (front = con prioridad, p. ej. el que se está viendo). */
function enrich(list, front) {
  const add = list.filter(g => g && wantMeta(g) && !['apps', 'minecraft'].includes(g.platform));
  if (!add.length) return;
  ENR.queue = front ? [...add, ...ENR.queue.filter(x => !add.some(a => a.key === x.key))] : [...ENR.queue, ...add.filter(g => !ENR.queue.some(x => x.key === g.key))];
  runEnrich();
}
/** Tres búsquedas a la vez (los juegos de PC van a Steam y los de consola a Wikipedia, cada servidor con su ritmo). */
async function runEnrich() {
  if (ENR.on || !NATIVE?.http) return;
  ENR.on = true; let sinceRepaint = 0, sinceImg = 0;
  const worker = async () => {
    while (ENR.queue.length) {
      const wait = ENR.pausedUntil - Date.now(); if (wait > 0) await sleep(wait);
      const g = ENR.queue.shift(); if (!g) break;
      try {
        const m = await RGMeta.lookup(g, politeGet), old = META[g.key];
        if (m) META[g.key] = { ...m, t: Date.now() };
        else if (old && !old.none) META[g.key] = { ...old, t: Date.now(), lgTried: LANG };   // al refrescar, un «no encontrado» no borra lo que ya había (y no se insiste con este idioma)
        else META[g.key] = { none: 1, t: Date.now() };
        saveMeta();
        if (m || ++sinceRepaint >= 8) { sinceRepaint = 0; repaintMeta(); }
        if (m && m.needImg && ++sinceImg >= 12) { sinceImg = 0; imgPass(); }   // las imágenes de Wikipedia salen por el camino, en lotes
      } catch (e) {
        if (e instanceof RGMeta.LimitError) { ENR.queue.unshift(g); ENR.pausedUntil = Date.now() + 45000; }   // límite o sin red: no es «no encontrado»; se reintenta
        else { console.error(e); META[g.key] = { none: 1, t: Date.now() }; }
      }
    }
  };
  await Promise.all([worker(), worker(), worker()]);
  ENR.on = false;
  imgPass();
  if (ENR.queue.length) runEnrich();   // algo entró justo al acabar
}
let schedT = 0;
/** Orden de los datos: lo que se ve primero (juego del día, en marcha, recientes, favoritos) y luego el resto. */
function scheduleMeta() {
  clearTimeout(schedT);
  schedT = setTimeout(() => {
    if (!NATIVE?.http || !LIB.size) return;
    upgradeMeta(); imgPass(); artPass();
    const gs = games();
    enrich([...gs].reverse(), false);
    const first = [typeof dailyPick === 'function' ? dailyPick() : null, ...gs.filter(isRunning), ...L.recentGames(LIB, USER, 12), ...gs.filter(g => USER.isFav(g.key))].filter(Boolean);
    enrich(first, true);
  }, 1500);
}

/* ---- primera vez que se ve cada juego («Recién llegados»). La primera carga no cuenta: todo lo que ya había es «antiguo». ---- */
let FIRST = store.get('first', null);
function trackFirstSeen() {
  if (!LIB.size) return;
  const init = FIRST === null; FIRST = FIRST || {};
  let ch = false;
  for (const k of LIB.keys()) if (!(k in FIRST)) { FIRST[k] = init ? 0 : Date.now(); ch = true; }
  if (ch) store.set('first', FIRST);
}

/* ================================================================ navegación: pestañas y pila de páginas (núcleo común) */
const TABS = [
  { id: 'home', label: tr('Inicio'), icon: 'home', root: '#/home' },
  { id: 'collections', label: tr('Colecciones'), icon: 'grid', root: '#/collections' },
  { id: 'hosts', label: tr('Equipos'), icon: 'monitor', root: '#/hosts' },
];
const TAB_ORDER = ['home', 'collections', 'hosts', 'search'];
const ROOTS = { home: '#/home', collections: '#/collections', hosts: '#/hosts', search: '#/search' };
const STACKS = { home: [], collections: [], hosts: [], search: [] };
const STACK_EL = $('#stack'), SHADE = $('#shade');
const EASE = 'cubic-bezier(.32,.72,0,1)';
let curTab = 'home', pendingTab = null, busy = Promise.resolve();
const topPage = (t = curTab) => STACKS[t][STACKS[t].length - 1];
const frame = () => new Promise(r => requestAnimationFrame(() => r()));
const settle = (p, ms) => Promise.race([p, sleep(ms)]);
const queueNav = fn => (busy = busy.then(fn).catch(e => console.error(e)));
const NO_DOCK = /^#\/(pick|edit|settings|streaming|widgets)\b/;   // el dock se esconde en Ajustes y sus páginas, como en RaspiMovie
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
/* «Atrás» (botón de arriba o gesto de Android) = página anterior DE LA PESTAÑA ACTUAL. El historial del navegador mezcla pestañas
 * (Inicio › Mix → Biblioteca → Inicio y «atrás»: lo anterior en el historial era Biblioteca), así que cada entrada lleva un número
 * y, al retroceder, se cambia el destino por la página anterior de la pestaña (o por Inicio, desde la raíz de otra pestaña). */
let navN = 0, navTop = 0;
try { if (history.state?.n == null) history.replaceState(Object.assign({}, history.state, { n: 0 }), ''); else navN = navTop = history.state.n; } catch (e) { }
window.addEventListener('hashchange', () => {
  if (afterPop) return;
  const s = history.state;
  if (s?.n == null) {   // entrada nueva (navegar hacia delante)
    navN = ++navTop;
    try { history.replaceState(Object.assign({}, s, { n: navN }), ''); } catch (e) { }
    return queueNav(onHash);
  }
  const back = s.n < navN; navN = s.n; navTop = Math.max(navTop, s.n);
  queueNav(() => {
    if (back && !pendingTab) {
      const st = STACKS[curTab];
      const want = st.length > 1 ? st[st.length - 2].hash : curTab !== 'home' ? (topPage('home')?.hash || ROOTS.home) : null;
      if (want && want !== location.hash) try { history.replaceState(history.state, '', want); } catch (e) { }
    }
    return onHash();
  });
});

/* ---- repintado sin parpadeos: en vez de sustituir todo el contenido de la página (imágenes que vuelven a cargar, animaciones que reinician, scroll que salta),
   se compara el HTML nuevo con el DOM y solo se tocan los nodos que cambiaron. Se usa al repintar la página visible (datos nuevos, equipos, colecciones). ---- */
const KEEP_CLASSES = new Set(['in', 'ok', 'bad', 'run', 'tinted', 'off', 'solid', 'moving', 'e-page']);   // las pone el código (animaciones, estado): el HTML nuevo no las trae
function syncAttrs(a, b) {
  for (const at of [...a.attributes]) if (!b.hasAttribute(at.name) && !(at.name === 'class')) a.removeAttribute(at.name);
  for (const at of b.attributes) {
    if (at.name === 'class') {
      const keep = [...a.classList].filter(c => KEEP_CLASSES.has(c)), want = at.value.split(/\s+/).filter(Boolean);
      const next = [...new Set([...want, ...keep])].join(' ');
      if (a.getAttribute('class') !== next) a.setAttribute('class', next);
    } else if (a.getAttribute(at.name) !== at.value) a.setAttribute(at.name, at.value);
  }
  if (!b.hasAttribute('class') && a.hasAttribute('class')) { const keep = [...a.classList].filter(c => KEEP_CLASSES.has(c)).join(' '); if (keep) a.setAttribute('class', keep); else a.removeAttribute('class'); }
}
function patchNode(a, b) {
  if (a.nodeType !== b.nodeType || a.nodeName !== b.nodeName) return false;
  if (a.nodeType === 3 || a.nodeType === 8) { if (a.nodeValue !== b.nodeValue) a.nodeValue = b.nodeValue; return true; }
  if (a.nodeType !== 1) return false;
  syncAttrs(a, b);
  if (a.nodeName === 'IMG' || a.nodeName === 'INPUT') return true;   // sin hijos: solo los atributos
  patchChildren(a, b);
  return true;
}
/** Clave de un nodo para emparejarlo entre el DOM actual y el nuevo (data-sec en las secciones del Inicio, id): si aparece o desaparece una sección,
    las demás se conservan en vez de sustituirse por posición. Sin clave: por orden entre los que no la tienen. */
const keyOf = n => n.nodeType === 1 ? (n.getAttribute('data-sec') || n.id || '') : '';
function patchChildren(a, b) {
  const old = [...a.childNodes], neu = [...b.childNodes], byKey = new Map();
  for (const o of old) { const k = keyOf(o); if (k) byKey.set(k, o); }
  let oi = 0;
  const nextPlain = () => { while (oi < old.length && keyOf(old[oi])) oi++; return old[oi++]; };
  const result = [];
  for (const y of neu) {
    const k = keyOf(y);
    let x = k ? byKey.get(k) : nextPlain();
    if (x && byKey.delete && k) byKey.delete(k);
    if (x && patchNode(x, y)) result.push(x); else result.push(y);
  }
  result.forEach((n, i) => { if (a.childNodes[i] !== n) a.insertBefore(n, a.childNodes[i] || null); });
  while (a.childNodes.length > result.length) a.lastChild.remove();
}
function morphInto(el, html) { const tmp = document.createElement('div'); tmp.innerHTML = html; if (window.RGI18n) RGI18n.tree(tmp); patchChildren(el, tmp); }   // el HTML nuevo ya en el idioma elegido: así el repintado no ve «cambios» inexistentes
const NAT_HTML = Object.getOwnPropertyDescriptor(Element.prototype, 'innerHTML');

function makePage(hash, tab) {
  const el = document.createElement('section');
  el.className = 'page off';
  el.innerHTML = '<header class="pnav"><div class="nav-left"></div><div class="nav-title"></div><div class="nav-right"></div></header><div class="pbody"></div>';
  const pg = { hash, tab, el, nav: el.firstElementChild, body: el.lastElementChild, title: '', scroll: 0, lastY: 0, _actions: {} };
  el._pg = pg; pg.body._page = pg;
  Object.defineProperty(pg.body, 'innerHTML', { configurable: true, get() { return NAT_HTML.get.call(this); }, set(v) {
    // repintado con lo mismo que ya hay (volver a la app, un equipo que contesta igual…): no se toca nada
    if (pg._morph && this.firstChild) { if (pg._html === v) return; morphInto(this, v); } else NAT_HTML.set.call(this, v);
    pg._html = v;
  } });
  el.addEventListener('scroll', () => { if (!pg.tick) { pg.tick = true; requestAnimationFrame(() => { pg.tick = false; onPageScroll(pg); }); } }, { passive: true });
  STACK_EL.appendChild(el);
  return pg;
}
const VIEWS = () => ({ home: vHome, collections: vCollections, collection: vCollection, pick: vPick, hosts: vHosts, host: vHost, game: vGame, edit: vEdit, search: vSearch, settings: vSettings, streaming: vStreaming, widgets: vWidgets, genre: vGenre, decade: vDecade, list: vList });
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
  pg._morph = true;   // repintar por diferencias: nada parpadea ni salta
  return renderPage(pg).then(() => { pg._morph = false; pg.el.scrollTop = y; }, e => { pg._morph = false; throw e; });
}
/** Los datos cambiaron (equipos, juegos, colecciones): se repinta la página visible; las demás, al volver a ellas. */
let repaintT = 0;
let BOOTING = false;   // durante el arranque, los equipos y juegos guardados se cargan antes de pintar: no hace falta repintar después
function repaint() {
  clearTimeout(repaintT); if (BOOTING) return;
  repaintT = setTimeout(() => {
    for (const pg of Object.values(STACKS).flat()) { if (!pg.el.isConnected) continue; if (pg === topPage()) refreshPage(pg); else pg.stale = true; }
    if (typeof gameAccent === 'function' && accentKey() === 'juego') gameAccent();   // «Según el juego»: empieza o acaba un juego → cambian los colores
    if (typeof widgetsPush === 'function') widgetsPush();   // los widgets de la pantalla de inicio, al día con lo que cambió
    if (typeof syncRunMini === 'function') syncRunMini();   // la cápsula «En juego» de todas las páginas
  }, 120);
}

function anim(el, kf, o = {}) { return el.animate(kf, Object.assign({ duration: 440, easing: EASE, fill: 'both' }, o)); }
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
    // cambio de pestaña: corto y con poco recorrido (antes 400 ms y un 24 %: la página tardaba en «llegar» aunque el dock ya hubiera cambiado)
    to.el.style.zIndex = 3; from.el.style.zIndex = 2;
    // (2026-12-16) más suave y visible, pero sin esperas: la página ya está pintada cuando empieza; la nueva entra deslizándose con
    // un leve zoom y la anterior se aparta y se apaga algo antes, para que no se mezclen las dos
    runs.push(anim(to.el, [{ transform: `translate3d(${dir * 16}%,0,0) scale(.97)`, opacity: 0 }, { transform: 'translate3d(0,0,0) scale(1)', opacity: 1 }], { duration: 420, easing: 'cubic-bezier(.22,.8,.24,1)' }));
    runs.push(anim(from.el, [{ transform: 'translate3d(0,0,0) scale(1)', opacity: 1 }, { transform: `translate3d(${-dir * 12}%,0,0) scale(.97)`, opacity: 0 }], { duration: 340, easing: 'cubic-bezier(.4,0,.6,1)' }));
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
  pg.el.classList.add('fresh');   // solo las páginas nuevas de la pila hacen la entrada escalonada (escena.css)
  setTimeout(() => pg.el.classList.remove('fresh'), 700);
  await settle(renderPage(pg), 140);
  await transition(from, pg, 'push');
  onPageScroll(pg, true);
}
async function popTo(i) {
  const st = STACKS[curTab]; if (i < 0 || i >= st.length - 1) return;
  const from = st[st.length - 1], to = st[i];
  st.splice(i + 1).forEach(p => { if (p !== from) destroyPage(p); });
  if (to.stale) await settle(renderPage(to), 120);
  await transition(from, to, 'pop');
  (window.requestIdleCallback || setTimeout)(() => destroyPage(from), { timeout: 1000 });
  onPageScroll(to, true);
}
/** Deja preparada (oculta) la página de Colecciones en un rato libre tras arrancar: la primera vez que se toca, entra a la vez
 * que el dock, sin esperar a pintarse. (Equipos no: busca equipos en la red.) */
function prewarmTabs() {
  const idle = window.requestIdleCallback || (f => setTimeout(f, 300));
  for (const t of ['collections']) {
    if (curTab === t) continue;
    idle(() => { if (STACKS[t].length) return; const pg = makePage(ROOTS[t], t); STACKS[t].push(pg); renderPage(pg).catch(() => {}); }, { timeout: 3000 });
  }
}
async function showTab(tab, h) {
  const from = topPage(), dir = TAB_ORDER.indexOf(tab) >= TAB_ORDER.indexOf(curTab) ? 1 : -1;
  curTab = tab; setTab(tab);
  const st = STACKS[tab];
  let to = st.find(p => p.hash === h);
  if (to) { st.splice(st.indexOf(to) + 1).forEach(destroyPage); if (to.stale) await settle(renderPage(to), 90); }
  else { to = makePage(h, tab); st.push(to); await settle(renderPage(to), 90); }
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

/** «Foto de perfil»: abre la cuenta/ajustes (como en RaspiMovie y RaspiMusic). */
const avatarBtn = () => `<button class="avatar" data-account aria-label="${tr('Ajustes')}">${I('gear')}</button>`;
function setHeader(view, title, { right = avatarBtn() } = {}) {
  const pg = view._page; pg.title = title;
  const st = STACKS[pg.tab], i = st.indexOf(pg), prev = i > 0 ? st[i - 1] : null;
  pg.nav.querySelector('.nav-title').textContent = title;
  pg.nav.querySelector('.nav-left').innerHTML = prev ? `<button class="nav-back" data-back>${I('chevL')}<span>${esc(prev.title || tr('Atrás'))}</span></button>` : '';
  pg.nav.querySelector('.nav-right').innerHTML = right;
  if (pg === topPage()) document.title = !title || title === tr('Inicio') ? APP : `${title} · ${APP}`;
}
function dockMin(on) { const d = $('#dock'); if (d.classList.contains('min') === on) return; d.classList.toggle('min', on); }
function onPageScroll(pg, reset) {
  if (pg.el.classList.contains('off')) return;   // oculta (otra pestaña o página detrás): no hay geometría válida
  if (reset && pg === topPage()) syncNoDock(pg.hash);
  const el = pg.el, y = el.scrollTop;
  // El título pequeño de la barra solo sale cuando el título grande ya pasó por debajo de la barra, y nunca arriba del todo. Se mide en vivo
  // (no con medidas guardadas: si se tomaban con la página oculta quedaban en 0 y la barra salía sólida con el scroll en 0).
  // el primer título VISIBLE (en la ficha, si carga el logo, el texto está oculto y medía 0: la barra salía sólida nada más bajar)
  const t = [...pg.body.querySelectorAll('.lt h1, .e-title, .d-title, .col-t, .d-hero .m-logo.ok, .d-hero .d-tags')].find(e => e.getClientRects().length);
  let solid = y > 2;
  if (solid && t) solid = t.getBoundingClientRect().bottom < pg.nav.getBoundingClientRect().bottom + 2;
  else if (solid) solid = y > 4;
  if (solid !== pg._solid) { pg._solid = solid; pg.nav.classList.toggle('solid', solid); }
  if (pg !== topPage()) return;
  if (reset === true) { dockMin(false); pg.lastY = y; return; }
  if (y > 160 && y > pg.lastY + 6) dockMin(true);
  else if (y < pg.lastY - 6 || y < 60) dockMin(false);
  pg.lastY = y;
}
const wireActions = (view, h) => { view._page._actions = h; };
const lt = (title, sub = '') => `<div class="lt"><h1>${esc(title)}</h1></div>${sub ? `<div class="lt-sub">${sub}</div>` : ''}`;
const eHead = (title, more = '', eyebrow = '') => `<div class="e-head">${eyebrow ? `<span class="e-eyebrow">${esc(eyebrow)}</span>` : ''}<div class="e-head-row"><h2>${esc(title)}</h2>${more}</div></div>`;

/* toques dentro de las páginas: atrás y botones con data-a de la vista */
STACK_EL.addEventListener('click', e => {
  if (e.target.closest('[data-back]')) { haptic(); return history.back(); }
  if (e.target.closest('[data-account]')) { haptic(); return accountSheet(); }
  const b = e.target.closest('[data-a]');
  if (b) { const fn = b.closest('.page')?._pg?._actions?.[b.dataset.a]; if (fn) { e.preventDefault(); haptic(); fn(b); } return; }
  if (e.target.closest('a[href^="#/"]')) haptic();
});

/* ================================================================ piezas de juego */
const rankHost = h => !h ? 9 : h.state === 'online' ? 0 : h.state === 'unknown' ? 1 : 2;
function bestSource(g) {
  return g.sources.map(s => ({ s, h: HOSTS.get(s.uuid) })).sort((a, b) => rankHost(a.h) - rankHost(b.h))[0] || null;
}
/** Carátula del juego. Por defecto dos capas: su copia atenuada rellenando la tarjeta y la carátula a todo el ancho encima (no se recorta por los lados).
    plain = una sola imagen que rellena su hueco (miniaturas, portada del Inicio…). */
/** Imagen de portada de un juego: el póster VERTICAL oficial de Steam si lo hay (con la carátula del equipo como respaldo si no carga) o, si no, la carátula del equipo. */
function coverSrc(g) {
  const b = bestSource(g), host = b ? `/__cover/${enc(b.s.uuid)}/${b.s.id}` : '', m = metaOf(g), a = artOf(g), e = editOf(g);
  const poster = xi((e && e.poster && e.poster.u) || (m && m.poster) || (a && (a.poster || a.nl)) || '');
  const u = poster || host;
  return { u, alt: poster && host ? ` data-alt="${host}"` : '' };
}
function cover(g, plain) {
  const { u, alt } = coverSrc(g); if (!u) return '';
  return plain ? `<img class="cv" src="${u}"${alt} alt="" loading="lazy" decoding="async">` : `<img class="cv-bg" src="${u}"${alt} alt="" loading="lazy" decoding="async"><img class="cv" src="${u}"${alt} alt="" loading="lazy" decoding="async">`;
}
/** Fondo de la portada de un juego (Inicio y ficha), pensado para móvil en VERTICAL. Capas, de abajo arriba:
    - respaldo: la imagen apaisada (panorámica de Steam o captura de Wikipedia) entera arriba y su copia desenfocada detrás, o la carátula del equipo;
    - encima, si es de Steam: su póster vertical oficial a pantalla completa (ya lleva el logo del juego: al cargar, se quita el título duplicado, ver .poster).
    Devuelve {html, cls}: cls = ' nocap' si solo hay la carátula del equipo. */
function heroMedia(g) {
  const m = metaOf(g), a = artOf(g), land = xi((m && (m.hero || m.hero2)) || (a && a.hero) || ''), c = coverSrc(g);
  let html = '';
  if (land) html = `<img class="hb" src="${esc(land)}" alt="" decoding="async"><img class="hf land" src="${esc(land)}"${m.hero && m.hero2 && m.hero2 !== m.hero ? ` data-alt="${esc(xi(m.hero2))}"` : ''} alt="" decoding="async">`;
  else html = heroCover(g);
  // póster vertical SIN título (SteamGridDB): el logo/título del juego va encima. Si no, el de Steam (ya lleva el título: al cargar se quita el duplicado).
  const ep = editOf(g)?.poster;
  if (ep && ep.u) html += `<img class="hp${ep.nl ? ' nl' : ''}" src="${esc(xi(ep.u))}" alt="" decoding="async">`;   // la portada elegida a mano
  else if (a && a.nl) html += `<img class="hp nl" src="${esc(xi(a.nl))}" alt="" decoding="async">`;
  else if (m && m.poster) html += `<img class="hp" src="${esc(xi(m.poster.replace('library_600x900', 'library_600x900_2x')))}" data-alt="${esc(xi(m.poster))}" alt="" decoding="async">`;
  return { html, cls: land ? '' : ' nocap' };
}
/** Fondo de la portada (Inicio y ficha) cuando el juego no tiene imagen panorámica: su carátula sin recortar, a todo el ancho y desde arriba del todo,
    sobre una copia suya desenfocada que rellena el resto (así valen carátulas cuadradas, apaisadas o altas, sin franjas negras). */
function heroCover(g) {
  const { u, alt } = coverSrc(g); if (!u) return '';
  return `<img class="hb" src="${u}"${alt} alt="" decoding="async"><img class="hf" src="${u}"${alt} alt="" decoding="async">`;
}
const art = (g, inner = '') => { const c = L.platformOf(g.platform).c; return `<span class="g-art" style="--ga:${c[0]};--gb:${c[1]}" data-i="${esc(L.initials(g.name))}">${cover(g)}${inner}</span>`; };
const isRunning = g => g.sources.some(s => { const h = HOSTS.get(s.uuid); return h && h.running && h.running === s.id; });
const gameCard = g => `<a class="g-card" href="${gameHref(g)}" data-k="${esc(g.key)}">${art(g, (isRunning(g) ? '<i class="g-run">En juego</i>' : '') + (USER.isFav(g.key) ? `<i class="g-fav">${I('heart')}</i>` : ''))}<b>${esc(g.name)}</b><em>${esc(g.sub || L.platformOf(g.platform).name)}</em></a>`;
const gameRow = (list, cls = 'g-grid') => `<div class="${cls}">${list.map(gameCard).join('')}</div>`;
const emptyBox = (icon, title, text, btn = '') => `<div class="empty">${I(icon)}<b>${esc(title)}</b><p>${esc(text)}</p>${btn}</div>`;

/* ================================================================ vistas (Inicio, colecciones: views.js · ficha del juego y jugar: game.js · ajustes: settings.js) */
function newCollectionDialog(then) {
  promptDialog('Nueva colección', 'Ponle un nombre, por ejemplo «Con amigos» o «Pendientes».', '', 'Crear', name => {
    const id = USER.newCollection(name);
    if (!id) return toast('Escribe un nombre', 'alert');
    repaint();
    if (then) then(id); else { toast('Colección creada', 'check'); go(`#/collection/${enc(id)}`); }
  });
}

function vPick(id, _b, view) {
  const col = USER.col(id);
  if (!col) { setHeader(view, ''); view.innerHTML = emptyBox('folder', 'Esa colección ya no existe', ''); return; }
  setHeader(view, col.name, { right: `<button class="linkbtn" data-back style="padding:0 12px;height:44px;font-weight:600;color:var(--tint)">Hecho</button>` });
  view.innerHTML = `<div class="lt"><h1>Elegir juegos</h1></div><div class="searchfield">${I('search')}<input id="pk-q" type="search" placeholder="Buscar juegos" autocomplete="off" autocapitalize="none" spellcheck="false"></div><div id="pk-list"></div>`;
  const draw = () => {
    const q = $('#pk-q').value, list = q ? L.search(games(), q) : games();
    $('#pk-list').innerHTML = list.map(g => { const c = L.platformOf(g.platform).c; return `<button class="pk-row${USER.inCollection(id, g.key) ? ' on' : ''}" data-k="${esc(g.key)}"><span class="pk-th" style="--ga:${c[0]};--gb:${c[1]}">${cover(g, true)}</span><span class="pk-tx"><b>${esc(g.name)}</b><em>${esc(g.sub || L.platformOf(g.platform).name)}</em></span><span class="selck">${I('check')}</span></button>`; }).join('') || emptyBox('search', 'Sin resultados', 'Prueba con otro nombre.');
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
  setHeader(view, tr('Equipos'));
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

/* ---- búsqueda ---- */
/** Buscar sin nada escrito: en vez de una pantalla vacía, lo último que has jugado y tus consolas, a un toque. */
function searchStart() {
  const rec = L.recentGames(LIB, USER, 6), cons = cols().filter(c => c.kind === 'auto');
  if (!rec.length && cons.length < 2) return emptyBox('search', 'Busca entre tus juegos', 'Por título o por consola: «zelda», «ps2», «switch»…');
  return (rec.length ? `<div class="section-h"><h2>Seguir jugando</h2></div>${gameRow(rec)}` : '') +
    (cons.length >= 2 ? `<div class="section-h"><h2>Por consola</h2></div><div class="hscroll con-row">${cons.map(consoleChip).join('')}</div>` : '');
}
function vSearch(_a, _b, view) {
  setHeader(view, tr('Buscar'));
  view.innerHTML = `<div class="lt"><h1>${tr('Buscar')}</h1></div><div class="searchfield">${I('search')}<input id="sq" type="search" placeholder="Juegos, consolas…" autocomplete="off" autocapitalize="none" spellcheck="false" enterkeyhint="search" value="${esc(view._page.q || '')}"></div><div id="sr"></div>`;
  const draw = () => {
    const q = $('#sq').value.trim(); view._page.q = q;
    const list = q ? L.search(games(), q) : [];
    $('#sr').innerHTML = !q ? searchStart() : list.length ? gameRow(list) : emptyBox('search', 'Sin resultados', `No hay nada que coincida con «${q}».`);
  };
  view._page.refresh = draw;
  $('#sq').addEventListener('input', draw);
  draw();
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
function closeConnect() { connectEl?.remove(); connectEl = null; setTimeout(() => tour(), 1400); }   // tras añadir el primer equipo: el tutorial de bienvenida

/* ================================================================ arranque */
function wire() {
  renderNav();
  if (typeof wireRunMini === 'function') wireRunMini();   // cápsula «En juego» (views.js)
  document.addEventListener('keydown', e => {
    if (e.target.closest('input, textarea, select') || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === 'Escape' && overlays.length) history.back();
    else if (e.key === '/') { e.preventDefault(); switchTab('search'); }
  });
  window.visualViewport?.addEventListener('resize', () => { $('#dock').style.display = visualViewport.height < innerHeight * .75 ? 'none' : ''; });
  addEventListener('resize', () => setTab(curTab));
  // una carátula que no carga (equipo apagado, juego sin imagen) nunca deja un hueco roto: se ve el degradado con las iniciales
  document.addEventListener('error', e => {
    const t = e.target; if (!t || t.tagName !== 'IMG') return;
    if (t.dataset.alt && !t.dataset.tried) { t.dataset.tried = '1'; t.src = t.dataset.alt; return; }   // imagen alternativa (p. ej. captura si no hay portada panorámica)
    t.classList.add('bad');
  }, true);
  document.addEventListener('load', e => { const t = e.target; if (t && t.classList && t.classList.contains('m-logo')) { if (t.dataset.ck) logoCheck(t); else t.classList.add('ok'); } else if (t && t.classList && t.classList.contains('hp')) { t.classList.add('ok'); if (!t.classList.contains('nl')) t.closest('.m-hero')?.classList.add('poster'); } }, true);   // el logo del juego sustituye al título; el póster ya lleva el suyo
  window.__openLink = h => { try { if (typeof h === 'string' && h.startsWith('#/') && h.length < 400) go(h); } catch { /* */ } };   // los widgets abren una ficha por aquí
  document.addEventListener('touchstart', () => {}, { passive: true });
  document.addEventListener('dragstart', e => e.preventDefault());
}
function boot() {
  rebuild();
  wire();
  const h = location.hash || '#/home';
  curTab = ['home', 'collections', 'hosts', 'search'].find(t => ROOTS[t] === h || h.startsWith(ROOTS[t] + '/')) || 'home';
  setTab(curTab);
  queueNav(async () => { const pg = makePage(h, curTab); STACKS[curTab].push(pg); pg.el.classList.remove('off'); syncNoDock(h); await renderPage(pg); NATIVE?.reveal?.(); prewarmTabs(); });
  if (NATIVE) {
    BOOTING = true;
    try { const arr = JSON.parse(NATIVE.hosts() || '[]'); if (arr.length) onHosts(arr); } catch (e) { console.error(e); }
    for (const u of Object.keys(APPS)) if (HOSTS.has(u)) loadApps(u);   // al momento con la caché de Moonlight; se refresca cuando el equipo responda
    BOOTING = false;
    if (typeof syncRunMini === 'function') queueNav(syncRunMini);
  }
  setTimeout(() => { if (!connectEl) tour(); }, 2600);   // la primera vez, el tutorial de bienvenida
  // sin equipos guardados y el servicio sin ninguno: pantalla de conexión
  setTimeout(() => { if (!HOSTS.size && !connectEl) showConnect(); }, NATIVE ? 1600 : 400);
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
