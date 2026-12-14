#!/usr/bin/env python3
"""Descarga el arte de los juegos de la biblioteca de DEMOSTRACIÓN (tools/preview/demo-library.json) desde el CDN oficial de Steam
y los datos de la tienda (appdetails, en español) a play-store/out/demo-art/<appid>/. NO se versiona (out/ está en .gitignore): son
imágenes de sus titulares y solo se usan para las capturas y el vídeo de la ficha, donde la app las enseña como las mostraría
con la biblioteca de un usuario.   Uso: python3 play-store/tools/fetch-demo-art.py"""
import json, os, sys, time, urllib.request
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..', '..'))
OUT = os.path.join(ROOT, 'play-store', 'out', 'demo-art')
CDN = 'https://cdn.cloudflare.steamstatic.com/steam/apps/%d/%s'
UA = {'User-Agent': 'Mozilla/5.0 (RaspiGames demo-art)'}

def get(url, tries=3):
    for i in range(tries):
        try:
            return urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=30).read()
        except Exception as e:
            if i == tries - 1: print('  fallo', url, e); return None
            time.sleep(1.5)

lib = json.load(open(os.path.join(ROOT, 'tools', 'preview', 'demo-library.json'), encoding='utf-8'))
ids = sorted({g['steam'] for g in lib['games'] if g.get('steam')})
for sid in ids:
    d = os.path.join(OUT, str(sid)); os.makedirs(d, exist_ok=True)
    print(sid)
    for f, name in (('library_600x900_2x.jpg', 'library_600x900_2x.jpg'), ('library_hero.jpg', 'library_hero.jpg'), ('logo.png', 'logo.png')):
        p = os.path.join(d, name)
        if not os.path.isfile(p):
            b = get(CDN % (sid, f))
            if b: open(p, 'wb').write(b)
    if os.path.isfile(os.path.join(d, 'library_600x900_2x.jpg')):
        open(os.path.join(d, 'library_600x900.jpg'), 'wb').write(open(os.path.join(d, 'library_600x900_2x.jpg'), 'rb').read())
    p = os.path.join(d, 'appdetails.json')
    if not os.path.isfile(p):
        b = get('https://store.steampowered.com/api/appdetails?appids=%d&l=spanish&cc=ES' % sid)
        if b: open(p, 'wb').write(b)
        time.sleep(0.6)
    pe = os.path.join(d, 'appdetails.en.json')   # la misma ficha en inglés (para las capturas y el vídeo en inglés)
    if not os.path.isfile(pe):
        b = get('https://store.steampowered.com/api/appdetails?appids=%d&l=english&cc=ES' % sid)
        if b: open(pe, 'wb').write(b)
        time.sleep(0.6)
    try:
        data = json.load(open(p, encoding='utf-8'))[str(sid)]['data']
    except Exception as e:
        print('  sin appdetails', e); continue
    for i, s in enumerate(data.get('screenshots', [])[:5]):
        sp = os.path.join(d, 'ss%d.jpg' % i)
        if not os.path.isfile(sp):
            b = get(s['path_thumbnail'])
            if b: open(sp, 'wb').write(b)

# --- carátulas de los juegos de consola de la demo: sin arte libre, se dibujan (tipografía sobre los colores de su consola) y se
# guardan como covers/<n>.jpg, donde <n> es la posición del juego en demo-library.json. Son MARCADORES, no carátulas reales.
import subprocess, html, tempfile
COL = {'gba': ('#8b5cf6', '#2a1659'), 'snes': ('#b79cff', '#2b2350'), 'nes': ('#e0524a', '#4a1613'), 'gb': ('#a3b34a', '#2f3510'), 'n64': ('#2fb36a', '#0b3a21'),
       '3ds': ('#ff5252', '#5a0f0f'), 'ps2': ('#3b3fb8', '#12123d'), 'ps3': ('#2a4a9a', '#0a1233'), 'mega drive': ('#4a5568', '#12151c'), 'atari': ('#d97706', '#44240a')}
items = [(i, g) for i, g in enumerate(lib['games']) if g.get('wiki')]
if items:
    os.makedirs(os.path.join(OUT, 'covers'), exist_ok=True)
    font = os.path.join(ROOT, 'app', 'src', 'main', 'assets', 'static', 'fonts', 'inter-latin.woff2')
    cells = ''
    for k, (i, g) in enumerate(items):
        title, year = g['wiki'][0], g['wiki'][1]; plat = g['name'].rsplit(' · ', 1)[1]
        a, b = COL.get(plat.lower(), ('#4f8cff', '#101a4a'))
        words = html.escape(title.upper()).replace(' ', '<br>') if len(title) > 12 else html.escape(title.upper())
        cells += (f'<div class="c" style="left:{k % 5 * 300}px;top:{k // 5 * 450}px;background:linear-gradient(160deg,{a},{b})"><i></i><u></u><s>{html.escape(plat)}</s><b>{words}</b><em>{year}</em></div>')
    page = ('<!doctype html><meta charset=utf-8><style>@font-face{font-family:Inter;src:url(file://' + font + ');font-weight:100 900}'
            '*{margin:0;padding:0;box-sizing:border-box}body{width:1500px;height:900px;background:#000;font-family:Inter;color:#fff;position:relative;overflow:hidden}'
            '.c{position:absolute;width:300px;height:450px;overflow:hidden}.c i{position:absolute;right:-90px;top:-70px;width:300px;height:300px;border-radius:50%;background:rgba(255,255,255,.16)}'
            '.c u{position:absolute;left:-120px;bottom:-60px;width:320px;height:320px;border-radius:50%;background:rgba(0,0,0,.2)}'
            '.c s{position:absolute;left:22px;top:22px;text-decoration:none;font-size:15px;font-weight:700;letter-spacing:.14em;text-transform:uppercase;padding:6px 12px;border-radius:99px;background:rgba(0,0,0,.32)}'
            '.c b{position:absolute;left:22px;right:18px;bottom:62px;font-size:40px;line-height:1.0;font-weight:800;letter-spacing:-.03em;text-shadow:0 4px 18px rgba(0,0,0,.35)}'
            '.c em{position:absolute;left:22px;bottom:26px;font-style:normal;font-size:20px;font-weight:600;opacity:.8}</style>' + cells)
    with tempfile.TemporaryDirectory() as td:
        hp, png = os.path.join(td, 'c.html'), os.path.join(td, 'c.png'); open(hp, 'w', encoding='utf-8').write(page)
        subprocess.run(['chromium', '--headless=new', '--no-sandbox', '--disable-gpu', '--hide-scrollbars', '--force-device-scale-factor=2', '--window-size=1500,900',
                        '--virtual-time-budget=4000', '--allow-file-access-from-files', '--screenshot=' + png, 'file://' + hp], check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        from PIL import Image
        sh = Image.open(png).convert('RGB')
        for k, (i, g) in enumerate(items):
            sh.crop((k % 5 * 600, k // 5 * 900, k % 5 * 600 + 600, k // 5 * 900 + 900)).save(os.path.join(OUT, 'covers', f'{i}.jpg'), quality=90)
print('listo:', OUT)
