import { requireOptionalNativeModule } from 'expo';
import { Platform } from 'react-native';

/**
 * 远行商人提醒的原生模块封装（仅 Android）。
 *
 * Android 16 的设备会把通知提升为「实时更新」：ColorOS 16 的流体云胶囊、
 * 状态栏胶囊和锁屏卡片都由系统负责展示；旧系统退化为普通高优先级通知。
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
};

export type MerchantAlertNativePayload = {
  title: string;
  text: string;
  chip?: string;
  durationMs: number;
  accent?: string;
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

type MerchantAlertNativeModule = {
  getStatus(): MerchantAlertNativeStatus;
  requestPermission(): Promise<boolean>;
  showAlert(payload: MerchantAlertNativePayload): MerchantAlertNativeResult;
  dismissAlert(): boolean;
  openNotificationSettings(): boolean;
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

export function showNativeAlert(payload: MerchantAlertNativePayload): MerchantAlertNativeResult {
  if (!nativeModule) return { posted: false, live: false, reason: 'unsupported' };
  try {
    return nativeModule.showAlert(payload);
  } catch {
    return { posted: false, live: false, reason: 'native-error' };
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

export function openAlertSystemSettings(): void {
  if (!nativeModule) return;
  try {
    nativeModule.openNotificationSettings();
  } catch {
    // 系统设置页不可用时不阻塞界面。
  }
}