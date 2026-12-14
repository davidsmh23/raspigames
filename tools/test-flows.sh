#!/usr/bin/env bash
# Prueba de flujos de la interfaz en Chromium sin cabeza contra el puente nativo simulado.  tools/test-flows.sh
set -euo pipefail
cd "$(dirname "$0")/preview"; PORT=$((30000 + RANDOM % 20000))
python3 server.py "$PORT" & SP=$!; trap 'kill $SP 2>/dev/null' EXIT; sleep 0.8
OUT=$(chromium --headless=new --no-sandbox --disable-gpu --force-prefers-reduced-motion --host-resolver-rules="MAP *.steamgriddb.com ~NOTFOUND" --window-size=412,915 --virtual-time-budget=60000 --dump-dom "http://127.0.0.1:$PORT/?flows&lang=es#/home" 2>/dev/null)
RES=$(printf '%s' "$OUT" | grep -o 'data-res="[^"]*"' | sed 's/^data-res="//; s/"$//; s/&quot;/"/g; s/&amp;/\&/g; s/&lt;/</g; s/&gt;/>/g' || true)
[ -n "$RES" ] || { echo "sin resultado (¿no terminó la prueba?)"; exit 2; }
python3 -c "import json,sys; r=json.loads(sys.argv[1]); print('\n'.join(r)); bad=[x for x in r if x.startswith('FAIL')]; print(f'\n{len(r)-len(bad)}/{len(r)} correctas'); sys.exit(1 if bad else 0)" "$RES"
