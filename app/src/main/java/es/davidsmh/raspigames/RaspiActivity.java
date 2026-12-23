package es.davidsmh.raspigames;

import android.app.Activity;
import android.content.Intent;
import android.content.SharedPreferences;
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
import com.limelight.preferences.GlPreferences;
import com.limelight.preferences.PreferenceConfiguration;
import com.limelight.utils.UiHelper;

import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.Arrays;
import java.util.HashMap;
import java.util.HashSet;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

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
    static final String EXTRA_OPEN = "open";   // hash de la web (#/game/<clave>) que mandan los widgets
    private static final java.util.regex.Pattern OPEN_OK = java.util.regex.Pattern.compile("#/[A-Za-z0-9/_.?=&%,~:()'!*-]{0,400}");

    private final Handler main = new Handler(Looper.getMainLooper());
    private FrameLayout root;
    private WebView web;
    private ProgressBar spinner;
    private WebViewAssetLoader assets;
    private Hosts hosts;
    private boolean revealed, webReady;
    private String pendingOpen;   // enlace de un widget que espera a que la web esté lista (reveal)
    private final ExecutorService net = Executors.newFixedThreadPool(3);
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
        if (b == null || web.restoreState(b) == null) web.loadUrl(ORIGIN + "/index.html");   // sin estado que recuperar (p. ej. tras morir el WebView), desde el principio
        main.postDelayed(this::revealWeb, 6000);   // por si la web no avisa

        hosts.attach();
        ensureGlRenderer();
        if (b == null) { handleLogin(getIntent()); handleOpen(getIntent()); }   // la vuelta del login / un toque de widget llegó con la app cerrada
        main.postDelayed(() -> Flavor.onStart(this), 4000);   // home: ¿hay versión nueva?
        Flavor.onCreate(this);   // play: conectar con la tienda (propinas)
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
        handleOpen(i);
    }

    /** Toque de un widget: «open» = hash de la web. Se quita del intent (una recreación no lo repite) y se ejecuta cuando la web ya está lista. */
    private void handleOpen(Intent i) {
        if (i == null) return;
        String o = i.getStringExtra(EXTRA_OPEN);
        if (o == null) return;
        i.removeExtra(EXTRA_OPEN);
        if (o.length() <= 420 && OPEN_OK.matcher(o).matches()) pendingOpen = o;   // el intent puede venir de otra app: solo rutas normales de la web
        runPendingOpen();
    }

    private void runPendingOpen() {
        if (!webReady || pendingOpen == null || web == null) return;
        String js = "window.__openLink&&window.__openLink(" + JSONObject.quote(pendingOpen) + ")";
        pendingOpen = null;
        web.evaluateJavascript(js, null);
    }

    /** Vuelta del inicio de sesión en Chrome (AppLogin) para actualizar desde la propia app. */
    private void handleLogin(Intent i) { Flavor.handleLogin(this, i); }

    @Override protected void onSaveInstanceState(Bundle out) { super.onSaveInstanceState(out); web.saveState(out); }

    @Override
    protected void onResume() {
        super.onResume();
        hosts.resume();
        UiHelper.showDecoderCrashDialog(this);
        Flavor.onResume(this);   // home: p. ej. al volver de los ajustes de «instalar apps desconocidas»; play: repasa las propinas pendientes
        pushEvent("resume", "{}");   // la web repasa los equipos al volver de un stream
    }

    @Override
    protected void onPause() {
        hosts.pause();
        super.onPause();
    }

    /** Jugando (o en segundo plano) la interfaz no anima ni pinta nada: el procesador, para el vídeo. */
    @Override protected void onStop() { web.onPause(); super.onStop(); }
    @Override protected void onStart() { super.onStart(); web.onResume(); }

    @Override
    protected void onDestroy() {
        Flavor.onDestroy(this);
        hosts.detach();
        net.shutdownNow();
        web.destroy();
        super.onDestroy();
    }

    /** Evento hacia la web: window.RG.ev(tipo, datos). Seguro desde cualquier hilo. */
    void pushEvent(String type, String json) {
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
                if (HOST.equals(u.getHost()) && "/__img".equals(p)) return ImgCache.serve(RaspiActivity.this, u);   // imágenes de los juegos guardadas en el móvil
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
        boolean mail = "mailto".equals(sc);   // Ajustes → Contacto
        if (!"https".equals(sc) && !"http".equals(sc) && !mail) return;
        try { startActivity(new Intent(mail ? Intent.ACTION_SENDTO : Intent.ACTION_VIEW, u)); } catch (Exception ignored) { }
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
        @JavascriptInterface public void reveal() { main.post(() -> { revealWeb(); webReady = true; runPendingOpen(); }); }   // reveal() también lanza lo pendiente de un widget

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

        // ---- ajustes de streaming (los de Moonlight, con la interfaz de RaspiGames) ----
        /** Ajustes de streaming actuales {clave: valor} (solo los de la lista blanca de abajo). */
        @JavascriptInterface public String streamPrefs() { return readStreamPrefs(); }
        /** Guarda un ajuste. true = aceptado. Solo claves de la lista blanca y valores válidos. */
        @JavascriptInterface public boolean setStreamPref(String key, String value) { return writeStreamPref(key, value); }
        /** Bitrate (kbps) que recomienda Moonlight para una resolución y unos fps. */
        @JavascriptInterface public int defaultBitrate(String res, String fps) {
            try { return PreferenceConfiguration.getDefaultBitrate(res, fps); } catch (Exception e) { return 10000; }
        }

        // ---- datos de los juegos: peticiones a un conjunto cerrado de webs públicas (la web no puede por CORS) ----
        /** Resultado en window.RG.ev('http', {id, status, text}). Solo https y solo los hosts de HTTP_HOSTS. */
        @JavascriptInterface public void http(int id, String url) { fetchPublic(id, url); }

        // ---- widgets (lógica en Widgets.java; datos que manda la web: ver widgets.js) ----
        @JavascriptInterface public boolean widgetsSupported() { return Widgets.supported(RaspiActivity.this); }
        /** kind = continue | daily | running. true = el lanzador ha aceptado la petición (el usuario aún tiene que confirmar). */
        @JavascriptInterface public boolean pinWidget(String kind) { return Widgets.pin(RaspiActivity.this, kind); }
        @JavascriptInterface public void setWidgetData(String json) { Widgets.setData(RaspiActivity.this, json); }

        // ---- suite Raspi ----
        /** Abre otra app de la suite (el primer paquete instalado) o, si ninguna lo está, su ficha de Google Play. */
        @JavascriptInterface
        public void openApp(String pkgs) {
            if (pkgs == null) return;
            main.post(() -> {
                String first = null;
                for (String p : pkgs.split(",")) {
                    p = p.trim(); if (!p.startsWith("es.davidsmh.")) continue;
                    if (first == null) first = p;
                    Intent i = getPackageManager().getLaunchIntentForPackage(p);
                    if (i != null) { startActivity(i); return; }
                }
                if (first == null) return;
                try { startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse("market://details?id=" + first))); }
                catch (Exception e) { openExternal(Uri.parse("https://play.google.com/store/apps/details?id=" + first)); }
            });
        }
        /** Propinas: solo en la variante de Google Play (Billing); la APK de casa no las lleva (la web las esconde). */
        @JavascriptInterface public boolean canTip() { return Flavor.CAN_TIP; }
        @JavascriptInterface
        public void buy(String id) { Flavor.buy(RaspiActivity.this, id); }

        // ---- actualizaciones (APK de casa) ----
        @JavascriptInterface public void checkUpdate() { main.post(() -> Flavor.checkUpdate(RaspiActivity.this, true)); }
        @JavascriptInterface public boolean canUpdate() { return Flavor.HAS_UPDATER; }
        @JavascriptInterface public String storeState() { return Flavor.storeState(); }
        @JavascriptInterface public void openUrl(String url) { main.post(() -> openExternal(Uri.parse(url))); }
        // SteamGridDB: la web nunca ve la clave, solo si hay una; las consultas las hace la parte nativa con ella
        // idioma elegido en Ajustes (para los widgets y los avisos nativos); los widgets se repintan con él
        @JavascriptInterface public void setLang(String l) { Lang.set(RaspiActivity.this, l); try { Widgets.refreshAll(RaspiActivity.this); } catch (Exception ignored) { } }
        @JavascriptInterface public boolean imgCache() { return true; }   // la web pide las imágenes por /__img (ImgCache)
        @JavascriptInterface public boolean hasSgdbKey() { return !keyPrefs().getString("sgdb", "").isEmpty(); }
        @JavascriptInterface public boolean setSgdbKey(String k) {
            k = k == null ? "" : k.trim();
            if (k.isEmpty()) { keyPrefs().edit().remove("sgdb").apply(); return true; }
            if (!k.matches("[A-Za-z0-9]{16,64}")) return false;
            keyPrefs().edit().putString("sgdb", k).apply(); return true;
        }
        @JavascriptInterface public void sgdb(int id, String path) { fetchSgdb(id, path); }
    }

    // ------------------------------------------------------------------ ajustes de streaming (lista blanca)
    private static final String[] PREF_BOOL = {"checkbox_enable_hdr", "checkbox_stretch_video", "checkbox_enable_perf_overlay", "checkbox_show_onscreen_controls",
            "checkbox_multi_controller", "checkbox_vibrate_fallback", "checkbox_enable_pip", "checkbox_unlock_fps", "checkbox_enable_sops", "checkbox_host_audio",
            "checkbox_touchscreen_trackpad", "checkbox_flip_face_buttons"};
    private static final Map<String, Set<String>> PREF_STR = new HashMap<>();
    static {
        PREF_STR.put("list_resolution", new HashSet<>(Arrays.asList("640x360", "854x480", "1280x720", "1920x1080", "2560x1440", "3840x2160", "Native")));
        PREF_STR.put("list_fps", new HashSet<>(Arrays.asList("30", "60", "90", "120")));
        PREF_STR.put("list_audio_config", new HashSet<>(Arrays.asList("2", "51", "71")));
        PREF_STR.put("video_format", new HashSet<>(Arrays.asList("auto", "forceav1", "forceh265", "neverh265")));
        PREF_STR.put("frame_pacing", new HashSet<>(Arrays.asList("latency", "balanced", "cap-fps", "smoothness")));
    }
    private static final String PREF_BITRATE = "seekbar_bitrate_kbps";

    private String readStreamPrefs() {
        try {
            SharedPreferences sp = PreferenceManager.getDefaultSharedPreferences(this);
            PreferenceConfiguration cfg = PreferenceConfiguration.readPreferences(this);
            JSONObject o = new JSONObject();
            for (Map.Entry<String, Set<String>> e : PREF_STR.entrySet()) o.put(e.getKey(), sp.getString(e.getKey(), null));
            for (String k : PREF_BOOL) o.put(k, sp.getBoolean(k, false));
            o.put(PREF_BITRATE, cfg.bitrate);   // el valor efectivo (si nunca se ha tocado, el recomendado)
            return o.toString();
        } catch (Exception e) { return "{}"; }
    }

    private boolean writeStreamPref(String key, String value) {
        if (key == null || value == null) return false;
        SharedPreferences.Editor ed = PreferenceManager.getDefaultSharedPreferences(this).edit();
        Set<String> allowed = PREF_STR.get(key);
        if (allowed != null) { if (!allowed.contains(value)) return false; ed.putString(key, value); }
        else if (Arrays.asList(PREF_BOOL).contains(key)) ed.putBoolean(key, Boolean.parseBoolean(value));
        else if (PREF_BITRATE.equals(key)) {
            try { int v = Integer.parseInt(value); if (v < 500 || v > 150000) return false; ed.putInt(key, v); } catch (NumberFormatException e) { return false; }
        } else return false;
        ed.apply();
        return true;
    }

    // ------------------------------------------------------------------ peticiones a webs públicas (datos de los juegos)
    private static final Set<String> HTTP_HOSTS = new HashSet<>(Arrays.asList("store.steampowered.com", "es.wikipedia.org", "en.wikipedia.org"));

    private void fetchPublic(final int id, final String url) {
        net.execute(() -> {
            int status = 0; String text = "";
            try {
                Uri u = Uri.parse(url);
                if (!"https".equals(u.getScheme()) || u.getHost() == null || !HTTP_HOSTS.contains(u.getHost())) throw new IllegalArgumentException("host");
                HttpURLConnection h = (HttpURLConnection) new URL(url).openConnection();
                h.setConnectTimeout(10000); h.setReadTimeout(15000);
                h.setRequestProperty("User-Agent", "RaspiGames/" + version() + " (Android; app personal)");   // sin datos personales
                h.setRequestProperty("Accept", "application/json");
                status = h.getResponseCode();
                InputStream in = status >= 400 ? h.getErrorStream() : h.getInputStream();
                if (in != null) {
                    ByteArrayOutputStream bo = new ByteArrayOutputStream();
                    byte[] buf = new byte[16384]; int n;
                    while ((n = in.read(buf)) > 0 && bo.size() < 2_000_000) bo.write(buf, 0, n);
                    in.close();
                    text = bo.toString("UTF-8");
                }
            } catch (Exception e) { status = 0; text = String.valueOf(e.getMessage()); }
            pushEvent("http", "{\"id\":" + id + ",\"status\":" + status + ",\"text\":" + JSONObject.quote(text) + "}");
        });
    }

    // ------------------------------------------------------------------ SteamGridDB: clave PROPIA de cada usuario (Ajustes), guardada solo en este móvil
    private static final String SGDB_BASE = "https://www.steamgriddb.com/api/v2";
    private static final java.util.regex.Pattern SGDB_PATH = java.util.regex.Pattern.compile(
            "^/(games/steam/\\d{1,9}|search/autocomplete/[^/?#]{1,160}|(grids|logos|heroes)/game/\\d{1,9})(\\?[A-Za-z0-9=&_.,%-]{0,200})?$");
    private SharedPreferences keyPrefs() { return getSharedPreferences("raspigames_keys", MODE_PRIVATE); }   // fuera de las copias de seguridad (backup_rules excluye las preferencias)

    private void fetchSgdb(final int id, final String path) {
        net.execute(() -> {
            int status = 0; String text = "";
            try {
                String key = keyPrefs().getString("sgdb", "");
                if (key.isEmpty()) { status = 401; text = "sin-clave"; }
                else if (path == null || !SGDB_PATH.matcher(path).matches()) throw new IllegalArgumentException("ruta");   // solo las consultas que hace la app
                else {
                    HttpURLConnection h = (HttpURLConnection) new URL(SGDB_BASE + path).openConnection();
                    h.setConnectTimeout(10000); h.setReadTimeout(15000);
                    h.setRequestProperty("Authorization", "Bearer " + key);
                    h.setRequestProperty("User-Agent", "RaspiGames/" + version() + " (Android; app personal)");
                    h.setRequestProperty("Accept", "application/json");
                    status = h.getResponseCode();
                    InputStream in = status >= 400 ? h.getErrorStream() : h.getInputStream();
                    if (in != null) {
                        ByteArrayOutputStream bo = new ByteArrayOutputStream();
                        byte[] buf = new byte[16384]; int n;
                        while ((n = in.read(buf)) > 0 && bo.size() < 2_000_000) bo.write(buf, 0, n);
                        in.close();
                        text = bo.toString("UTF-8");
                    }
                }
            } catch (Exception e) { status = 0; text = String.valueOf(e.getMessage()); }
            pushEvent("http", "{\"id\":" + id + ",\"status\":" + status + ",\"text\":" + JSONObject.quote(text) + "}");
        });
    }

    // ------------------------------------------------------------------ de borde a borde (como RaspiMusic/RaspiMovie)
    @SuppressWarnings("deprecation")
    private void setupEdgeToEdge(View rootView) {
        Window w = getWindow();
        // barras transparentes, sin contraste forzado, y muesca en Android 9-10: en el tema (esas llamadas de Window son obsoletas desde Android 15)
        if (Build.VERSION.SDK_INT >= 30) {
            WindowManager.LayoutParams lp = w.getAttributes();
            lp.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_ALWAYS;
            w.setAttributes(lp);
        }
        if (Build.VERSION.SDK_INT >= 30) {
            if (Build.VERSION.SDK_INT < 35) w.setDecorFitsSystemWindows(false);   // desde Android 15 ya es así siempre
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
            // en horizontal, la cámara y la barra de 3 botones quedan a los lados: la web entera se aparta (ella solo gestiona arriba y abajo)
            v.setPadding(left, 0, right, ime > bottom ? ime : 0);
            boolean wasKb = insIme > 0;
            insT = top; insB = bottom; insL = 0; insR = 0; insIme = ime;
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
