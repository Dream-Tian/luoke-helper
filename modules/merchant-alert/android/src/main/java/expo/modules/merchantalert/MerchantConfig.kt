package expo.modules.merchantalert

import android.content.Context
import android.content.SharedPreferences

/**
 * 原生侧保存的提醒配置。JS 启动时通过 configure() 下发，WorkManager 在应用进程
 * 不存活时也能读到，用来独立完成「到点拉取 → 命中就提醒」。
 */
internal object MerchantConfig {
  private const val PREFS = "merchant-alert-native-v1"
  private const val KEY_API = "apiKey"
  private const val KEY_USER = "userIdentifier"
  private const val KEY_ENABLED = "enabled"
  private const val KEY_DURATION = "durationMs"
  private const val KEY_SIGNATURE = "lastSignature"

  private fun prefs(context: Context): SharedPreferences =
    context.applicationContext.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

  fun save(context: Context, apiKey: String, userIdentifier: String, enabled: Boolean, durationMs: Long) {
    prefs(context).edit()
      .putString(KEY_API, apiKey)
      .putString(KEY_USER, userIdentifier)
      .putBoolean(KEY_ENABLED, enabled)
      .putLong(KEY_DURATION, durationMs)
      .apply()
  }

  fun apiKey(context: Context): String = prefs(context).getString(KEY_API, "").orEmpty()

  fun userIdentifier(context: Context): String = prefs(context).getString(KEY_USER, "").orEmpty()

  fun enabled(context: Context): Boolean = prefs(context).getBoolean(KEY_ENABLED, false)

  fun durationMs(context: Context): Long = prefs(context).getLong(KEY_DURATION, 5 * 60 * 1000L)

  fun lastSignature(context: Context): String = prefs(context).getString(KEY_SIGNATURE, "").orEmpty()

  fun markSignature(context: Context, signature: String) {
    prefs(context).edit().putString(KEY_SIGNATURE, signature).apply()
  }
}