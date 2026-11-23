import { File, Paths } from 'expo-file-system';
import { MerchantRound, mergeExternalRounds, parseMerchantHistory, recordMerchantRound, serializeMerchantHistory } from './merchant-history';
import { EXTERNAL_MERCHANT_HISTORY_TTL_MS, fetchExternalHistory, toExternalRounds } from './merchant-external';
import type { MerchantSnapshot } from './rocom';

// 商人轮次记录落在应用文档目录，体积小、随应用数据一起备份和清除。
const FILE_NAME = 'merchant-history-v1.json';

let cached: MerchantRound[] | null = null;
let lastSyncAt = 0;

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
 * 用第三方「远行日历」补齐本机没有的往期轮次。自动同步有 5 分钟节流；
 * 下拉刷新传 force 可强制重拉。失败时保留本机记录并返回错误信息。
 */
export async function syncMerchantHistory(force = false): Promise<MerchantHistorySync> {
  const current = await loadMerchantHistory();
  if (!force && Date.now() - lastSyncAt < EXTERNAL_MERCHANT_HISTORY_TTL_MS) {
    return { added: 0, rounds: current };
  }
  lastSyncAt = Date.now();
  try {
    const records = await fetchExternalHistory(2);
    const merged = mergeExternalRounds(current, toExternalRounds(records));
    if (!merged.added) return { added: 0, rounds: current };
    try {
      await saveMerchantHistory(merged.rounds);
      cached = merged.rounds;
    } catch {
      return { added: 0, rounds: current, error: '往期记录保存失败。' };
    }
    return { added: merged.added, rounds: cached ?? current };
  } catch (error) {
    lastSyncAt = 0;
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