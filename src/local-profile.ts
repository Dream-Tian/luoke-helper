import petCatalog from './data/pet-catalog.json';
import type { PetDetail } from './rocom';

/** 每行对应一个持有个体。id 是物种或形态编号，同种精灵可重复。 */
export type LocalProfilePet = {
  id: string;
  name: string;
  level?: number;
  image?: string;
  mutation: number;
  handbookNo?: string;
};

/** 0x1344 背包页里与棱镜球相关的数量：普通棱镜球、分光水晶、各赛季款棱镜球。 */
export type LocalPrismBag = {
  normal: number;
  crystal: number;
  seasonal: Record<string, number>;
};

/** 家园有独立的记录时间。未进入本人的家园时，更新其他资料不会刷新这个时间。 */
export type LocalHomeSnapshot = {
  capturedAt: number;
  homeName?: string;
  pets: PetDetail[];
};

/** 合成 1 个普通棱镜球需要 1600 个分光水晶。 */
export const PRISM_CRYSTALS_PER_BALL = 1600;

/** 赛季款棱镜球的 item id 和简称；顺序用于「我的」页的展示顺序。 */
export const PRISM_BALL_SEASONS = [
  { itemId: 100288, name: '织梦棱镜球', label: '织梦' },
  { itemId: 100289, name: '狂欢棱镜球', label: '狂欢' },
  { itemId: 100291, name: '铅绘棱镜球', label: '铅绘' },
  { itemId: 100292, name: '月涌棱镜球', label: '月涌' },
  { itemId: 100293, name: '宝匣棱镜球', label: '宝匣' },
] as const;

/** 登录档案快照，时间戳均为秒。缺失的字段不表示零，图鉴总数由本地目录提供。 */
export type LocalProfile = {
  uid: string;
  name?: string;
  capturedAt: number;
  level?: number;
  worldLevel?: number;
  avatarId?: string;
  handbookCount?: number;
  handbookNos?: number[];
  handbookCapturedAt?: number;
  shiningCount?: number;
  glassCount?: number;
  petCount?: number;
  pets?: LocalProfilePet[];
  petsCapturedAt?: number;
  prismBag?: LocalPrismBag;
  prismBagCapturedAt?: number;
  home?: LocalHomeSnapshot;
};

/** mutation 是位标记：1 = 异色，8 = 炫彩（9 表示两者兼有），32 等其余标记保持原样。 */
export const PET_MUTATION_SHINING = 1;
export const PET_MUTATION_GLASS = 8;

export function isShiningPet(pet: LocalProfilePet): boolean {
  return (pet.mutation & PET_MUTATION_SHINING) !== 0;
}

export function isGlassPet(pet: LocalProfilePet): boolean {
  return (pet.mutation & PET_MUTATION_GLASS) !== 0;
}

type PetCatalogRow = { id: string; name: string; form: string | null; handbookNo: string | null; icon: string | null };
const catalogPets = (petCatalog as { pets: PetCatalogRow[] }).pets;
const catalogByHandbookNo = new Map<number, PetCatalogRow[]>();
for (const pet of catalogPets) {
  const no = Number(pet.handbookNo);
  if (!Number.isSafeInteger(no) || no <= 0) continue;
  const rows = catalogByHandbookNo.get(no) ?? [];
  rows.push(pet);
  catalogByHandbookNo.set(no, rows);
}

/** 本地图鉴总数：按图鉴编号去重后的数量。 */
export const HANDBOOK_TOTAL = catalogByHandbookNo.size;

/** 把图鉴编号（1、66、496…）对齐成目录里的三位编号（001、066、496）。 */
export function handbookKey(value: number | string): string {
  return String(value).padStart(3, '0');
}

/** 图鉴目录里同编号可能有多个形态；默认形态的名称不追加后缀。 */
function catalogDisplayName(pet: PetCatalogRow): string {
  return pet.form && pet.form !== '本来的样子' ? `${pet.name}（${pet.form}）` : pet.name;
}

export type LocalCollectionKind = 'handbook' | 'missing' | 'shining' | 'glass';

export type LocalCollectionRow = {
  key: string;
  name: string;
  image?: string;
  level?: number;
  handbookNo?: string;
};

function catalogRows(numbers: Set<number>): LocalCollectionRow[] {
  return [...numbers]
    .sort((a, b) => a - b)
    .flatMap((no) => (catalogByHandbookNo.get(no) ?? []).map((pet) => ({
      key: `${no}-${pet.id}`,
      name: catalogDisplayName(pet),
      image: pet.icon ?? undefined,
      handbookNo: handbookKey(no),
    })));
}

function petRows(profile: LocalProfile, kind: 'shining' | 'glass'): LocalCollectionRow[] {
  const filter = kind === 'shining' ? isShiningPet : isGlassPet;
  return (profile.pets ?? [])
    .map((pet, index) => ({ pet, index }))
    .filter(({ pet }) => filter(pet))
    .map(({ pet, index }) => ({
      key: `${kind}-${pet.id}-${index}`,
      name: pet.name,
      image: pet.image,
      level: pet.level,
      handbookNo: pet.handbookNo,
    }))
    .sort((a, b) => {
      const left = Number(a.handbookNo);
      const right = Number(b.handbookNo);
      const leftOk = Number.isFinite(left) && Number(a.handbookNo) > 0;
      const rightOk = Number.isFinite(right) && Number(b.handbookNo) > 0;
      if (leftOk && rightOk && left !== right) return left - right;
      if (leftOk !== rightOk) return leftOk ? -1 : 1;
      return a.name.localeCompare(b.name, 'zh-Hans-CN');
    });
}

/** 把本地档案整理成收藏页可用的明细行；没有图鉴明细时返回空数组。 */
export function localCollectionRows(profile: LocalProfile, kind: LocalCollectionKind): LocalCollectionRow[] {
  if (kind === 'shining' || kind === 'glass') return petRows(profile, kind);
  const numbers = profile.handbookNos;
  if (!numbers?.length) return [];
  const collected = new Set(numbers.filter((no) => Number.isSafeInteger(no) && no > 0));
  if (kind === 'handbook') return catalogRows(collected);
  const missing = new Set<number>();
  for (const no of catalogByHandbookNo.keys()) if (!collected.has(no)) missing.add(no);
  return catalogRows(missing);
}

/**
 * 合并一次新的抓包档案：新抓包里没有的字段沿用上次数据（不把缺失当成 0）。
 * 返回值是新对象；旧的 details 只有在本次没有重新提供时才会保留。
 */
export function mergeLocalProfile(previous: LocalProfile | undefined, incoming: LocalProfile): LocalProfile {
  if (!previous || previous.uid !== incoming.uid) {
    return {
      ...incoming,
      ...(incoming.handbookNos ? { handbookCapturedAt: incoming.handbookCapturedAt ?? incoming.capturedAt } : {}),
      ...(incoming.pets ? { petsCapturedAt: incoming.petsCapturedAt ?? incoming.capturedAt } : {}),
      ...(incoming.prismBag ? { prismBagCapturedAt: incoming.prismBagCapturedAt ?? incoming.capturedAt } : {}),
    };
  }
  const hasHandbook = incoming.handbookNos !== undefined;
  const hasPets = incoming.pets !== undefined;
  const merged: LocalProfile = {
    ...previous,
    ...incoming,
    name: incoming.name ?? previous.name,
    level: incoming.level ?? previous.level,
    worldLevel: incoming.worldLevel ?? previous.worldLevel,
    avatarId: incoming.avatarId ?? previous.avatarId,
    handbookCount: incoming.handbookCount ?? previous.handbookCount,
    shiningCount: incoming.shiningCount ?? previous.shiningCount,
    glassCount: incoming.glassCount ?? previous.glassCount,
    petCount: incoming.petCount ?? previous.petCount,
    handbookNos: hasHandbook ? incoming.handbookNos : previous.handbookNos,
    pets: hasPets ? incoming.pets : previous.pets,
    prismBag: incoming.prismBag ?? previous.prismBag,
    // 整批替换，避免旧的窝位和已有蛋标记残留到下一次更新。
    home: incoming.home && (!previous.home || incoming.home.capturedAt >= previous.home.capturedAt)
      ? incoming.home : previous.home,
  };
  if (hasHandbook) merged.handbookCapturedAt = incoming.handbookCapturedAt ?? incoming.capturedAt;
  else if (previous.handbookCapturedAt !== undefined) merged.handbookCapturedAt = previous.handbookCapturedAt;
  else delete merged.handbookCapturedAt;
  if (hasPets) merged.petsCapturedAt = incoming.petsCapturedAt ?? incoming.capturedAt;
  else if (previous.petsCapturedAt !== undefined) merged.petsCapturedAt = previous.petsCapturedAt;
  else delete merged.petsCapturedAt;
  if (incoming.prismBag !== undefined) merged.prismBagCapturedAt = incoming.prismBagCapturedAt ?? incoming.capturedAt;
  else if (previous.prismBagCapturedAt !== undefined) merged.prismBagCapturedAt = previous.prismBagCapturedAt;
  else delete merged.prismBagCapturedAt;
  return merged;
}

export type PrismBallSummary = {
  crystal: number;
  owned: number;
  craftable: number;
  /** 已有 + 可做（普通棱镜球）。 */
  total: number;
  seasonalTotal: number;
  seasonal: { name: string; label: string; count: number }[];
};

/** 棱镜球数量 = 已有的普通棱镜球 + 分光水晶每 1600 个可合成的数量。 */
export function prismBallSummary(profile: LocalProfile | null | undefined): PrismBallSummary | null {
  const bag = profile?.prismBag;
  if (!bag) return null;
  const crystal = Number.isFinite(bag.crystal) ? Math.max(0, bag.crystal) : 0;
  const owned = Number.isFinite(bag.normal) ? Math.max(0, bag.normal) : 0;
  const seasonal = PRISM_BALL_SEASONS.map((season) => ({
    name: season.name,
    label: season.label,
    count: bag.seasonal?.[season.name] ?? 0,
  }));
  const seasonalTotal = seasonal.reduce((sum, season) => sum + season.count, 0);
  return {
    crystal,
    owned,
    craftable: Math.floor(crystal / PRISM_CRYSTALS_PER_BALL),
    total: owned + Math.floor(crystal / PRISM_CRYSTALS_PER_BALL),
    seasonalTotal,
    seasonal,
  };
}

/** 预览用：单个字段从旧值到新值。before 为 undefined 表示之前没有数据。 */
export type LocalProfileChange = {
  key: string;
  label: string;
  before?: string | number;
  after?: string | number;
};

export function localProfileChanges(previous: LocalProfile | undefined, incoming: LocalProfile): LocalProfileChange[] {
  // 与 mergeLocalProfile 保持一致：本次没提供的字段保留旧值，不算作变化。
  const next = mergeLocalProfile(previous, incoming);
  const changes: LocalProfileChange[] = [];
  const add = (key: string, label: string, before: string | number | undefined, after: string | number | undefined) => {
    if (before === after) return;
    changes.push({ key, label, before, after });
  };
  add('name', '昵称', previous?.name, next.name);
  add('level', '角色等级', previous?.level, next.level);
  add('worldLevel', '世界等级', previous?.worldLevel, next.worldLevel);
  add('handbook', '图鉴收集',
    previous ? (previous.handbookCount ?? previous.handbookNos?.length) : undefined,
    next.handbookCount ?? next.handbookNos?.length);
  if (incoming.handbookNos) add('handbookNos', '图鉴明细', previous?.handbookNos?.length, incoming.handbookNos.length);
  add('shiningCount', '异色精灵', previous?.shiningCount, next.shiningCount);
  add('glassCount', '炫彩精灵', previous?.glassCount, next.glassCount);
  add('petCount', '持有精灵', previous?.petCount ?? previous?.pets?.length, next.petCount ?? next.pets?.length);
  add('homePetCount', '家园已放置', previous?.home?.pets.length, next.home?.pets.length);
  const beforePrism = prismBallSummary(previous);
  const afterPrism = prismBallSummary(next);
  add('prismBall', '棱镜球（已有 + 可做）', beforePrism?.total, afterPrism?.total);
  add('prismCrystal', '分光水晶', beforePrism?.crystal, afterPrism?.crystal);
  add('prismSeasonal', '赛季款棱镜球', beforePrism?.seasonalTotal, afterPrism?.seasonalTotal);
  return changes;
}
