package es.davidsmh.raspigames;

import android.content.Context;
import android.net.Uri;
import android.webkit.WebResourceResponse;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.MessageDigest;
import java.util.Arrays;
import java.util.HashMap;
import java.util.Map;

/**
 * Imágenes de los juegos (pósteres, portadas, logos y capturas de Steam, Wikipedia y SteamGridDB) guardadas EN EL MÓVIL:
 * https://appassets.androidplatform.net/__img?u=&lt;url&gt;. La primera vez se bajan y se guardan en los ficheros de la app;
 * después salen siempre del disco (sin conexión y sin volver a pedirlas). Solo de los servidores de imágenes que usa la app.
 * Tope de espacio: al pasar de MAX se borran las que hace más tiempo que no se ven.
 */
final class ImgCache {
    private ImgCache() { }

    private static final long MAX = 300L * 1024 * 1024;
    private static final int MAX_FILE = 15 * 1024 * 1024;
    private static int sinceTrim = 0;

    private static boolean allowed(Uri u) {
        String h = u.getHost();
        if (!"https".equals(u.getScheme()) || h == null) return false;
        h = h.toLowerCase();
        return h.endsWith(".steamstatic.com") || h.equals("steamcdn-a.akamaihd.net") || h.equals("upload.wikimedia.org") || h.equals("steamgriddb.com") || h.endsWith(".steamgriddb.com");
    }

    static WebResourceResponse serve(Context c, Uri req) {
        try {
            String src = req.getQueryParameter("u");
            if (src == null || src.length() > 2000) return missing();
            Uri u = Uri.parse(src);
            if (!allowed(u)) return missing();
            File dir = new File(c.getFilesDir(), "rg-img");
            if (!dir.isDirectory() && !dir.mkdirs()) return missing();
            File f = new File(dir, sha1(src));
            if (f.isFile() && f.length() > 0) {
                f.setLastModified(System.currentTimeMillis());   // para el orden de borrado (las menos vistas, primero)
                return ok(f);
            }
            File miss = new File(dir, sha1(src) + ".404");   // no existe en el servidor: no se insiste en un día
            if (miss.isFile() && System.currentTimeMillis() - miss.lastModified() < 86_400_000L) return missing();
            HttpURLConnection h = (HttpURLConnection) new URL(src).openConnection();
            h.setConnectTimeout(10000); h.setReadTimeout(20000);
            h.setRequestProperty("User-Agent", "RaspiGames (Android; app personal)");
            int st = h.getResponseCode();
            if (st == 404 || st == 410) { new FileOutputStream(miss).close(); return missing(); }
            if (st != 200) return missing();
            File tmp = new File(dir, sha1(src) + ".tmp");
            long n = 0;
            try (InputStream in = h.getInputStream(); FileOutputStream o = new FileOutputStream(tmp)) {
                byte[] buf = new byte[32768]; int r;
                while ((r = in.read(buf)) > 0) { n += r; if (n > MAX_FILE) throw new IllegalStateException("grande"); o.write(buf, 0, r); }
            } catch (Exception e) { tmp.delete(); throw e; }
            if (n == 0 || !tmp.renameTo(f)) { tmp.delete(); return missing(); }
            if (++sinceTrim >= 40) { sinceTrim = 0; trim(dir); }
            return ok(f);
        } catch (Exception e) {
            return missing();
        }
    }

    private static WebResourceResponse ok(File f) throws Exception {
        Map<String, String> h = new HashMap<>();
        h.put("Cache-Control", "max-age=31536000");
        h.put("Access-Control-Allow-Origin", "*");   // el logo se lee en un lienzo para saber si es oscuro (logoCheck)
        return new WebResourceResponse(mime(f), null, 200, "OK", h, new FileInputStream(f));
    }

    /** Tipo por los primeros bytes (las URLs no siempre llevan extensión). */
    private static String mime(File f) {
        byte[] b = new byte[12];
        try (FileInputStream in = new FileInputStream(f)) { if (in.read(b) < 4) return "application/octet-stream"; } catch (Exception e) { return "application/octet-stream"; }
        if ((b[0] & 0xff) == 0x89 && b[1] == 'P' && b[2] == 'N' && b[3] == 'G') return "image/png";
        if ((b[0] & 0xff) == 0xff && (b[1] & 0xff) == 0xd8) return "image/jpeg";
        if (b[0] == 'R' && b[1] == 'I' && b[2] == 'F' && b[3] == 'F' && b[8] == 'W' && b[9] == 'E') return "image/webp";
        if (b[0] == 'G' && b[1] == 'I' && b[2] == 'F') return "image/gif";
        if (b[0] == '<' || (b[0] & 0xff) == 0xef) return "image/svg+xml";
        return "application/octet-stream";
    }

    private static synchronized void trim(File dir) {
        File[] all = dir.listFiles();
        if (all == null) return;
        long total = 0;
        for (File x : all) total += x.length();
        if (total <= MAX) return;
        Arrays.sort(all, (a, b) -> Long.compare(a.lastModified(), b.lastModified()));
        for (File x : all) { if (total <= MAX * 8 / 10) break; total -= x.length(); x.delete(); }
    }

    private static String sha1(String s) throws Exception {
        byte[] d = MessageDigest.getInstance("SHA-1").digest(s.getBytes("UTF-8"));
        StringBuilder sb = new StringBuilder();
        for (byte x : d) sb.append(String.format("%02x", x));
        return sb.toString();
    }

    private static WebResourceResponse missing() {
        return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found", new HashMap<String, String>(), null);
    }
}
