package io.github.braeubjoern.vibelife.tv;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.net.wifi.WifiManager;
import android.os.Build;
import android.os.IBinder;
import android.os.PowerManager;
import android.util.Log;

import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;

/**
 * Runs the VibeLife server (server.js from the repository) on this TV as a foreground service.
 * Node.js (built for Android, see android-tv/node) comes in the APK as lib/<abi>/libnode.so and
 * runs as a child process; stopping the service stops that process.
 *
 * The server files come packed in assets/server.zip and are unpacked into the app's files on the
 * first start of each app version. Game state, PIN and log are kept in files/data.
 */
public class ServerService extends Service {
    static final int PORT = 3000;
    static final String LOCAL_URL = "http://localhost:" + PORT;
    /** Server output in files/, shown by the app when the server does not start. */
    static final String LOG = "server.log";
    /** Last line of the log once the server has ended. */
    static final String ENDED = "### server ended";
    private static final String EXTRA_PIN = "pin";
    private String firstPin; // handed to the server once; only its hash is stored (data/admin.json)
    private static final String TAG = "VibeLifeServer";
    private static final String CHANNEL = "server";
    private static final int NOTIFICATION = 1;

    private WifiManager.MulticastLock multicast;
    private WifiManager.WifiLock wifi;
    private PowerManager.WakeLock cpu;
    private java.lang.Process node; // the running server, or null
    private boolean stopping;
    private volatile boolean running;

    /** True once a PIN is stored: the server has been set up before. */
    static boolean hasPin(Context c) {
        return new File(new File(c.getFilesDir(), "data"), "admin.json").isFile();
    }

    /** Starts the server; pin (may be null) becomes the first admin PIN if none is stored yet. */
    static void start(Context c, String pin) {
        Intent i = new Intent(c, ServerService.class);
        if (pin != null) i.putExtra(EXTRA_PIN, pin);
        if (Build.VERSION.SDK_INT >= 26) c.startForegroundService(i);
        else c.startService(i);
    }

    static void stop(Context c) {
        c.stopService(new Intent(c, ServerService.class));
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        showNotification();
        if (node == null && !running) {
            running = true;
            if (intent != null) firstPin = intent.getStringExtra(EXTRA_PIN);
            holdLocks();
            new Thread(this::run, "node").start();
        }
        return START_NOT_STICKY; // no restart loop if it fails; the app starts it again
    }

    private void run() {
        File log = new File(getFilesDir(), LOG);
        try {
            File server = unpack();
            File data = new File(getFilesDir(), "data");
            if (!data.isDirectory() && !data.mkdirs()) throw new IOException("cannot create " + data);
            String libs = getApplicationInfo().nativeLibraryDir;
            ProcessBuilder pb = new ProcessBuilder(new File(libs, "libnode.so").getPath(), new File(server, "server.js").getPath())
                    .directory(server)
                    .redirectErrorStream(true);
            java.util.Map<String, String> env = pb.environment();
            env.put("LD_LIBRARY_PATH", libs); // libc++_shared.so
            env.put("PORT", String.valueOf(PORT));
            env.put("OPEN_BROWSER", "0");
            env.put("STATE_FILE", new File(data, "state.json").getPath());
            env.put("HOME", getFilesDir().getPath());
            env.put("TMPDIR", getCacheDir().getPath());
            if (firstPin != null) env.put("INITIAL_PIN", firstPin); // server.js stores it hashed
            firstPin = null;
            synchronized (this) {
                if (stopping) return;
                node = pb.start();
            }
            // Output into the log, new for each start (ProcessBuilder.Redirect needs API 26).
            try (java.io.InputStream in = node.getInputStream(); OutputStream out = new FileOutputStream(log)) {
                byte[] buf = new byte[8192];
                int n;
                while ((n = in.read(buf)) > 0) {
                    out.write(buf, 0, n);
                    out.flush();
                }
            }
            int code = node.waitFor();
            Log.w(TAG, "server ended with code " + code);
            appendLog(ENDED + " (code " + code + ")");
        } catch (Throwable e) {
            Log.e(TAG, "server could not start", e);
            appendLog(Log.getStackTraceString(e) + ENDED);
        } finally {
            synchronized (this) {
                node = null;
                running = false;
            }
        }
        if (!stopping) stopSelf();
    }

    private void appendLog(String text) {
        try (OutputStream out = new FileOutputStream(new File(getFilesDir(), LOG), true)) {
            out.write((text + "\n").getBytes(StandardCharsets.UTF_8));
        } catch (IOException ignored) {
        }
    }

    /** The last lines of the server log, or "" (for the app, from its own process). */
    static String logTail(Context c, int lines) {
        File f = new File(c.getFilesDir(), LOG);
        if (!f.isFile()) return "";
        try {
            String[] all = readText(f).trim().split("\n");
            StringBuilder b = new StringBuilder();
            for (int i = Math.max(0, all.length - lines); i < all.length; i++) b.append(all[i]).append('\n');
            return b.toString().trim();
        } catch (IOException e) {
            return "";
        }
    }

    static boolean ended(Context c) {
        return logTail(c, 1).contains(ENDED);
    }

    /** assets/server.zip → files/server, once per app version. */
    private File unpack() throws IOException {
        File dir = new File(getFilesDir(), "server");
        File marker = new File(dir, ".version");
        String version = BuildConfig.VERSION_NAME + "/" + BuildConfig.VERSION_CODE + "/" + lastUpdate();
        if (marker.isFile() && version.equals(readText(marker))) return dir;
        delete(dir);
        String root = dir.getCanonicalPath() + File.separator;
        byte[] buf = new byte[65536];
        try (ZipInputStream zip = new ZipInputStream(getAssets().open("server.zip"))) {
            ZipEntry e;
            while ((e = zip.getNextEntry()) != null) {
                File f = new File(dir, e.getName());
                if (!f.getCanonicalPath().startsWith(root)) throw new IOException("bad entry " + e.getName());
                if (e.isDirectory()) {
                    if (!f.isDirectory() && !f.mkdirs()) throw new IOException("cannot create " + f);
                    continue;
                }
                File parent = f.getParentFile();
                if (parent != null && !parent.isDirectory() && !parent.mkdirs()) throw new IOException("cannot create " + parent);
                try (OutputStream out = new FileOutputStream(f)) {
                    int n;
                    while ((n = zip.read(buf)) > 0) out.write(buf, 0, n);
                }
            }
        }
        try (OutputStream out = new FileOutputStream(marker)) {
            out.write(version.getBytes(StandardCharsets.UTF_8));
        }
        return dir;
    }

    private static String readText(File f) throws IOException {
        try (java.io.InputStream in = new java.io.FileInputStream(f)) {
            java.io.ByteArrayOutputStream out = new java.io.ByteArrayOutputStream();
            byte[] buf = new byte[256];
            int n;
            while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
            return out.toString("UTF-8");
        }
    }

    private long lastUpdate() {
        try {
            return getPackageManager().getPackageInfo(getPackageName(), 0).lastUpdateTime;
        } catch (Exception e) {
            return 0;
        }
    }

    private static void delete(File f) {
        File[] children = f.listFiles();
        if (children != null) for (File c : children) delete(c);
        //noinspection ResultOfMethodCallIgnored
        f.delete();
    }

    /** Multicast for vibelife.local and the service announcement; Wi-Fi and CPU stay awake while the server runs. */
    private void holdLocks() {
        WifiManager wm = (WifiManager) getApplicationContext().getSystemService(Context.WIFI_SERVICE);
        if (wm != null) {
            multicast = wm.createMulticastLock("vibelife-mdns");
            multicast.setReferenceCounted(false);
            multicast.acquire();
            //noinspection deprecation
            wifi = wm.createWifiLock(WifiManager.WIFI_MODE_FULL_HIGH_PERF, "vibelife-server");
            wifi.setReferenceCounted(false);
            wifi.acquire();
        }
        PowerManager pm = (PowerManager) getSystemService(Context.POWER_SERVICE);
        if (pm != null) {
            cpu = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "vibelife:server");
            cpu.setReferenceCounted(false);
            cpu.acquire(); // without timeout: held until the server is stopped (onDestroy)
        }
    }

    private void showNotification() {
        NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        if (Build.VERSION.SDK_INT >= 26 && nm != null) {
            nm.createNotificationChannel(new NotificationChannel(CHANNEL, getString(R.string.server_channel), NotificationManager.IMPORTANCE_LOW));
        }
        PendingIntent open = PendingIntent.getActivity(this, 0, new Intent(this, MainActivity.class), PendingIntent.FLAG_IMMUTABLE);
        Notification.Builder b = Build.VERSION.SDK_INT >= 26 ? new Notification.Builder(this, CHANNEL) : new Notification.Builder(this);
        Notification n = b.setSmallIcon(R.drawable.ic_server)
                .setContentTitle(getString(R.string.server_running))
                .setContentText(getString(R.string.server_running_text))
                .setContentIntent(open)
                .setOngoing(true)
                .build();
        if (Build.VERSION.SDK_INT >= 34) startForeground(NOTIFICATION, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE);
        else startForeground(NOTIFICATION, n);
    }

    /** Stop: SIGTERM lets the server save the game and say goodbye in the network; killed after 3 s. */
    @Override
    public void onDestroy() {
        super.onDestroy();
        if (multicast != null) multicast.release();
        if (wifi != null) wifi.release();
        if (cpu != null) cpu.release();
        java.lang.Process p;
        synchronized (this) {
            stopping = true;
            p = node;
        }
        if (p != null) {
            p.destroy(); // SIGTERM
            new Thread(() -> {
                try {
                    if (Build.VERSION.SDK_INT >= 26 && !p.waitFor(3, java.util.concurrent.TimeUnit.SECONDS)) p.destroyForcibly();
                    else if (Build.VERSION.SDK_INT < 26) {
                        Thread.sleep(3000);
                        p.destroy();
                    }
                } catch (InterruptedException ignored) {
                }
            }).start();
        }
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }
}
