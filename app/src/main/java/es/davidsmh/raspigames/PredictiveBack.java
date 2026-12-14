package es.davidsmh.raspigames;

import android.app.Activity;
import android.os.Build;
import android.window.BackEvent;
import android.window.OnBackAnimationCallback;
import android.window.OnBackInvokedDispatcher;

import java.util.function.BooleanSupplier;
import java.util.function.Consumer;

/**
 * «Atrás» del sistema. Android 14+ (atrás predictivo): mientras se mantiene el gesto, la web recibe el progreso y hace un fundido hacia la
 * página anterior (__pbStart / __pbProgress / __pbCancel en app.js); al completarlo se hace el «atrás» de siempre. Android 13: solo el
 * «atrás» (OnBackInvokedCallback). Más antiguos: onBackPressed de la actividad.
 */
final class PredictiveBack {
    private PredictiveBack() { }

    /** js: ejecuta JavaScript en la web · web: ¿la web tiene a dónde volver? (si no, no hay vista previa) · back: el «atrás» de siempre. */
    static void register(Activity a, Consumer<String> js, BooleanSupplier web, Runnable back) {
        if (Build.VERSION.SDK_INT >= 34) {
            a.getOnBackInvokedDispatcher().registerOnBackInvokedCallback(OnBackInvokedDispatcher.PRIORITY_DEFAULT, new OnBackAnimationCallback() {
                private boolean on;
                @Override public void onBackStarted(BackEvent e) { on = web.getAsBoolean(); if (on) js.accept("window.__pbStart&&__pbStart()"); }
                @Override public void onBackProgressed(BackEvent e) { if (on) js.accept("window.__pbProgress&&__pbProgress(" + e.getProgress() + ")"); }
                @Override public void onBackCancelled() { if (on) js.accept("window.__pbCancel&&__pbCancel()"); on = false; }
                @Override public void onBackInvoked() {
                    if (on && !web.getAsBoolean()) js.accept("window.__pbCancel&&__pbCancel()");   // ya no hay a dónde volver: sin vista previa
                    on = false;
                    back.run();
                }
            });
        } else if (Build.VERSION.SDK_INT >= 33) {
            a.getOnBackInvokedDispatcher().registerOnBackInvokedCallback(OnBackInvokedDispatcher.PRIORITY_DEFAULT, back::run);
        }
    }
}
