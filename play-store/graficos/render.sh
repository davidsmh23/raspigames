#!/bin/bash
# Gráfico destacado 1024x500 (PNG sin transparencia, como pide Play): python3 gen.py y se renderiza a 2x y se reduce.
# Salida: ../out/graficos/grafico-destacado-es.png y -en.png (el icono 512 ya está en ../out/graficos/icono-512.png)
set -e; cd "$(dirname "$0")"; python3 gen.py; mkdir -p ../out/graficos; cd src
for L in es en; do
  chromium --headless --no-sandbox --disable-gpu --hide-scrollbars --allow-file-access-from-files --force-device-scale-factor=2 --window-size=1024,500 --virtual-time-budget=4000 --screenshot="$PWD/g-$L@2x.png" "file://$PWD/grafico-$L.html" 2>/dev/null
  python3 -c "from PIL import Image; im=Image.open('$PWD/g-$L@2x.png').convert('RGB').resize((1024,500),Image.LANCZOS); im.save('$PWD/../../out/graficos/grafico-destacado-$L.png')"
  rm -f "g-$L@2x.png"
done
ls ../../out/graficos
