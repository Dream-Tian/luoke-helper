// 兑换码的纯逻辑：判断状态、展示时间、倒计时、排序与筛选。
// 数据统一来自自建接口（src/redeem-api.ts），这里不依赖 React Native。
import { formatCountdown, formatDateTime } from './news';

export type RedeemStatus = 'active' | 'expiring' | 'upcoming' | 'expired' | 'unknown';

export type RedeemReward = {
  /** 奖励名称，用于匹配图标 */
  name: string;
  /** 展示文案，包含数量 */
  label: string;
};

export type RedeemCode = {
  code: string;
  rewards: RedeemReward[];
  /** 生效时间（毫秒），接口未返回时缺省 */
  startAt?: number;
  /** 截止时间（毫秒） */
  endAt?: number;
  /** 接口列表更新时间（毫秒） */
  publishedAt?: number;
};

/** 剩余不足该时长时提示「即将截止」 */
const EXPIRING_MS = 48 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;
const SHANGHAI_OFFSET_MS = 8 * 60 * 60 * 1000;

export function redeemStatus(code: RedeemCode, now = Date.now()): RedeemStatus {
  if (code.endAt !== undefined && now >= code.endAt) return 'expired';
  if (code.startAt !== undefined && now < code.startAt) return 'upcoming';
  if (code.endAt === undefined && code.startAt === undefined) return 'unknown';
  if (code.endAt !== undefined && code.endAt - now <= EXPIRING_MS) return 'expiring';
  return 'active';
}

export function redeemStatusLabel(status: RedeemStatus): string {
  return status === 'active' ? '可兑换'
    : status === 'expiring' ? '即将截止'
      : status === 'upcoming' ? '未开始'
        : status === 'expired' ? '已过期'
          : '未标注截止';
}

/** 状态权重：可用的排前面，已过期沉底。 */
function statusWeight(status: RedeemStatus): number {
  return status === 'active' || status === 'expiring' ? 0
    : status === 'upcoming' ? 1
      : status === 'unknown' ? 2
        : 3;
}

export function sortRedeemCodes(codes: RedeemCode[], now = Date.now()): RedeemCode[] {
  return [...codes].sort((a, b) => {
    const weight = statusWeight(redeemStatus(a, now)) - statusWeight(redeemStatus(b, now));
    if (weight !== 0) return weight;
    const aEnd = a.endAt ?? Number.MAX_SAFE_INTEGER;
    const bEnd = b.endAt ?? Number.MAX_SAFE_INTEGER;
    if (aEnd !== bEnd) return aEnd - bEnd;
    return (b.publishedAt ?? 0) - (a.publishedAt ?? 0);
  });
}

export type RedeemFilter = 'available' | 'expired' | 'all';

export function filterRedeemCodes(codes: RedeemCode[], filter: RedeemFilter, keyword: string, now = Date.now()): RedeemCode[] {
  const text = keyword.trim().toLowerCase();
  return sortRedeemCodes(codes, now).filter((code) => {
    const status = redeemStatus(code, now);
    if (filter === 'available' && status === 'expired') return false;
    if (filter === 'expired' && status !== 'expired') return false;
    if (!text) return true;
    return code.code.toLowerCase().includes(text)
      || code.rewards.some((reward) => reward.label.toLowerCase().includes(text));
  });
}

function pad(value: number): string {
  return String(value).padStart(2, '0');
}

/** 截止时刻：正好落在 0 点时按习惯写成前一天的 24:00（如「11月4日24:00」）。 */
function formatEndMoment(ms: number): string {
  const date = new Date(ms + SHANGHAI_OFFSET_MS);
  if (date.getUTCHours() === 0 && date.getUTCMinutes() === 0 && date.getUTCSeconds() === 0) {
    const previous = new Date(ms - DAY_MS + SHANGHAI_OFFSET_MS);
    return `${previous.getUTCFullYear()}-${pad(previous.getUTCMonth() + 1)}-${pad(previous.getUTCDate())} 24:00`;
  }
  return formatDateTime(ms, true);
}

export function formatRedeemWindow(code: RedeemCode): string {
  const start = formatDateTime(code.startAt, true);
  const end = code.endAt === undefined ? '' : formatEndMoment(code.endAt);
  if (start && end) return `${start} ~ ${end}`;
  if (end) return `截止 ${end}`;
  if (start) return `${start} 起`;
  return '接口未标注截止时间';
}

/** 截止倒计时文案；已过期返回空串。 */
export function redeemCountdown(code: RedeemCode, now = Date.now()): string {
  if (code.endAt === undefined) return '';
  const remaining = code.endAt - now;
  if (remaining <= 0) return '';
  return formatCountdown(remaining);
}
