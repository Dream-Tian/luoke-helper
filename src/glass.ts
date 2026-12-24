import catalog from './data/glass-catalog.json';

export const glassCatalog = catalog;

// 变异编码：账号列表用 pet_mutation，客户端展示模型用 mutation_type，两者取值一致。
const VARIANTS: Record<number, string> = { 0: '普通', 1: '异色', 8: '炫彩', 9: '异色炫彩' };

export function mutationLabel(mutation: number | undefined): string | undefined {
  if (mutation === undefined) return undefined;
  return VARIANTS[mutation] ?? `变异 ${mutation}`;
}

export type GlassAppearance = {
  kind: 'common' | 'hidden' | 'none' | 'unknown';
  colorId?: number;
  particleId?: number;
  hiddenId?: number;
  colorName?: string;
  particleName?: string;
  hiddenName?: string;
  color1?: string;
  color2?: string;
  known: boolean;
};

export type GlassPet = {
  key: string;
  speciesId?: string;
  name: string;
  /** pet_name 形如「主名&副名」，副名与主名不同时才记录。 */
  nameNote?: string;
  image?: string;
  level?: number;
  talentLevel?: number;
  types: string[];
  quantity: number;
  mutation?: number;
  variant?: string;
  appearance: GlassAppearance;
};

/** 账号级汇总，取自 battle/pets 响应根节点，与背包明细合并展示。 */
export type GlassTotals = {
  dazzling?: number;
  shiny?: number;
  great?: number;
  averageLevel?: number;
  listTotal?: number;
};

export type GlassInventory = { pets: GlassPet[]; zone: 0 | 1; fetchedAt: number; totals: GlassTotals };

export type GlassBucket = { name: string; quantity: number; color?: string };

function object(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
}
function integer(value: unknown): number | undefined {
  if (value === null || value === undefined || value === '' || typeof value === 'boolean') return undefined;
  if (typeof value !== 'number' && typeof value !== 'string') return undefined;
  const number = Number(value);
  return Number.isSafeInteger(number) && number >= 0 ? number : undefined;
}
function text(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() ? value.trim() : undefined;
}

// Ordinary glass_value packs particle in the high bits and color in the low 20.
// Hidden glass_value belongs to a different ID table and must never be unpacked.
export function decodeGlass(info: unknown): GlassAppearance {
  const raw = object(info);
  const type = integer(raw.glass_type);
  const value = integer(raw.glass_value);
  if (value === undefined || value > 0xffffffff) return { kind: 'unknown', known: false };
  if (type === 0) return { kind: 'none', known: true };
  if (type === 2) {
    const hidden = catalog.hidden.find((entry) => entry.id === value);
    return { kind: 'hidden', hiddenId: value, hiddenName: hidden?.name, known: Boolean(hidden) };
  }
  if (type === 1) {
    const colorId = value % 2 ** 20;
    const particleId = Math.floor(value / 2 ** 20);
    const color = catalog.colors.find((entry) => entry.id === colorId);
    const particle = catalog.particles.find((entry) => entry.id === particleId);
    return { kind: 'common', colorId, particleId, colorName: color?.name, particleName: particle?.name,
      color1: color?.color1, color2: color?.color2, known: Boolean(color && particle) };
  }
  return { kind: 'unknown', known: false };
}

/**
 * 隐藏编号分两类：S1–S5 是赛季炫彩（HIDDEN_GLASS_CONF.active_season），
 * 1000 黑白是常驻隐藏款；目录未收录的新编号归 unknown。
 */
export function hiddenGlassGroup(hiddenId: number): 'season' | 'resident' | 'unknown' {
  const hidden = catalog.hidden.find((entry) => entry.id === hiddenId);
  if (!hidden) return 'unknown';
  return hidden.season && !hidden.resident ? 'season' : 'resident';
}

export function parseGlassPet(value: unknown, index: number): GlassPet {
  const outer = object(value);
  const nestedPet = object(outer.pet ?? outer.pet_info ?? outer.pet_data ?? outer.npc_pet);
  // 家园场景接口把游戏精灵对象再套一层：{ npc_pet: { pet: {...} } }。
  const deepPet = object(object(outer.npc_pet).pet ?? nestedPet.pet);
  const nestedDisplay = object(outer.display_info ?? outer.pet_display_info ?? nestedPet.display_info ?? deepPet.display_info);
  const raw = { ...outer, ...nestedPet, ...deepPet, ...nestedDisplay };
  if (!Object.keys(raw).length) throw new Error('炫彩列表含无法识别的记录，请刷新重试。');
  const base = integer(raw.pet_base_id ?? raw.base_conf_id ?? raw.pet_cfg_id ?? raw.base_id ?? raw.conf_id);
  const speciesId = base && base > 0 ? String(base < 3000 ? base + 3000 : base) : undefined;
  // pet_name 形如「海豹船长&海豹船长」；主名即精灵名，副名重复时忽略。
  const rawName = text(raw.pet_default_name) ?? text(raw.pet_name) ?? text(raw.name);
  const segments = (rawName ?? '').split('&').map((part) => part.trim()).filter(Boolean);
  const name = segments[0] ?? '';
  const nameNote = segments.length > 1 && segments[1] !== segments[0] ? segments[1] : undefined;
  if (!speciesId && !name) throw new Error('炫彩列表缺少精灵名称与编号，无法完整统计。');
  const gid = raw.pet_gid ?? raw.gid;
  const quantityValue = raw.pet_count ?? raw.quantity;
  const quantity = quantityValue === undefined ? 1 : integer(quantityValue);
  if (quantity === undefined || quantity < 1) throw new Error('炫彩列表数量格式异常，无法完整统计。');
  const mutation = integer(raw.pet_mutation ?? raw.mutation_type);
  const typeNames = [raw.pet_types_info, raw.pet_types, raw.types_info]
    .map((list) => Array.isArray(list) ? list : [])
    .find((list) => list.length)
    ?.map((entry) => text(object(entry).name)).filter((entry): entry is string => Boolean(entry)) ?? [];
  const image = raw.pet_img_url ?? raw.icon_url ?? raw.image_url;
  return {
    key: gid !== undefined && gid !== null && String(gid) !== '' && String(gid) !== '0' ? `gid:${String(gid)}` : `row:${index}`,
    speciesId, name: name || `精灵 #${speciesId}`, nameNote,
    quantity, mutation, variant: mutationLabel(mutation),
    level: integer(raw.pet_level ?? raw.level),
    talentLevel: integer(raw.pet_talent_level ?? raw.talent_level),
    types: typeNames,
    image: typeof image === 'string' && /^https?:\/\//i.test(image) ? image
      : speciesId ? `https://game.gtimg.cn/images/rocom/rocodata/jingling/${speciesId}/icon.png` : undefined,
    appearance: decodeGlass(raw.glass_info ?? raw.pet_glass_info ?? {
      glass_type: raw.glass_type ?? raw.pet_glass_type,
      glass_value: raw.glass_value ?? raw.pet_glass_value,
    }),
  };
}

/**
 * 账号列表只返回变异类型（炫彩/异色炫彩），不返回配色与粒子；
 * 只有家园/场景精灵数据带 glass_info，此时才追加配色与粒子。
 */
export function glassDescription(pet: GlassPet): string {
  const parts: string[] = [];
  if (pet.variant && pet.variant !== '普通') parts.push(pet.variant);
  const appearance = pet.appearance;
  if (appearance.kind === 'common') parts.push(`${appearance.colorName ?? '配色未知'} · ${appearance.particleName ?? '粒子未知'}`);
  else if (appearance.kind === 'hidden') parts.push(appearance.hiddenName ?? `隐藏炫彩 #${appearance.hiddenId}`);
  return parts.length ? parts.join(' · ') : '无炫彩';
}

function buckets(source: Map<string, number>, limit?: number): GlassBucket[] {
  const list = [...source.entries()].map(([name, quantity]) => ({ name, quantity }));
  list.sort((a, b) => b.quantity - a.quantity || a.name.localeCompare(b.name, 'zh-CN'));
  return limit ? list.slice(0, limit) : list;
}

function levelBand(level: number | undefined): string | undefined {
  if (level === undefined || level < 1) return undefined;
  const start = Math.floor(level / 10) * 10;
  return `${start}-${start + 9}`;
}

export function summarizeGlass(pets: GlassPet[]) {
  const colors = catalog.colors.map((color) => ({ ...color, quantity: 0 }));
  const particles = [...catalog.particles].sort((a, b) => a.sort - b.sort).map((particle) => ({ ...particle, quantity: 0 }));
  const hidden = catalog.hidden.map((entry) => ({ ...entry, quantity: 0 }));
  const species = new Map<string, { id: string; name: string; image?: string; quantity: number; pets: GlassPet[] }>();
  const variantCounts = new Map<string, number>();
  const typeCounts = new Map<string, number>();
  const levelCounts = new Map<string, number>();
  const talentCounts = new Map<string, number>();
  let quantity = 0, unknown = 0, commonQuantity = 0, hiddenQuantity = 0, speciesUnknown = 0;
  for (const pet of pets) {
    quantity += pet.quantity;
    const appearance = pet.appearance;
    if (!appearance.known) unknown += pet.quantity;
    if (appearance.kind === 'common') {
      commonQuantity += pet.quantity;
      const color = colors.find((entry) => entry.id === appearance.colorId);
      const particle = particles.find((entry) => entry.id === appearance.particleId);
      if (color) color.quantity += pet.quantity;
      if (particle) particle.quantity += pet.quantity;
    }
    if (appearance.kind === 'hidden') {
      hiddenQuantity += pet.quantity;
      const entry = hidden.find((item) => item.id === appearance.hiddenId);
      if (entry) entry.quantity += pet.quantity;
    }
    const variant = pet.variant ?? '变异未知';
    variantCounts.set(variant, (variantCounts.get(variant) ?? 0) + pet.quantity);
    for (const type of pet.types) typeCounts.set(type, (typeCounts.get(type) ?? 0) + pet.quantity);
    const band = levelBand(pet.level);
    if (band) levelCounts.set(band, (levelCounts.get(band) ?? 0) + pet.quantity);
    if (pet.talentLevel !== undefined) {
      const key = `${pet.talentLevel} 级`;
      talentCounts.set(key, (talentCounts.get(key) ?? 0) + pet.quantity);
    }
    if (pet.speciesId) {
      const group = species.get(pet.speciesId) ?? { id: pet.speciesId, name: pet.name, image: pet.image, quantity: 0, pets: [] };
      group.quantity += pet.quantity;
      group.pets.push(pet);
      species.set(pet.speciesId, group);
    } else speciesUnknown += pet.quantity;
  }
  const byLevelOrder = [...levelCounts.entries()]
    .map(([name, value]) => ({ name, quantity: value }))
    .sort((a, b) => Number(a.name.split('-')[0]) - Number(b.name.split('-')[0]));
  const byTalentOrder = [...talentCounts.entries()]
    .map(([name, value]) => ({ name, quantity: value }))
    .sort((a, b) => Number(a.name.split(' ')[0]) - Number(b.name.split(' ')[0]));
  return {
    quantity, unknown, commonQuantity, hiddenQuantity, speciesUnknown,
    hasAppearance: commonQuantity + hiddenQuantity > 0,
    species: [...species.values()].sort((a, b) => b.quantity - a.quantity || a.name.localeCompare(b.name, 'zh-CN')),
    speciesCount: species.size,
    duplicateSpecies: [...species.values()].filter((entry) => entry.quantity > 1).length,
    duplicateQuantity: [...species.values()].reduce((sum, entry) => sum + Math.max(0, entry.quantity - 1), 0),
    variants: buckets(variantCounts),
    types: buckets(typeCounts, 12),
    levels: byLevelOrder,
    talents: byTalentOrder,
    colors, particles, hidden,
  };
}
