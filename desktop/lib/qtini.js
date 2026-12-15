'use strict';
/**
 * Lectura/escritura mínima del formato INI de QSettings (el que usa moonlight-qt en modo portátil).
 *
 * Solo lo necesario para dejarle a moonlight-qt nuestra identidad (certificado, clave, uniqueid) y nuestros
 * equipos (con su certificado de servidor), sin tocar el resto de lo que guarde él (mandos, ventana…).
 * El escape de valores es una copia fiel de QSettingsPrivate::iniEscapedString / variantToString (qtbase).
 */
const fs = require('fs');

const isHex = c => (c >= 48 && c <= 57) || (c >= 65 && c <= 70) || (c >= 97 && c <= 102);

/** Escapa una cadena ya convertida por variantToString. `bytes` = true para @ByteArray (latin1, sin códec). */
function escapeString(str, latin1) {
  let out = '';
  let needsQuotes = false, escapeNextIfDigit = false;
  for (const chr of str) {
    const ch = chr.codePointAt(0);
    if (ch === 0x3b || ch === 0x2c || ch === 0x3d) needsQuotes = true;   // ; , =
    if (escapeNextIfDigit && isHex(ch)) { out += '\\x' + ch.toString(16); continue; }
    escapeNextIfDigit = false;
    switch (ch) {
      case 0: out += '\\0'; escapeNextIfDigit = true; break;
      case 7: out += '\\a'; break;
      case 8: out += '\\b'; break;
      case 12: out += '\\f'; break;
      case 10: out += '\\n'; break;
      case 13: out += '\\r'; break;
      case 9: out += '\\t'; break;
      case 11: out += '\\v'; break;
      case 0x22: case 0x5c: out += '\\' + chr; break;
      default:
        if (ch <= 0x1f || (ch >= 0x7f && latin1)) { out += '\\x' + ch.toString(16); escapeNextIfDigit = true; }
        else out += chr;
    }
  }
  if (needsQuotes || out.startsWith(' ') || out.endsWith(' ')) out = '"' + out + '"';
  return out;
}

/** Valor JS → texto INI tal como lo escribiría Qt. Buffer = QByteArray; boolean/number = como QVariant::toString. */
function encodeValue(v) {
  if (Buffer.isBuffer(v)) return escapeString('@ByteArray(' + v.toString('latin1') + ')', true);
  if (typeof v === 'boolean') return v ? 'true' : 'false';
  if (typeof v === 'number') return String(v);
  let s = String(v ?? '');
  if (s.startsWith('@')) s = '@' + s;
  return escapeString(s, false);
}

/** Clave → forma escapada de Qt (las «/» se escriben como «\»). */
function escapeKey(key) {
  let out = '';
  for (const chr of key) {
    const ch = chr.codePointAt(0);
    if (chr === '/') out += '\\';
    else if (/[A-Za-z0-9_.-]/.test(chr)) out += chr;
    else if (ch <= 0xff) out += '%' + ch.toString(16).toUpperCase().padStart(2, '0');
    else out += '%U' + ch.toString(16).toUpperCase().padStart(4, '0');
  }
  return out;
}

/** Fichero → [{name, lines:[texto]}] conservando el orden y el texto original. */
function parseSections(text) {
  const secs = [];
  let cur = null;
  for (const line of String(text || '').split(/\r?\n/)) {
    const m = /^\s*\[(.*)\]\s*$/.exec(line);
    if (m) { cur = { name: m[1], lines: [] }; secs.push(cur); continue; }
    if (!line.trim()) continue;
    if (!cur) { cur = { name: 'General', lines: [] }; secs.push(cur); }
    cur.lines.push(line);
  }
  return secs;
}

const keyOf = line => { const i = line.indexOf('='); return i < 0 ? line.trim() : line.slice(0, i).trim(); };

/**
 * Actualiza el INI de moonlight-qt:
 *  - general: {clave: valor} en [General] (se sustituyen solo esas claves)
 *  - arrays: {nombre: [ {clave: valor}, … ]} → la sección [nombre] se reescribe entera (formato de QSettings::beginWriteArray)
 */
function update(file, { general = {}, arrays = {} }) {
  let text = '';
  try { text = fs.readFileSync(file, 'utf8'); } catch { /* nuevo */ }
  const secs = parseSections(text);
  let gen = secs.find(s => s.name === 'General');
  if (!gen) { gen = { name: 'General', lines: [] }; secs.unshift(gen); }
  for (const [k, v] of Object.entries(general)) {
    const ek = escapeKey(k);
    gen.lines = gen.lines.filter(l => keyOf(l) !== ek);
    if (v !== undefined && v !== null) gen.lines.push(ek + '=' + encodeValue(v));
  }
  for (const [name, items] of Object.entries(arrays)) {
    const idx = secs.findIndex(s => s.name === name);
    const sec = { name, lines: [] };
    items.forEach((item, i) => {
      for (const [k, v] of Object.entries(item)) {
        if (v === undefined || v === null) continue;
        sec.lines.push(escapeKey(`${i + 1}/${k}`) + '=' + encodeValue(v));
      }
    });
    sec.lines.push('size=' + items.length);
    if (idx >= 0) secs[idx] = sec; else secs.push(sec);
  }
  const out = secs.filter(s => s.lines.length).map(s => `[${s.name}]\n${s.lines.join('\n')}\n`).join('\n');
  fs.mkdirSync(require('path').dirname(file), { recursive: true });
  const tmp = file + '.tmp';
  fs.writeFileSync(tmp, out);
  fs.renameSync(tmp, file);
}

module.exports = { escapeString, encodeValue, escapeKey, parseSections, update };
