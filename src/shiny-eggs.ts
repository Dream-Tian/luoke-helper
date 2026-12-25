import catalog from './data/shiny-eggs.json';

export type ShinyEgg = typeof catalog.eggs[number] & { premium?: boolean; special?: boolean };
export type EggCounts = Record<string, number>;
export type EggFilter = 'all' | 'missing' | 'collected';
export const shinyEggs: ShinyEgg[] = catalog.eggs;
export const eggSeasons = [1, 2, 3, 4, 5] as const;

/** 通行证异色蛋：赛季内排在前面。 */
export function isPremiumEgg(egg: ShinyEgg): boolean {
  return egg.premium === true;
}

/** 特殊组：火红尾、云梦豚、共创精灵等不按赛季归组的手动归属。 */
export const specialEggs: ShinyEgg[] = shinyEggs.filter((egg) => egg.special === true);

export function isSpecialEgg(id: string): boolean {
  return specialEggs.some((egg) => egg.id === id);
}

/** 展示顺序：通行证在前，其余保持图鉴原有顺序。 */
export function sortEggsForDisplay(eggs: ShinyEgg[]): ShinyEgg[] {
  return [...eggs].sort((a, b) => Number(isPremiumEgg(b)) - Number(isPremiumEgg(a)));
}

export function collectionStats(eggs: ShinyEgg[], counts: EggCounts) {
  const collected = eggs.filter((egg) => (counts[egg.id] ?? 0) > 0).length;
  return { total: eggs.length, collected, missing: eggs.length - collected,
    quantity: eggs.reduce((sum, egg) => sum + (counts[egg.id] ?? 0), 0) };
}

export function filterEggs(eggs: ShinyEgg[], counts: EggCounts, filter: EggFilter, query = '') {
  const keyword = query.trim().toLowerCase();
  return eggs.filter((egg) => (!keyword || `${egg.name} ${egg.form ?? ''}`.toLowerCase().includes(keyword))
    && (filter === 'all' || (filter === 'collected' ? (counts[egg.id] ?? 0) > 0 : !(counts[egg.id] > 0))));
}

type Storage = {
  getItemAsync: (key: string) => Promise<string | null>;
  setItemAsync: (key: string, value: string) => Promise<void>;
};

// Each season is a small independent value, avoiding large iOS Keychain payloads.
// Records belong to this device's manual checklist and are independent of game login.
export function eggCollectionKey(scope: string, season: number) {
  return `rocom.shiny-eggs.v1.s${season}${scope ? '.' + scope : ''}`;
}

export function createEggCollectionStore(storage: Storage, scope = '') {
  const key = (season: number) => eggCollectionKey(scope, season);
  return {
    async load(): Promise<EggCounts> {
      const blocks = await Promise.all(eggSeasons.map(async (season) => {
        const raw = await storage.getItemAsync(key(season));
        if (raw === null) return {};
        const block: unknown = JSON.parse(raw);
        if (!block || typeof block !== 'object' || Array.isArray(block)) throw new Error('收集记录格式异常');
        const result: EggCounts = {};
        for (const egg of shinyEggs.filter((egg) => egg.season === season)) {
          const count = (block as Record<string, unknown>)[egg.id];
          if (count === undefined) continue;
          if (typeof count !== 'number' || !Number.isSafeInteger(count) || count < 0) throw new Error('收集数量格式异常');
          if (count > 0) result[egg.id] = count;
        }
        return result;
      }));
      const counts: EggCounts = Object.assign({}, ...blocks);
      // Firetail used to live in the pending-season block. Move its saved count
      // before allowing edits, and clear the old value so zero stays zero later.
      const legacyRaw = await storage.getItemAsync(key(0));
      if (legacyRaw !== null) {
        const legacy: unknown = JSON.parse(legacyRaw);
        if (!legacy || typeof legacy !== 'object' || Array.isArray(legacy)) throw new Error('收集记录格式异常');
        const count = (legacy as Record<string, unknown>)['3744'];
        if (count !== undefined) {
          if (typeof count !== 'number' || !Number.isSafeInteger(count) || count < 0) throw new Error('收集数量格式异常');
          if (count > 0 && counts['3744'] === undefined) {
            counts['3744'] = count;
            const firstSeason = Object.fromEntries(shinyEggs.filter((egg) => egg.season === 1 && counts[egg.id] > 0)
              .map((egg) => [egg.id, counts[egg.id]]));
            await storage.setItemAsync(key(1), JSON.stringify(firstSeason));
          }
          await storage.setItemAsync(key(0), '{}');
        }
      }
      return counts;
    },
    async change(counts: EggCounts, id: string, delta: 1 | -1): Promise<EggCounts> {
      const egg = shinyEggs.find((egg) => egg.id === id);
      if (!egg) throw new Error('未找到这枚异色蛋');
      const count = Math.max(0, (counts[id] ?? 0) + delta);
      if (!Number.isSafeInteger(count)) throw new Error('数量已达到可记录的上限');
      const next = { ...counts };
      if (count === 0) delete next[id];
      else next[id] = count;
      const block = Object.fromEntries(shinyEggs.filter((item) => item.season === egg.season && next[item.id] > 0)
        .map((item) => [item.id, next[item.id]]));
      await storage.setItemAsync(key(egg.season), JSON.stringify(block));
      return next;
    },
    /** 导入用：用一份完整计数整体覆盖各赛季记录（忽略未知 id、过滤非法值），返回落盘后的计数。 */
    async replaceAll(counts: Record<string, unknown>): Promise<EggCounts> {
      const validIds = new Set(shinyEggs.map((egg) => egg.id));
      const next: EggCounts = {};
      for (const [id, rawCount] of Object.entries(counts ?? {})) {
        if (!validIds.has(id)) continue;
        const count = Number(rawCount);
        if (!Number.isSafeInteger(count) || count < 0) throw new Error('收集数量格式异常');
        if (count > 0) next[id] = count;
      }
      for (const season of eggSeasons) {
        const block = Object.fromEntries(shinyEggs
          .filter((egg) => egg.season === season && next[egg.id] > 0)
          .map((egg) => [egg.id, next[egg.id]]));
        await storage.setItemAsync(key(season), JSON.stringify(block));
      }
      await storage.setItemAsync(key(0), '{}');
      return next;
    },
  };
}
