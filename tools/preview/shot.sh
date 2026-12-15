#!/usr/bin/env bash
# Captura de una pantalla de la interfaz con Chromium sin cabeza:  tools/preview/shot.sh '#/home' salida.png [ancho alto] [?consulta]
set -euo pipefail
HASH="${1:-#/home}"; OUT="${2:-shot.png}"; W="${3:-412}"; HGT="${4:-915}"; Q="${5:-}"
PORT=$((20000 + RANDOM % 20000)); cd "$(dirname "$0")"
python3 server.py "$PORT" & SP=$!; trap 'kill $SP 2>/dev/null' EXIT; sleep 0.6
chromium --headless=new --no-sandbox --disable-gpu --hide-scrollbars --force-device-scale-factor=${DSF:-2} --window-size="$W,$HGT" \
  ${NOREDUCE:+} --force-prefers-reduced-motion --virtual-time-budget="${BUDGET:-20000}" --screenshot="$OUT" "http://127.0.0.1:$PORT/${Q}${HASH}" >/dev/null 2>&1
echo "$OUT"
