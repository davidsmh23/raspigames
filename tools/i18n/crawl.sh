#!/usr/bin/env bash
# Textos que siguen en español en la interfaz en inglés (recorre pantallas y hojas con la biblioteca de demostración).  tools/i18n/crawl.sh [en|es]
set -uo pipefail
LANGX="${1:-en}"; cd "$(dirname "$0")/../preview"
PORT=$((30000 + RANDOM % 20000)); python3 server.py "$PORT" & SP=$!; trap 'kill $SP 2>/dev/null' EXIT; sleep 0.8
ENC=$(python3 -c "import urllib.parse,sys;print(urllib.parse.quote(open(sys.argv[1]).read()))" ../i18n/crawl.js)
timeout 150 chromium --headless=new --no-sandbox --disable-gpu --force-prefers-reduced-motion --host-resolver-rules="MAP *.steamgriddb.com ~NOTFOUND" --window-size=412,915 --virtual-time-budget=60000 --dump-dom "http://127.0.0.1:$PORT/?demo&lang=$LANGX&do=$ENC#/home" 2>/dev/null \
 | grep -o 'data-dbg="[^"]*"' | sed 's/^data-dbg="//; s/"$//; s/&quot;/"/g; s/&amp;/\&/g; s/&lt;/</g; s/&gt;/>/g' \
 | python3 -c "import sys,json; d=json.loads(sys.stdin.read() or '[]'); print(len(d),'textos sin traducir'); [print(f'{t!r}   ← {w}') for t,w in d]"
