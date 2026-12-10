// 远行商人轮次记录与上架统计：纯逻辑，文件读写见 merchant-history-storage.ts。
// 商人每天 4 轮（北京时间 08 / 12 / 16 / 20 点各一轮，每轮 4 小时），按轮次开始时间去重。

import { MerchantSnapshot } from './rocom';
import { merchantPeriod } from './merchant';
import { matchWatchedGoods, WATCHED_MERCHANT_GOODS } from './merchant-alert';

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
const SHANGHAI_OFFSET = 8 * HOUR;

/** 保留最近约 250 天的四轮记录（1000 轮），能存下第三方提供的全部 835 轮。 */
export const MERCHANT_HISTORY_LIMIT = 1000;

export type MerchantHistoryGood = {
  name: string;
  image?: string;
  category?: string;
  price?: string | number;
  limit?: string | number;
  /** 商品实际可购买的时间范围（实时接口提供；往期日历没有此字段）。 */
  startsAt?: number;
  endsAt?: number;
};

export type MerchantRound = {
  /** 本轮开始时间（毫秒时间戳） */
  start: number;
  /** 当天第几轮（1–4） */
  round: number;
  goods: MerchantHistoryGood[];
  /** 最近一次写入这条记录的时间 */
  recordedAt: number;
};

export type MerchantStatsRange = 'week' | 'month' | 'all';

export type MerchantGoodStat = {
  /** 命中关键词（与提醒设置共用） */
  keyword: string;
  label: string;
  /** 区间内上架过该商品的轮数 */
  count: number;
  /** 区间内最近一次上架的时间 */
  lastAt?: number;
};

export type MerchantHistoryStats = {
  range: MerchantStatsRange;
  /** 区间起点（含）与终点（含） */
  from: number;
  to: number;
  /** 区间内记录到的轮数 */
  rounds: number;
  items: MerchantGoodStat[];
};

const LABELS: Record<string, string> = {
  棱镜球: '棱镜球',
  国王球: '国王球',
  祝福项坠: '祝福项坠',
  炫彩蛋: '炫彩精灵蛋',
};

function text(value: unknown, maxLength = 60): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  return trimmed ? trimmed.slice(0, maxLength) : undefined;
}

function money(value: unknown): string | number | undefined {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  return text(value, 20);
}

function timestamp(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : undefined;
}

/** 只保存商品展示和统计需要的字段，避免重复保存轮次时间。 */
function historyGood(raw: unknown): MerchantHistoryGood | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const value = raw as Record<string, unknown>;
  const name = text(value.name);
  if (!name) return null;
  return {
    name,
    image: text(value.image, 400),
    category: text(value.category, 30),
    price: money(value.price),
    limit: money(value.limit),
    startsAt: timestamp(value.startsAt),
    endsAt: timestamp(value.endsAt),
  };
}

function sameGoods(left: MerchantHistoryGood[], right: MerchantHistoryGood[]): boolean {
  return JSON.stringify(left) === JSON.stringify(right);
}

function isLiveRound(round: MerchantRound): boolean {
  // 旧版远行日历记录只有商品名和图标，实时接口会保存商品类别。
  return round.goods.some((good) => good.category !== undefined);
}

/** 合并一轮数据：同一轮重复读取时以最新商品为准，返回按时间倒序、去重后的列表。 */
export function recordMerchantRound(rounds: MerchantRound[], snapshot: Pick<MerchantSnapshot, 'goods'>, now = Date.now()): MerchantRound[] {
  const period = merchantPeriod(now);
  // 08:00 之前是昨天的收摊时间，没有本轮商品可记。
  if (period.round === 0) return rounds;
  const goods = snapshot.goods.map(historyGood).filter((good): good is MerchantHistoryGood => good !== null);
  if (!goods.length) return rounds;

  const existing = rounds.find((round) => round.start === period.start);
  if (existing && (sameGoods(existing.goods, goods) || (isLiveRound(existing) && existing.recordedAt > now))) return rounds;

  const next: MerchantRound = { start: period.start, round: period.round, goods, recordedAt: now };
  const merged = [next, ...rounds.filter((round) => round.start !== period.start)]
    .sort((a, b) => b.start - a.start)
    .slice(0, MERCHANT_HISTORY_LIMIT);
  return merged;
}

/** 合并原生后台记录。实时记录优先于远行日历，同为实时记录时以读取时间为准。 */
export function mergeBackgroundMerchantRounds(local: MerchantRound[], background: MerchantRound[]): MerchantRound[] {
  if (!background.length) return local;
  const byStart = new Map(background.map((round) => [round.start, round]));
  for (const round of local) {
    const saved = byStart.get(round.start);
    if (!saved || (isLiveRound(round) && round.recordedAt >= saved.recordedAt)) byStart.set(round.start, round);
  }
  return [...byStart.values()].sort((a, b) => b.start - a.start).slice(0, MERCHANT_HISTORY_LIMIT);
}

/** 北京时间本周一 00:00（周一为一周开始）。 */
export function weekStart(now = Date.now()): number {
  const date = new Date(now + SHANGHAI_OFFSET);
  const midnight = Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()) - SHANGHAI_OFFSET;
  const back = (date.getUTCDay() + 6) % 7;
  return midnight - back * DAY;
}

/** 北京时间本月 1 日 00:00。 */
export function monthStart(now = Date.now()): number {
  const date = new Date(now + SHANGHAI_OFFSET);
  return Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 1) - SHANGHAI_OFFSET;
}

export type MerchantSalePeriod = { start: number; end: number; estimated: boolean };

function beijingDayStart(at: number): number {
  const date = new Date(at + SHANGHAI_OFFSET);
  return Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()) - SHANGHAI_OFFSET;
}

/** 相同时间范围只计一次；旧记录按轮次统计，棱镜球按已知的全天售卖规则按天估算。 */
function saleWindows(rounds: MerchantRound[], keyword: string): MerchantSalePeriod[] {
  const preciseByRange = new Map<string, MerchantSalePeriod>();
  const legacyRounds = new Map<number, MerchantRound>();
  for (const round of rounds) {
    for (const good of round.goods) {
      if (!matchWatchedGoods([good]).keywords.includes(keyword)) continue;
      if (good.startsAt !== undefined && good.endsAt !== undefined && good.endsAt > good.startsAt) {
        const key = `${good.startsAt}:${good.endsAt}`;
        preciseByRange.set(key, { start: good.startsAt, end: good.endsAt, estimated: false });
      } else {
        legacyRounds.set(round.start, round);
      }
    }
  }

  const precise = [...preciseByRange.values()];
  const inferred: MerchantSalePeriod[] = [];
  if (keyword === '棱镜球') {
    const saleDays = new Set([...legacyRounds.values()].map((round) => beijingDayStart(round.start)));
    for (const day of saleDays) {
      const window = { start: day + 8 * HOUR, end: day + DAY, estimated: true };
      if (!precise.some((item) => item.start < window.end && item.end > window.start)) inferred.push(window);
    }
  } else {
    for (const round of legacyRounds.values()) {
      const window = { start: round.start, end: round.start + 4 * HOUR, estimated: true };
      if (!precise.some((item) => item.start < window.end && item.end > window.start)) inferred.push(window);
    }
  }
  return [...precise, ...inferred].sort((a, b) => a.start - b.start || a.end - b.end);
}

function statsFrom(range: MerchantStatsRange, now: number): number {
  if (range === 'week') return weekStart(now);
  if (range === 'month') return monthStart(now);
  return 0;
}

/** 返回统计区间内该商品的售卖时段，供统计卡片与明细弹窗共用。 */
export function merchantSalePeriods(
  rounds: MerchantRound[],
  keyword: string,
  range: MerchantStatsRange,
  now = Date.now(),
): MerchantSalePeriod[] {
  const from = statsFrom(range, now);
  return saleWindows(rounds.filter((round) => round.start <= now), keyword)
    .filter((period) => period.start <= now && period.end > from);
}

/** 从已有记录里收集「商品名 → 图标」；同一个名字取最近一次带图标的记录。 */
export function collectGoodIcons(rounds: MerchantRound[]): Record<string, string> {
  const icons: Record<string, string> = {};
  for (const round of rounds) {
    for (const good of round.goods) {
      if (good.image && !icons[good.name]) icons[good.name] = good.image;
    }
  }
  return icons;
}

/** 给缺图标的商品补图标；已有图标不覆盖，没有任何变化时返回原数组。 */
export function applyGoodIcons(
  rounds: MerchantRound[],
  icons: Record<string, string>,
): { rounds: MerchantRound[]; changed: boolean } {
  let changed = false;
  const next = rounds.map((round) => {
    let roundChanged = false;
    const goods = round.goods.map((good) => {
      if (good.image || !icons[good.name]) return good;
      roundChanged = true;
      return { ...good, image: icons[good.name] };
    });
    if (!roundChanged) return round;
    changed = true;
    return { ...round, goods };
  });
  return changed ? { rounds: next, changed } : { rounds, changed: false };
}

export type ExternalMerchantRound = { start: number; round: number; goods: { name: string }[] };

/**
 * 合并第三方往期记录：本机已有的轮次优先（带图片/价格），只补自己没有的；
 * 未来轮次和不合法数据直接忽略。
 */
export function mergeExternalRounds(
  rounds: MerchantRound[],
  external: ExternalMerchantRound[],
  now = Date.now(),
): { rounds: MerchantRound[]; added: number } {
  const byStart = new Map(rounds.map((round) => [round.start, round]));
  let added = 0;
  for (const item of external) {
    if (!Number.isFinite(item.start) || item.start <= 0 || item.start > now) continue;
    if (!Number.isInteger(item.round) || item.round < 1 || item.round > 4) continue;
    if (!Array.isArray(item.goods) || !item.goods.length) continue;
    if (byStart.has(item.start)) continue;
    const goods = item.goods
      .map((good) => ({ name: typeof good?.name === 'string' ? good.name.trim() : '' }))
      .filter((good) => good.name);
    if (!goods.length) continue;
    byStart.set(item.start, { start: item.start, round: item.round, goods, recordedAt: now });
    added += 1;
  }
  if (!added) return { rounds, added: 0 };
  const merged = [...byStart.values()].sort((a, b) => b.start - a.start).slice(0, MERCHANT_HISTORY_LIMIT);
  return { rounds: merged, added };
}

export function merchantStats(rounds: MerchantRound[], range: MerchantStatsRange, now = Date.now()): MerchantHistoryStats {
  const from = statsFrom(range, now);
  const counted = rounds.filter((round) => round.start >= from && round.start <= now);
  const items = WATCHED_MERCHANT_GOODS.map((keyword) => {
    const periods = merchantSalePeriods(rounds, keyword, range, now);
    const lastAt = periods[periods.length - 1]?.start;
    return { keyword, label: LABELS[keyword] ?? keyword, count: periods.length, lastAt };
  });
  return { range, from, to: now, rounds: counted.length, items };
}

/** 解析落盘数据：坏行跳过，重复轮次只保留最新一条，按时间倒序。 */
export function parseMerchantHistory(raw: string | null): MerchantRound[] {
  if (!raw || !raw.trim()) return [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return [];
  }
  const root = parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed as Record<string, unknown> : null;
  if (!root || !Array.isArray(root.rounds)) return [];
  const byStart = new Map<number, MerchantRound>();
  for (const item of root.rounds) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
    const value = item as Record<string, unknown>;
    const start = value.start;
    const round = value.round;
    const recordedAt = value.recordedAt;
    if (typeof start !== 'number' || !Number.isFinite(start) || start <= 0) continue;
    if (typeof round !== 'number' || !Number.isInteger(round) || round < 1 || round > 4) continue;
    if (typeof recordedAt !== 'number' || !Number.isFinite(recordedAt)) continue;
    const goods = Array.isArray(value.goods)
      ? value.goods.map(historyGood).filter((good): good is MerchantHistoryGood => good !== null)
      : [];
    if (!goods.length) continue;
    const previous = byStart.get(start);
    if (previous && previous.recordedAt > recordedAt) continue;
    byStart.set(start, { start, round, goods, recordedAt });
  }
  return [...byStart.values()].sort((a, b) => b.start - a.start).slice(0, MERCHANT_HISTORY_LIMIT);
}

export function serializeMerchantHistory(rounds: MerchantRound[]): string {
  return JSON.stringify({ version: 1, rounds: rounds.slice(0, MERCHANT_HISTORY_LIMIT) });
}
