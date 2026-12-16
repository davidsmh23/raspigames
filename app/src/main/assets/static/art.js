/* RaspiGames — logo oficial de cada consola para su colección (static/logos/<id>.svg), sobre una tarjeta sencilla con el color de la marca
 * (Switch: logo blanco sobre rojo; NES, SNES, N64, Game Boy…: su logo de siempre sobre fondo claro). Iconos de Simple Icons (CC0) y logos de
 * Wikimedia Commons: son marcas de sus propietarios, usadas solo para identificar la consola. Sin logo libre (V.Smile) o sin ser una consola
 * (Apps), sale el nombre en texto. consoleArt(id) devuelve el logo; brandBg(id) el fondo de la tarjeta. */
(function (root) {
  'use strict';
  // [fondo, modo, ancho del logo en %]: «w» = logo en blanco (silueta) sobre el color de marca; «o» = el logo original, sobre fondo claro
  const LIGHT = '#f3f4f8';
  const BRAND = {
    switch: ['#e60012', 'w', 56], switch2: ['#e60012', 'w', 50], pc: ['#171a21', 'w', 52], windows: ['#0078d4', 'w', 50], minecraft: [LIGHT, 'o', 84],
    ps1: ['#2c2f37', 'w', 54], ps2: ['#0c3fa5', 'w', 66], ps3: ['#15171d', 'w', 62], psp: ['#101a2e', 'w', 66],
    wii: ['#2ea8d6', 'w', 56], gc: ['#5b4db3', 'w', 50], '3ds': ['#cd1128', 'w', 50], nds: ['#2a2d35', 'w', 70], atari: ['#d41f2d', 'w', 50],
    n64: [LIGHT, 'o', 84], gba: [LIGHT, 'o', 84], snes: [LIGHT, 'o', 80], nes: [LIGHT, 'o', 78], gb: [LIGHT, 'o', 80], genesis: ['#0a4aa8', 'w', 46],
  };
  const TEXT = { vsmile: ['V.Smile', '#0c8f4a'], apps: ['Apps', '#4a5367'] };
  const brandBg = id => (BRAND[id] || TEXT[id] || ['#243056'])[0];
  /** El logo de la consola (o su nombre en texto si no hay logo libre). Se pinta dentro de una tarjeta con brandBg(id) de fondo. */
  function consoleArt(id, cls) {
    const b = BRAND[id];
    if (b) return `<span class="plat-logo ${b[1] === 'w' ? 'wh' : 'or'} ${cls || ''}"><img src="/static/logos/${id}.svg" alt="" decoding="async" style="width:${b[2]}%"></span>`;
    return `<span class="plat-logo plat-text wh ${cls || ''}"><b>${(TEXT[id] || [id])[0]}</b></span>`;
  }
  root.RGArt = { consoleArt, brandBg, has: id => !!BRAND[id], ids: Object.keys(BRAND) };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.RGArt;
})(typeof window !== 'undefined' ? window : globalThis);
