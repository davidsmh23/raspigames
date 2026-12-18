'use strict';
/**
 * El streaming lo hace moonlight-qt (el Moonlight oficial de PC), que va dentro de RaspiGames.
 * Se ejecuta en MODO PORTÁTIL (portable.dat en su carpeta de trabajo), así que sus ajustes viven en
 * <datos>/moonlight/Moonlight Game Streaming Project/Moonlight.ini y no se mezclan con un Moonlight instalado.
 * Antes de cada partida se le escriben ahí nuestra identidad y nuestros equipos (con el certificado del servidor
 * fijado al emparejar), de modo que el equipo emparejado desde RaspiGames ya lo está para moonlight-qt.
 */
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const qtini = require('./qtini');

const IS_WIN = process.platform === 'win32';

/** Dónde está moonlight-qt: el que va con la app (resources/moonlight) o, en desarrollo, desktop/vendor/moonlight. */
function findBinary(resourcesDir, devDir) {
  const cands = [];
  for (const base of [resourcesDir && path.join(resourcesDir, 'moonlight'), path.join(devDir, 'vendor', 'moonlight')]) {
    if (!base) continue;
    if (IS_WIN) cands.push(path.join(base, 'Moonlight.exe'));
    else cands.push(path.join(base, 'AppRun'), path.join(base, 'usr', 'bin', 'moonlight'));
  }
  if (process.env.RASPIGAMES_MOONLIGHT) cands.unshift(process.env.RASPIGAMES_MOONLIGHT);
  if (!IS_WIN) cands.push('/usr/bin/moonlight', '/usr/local/bin/moonlight', '/app/bin/moonlight');
  return cands.find(f => { try { return fs.statSync(f).isFile(); } catch { return false; } }) || null;
}

/** Carpeta de trabajo de moonlight-qt en modo portátil. */
function workDir(dataDir) {
  const d = path.join(dataDir, 'moonlight');
  fs.mkdirSync(d, { recursive: true });
  const p = path.join(d, 'portable.dat');
  if (!fs.existsSync(p)) fs.writeFileSync(p, '');
  return d;
}

const iniFile = wd => path.join(wd, 'Moonlight Game Streaming Project', 'Moonlight.ini');

/** Deja en el INI de moonlight-qt nuestra identidad y nuestros equipos. */
function syncSettings(wd, identity, hosts) {
  const items = [];
  for (const h of hosts) {
    if (!h.srvcert) continue;   // solo los emparejados: los demás no le sirven
    const a = o => (o ? o.host : '');
    const p = o => (o ? o.port : 47989);
    items.push({
      hostname: h.name || '', customname: false, uuid: h.uuid,
      mac: h.mac ? Buffer.from(h.mac.replace(/[^0-9a-f]/gi, ''), 'hex') : Buffer.alloc(0),
      localaddress: a(h.local || h.active || h.manual), localport: p(h.local || h.active || h.manual),
      remoteaddress: a(h.remote), remoteport: p(h.remote),
      ipv6address: a(h.ipv6), ipv6port: p(h.ipv6),
      manualaddress: a(h.manual || h.active), manualport: p(h.manual || h.active),
      srvcert: Buffer.from(h.srvcert, 'utf8'),
      nvidiasw: false,
    });
  }
  qtini.update(iniFile(wd), {
    general: {
      certificate: Buffer.from(identity.certPem, 'utf8'),
      key: Buffer.from(identity.keyPem, 'utf8'),
      uniqueid: identity.uniqueId,
    },
    arrays: { hosts: items },
  });
}

/**
 * Ajustes de la web (claves de Moonlight Android) → opciones de la línea de órdenes de moonlight-qt.
 * native = {w, h} de la pantalla (para «Nativa», p. ej. 3440×1440 en un ultrapanorámico).
 */
function streamArgs(prefs, { hdr, native }) {
  const args = [];
  let res = prefs.list_resolution || '1920x1080';
  if (res === 'Native' && native) res = `${native.w}x${native.h}`;
  if (/^\d+x\d+$/.test(res)) args.push('--resolution', res);
  if (prefs.list_fps) args.push('--fps', String(prefs.list_fps));
  if (prefs.seekbar_bitrate_kbps) args.push('--bitrate', String(prefs.seekbar_bitrate_kbps));
  args.push('--video-codec', { forceav1: 'AV1', forceh265: 'HEVC', neverh265: 'H.264' }[prefs.video_format] || 'auto');
  args.push('--audio-config', { 51: '5.1-surround', 71: '7.1-surround' }[prefs.list_audio_config] || 'stereo');
  // «embedded» (por defecto): ventana normal que RaspiGames mete dentro de la suya (lib/embed.js); nunca pantalla completa exclusiva
  const dm = prefs.display_mode === 'embedded' || !prefs.display_mode ? 'windowed' : prefs.display_mode;
  args.push('--display-mode', ['fullscreen', 'windowed', 'borderless'].includes(dm) ? dm : 'windowed');
  const fp = prefs.frame_pacing || 'latency';   // latency: sin vsync; balanced: vsync; smoothness/cap-fps: vsync + ritmo de fotogramas
  args.push(fp === 'latency' ? '--no-vsync' : '--vsync', fp === 'smoothness' || fp === 'cap-fps' ? '--frame-pacing' : '--no-frame-pacing');
  const tog = (on, name) => args.push(on ? '--' + name : '--no-' + name);
  tog(!!prefs.checkbox_enable_hdr && hdr !== false, 'hdr');
  tog(!!prefs.checkbox_enable_perf_overlay, 'performance-overlay');
  tog(prefs.checkbox_multi_controller !== false, 'multi-controller');
  tog(prefs.checkbox_enable_sops !== false, 'game-optimization');
  tog(!!prefs.checkbox_host_audio, 'audio-on-host');
  tog(!!prefs.checkbox_flip_face_buttons, 'swap-gamepad-buttons');
  tog(prefs.checkbox_mute_on_focus_loss !== false, 'mute-on-focus-loss');
  tog(!!prefs.checkbox_background_gamepad, 'background-gamepad');
  tog(prefs.checkbox_keep_awake !== false, 'keep-awake');
  if (prefs.checkbox_absolute_mouse) args.push('--absolute-mouse');
  if (['never', 'fullscreen', 'always'].includes(prefs.capture_system_keys)) args.push('--capture-system-keys', prefs.capture_system_keys);
  if (['auto', 'software', 'hardware'].includes(prefs.video_decoder)) args.push('--video-decoder', prefs.video_decoder);
  return args;
}

/**
 * Lanza el stream. onExit({code, log}) al cerrarse la ventana de moonlight-qt.
 * host = uuid del equipo (moonlight-qt lo busca por uuid), app = nombre exacto de la app en el servidor.
 */
function launch({ bin, dataDir, identity, hosts, uuid, appName, prefs, hdr, native, onExit }) {
  const wd = workDir(dataDir);
  syncSettings(wd, identity, hosts);
  const args = ['stream', uuid, appName, ...streamArgs(prefs, { hdr, native })];
  const env = { ...process.env };
  // la AppImage de RaspiGames deja variables suyas (APPDIR, LD_LIBRARY_PATH…) que moonlight-qt, con sus propias librerías, no debe heredar
  for (const k of ['ELECTRON_RUN_AS_NODE', 'APPDIR', 'APPIMAGE', 'ARGV0', 'OWD', 'LD_LIBRARY_PATH', 'LD_PRELOAD', 'QT_PLUGIN_PATH', 'QML2_IMPORT_PATH', 'PYTHONHOME', 'GSETTINGS_SCHEMA_DIR', 'XDG_DATA_DIRS_ORIG']) delete env[k];
  const child = spawn(bin, args, { cwd: wd, env, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: false, detached: false });
  let log = '';
  const keep = d => { log = (log + d.toString()).slice(-8000); };
  child.stdout.on('data', keep); child.stderr.on('data', keep);
  child.on('error', e => onExit({ code: -1, log: String(e.message || e) }));
  child.on('exit', code => onExit({ code, log: log || lastLog(wd) }));
  return child;
}

/** Última parte del registro de moonlight-qt (en modo portátil lo deja en su carpeta). */
function lastLog(wd) {
  try {
    const f = fs.readdirSync(wd).filter(n => /^Moonlight.*\.log$/i.test(n)).map(n => path.join(wd, n)).sort((a, b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs)[0];
    return f ? fs.readFileSync(f, 'utf8').slice(-6000) : '';
  } catch { return ''; }
}

/** Mensaje de error legible a partir del registro de moonlight-qt (o null si no se reconoce nada). */
function explain(log) {
  const L = String(log || '');
  const pats = [
    [/is already running\. Please quit/i, 'Ya hay otro juego en marcha en el equipo. Ciérralo antes de abrir este.'],
    [/not paired|must pair/i, 'Este equipo no está emparejado con RaspiGames. Vuelve a emparejarlo.'],
    [/Failed to find application|Unable to find application|app .* not found/i, 'El equipo ya no tiene esa app. Actualiza la lista de juegos.'],
    [/Timeout|timed out|Unable to find/i, 'No se pudo conectar con el equipo a tiempo.'],
    [/decoder|hardware acceleration/i, 'El ordenador no ha podido decodificar el vídeo. Prueba otro códec en Ajustes → Streaming.'],
    [/Error \d+|Connection terminated|failed/i, null],
  ];
  for (const [re, msg] of pats) if (re.test(L)) return msg || (L.match(/.*(Error \d+|Connection terminated|failed).*/i) || [''])[0].trim().slice(0, 200);
  return null;
}

/**
 * Mandos que vio moonlight-qt en la última partida, leídos de su registro: «Gamepad N (player P) is: NOMBRE (VID/PID: 0x…/0x…)
 * (haptic capabilities: 0x…)». Bit 0x10000 = vibración del mando, 0x40000 = vibración de gatillos. Sin esos bits, SDL no puede
 * hacer vibrar ese mando en este ordenador (controlador de Windows, conexión o firmware del mando), aunque el equipo la mande.
 */
function padsFromLog(dataDir) {
  try {
    const wd = workDir(dataDir);
    const f = fs.readdirSync(wd).filter(n => /^Moonlight.*\.log$/i.test(n)).map(n => path.join(wd, n)).sort((a, b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs)[0];
    if (!f) return [];
    const txt = fs.readFileSync(f, 'utf8').slice(0, 4 * 1024 * 1024);
    const re = /Gamepad (\d+) \(player (\d+)\) is: (.*?) \(VID\/PID: (0x[0-9a-f]+)\/(0x[0-9a-f]+)\) \(haptic capabilities: (0x[0-9a-f]+)\)/gi;
    const out = new Map();
    for (const m of txt.matchAll(re)) {
      const caps = parseInt(m[6], 16) || 0;
      out.set(`${m[3]}|${m[4]}|${m[5]}`, { name: m[3], vid: m[4], pid: m[5], caps: m[6], rumble: !!(caps & 0x10000), triggers: !!(caps & 0x40000) });
    }
    return [...out.values()];
  } catch { return []; }
}

module.exports = { findBinary, workDir, iniFile, syncSettings, streamArgs, launch, explain, padsFromLog };
