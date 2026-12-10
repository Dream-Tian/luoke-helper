import { readDocument, removeDocument, writeDocument } from './document-write';
import { EGG_HISTORY_LIMIT, EGG_HISTORY_VERSION, EggHistoryEntry, eggHistoryKey, parseEggHistory, removeEggHistoryEntry, serializeEggHistory } from './egg-history';

const HISTORY = 'egg-query-history-v1.json';
const PENDING = 'egg-query-history-pending-v1.json';
let queue: Promise<void> = Promise.resolve();

function exclusive<T>(job: () => Promise<T>): Promise<T> {
  const result = queue.then(job);
  queue = result.then(() => undefined, () => undefined);
  return result;
}

async function read(name: string): Promise<EggHistoryEntry[]> {
  const text = await readDocument(name);
  if (text === null) return [];
  const raw = JSON.parse(text);
  if (raw?.version !== EGG_HISTORY_VERSION || !Array.isArray(raw.entries)) throw new Error('无法识别历史文件。');
  const entries = parseEggHistory(text);
  if (entries.length !== raw.entries.length) throw new Error('历史记录不完整。');
  return entries;
}

function merge(newest: EggHistoryEntry[], older: EggHistoryEntry[]) {
  const seen = new Set<string>();
  return [...newest, ...older].filter((entry) => {
    const key = eggHistoryKey(entry.result);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  }).slice(0, EGG_HISTORY_LIMIT);
}

async function recover(pending: EggHistoryEntry[]): Promise<EggHistoryEntry[]> {
  const previous = await read(HISTORY); // Cannot substitute an empty list on an I/O error.
  if (!pending.length) return previous;
  const merged = merge(pending, previous);
  await writeDocument(HISTORY, serializeEggHistory(merged));
  // Replaying the same entries after a crash before cleanup is idempotent.
  await removeDocument(PENDING);
  return merged;
}

export function loadEggHistory() {
  return exclusive(async () => recover(await read(PENDING)));
}

export function appendEggHistory(entry: EggHistoryEntry) {
  return exclusive(async () => {
    const pending = merge([entry], await read(PENDING));
    await writeDocument(PENDING, serializeEggHistory(pending));
    try { return await recover(pending); }
    catch { throw new Error('新查询已暂存；原历史未能完成合并，请重试读取。'); }
  });
}

export function deleteSavedEggHistory(id?: string) {
  return exclusive(async () => {
    const current = await recover(await read(PENDING));
    const next = id === undefined ? [] : removeEggHistoryEntry(current, id);
    await writeDocument(HISTORY, serializeEggHistory(next));
    return next;
  });
}
