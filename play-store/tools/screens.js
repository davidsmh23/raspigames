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
  'inicio-enjuego': { h: '#/home', q: Q + '&running=Cyberpunk%202077&accent=juego' },
  'enjuego-celeste': { h: '#/home', q: Q + '&running=Celeste%20%C2%B7%20Switch&accent=juego' },
  'enjuego-outer': { h: '#/home', q: Q + '&running=Outer%20Wilds&accent=juego' },
  'ficha': { h: '#/game/the%20last%20of%20us%20part%20i' },
  'ficha-detalle': { h: '#/game/the%20last%20of%20us%20part%20i', go: scroll(720) },
  'ficha-tlou': { h: '#/game/the%20last%20of%20us%20part%20i' },
  'ficha-cyber': { h: '#/game/cyberpunk%202077' },
  'ficha-outer': { h: '#/game/outer%20wilds' },
  'ficha-hades': { h: '#/game/hades' },
  'ruleta': { h: '#/home', go: `{const p=document.querySelector('.page:not(.off)');p.scrollTop=document.querySelector('[data-sec=surprise]').getBoundingClientRect().top+p.scrollTop-96}` + ';' + spin('Red Dead Redemption 2') },
  'colecciones': { h: '#/collections' },
  'colecciones-consolas': { h: '#/collections', go: scroll(560) },
  'col-switch': { h: '#/collection/p%3Aswitch' },
  'col-pc': { h: '#/collection/p%3Apc' },
  'colores': { h: '#/home', go: 'accentSheet()' },
  'widgets': { h: '#/widgets', q: Q + '&running=Cyberpunk%202077' },
  'widgets-2': { h: '#/widgets', q: Q + '&running=Cyberpunk%202077', go: scroll(420) },
  'equipos': { h: '#/hosts', q: '?demo' },
  'ajustes': { h: '#/settings' },
  'streaming': { h: '#/streaming' },
  'buscar': { h: '#/search' },
};
// Pantallas de la app de PC (desktop/): misma web + capa desktop.css/js, ventana 1280×720 a 1,5× → 1920×1080 en ../out/screens-desktop/<es|en>-<nombre>.png
//   DESKTOP=1 node screens.js [inicio ficha]
const DESKTOP = !!process.env.DESKTOP;
const SD = { 'inicio': { h: '#/home' }, 'ficha': { h: '#/game/red%20dead%20redemption%202' } };
const DSK_FAKE = `<script>Object.assign(window.RaspiNative,{dskInfo:()=>JSON.stringify({zoom:'auto',zoomNow:1,fullscreen:false,minimize:true,platform:'win32',moonlight:true}),dskSet:()=>true,dskStream:()=>'{"on":false}',dskStreamEnd:()=>true,dskStreamFocus:()=>true,dskFullscreen:()=>false,dskOpenFolder:()=>{},quit:()=>{}});window.RaspiDesktop={platform:'win32'};</script>`;
async function desktopLayer(p) {   // como desktop/main.js: CSS en <head> y desktop.js después de widgets.js; /desktop/* desde desktop/web
  await p.setRequestInterception(true);
  p.on('request', async r => {
    const u = new URL(r.url());
    if (u.pathname.startsWith('/desktop/')) {
      const f = path.join(ROOT, 'desktop', 'web', path.basename(u.pathname));
      return r.respond({ status: 200, contentType: f.endsWith('.css') ? 'text/css' : 'text/javascript', body: fs.readFileSync(f) });
    }
    if (r.resourceType() === 'document') {
      let html = await (await fetch(r.url())).text();
      html = html.replace('</head>', '<link rel="stylesheet" href="/desktop/desktop.css"></head>')
        .replace(/(<script src="\/static\/widgets\.js"><\/script>)/, '$1' + DSK_FAKE + '<script src="/desktop/desktop.js"></script>');
      return r.respond({ status: 200, contentType: 'text/html', body: html });
    }
    r.continue();
  });
}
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
    const SS = DESKTOP ? SD : S;
    for (const n of names.length ? names : Object.keys(SS)) {
      const s = SS[n]; if (!s) { console.log('¿' + n + '?'); continue; }
      const ctx = await b.createBrowserContext(), p = await ctx.newPage();   // contexto limpio: nada de lo guardado en una pantalla pasa a la siguiente
      if (DESKTOP) { await desktopLayer(p); await p.setViewport({ width: 1280, height: 720, deviceScaleFactor: 1.5 }); }
      else await p.setViewport({ width: s.w || 412, height: s.h2 || 915, deviceScaleFactor: 2 });
      await p.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
      await p.goto(`http://127.0.0.1:${port}/${s.q || Q}&lang=${LX}${s.h}`, { waitUntil: 'load' });
      await sleep(1800); await settle(p);
      if (s.go) { await p.evaluate(c => (0, eval)(c), s.go); await sleep(900); await settle(p); }
      await sleep(500);
      const file = DESKTOP ? path.join(ROOT, 'play-store', 'out', 'screens-desktop', `${LX}-${n}.png`) : path.join(OUT, n + '.png');
      await p.screenshot({ path: file, type: 'png' });
      console.log(file, fs.statSync(file).size);
      await ctx.close();
    }
  } finally { await b.close(); srv.kill(); }
}
module.exports = { S };
if (require.main === module) main(process.argv.slice(2)).catch(e => { console.error(e); process.exit(1); });
