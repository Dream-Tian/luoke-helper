import type { MerchantGood } from './rocom';

/**
 * 远行商人稀有商品提醒的纯逻辑：匹配商品、生成文案、保存设置的规范化。
 * 通知本身由 Android 本地模块（modules/merchant-alert）发送。
 */

/** 需要提醒的商品关键词，按名称包含关系匹配（与首页高亮规则一致）。 */
export const WATCHED_MERCHANT_GOODS = ['棱镜球', '国王球', '祝福项坠', '炫彩蛋'] as const;

/** 商品名与关键词的对应：炫彩蛋在不同版本可能带后缀，只要同时出现「炫彩」和「蛋」即算命中。 */
function watchedKeyword(name: string): string | undefined {
  const direct = WATCHED_MERCHANT_GOODS.find((keyword) => name.includes(keyword));
  if (direct) return direct;
  if (name.includes('炫彩') && name.includes('蛋')) return '炫彩蛋';
  return undefined;
}

/** 设置页可选的提醒存续时间（分钟）。 */
export const ALERT_DURATIONS = [3, 5, 10, 30] as const;
export const DEFAULT_ALERT_DURATION = 5;
export const MIN_ALERT_DURATION = 1;
export const MAX_ALERT_DURATION = 60;

export type MerchantAlertSettings = {
  enabled: boolean;
  durationMinutes: number;
  /** 是否已经弹过系统通知权限对话框 */
  asked: boolean;
  /** 已经提醒过的「轮次 + 商品组合」，避免同一轮重复打扰 */
  lastSignature: string;
};

export type MerchantAlertMatch = {
  /** 命中的关键词（按 WATCHED_MERCHANT_GOODS 顺序） */
  keywords: string[];
  /** 商人实际在售的商品名称（去重后按出现顺序） */
  names: string[];
};

export const DEFAULT_ALERT_SETTINGS: MerchantAlertSettings = {
  enabled: true,
  durationMinutes: DEFAULT_ALERT_DURATION,
  asked: false,
  lastSignature: '',
};

export function clampAlertDuration(minutes: unknown): number {
  const value = typeof minutes === 'number' ? minutes : Number(minutes);
  if (!Number.isFinite(value)) return DEFAULT_ALERT_DURATION;
  return Math.min(MAX_ALERT_DURATION, Math.max(MIN_ALERT_DURATION, Math.round(value)));
}

/** 解析本机保存的设置；损坏或越界时回落到默认值，不影响提醒本身。 */
export function normalizeAlertSettings(raw: unknown): MerchantAlertSettings {
  let value: unknown = raw;
  if (typeof raw === 'string') {
    try {
      value = JSON.parse(raw);
    } catch {
      return { ...DEFAULT_ALERT_SETTINGS };
    }
  }
  if (!value || typeof value !== 'object' || Array.isArray(value)) return { ...DEFAULT_ALERT_SETTINGS };
  const record = value as Record<string, unknown>;
  return {
    enabled: typeof record.enabled === 'boolean' ? record.enabled : DEFAULT_ALERT_SETTINGS.enabled,
    durationMinutes: clampAlertDuration(record.durationMinutes),
    asked: typeof record.asked === 'boolean' ? record.asked : false,
    lastSignature: typeof record.lastSignature === 'string' ? record.lastSignature : '',
  };
}

export function matchWatchedGoods(goods: readonly Pick<MerchantGood, 'name'>[] | null | undefined): MerchantAlertMatch {
  const hits = new Set<string>();
  const names: string[] = [];
  for (const good of goods ?? []) {
    const name = typeof good?.name === 'string' ? good.name.trim() : '';
    if (!name) continue;
    const hit = watchedKeyword(name);
    if (!hit) continue;
    hits.add(hit);
    if (!names.includes(name)) names.push(name);
  }
  return { keywords: WATCHED_MERCHANT_GOODS.filter((keyword) => hits.has(keyword)), names };
}

/** 同一轮次里同一组商品只提醒一次；商品组合变化（新增稀有商品）时重新提醒。 */
export function alertSignature(periodStart: number, keywords: readonly string[]): string {
  if (!keywords.length) return '';
  return `${periodStart}:${[...keywords].sort().join('|')}`;
}

/** 通知正文的商品摘要：最多 3 个名称，更多时用「等 N 件」。 */
export function summarizeGoods(names: readonly string[], limit = 3): string {
  const unique: string[] = [];
  for (const name of names) {
    const trimmed = typeof name === 'string' ? name.trim() : '';
    if (trimmed && !unique.includes(trimmed)) unique.push(trimmed);
  }
  if (!unique.length) return '';
  const head = unique.slice(0, Math.max(1, limit)).join('、');
  return unique.length > limit ? `${head} 等 ${unique.length} 件` : head;
}

export type MerchantAlertGood = { name: string; price?: string | number; image?: string };

export type MerchantAlertPeriod = { round: number; start: number; end: number };

export type MerchantAlertContent = {
  /** 通知标题：Android 16 实时更新必须设置 contentTitle */
  title: string;
  /** 通知正文（折叠时显示） */
  text: string;
  /** 展开后的商品明细 */
  bigText: string;
  /** 流体云状态栏胶囊的短标签（ColorOS 胶囊宽度约 96dp，文本需很短） */
  chip: string;
  /** 标题右侧的小字：第几轮、时间段 */
  subText?: string;
  /** 商品图标，作为通知大图标 */
  largeIconUrl?: string;
  /** 强调色（按命中商品区分） */
  accent: string;
};

const ACCENTS: Record<string, string> = {
  棱镜球: '#3B82F6',
  国王球: '#D4A017',
  祝福项坠: '#A855F7',
  炫彩蛋: '#EC4899',
};

function clockOf(ms: number): string {
  const date = new Date(ms + 8 * 60 * 60 * 1000);
  return `${String(date.getUTCHours()).padStart(2, '0')}:${String(date.getUTCMinutes()).padStart(2, '0')}`;
}

function priceLine(good: MerchantAlertGood): string {
  if (good.price === undefined || good.price === '') return good.name;
  return `${good.name} · ${good.price}`;
}

/** 通知文案：标题、正文都带具体商品，展开行补充价格，胶囊用命中关键词。 */
export function alertContent(
  goods: readonly MerchantAlertGood[],
  durationMinutes: number,
  period?: MerchantAlertPeriod,
): MerchantAlertContent {
  const minutes = clampAlertDuration(durationMinutes);
  const unique: MerchantAlertGood[] = [];
  for (const good of goods) {
    const name = typeof good?.name === 'string' ? good.name.trim() : '';
    if (!name || unique.some((item) => item.name === name)) continue;
    unique.push({ ...good, name });
  }
  const names = unique.map((good) => good.name);
  const first = names[0] ?? '稀有商品';
  const keyword = watchedKeyword(first);
  const window = period ? `${clockOf(period.start)}–${clockOf(period.end)}` : '';
  const summary = summarizeGoods(names) || '稀有商品';
  return {
    title: period ? `远行商人 · 第 ${period.round} 轮` : '远行商人 · 稀有商品',
    text: period ? `${summary} · ${window}` : `${summary} · ${minutes} 分钟后自动收起`,
    bigText: (unique.length ? unique : [{ name: summary }]).map(priceLine).join('\n'),
    chip: keyword === '炫彩蛋' ? '炫彩蛋' : keyword ?? '稀有',
    subText: unique.length ? unique.map(priceLine).join(' · ') : undefined,
    largeIconUrl: unique.find((good) => typeof good.image === 'string' && good.image)?.image,
    accent: (keyword && ACCENTS[keyword]) || '#D4A017',
  };
}

export function alertDurationMs(durationMinutes: number): number {
  return clampAlertDuration(durationMinutes) * 60 * 1000;
}