package vn.mimuoi.app;

import android.content.ActivityNotFoundException;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.provider.Settings;
import android.speech.RecognizerIntent;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.ArrayList;

/** Bản web gửi nội dung bảng Hôm nay xuống để widget hiển thị. */
@CapacitorPlugin(name = "MMWidget")
public class WidgetPlugin extends Plugin {
    @PluginMethod
    public void update(PluginCall call) {
        JSObject d = call.getData();
        Context c = getContext();
        c.getSharedPreferences(TodayWidget.PREFS, Context.MODE_PRIVATE).edit().putString("data", d.toString()).apply();
        TodayWidget.refreshAll(c);
        call.resolve();
    }

    /** true khi app được build kèm google-services.json (có Firebase để nhận thông báo đẩy). */
    @PluginMethod
    public void hasFirebase(PluginCall call) {
        Context c = getContext();
        int id = c.getResources().getIdentifier("google_app_id", "string", c.getPackageName());
        JSObject r = new JSObject();
        r.put("ok", id != 0);
        call.resolve(r);
    }

    /** Khóa cho bé chơi, xem KidGuard. */
    @PluginMethod
    public void kidLock(PluginCall call) {
        final boolean on = Boolean.TRUE.equals(call.getBoolean("on", false));
        getActivity().runOnUiThread(() -> {
            ((MainActivity) getActivity()).kidGuard.set(on);
            call.resolve();
        });
    }

    /** {ok}: đã có quyền "Hiển thị trên ứng dụng khác" để tự quay lại trò chơi chưa. */
    @PluginMethod
    public void kidGuardReady(PluginCall call) {
        call.resolve(new JSObject().put("ok", KidGuard.canCover(getContext())));
    }

    /** Mở trang cài đặt: {page:'overlay'} quyền hiển thị trên ứng dụng khác, {page:'app'} thông tin ứng dụng. */
    @PluginMethod
    public void kidGuardSettings(PluginCall call) {
        String page = "app".equals(call.getString("page")) ? Settings.ACTION_APPLICATION_DETAILS_SETTINGS : Settings.ACTION_MANAGE_OVERLAY_PERMISSION;
        try {
            getActivity().startActivity(new Intent(page, Uri.parse("package:" + getContext().getPackageName())));
            call.resolve();
        } catch (ActivityNotFoundException e) {
            call.reject("Máy không mở được trang cài đặt này");
        }
    }

    /** Mở hộp thoại nhận giọng nói của Android (không cần quyền micro) → {text}; bỏ ngang thì text rỗng. */
    @PluginMethod
    public void listen(PluginCall call) {
        Intent i = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH)
            .putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
            .putExtra(RecognizerIntent.EXTRA_LANGUAGE, call.getString("lang", "vi-VN"))
            .putExtra(RecognizerIntent.EXTRA_PROMPT, call.getString("prompt", ""));
        try {
            startActivityForResult(call, i, "heard");
        } catch (ActivityNotFoundException e) {
            call.reject("Máy chưa có bộ nhận giọng nói", "missing");
        }
    }

    @ActivityCallback
    private void heard(PluginCall call, ActivityResult result) {
        if (call == null) return;
        Intent d = result.getData();
        ArrayList<String> t = d == null ? null : d.getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS);
        call.resolve(new JSObject().put("text", t == null || t.isEmpty() ? "" : t.get(0)));
    }
}
