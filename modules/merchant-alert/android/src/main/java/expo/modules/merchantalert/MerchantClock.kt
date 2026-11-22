package expo.modules.merchantalert

/**
 * 远行商人的轮次时间：北京时间每天 08 / 12 / 16 / 20 点各一轮，每轮 4 小时。
 * 与 JS 侧 src/merchant.ts 的 merchantPeriod 保持一致。
 */
internal object MerchantClock {
  private const val HOUR = 60 * 60 * 1000L
  private const val DAY = 24 * HOUR
  private const val OFFSET = 8 * HOUR
  /** 换轮后上游数据可能晚几十秒，检查时间往后错开。 */
  private const val SETTLE_MS = 90 * 1000L
  private const val MIN_DELAY_MS = 60 * 1000L

  data class Period(val start: Long, val end: Long, val round: Int)

  fun period(now: Long = System.currentTimeMillis()): Period {
    val midnight = Math.floorDiv(now + OFFSET, DAY) * DAY - OFFSET
    val hour = (now - midnight).toDouble() / HOUR
    if (hour < 8) return Period(midnight, midnight + 8 * HOUR, 0)
    val round = ((hour - 8) / 4).toInt() + 1
    val start = midnight + (8 + (round - 1) * 4) * HOUR
    return Period(start, start + 4 * HOUR, round)
  }

  /** 下一次检查时间：下一轮开始 90 秒后；20 点之后的下一次是次日 08:00。 */
  fun nextCheckAt(now: Long = System.currentTimeMillis()): Long {
    val current = period(now)
    val nextBoundary = if (current.round == 4) current.end + 8 * HOUR else current.end
    return nextBoundary + SETTLE_MS
  }

  fun scheduleDelay(now: Long = System.currentTimeMillis()): Long =
    (nextCheckAt(now) - now).coerceAtLeast(MIN_DELAY_MS)

  fun clock(ms: Long): String {
    val format = java.text.SimpleDateFormat("HH:mm", java.util.Locale.CHINA)
    format.timeZone = java.util.TimeZone.getTimeZone("Asia/Shanghai")
    return format.format(java.util.Date(ms))
  }

  fun windowLabel(period: Period): String = "${clock(period.start)}–${clock(period.end)}"
}