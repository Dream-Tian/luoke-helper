package expo.modules.merchantalert

import android.content.Context
import android.util.Log
import androidx.work.Worker
import androidx.work.WorkerParameters

/**
 * 到点检查：应用不在前台时由 WorkManager 唤醒，原生拉取本轮商品，
 * 命中稀有商品就地发通知，再安排下一轮。全程不依赖 JS，所以「没打开应用」也能提醒。
 */
internal class MerchantCheckWorker(context: Context, params: WorkerParameters) :
  Worker(context, params) {

  override fun doWork(): Result {
    val outcome = MerchantChecker.check(applicationContext)
    when (outcome) {
      MerchantChecker.Outcome.DISABLED -> MerchantScheduler.cancel(applicationContext)
      MerchantChecker.Outcome.MISSING_CONFIG, MerchantChecker.Outcome.SKIPPED -> MerchantScheduler.scheduleNext(applicationContext)
      MerchantChecker.Outcome.RETRY -> return Result.retry()
      MerchantChecker.Outcome.CHECKED -> MerchantScheduler.scheduleNext(applicationContext)
    }
    return Result.success()
  }
}

/** 一次完整的「拉取本轮商品 → 命中稀有商品就提醒」；WorkManager 与调试广播共用。 */
internal object MerchantChecker {
  enum class Outcome { DISABLED, MISSING_CONFIG, RETRY, SKIPPED, CHECKED }

  fun check(context: Context, now: Long = System.currentTimeMillis()): Outcome {
    val tag = "MerchantChecker"
    if (!MerchantConfig.enabled(context)) {
      Log.i(tag, "alert disabled")
      return Outcome.DISABLED
    }
    val apiKey = MerchantConfig.apiKey(context)
    val userIdentifier = MerchantConfig.userIdentifier(context)
    if (apiKey.isBlank() || userIdentifier.isBlank()) {
      Log.w(tag, "missing api key or user id")
      return Outcome.MISSING_CONFIG
    }
    val period = MerchantClock.period(now)
    if (period.round == 0) {
      Log.i(tag, "shop closed, skip")
      return Outcome.SKIPPED
    }
    val goods = MerchantApi.fetchCurrentGoods(apiKey, userIdentifier, now)
    val receivedAt = System.currentTimeMillis()
    if (MerchantClock.period(receivedAt).start != period.start) return Outcome.SKIPPED
    if (goods == null || !MerchantApi.hasCurrentGoods(goods, period, receivedAt)) {
      Log.w(tag, "current round goods not available")
      return Outcome.RETRY
    }
    val saved = runCatching {
      MerchantHistoryStore.record(context, period, goods, receivedAt)
    }.onFailure { Log.w(tag, "history save failed", it) }.isSuccess
    val matches = MerchantApi.rareMatches(goods)
    Log.i(tag, "round=${period.round} goods=${goods.size} rare=${matches.map { it.item.name }}")
    MerchantWidgetStore.save(
      context,
      "第 ${period.round} 轮 · ${MerchantClock.clock(period.start)}–${MerchantClock.clock(period.end)}",
      goods.distinctBy { it.name }.map { MerchantWidgetStore.Good(it.name, it.price ?: "", it.iconUrl ?: "") }
    )
    MerchantWidgetProvider.refresh(context)
    if (matches.isNotEmpty()) {
      val signature = signatureOf(period, matches)
      if (signature != MerchantConfig.lastSignature(context)) {
        val content = MerchantAlertContent.of(period, matches, MerchantConfig.durationMs(context))
        if (MerchantNotifier.post(context, content, alert = true)) {
          MerchantConfig.markSignature(context, signature)
          Log.i(tag, "alerted ${matches.joinToString { it.item.name }}")
        }
      } else {
        Log.i(tag, "already alerted this round: $signature")
      }
    }
    return if (saved) Outcome.CHECKED else Outcome.RETRY
  }

  private fun signatureOf(period: MerchantClock.Period, matches: List<RareMatch>): String {
    if (matches.isEmpty()) return ""
    return "${period.start}:${matches.map { it.keyword }.sorted().joinToString("|")}"
  }
}

/** 原生通知文案：标题/正文都带上具体商品，配合商品图标一起展示。 */
internal object MerchantAlertContent {
  fun of(period: MerchantClock.Period, matches: List<RareMatch>, durationMs: Long): AlertContent {
    val names = matches.map { it.item.name }.distinct()
    val first = matches.first()
    val window = MerchantClock.windowLabel(period)
    fun lines(separator: String, withLimit: Boolean) = matches.joinToString(separator) { match ->
      val price = match.item.price?.let { " $it" }.orEmpty()
      val limit = if (withLimit) match.item.limit?.let { " · 限购 $it" }.orEmpty() else ""
      "${match.item.name}$price$limit"
    }
    return AlertContent(
      // 流体云卡片只展示 title / 计时 / subText / 进度条，商品放在副标题里才看得见。
      title = "远行商人 · 第 ${period.round} 轮",
      text = "${lines("、", false)} · $window",
      bigText = lines("\n", true),
      chip = first.keyword,
      subText = lines(" · ", false),
      largeIconUrl = first.item.iconUrl,
      accent = MerchantNotifier.accentFor(first.keyword),
      durationMs = durationMs.coerceIn(MerchantNotifier.MIN_DURATION_MS, MerchantNotifier.MAX_DURATION_MS)
    )
  }
}
