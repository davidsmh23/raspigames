/* RaspiGames — idiomas: Automático (el del dispositivo), Español e English.
 * El código escribe los textos en español; en inglés se traducen al pintarlos en pantalla con el diccionario de i18n-en.js (RG_EN: frases exactas;
 * RG_RULES: frases con números o nombres). Así el resto del código no cambia y no hay que envolver cada texto.
 *  - tr(s): traduce una cadena suelta (para los textos que el código ya envuelve en tr()).
 *  - Se aplica a los nodos de texto y a aria-label / placeholder / title / alt: a todo lo que aparece (MutationObserver) y, antes de comparar, al HTML
 *    nuevo del repintado por diferencias (RGI18n.tree), para que ese repintado no vea «cambios» que no lo son.
 *  - Los nombres de juegos, equipos y colecciones del usuario no están en el diccionario, así que se quedan tal cual.
 * Idioma: localStorage «rg:lang» = auto | es | en (Ajustes → Idioma; ?lang=en|es para pruebas). Auto = español si el dispositivo está en español, si no inglés. */
(function (root) {
  'use strict';
  let pref = 'auto';
  try { const q = new URLSearchParams(location.search).get('lang'); pref = q === 'en' || q === 'es' ? q : (localStorage.getItem('rg:lang') || 'auto'); } catch { /* sin almacenamiento */ }
  if (pref !== 'es' && pref !== 'en') pref = 'auto';
  const sys = (navigator.languages && navigator.languages[0]) || navigator.language || 'es';
  const deviceLang = /^es\b/i.test(sys) ? 'es' : 'en';
  const LANG = pref === 'auto' ? deviceLang : pref;
  root.LANG = LANG; root.LANG_PREF = pref; root.LANG_DEVICE = deviceLang;
  try { document.documentElement.lang = LANG; } catch { /* */ }

  const EN = root.RG_EN || {}, RULES = root.RG_RULES || [], has = Object.prototype.hasOwnProperty;
  const cache = new Map();
  /** Traduce un texto «limpio» (sin espacios ni signos en los extremos) o devuelve null. */
  function core(c) {
    if (!c) return null;
    if (has.call(EN, c)) return EN[c];
    for (const [re, to] of RULES) {
      const m = c.match(re);
      if (m) return typeof to === 'function' ? to(m) : to === null ? null : c.replace(re, to);
    }
    return null;
  }
  /** Traduce un texto cualquiera conservando espacios y signos de los extremos. Sin traducción, lo devuelve igual. */
  function translate(s) {
    if (LANG === 'es' || typeof s !== 'string' || !s) return s;
    if (cache.has(s)) return cache.get(s);
    let out = s;
    const m = s.match(/^(\s*)([\s\S]*?)(\s*)$/), lead = m[1], body = m[2], tail = m[3];
    let t = core(body);
    if (t == null) {   // sin signos finales (. … : ! ?) y/o iniciales (· , ; : — –)
      const a = body.replace(/^[·.,;:—–\-\s]+/, ''), l1 = body.slice(0, body.length - a.length);
      const b = a.replace(/[.…:!?\s]+$/, ''), r1 = a.slice(b.length);
      const t2 = (l1 || r1) ? core(b) : null;
      if (t2 != null) t = l1 + t2 + r1;
    }
    if (t == null && /( · |, )/.test(body)) {   // «2020 · Acción, Rol · ★ 9.3», «En línea · 192.168.1.5 · 28 juegos»: trozo a trozo (lo que no se conoce se deja)
      let any = false;
      t = body.split(/( · |, )/).map((p, i) => { if (i % 2) return p; const k = p.trim(), tt = core(k); if (tt == null) return p; any = true; return p.replace(k, tt); }).join('');
      if (!any) t = null;
    }
    if (t != null) out = lead + t + tail;
    if (cache.size > 4000) cache.clear();
    cache.set(s, out);
    return out;
  }
  const tr = s => (LANG === 'es' ? s : translate(s));

  const ATTRS = ['aria-label', 'placeholder', 'title', 'alt'];
  const SKIP = new Set(['SCRIPT', 'STYLE', 'TEXTAREA', 'CODE']);
  function attrs(el) {
    for (const a of ATTRS) { const v = el.getAttribute && el.getAttribute(a); if (v) { const t = translate(v); if (t !== v) el.setAttribute(a, t); } }
  }
  function text(n) {
    const p = n.parentNode;
    if (p && (SKIP.has(p.nodeName) || (p.closest && p.closest('[data-notr]')))) return;
    const v = n.nodeValue; if (!v || !/[A-Za-zÁÉÍÓÚáéíóúñÑ]{2}/.test(v)) return;
    const t = translate(v); if (t !== v) n.nodeValue = t;
  }
  /** Traduce un nodo y todo lo que cuelga de él (texto y atributos). */
  function tree(rootNode) {
    if (LANG === 'es' || !rootNode) return;
    if (rootNode.nodeType === 3) return text(rootNode);
    if (rootNode.nodeType !== 1 && rootNode.nodeType !== 11) return;
    if (rootNode.nodeType === 1) { if (SKIP.has(rootNode.nodeName)) return; attrs(rootNode); }
    const w = document.createTreeWalker(rootNode, 1 | 4);
    for (let n = w.nextNode(); n; n = w.nextNode()) { if (n.nodeType === 3) text(n); else if (!SKIP.has(n.nodeName)) attrs(n); }
  }

  root.tr = tr;
  root.RGI18n = { LANG, pref, deviceLang, translate, tr, tree, EN, RULES };
  if (LANG === 'es') return;

  const start = () => {
    tree(document.body);
    new MutationObserver(ms => {
      for (const m of ms) {
        if (m.type === 'childList') m.addedNodes.forEach(n => tree(n));
        else if (m.type === 'characterData') text(m.target);
        else if (m.type === 'attributes') attrs(m.target);
      }
    }).observe(document.documentElement, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS });
  };
  if (document.body) start(); else document.addEventListener('DOMContentLoaded', start);
})(typeof window !== 'undefined' ? window : globalThis);
