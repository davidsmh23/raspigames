#!/usr/bin/env python3
"""Sirve los assets de la app en http://127.0.0.1:PORT/ como lo haría el WebView (+ puente simulado y carátulas de prueba)."""
import http.server, os, re, struct, sys, zlib, hashlib
ROOT = os.path.join(os.path.dirname(__file__), '..', '..', 'app', 'src', 'main', 'assets')
DEMO_ART = os.path.normpath(os.path.join(os.path.dirname(__file__), '..', '..', 'play-store', 'out', 'demo-art'))
MOCK = open(os.path.join(os.path.dirname(__file__), 'mock.js'), 'rb').read()

def png(w, h, rgb):
    raw = b''.join(b'\x00' + bytes(rgb) * w for _ in range(h))
    def ch(t, d): c = struct.pack('>I', len(d)) + t + d; return c + struct.pack('>I', zlib.crc32(t + d) & 0xffffffff)
    return b'\x89PNG\r\n\x1a\n' + ch(b'IHDR', struct.pack('>IIBBBBB', w, h, 8, 2, 0, 0, 0)) + ch(b'IDAT', zlib.compress(raw)) + ch(b'IEND', b'')

_DC = {}
def demo_covers():
    """(uuid del equipo, id de app) → appid de Steam, calculado igual que demo.js."""
    if not _DC:
        import json
        lib = json.load(open(os.path.join(os.path.dirname(__file__), 'demo-library.json'), encoding='utf-8')); counts = {}
        for g in lib['games']:
            for hi in g.get('hosts', [0]):
                n = counts.get(hi, 0); counts[hi] = n + 1
                if g.get('steam'): _DC[('d{0}d{0}d{0}d{0}-aaaa-4bbb-8ccc-00000000000{0}'.format(hi + 1), 100 + n)] = g['steam']
    return _DC

class H(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *a, **k): super().__init__(*a, directory=ROOT, **k)
    def log_message(self, *a): pass
    def do_GET(self):
        p = self.path.split('?')[0]
        if p == '/__mock.js': return self.send(MOCK, 'text/javascript')
        if p == '/__demo.js': return self.send(open(os.path.join(os.path.dirname(__file__), 'demo.js'), 'rb').read(), 'text/javascript')
        if p == '/__demo/library.json': return self.send(open(os.path.join(os.path.dirname(__file__), 'demo-library.json'), 'rb').read(), 'application/json')
        if p.startswith('/__demo-art/'):   # arte descargado (play-store/out/demo-art, no versionado)
            f = os.path.normpath(os.path.join(DEMO_ART, p[len('/__demo-art/'):]))
            if not f.startswith(DEMO_ART + os.sep) or not os.path.isfile(f): self.send_response(404); self.end_headers(); return
            return self.send(open(f, 'rb').read(), {'.jpg': 'image/jpeg', '.png': 'image/png', '.json': 'application/json'}.get(os.path.splitext(f)[1], 'application/octet-stream'))
        if p == '/__flows.js': return self.send(open(os.path.join(os.path.dirname(__file__), 'flows.js'), 'rb').read(), 'text/javascript')
        if p.startswith('/__shot/'):
            d = hashlib.md5(p.encode()).digest(); return self.send(png(64, 36, (30 + d[0] // 3, 50 + d[1] // 3, 90 + d[2] // 2)), 'image/png')
        if p.startswith('/__cover/') and 'demo' in self.headers.get('Referer', ''):   # ?demo: la «carátula del equipo» de los juegos de Steam es su póster (como si la sirviera Wolf)
            try: _, _, u, i = p.split('/'); f = os.path.join(DEMO_ART, str(demo_covers().get((u, int(i)), 0)), 'library_600x900.jpg')
            except Exception: f = ''
            if os.path.isfile(f): return self.send(open(f, 'rb').read(), 'image/jpeg')
            self.send_response(404); self.end_headers(); return
        if p.startswith('/__cover/'):
            if 'nocover' in self.headers.get('Referer', '') or 'demo' in self.headers.get('Referer', ''): self.send_response(404); self.end_headers(); return
            d = hashlib.md5(p.encode()).digest(); w, h = [(30, 40), (30, 45), (40, 40), (48, 27)][d[3] % 4]; return self.send(png(w, h, (40 + d[0] // 2, 60 + d[1] // 2, 110 + d[2] // 2)), 'image/png')   # proporciones variadas: 3:4, 2:3, 1:1 y 16:9
        if p in ('/', '/index.html'):
            html = open(os.path.join(ROOT, 'index.html'), 'rb').read()
            demo = 'demo' in self.path.partition('?')[2].replace('&', '=').split('=')   # ?demo → biblioteca de demostración (demo.js)
            html = html.replace(b'<script src="/static/lib.js">', (b'<script src="/__demo.js"></script>' if demo else b'') + b'<script src="/__mock.js"></script><script src="/static/lib.js">')
            if demo: html = re.sub(rb'  <meta http-equiv="Content-Security-Policy"[^\n]*\n', b'', html).replace(b'<script src="/static/app.js">', b'<script>__DEMO_SEED()</script><script src="/static/app.js">')
            return self.send(html, 'text/html')
        return super().do_GET()
    def send(self, b, t):
        self.send_response(200); self.send_header('Content-Type', t); self.send_header('Content-Length', str(len(b))); self.end_headers(); self.wfile.write(b)

if __name__ == '__main__':
    http.server.ThreadingHTTPServer(('127.0.0.1', int(sys.argv[1]) if len(sys.argv) > 1 else 8765), H).serve_forever()
