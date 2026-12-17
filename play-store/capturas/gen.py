# Genera las 8 capturas verticales de la ficha de Play (1080x1920) de RaspiGames, en español e inglés, con el mismo estilo que las de RaspiMusic y
# RaspiMovie: fondo de vidrio líquido (manchas de color difuminadas), titular enorme con una palabra en degradado, móvil Android genérico con la captura
# real de la app y fichas de cristal con icono. Identidad RaspiGames: magenta/naranja del icono + azul/violeta de la app sobre fondo oscuro.
# Uso: python3 gen.py && ./render.sh      (las pantallas reales salen de tools/screens.js → ../out/screens/; el icono, de ../out/graficos/)
import os
ICON = '../../out/graficos/icono-512.png'          # relativo a src/
FONT = '../../../app/src/main/assets/static/fonts/inter-latin.woff2'
HERE = os.path.dirname(os.path.abspath(__file__))
CSS = """
@font-face { font-family: Inter; src: url(%s) format('woff2'); font-weight: 100 900; }
* { margin: 0; padding: 0; box-sizing: border-box; }
html, body { width: 1080px; height: 1920px; overflow: hidden; }
body { position: relative; font-family: Inter, sans-serif; color: #fff; -webkit-font-smoothing: antialiased; background: var(--bg); }
.abs { position: absolute; }
.blob { border-radius: 50%%; filter: blur(120px); }
.eye { display: flex; align-items: center; justify-content: center; gap: 14px; font-size: 34px; font-weight: 700; letter-spacing: -.01em; opacity: .95; }
.eye img { width: 56px; height: 56px; border-radius: 14px; }
h1 { font-size: 112px; font-weight: 800; letter-spacing: -.05em; line-height: .98; text-align: center; margin-top: 30px; }
h1 em { font-style: normal; background: linear-gradient(95deg, #ff8ab8 5%%, #ff9a6b 32%%, #ffb05c 55%%, #b79cff 80%%, #7fb8ff 100%%); -webkit-background-clip: text; color: transparent; }
.sub { font-size: 38px; font-weight: 500; text-align: center; margin: 26px auto 0; max-width: 880px; line-height: 1.28; opacity: .88; letter-spacing: -.01em; text-wrap: balance; }
.phone { width: 760px; border-radius: 86px; padding: 16px; background: linear-gradient(150deg, #3a3640, #0c0b0e 40%%, #26232a);
  box-shadow: inset 0 0 0 2px rgba(255,255,255,.18), 0 60px 120px rgba(0,0,10,.6), 0 0 0 1px rgba(0,0,0,.6); }
.phone .scr { border-radius: 70px; overflow: hidden; position: relative; background: #000; }
.phone .scr img { width: 100%%; display: block; }
.sb { position: absolute; left: 0; right: 0; top: 0; height: 58px; z-index: 2; display: flex; justify-content: space-between; align-items: center; padding: 8px 50px 0 56px; font-size: 25px; font-weight: 600; letter-spacing: -.01em; color: #fff; }
.sb span { display: flex; gap: 10px; align-items: center; } .sb svg { height: 22px; width: auto; fill: #fff; }
.phone .scr::after { content: ''; position: absolute; left: 50%%; top: 22px; width: 30px; height: 30px; margin-left: -15px; border-radius: 50%%; background: #050505; box-shadow: inset 0 0 0 4px #15141a; }
.glass { background: linear-gradient(160deg, rgba(255,255,255,.34), rgba(255,255,255,.1) 50%%, rgba(255,255,255,.18));
  backdrop-filter: blur(30px) saturate(180%%); border: 1.5px solid rgba(255,255,255,.36);
  box-shadow: inset 0 2px 0 rgba(255,255,255,.7), 0 30px 70px rgba(0,0,20,.4); }
.chip.glass { background: linear-gradient(160deg, rgba(40,32,62,.72), rgba(14,12,28,.66)); border-color: rgba(255,255,255,.26);
  box-shadow: inset 0 2px 0 rgba(255,255,255,.32), 0 30px 70px rgba(0,0,20,.55); }
.chip { z-index: 5; border-radius: 999px; padding: 22px 34px 22px 24px; display: flex; align-items: center; gap: 18px; font-size: 34px; font-weight: 700; letter-spacing: -.02em; white-space: nowrap; }
.chip .ic { width: 60px; height: 60px; border-radius: 50%%; display: grid; place-items: center; background: #fff; color: var(--tint); flex: none; }
.chip .ic svg { width: 32px; height: 32px; fill: none; stroke: currentColor; stroke-width: 2.1; stroke-linecap: round; stroke-linejoin: round; }
.chip .ic svg.f { fill: currentColor; stroke: none; }
.mon { z-index: 1; }
.mon .bz { padding: 14px; border-radius: 26px; background: linear-gradient(160deg, #34313a, #0d0c10 45%%, #222027); box-shadow: inset 0 0 0 2px rgba(255,255,255,.16), 0 60px 120px rgba(0,0,10,.6); }
.mon .bz img { display: block; width: 100%%; border-radius: 12px; }
.mon .neck { width: 150px; height: 70px; margin: 0 auto; background: linear-gradient(180deg, #1b1a20, #2c2a31); }
.mon .foot { width: 360px; height: 22px; margin: 0 auto; border-radius: 14px 14px 8px 8px; background: linear-gradient(180deg, #3a3740, #19181d); box-shadow: 0 20px 40px rgba(0,0,0,.5); }
.chip small { display: block; font-size: 25px; font-weight: 500; opacity: .85; margin-top: 2px; }
""" % FONT
IC = {   # iconos de trazo 24×24
 'dice': '<rect x="3.5" y="3.5" width="17" height="17" rx="4"/><circle cx="8.5" cy="8.5" r="1.3" fill="currentColor"/><circle cx="15.5" cy="15.5" r="1.3" fill="currentColor"/><circle cx="12" cy="12" r="1.3" fill="currentColor"/><circle cx="15.5" cy="8.5" r="1.3" fill="currentColor"/><circle cx="8.5" cy="15.5" r="1.3" fill="currentColor"/>',
 'star': '<path d="m12 3.5 2.6 5.4 5.9.8-4.3 4.1 1 5.9L12 16.9l-5.2 2.8 1-5.9-4.3-4.1 5.9-.8z"/>',
 'palette': '<path d="M12 3.5a8.5 8.5 0 1 0 0 17c1.2 0 1.9-1 1.5-2-.4-1.1.3-2.2 1.5-2.2H17a3.5 3.5 0 0 0 3.5-3.5C20.5 7.2 16.7 3.5 12 3.5z"/>',
 'noad': '<circle cx="12" cy="12" r="9"/><path d="m5.6 5.6 12.8 12.8"/>',
 'code': '<path d="m8 7-5 5 5 5M16 7l5 5-5 5M14 4l-4 16"/>',
 'monitor': '<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/>',
 'power': '<path d="M12 3v8"/><path d="M6.4 6.6a8 8 0 1 0 11.2 0"/>',
 'grid': '<rect x="4" y="4" width="6.5" height="6.5" rx="1.5"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.5"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.5"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.5"/>',
 'layers': '<path d="m12 3 9 5-9 5-9-5z"/><path d="m3 13 9 5 9-5"/>',
 'sliders': '<path d="M4 7h10M18 7h2M4 17h2M10 17h10"/><circle cx="16" cy="7" r="2"/><circle cx="8" cy="17" r="2"/>',
 'controller': '<path d="M7 8h10a4 4 0 0 1 4 4.3l-.5 4a2.5 2.5 0 0 1-4.3 1.4L14.5 16h-5l-1.7 1.7a2.5 2.5 0 0 1-4.3-1.4l-.5-4A4 4 0 0 1 7 8z"/><path d="M8 11v3M6.5 12.5h3"/><circle cx="15" cy="11.5" r=".8" fill="currentColor"/><circle cx="17" cy="13" r=".8" fill="currentColor"/>',
 'play': '<path d="M8 5.6v12.8c0 .8.9 1.3 1.6.9l10-6.4c.6-.4.6-1.4 0-1.8l-10-6.4C8.9 4.3 8 4.8 8 5.6z"/>',
}
FILLED = {'play'}
T = {   # textos: clave → (es, en)
 'tag': ('Los juegos de tu PC,<br>en tu móvil.', 'The games on your PC,<br>on your phone.'),
 'p-sub': ('Streaming con Sunshine y Wolf.<br><b>Sin anuncios. Código abierto.</b>', 'Streaming with Sunshine and Wolf.<br><b>No ads. Open source.</b>'),
 'p-chip': ('Sin anuncios', 'No ads'), 'p-chip2': ('ni cuentas, ni rastreo', 'no accounts, no tracking'),
 'p-chip3': ('Código abierto', 'Open source'), 'p-chip3s': ('software libre GPLv3', 'free software, GPLv3'),
 'i-eye': ('Inicio', 'Home'), 'i-h': ('Tu biblioteca,<br><em>cada día.</em>', 'Your library,<br><em>every day.</em>'),
 'i-sub': ('«Juego del día», seguir jugando y propuestas para esta noche.', '"Game of the day", keep playing and picks for tonight.'),
 'i-chip': ('Juego del día', 'Game of the day'), 'i-chips': ('uno distinto cada día', 'a new one every day'),
 'f-eye': ('Ficha del juego', 'Game page'), 'f-h': ('Cada juego,<br><em>con su póster.</em>', 'Every game,<br><em>with its poster.</em>'),
 'f-sub': ('Logo, descripción, datos y capturas. Con los colores de su carátula.', 'Logo, description, details and screenshots. In the colours of its cover.'),
 'f-chip': ('Steam y Wikipedia', 'Steam & Wikipedia'), 'f-chips': ('solo envía el título', 'only the title is sent'),
 'r-eye': ('Ruleta', 'Roulette'), 'r-h': ('¿A qué<br><em>jugamos?</em>', 'What shall<br><em>we play?</em>'),
 'r-sub': ('Gira la ruleta y deja que elija por ti.', 'Spin the wheel and let it choose for you.'),
 'r-chip': ('Con filtros', 'With filters'), 'r-chips': ('PC, consolas, sin jugar…', 'PC, consoles, unplayed…'),
 'c-eye': ('Colecciones', 'Collections'), 'c-h': ('Ordenada<br><em>por consola.</em>', 'Sorted<br><em>by console.</em>'),
 'c-sub': ('Cada consola con su logo y su color. Y tus propias colecciones.', 'Each console with its logo and colour. And your own collections.'),
 'c-chip': ('Se ordena sola', 'Sorts itself'), 'c-chips': ('según el título del juego', 'from the game title'),
 'k-eye': ('Colores', 'Colours'), 'k-h': ('Tu app,<br><em>a tu color.</em>', 'Your app,<br><em>your colour.</em>'),
 'k-sub': ('Nueve colores y «Según el juego»: los de la carátula del juego en marcha.', 'Nine colours and "Based on the game": those of the cover of the game you\'re playing.'),
 'k-chip': ('Según el juego', 'Based on the game'), 'k-chips': ('cambia con cada partida', 'changes with every session'),
 'w-eye': ('Widgets', 'Widgets'), 'w-h': ('En tu pantalla<br><em>de inicio.</em>', 'On your<br><em>home screen.</em>'),
 'w-sub': ('Seguir jugando, Juego del día y En juego, con las carátulas de tus juegos.', 'Keep playing, Game of the day and Now playing, with your own game covers.'),
 'w-chip': ('Tres widgets', 'Three widgets'), 'w-chips': ('a un toque de jugar', 'one tap from playing'),
 'e-eye': ('Equipos', 'Computers'), 'e-h': ('Tu PC,<br><em>donde estés.</em>', 'Your PC,<br><em>wherever you are.</em>'),
 'e-sub': ('Varios equipos por IP, emparejado con PIN y despertar los apagados.', 'Several computers by IP, PIN pairing and waking the ones that are off.'),
 'e-chip': ('Wake-on-LAN', 'Wake-on-LAN'), 'e-chips': ('despierta el PC apagado', 'wakes a sleeping PC'),
 'e-chip2': ('Streaming a tu medida', 'Streaming your way'), 'e-chip2s': ('resolución, fps, bitrate, HDR', 'resolution, fps, bitrate, HDR'),
 'pc-eye': ('Para PC', 'For PC'), 'pc-h': ('También<br><em>en tu PC.</em>', 'Also<br><em>on your PC.</em>'),
 'pc-sub': ('Windows y Linux, con la misma interfaz. Gratis en GitHub.', 'Windows and Linux, with the same interface. Free on GitHub.'),
 'pc-chip': ('Pantallas grandes', 'Big screens'), 'pc-chips': ('1440p, 4K y ultrapanorámicas', '1440p, 4K and ultrawide'),
 'pc-chip2': ('Mando o teclado', 'Controller or keyboard'), 'pc-chip2s': ('el juego, en su ventana', 'the game, in its own window'),
}
SB = ('<div class="sb"><b>22:10</b><span><svg viewBox="0 0 20 14"><rect x="0" y="9" width="3.4" height="5" rx="1"/><rect x="5.5" y="6" width="3.4" height="8" rx="1"/><rect x="11" y="3" width="3.4" height="11" rx="1"/><rect x="16.5" y="0" width="3.4" height="14" rx="1"/></svg>'
      '<svg viewBox="0 0 20 14"><path d="M10 13.2 7.6 10.6a3.4 3.4 0 0 1 4.8 0zM4.5 7.7a7.2 7.2 0 0 1 11 0l-1.5 1.6a5 5 0 0 0-8 0zM1.6 4.6a11.4 11.4 0 0 1 16.8 0L16.9 6.2a9.2 9.2 0 0 0-13.8 0z"/></svg>'
      '<svg viewBox="0 0 30 14"><rect x=".7" y=".7" width="25" height="12.6" rx="3.4" fill="none" stroke="#fff" stroke-width="1.4" opacity=".7"/><rect x="2.6" y="2.6" width="17" height="8.8" rx="2"/><rect x="27" y="4.5" width="2.4" height="5" rx="1.2" opacity=".7"/></svg></span></div>')

def build(L):
    i = 0 if L == 'es' else 1
    t = lambda k: T[k][i]
    def chip(x, y, ic, a, s='', rot=0):
        sm = f'<small>{s}</small>' if s else ''
        f = ' class="f"' if ic in FILLED else ''
        return f'<div class="abs glass chip" style="left:{x}px;top:{y}px;transform:rotate({rot}deg)"><span class="ic"><svg viewBox="0 0 24 24"{f}>{IC[ic]}</svg></span><div>{a}{sm}</div></div>'
    def phone(img, x=160, y=700, rot=0, w=760, z=1):
        return f'<div class="abs phone" style="left:{x}px;top:{y}px;width:{w}px;transform:rotate({rot}deg);z-index:{z}"><div class="scr">{SB}<img src="../../out/{"screens-en" if L == "en" else "screens"}/{img}.png"></div></div>'
    def blobs(cs):
        pos = [(-340, -300, 900, 800), (560, 240, 900, 760), (-280, 1120, 820, 820), (520, 1340, 820, 720)]
        return ''.join(f'<div class="abs blob" style="left:{x}px;top:{y}px;width:{w}px;height:{h}px;background:{c};opacity:.72"></div>' for (x, y, w, h), c in zip(pos, cs))
    def head(eye, h, sub, top=120):
        return f'<div class="abs" style="left:0;right:0;top:{top}px;z-index:3"><div class="eye"><img src="{ICON}">{eye}</div><h1>{h}</h1><p class="sub">{sub}</p></div>'
    def duo(a, b):   # dos móviles en abanico
        return phone(a, 110, 880, -8, 600, 1) + phone(b, 390, 790, 6, 600, 2)
    M, O, B, V, C = '#ff3d8a', '#ff8a3d', '#4f8cff', '#8b6cff', '#3fd0ff'
    def monitor(img, x=40, y=820, w=1000):
        return f'<div class="abs mon" style="left:{x}px;top:{y}px;width:{w}px"><div class="bz"><img src="../../out/screens-desktop/{L}-{img}.png"></div><div class="neck"></div><div class="foot"></div></div>'
    S = {
     '1-presentacion': ('#07070f', [M, B, O, V], M,
       f'''<div class="abs" style="left:0;right:0;top:150px;text-align:center;z-index:3"><img src="{ICON}" style="width:190px;height:190px;border-radius:46px;box-shadow:0 30px 70px rgba(0,0,30,.55)">
       <h1 style="margin-top:40px">Raspi<em>Games</em></h1><p class="sub">{t('tag')}<br><b style="font-size:32px;opacity:.9">{t('p-sub').split('<br>')[1].replace('<b>','').replace('</b>','')}</b></p></div>'''
       + duo('ficha-cyber', 'inicio') + chip(70, 750, 'noad', t('p-chip'), t('p-chip2'), -3) + chip(560, 1040, 'code', t('p-chip3'), t('p-chip3s'), 4)),
     '2-inicio': ('#07080f', [M, B, O, V], M,
       head(t('i-eye'), t('i-h'), t('i-sub')) + phone('inicio', 160, 760) + chip(540, 1092, 'star', t('i-chip'), t('i-chips'), 4)),
     '3-ficha': ('#07080f', [O, M, B, V], O,
       head(t('f-eye'), t('f-h'), t('f-sub')) + duo('ficha', 'ficha-detalle') + chip(50, 820, 'layers', t('f-chip'), t('f-chips'), -3)),
     '4-ruleta': ('#07080f', [B, M, C, O], B,
       head(t('r-eye'), t('r-h'), t('r-sub')) + phone('ruleta', 160, 600) + chip(30, 1480, 'dice', t('r-chip'), t('r-chips'), -4)),
     '5-colecciones': ('#07070f', [V, B, M, C], B,
       head(t('c-eye'), t('c-h'), t('c-sub')) + duo('colecciones', 'colecciones-consolas') + chip(40, 740, 'grid', t('c-chip'), t('c-chips'), -3)),
     '6-colores': ('#07070f', [M, C, O, V], M,
       head(t('k-eye'), t('k-h'), t('k-sub')) + duo('enjuego-celeste', 'colores') + chip(40, 760, 'palette', t('k-chip'), t('k-chips'), -3)),
     '7-widgets': ('#07080f', [B, O, M, V], B,
       head(t('w-eye'), t('w-h'), t('w-sub')) + duo('widgets', 'widgets-2') + chip(50, 760, 'grid', t('w-chip'), t('w-chips'), -3)),
     '9-pc': ('#07070f', [B, M, V, O], B,
       head(t('pc-eye'), t('pc-h'), t('pc-sub')) + monitor('ficha', 40, 830, 1000) + phone('inicio', 690, 1180, 5, 330, 3)
       + chip(40, 680, 'monitor', t('pc-chip'), t('pc-chips'), -3) + chip(50, 1560, 'controller', t('pc-chip2'), t('pc-chip2s'), -2)),
     '8-equipos': ('#07080f', [C, B, M, V], B,
       head(t('e-eye'), t('e-h'), t('e-sub')) + duo('streaming', 'equipos') + chip(40, 720, 'power', t('e-chip'), t('e-chips'), -3) + chip(500, 640, 'sliders', t('e-chip2'), t('e-chip2s'), 3)),
    }
    for name, (bg, cs, tint, body) in S.items():
        open(os.path.join(HERE, 'src', f'{"en-" if L == "en" else ""}{name}.html'), 'w', encoding='utf-8').write(
            f'<!doctype html><html lang="{L}"><meta charset="utf-8"><style>{CSS}</style><body style="--bg:{bg};--tint:{tint}">{blobs(cs)}{body}</body></html>')

for L in ('es', 'en'):
    build(L)
print('ok')
