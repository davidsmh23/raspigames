# Servir RaspiGames desde davidsmh.es

Igual que la app de davidsmh.es: `web-react` sirve la APK **solo al administrador** (a cualquier otro le responde 404, sin pistas)
y la app se actualiza desde dentro, con el login de Pocket ID en Chrome (PKCE) y verificando que la APK nueva esté firmada con la misma clave.

| Ruta en davidsmh.es | Qué es |
|---|---|
| `/app/raspigames.json` | `{"version": "0.1.1"}` (solo admin) |
| `/app/RaspiGames.apk` | la APK (solo admin) |
| `/app/handoff?app=raspigames&c=…` | login de la app: vuelve con `raspigames://auth?code=…` (paquete fijado `es.davidsmh.raspigames`) |
| `/app/redeem` | el mismo de siempre |

Los ficheros los deja `raspigames_apk_sync.sh` en `~/docker/react/modelo-moderno/data/apk/raspigames/` (el contenedor
`react_frontend_v2` monta `data/` como `/app/data/`, así que no hay que tocar el compose).

## Estado: **aplicado el 2026-12-13** (web-react diseno-v2, imagen desplegada, script y cron instalados)

Probado sobre copias, sin tocar producción:
- `app-apk.mjs` con un stub de `auth-oidc.mjs`: 14 comprobaciones de regresión de DavidSMH (idénticas antes y después) + 13 nuevas de RaspiGames
  (acceso solo admin, handoff, canje PKCE, `?app=__proto__` o desconocida → app por defecto, sin fichero → 404).
- `raspigames_apk_sync.sh` en un directorio temporal: descarga, es idempotente, no deja residuos y no falla si GitHub no responde.

### 1) Servidor (repo `web-react`, rama `diseno-v2`) — [`servidor/app-apk.mjs.patch`](servidor/app-apk.mjs.patch)

```bash
cd ~/docker/react-v2 && patch -p1 --dry-run < ~/docker/raspigames/docs/servidor/app-apk.mjs.patch && patch -p1 < ~/docker/raspigames/docs/servidor/app-apk.mjs.patch
git add modelo-moderno/app-apk.mjs && git commit -m "app-apk: servir RaspiGames (handoff ?app=raspigames, /app/raspigames.json y /app/RaspiGames.apk, solo admin)" && git push
# GitHub Actions compila la imagen (imagen-web.yml) y el contenedor se actualiza (Watchtower o `docker compose pull react_frontend_v2 && docker compose up -d react_frontend_v2`)
```

### 2) Sincronización — [`servidor/raspigames_apk_sync.sh`](servidor/raspigames_apk_sync.sh)

```bash
install -m 755 ~/docker/raspigames/docs/servidor/raspigames_apk_sync.sh ~/scripts/raspigames_apk_sync.sh
( crontab -l; echo '3-59/15 * * * * /home/cuphead/scripts/raspigames_apk_sync.sh >> /home/cuphead/scripts/logs/raspigames_apk_sync.log 2>&1' ) | crontab -
~/scripts/raspigames_apk_sync.sh   # primera pasada a mano
```

### Comprobar
Con sesión de administrador en davidsmh.es (Chrome): `https://davidsmh.es/app/raspigames.json` y `https://davidsmh.es/app/RaspiGames.apk`.
Sin sesión debe dar 404. En la app: Ajustes → «Buscar actualizaciones».

## Opcional
Añadir RaspiGames al mapa del admin-panel (`admin-panel/app/services.yaml`, en `apk:` de la entrada de davidsmh.es).
