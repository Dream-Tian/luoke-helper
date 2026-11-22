package expo.modules.merchantalert

import android.Manifest
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Color
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import androidx.core.graphics.drawable.IconCompat
import java.net.HttpURLConnection
import java.net.URL

internal data class AlertContent(
  val title: String,
  val text: String,
  val bigText: String? = null,
  val chip: String? = null,
  val subText: String? = null,
  val largeIconUrl: String? = null,
  val accent: Int = MerchantNotifier.DEFAULT_ACCENT,
  val durationMs: Long = MerchantNotifier.DEFAULT_DURATION_MS
)

/**
 * 远行商人通知的统一出图逻辑：原生定时任务（应用不在前台）和 JS 前台提醒都走这里。
 *
 * Android 16（API 36）起支持「实时更新」，ColorOS 16 的流体云完整兼容该规范：
 * 声明 POST_PROMOTED_NOTIFICATIONS、通知为 ongoing 且设置 contentTitle、使用富样式
 * （ProgressStyle）并调用 setRequestPromotedOngoing(true) 之后，系统会把通知提升为
 * 状态栏胶囊 / 流体云卡片。低于 Android 16 的设备退化为普通高优先级通知（横幅提示）。
 */
internal object MerchantNotifier {
  const val CHANNEL_ID = "merchant-alert-v1"
  const val NOTIFICATION_ID = 0x4D41
  const val DEFAULT_DURATION_MS = 5 * 60 * 1000L
  const val MIN_DURATION_MS = 30 * 1000L
  const val MAX_DURATION_MS = 60 * 60 * 1000L
  /** 稀有商品统一用金色强调，和首页「远行商人」卡片的金色高亮一致。 */
  const val DEFAULT_ACCENT = 0xFFD4A017.toInt()

  private val iconCache = HashMap<String, Bitmap?>()

  fun livePlatform(): Boolean = Build.VERSION.SDK_INT >= Build.VERSION_CODES.BAKLAVA

  fun hasPermission(context: Context): Boolean {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) return true
    return ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS) ==
      PackageManager.PERMISSION_GRANTED
  }

  fun ensureChannel(context: Context) {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
    val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager ?: return
    if (manager.getNotificationChannel(CHANNEL_ID) != null) return
    val channel = NotificationChannel(CHANNEL_ID, "远行商人提醒", NotificationManager.IMPORTANCE_HIGH).apply {
      description = "远行商人上架棱镜球、国王球、祝福项坠或炫彩精灵蛋时提醒"
      enableVibration(true)
      setShowBadge(true)
      lockscreenVisibility = Notification.VISIBILITY_PUBLIC
    }
    manager.createNotificationChannel(channel)
  }

  fun cancel(context: Context) {
    NotificationManagerCompat.from(context.applicationContext).cancel(NOTIFICATION_ID)
  }

  /** 发一条提醒；alert=true 时允许响铃震动，ticker 刷新时传 false 避免重复打扰。 */
  fun post(context: Context, content: AlertContent, alert: Boolean = true): Boolean {
    val target = context.applicationContext
    if (!hasPermission(target)) return false
    ensureChannel(target)
    val remaining = content.durationMs.coerceIn(MIN_DURATION_MS, MAX_DURATION_MS)
    return runCatching {
      NotificationManagerCompat.from(target)
        .notify(NOTIFICATION_ID, buildBest(target, content, remaining, alert))
      true
    }.getOrDefault(false)
  }

  /** 常驻通知的进度刷新：只更新通知，不重新响铃。 */
  fun refresh(context: Context, content: AlertContent, remainingMs: Long): Boolean {
    val target = context.applicationContext
    if (remainingMs <= 0L) {
      cancel(target)
      return false
    }
    return runCatching {
      NotificationManagerCompat.from(target)
        .notify(NOTIFICATION_ID, buildBest(target, content, remainingMs, false))
      true
    }.getOrDefault(false)
  }

  fun activeNotification(context: Context): Notification? =
    (context.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager)
      ?.activeNotifications
      ?.firstOrNull { it.id == NOTIFICATION_ID }
      ?.notification

  fun isPromoted(context: Context): Boolean {
    val notification = activeNotification(context) ?: return false
    return livePlatform() && (notification.flags and Notification.FLAG_PROMOTED_ONGOING) != 0
  }

  fun canPostPromoted(context: Context): Boolean {
    if (!livePlatform()) return false
    val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager ?: return false
    return manager.canPostPromotedNotifications()
  }

  private fun build(
    context: Context,
    content: AlertContent,
    remainingMs: Long,
    alert: Boolean,
    live: Boolean,
    colorized: Boolean
  ): Notification {
    val totalSeconds = (content.durationMs / 1000L).toInt().coerceAtLeast(1)
    val elapsedSeconds = ((content.durationMs - remainingMs) / 1000L).toInt().coerceIn(0, totalSeconds)
    val deadline = System.currentTimeMillis() + remainingMs

    val builder = NotificationCompat.Builder(context, CHANNEL_ID)
      .setSmallIcon(R.drawable.ic_merchant_alert)
      .setContentTitle(content.title)
      .setContentText(content.text)
      .setColor(content.accent)
      .setOngoing(true)
      .setAutoCancel(false)
      .setOnlyAlertOnce(!alert)
      .setPriority(NotificationCompat.PRIORITY_HIGH)
      .setCategory(NotificationCompat.CATEGORY_EVENT)
      .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
      // 系统按「距取消的剩余时间」走秒并到期取消，进程被杀也不影响。
      .setWhen(deadline)
      .setShowWhen(true)
      .setUsesChronometer(true)
      .setChronometerCountDown(true)
      .setTimeoutAfter(remainingMs.coerceAtLeast(1000L))

    content.subText?.takeIf { it.isNotBlank() }?.let(builder::setSubText)
    loadIcon(content.largeIconUrl)?.let(builder::setLargeIcon)
    launchIntent(context)?.let(builder::setContentIntent)

    if (live) {
      // 实时更新（流体云）准入条件：ongoing + contentTitle + 富样式 + 请求提升。
      builder.setRequestPromotedOngoing(true)
      if (colorized) builder.setColorized(true)
      content.chip?.takeIf { it.isNotBlank() }?.let(builder::setShortCriticalText)
      builder.setStyle(
        NotificationCompat.ProgressStyle()
          .setProgress(elapsedSeconds)
          .setStyledByProgress(false)
          .setProgressTrackerIcon(IconCompat.createWithResource(context, R.drawable.ic_merchant_alert))
          .addProgressSegment(NotificationCompat.ProgressStyle.Segment(totalSeconds).setColor(content.accent))
      )
    } else {
      val bigText = content.bigText?.takeIf { it.isNotBlank() } ?: content.text
      builder.setStyle(NotificationCompat.BigTextStyle().bigText(bigText))
    }

    return builder.build()
  }

  private fun buildBest(context: Context, content: AlertContent, remainingMs: Long, alert: Boolean): Notification {
    if (!livePlatform()) return build(context, content, remainingMs, false, false, false)
    // 优先带着色（AOSP 16 提升条件要求 EXTRA_COLORIZED），平台不认时再退回不着色。
    val colorized = build(context, content, remainingMs, alert, true, true)
    if (promotable(colorized) != false) return colorized
    val plain = build(context, content, remainingMs, alert, true, false)
    return if (promotable(plain) == true) plain else colorized
  }

  private fun promotable(notification: Notification): Boolean? = runCatching {
    val method = Notification::class.java.getMethod("hasPromotableCharacteristics")
    method.invoke(notification) as? Boolean
  }.getOrNull()

  private fun launchIntent(context: Context): PendingIntent? {
    val intent = context.packageManager.getLaunchIntentForPackage(context.packageName) ?: return null
    intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)
    return PendingIntent.getActivity(
      context,
      NOTIFICATION_ID,
      intent,
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    )
  }

  /** 商品图标：下载失败就退回小图标，不让网络问题挡住通知。 */
  private fun loadIcon(url: String?): Bitmap? {
    val clean = url?.trim().orEmpty()
    if (clean.isEmpty()) return null
    synchronized(iconCache) { if (iconCache.containsKey(clean)) return iconCache[clean] }
    val bitmap = runCatching {
      val connection = (URL(clean).openConnection() as HttpURLConnection).apply {
        connectTimeout = 5_000
        readTimeout = 5_000
        setRequestProperty("Accept", "image/*")
      }
      try {
        if (connection.responseCode !in 200..299) return@runCatching null
        BitmapFactory.decodeStream(connection.inputStream)
      } finally {
        connection.disconnect()
      }
    }.getOrNull()
    synchronized(iconCache) { iconCache[clean] = bitmap }
    return bitmap
  }

  fun accentFor(keyword: String?): Int = when (keyword) {
    "棱镜球" -> 0xFF3B82F6.toInt()
    "国王球" -> 0xFFD4A017.toInt()
    "祝福项坠" -> 0xFFA855F7.toInt()
    "炫彩精灵蛋" -> 0xFFEC4899.toInt()
    else -> DEFAULT_ACCENT
  }
}

/** 把 Android 颜色字符串（#RRGGBB）转成 int，失败回退默认金色。 */
internal fun accentOf(raw: String?): Int {
  val value = raw?.trim().orEmpty()
  if (value.isEmpty()) return MerchantNotifier.DEFAULT_ACCENT
  return runCatching { Color.parseColor(value) }.getOrDefault(MerchantNotifier.DEFAULT_ACCENT)
}