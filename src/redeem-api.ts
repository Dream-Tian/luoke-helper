// 自建兑换码接口：当前活动的口令码清单。接口不要求 RoCom 凭据，
// 只发 GET；解析与网络分开，便于用 node 直接跑单测。
//
// 返回结构（2026-12 实测）：
// { ok, event, updated_at, redeem_method, count,
//   codes: [{ code, expires_at, expires_note, reward_text,
//             rewards: [{ item, quantity }], status }] }

import { RedeemCode, RedeemReward } from './redeem-codes';

export const REDEEM_API_URL = 'https://lkwg.tian14.cloud/';
// 2.7.0 前的直连地址；域名在部分网络（含未备案拦截）下 HTTPS 会被重置，
// 仅作为 HTTPS 请求失败后的备用源。它只返回公开的兑换码清单，不需要登录凭据。
export const REDEEM_API_FALLBACK_URL = 'http://8.133.16.98:20014/';

const HOUR_MS = 60 * 60 * 1000;
const SHANGHAI_OFFSET_MS = 8 * HOUR_MS;

export type RedeemApiMeta = {
  event?: string;
  updatedAt?: string;
};

export type RedeemApiSnapshot = {
  codes: RedeemCode[];
  meta: RedeemApiMeta;
  fetchedAt: number;
};

type JsonObject = Record<string, unknown>;

function asObject(value: unknown): JsonObject {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as JsonObject)
    : {};
}

function text(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() ? value.trim() : undefined;
}

function numberValue(value: unknown): number | undefined {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return undefined;
}

const DATE_ONLY = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/;
const DATE_TIME = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})[ T](\d{1,2}):(\d{2})(?::(\d{2}))?$/;

/** 没有时区的时间按北京时间处理；纯日期按调用方选择当天开头或结尾。 */
function datePartsMs(parts: RegExpMatchArray, endOfDay: boolean): number | undefined {
  const year = Number(parts[1]);
  const month = Number(parts[2]);
  const day = Number(parts[3]);
  const hasTime = parts[4] !== undefined;
  const hour = hasTime ? Number(parts[4]) : endOfDay ? 23 : 0;
  const minute = hasTime ? Number(parts[5]) : endOfDay ? 59 : 0;
  const second = hasTime
    ? Number(parts[6] ?? 0)
    : endOfDay ? 59 : 0;
  if (month < 1 || month > 12 || day < 1 || day > 31) return undefined;
  if (hour > 23 || minute > 59 || second > 59) return undefined;
  const ms = Date.UTC(year, month - 1, day, hour, minute, second, endOfDay && !hasTime ? 999 : 0)
    - SHANGHAI_OFFSET_MS;
  const local = new Date(ms + SHANGHAI_OFFSET_MS);
  if (local.getUTCFullYear() !== year || local.getUTCMonth() !== month - 1 || local.getUTCDate() !== day) {
    return undefined;
  }
  return ms;
}

function epochMs(value: number): number | undefined {
  if (!Number.isFinite(value)) return undefined;
  // 秒级时间戳（约 10 位）与毫秒级时间戳（约 13 位）都兼容。
  const ms = Math.abs(value) >= 1e11 ? value : value * 1000;
  return Number.isFinite(ms) ? ms : undefined;
}

/** 解析接口里的日期：ISO、`YYYY-MM-DD HH:mm`、纯日期与秒/毫秒时间戳。 */
export function parseRedeemApiTime(value: unknown, endOfDay = false): number | undefined {
  if (typeof value === 'number') return epochMs(value);
  if (typeof value !== 'string') return undefined;
  const raw = value.trim();
  if (!raw) return undefined;
  const dateOnly = raw.match(DATE_ONLY);
  if (dateOnly) return datePartsMs(dateOnly, endOfDay);
  const localDateTime = raw.match(DATE_TIME);
  if (localDateTime) return datePartsMs(localDateTime, endOfDay);
  if (/^\d{10,13}$/.test(raw)) return epochMs(Number(raw));
  const parsed = Date.parse(raw);
  return Number.isFinite(parsed) ? parsed : undefined;
}

function rewardLabel(name: string, quantity: number | undefined): RedeemReward {
  return {
    name,
    label: quantity !== undefined && quantity > 0 ? `${name} ×${quantity}` : name,
  };
}

function parseRewardText(raw: string): RedeemReward {
  const match = raw.match(/^(.*?)\s*[×xX＊*]\s*(\d+)\s*$/);
  if (match && match[1].trim()) {
    const name = match[1].trim();
    return { name, label: `${name} ×${match[2]}` };
  }
  return { name: raw, label: raw };
}

function apiRewards(entry: JsonObject): RedeemReward[] {
  const rewards: RedeemReward[] = [];
  if (Array.isArray(entry.rewards)) {
    entry.rewards.forEach((raw) => {
      const item = asObject(raw);
      const name = text(item.item) ?? text(item.name);
      if (!name) return;
      const reward = rewardLabel(name, numberValue(item.quantity ?? item.count));
      if (!rewards.some((existing) => existing.label === reward.label)) rewards.push(reward);
    });
  }
  if (rewards.length) return rewards;
  const summary = text(entry.reward_text);
  if (!summary) return [];
  const parsed: RedeemReward[] = [];
  summary.split(/[、,，;；]/).forEach((part) => {
    const trimmed = part.trim();
    if (!trimmed) return;
    const reward = parseRewardText(trimmed);
    if (!parsed.some((existing) => existing.label === reward.label)) parsed.push(reward);
  });
  return parsed;
}

export function parseRedeemApiPayload(payload: unknown, fetchedAt = Date.now()): RedeemApiSnapshot | null {
  const root = asObject(payload);
  if (root.ok === false || !Array.isArray(root.codes)) return null;

  const meta: RedeemApiMeta = {
    event: text(root.event),
    updatedAt: text(root.updated_at) ?? text(root.updatedAt),
  };
  const publishedAt = parseRedeemApiTime(meta.updatedAt);

  const codes: RedeemCode[] = [];
  const seen = new Set<string>();
  root.codes.forEach((raw) => {
    const entry = asObject(raw);
    const code = text(entry.code);
    if (!code) return;
    const key = code.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);

    const rewards = apiRewards(entry);
    const startAt = parseRedeemApiTime(entry.starts_at ?? entry.start_at ?? entry.startsAt);
    const endAt = parseRedeemApiTime(
      entry.expires_at ?? entry.expiresAt ?? entry.expire_at ?? entry.expireAt,
      true,
    );
    codes.push({
      code,
      rewards,
      ...(startAt !== undefined ? { startAt } : {}),
      ...(endAt !== undefined ? { endAt } : {}),
      ...(publishedAt !== undefined ? { publishedAt } : {}),
    });
  });

  return { codes, meta, fetchedAt };
}

async function fetchRedeemApiFrom(baseUrl: string, timeoutMs: number): Promise<RedeemApiSnapshot> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const url = new URL(baseUrl);
    // 接口响应带 max-age=3600；手动刷新必须绕过客户端与中间缓存。
    url.searchParams.set('_', String(Date.now()));
    const response = await fetch(url.toString(), {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });
    if (!response.ok) throw new Error(`兑换码接口返回 HTTP ${response.status}。`);
    let payload: unknown;
    try {
      payload = await response.json();
    } catch {
      throw new Error('兑换码接口返回了非 JSON 响应。');
    }
    const parsed = parseRedeemApiPayload(payload, Date.now());
    if (!parsed) throw new Error('兑换码接口返回格式异常。');
    return parsed;
  } catch (error) {
    const name = error && typeof error === 'object' && 'name' in error
      ? String((error as { name?: unknown }).name)
      : '';
    if (name === 'AbortError') {
      throw new Error('连接兑换码接口超时，请检查网络后重试。');
    }
    if (name === 'TypeError') throw new Error('连接兑换码接口失败，请检查网络。');
    throw error;
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchRedeemApi(options: { timeoutMs?: number } = {}): Promise<RedeemApiSnapshot> {
  const timeoutMs = options.timeoutMs ?? 12000;
  try {
    return await fetchRedeemApiFrom(REDEEM_API_URL, timeoutMs);
  } catch (primaryError) {
    try {
      return await fetchRedeemApiFrom(REDEEM_API_FALLBACK_URL, timeoutMs);
    } catch {
      // 两边都失败时，报主地址的错误（未备案拦截表现为连接失败）。
      throw primaryError;
    }
  }
}
