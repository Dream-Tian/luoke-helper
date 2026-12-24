import { readDocument, writeDocument } from './document-write';

// 上一次成功结果的本地快照：进入页面先显示旧内容，再在后台刷新（stale-while-revalidate）。
// 读取失败 / 格式不符一律当作没有缓存，不影响正常的网络请求。

export type LocalSnapshot<T> = { savedAt: number; data: T };

export async function readLocalSnapshot<T>(
  name: string,
  accept: (value: unknown) => value is T,
): Promise<LocalSnapshot<T> | null> {
  try {
    const text = await readDocument(name);
    if (text === null) return null;
    const raw: unknown = JSON.parse(text);
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
    const record = raw as { savedAt?: unknown; data?: unknown };
    if (typeof record.savedAt !== 'number' || !Number.isFinite(record.savedAt)) return null;
    if (!accept(record.data)) return null;
    return { savedAt: record.savedAt, data: record.data };
  } catch {
    return null;
  }
}

export async function writeLocalSnapshot<T>(name: string, data: T): Promise<void> {
  try {
    await writeDocument(name, JSON.stringify({ savedAt: Date.now(), data }));
  } catch {
    // 缓存写不进去不影响已经显示的数据。
  }
}

export function isSavedArray(value: unknown): value is unknown[] {
  return Array.isArray(value);
}
