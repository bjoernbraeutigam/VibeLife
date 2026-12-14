package io.github.braeubjoern.vibelife.tv;

import android.app.Activity;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Typeface;
import android.net.Uri;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.text.SpannableStringBuilder;
import android.text.Spanned;
import android.text.style.ForegroundColorSpan;
import android.text.style.RelativeSizeSpan;
import android.text.style.StyleSpan;
import android.view.Gravity;
import android.view.KeyEvent;
import android.view.View;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;

import java.util.Locale;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * Server choice: lists the VibeLife servers found in the network, takes an address typed in by
 * hand and opens the dashboard of the chosen one. The last server is remembered and opened
 * directly at the next start, as long as it still answers.
 *
 * The address is typed with an own keypad, or the number keys of the remote (or a keyboard):
 * the system keyboard covers the field on many TVs and is hard to use with a remote.
 */
public class MainActivity extends Activity {
    private static final String PREFS = "vibelife";
    private static final String LAST = "last";
    private static final long NONE_FOUND_AFTER_MS = 6000;

    private final Handler main = new Handler(Looper.getMainLooper());
    private final ExecutorService worker = Executors.newSingleThreadExecutor();
    private Discovery discovery;
    private LinearLayout list;
    private TextView status;
    private TextView error;
    private TextView address;
    private View manual;
    private final StringBuilder typed = new StringBuilder();
    private int count;
    private boolean leaving; // the dashboard is being opened

    @Override
    protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        setContentView(R.layout.activity_main);
        list = findViewById(R.id.servers);
        status = findViewById(R.id.status);
        error = findViewById(R.id.error);
        address = findViewById(R.id.address);
        manual = findViewById(R.id.manual);
        discovery = new Discovery(this, this::addServer);

        findViewById(R.id.searchAgain).setOnClickListener(v -> search());
        findViewById(R.id.enterAddress).setOnClickListener(v -> showAddressEntry());
        findViewById(R.id.connect).setOnClickListener(v -> connectTyped());
        buildKeypad();
        String last = last();
        if (last != null) typed.append(last.replaceFirst("^https?://", "").replaceFirst(":3000$", ""));
        else {
            String prefix = Discovery.ownPrefix(this); // "192.168.178.": only the last number is left to type
            if (prefix != null) typed.append(prefix);
        }
        showTyped();

        // First start of the app (not a return from the dashboard): open the last server directly.
        if (saved == null && last != null) {
            status.setText(getString(R.string.checking, last.replaceFirst("^https?://", "")));
            worker.execute(() -> {
                Server s = Discovery.probe(last, false, 2500);
                main.post(() -> {
                    if (s != null && !isFinishing()) open(s.url);
                });
            });
        }
    }

    @Override
    protected void onStart() {
        super.onStart();
        leaving = false;
        search();
    }

    @Override
    protected void onStop() {
        super.onStop();
        discovery.stop();
        main.removeCallbacksAndMessages(null);
    }

    @Override
    protected void onDestroy() {
        super.onDestroy();
        worker.shutdownNow();
    }

    private void search() {
        discovery.stop();
        list.removeAllViews();
        count = 0;
        error.setText("");
        status.setText(R.string.searching);
        main.removeCallbacksAndMessages(null);
        main.postDelayed(() -> {
            if (count == 0) status.setText(R.string.none_found);
        }, NONE_FOUND_AFTER_MS);
        discovery.start();
        findViewById(R.id.searchAgain).requestFocus();
    }

    private void addServer(Server s) {
        count++;
        status.setText(getResources().getQuantityString(R.plurals.found, count, count));
        boolean isLast = s.url.equals(last());

        Button b = new Button(this, null, 0, R.style.TvButton);
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT);
        lp.bottomMargin = dp(12);
        b.setLayoutParams(lp);
        b.setGravity(android.view.Gravity.START | android.view.Gravity.CENTER_VERTICAL);

        // Name in large letters, address and version below.
        String title = s.name != null ? s.name.replaceFirst("\\.local$", "") : getString(R.string.app_name);
        SpannableStringBuilder text = new SpannableStringBuilder(title);
        text.setSpan(new StyleSpan(Typeface.BOLD), 0, title.length(), Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
        text.setSpan(new RelativeSizeSpan(1.25f), 0, title.length(), Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
        String sub = "\n" + s.address() + "  ·  " + (s.version != null ? "v" + s.version : getString(R.string.unknown_version))
                + (isLast ? "  ·  " + getString(R.string.last_used) : "");
        int start = text.length();
        text.append(sub);
        text.setSpan(new ForegroundColorSpan(getColor(R.color.muted)), start, text.length(), Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
        b.setText(text);
        b.setOnClickListener(v -> open(s.url));

        // The last used server goes to the top and gets the focus.
        if (isLast) list.addView(b, 0);
        else list.addView(b);
        boolean typing = manual.getVisibility() == View.VISIBLE;
        if (!typing && (isLast || count == 1)) b.requestFocus();
    }

    // ------------------------------------------------------------ address entry

    /** 1 2 3 ⌫ / 4 5 6 : / 7 8 9 . / 0 — buttons the remote can reach with the arrow keys. */
    private void buildKeypad() {
        LinearLayout pad = findViewById(R.id.keypad);
        String[][] rows = {{"1", "2", "3", "⌫"}, {"4", "5", "6", ":"}, {"7", "8", "9", "."}, {"0"}};
        for (String[] row : rows) {
            LinearLayout line = new LinearLayout(this);
            line.setOrientation(LinearLayout.HORIZONTAL);
            pad.addView(line, new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT));
            for (String key : row) {
                Button b = new Button(this, null, 0, R.style.TvButton);
                LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(0, dp(46), 1);
                lp.setMargins(dp(3), dp(3), dp(3), dp(3));
                b.setLayoutParams(lp);
                b.setPadding(0, 0, 0, 0);
                b.setGravity(Gravity.CENTER);
                b.setText(key);
                b.setTextSize(20);
                if (key.equals("⌫")) {
                    b.setContentDescription(getString(R.string.key_delete));
                    b.setOnClickListener(v -> backspace());
                    b.setOnLongClickListener(v -> { // hold: clear everything
                        typed.setLength(0);
                        showTyped();
                        return true;
                    });
                } else {
                    b.setOnClickListener(v -> type(key.charAt(0)));
                }
                if (key.equals("1")) b.setId(R.id.key_first);
                line.addView(b);
            }
        }
    }

    private void showAddressEntry() {
        manual.setVisibility(View.VISIBLE);
        error.setText("");
        // An address that is already complete (the last server): straight to "show dashboard".
        boolean complete = typed.length() > 0 && typed.charAt(typed.length() - 1) != '.';
        findViewById(complete ? R.id.connect : R.id.key_first).requestFocus();
    }

    private void hideAddressEntry() {
        manual.setVisibility(View.GONE);
        error.setText("");
        findViewById(R.id.enterAddress).requestFocus();
    }

    private void type(char c) {
        if (typed.length() >= 60) return;
        typed.append(c);
        error.setText("");
        showTyped();
    }

    private void backspace() {
        if (typed.length() > 0) typed.setLength(typed.length() - 1);
        showTyped();
    }

    private void showTyped() {
        address.setText(typed);
    }

    /**
     * Number keys of the remote and keyboards type into the address from anywhere on the screen;
     * Back closes the address entry before it leaves the app.
     */
    @Override
    public boolean dispatchKeyEvent(KeyEvent e) {
        int code = e.getKeyCode();
        boolean entry = manual.getVisibility() == View.VISIBLE;
        if (code == KeyEvent.KEYCODE_BACK && entry) {
            if (e.getAction() == KeyEvent.ACTION_UP) hideAddressEntry();
            return true;
        }
        char c = typedChar(e);
        if (c != 0 || (code == KeyEvent.KEYCODE_DEL && entry)) {
            if (e.getAction() == KeyEvent.ACTION_DOWN) {
                if (!entry) showAddressEntry();
                if (c != 0) type(c);
                else backspace();
            }
            return true;
        }
        return super.dispatchKeyEvent(e);
    }

    /** The character a key types into an address, or 0. */
    private static char typedChar(KeyEvent e) {
        int code = e.getKeyCode();
        if (code >= KeyEvent.KEYCODE_0 && code <= KeyEvent.KEYCODE_9) return (char) ('0' + code - KeyEvent.KEYCODE_0);
        if (code >= KeyEvent.KEYCODE_NUMPAD_0 && code <= KeyEvent.KEYCODE_NUMPAD_9) return (char) ('0' + code - KeyEvent.KEYCODE_NUMPAD_0);
        if (code == KeyEvent.KEYCODE_PERIOD || code == KeyEvent.KEYCODE_NUMPAD_DOT) return '.';
        int u = e.getUnicodeChar();
        if (u > 0 && u < 128 && (Character.isLetterOrDigit(u) || u == '.' || u == ':' || u == '-')) return (char) u;
        return 0;
    }

    private void connectTyped() {
        String url = normalize(typed.toString());
        if (url == null) {
            error.setText(R.string.address_invalid);
            return;
        }
        error.setText("");
        String shown = url.replaceFirst("^https?://", "");
        status.setText(getString(R.string.checking, shown));
        worker.execute(() -> {
            Server s = Discovery.probe(url, false, 3000);
            main.post(() -> {
                if (s != null) open(s.url);
                else error.setText(getString(R.string.not_vibelife, shown));
            });
        });
    }

    /** "192.168.1.20", "vibelife.local:3000/dash", "http://…" → "http://host:port" (port 3000 if none). */
    static String normalize(String input) {
        String s = input.trim();
        if (s.isEmpty()) return null;
        if (!s.matches("(?i)^https?://.*")) s = "http://" + s;
        Uri u = Uri.parse(s);
        String host = u.getHost();
        if (host == null || host.isEmpty() || !host.matches("[A-Za-z0-9.:\\[\\]-]+")) return null;
        int port = u.getPort() > 0 ? u.getPort() : ("https".equalsIgnoreCase(u.getScheme()) ? 443 : 3000);
        String h = host.contains(":") && !host.startsWith("[") ? "[" + host + "]" : host;
        return u.getScheme().toLowerCase(Locale.ROOT) + "://" + h + ":" + port;
    }

    private void open(String url) {
        if (leaving) return;
        leaving = true;
        getSharedPreferences(PREFS, MODE_PRIVATE).edit().putString(LAST, url).apply();
        startActivity(new Intent(this, DashActivity.class).putExtra(DashActivity.EXTRA_URL, url));
    }

    private String last() {
        SharedPreferences p = getSharedPreferences(PREFS, MODE_PRIVATE);
        return p.getString(LAST, null);
    }

    private int dp(int v) {
        return Math.round(v * getResources().getDisplayMetrics().density);
    }
}
