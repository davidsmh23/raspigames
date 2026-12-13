#!/bin/bash
# Capturas de la ficha: 1080x1920 sin transparencia (python3 gen.py && ./render.sh) → ../out/capturas/ (es) y ../out/capturas/en/ (en).
# Antes: las pantallas reales (../out/screens/, con tools/screens.js) y el icono (../out/graficos/icono-512.png).
set -e; cd "$(dirname "$0")"; python3 gen.py; mkdir -p ../out/capturas/en
cd src
for f in [0-9]-*.html en-[0-9]-*.html; do n=${f%.html}; n=${n/en-/en\/}
  chromium --headless --no-sandbox --disable-gpu --hide-scrollbars --allow-file-access-from-files --force-device-scale-factor=1 --window-size=1080,1920 --virtual-time-budget=4000 --screenshot="$PWD/../../out/capturas/$n.png" "file://$PWD/$f" 2>/dev/null
  python3 -c "from PIL import Image; im=Image.open('$PWD/../../out/capturas/$n.png').convert('RGB'); assert im.size==(1080,1920), im.size; im.save('$PWD/../../out/capturas/$n.png')"
done
echo "listas: ../out/capturas/*.png y ../out/capturas/en/*.png"
