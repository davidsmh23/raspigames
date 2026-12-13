# Servir RaspiGames desde tu servidor (como RaspiMovie)

La APK se compila en GitHub Actions y queda en una Release **privada** de `davidsmh23/raspigames`. Para que el móvil la
descargue y **se actualice desde dentro de la app** (igual que RaspiMovie) hay que añadir RaspiGames al servidor de la
suite (`~/docker/vinilo`, imagen `ghcr.io/davidsmh23/raspimusic`) y al script que trae las APK.

**Aún no aplicado.** Son dos cambios pequeños, ya probados sobre copias (`py_compile` y `bash -n`):

| Parche | Dónde | Qué hace |
|---|---|---|
| [`servidor/main.py.patch`](servidor/main.py.patch) | repo `raspi-apps`, `apps/raspimusic/server/app/main.py` | `/app/raspigames.json` (público, solo la versión), `/app/RaspiGames.apk` (tras Pocket ID) y `app=raspigames` en el `handoff` (login en Chrome, paquete fijado `es.davidsmh.raspigames`) |
| [`servidor/raspimusic_apk_sync.sh.patch`](servidor/raspimusic_apk_sync.sh.patch) | `~/scripts/raspimusic_apk_sync.sh` (cron, cada 15 min) | trae la última Release `raspigames-v*` de `davidsmh23/raspigames` a `vinilo/data/apk/raspigames/` |

## Aplicar

```bash
# 1) servidor: commit en raspi-apps → su CI construye la imagen → Watchtower la despliega (06:45) o `docker compose pull vinilo && docker compose up -d vinilo`
cd ~/docker/raspi-apps && patch -p1 < ~/docker/raspigames/docs/servidor/main.py.patch
git add -A && git commit -m "Servidor: rutas y handoff de RaspiGames" && git push

# 2) script de sincronización
cd ~ && patch -p1 --dry-run < ~/docker/raspigames/docs/servidor/raspimusic_apk_sync.sh.patch && patch -p1 < ~/docker/raspigames/docs/servidor/raspimusic_apk_sync.sh.patch
~/scripts/raspimusic_apk_sync.sh      # primera pasada a mano
```

Comprobación: `curl -s https://raspimusic.davidsmh.es/app/raspigames.json` → `{"url":"/app/RaspiGames.apk","version":"0.1.0"}`.
La APK está tras Pocket ID: la primera vez la app abre Chrome para iniciar sesión y vuelve sola (`AppLogin`).

## Notas
- El script ya tratará a RaspiGames sin AAB (no va a Google Play): el parche protege el caso `aab=""` (con la cadena vacía,
  `[ -s "$tmp/" ]` sería verdadero porque es un directorio).
- Un fallo al traer RaspiGames no afecta a RaspiMusic ni a RaspiMovie (`|| true`).
- Opcional: añadir RaspiGames al mapa del admin-panel (`admin-panel/app/services.yaml`, junto a RaspiMovie).
