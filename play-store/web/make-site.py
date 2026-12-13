#!/usr/bin/env python3
"""Genera la web de RaspiGames (landing + privacidad + términos) en la carpeta que sirve nginx, con el mismo CSS y estructura que la de RaspiMovie:
  ssl/nginx/html/raspigames/{index.html, img/, media/, privacidad/, terminos/}.
Imágenes: de ../out (capturas, gráficos, pantallas reales, vídeo). Uso: python3 make-site.py [carpeta destino]   (necesita Pillow)"""
import re, shutil, sys
from pathlib import Path
from PIL import Image

HERE = Path(__file__).resolve().parent
PS = HERE.parent                                   # play-store
OUTD = PS / 'out'
PROD = Path('/home/cuphead/docker/ssl/nginx/html/raspigames')
DEST = Path(sys.argv[1]) if len(sys.argv) > 1 else (PROD if PROD.is_dir() else OUTD / 'web-raspigames')   # si la carpeta de nginx aún no existe (html/ es de root), se deja preparada en out/web-raspigames
V = '20261213'
CK = '<svg viewBox="0 0 24 24"><path d="M9.5 16.6 5.2 12.3a1.2 1.2 0 1 0-1.7 1.7l5.2 5.2c.5.5 1.2.5 1.7 0L20.5 9.1a1.2 1.2 0 1 0-1.7-1.7L9.5 16.6z"/></svg>'
FONT = PS.parent / 'app/src/main/assets/static/fonts/inter-latin.woff2'

for d in ('img/app', 'img/cap', 'media', 'privacidad', 'terminos'):
    (DEST / d).mkdir(parents=True, exist_ok=True)

def jpg(src, dst, size=None, q=80):
    im = Image.open(src).convert('RGB')
    if size: im = im.resize(size, Image.LANCZOS)
    im.save(dst, 'JPEG', quality=q, subsampling=2, optimize=True)

icon = OUTD / 'graficos/icono-512.png'
shutil.copy(icon, DEST / 'img/icono-512.png')
Image.open(icon).convert('RGB').resize((256, 256), Image.LANCZOS).save(DEST / 'img/icono.png')
Image.open(icon).convert('RGB').resize((112, 112), Image.LANCZOS).save(DEST / 'privacidad/icon.png')
shutil.copy(FONT, DEST / 'img/inter-latin.woff2')
for n in ('destacado.jpg', 'destacado-2.jpg'):
    jpg(OUTD / 'graficos/grafico-destacado-es.png', DEST / 'img' / n, q=88)
poster = OUTD / 'video/RaspiGames-es-poster.jpg'
if poster.is_file(): jpg(poster, DEST / 'img/poster.jpg', (1280, 720), 82)
# pantallas reales de la app (700×1555: proporción 412×915)
for dst, src in {'inicio': 'inicio', 'ficha': 'ficha', 'ruleta': 'ruleta', 'colecciones': 'colecciones-consolas', 'colores': 'colores', 'enjuego': 'enjuego-celeste', 'widgets': 'widgets', 'equipos': 'equipos'}.items():
    jpg(OUTD / 'screens' / f'{src}.png', DEST / 'img/app' / f'{dst}.jpg', (700, 1555))
# capturas de la ficha (600×1067) en castellano
for p in sorted((OUTD / 'capturas').glob('[0-9]-*.png')):
    jpg(p, DEST / 'img/cap' / (p.stem + '.jpg'), (600, 1067))
for l in ('es', 'en'):
    v = OUTD / f'video/RaspiGames-{l}.mp4'
    if v.is_file(): shutil.copy(v, DEST / f'media/raspigames-{l}.mp4')

css = (HERE / 'site.css').read_text(encoding='utf-8')
lcss = (HERE / 'legal.css').read_text(encoding='utf-8')
body = (HERE / 'index.body.html').read_text(encoding='utf-8')
head = f'''<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>RaspiGames · Tus juegos, en tu móvil</title>
<meta name="description" content="Juega en tu móvil a los juegos de tu PC con Sunshine o Wolf. Biblioteca por consola, Ruleta, colecciones y colores a tu gusto. Sin anuncios y de código abierto.">
<meta name="theme-color" content="#07080d">
<link rel="canonical" href="https://davidsmh.es/raspigames/">
<meta property="og:title" content="RaspiGames · Tus juegos, en tu móvil">
<meta property="og:description" content="Los juegos de tu PC, en tu móvil, con Sunshine o Wolf. Biblioteca por consola, Ruleta y colores. Sin anuncios y de código abierto.">
<meta property="og:image" content="https://davidsmh.es/raspigames/img/destacado-2.jpg">
<meta property="og:url" content="https://davidsmh.es/raspigames/">
<meta property="og:type" content="website">
<link rel="icon" href="img/icono.png?v={V}">
<style>
{css}</style>
</head>
<body>
'''
html = head + body.replace('@@CK@@', CK) + '\n</body>\n</html>\n'
(DEST / 'index.html').write_text(html.replace('@@V@@', V), encoding='utf-8')
for name, out in (('privacidad.html', 'privacidad'), ('terminos.html', 'terminos')):
    t = (HERE / name).read_text(encoding='utf-8').replace('@@LEGALCSS@@', lcss).replace('@@V@@', V)
    (DEST / out / 'index.html').write_text(t, encoding='utf-8')
print('listo:', DEST)
if DEST != PROD and not PROD.is_dir(): print('Para publicarla (html/ es de root):  sudo mkdir -p %s && sudo cp -a %s/. %s/ && sudo chown -R cuphead:cuphead %s' % (PROD, DEST, PROD, PROD))
