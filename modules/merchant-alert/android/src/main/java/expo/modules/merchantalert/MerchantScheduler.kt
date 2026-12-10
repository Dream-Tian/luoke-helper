package expo.modules.merchantalert

import android.app.AlarmManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.os.Build
import android.util.Log
import androidx.work.BackoffPolicy
import androidx.work.Constraints
import androidx.work.ExistingWorkPolicy
import androidx.work.NetworkType
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.WorkManager
import java.util.concurrent.TimeUnit

/**
 * 每轮商人开门后 90 秒触发一次检查。
 *
 * 主通道用 AlarmManager 的精确闹钟：ColorOS 会把后台 JobScheduler / WorkManager
 * 大量延后甚至冻结，而精确闹钟（配合「不限制电池用量」）能按点唤醒进程；
 * WorkManager 保留为兜底，闹钟权限不可用时也还有一次机会。
 */
internal object MerchantScheduler {
  private const val WORK_NAME = "merchant-round-alert"
  const val ACTION_CHECK = "expo.modules.merchantalert.ROUND_CHECK"
  private const val ALARM_REQUEST = 0x4D42

  fun scheduleNext(context: Context, delayMs: Long = MerchantClock.scheduleDelay()) {
    scheduleWork(context, delayMs, ExistingWorkPolicy.REPLACE)
    scheduleAlarm(context, delayMs)
  }

  fun retryAfterAlarm(context: Context) {
    // 先保留这一轮的 WorkManager 检查，避免失败的闹钟把它替换成下一轮任务。
    scheduleWork(context, 30_000L, ExistingWorkPolicy.KEEP)
    scheduleAlarm(context, MerchantClock.scheduleDelay())
  }

  fun cancel(context: Context) {
    runCatching { WorkManager.getInstance(context.applicationContext).cancelUniqueWork(WORK_NAME) }
    runCatching { alarmManager(context)?.cancel(alarmIntent(context)) }
  }

  fun nextRunAt(now: Long = System.currentTimeMillis()): Long = MerchantClock.nextCheckAt(now)

  fun canScheduleExact(context: Context): Boolean {
    val manager = alarmManager(context) ?: return false
    return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) manager.canScheduleExactAlarms() else true
  }

  private fun alarmManager(context: Context): AlarmManager? =
    context.applicationContext.getSystemService(Context.ALARM_SERVICE) as? AlarmManager

  private fun alarmIntent(context: Context): PendingIntent {
    val intent = Intent(context, MerchantAlarmReceiver::class.java).setAction(ACTION_CHECK)
    return PendingIntent.getBroadcast(
      context.applicationContext,
      ALARM_REQUEST,
      intent,
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    )
  }

  private fun scheduleAlarm(context: Context, delayMs: Long) {
    val manager = alarmManager(context) ?: return
    val triggerAt = System.currentTimeMillis() + delayMs.coerceAtLeast(5_000L)
    runCatching {
      if (canScheduleExact(context)) {
        manager.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAt, alarmIntent(context))
      } else {
        // 没有精确闹钟权限时退化为「到点后尽快」，仍比空等好。
        manager.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAt, alarmIntent(context))
      }
      Log.i("MerchantScheduler", "alarm in ${delayMs / 1000}s exact=${canScheduleExact(context)}")
    }.onFailure { Log.w("MerchantScheduler", "alarm failed: ${it.message}") }
  }

  private fun scheduleWork(context: Context, delayMs: Long, policy: ExistingWorkPolicy) {
    runCatching {
      val request = OneTimeWorkRequestBuilder<MerchantCheckWorker>()
        .setInitialDelay(delayMs.coerceAtLeast(10_000L), TimeUnit.MILLISECONDS)
        .setConstraints(
          Constraints.Builder()
            .setRequiredNetworkType(NetworkType.CONNECTED)
            .build()
        )
        .setBackoffCriteria(BackoffPolicy.EXPONENTIAL, 30, TimeUnit.SECONDS)
        .addTag(WORK_NAME)
        .build()
      WorkManager.getInstance(context.applicationContext)
        .enqueueUniqueWork(WORK_NAME, policy, request)
    }.onFailure { Log.w("MerchantScheduler", "work failed: ${it.message}") }
  }
}
