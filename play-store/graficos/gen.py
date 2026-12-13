# Gráfico destacado (1024x500) de RaspiGames en español (src/grafico-es.html) e inglés (src/grafico-en.html), con el estilo de los de RaspiMusic y
# RaspiMovie: vidrio líquido, manchas de color, Inter y una tarjeta de cristal inclinada. Arte de Steam de la biblioteca de demostración (out/demo-art).
# Uso: python3 gen.py && ./render.sh
import os
HERE = os.path.dirname(os.path.abspath(__file__))
ICON = '../../out/graficos/icono-512.png'
FONT = '../../../app/src/main/assets/static/fonts/inter-latin.woff2'
ART = '../../out/demo-art'
T = {
 'es': dict(sub='Los juegos de tu PC,<br>en tu móvil. Sin anuncios.', chip='Sunshine y Wolf', game='Hades', meta='2020 · Acción, Rol · ★ 9,3', play='Jugar', day='Juego del día', plat='PC · Torre-Salón'),
 'en': dict(sub='The games on your PC,<br>on your phone. No ads.', chip='Sunshine & Wolf', game='Hades', meta='2020 · Action, RPG · ★ 9.3', play='Play', day='Game of the day', plat='PC · Torre-Salón'),
}
CSS = """
@font-face { font-family: Inter; src: url(%s) format('woff2'); font-weight: 100 900; }
* { box-sizing: border-box; margin: 0; padding: 0; }
html, body { width: 1024px; height: 500px; overflow: hidden; }
body { font-family: Inter, system-ui, sans-serif; -webkit-font-smoothing: antialiased; position: relative; color: #fff; background: #08091a; }
.abs { position: absolute; } .blob { border-radius: 50%%; filter: blur(70px); }
.glass { background: linear-gradient(160deg, rgba(255,255,255,.30), rgba(255,255,255,.08) 45%%, rgba(255,255,255,.14)); backdrop-filter: blur(26px) saturate(180%%);
  box-shadow: inset 0 1.5px 0 rgba(255,255,255,.7), inset 0 -1px 0 rgba(255,255,255,.14), inset 1px 0 0 rgba(255,255,255,.26), 0 24px 60px rgba(0,0,20,.45); border: 1px solid rgba(255,255,255,.26); }
.glass.dark { background: linear-gradient(160deg, rgba(40,34,66,.7), rgba(16,14,32,.62)); border-color: rgba(255,255,255,.18); box-shadow: inset 0 1.5px 0 rgba(255,255,255,.3), 0 24px 60px rgba(0,0,0,.5); }
h1 { font-weight: 800; letter-spacing: -.045em; line-height: .95; font-size: 76px; }
h1 em { font-style: normal; background: linear-gradient(95deg, #ff8ab8 5%%, #ff9a6b 32%%, #ffb05c 55%%, #b79cff 80%%, #7fb8ff 100%%); -webkit-background-clip: text; color: transparent; }
.sub { font-weight: 500; letter-spacing: -.01em; opacity: .92; font-size: 30px; line-height: 1.2; }
.logo { width: 76px; height: 76px; border-radius: 18px; box-shadow: 0 8px 24px rgba(0,0,30,.45); display: block; }
.pill { border-radius: 99px; padding: 12px 24px 12px 14px; display: flex; gap: 12px; align-items: center; font-weight: 700; font-size: 18px; white-space: nowrap; }
.pill .dot { width: 38px; height: 38px; border-radius: 50%%; background: #fff; color: #e0364c; display: grid; place-items: center; }
.pill svg { width: 22px; height: 22px; fill: none; stroke: currentColor; stroke-width: 2.1; stroke-linecap: round; stroke-linejoin: round; }
.card { left: 548px; top: 40px; width: 424px; border-radius: 40px; padding: 16px 16px 18px; transform: rotate(-4deg); }
.still { position: relative; width: 100%%; height: 204px; border-radius: 26px; overflow: hidden; background: #000; }
.still img.h { width: 100%%; height: 100%%; object-fit: cover; display: block; } .still img.l { position: absolute; left: 50%%; bottom: 20px; width: 62%%; transform: translateX(-50%%); filter: drop-shadow(0 6px 14px rgba(0,0,0,.6)); }
.still:after { content: ''; position: absolute; inset: 0; background: linear-gradient(180deg, transparent 50%%, rgba(0,0,0,.5)); }
.eb { font-size: 14px; font-weight: 800; letter-spacing: .12em; text-transform: uppercase; color: #ff9a6b; margin-top: 14px; }
.t { font-size: 27px; font-weight: 800; letter-spacing: -.03em; margin-top: 2px; } .a { font-size: 17px; opacity: .8; margin-top: 2px; }
.btn { display: inline-flex; align-items: center; gap: 8px; margin-top: 12px; padding: 11px 26px 11px 20px; border-radius: 99px; font-weight: 700; font-size: 20px; background: linear-gradient(120deg, #ff3d8a, #ff8a3d); box-shadow: 0 8px 22px rgba(255,61,138,.45); }
.btn svg { width: 20px; height: 20px; fill: #fff; }
.po { border-radius: 12px; overflow: hidden; box-shadow: 0 18px 40px rgba(0,0,20,.6), 0 0 0 1px rgba(255,255,255,.14); } .po img { width: 100%%; height: 100%%; object-fit: cover; display: block; }
""" % FONT
for L, t in T.items():
    html = f'''<!doctype html><html lang="{L}"><meta charset="utf-8"><style>{CSS}</style><body>
<div class="abs blob" style="left:-120px;top:-100px;width:560px;height:520px;background:#ff3d8a;opacity:.85"></div>
<div class="abs blob" style="left:60px;top:260px;width:460px;height:380px;background:#ff8a3d;opacity:.75"></div>
<div class="abs blob" style="left:620px;top:-120px;width:520px;height:420px;background:#4f8cff;opacity:.6"></div>
<div class="abs blob" style="left:700px;top:300px;width:520px;height:400px;background:#8b6cff;opacity:.75"></div>
<div class="abs" style="left:72px;top:68px"><img class="logo" src="{ICON}"></div>
<div class="abs" style="left:72px;top:170px"><h1>Raspi<em>Games</em></h1><p class="sub" style="margin-top:18px">{t['sub']}</p></div>
<div class="abs glass dark pill" style="left:72px;top:396px;border-radius:99px"><span class="dot"><svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/></svg></span>{t['chip']}</div>
<div class="abs po" style="left:900px;top:318px;width:92px;height:138px;transform:rotate(10deg);z-index:3"><img src="{ART}/413150/library_600x900.jpg"></div>
<div class="abs glass card"><div class="still"><img class="h" src="{ART}/1145360/library_hero.jpg"><img class="l" src="{ART}/1145360/logo.png"></div>
<div class="eb">{t['day']}</div><div class="t">{t['game']}</div><div class="a">{t['meta']}</div>
<div class="btn"><svg viewBox="0 0 24 24"><path d="M8 5.6v12.8c0 .8.9 1.3 1.6.9l10-6.4c.6-.4.6-1.4 0-1.8l-10-6.4C8.9 4.3 8 4.8 8 5.6z"/></svg>{t['play']}</div></div>
</body>'''
    open(os.path.join(HERE, 'src', f'grafico-{L}.html'), 'w', encoding='utf-8').write(html)
print('ok')
