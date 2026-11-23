package expo.modules.merchantalert

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.os.SystemClock
import android.view.View
import android.widget.RemoteViews
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

/** 桌面小组件的数据：由 JS 或后台检查在拿到本轮商品后写入。 */
internal object MerchantWidgetStore {
  private const val PREFS = "merchant-widget-v1"
  private const val KEY_NEXT = "nextRefreshAt"
  private const val KEY_LABEL = "roundLabel"
  private const val KEY_RARES = "rares"
  private const val KEY_UPDATED = "updatedAt"

  data class Data(val nextRefreshAt: Long, val roundLabel: String, val rares: List<String>, val updatedAt: Long)

  fun save(context: Context, nextRefreshAt: Long, roundLabel: String, rares: List<String>, updatedAt: Long = System.currentTimeMillis()) {
    context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit()
      .putLong(KEY_NEXT, nextRefreshAt)
      .putString(KEY_LABEL, roundLabel)
      .putString(KEY_RARES, rares.joinToString("\n"))
      .putLong(KEY_UPDATED, updatedAt)
      .apply()
  }

  fun load(context: Context): Data? {
    val prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
    if (!prefs.contains(KEY_UPDATED)) return null
    val rares = prefs.getString(KEY_RARES, "").orEmpty().split("\n").filter { it.isNotBlank() }
    return Data(
      nextRefreshAt = prefs.getLong(KEY_NEXT, 0L),
      roundLabel = prefs.getString(KEY_LABEL, "").orEmpty(),
      rares = rares,
      updatedAt = prefs.getLong(KEY_UPDATED, 0L)
    )
  }
}

class MerchantWidgetProvider : AppWidgetProvider() {
  override fun onUpdate(context: Context, appWidgetManager: AppWidgetManager, appWidgetIds: IntArray) {
    if (appWidgetIds.isEmpty()) return
    val views = build(context)
    appWidgetIds.forEach { appWidgetManager.updateAppWidget(it, views) }
  }

  companion object {
    fun refresh(context: Context) {
      val manager = AppWidgetManager.getInstance(context)
      val ids = manager.getAppWidgetIds(ComponentName(context, MerchantWidgetProvider::class.java))
      if (ids.isEmpty()) return
      val views = build(context)
      ids.forEach { manager.updateAppWidget(it, views) }
    }

    private fun build(context: Context): RemoteViews {
      val views = RemoteViews(context.packageName, R.layout.merchant_widget)
      val data = MerchantWidgetStore.load(context)
      if (data == null) {
        views.setTextViewText(R.id.merchant_widget_round, "打开 App 同步本轮商品")
        views.setTextViewText(R.id.merchant_widget_rares, "同步后显示稀有商品")
        views.setViewVisibility(R.id.merchant_widget_chrono, View.GONE)
        views.setViewVisibility(R.id.merchant_widget_waiting, View.VISIBLE)
        attachLaunch(context, views)
        return views
      }

      views.setTextViewText(R.id.merchant_widget_round, data.roundLabel.ifBlank { "本轮商品" })
      val stamp = SimpleDateFormat("MM-dd HH:mm", Locale.CHINA).format(Date(data.updatedAt))
      views.setTextViewText(R.id.merchant_widget_updated, "更新于 $stamp")
      views.setTextViewText(
        R.id.merchant_widget_rares,
        if (data.rares.isEmpty()) "本轮没有稀有商品" else data.rares.joinToString(" · ")
      )

      val remaining = data.nextRefreshAt - System.currentTimeMillis()
      if (remaining > 0) {
        views.setChronometerCountDown(R.id.merchant_widget_chrono, true)
        views.setChronometer(R.id.merchant_widget_chrono, SystemClock.elapsedRealtime() + remaining, null, true)
        views.setViewVisibility(R.id.merchant_widget_chrono, View.VISIBLE)
        views.setViewVisibility(R.id.merchant_widget_waiting, View.GONE)
      } else {
        views.setViewVisibility(R.id.merchant_widget_chrono, View.GONE)
        views.setViewVisibility(R.id.merchant_widget_waiting, View.VISIBLE)
      }

      attachLaunch(context, views)
      return views
    }

    private fun attachLaunch(context: Context, views: RemoteViews) {
      val launch = context.packageManager.getLaunchIntentForPackage(context.packageName) ?: return
      launch.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      val pending = PendingIntent.getActivity(
        context,
        0,
        launch,
        PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
      )
      views.setOnClickPendingIntent(R.id.merchant_widget_root, pending)
    }
  }
}
