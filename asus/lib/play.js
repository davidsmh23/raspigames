'use strict';
/**
 * Catálogo del juego remoto (play-games/Wolf) de ESTE ordenador: los mismos juegos que ven las apps que juegan en streaming
 * contra él (APK, Play, PC). Se lee de la configuración de Wolf (~/play/wolf/cfg/config.toml), que gen_catalog.py
 * reescribe cada vez que cambian los juegos instalados o las ROMs.
 *
 * El título va tal cual («Zelda · Switch», «Balatro», «BMC4 · Better MC (1.20.1 Forge)»): la web saca la consola de él igual
 * que con los equipos remotos, así que salen las mismas colecciones.
 */
const fs = require('fs');
const path = require('path');

/** Ruta del config.toml de Wolf: RASPIGAMES_WOLF_CONFIG o ~/play/wolf/cfg/config.toml. */
function wolfConfigPath({ home, env = process.env }) {
  return env.RASPIGAMES_WOLF_CONFIG || path.join(home, 'play', 'wolf', 'cfg', 'config.toml');
}

/** Valor TOML de una línea (el subconjunto que escribe Wolf/gen_catalog: cadenas, '''/""" en una línea, booleanos, números y listas de cadenas). */
function tomlValue(s) {
  s = s.trim();
  if (s.startsWith('"""') && s.endsWith('"""') && s.length >= 6) return s.slice(3, -3);
  if (s.startsWith("'''") && s.endsWith("'''") && s.length >= 6) return s.slice(3, -3);
  if (s.startsWith('"')) { try { return JSON.parse(s); } catch { return s.slice(1, -1); } }
  if (s.startsWith("'")) return s.slice(1, s.lastIndexOf("'"));
  if (s === 'true' || s === 'false') return s === 'true';
  if (s.startsWith('[')) {
    const out = []; const re = /"((?:[^"\\]|\\.)*)"|'([^']*)'/g; let m;
    while ((m = re.exec(s))) out.push(m[1] != null ? JSON.parse('"' + m[1] + '"') : m[2]);
    return out;
  }
  const n = Number(s); return Number.isFinite(n) ? n : s;
}

/** [[profiles.apps]] del config.toml → [{title, icon, runner:{…}}]. Lo que no son apps (clientes emparejados, gstreamer…) se ignora. */
function parseWolfApps(text) {
  const apps = []; let cur = null, sect = null;
  for (const raw of String(text || '').split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const h = line.match(/^\[\[?\s*([^\]]+?)\s*\]\]?$/);
    if (h) {
      if (line.startsWith('[[') && h[1] === 'profiles.apps') { cur = { runner: {} }; apps.push(cur); sect = 'app'; }
      else if (h[1] === 'profiles.apps.runner' && cur) sect = 'runner';
      else { sect = null; if (line.startsWith('[[')) cur = null; }
      continue;
    }
    if (!sect || !cur) continue;
    const eq = line.indexOf('=');
    if (eq < 1) continue;
    const k = line.slice(0, eq).trim(), v = tomlValue(line.slice(eq + 1));
    if (sect === 'app') cur[k] = v; else cur.runner[k] = v;
  }
  return apps.filter(a => typeof a.title === 'string' && a.title.trim());
}

/** Carátula: Wolf monta ~/play/wolf en /etc/wolf, así que /etc/wolf/covers/x.png está en ~/play/wolf/covers/x.png. */
function coverPath(icon, cfgFile) {
  if (typeof icon !== 'string' || !icon) return null;
  const wolfDir = path.resolve(path.dirname(cfgFile), '..');   // …/play/wolf
  const p = icon.startsWith('/etc/wolf/') ? path.join(wolfDir, icon.slice('/etc/wolf/'.length)) : icon;
  try { return fs.statSync(p).isFile() ? p : null; } catch { return null; }
}

/** Juegos del catálogo de Wolf (source 'play'). Sin Wolf en este equipo → lista vacía. */
function scanPlay(ctx) {
  const file = wolfConfigPath(ctx);
  let text; try { text = fs.readFileSync(file, 'utf8'); } catch { return []; }
  const seen = new Set(), out = [];
  for (const a of parseWolfApps(text)) {
    const title = a.title.trim();
    if (seen.has(title)) continue;
    seen.add(title);
    const r = a.runner || {};
    out.push({
      key: 'play:' + title,
      name: title,
      source: 'play',
      platform: null,               // la consola ya va en el título («· Switch»): la web la deduce igual que en remoto
      launch: r.type === 'docker' && r.image ? { wolf: { name: r.name || '', image: r.image, mounts: r.mounts || [], env: r.env || [], devices: r.devices || [], base: r.base_create_json || '' } } : null,
      match: [],
      cover: coverPath(a.icon_png_path, file),
    });
  }
  return out;
}

module.exports = { scanPlay, parseWolfApps, tomlValue, wolfConfigPath, coverPath };
