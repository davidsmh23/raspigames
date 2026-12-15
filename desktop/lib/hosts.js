'use strict';
/**
 * Equipos (Sunshine/Wolf) para la web de RaspiGames: el equivalente de Hosts.java + ComputerManagerService de Android.
 * Guarda los equipos en hosts.json, los sondea mientras la ventana está a la vista, descubre los de la red por mDNS
 * (_nvstream._tcp) y manda a la web los mismos eventos que la APK: hosts, add, pin, pair, unpair, wake, quit.
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { NvClient, HostError, wakeOnLan, DEFAULT_HTTP_PORT } = require('./nv');

const POLL_MS = 3000, POLL_BG_MS = 20000, APPLIST_MS = 30000, OFFLINE_AFTER = 2;

const addrStr = a => (a ? (a.host.includes(':') ? `[${a.host}]` : a.host) + ':' + (a.port || DEFAULT_HTTP_PORT) : null);
const sameAddr = (a, b) => a && b && a.host === b.host && (a.port || DEFAULT_HTTP_PORT) === (b.port || DEFAULT_HTTP_PORT);
const hashStr = s => { let h = 0; for (let i = 0; i < s.length; i++) h = (Math.imul(31, h) + s.charCodeAt(i)) | 0; return h; };   // como String.hashCode()

/** "192.168.1.50", "192.168.1.50:47989", "[::1]:47989", "http://pc.local/…" → {host, port} */
function parseAddress(raw) {
  let s = String(raw || '').trim().replace(/^https?:\/\//i, '').replace(/\/.*$/, '');
  let port = DEFAULT_HTTP_PORT;
  if (s.startsWith('[')) {
    const e = s.indexOf(']'); if (e < 0) throw new Error('invalid');
    if (s[e + 1] === ':') port = parseInt(s.slice(e + 2), 10);
    s = s.slice(1, e);
  } else if (s.indexOf(':') > 0 && s.indexOf(':') === s.lastIndexOf(':')) {
    port = parseInt(s.slice(s.indexOf(':') + 1), 10);
    s = s.slice(0, s.indexOf(':'));
  }
  if (!s || !Number.isInteger(port) || port < 1 || port > 65535 || /[\s/?#@]/.test(s)) throw new Error('invalid');
  return { host: s, port };
}

/** Error del emparejamiento → código o texto para la web (dice en qué paso falló, para poder diagnosticarlo). */
function pairError(e) {
  if (e.code === 'ENOTFOUND') return 'unknownhost';
  const hung = e.code === 'ECONNRESET' || /socket hang up/i.test(e.message || '');
  const step = e.step || '';
  if (e instanceof HostError) {
    if (e.code === 404) return '404';
    if (e.code === 408) return 'error:El emparejamiento caducó (Sunshine espera el PIN 5 minutos). Pulsa Emparejar otra vez y escribe el PIN en cuanto salga.';
    if (e.code === 409) return 'error:Ya hay un emparejamiento a medias con este equipo. Cancélalo en la página PIN de Sunshine (o espera 5 minutos) y vuelve a intentarlo.';
    if (e.code === 503) return 'error:El equipo tiene demasiados emparejamientos pendientes. Cancélalos en la página PIN de Sunshine.';
    if (e.code === -1) return `error:El equipo dejó de responder${step ? ' (paso ' + step + ')' : ''}.`;
  }
  if (hung && step === 'getservercert') return 'error:El equipo cerró la conexión mientras esperaba el PIN (Sunshine solo espera unos minutos o se canceló desde su página). Vuelve a pulsar Emparejar y escribe el PIN en cuanto salga.';
  if (hung) return `error:El equipo cortó la conexión en el paso «${step || '?'}» del emparejamiento. Vuelve a intentarlo; si se repite, dime este paso.`;
  return 'error:' + (e.message || e);
}

class Hosts {
  /** dir = carpeta de datos; identity = {certPem,keyPem,uniqueId}; emit(tipo, objeto) */
  constructor(dir, identity, emit) {
    this.dir = dir; this.id = identity; this.emit = emit;
    this.file = path.join(dir, 'hosts.json');
    this.list = new Map();   // uuid → equipo guardado + estado en vivo
    this.foreground = true; this.paused = false;
    this.lastPushed = '';
    this.load();
  }

  // ---------------------------------------------------------------- persistencia
  load() {
    try {
      for (const h of JSON.parse(fs.readFileSync(this.file, 'utf8'))) if (h && h.uuid) this.list.set(h.uuid, { ...h, state: 'unknown', pair: h.srvcert ? 'unknown' : 'not_paired', running: 0, active: null, misses: 0 });
    } catch { /* primera vez */ }
  }
  save() {
    const keep = ['uuid', 'name', 'manual', 'local', 'remote', 'ipv6', 'mac', 'srvcert', 'httpsPort', 'apps', 'major'];
    const data = [...this.list.values()].map(h => Object.fromEntries(keep.map(k => [k, h[k] ?? null])));
    const tmp = this.file + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(data, null, 1));
    fs.renameSync(tmp, this.file);
  }

  // ---------------------------------------------------------------- lo que ve la web
  toJson(h) {
    return {
      uuid: h.uuid, name: h.name || '', state: h.state, pair: h.pair,
      addr: addrStr(h.active), manual: addrStr(h.manual), local: addrStr(h.local), remote: addrStr(h.remote),
      mac: !!h.mac, running: h.running || 0,
      apps: h.apps ? hashStr(JSON.stringify(h.apps)) : 0,
    };
  }
  snapshot() { return JSON.stringify([...this.list.values()].map(h => this.toJson(h))); }
  push() {
    const s = this.snapshot();
    if (s === this.lastPushed) return;
    this.lastPushed = s;
    this.emit('hosts', JSON.parse(s));
  }
  apps(uuid) { return JSON.stringify(this.list.get(uuid)?.apps || []); }
  get(uuid) { return this.list.get(uuid) || null; }

  client(h, addr) { return new NvClient(this.id, addr || h.active || h.manual || h.local, { httpsPort: h.httpsPort, srvcert: h.srvcert }); }
  addresses(h) {
    const out = [];
    for (const a of [h.active, h.manual, h.local, h.remote, h.ipv6]) if (a && !out.some(o => sameAddr(o, a))) out.push(a);
    return out;
  }

  // ---------------------------------------------------------------- sondeo
  start() {
    if (this.timer) return;
    const tick = async () => {
      if (!this.paused) await this.pollAll().catch(() => {});
      this.timer = setTimeout(tick, this.foreground ? POLL_MS : POLL_BG_MS);
    };
    this.timer = setTimeout(tick, 50);
    this.startDiscovery();
  }
  stop() { clearTimeout(this.timer); this.timer = null; this.stopDiscovery(); }
  setForeground(v) { this.foreground = v; if (v) this.pollAll().catch(() => {}); }

  async pollAll() {
    await Promise.all([...this.list.values()].map(h => this.poll(h)));
    this.push();
  }

  /** Prueba sus direcciones (la última buena primero) y actualiza estado, emparejamiento, juego en marcha y lista de apps. */
  async poll(h) {
    if (h.polling) return; h.polling = true;
    try {
      let info = null, used = null;
      for (const a of this.addresses(h)) {
        try { info = await this.client(h, a).serverInfo(h.state === 'online' ? 4000 : 2500); used = a; break; }
        catch (e) { if (e instanceof HostError && e.code === -2) { info = null; break; } }   // otro servidor con la misma IP: no es este
      }
      if (!info || (info.uuid && info.uuid !== h.uuid)) {
        if (++h.misses >= OFFLINE_AFTER || h.state === 'unknown') { h.state = 'offline'; h.active = null; h.running = 0; }
        return;
      }
      h.misses = 0; h.state = 'online'; h.active = used;
      h.name = info.name || h.name; h.httpsPort = info.httpsPort; h.major = info.major;
      if (info.mac) h.mac = info.mac;
      if (info.localIp && !h.local && info.localIp !== used.host) h.local = { host: info.localIp, port: info.externalPort };
      h.pair = info.paired ? 'paired' : 'not_paired';
      const wasRunning = h.running; h.running = info.running;
      if (h.pair === 'paired' && (!h.appsAt || Date.now() - h.appsAt > APPLIST_MS || wasRunning !== h.running || !h.apps)) await this.refreshApps(h);
      this.saveSoon();
    } finally { h.polling = false; }
  }

  async refreshApps(h) {
    try {
      const apps = await this.client(h).appList();
      h.appsAt = Date.now();
      if (JSON.stringify(apps) !== JSON.stringify(h.apps)) { h.apps = apps; this.saveSoon(); }
    } catch { h.appsAt = Date.now() - APPLIST_MS + 5000; }
  }

  saveSoon() { clearTimeout(this.saveT); this.saveT = setTimeout(() => { try { this.save(); } catch { /* */ } }, 800); }

  // ---------------------------------------------------------------- descubrimiento (mDNS)
  startDiscovery() {
    try {
      const { Bonjour } = require('bonjour-service');
      this.bonjour = new Bonjour();
      this.browser = this.bonjour.find({ type: 'nvstream' }, svc => {
        const ips = (svc.addresses || []).filter(a => /^\d+\.\d+\.\d+\.\d+$/.test(a));
        if (ips.length) this.discovered({ host: ips[0], port: svc.port || DEFAULT_HTTP_PORT }).catch(() => {});
      });
      this.discT = setInterval(() => { try { this.browser.update(); } catch { /* */ } }, 30000);
    } catch { /* sin mDNS (p. ej. sin permisos de red): solo direcciones a mano */ }
  }
  stopDiscovery() { clearInterval(this.discT); try { this.browser?.stop(); this.bonjour?.destroy(); } catch { /* */ } this.bonjour = null; }

  async discovered(addr) {
    for (const h of this.list.values()) if (this.addresses(h).some(a => sameAddr(a, addr))) return;
    const info = await new NvClient(this.id, addr).serverInfo(3000);
    if (!info.uuid) return;
    const h = this.list.get(info.uuid);
    if (h) { h.local = addr; this.saveSoon(); return; }
    this.list.set(info.uuid, { uuid: info.uuid, name: info.name, local: addr, mac: info.mac, httpsPort: info.httpsPort, major: info.major, state: 'online', pair: 'not_paired', running: 0, active: addr, misses: 0 });
    this.saveSoon(); this.push();
  }

  // ---------------------------------------------------------------- acciones
  result(type, uuid, ok, msg) { this.emit(type, { uuid, ok, msg }); }

  async add(raw) {
    let ok = false, msg;
    try {
      const addr = parseAddress(raw);
      let info;
      try { info = await new NvClient(this.id, addr).serverInfo(6000); } catch { throw Object.assign(new Error('unreachable'), { code: 'unreachable' }); }
      if (!info.uuid) throw Object.assign(new Error('unreachable'), { code: 'unreachable' });
      const h = this.list.get(info.uuid);
      if (h) { h.manual = addr; h.active = addr; h.state = 'online'; }
      else this.list.set(info.uuid, { uuid: info.uuid, name: info.name, manual: addr, mac: info.mac, httpsPort: info.httpsPort, major: info.major, state: 'online', pair: 'not_paired', running: 0, active: addr, misses: 0 });
      this.save();
      ok = true; msg = 'ok';
      this.push();
    } catch (e) { msg = e.code === 'unreachable' ? 'unreachable' : 'invalid'; }
    this.emit('add', { ok, msg, input: raw });
  }

  remove(uuid) { if (this.list.delete(uuid)) { this.save(); this.push(); } }

  async pair(uuid) {
    const h = this.list.get(uuid);
    if (!h) return this.result('pair', uuid, false, 'notready');
    if (h.state === 'offline' || !h.active) return this.result('pair', uuid, false, 'offline');
    this.paused = true;   // sin sondeos mientras se empareja (como la APK)
    let ok = false, code = 'fail';
    try {
      const cl = new NvClient(this.id, h.active, { httpsPort: h.httpsPort, srvcert: h.srvcert });
      let info = null;
      try { info = await cl.serverInfo(5000); } catch { /* */ }
      if (info?.paired) { ok = true; code = 'ok'; }
      else {
        const pin = String(crypto.randomInt(0, 10000)).padStart(4, '0');
        this.emit('pin', { uuid, pin });
        cl.srvcert = null;
        const r = await cl.pair(info?.major || h.major || 7, pin);
        if (r.state === 'paired') { ok = true; code = 'ok'; h.srvcert = r.srvcert; h.pair = 'paired'; h.appsAt = 0; this.save(); }
        else code = r.state === 'fail' && h.running ? 'ingame' : r.state;
      }
    } catch (e) { code = pairError(e); }
    finally { this.paused = false; }
    this.result('pair', uuid, ok, code);
    this.poll(h).then(() => this.push()).catch(() => {});
  }

  async unpair(uuid) {
    const h = this.list.get(uuid);
    if (!h) return this.result('unpair', uuid, false, 'notready');
    if (h.state === 'offline' || !h.active) return this.result('unpair', uuid, false, 'offline');
    try {
      await this.client(h).unpair();
      h.srvcert = null; h.pair = 'not_paired'; h.apps = null; this.save(); this.push();
      this.result('unpair', uuid, true, 'ok');
    } catch (e) { this.result('unpair', uuid, false, 'error:' + (e.message || e)); }
  }

  async wake(uuid) {
    const h = this.list.get(uuid);
    if (!h) return this.result('wake', uuid, false, 'notready');
    if (h.state === 'online') return this.result('wake', uuid, false, 'online');
    if (!h.mac) return this.result('wake', uuid, false, 'nomac');
    try { await wakeOnLan(h.mac, this.addresses(h).map(a => a.host)); this.result('wake', uuid, true, 'sent'); }
    catch { this.result('wake', uuid, false, 'fail'); }
  }

  async quit(uuid) {
    const h = this.list.get(uuid);
    if (!h || !h.active) return this.result('quit', uuid, false, h ? 'offline' : 'notready');
    try {
      const ok = await this.client(h).quit();
      if (ok) h.running = 0;
      this.result('quit', uuid, ok, ok ? 'done' : 'error:El equipo no cerró el juego (¿lo abrió otro dispositivo?)');
    } catch (e) { this.result('quit', uuid, false, 'error:' + (e.message || e)); }
    this.poll(h).then(() => this.push()).catch(() => {});
  }

  /** Carátula del equipo (bytes) o null. */
  async boxArt(uuid, appId) {
    const h = this.list.get(uuid);
    if (!h || h.state !== 'online' || h.pair !== 'paired') return null;
    try { return await this.client(h).boxArt(appId); } catch { return null; }
  }
}

module.exports = { Hosts, parseAddress, addrStr };
