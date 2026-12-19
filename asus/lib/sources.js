'use strict';
/**
 * De dónde salen los juegos instalados en este ordenador (Linux). Cada fuente devuelve una lista de
 *   { key, name, source, launch: {cmd:[…]} | {url}, match: [rutas o textos que delatan el proceso del juego], cover: ruta|url|null, platform: 'PS2'|… }
 * Nada de esto abre la red: todo se lee del disco (bibliotecas de Steam, Heroic, Lutris, accesos .desktop y carpetas de ROMs).
 */
const fs = require('fs');
const path = require('path');
const cp = require('child_process');
const U = require('./util');

/* ------------------------------------------------------------------ Steam */
const STEAM_TOOLS = /^(proton\b|steam linux runtime|steamworks common redistributables|steamvr\b|steam audio|proton easyanticheat|proton battleye|steamworks shared)/i;
const STEAM_TOOL_IDS = new Set(['228980', '1070560', '1391110', '1628350', '1493710', '2180100', '1826330', '1161040', '1887720', '2348590', '2805730', '3658110', '250820']);

function steamRoots(home) {
  const c = [
    ['.steam/steam', false], ['.steam/root', false], ['.local/share/Steam', false],
    ['.var/app/com.valvesoftware.Steam/.local/share/Steam', true], ['.var/app/com.valvesoftware.Steam/data/Steam', true],
    ['snap/steam/common/.local/share/Steam', false],
  ];
  const seen = new Set(), out = [];
  for (const [rel, flatpak] of c) {
    const p = U.real(path.join(home, rel));
    if (!p || seen.has(p) || !U.isDir(path.join(p, 'steamapps'))) continue;
    seen.add(p); out.push({ root: p, flatpak });
  }
  return out;
}

function steamLibraries(root) {
  const libs = new Set([path.join(root, 'steamapps')]);
  for (const f of [path.join(root, 'steamapps/libraryfolders.vdf'), path.join(root, 'config/libraryfolders.vdf')]) {
    const v = U.parseVdf(U.readText(f) || '');
    const lf = v.libraryfolders || {};
    for (const k of Object.keys(lf)) {
      const e = lf[k];
      const p = typeof e === 'string' ? (/^\d+$/.test(k) ? e : null) : e && e.path;
      if (p && U.isDir(path.join(p, 'steamapps'))) libs.add(U.real(path.join(p, 'steamapps')) || path.join(p, 'steamapps'));
    }
  }
  return [...libs];
}

/** Portada vertical que Steam ya tiene en su caché (formato antiguo «<id>_library_600x900.jpg» o carpetas por juego). */
function steamCover(root, appid) {
  const lc = path.join(root, 'appcache/librarycache');
  for (const n of [`${appid}_library_600x900.jpg`, `${appid}_library_600x900_2x.jpg`]) if (U.isFile(path.join(lc, n))) return path.join(lc, n);
  const dir = path.join(lc, appid);
  const look = (d, depth) => {
    let names; try { names = fs.readdirSync(d); } catch { return null; }
    for (const n of names) if (/^library_600x900(_2x)?\.(jpg|png|webp)$/i.test(n)) return path.join(d, n);
    if (depth > 0) for (const n of names) { const p = path.join(d, n); if (U.isDir(p)) { const r = look(p, depth - 1); if (r) return r; } }
    return null;
  };
  return look(dir, 2);
}

function steamLaunchCmd(flatpak, home, env) {
  if (flatpak) return ['flatpak', 'run', 'com.valvesoftware.Steam'];
  const bin = U.which('steam', env.PATH);
  if (bin) return [bin];
  if (U.hasFlatpak('com.valvesoftware.Steam', home)) return ['flatpak', 'run', 'com.valvesoftware.Steam'];
  return ['xdg-open'];
}

function scanSteam({ home, env = process.env }) {
  const out = [], seen = new Set();
  for (const { root, flatpak } of steamRoots(home)) {
    const base = steamLaunchCmd(flatpak, home, env);
    for (const lib of steamLibraries(root)) {
      let files; try { files = fs.readdirSync(lib); } catch { continue; }
      for (const f of files) {
        if (!/^appmanifest_\d+\.acf$/.test(f)) continue;
        const st = U.parseVdf(U.readText(path.join(lib, f)) || '').appstate;
        if (!st || !st.appid || !st.name) continue;
        const flags = parseInt(st.stateflags, 10) || 0;
        if (!(flags & 4) && flags !== 0) continue;   // 4 = instalado del todo
        if (STEAM_TOOL_IDS.has(st.appid) || STEAM_TOOLS.test(st.name) || seen.has(st.appid)) continue;
        seen.add(st.appid);
        const dir = st.installdir ? path.join(lib, 'common', st.installdir) : null;
        out.push({
          key: 'steam:' + st.appid, name: st.name, source: 'steam', steamId: st.appid,
          launch: { cmd: [...base, `steam://rungameid/${st.appid}`], launcher: true },
          match: [`AppId=${st.appid}`, ...(dir ? [dir + '/'] : [])], dir,
          cover: steamCover(root, st.appid),
        });
      }
    }
  }
  return out;
}

/* ------------------------------------------------------------------ Heroic (Epic, GOG, Amazon y juegos añadidos a mano en Heroic) */
function heroicRoots(home) {
  return [[path.join(home, '.config/heroic'), false], [path.join(home, '.var/app/com.heroicgameslauncher.hgl/config/heroic'), true]]
    .filter(([p]) => U.isDir(p)).map(([root, flatpak]) => ({ root, flatpak }));
}
function heroicTitles(root, files) {
  const m = new Map();
  for (const f of files) {
    const j = U.readJsonFile(path.join(root, f));
    const list = j && (Array.isArray(j) ? j : j.games || j.library || []);
    if (!Array.isArray(list)) continue;
    for (const g of list) if (g && (g.app_name || g.appName) && g.title) m.set(String(g.app_name || g.appName), { title: g.title, cover: g.art_square || g.art_cover || null });
  }
  return m;
}
function heroicLaunch(flatpak, home, env, runner, appName) {
  const url = `heroic://launch?appName=${encodeURIComponent(appName)}&runner=${runner}`;
  if (flatpak) return ['flatpak', 'run', 'com.heroicgameslauncher.hgl', url];
  const bin = U.which('heroic', env.PATH);
  return bin ? [bin, url] : ['xdg-open', url];
}

function scanHeroic({ home, env = process.env }) {
  const out = [], seen = new Set();
  const push = (runner, appName, title, dir, cover, flatpak) => {
    const key = `heroic:${runner}:${appName}`;
    if (!appName || !title || seen.has(key)) return;
    seen.add(key);
    out.push({ key, name: title, source: 'heroic', launch: { cmd: heroicLaunch(flatpak, home, env, runner, appName), launcher: true },
      match: dir ? [dir.replace(/\/+$/, '') + '/'] : [], dir: dir || null, cover: cover || null });
  };
  for (const { root, flatpak } of heroicRoots(home)) {
    // Epic (legendary)
    const titles = heroicTitles(root, ['store_cache/legendary_library.json', 'lib-cache/library.json']);
    const epic = U.readJsonFile(path.join(root, 'legendaryConfig/legendary/installed.json')) || {};
    for (const [appName, g] of Object.entries(epic)) {
      if (!g || g.is_dlc) continue;
      push('legendary', appName, g.title || titles.get(appName)?.title, g.install_path, titles.get(appName)?.cover, flatpak);
    }
    // GOG
    const gt = heroicTitles(root, ['store_cache/gog_library.json', 'gog_store/library.json']);
    const gog = U.readJsonFile(path.join(root, 'gog_store/installed.json'));
    for (const g of (gog && gog.installed) || []) {
      if (!g || g.is_dlc) continue;
      const t = gt.get(String(g.appName));
      push('gog', String(g.appName), t?.title || (g.install_path ? path.basename(g.install_path) : ''), g.install_path, t?.cover, flatpak);
    }
    // Amazon (nile)
    const at = heroicTitles(root, ['store_cache/nile_library.json', 'nile_store/library.json']);
    const nile = U.readJsonFile(path.join(root, 'nile_config/nile/installed.json'));
    for (const g of Array.isArray(nile) ? nile : []) {
      if (!g || !g.id) continue;
      const t = at.get(String(g.id));
      push('nile', String(g.id), t?.title || (g.path ? path.basename(g.path) : ''), g.path, t?.cover, flatpak);
    }
    // añadidos a mano en Heroic
    const side = U.readJsonFile(path.join(root, 'sideload_apps/library.json'));
    for (const g of (side && side.games) || []) {
      if (!g || !g.app_name) continue;
      const exe = g.install && g.install.executable;
      push('sideload', g.app_name, g.title, g.folder_name || (exe ? path.dirname(exe) : null), g.art_square || g.art_cover, flatpak);
    }
  }
  return out;
}

/* ------------------------------------------------------------------ Lutris (le pregunta a lutris su lista en JSON) */
const LUTRIS_PLATFORM = [
  [/switch/i, 'Switch'], [/playstation 3|ps3/i, 'PS3'], [/playstation 2|ps2/i, 'PS2'], [/playstation portable|psp/i, 'PSP'], [/playstation/i, 'PS1'],
  [/wii/i, 'Wii'], [/gamecube/i, 'GameCube'], [/nintendo 64/i, 'N64'], [/3ds/i, '3DS'], [/nintendo ds/i, 'DS'], [/game boy advance/i, 'GBA'], [/game boy/i, 'GB'],
  [/super nintendo|snes/i, 'SNES'], [/nintendo entertainment|\bnes\b/i, 'NES'], [/mega drive|genesis/i, 'Mega Drive'], [/atari 2600/i, 'Atari'], [/ms-dos|dos/i, 'DOS'],
];
function lutrisCmd(home, env) {
  const bin = U.which('lutris', env.PATH);
  if (bin) return [bin];
  if (U.hasFlatpak('net.lutris.Lutris', home)) return ['flatpak', 'run', 'net.lutris.Lutris'];
  return null;
}
function lutrisCover(home, slug) {
  for (const d of ['.local/share/lutris/coverart', '.cache/lutris/coverart', '.var/app/net.lutris.Lutris/data/lutris/coverart', '.var/app/net.lutris.Lutris/cache/lutris/coverart']) {
    for (const ext of ['jpg', 'png']) { const f = path.join(home, d, `${slug}.${ext}`); if (U.isFile(f)) return f; }
  }
  return null;
}
/** Salida de «lutris -l -o -j» → juegos (lutris a veces escribe avisos antes del JSON). */
function parseLutris(text, base, home) {
  const s = String(text || ''); const a = s.indexOf('['), b = s.lastIndexOf(']');
  if (a < 0 || b < a) return [];
  let list; try { list = JSON.parse(s.slice(a, b + 1)); } catch { return []; }
  const out = [];
  for (const g of Array.isArray(list) ? list : []) {
    if (!g || g.id == null || !g.name) continue;
    if (g.runner === 'steam') continue;   // ya sale por Steam
    const plat = (LUTRIS_PLATFORM.find(([re]) => re.test(String(g.platform || ''))) || [])[1] || null;
    out.push({ key: 'lutris:' + (g.slug || g.id), name: g.name, source: 'lutris', platform: plat,
      launch: { cmd: [...base, `lutris:rungameid/${g.id}`], launcher: true },
      match: g.directory ? [String(g.directory).replace(/\/+$/, '') + '/'] : [], dir: g.directory || null,
      cover: g.slug ? lutrisCover(home, g.slug) : null });
  }
  return out;
}
function scanLutris({ home, env = process.env }) {
  const base = lutrisCmd(home, env);
  if (!base) return Promise.resolve([]);
  return new Promise(res => {
    cp.execFile(base[0], [...base.slice(1), '-l', '-o', '-j'], { timeout: 25000, maxBuffer: 16 * 1024 * 1024, env }, (err, stdout) => {
      res(parseLutris(stdout, base, home));
    });
  });
}

/* ------------------------------------------------------------------ accesos directos (.desktop) de juegos */
const LAUNCHERS = /^(steam|steam \(runtime\)|steam big picture|heroic( games launcher)?|lutris|bottles|retroarch|playnite|itch|minigalaxy|gamehub|es-de|emulationstation|pegasus|raspigames.*)$/i;
function desktopDirs(home) {
  return [path.join(home, '.local/share/applications'), path.join(home, '.local/share/flatpak/exports/share/applications'), '/var/lib/flatpak/exports/share/applications'];
}
function scanDesktop({ home, dirs = desktopDirs(home) }) {
  const out = [];
  for (const d of dirs) {
    let files; try { files = fs.readdirSync(d); } catch { continue; }
    for (const f of files) {
      if (!f.endsWith('.desktop')) continue;
      const e = U.parseDesktopEntry(U.readText(path.join(d, f)));
      if (e.type !== 'Application' || e.noDisplay || e.hidden || !e.name || !e.exec) continue;
      if (!e.categories.includes('Game') || e.categories.includes('Emulator')) continue;
      if (LAUNCHERS.test(e.name.trim()) || /steam:\/\/|heroic:\/\/|lutris:/i.test(e.exec)) continue;   // salen por su fuente
      const cmd = U.stripFieldCodes(U.splitCommand(e.exec));
      if (!cmd.length) continue;
      out.push({ key: 'desktop:' + f.replace(/\.desktop$/, ''), name: e.name, source: 'desktop', launch: { cmd, cwd: e.path || null }, match: [], cover: null });
    }
  }
  return out;
}

/* ------------------------------------------------------------------ ROMs y emuladores */
/** Consolas con su marca para la web (lib.js entiende «Juego · PS2»), extensiones y emuladores habituales en Linux. */
const SYSTEMS = {
  switch: { tag: 'Switch', name: 'Nintendo Switch', ext: ['nsp', 'xci', 'nsz', 'xcz', 'nca'], dirs: ['switch'],
    emus: [{ flatpak: 'io.github.ryubing.Ryujinx', args: ['%ROM%'] }, { flatpak: 'org.ryujinx.Ryujinx', args: ['%ROM%'] }, { bin: 'ryujinx', args: ['%ROM%'] }, { bin: 'Ryujinx', args: ['%ROM%'] }, { bin: 'eden', args: ['-f', '-g', '%ROM%'] }, { bin: 'citron', args: ['-f', '-g', '%ROM%'] }, { bin: 'sudachi', args: ['-f', '-g', '%ROM%'] }, { bin: 'yuzu', args: ['-f', '-g', '%ROM%'] }] },
  ps3: { tag: 'PS3', name: 'PlayStation 3', ext: ['iso', 'pkg', 'bin'], dirs: ['ps3'], folderGames: true,
    emus: [{ flatpak: 'net.rpcs3.RPCS3', args: ['--no-gui', '%ROM%'] }, { bin: 'rpcs3', args: ['--no-gui', '%ROM%'] }] },
  ps2: { tag: 'PS2', name: 'PlayStation 2', ext: ['iso', 'chd', 'cso', 'bin', 'gz', 'zso'], dirs: ['ps2'],
    emus: [{ flatpak: 'net.pcsx2.PCSX2', args: ['-fullscreen', '-batch', '--', '%ROM%'] }, { bin: 'pcsx2-qt', args: ['-fullscreen', '-batch', '--', '%ROM%'] }, { bin: 'pcsx2', args: ['-fullscreen', '-batch', '--', '%ROM%'] }] },
  ps1: { tag: 'PS1', name: 'PlayStation', ext: ['chd', 'cue', 'pbp', 'm3u', 'iso', 'ecm'], dirs: ['psx', 'ps1', 'playstation'],
    emus: [{ flatpak: 'org.duckstation.DuckStation', args: ['-fullscreen', '-batch', '--', '%ROM%'] }, { bin: 'duckstation-qt', args: ['-fullscreen', '-batch', '--', '%ROM%'] }, { retro: 'swanstation' }, { retro: 'pcsx_rearmed' }] },
  psp: { tag: 'PSP', name: 'PSP', ext: ['iso', 'cso', 'pbp', 'chd'], dirs: ['psp'],
    emus: [{ flatpak: 'org.ppsspp.PPSSPP', args: ['--fullscreen', '%ROM%'] }, { bin: 'PPSSPPSDL', args: ['--fullscreen', '%ROM%'] }, { bin: 'ppsspp', args: ['--fullscreen', '%ROM%'] }, { retro: 'ppsspp' }] },
  wii: { tag: 'Wii', name: 'Wii', ext: ['rvz', 'wbfs', 'iso', 'wia', 'gcz', 'wad'], dirs: ['wii'],
    emus: [{ flatpak: 'org.DolphinEmu.dolphin-emu', args: ['-b', '-e', '%ROM%'] }, { bin: 'dolphin-emu', args: ['-b', '-e', '%ROM%'] }] },
  gc: { tag: 'GameCube', name: 'GameCube', ext: ['rvz', 'iso', 'gcz', 'ciso', 'wia'], dirs: ['gc', 'gamecube', 'ngc'],
    emus: [{ flatpak: 'org.DolphinEmu.dolphin-emu', args: ['-b', '-e', '%ROM%'] }, { bin: 'dolphin-emu', args: ['-b', '-e', '%ROM%'] }] },
  n3ds: { tag: '3DS', name: 'Nintendo 3DS', ext: ['3ds', 'cci', 'cia', 'cxi', '3dsx', 'app'], dirs: ['n3ds', '3ds'],
    emus: [{ flatpak: 'org.azahar_emu.Azahar', args: ['%ROM%'] }, { bin: 'azahar', args: ['%ROM%'] }, { flatpak: 'io.github.lime3ds.Lime3DS', args: ['%ROM%'] }, { bin: 'lime3ds', args: ['%ROM%'] }, { bin: 'citra-qt', args: ['%ROM%'] }] },
  nds: { tag: 'DS', name: 'Nintendo DS', ext: ['nds', 'dsi'], dirs: ['nds'],
    emus: [{ flatpak: 'net.kuribo64.melonDS', args: ['-f', '%ROM%'] }, { bin: 'melonDS', args: ['-f', '%ROM%'] }, { retro: 'melondsds' }, { retro: 'desmume' }] },
  n64: { tag: 'N64', name: 'Nintendo 64', ext: ['z64', 'n64', 'v64'], dirs: ['n64'],
    emus: [{ retro: 'mupen64plus_next' }, { retro: 'parallel_n64' }, { bin: 'rmg', args: ['-f', '%ROM%'] }, { flatpak: 'com.github.Rosalie241.RMG', args: ['-f', '%ROM%'] }] },
  gba: { tag: 'GBA', name: 'Game Boy Advance', ext: ['gba'], dirs: ['gba'],
    emus: [{ retro: 'mgba' }, { flatpak: 'io.mgba.mGBA', args: ['-f', '%ROM%'] }, { bin: 'mgba-qt', args: ['-f', '%ROM%'] }] },
  gb: { tag: 'GB', name: 'Game Boy', ext: ['gb', 'gbc'], dirs: ['gb', 'gbc'],
    emus: [{ retro: 'gambatte' }, { retro: 'mgba' }, { flatpak: 'io.mgba.mGBA', args: ['-f', '%ROM%'] }, { bin: 'mgba-qt', args: ['-f', '%ROM%'] }] },
  snes: { tag: 'SNES', name: 'Super Nintendo', ext: ['sfc', 'smc'], dirs: ['snes', 'sfc'], emus: [{ retro: 'snes9x' }, { retro: 'bsnes' }] },
  nes: { tag: 'NES', name: 'NES', ext: ['nes'], dirs: ['nes', 'famicom'], emus: [{ retro: 'mesen' }, { retro: 'nestopia' }, { retro: 'fceumm' }] },
  genesis: { tag: 'Mega Drive', name: 'Mega Drive', ext: ['md', 'gen', 'smd', 'bin'], dirs: ['genesis', 'megadrive', 'md'], emus: [{ retro: 'genesis_plus_gx' }, { retro: 'picodrive' }] },
  atari: { tag: 'Atari', name: 'Atari 2600', ext: ['a26', 'bin'], dirs: ['atari2600'], emus: [{ retro: 'stella' }, { retro: 'stella2014' }] },
};

function retroarch(home, env) {
  const fp = U.hasFlatpak('org.libretro.RetroArch', home);
  const bin = U.which('retroarch', env.PATH);
  if (!fp && !bin) return null;
  const coreDirs = fp ? [path.join(home, '.var/app/org.libretro.RetroArch/config/retroarch/cores')] : [];
  coreDirs.push(path.join(home, '.config/retroarch/cores'), '/usr/lib/libretro', '/usr/lib/x86_64-linux-gnu/libretro', '/usr/lib64/libretro');
  return { cmd: bin ? [bin] : ['flatpak', 'run', 'org.libretro.RetroArch'], coreDirs };
}

/** Primer emulador instalado para una consola → orden con %ROM% (o null). */
function detectEmulator(sys, { home, env = process.env }) {
  const S = SYSTEMS[sys]; if (!S) return null;
  const ra = retroarch(home, env);
  for (const e of S.emus) {
    if (e.flatpak && U.hasFlatpak(e.flatpak, home)) return ['flatpak', 'run', e.flatpak, ...e.args];
    if (e.bin) { const b = U.which(e.bin, env.PATH); if (b) return [b, ...e.args]; }
    if (e.retro && ra) {
      const core = ra.coreDirs.map(d => path.join(d, `${e.retro}_libretro.so`)).find(U.isFile);
      if (core) return [...ra.cmd, '-f', '-L', core, '%ROM%'];
    }
  }
  return null;
}

/** «Zelda - Ocarina of Time (USA) (Rev 1) [!].z64» → «Zelda - Ocarina of Time» */
function romTitle(file) {
  let n = path.basename(file).replace(/\.[^.]+$/, '');
  n = n.replace(/\s*[\[(][^\])]*[\])]/g, '').replace(/_/g, ' ').replace(/\s+/g, ' ').trim();
  return n || path.basename(file);
}

/** Ficheros de juego de una carpeta de ROMs (hasta 2 niveles). Con .cue/.m3u, no se repiten sus .bin. */
function romFiles(dir, sys) {
  const S = SYSTEMS[sys]; if (!S) return [];
  const exts = new Set(S.ext);
  const out = [];
  const walk = (d, depth) => {
    let names; try { names = fs.readdirSync(d, { withFileTypes: true }); } catch { return; }
    const files = names.filter(n => n.isFile() && !n.name.startsWith('.')).map(n => n.name);
    const hasCue = files.some(n => /\.(cue|m3u)$/i.test(n));
    for (const n of files) {
      const ext = (n.split('.').pop() || '').toLowerCase();
      if (!exts.has(ext)) continue;
      if (hasCue && ext === 'bin' && sys === 'ps1') continue;
      out.push(path.join(d, n));
    }
    if (depth > 0) for (const n of names) if (n.isDirectory() && !n.name.startsWith('.')) {
      const sub = path.join(d, n.name);
      if (S.folderGames && U.isFile(path.join(sub, 'PS3_GAME/USRDIR/EBOOT.BIN'))) { out.push(path.join(sub, 'PS3_GAME/USRDIR/EBOOT.BIN')); continue; }
      walk(sub, depth - 1);
    }
  };
  walk(dir, 2);
  return out;
}

/** cmd con %ROM% → argumentos definitivos (si no hay %ROM%, la ROM va al final). */
function fillRom(cmd, rom) {
  const has = cmd.some(a => a.includes('%ROM%'));
  const r = cmd.map(a => a.split('%ROM%').join(rom));
  return has ? r : [...r, rom];
}

function scanRoms({ folders = [] }) {
  const out = [];
  for (const f of folders) {
    if (!f || !f.dir || !SYSTEMS[f.system] || !Array.isArray(f.cmd) || !f.cmd.length) continue;
    const S = SYSTEMS[f.system];
    for (const rom of romFiles(f.dir, f.system)) {
      const title = S.folderGames && /EBOOT\.BIN$/.test(rom) ? path.basename(path.dirname(path.dirname(path.dirname(rom)))) : romTitle(rom);
      out.push({ key: `rom:${f.system}:${rom}`, name: title, platform: S.tag, source: 'rom', rom,
        launch: { cmd: fillRom(f.cmd, rom) }, match: [rom], cover: null });
    }
  }
  return out;
}

/** Carpetas de ROMs con la estructura de EmuDeck/RetroDECK/ES-DE (~/Emulation/roms/ps2…) → sugerencias {dir, system}. */
function suggestRomFolders(home) {
  const bases = [path.join(home, 'Emulation/roms'), path.join(home, 'retrodeck/roms'), path.join(home, 'ROMs'), path.join(home, 'roms'), path.join(home, 'Roms')];
  const out = [];
  for (const b of bases) {
    let names; try { names = fs.readdirSync(b); } catch { continue; }
    for (const n of names) {
      const sys = Object.keys(SYSTEMS).find(k => SYSTEMS[k].dirs.includes(n.toLowerCase()));
      if (sys && U.isDir(path.join(b, n)) && romFiles(path.join(b, n), sys).length) out.push({ dir: path.join(b, n), system: sys });
    }
  }
  return out;
}

/* ------------------------------------------------------------------ juegos añadidos a mano */
function manualCommand(file, env = process.env) {
  const f = String(file || '');
  if (/\.desktop$/i.test(f)) {
    const e = U.parseDesktopEntry(U.readText(f));
    return { name: e.name || path.basename(f, '.desktop'), cmd: U.stripFieldCodes(U.splitCommand(e.exec)), cwd: e.path || null };
  }
  const name = path.basename(f).replace(/\.(appimage|sh|x86_64|x86|exe|bin)$/i, '').replace(/[-_.]+/g, ' ').trim();
  if (/\.exe$/i.test(f)) {
    const runner = U.which('umu-run', env.PATH) || U.which('wine', env.PATH);
    return { name, cmd: runner ? [runner, f] : ['wine', f], cwd: path.dirname(f) };
  }
  if (/\.sh$/i.test(f)) return { name, cmd: ['/bin/sh', f], cwd: path.dirname(f) };
  return { name, cmd: [f], cwd: path.dirname(f) };
}
function scanManual({ manual = [] }) {
  return manual.filter(m => m && m.id && m.name && Array.isArray(m.cmd) && m.cmd.length).map(m => ({
    key: 'manual:' + m.id, name: m.name, source: 'manual', platform: m.platform || null,
    launch: { cmd: m.cmd, cwd: m.cwd || null }, match: m.file && !/\.desktop$/i.test(m.file) ? [m.file] : [], cover: m.cover || null,
  }));
}

module.exports = { scanSteam, scanHeroic, scanLutris, parseLutris, scanDesktop, scanRoms, scanManual, steamRoots, steamLibraries, steamCover,
  SYSTEMS, detectEmulator, suggestRomFolders, romFiles, romTitle, fillRom, manualCommand };
