package expo.modules.merchantalert

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.view.View
import android.widget.RemoteViews
import org.json.JSONArray
import org.json.JSONObject

/** 桌面小组件的数据：由 JS 或后台检查在拿到本轮商品后写入。 */
internal object MerchantWidgetStore {
  private const val PREFS = "merchant-widget-v1"
  private const val KEY_LABEL = "roundLabel"
  private const val KEY_GOODS = "goods"

  data class Good(val name: String, val price: String)

  data class Data(val roundLabel: String, val goods: List<Good>)

  fun save(context: Context, roundLabel: String, goods: List<Good>) {
    val array = JSONArray()
    goods.forEach { good ->
      array.put(JSONObject().put("name", good.name).put("price", good.price))
    }
    context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit()
      .putString(KEY_LABEL, roundLabel)
      .putString(KEY_GOODS, array.toString())
      .apply()
  }

  fun load(context: Context): Data? {
    val prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
    val raw = prefs.getString(KEY_GOODS, null) ?: return null
    val goods = mutableListOf<Good>()
    runCatching {
      val array = JSONArray(raw)
      for (index in 0 until array.length()) {
        val item = array.optJSONObject(index) ?: continue
        val name = item.optString("name").trim()
        if (name.isNotEmpty()) goods.add(Good(name, item.optString("price").trim()))
      }
    }
    return Data(prefs.getString(KEY_LABEL, "").orEmpty(), goods)
  }
}

class MerchantWidgetProvider : AppWidgetProvider() {
  override fun onUpdate(context: Context, appWidgetManager: AppWidgetManager, appWidgetIds: IntArray) {
    if (appWidgetIds.isEmpty()) return
    val views = build(context)
    appWidgetIds.forEach { appWidgetManager.updateAppWidget(it, views) }
  }

  companion object {
    private val ROWS = intArrayOf(
      R.id.merchant_widget_row_1, R.id.merchant_widget_row_2, R.id.merchant_widget_row_3
    )
    private val NAMES = intArrayOf(
      R.id.merchant_widget_name_1, R.id.merchant_widget_name_2, R.id.merchant_widget_name_3
    )
    private val PRICES = intArrayOf(
      R.id.merchant_widget_price_1, R.id.merchant_widget_price_2, R.id.merchant_widget_price_3
    )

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
      val goods = data?.goods.orEmpty()

      val label = data?.roundLabel?.ifBlank { "本轮商品" } ?: "打开 App 同步本轮商品"
      views.setTextViewText(
        R.id.merchant_widget_round,
        if (goods.size > ROWS.size) "$label · 共 ${goods.size} 件" else label
      )
      if (goods.isEmpty()) {
        views.setTextViewText(NAMES[0], "本轮暂无商品")
        views.setTextViewText(PRICES[0], "")
        views.setViewVisibility(ROWS[0], View.VISIBLE)
        for (index in 1 until ROWS.size) views.setViewVisibility(ROWS[index], View.GONE)
        views.setViewVisibility(R.id.merchant_widget_more, View.GONE)
      } else {
        for (index in ROWS.indices) {
          if (index < goods.size) {
            val good = goods[index]
            views.setTextViewText(NAMES[index], good.name)
            views.setTextViewText(PRICES[index], good.price)
            views.setViewVisibility(ROWS[index], View.VISIBLE)
          } else {
            views.setViewVisibility(ROWS[index], View.GONE)
          }
        }
        views.setViewVisibility(R.id.merchant_widget_more, View.GONE)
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
