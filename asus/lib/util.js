'use strict';
/** Utilidades sin dependencias: VDF de Steam, ficheros .desktop, trocear órdenes y buscar programas. */
const fs = require('fs');
const path = require('path');

/** VDF de texto de Steam (KeyValues): "clave" "valor" y "clave" { … }. Devuelve un objeto; claves en minúsculas. */
function parseVdf(text) {
  const s = String(text || '');
  let i = 0;
  const ws = () => {
    for (;;) {
      while (i < s.length && /\s/.test(s[i])) i++;
      if (s[i] === '/' && s[i + 1] === '/') { while (i < s.length && s[i] !== '\n') i++; continue; }
      break;
    }
  };
  const str = () => {
    ws();
    if (s[i] === '"') {
      i++; let o = '';
      while (i < s.length && s[i] !== '"') { if (s[i] === '\\' && i + 1 < s.length) { const c = s[++i]; o += c === 'n' ? '\n' : c === 't' ? '\t' : c; i++; } else o += s[i++]; }
      i++; return o;
    }
    let o = ''; while (i < s.length && !/[\s{}"]/.test(s[i])) o += s[i++];
    return o;
  };
  const obj = () => {
    const o = {};
    for (;;) {
      ws();
      if (i >= s.length) return o;
      if (s[i] === '}') { i++; return o; }
      const k = str().toLowerCase();
      ws();
      if (s[i] === '{') { i++; o[k] = obj(); } else o[k] = str();
    }
  };
  return obj();
}

/** Línea Exec de un .desktop (o una orden escrita a mano) → argumentos, con las comillas de la especificación. Quita %f %u %F %U… */
function splitCommand(line) {
  const out = []; let cur = '', q = null, has = false;
  const s = String(line || '');
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (q) {
      if (c === q) { q = null; continue; }
      if (c === '\\' && q === '"' && i + 1 < s.length && '"`$\\'.includes(s[i + 1])) { cur += s[++i]; continue; }
      cur += c; continue;
    }
    if (c === '"' || c === "'") { q = c; has = true; continue; }
    if (c === '\\' && i + 1 < s.length) { cur += s[++i]; has = true; continue; }
    if (/\s/.test(c)) { if (cur || has) out.push(cur); cur = ''; has = false; continue; }
    cur += c; has = true;
  }
  if (cur || has) out.push(cur);
  return out;
}
const stripFieldCodes = args => args.filter(a => !/^%[fFuUdDnNickvm]$/.test(a)).map(a => a.replace(/%%/g, '%'));

/** [Desktop Entry] de un .desktop → {name, exec, categories[], noDisplay, hidden, type, icon, path} */
function parseDesktopEntry(text) {
  const o = {}; let inMain = false;
  for (const raw of String(text || '').split(/\r?\n/)) {
    const l = raw.trim();
    if (!l || l.startsWith('#')) continue;
    if (l.startsWith('[')) { inMain = l === '[Desktop Entry]'; continue; }
    if (!inMain) continue;
    const e = l.indexOf('='); if (e < 0) continue;
    const k = l.slice(0, e).trim(), v = l.slice(e + 1).trim();
    if (!(k in o)) o[k] = v;
  }
  return {
    name: o.Name || '', exec: o.Exec || '', categories: (o.Categories || '').split(';').filter(Boolean), type: o.Type || '',
    noDisplay: /^true$/i.test(o.NoDisplay || ''), hidden: /^true$/i.test(o.Hidden || ''), icon: o.Icon || '', path: o.Path || '',
  };
}

const readText = f => { try { return fs.readFileSync(f, 'utf8'); } catch { return null; } };
const readJsonFile = f => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return null; } };
const isDir = p => { try { return fs.statSync(p).isDirectory(); } catch { return false; } };
const isFile = p => { try { return fs.statSync(p).isFile(); } catch { return false; } };
const real = p => { try { return fs.realpathSync(p); } catch { return null; } };

/** Programa en el PATH (o null). */
function which(bin, envPath = process.env.PATH) {
  if (!bin) return null;
  if (bin.includes('/')) return isFile(bin) ? bin : null;
  for (const d of String(envPath || '').split(':')) {
    if (!d) continue;
    const f = path.join(d, bin);
    try { fs.accessSync(f, fs.constants.X_OK); if (isFile(f)) return f; } catch { /* */ }
  }
  return null;
}

/** ¿Está instalada esta app Flatpak (de sistema o de usuario)? */
function hasFlatpak(id, home) {
  return isDir(path.join('/var/lib/flatpak/app', id)) || isDir(path.join(home, '.local/share/flatpak/app', id));
}

/** Hash estable de 31 bits (positivo, distinto de 0) → id numérico del juego para la web. */
function stableId(key) {
  let h = 2166136261;
  for (let i = 0; i < key.length; i++) { h ^= key.charCodeAt(i); h = Math.imul(h, 16777619); }
  return (h >>> 1) || 1;
}

const normName = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[™®©]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();

module.exports = { parseVdf, splitCommand, stripFieldCodes, parseDesktopEntry, readText, readJsonFile, isDir, isFile, real, which, hasFlatpak, stableId, normName };
