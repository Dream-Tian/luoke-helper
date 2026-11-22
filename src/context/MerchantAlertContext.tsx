import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import privateConfig from '../private-config.json';
import { merchantPeriod } from '../merchant';
import {
  alertContent, alertDurationMs, alertSignature, DEFAULT_ALERT_SETTINGS,
  matchWatchedGoods, MerchantAlertSettings,
} from '../merchant-alert';
import { loadMerchantAlertSettings, saveMerchantAlertSettings } from '../merchant-alert-storage';
import { isBackgroundMerchantCheckRegistered, syncBackgroundMerchantCheck } from '../merchant-alert-background';
import {
  configureNativeAlert, dismissNativeAlert, EMPTY_ALERT_STATUS, getAlertStatus, isNativeAlertAvailable,
  isNativeAlerted, MerchantAlertNativeStatus, openAlertSystemSettings, requestAlertPermission, showNativeAlert,
} from '../../modules/merchant-alert';
import type { MerchantSnapshot } from '../rocom';

type MerchantAlertContextValue = {
  settings: MerchantAlertSettings;
  /** 本机通知能力（是否支持流体云、权限、当前是否有常驻通知） */
  status: MerchantAlertNativeStatus;
  /** 原生提醒模块是否可用（目前仅 Android） */
  supported: boolean;
  ready: boolean;
  /** 系统后台检查是否已排入计划 */
  backgroundReady: boolean;
  message: string;
  setEnabled: (value: boolean) => Promise<void>;
  setDuration: (minutes: number) => Promise<void>;
  dismissAlert: () => void;
  refreshStatus: () => void;
  openSystemSettings: () => void;
  requestPermission: () => Promise<void>;
};

const MerchantAlertContext = createContext<MerchantAlertContextValue | null>(null);

/**
 * 远行商人提醒：监听本轮的商人商品，命中棱镜球 / 国王球 / 祝福项坠 / 炫彩蛋时
 * 发送一条本地通知。Android 16 及以上（ColorOS 16 流体云）走系统实时更新，
 * 旧系统退化为普通高优先级通知，到时间由系统自动收起。
 */
export function MerchantAlertProvider({ merchant, children }: React.PropsWithChildren<{ merchant: MerchantSnapshot | null }>) {
  const [settings, setSettings] = useState<MerchantAlertSettings>(DEFAULT_ALERT_SETTINGS);
  const [status, setStatus] = useState<MerchantAlertNativeStatus>(EMPTY_ALERT_STATUS);
  const [ready, setReady] = useState(false);
  const [backgroundReady, setBackgroundReady] = useState(false);
  const [message, setMessage] = useState('');
  const settingsRef = useRef<MerchantAlertSettings>(DEFAULT_ALERT_SETTINGS);
  const alertedRef = useRef('');
  const postingRef = useRef(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const saved = await loadMerchantAlertSettings();
      if (cancelled) return;
      settingsRef.current = saved;
      alertedRef.current = saved.lastSignature;
      setSettings(saved);
      setStatus(getAlertStatus());
      setReady(true);
    })();
    return () => { cancelled = true; };
  }, []);

  const persist = useCallback(async (next: MerchantAlertSettings) => {
    settingsRef.current = next;
    setSettings(next);
    try {
      await saveMerchantAlertSettings(next);
    } catch {
      setMessage('设置已生效，但本机保存失败，重启应用后需要重新设置。');
    }
  }, []);

  const refreshStatus = useCallback(() => {
    setStatus(getAlertStatus());
  }, []);

  // 开关 / 时长变化时同步两套后台检查：
  // - 原生 WorkManager：每轮开门后 90 秒定点检查（应用没打开也能提醒）；
  // - expo 后台任务：15 分钟一次的兜底与历史补记。
  useEffect(() => {
    if (!ready) return;
    let cancelled = false;
    (async () => {
      const scheduled = await syncBackgroundMerchantCheck(settings.enabled);
      const userIdentifier = await SecureStore.getItemAsync('rocom.user-identifier').catch(() => null);
      const configured = await configureNativeAlert({
        apiKey: privateConfig.apiKey.trim(),
        userIdentifier: userIdentifier ?? '',
        enabled: settings.enabled,
        durationMinutes: settings.durationMinutes,
      });
      if (cancelled) return;
      setBackgroundReady(scheduled || configured.scheduled);
      setStatus(getAlertStatus());
    })();
    return () => { cancelled = true; };
  }, [ready, settings.enabled, settings.durationMinutes]);

  useEffect(() => {
    void isBackgroundMerchantCheckRegistered().then(setBackgroundReady);
  }, []);

  const requestPermission = useCallback(async () => {
    if (!isNativeAlertAvailable()) return;
    const granted = await requestAlertPermission();
    setStatus(getAlertStatus());
    if (!granted) setMessage('系统通知权限未开启，提醒无法弹出；可在系统设置中允许通知。');
  }, []);

  const setEnabled = useCallback(async (value: boolean) => {
    setMessage('');
    if (value && !getAlertStatus().permissionGranted) await requestPermission();
    await persist({ ...settingsRef.current, enabled: value, asked: true });
    setStatus(getAlertStatus());
  }, [persist, requestPermission]);

  const setDuration = useCallback(async (minutes: number) => {
    setMessage('');
    const next = { ...settingsRef.current, durationMinutes: Math.round(minutes) };
    await persist(next);
  }, [persist]);

  const dismissAlert = useCallback(() => {
    dismissNativeAlert();
    setStatus(getAlertStatus());
  }, []);

  // 命中稀有商品时提醒一次；同一轮同一组商品只提醒一次。
  useEffect(() => {
    if (!ready || !settings.enabled || postingRef.current) return;
    if (!merchant || !merchant.goods.length) return;
    const match = matchWatchedGoods(merchant.goods);
    if (!match.keywords.length) return;
    const signature = alertSignature(merchantPeriod().start, match.keywords);
    if (!signature || signature === alertedRef.current) return;

    postingRef.current = true;
    void (async () => {
      try {
        let granted = getAlertStatus().permissionGranted;
        if (!granted && !settingsRef.current.asked) {
          // 第一次命中时才申请权限，用户能看懂弹窗的用途。
          granted = await requestAlertPermission();
          await persist({ ...settingsRef.current, asked: true });
          setStatus(getAlertStatus());
        }
        if (!granted || !settingsRef.current.enabled || signature === alertedRef.current) return;
        // 原生定时任务 / expo 后台任务可能已经在同一轮提醒过，共用的签名记录为准。
        const stored = await loadMerchantAlertSettings();
        if (stored.lastSignature === signature || isNativeAlerted(signature)) {
          alertedRef.current = signature;
          return;
        }
        const minutes = settingsRef.current.durationMinutes;
        const period = merchantPeriod();
        const content = alertContent(
          merchant.goods
            .filter((good) => match.names.includes(good.name))
            .map(({ name, price, image }) => ({ name, price, image })),
          minutes,
          { round: period.round, start: period.start, end: period.end },
        );
        const result = await showNativeAlert({
          ...content,
          durationMs: alertDurationMs(minutes),
          signature,
        });
        if (!result.posted) return;
        alertedRef.current = signature;
        await persist({ ...settingsRef.current, lastSignature: signature });
        setStatus(getAlertStatus());
        setMessage(`远行商人已上架${match.names.join('、')}，已发送提醒。`);
      } finally {
        postingRef.current = false;
      }
    })();
  }, [merchant, ready, settings.enabled, persist]);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') setStatus(getAlertStatus());
    });
    return () => subscription.remove();
  }, []);

  const value = useMemo<MerchantAlertContextValue>(() => ({
    settings,
    status,
    supported: isNativeAlertAvailable(),
    ready,
    backgroundReady,
    message,
    setEnabled,
    setDuration,
    dismissAlert,
    refreshStatus,
    openSystemSettings: openAlertSystemSettings,
    requestPermission,
  }), [settings, status, ready, backgroundReady, message, setEnabled, setDuration, dismissAlert, refreshStatus, requestPermission]);

  return <MerchantAlertContext.Provider value={value}>{children}</MerchantAlertContext.Provider>;
}

export function useMerchantAlert() {
  const context = useContext(MerchantAlertContext);
  if (!context) throw new Error('useMerchantAlert must be used inside MerchantAlertProvider.');
  return context;
}