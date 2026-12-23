package vn.mimuoi.app;

import android.annotation.SuppressLint;
import android.app.ActivityManager;
import android.app.KeyguardManager;
import android.content.Context;
import android.content.Intent;
import android.graphics.Color;
import android.graphics.PixelFormat;
import android.media.AudioManager;
import android.os.Handler;
import android.os.Looper;
import android.os.PowerManager;
import android.provider.Settings;
import android.view.Gravity;
import android.view.MotionEvent;
import android.view.View;
import android.view.WindowManager;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.BridgeActivity;

/**
 * Giữ bé ở trong trò chơi. Hai lớp:
 * 1. Ghim màn hình của Android. Cử chỉ "vuốt lên và giữ" vẫn bỏ ghim được, app không tắt được cử chỉ đó.
 * 2. Khi app bị rời ra lúc đang chơi: phủ một lớp che kín màn hình rồi tự mở lại trò chơi.
 *    Lớp này cần quyền "Hiển thị trên ứng dụng khác" (cũng là điều kiện để Android cho app tự mở lại từ nền).
 */
final class KidGuard {
    private static final int HOLD_MS = 3000;
    private static final int RETRY_MS = 1500;
    private static final int MAX_TRIES = 6;

    private final BridgeActivity a;
    private final WindowManager wm;
    private final Handler h = new Handler(Looper.getMainLooper());
    private boolean on, resumed = true;
    private int tries;
    private View cover;

    KidGuard(BridgeActivity activity) {
        a = activity;
        wm = (WindowManager) activity.getApplicationContext().getSystemService(Context.WINDOW_SERVICE);
    }

    static boolean canCover(Context c) {
        return Settings.canDrawOverlays(c);
    }

    void set(boolean lock) {
        on = lock;
        h.removeCallbacksAndMessages(null);
        if (lock) {
            hideBars();
            pin();
        } else {
            uncover();
            try { a.stopLockTask(); } catch (RuntimeException e) { /* chưa ghim */ }
            bars().show(WindowInsetsCompat.Type.systemBars());
        }
    }

    void onResume() {
        resumed = true;
        h.removeCallbacksAndMessages(null);
        uncover();
        if (on) {
            hideBars();
            pin();
        }
    }

    void onPause() {
        resumed = false;
        if (!on) return;
        tries = 0;
        h.postDelayed(this::comeBack, 120);
    }

    /** Hộp thoại hệ thống làm thanh điều hướng hiện lại: ẩn ngay khi app lấy lại tiêu điểm. */
    void onFocus() {
        if (on) hideBars();
    }

    void destroy() {
        on = false;
        h.removeCallbacksAndMessages(null);
        uncover();
    }

    private void comeBack() {
        if (!on || resumed) return;
        // Máy đã khóa thì bé không vào được gì: dừng, app được mở lại sẽ ghim tiếp (onResume)
        if (screenLocked()) {
            uncover();
            return;
        }
        // Có cuộc gọi: nhường màn hình, gọi xong mới quay lại
        if (inCall()) {
            uncover();
            h.postDelayed(this::comeBack, RETRY_MS);
            return;
        }
        if (!canCover(a)) return;
        cover();
        if (tries++ >= MAX_TRIES) return; // lớp che vẫn còn, người lớn bấm nút trên đó
        reopen();
        h.postDelayed(this::comeBack, RETRY_MS);
    }

    private void reopen() {
        try {
            a.getApplicationContext().startActivity(new Intent(a, MainActivity.class)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_REORDER_TO_FRONT | Intent.FLAG_ACTIVITY_NO_ANIMATION));
        } catch (RuntimeException e) { /* thử lại ở lượt sau */ }
    }

    private boolean screenLocked() {
        PowerManager p = (PowerManager) a.getSystemService(Context.POWER_SERVICE);
        KeyguardManager k = (KeyguardManager) a.getSystemService(Context.KEYGUARD_SERVICE);
        return !p.isInteractive() || k.isKeyguardLocked();
    }

    private boolean inCall() {
        return ((AudioManager) a.getSystemService(Context.AUDIO_SERVICE)).getMode() != AudioManager.MODE_NORMAL;
    }

    private void pin() {
        ActivityManager m = (ActivityManager) a.getSystemService(Context.ACTIVITY_SERVICE);
        if (m.getLockTaskModeState() != ActivityManager.LOCK_TASK_MODE_NONE) return;
        try { a.startLockTask(); } catch (RuntimeException e) { /* máy không cho ghim: còn lớp che */ }
    }

    private WindowInsetsControllerCompat bars() {
        return WindowCompat.getInsetsController(a.getWindow(), a.getWindow().getDecorView());
    }

    private void hideBars() {
        bars().setSystemBarsBehavior(WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
        bars().hide(WindowInsetsCompat.Type.systemBars());
    }

    @SuppressLint("ClickableViewAccessibility")
    private void cover() {
        if (cover != null) return;
        Context c = a.getApplicationContext();
        int pad = Math.round(24 * c.getResources().getDisplayMetrics().density);
        LinearLayout box = new LinearLayout(c);
        box.setOrientation(LinearLayout.VERTICAL);
        box.setGravity(Gravity.CENTER);
        box.setPadding(pad, pad, pad, pad);
        box.setBackgroundColor(Color.rgb(0x7f, 0xd8, 0xb8));
        box.setClickable(true);

        TextView t = new TextView(c);
        t.setText("Đang quay lại trò chơi…");
        t.setTextSize(24);
        t.setTextColor(Color.rgb(0x17, 0x3d, 0x31));
        t.setGravity(Gravity.CENTER);
        box.addView(t);

        Button back = new Button(c);
        back.setText("Mở lại trò chơi");
        back.setOnClickListener(v -> reopen());
        box.addView(back);

        Button out = new Button(c);
        out.setText("Người lớn: giữ 3 giây để thoát");
        Runnable leave = () -> {
            set(false);
            a.getBridge().triggerWindowJSEvent("mmKidLeave"); // đóng luôn trò chơi trong app
        };
        out.setOnTouchListener((v, e) -> {
            int k = e.getActionMasked();
            if (k == MotionEvent.ACTION_DOWN) h.postDelayed(leave, HOLD_MS);
            else if (k == MotionEvent.ACTION_UP || k == MotionEvent.ACTION_CANCEL || k == MotionEvent.ACTION_POINTER_DOWN) h.removeCallbacks(leave);
            return false;
        });
        box.addView(out);

        WindowManager.LayoutParams p = new WindowManager.LayoutParams(
            WindowManager.LayoutParams.MATCH_PARENT, WindowManager.LayoutParams.MATCH_PARENT,
            WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY,
            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE | WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN | WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS,
            PixelFormat.OPAQUE);
        try {
            wm.addView(box, p);
            cover = box;
        } catch (RuntimeException e) { /* quyền vừa bị tắt */ }
    }

    private void uncover() {
        if (cover == null) return;
        try { wm.removeViewImmediate(cover); } catch (RuntimeException e) { /* đã gỡ */ }
        cover = null;
    }
}
