import { readDocument, writeDocument } from './document-write';
import { mergeLocalProfile, type LocalProfile, type LocalPrismBag } from './local-profile';

// 本地个人档案：按 UID 分开存放，activeUid 是「我的」页面当前展示的账号。
// 一次抓包只会合并该 UID 的档案，不会清掉其他账号；缺失字段由 mergeLocalProfile 保留旧值。

export const LOCAL_PROFILE_STORE_FILE = 'local-profile-v1.json';
export const LOCAL_PROFILE_STORE_VERSION = 1;

export type LocalProfileStore = {
  version: typeof LOCAL_PROFILE_STORE_VERSION;
  activeUid?: string;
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
  if (profile.prismBag !== undefined) {
    const bag = normalizePrismBag(profile.prismBag);
    if (bag) profile.prismBag = bag;
    else delete profile.prismBag;
  }
  return profile;
}

/** 解析本地档案文件；文件不存在视为空档案。损坏的文件会抛错，而不是被当成空数据覆盖。 */
export function parseLocalProfileStore(text: string | null): LocalProfileStore {
  if (text === null) return { version: LOCAL_PROFILE_STORE_VERSION, profiles: {} };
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
  const activeUid = typeof raw.activeUid === 'string' && profiles[raw.activeUid] ? raw.activeUid : Object.keys(profiles)[0];
  return activeUid ? { version: LOCAL_PROFILE_STORE_VERSION, activeUid, profiles } : { version: LOCAL_PROFILE_STORE_VERSION, profiles };
}

// 内存缓存：同一会话内多个页面（我的 / 图鉴 / 名片）共用一次读盘结果；
// 写入时同步更新缓存，避免刚导入完又读到旧数据。
let cachedStore: LocalProfileStore | null = null;

export function peekLocalProfileStore(): LocalProfileStore | null {
  return cachedStore;
}

export function peekActiveLocalProfile(): LocalProfile | null {
  if (!cachedStore?.activeUid) return null;
  return cachedStore.profiles[cachedStore.activeUid] ?? null;
}

export async function loadLocalProfileStore(): Promise<LocalProfileStore> {
  if (cachedStore) return cachedStore;
  const parsed = parseLocalProfileStore(await readDocument(LOCAL_PROFILE_STORE_FILE));
  cachedStore = parsed;
  return parsed;
}

export async function saveLocalProfileStore(store: LocalProfileStore): Promise<void> {
  await writeDocument(LOCAL_PROFILE_STORE_FILE, JSON.stringify(store));
  cachedStore = store;
}

/** 当前「我的」页面展示的本地档案。 */
export async function loadActiveLocalProfile(): Promise<LocalProfile | null> {
  const store = await loadLocalProfileStore();
  return store.activeUid ? store.profiles[store.activeUid] ?? null : null;
}

/** 该 UID 之前存档的本地档案（用于预览合并结果）。 */
export async function loadLocalProfileForUid(uid: string): Promise<LocalProfile | undefined> {
  const store = await loadLocalProfileStore();
  return store.profiles[uid];
}

/**
 * 把一次抓包得到的档案按 UID 合并写入，并设为当前账号。
 * 同一 UID 的旧数据保留缺失字段；其他 UID 的档案原样保留。
 */
export async function saveLocalProfile(profile: LocalProfile): Promise<LocalProfile> {
  if (!validUid(profile.uid)) throw new Error('本地档案缺少有效的玩家 UID。');
  const store = await loadLocalProfileStore();
  const merged = mergeLocalProfile(store.profiles[profile.uid], profile);
  const profiles = { ...store.profiles, [profile.uid]: merged };
  await saveLocalProfileStore({ ...store, activeUid: profile.uid, profiles });
  return merged;
}
