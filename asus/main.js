'use strict';
/**
 * RaspiGames Asus: la interfaz de RaspiGames para jugar EN este ordenador (Linux) a los juegos instalados en él.
 * Sin streaming ni equipos remotos: «Este Asus» es el único equipo y sus juegos salen de Steam, Heroic, Lutris,
 * accesos .desktop, carpetas de ROMs (con su emulador) y los que añadas a mano (lib/library.js).
 *
 * La web es la MISMA de la APK (app/src/main/assets, sin tocar) + la capa de PC (desktop/web/desktop.js|css) + la capa
 * de esta versión (asus/web/local.js|css). window.RaspiNative tiene la misma forma que en Android y en la app de PC.
 * Actualizaciones: Releases de GitHub con tag raspigames-asus-vX.Y.Z; la AppImage se sustituye sola y se reinicia.
 */
const { app, BrowserWindow, protocol, ipcMain, shell, screen, net, safeStorage, nativeImage, dialog } = require('electron');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { Library, UUID } = require('./lib/library');

app.setName('RaspiGames Asus');
if (!app.requestSingleInstanceLock()) { app.quit(); process.exit(0); }

const DEV = !app.isPackaged;
const WEB_ROOT = DEV ? path.join(__dirname, '..', 'app', 'src', 'main', 'assets') : path.join(process.resourcesPath, 'web');
const DSK_ROOT = DEV ? path.join(__dirname, '..', 'desktop', 'web') : path.join(process.resourcesPath, 'dsk');
const LOC_ROOT = path.join(__dirname, 'web');
const DATA = app.getPath('userData');
const ORIGIN = 'rg://app';

protocol.registerSchemesAsPrivileged([{ scheme: 'rg', privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true, codeCache: true } }]);

const readJson = (f, d) => { try { return JSON.parse(fs.readFileSync(path.join(DATA, f), 'utf8')); } catch { return d; } };
const writeJson = (f, v) => { const p = path.join(DATA, f); fs.writeFileSync(p + '.tmp', JSON.stringify(v, null, 1)); fs.renameSync(p + '.tmp', p); };

// ------------------------------------------------------------------ ajustes de la app
let DSK = { zoom: 'auto', fullscreen: false, minimize: true, ...readJson('desktop.json', {}) };
const saveDsk = () => writeJson('desktop.json', DSK);

let win = null, lib = null;

function nativeSize() {
  const d = win ? screen.getDisplayMatching(win.getBounds()) : screen.getPrimaryDisplay();
  return { w: Math.round(d.size.width * d.scaleFactor), h: Math.round(d.size.height * d.scaleFactor) };
}
function zoomFor(w) {
  if (DSK.zoom !== 'auto') return Math.min(3, Math.max(0.5, +DSK.zoom || 1));
  const [cw, ch] = w.getContentSize();
  const z = Math.min(ch / 1080, cw / 1600);
  return Math.round(Math.min(2, Math.max(1, z)) * 20) / 20;
}
function applyZoom() { if (win && !win.isDestroyed()) win.webContents.setZoomFactor(zoomFor(win)); }

function pushEvent(type, data) {
  if (type === 'launch' && data && /^error/.test(String(data.msg || ''))) console.log('[launch]', data.msg);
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
  win.webContents.setUserAgent(win.webContents.getUserAgent() + ' RaspiGames/' + app.getVersion() + ' (Desktop; Asus)');

  const saveBounds = () => { if (!win.isMaximized() && !win.isFullScreen() && !win.isMinimized()) writeJson('window.json', { ...win.getBounds(), maximized: false }); else writeJson('window.json', { ...readJson('window.json', {}), maximized: win.isMaximized() }); };
  let bt; const later = () => { clearTimeout(bt); bt = setTimeout(saveBounds, 500); };
  win.on('resize', () => { later(); applyZoom(); setTimeout(() => EMB?.relayout(), 60); });
  win.on('move', later);
  win.on('maximize', later); win.on('unmaximize', later);
  win.on('enter-full-screen', () => { applyZoom(); pushEvent('dsk', { fullscreen: true }); setTimeout(() => EMB?.relayout(), 300); });
  win.on('leave-full-screen', () => { applyZoom(); pushEvent('dsk', { fullscreen: false }); setTimeout(() => EMB?.relayout(), 300); });
  win.on('minimize', () => lib?.setForeground(false));
  win.on('restore', () => { lib?.setForeground(true); pushEvent('resume', {}); });
  win.on('focus', () => { lib?.setForeground(true); EMB?.focus(); });
  win.once('ready-to-show', () => win.show());
  setTimeout(() => { if (win && !win.isVisible()) win.show(); }, 6000);

  const external = u => { if (/^https?:\/\//i.test(u) || /^mailto:/i.test(u)) shell.openExternal(u); };
  win.webContents.setWindowOpenHandler(({ url }) => { external(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', (e, url) => { if (!url.startsWith(ORIGIN + '/')) { e.preventDefault(); external(url); } });
  win.webContents.on('did-finish-load', applyZoom);
  win.webContents.on('render-process-gone', () => setTimeout(() => win && !win.isDestroyed() && win.reload(), 500));

  win.webContents.on('before-input-event', (e, i) => {
    if (i.type !== 'keyDown') return;
    const ctrl = i.control || i.meta;
    if (i.key === 'F11' || (i.alt && i.key === 'Enter')) { e.preventDefault(); toggleFullscreen(); }
    else if (ctrl && (i.key === '+' || i.key === '=')) { e.preventDefault(); stepZoom(+0.1); }
    else if (ctrl && i.key === '-') { e.preventDefault(); stepZoom(-0.1); }
    else if (ctrl && i.key === '0') { e.preventDefault(); DSK.zoom = 'auto'; saveDsk(); applyZoom(); pushEvent('dsk', { zoom: 'auto' }); }
    else if (ctrl && i.key.toLowerCase() === 'r' && !i.shift) { e.preventDefault(); lib?.scan().catch(() => {}); }
    else if ((ctrl && i.shift && i.key.toLowerCase() === 'i') || i.key === 'F12') { if (DEV || process.env.RASPIGAMES_DEVTOOLS) win.webContents.toggleDevTools(); }
  });
  win.on('app-command', (e, cmd) => { if (cmd === 'browser-backward' && win.webContents.navigationHistory.canGoBack()) win.webContents.navigationHistory.goBack(); });
  win.on('closed', () => { win = null; });

  win.loadURL(ORIGIN + '/index.html');
}

// ------------------------------------------------------------------ juego DENTRO de la ventana (lib/xembed.js, X11): la barra de arriba es de la web (desktop.js)
const STREAM_BAR = 46;   // px de CSS de la barra (#dsk-sbar)
let EMB = null, STREAM_INFO = null;
/** Zona del juego en px físicos, relativa al área cliente: todo menos la barra de arriba. */
function streamRect() {
  const [w, h] = win.getContentSize();
  const sf = screen.getDisplayMatching(win.getBounds()).scaleFactor || 1;
  const bar = Math.round(STREAM_BAR * win.webContents.getZoomFactor() * sf);
  return { x: 0, y: bar, w: Math.round(w * sf), h: Math.max(1, Math.round(h * sf) - bar) };
}
/** XID de la ventana X11 de RaspiGames (Electron da 4 u 8 bytes según la plataforma). */
function xidOf() { const b = win.getNativeWindowHandle(); return b.length >= 8 ? Number(b.readBigUInt64LE(0)) : b.readUInt32LE(0); }
/** Zona (px) para un juego dentro de la ventana, o null si no se puede (no es Linux/X11). */
function embedArea() {
  if (process.platform !== 'linux' || !win || win.isDestroyed()) return null;
  try {
    const xid = xidOf();
    if (!require('./lib/xembed').supported(xid)) return null;
    const r = streamRect(); return { w: r.w, h: r.h };
  } catch { return null; }
}
function embedGame({ name, win: w, alive, gamescope, pgid }) {
  if (process.platform !== 'linux' || !win || win.isDestroyed() || EMB) return false;
  let xid = 0; try { xid = xidOf(); } catch (err) { console.log('[embed] sin XID:', err.message); return false; }
  const info = { uuid: require('./lib/library').UUID, name, inside: true, local: true };
  let e = null;
  try {
    e = require('./lib/xembed').create({
      parentXid: xid, name: w.name, rect: () => streamRect(), alive, gamescope, pgid, log: m => console.log('[embed]', m),
      onFirst: () => pushEvent('dskstream', { on: true, ...info, ready: true }),
      onGone: () => { EMB = null; STREAM_INFO = null; pushEvent('dskstream', { on: false }); if (win && !win.isDestroyed()) { win.show(); win.focus(); } },
    });
  } catch (err) { console.error('embed', err); }
  if (!e) { console.log('[embed] no se pudo incrustar (¿no es X11?) xid=' + xid); return false; }
  EMB = e; STREAM_INFO = info;
  if (win.isMinimized()) win.restore();
  pushEvent('dskstream', { on: true, ...info, ready: false });
  return true;
}

function toggleFullscreen() { if (!win) return; const f = !win.isFullScreen(); win.setFullScreen(f); DSK.fullscreen = f; saveDsk(); }
function stepZoom(d) { const z = Math.round(Math.min(3, Math.max(0.5, zoomFor(win) + d)) * 20) / 20; DSK.zoom = z; saveDsk(); applyZoom(); pushEvent('dsk', { zoom: z }); }

/** Al empezar un juego, RaspiGames se aparta (si así está en Ajustes); al terminar, vuelve al frente. */
function onRunning(on, again) {
  if (!win || win.isDestroyed()) return;
  if (on) { if (DSK.minimize && !EMB) setTimeout(() => { if (win && !win.isDestroyed() && lib && !EMB && (lib.running.size || lib.pending)) win.minimize(); }, again ? 200 : 2500); }
  else { if (win.isMinimized()) win.restore(); win.show(); win.focus(); lib.setForeground(true); pushEvent('resume', {}); }
}

// ------------------------------------------------------------------ rg://app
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
  let data; try { data = fs.readFileSync(f); } catch { return notFound(); }
  return new Response(data, { headers: { 'content-type': MIME[path.extname(f).toLowerCase()] || 'application/octet-stream', 'cache-control': 'no-cache' } });
}
function serveIndex() {
  let html = fs.readFileSync(path.join(WEB_ROOT, 'index.html'), 'utf8');
  const css = '  <link rel="stylesheet" href="/desktop/desktop.css">\n  <link rel="stylesheet" href="/local/local.css">\n';
  const js = '\n  <script src="/desktop/desktop.js"></script>\n  <script src="/local/local.js"></script>';
  html = html.replace('</head>', css + '</head>').replace(/(<script src="\/static\/widgets\.js"><\/script>)/, '$1' + js);
  if (!html.includes('/local/local.js')) html = html.replace('</body>', js + '\n</body>');
  return new Response(html, { headers: { 'content-type': MIME['.html'], 'cache-control': 'no-cache' } });
}

/** Carátula de un juego local: la imagen que ya tiene su lanzador en disco (Steam, Lutris) o la URL de Heroic, guardada en caché. */
async function serveCover(p) {
  const [, , uuid, sid] = p.split('/');
  const id = parseInt(sid, 10);
  if (uuid !== UUID || !Number.isFinite(id) || !lib) return notFound();
  const src = lib.coverOf(id);
  if (!src) return notFound();
  const ok = d => new Response(d, { headers: { 'content-type': sniff(d), 'cache-control': 'max-age=3600' } });
  if (!/^https:\/\//i.test(src)) { try { const d = fs.readFileSync(src); return d.length && d.length < 20e6 ? ok(d) : notFound(); } catch { return notFound(); } }
  const dir = path.join(DATA, 'rg-covers'); fs.mkdirSync(dir, { recursive: true });
  const f = path.join(dir, crypto.createHash('sha1').update(src).digest('hex'));
  try { const d = fs.readFileSync(f); if (d.length) return ok(d); } catch { /* */ }
  try {
    const r = await net.fetch(src, { headers: { 'User-Agent': 'RaspiGames (Desktop; app personal)' } });
    if (r.status !== 200) return notFound();
    const d = Buffer.from(await r.arrayBuffer());
    if (!d.length || d.length > 15e6 || sniff(d) === 'application/octet-stream') return notFound();
    fs.writeFileSync(f + '.tmp', d); fs.renameSync(f + '.tmp', f);
    return ok(d);
  } catch { return notFound(); }
}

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
    if (p.startsWith('/local/')) return serveFile(LOC_ROOT, p.slice('/local/'.length));
    return serveFile(WEB_ROOT, p.slice(1));
  });
}

// ------------------------------------------------------------------ datos de los juegos (webs públicas) y SteamGridDB
const HTTP_HOSTS = new Set(['store.steampowered.com', 'es.wikipedia.org', 'en.wikipedia.org']);
async function fetchText(id, url, headers = {}) {
  let status = 0, text = '';
  try {
    const r = await net.fetch(url, { headers: { 'User-Agent': `RaspiGames/${app.getVersion()} (Desktop; app personal)`, Accept: 'application/json', ...headers } });
    status = r.status; text = (await r.text()).slice(0, 2_000_000);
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

// ------------------------------------------------------------------ actualizaciones (Releases de GitHub: tags raspigames-asus-vX.Y.Z), como la APK: avisa, descarga, comprueba y se instala sola
const REPO = 'davidsmh23/raspigames';
const TAG = /^raspigames-asus-v(\d+\.\d+\.\d+)$/;
const verNum = v => String(v || '').replace(/^raspigames-asus-v/, '').split(/[.-]/).slice(0, 3).map(n => parseInt(n, 10) || 0);
const newer = (a, b) => { const x = verNum(a), y = verNum(b); for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] > y[i]; return false; };
const variant = () => (process.env.APPIMAGE ? 'appimage' : 'targz');
const ASSET = { appimage: /^RaspiGames-Asus-.*\.AppImage$/i, targz: /^RaspiGames-Asus-.*\.tar\.gz$/i };
async function latestRelease() {
  const r = await net.fetch(`https://api.github.com/repos/${REPO}/releases?per_page=40`, { headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'RaspiGames-Asus' } });
  if (r.status !== 200) throw new Error('GitHub ' + r.status);
  const list = (await r.json()).filter(x => x && !x.draft && !x.prerelease && TAG.test(x.tag_name));
  list.sort((a, b) => (newer(a.tag_name, b.tag_name) ? -1 : newer(b.tag_name, a.tag_name) ? 1 : 0));
  return list[0] || null;
}
let UPD = null, updating = false;
const selfTarget = () => (variant() === 'appimage' ? process.env.APPIMAGE || '' : path.dirname(process.execPath));
function canSelfUpdate() {
  if (DEV) return false;
  const t = selfTarget(); if (!t) return false;
  try { fs.accessSync(variant() === 'targz' ? t : path.dirname(t), fs.constants.W_OK); return true; } catch { return false; }
}
async function downloadUpdate(u, onProg) {
  const dir = path.join(app.getPath('temp'), 'raspigames-asus-update');
  fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, u.name.replace(/[^A-Za-z0-9._-]/g, '_'));
  const r = await net.fetch(u.url, { headers: { 'User-Agent': 'RaspiGames-Asus' } });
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
    const env = { ...process.env }; for (const k of ['APPIMAGE', 'APPDIR', 'ARGV0', 'OWD', 'CHROME_DESKTOP']) delete env[k];
    const wait = `while kill -0 ${process.pid} 2>/dev/null; do sleep 0.3; done; `;
    const go = args => { const c = cp.spawn('/bin/sh', ['-c', args], { detached: true, stdio: 'ignore', env }); c.unref(); };
    if (v === 'appimage') {
      const tmp = path.join(path.dirname(target), '.' + path.basename(target) + '.update');
      fs.copyFileSync(file, tmp); fs.chmodSync(tmp, 0o755); fs.renameSync(tmp, target);   // en Linux se puede sustituir aunque esté abierta
      go(wait + 'exec ' + shq(target));
    } else {
      go(wait + `tar -xzf ${shq(file)} -C ${shq(target)} --strip-components=1 && exec ${shq(path.join(target, 'raspigames-asus'))}`);
    }
    setTimeout(() => { lib?.stop(); app.exit(0); }, 600);
  } catch (e) { updating = false; pushEvent('dskupdprog', { error: String(e.message || e) }); }
}
async function checkUpdate(manual) {
  try {
    const rel = await latestRelease();
    const cur = app.getVersion();
    if (!rel || !newer(rel.tag_name, cur)) { if (manual) pushEvent('dskupdate', { none: true, version: cur }); return; }
    const version = rel.tag_name.replace(/^raspigames-asus-v/, '');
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
  setInterval(() => checkUpdate(false), 6 * 3600e3);
}

// ------------------------------------------------------------------ elegir carpetas y ficheros (página «Este Asus»)
function pick(kind) {
  const r = dialog.showOpenDialogSync(win, kind === 'folder'
    ? { title: 'Carpeta de ROMs', properties: ['openDirectory'] }
    : { title: 'Juego o programa', properties: ['openFile'], filters: [{ name: 'Juegos', extensions: ['AppImage', 'appimage', 'sh', 'desktop', 'exe', 'x86_64', 'x86', 'bin', '*'] }] });
  return r && r[0] ? r[0] : '';
}

// ------------------------------------------------------------------ puente (mismos métodos que RaspiActivity.Bridge)
const SUITE = { 'es.davidsmh.raspimusic': 'https://raspimusic.davidsmh.es', 'es.davidsmh.vinilo': 'https://raspimusic.davidsmh.es' };
const asStr = v => String(v == null ? '' : v);
const BRIDGE = {
  version: () => app.getVersion(),
  reveal: () => { if (win && !win.isVisible()) win.show(); },
  haptic: () => undefined,
  hosts: () => lib.snapshot(),
  apps: () => lib.apps(),
  add: a => { pushEvent('add', { ok: false, msg: 'error:En esta versión los juegos son los de este equipo: añádelos desde «Este Asus».', input: a }); },
  remove: () => undefined,
  pair: u => { pushEvent('pair', { uuid: u, ok: true, msg: 'ok' }); },
  unpair: u => { pushEvent('unpair', { uuid: u, ok: false, msg: 'error:Este equipo no se puede desemparejar.' }); },
  wake: u => { pushEvent('wake', { uuid: u, ok: false, msg: 'online' }); },
  launch: (u, id) => { lib.launch(parseInt(id, 10)); },
  quit: () => { lib.quit(); },
  streamPrefs: () => JSON.stringify({ list_resolution: 'Native', list_fps: '60' }),
  setStreamPref: () => false,
  defaultBitrate: () => 20000,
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
  // ---- capa de PC (desktop.js)
  dskInfo: () => JSON.stringify({ ...DSK, zoomNow: win ? zoomFor(win) : 1, fullscreenNow: !!win?.isFullScreen(), platform: process.platform, native: nativeSize(), moonlight: true, local: true, data: DATA }),
  dskSet: (k, v) => {
    if (k === 'zoom') { DSK.zoom = v === 'auto' ? 'auto' : Math.min(3, Math.max(0.5, +v || 1)); saveDsk(); applyZoom(); return true; }
    if (k === 'minimize') { DSK.minimize = v === 'true' || v === true; saveDsk(); return true; }
    if (k === 'skip') { DSK.skipVersion = String(v || ''); saveDsk(); return true; }
    if (k === 'fullscreen') { const f = v === 'true' || v === true; DSK.fullscreen = f; saveDsk(); win?.setFullScreen(f); return true; }
    return false;
  },
  dskFullscreen: () => { toggleFullscreen(); return !!win?.isFullScreen(); },
  dskOpenFolder: () => { shell.openPath(DATA); },
  dskStream: () => JSON.stringify(EMB ? { on: true, ...STREAM_INFO, ready: !!EMB.count() } : { on: false }),
  dskStreamEnd: () => true,
  dskStreamFocus: () => { EMB?.focus(); return true; },
  dskUpdate: () => { installUpdate(); return true; },
  // ---- solo esta versión (local.js)
  locInfo: () => JSON.stringify(lib.info()),
  locScan: () => { lib.scan().then(n => pushEvent('locscan', { ok: true, n })).catch(e => pushEvent('locscan', { ok: false, msg: String(e.message || e) })); return true; },
  locSource: (k, on) => lib.setSource(asStr(k), on === true || on === 'true'),
  locPick: kind => pick(asStr(kind)),
  locAddRom: (dir, sys, cmd) => lib.addRom(asStr(dir), asStr(sys), cmd ? require('./lib/util').splitCommand(asStr(cmd)) : null),
  locRomCmd: (dir, cmd) => lib.setRomCmd(asStr(dir), asStr(cmd)),
  locRemoveRom: dir => lib.removeRom(asStr(dir)),
  locAddGame: (file, plat) => lib.addManual(asStr(file), plat ? asStr(plat) : null) || '',
  locEditGame: (id, patch) => { try { return lib.editManual(asStr(id), JSON.parse(asStr(patch))); } catch { return false; } },
  locRemoveGame: id => lib.removeManual(asStr(id)),
  locOpenPath: p => { p = asStr(p); if (p.startsWith('/')) shell.openPath(p); },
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
  registerProtocol();
  lib = new Library(DATA, pushEvent, { onRunning, embedWin: embedGame, embedArea, screen: () => { try { return nativeSize(); } catch { return { w: 1920, h: 1080 }; } } });
  lib.start();
  createWindow();
  scheduleUpdates();
  if (process.env.RG_SMOKE) smokeTest();
  if (process.env.RG_LAUNCH) launchTest(process.env.RG_LAUNCH);
  if (process.env.RG_SHOT) shots(process.env.RG_SHOT);
});

/** Prueba a mano (RG_LAUNCH=<parte del nombre>): escanea y lanza ese juego sin clics (para ver cómo se abre). */
function launchTest(q) {
  win.webContents.once('did-finish-load', () => setTimeout(async () => {
    await lib.scan().catch(() => {});
    const g = [...lib.games.values()].find(x => x.name.toLowerCase().includes(String(q).toLowerCase()));
    const id = g && [...lib.byId].find(([, k]) => k === g.key)?.[0];
    if (!id) return console.log('RG_LAUNCH no encuentro «' + q + '»');
    console.log('RG_LAUNCH lanzando «' + g.name + '»');
    lib.launch(id);
  }, 3000));
}

/** Capturas para revisar la interfaz (RG_SHOT=<carpeta>; RG_SHOT_PAGES="home,hosts,settings"). */
function shots(dir) {
  const pages = (process.env.RG_SHOT_PAGES || 'home,hosts,settings').split(',');
  win.webContents.once('did-finish-load', () => setTimeout(async () => {
    for (const p of pages) {
      await win.webContents.executeJavaScript(`location.hash = '#/${p}'`);
      await new Promise(r => setTimeout(r, 2500));
      const img = await win.webContents.capturePage();
      fs.writeFileSync(path.join(dir, p.replace(/\W+/g, '_') + '.png'), img.toPNG());
    }
    app.exit(0);
  }, 4000));
}

/** Prueba de humo (RG_SMOKE=1): la web carga con las dos capas, el puente responde y «Este Asus» aparece como equipo. */
function smokeTest() {
  const fail = m => { console.log('RG_SMOKE fail ' + m); app.exit(1); };
  setTimeout(() => fail('timeout'), 60000);
  win.webContents.once('did-finish-load', () => setTimeout(async () => {
    try {
      const r = await win.webContents.executeJavaScript(`({ n: typeof RaspiNative, hosts: JSON.parse(RaspiNative.hosts()).length, dsk: document.documentElement.classList.contains('dsk-app'),
        loc: document.documentElement.classList.contains('loc-app'), page: !!document.querySelector('.page'), rail: !!document.querySelector('.rail .tab'),
        info: typeof JSON.parse(RaspiNative.locInfo()).total })`);
      console.log('RG_SMOKE ' + JSON.stringify(r));
      if (r.n === 'object' && r.hosts === 1 && r.dsk && r.loc && r.page && r.rail && r.info === 'number') { console.log('RG_SMOKE ok'); app.exit(0); } else fail('checks');
    } catch (e) { fail(e.message); }
  }, 3000));
}
app.on('window-all-closed', () => { lib?.stop(); app.quit(); });
