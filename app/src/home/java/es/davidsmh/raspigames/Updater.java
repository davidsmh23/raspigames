package es.davidsmh.raspigames;

import android.app.Activity;
import android.app.AlertDialog;
import android.app.DownloadManager;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.SharedPreferences;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.content.pm.Signature;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.Settings;
import android.webkit.CookieManager;
import android.widget.Toast;

import org.json.JSONObject;

import java.io.File;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.MessageDigest;
import java.util.Arrays;
import java.util.HashSet;
import java.util.Scanner;
import java.util.Set;

/**
 * Actualización de la APK de casa DESDE LA PROPIA APP, igual que la app de davidsmh.es: la web (web-react) sirve
 * /app/raspigames.json (la versión) y /app/RaspiGames.apk SOLO al administrador (para cualquier otro, 404 sin pistas).
 * ~/scripts/raspigames_apk_sync.sh deja la APK de la última Release del repo privado en data/apk/raspigames/.
 *
 * Sin sesión, «Buscar actualizaciones» abre el inicio de sesión en una pestaña de Chrome (AppLogin: passkeys, PKCE) y al volver
 * sigue sola. La descarga se verifica antes de instalar: tiene que estar firmada con la misma clave que la app instalada.
 * La comprobación automática al abrir no molesta: sin sesión, no hace nada.
 */
final class Updater {
    private Updater() { }
    static final String BASE = "https://davidsmh.es";
    private static final String API = BASE + "/app/raspigames.json";
    private static final String APK = BASE + "/app/RaspiGames.apk";
    private static final String UPDATE_FILE = "RaspiGames-update.apk";
    private static final String PREFS = "updater";
    private static final String PENDING = "pending";   // qué hacer al volver del login o de los ajustes de instalación: "check" | "download"

    private static String current(Context c) {
        try { return c.getPackageManager().getPackageInfo(c.getPackageName(), 0).versionName; } catch (Exception e) { return "0"; }
    }
    private static void toast(Activity a, String msg, int len) { a.runOnUiThread(() -> Toast.makeText(a, msg, len).show()); }
    private static boolean hasSession() { String ck = CookieManager.getInstance().getCookie(BASE); return ck != null && !ck.isEmpty(); }

    /** manual = desde Ajustes: avisa de todo (y pide iniciar sesión si hace falta). Automático: silencioso. */
    static void check(Activity a, boolean manual) { check(a, manual, false); }

    private static void check(Activity a, boolean manual, boolean afterLogin) {
        new Thread(() -> {
            int code = -1;
            String body = null;
            if (hasSession()) {
                try {
                    HttpURLConnection c = (HttpURLConnection) new URL(API).openConnection();
                    c.setInstanceFollowRedirects(false);   // 302 a Pocket ID = sesión caducada
                    c.setConnectTimeout(8000); c.setReadTimeout(8000);
                    c.setRequestProperty("Cookie", CookieManager.getInstance().getCookie(BASE));
                    c.setRequestProperty("User-Agent", "RaspiGames/" + current(a) + " (Android)");
                    code = c.getResponseCode();
                    if (code == 200) {
                        try (InputStream in = c.getInputStream(); Scanner s = new Scanner(in, "UTF-8").useDelimiter("\\A")) { body = s.hasNext() ? s.next() : ""; }
                    }
                    c.disconnect();
                } catch (Exception e) { code = -1; }   // sin red
            }
            if (code == 200) {
                try {
                    final String remote = new JSONObject(body).getString("version"), cur = current(a);
                    if (!isNewer(remote, cur)) { if (manual) toast(a, Lang.t(a, "RaspiGames está al día (", "RaspiGames is up to date (") + cur + ")", Toast.LENGTH_SHORT); return; }
                    a.runOnUiThread(() -> prompt(a, remote));
                } catch (Exception e) { if (manual) toast(a, Lang.t(a, "No se pudo leer la versión del servidor", "Couldn't read the version from the server"), Toast.LENGTH_SHORT); }
                return;
            }
            if (!manual) return;   // al abrir la app: sin sesión o sin red, no molestar
            if (code == -1 && hasSession()) { toast(a, Lang.t(a, "No se pudo comprobar si hay versión nueva (¿sin conexión?)", "Couldn't check for a new version (offline?)"), Toast.LENGTH_SHORT); return; }
            // sin sesión (o caducada, o no es el administrador: el servidor responde 404 a cualquier otro)
            if (afterLogin) { toast(a, Lang.t(a, "Esta cuenta no puede descargar RaspiGames: solo su propietario.", "This account can't download RaspiGames: only its owner can."), Toast.LENGTH_LONG); return; }
            login(a, "check");
        }).start();
    }

    private static void login(Activity a, String then) {
        a.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putString(PENDING, then).apply();
        a.runOnUiThread(() -> {
            Toast.makeText(a, Lang.t(a, "Inicia sesión en la pestaña que se abre; al volver, RaspiGames sigue sola", "Sign in on the tab that opens; when you come back, RaspiGames carries on by itself"), Toast.LENGTH_LONG).show();
            AppLogin.start(a, BASE);
        });
    }

    /** Al volver a la app (tras iniciar sesión o dar el permiso de instalar), seguir con lo que había pendiente. */
    static void resumePending(Activity a, boolean afterLogin) {
        SharedPreferences sp = a.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        String p = sp.getString(PENDING, null);
        if (p == null) return;
        // onResume llega ANTES de que el login termine de canjear la cookie: ahí solo se reanuda la descarga (volver de los ajustes
        // de «instalar apps desconocidas»); «check» sigue únicamente cuando el login ha acabado (afterLogin), si no, abriría el login en bucle
        if (!afterLogin && !"download".equals(p)) return;
        sp.edit().remove(PENDING).apply();
        if ("download".equals(p)) download(a); else check(a, true, afterLogin);
    }

    private static void prompt(Activity a, String remote) {
        if (a.isFinishing()) return;
        new AlertDialog.Builder(a)
                .setTitle(Lang.t(a, "Actualización disponible", "Update available"))
                .setMessage(Lang.t(a, "Hay una versión nueva de RaspiGames (", "There is a new version of RaspiGames (") + remote + Lang.t(a, "). ¿Descargarla e instalarla ahora?", "). Download and install it now?"))
                .setNegativeButton(Lang.t(a, "Más tarde", "Later"), null)
                .setPositiveButton("Actualizar", (d, w) -> download(a))
                .show();
    }

    private static void download(Activity a) {
        if (Build.VERSION.SDK_INT >= 26 && !a.getPackageManager().canRequestPackageInstalls()) {
            a.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putString(PENDING, "download").apply();
            Toast.makeText(a, Lang.t(a, "Permite instalar apps desde RaspiGames y vuelve atrás: seguirá sola", "Allow installing apps from RaspiGames and go back: it will carry on by itself"), Toast.LENGTH_LONG).show();
            a.startActivity(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + a.getPackageName())));
            return;
        }
        final File dest = new File(a.getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS), UPDATE_FILE);
        dest.delete();   // que no quede una descarga vieja con el mismo nombre
        DownloadManager dm = (DownloadManager) a.getSystemService(Context.DOWNLOAD_SERVICE);
        DownloadManager.Request r = new DownloadManager.Request(Uri.parse(APK))
                .addRequestHeader("Cookie", String.valueOf(CookieManager.getInstance().getCookie(BASE)))
                .addRequestHeader("User-Agent", "RaspiGames/" + current(a) + " (Android)")
                .setTitle("RaspiGames")
                .setMimeType("application/vnd.android.package-archive")
                .setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED)
                .setDestinationInExternalFilesDir(a, Environment.DIRECTORY_DOWNLOADS, UPDATE_FILE);
        final long id = dm.enqueue(r);
        Toast.makeText(a, Lang.t(a, "Descargando la actualización…", "Downloading the update…"), Toast.LENGTH_SHORT).show();
        BroadcastReceiver rc = new BroadcastReceiver() {
            @Override public void onReceive(Context ctx, Intent i) {
                if (i.getLongExtra(DownloadManager.EXTRA_DOWNLOAD_ID, -1) != id) return;
                ctx.getApplicationContext().unregisterReceiver(this);
                Uri u = dm.getUriForDownloadedFile(id);
                String mime = dm.getMimeTypeForDownloadedFile(id);
                if (u == null || mime == null || !mime.contains("android.package-archive")) {   // sin sesión válida el servidor responde otra cosa (404)
                    Toast.makeText(ctx, Lang.t(ctx, "La descarga falló (¿sesión caducada?): usa Ajustes → Buscar actualizaciones", "The download failed (expired session?): use Settings → Check for updates"), Toast.LENGTH_LONG).show();
                    return;
                }
                if (!sameSigner(ctx, dest)) {
                    Toast.makeText(ctx, Lang.t(ctx, "La APK descargada no está firmada con la clave de RaspiGames; instalación cancelada", "The downloaded APK isn't signed with RaspiGames' key; installation cancelled"), Toast.LENGTH_LONG).show();
                    dest.delete();
                    return;
                }
                ctx.startActivity(new Intent(Intent.ACTION_VIEW).setDataAndType(u, "application/vnd.android.package-archive")
                        .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK));
            }
        };
        IntentFilter f = new IntentFilter(DownloadManager.ACTION_DOWNLOAD_COMPLETE);
        if (Build.VERSION.SDK_INT >= 33) a.getApplicationContext().registerReceiver(rc, f, Context.RECEIVER_EXPORTED);
        else a.getApplicationContext().registerReceiver(rc, f);
    }

    /** ¿La APK descargada está firmada con el mismo certificado que la app instalada? (Android también lo exige al actualizar; así el aviso es claro.) */
    private static boolean sameSigner(Context ctx, File apk) {
        if (Build.VERSION.SDK_INT < 28) return true;   // la API de firmantes múltiples empieza en 28; el instalador de Android sigue comprobándolo
        try {
            PackageManager pm = ctx.getPackageManager();
            PackageInfo mine = pm.getPackageInfo(ctx.getPackageName(), PackageManager.GET_SIGNING_CERTIFICATES);
            PackageInfo theirs = pm.getPackageArchiveInfo(apk.getAbsolutePath(), PackageManager.GET_SIGNING_CERTIFICATES);
            if (theirs == null || theirs.signingInfo == null || mine.signingInfo == null) return false;
            return sha(mine.signingInfo.getApkContentsSigners()).equals(sha(theirs.signingInfo.getApkContentsSigners()));
        } catch (Exception e) { return false; }
    }

    private static Set<String> sha(Signature[] sigs) throws Exception {
        Set<String> out = new HashSet<>();
        for (Signature s : sigs) out.add(Arrays.toString(MessageDigest.getInstance("SHA-256").digest(s.toByteArray())));
        return out;
    }

    /** Compara «v1.2.3» con «1.2.3» numéricamente. */
    static boolean isNewer(String remote, String local) {
        int[] r = parse(remote), l = parse(local);
        for (int i = 0; i < Math.max(r.length, l.length); i++) {
            int x = i < r.length ? r[i] : 0, y = i < l.length ? l[i] : 0;
            if (x != y) return x > y;
        }
        return false;
    }

    private static int[] parse(String v) {
        String[] p = v.replaceFirst("^[vV]", "").split("[.\\-]");
        int[] out = new int[p.length];
        for (int i = 0; i < p.length; i++) { try { out[i] = Integer.parseInt(p[i].replaceAll("\\D", "")); } catch (Exception e) { out[i] = 0; } }
        return out;
    }
}
