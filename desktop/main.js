'use strict';
/**
 * RaspiGames para ordenador (Windows y Linux).
 *
 * La interfaz es EXACTAMENTE la web de la APK (app/src/main/assets, sin copiar ni modificar), servida en rg://app/,
 * más una capa de escritorio (desktop/web/desktop.css + desktop.js) que solo se inyecta aquí: la APK no cambia.
 * window.RaspiNative tiene la misma forma que el puente de Android (preload.js) y los eventos llegan igual, por
 * window.RG.ev(tipo, datos). Equipos y emparejamiento: lib/hosts.js + lib/nv.js. Streaming: moonlight-qt (lib/moonlight.js).
 */
const { app, BrowserWindow, protocol, ipcMain, shell, screen, net, safeStorage, nativeImage } = require('electron');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { Hosts } = require('./lib/hosts');
const nv = require('./lib/nv');
const moonlight = require('./lib/moonlight');
const embedder = require('./lib/embed');

app.setName('RaspiGames');
if (process.platform === 'win32') app.setAppUserModelId('es.davidsmh.raspigames.desktop');
if (!app.requestSingleInstanceLock()) { app.quit(); process.exit(0); }

const DEV = !app.isPackaged;
const WEB_ROOT = DEV ? path.join(__dirname, '..', 'app', 'src', 'main', 'assets') : path.join(process.resourcesPath, 'web');
const DSK_ROOT = path.join(__dirname, 'web');
const DATA = app.getPath('userData');
const ORIGIN = 'rg://app';

protocol.registerSchemesAsPrivileged([{ scheme: 'rg', privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true, codeCache: true } }]);

// ------------------------------------------------------------------ ficheros de datos
const readJson = (f, d) => { try { return JSON.parse(fs.readFileSync(path.join(DATA, f), 'utf8')); } catch { return d; } };
const writeJson = (f, v) => { const p = path.join(DATA, f); fs.writeFileSync(p + '.tmp', JSON.stringify(v, null, 1)); fs.renameSync(p + '.tmp', p); };

function identity() {
  let id = readJson('identity.json', null);
  if (!id || !id.certPem || !id.keyPem || !id.uniqueId) { id = nv.createIdentity(); writeJson('identity.json', id); }
  return id;
}

// ------------------------------------------------------------------ ajustes de streaming (mismas claves que Moonlight Android)
const PREF_BOOL = ['checkbox_enable_hdr', 'checkbox_enable_perf_overlay', 'checkbox_multi_controller', 'checkbox_enable_sops', 'checkbox_host_audio',
  'checkbox_flip_face_buttons', 'checkbox_unlock_fps', 'checkbox_stretch_video',
  // solo escritorio (moonlight-qt)
  'checkbox_mute_on_focus_loss', 'checkbox_background_gamepad', 'checkbox_keep_awake', 'checkbox_absolute_mouse'];
const PREF_STR = {
  list_fps: ['30', '60', '90', '120', '144', '165', '240'],
  list_audio_config: ['2', '51', '71'],
  video_format: ['auto', 'forceav1', 'forceh265', 'neverh265'],
  frame_pacing: ['latency', 'balanced', 'cap-fps', 'smoothness'],
  display_mode: ['embedded', 'fullscreen', 'borderless', 'windowed'],
  video_decoder: ['auto', 'hardware', 'software'],
  capture_system_keys: ['never', 'fullscreen', 'always'],
};
const DEFAULT_PREFS = {
  list_resolution: '1920x1080', list_fps: '60', list_audio_config: '2', video_format: 'auto', frame_pacing: 'balanced',
  display_mode: 'embedded', video_decoder: 'auto', capture_system_keys: 'fullscreen',
  checkbox_multi_controller: true, checkbox_enable_sops: true, checkbox_mute_on_focus_loss: false, checkbox_keep_awake: true,
  checkbox_background_gamepad: true,
};
let PREFS = { ...DEFAULT_PREFS, ...readJson('stream.json', {}) };
// 1.0.3: el juego va dentro de la ventana de RaspiGames por defecto (antes, pantalla completa exclusiva: cambiaba la resolución del monitor)
if (!PREFS.prefsV || PREFS.prefsV < 2) { if (!PREFS.display_mode || PREFS.display_mode === 'fullscreen') PREFS.display_mode = 'embedded'; PREFS.prefsV = 2; }
// 1.2.21: mando en segundo plano por defecto (con la partida dentro de la ventana, al perder el foco el mando dejaba de responder)
if (PREFS.prefsV < 3) { PREFS.checkbox_background_gamepad = true; PREFS.prefsV = 3; }
// 1.2.23: sin silenciar al cambiar de ventana. Con la partida dentro de la ventana, SDL no se entera de que vuelve a tener el foco
// y moonlight-qt nunca quitaba el silencio: al volver se jugaba sin sonido hasta reiniciar la partida.
if (PREFS.prefsV < 4) { PREFS.checkbox_mute_on_focus_loss = false; PREFS.prefsV = 4; }

/** Bitrate recomendado (port de PreferenceConfiguration.getDefaultBitrate, que a su vez es el de moonlight-qt). */
function defaultBitrate(res, fps) {
  let w = 1920, h = 1080;
  if (res === 'Native') { const n = nativeSize(); w = n.w; h = n.h; }
  else { const m = /^(\d+)x(\d+)$/.exec(String(res)); if (m) { w = +m[1]; h = +m[2]; } }
  const f = parseInt(fps, 10) || 60;
  const frameRateFactor = (f <= 60 ? f : Math.sqrt(f / 60) * 60) / 30;
  const px = [640 * 360, 854 * 480, 1280 * 720, 1920 * 1080, 2560 * 1440, 3840 * 2160], fac = [1, 2, 5, 10, 20, 40];
  const p = w * h;
  let rf = fac[fac.length - 1];
  for (let i = 0; i < px.length; i++) {
    if (p === px[i]) { rf = fac[i]; break; }
    if (p < px[i]) { rf = i === 0 ? fac[0] : ((p - px[i - 1]) / (px[i] - px[i - 1])) * (fac[i] - fac[i - 1]) + fac[i - 1]; break; }
  }
  return Math.round(rf * frameRateFactor) * 1000;
}

function readPrefs() {
  const o = {};
  for (const k of Object.keys(PREF_STR)) o[k] = PREFS[k] ?? null;
  o.list_resolution = PREFS.list_resolution;
  for (const k of PREF_BOOL) o[k] = !!PREFS[k];
  o.seekbar_bitrate_kbps = PREFS.seekbar_bitrate_kbps || defaultBitrate(PREFS.list_resolution, PREFS.list_fps);
  return JSON.stringify(o);
}

function writePref(key, value) {
  if (key == null || value == null) return false;
  key = String(key); value = String(value);
  if (key === 'list_resolution') {
    const m = /^(\d{3,5})x(\d{3,5})$/.exec(value);
    if (value !== 'Native' && !(m && +m[1] <= 7680 && +m[2] <= 4320)) return false;
    PREFS[key] = value;
  } else if (PREF_STR[key]) { if (!PREF_STR[key].includes(value)) return false; PREFS[key] = value; }
  else if (PREF_BOOL.includes(key)) PREFS[key] = value === 'true';
  else if (key === 'seekbar_bitrate_kbps') { const v = parseInt(value, 10); if (!(v >= 500 && v <= 500000)) return false; PREFS[key] = v; }
  else return false;
  writeJson('stream.json', PREFS);
  return true;
}

// ------------------------------------------------------------------ ajustes de la app de escritorio
let DSK = { zoom: 'auto', fullscreen: false, minimize: true, ...readJson('desktop.json', {}) };
const saveDsk = () => writeJson('desktop.json', DSK);

// ------------------------------------------------------------------ ventana
let win = null, hosts = null, streaming = null, ID = null;

function nativeSize() {
  const d = win ? screen.getDisplayMatching(win.getBounds()) : screen.getPrimaryDisplay();
  return { w: Math.round(d.size.width * d.scaleFactor), h: Math.round(d.size.height * d.scaleFactor) };
}

/** Escala de la interfaz: en automático crece con la altura de la ventana (pensada para 1080p) para que en 1440p/4K/TV no quede diminuta. */
function zoomFor(w) {
  if (DSK.zoom !== 'auto') return Math.min(3, Math.max(0.5, +DSK.zoom || 1));
  const [cw, ch] = w.getContentSize();
  const z = Math.min(ch / 1080, cw / 1600);   // ni más alta ni más ancha de lo que cabe (en ultrapanorámico manda la altura)
  return Math.round(Math.min(2, Math.max(1, z)) * 20) / 20;   // pasos de 5 %
}
function applyZoom() { if (win && !win.isDestroyed()) win.webContents.setZoomFactor(zoomFor(win)); }

function pushEvent(type, data) {
  if (!win || win.isDestroyed() || win.webContents.isLoading()) return;
  win.webContents.executeJavaScript(`window.RG&&window.RG.ev(${JSON.stringify(type)},${JSON.stringify(data)})`).catch(() => {});
}

function createWindow() {
  const st = readJson('window.json', {});
  win = new BrowserWindow({
    width: st.width || 1440, height: st.height || 900, x: st.x, y: st.y,
    minWidth: 420, minHeight: 560,
    backgroundColor: '#070a12', show: false, autoHideMenuBar: true, title: 'RaspiGames',
    icon: nativeImage.createFromPath(path.join(__dirname, 'build', 'icon.png')),
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true, spellcheck: false, backgroundThrottling: true },
  });
  win.setMenu(null);
  if (st.maximized) win.maximize();
  if (DSK.fullscreen) win.setFullScreen(true);
  win.webContents.setUserAgent(win.webContents.getUserAgent() + ' RaspiGames/' + app.getVersion() + ' (Desktop)');

  const saveBounds = () => { if (!win.isMaximized() && !win.isFullScreen() && !win.isMinimized()) writeJson('window.json', { ...win.getBounds(), maximized: false }); else writeJson('window.json', { ...readJson('window.json', {}), maximized: win.isMaximized() }); };
  let bt; const later = () => { clearTimeout(bt); bt = setTimeout(saveBounds, 500); };
  win.on('resize', () => { later(); applyZoom(); if (EMB) setTimeout(() => EMB && EMB.relayout(), 30); });
  win.on('move', later);
  win.on('maximize', later); win.on('unmaximize', later);
  win.on('enter-full-screen', () => { applyZoom(); pushEvent('dsk', { fullscreen: true }); if (EMB) setTimeout(() => EMB && EMB.relayout(), 60); });
  win.on('leave-full-screen', () => { applyZoom(); pushEvent('dsk', { fullscreen: false }); if (EMB) setTimeout(() => EMB && EMB.relayout(), 60); });
  // al volver a la ventana (Alt+Tab, tecla Windows, clic) el foco lo coge Chromium: se le devuelve al vídeo varias veces seguidas
  const refocus = () => { if (EMB) for (const ms of [30, 200, 600]) setTimeout(() => { if (EMB && win.isFocused()) EMB.focus(); }, ms); };
  win.on('focus', refocus);
  win.on('minimize', () => hosts?.setForeground(false));
  win.on('restore', () => { hosts?.setForeground(true); pushEvent('resume', {}); refocus(); });
  win.on('focus', () => hosts?.setForeground(true));
  win.once('ready-to-show', () => win.show());
  setTimeout(() => { if (win && !win.isVisible()) win.show(); }, 6000);

  // solo nuestras páginas dentro de la ventana; cualquier otro enlace se abre en el navegador
  const external = u => { if (/^https?:\/\//i.test(u) || /^mailto:/i.test(u)) shell.openExternal(u); };
  win.webContents.setWindowOpenHandler(({ url }) => { external(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', (e, url) => { if (!url.startsWith(ORIGIN + '/')) { e.preventDefault(); external(url); } });
  win.webContents.on('did-finish-load', applyZoom);
  win.webContents.on('render-process-gone', () => setTimeout(() => win && !win.isDestroyed() && win.reload(), 500));

  // teclado: F11 pantalla completa; Ctrl +/-/0 tamaño de la interfaz; ratón «atrás» (Windows)
  win.webContents.on('before-input-event', (e, i) => {
    if (i.type !== 'keyDown') return;
    const ctrl = i.control || i.meta;
    if (i.key === 'F11' || (i.alt && i.key === 'Enter')) { e.preventDefault(); toggleFullscreen(); }
    else if (ctrl && (i.key === '+' || i.key === '=')) { e.preventDefault(); stepZoom(+0.1); }
    else if (ctrl && i.key === '-') { e.preventDefault(); stepZoom(-0.1); }
    else if (ctrl && i.key === '0') { e.preventDefault(); DSK.zoom = 'auto'; saveDsk(); applyZoom(); pushEvent('dsk', { zoom: 'auto' }); }
    else if ((ctrl && i.shift && i.key.toLowerCase() === 'i') || i.key === 'F12') { if (DEV || process.env.RASPIGAMES_DEVTOOLS) win.webContents.toggleDevTools(); }
  });
  win.on('app-command', (e, cmd) => { if (cmd === 'browser-backward' && win.webContents.navigationHistory.canGoBack()) win.webContents.navigationHistory.goBack(); });
  win.on('closed', () => { win = null; });

  win.loadURL(ORIGIN + '/index.html');
}

function toggleFullscreen() { if (!win) return; const f = !win.isFullScreen(); win.setFullScreen(f); DSK.fullscreen = f; saveDsk(); }
function stepZoom(d) { const z = Math.round(Math.min(3, Math.max(0.5, zoomFor(win) + d)) * 20) / 20; DSK.zoom = z; saveDsk(); applyZoom(); pushEvent('dsk', { zoom: z }); }

// ------------------------------------------------------------------ rg://app (assets de la APK + capa de escritorio + carátulas + imágenes)
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.woff2': 'font/woff2', '.json': 'application/json', '.ico': 'image/x-icon' };
const notFound = () => new Response('Not Found', { status: 404, headers: { 'content-type': 'text/plain' } });

function sniff(b) {
  if (b[0] === 0x89 && b[1] === 0x50) return 'image/png';
  if (b[0] === 0xff && b[1] === 0xd8) return 'image/jpeg';
  if (b.subarray(0, 4).toString() === 'RIFF' && b.subarray(8, 12).toString() === 'WEBP') return 'image/webp';
  if (b.subarray(0, 3).toString() === 'GIF') return 'image/gif';
  if (b[0] === 0x3c || b[0] === 0xef) return 'image/svg+xml';
  return 'application/octet-stream';
}

function serveFile(root, rel) {
  const f = path.normalize(path.join(root, rel));
  if (!f.startsWith(path.normalize(root + path.sep))) return notFound();
  let data;
  try { data = fs.readFileSync(f); } catch { return notFound(); }
  return new Response(data, { headers: { 'content-type': MIME[path.extname(f).toLowerCase()] || 'application/octet-stream', 'cache-control': 'no-cache' } });
}

function serveIndex() {
  let html = fs.readFileSync(path.join(WEB_ROOT, 'index.html'), 'utf8');
  html = html.replace('</head>', '  <link rel="stylesheet" href="/desktop/desktop.css">\n</head>')
    .replace(/(<script src="\/static\/widgets\.js"><\/script>)/, '$1\n  <script src="/desktop/desktop.js"></script>');
  if (!html.includes('/desktop/desktop.js')) html = html.replace('</body>', '  <script src="/desktop/desktop.js"></script>\n</body>');
  return new Response(html, { headers: { 'content-type': MIME['.html'], 'cache-control': 'no-cache' } });
}

async function serveCover(p) {
  const [, , uuid, sid] = p.split('/');
  const id = parseInt(sid, 10);
  if (!/^[A-Za-z0-9-]{8,64}$/.test(uuid || '') || !Number.isFinite(id)) return notFound();
  const dir = path.join(DATA, 'rg-covers'); fs.mkdirSync(dir, { recursive: true });
  const f = path.join(dir, `${uuid}-${id}.img`);
  let data = null;
  try { data = fs.readFileSync(f); } catch { /* */ }
  if (!data || !data.length) {
    data = await hosts.boxArt(uuid, id);
    if (!data || !data.length) return notFound();
    fs.writeFileSync(f + '.tmp', data); fs.renameSync(f + '.tmp', f);
  }
  return new Response(data, { headers: { 'content-type': sniff(data), 'cache-control': 'max-age=86400' } });
}

// imágenes de Steam/Wikipedia/SteamGridDB guardadas en disco (port de ImgCache.java)
const IMG_MAX = 500 * 1024 * 1024, IMG_FILE_MAX = 15 * 1024 * 1024;
let sinceTrim = 0;
const imgAllowed = u => { try { const x = new URL(u); const h = x.hostname.toLowerCase(); return x.protocol === 'https:' && (h.endsWith('.steamstatic.com') || h === 'steamcdn-a.akamaihd.net' || h === 'upload.wikimedia.org' || h === 'steamgriddb.com' || h.endsWith('.steamgriddb.com')); } catch { return false; } };
async function serveImg(url) {
  const src = url.searchParams.get('u');
  if (!src || src.length > 2000 || !imgAllowed(src)) return notFound();
  const dir = path.join(DATA, 'rg-img'); fs.mkdirSync(dir, { recursive: true });
  const key = crypto.createHash('sha1').update(src).digest('hex');
  const f = path.join(dir, key), miss = f + '.404';
  const ok = d => new Response(d, { headers: { 'content-type': sniff(d), 'cache-control': 'max-age=31536000', 'access-control-allow-origin': '*' } });
  try { const d = fs.readFileSync(f); if (d.length) { const t = new Date(); fs.utimes(f, t, t, () => {}); return ok(d); } } catch { /* */ }
  try { if (Date.now() - fs.statSync(miss).mtimeMs < 86400e3) return notFound(); } catch { /* */ }
  try {
    const r = await net.fetch(src, { headers: { 'User-Agent': 'RaspiGames (Desktop; app personal)' } });
    if (r.status === 404 || r.status === 410) { fs.writeFileSync(miss, ''); return notFound(); }
    if (r.status !== 200) return notFound();
    const d = Buffer.from(await r.arrayBuffer());
    if (!d.length || d.length > IMG_FILE_MAX) return notFound();
    fs.writeFileSync(f + '.tmp', d); fs.renameSync(f + '.tmp', f);
    if (++sinceTrim >= 40) { sinceTrim = 0; trimImgs(dir); }
    return ok(d);
  } catch { return notFound(); }
}
function trimImgs(dir) {
  try {
    const all = fs.readdirSync(dir).map(n => { const p = path.join(dir, n); const s = fs.statSync(p); return { p, size: s.size, t: s.mtimeMs }; });
    let total = all.reduce((a, x) => a + x.size, 0);
    if (total <= IMG_MAX) return;
    all.sort((a, b) => a.t - b.t);
    for (const x of all) { if (total <= IMG_MAX * 0.8) break; total -= x.size; fs.rmSync(x.p, { force: true }); }
  } catch { /* */ }
}

function registerProtocol() {
  protocol.handle('rg', async req => {
    const url = new URL(req.url);
    if (url.host !== 'app') return notFound();
    const p = decodeURIComponent(url.pathname);
    if (p === '/' || p === '/index.html') return serveIndex();
    if (p.startsWith('/__cover/')) return serveCover(p);
    if (p === '/__img') return serveImg(url);
    if (p.startsWith('/desktop/')) return serveFile(DSK_ROOT, p.slice('/desktop/'.length));
    return serveFile(WEB_ROOT, p.slice(1));
  });
}

// ------------------------------------------------------------------ peticiones a webs públicas (datos de los juegos) y SteamGridDB
const HTTP_HOSTS = new Set(['store.steampowered.com', 'es.wikipedia.org', 'en.wikipedia.org']);
async function fetchText(id, url, headers = {}) {
  let status = 0, text = '';
  try {
    const r = await net.fetch(url, { headers: { 'User-Agent': `RaspiGames/${app.getVersion()} (Desktop; app personal)`, Accept: 'application/json', ...headers } });
    status = r.status;
    text = (await r.text()).slice(0, 2_000_000);
  } catch (e) { status = 0; text = String(e.message || e); }
  pushEvent('http', { id, status, text });
}
function fetchPublic(id, url) {
  try { const u = new URL(url); if (u.protocol !== 'https:' || !HTTP_HOSTS.has(u.hostname)) throw 0; } catch { return pushEvent('http', { id, status: 0, text: 'host' }); }
  fetchText(id, url);
}
const SGDB_PATH = /^\/(games\/steam\/\d{1,9}|search\/autocomplete\/[^/?#]{1,160}|(grids|logos|heroes)\/game\/\d{1,9})(\?[A-Za-z0-9=&_.,%-]{0,200})?$/;
function sgdbKey() {
  const k = readJson('keys.json', {}).sgdb;
  if (!k) return '';
  try { return safeStorage.isEncryptionAvailable() && k.enc ? safeStorage.decryptString(Buffer.from(k.enc, 'base64')) : (k.plain || ''); } catch { return ''; }
}
function setSgdbKey(k) {
  k = String(k || '').trim();
  const all = readJson('keys.json', {});
  if (!k) { delete all.sgdb; writeJson('keys.json', all); return true; }
  if (!/^[A-Za-z0-9]{16,64}$/.test(k)) return false;
  all.sgdb = safeStorage.isEncryptionAvailable() ? { enc: safeStorage.encryptString(k).toString('base64') } : { plain: k };
  writeJson('keys.json', all);
  return true;
}
function fetchSgdb(id, p) {
  const key = sgdbKey();
  if (!key) return pushEvent('http', { id, status: 401, text: 'sin-clave' });
  if (!p || !SGDB_PATH.test(p)) return pushEvent('http', { id, status: 0, text: 'ruta' });
  fetchText(id, 'https://www.steamgriddb.com/api/v2' + p, { Authorization: 'Bearer ' + key });
}

// ------------------------------------------------------------------ jugar
function launch(uuid, appId, name, hdr) {
  const h = hosts.get(uuid);
  if (!h) return pushEvent('launch', { uuid, ok: false, msg: 'notready' });
  if (h.pair !== 'paired' || !h.srvcert) return pushEvent('launch', { uuid, ok: false, msg: 'error:Empareja primero este equipo.' });
  if (streaming) return pushEvent('launch', { uuid, ok: false, msg: 'error:Ya hay una partida abierta en este ordenador.' });
  const bin = moonlight.findBinary(DEV ? null : process.resourcesPath, __dirname);
  if (!bin) return pushEvent('launch', { uuid, ok: false, msg: 'error:No se encuentra el motor de streaming (moonlight-qt). Vuelve a instalar RaspiGames.' });
  // el nombre que manda la web es el del servidor; si no coincide (p. ej. renombrado a mano), se usa el de la lista
  const appName = (h.apps || []).find(a => a.id === appId)?.name || name;
  const all = [...hosts.list.values()];
  const inside = PREFS.display_mode === 'embedded';
  streaming = moonlight.launch({
    bin, dataDir: DATA, identity: ID, hosts: all, uuid, appName, prefs: PREFS, hdr, native: nativeSize(),
    onExit: ({ code, log }) => {
      streaming = null;
      const pads = moonlight.padsFromLog(DATA);   // para Ajustes → «Mando de la última partida» (diagnóstico de la vibración)
      if (pads.length) { DSK.lastPads = { ts: Date.now(), pads }; saveDsk(); }
      if (EMB) { EMB.stop(); EMB = null; }
      pushEvent('dskstream', { on: false });
      if (win && !win.isDestroyed()) { if (win.isMinimized()) win.restore(); win.show(); win.focus(); }
      hosts.setForeground(true);
      pushEvent('resume', {});
      if (code !== 0 && code !== null) { const m = moonlight.explain(log); if (m) pushEvent('launch', { uuid, ok: false, msg: 'error:' + m }); }
    },
  });
  STREAM_INFO = { uuid, name: appName, inside: inside && embedder.supported() };
  if (inside) {
    pushEvent('dskstream', { on: true, uuid, name: appName, inside: embedder.supported(), connecting: true });
    if (embedder.supported()) {
      try {
        EMB = embedder.embed(win, streaming.pid, streamRect, { onFirst: () => pushEvent('dskstream', { on: true, uuid, name: appName, inside: true }) });
      } catch (e) { console.error('embed', e); EMB = null; }
    }
  } else if (DSK.minimize && win) setTimeout(() => { if (streaming && win && !win.isDestroyed()) win.minimize(); }, 1500);
}

// ------------------------------------------------------------------ stream dentro de la ventana (Windows): la barra de arriba es de la web (desktop.js)
const STREAM_BAR = 46;   // px de CSS de la barra del stream (#dsk-sbar)
let EMB = null, STREAM_INFO = null;
/** Zona del stream en px físicos, relativa al área cliente: todo menos la barra de arriba. */
function streamRect() {
  const [w, h] = win.getContentSize();
  const sf = screen.getDisplayMatching(win.getBounds()).scaleFactor || 1;
  const bar = Math.round(STREAM_BAR * win.webContents.getZoomFactor() * sf);
  return { x: 0, y: bar, w: Math.round(w * sf), h: Math.max(1, Math.round(h * sf) - bar) };
}
function endStream() {
  if (!streaming) return;
  if (EMB && EMB.count()) EMB.close();
  else try { streaming.kill(); } catch { /* */ }
  const p = streaming;
  setTimeout(() => { try { if (streaming === p) p.kill(); } catch { /* */ } }, 4000);   // si no se cerró por las buenas
}

// ------------------------------------------------------------------ actualizaciones (Releases de GitHub: tags raspigames-desktop-vX.Y.Z)
const REPO = 'davidsmh23/raspigames';
const verNum = v => String(v || '').replace(/^raspigames-desktop-v/, '').split(/[.-]/).slice(0, 3).map(n => parseInt(n, 10) || 0);
const newer = (a, b) => { const x = verNum(a), y = verNum(b); for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] > y[i]; return false; };
/** Qué fichero de la Release le toca a esta instalación (el instalador se actualiza encima; el portátil y la AppImage se sustituyen). */
function variant() {
  if (process.platform === 'win32') return process.env.PORTABLE_EXECUTABLE_FILE ? 'portable' : 'setup';
  return process.env.APPIMAGE ? 'appimage' : 'targz';
}
const ASSET = { setup: /^RaspiGames-Setup-.*\.exe$/i, portable: /^RaspiGames-Portable-.*\.exe$/i, appimage: /\.AppImage$/i, targz: /\.tar\.gz$/i };
async function latestRelease() {
  const r = await net.fetch(`https://api.github.com/repos/${REPO}/releases?per_page=30`, { headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'RaspiGames-Desktop' } });
  if (r.status !== 200) throw new Error('GitHub ' + r.status);
  const list = (await r.json()).filter(x => x && !x.draft && !x.prerelease && /^raspigames-desktop-v\d+\.\d+\.\d+$/.test(x.tag_name));
  list.sort((a, b) => (newer(a.tag_name, b.tag_name) ? -1 : newer(b.tag_name, a.tag_name) ? 1 : 0));
  return list[0] || null;
}
let updTimer = null, UPD = null, updating = false;
/* Actualizar EN SU SITIO (sin pasar por el navegador ni dejar otro .exe en Descargas):
   descarga el fichero de la Release dentro de la app, comprueba tamaño y SHA-256 (el «digest» que da GitHub) y:
   - instalador: lo ejecuta en silencio encima de la instalación actual (--updated /S --force-run, como electron-updater) y se cierra;
   - .exe portátil / AppImage / tar.gz: un pequeño script espera a que esta app se cierre, sustituye el fichero (o la carpeta) y la vuelve a abrir. */
function selfTarget() {
  const v = variant();
  if (v === 'portable') return process.env.PORTABLE_EXECUTABLE_FILE || '';
  if (v === 'appimage') return process.env.APPIMAGE || '';
  if (v === 'targz') return path.dirname(process.execPath);
  return process.execPath;
}
function canSelfUpdate() {
  if (DEV) return false;
  const v = variant(), t = selfTarget();
  if (!t) return false;
  if (v === 'setup') return true;   // el instalador ya sabe dónde está instalada
  try { fs.accessSync(v === 'targz' ? t : path.dirname(t), fs.constants.W_OK); return true; } catch { return false; }
}
async function downloadUpdate(u, onProg) {
  const dir = path.join(app.getPath('temp'), 'raspigames-update');
  fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, u.name.replace(/[^A-Za-z0-9._-]/g, '_'));
  const r = await net.fetch(u.url, { headers: { 'User-Agent': 'RaspiGames-Desktop' } });
  if (r.status !== 200 || !r.body) throw new Error('GitHub ' + r.status);
  const total = u.size || +r.headers.get('content-length') || 0, hash = crypto.createHash('sha256'), out = fs.openSync(file, 'w');
  let got = 0, last = 0;
  try {
    const rd = r.body.getReader();
    for (;;) {
      const { done, value } = await rd.read(); if (done) break;
      const b = Buffer.from(value); hash.update(b); fs.writeSync(out, b); got += b.length;
      if (Date.now() - last > 400) { last = Date.now(); onProg(total ? got / total : 0); }
    }
  } finally { fs.closeSync(out); }
  if (u.size && got !== u.size) throw new Error('descarga incompleta');
  if (u.sha && hash.digest('hex') !== u.sha) throw new Error('la suma SHA-256 no coincide');
  return file;
}
const shq = s => "'" + String(s).replace(/'/g, "'\\''") + "'";
async function installUpdate() {
  if (updating) return; if (!UPD || !canSelfUpdate()) { pushEvent('dskupdprog', { error: 'no se puede actualizar aquí' }); return; }
  updating = true;
  try {
    const u = UPD, v = variant(), target = selfTarget(), cp = require('child_process');
    pushEvent('dskupdprog', { stage: 'download', p: 0, version: u.version });
    const file = await downloadUpdate(u, p => pushEvent('dskupdprog', { stage: 'download', p, version: u.version }));
    pushEvent('dskupdprog', { stage: 'install', version: u.version });
    if (streaming) endStream();
    const go = (cmd, args, opts = {}) => { const c = cp.spawn(cmd, args, { detached: true, stdio: 'ignore', windowsHide: true, ...opts }); c.unref(); };
    if (v === 'setup') {
      go(file, ['--updated', '/S', '--force-run']);
    } else if (v === 'portable') {
      // espera a que se cierre esta app; el lanzador del portátil aún puede tener el .exe abierto un momento → reintenta el cambio
      const pq = x => "'" + String(x).replace(/'/g, "''") + "'";
      const ps = `Wait-Process -Id ${process.pid} -ErrorAction SilentlyContinue; for ($i = 0; $i -lt 90; $i++) { try { Move-Item -Force -LiteralPath ${pq(file)} -Destination ${pq(target)} -ErrorAction Stop; break } catch { Start-Sleep -Milliseconds 700 } }; Start-Process -FilePath ${pq(target)}`;
      go('powershell.exe', ['-NoProfile', '-NonInteractive', '-WindowStyle', 'Hidden', '-ExecutionPolicy', 'Bypass', '-Command', ps]);
    } else {
      const env = { ...process.env }; for (const k of ['APPIMAGE', 'APPDIR', 'ARGV0', 'OWD', 'CHROME_DESKTOP']) delete env[k];
      const wait = `while kill -0 ${process.pid} 2>/dev/null; do sleep 0.3; done; `;
      if (v === 'appimage') {
        const tmp = path.join(path.dirname(target), '.' + path.basename(target) + '.update');
        fs.copyFileSync(file, tmp); fs.chmodSync(tmp, 0o755); fs.renameSync(tmp, target);   // en Linux se puede sustituir aunque esté abierta
        go('/bin/sh', ['-c', wait + 'exec ' + shq(target)], { env });
      } else {
        go('/bin/sh', ['-c', wait + `tar -xzf ${shq(file)} -C ${shq(target)} --strip-components=1 && exec ${shq(path.join(target, 'raspigames'))}`], { env });
      }
    }
    setTimeout(() => { hosts?.stop(); app.exit(0); }, 600);
  } catch (e) {
    updating = false;
    pushEvent('dskupdprog', { error: String(e.message || e) });
  }
}
async function checkUpdate(manual) {
  try {
    const rel = await latestRelease();
    const cur = app.getVersion();
    if (!rel || !newer(rel.tag_name, cur)) { if (manual) pushEvent('dskupdate', { none: true, version: cur }); return; }
    const version = rel.tag_name.replace(/^raspigames-desktop-v/, '');
    if (!manual && DSK.skipVersion === version) return;
    const asset = (rel.assets || []).find(x => ASSET[variant()].test(x.name));
    UPD = asset ? { version, url: asset.browser_download_url, name: asset.name, size: asset.size, sha: /^sha256:[0-9a-f]{64}$/i.test(asset.digest || '') ? asset.digest.slice(7).toLowerCase() : '' } : null;
    pushEvent('dskupdate', { version, current: cur, page: rel.html_url, download: asset ? asset.browser_download_url : rel.html_url,
      file: asset ? asset.name : '', size: asset ? asset.size : 0, variant: variant(), notes: String(rel.body || '').slice(0, 600), manual: !!manual,
      auto: !!(asset && canSelfUpdate()) });
  } catch (e) { if (manual) pushEvent('dskupdate', { error: String(e.message || e) }); }
}
function scheduleUpdates() {
  if (DEV && !process.env.RASPIGAMES_UPDATES) return;
  setTimeout(() => checkUpdate(false), 8000);
  updTimer = setInterval(() => checkUpdate(false), 6 * 3600e3);
}

// ------------------------------------------------------------------ puente (mismos métodos que RaspiActivity.Bridge)
const SUITE = { 'es.davidsmh.raspimusic': 'https://raspimusic.davidsmh.es', 'es.davidsmh.vinilo': 'https://raspimusic.davidsmh.es' };
const BRIDGE = {
  version: () => app.getVersion(),
  reveal: () => { if (win && !win.isVisible()) win.show(); },
  haptic: () => undefined,
  hosts: () => hosts.snapshot(),
  apps: uuid => hosts.apps(uuid),
  add: a => { hosts.add(a); },
  remove: u => { hosts.remove(u); },
  pair: u => { hosts.pair(u); },
  unpair: u => { hosts.unpair(u); },
  wake: u => { hosts.wake(u); },
  launch: (u, id, n, hdr) => { launch(String(u), parseInt(id, 10), String(n || ''), !!hdr); },
  quit: u => { hosts.quit(u); },
  streamPrefs: () => readPrefs(),
  setStreamPref: (k, v) => writePref(k, v),
  defaultBitrate: (r, f) => defaultBitrate(r, f),
  http: (id, url) => { fetchPublic(id, String(url)); },
  widgetsSupported: () => false, pinWidget: () => false, setWidgetData: () => undefined,
  openApp: pkgs => {
    const list = String(pkgs || '').split(',').map(s => s.trim());
    const url = list.map(p => SUITE[p]).find(Boolean) || (list[0] && list[0].startsWith('es.davidsmh.') ? 'https://play.google.com/store/apps/details?id=' + encodeURIComponent(list[0]) : 'https://davidsmh.es');
    shell.openExternal(url);
  },
  canTip: () => false, buy: () => undefined,
  checkUpdate: () => { checkUpdate(true); }, canUpdate: () => true, storeState: () => '',
  openUrl: u => { u = String(u || ''); if (/^https?:\/\//i.test(u)) shell.openExternal(u); },
  setLang: () => undefined,
  imgCache: () => true,
  hasSgdbKey: () => !!sgdbKey(),
  setSgdbKey: k => setSgdbKey(k),
  sgdb: (id, p) => { fetchSgdb(id, String(p || '')); },
  // ---- solo escritorio
  dskInfo: () => JSON.stringify({ ...DSK, zoomNow: win ? zoomFor(win) : 1, fullscreenNow: !!win?.isFullScreen(), platform: process.platform, native: nativeSize(), moonlight: !!moonlight.findBinary(DEV ? null : process.resourcesPath, __dirname), data: DATA }),
  dskSet: (k, v) => {
    if (k === 'zoom') { DSK.zoom = v === 'auto' ? 'auto' : Math.min(3, Math.max(0.5, +v || 1)); saveDsk(); applyZoom(); return true; }
    if (k === 'minimize') { DSK.minimize = v === 'true' || v === true; saveDsk(); return true; }
    if (k === 'skip') { DSK.skipVersion = String(v || ''); saveDsk(); return true; }
    if (k === 'fullscreen') { const f = v === 'true' || v === true; DSK.fullscreen = f; saveDsk(); win?.setFullScreen(f); return true; }
    return false;
  },
  dskFullscreen: () => { toggleFullscreen(); return !!win?.isFullScreen(); },
  dskOpenFolder: () => { shell.openPath(DATA); },
  dskStream: () => JSON.stringify(streaming ? { on: true, ...STREAM_INFO, embedded: !!(EMB && EMB.count()) } : { on: false }),
  dskStreamEnd: () => { endStream(); return true; },
  dskStreamFocus: () => { EMB && EMB.focus(); return true; },
  dskUpdate: () => { installUpdate(); return true; },
};

ipcMain.on('rn', (e, method, args) => {
  if (!win || e.sender !== win.webContents || !e.senderFrame || !e.senderFrame.url.startsWith(ORIGIN + '/')) { e.returnValue = null; return; }
  const fn = Object.prototype.hasOwnProperty.call(BRIDGE, method) ? BRIDGE[method] : null;
  try { const r = fn ? fn(...(Array.isArray(args) ? args : [])) : null; e.returnValue = r === undefined ? null : r; }
  catch (err) { console.error(method, err); e.returnValue = null; }
});

// ------------------------------------------------------------------ arranque
app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
app.whenReady().then(() => {
  fs.mkdirSync(DATA, { recursive: true });
  ID = identity();
  registerProtocol();
  hosts = new Hosts(DATA, ID, pushEvent);
  hosts.start();
  createWindow();
  scheduleUpdates();
  if (process.env.RG_SMOKE) smokeTest();
  if (process.env.RG_EMBED_TEST) embedTest();
});

/** Prueba de la CI en Windows (RG_EMBED_TEST=<fichero>): abre moonlight-qt (su pantalla normal), lo mete dentro de la ventana y comprueba
    que su ventana es hija de la nuestra y ocupa la zona del stream. Escribe el resultado en el fichero (en Windows la consola no se ve). */
function embedTest() {
  const out = process.env.RG_EMBED_TEST;
  const done = (ok, info) => { try { fs.writeFileSync(out, (ok ? 'RG_EMBED ok ' : 'RG_EMBED fail ') + JSON.stringify(info) + '\n'); } catch { /* */ } app.exit(ok ? 0 : 1); };
  setTimeout(() => done(false, { why: 'timeout', windows: p ? embedder.windowsOf(p.pid) : [] }), 60000);
  let p = null;
  win.webContents.once('did-finish-load', () => setTimeout(() => {
    try {
      const bin = moonlight.findBinary(process.resourcesPath, __dirname);
      if (!bin) return done(false, { why: 'sin moonlight' });
      const wd = moonlight.workDir(DATA);
      p = require('child_process').spawn(bin, [], { cwd: wd, stdio: 'ignore' });
      const e = embedder.embed(win, p.pid, streamRect, {
        onFirst: () => setTimeout(() => {
          const hs = e.handles(), parents = hs.map(h => e.parentOf(h));
          const ok = hs.length > 0 && parents.every(x => x === e.parent);
          const info = { handles: hs, parents, parent: e.parent, rect: streamRect() };
          e.close(); e.stop(); setTimeout(() => { try { p.kill(); } catch { /* */ } done(ok, info); }, 1500);
        }, 2500),
      });
    } catch (err) { done(false, { why: String(err && err.stack || err) }); }
  }, 2000));
}

/** Prueba de humo de la CI (RG_SMOKE=1): la web carga con la capa de escritorio, el puente responde y moonlight-qt está dentro. */
function smokeTest() {
  const fail = m => { console.log('RG_SMOKE fail ' + m); app.exit(1); };
  setTimeout(() => fail('timeout'), 60000);
  win.webContents.once('did-finish-load', () => setTimeout(async () => {
    try {
      const r = await win.webContents.executeJavaScript(`({ n: typeof RaspiNative, hosts: Array.isArray(JSON.parse(RaspiNative.hosts())), dsk: document.documentElement.classList.contains('dsk-app'),
        page: !!document.querySelector('.page'), rail: !!document.querySelector('.rail .tab'), prefs: !!JSON.parse(RaspiNative.streamPrefs()).list_resolution })`);
      const ml = moonlight.findBinary(DEV ? null : process.resourcesPath, __dirname);
      console.log('RG_SMOKE ' + JSON.stringify({ ...r, moonlight: ml }));
      if (r.n === 'object' && r.hosts && r.dsk && r.page && r.rail && r.prefs && ml) { console.log('RG_SMOKE ok'); app.exit(0); } else fail('checks');
    } catch (e) { fail(e.message); }
  }, 3000));
}
app.on('window-all-closed', () => { hosts?.stop(); app.quit(); });
