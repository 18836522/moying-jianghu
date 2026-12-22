package com.moying.jianghu;

import android.app.Activity;
import android.app.AlertDialog;
import android.app.ProgressDialog;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.res.AssetManager;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.Settings;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.ByteArrayInputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.HashMap;

public class MainActivity extends Activity {
    private static final String HOST = "appassets.local";
    private static final String BASE_URL = "https://" + HOST + "/";
    private static final String UPDATE_BASE = "https://tk24vf.gicp.fun/";
    private static final String UPDATE_URL = UPDATE_BASE + "version.json";

    private WebView webView;
    private JSONObject pendingUpdate;
    private boolean downloading = false;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            WindowManager.LayoutParams lp = getWindow().getAttributes();
            lp.layoutInDisplayCutoutMode =
                    WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
            getWindow().setAttributes(lp);
        }

        webView = new WebView(this);
        webView.setBackgroundColor(Color.parseColor("#05070c"));
        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setSupportZoom(false);
        settings.setBuiltInZoomControls(false);
        settings.setDisplayZoomControls(false);
        settings.setUseWideViewPort(true);
        settings.setLoadWithOverviewMode(true);
        settings.setCacheMode(WebSettings.LOAD_DEFAULT);

        webView.setWebChromeClient(new WebChromeClient());
        webView.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                if (uri != null && HOST.equals(uri.getHost())) {
                    return serveAsset(uri.getPath());
                }
                return null;
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                return uri == null || !HOST.equals(uri.getHost());
            }
        });

        setContentView(webView);
        webView.loadUrl(BASE_URL + "index.html");
        hideSystemUi();
        checkForUpdate();
    }

    /* ---------- 本地游戏资源 ---------- */

    private WebResourceResponse serveAsset(String path) {
        if (path == null || path.isEmpty() || "/".equals(path)) {
            path = "/index.html";
        }
        if (path.contains("..")) {
            return notFound();
        }
        String assetPath = "www" + path;
        String ext = "";
        int dot = assetPath.lastIndexOf('.');
        if (dot >= 0) {
            ext = assetPath.substring(dot + 1).toLowerCase();
        }

        String mime;
        String encoding = null;
        switch (ext) {
            case "html":
                mime = "text/html";
                encoding = "utf-8";
                break;
            case "js":
                mime = "application/javascript";
                encoding = "utf-8";
                break;
            case "css":
                mime = "text/css";
                encoding = "utf-8";
                break;
            case "json":
                mime = "application/json";
                encoding = "utf-8";
                break;
            case "svg":
                mime = "image/svg+xml";
                encoding = "utf-8";
                break;
            case "woff2":
                mime = "font/woff2";
                break;
            case "woff":
                mime = "font/woff";
                break;
            case "png":
                mime = "image/png";
                break;
            case "jpg":
            case "jpeg":
                mime = "image/jpeg";
                break;
            case "webp":
                mime = "image/webp";
                break;
            case "ico":
                mime = "image/x-icon";
                break;
            case "apk":
                mime = "application/vnd.android.package-archive";
                break;
            default:
                mime = "application/octet-stream";
                break;
        }

        try {
            InputStream stream = getAssets().open(assetPath);
            HashMap<String, String> headers = new HashMap<>();
            headers.put("Cache-Control", "public, max-age=86400");
            headers.put("Access-Control-Allow-Origin", UPDATE_BASE.substring(0, UPDATE_BASE.length() - 1));
            return new WebResourceResponse(mime, encoding, 200, "OK", headers, stream);
        } catch (IOException e) {
            return notFound();
        }
    }

    private WebResourceResponse notFound() {
        HashMap<String, String> headers = new HashMap<>();
        headers.put("Cache-Control", "no-store");
        return new WebResourceResponse(
                "text/plain",
                "utf-8",
                404,
                "Not Found",
                headers,
                new ByteArrayInputStream("Not Found".getBytes(StandardCharsets.UTF_8))
        );
    }

    /* ---------- 应用内更新 ---------- */

    private long currentVersionCode() {
        try {
            PackageInfo info = getPackageManager().getPackageInfo(getPackageName(), 0);
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                return info.getLongVersionCode();
            }
            return info.versionCode;
        } catch (Exception e) {
            return 0;
        }
    }

    private void checkForUpdate() {
        new Thread(() -> {
            try {
                JSONObject info = fetchUpdateInfo();
                if (info == null) {
                    return;
                }
                long remoteCode = info.optLong("versionCode", 0);
                if (remoteCode > currentVersionCode()) {
                    runOnUiThread(() -> showUpdateDialog(info));
                }
            } catch (Exception ignored) {
                // 离线或网络异常时静默跳过，不影响游戏
            }
        }).start();
    }

    private JSONObject fetchUpdateInfo() throws Exception {
        HttpURLConnection conn = null;
        BufferedReader reader = null;
        try {
            URL url = new URL(UPDATE_URL + "?t=" + System.currentTimeMillis());
            conn = (HttpURLConnection) url.openConnection();
            conn.setConnectTimeout(6000);
            conn.setReadTimeout(6000);
            conn.setUseCaches(false);
            conn.setRequestProperty("Cache-Control", "no-cache");
            if (conn.getResponseCode() != 200) {
                return null;
            }
            reader = new BufferedReader(new InputStreamReader(conn.getInputStream(), StandardCharsets.UTF_8));
            StringBuilder sb = new StringBuilder();
            String line;
            while ((line = reader.readLine()) != null) {
                sb.append(line);
            }
            return new JSONObject(sb.toString());
        } finally {
            if (reader != null) {
                try {
                    reader.close();
                } catch (IOException ignored) {
                    // ignore
                }
            }
            if (conn != null) {
                conn.disconnect();
            }
        }
    }

    private void showUpdateDialog(JSONObject info) {
        if (isFinishing() || isDestroyed()) {
            return;
        }
        String versionName = info.optString("versionName", "");
        StringBuilder message = new StringBuilder();
        JSONArray notes = info.optJSONArray("notes");
        if (notes != null && notes.length() > 0) {
            message.append("更新内容：\n");
            for (int i = 0; i < notes.length(); i++) {
                message.append("· ").append(notes.optString(i)).append('\n');
            }
        } else {
            String text = info.optString("notes", "");
            if (!text.isEmpty()) {
                message.append(text);
            }
        }
        if (message.length() == 0) {
            message.append("稳定性与体验优化。");
        }

        new AlertDialog.Builder(this, android.R.style.Theme_DeviceDefault_Dialog_Alert)
                .setTitle("发现新版本 v" + versionName)
                .setMessage(message.toString().trim())
                .setPositiveButton("立即更新", (dialog, which) -> requestUpdate(info))
                .setNegativeButton("稍后", null)
                .setCancelable(true)
                .show();
    }

    private void requestUpdate(JSONObject info) {
        if (downloading) {
            return;
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
                && !getPackageManager().canRequestPackageInstalls()) {
            pendingUpdate = info;
            Toast.makeText(this, "请允许安装未知应用，返回后将自动下载更新", Toast.LENGTH_LONG).show();
            try {
                Intent intent = new Intent(
                        Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                        Uri.parse("package:" + getPackageName())
                );
                startActivity(intent);
            } catch (Exception e) {
                pendingUpdate = null;
                Toast.makeText(this, "无法打开安装权限设置", Toast.LENGTH_LONG).show();
            }
            return;
        }
        downloadAndInstall(info);
    }

    private void downloadAndInstall(JSONObject info) {
        if (downloading) {
            return;
        }
        downloading = true;

        String apkUrl = info.optString("apkUrl", UPDATE_BASE + "moying-jianghu.apk");
        if (apkUrl.startsWith("/")) {
            apkUrl = UPDATE_BASE.substring(0, UPDATE_BASE.length() - 1) + apkUrl;
        } else if (!apkUrl.startsWith("http://") && !apkUrl.startsWith("https://")) {
            apkUrl = UPDATE_BASE + apkUrl;
        }
        final long versionCode = info.optLong("versionCode", System.currentTimeMillis());
        final String downloadUrl = apkUrl.contains("?") ? apkUrl : apkUrl + "?v=" + versionCode;
        final File dir = new File(getCacheDir(), "updates");
        final File target = new File(dir, "update-" + versionCode + ".apk");

        final ProgressDialog progress = new ProgressDialog(this);
        progress.setTitle("正在下载更新");
        progress.setMessage("请稍候…");
        progress.setProgressStyle(ProgressDialog.STYLE_HORIZONTAL);
        progress.setMax(100);
        progress.setCancelable(false);
        progress.show();

        new Thread(() -> {
            HttpURLConnection conn = null;
            InputStream in = null;
            OutputStream out = null;
            File tmp = new File(target.getPath() + ".tmp");
            try {
                if (!dir.exists() && !dir.mkdirs()) {
                    throw new IOException("无法创建更新目录");
                }
                File[] oldFiles = dir.listFiles();
                if (oldFiles != null) {
                    for (File f : oldFiles) {
                        if (!f.equals(target) && !f.equals(tmp)) {
                            //noinspection ResultOfMethodCallIgnored
                            f.delete();
                        }
                    }
                }
                if (target.exists() && target.length() > 10000) {
                    runOnUiThread(() -> {
                        if (!isFinishing()) {
                            progress.dismiss();
                        }
                        downloading = false;
                        installApk(target);
                    });
                    return;
                }

                URL url = new URL(downloadUrl);
                conn = (HttpURLConnection) url.openConnection();
                conn.setConnectTimeout(15000);
                conn.setReadTimeout(30000);
                conn.setInstanceFollowRedirects(true);
                conn.setUseCaches(false);
                conn.setRequestProperty("Cache-Control", "no-cache");
                int status = conn.getResponseCode();
                if (status != 200) {
                    throw new IOException("HTTP " + status);
                }
                long total = conn.getContentLength();
                in = conn.getInputStream();
                out = new FileOutputStream(tmp);
                byte[] buffer = new byte[16384];
                long done = 0;
                long lastUpdate = 0;
                int read;
                while ((read = in.read(buffer)) != -1) {
                    out.write(buffer, 0, read);
                    done += read;
                    if (total > 0) {
                        long now = System.currentTimeMillis();
                        if (now - lastUpdate > 120) {
                            lastUpdate = now;
                            final int pct = (int) Math.min(99, done * 100 / total);
                            runOnUiThread(() -> {
                                if (!isFinishing()) {
                                    progress.setProgress(pct);
                                }
                            });
                        }
                    }
                }
                out.flush();
                out.close();
                out = null;
                in.close();
                in = null;
                if (tmp.length() < 10000) {
                    throw new IOException("安装包不完整");
                }
                if (target.exists() && !target.delete()) {
                    throw new IOException("无法写入更新文件");
                }
                if (!tmp.renameTo(target)) {
                    throw new IOException("无法保存更新文件");
                }
                runOnUiThread(() -> {
                    if (!isFinishing()) {
                        progress.setProgress(100);
                        progress.dismiss();
                    }
                    downloading = false;
                    installApk(target);
                });
            } catch (Exception e) {
                if (out != null) {
                    try {
                        out.close();
                    } catch (IOException ignored) {
                        // ignore
                    }
                }
                if (in != null) {
                    try {
                        in.close();
                    } catch (IOException ignored) {
                        // ignore
                    }
                }
                if (conn != null) {
                    conn.disconnect();
                }
                //noinspection ResultOfMethodCallIgnored
                tmp.delete();
                final String reason = e.getMessage();
                runOnUiThread(() -> {
                    if (!isFinishing()) {
                        progress.dismiss();
                    }
                    downloading = false;
                    Toast.makeText(
                            MainActivity.this,
                            "更新失败：" + (reason != null ? reason : "网络错误"),
                            Toast.LENGTH_LONG
                    ).show();
                });
            }
        }).start();
    }

    private void installApk(File file) {
        try {
            Uri apkUri = Uri.parse("content://com.moying.jianghu.updatefile/" + file.getName());
            Intent intent = new Intent(Intent.ACTION_VIEW);
            intent.setDataAndType(apkUri, "application/vnd.android.package-archive");
            intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
            startActivity(intent);
        } catch (Exception e) {
            Toast.makeText(this, "无法启动安装，请重新打开游戏后再试", Toast.LENGTH_LONG).show();
        }
    }

    /* ---------- 全屏与生命周期 ---------- */

    private void hideSystemUi() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            getWindow().setDecorFitsSystemWindows(false);
            WindowInsetsController controller = getWindow().getInsetsController();
            if (controller != null) {
                controller.hide(WindowInsets.Type.systemBars());
                controller.setSystemBarsBehavior(
                        WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
            }
        } else {
            getWindow().getDecorView().setSystemUiVisibility(
                    View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                            | View.SYSTEM_UI_FLAG_FULLSCREEN
                            | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                            | View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                            | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                            | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
            );
        }
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) {
            hideSystemUi();
        }
    }

    @Override
    protected void onPause() {
        if (webView != null) {
            webView.onPause();
        }
        super.onPause();
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (webView != null) {
            webView.onResume();
        }
        if (pendingUpdate != null) {
            JSONObject info = pendingUpdate;
            pendingUpdate = null;
            boolean allowed = Build.VERSION.SDK_INT < Build.VERSION_CODES.O
                    || getPackageManager().canRequestPackageInstalls();
            if (allowed) {
                downloadAndInstall(info);
            } else {
                Toast.makeText(this, "未允许安装未知应用，无法更新", Toast.LENGTH_LONG).show();
            }
        }
    }

    @Override
    protected void onDestroy() {
        if (webView != null) {
            webView.destroy();
            webView = null;
        }
        super.onDestroy();
    }
}
