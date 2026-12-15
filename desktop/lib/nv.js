'use strict';
/**
 * Protocolo de Moonlight/GameStream (el que hablan Sunshine y Wolf) para RaspiGames de escritorio.
 * Port directo de lo que hace la parte Android (com.limelight.nvstream.http: NvHTTP + PairingManager):
 * serverinfo, emparejamiento con PIN, lista de apps, carátulas y cerrar el juego.
 * El streaming en sí no está aquí: lo hace moonlight-qt con esta misma identidad (ver moonlight.js).
 */
const crypto = require('crypto');
const http = require('http');
const https = require('https');
const forge = require('node-forge');

const DEFAULT_HTTP_PORT = 47989;
const DEFAULT_HTTPS_PORT = 47984;

// ------------------------------------------------------------------ identidad del cliente
/** Certificado autofirmado RSA-2048 (como LiGenerateClientKeyPair de moonlight-common-c). */
function createIdentity() {
  const keys = forge.pki.rsa.generateKeyPair({ bits: 2048, e: 0x10001 });
  const cert = forge.pki.createCertificate();
  cert.publicKey = keys.publicKey;
  cert.serialNumber = '01' + crypto.randomBytes(8).toString('hex');
  cert.validity.notBefore = new Date();
  cert.validity.notAfter = new Date(Date.now() + 20 * 365 * 86400e3);
  const attrs = [{ name: 'commonName', value: 'NVIDIA GameStream Client' }];
  cert.setSubject(attrs);
  cert.setIssuer(attrs);
  cert.sign(keys.privateKey, forge.md.sha256.create());
  const certPem = forge.pki.certificateToPem(cert);
  const keyPem = forge.pki.privateKeyInfoToPem(forge.pki.wrapRsaPrivateKey(forge.pki.privateKeyToAsn1(keys.privateKey)));   // PKCS#8, como OpenSSL
  const uniqueId = crypto.randomBytes(8).readBigUInt64BE().toString(16);
  return { certPem, keyPem, uniqueId };
}

// ------------------------------------------------------------------ utilidades
const pemToDer = pem => Buffer.from(String(pem).replace(/-----[^-]+-----/g, '').replace(/\s+/g, ''), 'base64');
const derToPem = der => '-----BEGIN CERTIFICATE-----\n' + der.toString('base64').match(/.{1,64}/g).join('\n') + '\n-----END CERTIFICATE-----\n';

/** Bytes de la firma de un certificado X.509 (el BIT STRING final de Certificate ::= SEQUENCE {tbs, alg, firma}). */
function certSignature(pemOrDer) {
  const der = Buffer.isBuffer(pemOrDer) ? pemOrDer : pemToDer(pemOrDer);
  const readTL = off => {
    const tag = der[off];
    let len = der[off + 1], hdr = 2;
    if (len & 0x80) { const n = len & 0x7f; len = 0; for (let i = 0; i < n; i++) len = len * 256 + der[off + 2 + i]; hdr = 2 + n; }
    return { tag, len, start: off + hdr, end: off + hdr + len };
  };
  const outer = readTL(0);
  const tbs = readTL(outer.start);
  const alg = readTL(tbs.end);
  const sig = readTL(alg.end);
  if (sig.tag !== 0x03) throw new Error('certificado sin firma');
  return der.subarray(sig.start + 1, sig.end);   // +1: bits sin usar
}

function xmlTag(xml, tag) {
  const m = new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`).exec(xml);
  return m ? decodeXml(m[1]) : null;
}
const decodeXml = s => s.replace(/&(lt|gt|amp|quot|apos|#\d+|#x[0-9a-f]+);/gi, (_, e) => {
  const map = { lt: '<', gt: '>', amp: '&', quot: '"', apos: "'" };
  if (map[e.toLowerCase()]) return map[e.toLowerCase()];
  return String.fromCodePoint(e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10));
});

class HostError extends Error { constructor(code, msg) { super(msg || ('HTTP ' + code)); this.code = code; } }

function checkStatus(xml) {
  const m = /<root[^>]*status_code="(\d+)"[^>]*?(?:status_message="([^"]*)")?/.exec(xml);
  if (m && m[1] !== '200') throw new HostError(+m[1], m[2] ? decodeXml(m[2]) : undefined);
  return xml;
}

const fmtHost = h => (h.includes(':') ? `[${h}]` : h);

/**
 * Cliente de un equipo. addr = {host, port}; httpsPort del serverinfo; srvcert = PEM fijado al emparejar.
 */
class NvClient {
  constructor(identity, addr, { httpsPort, srvcert } = {}) {
    this.id = identity;
    this.addr = addr;
    this.httpsPort = httpsPort || DEFAULT_HTTPS_PORT;
    this.srvcert = srvcert || null;
  }

  url(https_, path, query = '') {
    const port = https_ ? this.httpsPort : (this.addr.port || DEFAULT_HTTP_PORT);
    const q = `${query ? query + '&' : ''}uniqueid=${this.id.uniqueId}&uuid=${crypto.randomUUID().replace(/-/g, '')}`;
    return `${https_ ? 'https' : 'http'}://${fmtHost(this.addr.host)}:${port}/${path}?${q}`;
  }

  /** GET → Buffer. timeout = conexión+lectura (ms); 0 = sin límite de lectura (p. ej. esperar al PIN). */
  request(https_, path, query, { timeout = 5000, connectTimeout = 3000, raw = false } = {}) {
    const url = this.url(https_, path, query);
    return new Promise((resolve, reject) => {
      const opts = { method: 'GET', headers: { 'User-Agent': 'RaspiGames-Desktop' }, agent: false };
      if (https_) Object.assign(opts, { cert: this.id.certPem, key: this.id.keyPem, rejectUnauthorized: false, servername: '' });
      const req = (https_ ? https : http).request(url, opts, res => {
        if (https_ && this.srvcert) {   // el servidor debe ser el mismo con el que se emparejó
          const peer = res.socket.getPeerCertificate && res.socket.getPeerCertificate();
          if (!peer || !peer.raw || !peer.raw.equals(pemToDer(this.srvcert))) { res.destroy(); return reject(new HostError(-2, 'certificado del servidor distinto')); }
        }
        const chunks = []; let n = 0;
        res.on('data', c => { n += c.length; if (n > 30e6) req.destroy(new Error('respuesta demasiado grande')); else chunks.push(c); });
        res.on('end', () => {
          const body = Buffer.concat(chunks);
          if (res.statusCode === 404) return reject(new HostError(404, 'no encontrado'));
          if (res.statusCode === 401) return reject(new HostError(401, 'no autorizado'));
          if (res.statusCode !== 200) return reject(new HostError(res.statusCode));
          resolve(raw ? body : body.toString('utf8'));
        });
        res.on('error', reject);
      });
      const ct = setTimeout(() => req.destroy(new HostError(-1, 'sin respuesta')), connectTimeout);
      req.on('socket', s => s.once(https_ ? 'secureConnect' : 'connect', () => clearTimeout(ct)));
      if (timeout) req.setTimeout(timeout, () => req.destroy(new HostError(-1, 'sin respuesta')));
      req.on('error', e => { clearTimeout(ct); reject(e); });
      req.on('close', () => clearTimeout(ct));
      req.end();
    });
  }

  async xml(https_, path, query, o) { return checkStatus(await this.request(https_, path, query, o)); }

  /**
   * serverinfo: por HTTPS si hay certificado fijado (único modo en el que el servidor dice si estamos emparejados),
   * si no (o si falla la autorización) por HTTP.
   */
  async serverInfo(timeout = 4000) {
    if (this.srvcert) {
      try {
        const x = await this.xml(true, 'serverinfo', '', { timeout });
        return parseServerInfo(x, true);
      } catch (e) {
        if (!(e instanceof HostError) || e.code === -1) throw e;   // sin respuesta: el equipo no está
      }
    }
    return parseServerInfo(await this.xml(false, 'serverinfo', '', { timeout }), false);
  }

  async appList() {
    const x = await this.xml(true, 'applist', '', { timeout: 10000 });
    const apps = [];
    for (const m of x.matchAll(/<App>([\s\S]*?)<\/App>/g)) {
      const id = parseInt(xmlTag(m[1], 'ID'), 10);
      if (!Number.isFinite(id)) continue;
      apps.push({ id, name: xmlTag(m[1], 'AppTitle') || '', hdr: xmlTag(m[1], 'IsHdrSupported') === '1' });
    }
    return apps;
  }

  boxArt(appId) { return this.request(true, 'appasset', `appid=${appId}&AssetType=2&AssetIdx=0`, { timeout: 15000, raw: true }); }

  async quit() {
    const x = await this.xml(true, 'cancel', '', { timeout: 30000 });
    return xmlTag(x, 'cancel') !== '0';
  }

  async unpair() { await this.request(false, 'unpair', '', { timeout: 5000 }); }

  /**
   * Emparejamiento (PairingManager.pair). onPin(pin) se llama antes de la petición que espera a que el
   * usuario escriba el PIN en el servidor. Devuelve {state: 'paired'|'wrong_pin'|'fail'|'inprogress', srvcert}.
   */
  async pair(serverMajor, pin) {
    const hashName = serverMajor >= 7 ? 'sha256' : 'sha1';
    const hlen = hashName === 'sha256' ? 32 : 20;
    const H = (...bufs) => crypto.createHash(hashName).update(Buffer.concat(bufs)).digest();
    const aes = (enc, data, key) => {
      const padded = Buffer.alloc(Math.ceil(data.length / 16) * 16); data.copy(padded);
      const c = (enc ? crypto.createCipheriv : crypto.createDecipheriv)('aes-128-ecb', key, null);
      c.setAutoPadding(false);
      return Buffer.concat([c.update(padded), c.final()]);
    };
    let step = 'getservercert';
    const tag = e => { if (e && typeof e === 'object' && !e.step) { e.step = step; e.message = `${step}: ${e.message}`; } return e; };
    const cmd = (args, timeout = 10000) => this.xml(false, 'pair', `devicename=roth&updateState=1&${args}`, { timeout, connectTimeout: 5000 }).catch(e => { throw tag(e); });
    const ok = x => xmlTag(x, 'paired') === '1';
    const unpair = () => this.unpair().catch(() => {});

    const salt = crypto.randomBytes(16);
    const aesKey = H(salt, Buffer.from(pin, 'utf8')).subarray(0, 16);
    const clientCertHex = Buffer.from(this.id.certPem, 'utf8').toString('hex');

    const r1 = await cmd(`phrase=getservercert&salt=${salt.toString('hex')}&clientcert=${clientCertHex}`, 0);   // espera al PIN
    if (!ok(r1)) return { state: 'fail' };
    const plain = xmlTag(r1, 'plaincert');
    if (!plain) { await unpair(); return { state: 'inprogress' }; }
    const srvcertPem = Buffer.from(plain, 'hex').toString('utf8');
    const srvCert = new crypto.X509Certificate(srvcertPem);

    const randomChallenge = crypto.randomBytes(16);
    const r2 = await (step = 'clientchallenge', cmd)(`clientchallenge=${aes(true, randomChallenge, aesKey).toString('hex')}`);
    if (!ok(r2)) { await unpair(); return { state: 'fail' }; }
    const dec = aes(false, Buffer.from(xmlTag(r2, 'challengeresponse'), 'hex'), aesKey);
    const serverResponse = dec.subarray(0, hlen);
    const serverChallenge = dec.subarray(hlen, hlen + 16);

    const clientSecret = crypto.randomBytes(16);
    const respHash = H(serverChallenge, certSignature(this.id.certPem), clientSecret);
    const r3 = await (step = 'serverchallengeresp', cmd)(`serverchallengeresp=${aes(true, respHash, aesKey).toString('hex')}`);
    if (!ok(r3)) { await unpair(); return { state: 'fail' }; }
    const secretResp = Buffer.from(xmlTag(r3, 'pairingsecret'), 'hex');
    const serverSecret = secretResp.subarray(0, 16), serverSig = secretResp.subarray(16);

    if (!crypto.verify('sha256', serverSecret, srvCert.publicKey, serverSig)) { await unpair(); return { state: 'fail' }; }   // ¿MITM?
    if (!H(randomChallenge, certSignature(srvCert.raw), serverSecret).equals(serverResponse)) { await unpair(); return { state: 'wrong_pin' }; }

    const sig = crypto.sign('sha256', clientSecret, crypto.createPrivateKey(this.id.keyPem));
    const r4 = await (step = 'clientpairingsecret', cmd)(`clientpairingsecret=${Buffer.concat([clientSecret, sig]).toString('hex')}`);
    if (!ok(r4)) { await unpair(); return { state: 'fail' }; }

    this.srvcert = srvcertPem;
    step = 'pairchallenge';
    const r5 = await this.xml(true, 'pair', 'devicename=roth&updateState=1&phrase=pairchallenge', { timeout: 10000 }).catch(e => { throw tag(e); });
    if (!ok(r5)) { await unpair(); return { state: 'fail' }; }
    return { state: 'paired', srvcert: srvcertPem };
  }
}

function parseServerInfo(x, viaHttps) {
  const ver = xmlTag(x, 'appversion') || '';
  const mac = xmlTag(x, 'mac');
  return {
    name: xmlTag(x, 'hostname') || '',
    uuid: xmlTag(x, 'uniqueid') || '',
    mac: mac && mac !== '00:00:00:00:00:00' ? mac : null,
    localIp: xmlTag(x, 'LocalIP'),
    externalIp: xmlTag(x, 'ExternalIP'),
    httpsPort: parseInt(xmlTag(x, 'HttpsPort'), 10) || DEFAULT_HTTPS_PORT,
    externalPort: parseInt(xmlTag(x, 'ExternalPort'), 10) || DEFAULT_HTTP_PORT,
    appVersion: ver,
    major: parseInt(ver.split('.')[0], 10) || 0,
    paired: viaHttps && xmlTag(x, 'PairStatus') === '1',
    viaHttps,
    // con GFE, currentgame sigue puesto aunque el estado diga que está libre (lo mismo hace NvHTTP)
    running: /_SERVER_BUSY$/.test(xmlTag(x, 'state') || '') ? (parseInt(xmlTag(x, 'currentgame'), 10) || 0) : 0,
  };
}

/** Wake-on-LAN: paquete mágico a la difusión y a las direcciones conocidas, puertos habituales. */
async function wakeOnLan(mac, addrs = []) {
  const dgram = require('dgram');
  const m = Buffer.from(String(mac).replace(/[^0-9a-f]/gi, ''), 'hex');
  if (m.length !== 6) throw new Error('mac');
  const pkt = Buffer.concat([Buffer.alloc(6, 0xff), ...Array(16).fill(m)]);
  const targets = ['255.255.255.255', ...addrs.filter(a => a && !a.includes(':'))];
  const s = dgram.createSocket('udp4');
  await new Promise(r => s.bind(0, r));
  s.setBroadcast(true);
  const sends = [];
  for (const t of targets) for (const port of [9, 7, 47998, 47999, 48000, 48002, 48010]) sends.push(new Promise(r => s.send(pkt, port, t, () => r())));
  await Promise.all(sends);
  s.close();
}

module.exports = { createIdentity, NvClient, HostError, parseServerInfo, certSignature, pemToDer, derToPem, wakeOnLan, DEFAULT_HTTP_PORT, DEFAULT_HTTPS_PORT };
