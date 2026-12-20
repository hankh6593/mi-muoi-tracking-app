package vn.mimuoi.app;

import android.content.Context;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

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
}
