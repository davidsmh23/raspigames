#!/usr/bin/env node
// Fotogramas REALES de la interfaz para el vídeo: desplazamientos (Inicio, ficha, colecciones) y el giro de la Ruleta, grabados de la propia web
// de la app (puente nativo simulado + biblioteca de demostración) a 30 fps → ../out/video-frames/<escena>/0000.jpg…  Lo demás son capturas fijas
// de ../out/screens/.   Uso: NODE_PATH=<node_modules con puppeteer-core> node capture.js [escena ...]
const { spawn } = require('child_process'); const path = require('path'); const fs = require('fs');
const puppeteer = require('puppeteer-core');
const ROOT = path.resolve(__dirname, '..', '..'), OUT = path.join(ROOT, 'play-store', 'out', process.env.VIDEO_LANG === 'en' ? 'video-frames-en' : 'video-frames'), LX = process.env.VIDEO_LANG === 'en' ? 'en' : 'es';   // VIDEO_LANG=en → fotogramas con la interfaz en inglés
const Q = '?demo&nounpaired', SCALE = 1.5, Q82 = 82;
const sleep = ms => new Promise(r => setTimeout(r, ms));
const ease = x => x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
const spin = title => `localStorage.setItem('rg:rl:kind','both');localStorage.setItem('rg:rl:unseen','0');surpriseSheet();`;
// escena: { hash, n = fotogramas, from, to (scrollTop), reduce }
const SC = {
  inicio: { hash: '#/home', n: 100, to: 1330 },
  ficha: { hash: '#/game/elden%20ring', n: 100, to: 980 },
  colecciones: { hash: '#/collections', n: 100, to: 1000 },
  ruleta: { hash: '#/home', n: 150, roulette: true },
};
async function settle(p) {
  for (let i = 0; i < 40; i++) { if (await p.evaluate(() => [...document.images].every(i => i.complete))) break; await sleep(200); }
  await sleep(500);
}
async function main(names) {
  fs.mkdirSync(OUT, { recursive: true });
  const port = 20000 + Math.floor(Math.random() * 20000);
  const srv = spawn('python3', [path.join(ROOT, 'tools', 'preview', 'server.py'), String(port)], { stdio: 'ignore' });
  await sleep(900);
  const b = await puppeteer.launch({ executablePath: '/usr/bin/chromium', headless: true, args: ['--no-sandbox', '--hide-scrollbars', '--disable-features=LazyImageLoading,LazyFrameLoading', '--host-resolver-rules=MAP *.steamgriddb.com ~NOTFOUND'] });
  try {
    for (const name of names.length ? names : Object.keys(SC)) {
      const s = SC[name], dir = path.join(OUT, name); fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
      const ctx = await b.createBrowserContext(), p = await ctx.newPage();
      await p.setViewport({ width: 412, height: 915, deviceScaleFactor: SCALE });
      if (!s.roulette) await p.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
      await p.goto(`http://127.0.0.1:${port}/${Q}&lang=${LX}${s.hash}`, { waitUntil: 'load' });
      await sleep(1800); await settle(p);
      const shot = i => p.screenshot({ path: path.join(dir, String(i).padStart(4, '0') + '.jpg'), type: 'jpeg', quality: Q82 });
      if (s.roulette) {
        // la hoja de la Ruleta sobre el Inicio desplazado hasta el banner; la tirada cae en Elden Ring (1.ª llamada a Math.random) y la animación se avanza a mano
        await p.evaluate(() => { const pg = document.querySelector('.page:not(.off)'); pg.scrollTop = document.querySelector('[data-sec=surprise]').getBoundingClientRect().top + pg.scrollTop - 96; });
        await sleep(600);
        await p.evaluate(() => { localStorage.setItem('rg:rl:kind', 'both'); localStorage.setItem('rg:rl:unseen', '0'); surpriseSheet(); });
        await sleep(1200); await settle(p);
        await p.evaluate(() => { const g = games().filter(playable), i = g.findIndex(x => x.name === 'Elden Ring'), r = Math.random; let n = 0; Math.random = () => n++ ? r() : (i + .5) / g.length; SH.querySelector('[data-a=spin]').click(); });
        await sleep(60);
        const dur = await p.evaluate(() => { const a = document.querySelector('.rl-track').getAnimations()[0]; a.pause(); return a.effect.getComputedTiming().duration; });
        for (let i = 0; i < s.n; i++) {
          const t = Math.min(dur, i / (s.n - 1) * (dur + 300));
          await p.evaluate(t => { const a = document.querySelector('.rl-track').getAnimations()[0]; if (a) a.currentTime = t; }, t);
          await sleep(60); await shot(i);
          if (i === s.n - 1 || t >= dur) { /* el resto se queda en el último */ }
        }
        // el estado final con el botón «Jugar» (la animación termina y la hoja pasa a «resultado»)
        await p.evaluate(() => { const a = document.querySelector('.rl-track').getAnimations()[0]; if (a) a.finish(); });
        await sleep(900); await shot(s.n);
      } else {
        for (let i = 0; i < s.n; i++) {
          const y = Math.round(ease(i / (s.n - 1)) * s.to);
          await p.evaluate(y => { document.querySelector('.page:not(.off)').scrollTop = y; }, y);
          await sleep(110); await shot(i);
        }
      }
      console.log(name, fs.readdirSync(dir).length, 'fotogramas');
      await ctx.close();
    }
  } finally { await b.close(); srv.kill(); }
}
main(process.argv.slice(2)).catch(e => { console.error(e); process.exit(1); });
