import { File, Paths } from 'expo-file-system';
import { applyGoodIcons, collectGoodIcons, MerchantRound, mergeExternalRounds, parseMerchantHistory, recordMerchantRound, serializeMerchantHistory } from './merchant-history';
import { fetchExternalHistory, toExternalRounds } from './merchant-external';
import { loadGoodIconCache, resolveGoodIcons, saveGoodIconCache } from './merchant-good-icons';
import privateConfig from './private-config.json';
import type { MerchantSnapshot } from './rocom';

// 商人轮次记录落在应用文档目录，体积小、随应用数据一起备份和清除。
const FILE_NAME = 'merchant-history-v1.json';

let cached: MerchantRound[] | null = null;

function historyFile() {
  return new File(Paths.document, FILE_NAME);
}

export async function loadMerchantHistory(): Promise<MerchantRound[]> {
  if (cached) return cached;
  const file = historyFile();
  cached = file.exists ? parseMerchantHistory(await file.text()) : [];
  return cached;
}

async function saveMerchantHistory(rounds: MerchantRound[]): Promise<void> {
  const destination = historyFile();
  const temporary = new File(`${destination.uri}.tmp`);
  try {
    temporary.write(serializeMerchantHistory(rounds));
    await temporary.move(destination, { overwrite: true });
  } finally {
    if (temporary.exists && temporary.uri !== destination.uri) temporary.delete();
  }
}

/**
 * 把本轮商品写进记录。同一轮重复读取时以最新商品为准；内容没变不落盘。
 * 记录失败不影响商人数据和提醒本身。
 */
export async function recordMerchantHistory(
  snapshot: Pick<MerchantSnapshot, 'goods'>,
  now = Date.now(),
): Promise<MerchantRound[]> {
  const rounds = await loadMerchantHistory();
  const next = recordMerchantRound(rounds, snapshot, now);
  if (next === rounds) return rounds;
  try {
    await saveMerchantHistory(next);
    cached = next;
  } catch {
    // 写盘失败时保持内存里的旧记录，下次读取还会重新尝试。
  }
  return cached ?? rounds;
}

export type MerchantHistorySync = {
  /** 本次新补进来的轮数 */
  added: number;
  rounds: MerchantRound[];
  error?: string;
};

/**
 * 用第三方「远行日历」补齐本机没有的往期轮次和商品图标。
 * 只在从未同步过时自动请求一次，之后都读本地；下拉刷新传 force 才重新拉取。
 * 失败时保留本机记录并返回错误信息。
 */
export async function syncMerchantHistory(force = false): Promise<MerchantHistorySync> {
  const current = await loadMerchantHistory();
  const cache = await loadGoodIconCache();
  if (!force && cache.syncedAt && current.length) return { added: 0, rounds: current };
  try {
    const records = await fetchExternalHistory();
    if (!records.length) return { added: 0, rounds: current };
    const localIcons = collectGoodIcons(current);
    const external = toExternalRounds(records);
    const missing = new Set<string>();
    for (const round of external) {
      for (const good of round.goods) {
        if (!localIcons[good.name] && !cache.icons[good.name]) missing.add(good.name);
      }
    }
    const fresh = missing.size ? await resolveGoodIcons([...missing], privateConfig.apiKey?.trim() ?? '') : {};
    // 本机记录里的官方商品图优先，其次是本次/上次查到的 wiki 图标。
    const icons = { ...fresh, ...cache.icons, ...localIcons };
    const enriched = external.map((round) => ({
      ...round,
      goods: round.goods.map((good) => ({ ...good, image: icons[good.name] })),
    }));
    const merged = mergeExternalRounds(current, enriched);
    const filled = applyGoodIcons(merged.rounds, icons);
    if (merged.added || filled.changed) {
      try {
        await saveMerchantHistory(filled.rounds);
        cached = filled.rounds;
      } catch {
        return { added: 0, rounds: current, error: '往期记录保存失败。' };
      }
    }
    try {
      await saveGoodIconCache({ syncedAt: Date.now(), icons: { ...cache.icons, ...fresh, ...localIcons } });
    } catch {
      // 图标缓存写失败不影响记录本身。
    }
    return { added: merged.added, rounds: cached ?? current };
  } catch (error) {
    return {
      added: 0,
      rounds: current,
      error: error instanceof Error ? `往期同步失败：${error.message}` : '往期同步失败。',
    };
  }
}

/** 测试或导入场景使用：跳过文件直接覆盖内存记录。 */
export function resetMerchantHistoryCache(rounds: MerchantRound[] | null = null): void {
  cached = rounds;
}