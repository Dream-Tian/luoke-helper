// 官方 wiki 全局搜索：精灵 / 技能 / 物品 / 蛋。
// 只做「搜索列表 + 基础详情」，一次请求拿到展示所需字段，点开不再二次请求。

import privateConfig from './private-config.json';

export type WikiSearchKind = 'pets' | 'skills' | 'items' | 'eggs';

export type WikiSearchEntry = {
  kind: WikiSearchKind;
  id: string;
  name: string;
  icon?: string;
  subtitle: string;
  description?: string;
  details: { label: string; value: string }[];
};

const BASE = 'https://wegame.shallow.ink/api/v1/games/rocom/wiki';
const TIMEOUT_MS = 12000;

const asRecord = (value: unknown): Record<string, any> =>
  value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, any> : {};
const asText = (value: unknown): string => (typeof value === 'string' ? value.trim() : '');
const asNames = (value: unknown): string[] =>
  Array.isArray(value) ? value.map((item) => asText(asRecord(item).name ?? item)).filter(Boolean) : [];

function range(size: any, unit: 'm' | 'kg'): string {
  const part = asRecord(size);
  const min = unit === 'm' ? part.min_m : part.min_kg;
  const max = unit === 'm' ? part.max_m : part.max_kg;
  if (typeof min !== 'number' || typeof max !== 'number') return '';
  const digits = unit === 'm' ? 2 : 2;
  return `${min.toFixed(digits)}–${max.toFixed(digits)} ${unit === 'm' ? 'm' : 'kg'}`;
}

export function normalizeWikiSearch(kind: WikiSearchKind, payload: unknown): WikiSearchEntry[] {
  const items = Array.isArray(asRecord(asRecord(payload).data).items) ? asRecord(asRecord(payload).data).items as unknown[] : [];
  const entries: WikiSearchEntry[] = [];
  for (const raw of items) {
    const item = asRecord(raw);
    if (kind === 'pets') {
      const id = item.pet_id;
      const name = asText(item.name);
      if (!id || !name) continue;
      const types = asNames(item.type_names) || [];
      const groups = asNames(item.egg_group_names);
      entries.push({
        kind, id: String(id), name,
        icon: asText(item.icon) || asText(item.small_icon) || undefined,
        subtitle: [types.join(' / '), item.handbook_no ? `图鉴 #${item.handbook_no}` : ''].filter(Boolean).join(' · '),
        details: [
          { label: '属性', value: types.join(' / ') || '未知' },
          { label: '蛋组', value: groups.join(' / ') || '未知' },
          { label: '体型', value: [range(asRecord(item.body_size).height, 'm'), range(asRecord(item.body_size).weight, 'kg')].filter(Boolean).join(' · ') || '未知' },
          { label: '品质', value: typeof item.quality === 'number' ? String(item.quality) : '未知' },
        ],
      });
    } else if (kind === 'skills') {
      const id = item.skill_id;
      const name = asText(item.name);
      if (!id || !name) continue;
      const element = asText(asRecord(item.element_type).name);
      const skillType = asText(asRecord(item.skill_type).name);
      const power = asText(item.power);
      entries.push({
        kind, id: String(id), name,
        icon: asText(item.icon) || undefined,
        subtitle: [element, skillType, power ? `威力 ${power}` : ''].filter(Boolean).join(' · '),
        description: asText(item.description) || undefined,
        details: [
          { label: '属性', value: element || '未知' },
          { label: '类型', value: skillType || '未知' },
          { label: '威力 / 消耗', value: [power || '—', asText(item.cost) || '—'].join(' / ') },
          { label: '可学精灵', value: typeof item.pet_count === 'number' ? `${item.pet_count} 只` : '未知' },
        ],
      });
    } else if (kind === 'items') {
      const id = item.item_id;
      const name = asText(item.name);
      if (!id || !name) continue;
      const type = asText(asRecord(item.type).name);
      const label = asText(asRecord(item.label_type).name);
      entries.push({
        kind, id: `${asText(item.item_kind) || 'bag'}-${id}`, name,
        icon: asText(item.icon) || asText(item.big_icon) || undefined,
        subtitle: [type, label, typeof item.quality === 'number' ? `品质 ${item.quality}` : ''].filter(Boolean).join(' · '),
        details: [
          { label: '类型', value: type || '未知' },
          { label: '分类', value: label || '未知' },
          { label: '品质', value: typeof item.quality === 'number' ? String(item.quality) : '未知' },
        ],
      });
    } else {
      const id = item.egg_conf_id;
      const pet = asRecord(item.pet);
      const name = asText(pet.name) || asText(item.name);
      if (!id || !name) continue;
      const size = asRecord(item.egg_size);
      const badges = Array.isArray(item.badges) ? item.badges.map((badge: unknown) => asText(asRecord(badge).label)).filter(Boolean) : [];
      entries.push({
        kind, id: String(id), name,
        icon: asText(item.icon) || asText(asRecord(item.egg_item).icon) || undefined,
        subtitle: [asText(asRecord(item.egg_type).name), asText(item.hatch_label) ? `孵化 ${item.hatch_label}` : ''].filter(Boolean).join(' · '),
        details: [
          { label: '蛋尺寸', value: [range(asRecord(size).height, 'm'), range(asRecord(size).weight, 'kg')].filter(Boolean).join(' · ') || '未知' },
          { label: '孵化', value: asText(item.hatch_label) || '未知' },
          { label: '图鉴', value: pet.handbook_no ? `#${pet.handbook_no}` : '未知' },
          { label: '标签', value: badges.join(' / ') || '未知' },
        ],
      });
    }
  }
  return entries;
}

export function wikiSearchPath(kind: WikiSearchKind, query: string, page = 1, pageSize = 20): string {
  const path = kind === 'eggs' ? `${BASE}/pet-eggs` : `${BASE}/${kind}`;
  const params = `q=${encodeURIComponent(query.trim())}&page_no=${page}&page_size=${pageSize}`;
  return `${path}?${params}`;
}

export type WikiSearchPage = {
  entries: WikiSearchEntry[];
  hasMore: boolean;
  total: number;
};

export async function fetchWikiSearch(kind: WikiSearchKind, query: string, page = 1, pageSize = 20): Promise<WikiSearchPage> {
  if (!query.trim()) return { entries: [], hasMore: false, total: 0 };
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const response = await fetch(wikiSearchPath(kind, query, page, pageSize), {
      headers: {
        Accept: 'application/json',
        ...(privateConfig.apiKey?.trim() ? { 'X-API-Key': privateConfig.apiKey.trim() } : {}),
      },
      signal: controller.signal,
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const payload = await response.json();
    const data = asRecord(asRecord(payload).data);
    return {
      entries: normalizeWikiSearch(kind, payload),
      hasMore: data.has_more === true || (typeof data.total_pages === 'number' && typeof data.page_no === 'number' && data.page_no < data.total_pages),
      total: typeof data.total === 'number' ? data.total : 0,
    };
  } finally {
    clearTimeout(timer);
  }
}