import * as SecureStore from 'expo-secure-store';
import type { PcapSnapshotResult } from './pcap-snapshot';
import { readDocument, writeDocument } from './document-write';
import { mergeLocalProfile, type LocalHomeSnapshot, type LocalProfile, type LocalPrismBag } from './local-profile';

// 本地个人档案：按 UID 分开存放，activeUid 是「我的」页面当前展示的账号。
// 一次抓包只会合并该 UID 的档案，不会清掉其他账号；缺失字段由 mergeLocalProfile 保留旧值。

export const LOCAL_PROFILE_STORE_FILE = 'local-profile-v1.json';
export const LOCAL_PROFILE_STORE_VERSION = 1;

export type LocalProfileStore = {
  version: typeof LOCAL_PROFILE_STORE_VERSION;
  activeUid?: string;
  // 账号可以先添加 UID，等导入后才有角色资料。
  uids: string[];
  // 原先全机共用的收藏只分配一次，沿用原文件和安全存储键。
  legacyCollectionsUid?: string;
  profiles: Record<string, LocalProfile>;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function validUid(value: unknown): value is string {
  return typeof value === 'string' && /^\d{5,20}$/.test(value);
}

function normalizePrismBag(value: unknown): LocalPrismBag | null {
  if (!isRecord(value) || typeof value.crystal !== 'number' || typeof value.normal !== 'number') return null;
  if (!Number.isFinite(value.crystal) || value.crystal < 0 || !Number.isFinite(value.normal) || value.normal < 0) return null;
  if (!isRecord(value.seasonal)) return null;
  const seasonal: Record<string, number> = {};
  for (const [name, count] of Object.entries(value.seasonal)) {
    if (typeof count === 'number' && Number.isFinite(count) && count >= 0) seasonal[name] = Math.floor(count);
  }
  return { crystal: Math.floor(value.crystal), normal: Math.floor(value.normal), seasonal };
}

function isSavedHome(value: unknown): value is LocalHomeSnapshot {
  if (!isRecord(value) || !Array.isArray(value.pets)) return false;
  if (typeof value.capturedAt !== 'number' || !Number.isSafeInteger(value.capturedAt) || value.capturedAt <= 0) return false;
  if (value.homeName !== undefined && typeof value.homeName !== 'string') return false;
  return value.pets.every((pet: unknown) => {
    if (!isRecord(pet) || typeof pet.name !== 'string' || !pet.name.trim()) return false;
    for (const key of ['heightCm', 'weightKg', 'voiceDb', 'heightPercent', 'weightPercent', 'voicePercent']) {
      if (pet[key] !== undefined && !Number.isFinite(pet[key])) return false;
    }
    for (const key of ['gender', 'variant', 'natureName', 'natureEffect', 'image', 'fallbackImage']) {
      if (pet[key] !== undefined && typeof pet[key] !== 'string') return false;
    }
    for (const key of ['medals', 'eggGroups', 'attributePoints']) {
      const items = pet[key];
      if (items !== undefined && (!Array.isArray(items) || items.some(item => typeof item !== 'string'))) return false;
    }
    return pet.haveEgg === undefined || typeof pet.haveEgg === 'boolean';
  });
}

function normalizeProfile(uid: string, value: unknown): LocalProfile | null {
  if (!isRecord(value)) return null;
  const capturedAt = value.capturedAt;
  if (typeof capturedAt !== 'number' || !Number.isSafeInteger(capturedAt) || capturedAt <= 0) return null;
  const profile: LocalProfile = { ...(value as unknown as LocalProfile), uid, capturedAt };
  if (profile.name !== undefined && typeof profile.name !== 'string') delete profile.name;
  for (const key of ['level', 'worldLevel', 'handbookCount', 'shiningCount', 'glassCount', 'petCount', 'handbookCapturedAt', 'petsCapturedAt', 'prismBagCapturedAt'] as const) {
    if (profile[key] !== undefined && (typeof profile[key] !== 'number' || !Number.isFinite(profile[key]))) delete profile[key];
  }
  if (profile.handbookNos !== undefined && !Array.isArray(profile.handbookNos)) delete profile.handbookNos;
  if (profile.pets !== undefined && !Array.isArray(profile.pets)) delete profile.pets;
  if (profile.home !== undefined && !isSavedHome(profile.home)) delete profile.home;
  if (profile.prismBag !== undefined) {
    const bag = normalizePrismBag(profile.prismBag);
    if (bag) profile.prismBag = bag;
    else delete profile.prismBag;
  }
  return profile;
}

/** 解析本地档案文件；文件不存在视为空档案。损坏的文件会抛错，而不是被当成空数据覆盖。 */
function decodeStore(text: string | null): { store: LocalProfileStore; migrated: boolean } {
  if (text === null) return { store: { version: LOCAL_PROFILE_STORE_VERSION, uids: [], profiles: {} }, migrated: false };
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new Error('本地档案文件格式异常。');
  }
  if (!isRecord(raw) || raw.version !== LOCAL_PROFILE_STORE_VERSION || !isRecord(raw.profiles)) {
    throw new Error('本地档案文件格式异常。');
  }
  const profiles: Record<string, LocalProfile> = {};
  for (const [uid, value] of Object.entries(raw.profiles)) {
    if (!validUid(uid)) continue;
    const profile = normalizeProfile(uid, value);
    if (profile) profiles[uid] = profile;
  }
  const uids = [...new Set([...(Array.isArray(raw.uids) ? raw.uids.filter(validUid) : []), ...Object.keys(profiles)])];
  const activeUid = validUid(raw.activeUid) && uids.includes(raw.activeUid) ? raw.activeUid : uids[0];
  const legacyCollectionsUid = validUid(raw.legacyCollectionsUid) && uids.includes(raw.legacyCollectionsUid) ? raw.legacyCollectionsUid : undefined;
  const store: LocalProfileStore = { version: LOCAL_PROFILE_STORE_VERSION, uids, activeUid, profiles, legacyCollectionsUid };
  return { store, migrated: Array.isArray(raw.uids) };
}

export function parseLocalProfileStore(text: string | null) {
  return decodeStore(text).store;
}

let cachedStore: LocalProfileStore | null = null;
let loading: Promise<LocalProfileStore> | undefined;
const listeners = new Set<() => void>();

export function subscribeAccounts(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export function peekLocalProfileStore() {
  return cachedStore;
}

function publish(store: LocalProfileStore) {
  cachedStore = store;
  listeners.forEach(listener => listener());
  return store;
}

async function persist(store: LocalProfileStore) {
  await writeDocument(LOCAL_PROFILE_STORE_FILE, JSON.stringify(store));
  return publish(store);
}

async function initialize() {
  const { store, migrated } = decodeStore(await readDocument(LOCAL_PROFILE_STORE_FILE));
  // uids 字段同时标记迁移完成。删除账号后不能从旧的家园绑定复活。
  if (migrated) return publish(store);
  const oldUid = await SecureStore.getItemAsync('rocom.bound-uid');
  if (validUid(oldUid) && !store.uids.includes(oldUid)) store.uids.push(oldUid);
  store.activeUid ??= store.uids[0];
  store.legacyCollectionsUid = store.activeUid;
  await persist(store);
  // 只有新文件保存成功后才清理旧键，清理失败也不会再拿它覆盖当前账号。
  if (oldUid) await SecureStore.deleteItemAsync('rocom.bound-uid').catch(() => undefined);
  return store;
}

export function loadLocalProfileStore(): Promise<LocalProfileStore> {
  if (cachedStore) return Promise.resolve(cachedStore);
  return loading ??= initialize().finally(() => { loading = undefined; });
}

export function collectionScope(store: LocalProfileStore, uid = store.activeUid): string {
  if (uid && uid === store.legacyCollectionsUid) return '';
  return uid ?? '';
}

// 切换、删除和整份快照写入串行执行。弹窗停留期间换号也要在锁内重新检查。
let pending = Promise.resolve();
function exclusive<T>(action: (store: LocalProfileStore) => Promise<T>): Promise<T> {
  const result = pending.then(loadLocalProfileStore).then(action);
  pending = result.then(() => undefined, () => undefined);
  return result;
}

export function selectAccount(uid: string) {
  return exclusive(async store => {
    if (!validUid(uid)) throw new Error('请输入 5–20 位数字 UID。');
    if (uid === store.activeUid) return;
    const uids = store.uids.includes(uid) ? store.uids : [...store.uids, uid];
    await persist({ ...store, uids, activeUid: uid, legacyCollectionsUid: store.uids.length ? store.legacyCollectionsUid : uid });
  });
}

export function deleteAccount(uid: string, clear: (scope: string) => Promise<void>) {
  return exclusive(async store => {
    if (!store.uids.includes(uid)) return;
    const uids = store.uids.filter(item => item !== uid);
    const profiles = { ...store.profiles };
    delete profiles[uid];
    await clear(collectionScope(store, uid));
    const legacyCollectionsUid = uid === store.legacyCollectionsUid ? undefined : store.legacyCollectionsUid;
    await persist({ ...store, profiles, uids, legacyCollectionsUid, activeUid: store.activeUid === uid ? uids[0] : store.activeUid });
  });
}

export function assertSnapshotAccount(uid: string | undefined, snapshot: Partial<PcapSnapshotResult>) {
  if (!uid) throw new Error('请先在「我的」添加账号。');
  const parts = [snapshot.account, snapshot.profile, snapshot.eggs, snapshot.glass].filter(part => part != null);
  if (!parts.length || parts.some(part => !validUid(part.uid))) throw new Error('无法确认文件所属 UID，请重新抓包。');
  const other = parts.find(part => part.uid !== uid);
  if (other) throw new Error(`文件属于 UID ${other.uid}，当前账号为 UID ${uid}。请在「我的」切换账号后重新读取。`);
}

export function applyAccountSnapshot(snapshot: Partial<PcapSnapshotResult>, writeCollections: (scope: string) => Promise<void>) {
  return exclusive(async store => {
    assertSnapshotAccount(store.activeUid, snapshot);
    await writeCollections(collectionScope(store));
    if (snapshot.profile) {
      const { uid } = snapshot.profile;
      const merged = mergeLocalProfile(store.profiles[uid], snapshot.profile);
      await persist({ ...store, profiles: { ...store.profiles, [uid]: merged } });
    }
  });
}
