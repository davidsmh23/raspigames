package es.davidsmh.raspigames;

import android.app.Activity;
import android.app.AlertDialog;
import android.app.DownloadManager;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.Settings;
import android.webkit.CookieManager;
import android.widget.Toast;

import org.json.JSONObject;

import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.Locale;
import java.util.Scanner;

/**
 * Actualización de la APK de casa DESDE LA PROPIA APP (como RaspiMusic): /app/raspigames.json es público (solo dice la versión) y la
 * APK va tras Pocket ID. Sin sesión, la app abre el inicio de sesión en una pestaña de Chrome (AppLogin: passkeys, PKCE) y al volver
 * descarga la APK con DownloadManager (con la cookie de esa sesión) y abre el instalador de Android. Ya no se sale a Chrome a bajar el
 * paquete. La sesión (30 días) queda en el WebView de RaspiGames; al caducar, se vuelve a pedir en el momento de actualizar.
 */
final class Updater {
    private Updater() { }
    // Nombre nuevo del servidor y, de respaldo, el anterior (el servidor atiende los dos; el antiguo está apagado desde 2026-12-12).
    static final String[] BASES = {"https://raspimusic.davidsmh.es", "https://vinilo.davidsmh.es"};
    private static final String PREFS = "updater";

    private static String t(String es, String en) { return "es".equals(Locale.getDefault().getLanguage()) ? es : en; }
    private static String current(Activity a) {
        try { return a.getPackageManager().getPackageInfo(a.getPackageName(), 0).versionName; } catch (Exception e) { return "0"; }
    }

    /** manual = desde Ajustes: avisar también si ya está al día o si no se pudo comprobar. */
    static void check(Activity a, boolean manual) {
        new Thread(() -> {
            try {
                String body = null, base = null;
                Exception last = null;
                for (String b : BASES) {
                    try {
                        HttpURLConnection c = (HttpURLConnection) new URL(b + "/app/raspigames.json").openConnection();
                        c.setInstanceFollowRedirects(false);
                        c.setConnectTimeout(8000); c.setReadTimeout(8000);
                        c.setRequestProperty("User-Agent", "RaspiGames/" + current(a) + " (Android)");
                        if (c.getResponseCode() != 200) throw new IllegalStateException("HTTP " + c.getResponseCode());
                        try (InputStream in = c.getInputStream(); Scanner s = new Scanner(in, "UTF-8").useDelimiter("\\A")) { body = s.hasNext() ? s.next() : ""; }
                        base = b;
                        break;
                    } catch (Exception e) { last = e; }
                }
                if (body == null) throw last != null ? last : new IllegalStateException("sin respuesta");
                final String fBase = base;
                final String remote = new JSONObject(body).getString("version"), cur = current(a);
                if (!isNewer(remote, cur)) {
                    if (manual) a.runOnUiThread(() -> Toast.makeText(a, t("RaspiGames está al día (", "RaspiGames is up to date (") + cur + ")", Toast.LENGTH_SHORT).show());
                    return;
                }
                a.runOnUiThread(() -> {
                    if (a.isFinishing()) return;
                    new AlertDialog.Builder(a)
                            .setTitle(t("Actualización disponible", "Update available"))
                            .setMessage(t("Hay una versión nueva de RaspiGames (", "There's a new version of RaspiGames (") + remote + t("). ¿Descargarla e instalarla ahora?", "). Download and install it now?"))
                            .setNegativeButton(t("Más tarde", "Later"), null)
                            .setPositiveButton(t("Actualizar", "Update"), (d, w) -> download(a, fBase))
                            .show();
                });
            } catch (Exception e) {
                if (manual) a.runOnUiThread(() -> Toast.makeText(a, t("No se pudo comprobar si hay versión nueva", "Couldn't check for a new version"), Toast.LENGTH_SHORT).show());
            }
        }).start();
    }

    /** ¿La sesión de Pocket ID guardada sirve? Un HEAD a la APK: 200 = sí; una redirección al inicio de sesión = no (caducó o no hay). */
    private static boolean sessionWorks(String base) {
        try {
            HttpURLConnection c = (HttpURLConnection) new URL(base + "/app/RaspiGames.apk").openConnection();
            c.setRequestMethod("HEAD");
            c.setInstanceFollowRedirects(false);
            c.setConnectTimeout(8000); c.setReadTimeout(8000);
            String ck = CookieManager.getInstance().getCookie(base);
            if (ck != null) c.setRequestProperty("Cookie", ck);
            int code = c.getResponseCode();
            c.disconnect();
            return code == 200;
        } catch (Exception e) { return false; }
    }

    /** Pulsó «Actualizar»: con sesión, se descarga aquí; sin ella, primero el inicio de sesión en Chrome y al volver se sigue solo. */
    static void download(Activity a, String base) {
        Toast.makeText(a, t("Preparando la descarga…", "Getting the download ready…"), Toast.LENGTH_SHORT).show();
        new Thread(() -> {
            final boolean ok = sessionWorks(base);
            a.runOnUiThread(() -> {
                if (!ok) {
                    a.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putString("pending", base).apply();
                    Toast.makeText(a, t("Inicia sesión en la pestaña que se abre; al volver, RaspiGames se descarga sola", "Sign in on the tab that opens; when you're back, RaspiGames downloads itself"), Toast.LENGTH_LONG).show();
                    AppLogin.start(a, base);
                    return;
                }
                if (Build.VERSION.SDK_INT >= 26 && !a.getPackageManager().canRequestPackageInstalls()) {
                    a.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putString("pending", base).apply();
                    Toast.makeText(a, t("Permite instalar apps desde RaspiGames y vuelve atrás: seguirá sola", "Allow installing apps from RaspiGames and come back: it will carry on"), Toast.LENGTH_LONG).show();
                    a.startActivity(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + a.getPackageName())));
                    return;
                }
                enqueue(a, base);
            });
        }).start();
    }

    /** Al volver a la app (tras iniciar sesión o dar el permiso de instalar), seguir con la descarga pendiente. */
    static void resumePending(Activity a) {
        String base = a.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString("pending", null);
        if (base == null) return;
        a.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().remove("pending").apply();
        download(a, base);
    }

    private static void enqueue(Activity a, String base) {
        DownloadManager dm = (DownloadManager) a.getSystemService(Context.DOWNLOAD_SERVICE);
        DownloadManager.Request r = new DownloadManager.Request(Uri.parse(base + "/app/RaspiGames.apk"))
                .addRequestHeader("User-Agent", "RaspiGames/" + current(a) + " (Android)")
                .addRequestHeader("Cookie", String.valueOf(CookieManager.getInstance().getCookie(base)))
                .setTitle("RaspiGames")
                .setMimeType("application/vnd.android.package-archive")
                .setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED)
                .setDestinationInExternalFilesDir(a, Environment.DIRECTORY_DOWNLOADS, "RaspiGames-update.apk");
        final long id = dm.enqueue(r);
        Toast.makeText(a, t("Descargando la actualización…", "Downloading the update…"), Toast.LENGTH_SHORT).show();
        BroadcastReceiver rc = new BroadcastReceiver() {
            @Override public void onReceive(Context ctx, Intent i) {
                if (i.getLongExtra(DownloadManager.EXTRA_DOWNLOAD_ID, -1) != id) return;
                ctx.getApplicationContext().unregisterReceiver(this);
                Uri u = dm.getUriForDownloadedFile(id);
                String mime = dm.getMimeTypeForDownloadedFile(id);
                if (u == null || mime == null || !mime.contains("android.package-archive")) {   // si la sesión no valía, llega una página en vez de la APK
                    Toast.makeText(ctx, t("La descarga falló: vuelve a pulsar Actualizar", "The download failed: tap Update again"), Toast.LENGTH_LONG).show();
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
