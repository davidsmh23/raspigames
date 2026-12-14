package es.davidsmh.raspigames;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.RectF;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.util.LruCache;
import android.util.SizeF;
import android.view.View;
import android.widget.RemoteViews;

import com.limelight.R;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.File;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.regex.Pattern;

/**
 * Widgets de la pantalla de inicio de RaspiGames: «Seguir jugando», «Juego del día» y «En juego». Mismo planteamiento que los de RaspiMovie:
 *  - Los datos los manda la web con setWidgetData(json) (ver widgets.js): se guardan en las preferencias y se repintan los widgets colocados.
 *  - Las carátulas son las que la app ya tiene en caché (Covers: cacheDir/rg-covers/&lt;uuid&gt;-&lt;appId&gt;.img): aquí no se baja nada de la red.
 *    Se «hornean» en un Bitmap redondeado y a todo el ancho porque un RemoteViews no puede redondear esquinas en todos los Android.
 *  - Android 12+: un RemoteViews por tamaño (el sistema elige el que mejor cabe); antes, según la anchura/altura que informa el lanzador.
 *  - Todos los toques abren RaspiActivity (singleTask) con el extra «open» (hash de la web, p. ej. #/game/&lt;clave&gt;).
 */
public final class Widgets {
    private Widgets() { }

    static final int K_CONTINUE = 0, K_DAILY = 1, K_RUNNING = 2;
    private static final String PREFS = "rg_widgets", KEY = "wdata";
    private static final int[] SIZE_W = { 110, 250 };
    private static final int[] SIZE_H = { 90, 140, 180, 230 };
    private static final Pattern HREF = Pattern.compile("#/game/[A-Za-z0-9%._~:()'!*-]{1,300}");
    private static final Pattern UUID = Pattern.compile("[A-Za-z0-9-]{8,64}");

    // ------------------------------------------------------------------ receptores
    public static class ContinueWidget extends AppWidgetProvider {
        @Override public void onUpdate(Context c, AppWidgetManager m, int[] ids) { update(c, m, ids, K_CONTINUE); }
        @Override public void onAppWidgetOptionsChanged(Context c, AppWidgetManager m, int id, Bundle o) { update(c, m, new int[] { id }, K_CONTINUE); }
    }
    public static class DailyWidget extends AppWidgetProvider {
        @Override public void onUpdate(Context c, AppWidgetManager m, int[] ids) { update(c, m, ids, K_DAILY); }
        @Override public void onAppWidgetOptionsChanged(Context c, AppWidgetManager m, int id, Bundle o) { update(c, m, new int[] { id }, K_DAILY); }
    }
    public static class RunningWidget extends AppWidgetProvider {
        @Override public void onUpdate(Context c, AppWidgetManager m, int[] ids) { update(c, m, ids, K_RUNNING); }
        @Override public void onAppWidgetOptionsChanged(Context c, AppWidgetManager m, int id, Bundle o) { update(c, m, new int[] { id }, K_RUNNING); }
    }
    private static final Class<?>[] PROVIDERS = { ContinueWidget.class, DailyWidget.class, RunningWidget.class };

    // ------------------------------------------------------------------ puente con la web
    static boolean supported(Context c) {
        try {
            AppWidgetManager m = c.getSystemService(AppWidgetManager.class);
            return m != null && m.isRequestPinAppWidgetSupported();
        } catch (Throwable e) { return false; }
    }

    /** Pide al lanzador que ponga el widget en un hueco libre. kind = continue | daily | running. */
    static boolean pin(Context c, String kind) {
        try {
            int k = "continue".equals(kind) ? K_CONTINUE : "daily".equals(kind) ? K_DAILY : "running".equals(kind) ? K_RUNNING : -1;
            if (k < 0) return false;
            AppWidgetManager m = c.getSystemService(AppWidgetManager.class);
            if (m == null || !m.isRequestPinAppWidgetSupported()) return false;
            return m.requestPinAppWidget(new ComponentName(c, PROVIDERS[k]), null, null);
        } catch (Throwable e) { return false; }
    }

    /** setWidgetData(json) de la web: se guarda (saneado y recortado) y se repintan los widgets colocados. Desde cualquier hilo. */
    static void setData(Context c, String json) {
        Context a = c.getApplicationContext();
        try {
            JSONObject in = new JSONObject(json), out = new JSONObject();
            JSONArray ca = new JSONArray(), src = in.optJSONArray("continue");
            for (int i = 0; src != null && i < Math.min(6, src.length()); i++) { JSONObject o = item(src.optJSONObject(i)); if (o != null) ca.put(o); }
            out.put("continue", ca);
            JSONObject d = item(in.optJSONObject("daily")), r = item(in.optJSONObject("running"));
            if (d != null) out.put("daily", d);
            if (r != null) out.put("running", r.put("host", str(in.optJSONObject("running"), "host", 60)));
            out.put("t1", color(in.optString("t1"), 0xFF4F8CFF)).put("t2", color(in.optString("t2"), 0xFF8B6CFF));
            String neu = out.toString();
            SharedPreferences p = prefs(a);
            if (!neu.equals(p.getString(KEY, ""))) p.edit().putString(KEY, neu).apply();
            refreshAll(a);   // aunque los datos sean iguales: puede que se haya cacheado alguna carátula nueva
        } catch (Throwable ignored) { }
    }

    private static SharedPreferences prefs(Context c) { return c.getSharedPreferences(PREFS, Context.MODE_PRIVATE); }
    private static String str(JSONObject o, String k, int max) {
        if (o == null || o.isNull(k)) return "";
        String s = o.optString(k, "").trim();
        return s.length() > max ? s.substring(0, max) : s;
    }
    /** Un juego de la web, saneado: clave de ficha válida, uuid de equipo e id de app (para hallar su carátula en caché). null si no vale. */
    private static JSONObject item(JSONObject o) throws org.json.JSONException {
        if (o == null) return null;
        String href = str(o, "href", 400), uuid = str(o, "uuid", 64), title = str(o, "title", 120);
        if (title.isEmpty() || !HREF.matcher(href).matches() || !UUID.matcher(uuid).matches()) return null;
        return new JSONObject().put("href", href).put("title", title).put("sub", str(o, "sub", 80)).put("uuid", uuid).put("id", o.optInt("id", 0));
    }
    private static int color(String hex, int def) {
        try { return hex.matches("#[0-9a-fA-F]{6}") ? Color.parseColor(hex) : def; } catch (Throwable e) { return def; }
    }

    // ------------------------------------------------------------------ datos guardados
    private static final class Game { String href, title, sub, uuid, host; int id; }
    private static final class Data { final List<Game> cont = new ArrayList<>(); Game daily, running; int t1 = 0xFF4F8CFF, t2 = 0xFF8B6CFF; }

    private static Game game(JSONObject j) {
        Game g = new Game();
        g.href = j.optString("href"); g.title = j.optString("title"); g.sub = j.optString("sub"); g.uuid = j.optString("uuid"); g.id = j.optInt("id"); g.host = j.optString("host");
        return g;
    }
    private static Data load(Context c) {
        Data d = new Data();
        try {
            JSONObject o = new JSONObject(prefs(c).getString(KEY, "{}"));
            JSONArray ca = o.optJSONArray("continue");
            for (int i = 0; ca != null && i < ca.length(); i++) d.cont.add(game(ca.getJSONObject(i)));
            if (o.optJSONObject("daily") != null) d.daily = game(o.getJSONObject("daily"));
            if (o.optJSONObject("running") != null) d.running = game(o.getJSONObject("running"));
            d.t1 = o.optInt("t1", d.t1); d.t2 = o.optInt("t2", d.t2);
        } catch (Throwable ignored) { }
        return d;
    }

    private static final android.os.Handler MAIN = new android.os.Handler(android.os.Looper.getMainLooper());
    private static Runnable pendingRefresh;
    /** Una carátula acaba de guardarse en caché: los widgets que estén esperándola se repintan (con espera, por si llegan muchas seguidas). */
    static synchronized void coverCached(Context c) {
        final Context a = c.getApplicationContext();
        if (pendingRefresh != null) MAIN.removeCallbacks(pendingRefresh);
        pendingRefresh = () -> refreshAll(a);
        MAIN.postDelayed(pendingRefresh, 4000);
    }

    // ------------------------------------------------------------------ pintado (en un hilo aparte: hornear carátulas cuesta)
    private static final ExecutorService EX = Executors.newSingleThreadExecutor();

    static void refreshAll(final Context c) {
        EX.execute(() -> {
            try {
                AppWidgetManager m = AppWidgetManager.getInstance(c);
                for (int k = 0; k < PROVIDERS.length; k++) {
                    int[] ids = m.getAppWidgetIds(new ComponentName(c, PROVIDERS[k]));
                    if (ids.length > 0) update(c, m, ids, k);
                }
            } catch (Throwable ignored) { }
        });
    }

    private static void update(Context c, AppWidgetManager m, int[] ids, int kind) {
        for (int id : ids) {
            try { m.updateAppWidget(id, build(c, m, id, kind)); }
            catch (Throwable ignored) { }   // un widget roto no debe tirar el proceso ni dejar a los demás sin pintar
        }
    }

    private static RemoteViews build(Context c, AppWidgetManager m, int id, int kind) {
        Data d = load(c);
        if (Build.VERSION.SDK_INT >= 31) {
            Map<SizeF, RemoteViews> sizes = new HashMap<>();
            for (int w : SIZE_W) for (int h : SIZE_H) sizes.put(new SizeF(w, h), make(c, d, kind, w, h));
            return new RemoteViews(sizes);
        }
        Bundle o = m.getAppWidgetOptions(id);
        int w = o == null ? 250 : o.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, 250);
        int h = o == null ? 110 : o.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT, 110);
        return make(c, d, kind, w, h);
    }

    private static RemoteViews make(Context c, Data d, int kind, int w, int h) {
        return kind == K_CONTINUE ? buildContinue(c, d, w, h) : kind == K_DAILY ? buildDaily(c, d) : buildRunning(c, d);
    }

    private static RemoteViews empty(RemoteViews v, String t1, String t2) {
        v.setViewVisibility(R.id.gw_content, View.GONE);
        v.setViewVisibility(R.id.gw_empty, View.VISIBLE);
        v.setImageViewResource(R.id.gw_empty_i, R.drawable.gw_ic_play);
        v.setTextViewText(R.id.gw_empty_t1, t1);
        v.setTextViewText(R.id.gw_empty_t2, t2);
        return v;
    }

    private static final int[] CELL = { R.id.gw_c0, R.id.gw_c1, R.id.gw_c2 };
    private static final int[] POSTER = { R.id.gw_p0, R.id.gw_p1, R.id.gw_p2 };
    private static final int[] TITLE = { R.id.gw_t0, R.id.gw_t1, R.id.gw_t2 };
    private static final int[] SUB = { R.id.gw_s0, R.id.gw_s1, R.id.gw_s2 };

    private static RemoteViews buildContinue(Context c, Data d, int w, int h) {
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.gw_continue);
        v.setOnClickPendingIntent(android.R.id.background, open(c, 100, null));
        if (d.cont.isEmpty()) return empty(v, Lang.t(c, "Nada reciente", "Nothing recent"), Lang.t(c, "Juega a algo y aparecerá aquí", "Play something and it will show up here"));
        boolean wide = w >= 200;
        int cols = wide ? 3 : 2;
        boolean titles = wide, subs = wide && h >= 180;
        v.setViewVisibility(R.id.gw_head, h >= 140 ? View.VISIBLE : View.GONE);
        v.setTextViewText(R.id.gw_title, Lang.t(c, "Seguir jugando", "Continue playing"));
        v.setInt(R.id.gw_dot, "setColorFilter", d.t1);
        for (int i = 0; i < 3; i++) {
            if (i >= cols) { v.setViewVisibility(CELL[i], View.GONE); continue; }
            if (i >= d.cont.size()) { v.setViewVisibility(CELL[i], View.INVISIBLE); continue; }   // el hueco se mantiene: las carátulas no se estiran
            Game g = d.cont.get(i);
            v.setViewVisibility(CELL[i], View.VISIBLE);
            v.setImageViewBitmap(POSTER[i], cover(c, g, false));
            v.setContentDescription(POSTER[i], g.title);
            v.setViewVisibility(TITLE[i], titles ? View.VISIBLE : View.GONE);
            v.setTextViewText(TITLE[i], g.title);
            v.setViewVisibility(SUB[i], subs && !g.sub.isEmpty() ? View.VISIBLE : View.GONE);
            v.setTextViewText(SUB[i], g.sub);
            v.setOnClickPendingIntent(CELL[i], open(c, 101 + i, g.href));
        }
        return v;
    }

    private static RemoteViews buildDaily(Context c, Data d) {
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.gw_daily);
        v.setOnClickPendingIntent(android.R.id.background, open(c, 110, d.daily == null ? null : d.daily.href));
        if (d.daily == null) return empty(v, Lang.t(c, "Sin propuesta", "No suggestion"), Lang.t(c, "Añade un equipo y te recomendaremos algo", "Add a PC and we will suggest something"));
        v.setTextViewText(R.id.gw_label, Lang.t(c, "Juego del día", "Game of the day"));
        v.setTextColor(R.id.gw_label, d.t1);
        v.setImageViewBitmap(R.id.gw_img, cover(c, d.daily, false));
        v.setContentDescription(R.id.gw_img, d.daily.title);
        v.setTextViewText(R.id.gw_name, d.daily.title);
        v.setViewVisibility(R.id.gw_sub, d.daily.sub.isEmpty() ? View.GONE : View.VISIBLE);
        v.setTextViewText(R.id.gw_sub, d.daily.sub);
        return v;
    }

    private static RemoteViews buildRunning(Context c, Data d) {
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.gw_running);
        v.setOnClickPendingIntent(android.R.id.background, open(c, 120, d.running == null ? null : d.running.href));
        if (d.running == null) return empty(v, Lang.t(c, "Nada en marcha", "Nothing running"), Lang.t(c, "Cuando abras un juego saldrá aquí", "When you open a game it will show up here"));
        v.setTextViewText(R.id.gw_label, Lang.t(c, "En juego", "Now playing"));
        v.setImageViewBitmap(R.id.gw_img, cover(c, d.running, false));
        v.setTextViewText(R.id.gw_name, d.running.title);
        v.setTextViewText(R.id.gw_sub, d.running.host.isEmpty() ? Lang.t(c, "Toca para volver", "Tap to go back") : d.running.host + Lang.t(c, " · toca para volver", " · tap to go back"));
        return v;
    }

    // ------------------------------------------------------------------ carátulas (de la caché de Covers)
    private static final LruCache<String, Bitmap> CACHE = new LruCache<String, Bitmap>(8 * 1024 * 1024) {
        @Override protected int sizeOf(String k, Bitmap b) { return b.getByteCount(); }
    };
    private static final int BW = 280, BH = 420;

    /** Carátula horneada: a todo el ancho (como en la app), centrada y con esquinas redondeadas. Sin carátula en caché: un marcador. */
    private static Bitmap cover(Context c, Game g, boolean unused) {
        if (!UUID.matcher(g.uuid).matches()) return placeholder();
        File f = new File(new File(c.getCacheDir(), "rg-covers"), g.uuid + "-" + g.id + ".img");
        String key = f.getName() + ":" + f.lastModified() + ":" + f.length();
        Bitmap hit = CACHE.get(key);
        if (hit != null) return hit;
        if (!f.isFile() || f.length() == 0) return placeholder();
        try {
            BitmapFactory.Options o = new BitmapFactory.Options();
            o.inJustDecodeBounds = true;
            BitmapFactory.decodeFile(f.getAbsolutePath(), o);
            if (o.outWidth <= 0 || o.outHeight <= 0) return placeholder();
            int sample = 1;
            while (o.outWidth / (sample * 2) >= BW) sample *= 2;
            o = new BitmapFactory.Options();
            o.inSampleSize = sample;
            Bitmap src = BitmapFactory.decodeFile(f.getAbsolutePath(), o);
            if (src == null) return placeholder();
            Bitmap out = Bitmap.createBitmap(BW, BH, Bitmap.Config.ARGB_8888);
            Canvas cv = new Canvas(out);
            Path clip = new Path();
            clip.addRoundRect(new RectF(0, 0, BW, BH), 28, 28, Path.Direction.CW);
            cv.clipPath(clip);
            cv.drawColor(0xFF12182A);
            float h = src.getHeight() * (BW / (float) src.getWidth());   // ajustada al ancho; si sobra alto se recorta arriba y abajo
            Paint p = new Paint(Paint.ANTI_ALIAS_FLAG | Paint.FILTER_BITMAP_FLAG);
            cv.drawBitmap(src, null, new RectF(0, (BH - h) / 2f, BW, (BH + h) / 2f), p);
            src.recycle();
            CACHE.put(key, out);
            return out;
        } catch (Throwable e) { return placeholder(); }
    }

    private static Bitmap placeholder() {
        Bitmap out = Bitmap.createBitmap(BW, BH, Bitmap.Config.ARGB_8888);
        Canvas cv = new Canvas(out);
        Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
        p.setColor(0xFF1B2440);
        cv.drawRoundRect(new RectF(0, 0, BW, BH), 28, 28, p);
        p.setColor(0x33FFFFFF);
        Path tri = new Path();
        tri.moveTo(BW * 0.4f, BH * 0.42f); tri.lineTo(BW * 0.4f, BH * 0.58f); tri.lineTo(BW * 0.62f, BH * 0.5f); tri.close();
        cv.drawPath(tri, p);
        return out;
    }

    // ------------------------------------------------------------------ toques
    /** Abre RaspiActivity (singleTask) con «open» = hash de la web (o solo la app si es null). requestCode y dato únicos por elemento; inmutable. */
    private static PendingIntent open(Context c, int req, String hash) {
        Intent i = new Intent(c, RaspiActivity.class).setData(Uri.parse("raspigames-widget://r/" + req))
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        if (hash != null) i.putExtra(RaspiActivity.EXTRA_OPEN, hash);
        return PendingIntent.getActivity(c, req, i, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }
}
