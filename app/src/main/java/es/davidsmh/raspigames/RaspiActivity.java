package es.davidsmh.raspigames;

import android.app.Activity;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.graphics.Insets;
import android.net.Uri;
import android.opengl.GLSurfaceView;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.preference.PreferenceManager;
import android.view.HapticFeedbackConstants;
import android.view.View;
import android.view.Window;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.ProgressBar;
import android.widget.Toast;

import androidx.webkit.ScriptHandler;
import androidx.webkit.WebViewAssetLoader;
import androidx.webkit.WebViewCompat;
import androidx.webkit.WebViewFeature;

import com.limelight.LimeLog;
import com.limelight.R;
import com.limelight.PcView;
import com.limelight.preferences.GlPreferences;
import com.limelight.preferences.StreamSettings;
import com.limelight.utils.UiHelper;

import org.json.JSONObject;

import java.util.Collections;
import java.util.Locale;

import javax.microedition.khronos.egl.EGLConfig;
import javax.microedition.khronos.opengles.GL10;

/**
 * RaspiGames: la interfaz es web (el diseño «Escena» de la suite Raspi), empaquetada en la APK y servida en
 * https://appassets.androidplatform.net. El streaming es el de Moonlight (actividad Game, sin tocar); la web
 * solo elige equipo y juego y esta clase le pasa los datos del servicio de Moonlight (ver Hosts).
 *
 * Igual que RaspiMovie: solo nuestro host dentro del WebView (cualquier otra dirección se abre fuera).
 */
public class RaspiActivity extends Activity {
    static final String HOST = "appassets.androidplatform.net";
    static final String ORIGIN = "https://" + HOST;
    private static final String LOGIN_SCHEME = "raspigames";   // vuelta del inicio de sesión en Chrome (actualizador): raspigames://auth?code=…

    private final Handler main = new Handler(Looper.getMainLooper());
    private FrameLayout root;
    private WebView web;
    private ProgressBar spinner;
    private WebViewAssetLoader assets;
    private Hosts hosts;
    private boolean revealed;
    private boolean updateChecked;
    private String insetsJs = "";
    private ScriptHandler insetsScript;
    private int insT, insB, insL, insR, insIme;

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        UiHelper.setLocale(this);
        // valores por defecto de los ajustes de streaming, si nunca se ha abierto la app (lo hacía PcView)
        PreferenceManager.setDefaultValues(this, R.xml.preferences, false);
        System.setProperty("http.agent", "RaspiGames/" + version() + " (Android)");

        root = new FrameLayout(this);
        root.setBackgroundColor(Color.parseColor("#070a12"));
        web = new WebView(this);
        web.setBackgroundColor(Color.parseColor("#070a12"));
        web.setVisibility(View.INVISIBLE);
        root.addView(web, new FrameLayout.LayoutParams(-1, -1));
        spinner = new ProgressBar(this);
        spinner.setIndeterminateTintList(android.content.res.ColorStateList.valueOf(Color.parseColor("#4f8cff")));
        FrameLayout.LayoutParams sp = new FrameLayout.LayoutParams(dp(40), dp(40));
        sp.gravity = android.view.Gravity.CENTER;
        root.addView(spinner, sp);
        setContentView(root);
        setupEdgeToEdge(root);
        if (Build.VERSION.SDK_INT >= 33)
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(android.window.OnBackInvokedDispatcher.PRIORITY_DEFAULT, this::goBack);

        assets = new WebViewAssetLoader.Builder().setDomain(HOST).setHttpAllowed(false)
                .addPathHandler("/", new WebViewAssetLoader.AssetsPathHandler(this)).build();
        hosts = new Hosts(this, this::pushEvent);
        setupWebView();
        if (b != null) web.restoreState(b);
        else web.loadUrl(ORIGIN + "/index.html");
        main.postDelayed(this::revealWeb, 6000);   // por si la web no avisa

        hosts.attach();
        ensureGlRenderer();
        if (b == null) handleLogin(getIntent());   // la vuelta del login llegó con la app cerrada
        main.postDelayed(() -> { if (!updateChecked) { updateChecked = true; Updater.check(this, false); } }, 4000);
    }

    /** Moonlight elige el decodificador según el renderer GL; PcView lo averiguaba una vez y lo guardaba. */
    private void ensureGlRenderer() {
        final GlPreferences glPrefs = GlPreferences.readPreferences(this);
        if (glPrefs.savedFingerprint.equals(Build.FINGERPRINT) && !glPrefs.glRenderer.isEmpty()) {
            LimeLog.info("Cached GL Renderer: " + glPrefs.glRenderer);
            return;
        }
        final GLSurfaceView gl = new GLSurfaceView(this);
        gl.setRenderer(new GLSurfaceView.Renderer() {
            @Override public void onSurfaceCreated(GL10 gl10, EGLConfig cfg) {
                glPrefs.glRenderer = gl10.glGetString(GL10.GL_RENDERER);
                glPrefs.savedFingerprint = Build.FINGERPRINT;
                glPrefs.writePreferences();
                LimeLog.info("Fetched GL Renderer: " + glPrefs.glRenderer);
                runOnUiThread(() -> root.removeView(gl));
            }
            @Override public void onSurfaceChanged(GL10 gl10, int w, int h) { }
            @Override public void onDrawFrame(GL10 gl10) { }
        });
        root.addView(gl, new FrameLayout.LayoutParams(2, 2));
    }

    @Override
    protected void onNewIntent(Intent i) {
        super.onNewIntent(i);
        setIntent(i);
        handleLogin(i);
    }

    /** Vuelta del inicio de sesión en Chrome (AppLogin) para actualizar desde la propia app. */
    private void handleLogin(Intent i) {
        Uri d = i == null ? null : i.getData();
        if (!AppLogin.isCallback(d, LOGIN_SCHEME)) return;
        AppLogin.finish(this, d, Updater.BASE, (ok, msg) -> {
            if (ok) Updater.resumePending(this, true);
            else Toast.makeText(this, msg == null ? "No se pudo iniciar sesión" : msg, Toast.LENGTH_LONG).show();
        });
    }

    @Override protected void onSaveInstanceState(Bundle out) { super.onSaveInstanceState(out); web.saveState(out); }

    @Override
    protected void onResume() {
        super.onResume();
        hosts.resume();
        UiHelper.showDecoderCrashDialog(this);
        Updater.resumePending(this, false);   // p. ej. al volver de los ajustes de «instalar apps desconocidas»
        pushEvent("resume", "{}");   // la web repasa los equipos al volver de un stream
    }

    @Override
    protected void onPause() {
        hosts.pause();
        super.onPause();
    }

    @Override
    protected void onDestroy() {
        hosts.detach();
        web.destroy();
        super.onDestroy();
    }

    /** Evento hacia la web: window.RG.ev(tipo, datos). Seguro desde cualquier hilo. */
    private void pushEvent(String type, String json) {
        final String js = "window.RG&&window.RG.ev(" + JSONObject.quote(type) + "," + json + ")";
        main.post(() -> { if (web != null) web.evaluateJavascript(js, null); });
    }

    private void goBack() { if (web.canGoBack()) web.goBack(); else moveTaskToBack(true); }

    @Override
    @SuppressWarnings("deprecation")
    public void onBackPressed() { goBack(); }

    private void revealWeb() { if (revealed) return; revealed = true; web.setVisibility(View.VISIBLE); spinner.setVisibility(View.GONE); }

    // ------------------------------------------------------------------ WebView
    private void setupWebView() {
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setUserAgentString(s.getUserAgentString() + " RaspiGames/" + version());
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        s.setSupportMultipleWindows(false);
        web.addJavascriptInterface(new Bridge(), "RaspiNative");
        web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                if (isAppPage(r.getUrl())) return false;
                openExternal(r.getUrl());
                return true;
            }

            @Override
            public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
                Uri u = r.getUrl();
                String p = u.getPath();
                if (HOST.equals(u.getHost()) && p != null && p.startsWith("/__cover/")) return Covers.serve(RaspiActivity.this, hosts, p);
                return assets.shouldInterceptRequest(u);
            }

            @Override
            public void onPageFinished(WebView v, String url) { if (!insetsJs.isEmpty()) v.evaluateJavascript(insetsJs, null); }

            @Override
            public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail d) {   // el proceso del WebView murió (memoria): recrear en vez de cerrar la app
                main.post(RaspiActivity.this::recreate);
                return true;
            }
        });
    }

    static boolean isAppPage(Uri u) { return u != null && "https".equals(u.getScheme()) && HOST.equals(u.getHost()); }

    private void openExternal(Uri u) {
        if (u == null) return;
        String sc = u.getScheme();
        if (!"https".equals(sc) && !"http".equals(sc)) return;
        try { startActivity(new Intent(Intent.ACTION_VIEW, u)); } catch (Exception ignored) { }
    }

    private String version() { try { return getPackageManager().getPackageInfo(getPackageName(), 0).versionName; } catch (PackageManager.NameNotFoundException e) { return "?"; } }

    // ------------------------------------------------------------------ puente con la web
    private class Bridge {
        @JavascriptInterface
        public void haptic(String kind) {
            main.post(() -> web.performHapticFeedback(
                    "long".equals(kind) ? HapticFeedbackConstants.LONG_PRESS
                            : Build.VERSION.SDK_INT >= 27 ? HapticFeedbackConstants.KEYBOARD_PRESS : HapticFeedbackConstants.VIRTUAL_KEY,
                    HapticFeedbackConstants.FLAG_IGNORE_VIEW_SETTING));
        }

        @JavascriptInterface public String version() { return RaspiActivity.this.version(); }
        @JavascriptInterface public void reveal() { main.post(RaspiActivity.this::revealWeb); }

        // ---- equipos y juegos (Moonlight) ----
        /** Equipos conocidos ahora mismo (JSON). Los cambios llegan por RG.ev('hosts', …). */
        @JavascriptInterface public String hosts() { return hosts.snapshot(); }
        /** [{id,name,hdr}] del equipo (de la red o, si no hay conexión, de la caché de Moonlight). */
        @JavascriptInterface public String apps(String uuid) { return hosts.apps(uuid); }
        @JavascriptInterface public void add(String address) { hosts.add(address); }
        @JavascriptInterface public void remove(String uuid) { hosts.remove(uuid); }
        @JavascriptInterface public void pair(String uuid) { hosts.pair(uuid); }
        @JavascriptInterface public void unpair(String uuid) { hosts.unpair(uuid); }
        @JavascriptInterface public void wake(String uuid) { hosts.wake(uuid); }
        @JavascriptInterface public void launch(String uuid, int appId, String name, boolean hdr) { hosts.launch(uuid, appId, name, hdr); }
        @JavascriptInterface public void quit(String uuid) { hosts.quit(uuid); }

        // ---- pantallas de Moonlight que se conservan ----
        /** Ajustes de streaming (resolución, bitrate, códec, mando…): los de Moonlight. */
        @JavascriptInterface public void streamSettings() { main.post(() -> startActivity(new Intent(RaspiActivity.this, StreamSettings.class))); }
        /** Interfaz original de Moonlight, por si hiciera falta. */
        @JavascriptInterface public void classic() { main.post(() -> startActivity(new Intent(RaspiActivity.this, PcView.class))); }

        // ---- actualizaciones (APK de casa) ----
        @JavascriptInterface public void checkUpdate() { main.post(() -> Updater.check(RaspiActivity.this, true)); }
        @JavascriptInterface public void openUrl(String url) { main.post(() -> openExternal(Uri.parse(url))); }
    }

    // ------------------------------------------------------------------ de borde a borde (como RaspiMusic/RaspiMovie)
    @SuppressWarnings("deprecation")
    private void setupEdgeToEdge(View rootView) {
        Window w = getWindow();
        if (Build.VERSION.SDK_INT < 35) { w.setStatusBarColor(Color.TRANSPARENT); w.setNavigationBarColor(Color.TRANSPARENT); }
        if (Build.VERSION.SDK_INT >= 29) { w.setStatusBarContrastEnforced(false); w.setNavigationBarContrastEnforced(false); }
        if (Build.VERSION.SDK_INT >= 28) {
            WindowManager.LayoutParams lp = w.getAttributes();
            lp.layoutInDisplayCutoutMode = Build.VERSION.SDK_INT >= 30 ? WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_ALWAYS : WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
            w.setAttributes(lp);
        }
        if (Build.VERSION.SDK_INT >= 30) {
            w.setDecorFitsSystemWindows(false);
            WindowInsetsController c = w.getInsetsController();   // siempre oscuro: iconos claros
            if (c != null) c.setSystemBarsAppearance(0, WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS | WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS);
        } else w.getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_LAYOUT_STABLE | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);

        rootView.setOnApplyWindowInsetsListener((v, ins) -> {
            int top, bottom, left, right, ime;
            if (Build.VERSION.SDK_INT >= 30) {
                Insets sb = ins.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout());
                top = sb.top; bottom = sb.bottom; left = sb.left; right = sb.right;
                ime = ins.getInsets(WindowInsets.Type.ime()).bottom;
            } else {
                top = ins.getSystemWindowInsetTop(); bottom = ins.getSystemWindowInsetBottom();
                left = ins.getSystemWindowInsetLeft(); right = ins.getSystemWindowInsetRight();
                if (Build.VERSION.SDK_INT >= 28 && ins.getDisplayCutout() != null) top = Math.max(top, ins.getDisplayCutout().getSafeInsetTop());
                ime = bottom > v.getHeight() / 4 ? bottom : 0;
            }
            v.setPadding(0, 0, 0, ime > bottom ? ime : 0);
            boolean wasKb = insIme > 0;
            insT = top; insB = bottom; insL = left; insR = right; insIme = ime;
            applyInsets();
            if (wasKb != (ime > 0)) keyboardChanged(ime > 0);
            return ins;
        });
    }

    private void keyboardChanged(boolean open) {
        web.evaluateJavascript(open
                ? "document.body&&document.body.classList.add('typing')"
                : "(function(){var e=document.activeElement;if(e&&e!==document.body&&e.blur)e.blur();document.body&&document.body.classList.remove('typing');})()", null);
        if (!open) web.clearFocus();
    }

    private void applyInsets() {
        float d = getResources().getDisplayMetrics().density;
        int bottom = insIme > 0 ? 0 : insB;
        String js = String.format(Locale.ROOT,
                "(function(){window.__insets={t:%1$.1f,b:%2$.1f,l:%3$.1f,r:%4$.1f};(function a(){var d=document.documentElement;" +
                "if(!d)return setTimeout(a,0);d.style.setProperty('--sat','%1$.1fpx');d.style.setProperty('--sab','%2$.1fpx');" +
                "d.style.setProperty('--sal','%3$.1fpx');d.style.setProperty('--sar','%4$.1fpx');})();})();", insT / d, bottom / d, insL / d, insR / d);
        if (js.equals(insetsJs)) return;
        insetsJs = js;
        if (WebViewFeature.isFeatureSupported(WebViewFeature.DOCUMENT_START_SCRIPT)) {
            if (insetsScript != null) insetsScript.remove();
            insetsScript = WebViewCompat.addDocumentStartJavaScript(web, js, Collections.singleton(ORIGIN));
        }
        web.evaluateJavascript(js, null);
    }

    private int dp(int v) { return Math.round(v * getResources().getDisplayMetrics().density); }
}
