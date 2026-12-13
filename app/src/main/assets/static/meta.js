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
      // imágenes oficiales de la biblioteca de Steam: panorámica (hero) y logo del título; si no existen (juegos antiguos) la web usa hero2 (una captura)
      v: 2, poster: `https://cdn.cloudflare.steamstatic.com/steam/apps/${id}/library_600x900.jpg`,   // póster VERTICAL oficial (las tarjetas lo usan en vez de la carátula horizontal del equipo)
      hero: `https://cdn.cloudflare.steamstatic.com/steam/apps/${id}/library_hero.jpg`, hero2: shots.length ? shots[0].f : (d.background_raw || d.header_image || ''),
      logo: `https://cdn.cloudflare.steamstatic.com/steam/apps/${id}/logo.png`, header: d.header_image || '', shots,
    };
  }

  /* ---------- Wikipedia ---------- */
  /** UNA petición por idioma: búsqueda + extracto + descripción + imagen de las 4 mejores páginas (antes, una búsqueda y un resumen por candidato). */
  const wikiUrl = (lang, title, platform) => `https://${lang}.wikipedia.org/w/api.php?action=query&format=json&generator=search&gsrlimit=4&gsrsearch=${enc(`${title.replace(/ - /g, ': ')} ${lang === 'es' ? 'videojuego' : 'video game'} ${platform || ''}`.trim())}`
    + `&prop=${enc('extracts|description|pageimages|info')}&exintro=1&explaintext=1&exsentences=5&exlimit=4&piprop=original&pilimit=4&inprop=url`;
  const isGamePage = s => /videojuego|video ?game|juego de|game/i.test(`${s.description || ''} ${(s.extract || '').slice(0, 220)}`);
  function parseWiki(page, lang) {
    if (!page || !isGamePage(page) || !page.extract) return null;
    const ex = plain(page.extract);
    const who = re => { const m = ex.match(re); return m ? m[1].replace(/^(la |el |los |las |the )?(filial|empresa|compañía|estudio|studio|company|subsidiary) /i, '').replace(/\s+(en colaboraci[oó]n|in collaboration).*$/i, '').trim() : ''; };
    const STOPW = '(?: y | and | para | for | con | with | en | in | bajo | exclusivamente |,|;|\\.|$)';
    const dev = who(new RegExp('(?:desarrollado|developed)(?: y publicado| and published)? (?:por|by) ([^.,;()]+?)' + STOPW, 'i'));
    let pub = who(new RegExp('(?:publicado|published|distribuido)(?: y desarrollado)? (?:por|by) ([^.,;()]+?)' + STOPW, 'i')) || (/(?:desarrollado|developed) y publicado|developed and published/i.test(ex) ? dev : '');
    if (/^(them|él|ellos|himself|themselves)$/i.test(pub)) pub = '';
    return {
      src: lang === 'es' ? 'Wikipedia' : 'Wikipedia (en)', url: page.fullurl || '',
      desc: trim(ex, 520), year: yearIn(page.description) || yearIn(ex.slice(0, 400)),
      genres: genresIn(`${page.description || ''} ${ex.slice(0, 260)}`, 3),
      dev, pub, rating: 0, hero: '', header: '', shots: [], art: (page.original && page.original.source) || '', v: 2, wt: page.title || '',
    };
  }
  /** De la respuesta de wikiUrl: la página que más se parece al título y es un videojuego (null si ninguna). */
  function pickWiki(json, title, lang) {
    const pages = Object.values((json && json.query && json.query.pages) || {}).sort((a, b) => (a.index || 99) - (b.index || 99));
    for (const p of pages) if (sim(title, p.title) >= .6) { const m = parseWiki(p, lang); if (m) return m; }
    return null;
  }

  /* ---------- imágenes de Wikipedia, EN LOTES ----------
   Para cada juego con artículo: una captura de pantalla (imagen «promocional» de la ficha) y el logo de su título (como el de Steam). En vez de 2 peticiones
   por juego, se piden las listas de imágenes de ~12 artículos de golpe y luego los datos de los ficheros elegidos (~25 por petición). */
  const imgsUrl = (lang, titles) => `https://${lang}.wikipedia.org/w/api.php?action=query&format=json&prop=images&imlimit=500&titles=${enc(titles.join('|'))}`;
  const infoUrl = (lang, files) => `https://${lang}.wikipedia.org/w/api.php?action=query&format=json&prop=imageinfo&iiprop=${enc('url|size')}&iiurlwidth=1280&titles=${enc(files.join('|'))}`;
  const normT = x => String(x || '').toLowerCase().replace(/_/g, ' ').trim();
  const STOPW2 = new Set(['the', 'and', 'for', 'del', 'las', 'los', 'una', 'game', 'juego', 'edition', 'remastered', 'remake', 'version']);
  const tokens = x => normT(x).replace(/[^a-z0-9áéíóúñü ]/g, ' ').split(/\s+/).filter(t => t.length >= 3 && !STOPW2.has(t));
  const BAD_IMG = /wikipedia|commons|wikimedia|wikiquote|wiktionary|wikibooks|wikidata|wikinews|wikiversity|question|edit-?clear|ambox|portal|flag|crystal|nuvola|folder|padlock|disambig|stub|cover|caratula|carátula|cartel|poster|box ?art|icon|signature|crest|badge/i;
  /** De los nombres de fichero de un artículo, el que parece una captura y el que parece el logo DEL JUEGO (comparte palabras con el título; así no se confunde con el de la consola o la empresa). */
  function pickNames(title, files) {
    const tk = tokens(title), hits = n => tk.length ? tk.filter(t => normT(n).includes(t)).length / tk.length : 0;
    let shot = '', shotScore = 0, logo = '', logoScore = 0;
    for (const f of files) {
      const name = String(f).replace(/^[^:]+:/, '');
      if (BAD_IMG.test(name)) continue;
      if (/logo|wordmark/i.test(name) && /\.(png|svg|webp)$/i.test(name) && hits(name) >= .5) { const sc = hits(name) + (/\.svg$/i.test(name) ? .1 : 0); if (sc > logoScore) { logoScore = sc; logo = f; } }
      else if (/screenshot|gameplay|captura|screen|pantalla/i.test(name) && /\.(jpe?g|png|webp)$/i.test(name)) { const sc = 1 + hits(name); if (sc > shotScore) { shotScore = sc; shot = f; } }
    }
    return { shot, logo };
  }
  /** Valida y devuelve la URL de un fichero de imageinfo: captura (apaisada, ≥640 px) o logo (≥160 px de ancho). '' si no sirve. */
  function usable(info, kind) {
    const ii = info && info.imageinfo && info.imageinfo[0]; if (!ii) return '';
    const w = ii.width || 0, h = ii.height || 0; if (!h) return '';
    if (kind === 'shot') { const ar = w / h; if (w < 640 || ar < 1.3 || ar > 2.4) return ''; } else if (w < 160) return '';
    return ii.thumburl || ii.url || '';
  }
  /** items: [{key, lang, title}] → onBatch({key: {shot, logo}}) por cada lote (los que no tienen imágenes salen vacíos, para darlos por revisados). Lanza LimitError si Wikipedia no contesta. */
  async function fetchImages(items, http, onBatch) {
    const get = async url => {
      let r; try { r = await http(url); } catch { throw new LimitError('red'); }
      if (r.status === 429 || r.status >= 500 || r.status === 0) throw new LimitError('http ' + r.status);
      if (r.status !== 200) return null;
      try { return JSON.parse(r.text); } catch { return null; }
    };
    for (const lang of [...new Set(items.map(i => i.lang))]) {
      const mine = items.filter(i => i.lang === lang);
      for (let i = 0; i < mine.length; i += 12) {
        const chunk = mine.slice(i, i + 12), out = {};
        chunk.forEach(c => { out[c.key] = {}; });
        const j1 = await get(imgsUrl(lang, chunk.map(c => c.title)));
        const pages = Object.values((j1 && j1.query && j1.query.pages) || {}), byTitle = new Map();
        for (const pg of pages) byTitle.set(normT(pg.title), (pg.images || []).map(x => x.title));
        for (const n of (j1 && j1.query && j1.query.normalized) || []) if (byTitle.has(normT(n.to))) byTitle.set(normT(n.from), byTitle.get(normT(n.to)));
        const want = [];   // [key, 'shot'|'logo', fichero]
        for (const c of chunk) { const files = byTitle.get(normT(c.title)); if (!files) continue; const pk = pickNames(c.title, files); if (pk.shot) want.push([c.key, 'shot', pk.shot]); if (pk.logo) want.push([c.key, 'logo', pk.logo]); }
        for (let k = 0; k < want.length; k += 40) {
          const part = want.slice(k, k + 40), j2 = await get(infoUrl(lang, [...new Set(part.map(w => w[2]))]));
          const info = new Map(Object.values((j2 && j2.query && j2.query.pages) || {}).map(pg => [normT(pg.title), pg]));
          for (const n of (j2 && j2.query && j2.query.normalized) || []) if (info.has(normT(n.to))) info.set(normT(n.from), info.get(normT(n.to)));
          for (const [key, kind, file] of part) { const u = usable(info.get(normT(file)), kind); if (u) out[key][kind] = u; }
        }
        onBatch(out);
      }
    }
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
      const m = pickWiki(await get(wikiUrl(lang, title, pid === 'pc' || pid === 'windows' ? '' : plat.name)), title, lang);
      if (m) { m.wl = lang; m.needImg = 1; return m; }   // sus imágenes (captura y logo) se piden después, en lotes (fetchImages)
    }
    return null;
  }

  root.RGMeta = { genresIn, sim, plain, trim, yearIn, steamSearchUrl, steamDetailsUrl, pickSteam, parseSteam, wikiUrl, imgsUrl, infoUrl, pickNames, usable, fetchImages, pickWiki, parseWiki, lookup, LimitError, GENRES };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.RGMeta;
})(typeof window !== 'undefined' ? window : globalThis);
