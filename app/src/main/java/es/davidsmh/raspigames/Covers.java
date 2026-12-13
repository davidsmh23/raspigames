package es.davidsmh.raspigames;

import android.content.Context;
import android.webkit.WebResourceResponse;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.util.HashMap;
import java.util.Map;

/**
 * Carátulas de los juegos para el WebView: https://appassets.androidplatform.net/__cover/&lt;uuid&gt;/&lt;appId&gt;.
 *
 * La imagen la sirve el propio equipo (Moonlight/Sunshine/Wolf, petición «appasset»), así que una página https no podría
 * pedirla directamente (certificado autofirmado, http en la LAN). Se baja una vez y se guarda en la caché de la app:
 * la clave incluye el id de la app, que en Wolf cambia cuando cambia la carátula.
 */
final class Covers {
    private Covers() { }

    static WebResourceResponse serve(Context c, Hosts hosts, String path) {
        try {
            String[] p = path.split("/");   // "", "__cover", uuid, appId
            if (p.length != 4) return missing();
            String uuid = p[2];
            if (!uuid.matches("[A-Za-z0-9-]{8,64}")) return missing();   // el uuid se usa en un nombre de fichero: solo caracteres normales
            int id = Integer.parseInt(p[3]);
            File dir = new File(c.getCacheDir(), "rg-covers");
            if (!dir.isDirectory() && !dir.mkdirs()) return missing();
            File f = new File(dir, uuid + "-" + id + ".img");
            if (!f.isFile() || f.length() == 0) {
                byte[] data = hosts.boxArt(uuid, id);
                if (data == null || data.length == 0) return missing();
                File tmp = new File(dir, uuid + "-" + id + ".tmp");
                try (FileOutputStream o = new FileOutputStream(tmp)) { o.write(data); }
                if (!tmp.renameTo(f)) { tmp.delete(); return missing(); }
                Widgets.coverCached(c);   // los widgets que esperaban esta carátula se repintan
            }
            Map<String, String> h = new HashMap<>();
            h.put("Cache-Control", "max-age=86400");
            return new WebResourceResponse("image/png", null, 200, "OK", h, new FileInputStream(f));
        } catch (Exception e) {
            return missing();
        }
    }

    private static WebResourceResponse missing() {
        return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found", new HashMap<String, String>(), null);
    }
}
