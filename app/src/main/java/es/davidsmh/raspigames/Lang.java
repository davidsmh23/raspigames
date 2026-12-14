package es.davidsmh.raspigames;

import android.content.Context;

import java.util.Locale;

/**
 * Idioma de la app para los textos nativos (widgets, avisos del actualizador): el que eligió el usuario en Ajustes → Idioma (la web lo pasa con setLang)
 * y, si aún no eligió, el del dispositivo (español si es español; si no, inglés).
 */
final class Lang {
    private Lang() { }
    private static final String PREFS = "raspigames_lang";

    /** l = "es" | "en" (la web manda el idioma ya resuelto: el elegido o el del dispositivo si es «Automático»). */
    static void set(Context c, String l) {
        if (!"es".equals(l) && !"en".equals(l)) return;
        c.getApplicationContext().getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putString("lang", l).apply();
    }

    static boolean es(Context c) {
        String l = c.getApplicationContext().getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString("lang", null);
        if (l == null) l = Locale.getDefault().getLanguage();
        return "es".equals(l);
    }

    /** Elige el texto según el idioma de la app. */
    static String t(Context c, String es, String en) { return es(c) ? es : en; }
}
