// 商人商品图标：往期记录只有商品名，这里按名字补齐图标并缓存到本机。
// 图标优先用官方 wiki 图鉴的 item 图标（公开 CDN 链接），失败时保持纯文字。

import { File, Paths } from 'expo-file-system';

const FILE_NAME = 'merchant-good-icons-v1.json';
const WIKI_ITEMS = 'https://wegame.shallow.ink/api/v1/games/rocom/wiki/items';
const LOOKUP_TIMEOUT_MS = 10000;
const CONCURRENCY = 4;

/** 第三方 / 历史数据里的异名，归一到 wiki 图鉴里的名字。 */
const NAME_ALIASES: Record<string, string> = {
  机械系血脉秘药: '机械血脉秘药',
  冰系血脉魔法: '冰系血脉秘药',
  炫彩蛋: '炫彩精灵蛋',
};

export type GoodIconCache = {
  /** 最近一次补录成功的时间。 */
  syncedAt: number;
  /** 最近一次完整检查保留范围内的往期记录的时间。 */
  fullSyncAt: number;
  icons: Record<string, string>;
};

let cached: GoodIconCache | null = null;

function cacheFile() {
  return new File(Paths.document, FILE_NAME);
}

function parseCache(text: string): GoodIconCache {
  try {
    const raw = JSON.parse(text);
    const icons: Record<string, string> = {};
    if (raw && typeof raw === 'object' && raw.icons && typeof raw.icons === 'object') {
      for (const [name, url] of Object.entries(raw.icons)) {
        if (typeof name === 'string' && typeof url === 'string' && /^https?:\/\//.test(url)) icons[name] = url;
      }
    }
    return {
      syncedAt: typeof raw?.syncedAt === 'number' ? raw.syncedAt : 0,
      fullSyncAt: typeof raw?.fullSyncAt === 'number' ? raw.fullSyncAt : 0,
      icons,
    };
  } catch {
    return { syncedAt: 0, fullSyncAt: 0, icons: {} };
  }
}

export async function loadGoodIconCache(): Promise<GoodIconCache> {
  if (cached) return cached;
  const file = cacheFile();
  cached = file.exists ? parseCache(await file.text()) : { syncedAt: 0, fullSyncAt: 0, icons: {} };
  return cached;
}

export async function saveGoodIconCache(cache: GoodIconCache): Promise<void> {
  const destination = cacheFile();
  const temporary = new File(`${destination.uri}.tmp`);
  try {
    temporary.write(JSON.stringify(cache));
    await temporary.move(destination, { overwrite: true });
    cached = cache;
  } finally {
    if (temporary.exists && temporary.uri !== destination.uri) temporary.delete();
  }
}

/** 测试场景使用：直接注入缓存，跳过文件。 */
export function setGoodIconCache(cache: GoodIconCache | null): void {
  cached = cache;
}

async function lookupOne(name: string, apiKey: string): Promise<string | undefined> {
  const target = NAME_ALIASES[name] ?? name;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), LOOKUP_TIMEOUT_MS);
  try {
    const url = `${WIKI_ITEMS}?q=${encodeURIComponent(target)}&page_size=10`;
    const response = await fetch(url, {
      headers: { Accept: 'application/json', ...(apiKey ? { 'X-API-Key': apiKey } : {}) },
      signal: controller.signal,
    });
    if (!response.ok) return undefined;
    const payload = await response.json();
    const items = Array.isArray(payload?.data?.items) ? payload.data.items : [];
    const hit = items.find((item: unknown) => {
      if (!item || typeof item !== 'object') return false;
      const record = item as Record<string, unknown>;
      return record.name === target && typeof record.icon === 'string' && record.icon;
    }) as Record<string, string> | undefined;
    return hit?.icon;
  } catch {
    return undefined;
  } finally {
    clearTimeout(timer);
  }
}

/** 并发查 wiki 图鉴，返回「名字 → 图标 URL」。失败的条目直接略过，下次可重试。 */
export async function resolveGoodIcons(names: string[], apiKey = ''): Promise<Record<string, string>> {
  const queue = [...new Set(names.filter((name) => name && name.trim()))];
  const icons: Record<string, string> = {};
  if (!queue.length) return icons;
  const workers = Array.from({ length: Math.min(CONCURRENCY, queue.length) }, async () => {
    for (;;) {
      const name = queue.shift();
      if (!name) return;
      const icon = await lookupOne(name, apiKey);
      if (icon) icons[name] = icon;
    }
  });
  await Promise.all(workers);
  return icons;
}
