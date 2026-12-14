package io.github.braeubjoern.vibelife.tv;

import android.content.Context;
import android.net.ConnectivityManager;
import android.net.LinkAddress;
import android.net.LinkProperties;
import android.net.Network;
import android.net.nsd.NsdManager;
import android.net.nsd.NsdServiceInfo;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;

import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.Inet4Address;
import java.net.InetAddress;
import java.net.URL;
import java.util.ArrayDeque;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * Finds VibeLife servers in the network in two ways at once:
 * 1. the service _vibelife._tcp that every server announces (mDNS/DNS-SD, Android's NsdManager),
 * 2. as a fallback for routers that block multicast: asking every address of the own /24 network
 *    on the usual ports for /healthz.
 * Every candidate is checked with /healthz before it is reported, so only running servers show up.
 */
final class Discovery {
    interface Listener {
        /** Called on the main thread, once per server. */
        void onServer(Server server);
    }

    private static final String SERVICE_TYPE = "_vibelife._tcp";
    private static final int[] SCAN_PORTS = {3000, 3001, 3002};

    private final Context context;
    private final Listener listener;
    private final Handler main = new Handler(Looper.getMainLooper());
    private final Set<String> seen = new HashSet<>();
    private NsdManager nsd;
    private NsdManager.DiscoveryListener discovery;
    private ExecutorService pool;
    // NsdManager.resolveService handles one request at a time before Android 14.
    private final ArrayDeque<NsdServiceInfo> toResolve = new ArrayDeque<>();
    private boolean resolving;
    private boolean running;

    Discovery(Context context, Listener listener) {
        this.context = context.getApplicationContext();
        this.listener = listener;
    }

    void start() {
        stop();
        running = true;
        synchronized (seen) {
            seen.clear();
        }
        pool = Executors.newFixedThreadPool(48);
        startNsd();
        pool.execute(this::scan);
    }

    void stop() {
        running = false;
        if (nsd != null && discovery != null) {
            try {
                nsd.stopServiceDiscovery(discovery);
            } catch (RuntimeException ignored) {
                // not running
            }
        }
        discovery = null;
        toResolve.clear();
        resolving = false;
        if (pool != null) pool.shutdownNow();
        pool = null;
    }

    // ------------------------------------------------------------ mDNS / DNS-SD

    private void startNsd() {
        nsd = (NsdManager) context.getSystemService(Context.NSD_SERVICE);
        if (nsd == null) return;
        discovery = new NsdManager.DiscoveryListener() {
            @Override public void onDiscoveryStarted(String type) { }
            @Override public void onDiscoveryStopped(String type) { }
            @Override public void onStartDiscoveryFailed(String type, int error) { }
            @Override public void onStopDiscoveryFailed(String type, int error) { }
            @Override public void onServiceLost(NsdServiceInfo info) { }

            @Override
            public void onServiceFound(NsdServiceInfo info) {
                main.post(() -> resolve(info));
            }
        };
        try {
            nsd.discoverServices(SERVICE_TYPE, NsdManager.PROTOCOL_DNS_SD, discovery);
        } catch (RuntimeException e) {
            discovery = null;
        }
    }

    private void resolve(NsdServiceInfo info) {
        if (!running) return;
        if (Build.VERSION.SDK_INT >= 34) {
            resolveNew(info);
            return;
        }
        toResolve.add(info);
        resolveNext();
    }

    private void resolveNew(NsdServiceInfo info) {
        if (Build.VERSION.SDK_INT < 34) return;
        NsdManager.ServiceInfoCallback[] cb = new NsdManager.ServiceInfoCallback[1];
        cb[0] = new NsdManager.ServiceInfoCallback() {
            @Override public void onServiceInfoCallbackRegistrationFailed(int error) { }
            @Override public void onServiceLost() { }
            @Override public void onServiceInfoCallbackUnregistered() { }

            @Override
            public void onServiceUpdated(NsdServiceInfo resolved) {
                found(resolved.getHostAddresses(), resolved.getPort());
                try {
                    nsd.unregisterServiceInfoCallback(cb[0]);
                } catch (RuntimeException ignored) {
                    // already gone
                }
            }
        };
        try {
            nsd.registerServiceInfoCallback(info, Runnable::run, cb[0]);
        } catch (RuntimeException ignored) {
            // the service is gone again
        }
    }

    @SuppressWarnings("deprecation") // resolveService and getHost: the way before Android 14
    private void resolveNext() {
        if (resolving || toResolve.isEmpty() || !running) return;
        resolving = true;
        NsdServiceInfo info = toResolve.poll();
        nsd.resolveService(info, new NsdManager.ResolveListener() {
            @Override
            public void onResolveFailed(NsdServiceInfo i, int error) {
                main.post(() -> {
                    resolving = false;
                    resolveNext();
                });
            }

            @Override
            public void onServiceResolved(NsdServiceInfo resolved) {
                InetAddress host = resolved.getHost();
                found(host == null ? List.of() : List.of(host), resolved.getPort());
                main.post(() -> {
                    resolving = false;
                    resolveNext();
                });
            }
        });
    }

    private void found(List<InetAddress> hosts, int port) {
        ExecutorService p = pool;
        if (p == null || p.isShutdown()) return;
        // IPv4 first: easier to read in the list, and what the server answers with anyway.
        for (InetAddress a : hosts) {
            if (a instanceof Inet4Address) {
                p.execute(() -> check("http://" + a.getHostAddress() + ":" + port, false, 3000));
                return;
            }
        }
        for (InetAddress a : hosts) {
            p.execute(() -> check("http://[" + a.getHostAddress().replaceFirst("%.*$", "") + "]:" + port, false, 3000));
            return;
        }
    }

    // ------------------------------------------------------------ network scan (fallback)

    private void scan() {
        ConnectivityManager cm = (ConnectivityManager) context.getSystemService(Context.CONNECTIVITY_SERVICE);
        if (cm == null) return;
        Network network = cm.getActiveNetwork();
        LinkProperties lp = network == null ? null : cm.getLinkProperties(network);
        if (lp == null) return;
        for (LinkAddress la : lp.getLinkAddresses()) {
            InetAddress a = la.getAddress();
            if (!(a instanceof Inet4Address) || a.isLoopbackAddress() || la.getPrefixLength() < 16) continue;
            byte[] b = a.getAddress();
            String prefix = (b[0] & 0xff) + "." + (b[1] & 0xff) + "." + (b[2] & 0xff) + ".";
            for (int port : SCAN_PORTS) {
                for (int i = 1; i < 255; i++) {
                    if (i == (b[3] & 0xff)) continue; // this TV
                    String url = "http://" + prefix + i + ":" + port;
                    ExecutorService p = pool;
                    if (p == null || p.isShutdown()) return;
                    p.execute(() -> check(url, true, 800));
                }
            }
        }
    }

    // ------------------------------------------------------------ check

    private void check(String url, boolean strict, int connectTimeout) {
        synchronized (seen) {
            if (seen.contains(url)) return;
        }
        Server s = probe(url, strict, connectTimeout);
        if (s == null || !running) return;
        synchronized (seen) {
            if (!seen.add(url)) return;
        }
        main.post(() -> {
            if (running) listener.onServer(s);
        });
    }

    /**
     * Asks url/healthz whether a VibeLife server answers there. Servers up to 0.2.6 only answer
     * {"ok": true}; strict (used for the scan) then also asks for the web manifest and wants
     * "VibeLife" in it, so other services that happen to answer /healthz do not show up.
     * Blocking: call off the main thread. Returns null if there is none.
     */
    static Server probe(String url, boolean strict, int connectTimeout) {
        HttpURLConnection c = null;
        try {
            c = (HttpURLConnection) new URL(url + "/healthz").openConnection();
            c.setConnectTimeout(connectTimeout);
            c.setReadTimeout(2000);
            c.setUseCaches(false);
            if (c.getResponseCode() != 200) return null;
            JSONObject j = new JSONObject(read(c.getInputStream()));
            if (!j.optBoolean("ok")) return null;
            String app = j.optString("app", "");
            if (!app.isEmpty() && !"vibelife".equals(app)) return null;
            if (strict && app.isEmpty() && !isVibeLife(url)) return null;
            String name = j.isNull("name") ? null : j.optString("name", null);
            String version = j.isNull("version") ? null : j.optString("version", null);
            return new Server(url, name, version);
        } catch (Exception e) {
            return null;
        } finally {
            if (c != null) c.disconnect();
        }
    }

    /** Older servers: the web manifest names the app. */
    private static boolean isVibeLife(String url) {
        HttpURLConnection c = null;
        try {
            c = (HttpURLConnection) new URL(url + "/manifest.webmanifest").openConnection();
            c.setConnectTimeout(1500);
            c.setReadTimeout(2000);
            c.setUseCaches(false);
            if (c.getResponseCode() != 200) return false;
            return "VibeLife".equals(new JSONObject(read(c.getInputStream())).optString("name"));
        } catch (Exception e) {
            return false;
        } finally {
            if (c != null) c.disconnect();
        }
    }

    /** The TV's own IPv4 address in the network, e.g. "192.168.178.31", or null. */
    static String ownAddress(Context context) {
        ConnectivityManager cm = (ConnectivityManager) context.getSystemService(Context.CONNECTIVITY_SERVICE);
        Network network = cm == null ? null : cm.getActiveNetwork();
        LinkProperties lp = network == null ? null : cm.getLinkProperties(network);
        if (lp == null) return null;
        for (LinkAddress la : lp.getLinkAddresses()) {
            InetAddress a = la.getAddress();
            if (a instanceof Inet4Address && !a.isLoopbackAddress()) return a.getHostAddress();
        }
        return null;
    }

    /** "192.168.178." for the TV's own IPv4 network, or null. */
    static String ownPrefix(Context context) {
        String own = ownAddress(context);
        return own == null ? null : own.substring(0, own.lastIndexOf('.') + 1);
    }

    private static String read(InputStream in) throws java.io.IOException {
        try (InputStream s = in; ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            byte[] buf = new byte[4096];
            int n;
            while ((n = s.read(buf)) > 0 && out.size() < 65536) out.write(buf, 0, n);
            return out.toString("UTF-8");
        }
    }
}
