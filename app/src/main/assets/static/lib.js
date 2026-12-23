/* RaspiGames — biblioteca y colecciones. Sin DOM: se puede probar en Node (tools/test-lib.js).
 *
 * Idea: de cada equipo llega la lista de juegos con solo su título (Moonlight/Sunshine/Wolf no dan más). La consola se
 * deduce del propio título —el catálogo de Wolf ya la añade al final: «Zelda · Switch», «Sonic · Mega Drive»— y,
 * si no hay marca, de palabras clave (Minecraft, apps del escritorio) o se queda en «PC» (Steam/Epic/GOG).
 * Lo que el usuario corrige a mano (consola, ocultar, colecciones propias) se guarda aparte y manda siempre sobre lo automático.
 */
(function (root) {
  'use strict';

  const norm = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();

  /* c = [color claro, color oscuro] del degradado de sus carátulas/mosaicos. Orden = orden de las colecciones automáticas. */
  const PLATFORMS = [
    { id: 'pc', name: 'PC', tags: ['pc', 'steam', 'epic', 'gog'], c: ['#2b5cff', '#101a4a'], icon: 'monitor' },
    { id: 'switch2', name: 'Nintendo Switch 2', tags: ['switch 2', 'switch2', 'ns2', 'nintendo switch 2'], c: ['#ff2e4d', '#3a0012'], icon: 'controller' },
    { id: 'switch', name: 'Nintendo Switch', tags: ['switch', 'nsw', 'nintendo switch'], c: ['#e4002b', '#4a0010'], icon: 'controller' },
    { id: 'ps3', name: 'PlayStation 3', tags: ['ps3', 'playstation 3'], c: ['#2a4a9a', '#0a1233'], icon: 'controller' },
    { id: 'ps2', name: 'PlayStation 2', tags: ['ps2', 'playstation 2'], c: ['#3b3fb8', '#12123d'], icon: 'controller' },
    { id: 'ps1', name: 'PlayStation', tags: ['ps1', 'psx', 'playstation', 'ps one'], c: ['#6a6fd0', '#1a1c4d'], icon: 'controller' },
    { id: 'psp', name: 'PSP', tags: ['psp'], c: ['#3a7bd5', '#0f2447'], icon: 'controller' },
    { id: 'wii', name: 'Wii', tags: ['wii'], c: ['#38b6e8', '#0b3a52'], icon: 'controller' },
    { id: 'gc', name: 'GameCube', tags: ['gamecube', 'gc', 'ngc'], c: ['#7a5cf0', '#241450'], icon: 'controller' },
    { id: 'n64', name: 'Nintendo 64', tags: ['n64', 'nintendo 64'], c: ['#2fb36a', '#0b3a21'], icon: 'controller' },
    { id: '3ds', name: 'Nintendo 3DS', tags: ['3ds', 'nintendo 3ds'], c: ['#ff5252', '#5a0f0f'], icon: 'controller' },
    { id: 'nds', name: 'Nintendo DS', tags: ['ds', 'nds', 'dsi', 'nintendo ds'], c: ['#9aa6b8', '#2a3140'], icon: 'controller' },
    { id: 'gba', name: 'Game Boy Advance', tags: ['gba', 'game boy advance'], c: ['#8b5cf6', '#2a1659'], icon: 'controller' },
    { id: 'gb', name: 'Game Boy', tags: ['gb', 'gbc', 'game boy', 'game boy color'], c: ['#a3b34a', '#2f3510'], icon: 'controller' },
    { id: 'snes', name: 'Super Nintendo', tags: ['snes', 'super nintendo', 'sfc', 'super famicom'], c: ['#b79cff', '#2b2350'], icon: 'controller' },
    { id: 'nes', name: 'NES', tags: ['nes', 'famicom'], c: ['#e0524a', '#4a1613'], icon: 'controller' },
    { id: 'genesis', name: 'Mega Drive', tags: ['mega drive', 'megadrive', 'genesis', 'md'], c: ['#4a5568', '#12151c'], icon: 'controller' },
    { id: 'atari', name: 'Atari 2600', tags: ['atari', 'atari 2600', '2600'], c: ['#d97706', '#44240a'], icon: 'controller' },
    { id: 'vsmile', name: 'V.Smile', tags: ['v.smile', 'vsmile', 'v smile'], c: ['#22c55e', '#0b3a1c'], icon: 'controller' },
    { id: 'windows', name: 'Windows clásico', tags: ['windows', 'win', 'dos'], c: ['#0ea5e9', '#082f49'], icon: 'monitor' },
    { id: 'minecraft', name: 'Minecraft', tags: ['minecraft'], match: /minecraft|\b(forge|fabric|neoforge|quilt)\b|modpack|prism ?launcher/i, c: ['#5fa335', '#1c3310'], icon: 'cube' },
    { id: 'apps', name: 'Apps y herramientas', tags: [], match: /^(desktop|low res desktop|steam|steam big picture|firefox|lutris|heroic|heroic games launcher|retroarch|emulationstation|es-de|pegasus|kodi|plex|terminal|xfce desktop)$/i, c: ['#64748b', '#1b2230'], icon: 'grid' },
  ];
  const PLAT = Object.fromEntries(PLATFORMS.map(p => [p.id, p]));
  const BY_TAG = new Map();
  for (const p of PLATFORMS) for (const t of p.tags) BY_TAG.set(norm(t), p.id);
  const platformOf = id => PLAT[id] || PLAT.pc;

  /** «Zelda · Switch» → {title:'Zelda', sub:'', platform:'switch'}. Sin marca reconocible: palabras clave o «pc». */
  function parseTitle(raw) {
    const full = String(raw || '').trim();
    let name = full, tag = '';
    const i = name.lastIndexOf(' · ');
    if (i > 0) { tag = name.slice(i + 3).trim(); name = name.slice(0, i).trim(); }
    else {   // «Juego [PS2]» o «Juego (GBA)» al final
      const m = name.match(/\s*[\[(]([^\])]{1,16})[\])]\s*$/);
      if (m && BY_TAG.has(norm(m[1]))) { tag = m[1].trim(); name = name.slice(0, m.index).trim(); }
    }
    let pid = tag ? BY_TAG.get(norm(tag)) : null, sub = '';
    if (!pid) {
      const hit = PLATFORMS.find(p => p.match && p.match.test(full));
      pid = hit ? hit.id : 'pc';
      if (tag) sub = tag;   // marca que no es una consola (p. ej. «Better MC (1.20.1 Forge)»): se enseña como subtítulo
    }
    if (!name) name = full;
    return { title: name, sub, platform: pid };
  }

  const keyOf = raw => norm(raw);

  /** appsByHost: {uuid: [{id,name,hdr}]} → Map clave → juego (los iguales de varios equipos se unen). */
  function buildLibrary(appsByHost, overrides) {
    const ov = overrides || {};
    const map = new Map();
    for (const uuid of Object.keys(appsByHost || {})) {
      for (const a of appsByHost[uuid] || []) {
        if (!a || a.name == null) continue;
        const key = keyOf(a.name);
        if (!key) continue;
        let g = map.get(key);
        if (!g) {
          const info = parseTitle(a.name);
          g = { key, full: String(a.name), name: info.title, sub: info.sub, auto: info.platform, platform: PLAT[ov[key]] ? ov[key] : info.platform, sources: [] };
          map.set(key, g);
        }
        if (!g.sources.some(s => s.uuid === uuid && s.id === a.id)) g.sources.push({ uuid, id: a.id, hdr: !!a.hdr });
      }
    }
    return map;
  }

  // un solo comparador: localeCompare con opciones crea uno en cada comparación (con 100 juegos, 150 ms por repintado en un móvil)
  const COLL = new Intl.Collator('es', { sensitivity: 'base', numeric: true });
  const byName = (a, b) => COLL.compare(a.name, b.name);

  /* ---------- datos del usuario (colecciones propias, favoritos, ocultos, consolas corregidas, recientes) ---------- */
  class UserData {
    constructor(storage, prefix) {
      this.storage = storage; this.prefix = prefix || 'rg:';
      this.cols = []; this.fav = []; this.hidden = []; this.ov = {}; this.recent = [];
      this.load();
    }
    load() {
      try {
        const raw = this.storage && this.storage.getItem(this.prefix + 'user');
        const d = raw ? JSON.parse(raw) : {};
        this.cols = Array.isArray(d.cols) ? d.cols.filter(c => c && c.id && typeof c.name === 'string').map(c => ({ id: String(c.id), name: c.name, keys: Array.isArray(c.keys) ? c.keys.map(String) : [] })) : [];
        this.fav = Array.isArray(d.fav) ? d.fav.map(String) : [];
        this.hidden = Array.isArray(d.hidden) ? d.hidden.map(String) : [];
        this.ov = d.ov && typeof d.ov === 'object' ? d.ov : {};
        this.recent = Array.isArray(d.recent) ? d.recent.filter(r => r && r.k).slice(0, 40) : [];
      } catch (e) { /* datos corruptos: se empieza de cero */ }
    }
    save() {
      try { this.storage && this.storage.setItem(this.prefix + 'user', JSON.stringify({ cols: this.cols, fav: this.fav, hidden: this.hidden, ov: this.ov, recent: this.recent })); } catch (e) { /* sin almacenamiento */ }
    }
    isFav(k) { return this.fav.includes(k); }
    toggleFav(k) { const i = this.fav.indexOf(k); if (i >= 0) this.fav.splice(i, 1); else this.fav.unshift(k); this.save(); return i < 0; }
    isHidden(k) { return this.hidden.includes(k); }
    setHidden(k, on) { const i = this.hidden.indexOf(k); if (on && i < 0) this.hidden.push(k); if (!on && i >= 0) this.hidden.splice(i, 1); this.save(); }
    unhideAll() { this.hidden = []; this.save(); }
    setPlatform(k, pid) { if (pid && PLAT[pid]) this.ov[k] = pid; else delete this.ov[k]; this.save(); }
    newCollection(name) {
      const n = String(name || '').trim().slice(0, 40);
      if (!n) return null;
      const id = 'u' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
      this.cols.push({ id, name: n, keys: [] }); this.save(); return id;
    }
    col(id) { return this.cols.find(c => c.id === id) || null; }
    renameCollection(id, name) { const c = this.col(id), n = String(name || '').trim().slice(0, 40); if (!c || !n) return false; c.name = n; this.save(); return true; }
    deleteCollection(id) { const i = this.cols.findIndex(c => c.id === id); if (i < 0) return false; this.cols.splice(i, 1); this.save(); return true; }
    inCollection(id, k) { const c = this.col(id); return !!c && c.keys.includes(k); }
    toggleInCollection(id, k) { const c = this.col(id); if (!c) return false; const i = c.keys.indexOf(k); if (i >= 0) c.keys.splice(i, 1); else c.keys.push(k); this.save(); return i < 0; }
    pushRecent(k) { this.recent = this.recent.filter(r => r.k !== k); this.recent.unshift({ k, t: Date.now() }); this.recent = this.recent.slice(0, 40); this.save(); }
  }

  /** Juegos visibles (sin los ocultos), ordenados A–Z. */
  function visibleGames(lib, user) { return [...lib.values()].filter(g => !user.isHidden(g.key)).sort(byName); }

  /** Colecciones para enseñar: Favoritos, las del usuario y una por consola (solo las que tienen juegos). */
  function collections(lib, user) {
    const games = visibleGames(lib, user), out = [];
    const favs = games.filter(g => user.isFav(g.key));
    if (favs.length) out.push({ id: 'fav', kind: 'fav', name: 'Favoritos', icon: 'heart', games: favs });
    for (const c of user.cols) out.push({ id: c.id, kind: 'user', name: c.name, icon: 'folder', games: games.filter(g => c.keys.includes(g.key)) });
    for (const p of PLATFORMS) {
      const gs = games.filter(g => g.platform === p.id);
      if (gs.length) out.push({ id: 'p:' + p.id, kind: 'auto', name: p.name, platform: p.id, icon: p.icon, games: gs });
    }
    return out;
  }

  function recentGames(lib, user, n) {
    const out = [];
    for (const r of user.recent) { const g = lib.get(r.k); if (g && !user.isHidden(g.key)) out.push(g); if (out.length >= (n || 20)) break; }
    return out;
  }

  /** Búsqueda: todas las palabras deben aparecer en el título, el subtítulo o el nombre de la consola. */
  function search(games, q) {
    const ts = norm(q).split(' ').filter(Boolean);
    if (!ts.length) return [];
    return games.filter(g => { const hay = norm(g.name + ' ' + g.sub + ' ' + platformOf(g.platform).name); return ts.every(t => hay.includes(t)); });
  }

  const initials = name => { const w = String(name || '').replace(/[^\p{L}\p{N} ]/gu, ' ').split(/\s+/).filter(Boolean); return ((w[0] || '?')[0] + (w[1] ? w[1][0] : '')).toUpperCase(); };

  root.RGLib = { norm, PLATFORMS, PLAT, platformOf, parseTitle, keyOf, buildLibrary, UserData, visibleGames, collections, recentGames, search, initials, byName };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.RGLib;
})(typeof window !== 'undefined' ? window : globalThis);
