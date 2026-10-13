// 公告与活动的纯展示逻辑：时间解析、状态判定、倒计时、HTML 转文本、返回体归一化。
// 这里不依赖 React Native，也不发请求，便于用 node 直接跑单测。

const SHANGHAI_OFFSET_MS = 8 * 60 * 60 * 1000;
const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

export type AnnouncementItem = {
  id: string;
  threadId: string;
  title: string;
  summary?: string;
  cover?: string;
  authorName?: string;
  authorAvatar?: string;
  /** 发布时间（毫秒时间戳，按东八区解析） */
  publishedAtMs?: number;
  /** 原始发布时间字符串，解析失败时用于兜底展示 */
  publishedRaw?: string;
  viewCount?: number;
  collectCount?: number;
  categoryId?: number;
  sticky: boolean;
};

export type AnnouncementMedia = { kind: 'video' | 'image'; url?: string; cover?: string };

export type AnnouncementDetail = AnnouncementItem & {
  paragraphs: string[];
  media: AnnouncementMedia[];
};

export type ActivityRewardKind = '精灵' | '道具' | '额外奖励';

export type ActivityReward = {
  kind: ActivityRewardKind;
  name: string;
  image?: string;
};

export type ActivityItem = {
  id: string;
  name: string;
  startAt?: number;
  endAt?: number;
  startDate?: string;
  description?: string;
  unlimited: boolean;
  rewards: ActivityReward[];
};

export type ActivityState = 'upcoming' | 'active' | 'ended' | 'unknown';

function asObject(value: unknown): Record<string, any> {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, any>)
    : {};
}

function asArray(value: unknown): Record<string, any>[] {
  return Array.isArray(value) ? value.filter((item) => item && typeof item === 'object') as Record<string, any>[] : [];
}

function firstText(...values: unknown[]): string | undefined {
  for (const value of values) {
    if (typeof value === 'string' && value.trim()) return value.trim();
    if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  }
  return undefined;
}

function finiteNumber(value: unknown): number | undefined {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim() && Number.isFinite(Number(value))) return Number(value);
  return undefined;
}

/**
 * RoCom 返回的字符串时间（如 `2026-10-08 19:00:00`）按东八区解释。
 * 数字视为秒级时间戳（上游 `published_at_ts` / `next_refresh_time` 都是秒）。
 */
export function parseServerTime(value: unknown): number | undefined {
  if (typeof value === 'number' && Number.isFinite(value)) {
    if (value <= 0) return undefined;
    return value < 1e11 ? Math.round(value * 1000) : Math.round(value);
  }
  if (typeof value !== 'string') return undefined;
  const text = value.trim();
  if (!text) return undefined;
  if (/^\d+$/.test(text)) {
    const numeric = Number(text);
    if (!Number.isFinite(numeric) || numeric <= 0) return undefined;
    return numeric < 1e11 ? numeric * 1000 : numeric;
  }
  const match = text.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:[ T](\d{1,2}):(\d{1,2})(?::(\d{1,2}))?)?/);
  if (!match) return undefined;
  const [, year, month, day, hour, minute, second] = match;
  const ms = Date.UTC(
    Number(year), Number(month) - 1, Number(day),
    Number(hour || 0) - 8, Number(minute || 0), Number(second || 0),
  );
  return Number.isFinite(ms) ? ms : undefined;
}

/** 把时间戳格式化成「3小时前」这类相对时间；超过 7 天回落到日期。 */
export function formatRelativeTime(ms: number | undefined, now = Date.now()): string {
  if (ms === undefined) return '';
  const diff = now - ms;
  if (diff < 0) return '刚刚';
  if (diff < MINUTE) return '刚刚';
  if (diff < HOUR) return `${Math.floor(diff / MINUTE)} 分钟前`;
  if (diff < DAY) return `${Math.floor(diff / HOUR)} 小时前`;
  if (diff < 7 * DAY) return `${Math.floor(diff / DAY)} 天前`;
  const date = new Date(ms + SHANGHAI_OFFSET_MS);
  return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`;
}

function pad(value: number): string {
  return String(value).padStart(2, '0');
}

/** 把毫秒时间戳格式化成东八区的 `MM-DD HH:mm`。 */
export function formatDateTime(ms: number | undefined, withYear = false): string {
  if (ms === undefined) return '';
  const date = new Date(ms + SHANGHAI_OFFSET_MS);
  const head = withYear ? `${date.getUTCFullYear()}-` : '';
  return `${head}${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())} ${pad(date.getUTCHours())}:${pad(date.getUTCMinutes())}`;
}

/** 倒计时文本：不足一天给 `HH:mm:ss`，否则给「2 天 3 小时」。 */
export function formatCountdown(remainingMs: number): string {
  const total = Math.max(0, Math.floor(remainingMs / 1000));
  if (total >= DAY / 1000) {
    const days = Math.floor(total / 86400);
    const hours = Math.floor((total % 86400) / 3600);
    return hours > 0 ? `${days} 天 ${hours} 小时` : `${days} 天`;
  }
  return `${pad(Math.floor(total / 3600))}:${pad(Math.floor((total % 3600) / 60))}:${pad(total % 60)}`;
}

/** 判定活动处于哪个阶段。上游只给起止时间，缺失时按「未知」处理。 */
export function activityState(startAt: number | undefined, endAt: number | undefined, now = Date.now()): ActivityState {
  if (startAt === undefined && endAt === undefined) return 'unknown';
  if (startAt !== undefined && now < startAt) return 'upcoming';
  if (endAt !== undefined && now >= endAt) return 'ended';
  return 'active';
}

export function activityStateLabel(state: ActivityState): string {
  return state === 'upcoming' ? '未开始' : state === 'active' ? '进行中' : state === 'ended' ? '已结束' : '时间待定';
}

const ENTITIES: Record<string, string> = {
  nbsp: ' ', amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", ldquo: '“', rdquo: '”', mdash: '—', hellip: '…',
};

function decodeEntities(text: string): string {
  return text.replace(/&(#x?[0-9a-fA-F]+|[a-zA-Z]+);/g, (whole, body: string) => {
    if (body.startsWith('#')) {
      const code = body[1] === 'x' || body[1] === 'X' ? parseInt(body.slice(2), 16) : parseInt(body.slice(1), 10);
      return Number.isFinite(code) && code > 0 ? String.fromCodePoint(code) : whole;
    }
    return ENTITIES[body.toLowerCase()] ?? whole;
  });
}

/** 公告正文是 HTML 片段，先转成纯文本段落数组，避免在 RN 里渲染 HTML。 */
export function htmlToParagraphs(html: unknown): string[] {
  if (typeof html !== 'string' || !html.trim()) return [];
  const withBreaks = html
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|li|h[1-6]|tr|section)>/gi, '\n')
    .replace(/<li[^>]*>/gi, '• ')
    .replace(/<[^>]+>/g, '');
  return decodeEntities(withBreaks)
    .split('\n')
    .map((line) => line.replace(/[ \t\u00a0]+/g, ' ').trim())
    .filter((line) => line.length > 0);
}

export function normalizeAnnouncement(raw: unknown): AnnouncementItem | null {
  const item = asObject(raw);
  const id = finiteNumber(item.id ?? item.thread_id);
  const title = firstText(item.title);
  if (id === undefined && !title) return null;
  const author = asObject(item.author);
  const publishedRaw = firstText(item.publishAt, item.published_at, item.createdAt);
  return {
    id: id === undefined ? '' : String(id),
    threadId: String(finiteNumber(item.thread_id) ?? id ?? ''),
    title: title || '未命名公告',
    summary: firstText(item.summary),
    cover: firstText(item.cover),
    authorName: firstText(author.nickname),
    authorAvatar: firstText(author.avatar),
    publishedAtMs: parseServerTime(item.published_at_ts ?? item.publishedAtTs) ?? parseServerTime(publishedRaw),
    publishedRaw,
    viewCount: finiteNumber(item.viewCount),
    collectCount: finiteNumber(item.collectCount),
    categoryId: finiteNumber(item.categoryID ?? item.category_id),
    sticky: item.isStick === 1 || item.isStick === true,
  };
}

export function normalizeAnnouncementList(data: unknown): { items: AnnouncementItem[]; hasMore: boolean; page: number } {
  const root = asObject(data);
  const source = Array.isArray(root.list) ? root.list : Array.isArray(root.items) ? root.items : [];
  const items = source.map(normalizeAnnouncement).filter((item): item is AnnouncementItem => item !== null);
  return {
    items,
    hasMore: root.has_more === true || root.hasMore === true,
    page: finiteNumber(root.page) ?? 1,
  };
}

function firstUrl(...values: unknown[]): string | undefined {
  for (const value of values) {
    if (Array.isArray(value)) {
      const nested = firstUrl(...value);
      if (nested) return nested;
      continue;
    }
    const text = firstText(value);
    if (text) return text;
  }
  return undefined;
}

function normalizeMedia(indexes: unknown): AnnouncementMedia[] {
  const media: AnnouncementMedia[] = [];
  for (const entry of asArray(indexes)) {
    const video = firstUrl(entry.videoUrl, entry.video);
    const cover = firstUrl(entry.videoCover, entry.cover);
    if (video || entry.type === 102) {
      media.push({ kind: 'video', url: video, cover });
      continue;
    }
    const image = firstUrl(entry.url, entry.image, entry.images);
    if (image) media.push({ kind: 'image', url: image });
  }
  return media;
}

export function normalizeAnnouncementDetail(data: unknown): AnnouncementDetail | null {
  const base = normalizeAnnouncement(data);
  if (!base) return null;
  const content = asObject(asObject(data).content);
  return {
    ...base,
    paragraphs: htmlToParagraphs(content.text ?? content.content ?? content.html),
    media: normalizeMedia(content.indexes),
  };
}

function normalizeRewards(activity: Record<string, any>): ActivityReward[] {
  const rewards: ActivityReward[] = [];
  const push = (kind: ActivityRewardKind, items: unknown, pick: (entry: Record<string, any>) => string | undefined) => {
    for (const entry of asArray(items)) {
      const name = firstText(entry.name, entry.title);
      if (!name) continue;
      rewards.push({ kind, name, image: pick(entry) });
    }
  };
  push('精灵', activity.get_pets, (entry) => firstText(entry.main_url, entry.icon_url, entry.icon));
  push('道具', activity.get_props, (entry) => firstText(entry.icon_url, entry.icon, entry.main_url));
  push('额外奖励', activity.get_extra_props, (entry) => firstText(entry.icon_url, entry.icon, entry.main_url));
  return rewards;
}

export function normalizeActivity(raw: unknown): ActivityItem | null {
  const item = asObject(raw);
  const name = firstText(item.name, item.title);
  const id = firstText(item._id, item.id);
  if (!name && !id) return null;
  return {
    id: id ?? name ?? '',
    name: name || '未命名活动',
    startAt: parseServerTime(item.start_time ?? item.startAt),
    endAt: parseServerTime(item.end_time ?? item.endAt),
    startDate: firstText(item.start_date),
    description: firstText(item.description),
    unlimited: item.is_unlimited === true,
    rewards: normalizeRewards(item),
  };
}

export function normalizeActivities(data: unknown): ActivityItem[] {
  const root = asObject(data);
  const source = Array.isArray(root.otherActivities)
    ? root.otherActivities
    : Array.isArray(root.activities) ? root.activities : [];
  return source
    .map(normalizeActivity)
    .filter((item): item is ActivityItem => item !== null)
    .sort((a, b) => {
      // 没有起止时间的常驻活动排在最后，其余按开始时间升序。
      if (a.startAt === undefined && b.startAt === undefined) return 0;
      if (a.startAt === undefined) return 1;
      if (b.startAt === undefined) return -1;
      return a.startAt - b.startAt;
    });
}
