package expo.modules.merchantalert

import android.util.Log
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.text.ParsePosition
import java.text.SimpleDateFormat
import java.util.Locale

internal data class MerchantItem(
  val name: String,
  val iconUrl: String?,
  val category: String,
  val price: String? = null,
  val limit: String? = null
)

/** 远行日历 current 接口返回的本轮：开始时间、第几轮与商品。 */
internal data class MerchantCurrent(
  val periodStart: Long,
  val round: Int,
  val goods: List<MerchantItem>
)

internal data class RareMatch(val keyword: String, val item: MerchantItem)

/**
 * 原生拉取本轮远行商人商品：来自第三方「远行日历」(lkmerchant.online) 的公开接口
 * /api/merchant/current，不再请求官方 merchant/info。接口直接返回当前轮次的日期、
 * 起止时间、商品名与图标；没有价格、限购和单件商品的售卖时间。
 */
internal object MerchantApi {
  private const val TAG = "MerchantApi"
  private const val ENDPOINT = "https://lkmerchant.online/api/merchant/current"
  private val timeFormats = listOf(
    "yyyy-MM-dd'T'HH:mm:ss.SSSXXX", "yyyy-MM-dd'T'HH:mm:ssXXX",
    "yyyy-MM-dd'T'HH:mm:ss.SSS", "yyyy-MM-dd'T'HH:mm:ss"
  )

  val rareKeywords = listOf("棱镜球", "国王球", "祝福项坠", "炫彩精灵蛋")

  fun keywordOf(rawName: String?): String? {
    val name = rawName?.trim().orEmpty()
    if (name.isEmpty()) return null
    if (name.contains("棱镜球")) return "棱镜球"
    if (name.contains("国王球")) return "国王球"
    if (name.contains("祝福项坠")) return "祝福项坠"
    if (name.contains("炫彩") && name.contains("蛋")) return "炫彩精灵蛋"
    return null
  }

  fun rareMatches(items: List<MerchantItem>): List<RareMatch> {
    val byKeyword = LinkedHashMap<String, RareMatch>()
    for (item in items) {
      val keyword = keywordOf(item.name) ?: continue
      if (!byKeyword.containsKey(keyword)) byKeyword[keyword] = RareMatch(keyword, item)
    }
    return rareKeywords.mapNotNull { byKeyword[it] }
  }

  fun fetchCurrentGoods(): MerchantCurrent? {
    val connection = (URL(ENDPOINT).openConnection() as HttpURLConnection).apply {
      requestMethod = "GET"
      connectTimeout = 15_000
      readTimeout = 15_000
      setRequestProperty("Accept", "application/json")
    }
    return try {
      val code = connection.responseCode
      if (code !in 200..299) {
        Log.w(TAG, "merchant current HTTP $code")
        return null
      }
      val body = connection.inputStream.bufferedReader().use { it.readText() }
      parseCurrent(JSONObject(body))
    } catch (error: Exception) {
      Log.w(TAG, "merchant current failed: ${error.message}")
      null
    } finally {
      connection.disconnect()
    }
  }

  /**
   * 解析 /api/merchant/current：status 为 success 且 items 非空、period 有效才算拿到本轮。
   * 非营业时段、还没收集到商品或结构不完整时返回 null，由调用方按原节奏重试。
   */
  fun parseCurrent(payload: JSONObject): MerchantCurrent? {
    val data = payload.optJSONObject("data") ?: return null
    if (data.optBoolean("is_sleeping", false)) return null
    if (data.optString("status") != "success") return null
    val period = data.optJSONObject("period") ?: return null
    val round = period.optInt("no", 0)
    if (round !in 1..4) return null
    val start = firstTimestamp(period, "starts_at") ?: return null
    val end = firstTimestamp(period, "ends_at") ?: return null
    if (end <= start) return null
    val items = data.optJSONArray("items") ?: return null
    val seen = LinkedHashSet<String>()
    val goods = mutableListOf<MerchantItem>()
    for (index in 0 until items.length()) {
      val raw = items.optJSONObject(index) ?: continue
      val name = firstString(raw, "name", "raw_name") ?: continue
      if (!seen.add(name)) continue
      val icon = firstString(raw, "icon_url")?.replace("&amp;", "&")
      goods.add(MerchantItem(name = name, iconUrl = icon, category = "道具"))
    }
    if (goods.isEmpty()) return null
    return MerchantCurrent(periodStart = start, round = round, goods = goods)
  }

  private fun firstString(source: JSONObject, vararg keys: String): String? {
    for (key in keys) {
      if (!source.has(key) || source.isNull(key)) continue
      val value = source.opt(key)
      if (value is String && value.trim().isNotEmpty()) return value.trim()
    }
    return null
  }

  private fun firstTimestamp(source: JSONObject, vararg keys: String): Long? {
    for (key in keys) {
      val raw = source.opt(key) ?: continue
      if (raw == JSONObject.NULL) continue
      val value = raw.toString().trim()
      val numeric = (raw as? Number)?.toDouble() ?: value.toDoubleOrNull()
      if (numeric != null) {
        if (numeric.isFinite()) return (if (numeric < 100_000_000_000L) numeric * 1000 else numeric).toLong()
        continue
      }
      val iso = value.replace(' ', 'T')
      for (pattern in timeFormats) {
        val position = ParsePosition(0)
        val parsed = SimpleDateFormat(pattern, Locale.ROOT).apply { isLenient = false }.parse(iso, position)
        if (parsed != null && position.index == iso.length) return parsed.time
      }
    }
    return null
  }
}
