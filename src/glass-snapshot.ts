// 炫彩抓包快照：把 pcap 中每只炫彩精灵的 glass_info 汇总成「精灵 → 色卡」记录，
// 用来整体覆盖本机的炫彩收藏（glass-manual-records.json）。
// 纯数据逻辑，文件读写由页面负责。

import { hiddenGlassGroup } from './glass';
import type { GlassCardEntry, GlassCardSelection, GlassRecord } from './glass-store';

export const GLASS_SNAPSHOT_KIND = 'rocom-glass-snapshot';
export const GLASS_SNAPSHOT_VERSION = 1;

export type GlassSnapshot = {
  kind: typeof GLASS_SNAPSHOT_KIND;
  version: typeof GLASS_SNAPSHOT_VERSION;
  uid: string;
  name?: string;
  capturedAt: number;
  records: GlassRecord[];
};

export type GlassSnapshotSummary = {
  speciesCount: number;
  cardCount: number;
  commonCount: number;
  seasonCount: number;
  hiddenCount: number;
  unknownCount: number;
};

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : null;
}

function positiveInteger(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isSafeInteger(value) && value > 0 ? value : undefined;
}

function cardKey(card: GlassCardSelection): string {
  return card.kind === 'hidden' ? `h${card.hiddenId}` : `c${card.colorId}p${card.particleId}`;
}

function parseCard(value: unknown): GlassCardSelection | null {
  const card = asRecord(value);
  if (!card) return null;
  if (card.kind === 'hidden') {
    const hiddenId = positiveInteger(card.hiddenId);
    return hiddenId === undefined ? null : { kind: 'hidden', hiddenId };
  }
  if (card.kind === undefined || card.kind === 'common') {
    const colorId = positiveInteger(card.colorId);
    const particleId = positiveInteger(card.particleId);
    return colorId === undefined || particleId === undefined ? null : { kind: 'common', colorId, particleId };
  }
  return null;
}

/** 校验并解析一段炫彩快照 JSON；错误信息可以直接显示给用户。 */
export function parseGlassSnapshot(text: string): GlassSnapshot {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new Error('快照不是有效的 JSON。');
  }
  const root = asRecord(raw);
  if (!root) throw new Error('快照格式不正确。');
  if (root.kind !== GLASS_SNAPSHOT_KIND) throw new Error('这不是炫彩抓包快照。');
  if (root.version !== GLASS_SNAPSHOT_VERSION) throw new Error('快照版本不支持，请更新应用或重新生成快照。');
  const uidText = typeof root.uid === 'number' ? String(root.uid) : root.uid;
  const uid = typeof uidText === 'string' ? uidText.trim() : '';
  if (!/^\d{5,20}$/.test(uid)) throw new Error('快照缺少有效的玩家 UID。');
  const name = typeof root.name === 'string' && root.name.trim() ? root.name.trim().slice(0, 50) : undefined;
  const capturedAt = positiveInteger(root.capturedAt);
  if (capturedAt === undefined) throw new Error('快照缺少抓包时间。');
  if (!Array.isArray(root.records)) throw new Error('快照缺少炫彩记录列表。');

  const records: GlassRecord[] = [];
  const ids = new Set<string>();
  for (const item of root.records) {
    const record = asRecord(item);
    if (!record) throw new Error('快照里的炫彩记录格式不正确。');
    const id = typeof record.id === 'string' ? record.id.trim() : '';
    const name = typeof record.name === 'string' ? record.name.trim() : '';
    if (!id || !name) throw new Error('炫彩记录缺少 id 或精灵名称。');
    if (ids.has(id)) throw new Error(`炫彩记录 id 重复：${id}`);
    ids.add(id);
    if (!Array.isArray(record.cards) || record.cards.length === 0) throw new Error(`${name} 缺少色卡。`);

    const merged = new Map<string, GlassCardEntry>();
    for (const rawEntry of record.cards) {
      const entry = asRecord(rawEntry);
      if (!entry) throw new Error(`${name} 的色卡格式不正确。`);
      const card = parseCard(entry.card);
      const count = positiveInteger(entry.count);
      if (!card) throw new Error(`${name} 的色卡缺少配色/粒子/隐藏炫彩编号。`);
      if (count === undefined) throw new Error(`${name} 的色卡数量不正确。`);
      const key = cardKey(card);
      const found = merged.get(key);
      if (found) found.count += count;
      else merged.set(key, { card, count });
    }

    const species = typeof record.speciesId === 'number' ? String(record.speciesId) : record.speciesId;
    const handbook = typeof record.handbookNo === 'number' ? String(record.handbookNo) : record.handbookNo;
    records.push({
      id,
      name: name.slice(0, 100),
      speciesId: typeof species === 'string' && species.trim() ? species.trim() : undefined,
      handbookNo: typeof handbook === 'string' && handbook.trim() ? handbook.trim() : undefined,
      icon: typeof record.icon === 'string' && record.icon.startsWith('https://') ? record.icon : undefined,
      cards: [...merged.values()],
    });
  }

  return {
    kind: GLASS_SNAPSHOT_KIND,
    version: GLASS_SNAPSHOT_VERSION,
    uid,
    name,
    capturedAt,
    records,
  };
}

export function summarizeGlassRecords(records: GlassRecord[]): GlassSnapshotSummary {
  let cardCount = 0;
  let commonCount = 0;
  let seasonCount = 0;
  let hiddenCount = 0;
  let unknownCount = 0;
  for (const record of records) {
    for (const entry of record.cards) {
      cardCount += entry.count;
      if (entry.card.kind === 'common') {
        commonCount += entry.count;
        continue;
      }
      const group = hiddenGlassGroup(entry.card.hiddenId);
      if (group === 'season') seasonCount += entry.count;
      else if (group === 'resident') hiddenCount += entry.count;
      else unknownCount += entry.count;
    }
  }
  return { speciesCount: records.length, cardCount, commonCount, seasonCount, hiddenCount, unknownCount };
}
