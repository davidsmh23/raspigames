'use strict';
/**
 * Juegos de Windows antiguos del catálogo de Wolf (Comecocos, Minijuegos de El Planeta del Tesoro…): corren en un ESCRITORIO VIRTUAL de Wine
 * a su resolución nativa (`explorer /desktop=<id>,640x480`). En Wolf, sway lo amplía y lo centra; en el escritorio del Asus no hay sway, así
 * que Hyprland teselaba esa ventana a pantalla completa y el juego (640x480) quedaba pegado arriba a la izquierda.
 * Aquí: detectar ese tamaño en el script de arranque y, en Hyprland, dejar la ventana flotante, de su tamaño y centrada en el monitor.
 * (Para ampliarla hace falta gamescope: lo usa el lanzador de native.js si está instalado.)
 */
const cp = require('child_process');
const fs = require('fs');
const path = require('path');
const { isWineDesktop } = require('./xembed');

/** {name, w, h} del escritorio virtual de Wine del script de arranque de un juego, o null si no usa uno. */
function winDesktop(script) {
  const m = /\/desktop=([^,\s'"]+),(\d{3,4})x(\d{3,4})/.exec(String(script || ''));
  return m ? { name: m[1], w: +m[2], h: +m[3] } : null;
}

/** Esquina (coordenadas lógicas de Hyprland) para centrar w×h en el monitor `mon` de `hyprctl monitors -j`, sin las barras reservadas. */
function centerOn(mon, w, h) {
  const s = mon.scale || 1, r = mon.reserved || [0, 0, 0, 0];   // [izquierda, arriba, derecha, abajo]
  const aw = mon.width / s - r[0] - r[2], ah = mon.height / s - r[1] - r[3];
  return { x: Math.round(mon.x + r[0] + (aw - w) / 2), y: Math.round(mon.y + r[1] + (ah - h) / 2) };
}

/**
 * Órdenes `hyprctl dispatch <orden>` que dejan la ventana `c` (de `hyprctl clients -j`) flotante, de w×h y centrada; [] si ya está así.
 * `lua` = Hyprland ≥ 0.55 (configuración y dispatchers en Lua: `hl.dsp.window.*`); si no, la sintaxis clásica.
 */
function fixCommands(c, mon, w, h, lua = false) {
  const p = centerOn(mon, w, h), id = 'address:' + c.address;
  const ok = c.floating && Math.abs(c.size[0] - w) <= 2 && Math.abs(c.size[1] - h) <= 2 && Math.abs(c.at[0] - p.x) <= 2 && Math.abs(c.at[1] - p.y) <= 2;
  if (ok) return [];
  if (lua) return [
    ...(c.floating ? [] : [`hl.dsp.window.float({ action = "enable", window = "${id}" })`]),
    `hl.dsp.window.resize({ x = ${w}, y = ${h}, exact = true, window = "${id}" })`,
    `hl.dsp.window.move({ x = ${p.x}, y = ${p.y}, window = "${id}" })`,
  ];
  return [...(c.floating ? [] : [`setfloating ${id}`]), `resizewindowpixel exact ${w} ${h},${id}`, `movewindowpixel exact ${p.x} ${p.y},${id}`];
}

/** Firma de la instancia de Hyprland: la del entorno o, si no está, la más reciente de $XDG_RUNTIME_DIR/hypr. */
function signature(env) {
  if (env.HYPRLAND_INSTANCE_SIGNATURE) return env.HYPRLAND_INSTANCE_SIGNATURE;
  try {
    const d = path.join(env.XDG_RUNTIME_DIR || `/run/user/${process.getuid()}`, 'hypr');
    return fs.readdirSync(d).map(n => ({ n, t: fs.statSync(path.join(d, n)).mtimeMs })).sort((a, b) => b.t - a.t)[0]?.n || null;
  } catch { return null; }
}

function hyprctl(args, env, timeout = 4000) {
  return new Promise(res => cp.execFile('hyprctl', args, { env, timeout }, (e, out) => res(e ? null : String(out))));
}

/**
 * Mantiene centrada la ventana del juego mientras viva. `alive()` dice si el juego sigue; devuelve quien lo para.
 * Sin Hyprland (u otro escritorio) no hace nada: ahí el gestor de ventanas ya decide.
 */
function keepCentered({ env, win, alive, every = 1000, log = () => {} }) {
  const sig = signature(env);
  if (!sig || !win) return () => {};
  const henv = { ...env, HYPRLAND_INSTANCE_SIGNATURE: sig, XDG_RUNTIME_DIR: env.XDG_RUNTIME_DIR || `/run/user/${process.getuid()}` };
  let stopped = false, busy = false, seen = false, idle = 0, lua = null;
  const tick = async () => {
    if (stopped || busy) return;
    busy = true;
    try {
      if (!alive()) { if (seen || ++idle > 120) return stop(); }
      const [cj, mj] = await Promise.all([hyprctl(['-j', 'clients'], henv), hyprctl(['-j', 'monitors'], henv)]);
      if (!cj || !mj) return;
      if (lua === null) lua = /^ok/.test(String(await hyprctl(['dispatch', 'hl.dsp.exec_cmd("true")'], henv)).trim());   // sonda: ¿entiende los dispatchers Lua?
      const clients = JSON.parse(cj), mons = JSON.parse(mj);
      for (const c of clients) {
        if (!c.xwayland || !isWineDesktop(c.title, win.name)) continue;
        seen = true;
        const mon = mons.find(m => m.id === c.monitor) || mons[0];
        const cmds = mon ? fixCommands(c, mon, win.w, win.h, lua) : [];
        if (cmds.length) { log(`centrar ${win.w}x${win.h} (${c.address})`); for (const k of cmds) await hyprctl(['dispatch', k], henv); }
      }
    } catch { /* sin Hyprland o salida rara: se reintenta */ } finally { busy = false; }
  };
  const t = setInterval(tick, every);
  const stop = () => { stopped = true; clearInterval(t); };
  tick();
  return stop;
}

module.exports = { winDesktop, centerOn, fixCommands, signature, keepCentered };
