package expo.modules.merchantalert

import android.Manifest
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Color
import android.net.Uri
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.provider.Settings
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import androidx.core.graphics.drawable.IconCompat
import expo.modules.interfaces.permissions.PermissionsResponseListener
import expo.modules.interfaces.permissions.PermissionsStatus
import expo.modules.kotlin.Promise
import expo.modules.kotlin.functions.Queues
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import expo.modules.kotlin.records.Field
import expo.modules.kotlin.records.Record

/**
 * 远行商人提醒的原生通知。
 *
 * Android 16（API 36）起系统支持「实时更新」，ColorOS 16 的流体云完整兼容该规范：
 * 声明 POST_PROMOTED_NOTIFICATIONS、通知为 ongoing 且设置 contentTitle、使用富样式
 * （ProgressStyle）并调用 setRequestPromotedOngoing(true) 之后，系统会把通知提升为
 * 状态栏胶囊 / 流体云卡片。低于 Android 16 的设备退化为普通高优先级通知（横幅提示）。
 *
 * 注意：这里不能只用 NotificationManager.canPostPromotedNotifications() 决定要不要走
 * 实时更新——AOSP 里该值默认取 aconfig 开关 uiRichOngoing()（未开时恒为 false），
 * 厂商 ROM 也常常没打开它，但 SystemUI 仍会按 extras 提升通知。因此只要系统是
 * Android 16 就一律按实时更新发送，是否真的被提升由系统决定。
 */
private const val CHANNEL_ID = "merchant-alert-v1"
private const val CHANNEL_NAME = "远行商人提醒"
private const val NOTIFICATION_ID = 0x4D41
private const val DEFAULT_DURATION_MS = 5 * 60 * 1000L
private const val MIN_DURATION_MS = 30 * 1000L
private const val MAX_DURATION_MS = 60 * 60 * 1000L
private const val TICK_MS = 20 * 1000L
private const val DEFAULT_ACCENT = 0xFF3B82F6.toInt()

class MerchantAlertOptions : Record {
  @Field var title: String? = null
  @Field var text: String? = null
  @Field var chip: String? = null
  @Field var durationMs: Double? = null
  @Field var accent: String? = null
}

class MerchantAlertModule : Module() {
  private val handler = Handler(Looper.getMainLooper())
  private var ticker: Runnable? = null
  private var deadline = 0L
  private var windowMs = DEFAULT_DURATION_MS
  private var current: MerchantAlertOptions? = null

  private val hostContext: Context?
    get() = appContext.reactContext ?: appContext.currentActivity?.applicationContext

  private fun livePlatform(): Boolean = Build.VERSION.SDK_INT >= Build.VERSION_CODES.BAKLAVA

  private fun accentOf(options: MerchantAlertOptions?): Int {
    val raw = options?.accent?.trim().orEmpty()
    if (raw.isEmpty()) return DEFAULT_ACCENT
    return runCatching { Color.parseColor(raw) }.getOrDefault(DEFAULT_ACCENT)
  }

  private fun notificationManager(target: Context): NotificationManager? =
    target.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager

  /** 系统当前的「允许提升本应用通知」设置；仅用于展示，不代表能不能发实时更新。 */
  private fun canPostPromoted(target: Context): Boolean {
    if (!livePlatform()) return false
    return notificationManager(target)?.canPostPromotedNotifications() == true
  }

  private fun hasPermission(target: Context): Boolean {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) return true
    return ContextCompat.checkSelfPermission(target, Manifest.permission.POST_NOTIFICATIONS) ==
      PackageManager.PERMISSION_GRANTED
  }

  /**
   * 用平台的 Notification.hasPromotableCharacteristics() 反查「这条通知能不能被提升」，
   * 用来在「要不要着色」之间自动选一个能通过的组合（API 36 内部要求 EXTRA_COLORIZED，
   * 但文档又写着不要着色，不同 ROM 的行为并不一致）。用反射避免依赖隐藏的 flag API。
   */
  private fun hasPromotableCharacteristics(notification: Notification): Boolean? = runCatching {
    val method = Notification::class.java.getMethod("hasPromotableCharacteristics")
    method.invoke(notification) as? Boolean
  }.getOrNull()

  private fun ensureChannel(target: Context) {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
    val manager = notificationManager(target) ?: return
    if (manager.getNotificationChannel(CHANNEL_ID) != null) return
    val channel = NotificationChannel(CHANNEL_ID, CHANNEL_NAME, NotificationManager.IMPORTANCE_HIGH).apply {
      description = "远行商人上架棱镜球、国王球、祝福项坠或炫彩蛋时提醒"
      enableVibration(true)
      setShowBadge(true)
      lockscreenVisibility = Notification.VISIBILITY_PUBLIC
    }
    manager.createNotificationChannel(channel)
  }

  private fun launchIntent(target: Context): PendingIntent? {
    val intent = target.packageManager.getLaunchIntentForPackage(target.packageName) ?: return null
    intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)
    return PendingIntent.getActivity(
      target,
      NOTIFICATION_ID,
      intent,
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    )
  }

  private fun build(
    target: Context,
    options: MerchantAlertOptions,
    remainingMs: Long,
    live: Boolean,
    alert: Boolean,
    colorized: Boolean
  ): Notification {
    val title = options.title?.takeIf { it.isNotBlank() } ?: "远行商人"
    val text = options.text.orEmpty()
    val accent = accentOf(options)
    val totalSeconds = (windowMs / 1000L).toInt().coerceAtLeast(1)
    val elapsedSeconds = ((windowMs - remainingMs) / 1000L).toInt().coerceIn(0, totalSeconds)

    val builder = NotificationCompat.Builder(target, CHANNEL_ID)
      .setSmallIcon(R.drawable.ic_merchant_alert)
      .setContentTitle(title)
      .setContentText(text)
      .setColor(accent)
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

    launchIntent(target)?.let { builder.setContentIntent(it) }

    if (live) {
      // 实时更新（流体云）准入条件：ongoing + contentTitle + 富样式 + 请求提升。
      builder.setRequestPromotedOngoing(true)
      if (colorized) builder.setColorized(true)
      options.chip?.takeIf { it.isNotBlank() }?.let { builder.setShortCriticalText(it) }
      builder.setStyle(
        NotificationCompat.ProgressStyle()
          .setProgress(elapsedSeconds)
          .setStyledByProgress(false)
          .setProgressTrackerIcon(IconCompat.createWithResource(target, R.drawable.ic_merchant_alert))
          .addProgressSegment(
            NotificationCompat.ProgressStyle.Segment(totalSeconds).setColor(accent)
          )
      )
    } else {
      builder.setStyle(NotificationCompat.BigTextStyle().bigText(text))
    }

    return builder.build()
  }

  /** 优先带着色（AOSP 16 提升条件要求 EXTRA_COLORIZED），平台不认时再退回不着色。 */
  private fun buildBest(
    target: Context,
    options: MerchantAlertOptions,
    remainingMs: Long,
    live: Boolean,
    alert: Boolean
  ): Notification {
    if (!live) return build(target, options, remainingMs, false, alert, false)
    val colorized = build(target, options, remainingMs, true, alert, true)
    if (hasPromotableCharacteristics(colorized) != false) return colorized
    val plain = build(target, options, remainingMs, true, alert, false)
    return if (hasPromotableCharacteristics(plain) == true) plain else colorized
  }

  private fun stopTicker() {
    ticker?.let { handler.removeCallbacks(it) }
    ticker = null
  }

  private fun startTicker(target: Context) {
    stopTicker()
    val appContextRef = target.applicationContext
    val runnable = object : Runnable {
      override fun run() {
        if (!appContext.hasActiveReactInstance) {
          // 进程还在但 JS 已卸载：停止刷新进度，交给系统到期取消。
          ticker = null
          return
        }
        val remaining = deadline - System.currentTimeMillis()
        if (remaining <= 0L) {
          NotificationManagerCompat.from(appContextRef).cancel(NOTIFICATION_ID)
          ticker = null
          return
        }
        val options = current ?: return
        runCatching {
          NotificationManagerCompat.from(appContextRef)
            .notify(NOTIFICATION_ID, buildBest(appContextRef, options, remaining, livePlatform(), false))
        }
        handler.postDelayed(this, TICK_MS)
      }
    }
    ticker = runnable
    handler.postDelayed(runnable, TICK_MS)
  }

  private fun activeNotification(target: Context): Notification? =
    notificationManager(target)?.activeNotifications?.firstOrNull { it.id == NOTIFICATION_ID }?.notification

  private fun activeState(target: Context): Map<String, Any?> {
    val notification = activeNotification(target)
    val flags = notification?.flags ?: 0
    val promoted = livePlatform() && (flags and Notification.FLAG_PROMOTED_ONGOING) != 0
    return mapOf("shown" to (notification != null), "promoted" to promoted)
  }

  private fun status(target: Context): Map<String, Any?> {
    val channelCreated = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      notificationManager(target)?.getNotificationChannel(CHANNEL_ID) != null
    } else {
      false
    }
    return mutableMapOf<String, Any?>(
      "available" to true,
      "sdkInt" to Build.VERSION.SDK_INT,
      "manufacturer" to Build.MANUFACTURER.orEmpty(),
      "brand" to Build.BRAND.orEmpty(),
      "model" to Build.MODEL.orEmpty(),
      "liveSupported" to livePlatform(),
      "liveEnabled" to canPostPromoted(target),
      "notificationsEnabled" to NotificationManagerCompat.from(target).areNotificationsEnabled(),
      "permissionGranted" to hasPermission(target),
      "channelCreated" to channelCreated
    ).apply { putAll(activeState(target)) }
  }

  private fun post(options: MerchantAlertOptions): Map<String, Any?> {
    val target = hostContext ?: return mapOf("posted" to false, "live" to false, "reason" to "no-context")
    if (!hasPermission(target)) return mapOf("posted" to false, "live" to false, "reason" to "no-permission")

    val duration = (options.durationMs?.toLong() ?: DEFAULT_DURATION_MS).coerceIn(MIN_DURATION_MS, MAX_DURATION_MS)
    windowMs = duration
    deadline = System.currentTimeMillis() + duration
    current = options

    ensureChannel(target)
    // 只要系统是 Android 16 就按实时更新发送；是否被提升由系统决定。
    val live = livePlatform()
    val posted = runCatching {
      NotificationManagerCompat.from(target)
        .notify(NOTIFICATION_ID, buildBest(target, options, duration, live, true))
      true
    }.getOrElse { false }

    if (!posted) return mapOf("posted" to false, "live" to false, "reason" to "notify-failed")
    startTicker(target)
    return mapOf(
      "posted" to true,
      "live" to live,
      "promotable" to canPostPromoted(target),
      "durationMs" to duration
    )
  }

  override fun definition() = ModuleDefinition {
    Name("MerchantAlert")

    Function("getStatus") {
      val target = hostContext ?: return@Function mapOf<String, Any?>("available" to false)
      status(target)
    }

    AsyncFunction("requestPermission") { promise: Promise ->
      val target = hostContext
      if (target == null) {
        promise.resolve(false)
        return@AsyncFunction
      }
      if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) {
        promise.resolve(NotificationManagerCompat.from(target).areNotificationsEnabled())
        return@AsyncFunction
      }
      if (hasPermission(target)) {
        promise.resolve(true)
        return@AsyncFunction
      }
      val permissions = appContext.permissions
      if (permissions == null) {
        promise.resolve(false)
        return@AsyncFunction
      }
      var settled = false
      runCatching {
        permissions.askForPermissions(
          PermissionsResponseListener { result ->
            if (!settled) {
              settled = true
              promise.resolve(result[Manifest.permission.POST_NOTIFICATIONS]?.status == PermissionsStatus.GRANTED)
            }
          },
          Manifest.permission.POST_NOTIFICATIONS
        )
      }.onFailure {
        if (!settled) {
          settled = true
          promise.resolve(false)
        }
      }
    }.runOnQueue(Queues.MAIN)

    Function("showAlert") { options: MerchantAlertOptions ->
      post(options)
    }

    Function("dismissAlert") {
      stopTicker()
      current = null
      hostContext?.let { NotificationManagerCompat.from(it).cancel(NOTIFICATION_ID) }
      true
    }

    Function("openNotificationSettings") {
      val target = hostContext ?: return@Function false
      val intent = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
        Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS)
          .putExtra(Settings.EXTRA_APP_PACKAGE, target.packageName)
      } else {
        Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS)
          .setData(Uri.parse("package:${target.packageName}"))
      }
      intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      runCatching { target.startActivity(intent) }.isSuccess
    }

    OnDestroy {
      stopTicker()
    }
  }
}