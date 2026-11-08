// 异色蛋收集时间线：记录每次手动 +1 / -1 的时间、精灵与变动后数量。
// 纯数据逻辑，文件读写由 shiny-egg-timeline-storage.ts 负责，便于单测。

import { eggSeasons } from './shiny-eggs';

export const SHINY_EGG_TIMELINE_VERSION = 1;
export const SHINY_EGG_TIMELINE_LIMIT = 300;

// 赛季上限跟随收集图鉴，新增赛季时不需要再改这里。
const MAX_SEASON = eggSeasons[eggSeasons.length - 1];

export type ShinyEggTimelineEntry = {
  id: string;
  at: number;
  eggId: string;
  eggName: string;
  form?: string;
  season: number;
  delta: 1 | -1;
  countAfter: number;
};

export type ShinyEggTimelineInput = Omit<ShinyEggTimelineEntry, 'id' | 'at'> & { at?: number };

export type ShinyEggTimelineDay = {
  key: string;
  label: string;
  entries: ShinyEggTimelineEntry[];
};

const WEEKDAYS = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];

function pad(value: number): string {
  return String(value).padStart(2, '0');
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : null;
}

function finite(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined;
}

function text(value: unknown, maxLength = 100): string | undefined {
  return typeof value === 'string' ? value.slice(0, maxLength) : undefined;
}

export function createShinyEggTimelineEntry(input: ShinyEggTimelineInput, at = Date.now()): ShinyEggTimelineEntry {
  return {
    id: `${at.toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
    at,
    eggId: input.eggId,
    eggName: input.eggName,
    form: input.form,
    season: input.season,
    delta: input.delta,
    countAfter: input.countAfter,
  };
}

/** 新记录置顶，超过上限时丢弃最旧的记录。 */
export function addShinyEggTimelineEntry(entries: ShinyEggTimelineEntry[], input: ShinyEggTimelineInput): ShinyEggTimelineEntry[] {
  return [createShinyEggTimelineEntry(input, input.at ?? Date.now()), ...entries].slice(0, SHINY_EGG_TIMELINE_LIMIT);
}

export function formatShinyEggTimelineTime(at: number): string {
  const date = new Date(at);
  if (Number.isNaN(date.getTime())) return '';
  return `${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/** 时间线按天分组时使用的标题：今天 / 昨天 / 10月16日 · 周五。 */
export function formatShinyEggTimelineDay(at: number, now = Date.now()): string {
  const date = new Date(at);
  const current = new Date(now);
  if (Number.isNaN(date.getTime())) return '';
  const dayStart = (value: Date) => new Date(value.getFullYear(), value.getMonth(), value.getDate()).getTime();
  const days = Math.round((dayStart(current) - dayStart(date)) / 86400000);
  const dateLabel = `${date.getMonth() + 1}月${date.getDate()}日`;
  const weekday = WEEKDAYS[date.getDay()];
  if (days <= 0) return `今天 · ${dateLabel}`;
  if (days === 1) return `昨天 · ${dateLabel}`;
  if (date.getFullYear() === current.getFullYear()) return `${dateLabel} · ${weekday}`;
  return `${date.getFullYear()}年${dateLabel} · ${weekday}`;
}

function dayKey(at: number): string {
  const date = new Date(at);
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** 按本地日期把已按时间倒序的条目分组，供时间线页渲染。 */
export function groupShinyEggTimelineByDay(entries: ShinyEggTimelineEntry[], now = Date.now()): ShinyEggTimelineDay[] {
  const groups: ShinyEggTimelineDay[] = [];
  for (const entry of entries) {
    const key = dayKey(entry.at);
    let group = groups[groups.length - 1];
    if (!group || group.key !== key) {
      group = { key, label: formatShinyEggTimelineDay(entry.at, now), entries: [] };
      groups.push(group);
    }
    group.entries.push(entry);
  }
  return groups;
}

function parseEntry(raw: unknown): ShinyEggTimelineEntry | null {
  const value = asRecord(raw);
  if (!value) return null;
  const id = text(value.id, 80);
  const at = finite(value.at);
  const eggId = text(value.eggId, 40);
  const eggName = text(value.eggName, 100);
  const season = finite(value.season);
  const countAfter = finite(value.countAfter);
  if (!id || at === undefined || at <= 0 || !eggId || !eggName) return null;
  if (season === undefined || !Number.isInteger(season) || season < 1 || season > MAX_SEASON) return null;
  if (value.delta !== 1 && value.delta !== -1) return null;
  if (countAfter === undefined || !Number.isSafeInteger(countAfter) || countAfter < 0) return null;
  return {
    id,
    at,
    eggId,
    eggName,
    form: text(value.form, 100),
    season,
    delta: value.delta,
    countAfter,
  };
}

/** 读取落盘数据；损坏的行跳过，坏文件按空时间线处理，不影响收集数量。 */
export function parseShinyEggTimeline(raw: string | null): ShinyEggTimelineEntry[] {
  if (!raw || !raw.trim()) return [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return [];
  }
  const root = asRecord(parsed);
  if (!root || !Array.isArray(root.entries)) return [];
  const entries: ShinyEggTimelineEntry[] = [];
  const seen = new Set<string>();
  for (const item of root.entries) {
    const entry = parseEntry(item);
    if (!entry || seen.has(entry.id)) continue;
    seen.add(entry.id);
    entries.push(entry);
    if (entries.length >= SHINY_EGG_TIMELINE_LIMIT) break;
  }
  return entries.sort((a, b) => b.at - a.at);
}

export function serializeShinyEggTimeline(entries: ShinyEggTimelineEntry[]): string {
  return JSON.stringify({
    version: SHINY_EGG_TIMELINE_VERSION,
    entries: entries.slice(0, SHINY_EGG_TIMELINE_LIMIT),
  });
}

/**
 * 时间线左右随机分布：按条目 id 做稳定散列，避免每次渲染/滚动时卡片左右跳动。
 * 左右数量不强制相等，允许连续多条落在同一侧。
 */
export function shinyEggTimelineSide(entry: Pick<ShinyEggTimelineEntry, 'id'>): 'left' | 'right' {
  let hash = 2166136261;
  for (let index = 0; index < entry.id.length; index += 1) {
    hash ^= entry.id.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0) % 2 === 0 ? 'left' : 'right';
}
