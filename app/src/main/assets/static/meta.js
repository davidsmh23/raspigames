/* RaspiGames — datos de cada juego (descripción, año, géneros, desarrollador, nota, capturas). Sin DOM: se prueba en Node.
 *
 * Moonlight/Sunshine/Wolf solo dan el título, así que los datos se buscan en fuentes públicas SIN clave ni cuenta, desde el móvil:
 *   · PC (Steam/Epic/GOG, Windows): la tienda de Steam (descripción, géneros, desarrollador, fecha, nota de Metacritic, capturas).
 *   · Consolas y lo que Steam no tenga: Wikipedia (primero en español, luego en inglés): resumen, año, géneros y desarrollador.
 * Si algo no se encuentra, la ficha del juego sigue funcionando (solo sin esos datos). Nada se envía salvo el título del juego.
 * Las peticiones las hace la parte nativa (la web no puede por CORS) y se guarda el resultado en el móvil.
 */
(function (root) {
  'use strict';
  const L = root.RGLib || (typeof require !== 'undefined' ? require('./lib.js') : null);
  const norm = L.norm;
  const enc = encodeURIComponent;

  /* ---------- géneros: nombres de Steam/Wikipedia (es/en) → categorías de la app ---------- */
  const GENRES = [
    ['Acción', /\b(accion|action|beat 'em up|hack and slash|hack n slash)\b/],
    ['Aventura', /\b(aventura|adventure)s?\b/],
    ['Rol', /\b(rol|jrpg|rpg|role[- ]?playing|juego de rol)\b/],
    ['Plataformas', /\b(plataformas|platform(er)?s?|platformer)\b/],
    ['Carreras', /\b(carreras|racing|conduccion)\b/],
    ['Lucha', /\b(lucha|fighting)\b/],
    ['Deportes', /\b(deportes?|sports?|futbol|football|baloncesto|basketball)\b/],
    ['Puzles', /\b(puzles?|puzzles?|rompecabezas)\b/],
    ['Estrategia', /\b(estrategia|strategy|tower defense|tactic[oa]s?)\b/],
    ['Simulación', /\b(simulacion|simulation|simulador|simulator)\b/],
    ['Disparos', /\b(disparos?|shooter|shoot 'em up|first-person shooter|fps|tiros)\b/],
    ['Terror', /\b(terror|horror|supervivencia y terror|survival horror)\b/],
    ['Mundo abierto', /\b(mundo abierto|open world|sandbox)\b/],
    ['Ritmo', /\b(ritmo|musical|rhythm|music game)\b/],
    ['Supervivencia', /\b(supervivencia|survival)\b/],
    ['Roguelike', /\b(roguelike|roguelite|rogue-like)\b/],
    ['Metroidvania', /\b(metroidvania)\b/],
    ['Indie', /\b(indie|independiente)\b/],
    ['Familiar', /\b(familiar|infantil|casual|party|fiesta)\b/],
    ['Multijugador', /\b(multijugador|multiplayer|cooperativo|co-op|coop)\b/],
  ];
  /** Categorías (sin repetir, máx. 4) que aparecen en un texto: nombres de géneros de Steam o el resumen de Wikipedia. */
  function genresIn(text, max) {
    const t = norm(text), out = [];
    for (const [name, re] of GENRES) if (re.test(t) && !out.includes(name)) out.push(name);
    return out.slice(0, max || 4);
  }

  /* ---------- parecido de títulos ---------- */
  const STOP = new Set(['the', 'a', 'an', 'el', 'la', 'los', 'las', 'de', 'del', 'of', 'and', 'y', 'edition', 'edicion', 'remastered', 'remaster', 'deluxe', 'goty', 'definitive', 'complete', 'game', 'of', 'the', 'year', 'hd', 'videojuego', 'video']);
  const toks = s => norm(String(s).replace(/\([^)]*\)/g, ' ').replace(/[:\-–—_]/g, ' ').replace(/[^\p{L}\p{N} ]/gu, '')).split(' ').filter(t => t && !STOP.has(t));
  const ROMAN = /^(ii|iii|iv|v|vi|vii|viii|ix|x|xi|xii)$/;
  /** 0..1: qué tan parecidos son dos títulos (palabras en común, sin artículos ni «Edición»). Un título que contiene al otro con un subtítulo
      («The Witcher 3» / «The Witcher 3 Wild Hunt») puntúa alto, pero si lo que sobra es un número o un numeral romano («Hades» / «Hades II»)
      es otra entrega y no. */
  function sim(a, b) {
    const A = new Set(toks(a)), B = new Set(toks(b));
    if (!A.size || !B.size) return 0;
    let inter = 0; for (const t of A) if (B.has(t)) inter++;
    const jac = inter / (A.size + B.size - inter);
    const [small, big] = A.size <= B.size ? [A, B] : [B, A];
    const contained = [...small].every(t => big.has(t));
    const extras = [...big].filter(t => !small.has(t));
    const sequel = extras.some(t => /\d/.test(t) || ROMAN.test(t));
    return contained && extras.length && !sequel ? Math.max(jac, .82) : jac;
  }

  /* ---------- texto ---------- */
  const ENT = { '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': "'", '&apos;': "'", '&nbsp;': ' ' };
  // las etiquetas en línea (<b>) se quitan sin partir palabras; las de bloque (<br>, </p>…) valen como un espacio
  const plain = s => String(s || '').replace(/<(?:br|\/p|\/li|\/div|\/h\d)[^>]*>/gi, ' ').replace(/<[^>]+>/g, '').replace(/&(?:amp|lt|gt|quot|#39|apos|nbsp);/g, m => ENT[m]).replace(/\s+/g, ' ').trim();
  /** Recorta a ~max caracteres terminando en una frase completa. */
  function trim(s, max) {
    s = plain(s); if (s.length <= max) return s;
    const cut = s.slice(0, max), i = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('! '), cut.lastIndexOf('? '));
    return (i > max * .5 ? cut.slice(0, i + 1) : cut.replace(/\s+\S*$/, '') + '…').trim();
  }
  const yearIn = s => { const m = String(s || '').match(/\b(19[7-9]\d|20[0-3]\d)\b/); return m ? +m[1] : 0; };

  /* ---------- Steam ---------- */
  const steamSearchUrl = title => `https://store.steampowered.com/api/storesearch/?term=${enc(title)}&l=spanish&cc=ES`;
  const steamDetailsUrl = id => `https://store.steampowered.com/api/appdetails?appids=${id}&l=spanish&cc=ES`;
  /** Mejor coincidencia de la búsqueda de Steam o null (solo juegos, parecido ≥ 0,8). */
  function pickSteam(json, title) {
    const items = (json && json.items) || [];
    let best = null;
    for (const it of items) {
      if (it.type && it.type !== 'app') continue;
      const s = sim(title, it.name);
      if (s >= .8 && (!best || s > best.s)) best = { id: it.id, name: it.name, s };
    }
    return best;
  }
  function parseSteam(json, id) {
    const e = json && json[id];
    if (!e || !e.success || !e.data) return null;
    const d = e.data;
    if (d.type && d.type !== 'game') return null;
    const desc = trim(d.short_description || d.about_the_game || '', 520);
    const shots = (d.screenshots || []).slice(0, 6).map(s => ({ t: s.path_thumbnail, f: s.path_full })).filter(s => s.t && s.f);
    return {
      src: 'Steam', url: `https://store.steampowered.com/app/${id}/`,
      desc, year: yearIn(d.release_date && d.release_date.date),
      genres: genresIn((d.genres || []).map(g => g.description).join(' , '), 4),
      dev: (d.developers || []).slice(0, 2).join(', '), pub: (d.publishers || []).slice(0, 2).join(', '),
      rating: d.metacritic && d.metacritic.score ? d.metacritic.score : 0,
      hero: shots.length ? shots[0].f : (d.background_raw || d.header_image || ''), header: d.header_image || '', shots,
    };
  }

  /* ---------- Wikipedia ---------- */
  const wikiSearchUrl = (lang, title, platform) => `https://${lang}.wikipedia.org/w/api.php?action=query&list=search&format=json&srlimit=4&srsearch=${enc(`${title.replace(/ - /g, ': ')} ${lang === 'es' ? 'videojuego' : 'video game'} ${platform || ''}`.trim())}`;
  const wikiSummaryUrl = (lang, page) => `https://${lang}.wikipedia.org/api/rest_v1/page/summary/${enc(String(page).replace(/ /g, '_'))}`;
  const isGamePage = s => /videojuego|video ?game|juego de|game/i.test(`${s.description || ''} ${(s.extract || '').slice(0, 220)}`);
  /** Títulos de página candidatos, del más al menos parecido (la búsqueda de Wikipedia a veces trae primero otra cosa). */
  function wikiCandidates(json, title) {
    const hits = (json && json.query && json.query.search) || [];
    return hits.map(h => ({ page: h.title, s: sim(title, h.title) })).filter(h => h.s >= .6).sort((a, b) => b.s - a.s).slice(0, 2).map(h => h.page);
  }
  function parseWiki(sum, lang) {
    if (!sum || !isGamePage(sum) || !sum.extract) return null;
    const ex = plain(sum.extract);
    const who = re => { const m = ex.match(re); return m ? m[1].replace(/^(la |el |los |las |the )?(filial|empresa|compañía|estudio|studio|company|subsidiary) /i, '').replace(/\s+(en colaboraci[oó]n|in collaboration).*$/i, '').trim() : ''; };
    const STOPW = '(?: y | and | para | for | con | with | en | in | bajo | exclusivamente |,|;|\\.|$)';
    const dev = who(new RegExp('(?:desarrollado|developed)(?: y publicado| and published)? (?:por|by) ([^.,;()]+?)' + STOPW, 'i'));
    const pub = who(new RegExp('(?:publicado|published|distribuido)(?: y desarrollado)? (?:por|by) ([^.,;()]+?)' + STOPW, 'i')) || (/(?:desarrollado|developed) y publicado|developed and published/i.test(ex) ? dev : '');
    return {
      src: lang === 'es' ? 'Wikipedia' : 'Wikipedia (en)', url: sum.content_urls && sum.content_urls.desktop && sum.content_urls.desktop.page || '',
      desc: trim(ex, 520), year: yearIn(sum.description) || yearIn(ex.slice(0, 400)),
      genres: genresIn(`${sum.description || ''} ${ex.slice(0, 260)}`, 3),
      dev, pub, rating: 0,
      hero: '', header: '', shots: [], art: (sum.originalimage && sum.originalimage.source) || (sum.thumbnail && sum.thumbnail.source) || '',
    };
  }

  /** El servicio no pudo contestar (límite de peticiones, sin red): hay que reintentar más tarde, NO dar el juego por «no encontrado». */
  class LimitError extends Error { }

  /** Busca los datos de un juego. http(url) → Promise<{status, text}>. Devuelve el objeto o null (no encontrado). Nunca lanza. */
  async function lookup(g, http) {
    const get = async url => {
      let r; try { r = await http(url); } catch { throw new LimitError('red'); }   // sin red: no es «no encontrado»
      if (r.status === 429 || r.status >= 500 || r.status === 0) throw new LimitError('http ' + r.status);   // límite de peticiones o servidor caído: reintentar más tarde
      if (r.status !== 200) return null;
      try { return JSON.parse(r.text); } catch { return null; }
    };
    const title = g.name.replace(/\s*\([^)]*\b(forge|fabric|\d+\.\d+)[^)]*\)\s*$/i, '').trim();
    const pid = g.platform, plat = L.platformOf(pid);
    if (pid === 'apps' || pid === 'minecraft') return null;   // no son juegos de catálogo
    if (pid === 'pc' || pid === 'windows') {
      const found = pickSteam(await get(steamSearchUrl(title)), title);
      if (found) { const m = parseSteam(await get(steamDetailsUrl(found.id)), found.id); if (m && (m.desc || m.genres.length)) return m; }
    }
    for (const lang of ['es', 'en']) {
      const pages = wikiCandidates(await get(wikiSearchUrl(lang, title, pid === 'pc' || pid === 'windows' ? '' : plat.name)), title);
      for (const p of pages) { const m = parseWiki(await get(wikiSummaryUrl(lang, p)), lang); if (m) return m; }
    }
    return null;
  }

  root.RGMeta = { genresIn, sim, plain, trim, yearIn, steamSearchUrl, steamDetailsUrl, pickSteam, parseSteam, wikiSearchUrl, wikiSummaryUrl, wikiCandidates, parseWiki, lookup, LimitError, GENRES };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.RGMeta;
})(typeof window !== 'undefined' ? window : globalThis);
