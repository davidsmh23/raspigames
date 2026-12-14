package es.davidsmh.raspigames;

import android.app.Activity;
import android.os.SystemClock;

import com.google.android.play.core.appupdate.AppUpdateInfo;
import com.google.android.play.core.appupdate.AppUpdateManager;
import com.google.android.play.core.appupdate.AppUpdateManagerFactory;
import com.google.android.play.core.appupdate.AppUpdateOptions;
import com.google.android.play.core.install.model.AppUpdateType;
import com.google.android.play.core.install.model.UpdateAvailability;

/**
 * Solo variante «play»: actualización dentro de la app con la librería oficial de Google Play (In-App Updates, flujo
 * INMEDIATO). Al abrir la app pregunta a Play si hay versión nueva para esta cuenta (incluido el canal de pruebas en el que
 * esté el tester) y, si la hay, Google muestra su pantalla «Actualización disponible» y la instala sin salir de la app.
 * Si se cancela, se vuelve a ofrecer como mucho cada 12 h; si se sale a mitad de la instalación, se reanuda al volver.
 * Instalada por fuera de Play (sideload) Play responde con error y aquí no se hace nada.
 */
final class PlayUpdate {
    private PlayUpdate() { }
    private static final int REQ = 0x5AFE;
    private static final long EVERY_MS = 12L * 60 * 60 * 1000;
    private static AppUpdateManager mgr;
    private static long lastAsk;   // elapsedRealtime de la última vez que se ofreció (0 = nunca en este proceso)

    /** Al abrir la app y en cada onResume: reanuda una instalación a medias u ofrece la versión nueva. */
    static void check(Activity a) {
        if (a == null || a.isFinishing()) return;
        try {
            if (mgr == null) mgr = AppUpdateManagerFactory.create(a.getApplicationContext());
            mgr.getAppUpdateInfo().addOnSuccessListener(info -> {
                if (a.isFinishing()) return;
                int av = info.updateAvailability();
                if (av == UpdateAvailability.DEVELOPER_TRIGGERED_UPDATE_IN_PROGRESS) { start(a, info); return; }
                if (av != UpdateAvailability.UPDATE_AVAILABLE || !info.isUpdateTypeAllowed(AppUpdateType.IMMEDIATE)) return;
                long now = SystemClock.elapsedRealtime();
                if (lastAsk != 0 && now - lastAsk < EVERY_MS) return;
                lastAsk = now;
                start(a, info);
            }).addOnFailureListener(e -> { });   // sin Play / no instalada desde Play: nada
        } catch (Exception ignored) { }
    }

    private static void start(Activity a, AppUpdateInfo info) {
        try { mgr.startUpdateFlowForResult(info, a, AppUpdateOptions.defaultOptions(AppUpdateType.IMMEDIATE), REQ); }
        catch (Exception ignored) { }
    }
}
