'use strict';
/**
 * Stream DENTRO de la ventana de RaspiGames (solo Windows).
 *
 * moonlight-qt abre su propia ventana (primero la de «Conectando…» de Qt y luego la del vídeo, de SDL). Aquí se buscan las ventanas
 * de su proceso y se convierten en hijas de la ventana de RaspiGames (SetParent + estilo WS_CHILD, sin marco), ocupando la zona
 * de debajo de la barra del stream. Así no hay pantalla completa exclusiva ni cambio de resolución del monitor: el vídeo se escala
 * dentro de la ventana, que se puede mover, redimensionar o poner a pantalla completa como cualquier otra.
 *
 * Llamadas a user32.dll con koffi (binarios ya compilados, sin compilar nada). En Linux no se usa: moonlight-qt va en una ventana normal.
 */
let U = null;
function api() {
  if (U) return U;
  const koffi = require('koffi');
  const u = koffi.load('user32.dll');
  U = {
    FindWindowExW: u.func('intptr_t __stdcall FindWindowExW(intptr_t parent, intptr_t after, const char16_t *cls, const char16_t *title)'),
    GetWindowThreadProcessId: u.func('uint32_t __stdcall GetWindowThreadProcessId(intptr_t hwnd, _Out_ uint32_t *pid)'),
    IsWindowVisible: u.func('bool __stdcall IsWindowVisible(intptr_t hwnd)'),
    IsWindow: u.func('bool __stdcall IsWindow(intptr_t hwnd)'),
    GetClassNameW: u.func('int __stdcall GetClassNameW(intptr_t hwnd, _Out_ uint16_t *buf, int max)'),
    GetWindowLongPtrW: u.func('intptr_t __stdcall GetWindowLongPtrW(intptr_t hwnd, int index)'),
    SetWindowLongPtrW: u.func('intptr_t __stdcall SetWindowLongPtrW(intptr_t hwnd, int index, intptr_t value)'),
    SetParent: u.func('intptr_t __stdcall SetParent(intptr_t child, intptr_t parent)'),
    GetParent: u.func('intptr_t __stdcall GetParent(intptr_t hwnd)'),
    SetWindowPos: u.func('bool __stdcall SetWindowPos(intptr_t hwnd, intptr_t after, int x, int y, int cx, int cy, uint32_t flags)'),
    ShowWindow: u.func('bool __stdcall ShowWindow(intptr_t hwnd, int cmd)'),
    PostMessageW: u.func('bool __stdcall PostMessageW(intptr_t hwnd, uint32_t msg, uintptr_t wparam, intptr_t lparam)'),
    SetFocus: u.func('intptr_t __stdcall SetFocus(intptr_t hwnd)'),
    AttachThreadInput: u.func('bool __stdcall AttachThreadInput(uint32_t attach, uint32_t to, bool on)'),
    SendMessageW: u.func('intptr_t __stdcall SendMessageW(intptr_t hwnd, uint32_t msg, uintptr_t wparam, intptr_t lparam)'),
    GetThreadId: koffi.load('kernel32.dll').func('uint32_t __stdcall GetCurrentThreadId()'),
  };
  return U;
}

const GWL_STYLE = -16, GWL_EXSTYLE = -20;
const WS_CHILD = 0x40000000, WS_POPUP = 0x80000000, WS_CAPTION = 0x00C00000, WS_THICKFRAME = 0x00040000, WS_SYSMENU = 0x00080000,
  WS_MINIMIZEBOX = 0x00020000, WS_MAXIMIZEBOX = 0x00010000, WS_VISIBLE = 0x10000000, WS_CLIPSIBLINGS = 0x04000000;
const WS_EX_APPWINDOW = 0x00040000, WS_EX_TOPMOST = 0x00000008, WS_EX_DLGMODALFRAME = 0x1, WS_EX_WINDOWEDGE = 0x100, WS_EX_CLIENTEDGE = 0x200, WS_EX_STATICEDGE = 0x20000;
const SWP_NOZORDER = 0x4, SWP_NOACTIVATE = 0x10, SWP_FRAMECHANGED = 0x20, SWP_SHOWWINDOW = 0x40;
const SW_SHOW = 5, WM_CLOSE = 0x0010, WM_ACTIVATE = 0x0006, WA_ACTIVE = 1;

/**
 * Devuelve el foco del teclado a la ventana del vídeo (otra app: moonlight-qt). Una ventana hija nunca recibe WM_ACTIVATE y SDL solo
 * recupera el foco si GetForegroundWindow() es SU ventana, así que al volver (tecla Windows, Alt+Tab, Ctrl+Mayús+Z…) se quedaba sin
 * teclado, ratón ni mando hasta reiniciar la partida. Se une la cola de entrada de nuestro hilo a la de moonlight-qt, se le da el foco
 * y se le manda WM_ACTIVATE como si se hubiese activado. El mando, además, va con «mando en segundo plano» (no depende del foco).
 */
function giveFocus(h) {
  const a = api(), pid = [0];
  const tid = a.GetWindowThreadProcessId(h, pid), me = a.GetThreadId();
  const att = tid && tid !== me ? a.AttachThreadInput(me, tid, true) : false;
  try { a.SetFocus(h); a.SendMessageW(h, WM_ACTIVATE, WA_ACTIVE, 0); }
  finally { if (att) a.AttachThreadInput(me, tid, false); }
}

const supported = () => process.platform === 'win32';
const hwndOf = buf => Number(buf.length >= 8 ? buf.readBigUInt64LE(0) : buf.readUInt32LE(0));
const big = n => BigInt.asIntN(64, BigInt(n));

/** Ventanas de primer nivel visibles de un proceso → [{hwnd, cls}] */
function windowsOf(pid) {
  const a = api(), out = [];
  let h = 0;
  for (let i = 0; i < 5000; i++) {
    h = Number(a.FindWindowExW(0, h, null, null));
    if (!h) break;
    const p = [0];
    a.GetWindowThreadProcessId(h, p);
    if (p[0] !== pid || !a.IsWindowVisible(h)) continue;
    const b = new Uint16Array(256);
    const n = a.GetClassNameW(h, b, 256);
    out.push({ hwnd: h, cls: String.fromCharCode(...b.subarray(0, Math.max(0, n))) });
  }
  return out;
}

function adopt(child, parent) {
  const a = api();
  let st = Number(a.GetWindowLongPtrW(child, GWL_STYLE));
  st = (st & ~(WS_POPUP | WS_CAPTION | WS_THICKFRAME | WS_SYSMENU | WS_MINIMIZEBOX | WS_MAXIMIZEBOX)) | WS_CHILD | WS_VISIBLE | WS_CLIPSIBLINGS;
  a.SetWindowLongPtrW(child, GWL_STYLE, big(st >>> 0));
  let ex = Number(a.GetWindowLongPtrW(child, GWL_EXSTYLE));
  ex &= ~(WS_EX_APPWINDOW | WS_EX_TOPMOST | WS_EX_DLGMODALFRAME | WS_EX_WINDOWEDGE | WS_EX_CLIENTEDGE | WS_EX_STATICEDGE);
  a.SetWindowLongPtrW(child, GWL_EXSTYLE, big(ex >>> 0));
  a.SetParent(child, parent);
  a.ShowWindow(child, SW_SHOW);
}

/**
 * Mantiene las ventanas de `pid` dentro de la ventana Electron `win`, en el rectángulo que devuelve rect() (px FÍSICOS, relativo al área cliente).
 * Devuelve {stop(), close(), relayout(), count()}. onFirst() se llama cuando entra la primera ventana.
 */
function embed(win, pid, rect, { onFirst } = {}) {
  if (!supported()) return null;
  const a = api();
  const parent = hwndOf(win.getNativeWindowHandle());
  const kids = new Map();   // hwnd → cls
  let timer = null, first = true;
  const place = h => { const r = rect(); a.SetWindowPos(h, 0, r.x, r.y, Math.max(1, r.w), Math.max(1, r.h), SWP_NOZORDER | SWP_FRAMECHANGED | SWP_SHOWWINDOW); };
  const scan = () => {
    try {
      for (const [h] of kids) if (!a.IsWindow(h)) kids.delete(h);
      for (const { hwnd, cls } of windowsOf(pid)) {
        if (kids.has(hwnd)) continue;
        adopt(hwnd, parent);
        kids.set(hwnd, cls);
        place(hwnd);
        if (/SDL/i.test(cls)) giveFocus(hwnd);   // el vídeo recibe el teclado y el mando
        if (first) { first = false; onFirst && onFirst(); }
      }
    } catch (e) { console.error('embed', e); }
  };
  scan();
  timer = setInterval(scan, 250);
  return {
    count: () => kids.size,
    relayout: () => { for (const [h] of kids) { try { if (a.IsWindow(h)) place(h); } catch { /* */ } } },
    focus: () => { for (const [h, cls] of kids) if (/SDL/i.test(cls) && a.IsWindow(h)) try { giveFocus(h); } catch (e) { console.error('embed focus', e); } },
    /** Cierra moonlight-qt como si se cerrase su ventana (termina la sesión; el juego sigue en el equipo). */
    close: () => { for (const [h] of kids) try { a.PostMessageW(h, WM_CLOSE, 0, 0); } catch { /* */ } },
    stop: () => { clearInterval(timer); timer = null; },
    parentOf: h => Number(a.GetParent(h)),
    handles: () => [...kids.keys()],
    parent,
  };
}

module.exports = { supported, embed, windowsOf };
