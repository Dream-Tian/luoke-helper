import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import type { MerchantSnapshot } from '../rocom';
import { fetchCurrentMerchant } from '../merchant-current';
import { isCurrentMerchant, isCurrentMerchantCache, isMerchantClosed, MERCHANT_CACHE_KEY, MERCHANT_RETRY_MS, MerchantCache, merchantCacheObservedAt, merchantPeriod, readMerchantCache } from '../merchant';
import { recordMerchantHistory } from '../merchant-history-storage';
import { updateMerchantWidget } from '../../modules/merchant-alert';

export function useMerchant(enabled: boolean) {
  const [merchant, setMerchant] = useState<MerchantSnapshot | null>(null);
  const [merchantBusy, setMerchantBusy] = useState(false);
  const [merchantError, setMerchantError] = useState('');
  const [cacheLoaded, setCacheLoaded] = useState(false);
  // 第一次加载（读缓存 + 首次请求）是否已经结束：结束前首页显示骨架而不是空状态。
  const [merchantSettled, setMerchantSettled] = useState(false);
  const cache = useRef<MerchantCache | null>(null);
  const inFlight = useRef<Promise<void> | null>(null);
  const mounted = useRef(false);
  const active = useRef(AppState.currentState !== 'background' && AppState.currentState !== 'inactive');

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  useEffect(() => {
    const period = merchantPeriod();
    if (!merchant) {
      if (period.round === 0) updateMerchantWidget({ roundLabel: '休息中 · 08:00 开市', goods: [] });
      return;
    }
    updateMerchantWidget({
      roundLabel: period.round > 0 ? `第 ${period.round} 轮 · ${clock(period.start)}–${clock(period.end)}` : '等待营业',
      goods: merchant.goods.map((good) => ({
        name: good.name,
        price: good.price === undefined || good.price === null
          ? (good.category && good.category !== '道具' ? good.category : '')
          : String(good.price),
        iconUrl: good.image ?? '',
      })),
    });
  }, [merchant]);

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    (async () => {
      try {
        const saved = readMerchantCache(await SecureStore.getItemAsync(MERCHANT_CACHE_KEY));
        if (cancelled) return;
        const now = Date.now();
        if (isCurrentMerchantCache(saved, now)) {
          cache.current = saved;
          setMerchant(saved.snapshot);
          // 冷启动直接命中本机缓存时，这一轮同样要补一条记录。
          void recordMerchantHistory(saved.snapshot, merchantCacheObservedAt(saved, now)).catch(() => undefined);
        }
      } catch {
        // A cache read failure must not stop the current round from being fetched.
      } finally {
        if (!cancelled) setCacheLoaded(true);
      }
    })();
    return () => { cancelled = true; };
  }, [enabled]);

  const refreshMerchant = useCallback(async (refresh = false) => {
    if (!enabled || !cacheLoaded) return;
    const now = Date.now();
    const period = merchantPeriod(now);
    const current = isCurrentMerchantCache(cache.current, now);
    if (!current) setMerchant(null);
    if (isMerchantClosed(now)) {
      // 00:00–08:00 不营业：跳过本轮请求，等 08:00 的定时器再查。
      setMerchantError('');
      setMerchantBusy(false);
      return;
    }
    if (inFlight.current) return inFlight.current;
    if (!refresh && current) {
      // 本轮缓存已经可用：不重新请求，但仍然把这一轮写进记录。
      if (cache.current) void recordMerchantHistory(cache.current.snapshot, merchantCacheObservedAt(cache.current, now)).catch(() => undefined);
      return;
    }
    setMerchantBusy(true);
    setMerchantError('');
    let request!: Promise<void>;
    request = (async () => {
      try {
        const result = await fetchCurrentMerchant();
        const receivedAt = Date.now();
        if (!mounted.current || merchantPeriod(receivedAt).start !== period.start) return;
        if (!isCurrentMerchant(result, receivedAt)) {
          setMerchantError('本轮商品尚未更新，稍后自动重试…');
          return;
        }
        const snapshot = { ...result, nextRefreshAt: period.round > 0 ? period.end : result.nextRefreshAt };
        cache.current = { periodStart: period.start, snapshot };
        setMerchant(snapshot);
        // 每轮商品落一份本机记录，供「远行商人记录」页统计；失败不影响主流程。
        void recordMerchantHistory(snapshot, receivedAt).catch(() => undefined);
        try {
          await SecureStore.setItemAsync(MERCHANT_CACHE_KEY, JSON.stringify(cache.current));
        } catch {
          if (mounted.current && merchantPeriod().start === period.start) {
            setMerchantError('本轮商品已读取，但本机缓存保存失败，重启后需重新获取。');
          }
        }
      } catch (error) {
        if (mounted.current && merchantPeriod().start === period.start) {
          setMerchantError(error instanceof Error ? error.message : '远行商人数据暂时不可用。');
        }
      } finally {
        if (inFlight.current === request) inFlight.current = null;
        if (mounted.current) setMerchantBusy(false);
      }
    })();
    inFlight.current = request;
    return request;
  }, [enabled, cacheLoaded]);

  useEffect(() => {
    if (!enabled || !cacheLoaded) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    active.current = AppState.currentState !== 'background' && AppState.currentState !== 'inactive';
    const sync = async () => {
      if (cancelled || !active.current) return;
      const attemptedPeriod = merchantPeriod();
      await refreshMerchant();
      if (cancelled || !active.current) return;
      setMerchantSettled(true);
      const now = Date.now();
      const period = merchantPeriod(now);
      const delay = attemptedPeriod.start !== period.start ? 0
        : isCurrentMerchantCache(cache.current, now) || period.round === 0 ? period.end - now
          : Math.min(MERCHANT_RETRY_MS, period.end - now);
      clearTimeout(timer);
      timer = setTimeout(() => { void sync(); }, Math.max(0, delay));
    };
    timer = setTimeout(() => { void sync(); }, 0);
    const subscription = AppState.addEventListener('change', (state) => {
      active.current = state === 'active';
      clearTimeout(timer);
      if (active.current) timer = setTimeout(() => { void sync(); }, 0);
    });
    return () => {
      cancelled = true;
      clearTimeout(timer);
      subscription.remove();
    };
  }, [enabled, cacheLoaded, refreshMerchant]);

  return { merchant, merchantBusy, merchantError, merchantSettled, refreshMerchant };
}

function clock(ms: number): string {
  const date = new Date(ms + 8 * 60 * 60 * 1000);
  return `${String(date.getUTCHours()).padStart(2, '0')}:${String(date.getUTCMinutes()).padStart(2, '0')}`;
}
