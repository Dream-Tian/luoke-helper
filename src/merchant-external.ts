// 远行商人往期数据：来自第三方「远行日历」（lkmerchant.online）的公开 JSON 接口。
// 用来补齐本机缺失的轮次；数据来自第三方。

import { MERCHANT_HISTORY_LIMIT } from './merchant-history';

const BASE_URL = 'https://lkmerchant.online';
const PAGE_SIZE = 200;
const HOUR = 60 * 60 * 1000;
const SHANGHAI_OFFSET = 8 * HOUR;

export type ExternalMerchantRecord = {
  date: string;
  period: number;
  time: string;
  items: string[];
};

export type ExternalMerchantHistory = {
  records: ExternalMerchantRecord[];
  page: number;
  lastPage: number;
  total: number;
};

export type ExternalMerchantRound = {
  start: number;
  round: number;
  goods: { name: string }[];
};

const ROUND_HOURS = [8, 12, 16, 20];

/** 把「2026-11-23 + 第 3 期」换算成北京时间该轮开始的时间戳。 */
export function externalRoundStart(date: string, period: number): number | undefined {
  const value = date.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return undefined;
  if (!Number.isInteger(period) || period < 1 || period > 4) return undefined;
  const hour = ROUND_HOURS[period - 1];
  const at = Date.parse(`${value}T${String(hour).padStart(2, '0')}:00:00+08:00`);
  return Number.isFinite(at) ? at : undefined;
}

export function parseExternalHistory(payload: unknown): ExternalMerchantHistory | null {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) return null;
  const data = (payload as Record<string, unknown>).data;
  if (!data || typeof data !== 'object' || Array.isArray(data)) return null;
  const record = data as Record<string, unknown>;
  if (!Array.isArray(record.records)) return null;
  const records: ExternalMerchantRecord[] = [];
  for (const raw of record.records) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) continue;
    const item = raw as Record<string, unknown>;
    const date = typeof item.date === 'string' ? item.date.trim() : '';
    const period = typeof item.period === 'number' ? item.period : Number(item.period);
    const time = typeof item.time === 'string' ? item.time.trim() : '';
    const items = Array.isArray(item.items)
      ? item.items.filter((name): name is string => typeof name === 'string' && name.trim() !== '').map((name) => name.trim())
      : [];
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isInteger(period) || period < 1 || period > 4 || !items.length) continue;
    records.push({ date, period, time, items });
  }
  const page = typeof record.current_page === 'number' ? record.current_page : 1;
  const lastPage = typeof record.last_page === 'number' ? record.last_page : 1;
  const total = typeof record.total === 'number' ? record.total : records.length;
  return { records, page, lastPage, total };
}

/** 转成轮次：按轮次开始时间去重，商品只保留名字。 */
export function toExternalRounds(records: ExternalMerchantRecord[]): ExternalMerchantRound[] {
  const rounds = new Map<number, ExternalMerchantRound>();
  for (const record of records) {
    const start = externalRoundStart(record.date, record.period);
    if (start === undefined || rounds.has(start)) continue;
    const names = [...new Set(record.items)];
    if (!names.length) continue;
    rounds.set(start, { start, round: record.period, goods: names.map((name) => ({ name })) });
  }
  return [...rounds.values()].sort((a, b) => b.start - a.start);
}

async function fetchPage(page: number, timeoutMs = 15000): Promise<ExternalMerchantHistory> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const url = `${BASE_URL}/api/merchant/history?per_page=${PAGE_SIZE}&page=${page}`;
    const response = await fetch(url, { headers: { Accept: 'application/json' }, signal: controller.signal });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const parsed = parseExternalHistory(await response.json());
    if (!parsed || parsed.page !== page) throw new Error('返回数据格式异常');
    return parsed;
  } finally {
    clearTimeout(timer);
  }
}

/** 常规只看最新一页，完整同步最多读取本机能保留的轮数。 */
export async function fetchExternalHistory(full: boolean): Promise<{ records: ExternalMerchantRecord[]; complete: boolean }> {
  const collected: ExternalMerchantRecord[] = [];
  let lastPage = full ? Math.ceil(MERCHANT_HISTORY_LIMIT / PAGE_SIZE) : 1;
  for (let page = 1; page <= lastPage; page += 1) {
    try {
      const result = await fetchPage(page);
      collected.push(...result.records);
      lastPage = Math.min(result.lastPage, lastPage);
    } catch (error) {
      if (page === 1) throw error;
      return { records: collected, complete: false };
    }
  }
  return { records: collected, complete: true };
}

export { HOUR, SHANGHAI_OFFSET };
