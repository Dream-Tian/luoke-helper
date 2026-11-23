import { requireOptionalNativeModule } from 'expo';
import { Platform } from 'react-native';

/**
 * 远行商人提醒的原生模块封装（仅 Android）。
 *
 * 两件事都在原生完成：
 * 1. 通知样式：商品名、价格、商品图标与「实时更新」进度胶囊（ColorOS 流体云）；
 * 2. 到点检查：WorkManager 在每轮开门后唤醒原生代码拉取商品，不依赖 JS，
 *    因此应用没打开、进程被杀也能收到提醒。
 */

export type MerchantAlertNativeStatus = {
  available: boolean;
  sdkInt: number;
  manufacturer: string;
  brand: string;
  model: string;
  /** 系统版本是否具备实时更新能力（Android 16+） */
  liveSupported: boolean;
  /** 用户是否为本应用开启了实时更新（流体云） */
  liveEnabled: boolean;
  notificationsEnabled: boolean;
  permissionGranted: boolean;
  channelCreated: boolean;
  /** 当前是否已有本提醒的常驻通知 */
  shown: boolean;
  /** 该通知是否已被系统提升（流体云 / 状态栏胶囊） */
  promoted: boolean;
  /** 下一次到点检查的计划时间 */
  nextRunAt: number;
  /** 原生定时检查是否已登记 */
  scheduled: boolean;
  /** 原生侧已提醒过的轮次签名，用于前台/后台去重 */
  lastSignature: string;
};

export type MerchantAlertNativePayload = {
  title: string;
  text: string;
  /** 展开后的多行商品明细 */
  bigText?: string;
  /** 流体云状态栏胶囊的短标签 */
  chip?: string;
  /** 标题下方的小字：第几轮、时间段 */
  subText?: string;
  /** 商品图标，作为通知大图标 */
  largeIconUrl?: string;
  durationMs: number;
  accent?: string;
  /** 本轮签名；发送成功后由原生保存，避免同一轮重复提醒 */
  signature?: string;
};

export type MerchantAlertNativeResult = {
  posted: boolean;
  /** 是否按 Android 16 实时更新规范发送（旧系统为 false） */
  live: boolean;
  /** 系统当前是否允许本应用提升通知（仅作诊断参考，不代表一定被提升） */
  promotable?: boolean;
  durationMs?: number;
  reason?: string;
};

export type MerchantWidgetGood = {
  name: string;
  /** 价格/分类文本，没有时传空字符串 */
  price?: string;
  /** 商品图标 URL，小组件会异步下载并缓存 */
  iconUrl?: string;
};

export type MerchantWidgetPayload = {
  /** 例如「第 4 轮 · 20:00–00:00」 */
  roundLabel: string;
  /** 本轮全部商品 */
  goods: MerchantWidgetGood[];
};

export type MerchantAlertConfigure = {
  apiKey: string;
  userIdentifier: string;
  enabled: boolean;
  durationMinutes: number;
};

export type MerchantAlertConfigureResult = {
  scheduled: boolean;
  nextRunAt?: number;
};

type MerchantAlertNativeModule = {
  getStatus(): MerchantAlertNativeStatus;
  requestPermission(): Promise<boolean>;
  showAlert(payload: MerchantAlertNativePayload): Promise<MerchantAlertNativeResult>;
  configure(config: MerchantAlertConfigure): Promise<MerchantAlertConfigureResult>;
  schedule(): boolean;
  cancelSchedule(): boolean;
  isAlerted(signature: string): boolean;
  dismissAlert(): boolean;
  openNotificationSettings(): boolean;
  isBatteryOptimizationIgnored(): boolean;
  openBatterySettings(): boolean;
  updateMerchantWidget(payload: MerchantWidgetPayload): boolean;
  requestWidgetPin(): boolean;
};

export const EMPTY_ALERT_STATUS: MerchantAlertNativeStatus = {
  available: false,
  sdkInt: 0,
  manufacturer: '',
  brand: '',
  model: '',
  liveSupported: false,
  liveEnabled: false,
  notificationsEnabled: false,
  permissionGranted: false,
  channelCreated: false,
  shown: false,
  promoted: false,
  nextRunAt: 0,
  scheduled: false,
  lastSignature: '',
};

const nativeModule = Platform.OS === 'android'
  ? requireOptionalNativeModule<MerchantAlertNativeModule>('MerchantAlert')
  : null;

export function isNativeAlertAvailable(): boolean {
  return nativeModule != null;
}

export function getAlertStatus(): MerchantAlertNativeStatus {
  if (!nativeModule) return EMPTY_ALERT_STATUS;
  try {
    return { ...EMPTY_ALERT_STATUS, ...nativeModule.getStatus(), available: true };
  } catch {
    return EMPTY_ALERT_STATUS;
  }
}

export async function requestAlertPermission(): Promise<boolean> {
  if (!nativeModule) return false;
  try {
    return await nativeModule.requestPermission();
  } catch {
    return false;
  }
}

export async function showNativeAlert(payload: MerchantAlertNativePayload): Promise<MerchantAlertNativeResult> {
  if (!nativeModule) return { posted: false, live: false, reason: 'unsupported' };
  try {
    return await nativeModule.showAlert(payload);
  } catch {
    return { posted: false, live: false, reason: 'native-error' };
  }
}

/** 下发配置并安排/取消原生的轮次定时检查。 */
export async function configureNativeAlert(config: MerchantAlertConfigure): Promise<MerchantAlertConfigureResult> {
  if (!nativeModule) return { scheduled: false };
  try {
    return await nativeModule.configure(config);
  } catch {
    return { scheduled: false };
  }
}

export function scheduleNativeAlert(): boolean {
  if (!nativeModule) return false;
  try {
    return nativeModule.schedule();
  } catch {
    return false;
  }
}

export function cancelNativeAlertSchedule(): boolean {
  if (!nativeModule) return false;
  try {
    return nativeModule.cancelSchedule();
  } catch {
    return false;
  }
}

/** 原生侧是否已经提醒过这个轮次（前台与 WorkManager 共用）。 */
export function isNativeAlerted(signature: string): boolean {
  if (!nativeModule || !signature) return false;
  try {
    return nativeModule.isAlerted(signature);
  } catch {
    return false;
  }
}

export function dismissNativeAlert(): void {
  if (!nativeModule) return;
  try {
    nativeModule.dismissAlert();
  } catch {
    // 通知已经消失时不需要处理。
  }
}

/** 后台提醒是否已忽略电池优化（自启动等 OPPO 专属开关仍需手动设置）。 */
export function isBatteryOptimizationIgnored(): boolean {
  if (!nativeModule) return false;
  try {
    return nativeModule.isBatteryOptimizationIgnored();
  } catch {
    return false;
  }
}

/** 打开系统的后台运行 / 电池优化设置。 */
export function openBatterySettings(): void {
  if (!nativeModule) return;
  try {
    nativeModule.openBatterySettings();
  } catch {
    // 设置页不可用时不阻塞界面。
  }
}

/** 把本轮商品与刷新时间推给桌面小组件。 */
export function updateMerchantWidget(payload: MerchantWidgetPayload): void {
  if (!nativeModule || Platform.OS !== 'android') return;
  try {
    nativeModule.updateMerchantWidget(payload);
  } catch {
    // 小组件不可用（未添加/被系统移除）时忽略。
  }
}

/** 请求把桌面小组件固定到桌面（需要启动器支持）。 */
export function requestWidgetPin(): boolean {
  if (!nativeModule || Platform.OS !== 'android') return false;
  try {
    return nativeModule.requestWidgetPin();
  } catch {
    return false;
  }
}

export function openAlertSystemSettings(): void {
  if (!nativeModule) return;
  try {
    nativeModule.openNotificationSettings();
  } catch {
    // 系统设置页不可用时不阻塞界面。
  }
}