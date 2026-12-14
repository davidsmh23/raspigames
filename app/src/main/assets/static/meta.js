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
  /** Idioma de la interfaz (i18n.js): los datos de los juegos se piden en ese idioma. Sin LANG (pruebas en node): español. */
  const uiLang = () => (root.LANG === 'en' ? 'en' : 'es');
  const steamSearchUrl = title => `https://store.steampowered.com/api/storesearch/?term=${enc(title)}&l=${uiLang() === 'en' ? 'english' : 'spanish'}&cc=ES`;
  const steamDetailsUrl = id => `https://store.steampowered.com/api/appdetails?appids=${id}&l=${uiLang() === 'en' ? 'english' : 'spanish'}&cc=ES`;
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
    let best = null, bs = 0;
    for (const p of pages) { const s = sim(title, p.title); if (s >= .6 && s > bs) { const m = parseWiki(p, lang); if (m) { best = m; bs = s; } } }   // empate: gana la que Wikipedia pone antes
    return best;
  }

  /* ---------- imágenes de Wikipedia, EN LOTES ----------
   Para cada juego con artículo: una captura de pantalla (imagen «promocional» de la ficha) y el logo de su título (como el de Steam). Se mira el artículo
   en español y también el inglés (allí están las capturas, que son ficheros locales; el logo suele ser un SVG de Commons). En vez de 2 peticiones por juego,
   se piden las listas de imágenes de ~12 artículos de golpe y luego los datos de los ficheros candidatos (~40 por petición). */
  const imgsUrl = (lang, titles) => `https://${lang}.wikipedia.org/w/api.php?action=query&format=json&prop=${enc('images|langlinks')}&imlimit=500&lllang=en&lllimit=50&titles=${enc(titles.join('|'))}`;
  const infoUrl = (lang, files) => `https://${lang}.wikipedia.org/w/api.php?action=query&format=json&prop=imageinfo&iiprop=${enc('url|size')}&iiurlwidth=1280&titles=${enc(files.join('|'))}`;
  const normT = x => String(x || '').toLowerCase().replace(/_/g, ' ').trim();
  const STOPW2 = new Set(['the', 'and', 'for', 'del', 'las', 'los', 'una', 'game', 'juego', 'edition', 'remastered', 'remake', 'version']);
  const tokens = x => normT(x).replace(/[^a-z0-9áéíóúñü ]/g, ' ').split(/\s+/).filter(t => t.length >= 3 && !STOPW2.has(t));
  const BAD_IMG = /wikipedia|commons|wikimedia|wikiquote|wiktionary|wikibooks|wikidata|wikinews|wikiversity|question|edit-?clear|ambox|portal|flag|crystal|nuvola|folder|padlock|disambig|stub|cover|caratula|carátula|cartel|poster|box ?art|icon|signature|crest|badge|symbol|star (full|half|empty)|artículo|article|pending|protection|noun-|oojs|wpvg/i;
  const BAD_SHOT = /e3|cosplay|panorama|conference|premiere|headshot|portrait|retrato|map|mapa|logo|miyamoto|aonuma|interview|event|award|trophy/i;
  const fileName = f => String(f).replace(/^[^:]+:/, '');
  const hitsOf = (tk, n) => tk.length ? tk.filter(t => normT(n).includes(t)).length / tk.length : 0;
  /** De la lista de ficheros de un artículo, los que merece la pena consultar (nombre parecido al título, «screenshot», «logo»…); como mucho 10. */
  function candidates(title, files) {
    const tk = tokens(title), out = [];
    for (const f of files) {
      const n = fileName(f);
      if (BAD_IMG.test(n) || !/\.(jpe?g|png|svg|webp)$/i.test(n)) continue;
      const sc = hitsOf(tk, n) + (/screenshot|gameplay|captura|screen|pantalla|logo|wordmark/i.test(n) ? 1 : 0) + (/\.svg$/i.test(n) ? .2 : 0);
      out.push([sc, f]);
    }
    return out.sort((x, y) => y[0] - x[0]).slice(0, 10).map(x => x[1]);
  }
  /** infos: [{name, repo, w, h, url}] de los candidatos de UN juego → {shot, logo} (URL o ''). */
  function choose(title, infos) {
    const tk = tokens(title); let shot = '', shotS = 0, logo = '', logoS = 0;
    for (const i of infos) {
      const n = fileName(i.name), h = hitsOf(tk, n), isSvg = /\.svg$/i.test(n), hasLogo = /logo|wordmark/i.test(n);
      if (!i.url || !i.w || !i.h) continue;
      // logo: SVG/PNG/WebP cuyo nombre se parece al título (así no se confunde con el de la consola o la empresa); el SVG con el nombre del juego suele ser su logo
      if (/\.(svg|png|webp)$/i.test(n) && i.w >= 160 && h >= .6 && (hasLogo || isSvg) && !/screenshot|gameplay|captura/i.test(n)) { const sc = h + (hasLogo ? .5 : 0) + (isSvg ? .2 : 0); if (sc > logoS) { logoS = sc; logo = i.url; } continue; }
      // captura: apaisada y grande; la etiqueta del nombre o ser un fichero LOCAL (las capturas de juegos son de uso legítimo, locales en en.wikipedia) la delata
      const ar = i.w / i.h, kw = /screenshot|gameplay|captura|screen|pantalla/i.test(n);
      if (/\.(jpe?g|png|webp)$/i.test(n) && i.w >= 640 && ar >= 1.3 && ar <= 2.4 && !BAD_SHOT.test(n) && (kw || i.repo === 'local')) { const sc = (kw ? 10 : 0) + (i.repo === 'local' ? 5 : 0) + h + Math.min(i.w, 1920) / 1920; if (sc > shotS) { shotS = sc; shot = i.url; } }
    }
    return { shot, logo };
  }
  /** items: [{key, lang, title}] → onBatch({key: {shot, logo}}) por cada lote (acumulado por juego). Lanza LimitError si Wikipedia no contesta. */
  async function fetchImages(items, http, onBatch) {
    const get = async url => {
      let r; try { r = await http(url); } catch { throw new LimitError('red'); }
      if (r.status === 429 || r.status >= 500 || r.status === 0) throw new LimitError('http ' + r.status);
      if (r.status !== 200) return null;
      try { return JSON.parse(r.text); } catch { return null; }
    };
    const acc = {}, work = { es: [], en: [] }, seen = new Set();
    for (const it of items) { acc[it.key] = {}; if (!work[it.lang]) work[it.lang] = []; work[it.lang].push({ ...it, game: it.title }); seen.add(it.lang + '|' + it.key); }
    for (const lang of Object.keys(work)) {
      const mine = work[lang];   // (la lista de «en» puede crecer mientras se procesa «es»: llegan los títulos ingleses)
      for (let i = 0; i < mine.length; i += 12) {
        const chunk = mine.slice(i, i + 12), j1 = await get(imgsUrl(lang, chunk.map(c => c.title)));
        const pages = Object.values((j1 && j1.query && j1.query.pages) || {}), byTitle = new Map();
        for (const pg of pages) byTitle.set(normT(pg.title), pg);
        for (const n of (j1 && j1.query && j1.query.normalized) || []) if (byTitle.has(normT(n.to))) byTitle.set(normT(n.from), byTitle.get(normT(n.to)));
        const per = [];   // [item, ficheros candidatos]
        for (const c of chunk) {
          const pg = byTitle.get(normT(c.title)); if (!pg) continue;
          const en = pg.langlinks && pg.langlinks[0] && (pg.langlinks[0]['*'] || pg.langlinks[0].title);
          if (lang !== 'en' && en && !seen.has('en|' + c.key)) { seen.add('en|' + c.key); work.en.push({ key: c.key, lang: 'en', title: en, game: c.game }); }
          per.push([c, candidates(c.game, (pg.images || []).map(x => x.title))]);
        }
        const all = [...new Set(per.flatMap(x => x[1]))], info = new Map();
        for (let k = 0; k < all.length; k += 40) {
          const j2 = await get(infoUrl(lang, all.slice(k, k + 40)));
          const m2 = new Map(Object.values((j2 && j2.query && j2.query.pages) || {}).map(pg => [normT(pg.title), pg]));
          for (const n of (j2 && j2.query && j2.query.normalized) || []) if (m2.has(normT(n.to))) m2.set(normT(n.from), m2.get(normT(n.to)));
          for (const f of all.slice(k, k + 40)) { const pg = m2.get(normT(f)), ii = pg && pg.imageinfo && pg.imageinfo[0]; if (ii) info.set(f, { name: f, repo: pg.imagerepository || '', w: ii.width, h: ii.height, url: ii.thumburl || ii.url }); }
        }
        const out = {};
        for (const [c, files] of per) {
          const r = choose(c.game, files.map(f => info.get(f)).filter(Boolean)), a = acc[c.key];
          if (r.shot && !a.shot) a.shot = r.shot;   // la primera captura buena gana (la inglesa llega la última: solo rellena huecos)
          if (r.logo && !a.logo) a.logo = r.logo;
          out[c.key] = a;
        }
        for (const c of chunk) if (!out[c.key]) out[c.key] = acc[c.key];
        onBatch(out);
      }
    }
  }

  /* ---------- SteamGridDB (https://www.steamgriddb.com): póster vertical SIN título, logo y panorámica ----------
   Con la clave PROPIA de cada usuario (Ajustes → Clave de SteamGridDB). La parte nativa hace las consultas con la clave guardada en el móvil. */
  class KeyError extends Error { }   // SteamGridDB no acepta la clave (401/403)
  const firstUrl = (list, ok = () => true) => { const x = Array.isArray(list) ? list.find(i => i && /^https:\/\/[a-z0-9.-]*steamgriddb\.com\//i.test(i.url || '') && ok(i)) : null; return x ? x.url : ''; };
  /** Busca un juego en SteamGridDB. get(path) → Promise<{status, text}> (consulta a /api/v2…). Devuelve {id, poster, nl, logo, hero} o null si no está.
      Lanza LimitError (límite / sin red: reintentar más tarde) o KeyError (clave no válida). */
  async function sgdbLookup(title, steamId, get, year) {
    const call = sgdbCaller(get);
    const t = String(title).trim(); let id = 0;
    if (steamId) { const g = await call(`/games/steam/${steamId}`); if (g && g.id) id = g.id; }
    if (!id) {
      for (const term of new Set([t, t.split(/\s[-–:]\s/)[0]])) {
        if (!term) continue;
        const list = await call(`/search/autocomplete/${enc(term)}`);
        const best = (Array.isArray(list) ? list : []).map(x => [sim(t, x.name || '') + yearBonus(year, sgdbYear(x)), x]).filter(x => sim(t, x[1].name || '') >= .6).sort((x, y) => y[0] - x[0])[0];
        if (best) { id = best[1].id; break; }
      }
    }
    if (!id) return null;
    return sgdbById(id, get);
  }
  const sgdbYear = x => { const d = x && x.release_date; return d ? new Date(d * 1000).getUTCFullYear() : 0; };
  /** Desempate por año: mismo año (±1) suma; muy distinto resta. Sin año conocido no cuenta. */
  const yearBonus = (want, got) => !want || !got ? 0 : Math.abs(want - got) <= 1 ? .3 : -.3;
  const SGDB_COMMON = 'nsfw=false&humor=false&types=static';
  /** Imágenes de un juego de SteamGridDB por su id → {id, poster, nl, logo, hero} o null. lists=true añade las listas para elegir a mano (posters, logos). */
  async function sgdbById(id, get, lists) {
    const call = sgdbCaller(get);
    const [nl, any, logos] = await Promise.all([call(`/grids/game/${id}?dimensions=600x900&styles=no_logo&${SGDB_COMMON}`), call(`/grids/game/${id}?dimensions=600x900&${SGDB_COMMON}`), call(`/logos/game/${id}?${SGDB_COMMON}`)]);
    const logoBy = st => firstUrl(logos, x => x.style === st);
    const r = { id, v: 2, poster: firstUrl(any) || firstUrl(nl), nl: firstUrl(nl), logo: logoBy('official') || logoBy('custom') || logoBy('white') || firstUrl(logos, x => x.style !== 'black'), hero: '' };
    if (lists) {
      const ok = u => /^https:\/\/[a-z0-9.-]*steamgriddb\.com\//i.test(u || '');
      const nlSet = new Set((Array.isArray(nl) ? nl : []).map(x => x.url));
      r.posters = [...new Map([...(Array.isArray(nl) ? nl : []), ...(Array.isArray(any) ? any : [])].filter(x => x && ok(x.url)).map(x => [x.url, { u: x.url, t: x.thumb && ok(x.thumb) ? x.thumb : x.url, nl: nlSet.has(x.url) }])).values()].slice(0, 18);
      r.logos = (Array.isArray(logos) ? logos : []).filter(x => x && ok(x.url) && x.style !== 'black').map(x => ({ u: x.url, t: x.thumb && ok(x.thumb) ? x.thumb : x.url })).slice(0, 12);
      return r;
    }
    return r.poster || r.nl || r.logo ? r : null;
  }
  /** get(path) → función que llama a la API y devuelve data (o null); lanza LimitError / KeyError. */
  function sgdbCaller(get) {
    return async path => {
      let r; try { r = await get(path); } catch { throw new LimitError('red'); }
      if (r.status === 401 || r.status === 403) throw new KeyError('clave');
      if (r.status === 404) return null;
      if (r.status === 429 || r.status >= 500 || r.status === 0) throw new LimitError('http ' + r.status);
      if (r.status !== 200) return null;
      try { const j = JSON.parse(r.text); return j && j.success !== false ? (j.data ?? null) : null; } catch { return null; }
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
      if (found) { const m = parseSteam(await get(steamDetailsUrl(found.id)), found.id); if (m && (m.desc || m.genres.length)) { m.lg = uiLang(); return m; } }
    }
    for (const lang of uiLang() === 'en' ? ['en', 'es'] : ['es', 'en']) {   // primero el idioma de la app
      const m = pickWiki(await get(wikiUrl(lang, title, pid === 'pc' || pid === 'windows' ? '' : plat.name)), title, lang);
      if (m) { m.wl = lang; m.lg = lang === 'en' ? 'en' : 'es'; m.needImg = 1; return m; }   // sus imágenes (captura y logo) se piden después, en lotes (fetchImages)
    }
    return null;
  }

  /* ---------- «Editar datos»: búsqueda a mano con VARIOS candidatos para que el usuario elija (como en Tapedeck) ----------
   Steam (juegos de PC), Wikipedia en español e inglés (cualquier consola; trae los datos completos en la misma respuesta) y, con clave, SteamGridDB
   (solo imágenes: póster y logo). Cada fuente falla por su cuenta: si una no contesta, salen las demás. */
  const wikiSearchUrl = (lang, q) => `https://${lang}.wikipedia.org/w/api.php?action=query&format=json&generator=search&gsrlimit=8&gsrsearch=${enc(`${q} ${lang === 'es' ? 'videojuego' : 'video game'}`)}`
    + `&prop=${enc('extracts|description|pageimages|info')}&exintro=1&explaintext=1&exsentences=5&exlimit=8&piprop=${enc('original|thumbnail')}&pithumbsize=240&pilimit=8&inprop=url`;
  /** q: texto a buscar. http(url) y sgdb(path) → Promise<{status, text}> (sgdb opcional). Devuelve [{kind, name, sub, year, img, …}] (nunca lanza). */
  async function searchAll(q, http, sgdb) {
    q = String(q || '').trim(); if (!q) return [];
    const json = async (p) => { try { const r = await p; return r && r.status === 200 ? JSON.parse(r.text) : null; } catch { return null; } };
    const langs = uiLang() === 'en' ? ['en', 'es'] : ['es', 'en'];
    const [st, w1, w2, sg] = await Promise.all([json(http(steamSearchUrl(q))), json(http(wikiSearchUrl(langs[0], q))), json(http(wikiSearchUrl(langs[1], q))),
      sgdb ? (async () => { try { return await sgdbCaller(sgdb)(`/search/autocomplete/${enc(q)}`); } catch { return null; } })() : null]);
    const out = [];
    const wiki = (j, lang) => Object.values((j && j.query && j.query.pages) || {}).sort((a, b) => (a.index || 99) - (b.index || 99)).forEach(p => {
      const m = parseWiki(p, lang); if (!m) return;
      m.wl = lang; m.lg = lang === 'en' ? 'en' : 'es'; m.needImg = 1;
      out.push({ kind: 'wiki', key: `w:${lang}:${p.title}`, name: p.title, sub: `Wikipedia${lang === 'en' ? ' (en)' : ''}`, year: m.year, desc: p.description || '', img: (p.thumbnail && p.thumbnail.source) || '', s: sim(q, p.title), m });
    });
    wiki(w1, langs[0]); wiki(w2, langs[1]);
    for (const it of ((st && st.items) || []).slice(0, 8)) if (!it.type || it.type === 'app') out.push({ kind: 'steam', key: `s:${it.id}`, id: it.id, name: it.name, sub: 'Steam', year: 0, desc: '', img: it.tiny_image || '', s: sim(q, it.name) });
    for (const it of (Array.isArray(sg) ? sg : []).slice(0, 8)) if (it && it.id) out.push({ kind: 'sgdb', key: `g:${it.id}`, id: it.id, name: it.name || '', sub: 'SteamGridDB', year: sgdbYear(it), desc: '', img: '', s: sim(q, it.name || '') });
    // lo más parecido primero; con el mismo parecido, el orden de cada fuente (Wikipedia, Steam, SteamGridDB)
    return out.map((x, i) => [x, i]).sort((a, b) => (b[0].s >= .6) - (a[0].s >= .6) || a[1] - b[1]).map(x => x[0]);
  }
  /** Datos completos de un candidato de searchAll (Steam pide la ficha; Wikipedia ya los trae). null si no hay datos. */
  async function detailsOf(c, http) {
    if (c.kind === 'wiki') return c.m;
    if (c.kind === 'steam') { try { const r = await http(steamDetailsUrl(c.id)); if (r.status !== 200) return null; const m = parseSteam(JSON.parse(r.text), c.id); if (m) m.lg = uiLang(); return m; } catch { return null; } }
    return null;
  }

  root.RGMeta = { genresIn, sim, plain, trim, yearIn, steamSearchUrl, steamDetailsUrl, pickSteam, parseSteam, wikiUrl, imgsUrl, infoUrl, candidates, choose, fetchImages, sgdbLookup, sgdbById, sgdbYear, yearBonus, KeyError, searchAll, detailsOf, wikiSearchUrl, pickWiki, parseWiki, lookup, LimitError, GENRES };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.RGMeta;
})(typeof window !== 'undefined' ? window : globalThis);
