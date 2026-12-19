'use strict';
/**
 * «Este Asus» para la web de RaspiGames: hace de ÚNICO equipo (siempre en línea y emparejado) y sus juegos son los instalados aquí.
 * La web habla con él igual que con un equipo de Sunshine/Wolf (hosts, apps, launch, quit y los mismos eventos), pero jugar
 * es abrir el juego en este ordenador: nada de streaming ni de red.
 *
 * Configuración en <datos>/local.json:
 *   { sources: {play, steam, heroic, lutris, desktop: bool}, roms: [{dir, system, cmd:[…%ROM%…]}], manual: [{id, name, cmd, cwd, file, platform}] }
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const cp = require('child_process');
const crypto = require('crypto');
const S = require('./sources');
const W = require('./play');
const { Native } = require('./native');
const P = require('./procs');
const U = require('./util');
const H = require('./hypr');

const UUID = 'este-equipo-local';
const POLL_MS = 3000, POLL_BG_MS = 10000, GRACE_MS = 90000, RESCAN_MS = 10 * 60e3;
const ORDER = ['manual', 'steam', 'heroic', 'lutris', 'play', 'rom', 'desktop'];   // con el mismo nombre en dos fuentes, manda la primera (lo instalado aquí antes que el catálogo de Wolf)

/** Nombre del equipo: «ASUS ROG Ally RC71L» si es un Asus (de /sys/class/dmi), si no, el nombre de la máquina. */
function machineName(dmi = '/sys/class/dmi/id') {
  const rd = f => { try { return fs.readFileSync(path.join(dmi, f), 'utf8').trim(); } catch { return ''; } };
  const vendor = rd('sys_vendor'), product = rd('product_name'), family = rd('product_family');
  if (/asus/i.test(vendor)) {
    const p = [family && !/^(asus|to be filled)/i.test(family) && !product.includes(family) ? family : '', product].filter(Boolean).join(' ');
    return ('ASUS ' + p.replace(/^asus\s*/i, '')).trim();
  }
  return os.hostname() || 'Este ordenador';
}

class Library {
  /** dir = carpeta de datos; emit(tipo, datos) → web; opts: {home, env, procDir, onRunning(bool)} */
  constructor(dir, emit, opts = {}) {
    this.dir = dir; this.emit = emit;
    this.home = opts.home || os.homedir();
    this.env = opts.env || process.env;
    this.procDir = opts.procDir || '/proc';
    this.onRunning = opts.onRunning || (() => {});
    this.screen = opts.screen || (() => ({ w: 1920, h: 1080 }));
    this.embedArea = opts.embedArea || (() => null);   // → {w, h} de la zona de la ventana de RaspiGames donde cabe un juego, o null si no se puede incrustar
    this.embedWin = opts.embedWin || (() => false);   // ({key, name, win, alive}) → true si el juego va dentro de la ventana de RaspiGames
    this.native = new Native({ home: this.home, env: this.env });
    this.file = path.join(dir, 'local.json');
    this.cfg = this.loadCfg();
    this.name = opts.name || machineName();
    this.games = new Map();      // key → juego
    this.byId = new Map();       // id numérico (el de la web) → key
    this.running = new Map();    // key → [pid…]
    this.tracked = new Map();    // key → pgid lanzado aquí (no para los lanzadores tipo Steam)
    this.pending = null;         // {key, at}: recién lanzado, aún sin proceso visto
    this.foreground = true;
    this.scanning = null; this.scannedAt = 0;
    this.lastPushed = '';
    // lo de la última vez, para pintar al instante
    try { for (const g of JSON.parse(fs.readFileSync(path.join(dir, 'games-cache.json'), 'utf8'))) this.put(g); } catch { /* */ }
  }

  // ---------------------------------------------------------------- configuración
  loadCfg() {
    let c = {}; try { c = JSON.parse(fs.readFileSync(this.file, 'utf8')) || {}; } catch { /* primera vez */ }
    return {
      sources: { play: true, steam: true, heroic: true, lutris: true, desktop: true, ...(c.sources || {}) },
      roms: Array.isArray(c.roms) ? c.roms : null,   // null = aún sin decidir: se rellenan solas con lo que haya (EmuDeck, ~/ROMs…)
      manual: Array.isArray(c.manual) ? c.manual : [],
    };
  }
  saveCfg() { const t = this.file + '.tmp'; fs.writeFileSync(t, JSON.stringify(this.cfg, null, 1)); fs.renameSync(t, this.file); }

  // ---------------------------------------------------------------- juegos
  put(g) {
    const id = U.stableId(g.key);
    this.games.set(g.key, { ...g, id });
    this.byId.set(id, g.key);
  }
  /** Mira todas las fuentes y rehace la lista. Devuelve una promesa (las llamadas que se solapan comparten la misma). */
  scan() {
    if (this.scanning) return this.scanning;
    this.scanning = (async () => {
      const ctx = { home: this.home, env: this.env };
      if (this.cfg.roms === null) {   // la primera vez: carpetas de ROMs con estructura conocida y su emulador, si lo hay
        this.cfg.roms = S.suggestRomFolders(this.home).map(f => ({ ...f, cmd: S.detectEmulator(f.system, ctx) })).filter(f => f.cmd);
        try { this.saveCfg(); } catch { /* */ }
      }
      const src = this.cfg.sources, safe = f => { try { return f(); } catch (e) { console.error(e); return []; } };
      const lists = await Promise.all([
        safe(() => S.scanManual({ manual: this.cfg.manual })),
        src.play ? safe(() => W.scanPlay(ctx)) : [],
        src.steam ? safe(() => S.scanSteam(ctx)) : [],
        src.heroic ? safe(() => S.scanHeroic(ctx)) : [],
        src.lutris ? Promise.resolve(safe(() => S.scanLutris(ctx))).catch(() => []) : [],
        safe(() => S.scanRoms({ folders: this.cfg.roms || [] })),
        src.desktop ? safe(() => S.scanDesktop(ctx)) : [],
      ]);
      const all = [].concat(...lists);
      all.sort((a, b) => ORDER.indexOf(a.source) - ORDER.indexOf(b.source));
      const seen = new Set(), keep = [];
      for (const g of all) {
        const k = U.normName(g.name) + '|' + (g.platform || '');
        if (seen.has(k)) continue;
        seen.add(k); keep.push(g);
      }
      this.games.clear(); this.byId.clear();
      for (const g of keep) this.put(g);
      this.scannedAt = Date.now();
      try { fs.writeFileSync(path.join(this.dir, 'games-cache.json'), JSON.stringify(keep)); } catch { /* */ }
      this.push(true);
      return keep.length;
    })().finally(() => { this.scanning = null; });
    return this.scanning;
  }

  /** Lo que ve la web como lista de juegos del equipo: [{id, name, hdr}]. La consola va en el nombre («Juego · PS2»), como hace Wolf. */
  appList() {
    return [...this.games.values()].map(g => ({ id: g.id, name: g.platform ? `${g.name} · ${g.platform}` : g.name, hdr: false }));
  }
  apps() { return JSON.stringify(this.appList()); }
  sig() { let h = 0; const s = JSON.stringify(this.appList()); for (let i = 0; i < s.length; i++) h = (Math.imul(31, h) + s.charCodeAt(i)) | 0; return h; }

  runningId() {
    const k = this.running.keys().next().value || (this.pending && this.pending.key);
    return k && this.games.has(k) ? this.games.get(k).id : 0;
  }
  hostJson() {
    return { uuid: UUID, name: this.name, state: 'online', pair: 'paired', addr: null, manual: null, local: null, remote: null, mac: false, running: this.runningId(), apps: this.sig() };
  }
  snapshot() { return JSON.stringify([this.hostJson()]); }
  push(force) {
    const s = this.snapshot();
    if (!force && s === this.lastPushed) return;
    this.lastPushed = s;
    this.emit('hosts', JSON.parse(s));
  }

  // ---------------------------------------------------------------- sondeo de procesos
  start() {
    if (this.started) return;
    this.started = true;
    const tick = () => {
      if (!this.started) return;
      try { this.poll(); } catch (e) { console.error(e); }
      if (Date.now() - this.scannedAt > RESCAN_MS && !this.running.size) this.scan().catch(() => {});
      this.timer = setTimeout(tick, this.foreground || this.running.size || this.pending ? POLL_MS : POLL_BG_MS);
    };
    this.scan().catch(e => console.error(e)).finally(() => { if (this.started) this.timer = setTimeout(tick, 200); });
  }
  stop() { this.started = false; clearTimeout(this.timer); this.timer = null; }
  setForeground(v) { this.foreground = v; }

  poll() {
    const before = this.running.size > 0 || !!this.pending;
    for (const [k, pg] of this.tracked) { try { process.kill(-pg, 0); } catch { this.tracked.delete(k); } }
    const procs = P.listProcs(this.procDir);
    this.running = P.runningGames(procs, [...this.games.values()], this.tracked);
    if (this.pending && !this.preparing && (this.running.has(this.pending.key) || Date.now() - this.pending.at > GRACE_MS)) this.pending = null;
    const after = this.running.size > 0 || !!this.pending;
    if (before !== after) this.onRunning(after);
    this.push();
  }

  // ---------------------------------------------------------------- jugar y cerrar
  launch(id) {
    const key = this.byId.get(id), g = key && this.games.get(key);
    if (!g) return this.emit('launch', { uuid: UUID, ok: false, msg: 'error:Ese juego ya no está en este equipo. Vuelve a buscar juegos.' });
    if (this.running.has(key)) { this.emit('launch', { uuid: UUID, ok: true, msg: 'running' }); this.onRunning(true, true); return; }
    if (g.launch && g.launch.wolf) {   // catálogo de Wolf: montar la Pi y copiar el emulador (la primera vez tarda) y luego lanzar igual que los demás
      if (this.preparing) return this.emit('launch', { uuid: UUID, ok: false, msg: 'error:Ya se está preparando otro juego.' });
      this.preparing = key; this.pending = { key, at: Date.now() }; this.push(true);
      this.native.prepare(g, this.screen(), this.embedArea()).then(l => { this.preparing = null; this.spawnGame(key, g, l); })
        .catch(e => { this.preparing = null; this.pending = null; this.push(true); this.emit('launch', { uuid: UUID, ok: false, msg: 'error:' + (e.message || e) }); });
      return;
    }
    this.spawnGame(key, g, g.launch || {});
  }

  /** l = {cmd, cwd, env?, launcher?} */
  spawnGame(key, g, l) {
    const cmd = l.cmd;
    if (!cmd || !cmd.length) return this.emit('launch', { uuid: UUID, ok: false, msg: 'error:No sé cómo abrir este juego.' });
    const bin = cmd[0].includes('/') ? cmd[0] : U.which(cmd[0], this.env.PATH);
    if (!bin) return this.emit('launch', { uuid: UUID, ok: false, msg: `error:No se encuentra «${cmd[0]}» en este equipo.` });
    const cwd = l.cwd && U.isDir(l.cwd) ? l.cwd : this.home;
    const env = l.env ? { ...l.env } : { ...this.env };
    for (const k of ['APPIMAGE', 'APPDIR', 'ARGV0', 'OWD', 'CHROME_DESKTOP', 'ELECTRON_RUN_AS_NODE', 'GDK_BACKEND']) delete env[k];
    // las librerías de la AppImage de RaspiGames no deben colarse en el juego
    if (!l.env && env.LD_LIBRARY_PATH && this.env.APPDIR) env.LD_LIBRARY_PATH = env.LD_LIBRARY_PATH.split(':').filter(p => !p.startsWith(this.env.APPDIR)).join(':');
    let child;
    try {
      child = cp.spawn(bin, cmd.slice(1), { cwd, env, detached: true, stdio: 'ignore' });
    } catch (e) { return this.emit('launch', { uuid: UUID, ok: false, msg: 'error:' + (e.message || e) }); }
    let failed = false;
    child.on('error', e => { failed = true; this.pending = null; this.tracked.delete(key); this.emit('launch', { uuid: UUID, ok: false, msg: 'error:' + (e.message || e) }); this.push(); });
    child.unref();
    if (!l.launcher && child.pid) this.tracked.set(key, child.pid);   // detached → su propio grupo de procesos (pgid = pid)
    // juego de Windows antiguo (escritorio virtual de Wine de 640x480…): sin gamescope, Hyprland lo teselaba y quedaba en una esquina → centrarlo
    if (l.win && child.pid && (!l.upscale || l.embedded)) {
      const pg = child.pid;
      const alive = () => { try { process.kill(-pg, 0); return true; } catch { return false; } };
      // dentro de la ventana de RaspiGames (X11; con gamescope, su ventana); si no se puede, ventana propia centrada por Hyprland
      if (!this.embedWin({ key, name: g.name, win: l.win, alive, gamescope: !!l.upscale, pgid: pg }) && !l.upscale) H.keepCentered({ env: this.env, win: l.win, alive });
    }
    this.pending = { key, at: Date.now() };
    this.lastPlayed = key;
    setTimeout(() => { if (!failed) { this.emit('launch', { uuid: UUID, ok: true, msg: 'started' }); this.onRunning(true); this.push(); } }, 50);
  }

  quit() {
    const pids = [...this.running.values()].flat();
    for (const pg of this.tracked.values()) { try { process.kill(-pg, 'SIGTERM'); } catch { /* */ } }
    const n = pids.length ? P.killTree(pids, this.procDir) : 0;
    const any = n > 0 || this.tracked.size > 0;
    this.pending = null;
    this.emit('quit', { uuid: UUID, ok: any, msg: any ? 'done' : 'error:No hay ningún juego en marcha.' });
    setTimeout(() => { try { this.poll(); } catch { /* */ } }, 1500);
    setTimeout(() => { try { this.poll(); } catch { /* */ } }, 6000);
  }

  // ---------------------------------------------------------------- carátulas: la que ya tiene el lanzador en disco (Steam, Lutris) o su URL (Heroic)
  coverOf(id) { const k = this.byId.get(id); return k ? this.games.get(k)?.cover || null : null; }

  // ---------------------------------------------------------------- lo que enseña y cambia la página «Este Asus»
  info() {
    const count = {}; for (const g of this.games.values()) count[g.source] = (count[g.source] || 0) + 1;
    const ctx = { home: this.home, env: this.env };
    const emus = {}; for (const k of Object.keys(S.SYSTEMS)) { const c = S.detectEmulator(k, ctx); if (c) emus[k] = c; }
    const runKey = this.running.keys().next().value || (this.pending && this.pending.key) || null;
    return {
      name: this.name, sources: this.cfg.sources, count, total: this.games.size, scanning: !!this.scanning,
      need: [...this.native.requirements(), ...(this.native.which('retroarch') ? [] : ['retroarch'])],
      roms: (this.cfg.roms || []).map(r => ({ ...r, n: [...this.games.values()].filter(g => g.source === 'rom' && g.rom && g.rom.startsWith(r.dir + '/')).length })),
      manual: this.cfg.manual.map(m => ({ id: m.id, name: m.name, cmd: m.cmd, platform: m.platform || null })),
      systems: Object.fromEntries(Object.entries(S.SYSTEMS).map(([k, v]) => [k, { name: v.name, tag: v.tag, ext: v.ext }])),
      emus, suggest: S.suggestRomFolders(this.home).filter(s => !(this.cfg.roms || []).some(r => r.dir === s.dir)),
      running: runKey ? { key: runKey, name: this.games.get(runKey)?.name || '', starting: !this.running.has(runKey) } : null,
    };
  }
  setSource(k, on) { if (!(k in this.cfg.sources)) return false; this.cfg.sources[k] = !!on; this.saveCfg(); this.scan().catch(() => {}); return true; }
  addRom(dir, system, cmd) {
    if (!U.isDir(dir) || !S.SYSTEMS[system]) return 'error:Esa carpeta o consola no vale.';
    const c = Array.isArray(cmd) && cmd.length ? cmd : S.detectEmulator(system, { home: this.home, env: this.env });
    if (!c) return 'noemu';
    this.cfg.roms = (this.cfg.roms || []).filter(r => r.dir !== dir);
    this.cfg.roms.push({ dir, system, cmd: c });
    this.saveCfg(); this.scan().catch(() => {});
    return 'ok';
  }
  setRomCmd(dir, cmdLine) {
    const r = (this.cfg.roms || []).find(x => x.dir === dir); if (!r) return false;
    const cmd = U.splitCommand(cmdLine); if (!cmd.length) return false;
    r.cmd = cmd; this.saveCfg(); this.scan().catch(() => {}); return true;
  }
  removeRom(dir) { this.cfg.roms = (this.cfg.roms || []).filter(r => r.dir !== dir); this.saveCfg(); this.scan().catch(() => {}); return true; }
  addManual(file, platform) {
    if (!U.isFile(file)) return null;
    const m = S.manualCommand(file, this.env);
    if (!m.cmd.length) return null;
    const e = { id: crypto.randomBytes(6).toString('hex'), name: m.name, cmd: m.cmd, cwd: m.cwd, file, platform: platform || null };
    this.cfg.manual.push(e); this.saveCfg(); this.scan().catch(() => {});
    return e.id;
  }
  editManual(id, patch) {
    const m = this.cfg.manual.find(x => x.id === id); if (!m) return false;
    if (patch.name != null) { const n = String(patch.name).trim().slice(0, 120); if (n) m.name = n; }
    if (patch.cmd != null) { const c = U.splitCommand(patch.cmd); if (c.length) m.cmd = c; }
    if ('platform' in patch) m.platform = patch.platform || null;
    this.saveCfg(); this.scan().catch(() => {}); return true;
  }
  removeManual(id) { this.cfg.manual = this.cfg.manual.filter(x => x.id !== id); this.saveCfg(); this.scan().catch(() => {}); return true; }
}

module.exports = { Library, UUID, machineName };
