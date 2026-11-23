// 玩家收集排行榜：官方 ingame 接口，公开数据（带 API Key 即可查询）。
import privateConfig from './private-config.json';

const BASE = 'https://wegame.shallow.ink/api/v1/games/rocom/ingame/player/card/pet-stats/rankings';
const TIMEOUT_MS = 15000;
const USER_IDENTIFIER = 'mobile-rankings';

export type RankingType = 'glass' | 'shining';

export type RankingPlayer = {
  name: string;
  rank: number;
  glass: number;
  shining: number;
  signature?: string;
  lastSeen?: string;
};

export type RankingSnapshot = {
  type: RankingType;
  total?: number;
  items: RankingPlayer[];
  current: RankingPlayer | null;
};

const asRecord = (value: unknown): Record<string, any> =>
  value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, any> : {};
const asNumber = (value: unknown): number => (typeof value === 'number' && Number.isFinite(value) ? value : 0);
const asText = (value: unknown): string => (typeof value === 'string' ? value.trim() : '');

export function normalizeRankingPlayer(raw: unknown): RankingPlayer | null {
  const item = asRecord(raw);
  const name = asText(item.player_name);
  const rank = asNumber(item.rank);
  if (!name && !rank) return null;
  return {
    name: name || '未知玩家',
    rank,
    glass: asNumber(item.collected_glass_pet_count),
    shining: asNumber(item.collected_shining_pet_count),
    signature: asText(item.card_signature) || undefined,
    lastSeen: asText(item.last_seen_at) || undefined,
  };
}

export function normalizeRanking(type: RankingType, payload: unknown): RankingSnapshot {
  const data = asRecord(asRecord(payload).data);
  const items = Array.isArray(data.items) ? data.items.map(normalizeRankingPlayer).filter((item): item is RankingPlayer => item !== null) : [];
  return {
    type,
    total: typeof data.total === 'number' ? data.total : undefined,
    items,
    current: normalizeRankingPlayer(data.current),
  };
}

export async function fetchRanking(type: RankingType, uid?: string, limit = 50): Promise<RankingSnapshot> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const params = [`limit=${limit}`];
    if (uid?.trim()) params.push(`uid=${encodeURIComponent(uid.trim())}`);
    const response = await fetch(`${BASE}/${type}?${params.join('&')}`, {
      headers: {
        Accept: 'application/json',
        ...(privateConfig.apiKey?.trim() ? { 'X-API-Key': privateConfig.apiKey.trim() } : {}),
        'X-User-Identifier': USER_IDENTIFIER,
      },
      signal: controller.signal,
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return normalizeRanking(type, await response.json());
  } finally {
    clearTimeout(timer);
  }
}
