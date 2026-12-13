#!/usr/bin/env python3
"""Sirve los assets de la app en http://127.0.0.1:PORT/ como lo haría el WebView (+ puente simulado y carátulas de prueba)."""
import http.server, os, re, struct, sys, zlib, hashlib
ROOT = os.path.join(os.path.dirname(__file__), '..', '..', 'app', 'src', 'main', 'assets')
MOCK = open(os.path.join(os.path.dirname(__file__), 'mock.js'), 'rb').read()

def png(w, h, rgb):
    raw = b''.join(b'\x00' + bytes(rgb) * w for _ in range(h))
    def ch(t, d): c = struct.pack('>I', len(d)) + t + d; return c + struct.pack('>I', zlib.crc32(t + d) & 0xffffffff)
    return b'\x89PNG\r\n\x1a\n' + ch(b'IHDR', struct.pack('>IIBBBBB', w, h, 8, 2, 0, 0, 0)) + ch(b'IDAT', zlib.compress(raw)) + ch(b'IEND', b'')

class H(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *a, **k): super().__init__(*a, directory=ROOT, **k)
    def log_message(self, *a): pass
    def do_GET(self):
        p = self.path.split('?')[0]
        if p == '/__mock.js': return self.send(MOCK, 'text/javascript')
        if p == '/__flows.js': return self.send(open(os.path.join(os.path.dirname(__file__), 'flows.js'), 'rb').read(), 'text/javascript')
        if p.startswith('/__shot/'):
            d = hashlib.md5(p.encode()).digest(); return self.send(png(64, 36, (30 + d[0] // 3, 50 + d[1] // 3, 90 + d[2] // 2)), 'image/png')
        if p.startswith('/__cover/'):
            if 'nocover' in self.headers.get('Referer', ''): self.send_response(404); self.end_headers(); return
            d = hashlib.md5(p.encode()).digest(); w, h = [(30, 40), (30, 45), (40, 40), (48, 27)][d[3] % 4]; return self.send(png(w, h, (40 + d[0] // 2, 60 + d[1] // 2, 110 + d[2] // 2)), 'image/png')   # proporciones variadas: 3:4, 2:3, 1:1 y 16:9
        if p in ('/', '/index.html'):
            html = open(os.path.join(ROOT, 'index.html'), 'rb').read().replace(b'<script src="/static/lib.js">', b'<script src="/__mock.js"></script><script src="/static/lib.js">')
            return self.send(html, 'text/html')
        return super().do_GET()
    def send(self, b, t):
        self.send_response(200); self.send_header('Content-Type', t); self.send_header('Content-Length', str(len(b))); self.end_headers(); self.wfile.write(b)

if __name__ == '__main__':
    http.server.ThreadingHTTPServer(('127.0.0.1', int(sys.argv[1]) if len(sys.argv) > 1 else 8765), H).serve_forever()
