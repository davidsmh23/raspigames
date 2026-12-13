package es.davidsmh.raspigames;

import android.app.Activity;
import android.app.Service;
import android.content.ComponentName;
import android.content.Intent;
import android.content.ServiceConnection;
import android.os.IBinder;

import com.limelight.binding.PlatformBinding;
import com.limelight.binding.crypto.AndroidCryptoProvider;
import com.limelight.computers.ComputerManagerListener;
import com.limelight.computers.ComputerManagerService;
import com.limelight.nvstream.http.ComputerDetails;
import com.limelight.nvstream.http.NvApp;
import com.limelight.nvstream.http.NvHTTP;
import com.limelight.nvstream.http.PairingManager;
import com.limelight.nvstream.http.PairingManager.PairState;
import com.limelight.nvstream.wol.WakeOnLanSender;
import com.limelight.utils.CacheHelper;
import com.limelight.utils.ServerHelper;

import org.json.JSONArray;
import org.json.JSONObject;
import org.xmlpull.v1.XmlPullParserException;

import java.io.ByteArrayOutputStream;
import java.io.FileNotFoundException;
import java.io.IOException;
import java.io.InputStream;
import java.io.StringReader;
import java.net.UnknownHostException;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.Semaphore;

/**
 * Envoltorio del servicio de Moonlight (ComputerManagerService) para la interfaz web de RaspiGames.
 *
 * Toda la parte de red y protocolo (descubrimiento, emparejamiento con PIN, lista de apps, lanzar y cerrar sesiones)
 * es la de Moonlight sin tocar; esta clase solo la llama como lo hace la pantalla original (PcView/AppView) y
 * convierte el resultado a JSON para la web. Los resultados llegan a la web como eventos (Sink.event).
 */
final class Hosts {
    /** Salida hacia la web: window.RG.ev(tipo, json). Se puede llamar desde cualquier hilo. */
    interface Sink { void event(String type, String json); }

    private final Activity act;
    private final Sink sink;
    private volatile ComputerManagerService.ComputerManagerBinder binder;
    private boolean bound, polling, foreground;
    private final Object pollLock = new Object();
    private final Map<String, String> snap = new LinkedHashMap<>();   // uuid -> JSON del equipo
    private final Map<String, ComputerManagerService.ApplistPoller> pollers = new HashMap<>();
    private String lastPushed = "";
    private final Semaphore artSlots = new Semaphore(4);   // carátulas: pocas peticiones a la vez

    Hosts(Activity act, Sink sink) { this.act = act; this.sink = sink; }

    private static String q(String s) { return JSONObject.quote(s == null ? "" : s); }

    // ------------------------------------------------------------------ ciclo de vida
    private final ServiceConnection conn = new ServiceConnection() {
        @Override public void onServiceConnected(ComponentName name, IBinder b) {
            final ComputerManagerService.ComputerManagerBinder lb = (ComputerManagerService.ComputerManagerBinder) b;
            new Thread(() -> {
                lb.waitForReady();   // espera a que el servicio esté listo sin bloquear la interfaz
                binder = lb;
                startUpdates();
                new AndroidCryptoProvider(act).getClientCertificate();   // genera la clave del cliente ya, para no retrasar el descubrimiento
            }, "rg-hosts-bind").start();
        }
        @Override public void onServiceDisconnected(ComponentName name) { binder = null; }
    };

    void attach() {
        foreground = true;   // se asume en primer plano al crear (como PcView) para no perder la carrera con onResume
        bound = act.bindService(new Intent(act, ComputerManagerService.class), conn, Service.BIND_AUTO_CREATE);
    }

    void detach() {
        stopUpdates(false);
        stopPollers();
        if (bound) { try { act.unbindService(conn); } catch (Exception ignored) { } bound = false; }
        binder = null;
    }

    void resume() { foreground = true; startUpdates(); }
    void pause() { foreground = false; stopUpdates(false); stopPollers(); }

    private void startUpdates() {
        synchronized (pollLock) {
            ComputerManagerService.ComputerManagerBinder b = binder;
            if (b == null || polling || !foreground) return;
            polling = true;
            b.startPolling(new ComputerManagerListener() {
                @Override public void notifyComputerUpdated(ComputerDetails d) { onUpdate(d); }
            });
        }
    }

    private void stopUpdates(boolean wait) {
        synchronized (pollLock) {
            ComputerManagerService.ComputerManagerBinder b = binder;
            if (b == null || !polling) return;
            b.stopPolling();
            if (wait) b.waitForPollingStopped();
            polling = false;
        }
    }

    private void stopPollers() {
        synchronized (pollers) {
            for (ComputerManagerService.ApplistPoller p : pollers.values()) p.stop();
            pollers.clear();
        }
    }

    // ------------------------------------------------------------------ estado de los equipos
    private void onUpdate(ComputerDetails d) {
        if (d == null || d.uuid == null) return;
        String js = toJson(d);
        synchronized (snap) { snap.put(d.uuid, js); }
        if (d.pairState == PairState.PAIRED) ensureApplist(d);   // la lista de apps solo se pide a equipos emparejados
        push();
    }

    private void ensureApplist(ComputerDetails d) {
        ComputerManagerService.ComputerManagerBinder b = binder;
        if (b == null || !foreground) return;
        synchronized (pollers) {
            if (pollers.containsKey(d.uuid)) return;
            ComputerManagerService.ApplistPoller p = b.createAppListPoller(d);
            pollers.put(d.uuid, p);
            p.start();
        }
    }

    private void push() {
        String all;
        synchronized (snap) {
            StringBuilder sb = new StringBuilder("[");
            boolean first = true;
            for (String s : snap.values()) { if (!first) sb.append(','); sb.append(s); first = false; }
            all = sb.append(']').toString();
            if (all.equals(lastPushed)) return;   // sin cambios: no molestar a la web
            lastPushed = all;
        }
        sink.event("hosts", all);
    }

    /** Equipos conocidos ahora mismo (JSON). Vacío hasta que el servicio informe del primero. */
    String snapshot() {
        synchronized (snap) {
            StringBuilder sb = new StringBuilder("[");
            boolean first = true;
            for (String s : snap.values()) { if (!first) sb.append(','); sb.append(s); first = false; }
            return sb.append(']').toString();
        }
    }

    private static String toJson(ComputerDetails d) {
        try {
            JSONObject o = new JSONObject();
            o.put("uuid", d.uuid);
            o.put("name", d.name == null ? "" : d.name);
            o.put("state", d.state == null ? "unknown" : d.state.name().toLowerCase(Locale.ROOT));
            o.put("pair", d.pairState == null ? "unknown" : d.pairState.name().toLowerCase(Locale.ROOT));
            o.put("addr", d.activeAddress == null ? JSONObject.NULL : d.activeAddress.toString());
            o.put("manual", d.manualAddress == null ? JSONObject.NULL : d.manualAddress.toString());
            o.put("local", d.localAddress == null ? JSONObject.NULL : d.localAddress.toString());
            o.put("remote", d.remoteAddress == null ? JSONObject.NULL : d.remoteAddress.toString());
            o.put("mac", d.macAddress != null);
            o.put("running", d.runningGameId);
            String raw = d.rawAppList;
            o.put("apps", raw == null ? 0 : raw.hashCode());   // cambia cuando cambia la lista: la web vuelve a pedirla
            return o.toString();
        } catch (Exception e) {
            return "{}";
        }
    }

    private ComputerDetails details(String uuid) {
        ComputerManagerService.ComputerManagerBinder b = binder;
        return b == null || uuid == null ? null : b.getComputer(uuid);
    }

    /** Lista de apps/juegos de un equipo (JSON). Si aún no hay conexión usa la que Moonlight guardó en caché. */
    String apps(String uuid) {
        try {
            String raw = null;
            ComputerDetails d = details(uuid);
            if (d != null) raw = d.rawAppList;
            if (raw == null || raw.isEmpty()) {
                try (InputStream in = CacheHelper.openCacheFileForInput(act.getCacheDir(), "applist", uuid)) {
                    raw = CacheHelper.readInputStreamToString(in);
                } catch (IOException ignored) { raw = null; }
            }
            if (raw == null || raw.isEmpty()) return "[]";
            List<NvApp> list = NvHTTP.getAppListByReader(new StringReader(raw));
            JSONArray a = new JSONArray();
            for (NvApp x : list) {
                a.put(new JSONObject().put("id", x.getAppId()).put("name", x.getAppName()).put("hdr", x.isHdrSupported()));
            }
            return a.toString();
        } catch (Exception e) {
            return "[]";
        }
    }

    /** Carátula de un juego (bytes de la imagen) o null. Lo llama Covers desde un hilo de red del WebView. */
    byte[] boxArt(String uuid, int appId) throws IOException {
        ComputerManagerService.ComputerManagerBinder b = binder;
        ComputerDetails d = details(uuid);
        if (b == null || d == null || d.activeAddress == null || d.state != ComputerDetails.State.ONLINE) return null;
        try {
            artSlots.acquire();
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            return null;
        }
        try {
            NvHTTP http = new NvHTTP(d.activeAddress, d.httpsPort, b.getUniqueId(), d.serverCert, PlatformBinding.getCryptoProvider(act));
            try (InputStream in = http.getBoxArt(new NvApp("", appId, false))) {
                if (in == null) return null;
                ByteArrayOutputStream bo = new ByteArrayOutputStream();
                byte[] buf = new byte[16384];
                int n;
                while ((n = in.read(buf)) > 0) bo.write(buf, 0, n);
                return bo.toByteArray();
            }
        } finally {
            artSlots.release();
        }
    }

    // ------------------------------------------------------------------ acciones
    private void result(String type, String uuid, boolean ok, String msg) {
        sink.event(type, "{\"uuid\":" + q(uuid) + ",\"ok\":" + ok + ",\"msg\":" + q(msg) + "}");
    }

    /** Añade un equipo por IP o nombre (opcionalmente con puerto: 192.168.1.50 o 192.168.1.50:47989). */
    void add(final String raw) {
        new Thread(() -> {
            boolean ok = false;
            String msg;
            try {
                ComputerManagerService.ComputerManagerBinder b = waitBinder();
                if (b == null) throw new IllegalStateException("notready");
                String host = raw == null ? "" : raw.trim().replaceFirst("(?i)^https?://", "").replaceAll("/.*$", "");
                int port = NvHTTP.DEFAULT_HTTP_PORT;
                if (host.startsWith("[")) {   // IPv6 con corchetes: [::1]:47989
                    int e = host.indexOf(']');
                    if (e < 0) throw new IllegalArgumentException("invalid");
                    if (host.length() > e + 2 && host.charAt(e + 1) == ':') port = Integer.parseInt(host.substring(e + 2));
                    host = host.substring(1, e);
                } else if (host.indexOf(':') > 0 && host.indexOf(':') == host.lastIndexOf(':')) {   // host:puerto (una sola «:»)
                    port = Integer.parseInt(host.substring(host.indexOf(':') + 1));
                    host = host.substring(0, host.indexOf(':'));
                }
                if (host.isEmpty()) throw new IllegalArgumentException("invalid");
                ComputerDetails d = new ComputerDetails();
                d.manualAddress = new ComputerDetails.AddressTuple(host, port);
                ok = b.addComputerBlocking(d);
                msg = ok ? "ok" : "unreachable";
            } catch (IllegalArgumentException e) {   // incluye NumberFormatException (puerto) y direcciones mal formadas
                msg = "invalid";
            } catch (IllegalStateException e) {
                msg = "notready";
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
                msg = "interrupted";
            }
            sink.event("add", "{\"ok\":" + ok + ",\"msg\":" + q(msg) + ",\"input\":" + q(raw) + "}");
        }, "rg-add").start();
    }

    private ComputerManagerService.ComputerManagerBinder waitBinder() throws InterruptedException {
        for (int i = 0; i < 40 && binder == null; i++) Thread.sleep(250);   // hasta 10 s
        return binder;
    }

    void remove(String uuid) {
        ComputerManagerService.ComputerManagerBinder b = binder;
        ComputerDetails d = details(uuid);
        if (b == null || d == null) return;
        synchronized (pollers) {
            ComputerManagerService.ApplistPoller p = pollers.remove(uuid);
            if (p != null) p.stop();
        }
        b.removeComputer(d);
        synchronized (snap) { snap.remove(uuid); }
        push();
    }

    /** Empareja: genera un PIN, avisa a la web para que lo enseñe y espera a que se introduzca en el servidor. */
    void pair(final String uuid) {
        final ComputerManagerService.ComputerManagerBinder b = binder;
        final ComputerDetails c = details(uuid);
        if (b == null || c == null) { result("pair", uuid, false, "notready"); return; }
        if (c.state == ComputerDetails.State.OFFLINE || c.activeAddress == null) { result("pair", uuid, false, "offline"); return; }
        new Thread(() -> {
            boolean ok = false;
            String code;
            try {
                stopUpdates(true);   // sin sondeos mientras se empareja, como la pantalla original
                NvHTTP http = new NvHTTP(ServerHelper.getCurrentAddressFromComputer(c), c.httpsPort, b.getUniqueId(), c.serverCert,
                        PlatformBinding.getCryptoProvider(act));
                if (http.getPairState() == PairState.PAIRED) {
                    ok = true;
                    code = "ok";
                } else {
                    final String pin = PairingManager.generatePinString();
                    sink.event("pin", "{\"uuid\":" + q(uuid) + ",\"pin\":" + q(pin) + "}");
                    PairingManager pm = http.getPairingManager();
                    PairState ps = pm.pair(http.getServerInfo(true), pin);   // bloquea hasta que se teclea el PIN en el servidor
                    if (ps == PairState.PIN_WRONG) code = "wrong_pin";
                    else if (ps == PairState.FAILED) code = c.runningGameId != 0 ? "ingame" : "fail";
                    else if (ps == PairState.ALREADY_IN_PROGRESS) code = "inprogress";
                    else if (ps == PairState.PAIRED) {
                        ok = true;
                        code = "ok";
                        ComputerDetails live = b.getComputer(uuid);
                        if (live != null) live.serverCert = pm.getPairedCert();   // fija el certificado del servidor para HTTPS
                        b.invalidateStateForComputer(uuid);   // fuerza a releer el estado de emparejamiento
                    } else code = "fail";
                }
            } catch (UnknownHostException e) {
                code = "unknownhost";
            } catch (FileNotFoundException e) {
                code = "404";
            } catch (XmlPullParserException | IOException e) {
                code = "error:" + e.getMessage();
            }
            result("pair", uuid, ok, code);
            startUpdates();   // reanuda los sondeos
        }, "rg-pair").start();
    }

    void unpair(final String uuid) {
        final ComputerManagerService.ComputerManagerBinder b = binder;
        final ComputerDetails c = details(uuid);
        if (b == null || c == null) { result("unpair", uuid, false, "notready"); return; }
        if (c.state == ComputerDetails.State.OFFLINE || c.activeAddress == null) { result("unpair", uuid, false, "offline"); return; }
        new Thread(() -> {
            boolean ok = false;
            String code;
            try {
                NvHTTP http = new NvHTTP(ServerHelper.getCurrentAddressFromComputer(c), c.httpsPort, b.getUniqueId(), c.serverCert,
                        PlatformBinding.getCryptoProvider(act));
                if (http.getPairState() == PairState.PAIRED) {
                    http.unpair();
                    ok = http.getPairState() == PairState.NOT_PAIRED;
                    code = ok ? "ok" : "fail";
                } else code = "notpaired";
            } catch (UnknownHostException e) {
                code = "unknownhost";
            } catch (FileNotFoundException e) {
                code = "404";
            } catch (XmlPullParserException | IOException e) {
                code = "error:" + e.getMessage();
            }
            result("unpair", uuid, ok, code);
        }, "rg-unpair").start();
    }

    void wake(final String uuid) {
        final ComputerDetails c = details(uuid);
        if (c == null) { result("wake", uuid, false, "notready"); return; }
        if (c.state == ComputerDetails.State.ONLINE) { result("wake", uuid, false, "online"); return; }
        if (c.macAddress == null) { result("wake", uuid, false, "nomac"); return; }
        new Thread(() -> {
            try {
                WakeOnLanSender.sendWolPacket(c);
                result("wake", uuid, true, "sent");
            } catch (IOException e) {
                result("wake", uuid, false, "fail");
            }
        }, "rg-wol").start();
    }

    /** Abre la pantalla de streaming de Moonlight (Game). Reanuda si el juego ya estaba en marcha. */
    void launch(final String uuid, final int appId, final String name, final boolean hdr) {
        act.runOnUiThread(() -> {
            ComputerManagerService.ComputerManagerBinder b = binder;
            ComputerDetails d = details(uuid);
            if (b == null || d == null) { result("launch", uuid, false, "notready"); return; }
            ServerHelper.doStart(act, new NvApp(name == null ? "" : name, appId, hdr), d, b);
        });
    }

    /** Cierra el juego que esté en marcha en el equipo. Avisa a la web al terminar (haya ido bien o no). */
    void quit(final String uuid) {
        act.runOnUiThread(() -> {
            ComputerManagerService.ComputerManagerBinder b = binder;
            ComputerDetails d = details(uuid);
            if (b == null || d == null) { result("quit", uuid, false, "notready"); return; }
            ServerHelper.doQuit(act, d, new NvApp("app", 0, false), b, () -> result("quit", uuid, true, "done"));
        });
    }
}
