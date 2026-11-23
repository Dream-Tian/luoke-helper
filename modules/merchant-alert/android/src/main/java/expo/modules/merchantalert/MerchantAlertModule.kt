package expo.modules.merchantalert

import android.Manifest
import android.app.Notification
import android.app.NotificationManager
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.provider.Settings
import androidx.core.app.NotificationManagerCompat
import expo.modules.interfaces.permissions.PermissionsResponseListener
import expo.modules.interfaces.permissions.PermissionsStatus
import expo.modules.kotlin.Promise
import expo.modules.kotlin.functions.Queues
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import expo.modules.kotlin.records.Field
import expo.modules.kotlin.records.Record

/**
 * 远行商人提醒的原生模块。
 *
 * 通知样式统一由 MerchantNotifier 负责（商品名、价格、图标与进度胶囊）；
 * 应用不在前台时的到点检查由 WorkManager（MerchantScheduler / MerchantCheckWorker）
 * 原生完成，不依赖 JS，因此「没打开应用」也能收到提醒。
 */
private const val TICK_MS = 20 * 1000L

class MerchantAlertOptions : Record {
  @Field var title: String? = null
  @Field var text: String? = null
  @Field var bigText: String? = null
  @Field var chip: String? = null
  @Field var subText: String? = null
  @Field var largeIconUrl: String? = null
  @Field var durationMs: Double? = null
  @Field var accent: String? = null
  @Field var signature: String? = null
}

class MerchantAlertConfigureOptions : Record {
  @Field var apiKey: String? = null
  @Field var userIdentifier: String? = null
  @Field var enabled: Boolean? = null
  @Field var durationMinutes: Double? = null
}

class MerchantWidgetGood(
  @Field val name: String = "",
  @Field val price: String = "",
  @Field val iconUrl: String = ""
) : Record

class MerchantWidgetPayload(
  @Field val roundLabel: String = "",
  @Field val goods: List<MerchantWidgetGood> = emptyList()
) : Record

class MerchantAlertModule : Module() {
  private val handler = Handler(Looper.getMainLooper())
  private var ticker: Runnable? = null
  private var deadline = 0L
  private var current: AlertContent? = null

  private val hostContext: Context?
    get() = appContext.reactContext ?: appContext.currentActivity?.applicationContext

  private fun stopTicker() {
    ticker?.let { handler.removeCallbacks(it) }
    ticker = null
  }

  private fun startTicker(target: Context) {
    stopTicker()
    val appContextRef = target.applicationContext
    val runnable = object : Runnable {
      override fun run() {
        val content = current
        if (content == null) {
          ticker = null
          return
        }
        val remaining = deadline - System.currentTimeMillis()
        if (remaining <= 0L) {
          MerchantNotifier.cancel(appContextRef)
          ticker = null
          return
        }
        if (!appContext.hasActiveReactInstance) {
          // 进程还在但 JS 已卸载：停止刷新进度，交给系统到期取消。
          ticker = null
          return
        }
        MerchantNotifier.refresh(appContextRef, content, remaining)
        handler.postDelayed(this, TICK_MS)
      }
    }
    ticker = runnable
    handler.postDelayed(runnable, TICK_MS)
  }

  private fun status(target: Context): Map<String, Any?> {
    val channelCreated = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      (target.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager)
        ?.getNotificationChannel(MerchantNotifier.CHANNEL_ID) != null
    } else {
      false
    }
    return mutableMapOf<String, Any?>(
      "available" to true,
      "sdkInt" to Build.VERSION.SDK_INT,
      "manufacturer" to Build.MANUFACTURER.orEmpty(),
      "brand" to Build.BRAND.orEmpty(),
      "model" to Build.MODEL.orEmpty(),
      "liveSupported" to MerchantNotifier.livePlatform(),
      "liveEnabled" to MerchantNotifier.canPostPromoted(target),
      "notificationsEnabled" to NotificationManagerCompat.from(target).areNotificationsEnabled(),
      "permissionGranted" to MerchantNotifier.hasPermission(target),
      "channelCreated" to channelCreated,
      "shown" to (MerchantNotifier.activeNotification(target) != null),
      "promoted" to MerchantNotifier.isPromoted(target),
      "nextRunAt" to MerchantScheduler.nextRunAt(),
      "scheduled" to MerchantConfig.enabled(target),
      "lastSignature" to MerchantConfig.lastSignature(target)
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
      if (MerchantNotifier.hasPermission(target)) {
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

    /** JS 启动 / 设置变化时下发配置；原生据此安排或取消到点检查。 */
    AsyncFunction("configure") { options: MerchantAlertConfigureOptions ->
      val target = hostContext ?: return@AsyncFunction mapOf<String, Any?>("scheduled" to false)
      val enabled = options.enabled == true
      val durationMs = ((options.durationMinutes ?: 5.0) * 60_000).toLong()
        .coerceIn(MerchantNotifier.MIN_DURATION_MS, MerchantNotifier.MAX_DURATION_MS)
      MerchantConfig.save(
        target,
        apiKey = options.apiKey.orEmpty(),
        userIdentifier = options.userIdentifier.orEmpty(),
        enabled = enabled,
        durationMs = durationMs
      )
      if (enabled) MerchantScheduler.scheduleNext(target) else MerchantScheduler.cancel(target)
      mapOf("scheduled" to enabled, "nextRunAt" to MerchantScheduler.nextRunAt())
    }

    Function("schedule") {
      val target = hostContext ?: return@Function false
      MerchantScheduler.scheduleNext(target)
      true
    }

    Function("cancelSchedule") {
      val target = hostContext ?: return@Function false
      MerchantScheduler.cancel(target)
      true
    }

    Function("isAlerted") { signature: String ->
      val target = hostContext ?: return@Function false
      signature.isNotBlank() && MerchantConfig.lastSignature(target) == signature
    }

    /** 前台命中稀有商品时立即提醒；返回是否发成功，JS 据此决定是否记下这一轮。 */
    AsyncFunction("showAlert") { options: MerchantAlertOptions ->
      val target = hostContext ?: return@AsyncFunction mapOf("posted" to false, "live" to false, "reason" to "no-context")
      if (!MerchantNotifier.hasPermission(target)) {
        return@AsyncFunction mapOf("posted" to false, "live" to false, "reason" to "no-permission")
      }
      val duration = (options.durationMs?.toLong() ?: MerchantNotifier.DEFAULT_DURATION_MS)
        .coerceIn(MerchantNotifier.MIN_DURATION_MS, MerchantNotifier.MAX_DURATION_MS)
      val content = AlertContent(
        title = options.title?.takeIf { it.isNotBlank() } ?: "远行商人",
        text = options.text.orEmpty(),
        bigText = options.bigText,
        chip = options.chip,
        subText = options.subText,
        largeIconUrl = options.largeIconUrl,
        accent = accentOf(options.accent),
        durationMs = duration
      )
      val posted = MerchantNotifier.post(target, content, alert = true)
      if (!posted) return@AsyncFunction mapOf("posted" to false, "live" to false, "reason" to "notify-failed")

      current = content
      deadline = System.currentTimeMillis() + duration
      startTicker(target)
      options.signature?.takeIf { it.isNotBlank() }?.let { MerchantConfig.markSignature(target, it) }
      mapOf(
        "posted" to true,
        "live" to MerchantNotifier.livePlatform(),
        "promotable" to MerchantNotifier.canPostPromoted(target),
        "durationMs" to duration
      )
    }

    Function("requestWidgetPin") {
      val context = appContext.reactContext ?: return@Function false
      if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return@Function false
      val manager = android.appwidget.AppWidgetManager.getInstance(context)
      if (!manager.isRequestPinAppWidgetSupported) return@Function false
      val provider = android.content.ComponentName(context, MerchantWidgetProvider::class.java)
      manager.requestPinAppWidget(provider, null, null)
      true
    }

    Function("updateMerchantWidget") { payload: MerchantWidgetPayload ->
      val context = appContext.reactContext ?: return@Function false
      MerchantWidgetStore.save(
        context,
        payload.roundLabel,
        payload.goods.filter { it.name.isNotBlank() }.map { MerchantWidgetStore.Good(it.name, it.price, it.iconUrl) }
      )
      MerchantWidgetProvider.refresh(context)
      true
    }

    /** 是否已不受电池优化限制（ColorOS 仍需「自启动 / 允许后台活动」）。 */
    Function("isBatteryOptimizationIgnored") {
      val target = hostContext ?: return@Function false
      val power = target.getSystemService(Context.POWER_SERVICE) as? android.os.PowerManager
      power?.isIgnoringBatteryOptimizations(target.packageName) == true
    }

    /** 打开后台运行设置：优先弹出「忽略电池优化」系统对话框，失败则打开应用详情。 */
    Function("openBatterySettings") {
      val target = hostContext ?: return@Function false
      val power = target.getSystemService(Context.POWER_SERVICE) as? android.os.PowerManager
      val ignored = power?.isIgnoringBatteryOptimizations(target.packageName) == true
      val intent = when {
        // 精确闹钟权限未授予时先引导开启，否则到点检查会被系统降级。
        !MerchantScheduler.canScheduleExact(target) -> Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM)
          .setData(Uri.parse("package:${target.packageName}"))
        !ignored -> Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS)
          .setData(Uri.parse("package:${target.packageName}"))
        else -> Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS)
          .setData(Uri.parse("package:${target.packageName}"))
      }
      intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      runCatching { target.startActivity(intent) }.isSuccess
    }

    Function("dismissAlert") {
      stopTicker()
      current = null
      hostContext?.let { MerchantNotifier.cancel(it) }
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