/* RaspiGames — la ficha de un juego toma los colores de su portada. Mismo algoritmo que la ficha de RaspiMovie (paleta de dos tonos a partir de
 * la imagen → variables de color de la página: --tint, --e-tint2, --bg, --e-btn…), pero la portada la sirve la propia app (/__cover/…, mismo
 * origen), así que se lee en un canvas sin CORS. Sin portada (equipo apagado), se usan los colores de la consola. Sin DOM salvo canvas/Image. */
(function (root) {
  'use strict';
  const lin = v => { v /= 255; return v <= .04045 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); };
  const hslHex = (h, s, l) => { const f = n => { const k = (n + h / 30) % 12, a = s * Math.min(l, 1 - l); return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)))).toString(16).padStart(2, '0'); }; return `#${f(0)}${f(8)}${f(4)}`; };
  const hexA = (hex, a) => { const n = parseInt(hex.slice(1), 16); return `rgba(${n >> 16 & 255}, ${n >> 8 & 255}, ${n & 255}, ${a})`; };
  const lumOf = hex => { const n = parseInt(hex.slice(1), 16); return .2126 * lin(n >> 16 & 255) + .7152 * lin(n >> 8 & 255) + .0722 * lin(n & 255); };
  /** Color de botón que aguanta texto blanco (el amarillo vivo, por ejemplo, se oscurece hasta ser legible). */
  const btnHex = (h, s, l) => { let c = hslHex(h, s, l); while (lumOf(c) > .24 && l > .26) { l -= .03; c = hslHex(h, s, l); } return c; };
  /** Tono (0–360) de un color #rrggbb. */
  function hueOfHex(hex) {
    const n = parseInt(hex.slice(1), 16), r = (n >> 16 & 255) / 255, g = (n >> 8 & 255) / 255, b = (n & 255) / 255, mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
    if (!d) return 220;
    const h = mx === r ? (g - b) / d % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
    return (h * 60 + 360) % 360;
  }

  /** Los dos tonos que mandan en una imagen (RGBA): el más presente (vivo y de luz media pesa más) y, si lo hay, otro claramente distinto. null = imagen en gris. */
  function palette(px) {
    const BINS = 36, wt = new Float64Array(BINS), sx = new Float64Array(BINS), sy = new Float64Array(BINS); let n = 0;
    for (let i = 0; i < px.length; i += 4) {
      n++;
      const r = px[i] / 255, g = px[i + 1] / 255, b = px[i + 2] / 255, mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn;
      if (!d || l < .06 || l > .96) continue;
      const w = d / (1 - Math.abs(2 * l - 1)) * Math.max(0, 1 - Math.abs(l - .5) * 1.6);
      let h = mx === r ? (g - b) / d % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; h = (h * 60 + 360) % 360;
      const k = Math.floor(h / 10) % BINS; wt[k] += w; sx[k] += w * Math.cos(h * Math.PI / 180); sy[k] += w * Math.sin(h * Math.PI / 180);
    }
    const sm = Array.from(wt, (_, k) => wt[(k + BINS - 1) % BINS] * .5 + wt[k] + wt[(k + 1) % BINS] * .5);
    let b1 = 0; for (let k = 1; k < BINS; k++) if (sm[k] > sm[b1]) b1 = k;
    if (!n || sm[b1] / n < .04) return null;
    const hueOf = k => { let x = 0, y = 0; for (const j of [k - 1, k, k + 1]) { const q = (j + BINS) % BINS; x += sx[q]; y += sy[q]; } return (Math.atan2(y, x) * 180 / Math.PI + 360) % 360; };
    let b2 = -1;
    for (let k = 0; k < BINS; k++) { const dist = Math.min(Math.abs(k - b1), BINS - Math.abs(k - b1)); if (dist >= 5 && sm[k] >= sm[b1] * .4 && (b2 < 0 || sm[k] > sm[b2])) b2 = k; }
    const h1 = hueOf(b1);
    return { h1, h2: b2 >= 0 ? hueOf(b2) : (h1 >= 25 && h1 < 100 ? h1 - 35 : h1 + 40 + 360) % 360 };   // del ámbar al amarillo-verde queda turbio: se tira hacia el rojo
  }

  /** Variables de color (CSS) de una paleta {h1,h2}. */
  function vars({ h1, h2 }) {
    const t1 = hslHex(h1, .9, .66), t2 = hslHex(h2, .85, .7), warm = hslHex((h1 + 320) % 360, .9, .7), soft = hslHex(h1, .9, .88);
    const b1 = btnHex(h1, .85, .52), b2 = btnHex(h2, .8, .48), bg = hslHex(h1, .4, .07);
    const mid = `color-mix(in srgb, ${t1} 50%, ${t2})`, bmid = `color-mix(in srgb, ${b1} 50%, ${b2})`;
    return {
      '--tint': t1, '--e-tint2': t2, '--e-warm': warm, '--e-soft': soft, '--tint-soft': hexA(t1, .18), '--e-glow': hexA(t1, .6), '--e-glow2': hexA(t2, .55),
      '--m1': hexA(t1, .5), '--m2': hexA(t2, .5), '--m3': hexA(warm, .26),
      '--e-grad': `linear-gradient(100deg, #fff 0%, ${soft} 22%, ${t1} 48%, ${mid} 72%, ${t2})`,
      '--e-btn': `linear-gradient(120deg, ${b1}, ${bmid} 45%, ${b2})`,
      '--bg': bg, '--bg2': bg, '--bg3': hslHex(h1, .3, .12), '--cell': hslHex(h1, .3, .115), '--glass': hexA(bg, .78), '--glass-solid': hexA(bg, .96),
    };
  }
  /** Los seis colores de una paleta, para los colores de la app: tinte, segundo tono, cálido, claro y los dos de los botones. */
  function colors({ h1, h2 }) { return [hslHex(h1, .9, .66), hslHex(h2, .85, .7), hslHex((h1 + 320) % 360, .9, .7), hslHex(h1, .9, .88), btnHex(h1, .85, .52), btnHex(h2, .8, .48)]; }
  function paint(el, pal) {
    const v = vars(pal);
    for (const k in v) el.style.setProperty(k, v[k]);
    el.classList.add('tinted'); el._tintVars = Object.keys(v);
  }
  function clear(el) { if (!el.classList.contains('tinted')) return; el.classList.remove('tinted'); (el._tintVars || []).forEach(k => el.style.removeProperty(k)); }

  /** Lee la portada (URL del mismo origen) en miniatura y devuelve su paleta (o null si es gris o no carga). */
  const fromImage = url => new Promise(res => {
    const im = new Image();
    im.onload = () => { try { const c = document.createElement('canvas'); c.width = c.height = 24; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(im, 0, 0, 24, 24); res(palette(x.getImageData(0, 0, 24, 24).data)); } catch { res(null); } };
    im.onerror = () => res(null);
    im.src = url;
  });

  root.RGTint = { palette, vars, colors, paint, clear, fromImage, hueOfHex, hslHex, hexA };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.RGTint;
})(typeof window !== 'undefined' ? window : globalThis);
