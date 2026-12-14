package es.davidsmh.raspigames;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.widget.Toast;

/**
 * Variante «home» (APK de davidsmh.es, es.davidsmh.raspigames): con el actualizador propio (inicia sesión en Chrome, descarga e instala la APK desde la app).
 * Google Play no permite que una app se actualice por su cuenta, por eso en la variante «play» todo esto no existe (ni el permiso de instalar paquetes).
 * Sin propinas aquí: se hacen con Google Play Billing, solo en la variante «play».
 */
final class Flavor {
    private Flavor() { }
    static final boolean HAS_UPDATER = true;
    static final boolean CAN_TIP = false;
    private static final String LOGIN_SCHEME = "raspigames";   // vuelta del inicio de sesión en Chrome: raspigames://auth?code=…
    private static long lastCheck;   // elapsedRealtime de la última comprobación automática (0 = ninguna en este proceso)

    static void onCreate(RaspiActivity a) { }
    static void onDestroy(RaspiActivity a) { }
    /** Unos segundos después de abrir: ¿hay versión nueva? Sin sesión de administrador no hace nada. */
    static void onStart(Activity a) { autoCheck(a); }
    /** Al volver a la app (p. ej. desde los ajustes de «instalar apps desconocidas») y, como mucho cada 30 min, ¿hay versión nueva?
     *  Antes solo se miraba al arrancar el proceso: si Android dejaba la app viva en segundo plano, no se volvía a mirar en horas. */
    static void onResume(Activity a) { Updater.resumePending(a, false); if (lastCheck != 0) autoCheck(a); }
    private static void autoCheck(Activity a) {
        long now = android.os.SystemClock.elapsedRealtime();
        if (lastCheck != 0 && now - lastCheck < 30 * 60 * 1000L) return;
        lastCheck = now; Updater.check(a, false);
    }
    /** manual = desde Ajustes: avisar también si ya está al día o si no se pudo comprobar. */
    static void checkUpdate(Activity a, boolean manual) { Updater.check(a, manual); }

    /** Vuelta del inicio de sesión en Chrome (AppLogin) para actualizar desde la propia app. true = consumido. */
    static boolean handleLogin(Activity a, Intent i) {
        Uri d = i == null ? null : i.getData();
        if (!AppLogin.isCallback(d, LOGIN_SCHEME)) return false;
        AppLogin.finish(a, d, Updater.BASE, (ok, msg) -> {
            if (ok) Updater.resumePending(a, true);
            else Toast.makeText(a, msg == null ? Lang.t(a, "No se pudo iniciar sesión", "Couldn't sign in") : msg, Toast.LENGTH_LONG).show();
        });
        return true;
    }

    static void buy(Activity a, String id) { }
    static String storeState() { return "{\"ready\":false,\"products\":[]}"; }
}
