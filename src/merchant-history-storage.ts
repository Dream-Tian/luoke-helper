import { File, Paths } from 'expo-file-system';
import { MerchantRound, parseMerchantHistory, recordMerchantRound, serializeMerchantHistory } from './merchant-history';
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

/** 测试或导入场景使用：跳过文件直接覆盖内存记录。 */
export function resetMerchantHistoryCache(rounds: MerchantRound[] | null = null): void {
  cached = rounds;
}