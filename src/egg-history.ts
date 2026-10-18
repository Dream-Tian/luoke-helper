import type { EggMatch, EggPoolFilter, EggSizeResult } from './rocom';

// 查蛋历史：本机保存最近若干次成功查询的完整结果。
// 只依赖纯数据，读写文件由 egg-history-storage.ts 负责，方便单测。

export const EGG_HISTORY_VERSION = 1;
export const EGG_HISTORY_LIMIT = 50;

export type EggHistoryEntry = {
  id: string;
  createdAt: number;
  result: EggSizeResult;
};

const POOL_FILTERS: EggPoolFilter[] = ['all', 'normal', 'same_ride', 'magic'];

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : null;
}

function finite(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined;
}

function text(value: unknown, maxLength = 300): string | undefined {
  return typeof value === 'string' ? value.slice(0, maxLength) : undefined;
}

function validPool(value: unknown): value is EggPoolFilter {
  return POOL_FILTERS.includes(value as EggPoolFilter);
}

/** 同尺寸、同筛选的重复查询只保留最新一条。 */
export function eggHistoryKey(result: Pick<EggSizeResult, 'heightMeters' | 'weightKg' | 'poolFilter'>): string {
  return `${result.poolFilter}:${result.heightMeters}:${result.weightKg}`;
}

function snapshotResult(result: EggSizeResult): EggSizeResult {
  return {
    heightMeters: result.heightMeters,
    weightKg: result.weightKg,
    poolFilter: result.poolFilter,
    matches: result.matches.map((match) => ({ ...match })),
    sourceLabel: result.sourceLabel,
    notice: result.notice,
    catalogCount: result.catalogCount,
  };
}

export function createEggHistoryEntry(result: EggSizeResult, now = Date.now()): EggHistoryEntry {
  return {
    id: `${now.toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
    createdAt: now,
    result: snapshotResult(result),
  };
}

/** 新记录置顶；相同查询去重；超过上限时丢弃最旧的记录。 */
export function addEggHistoryEntry(entries: EggHistoryEntry[], result: EggSizeResult, now = Date.now()): EggHistoryEntry[] {
  const key = eggHistoryKey(result);
  return [
    createEggHistoryEntry(result, now),
    ...entries.filter((entry) => eggHistoryKey(entry.result) !== key),
  ].slice(0, EGG_HISTORY_LIMIT);
}

export function removeEggHistoryEntry(entries: EggHistoryEntry[], id: string): EggHistoryEntry[] {
  return entries.filter((entry) => entry.id !== id);
}

function pad(value: number): string {
  return String(value).padStart(2, '0');
}

/** 历史列表时间：今天／昨天只显示时分，更早显示日期。 */
export function formatEggHistoryTime(createdAt: number, now = Date.now()): string {
  const date = new Date(createdAt);
  const current = new Date(now);
  if (Number.isNaN(date.getTime())) return '';
  const dayStart = (value: Date) => new Date(value.getFullYear(), value.getMonth(), value.getDate()).getTime();
  const days = Math.round((dayStart(current) - dayStart(date)) / 86400000);
  const time = `${pad(date.getHours())}:${pad(date.getMinutes())}`;
  if (days <= 0) return `今天 ${time}`;
  if (days === 1) return `昨天 ${time}`;
  if (date.getFullYear() === current.getFullYear()) return `${date.getMonth() + 1}月${date.getDate()}日 ${time}`;
  return `${date.getFullYear()}年${date.getMonth() + 1}月${date.getDate()}日 ${time}`;
}

function parseMatch(raw: unknown): EggMatch | null {
  const value = asRecord(raw);
  if (!value) return null;
  const id = text(value.id, 40);
  const eggConfId = text(value.eggConfId, 40);
  const name = text(value.name, 100);
  if (!id || !eggConfId || !name) return null;
  if (typeof value.boundaryMatch !== 'boolean' || typeof value.hasRideTalent !== 'boolean') return null;
  const percent = finite(value.matchPercent);
  return {
    id,
    eggConfId,
    name,
    formLabel: text(value.formLabel, 100),
    image: text(value.image, 2000),
    typeLabel: text(value.typeLabel, 100),
    eggGroupLabel: text(value.eggGroupLabel, 200),
    heightLabel: text(value.heightLabel, 60),
    weightLabel: text(value.weightLabel, 60),
    bodyHeightLabel: text(value.bodyHeightLabel, 60),
    bodyWeightLabel: text(value.bodyWeightLabel, 60),
    boundaryMatch: value.boundaryMatch,
    handbookNo: text(value.handbookNo, 40),
    hasRideTalent: value.hasRideTalent,
    sizeHint: value.sizeHint === '大块头' || value.sizeHint === '小不点' ? value.sizeHint : undefined,
    matchPercent: percent !== undefined && percent >= 0 && percent <= 100 ? percent : undefined,
    matchLabel: text(value.matchLabel, 40),
  };
}

function parseResult(raw: unknown): EggSizeResult | null {
  const value = asRecord(raw);
  if (!value) return null;
  const heightMeters = finite(value.heightMeters);
  const weightKg = finite(value.weightKg);
  if (heightMeters === undefined || heightMeters <= 0 || heightMeters > 100) return null;
  if (weightKg === undefined || weightKg <= 0 || weightKg > 100000) return null;
  if (!validPool(value.poolFilter)) return null;
  if (!Array.isArray(value.matches) || value.matches.length > 500) return null;
  const matches: EggMatch[] = [];
  for (const item of value.matches) {
    const match = parseMatch(item);
    if (!match) return null;
    matches.push(match);
  }
  const catalogCount = finite(value.catalogCount);
  return {
    heightMeters,
    weightKg,
    poolFilter: value.poolFilter,
    matches,
    sourceLabel: text(value.sourceLabel, 200) ?? '',
    notice: text(value.notice, 1000) ?? '',
    catalogCount: catalogCount !== undefined && catalogCount >= 0 ? Math.floor(catalogCount) : matches.length,
  };
}

function parseEntry(raw: unknown): EggHistoryEntry | null {
  const value = asRecord(raw);
  if (!value) return null;
  const id = text(value.id, 80);
  const createdAt = finite(value.createdAt);
  if (!id || createdAt === undefined || createdAt <= 0) return null;
  const result = parseResult(value.result);
  return result ? { id, createdAt, result } : null;
}

/** 读取落盘数据；损坏的行会被跳过，坏文件按空历史处理，不影响应用启动。 */
export function parseEggHistory(raw: string | null): EggHistoryEntry[] {
  if (!raw || !raw.trim()) return [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return [];
  }
  const root = asRecord(parsed);
  if (!root || !Array.isArray(root.entries)) return [];
  const entries: EggHistoryEntry[] = [];
  const seen = new Set<string>();
  for (const item of root.entries) {
    const entry = parseEntry(item);
    if (!entry || seen.has(entry.id)) continue;
    seen.add(entry.id);
    entries.push(entry);
    if (entries.length >= EGG_HISTORY_LIMIT) break;
  }
  return entries.sort((a, b) => b.createdAt - a.createdAt);
}

export function serializeEggHistory(entries: EggHistoryEntry[]): string {
  return JSON.stringify({
    version: EGG_HISTORY_VERSION,
    entries: entries.slice(0, EGG_HISTORY_LIMIT),
  });
}
