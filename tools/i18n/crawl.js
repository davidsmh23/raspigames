/* Recorre las pantallas y hojas de RaspiGames (en el idioma pedido con ?lang=) y anota los textos que SIGUEN en español.
 * Uso: tools/i18n/crawl.sh [en]   → imprime los textos sin traducir con la pantalla donde salen. */
(async () => {
  const W = ms => new Promise(r => setTimeout(r, ms));
  const SP = /[áéíóúñÁÉÍÓÚÑ¿¡«»]|\b(de|la|el|los|las|tu|tus|con|para|sin|que|se|por|una|este|esta|más|ya|hay|juego|juegos|equipo|equipos|elige|añade|pulsa|toca)\b/i;
  const seen = new Map();
  const grab = tag => {
    const w = document.createTreeWalker(document.body, 5);
    for (let n = w.nextNode(); n; n = w.nextNode()) {
      if (n.nodeType === 3) { if (n.parentNode.closest('[data-notr],script,style')) continue; const t = n.nodeValue.trim(); if (t.length > 1 && SP.test(t) && !seen.has(t)) seen.set(t, tag); }
      else for (const a of ['aria-label', 'placeholder', 'title', 'alt']) { const v = n.getAttribute && n.getAttribute(a); if (v && SP.test(v) && !seen.has(v)) seen.set(v, tag + '@' + a); }
    }
  };
  const go2 = async h => { location.hash = h; await W(900); grab(h); };
  const sheet = async (name, fn) => { try { fn(); await W(500); grab('hoja:' + name); closeSheet(); await W(450); } catch (e) { seen.set('ERROR ' + name + ': ' + e.message, 'crawl'); } };
  await W(2500);
  const keys = [...LIB.keys()], pc = keys.find(k => /hades|celeste|balatro/.test(k)) || keys[0], con = keys.find(k => / · /.test(k)) || keys[1];
  for (const h of ['#/home', '#/collections', '#/collection/p:switch', '#/collection/p:pc', '#/collection/fav', '#/hosts', '#/search', '#/settings', '#/streaming', '#/widgets', '#/list/tonight', '#/list/gems', '#/genre/' + encodeURIComponent('Acción'), '#/decade/2010', '#/game/' + encodeURIComponent(pc), '#/game/' + encodeURIComponent(con)]) await go2(h);
  location.hash = '#/home'; await W(600);
  const g = LIB.get(pc), h0 = [...HOSTS.values()][0];
  await sheet('cuenta', () => accountSheet()); await sheet('apoyar', () => supportSheet()); await sheet('color', () => accentSheet()); await sheet('idioma', () => langSheet());
  await sheet('clave', () => sgdbSheet()); await sheet('añadir equipo', () => addSheet()); await sheet('ruleta', () => surpriseSheet()); await sheet('privacidad', () => privacySheet());
  await sheet('colecciones', () => collectionsSheet(g)); await sheet('consola', () => platformSheet(g)); await sheet('nueva colección', () => newCollectionDialog(() => {}));
  if (h0) await sheet('emparejar', () => pairSheet(h0));
  try { tour(true); await W(600); grab('tutorial'); for (let i = 0; i < 6; i++) { document.querySelector('.tr-next')?.click(); await W(300); grab('tutorial' + i); } closeSheet(); } catch (e) { seen.set('ERROR tutorial: ' + e.message, 'crawl'); }
  toast('Añadido a favoritos', 'heart'); await W(200); grab('toast');
  document.body.dataset.dbg = JSON.stringify([...seen]);
})();
