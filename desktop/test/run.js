'use strict';
/* Pruebas de la parte de escritorio (sin Electron): node test/run.js
 *  1. INI de QSettings: escapes idénticos a los de Qt (casos comprobados con PySide6/QSettings real)
 *  2. Protocolo: un servidor GameStream FALSO (lado servidor del emparejamiento, como Sunshine) contra NvClient:
 *     PIN correcto → emparejado y applist/appasset/cancel por HTTPS con el certificado fijado; PIN incorrecto → wrong_pin
 *  3. Hosts: añadir, emparejar y desemparejar con los eventos que espera la web
 *  4. Ajustes de streaming → opciones de moonlight-qt */
const assert = require('assert');
const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const https = require('https');
const forge = require('node-forge');
const qtini = require('../lib/qtini');
const nv = require('../lib/nv');
const { Hosts, parseAddress } = require('../lib/hosts');
const moonlight = require('../lib/moonlight');

let failed = 0, passed = 0;
async function t(name, fn) {
  try { await fn(); passed++; console.log('  ok  ' + name); }
  catch (e) { failed++; console.log('  MAL ' + name + '\n      ' + (e.stack || e).toString().split('\n').slice(0, 4).join('\n      ')); }
}

// ------------------------------------------------------------------ servidor GameStream falso
function fakeServer({ pin }) {
  const id = nv.createIdentity();   // certificado del servidor
  const uuid = crypto.randomUUID();
  let pairedCert = null, st = {};
  const xml = (body, code = 200) => `<?xml version="1.0" encoding="utf-8"?><root status_code="${code}">${body}</root>`;
  const aes = (enc, data, key) => { const p = Buffer.alloc(Math.ceil(data.length / 16) * 16); data.copy(p); const c = (enc ? crypto.createCipheriv : crypto.createDecipheriv)('aes-128-ecb', key, null); c.setAutoPadding(false); return Buffer.concat([c.update(p), c.final()]); };
  const H = (...b) => crypto.createHash('sha256').update(Buffer.concat(b)).digest();
  const info = (paired, running) => xml(`<hostname>Falso</hostname><appversion>7.1.431.-1</appversion><uniqueid>${uuid}</uniqueid><HttpsPort>${ports.https}</HttpsPort><ExternalPort>${ports.http}</ExternalPort><mac>aa:bb:cc:dd:ee:0f</mac><LocalIP>127.0.0.1</LocalIP><PairStatus>${paired ? 1 : 0}</PairStatus><currentgame>${running}</currentgame><state>${running ? 'SUNSHINE_SERVER_BUSY' : 'SUNSHINE_SERVER_FREE'}</state>`);
  const ports = {};
  let running = 7;
  const handlerHttp = (req, res) => {
    const u = new URL(req.url, 'http://x'), q = u.searchParams;
    const send = s => { res.writeHead(200, { 'content-type': 'text/xml' }); res.end(s); };
    if (u.pathname === '/serverinfo') return send(info(false, running));
    if (u.pathname === '/unpair') { pairedCert = null; return send(xml('')); }
    if (u.pathname !== '/pair') { res.writeHead(404); return res.end(); }
    if (q.get('phrase') === 'getservercert') {
      st = { clientCert: Buffer.from(q.get('clientcert'), 'hex').toString(), key: H(Buffer.from(q.get('salt'), 'hex'), Buffer.from(pin)).subarray(0, 16) };
      return send(xml(`<paired>1</paired><plaincert>${Buffer.from(id.certPem).toString('hex')}</plaincert>`));
    }
    if (q.get('clientchallenge')) {
      const ch = aes(false, Buffer.from(q.get('clientchallenge'), 'hex'), st.key).subarray(0, 16);
      st.serverSecret = crypto.randomBytes(16); st.serverChallenge = crypto.randomBytes(16);
      const hash = H(ch, nv.certSignature(id.certPem), st.serverSecret);
      return send(xml(`<paired>1</paired><challengeresponse>${aes(true, Buffer.concat([hash, st.serverChallenge]), st.key).toString('hex')}</challengeresponse>`));
    }
    if (q.get('serverchallengeresp')) {
      st.clientHash = aes(false, Buffer.from(q.get('serverchallengeresp'), 'hex'), st.key).subarray(0, 32);
      const sig = crypto.sign('sha256', st.serverSecret, crypto.createPrivateKey(id.keyPem));
      return send(xml(`<paired>1</paired><pairingsecret>${Buffer.concat([st.serverSecret, sig]).toString('hex')}</pairingsecret>`));
    }
    if (q.get('clientpairingsecret')) {
      const b = Buffer.from(q.get('clientpairingsecret'), 'hex'), secret = b.subarray(0, 16), sig = b.subarray(16);
      const okSig = crypto.verify('sha256', secret, new crypto.X509Certificate(st.clientCert).publicKey, sig);
      const okHash = H(st.serverChallenge, nv.certSignature(st.clientCert), secret).equals(st.clientHash);
      if (okSig && okHash) pairedCert = st.clientCert;
      return send(xml(`<paired>${okSig && okHash ? 1 : 0}</paired>`));
    }
    send(xml('<paired>0</paired>'));
  };
  const handlerHttps = (req, res) => {
    const peer = req.socket.getPeerCertificate();
    const authed = pairedCert && peer && peer.raw && peer.raw.equals(nv.pemToDer(pairedCert));
    const u = new URL(req.url, 'https://x');
    const send = s => { res.writeHead(200, { 'content-type': 'text/xml' }); res.end(s); };
    if (!authed) return send(xml('', 401));
    if (u.pathname === '/serverinfo') return send(info(true, running));
    if (u.pathname === '/pair') return send(xml('<paired>1</paired>'));
    if (u.pathname === '/applist') return send(xml('<App><IsHdrSupported>0</IsHdrSupported><AppTitle>Desktop</AppTitle><ID>1</ID></App><App><IsHdrSupported>1</IsHdrSupported><AppTitle>Hades &amp; Co</AppTitle><ID>7</ID></App>'));
    if (u.pathname === '/appasset') { res.writeHead(200, { 'content-type': 'image/png' }); return res.end(Buffer.from('89504e470d0a1a0a', 'hex')); }
    if (u.pathname === '/cancel') { running = 0; return send(xml('<cancel>1</cancel>')); }
    res.writeHead(404); res.end();
  };
  const s1 = http.createServer(handlerHttp);
  const s2 = https.createServer({ cert: id.certPem, key: id.keyPem, requestCert: true, rejectUnauthorized: false }, handlerHttps);
  return new Promise(r => s1.listen(0, '127.0.0.1', () => s2.listen(0, '127.0.0.1', () => {
    ports.http = s1.address().port; ports.https = s2.address().port;
    r({ ports, uuid, srvCertPem: id.certPem, close: () => { s1.close(); s2.close(); }, isPaired: () => !!pairedCert });
  })));
}

(async () => {
  console.log('INI de QSettings');
  await t('escapes como Qt (comillas por ; , =, \\x con dígito hex detrás, \\0)', () => {
    assert.strictEqual(qtini.encodeValue('Play; "raro" = sí'), '"Play; \\"raro\\" = sí"');
    assert.strictEqual(qtini.encodeValue(Buffer.from('244b0ebc7b61', 'hex')), '@ByteArray($K\\xe\\xbc{a)');
    assert.strictEqual(qtini.encodeValue(Buffer.from([0, 0x41])), '@ByteArray(\\0\\x41)');
    assert.strictEqual(qtini.encodeValue('@raro'), '@@raro');
    assert.strictEqual(qtini.encodeValue(true), 'true');
    assert.strictEqual(qtini.escapeKey('1/uuid'), '1\\uuid');
    assert.strictEqual(qtini.encodeValue(Buffer.from('a\r\nb')), '@ByteArray(a\\r\\nb)');
  });
  await t('update conserva lo ajeno y reescribe [hosts]', () => {
    const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'rg-')), 'M.ini');
    fs.writeFileSync(f, '[General]\nfoo=bar\nuniqueid=viejo\n\n[gcmapping]\nx=1\n\n[hosts]\n1\\uuid=viejo\n2\\uuid=otro\nsize=2\n');
    qtini.update(f, { general: { uniqueid: 'nuevo' }, arrays: { hosts: [{ uuid: 'u1', localport: 47989 }] } });
    const txt = fs.readFileSync(f, 'utf8');
    assert.match(txt, /foo=bar/); assert.match(txt, /uniqueid=nuevo/); assert.doesNotMatch(txt, /viejo|otro/);
    assert.match(txt, /\[gcmapping\]\nx=1/); assert.match(txt, /1\\uuid=u1\n1\\localport=47989\nsize=1/);
  });

  console.log('Protocolo (servidor falso)');
  const ID = nv.createIdentity();
  await t('firma del certificado = la de node-forge', () => {
    const c = forge.pki.certificateFromPem(ID.certPem);
    assert.ok(Buffer.from(c.signature, 'binary').equals(nv.certSignature(ID.certPem)));
  });
  const srv = await fakeServer({ pin: '4821' });
  const addr = { host: '127.0.0.1', port: srv.ports.http };
  await t('serverinfo por HTTP sin emparejar', async () => {
    const i = await new nv.NvClient(ID, addr).serverInfo();
    assert.strictEqual(i.uuid, srv.uuid); assert.strictEqual(i.paired, false); assert.strictEqual(i.major, 7); assert.strictEqual(i.running, 7); assert.strictEqual(i.httpsPort, srv.ports.https);
  });
  await t('PIN incorrecto → wrong_pin', async () => {
    const r = await new nv.NvClient(ID, addr, { httpsPort: srv.ports.https }).pair(7, '0000');
    assert.strictEqual(r.state, 'wrong_pin'); assert.ok(!srv.isPaired());
  });
  let srvcert;
  await t('PIN correcto → emparejado y certificado del servidor fijado', async () => {
    const r = await new nv.NvClient(ID, addr, { httpsPort: srv.ports.https }).pair(7, '4821');
    assert.strictEqual(r.state, 'paired'); assert.ok(srv.isPaired()); assert.strictEqual(r.srvcert, srv.srvCertPem);
    srvcert = r.srvcert;
  });
  await t('HTTPS con el certificado fijado: serverinfo, applist, appasset, cancel', async () => {
    const c = new nv.NvClient(ID, addr, { httpsPort: srv.ports.https, srvcert });
    const i = await c.serverInfo(); assert.strictEqual(i.paired, true); assert.strictEqual(i.viaHttps, true);
    assert.deepStrictEqual(await c.appList(), [{ id: 1, name: 'Desktop', hdr: false }, { id: 7, name: 'Hades & Co', hdr: true }]);
    assert.strictEqual((await c.boxArt(7)).length, 8);
    assert.strictEqual(await c.quit(), true);
  });
  await t('certificado del servidor distinto → se rechaza (no hay MITM)', async () => {
    const c = new nv.NvClient(ID, addr, { httpsPort: srv.ports.https, srvcert: nv.createIdentity().certPem });
    await assert.rejects(() => c.appList(), e => e.code === -2);
  });
  await t('otra identidad de cliente no ve la lista (401)', async () => {
    const c = new nv.NvClient(nv.createIdentity(), addr, { httpsPort: srv.ports.https, srvcert });
    await assert.rejects(() => c.appList(), e => e.code === 401);
  });
  srv.close();

  console.log('Hosts (eventos para la web)');
  await t('direcciones', () => {
    assert.deepStrictEqual(parseAddress('192.168.1.50'), { host: '192.168.1.50', port: 47989 });
    assert.deepStrictEqual(parseAddress('http://pc.local:48000/x'), { host: 'pc.local', port: 48000 });
    assert.deepStrictEqual(parseAddress('[fe80::1]:47989'), { host: 'fe80::1', port: 47989 });
    assert.throws(() => parseAddress('a b'));
  });
  await t('añadir → emparejar (evento pin, luego pair ok) → apps → quitar → desemparejar', async () => {
    const s = await fakeServer({ pin: 'XXXX' });
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rg-'));
    const evs = [];
    const H = new Hosts(dir, ID, (type, d) => evs.push([type, d]));
    H.startDiscovery = () => {};
    const wait = async (fn, ms = 8000) => { const t0 = Date.now(); while (!fn()) { if (Date.now() - t0 > ms) throw new Error('timeout ' + JSON.stringify(evs.map(e => e[0]))); await new Promise(r => setTimeout(r, 50)); } };
    await H.add('127.0.0.1:' + s.ports.http);
    assert.deepStrictEqual(evs.find(e => e[0] === 'add')[1].ok, true);
    const snap = JSON.parse(H.snapshot())[0];
    assert.strictEqual(snap.uuid, s.uuid); assert.strictEqual(snap.state, 'online'); assert.strictEqual(snap.pair, 'not_paired'); assert.strictEqual(snap.mac, true);
    // el servidor falso usa el PIN que manda la app (como si el usuario lo tecleara en Sunshine)
    const origPair = nv.NvClient.prototype.pair;
    nv.NvClient.prototype.pair = function (major, pin) { return origPair.call(this, major, pin); };
    const p = H.pair(s.uuid);
    await wait(() => evs.some(e => e[0] === 'pin'));
    const pin = evs.find(e => e[0] === 'pin')[1].pin; assert.match(pin, /^\d{4}$/);
    s.setPin = pin;
    await p;
    // el PIN del servidor era XXXX: falla con wrong_pin, como cuando el usuario se equivoca
    assert.strictEqual(evs.find(e => e[0] === 'pair')[1].msg, 'wrong_pin');
    s.close();
    nv.NvClient.prototype.pair = origPair;
    const s2 = await fakeServer({ pin: '1234' });
    const evs2 = []; const dir2 = fs.mkdtempSync(path.join(os.tmpdir(), 'rg-'));
    const H2 = new Hosts(dir2, ID, (type, d) => evs2.push([type, d])); H2.startDiscovery = () => {};
    await H2.add('127.0.0.1:' + s2.ports.http);
    const cr = require('crypto'); const ri = cr.randomInt; cr.randomInt = () => 1234;   // PIN fijo para la prueba
    await H2.pair(s2.uuid); cr.randomInt = ri;
    const pr = evs2.find(e => e[0] === 'pair')[1];
    assert.deepStrictEqual([pr.ok, pr.msg], [true, 'ok']);
    await wait(() => { H2.push(); return JSON.parse(H2.snapshot())[0].apps !== 0; });
    const sn = JSON.parse(H2.snapshot())[0];
    assert.strictEqual(sn.pair, 'paired'); assert.notStrictEqual(sn.apps, 0);
    assert.strictEqual(JSON.parse(H2.apps(s2.uuid)).length, 2);
    assert.ok(evs2.some(e => e[0] === 'hosts'));
    await H2.quit(s2.uuid); assert.deepStrictEqual(evs2.find(e => e[0] === 'quit')[1].ok, true);
    H2.save(); const saved = JSON.parse(fs.readFileSync(path.join(dir2, 'hosts.json'), 'utf8'))[0];
    assert.ok(saved.srvcert && saved.apps.length === 2);
    await H2.unpair(s2.uuid); assert.strictEqual(evs2.find(e => e[0] === 'unpair')[1].ok, true);
    assert.strictEqual(JSON.parse(H2.snapshot())[0].pair, 'not_paired');
    s2.close();
  });

  console.log('moonlight-qt');
  await t('ajustes → opciones', () => {
    const a = moonlight.streamArgs({ list_resolution: 'Native', list_fps: '120', seekbar_bitrate_kbps: 72000, video_format: 'forceh265', list_audio_config: '51', frame_pacing: 'smoothness', display_mode: 'borderless', checkbox_enable_hdr: true, checkbox_multi_controller: true }, { hdr: true, native: { w: 3440, h: 1440 } }).join(' ');
    for (const x of ['--resolution 3440x1440', '--fps 120', '--bitrate 72000', '--video-codec HEVC', '--audio-config 5.1-surround', '--display-mode borderless', '--vsync', '--frame-pacing', '--hdr', '--multi-controller']) assert.ok(a.includes(x), x + ' en ' + a);
    assert.ok(moonlight.streamArgs({ display_mode: 'embedded' }, {}).join(' ').includes('--display-mode windowed'), 'dentro de RaspiGames = ventana normal (nunca pantalla completa exclusiva)');
    assert.ok(moonlight.streamArgs({}, {}).join(' ').includes('--display-mode windowed'), 'por defecto, ventana');
    const b = moonlight.streamArgs({ frame_pacing: 'latency', checkbox_enable_hdr: true }, { hdr: false }).join(' ');
    assert.ok(b.includes('--no-vsync') && b.includes('--no-hdr') && b.includes('--resolution 1920x1080'));
  });
  await t('syncSettings escribe identidad y solo equipos emparejados', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rg-'));
    const wd = moonlight.workDir(dir);
    assert.ok(fs.existsSync(path.join(wd, 'portable.dat')));
    moonlight.syncSettings(wd, ID, [{ uuid: 'a', name: 'A', srvcert: ID.certPem, manual: { host: '10.0.0.2', port: 47989 } }, { uuid: 'b', name: 'B' }]);
    const txt = fs.readFileSync(moonlight.iniFile(wd), 'utf8');
    assert.match(txt, /uniqueid=/); assert.match(txt, /1\\uuid=a/); assert.doesNotMatch(txt, /uuid=b/); assert.match(txt, /size=1/); assert.match(txt, /1\\manualaddress=10\.0\.0\.2/);
  });
  await t('explain reconoce errores típicos', () => {
    assert.match(moonlight.explain('Hades is already running. Please quit Hades to stream X'), /otro juego/);
    assert.strictEqual(moonlight.explain('todo bien'), null);
  });

  console.log(`\n${passed} bien, ${failed} mal`);
  process.exit(failed ? 1 : 0);
})();
