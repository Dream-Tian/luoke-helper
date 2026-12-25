import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import { loadLocalProfileStore, peekLocalProfileStore, subscribeAccounts } from '../local-profile-store';

/** 秒级时间戳 → 「2026-12-24 15:30」；无效时间显示为 —。 */
export function formatProfileTime(seconds: number): string {
  const date = new Date(seconds * 1000);
  if (Number.isNaN(date.getTime())) return '—';
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function useLocalProfile() {
  const store = useSyncExternalStore(subscribeAccounts, peekLocalProfileStore, peekLocalProfileStore);
  const [error, setError] = useState('');
  const reload = useCallback(() => loadLocalProfileStore().catch(() => {
    setError('读取本地档案失败，请稍后重试。');
  }), []);
  useEffect(() => {
    if (!store) void reload();
  }, [store, reload]);
  const uid = store?.activeUid ?? '';
  const profile = store?.profiles[uid] ?? null;
  return { store, uid, profile, loading: !store && !error, error: store ? '' : error, reload };
}
