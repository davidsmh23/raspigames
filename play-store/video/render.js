// Graba video.html fotograma a fotograma (Chromium del sistema) y lo pasa a MP4 con ffmpeg, sin ficheros intermedios.
// Uso: NODE_PATH=<node_modules con puppeteer-core> node render.js es|en [salida.mp4]
const { spawn } = require('child_process');
const path = require('path'); const fs = require('fs');
const puppeteer = require('puppeteer-core');

const lang = process.argv[2] === 'en' ? 'en' : 'es';
const outDir = path.join(__dirname, '..', 'out', 'video'); fs.mkdirSync(outDir, { recursive: true });
const out = process.argv[3] || path.join(outDir, `RaspiGames-${lang}.mp4`);
const FPS = 30;

(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/chromium', headless: true, args: ['--no-sandbox', '--hide-scrollbars', '--force-color-profile=srgb', '--allow-file-access-from-files'] });
  const p = await b.newPage();
  await p.setViewport({ width: 1920, height: 1080, deviceScaleFactor: 1 });
  await p.goto('file://' + path.join(__dirname, 'video.html') + '?lang=' + lang, { waitUntil: 'load' });
  await p.waitForFunction('window.READY === true', { timeout: 120000 });
  const dur = await p.evaluate(() => window.DURATION);
  const frames = Math.round(dur / 1000 * FPS);
  const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'mjpeg', '-i', '-',
    '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '18', '-preset', 'medium', '-movflags', '+faststart', out], { stdio: ['pipe', 'inherit', 'inherit'] });
  const t0 = Date.now();
  for (let f = 0; f < frames; f++) {
    await p.evaluate(t => window.seek(t), f * 1000 / FPS);
    const buf = await p.screenshot({ type: 'jpeg', quality: 93 });
    if (!ff.stdin.write(buf)) await new Promise(r => ff.stdin.once('drain', r));
    if (f % 90 === 0) console.log(`${lang}: ${f}/${frames} (${Math.round((Date.now() - t0) / 1000)} s)`);
  }
  ff.stdin.end();
  await new Promise(r => ff.on('close', r));
  await b.close();
  console.log('listo:', out);
})().catch(e => { console.error(e); process.exit(1); });
