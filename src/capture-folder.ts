import { File } from 'expo-file-system';
import { readPcapOwner } from './pcap-snapshot';
import nativeFolder, { type CaptureFile, type CaptureFolder } from '../modules/capture-folder';
import { readDocument, removeDocument, writeDocument } from './document-write';

const SETTINGS = 'capture-folder-v1.json';
// 现有解析器会将整份文件读入内存。限制自动读取，手动导入仍按原来的方式处理。
const AUTO_READ_LIMIT = 32 * 1024 * 1024;
export const captureFolderAvailable = nativeFolder != null;
export type CaptureTarget = 'profile' | 'eggs' | 'glass';
type Settings = {
  folder: CaptureFolder;
  imported?: Partial<Record<CaptureTarget, CaptureFile>>; // 旧版记录只对完全相同的文件生效
  importedByUid?: Record<string, Partial<Record<CaptureTarget, CaptureFile>>>;
};

export type CaptureStatus = {
  folder?: CaptureFolder;
  file?: CaptureFile;
  pending?: boolean;
  error?: string;
};

async function settings(): Promise<Settings | null> {
  const text = await readDocument(SETTINGS);
  if (!text) return null;
  const value = JSON.parse(text);
  if (typeof value?.folder?.uri !== 'string' || !value.folder.uri.startsWith('content://')
    || typeof value.folder.name !== 'string') throw new Error('文件夹设置已损坏。');
  return value;
}

export async function chooseCaptureFolder(): Promise<boolean> {
  if (!nativeFolder) return false;
  const previous = await settings().catch(() => null);
  const folder = await nativeFolder.pickFolder();
  if (!folder) return false;
  const same = previous?.folder.uri === folder.uri;
  try {
    await writeDocument(SETTINGS, JSON.stringify(same ? { ...previous, folder } : { folder }));
  } catch (error) {
    if (!same) await nativeFolder.releaseFolder(folder.uri);
    throw error;
  }
  if (!same) owners.clear();
  if (previous && !same) await nativeFolder.releaseFolder(previous.folder.uri);
  return true;
}

export async function forgetCaptureFolder(): Promise<void> {
  const previous = await settings();
  if (previous) await nativeFolder?.releaseFolder(previous.folder.uri);
  await removeDocument(SETTINGS);
  owners.clear();
}

export function sameCapture(a: CaptureFile | undefined, b: CaptureFile): boolean {
  return a?.uri === b.uri && a.size === b.size && a.modifiedAt === b.modifiedAt;
}

// 只在本次运行中缓存已确认的归属，重写、删除文件或更换目录后失效。
type Owner = { uid: string; capturedAt: number };
type CaptureInfo = { file: CaptureFile; owner?: Owner; error?: string };
const owners = new Map<string, CaptureInfo>();
const CHANGED = '文件有变动，请等文件保存完毕后重新检测。';
const pause = () => new Promise<void>(resolve => setTimeout(resolve, 1000));

function checkSize(file: CaptureFile) {
  if (file.size < 0 || file.size > AUTO_READ_LIMIT) {
    throw new Error('文件超过 32 MB 或大小未知，请手动选择文件。');
  }
  if (file.size < 24) throw new Error('文件尚未写完整，请等文件保存完毕后再检测。');
}

async function confirmUnchanged(file: CaptureFile) {
  const config = await settings();
  if (!config || !nativeFolder || !file.uri.startsWith(config.folder.uri + '/')) throw new Error(CHANGED);
  const files = await nativeFolder.scanFolder(config.folder.uri);
  if (!files.some(candidate => sameCapture(candidate, file))) throw new Error(CHANGED);
}

async function readBytes(file: CaptureFile, active: () => boolean) {
  if (!active()) throw new Error(CHANGED);
  const bytes = await new File(file.uri).bytes();
  if (!active() || bytes.byteLength !== file.size) throw new Error(CHANGED);
  await confirmUnchanged(file);
  return bytes;
}

async function identifyCapture(file: CaptureFile, active: () => boolean) {
  const bytes = await readBytes(file, active);
  const info: CaptureInfo = { file };
  try {
    info.owner = await readPcapOwner(bytes, active);
  } catch (cause) {
    info.error = cause instanceof Error ? cause.message : '无法确认抓包所属账号。';
  }
  if (active()) owners.set(file.uri, info);
  return info;
}

/** 红点和更新页共用同一选择规则。其他账号的新文件不会遮住当前账号的待导入文件。 */
export async function checkCaptureFolder(
  target: CaptureTarget, uid: string, active = () => true, profileTime?: number,
): Promise<CaptureStatus> {
  if (!nativeFolder || !uid || !active()) return {};
  let config;
  try {
    config = await settings();
  } catch {
    return { error: '无法读取文件夹设置，请重新授权。' };
  }
  if (!config || !active()) return {};
  const { folder } = config;
  let files: CaptureFile[];
  try {
    files = await nativeFolder.scanFolder(folder.uri);
  } catch {
    return { folder, error: '无法访问已授权的文件夹，请检查目录是否存在，或重新授权。' };
  }
  const present = new Map(files.map(file => [file.uri, file]));
  for (const [uri, cached] of owners) {
    if (!sameCapture(present.get(uri), cached.file)) owners.delete(uri);
  }
  // 文件名可以改，按修改时间倒序，同一时间用 URI 确定顺序。
  files.sort((a, b) => b.modifiedAt - a.modifiedAt || b.uri.localeCompare(a.uri));
  const last = config.importedByUid?.[uid]?.[target];
  let stable: Map<string, CaptureFile> | undefined;
  let error: string | undefined;
  for (const file of files) {
    if (!active()) return {};
    if (sameCapture(last, file)) return { folder, file, pending: false };
    let info = owners.get(file.uri);
    if (info && !sameCapture(info.file, file)) info = undefined;
    if (!info) {
      try {
        checkSize(file);
        // 同一轮只等待一次。比较两次扫描的大小、修改时间，跳过仍在写入的文件。
        if (!stable) {
          await pause();
          if (!active()) return {};
          stable = new Map((await nativeFolder.scanFolder(folder.uri)).map(item => [item.uri, item]));
        }
        if (!sameCapture(stable.get(file.uri), file)) throw new Error(CHANGED);
        info = await identifyCapture(file, active);
        if (!active()) return {};
      } catch (cause) {
        error ??= cause instanceof Error ? cause.message : '读取文件失败，请重新检测。';
        continue;
      }
    }
    if (!info.owner) {
      error ??= info.error;
      continue;
    }
    if (info.owner.uid !== uid) continue;
    const pending = !sameCapture(config.imported?.[target], file)
      && (!last || file.modifiedAt >= last.modifiedAt)
      && (target !== 'profile' || !profileTime || info.owner.capturedAt > profileTime);
    return { folder, file, pending };
  }
  return { folder, pending: false, error: error ?? (files.length ? `没有找到当前账号 UID ${uid} 的抓包。` : undefined) };
}

/** 只有实际写入成功的部分才记录，取消预览、导入失败均可再次尝试。 */
export async function markCaptureImported(file: CaptureFile, targets: CaptureTarget[], uid: string): Promise<void> {
  const config = await settings();
  if (!config || !uid || !file.uri.startsWith(config.folder.uri + '/')) return;
  const imported = { ...config.importedByUid?.[uid] };
  for (const target of targets) imported[target] = file;
  const importedByUid = { ...config.importedByUid, [uid]: imported };
  await writeDocument(SETTINGS, JSON.stringify({ ...config, importedByUid }));
}

export async function verifyCapture(file: CaptureFile, target: CaptureTarget, uid: string): Promise<void> {
  const next = await checkCaptureFolder(target, uid);
  if (!sameCapture(next.file, file)) throw new Error(CHANGED);
}

export async function readStableCapture(file: CaptureFile, active = () => true): Promise<Uint8Array> {
  checkSize(file);
  // 已识别的文件刚刚经过稳定性检查，预览仍要重新读内容并在写入前核对 UID。
  if (!sameCapture(owners.get(file.uri)?.file, file)) await pause();
  if (!active()) throw new Error(CHANGED);
  await confirmUnchanged(file);
  return readBytes(file, active);
}
