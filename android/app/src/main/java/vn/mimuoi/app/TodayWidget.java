package vn.mimuoi.app;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.view.View;
import android.widget.RemoteViews;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;
import org.json.JSONObject;

/** Widget "Bảng hôm nay": bảng kẻ dòng, 2 cột Mì | Muối. Các dòng do WidgetRowsService vẽ, cuộn được. */
public class TodayWidget extends AppWidgetProvider {
    static final String PREFS = "mm_widget";

    @Override
    public void onUpdate(Context c, AppWidgetManager m, int[] ids) {
        draw(c, m, ids);
    }

    private static void draw(Context c, AppWidgetManager m, int[] ids) {
        for (int id : ids) m.updateAppWidget(id, build(c, id));
        if (ids.length > 0) m.notifyAppWidgetViewDataChanged(ids, R.id.w_list);
    }

    static void refreshAll(Context c) {
        AppWidgetManager m = AppWidgetManager.getInstance(c);
        int[] ids = m.getAppWidgetIds(new ComponentName(c, TodayWidget.class));
        draw(c, m, ids);
    }

    /** Dữ liệu bảng của hôm nay; null khi chưa có hoặc còn là của ngày cũ. */
    static JSONObject today(Context c) {
        try {
            String raw = c.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString("data", null);
            if (raw == null) return null;
            JSONObject d = new JSONObject(raw);
            String day = new SimpleDateFormat("yyyy-MM-dd", Locale.US).format(new Date());
            return day.equals(d.optString("d")) ? d : null;
        } catch (Exception e) {
            return null;
        }
    }

    static RemoteViews build(Context c, int id) {
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget_today);
        Intent open = new Intent(c, MainActivity.class).setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        PendingIntent pi = PendingIntent.getActivity(c, 0, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        v.setOnClickPendingIntent(R.id.w_root, pi);

        // Dòng trong danh sách cần mẫu PendingIntent riêng (phải là MUTABLE để ghép fill-in intent)
        int mut = Build.VERSION.SDK_INT >= 31 ? PendingIntent.FLAG_MUTABLE : 0;
        v.setPendingIntentTemplate(R.id.w_list, PendingIntent.getActivity(c, 1, open, PendingIntent.FLAG_UPDATE_CURRENT | mut));
        Intent rows = new Intent(c, WidgetRowsService.class).putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, id);
        rows.setData(Uri.parse(rows.toUri(Intent.URI_INTENT_SCHEME)));
        v.setRemoteAdapter(R.id.w_list, rows);

        JSONObject d = today(c);
        v.setTextViewText(R.id.w_name_mi, d != null ? d.optString("nMi", "Mì") : "Mì");
        v.setTextViewText(R.id.w_name_muoi, d != null ? d.optString("nMuoi", "Muối") : "Muối");
        v.setTextViewText(R.id.w_head, d != null ? d.optString("head", "Hôm nay") : "Hôm nay · " + new SimpleDateFormat("dd/MM", Locale.US).format(new Date()));
        v.setTextViewText(R.id.w_upd, d != null ? d.optString("upd", "") : "");
        v.setViewVisibility(R.id.w_empty, d == null ? View.VISIBLE : View.GONE);
        v.setViewVisibility(R.id.w_list, d == null ? View.GONE : View.VISIBLE);
        return v;
    }
}
