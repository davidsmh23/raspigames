// Fotogramas sueltos para revisar: node preview.js es|en carpeta t1 t2 ...  (ms)
const path = require('path'); const puppeteer = require('puppeteer-core');
(async () => {
  const [lang, dir, ...ts] = process.argv.slice(2);
  const b = await puppeteer.launch({ executablePath: '/usr/bin/chromium', headless: true, args: ['--no-sandbox', '--hide-scrollbars', '--allow-file-access-from-files'] });
  const p = await b.newPage(); await p.setViewport({ width: 1920, height: 1080 });
  await p.goto('file://' + path.join(__dirname, 'video.html') + '?lang=' + lang); await p.waitForFunction('window.READY === true', { timeout: 120000 });
  for (const t of ts) { await p.evaluate(x => window.seek(x), +t); await p.screenshot({ path: path.join(dir, `f${t}.jpg`), type: 'jpeg', quality: 80 }); }
  await b.close();
})();
