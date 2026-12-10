package expo.modules.merchantalert

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.util.Log

/** 精确闹钟触发的一次检查；进程不在时由系统拉起。 */
class MerchantAlarmReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    if (intent.action != MerchantScheduler.ACTION_CHECK) return
    val pending = goAsync()
    Thread {
      var retry = false
      try {
        val outcome = MerchantChecker.check(context)
        retry = outcome == MerchantChecker.Outcome.RETRY
        Log.i("MerchantAlarm", "check outcome=$outcome")
      } catch (error: Exception) {
        retry = true
        Log.w("MerchantAlarm", "check failed: ${error.message}")
      } finally {
        if (retry) MerchantScheduler.retryAfterAlarm(context)
        else MerchantScheduler.scheduleNext(context)
        pending.finish()
      }
    }.start()
  }
}

/** 重启 / 应用更新后重新排下一轮检查（AlarmManager 的闹钟会随重启丢失）。 */
class MerchantBootReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    if (!MerchantConfig.enabled(context)) return
    MerchantScheduler.scheduleNext(context)
    Log.i("MerchantBoot", "rescheduled after ${intent.action}")
  }
}
