package expo.modules.merchantalert

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.os.Handler
import android.os.Looper
import android.view.View
import android.widget.RemoteViews
import org.json.JSONArray
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.util.Collections
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.Executors

/** 桌面小组件的数据：由 JS 或后台检查在拿到本轮商品后写入。 */
internal object MerchantWidgetStore {
  private const val PREFS = "merchant-widget-v1"
  private const val KEY_LABEL = "roundLabel"
  private const val KEY_GOODS = "goods"

  data class Good(val name: String, val price: String, val iconUrl: String)

  data class Data(val roundLabel: String, val goods: List<Good>)

  fun save(context: Context, roundLabel: String, goods: List<Good>) {
    val array = JSONArray()
    goods.forEach { good ->
      array.put(
        JSONObject()
          .put("name", good.name)
          .put("price", good.price)
          .put("icon", good.iconUrl)
      )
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
        if (name.isNotEmpty()) {
          goods.add(Good(name, item.optString("price").trim(), item.optString("icon").trim()))
        }
      }
    }
    return Data(prefs.getString(KEY_LABEL, "").orEmpty(), goods)
  }
}

/** 小组件图标：内存缓存 + 后台下载，下载完成后重新刷新小组件。 */
internal object MerchantWidgetIcons {
  private val cache = ConcurrentHashMap<String, Bitmap>()
  private val pending = Collections.synchronizedSet(HashSet<String>())
  private val executor = Executors.newFixedThreadPool(3)
  private val main = Handler(Looper.getMainLooper())

  fun get(url: String): Bitmap? = if (url.isBlank()) null else cache[url]

  fun preload(urls: List<String>, onLoaded: () -> Unit) {
    urls.filter { it.isNotBlank() && !cache.containsKey(it) && pending.add(it) }.forEach { url ->
      executor.execute {
        try {
          val connection = URL(url).openConnection() as HttpURLConnection
          connection.connectTimeout = 8000
          connection.readTimeout = 8000
          connection.instanceFollowRedirects = true
          connection.setRequestProperty("User-Agent", "Mozilla/5.0")
          val bitmap = connection.inputStream.use { BitmapFactory.decodeStream(it) }
          if (bitmap != null) {
            val scaled = if (bitmap.width > 160 || bitmap.height > 160) {
              Bitmap.createScaledBitmap(bitmap, 128, 128, true)
            } else bitmap
            cache[url] = scaled
            main.post(onLoaded)
          }
        } catch (_: Exception) {
          // 图标下载失败时保留占位背景，不影响文字信息。
        } finally {
          pending.remove(url)
        }
      }
    }
  }
}

class MerchantWidgetProvider : AppWidgetProvider() {
  override fun onUpdate(context: Context, appWidgetManager: AppWidgetManager, appWidgetIds: IntArray) {
    if (appWidgetIds.isEmpty()) return
    val views = build(context)
    appWidgetIds.forEach { appWidgetManager.updateAppWidget(it, views) }
  }

  companion object {
    private val CELLS = intArrayOf(
      R.id.merchant_widget_cell_1, R.id.merchant_widget_cell_2,
      R.id.merchant_widget_cell_3, R.id.merchant_widget_cell_4
    )
    private val ICONS = intArrayOf(
      R.id.merchant_widget_icon_1, R.id.merchant_widget_icon_2,
      R.id.merchant_widget_icon_3, R.id.merchant_widget_icon_4
    )
    private val NAMES = intArrayOf(
      R.id.merchant_widget_name_1, R.id.merchant_widget_name_2,
      R.id.merchant_widget_name_3, R.id.merchant_widget_name_4
    )
    private val PRICES = intArrayOf(
      R.id.merchant_widget_price_1, R.id.merchant_widget_price_2,
      R.id.merchant_widget_price_3, R.id.merchant_widget_price_4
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
      val goods = data?.goods.orEmpty().take(CELLS.size)

      val label = data?.roundLabel?.ifBlank { "本轮商品" } ?: "打开 App 同步本轮商品"
      views.setTextViewText(R.id.merchant_widget_round, label)
      views.setTextViewText(R.id.merchant_widget_count, if (goods.isEmpty()) "" else "共 ${data?.goods?.size ?: goods.size} 件")
      views.setViewVisibility(R.id.merchant_widget_empty, if (goods.isEmpty()) View.VISIBLE else View.GONE)

      for (index in CELLS.indices) {
        if (index >= goods.size) {
          views.setViewVisibility(CELLS[index], View.GONE)
          continue
        }
        val good = goods[index]
        views.setViewVisibility(CELLS[index], View.VISIBLE)
        val bitmap = MerchantWidgetIcons.get(good.iconUrl)
        if (bitmap != null) {
          views.setImageViewBitmap(ICONS[index], bitmap)
        }
        views.setTextViewText(NAMES[index], good.name)
        if (good.price.isBlank()) {
          views.setViewVisibility(PRICES[index], View.GONE)
        } else {
          views.setTextViewText(PRICES[index], good.price)
          views.setViewVisibility(PRICES[index], View.VISIBLE)
        }
      }

      val missing = goods.map { it.iconUrl }.filter { it.isNotBlank() && MerchantWidgetIcons.get(it) == null }
      if (missing.isNotEmpty()) MerchantWidgetIcons.preload(missing) { refresh(context) }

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
