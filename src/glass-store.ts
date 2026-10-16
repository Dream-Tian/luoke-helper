import { File, Paths } from 'expo-file-system';
import { glassCatalog } from './glass';

// 手动炫彩收藏：本地持久化的「精灵 → 色卡」记录，不再依赖账号背包接口。

export type GlassCardSelection =
  | { kind: 'common'; colorId: number; particleId: number }
  | { kind: 'hidden'; hiddenId: number };

/** 一条色卡 + 持有数量（同一精灵可重复登记同款色卡）。 */
export type GlassCardEntry = { card: GlassCardSelection; count: number };

export type GlassRecord = {
  id: string;
  name: string;
  /** 内部配置 id（pet_id），用于合并同精灵与生成图标回退地址。 */
  speciesId?: string;
  /** 图鉴编号（handbook_no）。 */
  handbookNo?: string;
  icon?: string;
  cards: GlassCardEntry[];
};

const FILE_NAME = 'glass-manual-records.json';

export function cardKey(card: GlassCardSelection): string {
  return card.kind === 'hidden' ? `h${card.hiddenId}` : `c${card.colorId}p${card.particleId}`;
}

export function describeCard(card: GlassCardSelection): string {
  if (card.kind === 'hidden') {
    const hidden = glassCatalog.hidden.find((entry) => entry.id === card.hiddenId);
    return hidden ? `${hidden.name}${hidden.resident ? ' · 常驻' : hidden.season ? ` · S${hidden.season}` : ''}` : `隐藏炫彩 #${card.hiddenId}`;
  }
  const color = glassCatalog.colors.find((entry) => entry.id === card.colorId);
  const particle = glassCatalog.particles.find((entry) => entry.id === card.particleId);
  return `${color?.name ?? `配色 #${card.colorId}`} · ${particle?.name ?? `粒子 #${card.particleId}`}`;
}

function parseCard(value: unknown): GlassCardSelection | undefined {
  const c = value && typeof value === 'object' ? value as Record<string, unknown> : {};
  const num = (v: unknown) => typeof v === 'number' && Number.isSafeInteger(v) ? v : undefined;
  if (c.kind === 'hidden') {
    return num(c.hiddenId) !== undefined ? { kind: 'hidden', hiddenId: c.hiddenId as number } : undefined;
  }
  if (num(c.colorId) !== undefined && num(c.particleId) !== undefined) {
    return { kind: 'common', colorId: c.colorId as number, particleId: c.particleId as number };
  }
  return undefined;
}

export function parseGlassRecords(raw: unknown): GlassRecord[] {
  if (!Array.isArray(raw)) return [];
  const records: GlassRecord[] = [];
  for (const item of raw) {
    const value = item && typeof item === 'object' ? item as Record<string, unknown> : {};
    const name = typeof value.name === 'string' && value.name.trim() ? value.name.trim() : '';
    const cards = Array.isArray(value.cards) ? value.cards : [];
    if (!name || !cards.length) continue;
    const entries: GlassCardEntry[] = [];
    for (const rawCard of cards) {
      const rc = rawCard && typeof rawCard === 'object' ? rawCard as Record<string, unknown> : {};
      // 新格式 { card, count }；旧格式直接是色卡选择（count 默认 1）。
      const selection = parseCard(rc.card !== undefined ? rc.card : rc);
      if (!selection) continue;
      const count = rc.card !== undefined && typeof rc.count === 'number' && Number.isSafeInteger(rc.count) && rc.count > 0
        ? rc.count
        : 1;
      const existing = entries.find((entry) => cardKey(entry.card) === cardKey(selection));
      if (existing) existing.count += count;
      else entries.push({ card: selection, count });
    }
    if (!entries.length) continue;
    records.push({
      id: typeof value.id === 'string' && value.id ? value.id : `${name}:${records.length}`,
      name,
      speciesId: typeof value.speciesId === 'string' && value.speciesId ? value.speciesId : undefined,
      handbookNo: typeof value.handbookNo === 'string' && value.handbookNo ? value.handbookNo : undefined,
      icon: typeof value.icon === 'string' && value.icon.startsWith('https://') ? value.icon : undefined,
      cards: entries,
    });
  }
  return records;
}

export async function loadGlassRecords(): Promise<GlassRecord[]> {
  try {
    const file = new File(Paths.document, FILE_NAME);
    if (!file.exists) return [];
    return parseGlassRecords(JSON.parse(await file.text()));
  } catch {
    return [];
  }
}

export function saveGlassRecords(records: GlassRecord[]): void {
  try {
    const file = new File(Paths.document, FILE_NAME);
    file.write(JSON.stringify(records));
  } catch {
    // 持久化失败时仅保留内存态，不打断使用。
  }
}

export function makeRecordId(): string {
  return `r${Date.now().toString(36)}${Math.floor(Math.random() * 1e6).toString(36)}`;
}

/** 合并写入：同精灵（按编号优先、其次同名）按色卡累加数量，避免重复行。 */
export function upsertRecord(records: GlassRecord[], next: Omit<GlassRecord, 'id'>): GlassRecord[] {
  const target = records.find((record) => (
    next.speciesId ? record.speciesId === next.speciesId : record.name === next.name
  ));
  if (!target) return [...records, { ...next, id: makeRecordId() }];
  const merged = target.cards.map((entry) => ({ ...entry }));
  for (const incoming of next.cards) {
    const found = merged.find((entry) => cardKey(entry.card) === cardKey(incoming.card));
    if (found) found.count += incoming.count;
    else merged.push({ card: incoming.card, count: incoming.count });
  }
  return records.map((record) => record === target ? { ...record, cards: merged } : record);
}

/** 编辑态：用新的色卡列表整体替换该精灵的色卡（数量为 0 的丢弃；全部清空则该记录删除）。 */
export function setRecordCards(records: GlassRecord[], recordId: string, cards: GlassCardEntry[]): GlassRecord[] {
  const clean = cards.filter((entry) => entry.count > 0);
  return records
    .map((record) => record.id === recordId ? { ...record, cards: clean } : record)
    .filter((record) => record.cards.length > 0);
}

export type PetSearchItem = { petId: string; name: string; handbookNo?: string; icon?: string };

/** 图鉴名称搜索（仅 API Key，免登录）。失败时返回空列表。 */
export async function searchPets(keyword: string, apiKey: string): Promise<PetSearchItem[]> {
  const query = keyword.trim();
  if (!query) return [];
  const url = `https://wegame.shallow.ink/api/v1/games/rocom/wiki/pets?q=${encodeURIComponent(query)}`;
  const response = await fetch(url, { headers: { Accept: 'application/json', 'X-API-Key': apiKey } });
  if (!response.ok) throw new Error(`搜索失败（${response.status}）`);
  const payload = await response.json() as { code?: number; data?: { items?: Record<string, unknown>[] } };
  const items = payload.data?.items ?? [];
  return items
    .map((item) => {
      const handbook = typeof item.handbook_no === 'number' && Number.isSafeInteger(item.handbook_no) && item.handbook_no > 0
        ? String(item.handbook_no)
        : undefined;
      return {
        petId: String(item.pet_id ?? ''),
        name: typeof item.name === 'string' ? item.name : '',
        handbookNo: handbook,
        icon: typeof item.small_icon === 'string' && item.small_icon.startsWith('https://') ? item.small_icon : undefined,
      };
    })
    .filter((item) => item.petId && item.name)
    .slice(0, 8);
}
