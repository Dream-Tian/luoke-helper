package expo.modules.merchantalert

import android.content.Context
import androidx.core.util.AtomicFile
import org.json.JSONArray
import org.json.JSONException
import org.json.JSONObject
import java.io.File
import java.io.FileNotFoundException

/** 原生任务独立写入，避免和 JS 同时改写同一个文件；记录页读取两份记录。 */
internal object MerchantHistoryStore {
  private const val FILE_NAME = "merchant-history-background-v1.json"
  private const val HISTORY_LIMIT = 1000

  @Synchronized
  fun record(context: Context, period: MerchantClock.Period, goods: List<MerchantItem>, recordedAt: Long) {
    // Expo FileSystem 的 Paths.document 在独立 Android 应用中同样指向 filesDir。
    val file = AtomicFile(File(context.filesDir, FILE_NAME))
    val rounds = readRounds(file)
    if ((rounds[period.start]?.optLong("recordedAt") ?: 0) >= recordedAt) return
    val storedGoods = JSONArray(goods.map { good ->
      JSONObject()
        .put("name", good.name)
        .put("image", good.iconUrl)
        .put("category", good.category)
        .put("price", good.price)
        .put("limit", good.limit)
        .put("startsAt", good.startsAt)
        .put("endsAt", good.endsAt)
    })
    rounds[period.start] = JSONObject()
      .put("start", period.start)
      .put("round", period.round)
      .put("recordedAt", recordedAt)
      .put("goods", storedGoods)
    val recent = rounds.entries.sortedByDescending { it.key }.take(HISTORY_LIMIT).map { it.value }
    val body = JSONObject().put("version", 1).put("rounds", JSONArray(recent))
    val stream = file.startWrite()
    try {
      stream.write(body.toString().toByteArray(Charsets.UTF_8))
      file.finishWrite(stream)
    } catch (error: Exception) {
      file.failWrite(stream)
      throw error
    }
  }

  private fun readRounds(file: AtomicFile): MutableMap<Long, JSONObject> {
    val rounds = try {
      JSONObject(file.readFully().toString(Charsets.UTF_8)).optJSONArray("rounds")
    } catch (_: FileNotFoundException) {
      null
    } catch (_: JSONException) {
      null
    }
    val byStart = mutableMapOf<Long, JSONObject>()
    if (rounds != null) {
      for (index in 0 until rounds.length()) {
        val round = rounds.optJSONObject(index) ?: continue
        val start = round.optLong("start")
        if (start > 0) byStart[start] = round
      }
    }
    return byStart
  }
}
