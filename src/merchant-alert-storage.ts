import * as SecureStore from 'expo-secure-store';
import { DEFAULT_ALERT_SETTINGS, MerchantAlertSettings, normalizeAlertSettings } from './merchant-alert';

// 设置很小，跟其他本机开关一样放 SecureStore；读取失败时按默认值继续，不阻塞提醒。
const STORE_KEY = 'rocom.merchant-alert.v1';

export async function loadMerchantAlertSettings(): Promise<MerchantAlertSettings> {
  try {
    return normalizeAlertSettings(await SecureStore.getItemAsync(STORE_KEY));
  } catch {
    return { ...DEFAULT_ALERT_SETTINGS };
  }
}

export async function saveMerchantAlertSettings(settings: MerchantAlertSettings): Promise<void> {
  await SecureStore.setItemAsync(STORE_KEY, JSON.stringify(settings));
}