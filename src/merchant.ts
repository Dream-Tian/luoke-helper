import type { MerchantSnapshot } from './rocom';

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
const SHANGHAI_OFFSET = 8 * HOUR;
export const MERCHANT_CACHE_KEY = 'rocom.merchant.v1';
export const MERCHANT_RETRY_MS = 30 * 1000;

export type MerchantPeriod = { start: number; end: number; round: number };
export type MerchantCache = { periodStart: number; snapshot: MerchantSnapshot };

export function merchantPeriod(now = Date.now()): MerchantPeriod {
  const midnight = Math.floor((now + SHANGHAI_OFFSET) / DAY) * DAY - SHANGHAI_OFFSET;
  const hour = (now - midnight) / HOUR;
  if (hour < 8) return { start: midnight, end: midnight + 8 * HOUR, round: 0 };
  const round = Math.floor((hour - 8) / 4) + 1;
  const start = midnight + (8 + (round - 1) * 4) * HOUR;
  return { start, end: start + 4 * HOUR, round };
}

/** 北京时间 00:00–08:00 商人休息：不请求接口，也不把上一轮的快照当作本轮。 */
export function isMerchantClosed(now = Date.now()): boolean {
  return merchantPeriod(now).round === 0;
}

export function isCurrentMerchant(snapshot: MerchantSnapshot, now = Date.now()): boolean {
  const period = merchantPeriod(now);
  if (period.round === 0) return true;
  if (!snapshot.isOpen) return false;
  // 远行日历 current 接口直接标明所属轮次；没有单件商品时间，只核对轮次开始时间。
  if (snapshot.roundStart !== undefined) return snapshot.roundStart === period.start && snapshot.goods.length > 0;
  const opening = period.start - (period.round - 1) * 4 * HOUR;
  const closing = opening + 16 * HOUR;
  return snapshot.goods.some((good) => {
    const { startsAt, endsAt, round } = good;
    if (startsAt === undefined || endsAt === undefined || startsAt > now || endsAt <= now) return false;
    if (round !== undefined) {
      return round === period.round && startsAt >= opening && endsAt <= closing;
    }
    // All-day goods alone cannot prove that a delayed response has reached this round.
    return startsAt >= period.start && endsAt <= period.end;
  });
}

export function isCurrentMerchantCache(cache: MerchantCache | null, now = Date.now()): cache is MerchantCache {
  return Boolean(cache && cache.periodStart === merchantPeriod(now).start && isCurrentMerchant(cache.snapshot, now));
}

export function merchantCacheObservedAt(cache: MerchantCache, now: number): number {
  const fetchedAt = Date.parse(cache.snapshot.fetchedAt ?? '');
  return fetchedAt <= now && merchantPeriod(fetchedAt).start === cache.periodStart ? fetchedAt : now;
}

export function readMerchantCache(saved: string | null): MerchantCache | null {
  if (!saved) return null;
  try {
    const cache = JSON.parse(saved) as MerchantCache;
    const snapshot = cache?.snapshot;
    if (!Number.isFinite(cache?.periodStart) || !snapshot || typeof snapshot.isOpen !== 'boolean'
      || !Array.isArray(snapshot.goods) || !snapshot.goods.every((good) => good && typeof good.name === 'string'
        && (good.image === undefined || typeof good.image === 'string')
        && ['startsAt', 'endsAt', 'round'].every((key) => {
          const value = good[key as 'startsAt' | 'endsAt' | 'round'];
          return value === undefined || typeof value === 'number' && Number.isFinite(value);
        }))
      || snapshot.updatedAt !== undefined && typeof snapshot.updatedAt !== 'string'
      || snapshot.fetchedAt !== undefined && typeof snapshot.fetchedAt !== 'string'
      || snapshot.nextRefreshAt !== undefined && !Number.isFinite(snapshot.nextRefreshAt)
      || snapshot.roundStart !== undefined && (typeof snapshot.roundStart !== 'number' || !Number.isFinite(snapshot.roundStart))) return null;
    return cache;
  } catch {
    return null;
  }
}
