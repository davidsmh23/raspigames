'use strict';
// Pruebas sin Electron: node test/run.js
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const W = require('../lib/play');

const home = fs.mkdtempSync(path.join(os.tmpdir(), 'rg-asus-'));
const cfg = path.join(home, 'play', 'wolf', 'cfg');
fs.mkdirSync(cfg, { recursive: true });
fs.mkdirSync(path.join(home, 'play', 'wolf', 'covers', 'v'), { recursive: true });
fs.writeFileSync(path.join(home, 'play', 'wolf', 'covers', 'v', 'z.png'), 'x');
fs.writeFileSync(path.join(cfg, 'config.toml'), `
[[paired_clients]]
title = "no es una app"

[[profiles]]
id = "moonlight-profile-id"

[[profiles.apps]]
title = "Zelda · Switch"
start_virtual_compositor = true
icon_png_path = "/etc/wolf/covers/v/z.png"

[profiles.apps.runner]
type = "docker"
name = "WolfZelda"
image = "play-emu-switch:1"
mounts = ["play-smb-roms:/roms:ro", "/a:/b"]
env = ["RUN_SWAY=1", "GOW_REQUIRED_DEVICES=/dev/input/event* /dev/dri/*"]
base_create_json = """{"HostConfig":{"IpcMode":"host"}}"""

[[profiles.apps]]
title = "BMC4 · Better MC (1.20.1 Forge)"
icon_png_path = "/etc/wolf/covers/no-existe.png"

[profiles.apps.runner]
type = "docker"
image = "prism"

[gstreamer.video]
title = "tampoco"
`);

const g = W.scanPlay({ home, env: {} });
assert.deepStrictEqual(g.map(x => x.name), ['Zelda · Switch', 'BMC4 · Better MC (1.20.1 Forge)']);
assert.strictEqual(g[0].source, 'play');
assert.strictEqual(g[0].platform, null);
assert.strictEqual(g[0].cover, path.join(home, 'play', 'wolf', 'covers', 'v', 'z.png'));
assert.strictEqual(g[1].cover, null);
assert.deepStrictEqual(g[0].launch.wolf.mounts, ['play-smb-roms:/roms:ro', '/a:/b']);
assert.strictEqual(g[0].launch.wolf.base, '{"HostConfig":{"IpcMode":"host"}}');
assert.deepStrictEqual(W.scanPlay({ home: path.join(home, 'nada'), env: {} }), []);

// la web de la APK agrupa estos títulos en sus consolas
const L = require('../../app/src/main/assets/static/lib.js');
const m = L.buildLibrary({ este: g.map((x, i) => ({ id: i, name: x.name })) });
assert.deepStrictEqual([...m.values()].map(x => x.platform).sort(), ['minecraft', 'switch']);

fs.rmSync(home, { recursive: true, force: true });
console.log('ok');

// ---- juegos de Windows antiguos: escritorio virtual de Wine centrado (lib/hypr.js)
{
  const H = require('../lib/hypr');
  const script = `printf '%s' '#!/bin/bash\nexec python3 /opt/play/win-sync.py /roms/x y z TreasureArcade.exe /opt/proton/proton waitforexitandrun explorer '"'"'/desktop=minijuegos,640x480'"'"'\n' > run.sh`;
  assert.deepStrictEqual(H.winDesktop(script), { name: 'minijuegos', w: 640, h: 480 });
  assert.deepStrictEqual(H.winDesktop('explorer /desktop=comecocos,800x600'), { name: 'comecocos', w: 800, h: 600 });
  assert.strictEqual(H.winDesktop('exec retroarch -L core rom'), null);
  // monitor ultrapanorámico del Asus (3440x1440, barra de 35 px arriba): centrado en la zona útil
  const mon = { id: 1, x: 0, y: 0, width: 3440, height: 1440, scale: 1, reserved: [0, 35, 0, 0] };
  assert.deepStrictEqual(H.centerOn(mon, 640, 480), { x: 1400, y: 498 });
  assert.deepStrictEqual(H.centerOn({ ...mon, scale: 2, x: 100 }, 640, 480), { x: 100 + Math.round((1720 - 640) / 2), y: Math.round(35 + (720 - 35 - 480) / 2) });
  // la ventana teselada a 3420x1385 (la del error) se deja flotante, de 640x480 y centrada; ya colocada → nada que hacer
  const c = { address: '0xabc', floating: false, size: [3420, 1385], at: [10, 45], title: 'minijuegos', xwayland: true, monitor: 1 };
  assert.deepStrictEqual(H.fixCommands(c, mon, 640, 480), ['setfloating address:0xabc', 'resizewindowpixel exact 640 480,address:0xabc', 'movewindowpixel exact 1400 498,address:0xabc']);
  assert.deepStrictEqual(H.fixCommands(c, mon, 640, 480, true), ['hl.dsp.window.float({ action = "enable", window = "address:0xabc" })', 'hl.dsp.window.resize({ x = 640, y = 480, exact = true, window = "address:0xabc" })', 'hl.dsp.window.move({ x = 1400, y = 498, window = "address:0xabc" })']);
  assert.deepStrictEqual(H.fixCommands({ ...c, floating: true, size: [640, 480], at: [1400, 498] }, mon, 640, 480), []);
  assert.strictEqual(H.fixCommands({ ...c, floating: true }, mon, 640, 480).length, 2);   // flotante pero mal tamaño: sin setfloating
  assert.strictEqual(H.keepCentered({ env: { XDG_RUNTIME_DIR: '/nonexistent-rg' }, win: { name: 'x', w: 1, h: 1 }, alive: () => false })(), undefined);   // sin Hyprland: no hace nada
  console.log('hypr ok');
}

// ---- juego dentro de la ventana (lib/xembed.js)
{
  const E = require('../lib/xembed');
  assert.strictEqual(E.isWineDesktop('el_planeta_del_tesoro_minijuegos - Wine Desktop', 'el_planeta_del_tesoro_minijuegos'), true);
  assert.strictEqual(E.isWineDesktop('El_Planeta - wine desktop', 'el_planeta'), true);
  assert.strictEqual(E.isWineDesktop('El Planeta del Tesoro Mini-Juegos', 'el_planeta_del_tesoro_minijuegos'), false);   // la ventana del juego, no el escritorio
  assert.strictEqual(E.isWineDesktop('otro - Wine Desktop', 'el_planeta'), false);
  assert.strictEqual(E.isWineDesktop('x', ''), false);
  assert.strictEqual(E.isGamescope('gamescope'), true);
  assert.strictEqual(E.isGamescope('Termius'), false);
  // 640x480 centrado debajo de una barra de 57 px en una ventana de 3420x1385
  assert.deepStrictEqual(E.place({ x: 0, y: 57, w: 3420, h: 1328 }, 640, 480), { x: 1390, y: 481 });
  assert.deepStrictEqual(E.place({ x: 0, y: 57, w: 400, h: 300 }, 640, 480), { x: 0, y: 57 });   // zona más pequeña que el juego: arriba a la izquierda de la zona
  console.log('xembed ok');
}
