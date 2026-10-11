import catalog from './data/glass-catalog.json';

export const glassCatalog = catalog;
export type GlassAppearance = {
  kind: 'common' | 'hidden' | 'unknown';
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
  image?: string;
  level?: number;
  quantity: number;
  shiny?: boolean;
  appearance: GlassAppearance;
};
export type GlassInventory = { pets: GlassPet[]; zone: 0 | 1; fetchedAt: number };

function object(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
}
function integer(value: unknown): number | undefined {
  if (value === null || value === undefined || value === '' || typeof value === 'boolean') return undefined;
  if (typeof value !== 'number' && typeof value !== 'string') return undefined;
  const number = Number(value);
  return Number.isSafeInteger(number) && number >= 0 ? number : undefined;
}

// Ordinary glass_value packs particle in the high bits and color in the low 20.
// Hidden glass_value belongs to a different ID table and must never be unpacked.
export function decodeGlass(info: unknown): GlassAppearance {
  const raw = object(info);
  const type = integer(raw.glass_type);
  const value = integer(raw.glass_value);
  if (value === undefined || value > 0xffffffff) return { kind: 'unknown', known: false };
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

export function parseGlassPet(value: unknown, index: number): GlassPet {
  const outer = object(value);
  const nestedPet = object(outer.pet ?? outer.pet_info ?? outer.pet_data ?? outer.npc_pet);
  const nestedDisplay = object(outer.display_info ?? outer.pet_display_info ?? nestedPet.display_info);
  const raw = { ...outer, ...nestedPet, ...nestedDisplay };
  if (!Object.keys(raw).length) throw new Error('炫彩列表含无法识别的记录，请刷新重试。');
  const base = integer(raw.pet_base_id ?? raw.base_conf_id ?? raw.pet_cfg_id ?? raw.base_id ?? raw.conf_id);
  const speciesId = base && base > 0 ? String(base < 3000 ? base + 3000 : base) : undefined;
  const name = typeof (raw.pet_default_name ?? raw.pet_name ?? raw.name) === 'string'
    ? String(raw.pet_default_name ?? raw.pet_name ?? raw.name).trim() : '';
  if (!speciesId && !name) throw new Error('炫彩列表缺少精灵名称与编号，无法完整统计。');
  const gid = raw.pet_gid ?? raw.gid;
  const quantityValue = raw.pet_count ?? raw.quantity;
  const quantity = quantityValue === undefined ? 1 : integer(quantityValue);
  if (quantity === undefined || quantity < 1) throw new Error('炫彩列表数量格式异常，无法完整统计。');
  const mutation = integer(raw.mutation_type);
  const shiny = mutation !== undefined ? (mutation & 1) !== 0
    : typeof raw.is_shiny === 'boolean' ? raw.is_shiny : /^异色/.test(name) ? true : undefined;
  const image = raw.pet_img_url ?? raw.icon_url ?? raw.image_url;
  return {
    key: gid !== undefined && gid !== null && String(gid) !== '' && String(gid) !== '0' ? `gid:${String(gid)}` : `row:${index}`,
    speciesId, name: name || `精灵 #${speciesId}`, quantity, shiny,
    level: integer(raw.pet_level ?? raw.level),
    image: typeof image === 'string' && /^https?:\/\//i.test(image) ? image
      : speciesId ? `https://game.gtimg.cn/images/rocom/rocodata/jingling/${speciesId}/${shiny ? 'icon_yise' : 'icon'}.png` : undefined,
    appearance: decodeGlass(raw.glass_info ?? raw.pet_glass_info ?? {
      glass_type: raw.glass_type ?? raw.pet_glass_type,
      glass_value: raw.glass_value ?? raw.pet_glass_value,
    }),
  };
}

export function glassDescription(appearance: GlassAppearance): string {
  if (appearance.kind === 'hidden') return appearance.hiddenName ?? `未知隐藏炫彩 #${appearance.hiddenId}`;
  if (appearance.kind === 'common') return `${appearance.colorName ?? '配色未知'} · ${appearance.particleName ?? '粒子未知'}`;
  return '配色与粒子未返回';
}

export function summarizeGlass(pets: GlassPet[]) {
  const colors = catalog.colors.map((color) => ({ ...color, quantity: 0 }));
  const particles = [...catalog.particles].sort((a, b) => a.sort - b.sort).map((particle) => ({ ...particle, quantity: 0 }));
  const hidden = catalog.hidden.map((entry) => ({ ...entry, quantity: 0 }));
  const species = new Map<string, { id: string; name: string; image?: string; quantity: number; pets: GlassPet[] }>();
  const combinations = new Map<string, number>();
  let quantity = 0, unknown = 0, commonQuantity = 0, hiddenQuantity = 0, shinyQuantity = 0, shinyUnknown = 0, speciesUnknown = 0;
  for (const pet of pets) {
    quantity += pet.quantity;
    if (pet.shiny === true) shinyQuantity += pet.quantity;
    if (pet.shiny === undefined) shinyUnknown += pet.quantity;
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
    if (pet.speciesId) {
      const group = species.get(pet.speciesId) ?? { id: pet.speciesId, name: pet.name, image: pet.image, quantity: 0, pets: [] };
      group.quantity += pet.quantity;
      group.pets.push(pet);
      species.set(pet.speciesId, group);
      if (appearance.known && pet.shiny !== undefined) {
        const key = `${pet.speciesId}:${pet.shiny}:${appearance.kind}:${appearance.hiddenId ?? ''}:${appearance.colorId ?? ''}:${appearance.particleId ?? ''}`;
        combinations.set(key, (combinations.get(key) ?? 0) + pet.quantity);
      }
    } else speciesUnknown += pet.quantity;
  }
  return { quantity, unknown, commonQuantity, hiddenQuantity, shinyQuantity, shinyUnknown, speciesUnknown,
    species: [...species.values()].sort((a, b) => b.quantity - a.quantity || a.name.localeCompare(b.name, 'zh-CN')),
    duplicateSpecies: [...species.values()].filter((entry) => entry.quantity > 1).length,
    duplicateQuantity: [...species.values()].reduce((sum, entry) => sum + Math.max(0, entry.quantity - 1), 0),
    duplicateCombinations: [...combinations.values()].filter((count) => count > 1).length,
    combinationExtras: [...combinations.values()].reduce((sum, count) => sum + Math.max(0, count - 1), 0),
    colors, particles, hidden };
}
