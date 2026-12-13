#!/bin/bash
# Trae la última RaspiGames.apk de las Releases del repo PRIVADO davidsmh23/raspigames y la deja donde la sirve davidsmh.es
# (/app/RaspiGames.apk y /app/raspigames.json, solo con sesión de administrador; app-apk.mjs de web-react). Cron cada 15 min.
# Mismo método que davidsmh_apk_sync.sh. Usa el gh ya autenticado de cuphead. 2026-12-13
set -uo pipefail
REPO=davidsmh23/raspigames
DIR=${RASPIGAMES_APK_DIR:-/home/cuphead/docker/react/modelo-moderno/data/apk/raspigames}   # el contenedor lo ve como /app/data/apk/raspigames
mkdir -p "$DIR"
# la Release más reciente (no borrador) cuyo tag empieza por raspigames-v
tag=$(gh release list --repo "$REPO" --exclude-drafts -L 20 --json tagName,publishedAt \
  -q '[.[] | select(.tagName | startswith("raspigames-v"))] | sort_by(.publishedAt) | last | .tagName // empty' 2>/dev/null) || true
[ -n "$tag" ] || { echo "$(date '+%F %T') no se pudo consultar GitHub (o aún no hay versiones)" >&2; exit 0; }
ver=${tag#raspigames-v}
cur=$(python3 -c "import json,sys;print(json.load(open(sys.argv[1]))['version'])" "$DIR/latest.json" 2>/dev/null || true)
[ "$ver" = "$cur" ] && [ -s "$DIR/RaspiGames.apk" ] && exit 0
tmp=$(mktemp -d "$DIR/.dl.XXXX")
trap 'rm -rf "$tmp"' EXIT
if ! gh release download "$tag" --repo "$REPO" --pattern 'RaspiGames.apk' --dir "$tmp" >/dev/null 2>&1 || [ ! -s "$tmp/RaspiGames.apk" ]; then
  echo "$(date '+%F %T') APK vacía o fallo al descargar $tag" >&2; exit 1
fi
mv -f "$tmp/RaspiGames.apk" "$DIR/RaspiGames.apk"
printf '{"version": "%s"}\n' "$ver" > "$DIR/latest.json.tmp" && mv -f "$DIR/latest.json.tmp" "$DIR/latest.json"
echo "$(date '+%F %T') RaspiGames $ver descargada"
