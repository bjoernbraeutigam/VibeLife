package io.github.braeubjoern.vibelife.tv;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.view.Gravity;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.TextView;
import android.widget.Toast;

/**
 * The dashboard of the chosen server (http://host:port/dash) in full screen. The screen stays on.
 * If the server is gone (restart, update), the page is loaded again every few seconds.
 * Back returns to the server choice. The dashboard has a reload button in its top bar in this app
 * (from 0.2.7); for older servers the app shows its own one top right instead.
 *
 * With EXTRA_PATH "/admin" it shows the game master console of the server on this TV instead
 * (the first PIN can only be set on the server's own device).
 */
public class DashActivity extends Activity {
    static final String EXTRA_URL = "url";
    static final String EXTRA_PATH = "path";
    private static final long RETRY_MS = 3000;

    private final Handler main = new Handler(Looper.getMainLooper());
    private WebView web;
    private TextView notice;
    private Button reload;
    private String base;
    private String path = "/dash";

    @SuppressLint("SetJavaScriptEnabled") // the dashboard is a JavaScript page of the chosen server
    @Override
    protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        base = getIntent().getStringExtra(EXTRA_URL);
        if (base == null) {
            finish();
            return;
        }
        if ("/admin".equals(getIntent().getStringExtra(EXTRA_PATH))) path = "/admin";
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);

        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(getColor(R.color.bg));
        web = new WebView(this);
        web.setBackgroundColor(getColor(R.color.bg));
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setCacheMode(WebSettings.LOAD_NO_CACHE);
        // The page comes from the network only: no access to files or content providers of the TV
        // (allowed by default before Android 11).
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        // Tells the dashboard it runs in the TV app, which is full screen already: it hides its fullscreen button.
        s.setUserAgentString(s.getUserAgentString() + " VibeLifeTV/" + BuildConfig.VERSION_NAME);
        web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                // The TV only shows the dashboard: links (addresses, About, …) open nothing.
                // In the console, every page of the same server (About, log) is allowed.
                Uri u = request.getUrl();
                boolean same = Uri.parse(base).getAuthority().equals(u.getAuthority());
                return !(same && (console() || "/dash".equals(u.getPath())));
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                notice.setVisibility(View.GONE);
                if (console()) {
                    useOwnReload(false);
                    return;
                }
                // The dashboard's own reload button, or ours for servers that do not have it yet.
                view.evaluateJavascript("!!document.getElementById('reloadBtn')", own -> useOwnReload(!"true".equals(own)));
                // Servers before 0.2.7 do not look at the user agent yet: hide their fullscreen button
                // and make their links look like plain text here.
                view.evaluateJavascript("(function(){var b=document.getElementById('fsBtn');if(b)b.style.display='none';"
                        + "var s=document.createElement('style');s.textContent='a{pointer-events:none;color:inherit!important;text-decoration:none!important}';"
                        + "document.head.appendChild(s);})()", null);
            }

            @Override
            public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError err) {
                if (!request.isForMainFrame()) return;
                notice.setVisibility(View.VISIBLE);
                main.removeCallbacksAndMessages(null);
                main.postDelayed(DashActivity.this::load, RETRY_MS);
            }
        });
        root.addView(web, new FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT));

        notice = new TextView(this);
        notice.setText(R.string.connection_lost);
        notice.setTextColor(Color.WHITE);
        notice.setTextSize(22);
        notice.setGravity(Gravity.CENTER);
        notice.setBackgroundColor(0xCC05060A);
        notice.setVisibility(View.GONE);
        root.addView(notice, new FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT));

        // Reload for servers before 0.2.7: only a symbol, top right over the dashboard's top bar.
        reload = new Button(this, null, 0, R.style.TvButton);
        reload.setText("↻");
        reload.setTextSize(26);
        reload.setPadding(0, 0, 0, 0);
        reload.setGravity(Gravity.CENTER);
        reload.setAlpha(0.85f);
        reload.setContentDescription(getString(R.string.reload));
        reload.setOnClickListener(v -> {
            main.removeCallbacksAndMessages(null);
            load();
        });
        int size = Math.round(52 * getResources().getDisplayMetrics().density);
        int margin = Math.round(14 * getResources().getDisplayMetrics().density);
        FrameLayout.LayoutParams lp = new FrameLayout.LayoutParams(size, size, Gravity.TOP | Gravity.END);
        lp.setMargins(margin, margin, margin, margin);
        reload.setVisibility(View.GONE);
        root.addView(reload, lp);

        setContentView(root);
        fullScreen();
        load();
        Toast.makeText(this, R.string.back_hint, Toast.LENGTH_LONG).show();
    }

    /** own: the app's reload button takes the focus; otherwise the page (its button is focused there). */
    private void useOwnReload(boolean own) {
        reload.setVisibility(own ? View.VISIBLE : View.GONE);
        web.setFocusable(!own);
        if (own) reload.requestFocus();
        else web.requestFocus();
    }

    private void load() {
        if (web != null) web.loadUrl(base + path);
    }

    private boolean console() {
        return "/admin".equals(path);
    }

    @SuppressWarnings("deprecation") // the system UI flags: the way before Android 11
    private void fullScreen() {
        if (Build.VERSION.SDK_INT >= 30) {
            WindowInsetsController c = getWindow().getInsetsController();
            if (c != null) {
                c.hide(WindowInsets.Type.systemBars());
                c.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
            }
        } else {
            getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_FULLSCREEN
                    | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                    | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);
        }
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (web != null) web.onResume();
    }

    @Override
    protected void onPause() {
        if (web != null) web.onPause();
        super.onPause();
    }

    @Override
    protected void onDestroy() {
        main.removeCallbacksAndMessages(null);
        if (web != null) {
            web.destroy();
            web = null;
        }
        super.onDestroy();
    }
}
