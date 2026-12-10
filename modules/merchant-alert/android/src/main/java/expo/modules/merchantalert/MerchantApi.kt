package expo.modules.merchantalert

import android.util.Log
import org.json.JSONArray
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
  val price: String?,
  val limit: String?,
  val startsAt: Long?,
  val endsAt: Long?,
  val round: Int?
)

internal data class RareMatch(val keyword: String, val item: MerchantItem)

/**
 * 原生拉取本轮远行商人商品。应用进程不在时由 WorkManager 直接调用，不依赖 JS。
 * 解析规则与 src/rocom.ts 的 getMerchantInfo 保持同一口径：取当前活动里的
 * get_props / get_extra_props / get_pets，以及根节点 goods / products。
 */
internal object MerchantApi {
  private const val TAG = "MerchantApi"
  private const val ENDPOINT =
    "https://wegame.shallow.ink/api/v1/games/rocom/merchant/info?refresh=true&random_goods=all"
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

  fun hasCurrentGoods(items: List<MerchantItem>, period: MerchantClock.Period, now: Long): Boolean {
    val duration = period.end - period.start
    val opening = period.start - (period.round - 1) * duration
    val closing = opening + 4 * duration
    // 与前台一致：全天商品本身不能证明接口已经切换到新一轮。
    return items.any { item ->
      val start = item.startsAt ?: return@any false
      val end = item.endsAt ?: return@any false
      if (start > now || end <= now) return@any false
      if (item.round == null) start >= period.start && end <= period.end
      else item.round == period.round && start >= opening && end <= closing
    }
  }

  fun fetchCurrentGoods(apiKey: String, userIdentifier: String, now: Long = System.currentTimeMillis()): List<MerchantItem>? {
    if (apiKey.isBlank() || userIdentifier.isBlank()) return null
    val connection = (URL(ENDPOINT).openConnection() as HttpURLConnection).apply {
      requestMethod = "GET"
      connectTimeout = 15_000
      readTimeout = 15_000
      setRequestProperty("Accept", "application/json")
      setRequestProperty("X-API-Key", apiKey)
      setRequestProperty("X-User-Identifier", userIdentifier)
    }
    return try {
      val code = connection.responseCode
      if (code !in 200..299) {
        Log.w(TAG, "merchant info HTTP $code")
        return null
      }
      val body = connection.inputStream.bufferedReader().use { it.readText() }
      val payload = JSONObject(body)
      if (payload.optInt("code", 0) != 0) {
        Log.w(TAG, "merchant info rejected: ${payload.optString("message")}")
        return null
      }
      parseGoods(payload, now)
    } catch (error: Exception) {
      Log.w(TAG, "merchant info failed: ${error.message}")
      null
    } finally {
      connection.disconnect()
    }
  }

  fun parseGoods(payload: JSONObject, now: Long): List<MerchantItem> {
    val data = payload.optJSONObject("data") ?: payload
    val period = MerchantClock.period(now)
    val activity = pickActivity(data, now)
    val result = mutableListOf<MerchantItem>()

    fun collect(array: JSONArray?, category: String) {
      if (array == null) return
      for (index in 0 until array.length()) {
        val raw = array.optJSONObject(index) ?: continue
        itemOf(raw, activity, now, period.round, category)?.let(result::add)
      }
    }

    collect(activity?.optJSONArray("get_props"), "道具")
    collect(activity?.optJSONArray("get_extra_props"), "额外道具")
    collect(activity?.optJSONArray("get_pets"), "精灵")
    collect(data.optJSONArray("goods") ?: data.optJSONArray("products"), "商品")
    return result.associateBy { it.category to it.name }.values.toList()
  }

  private fun pickActivity(data: JSONObject, now: Long): JSONObject? {
    val activities = data.optJSONArray("merchantActivities") ?: data.optJSONArray("merchant_activities") ?: return null
    var first: JSONObject? = null
    for (index in 0 until activities.length()) {
      val activity = activities.optJSONObject(index) ?: continue
      if (first == null) first = activity
      val start = firstTimestamp(activity, "start_time", "startTime")
      val end = firstTimestamp(activity, "end_time", "endTime")
      if ((start == null || start <= now) && (end == null || end > now)) return activity
    }
    return first
  }

  private fun itemOf(
    raw: JSONObject,
    activity: JSONObject?,
    now: Long,
    round: Int,
    category: String
  ): MerchantItem? {
    val name = firstString(raw, "name", "goods_name", "item_name", "title") ?: return null
    val start = firstTimestamp(raw, "start_time", "startTime") ?: activity?.let { firstTimestamp(it, "start_time", "startTime") }
    val end = firstTimestamp(raw, "end_time", "endTime") ?: activity?.let { firstTimestamp(it, "end_time", "endTime") }
    if (start != null && now < start) return null
    if (end != null && now >= end) return null
    val itemRound = firstInt(raw, "round")?.takeIf { it in 0..4 }
    if (itemRound != null && itemRound > 0 && itemRound != round) return null
    return MerchantItem(
      name = name,
      iconUrl = firstString(raw, "icon_url", "iconUrl", "image_url", "image")?.replace("&amp;", "&"),
      category = category,
      price = firstScalar(raw, "price", "cost"),
      limit = firstScalar(raw, "buy_limit_num", "buyLimitNum", "limit"),
      startsAt = start,
      endsAt = end,
      round = itemRound
    )
  }

  private fun firstString(source: JSONObject, vararg keys: String): String? {
    for (key in keys) {
      if (!source.has(key) || source.isNull(key)) continue
      val value = source.opt(key)
      if (value is String && value.trim().isNotEmpty()) return value.trim()
    }
    return null
  }

  private fun firstScalar(source: JSONObject, vararg keys: String): String? {
    for (key in keys) {
      if (!source.has(key) || source.isNull(key)) continue
      val value = source.opt(key)
      when (value) {
        is Number -> return if (value.toDouble() % 1.0 == 0.0) value.toLong().toString() else value.toString()
        is String -> if (value.trim().isNotEmpty()) return value.trim()
      }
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

  private fun firstInt(source: JSONObject, vararg keys: String): Int? {
    for (key in keys) {
      if (!source.has(key) || source.isNull(key)) continue
      val value = source.opt(key)
      when (value) {
        is Number -> return value.toInt()
        is String -> value.toIntOrNull()?.let { return it }
      }
    }
    return null
  }
}
