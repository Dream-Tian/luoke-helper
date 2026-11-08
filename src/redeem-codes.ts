// 兑换码（口令码）的纯逻辑：从官方公告正文里抽取兑换码、奖励和领取时间，
// 判定可用状态，合并本机种子数据。这里不依赖 React Native，也不发请求，
// 便于用 node 直接跑单测。
//
// 官方公告常见三种写法（实测 S3「远哥」系列与 S5「圣龙宝藏」魔法快报）：
//   1. 口令码： 恶龙的奢望 / 奖励内容：分光水晶x300 / 领取时间：10月23日12:00-11月4日24:00
//   2. …界面输入兑换口令码：还得是远哥 / 下一行「即可获得炫彩精灵蛋奖励~」
//   3. 「还得是远哥」→ 炫彩精灵蛋（多码清单，箭头分隔）
import bundledCodes from './data/redeem-codes.json';
import { formatCountdown, formatDateTime } from './news';

export type RedeemConfidence = 'official' | 'media';
export type RedeemStatus = 'active' | 'expiring' | 'upcoming' | 'expired' | 'unknown';

export type RedeemCode = {
  code: string;
  rewards: string[];
  /** 生效时间（毫秒），官方只写截止时间时缺省 */
  startAt?: number;
  /** 截止时间（毫秒，含当天 23:59:59） */
  endAt?: number;
  /** 来源公告发布时间（毫秒） */
  publishedAt?: number;
  /** official=官方公告，media=媒体/攻略站整理 */
  confidence: RedeemConfidence;
  sourceTitle?: string;
  sourceUrl?: string;
  announcementId?: string;
  note?: string;
};

/** 剩余不足该时长时提示「即将截止」 */
const EXPIRING_MS = 48 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;
const SHANGHAI_OFFSET_MS = 8 * 60 * 60 * 1000;

// 明显不是兑换码的词：公告里「设置-用户-兑换码界面」这类说明会撞上正则。
const CODE_BLACKLIST = new Set([
  '设置', '用户', '界面', '邮箱', '奖励', '前往', '输入', '兑换', '领取', '游戏',
  '兑换码', '口令码', '礼包码', '兑换口令', '游戏内', '主界面', '官方', '福利',
]);

function asObject(value: unknown): Record<string, any> {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, any>)
    : {};
}

function firstText(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() ? value.trim() : undefined;
}

/** 全角数字、冒号、连字符统一成半角，方便后面用一套正则。 */
function normalizeText(text: string): string {
  return text
    .replace(/[\uFF10-\uFF19]/g, (char) => String.fromCharCode(char.charCodeAt(0) - 0xfee0))
    .replace(/[\uFF1A]/g, ':')
    .replace(/[\uFF0D\u2014\u2013\u2012\u2212\uFF5E\u301C]/g, '-')
    .replace(/\u3000/g, ' ');
}

/** 清洗候选码：去掉引号书名号与句末标点，太短/太长/带空格的直接丢弃。 */
function cleanCode(raw: string): string | undefined {
  const text = raw
    .replace(/^[「『“‘"'【\[（(]+/, '')
    .replace(/[」』”"’'】\]）)，。；、:：!！?？~～]+$/, '')
    .trim();
  if (text.length < 2 || text.length > 24) return undefined;
  if (/\s/.test(text)) return undefined;
  if (CODE_BLACKLIST.has(text)) return undefined;
  if (/^\d+$/.test(text)) return undefined;
  // 纯 ASCII 的码只允许字母数字下划线连字符；带中文的口令码至少 3 个字。
  if (/^[\x20-\x7E]+$/.test(text)) {
    if (!/^[A-Za-z0-9_-]{2,24}$/.test(text)) return undefined;
    return text;
  }
  return text.length >= 3 ? text : undefined;
}

/** 奖励文案清洗：去掉句末的语气词与「奖励」后缀。 */
function cleanReward(raw: string): string | undefined {
  const text = raw
    .replace(/^[是为:：\s]+/, '')
    .replace(/[~～。!！]+$/, '')
    .replace(/奖励$/, '')
    .trim();
  if (!text || text.length > 60) return undefined;
  return text;
}

function splitRewards(raw: string): string[] {
  return raw
    .split(/[、,，;；/]/)
    .map((item) => cleanReward(item))
    .filter((item): item is string => Boolean(item));
}

function parseDateToken(value: string, referenceMs: number): number | undefined {
  const match = normalizeText(value).trim().match(
    /^(?:(\d{4})[年.\-/])?(\d{1,2})[月.\-/](\d{1,2})日?(?:\s*(\d{1,2})[:：](\d{2}))?$/,
  );
  if (!match) return undefined;
  const reference = new Date(referenceMs + SHANGHAI_OFFSET_MS);
  const referenceYear = reference.getUTCFullYear();
  const referenceMonth = reference.getUTCMonth() + 1;
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (!Number.isFinite(month) || !Number.isFinite(day) || month < 1 || month > 12 || day < 1 || day > 31) return undefined;
  // 公告跨年时（12 月发 1 月的码）按「比发布月早半年以上」判为下一年。
  let year = match[1] ? Number(match[1]) : referenceYear;
  if (!match[1] && month < referenceMonth - 6) year += 1;
  const hour = match[4] === undefined ? 0 : Number(match[4]);
  const minute = match[5] === undefined ? 0 : Number(match[5]);
  if (hour > 24 || minute > 59) return undefined;
  // 24:00 按次日 00:00 处理（官方常写「11月4日24:00」）。
  const ms = Date.UTC(year, month - 1, day, hour - 8, minute);
  return Number.isFinite(ms) ? ms : undefined;
}

/**
 * 解析「领取时间」一行：支持 `10月23日12:00-11月4日24:00`、
 * `2026年8月28日 - 9月10日`、`截止至2026年9月9日`、`10.23 12:00—11.4 24:00`。
 */
export function parseRedeemWindow(text: string, referenceMs: number): { startAt?: number; endAt?: number } {
  const normalized = normalizeText(text);
  const tokens = normalized.match(/(?:\d{4}[年.\-/])?\d{1,2}[月.\-/]\d{1,2}日?(?:\s*\d{1,2}:\d{2})?/g) || [];
  const dates = tokens
    .map((token) => ({ token, ms: parseDateToken(token, referenceMs) }))
    .filter((item): item is { token: string; ms: number } => item.ms !== undefined)
    .sort((a, b) => a.ms - b.ms);
  if (!dates.length) return {};

  const endOfDay = (ms: number, token: string) => (/\d{1,2}:\d{2}/.test(token) ? ms : ms + DAY_MS - 1);
  const onlyEnd = /截止|截至|最晚|until/i.test(normalized);

  if (dates.length === 1) {
    const { token, ms } = dates[0];
    if (onlyEnd) return { endAt: endOfDay(ms, token) };
    if (/起|开始/.test(normalized)) return { startAt: ms };
    return { endAt: endOfDay(ms, token) };
  }

  const first = dates[0];
  const last = dates[dates.length - 1];
  // 只有「截止」语义且两个日期都写了，仍按区间处理更接近官方原意。
  return { startAt: first.ms, endAt: endOfDay(last.ms, last.token) };
}

function withWindow(code: string, rewards: string[], window: { startAt?: number; endAt?: number }): boolean {
  return Boolean(code) && (rewards.length > 0 || window.startAt !== undefined || window.endAt !== undefined);
}

/**
 * 从一段公告正文里抽出兑换码。
 * 段落顺序即公告阅读顺序，奖励与时间允许出现在码后面 3 段内。
 */
export function parseRedeemText(
  paragraphs: string[],
  context: { publishedAt?: number; title?: string; announcementId?: string } = {},
): RedeemCode[] {
  const reference = context.publishedAt ?? Date.now();
  const found: RedeemCode[] = [];
  const push = (rawCode: string, rewards: string[], window: { startAt?: number; endAt?: number }, note?: string) => {
    const code = cleanCode(rawCode);
    if (!code || !withWindow(code, rewards, window)) return;
    if (found.some((item) => item.code.toLowerCase() === code.toLowerCase())) return;
    found.push({
      code,
      rewards,
      startAt: window.startAt,
      endAt: window.endAt,
      publishedAt: context.publishedAt,
      confidence: 'official',
      sourceTitle: context.title,
      announcementId: context.announcementId,
      note,
    });
  };

  const windowFrom = (index: number): { startAt?: number; endAt?: number } => {
    for (let cursor = index; cursor < Math.min(index + 4, paragraphs.length); cursor += 1) {
      const line = paragraphs[cursor];
      const match = line.match(/(?:领取时间|有效期|活动时间|兑换时间|使用时间|兑换期限)\s*[:：]\s*(.+)$/);
      if (match) return parseRedeemWindow(match[1], reference);
    }
    return {};
  };

  const rewardsFrom = (index: number, inline?: string): string[] => {
    if (inline) {
      const rewards = splitRewards(inline);
      if (rewards.length) return rewards;
    }
    for (let cursor = index + 1; cursor < Math.min(index + 3, paragraphs.length); cursor += 1) {
      const line = paragraphs[cursor];
      const labelled = line.match(/^(?:奖励内容|奖励|可获得|领取奖励)\s*[:：]\s*(.+)$/);
      if (labelled) return splitRewards(labelled[1]);
      const sentence = line.match(/^(?:即可|可以|能够)(?:获得|领取)(.+)$/);
      if (sentence) return splitRewards(sentence[1]);
    }
    return [];
  };

  paragraphs.forEach((paragraph, index) => {
    // 1. 「口令码：xxx」结构化写法
    const labelled = paragraph.match(/(?:口令码|兑换码|礼包码)\s*[:：]\s*([^\s，。；、]+)\s*(.*)$/);
    if (labelled) {
      const tail = labelled[2]?.trim();
      const inlineReward = tail && !/^(?:奖励|领取|有效期)/.test(tail) ? tail : undefined;
      push(labelled[1], rewardsFrom(index, inlineReward), windowFrom(index));
      return;
    }

    // 2. 「…输入兑换口令码：还得是远哥」行内写法
    const inline = paragraph.match(/输入(?:兑换)?(?:口令码|兑换码|礼包码)\s*[:：]?\s*([^\s，。；、）)]+)\s*(.*)$/);
    if (inline) {
      const sameLineReward = inline[2]?.match(/(?:获得|领取)(.+)$/)?.[1];
      push(inline[1], rewardsFrom(index, sameLineReward), windowFrom(index));
      return;
    }

    // 3. 「「远哥严选」→ 棱镜球」清单写法：只认箭头，避免把普通引用当成码。
    const arrow = paragraph.match(/[「『]([^」』]{2,24})[」』]\s*(?:→|->|=>)\s*(.+)$/);
    if (arrow) {
      push(arrow[1], splitRewards(arrow[2]), windowFrom(index));
    }
  });

  return found;
}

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

function infoScore(code: RedeemCode): number {
  let score = 0;
  if (code.confidence === 'official') score += 4;
  if (code.startAt !== undefined || code.endAt !== undefined) score += 2;
  if (code.rewards.length) score += 1;
  if (code.sourceUrl || code.announcementId) score += 1;
  return score;
}

/** 同码合并：保留信息更全的一条（官方优先、有时间优先），补空字段。 */
export function mergeRedeemCodes(...groups: RedeemCode[][]): RedeemCode[] {
  const merged = new Map<string, RedeemCode>();
  groups.flat().forEach((entry) => {
    const key = entry.code.trim().toLowerCase();
    if (!key) return;
    const current = merged.get(key);
    if (!current) { merged.set(key, entry); return; }
    const [winner, loser] = infoScore(entry) > infoScore(current) ? [entry, current] : [current, entry];
    merged.set(key, {
      ...loser,
      ...winner,
      rewards: winner.rewards.length ? winner.rewards : loser.rewards,
      startAt: winner.startAt ?? loser.startAt,
      endAt: winner.endAt ?? loser.endAt,
      publishedAt: winner.publishedAt ?? loser.publishedAt,
      sourceTitle: winner.sourceTitle ?? loser.sourceTitle,
      sourceUrl: winner.sourceUrl ?? loser.sourceUrl,
      announcementId: winner.announcementId ?? loser.announcementId,
      note: winner.note ?? loser.note,
    });
  });
  return [...merged.values()];
}

/** 把本机种子 JSON 转成运行时结构；字段缺失或时间非法时按缺省处理。 */
export function normalizeBundledCodes(raw: unknown): RedeemCode[] {
  const list = Array.isArray(raw) ? raw : [];
  const parse = (value: unknown): number | undefined => {
    if (typeof value === 'number' && Number.isFinite(value)) return value;
    if (typeof value !== 'string' || !value.trim()) return undefined;
    const ms = Date.parse(value);
    return Number.isFinite(ms) ? ms : undefined;
  };
  return list
    .map((entry): RedeemCode | null => {
      const item = asObject(entry);
      const code = firstText(item.code);
      if (!code) return null;
      const rewards = Array.isArray(item.rewards)
        ? item.rewards.map((reward) => firstText(reward)).filter((reward): reward is string => Boolean(reward))
        : [];
      return {
        code,
        rewards,
        startAt: parse(item.startAt),
        endAt: parse(item.endAt),
        publishedAt: parse(item.publishedAt),
        confidence: item.confidence === 'official' ? 'official' : 'media',
        sourceTitle: firstText(item.sourceTitle),
        sourceUrl: firstText(item.sourceUrl),
        announcementId: firstText(item.announcementId),
        note: firstText(item.note),
      };
    })
    .filter((item): item is RedeemCode => item !== null);
}

/** 内置种子数据（官方公告 + 公开渠道整理），断网时也能看。 */
export const bundledRedeemCodes: RedeemCode[] = normalizeBundledCodes(bundledCodes);

function pad(value: number): string {
  return String(value).padStart(2, '0');
}

/** 截止时刻：正好落在 0 点时按官方习惯写成前一天的 24:00（如「11月4日24:00」）。 */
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
  return '官方未标注截止时间';
}

/** 截止倒计时文案；已过期返回空串。 */
export function redeemCountdown(code: RedeemCode, now = Date.now()): string {
  if (code.endAt === undefined) return '';
  const remaining = code.endAt - now;
  if (remaining <= 0) return '';
  return formatCountdown(remaining);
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
      || code.rewards.some((reward) => reward.toLowerCase().includes(text))
      || (code.sourceTitle ?? '').toLowerCase().includes(text);
  });
}
