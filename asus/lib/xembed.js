'use strict';
/**
 * Juego DENTRO de la ventana de RaspiGames (Linux sobre X11/XWayland).
 *
 * Los juegos de Windows del catálogo de Wolf (Comecocos, Minijuegos de El Planeta del Tesoro…) corren en un escritorio virtual de Wine
 * (`explorer /desktop=<id>,640x480`), que es una ventana X11 de primer nivel. Aquí se busca esa ventana y se convierte en hija de la de
 * RaspiGames (XReparentWindow), centrada en la zona de debajo de la barra del juego: igual que en Windows (desktop/lib/embed.js) con la
 * ventana de moonlight-qt. Sin ventana propia ya no hay gestor de ventanas (Hyprland) que la teselee ni la deje en una esquina.
 *
 * libX11 con koffi (binarios ya compilados). Si la ventana de RaspiGames no es X11 (Wayland nativo) o no hay libX11, `create()` da null
 * y se queda el centrado por Hyprland (lib/hypr.js).
 */

/** ¿El título es el del escritorio virtual de Wine de este juego? Wine pone «<escritorio> - Wine Desktop». */
function isWineDesktop(title, name) {
  const t = String(title || '').toLowerCase(), n = String(name || '').toLowerCase();
  return !!n && t.startsWith(n) && /wine desktop/.test(t.slice(n.length));
}

/** gamescope anidado como cliente X11 pone su nombre de ventana. */
function isGamescope(title) { return /^gamescope/i.test(String(title || '')); }

/** Esquina (relativa a la ventana padre) para centrar gw×gh en la zona rect {x,y,w,h}; nunca sale por arriba/izquierda de la zona. */
function place(rect, gw, gh) {
  return { x: Math.round(rect.x + Math.max(0, (rect.w - gw) / 2)), y: Math.round(rect.y + Math.max(0, (rect.h - gh) / 2)) };
}

let X = null;
function api() {
  if (X) return X;
  const koffi = require('koffi');
  const lib = koffi.load('libX11.so.6');
  const ErrHandler = koffi.proto('int XErrHandler(void *d, void *ev)');
  X = {
    koffi,
    XOpenDisplay: lib.func('void *XOpenDisplay(const char *name)'),
    XCloseDisplay: lib.func('int XCloseDisplay(void *d)'),
    XDefaultRootWindow: lib.func('unsigned long XDefaultRootWindow(void *d)'),
    XQueryTree: lib.func('int XQueryTree(void *d, unsigned long w, _Out_ unsigned long *root, _Out_ unsigned long *parent, _Out_ void **children, _Out_ unsigned int *n)'),
    XFree: lib.func('int XFree(void *p)'),
    XInternAtom: lib.func('unsigned long XInternAtom(void *d, const char *name, int only)'),
    XGetWindowProperty: lib.func('int XGetWindowProperty(void *d, unsigned long w, unsigned long prop, long off, long len, int del, unsigned long req, _Out_ unsigned long *type, _Out_ int *fmt, _Out_ unsigned long *n, _Out_ unsigned long *after, _Out_ void **data)'),
    XReparentWindow: lib.func('int XReparentWindow(void *d, unsigned long w, unsigned long parent, int x, int y)'),
    XMoveWindow: lib.func('int XMoveWindow(void *d, unsigned long w, int x, int y)'),
    XMoveResizeWindow: lib.func('int XMoveResizeWindow(void *d, unsigned long w, int x, int y, unsigned int w2, unsigned int h)'),
    XMapRaised: lib.func('int XMapRaised(void *d, unsigned long w)'),
    XSetInputFocus: lib.func('int XSetInputFocus(void *d, unsigned long w, int revert, unsigned long time)'),
    XGetGeometry: lib.func('int XGetGeometry(void *d, unsigned long w, _Out_ unsigned long *root, _Out_ int *x, _Out_ int *y, _Out_ unsigned int *w2, _Out_ unsigned int *h, _Out_ unsigned int *b, _Out_ unsigned int *depth)'),
    XSync: lib.func('int XSync(void *d, int discard)'),
    XSetErrorHandler: lib.func('void *XSetErrorHandler(XErrHandler *h)'),
    handler: koffi.register(() => 0, koffi.pointer(ErrHandler)),   // un error X (ventana ya cerrada…) no debe matar a Electron (el de Xlib hace exit())
  };
  return X;
}

class Conn {
  constructor() {
    const x = api();
    this.x = x;
    x.XSetErrorHandler(x.handler);
    this.d = x.XOpenDisplay(null);
    if (!this.d) throw new Error('no hay servidor X (DISPLAY)');
    this.root = Number(x.XDefaultRootWindow(this.d));
    this.NAME = x.XInternAtom(this.d, '_NET_WM_NAME', 0);
    this.UTF8 = x.XInternAtom(this.d, 'UTF8_STRING', 0);
  }
  close() { try { this.x.XCloseDisplay(this.d); } catch { /* */ } this.d = null; }
  children(w) {
    const { x } = this, r = [0], p = [0], kids = [null], n = [0];
    if (!x.XQueryTree(this.d, w, r, p, kids, n) || !kids[0]) return [];
    const list = n[0] ? x.koffi.decode(kids[0], 'unsigned long', n[0]).map(Number) : [];
    x.XFree(kids[0]);
    return list;
  }
  title(w) {
    const { x } = this, t = [0], f = [0], n = [0], a = [0], data = [null];
    x.XGetWindowProperty(this.d, w, this.NAME, 0, 256, 0, this.UTF8, t, f, n, a, data);
    if (!data[0]) return '';
    let s = '';
    if (n[0]) s = Buffer.from(x.koffi.decode(data[0], 'uint8_t', n[0])).toString('utf8');
    x.XFree(data[0]);
    return s;
  }
  geometry(w) {
    const { x } = this, r = [0], px = [0], py = [0], pw = [0], ph = [0], b = [0], dp = [0];
    return x.XGetGeometry(this.d, w, r, px, py, pw, ph, b, dp) ? { x: px[0], y: py[0], w: pw[0], h: ph[0] } : null;
  }
}

/**
 * Mete en `parentXid` (la ventana X de RaspiGames) el escritorio virtual de Wine llamado `name`, en cuanto aparezca, y lo mantiene
 * centrado en rect() = {x, y, w, h} (px, relativo al área cliente). Devuelve null si no se puede (no es X11, falta libX11…).
 *  gamescope: el juego va dentro de gamescope (se busca su ventana y se estira a la zona).  alive() → ¿sigue el juego?  onFirst() al meterlo · onGone() al cerrarse el juego · log(msg)
 * Devuelve {stop, relayout, focus, count}.
 */
function create({ parentXid, name, rect, alive, gamescope = false, pgid = 0, onFirst = () => {}, onGone = () => {}, log = () => {}, every = 400 }) {
  let c;
  try {
    c = new Conn();
    if (!parentXid || !c.children(c.root).includes(Number(parentXid))) { c.close(); return null; }   // no es una ventana X11 de primer nivel
  } catch (e) { log('xembed no disponible: ' + (e.message || e)); try { c && c.close(); } catch { /* */ } return null; }
  const parent = Number(parentXid);
  let child = 0, stopped = false, idle = 0, last = '', seenTick = 0;
  // gamescope se estira a la zona (él ya centra y amplía el juego dentro); el escritorio virtual de Wine mantiene su tamaño y se centra
  const layout = (force) => {
    if (!child) return;
    const r = rect();
    if (gamescope) {
      const key = `${r.x},${r.y},${r.w},${r.h}`;
      if (!force && key === last) return;
      last = key; c.x.XMoveResizeWindow(c.d, child, r.x, r.y, Math.max(1, r.w), Math.max(1, r.h)); c.x.XMapRaised(c.d, child); c.x.XSync(c.d, 0);
      return;
    }
    const g = c.geometry(child); if (!g) return;
    const p = place(r, g.w, g.h), key = `${p.x},${p.y},${g.w},${g.h}`;
    if (!force && key === last) return;
    last = key; c.x.XMoveWindow(c.d, child, p.x, p.y); c.x.XMapRaised(c.d, child); c.x.XSync(c.d, 0);
  };
  const stop = () => { if (stopped) return; stopped = true; clearInterval(timer); c.close(); };
  const tick = () => {
    if (stopped) return;
    try {
      if (!child) {
        const tops = c.children(c.root).filter(k => k !== parent);
        const w = tops.find(k => (gamescope ? isGamescope(c.title(k)) : isWineDesktop(c.title(k), name)));
        if (!w) {
          if (++seenTick % 25 === 0) log('buscando la ventana del juego; ventanas X: ' + tops.map(k => c.title(k)).filter(Boolean).join(' | ').slice(0, 300));
          if (!alive() && ++idle > 150) { stop(); onGone(); }   // el juego murió sin llegar a abrir ventana
          return;
        }
        const p = gamescope ? rect() : place(rect(), 640, 480);
        c.x.XReparentWindow(c.d, w, parent, p.x, p.y); c.x.XSync(c.d, 0);
        child = w; last = ''; log(`dentro de la ventana: 0x${w.toString(16)} → 0x${parent.toString(16)}`);
        layout(true); focus(); onFirst();
        return;
      }
      if (!c.children(parent).includes(child)) { stop(); onGone(); return; }   // se cerró el juego
      layout(false);
    } catch (e) { log('xembed: ' + (e.message || e)); }
  };
  const focus = () => { if (child && !stopped) { c.x.XSetInputFocus(c.d, child, 2, 0); c.x.XSync(c.d, 0); } };   // 2 = RevertToParent, 0 = CurrentTime
  const timer = setInterval(tick, every);
  tick();
  return { stop, relayout: () => { try { layout(true); } catch { /* */ } }, focus: () => { try { focus(); } catch { /* */ } }, count: () => (child ? 1 : 0) };
}

/** ¿La ventana X `xid` existe como ventana de primer nivel de este servidor X (= RaspiGames corre sobre X11/XWayland)? */
function supported(xid) {
  let c = null;
  try { c = new Conn(); return !!xid && c.children(c.root).includes(Number(xid)); } catch { return false; } finally { try { c && c.close(); } catch { /* */ } }
}

module.exports = { supported, isWineDesktop, isGamescope, place, create };
