import * as BackgroundTask from 'expo-background-task';
import * as SecureStore from 'expo-secure-store';
import * as TaskManager from 'expo-task-manager';
import privateConfig from './private-config.json';
import { isCurrentMerchant, isCurrentMerchantCache, MERCHANT_CACHE_KEY, merchantPeriod, MerchantCache, merchantCacheObservedAt, readMerchantCache } from './merchant';
import { alertContent, alertDurationMs, alertSignature, matchWatchedGoods } from './merchant-alert';
import { loadMerchantAlertSettings, saveMerchantAlertSettings } from './merchant-alert-storage';
import { recordMerchantHistory } from './merchant-history-storage';
import { getMerchantInfo, MerchantSnapshot } from './rocom';
import { getAlertStatus, isNativeAlertAvailable, isNativeAlerted, showNativeAlert } from '../modules/merchant-alert';

/**
 * 后台检查：应用不在前台时，由系统（Android WorkManager，最小粒度 15 分钟）唤醒一次，
 * 用本轮的商人商品判断是否需要提醒。命中且这一轮还没提醒过时直接发本地通知。
 *
 * 说明：
 * - 清掉后台 / 强停应用会取消这里的任务，下次打开应用会自动重新注册；
 * - 需要系统允许后台运行（ColorOS 的「自启动」「省电策略」），否则唤醒会被推迟或跳过。
 */

export const MERCHANT_ALERT_TASK = 'merchant-alert-check';
/** WorkManager 的最小可用间隔是 15 分钟；商人每 4 小时换一轮，这个粒度足够。 */
const TASK_INTERVAL_MINUTES = 15;
const USER_ID_STORE = 'rocom.user-identifier';

export type MerchantAlertCheckResult = 'alerted' | 'idle' | 'skipped';

/** 读本轮商品（优先用本机缓存，避免每次唤醒都请求上游），命中稀有商品时发通知。 */
export async function runMerchantAlertCheck(): Promise<MerchantAlertCheckResult> {
  const settings = await loadMerchantAlertSettings();
  if (!settings.enabled) return 'skipped';
  const cached = readMerchantCache(await SecureStore.getItemAsync(MERCHANT_CACHE_KEY).catch(() => null));
  let observedAt = Date.now();
  const period = merchantPeriod(observedAt);
  if (period.round === 0) return 'idle';
  let snapshot: MerchantSnapshot;
  if (isCurrentMerchantCache(cached, observedAt)) {
    snapshot = cached.snapshot;
    observedAt = merchantCacheObservedAt(cached, observedAt);
  } else {
    const apiKey = privateConfig.apiKey.trim();
    if (!apiKey) return 'skipped';
    const userIdentifier = await SecureStore.getItemAsync(USER_ID_STORE);
    if (!userIdentifier) return 'skipped';
    const result = await getMerchantInfo({ apiKey, userIdentifier }, true);
    observedAt = Date.now();
    // 刷新点刚过时上游可能还没换轮，这次先跳过，等下一次唤醒。
    if (merchantPeriod(observedAt).start !== period.start || !isCurrentMerchant(result, observedAt)) return 'idle';
    snapshot = { ...result, nextRefreshAt: period.end };
    await SecureStore.setItemAsync(
      MERCHANT_CACHE_KEY,
      JSON.stringify({ periodStart: period.start, snapshot } satisfies MerchantCache),
    ).catch(() => {
      // 缓存写失败不影响本次提醒。
    });
  }

  // 应用不在前台时也补记一轮，避免只靠打开首页才留下记录。
  await recordMerchantHistory(snapshot, observedAt).catch(() => undefined);

  if (!isNativeAlertAvailable() || !getAlertStatus().permissionGranted) return 'idle';
  if (merchantPeriod().start !== period.start) return 'idle';

  const match = matchWatchedGoods(snapshot.goods);
  if (!match.keywords.length) return 'idle';
  const signature = alertSignature(period.start, match.keywords);
  if (!signature || signature === settings.lastSignature || isNativeAlerted(signature)) return 'idle';

  const content = alertContent(
    snapshot.goods
      .filter((good) => match.names.includes(good.name))
      .map(({ name, price, image }) => ({ name, price, image })),
    settings.durationMinutes,
    { round: period.round, start: period.start, end: period.end },
  );
  const result = await showNativeAlert({
    ...content,
    durationMs: alertDurationMs(settings.durationMinutes),
    signature,
  });
  if (!result.posted) return 'idle';

  await saveMerchantAlertSettings({ ...settings, lastSignature: signature, asked: true }).catch(() => {
    // 保存失败最多导致下一轮重复提醒一次。
  });
  return 'alerted';
}

// defineTask 必须在模块作用域执行：无界面（headless）启动时也要能注册到任务。
if (!TaskManager.isTaskDefined(MERCHANT_ALERT_TASK)) {
  TaskManager.defineTask(MERCHANT_ALERT_TASK, async () => {
    try {
      await runMerchantAlertCheck();
      return BackgroundTask.BackgroundTaskResult.Success;
    } catch {
      return BackgroundTask.BackgroundTaskResult.Failed;
    }
  });
}

/** 按开关启用 / 停用后台检查；失败不影响前台提醒。 */
export async function syncBackgroundMerchantCheck(enabled: boolean): Promise<boolean> {
  try {
    const registered = await TaskManager.isTaskRegisteredAsync(MERCHANT_ALERT_TASK);
    if (!enabled) {
      if (registered) await BackgroundTask.unregisterTaskAsync(MERCHANT_ALERT_TASK);
      return false;
    }
    if (!registered) {
      await BackgroundTask.registerTaskAsync(MERCHANT_ALERT_TASK, { minimumInterval: TASK_INTERVAL_MINUTES });
    }
    return true;
  } catch {
    return false;
  }
}

export async function isBackgroundMerchantCheckRegistered(): Promise<boolean> {
  try {
    return await TaskManager.isTaskRegisteredAsync(MERCHANT_ALERT_TASK);
  } catch {
    return false;
  }
}
