#!/usr/bin/env node
// Capturas REALES de la interfaz (Chromium + puppeteer-core + puente nativo simulado + biblioteca de demostración) → play-store/out/screens/<nombre>.png
// (824×1830 = ventana de 412×915 a 2×). Espera a que carguen todas las imágenes (con --virtual-time-budget se perdían carátulas).
// Antes, una vez: python3 play-store/tools/fetch-demo-art.py.   Uso: NODE_PATH=<carpeta con node_modules de puppeteer-core> node play-store/tools/screens.js [nombre ...]
const { spawn } = require('child_process'); const path = require('path'); const fs = require('fs');
const puppeteer = require('puppeteer-core');
const ROOT = path.resolve(__dirname, '..', '..'), OUT = path.join(ROOT, 'play-store', 'out', process.env.SCREENS_LANG === 'en' ? 'screens-en' : 'screens');
const LX = process.env.SCREENS_LANG === 'en' ? 'en' : 'es';   // idioma de la interfaz: SCREENS_LANG=en node screens.js → out/screens-en/
const Q = '?demo&nounpaired';
// Ruleta: la primera llamada a Math.random decide el juego de la tirada; las demás siguen al azar con semilla (demo.js)
const spin = (title, kind = 'both') => `localStorage.setItem('rg:rl:kind','${kind}');localStorage.setItem('rg:rl:unseen','0');surpriseSheet();setTimeout(()=>{const g=games().filter(playable);const i=g.findIndex(x=>x.name==='${title}');const r=Math.random;let n=0;Math.random=()=>n++?r():(i+.5)/g.length;SH.querySelector('[data-a=spin]').click();},700)`;
const scroll = y => `document.querySelector('.page:not(.off)').scrollTop=${y}`;
const S = {
  'inicio': { h: '#/home' },
  'inicio-scroll': { h: '#/home', go: scroll(1500) },
  'inicio-neon': { h: '#/home', q: Q + '&accent=neon' },
  'inicio-fuego': { h: '#/home', q: Q + '&accent=fuego' },
  'inicio-enjuego': { h: '#/home', q: Q + '&running=Hades&accent=juego' },
  'enjuego-celeste': { h: '#/home', q: Q + '&running=Celeste%20%C2%B7%20Switch&accent=juego' },
  'enjuego-outer': { h: '#/home', q: Q + '&running=Outer%20Wilds&accent=juego' },
  'ficha': { h: '#/game/elden%20ring' },
  'ficha-detalle': { h: '#/game/elden%20ring', go: scroll(720) },
  'ficha-outer': { h: '#/game/outer%20wilds' },
  'ficha-hades': { h: '#/game/hades' },
  'ruleta': { h: '#/home', go: `{const p=document.querySelector('.page:not(.off)');p.scrollTop=document.querySelector('[data-sec=surprise]').getBoundingClientRect().top+p.scrollTop-96}` + ';' + spin('Elden Ring') },
  'colecciones': { h: '#/collections' },
  'colecciones-consolas': { h: '#/collections', go: scroll(560) },
  'col-switch': { h: '#/collection/p%3Aswitch' },
  'col-pc': { h: '#/collection/p%3Apc' },
  'colores': { h: '#/home', go: 'accentSheet()' },
  'widgets': { h: '#/widgets', q: Q + '&running=Hades' },
  'widgets-2': { h: '#/widgets', q: Q + '&running=Hades', go: scroll(420) },
  'equipos': { h: '#/hosts', q: '?demo' },
  'ajustes': { h: '#/settings' },
  'streaming': { h: '#/streaming' },
  'buscar': { h: '#/search' },
};
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function settle(p, ms = 600) {   // imágenes cargadas y estables
  for (let i = 0; i < 40; i++) {
    const ok = await p.evaluate(() => [...document.images].every(i => i.complete));
    if (ok) { await sleep(ms); if (await p.evaluate(() => [...document.images].every(i => i.complete))) return; }
    await sleep(250);
  }
}
async function main(names) {
  fs.mkdirSync(OUT, { recursive: true });
  const port = 20000 + Math.floor(Math.random() * 20000);
  const srv = spawn('python3', [path.join(ROOT, 'tools', 'preview', 'server.py'), String(port)], { stdio: 'ignore' });
  await sleep(900);
  const b = await puppeteer.launch({ executablePath: '/usr/bin/chromium', headless: true, args: ['--no-sandbox', '--hide-scrollbars', '--disable-features=LazyImageLoading,LazyFrameLoading', '--host-resolver-rules=MAP *.steamgriddb.com ~NOTFOUND'] });
  try {
    for (const n of names.length ? names : Object.keys(S)) {
      const s = S[n]; if (!s) { console.log('¿' + n + '?'); continue; }
      const ctx = await b.createBrowserContext(), p = await ctx.newPage();   // contexto limpio: nada de lo guardado en una pantalla pasa a la siguiente
      await p.setViewport({ width: s.w || 412, height: s.h2 || 915, deviceScaleFactor: 2 });
      await p.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
      await p.goto(`http://127.0.0.1:${port}/${s.q || Q}&lang=${LX}${s.h}`, { waitUntil: 'load' });
      await sleep(1800); await settle(p);
      if (s.go) { await p.evaluate(c => (0, eval)(c), s.go); await sleep(900); await settle(p); }
      await sleep(500);
      await p.screenshot({ path: path.join(OUT, n + '.png'), type: 'png' });
      console.log(n, fs.statSync(path.join(OUT, n + '.png')).size);
      await ctx.close();
    }
  } finally { await b.close(); srv.kill(); }
}
module.exports = { S };
if (require.main === module) main(process.argv.slice(2)).catch(e => { console.error(e); process.exit(1); });
