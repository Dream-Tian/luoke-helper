import * as SecureStore from 'expo-secure-store';
import { createEggCollectionStore } from './shiny-eggs';
import { GlassRecord, loadGlassRecords, parseGlassRecords, saveGlassRecords } from './glass-store';

// 数据备份：把「异色蛋收集」与「炫彩统计」两块本机数据打包成一份 JSON，
// 用于备份或在多台设备之间迁移。异色蛋走 SecureStore，炫彩走本地文件。

const eggStore = createEggCollectionStore(SecureStore);
const BACKUP_VERSION = 1;

export type BackupPayload = {
  app: string;
  version: number;
  exportedAt: string;
  shinyEggs: Record<string, number>;
  glass: GlassRecord[];
};

export async function exportBackup(): Promise<string> {
  const shinyEggs = await eggStore.load();
  const glass = await loadGlassRecords();
  const payload: BackupPayload = {
    app: 'roco-home',
    version: BACKUP_VERSION,
    exportedAt: new Date().toISOString(),
    shinyEggs,
    glass,
  };
  return JSON.stringify(payload);
}

export async function importBackup(json: string): Promise<{ eggs: number; glass: number }> {
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch {
    throw new Error('内容不是有效的 JSON，请确认已完整复制。');
  }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error('数据格式不正确。');
  const obj = raw as Record<string, unknown>;
  let eggs = 0;
  let glass = 0;
  if (obj.shinyEggs !== undefined) {
    const eggRaw = obj.shinyEggs;
    if (!eggRaw || typeof eggRaw !== 'object' || Array.isArray(eggRaw)) throw new Error('异色蛋数据格式不正确。');
    const next = await eggStore.replaceAll(eggRaw as Record<string, unknown>);
    eggs = Object.values(next).reduce((sum, count) => sum + count, 0);
  }
  if (obj.glass !== undefined) {
    if (!Array.isArray(obj.glass)) throw new Error('炫彩数据格式不正确。');
    const records = parseGlassRecords(obj.glass);
    saveGlassRecords(records);
    glass = records.reduce((sum, record) => sum + record.cards.reduce((s, entry) => s + entry.count, 0), 0);
  }
  return { eggs, glass };
}
