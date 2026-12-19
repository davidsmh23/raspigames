'use strict';
/**
 * Juegos del catálogo de Wolf jugados EN el Asus, sin streaming y sin Docker en marcha.
 *
 * Cada juego del catálogo es un contenedor (imagen + montajes + startup-app.sh). Aquí se reproduce ese contenedor con lo
 * que hay en el propio equipo, para que el script de arranque de play-games funcione TAL CUAL (mismas rutas):
 *  - /roms, /emu, /play-emu… → los MISMOS recursos Samba de la Pi que usa Wolf (volúmenes CIFS de Docker), montados aquí
 *    con rclone (FUSE, sin root). ROMs y partidas siguen viviendo solo en la Pi.
 *  - /opt/retro, /opt/ryujinx, /opt/rpcs3, /opt/eglantine, /opt/prismlauncher → copiados UNA vez de la imagen local
 *    (docker cp; caché por id de imagen: si play-games actualiza la imagen, se vuelve a copiar). Misma versión que en streaming.
 *  - /opt/gow → sustitutos mínimos (gow_log y un «launcher» que abre el juego directamente: aquí no hay sway, la pantalla
 *    es la del escritorio).
 *  - Todo dentro de bubblewrap (espacio de nombres de usuario, sin root) con el resto del sistema del Asus: GPU, Wayland,
 *    sonido y mandos son los del escritorio. Los juegos van a la RTX (PRIME render offload).
 * El streaming no cambia: Wolf sigue usando sus contenedores y sus montajes.
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const cp = require('child_process');
const U = require('./util');

const OPT_DIRS = ['/opt/retro', '/opt/ryujinx', '/opt/rpcs3', '/opt/eglantine', '/opt/prismlauncher'];
const STARTUP = '/opt/gow/startup-app.sh';

const run = (bin, args, opts = {}) => new Promise((resolve) => {
  cp.execFile(bin, args, { timeout: opts.timeout || 60e3, maxBuffer: 64 << 20, env: opts.env || process.env, input: opts.input }, (err, stdout, stderr) =>
    resolve({ ok: !err, code: err ? (err.code ?? 1) : 0, out: String(stdout || ''), err: String(stderr || (err && err.message) || '') }));
});
const runInput = (bin, args, input, env) => new Promise((resolve) => {
  const c = cp.spawn(bin, args, { env: env || process.env });
  let out = '', err = '';
  c.stdout.on('data', d => out += d); c.stderr.on('data', d => err += d);
  c.on('error', e => resolve({ ok: false, out, err: String(e.message || e) }));
  c.on('close', code => resolve({ ok: code === 0, out, err }));
  c.stdin.end(input);
});

/** «src:dst[:ro]» de la lista mounts de Wolf. src es una ruta absoluta (carpeta del PC) o el nombre de un volumen de Docker. */
function parseMount(m) {
  const parts = String(m).split(':');
  if (parts.length < 2) return null;
  const ro = parts.length > 2 && /^ro$/i.test(parts[parts.length - 1]);
  const src = parts[0], dst = parts.slice(1, ro ? -1 : undefined).join(':');
  if (!src || !dst.startsWith('/')) return null;
  return { src, dst, ro, volume: !src.startsWith('/') };
}

/** «//192.168.1.65/PlayRoms/sub» + «username=…,password=…,ro» (opciones del volumen CIFS) → datos para rclone. */
function parseCifs(device, o) {
  const m = String(device || '').match(/^\/\/([^/]+)\/(.+)$/);
  if (!m) return null;
  const opts = {};
  for (const kv of String(o || '').split(',')) { const i = kv.indexOf('='); if (i > 0) opts[kv.slice(0, i)] = kv.slice(i + 1); else if (kv) opts[kv] = true; }
  return { host: m[1], share: m[2].replace(/\/+$/, ''), user: opts.username || opts.user || '', pass: opts.password || opts.pass || '', ro: !!opts.ro };
}

const isMounted = dir => { try { return fs.readFileSync('/proc/self/mountinfo', 'utf8').split('\n').some(l => l.split(' ')[4] === dir); } catch { return false; } };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const safeName = s => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9._-]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 80) || 'juego';

class Native {
  /** opts: {home, env, cache} */
  constructor(opts = {}) {
    this.home = opts.home || os.homedir();
    this.env = opts.env || process.env;
    this.cache = opts.cache || path.join(this.home, '.cache', 'raspigames-asus');
    this.mounts = new Map();   // volumen → carpeta montada
    this.busy = new Map();     // claves de trabajos en curso (montaje / copia de imagen) → promesa
  }

  which(bin) { return U.which(bin, this.env.PATH); }

  /** Qué falta en este equipo para jugar a los juegos del catálogo (para la página «Este Asus»). */
  requirements() {
    const miss = [];
    if (!this.which('bwrap')) miss.push('bubblewrap');
    if (!this.which('rclone')) miss.push('rclone');
    if (!this.which('docker')) miss.push('docker');
    if (!fs.existsSync('/usr/bin/fusermount3') && !this.which('fusermount3')) miss.push('fuse3');
    return miss;
  }
  needsRetroarch(g) { return /\bretroarch\b/.test(this.readScript(g) || ''); }

  once(key, fn) {
    if (this.busy.has(key)) return this.busy.get(key);
    const p = fn().finally(() => this.busy.delete(key));
    this.busy.set(key, p); return p;
  }

  // ---------------------------------------------------------------- recursos de la Pi (volúmenes CIFS de Wolf → rclone)
  async volume(name) {
    const r = await run('docker', ['volume', 'inspect', name, '--format', '{{json .Options}}']);
    if (!r.ok) throw new Error(`No encuentro el volumen «${name}» de Docker (lo crea play-games).`);
    let o = {}; try { o = JSON.parse(r.out) || {}; } catch { /* */ }
    const c = parseCifs(o.device, o.o);
    if (!c) throw new Error(`El volumen «${name}» no es una carpeta de la Pi (CIFS).`);
    return c;
  }

  mountDir(name) { return path.join(this.cache, 'pi', safeName(name)); }

  ensureMount(name) {
    const dir = this.mountDir(name);
    if (isMounted(dir)) { this.mounts.set(name, dir); return Promise.resolve(dir); }
    return this.once('mount:' + name, async () => {
      const rclone = this.which('rclone');
      if (!rclone) throw new Error('Falta rclone para leer las ROMs y partidas de la Pi. Instálalo: sudo pacman -S rclone');
      const v = await this.volume(name);
      const ob = await runInput(rclone, ['obscure', '-'], v.pass);
      if (!ob.ok) throw new Error('rclone obscure: ' + ob.err.trim());
      fs.mkdirSync(dir, { recursive: true });
      const vfs = path.join(this.cache, 'rclone', safeName(name));
      const args = ['mount', `:smb:${v.share}`, dir, '--daemon', '--daemon-wait', '20s',
        '--smb-host', v.host, '--smb-user', v.user, '--smb-pass', ob.out.trim(),
        '--cache-dir', vfs, '--dir-cache-time', '20s', '--poll-interval', '0', '--log-level', 'NOTICE',
        '--log-file', path.join(this.cache, 'rclone-' + safeName(name) + '.log')];
      if (v.ro) args.push('--read-only', '--vfs-cache-mode', 'off');
      else args.push('--vfs-cache-mode', 'writes', '--vfs-write-back', '1s');   // la partida llega a la Pi un segundo después de cerrarse el fichero
      const r = await run(rclone, args, { timeout: 40e3 });
      for (let i = 0; i < 40 && !isMounted(dir); i++) await sleep(250);
      if (!isMounted(dir)) throw new Error(`No se pudo montar «${v.share}» de la Pi (${v.host}). ${r.err.trim().split('\n').pop() || ''}`);
      this.mounts.set(name, dir);
      return dir;
    });
  }

  /** Desmonta lo que montó esta app (al salir). */
  unmountAll() {
    for (const dir of this.mounts.values()) { try { cp.execFileSync('fusermount3', ['-u', '-z', dir], { timeout: 5000, stdio: 'ignore' }); } catch { /* */ } }
    this.mounts.clear();
  }

  // ---------------------------------------------------------------- emuladores: copiados de la imagen de Wolf
  async imageDir(image) {
    const r = await run('docker', ['image', 'inspect', image, '--format', '{{.Id}}']);
    if (!r.ok) throw new Error(`No está la imagen «${image}» en este equipo.`);
    const id = r.out.trim().replace(/^sha256:/, '').slice(0, 16);
    const dir = path.join(this.cache, 'img', id);
    if (fs.existsSync(path.join(dir, '.ok'))) return dir;
    return this.once('img:' + id, async () => {
      const tmp = dir + '.tmp';
      fs.rmSync(tmp, { recursive: true, force: true }); fs.mkdirSync(path.join(tmp, 'opt'), { recursive: true });
      const name = 'raspigames-asus-copy-' + id;
      await run('docker', ['rm', '-f', name]);
      const c = await run('docker', ['create', '--name', name, image, 'true']);
      if (!c.ok) throw new Error('docker create: ' + c.err.trim());
      try {
        for (const d of OPT_DIRS) {
          const t = await run('docker', ['cp', `${name}:${d}`, path.join(tmp, d)], { timeout: 15 * 60e3 });
          if (!t.ok && !/no such file|could not find/i.test(t.err)) throw new Error('docker cp: ' + t.err.trim());
        }
      } finally { await run('docker', ['rm', '-f', name]); }
      fs.writeFileSync(path.join(tmp, '.ok'), image + '\n');
      fs.rmSync(dir, { recursive: true, force: true }); fs.renameSync(tmp, dir);
      // copias de imágenes viejas: fuera (pueden ser de cientos de MB)
      try { for (const n of fs.readdirSync(path.dirname(dir))) if (n.endsWith('.tmp')) fs.rmSync(path.join(path.dirname(dir), n), { recursive: true, force: true }); } catch { /* */ }
      return dir;
    });
  }

  // ---------------------------------------------------------------- sustitutos de /opt/gow y órdenes que la imagen trae en /usr/local/bin
  shimDir() {
    const d = path.join(this.cache, 'gow');
    const files = {
      'bash-lib/utils.sh': 'gow_log() { echo "[$(date "+%F %T")] $*"; }\n',
      // sin sway: el juego se abre directamente en el escritorio (si hay gamescope, envuelve a todo el sandbox desde fuera: ver prepare())
      'launch-comp.sh': 'source /opt/gow/bash-lib/utils.sh\nlauncher() { gow_log "[local] Starting: $*"; exec "$@"; }\n',
      'startup.d/.keep': '',
      'bin/rpcs3': '#!/bin/sh\nexec /opt/rpcs3/AppRun "$@"\n',
      'bin/eglantine': '#!/bin/sh\nexec /opt/eglantine/AppRun "$@"\n',
      'bin/eden-cli': '#!/bin/sh\nexec /opt/eglantine/usr/bin/eden-cli "$@"\n',
      'bin/prismlauncher': '#!/bin/sh\nexec /opt/prismlauncher/PrismLauncher "$@"\n',
    };
    for (const [f, txt] of Object.entries(files)) {
      const p = path.join(d, f);
      let cur = null; try { cur = fs.readFileSync(p, 'utf8'); } catch { /* */ }
      if (cur !== txt) { fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, txt, { mode: f.startsWith('bin/') ? 0o755 : 0o644 }); }
    }
    return d;
  }

  readScript(g) {
    const m = (g.launch.wolf.mounts || []).map(parseMount).find(x => x && x.dst === STARTUP);
    if (!m || m.volume) return null;
    try { return fs.readFileSync(m.src, 'utf8'); } catch { return null; }
  }

  /** Jugador = el de play-games (players.json en la Pi): el «legacy» (las partidas de siempre). Wolf lo deduce del dispositivo de Moonlight. */
  sessionId(emuDir) {
    if (this.env.RASPIGAMES_PLAYER_SESSION) return this.env.RASPIGAMES_PLAYER_SESSION;
    if (!emuDir) return '';
    try {
      const p = JSON.parse(fs.readFileSync(path.join(emuDir, 'players.json'), 'utf8'));
      const players = p.players || {};
      const pick = Object.values(players).find(x => x && x.legacy) || players[p.default] || {};
      return (pick.moonlight_clients || [])[0] || '';
    } catch { return ''; }
  }

  /**
   * Prepara (monta la Pi y copia el emulador) y devuelve {cmd, cwd, env} para lanzar el juego. g = juego de lib/play.js.
   * size = {w, h} de la pantalla (lo que en Wolf es la resolución del cliente).
   */
  async prepare(g, size = { w: 1920, h: 1080 }, embedArea = null) {
    const w = g.launch && g.launch.wolf;
    if (!w) throw new Error('Este juego no es del catálogo de Wolf.');
    const steam = /^Wolfsteam(\d+)$/.exec(w.name || '') || /start-steam-(\d+)\.sh/.exec((w.mounts || []).join(' '));
    if (steam) return this.prepareSteam(steam[1]);
    const miss = this.requirements();
    if (miss.length) throw new Error('Faltan en este equipo: ' + miss.join(', ') + '. Instálalos con: sudo pacman -S ' + miss.join(' '));
    const script = this.readScript(g);
    if (!script) throw new Error('No encuentro el script de arranque de este juego (~/play/apps).');
    if (/\bretroarch\b/.test(script) && !this.which('retroarch')) throw new Error('Falta RetroArch en este equipo. Instálalo: sudo pacman -S retroarch');

    const mounts = (w.mounts || []).map(parseMount).filter(Boolean);
    const [img] = await Promise.all([
      this.imageDir(w.image),
      ...mounts.filter(m => m.volume).map(m => this.ensureMount(m.src)),
    ]);
    const gow = this.shimDir();
    const homeDir = path.join(this.cache, 'home', safeName(g.name));
    fs.mkdirSync(homeDir, { recursive: true });

    // ---- raíz del entorno: el sistema del Asus + las rutas del contenedor
    // sin --die-with-parent ni --new-session: el juego sigue si se cierra RaspiGames, y «Cerrar juego» mata su grupo de procesos entero
    const a = ['--tmpfs', '/'];
    for (const d of ['usr', 'etc', 'var', 'srv']) if (fs.existsSync('/' + d)) a.push('--ro-bind', '/' + d, '/' + d);
    for (const l of ['bin', 'sbin', 'lib', 'lib64']) { try { a.push('--symlink', fs.readlinkSync('/' + l), '/' + l); } catch { if (fs.existsSync('/' + l)) a.push('--ro-bind', '/' + l, '/' + l); } }
    a.push('--dev-bind', '/dev', '/dev', '--proc', '/proc', '--ro-bind', '/sys', '/sys', '--bind', '/run', '/run', '--bind', '/tmp', '/tmp');
    a.push('--dir', '/home', '--bind', this.home, this.home, '--dir', '/home/retro', '--bind', homeDir, '/home/retro');
    a.push('--dir', '/opt');
    try { for (const n of fs.readdirSync('/opt')) if (!OPT_DIRS.includes('/opt/' + n) && !['gow', 'play', 'proton'].includes(n)) a.push('--ro-bind', '/opt/' + n, '/opt/' + n); } catch { /* */ }
    for (const d of OPT_DIRS) if (fs.existsSync(path.join(img, d))) a.push('--bind', path.join(img, d), d);   // es nuestra copia: Prism, p. ej., ajusta permisos de su carpeta
    a.push('--ro-bind', path.join(gow, 'bash-lib'), '/opt/gow/bash-lib', '--ro-bind', path.join(gow, 'launch-comp.sh'), '/opt/gow/launch-comp.sh',
      '--ro-bind', path.join(gow, 'startup.d'), '/opt/gow/startup.d', '--ro-bind', path.join(gow, 'bin'), '/opt/gow/bin');
    let emuDir = null;
    for (const m of mounts) {
      const src = m.volume ? this.mounts.get(m.src) : m.src;
      if (!src || !fs.existsSync(src)) continue;
      if (m.dst === '/emu' || m.dst === '/play-emu') emuDir = emuDir || src;
      a.push(m.ro ? '--ro-bind' : '--bind', src, m.dst);
    }

    // ---- entorno: el del escritorio + lo que Wolf da al contenedor
    const env = { ...this.env };
    for (const k of ['APPIMAGE', 'APPDIR', 'ARGV0', 'OWD', 'CHROME_DESKTOP', 'ELECTRON_RUN_AS_NODE', 'GDK_BACKEND', 'ORIGINAL_XDG_CURRENT_DESKTOP']) delete env[k];
    if (env.LD_LIBRARY_PATH && this.env.APPDIR) env.LD_LIBRARY_PATH = env.LD_LIBRARY_PATH.split(':').filter(p => !p.startsWith(this.env.APPDIR)).join(':') || undefined;
    if (!env.LD_LIBRARY_PATH) delete env.LD_LIBRARY_PATH;
    for (const kv of w.env || []) { const i = kv.indexOf('='); if (i > 0) env[kv.slice(0, i)] = kv.slice(i + 1); }
    delete env.RUN_SWAY; delete env.RUN_GAMESCOPE; delete env.GOW_REQUIRED_DEVICES;
    Object.assign(env, {
      HOME: '/home/retro', USER: env.USER || 'cuphead',
      PATH: '/opt/gow/bin:/usr/local/bin:/usr/bin:/usr/games',
      GAMESCOPE_WIDTH: String(size.w), GAMESCOPE_HEIGHT: String(size.h), GAMESCOPE_REFRESH: '60',
      // a la RTX (el escritorio va en la Intel)
      __NV_PRIME_RENDER_OFFLOAD: '1', __GLX_VENDOR_LIBRARY_NAME: 'nvidia', __VK_LAYER_NV_optimus: 'NVIDIA_only',
      RASPIGAMES_LOCAL: '1',
    });
    const sid = this.sessionId(emuDir); if (sid) env.WOLF_SESSION_ID = sid;
    // juegos de Windows antiguos: escritorio virtual de Wine a resolución nativa (ver lib/hypr.js y lib/xembed.js)
    const win = require('./hypr').winDesktop(script);
    // gamescope (ampliar el juego) es EXPERIMENTAL: en el Asus el juego se cierra solo al arrancar dentro de él; de momento solo con RASPIGAMES_GAMESCOPE=1
    const gs = win && this.env.RASPIGAMES_GAMESCOPE === '1' && this.which('gamescope');
    let cmd = [this.which('bwrap'), ...a, '--chdir', '/home/retro', 'bash', STARTUP];
    if (gs) {
      // gamescope amplía el juego a la pantalla (lo que en Wolf hace sway con `output scale`). Va FUERA del sandbox: dentro, /tmp/.X11-unix (de root)
      // se ve como «nobody» y su Xwayland no arranca. Con zona de incrustación, como cliente X11 (sin WAYLAND_DISPLAY) para poder meterlo en la ventana.
      const g = [gs, '-w', String(win.w), '-h', String(win.h), '-S', 'integer'];
      if (embedArea) { g.push('-W', String(embedArea.w), '-H', String(embedArea.h)); delete env.WAYLAND_DISPLAY; env.SDL_VIDEODRIVER = 'x11'; }
      else g.push('-W', String(size.w), '-H', String(size.h), '-f');
      const bi = cmd.indexOf('--chdir');
      cmd = ['/usr/bin/env', `HOME=${this.home}`, ...g, '--', ...cmd.slice(0, bi), '--setenv', 'HOME', '/home/retro', '--setenv', 'ENABLE_GAMESCOPE_WSI', '0', ...cmd.slice(bi)];
    }
    return { cmd, cwd: this.home, env, local: true, win, upscale: !!gs, embedded: !!(gs && embedArea) };
  }

  /** Steam: el juego tiene que estar instalado en el Steam de este escritorio (bibliotecas de ~/.local/share/Steam). */
  prepareSteam(appid) {
    const S = require('./sources');
    for (const root of S.steamRoots(this.home)) for (const lib of S.steamLibraries(root)) {
      if (fs.existsSync(path.join(lib, 'steamapps', `appmanifest_${appid}.acf`))) {
        const steam = this.which('steam') || '/usr/bin/steam';
        return { cmd: [steam, `steam://rungameid/${appid}`], cwd: this.home, env: { ...this.env }, launcher: true };
      }
    }
    throw new Error('Este juego de Steam no está instalado en el Steam de este escritorio. Instálalo desde Steam (o añade la biblioteca ~/play/data/games/installs/Steam en Steam → Almacenamiento).');
  }
}

module.exports = { Native, parseMount, parseCifs, safeName };
