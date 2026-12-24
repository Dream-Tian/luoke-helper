import { useCallback, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { loadActiveLocalProfile, peekActiveLocalProfile } from '../local-profile-store';
import type { LocalProfile } from '../local-profile';

/** 秒级时间戳 → 「2026-12-24 15:30」；无效时间显示为 —。 */
export function formatProfileTime(seconds: number): string {
  const date = new Date(seconds * 1000);
  if (Number.isNaN(date.getTime())) return '—';
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/**
 * 当前「我的」本地档案。每次页面重新获得焦点都重新读盘，
 * 所以从抓包更新页返回后不需要手动刷新。
 */
export function useLocalProfile() {
  const [profile, setProfile] = useState<LocalProfile | null>(() => peekActiveLocalProfile());
  const [loading, setLoading] = useState(() => peekActiveLocalProfile() === null);
  const [error, setError] = useState('');

  const reload = useCallback(async () => {
    try {
      const next = await loadActiveLocalProfile();
      setProfile(next);
      setError('');
    } catch {
      setError('读取本地档案失败，请稍后重试。');
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(useCallback(() => {
    void reload();
  }, [reload]));

  return { profile, loading, error, reload };
}
