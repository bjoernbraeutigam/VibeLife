package io.github.braeubjoern.vibelife.tv;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Typeface;
import android.net.Uri;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.text.SpannableStringBuilder;
import android.text.Spanned;
import android.text.style.ForegroundColorSpan;
import android.text.style.RelativeSizeSpan;
import android.text.style.StyleSpan;
import android.view.KeyEvent;
import android.view.Gravity;
import android.view.View;
import android.view.WindowManager;
import android.view.inputmethod.EditorInfo;
import android.view.inputmethod.InputMethodManager;
import android.widget.Button;
import android.widget.EditText;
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
 * "Start server on this TV" runs VibeLife itself here (ServerService) and opens its dashboard; it is
 * remembered like any other server, so the next start of the app starts the server again.
 *
 * The address is typed with the TV's own keyboard. While it is open, the field moves to the top
 * of the screen (the buttons above it are hidden) so the keyboard does not cover it.
 */
public class MainActivity extends Activity {
    private static final String PREFS = "vibelife";
    private static final String LAST = "last";
    private static final long NONE_FOUND_AFTER_MS = 6000;
    private static final int LOCAL_WAIT_S = 120; // first start unpacks the server and starts Node.js

    private final Handler main = new Handler(Looper.getMainLooper());
    private final ExecutorService worker = Executors.newSingleThreadExecutor();
    private Discovery discovery;
    private LinearLayout list;
    private TextView status;
    private TextView error;
    private EditText address;
    private View manual;
    private int count;
    private boolean leaving; // the dashboard is being opened
    private Button serverToggle;
    private boolean localRunning;
    private boolean localStarting;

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
        serverToggle = findViewById(R.id.serverToggle);
        serverToggle.setOnClickListener(v -> {
            if (localRunning) stopLocal();
            else if (ServerService.hasPin(this)) startLocal(null);
            else askPin();
        });

        findViewById(R.id.searchAgain).setOnClickListener(v -> search());
        findViewById(R.id.enterAddress).setOnClickListener(v -> showAddressEntry());
        findViewById(R.id.connect).setOnClickListener(v -> connectTyped());
        address.setOnEditorActionListener((v, action, event) -> {
            boolean enter = event != null && event.getKeyCode() == KeyEvent.KEYCODE_ENTER && event.getAction() == KeyEvent.ACTION_DOWN;
            if (action == EditorInfo.IME_ACTION_GO || action == EditorInfo.IME_ACTION_DONE || enter) {
                connectTyped();
                return true;
            }
            return false;
        });
        String last = last();
        if (last != null) address.setText(last.replaceFirst("^https?://", "").replaceFirst(":3000$", ""));
        else {
            String prefix = Discovery.ownPrefix(this); // "192.168.178.": only the last number is left to type
            if (prefix != null) address.setText(prefix);
        }

        // First start of the app (not a return from the dashboard): open the last server directly;
        // if that was the server on this TV, start it again.
        if (saved == null && ServerService.LOCAL_URL.equals(last) && ServerService.hasPin(this)) startLocal(null);
        else if (saved == null && last != null) {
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
        checkLocal();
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
            if (count == 0 && !localStarting) status.setText(R.string.none_found);
        }, NONE_FOUND_AFTER_MS);
        discovery.start();
        findViewById(R.id.searchAgain).requestFocus();
    }

    private void addServer(Server s) {
        if (isThisTv(s)) return; // the server on this TV has its own buttons
        count++;
        if (!localStarting) status.setText(getResources().getQuantityString(R.plurals.found, count, count));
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

    // ------------------------------------------------------------ server on this TV

    private void checkLocal() {
        worker.execute(() -> {
            boolean up = Discovery.probe(ServerService.LOCAL_URL, false, 800) != null;
            main.post(() -> setLocalRunning(up));
        });
    }

    private void setLocalRunning(boolean up) {
        localRunning = up;
        serverToggle.setText(up ? R.string.server_stop : R.string.server_start);
    }

    /**
     * Before the first start: the admin PIN, typed twice with the TV keyboard. The server stores
     * only its hash in the app's private storage; the PIN itself is not saved.
     */
    private void askPin() {
        View form = getLayoutInflater().inflate(R.layout.dialog_pin, null);
        EditText pin = form.findViewById(R.id.pin), pin2 = form.findViewById(R.id.pin2);
        TextView msg = form.findViewById(R.id.pinError);
        AlertDialog d = new AlertDialog.Builder(this)
                .setTitle(R.string.pin_title)
                .setView(form)
                .setPositiveButton(R.string.pin_ok, null)
                .setNegativeButton(R.string.pin_cancel, null)
                .create();
        // At the top, so the TV keyboard below does not cover the fields.
        if (d.getWindow() != null) {
            d.getWindow().setGravity(Gravity.TOP);
            d.getWindow().setSoftInputMode(WindowManager.LayoutParams.SOFT_INPUT_STATE_ALWAYS_VISIBLE);
        }
        d.setOnShowListener(x -> {
            pin.requestFocus();
            d.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener(v -> {
                String p = pin.getText().toString();
                if (p.length() < 4) msg.setText(R.string.pin_short);
                else if (!p.equals(pin2.getText().toString())) msg.setText(R.string.pin_mismatch);
                else {
                    d.dismiss();
                    startLocal(p);
                }
            });
        });
        d.show();
    }

    /** Starts the server on this TV and waits until it answers; then opens its dashboard. */
    private void startLocal(String firstPin) {
        if (localStarting) return;
        localStarting = true;
        error.setText("");
        status.setText(R.string.server_starting);
        //noinspection ResultOfMethodCallIgnored
        new java.io.File(getFilesDir(), ServerService.LOG).delete(); // only this start's output
        ServerService.start(this, firstPin);
        worker.execute(() -> {
            Server s = null;
            boolean ended = false;
            for (int i = 0; i < LOCAL_WAIT_S && s == null && !ended && !isFinishing(); i++) {
                s = Discovery.probe(ServerService.LOCAL_URL, false, 800);
                ended = s == null && ServerService.ended(this);
                if (s == null && !ended) SystemClock.sleep(1000);
            }
            boolean up = s != null;
            String log = up ? "" : ServerService.logTail(this, 8);
            main.post(() -> {
                localStarting = false;
                setLocalRunning(up);
                if (!up) {
                    status.setText("");
                    // The end of the server output says why (e.g. a Node.js error).
                    error.setText(log.isEmpty() ? getString(R.string.server_failed) : getString(R.string.server_failed) + "\n\n" + log);
                } else if (!isFinishing()) open(ServerService.LOCAL_URL);
            });
        });
    }

    private void stopLocal() {
        ServerService.stop(this);
        if (ServerService.LOCAL_URL.equals(last())) getSharedPreferences(PREFS, MODE_PRIVATE).edit().remove(LAST).apply();
        setLocalRunning(false);
        serverToggle.requestFocus();
    }

    /** A server found in the network that is the one on this TV (same address as the TV). */
    private boolean isThisTv(Server s) {
        String own = Discovery.ownAddress(this);
        return own != null && s.url.equals("http://" + own + ":" + ServerService.PORT);
    }

    // ------------------------------------------------------------ address entry

    private void showAddressEntry() {
        findViewById(R.id.searchAgain).setVisibility(View.GONE);
        findViewById(R.id.enterAddress).setVisibility(View.GONE);
        findViewById(R.id.local).setVisibility(View.GONE);
        manual.setVisibility(View.VISIBLE);
        error.setText("");
        address.requestFocus();
        address.setSelection(address.getText().length());
        // Open the TV keyboard right away (OK on the field opens it again later).
        address.post(() -> {
            InputMethodManager imm = (InputMethodManager) getSystemService(Context.INPUT_METHOD_SERVICE);
            if (imm != null) imm.showSoftInput(address, InputMethodManager.SHOW_IMPLICIT);
        });
    }

    private void hideAddressEntry() {
        InputMethodManager imm = (InputMethodManager) getSystemService(Context.INPUT_METHOD_SERVICE);
        if (imm != null) imm.hideSoftInputFromWindow(address.getWindowToken(), 0);
        manual.setVisibility(View.GONE);
        error.setText("");
        findViewById(R.id.searchAgain).setVisibility(View.VISIBLE);
        findViewById(R.id.local).setVisibility(View.VISIBLE);
        View enter = findViewById(R.id.enterAddress);
        enter.setVisibility(View.VISIBLE);
        enter.requestFocus();
    }

    /** Back closes the address entry (after the keyboard) before it leaves the app. */
    @Override
    public boolean dispatchKeyEvent(KeyEvent e) {
        if (e.getKeyCode() == KeyEvent.KEYCODE_BACK && manual.getVisibility() == View.VISIBLE) {
            if (e.getAction() == KeyEvent.ACTION_UP) hideAddressEntry();
            return true;
        }
        return super.dispatchKeyEvent(e);
    }

    private void connectTyped() {
        String url = normalize(address.getText().toString());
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
