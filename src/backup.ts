import * as SecureStore from 'expo-secure-store';
import { createEggCollectionStore, EggCounts, shinyEggs } from './shiny-eggs';
import { GlassRecord, loadGlassRecords, parseGlassRecords, saveGlassRecords } from './glass-store';

// 数据备份：把「异色蛋收集」与「炫彩统计」两块本机数据打包成一份 JSON，
// 用于备份或在多台设备之间迁移。异色蛋走 SecureStore，炫彩走本地文件。

const BACKUP_VERSION = 1;

export type BackupPayload = {
  uid?: string;
  app: string;
  version: number;
  exportedAt: string;
  shinyEggs: Record<string, number>;
  glass: GlassRecord[];
};

export async function exportBackup(uid: string, scope: string): Promise<string> {
  const shinyEggs = await createEggCollectionStore(SecureStore, scope).load();
  const glass = await loadGlassRecords(scope);
  const payload: BackupPayload = {
    uid: uid || undefined,
    app: 'roco-home',
    version: BACKUP_VERSION,
    exportedAt: new Date().toISOString(),
    shinyEggs,
    glass,
  };
  return JSON.stringify(payload);
}

function parseBackup(json: string, uid: string): { shinyEggs?: EggCounts; glass?: GlassRecord[] } {
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch {
    throw new Error('内容不是有效的 JSON，请确认已完整复制。');
  }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error('数据格式不正确。');
  const obj = raw as Record<string, unknown>;
  if (obj.uid !== undefined && obj.uid !== uid) throw new Error('备份 UID 与当前账号不一致，请先切换账号。');
  if ((obj.app !== undefined && obj.app !== 'roco-home') ||
      (obj.version !== undefined && obj.version !== BACKUP_VERSION)) throw new Error('不支持此备份的来源或版本。');
  if (obj.shinyEggs === undefined && obj.glass === undefined) throw new Error('未找到可导入的收藏数据。');
  const result: { shinyEggs?: EggCounts; glass?: GlassRecord[] } = {};
  if (obj.shinyEggs !== undefined) {
    const eggRaw = obj.shinyEggs;
    if (!eggRaw || typeof eggRaw !== 'object' || Array.isArray(eggRaw)) throw new Error('异色蛋数据格式不正确。');
    const validIds = new Set(shinyEggs.map((egg) => egg.id));
    result.shinyEggs = {};
    for (const [id, count] of Object.entries(eggRaw)) {
      if (!validIds.has(id)) throw new Error('备份包含本版本不认识的异色蛋，请确认应用版本。');
      // 旧版手工备份可能使用整数字符串；不将空值或布尔值转成 0/1。
      const value = typeof count === 'string' && /^\d+$/.test(count) ? Number(count) : count;
      if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0) throw new Error('收集数量格式异常。');
      if (value > 0) result.shinyEggs[id] = value;
    }
  }
  if (obj.glass !== undefined) {
    if (!Array.isArray(obj.glass)) throw new Error('炫彩数据格式不正确。');
    result.glass = parseGlassRecords(obj.glass, true);
  }
  return result;
}

export async function importBackup(json: string, uid: string, scope: string): Promise<{ eggs: number; glass: number }> {
  const data = parseBackup(json, uid); // Validate ALL sections before replacing even the first season.
  const previous = new Map<string, string | null>();
  const transactionalEggs = createEggCollectionStore({
    getItemAsync: SecureStore.getItemAsync,
    async setItemAsync(key, value) {
      const old = await SecureStore.getItemAsync(key);
      if (old === value) return;
      previous.set(key, old);
      await SecureStore.setItemAsync(key, value);
    },
  }, scope);
  try {
    if (data.shinyEggs) await transactionalEggs.replaceAll(data.shinyEggs);
    // Last operation: on failure the previous glass document remains in place.
    if (data.glass) await saveGlassRecords(scope, data.glass);
  } catch (cause) {
    let rollbackFailed = false;
    for (const [key, old] of [...previous].reverse()) {
      try {
        if (await SecureStore.getItemAsync(key) === old) continue;
        if (old === null) await SecureStore.deleteItemAsync(key);
        else await SecureStore.setItemAsync(key, old);
      } catch { rollbackFailed = true; }
    }
    if (rollbackFailed) throw new Error('导入失败，部分异色蛋记录未能还原。请保留原备份，检查设备存储后重新导入。');
    throw cause;
  }
  return {
    eggs: Object.values(data.shinyEggs ?? {}).reduce((sum, count) => sum + count, 0),
    glass: (data.glass ?? []).reduce((sum, record) => sum + record.cards.reduce((s, entry) => s + entry.count, 0), 0),
  };
}
