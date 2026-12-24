// 异色蛋抓包快照：把 pcap 解析得到的「当前背包里的异色蛋 + 获得时间」交给 App。
// 纯数据逻辑，不碰存储，便于测试直接加载。
//
// 快照里的时间字段是 Unix 秒；时间线的 at 是毫秒。
// 「覆盖」按快照重建收集数量与时间线；「更新」只补当前记录与快照之间的差异：
// 增加的蛋用快照里的获得时间，减少的蛋用更新当天的日期（now）。

import { EggCounts, shinyEggs, ShinyEgg } from './shiny-eggs';
import {
  createShinyEggTimelineEntry,
  SHINY_EGG_TIMELINE_LIMIT,
  ShinyEggTimelineEntry,
} from './shiny-egg-timeline';

export const SHINY_EGG_SNAPSHOT_KIND = 'rocom-shiny-egg-snapshot';
export const SHINY_EGG_SNAPSHOT_VERSION = 1;

/** `times` 是每颗蛋进入背包的时间（Unix 秒）；同一种有多颗就有多个时间。 */
export type ShinyEggSnapshotEgg = { eggId: string; times: number[] };

export type ShinyEggSnapshot = {
  kind: typeof SHINY_EGG_SNAPSHOT_KIND;
  version: typeof SHINY_EGG_SNAPSHOT_VERSION;
  uid: string;
  name?: string;
  capturedAt: number;
  eggs: ShinyEggSnapshotEgg[];
};

export type ShinyEggSnapshotApplyMode = 'replace' | 'update';

export type ShinyEggSnapshotChange = {
  eggId: string;
  eggName: string;
  season: number;
  before: number;
  after: number;
  added: number;
  removed: number;
};

export type ShinyEggSnapshotPlan = {
  mode: ShinyEggSnapshotApplyMode;
  counts: EggCounts;
  timeline: ShinyEggTimelineEntry[];
  changes: ShinyEggSnapshotChange[];
  added: number;
  removed: number;
  newEntries: ShinyEggTimelineEntry[];
};

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : null;
}

function positiveTime(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isSafeInteger(value) && value > 0 ? value : undefined;
}

/** 校验并解析一段快照 JSON；错误信息可以直接显示给用户。 */
export function parseShinyEggSnapshot(text: string): ShinyEggSnapshot {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new Error('快照不是有效的 JSON。');
  }
  const root = asRecord(raw);
  if (!root) throw new Error('快照格式不正确。');
  if (root.kind !== SHINY_EGG_SNAPSHOT_KIND) throw new Error('这不是异色蛋抓包快照。');
  if (root.version !== SHINY_EGG_SNAPSHOT_VERSION) throw new Error('快照版本不支持，请更新应用或重新生成快照。');
  const uidText = typeof root.uid === 'number' ? String(root.uid) : root.uid;
  const uid = typeof uidText === 'string' ? uidText.trim() : '';
  if (!/^\d{5,20}$/.test(uid)) throw new Error('快照缺少有效的玩家 UID。');
  const name = typeof root.name === 'string' && root.name.trim() ? root.name.trim().slice(0, 50) : undefined;
  const capturedAt = positiveTime(root.capturedAt);
  if (capturedAt === undefined) throw new Error('快照缺少抓包时间。');
  if (!Array.isArray(root.eggs)) throw new Error('快照缺少异色蛋列表。');

  const known = new Map(shinyEggs.map((egg) => [egg.id, egg]));
  const grouped = new Map<string, number[]>();
  for (const item of root.eggs) {
    const record = asRecord(item);
    if (!record) throw new Error('快照里的异色蛋格式不正确。');
    const eggText = typeof record.eggId === 'number' ? String(record.eggId) : record.eggId;
    const eggId = typeof eggText === 'string' ? eggText.trim() : '';
    const egg = known.get(eggId);
    if (!egg) throw new Error(`快照包含当前图鉴不认识的异色蛋：${eggId || '未知'}。`);
    if (!Array.isArray(record.times) || record.times.length === 0) throw new Error(`${egg.name} 缺少获得时间。`);
    const times = record.times.map((value) => {
      const time = positiveTime(value);
      if (time === undefined) throw new Error(`${egg.name} 的获得时间格式不正确。`);
      return time;
    });
    const list = grouped.get(eggId) ?? [];
    list.push(...times);
    grouped.set(eggId, list);
  }

  return {
    kind: SHINY_EGG_SNAPSHOT_KIND,
    version: SHINY_EGG_SNAPSHOT_VERSION,
    uid,
    name,
    capturedAt,
    eggs: [...grouped.entries()]
      .map(([eggId, times]) => ({ eggId, times: [...times].sort((a, b) => a - b) }))
      .sort((a, b) => a.times[0] - b.times[0] || a.eggId.localeCompare(b.eggId)),
  };
}

export function snapshotEggCounts(snapshot: ShinyEggSnapshot): EggCounts {
  const counts: EggCounts = {};
  for (const item of snapshot.eggs) {
    if (item.times.length > 0) counts[item.eggId] = (counts[item.eggId] ?? 0) + item.times.length;
  }
  return counts;
}

function eggMeta(eggId: string): ShinyEgg {
  const egg = shinyEggs.find((item) => item.id === eggId);
  if (!egg) throw new Error(`当前图鉴不认识的异色蛋：${eggId}`);
  return egg;
}

function snapshotEntry(egg: ShinyEgg, at: number, delta: 1 | -1, countAfter: number): ShinyEggTimelineEntry {
  return createShinyEggTimelineEntry({
    eggId: egg.id,
    eggName: egg.name,
    form: egg.form ?? undefined,
    season: egg.season,
    delta,
    countAfter,
  }, at);
}

function sortedTimeline(entries: ShinyEggTimelineEntry[]): ShinyEggTimelineEntry[] {
  return [...entries].sort((a, b) => b.at - a.at || b.countAfter - a.countAfter);
}

function changesBetween(before: EggCounts, after: EggCounts): ShinyEggSnapshotChange[] {
  const ids = new Set([...Object.keys(before), ...Object.keys(after)]);
  const changes: ShinyEggSnapshotChange[] = [];
  for (const eggId of ids) {
    const from = before[eggId] ?? 0;
    const to = after[eggId] ?? 0;
    if (from === to) continue;
    const egg = eggMeta(eggId);
    changes.push({
      eggId,
      eggName: egg.name,
      season: egg.season,
      before: from,
      after: to,
      added: Math.max(0, to - from),
      removed: Math.max(0, from - to),
    });
  }
  return changes;
}

/**
 * 计算一次快照应用后的收集数量、时间线与差异摘要。
 *
 * - replace：按快照重建数量与时间线，之前的记录全部被覆盖。
 * - update：只把当前记录 → 快照的差异写进时间线。多出来的蛋用快照里的获得时间；
 *   少掉的蛋没有可靠的消失时间，统一记为 `now`（更新日期）。
 */
export function planShinyEggSnapshot(
  snapshot: ShinyEggSnapshot,
  currentCounts: EggCounts,
  currentTimeline: ShinyEggTimelineEntry[],
  mode: ShinyEggSnapshotApplyMode,
  now = Date.now(),
): ShinyEggSnapshotPlan {
  const after = snapshotEggCounts(snapshot);
  const timesByEgg = new Map(snapshot.eggs.map((item) => [item.eggId, item.times]));
  const newEntries: ShinyEggTimelineEntry[] = [];

  if (mode === 'replace') {
    for (const item of snapshot.eggs) {
      const egg = eggMeta(item.eggId);
      item.times.forEach((seconds, index) => {
        newEntries.push(snapshotEntry(egg, seconds * 1000, 1, index + 1));
      });
    }
  } else {
    const ids = new Set([...Object.keys(currentCounts), ...Object.keys(after)]);
    for (const eggId of ids) {
      const egg = eggMeta(eggId);
      const from = currentCounts[eggId] ?? 0;
      const to = after[eggId] ?? 0;
      if (to > from) {
        const times = timesByEgg.get(eggId) ?? [];
        for (let index = 0; index < to - from; index += 1) {
          // 取快照里最新的几次获得时间：更早的那些视为之前已经记过了。
          const time = times[times.length - (to - from) + index];
          newEntries.push(snapshotEntry(egg, time * 1000, 1, from + index + 1));
        }
      } else if (to < from) {
        for (let index = 0; index < from - to; index += 1) {
          // 同一轮多个 -1 用 now 的毫秒偏移区分顺序；显示仍然只到日期。
          newEntries.push(snapshotEntry(egg, now + index, -1, from - index - 1));
        }
      }
    }
  }

  const merged = mode === 'replace' ? newEntries : [...currentTimeline, ...newEntries];
  const timeline = sortedTimeline(merged).slice(0, SHINY_EGG_TIMELINE_LIMIT);
  const changes = changesBetween(currentCounts, after);
  return {
    mode,
    counts: after,
    timeline,
    changes,
    added: changes.reduce((sum, change) => sum + change.added, 0),
    removed: changes.reduce((sum, change) => sum + change.removed, 0),
    newEntries,
  };
}
