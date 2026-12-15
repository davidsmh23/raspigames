#!/usr/bin/env python3
"""Página de entrega de la ficha de Google Play de RaspiGames (tienda-apps/raspigames/), con el mismo formato que la de RaspiMovie
(tools/build-store-pages.py de raspi-apps): icono elegido, gráfico destacado, vídeo, capturas es/en y un ZIP por idioma, más las propuestas de icono
descartadas dentro de un <details>. Sin JavaScript. Actualiza también la tarjeta de RaspiGames en tienda-apps/index.html.
Uso: python3 play-store/tools/build-store-page.py [carpeta tienda-apps]   (por defecto /home/cuphead/docker/ssl/nginx/html/tienda-apps)"""
import html, os, re, shutil, subprocess, sys, zipfile
from pathlib import Path
from PIL import Image

PS = Path(__file__).resolve().parent.parent
OUTD = PS / 'out'
TIENDA = Path(sys.argv[1]) if len(sys.argv) > 1 else Path('/home/cuphead/docker/ssl/nginx/html/tienda-apps')
D = TIENDA / 'raspigames'
LANGS = {'es': dict(titulo='Castellano', sub='Ficha de Google Play en español (es-ES)'), 'en': dict(titulo='English', sub='Google Play listing in English (en-US)')}
NOMBRES = {'presentacion': ('Presentación', 'Overview'), 'inicio': ('Inicio', 'Home'), 'ficha': ('Ficha del juego', 'Game page'), 'ruleta': ('Ruleta', 'Roulette'),
           'colecciones': ('Colecciones por consola', 'Collections by console'), 'colores': ('Colores y «Según el juego»', 'Colours'), 'widgets': ('Widgets', 'Widgets'), 'equipos': ('Equipos y streaming', 'Computers & streaming'), 'pc': ('También en PC', 'Also on PC')}
CSS = re.search(r'<style>(.*?)</style>', (D / 'index.html').read_text(encoding='utf-8'), re.S).group(1)   # el mismo CSS de las otras fichas

def page(title, body):
    return (f'<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'
            f'<meta name="robots" content="noindex,nofollow"><title>{html.escape(title)}</title><style>{CSS}</style></head><body>{body}</body></html>')

def thumb(src, dst, w):
    im = Image.open(src).convert('RGB'); h = round(im.height * w / im.width)
    im.resize((w, h), Image.LANCZOS).save(dst, quality=84, optimize=True); return im.width, im.height

# --- copia de seguridad y trozos que se conservan de la página hecha a mano
old = D / 'index.html'; bak = D / 'index.html.bak-20261213'
if not bak.exists(): shutil.copy(old, bak)
src = bak.read_text(encoding='utf-8')
sec = re.search(r'<section id="iconos">.*?</section>', src, re.S).group(0)
elegido = re.search(r'<h3 style="margin-top:6px">Icono elegido</h3>.*?</div></div>', sec, re.S).group(0)
descartadas = sec[sec.index('<h3 style="margin-top:6px">Tercera tanda'):-len('</section>')]
iconos = (f'<section id="iconos"><h2>Icono elegido</h2>{elegido.replace("<h3 style=\"margin-top:6px\">Icono elegido</h3>", "")}'
          f'<details><summary>Propuestas descartadas (primera, segunda y tercera tanda)</summary>{descartadas}</details></section>')

for sub in ('img', 't', 'vid', 'zip'): (D / sub).mkdir(parents=True, exist_ok=True)
icon = OUTD / 'graficos/icono-512.png'; shutil.copy(icon, D / 'icono-512.png')
shutil.copy(PS / 'FICHA.md', D / 'FICHA.txt')
secs, nav = [], ['<a href="#iconos">Icono elegido</a>']
# --- novedad (2026-12-15): las dos capturas «También en PC» (es y en), juntas y arriba de la sección Castellano para subirlas a Play
PC_BLOCK = ''
_pc = [(OUTD / 'capturas' / '9-pc.png', 'pc-es', 'Castellano · capturas de teléfono'), (OUTD / 'capturas' / 'en' / '9-pc.png', 'pc-en', 'English · phone screenshots')]
if all(p.is_file() for p, _, _ in _pc):
    figs = ''
    for p, n, lab in _pc:
        shutil.copy(p, D / 'img' / f'{n}.png'); tw, th = thumb(p, D / 't' / f'{n}.jpg', 520)
        figs += (f'<figure class="v"><a href="img/{n}.png" target="_blank" rel="noopener"><img src="t/{n}.jpg" width="520" height="{round(th * 520 / tw)}" loading="lazy" alt="También en PC"></a>'
                 f'<figcaption><b>También en PC</b><span>{lab} · 1080×1920 · <a href="img/{n}.png" download="RaspiGames-{n}.png">descargar</a></span></figcaption></figure>')
    PC_BLOCK = ('<h3>Nuevas: «También en PC» (castellano e inglés)</h3><p class="nota">Captura 9 de cada idioma. También va dentro de su ZIP y al final de las capturas de cada idioma.</p>'
                f'<div class="grid">{figs}</div>')

for l, L in LANGS.items():
    files = {'icono/icono-512.png': icon}
    feat = OUTD / f'graficos/grafico-destacado-{l}.png'; files[f'grafico-destacado/{feat.name}'] = feat
    capdir = OUTD / 'capturas' / ('en' if l == 'en' else '')
    caps = sorted(capdir.glob('[0-9]-*.png'))
    for p in caps: files[f'capturas/{p.name}'] = p
    vsrc = OUTD / f'video/RaspiGames-{l}.mp4'
    if vsrc.is_file(): files[f'video/{vsrc.name}'] = vsrc

    def fig_img(s, cls, label, w):
        n = f'{l}-{s.parent.name}-{s.stem}'.replace(' ', '-')
        shutil.copy(s, D / 'img' / f'{n}.png'); tw, th = thumb(s, D / 't' / f'{n}.jpg', w)
        return (f'<figure class="{cls}"><a href="img/{n}.png" target="_blank" rel="noopener"><img src="t/{n}.jpg" width="{w}" height="{round(th * w / tw)}" loading="lazy" alt="{html.escape(label)}"></a>'
                f'<figcaption><b>{html.escape(label)}</b><span>{tw}×{th}</span></figcaption></figure>')

    icon_fig = (f'<figure class="ico"><a href="icono-512.png" target="_blank" rel="noopener"><img src="icono-512.png" width="230" height="230" alt="Icono"></a>'
                f'<figcaption><b>{"Icono principal" if l == "es" else "Main icon"}</b><span>512×512</span></figcaption></figure>')
    feat_fig = fig_img(feat, 'h', 'Gráfico destacado' if l == 'es' else 'Feature graphic', 900)
    vid_fig = ''
    if vsrc.is_file():
        shutil.copy(vsrc, D / 'vid' / vsrc.name); poster = D / 't' / f'{vsrc.stem}-poster.jpg'
        subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-ss', '8', '-i', str(vsrc), '-frames:v', '1', '-vf', 'scale=960:-1', str(poster)], check=False)
        vid_fig = (f'<figure class="video"><video controls preload="none" playsinline poster="t/{poster.name}"><source src="vid/{vsrc.name}" type="video/mp4"></video>'
                   f'<figcaption><b>{"Vídeo promocional" if l == "es" else "Promo video"}</b><span>1920×1080 · 30 s · {vsrc.stat().st_size / 1e6:.1f} MB</span></figcaption></figure>')
    cap_figs = ''.join(fig_img(p, 'v', NOMBRES.get(p.stem.split('-', 1)[1], (p.stem, p.stem))[0 if l == 'es' else 1], 520) for p in caps)
    zname = f'RaspiGames-{"castellano" if l == "es" else "english"}.zip'
    with zipfile.ZipFile(D / 'zip' / zname, 'w', zipfile.ZIP_STORED) as z:
        for arc, s in files.items(): z.write(s, arc)
    zmb = (D / 'zip' / zname).stat().st_size / 1e6
    nota = ('Las pantallas de la app son capturas reales de la interfaz con una biblioteca de demostración (equipos ficticios; arte de Steam de juegos conocidos; carátulas retro dibujadas). El streaming nativo no se puede capturar en la Pi. '
            'Las capturas y el vídeo en inglés enseñan la interfaz real de la app en inglés (la app está en español e inglés).') if l == 'es' else \
           ('App screens are real captures of the interface with a demo library (fictional computers, Steam artwork of well-known games, drawn retro covers). Native streaming can\'t be captured on the Pi. The screenshots and the video show the real interface in English (the app is available in Spanish and English).')
    secs.append(
        f'<section id="{l}"><h2>{L["titulo"]}</h2><p class="sub">{L["sub"]}</p>'
        + (PC_BLOCK if l == 'es' else '') +
        f'<div class="btns"><a class="btn main" href="zip/{zname}" download>{"Descargar todo" if l == "es" else "Download everything"} (ZIP, {zmb:.0f} MB)</a>'
        f'<a class="btn" href="FICHA.txt" target="_blank" rel="noopener">{"Textos de la ficha (es y en)" if l == "es" else "Listing texts (es & en)"}</a></div>'
        f'<h3>{"Icono y gráfico destacado" if l == "es" else "Icon & feature graphic"}</h3><div class="row">{icon_fig}{feat_fig}</div><p class="nota">{html.escape(nota)}</p>'
        f'<h3>{"Vídeo" if l == "es" else "Video"}</h3><div style="max-width:760px">{vid_fig or "<p class=nota>Pendiente.</p>"}</div>'
        f'<h3>{"Capturas de teléfono (1080×1920)" if l == "es" else "Phone screenshots (1080×1920)"}</h3><div class="grid">{cap_figs}</div></section>')
    nav.append(f'<a href="#{l}">{L["titulo"]}</a>')

body = (f'<header><a class="back" href="../">← Tienda</a><div class="hd"><img src="icono-512.png" alt=""><div><h1>RaspiGames</h1>'
        f'<p class="lema">Tus juegos de Sunshine y Wolf, en cualquier pantalla</p></div></div><nav>{"".join(nav)}</nav></header><main>{iconos}{"".join(secs)}'
        f'<p class="nota" style="margin-top:26px">Código fuente (GPLv3): <a href="https://github.com/davidsmh23/raspigames" target="_blank" rel="noopener">github.com/davidsmh23/raspigames</a> · '
        f'Web: <a href="https://davidsmh.es/raspigames/" target="_blank" rel="noopener">davidsmh.es/raspigames</a> · <a href="FICHA.txt" target="_blank" rel="noopener">Textos de la ficha</a></p></main>'
        f'<footer>Página privada (solo VPN/LAN + Pocket ID) · generada con <code>play-store/tools/build-store-page.py</code> (repo raspigames)</footer>')
old.write_text(page('RaspiGames · ficha de Play', body), encoding='utf-8')
shutil.copy(icon, TIENDA / 'raspigames-icono.png')

# tarjeta de la portada de la tienda
idx = TIENDA / 'index.html'; ibak = TIENDA / 'index.html.bak-20261213'
if not ibak.exists(): shutil.copy(idx, ibak)
t = ibak.read_text(encoding='utf-8')
card = re.search(r'<div class="card"><img src="raspigames/icono-512.png".*?</div></div>', t, re.S).group(0)
nueva = ('<div class="card"><img src="raspigames-icono.png" alt=""><h2>RaspiGames</h2><p class="sub">Tus juegos de Sunshine y Wolf, en cualquier pantalla</p>'
         '<div class="btns"><a class="btn main" href="raspigames/#es">Castellano</a><a class="btn main" href="raspigames/#en">English</a><a class="btn" href="raspigames/">Ver todo</a><a class="btn" href="raspigames/#iconos">Icono elegido</a></div></div>')
idx.write_text(t.replace(card, nueva), encoding='utf-8')
print('tienda-apps/raspigames: ok')
