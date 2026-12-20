package vn.mimuoi.app;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.text.Html;
import android.widget.RemoteViews;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;
import org.json.JSONObject;

/** Widget "Bảng hôm nay": 2 cột Mì | Muối, giống bảng trắng trong app. */
public class TodayWidget extends AppWidgetProvider {
    static final String PREFS = "mm_widget";

    @Override
    public void onUpdate(Context c, AppWidgetManager m, int[] ids) {
        for (int id : ids) m.updateAppWidget(id, build(c));
    }

    static void refreshAll(Context c) {
        AppWidgetManager m = AppWidgetManager.getInstance(c);
        int[] ids = m.getAppWidgetIds(new ComponentName(c, TodayWidget.class));
        for (int id : ids) m.updateAppWidget(id, build(c));
    }

    private static CharSequence html(String s) {
        return Html.fromHtml(s == null ? "" : s, Html.FROM_HTML_MODE_COMPACT);
    }

    static RemoteViews build(Context c) {
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget_today);
        Intent open = new Intent(c, MainActivity.class).setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        PendingIntent pi = PendingIntent.getActivity(c, 0, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        v.setOnClickPendingIntent(R.id.w_root, pi);

        String today = new SimpleDateFormat("yyyy-MM-dd", Locale.US).format(new Date());
        JSONObject d = null;
        try {
            String raw = c.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString("data", null);
            if (raw != null) d = new JSONObject(raw);
        } catch (Exception ignored) { }

        String nMi = d != null ? d.optString("nMi", "Mì") : "Mì";
        String nMu = d != null ? d.optString("nMuoi", "Muối") : "Muối";
        v.setTextViewText(R.id.w_name_mi, nMi);
        v.setTextViewText(R.id.w_name_muoi, nMu);

        if (d == null || !today.equals(d.optString("d"))) {
            String dd = new SimpleDateFormat("dd/MM", Locale.US).format(new Date());
            v.setTextViewText(R.id.w_head, "Hôm nay · " + dd);
            v.setTextViewText(R.id.w_upd, "");
            v.setTextViewText(R.id.w_mi, html("<i>Chưa có dữ liệu hôm nay.<br>Chạm để mở app.</i>"));
            v.setTextViewText(R.id.w_muoi, "");
            return v;
        }
        v.setTextViewText(R.id.w_head, d.optString("head", "Hôm nay"));
        v.setTextViewText(R.id.w_upd, d.optString("upd", ""));
        v.setTextViewText(R.id.w_mi, html(d.optString("mi")));
        v.setTextViewText(R.id.w_muoi, html(d.optString("muoi")));
        return v;
    }
}
