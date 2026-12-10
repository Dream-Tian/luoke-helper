import { File, Paths } from 'expo-file-system';
import { merchantPeriod } from './merchant';
import { applyGoodIcons, collectGoodIcons, MerchantRound, mergeBackgroundMerchantRounds, mergeExternalRounds, parseMerchantHistory, recordMerchantRound, serializeMerchantHistory } from './merchant-history';
import { fetchExternalHistory, toExternalRounds } from './merchant-external';
import { loadGoodIconCache, resolveGoodIcons, saveGoodIconCache } from './merchant-good-icons';
import privateConfig from './private-config.json';
import type { MerchantSnapshot } from './rocom';

const FILE_NAME = 'merchant-history-v1.json';
// Android MerchantHistoryStore 独立写入，JS 只读。
const BACKGROUND_FILE_NAME = 'merchant-history-background-v1.json';
const RECENT_SYNC_INTERVAL_MS = 5 * 60 * 1000;
const FULL_SYNC_INTERVAL_MS = 24 * 60 * 60 * 1000;

let historyWrites = Promise.resolve();
let pendingSync: { force: boolean; promise: Promise<MerchantHistorySync> } | undefined;

async function readHistory(fileName: string): Promise<MerchantRound[]> {
  const file = new File(Paths.document, fileName);
  return file.exists ? parseMerchantHistory(await file.text()) : [];
}

export async function loadMerchantHistory(): Promise<MerchantRound[]> {
  await historyWrites;
  const [local, background] = await Promise.all([readHistory(FILE_NAME), readHistory(BACKGROUND_FILE_NAME)]);
  return mergeBackgroundMerchantRounds(local, background);
}

async function saveMerchantHistory(rounds: MerchantRound[]): Promise<void> {
  const destination = new File(Paths.document, FILE_NAME);
  const temporary = new File(`${destination.uri}.tmp`);
  try {
    temporary.write(serializeMerchantHistory(rounds));
    await temporary.move(destination, { overwrite: true });
  } finally {
    if (temporary.exists && temporary.uri !== destination.uri) temporary.delete();
  }
}

function updateLocalHistory(update: (current: MerchantRound[]) => MerchantRound[]): Promise<MerchantRound[]> {
  // 联网在队列外完成，写入前重新读取，保留同步期间前台或 Expo 任务新记下的轮次。
  const write = historyWrites.then(async () => {
    const current = await readHistory(FILE_NAME);
    const next = update(current);
    if (next !== current) await saveMerchantHistory(next);
    return next;
  });
  historyWrites = write.then(() => undefined, () => undefined);
  return write;
}

/**
 * 把本轮商品写进记录。同一轮重复读取时以最新商品为准；内容没变不落盘。
 * 记录失败不影响商人数据和提醒本身。
 */
export function recordMerchantHistory(
  snapshot: Pick<MerchantSnapshot, 'goods'>,
  now = Date.now(),
): Promise<MerchantRound[]> {
  return updateLocalHistory((rounds) => recordMerchantRound(rounds, snapshot, now));
}

export type MerchantHistorySync = {
  /** 本次新补进来的轮数 */
  added: number;
  rounds: MerchantRound[];
  error?: string;
};

export function syncMerchantHistory(force = false): Promise<MerchantHistorySync> {
  if (pendingSync) {
    if (!force || pendingSync.force) return pendingSync.promise;
    return pendingSync.promise.then(() => syncMerchantHistory(true));
  }
  const promise = syncExternalHistory(force).finally(() => { pendingSync = undefined; });
  pendingSync = { force, promise };
  return promise;
}

async function syncExternalHistory(force: boolean): Promise<MerchantHistorySync> {
  let current: MerchantRound[] = [];
  try {
    current = await loadMerchantHistory();
    const cache = await loadGoodIconCache();
    const now = Date.now();
    const full = force || !current.length || !cache.fullSyncAt || now - cache.fullSyncAt >= FULL_SYNC_INTERVAL_MS;
    const samePeriod = merchantPeriod(now).start === merchantPeriod(cache.syncedAt).start;
    if (!full && samePeriod && now - cache.syncedAt < RECENT_SYNC_INTERVAL_MS) return { added: 0, rounds: current };

    const { records, complete } = await fetchExternalHistory(full);
    const localIcons = collectGoodIcons(current);
    const external = toExternalRounds(records);
    const known = new Set(current.map((round) => round.start));
    const missing = new Set<string>();
    for (const round of external) {
      if (!full && known.has(round.start)) continue;
      for (const good of round.goods) {
        if (!localIcons[good.name] && !cache.icons[good.name]) missing.add(good.name);
      }
    }
    const fresh = missing.size ? await resolveGoodIcons([...missing], privateConfig.apiKey?.trim() ?? '') : {};
    // 本机记录里的官方商品图优先，其次是本次/上次查到的 wiki 图标。
    const icons = { ...fresh, ...cache.icons, ...localIcons };
    const background = await readHistory(BACKGROUND_FILE_NAME);
    const backgroundStarts = new Set(background.map((round) => round.start));
    const missingRounds = external.filter((round) => !backgroundStarts.has(round.start));
    let added = 0;
    const local = await updateLocalHistory((rounds) => {
      const merged = mergeExternalRounds(rounds, missingRounds);
      added = merged.added;
      return applyGoodIcons(merged.rounds, icons).rounds;
    });
    const rounds = mergeBackgroundMerchantRounds(local, background);
    try {
      await saveGoodIconCache({
        syncedAt: complete ? now : cache.syncedAt,
        fullSyncAt: full && complete && records.length > 0 ? now : cache.fullSyncAt,
        icons,
      });
    } catch {
      // 图标缓存写失败不影响记录本身。
    }
    return { added, rounds };
  } catch (error) {
    return {
      added: 0,
      rounds: current,
      error: error instanceof Error ? `往期同步失败：${error.message}` : '往期同步失败。',
    };
  }
}
