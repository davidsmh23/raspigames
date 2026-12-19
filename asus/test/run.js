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
