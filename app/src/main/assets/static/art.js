/* RaspiGames — logo oficial de cada consola para su colección (static/logos/<id>.svg): iconos de marca de Simple Icons (CC0) con sus colores
 * de marca y logos de Wikimedia Commons, sobre una placa clara. Son marcas de sus propietarios, usadas solo para identificar la consola.
 * Sin logo libre (V.Smile) o sin ser una consola (Apps), sale el nombre en texto. consoleArt(id) devuelve el HTML de la placa. */
(function (root) {
  'use strict';
  const LOGO = new Set(['pc', 'switch', 'ps3', 'ps2', 'ps1', 'psp', 'wii', 'gc', '3ds', 'nds', 'atari', 'n64', 'gba', 'snes', 'nes', 'minecraft', 'genesis', 'gb', 'windows']);
  const TEXT = { vsmile: 'V.Smile', apps: 'Apps' };
  /** Placa con el logo de la consola (o su nombre en texto si no hay logo). */
  function consoleArt(id, cls) {
    if (LOGO.has(id)) return `<span class="plat-logo ${cls || ''}"><img src="/static/logos/${id}.svg" alt="" decoding="async"></span>`;
    return `<span class="plat-logo plat-text ${cls || ''}"><b>${TEXT[id] || id}</b></span>`;
  }
  root.RGArt = { consoleArt, has: id => LOGO.has(id), ids: [...LOGO] };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.RGArt;
})(typeof window !== 'undefined' ? window : globalThis);
