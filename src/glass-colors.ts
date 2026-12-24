import { glassCatalog, hiddenGlassGroup } from './glass';
import type { GlassCardSelection, GlassRecord } from './glass-store';
import { sortByHandbook } from './glass-order';

// 「色系统计」：按色卡的底色把 39 款常规配色和隐藏 / 赛季炫彩归到 8 个颜色族。
// 分类只看 color1（亮色 / 浅色那一层），例：亮X亮 - 蓝绿 → 蓝，亮X暗 - 浅红蓝 → 红。
// 这个归类只用于统计展示，不改变玻璃记录本身的 colorId / hiddenId。

function cardKey(card: GlassCardSelection): string {
  return card.kind === 'hidden' ? `h${card.hiddenId}` : `c${card.colorId}p${card.particleId}`;
}

export type GlassColorFamilyKey =
  | 'mono' | 'green' | 'blue' | 'cyan' | 'season' | 'purple' | 'orange' | 'red' | 'other';

export type GlassColorFamily = {
  key: GlassColorFamilyKey;
  label: string;
  /** 色签背景色 / 代表色 */
  color: string;
  /** 色签上的文字颜色 */
  ink: string;
  order: number;
};

export const glassColorFamilies: readonly GlassColorFamily[] = [
  { key: 'mono', label: '黑白', color: '#45505c', ink: '#ffffff', order: 0 },
  { key: 'green', label: '绿', color: '#83d256', ink: '#15330b', order: 1 },
  { key: 'blue', label: '蓝', color: '#3c32cf', ink: '#ffffff', order: 2 },
  { key: 'cyan', label: '青', color: '#3ed7d7', ink: '#083a3a', order: 3 },
  { key: 'season', label: '赛季', color: '#7556c8', ink: '#ffffff', order: 4 },
  { key: 'purple', label: '紫', color: '#b869ed', ink: '#ffffff', order: 5 },
  { key: 'orange', label: '橙', color: '#f9c924', ink: '#493706', order: 6 },
  { key: 'red', label: '红', color: '#e5576f', ink: '#ffffff', order: 7 },
  { key: 'other', label: '其他', color: '#8b949e', ink: '#ffffff', order: 8 },
];

const familyByKey = new Map(glassColorFamilies.map((family) => [family.key, family]));

export function glassColorFamily(key: GlassColorFamilyKey): GlassColorFamily {
  return familyByKey.get(key) ?? glassColorFamilies[glassColorFamilies.length - 1];
}

// color1（主色）→ 色族。值来自 src/data/glass-catalog.json 的 39 款配色。
const FAMILY_BY_COLOR1: Record<string, GlassColorFamilyKey> = {
  '#3c32cf': 'blue', '#bac8fb': 'blue',
  '#83d256': 'green', '#aedfae': 'green',
  '#3ed7d7': 'cyan', '#a8e5e5': 'cyan',
  '#b869ed': 'purple', '#dbbceb': 'purple',
  '#e5576f': 'red', '#fdcdd3': 'red',
  '#f1d397': 'orange', '#f9c924': 'orange',
};

const colorFamilyById = new Map<number, GlassColorFamilyKey>();
for (const color of glassCatalog.colors) {
  colorFamilyById.set(color.id, FAMILY_BY_COLOR1[color.color1.toLowerCase()] ?? 'other');
}

/** 一张色卡属于哪个颜色族：隐藏 / 赛季按 hidden 分组，常规按 color1 色系。 */
export function glassColorFamilyOfCard(card: GlassCardSelection): GlassColorFamilyKey {
  if (card.kind === 'hidden') {
    const group = hiddenGlassGroup(card.hiddenId);
    return group === 'season' ? 'season' : group === 'resident' ? 'mono' : 'other';
  }
  return colorFamilyById.get(card.colorId) ?? 'other';
}

export type GlassColorItem = {
  key: string;
  recordId: string;
  speciesId?: string;
  name: string;
  icon?: string;
  handbookNo?: string;
  card: GlassCardSelection;
  count: number;
};

export type GlassColorBucket = {
  family: GlassColorFamily;
  items: GlassColorItem[];
  /** 色卡张数（按记录里的 count 累加）。 */
  cardCount: number;
  /** 不同精灵数（同一只精灵的多张同色卡只算一次）。 */
  speciesCount: number;
};

/** 把炫彩记录按颜色族分桶；桶和桶内的精灵按图鉴顺序排列，空桶不返回。 */
export function buildGlassColorBuckets(records: readonly GlassRecord[]): GlassColorBucket[] {
  const grouped = new Map<GlassColorFamilyKey, {
    items: GlassColorItem[]; species: Set<string>; cardCount: number;
  }>();
  for (const record of sortByHandbook(records)) {
    for (const entry of record.cards) {
      if (entry.count <= 0) continue;
      const key = glassColorFamilyOfCard(entry.card);
      let group = grouped.get(key);
      if (!group) {
        group = { items: [], species: new Set(), cardCount: 0 };
        grouped.set(key, group);
      }
      group.items.push({
        key: `${record.id}:${cardKey(entry.card)}`,
        recordId: record.id,
        speciesId: record.speciesId,
        name: record.name,
        icon: record.icon,
        handbookNo: record.handbookNo,
        card: entry.card,
        count: entry.count,
      });
      group.species.add(record.id);
      group.cardCount += entry.count;
    }
  }
  return glassColorFamilies
    .filter((family) => grouped.has(family.key))
    .map((family) => {
      const group = grouped.get(family.key)!;
      return {
        family,
        items: group.items,
        cardCount: group.cardCount,
        speciesCount: group.species.size,
      };
    });
}

/** 总色卡张数 / 精灵种类数（用于页头摘要）。 */
export function glassColorTotals(records: readonly GlassRecord[]): { cardCount: number; speciesCount: number } {
  let cardCount = 0;
  const species = new Set<string>();
  for (const record of records) {
    species.add(record.id);
    for (const entry of record.cards) if (entry.count > 0) cardCount += entry.count;
  }
  return { cardCount, speciesCount: species.size };
}
