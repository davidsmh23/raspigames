'use strict';
/**
 * ¿Qué juego está en marcha? Se mira /proc: la línea de órdenes, el ejecutable y la carpeta de trabajo de cada proceso del usuario
 * contra lo que delata a cada juego (AppId=<id> de Steam, su carpeta de instalación, la ROM…), más los procesos que lanzó esta app.
 * Cerrar un juego = SIGTERM a esos procesos y a sus hijos; a los 5 s, SIGKILL a los que sigan.
 */
const fs = require('fs');
const path = require('path');

/** Lista de procesos: [{pid, ppid, pgid, cmd, exe, cwd}] (solo los que se pueden leer: los del usuario). procDir para las pruebas. */
function listProcs(procDir = '/proc') {
  let names; try { names = fs.readdirSync(procDir); } catch { return []; }
  const out = [];
  for (const n of names) {
    if (!/^\d+$/.test(n)) continue;
    const d = path.join(procDir, n);
    let stat, cmd;
    try { stat = fs.readFileSync(path.join(d, 'stat'), 'utf8'); cmd = fs.readFileSync(path.join(d, 'cmdline'), 'utf8').replace(/\0+$/, '').split('\0').join(' '); } catch { continue; }
    const r = stat.slice(stat.lastIndexOf(')') + 2).split(' ');   // state ppid pgrp …
    let exe = '', cwd = '';
    try { exe = fs.readlinkSync(path.join(d, 'exe')); } catch { /* */ }
    try { cwd = fs.readlinkSync(path.join(d, 'cwd')); } catch { /* */ }
    out.push({ pid: +n, ppid: +r[1], pgid: +r[2], state: r[0], cmd, exe, cwd });
  }
  return out;
}

/** ¿Este proceso es de este juego? pats: textos de game.match. Para no confundir carpetas («/Juego/» vs «/Juego 2/») los patrones de carpeta acaban en «/». */
function procMatches(p, game) {
  if (p.state === 'Z') return false;
  for (const m of game.match || []) {
    if (!m) continue;
    if (/^AppId=\d+$/.test(m)) { if (new RegExp(`(^|\\s)${m}(\\s|$)`).test(p.cmd)) return true; continue; }
    if (p.cmd.includes(m) || (p.exe && p.exe.includes(m))) return true;
    if (m.endsWith('/') && p.cwd && (p.cwd + '/').startsWith(m)) return true;
  }
  return false;
}

/** Procesos de cada juego: Map key → [pid…]. tracked: Map key → pgid lanzado por la app. self: pid de esta app (se ignoran sus propios procesos). */
function runningGames(procs, games, tracked = new Map(), self = process.pid) {
  // los procesos de esta misma app (Electron: principal, GPU, páginas…) no cuentan; lo que lanzó para un juego sí
  const selfExe = (procs.find(p => p.pid === self) || {}).exe || process.execPath;
  const mine = new Set([self]);
  let grew = true;
  while (grew) { grew = false; for (const p of procs) if (!mine.has(p.pid) && mine.has(p.ppid) && p.exe === selfExe) { mine.add(p.pid); grew = true; } }
  const out = new Map();
  const add = (k, pid) => { const a = out.get(k) || []; if (!a.includes(pid)) a.push(pid); out.set(k, a); };
  for (const [k, pg] of tracked) for (const p of procs) if (p.pgid === pg && p.state !== 'Z') add(k, p.pid);
  for (const g of games) {
    if (!g.match || !g.match.length) continue;
    for (const p of procs) if (!mine.has(p.pid) && procMatches(p, g)) add(g.key, p.pid);
  }
  return out;
}

/** pids y todos sus descendientes. */
function withChildren(procs, pids) {
  const set = new Set(pids);
  let grew = true;
  while (grew) { grew = false; for (const p of procs) if (!set.has(p.pid) && set.has(p.ppid)) { set.add(p.pid); grew = true; } }
  return [...set];
}

function killTree(pids, procDir = '/proc') {
  const all = withChildren(listProcs(procDir), pids).filter(p => p !== process.pid);
  for (const p of all) { try { process.kill(p, 'SIGTERM'); } catch { /* */ } }
  setTimeout(() => { for (const p of all) { try { process.kill(p, 0); process.kill(p, 'SIGKILL'); } catch { /* ya no está */ } } }, 5000).unref?.();
  return all.length;
}

module.exports = { listProcs, procMatches, runningGames, withChildren, killTree };
