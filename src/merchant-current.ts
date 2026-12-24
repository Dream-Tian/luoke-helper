// 本轮远行商人商品：来自第三方「远行日历」（lkmerchant.online）的公开接口。
// 接口直接给出当前轮次的时间范围与商品名 / 图标，不再请求官方 merchant/info。
// 它没有单件商品的起止售卖时间，所以只把轮次开始时间放在快照上做校验，
// 商品本身不带 startsAt / endsAt（历史统计按轮次估算）。

import type { MerchantGood, MerchantSnapshot } from './rocom';

export const MERCHANT_CURRENT_URL = 'https://lkmerchant.online/api/merchant/current';
const TIMEOUT_MS = 15000;

function recordOf(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : null;
}

function timestampOf(value: unknown): number | undefined {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value < 100000000000 ? value * 1000 : value;
  }
  if (typeof value !== 'string' || !value.trim()) return undefined;
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : undefined;
}

function parseGood(raw: unknown): MerchantGood | null {
  const item = recordOf(raw);
  if (!item) return null;
  const name = typeof item.name === 'string' ? item.name.trim() : '';
  const rawName = typeof item.raw_name === 'string' ? item.raw_name.trim() : '';
  const resolved = name || rawName;
  if (!resolved) return null;
  const image = typeof item.icon_url === 'string' ? item.icon_url.trim() : '';
  return { name: resolved, image: image || undefined, category: '道具' };
}

/**
 * 把 lkmerchant /api/merchant/current 的响应转成 MerchantSnapshot。
 * 非营业时段（is_sleeping）或尚未收集到本轮商品（status 非 success / items 为空）
 * 返回 isOpen=false 的空快照，由调用方继续重试；结构不对返回 null。
 */
export function parseMerchantCurrent(payload: unknown, now = Date.now()): MerchantSnapshot | null {
  const data = recordOf(recordOf(payload)?.data);
  if (!data) return null;
  const sleeping = data.is_sleeping === true;
  // 休息时段接口会给出 is_sleeping、period=null、status=null、items=[]；
  // 这属于正常的“未营业”，不是数据格式异常。
  if (!sleeping && (!Array.isArray(data.items) || typeof data.status !== 'string')) return null;
  const items = Array.isArray(data.items) ? data.items : [];
  const period = recordOf(data.period);
  const round = typeof period?.no === 'number' ? period.no : Number(period?.no);
  const start = timestampOf(period?.starts_at);
  const end = timestampOf(period?.ends_at);
  const validPeriod = Number.isInteger(round) && round >= 1 && round <= 4
    && start !== undefined && end !== undefined && end > start;
  if (!sleeping && !validPeriod) return null;

  const active = !sleeping && data.status === 'success' && validPeriod;
  const goods: MerchantGood[] = [];
  if (active) {
    const seen = new Set<string>();
    for (const raw of items as unknown[]) {
      const good = parseGood(raw);
      if (!good || seen.has(good.name)) continue;
      seen.add(good.name);
      goods.push(good);
    }
  }

  const nextRefreshAt = timestampOf(data.next_refresh_at) ?? (validPeriod ? end : undefined);
  return {
    goods,
    fetchedAt: new Date(now).toISOString(),
    nextRefreshAt,
    roundStart: validPeriod ? start : undefined,
    isOpen: active && goods.length > 0,
  };
}

export async function fetchCurrentMerchant(timeoutMs = TIMEOUT_MS): Promise<MerchantSnapshot> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(MERCHANT_CURRENT_URL, {
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });
    if (!response.ok) throw new Error(`远行日历暂时不可用（HTTP ${response.status}）。`);
    const snapshot = parseMerchantCurrent(await response.json());
    if (!snapshot) throw new Error('远行日历返回数据格式异常。');
    return snapshot;
  } catch (error) {
    if (error instanceof Error && error.name === 'AbortError') {
      throw new Error('连接远行日历超时，请检查网络后重试。');
    }
    if (error instanceof TypeError) throw new Error('连接远行日历失败，请检查网络。');
    throw error;
  } finally {
    clearTimeout(timer);
  }
}
