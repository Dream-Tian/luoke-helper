import * as Crypto from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';
import privateConfig from '../private-config.json';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityItem, AnnouncementDetail, AnnouncementItem, bindGameUid, bindLoginSession, BreedGender, CollectionKind, CollectionPet, EggBreedResult, EggPoolFilter, EggSizeGuideEntry, EggSizeResult, queryActivities, queryAnnouncementDetail, queryAnnouncements, queryRedeemCodes, queryWorldInfo, WorldSnapshot, LoginTicket, MerchantSnapshot, PlayerProfile, pollLogin, Provider, QueryResult, queryCollectionPets, queryEggSizeGuide as requestEggSizeGuide, queryGlassInventory, queryHome, queryHomeScene, queryPlayerProfile, searchEggBySize, searchEggPartners, startLogin, HomeSceneSnapshot } from '../rocom';
import { addEggHistoryEntry, EggHistoryEntry, removeEggHistoryEntry } from '../egg-history';
import { loadEggHistory, saveEggHistory } from '../egg-history-storage';
import { bundledRedeemCodes, mergeRedeemCodes, RedeemCode } from '../redeem-codes';
import { useMerchant } from '../hooks/useMerchant';
import { MerchantAlertProvider } from './MerchantAlertContext';

import { GlassInventory } from '../glass';

const API_KEY_STORE = 'rocom.api-key';
const USER_ID_STORE = 'rocom.user-identifier';
const BOUND_UID_STORE = 'rocom.bound-uid';
const HOME_PERMISSION_STORE = 'rocom.allow-home-view';
const LOGIN_TOKEN_STORE = 'rocom.framework-token';
const LOGIN_PROVIDER_STORE = 'rocom.login-provider';
const PROFILE_REFRESH_MS = 5 * 60 * 1000;
// 公告与活动属低频变化内容，短时间内重复进页面直接用内存缓存。
const NEWS_CACHE_MS = 5 * 60 * 1000;
const NEWS_PAGE_SIZE = 20;
// 兑换码来自公告扫描，一次要读多条详情，缓存久一点避免反复请求。
const REDEEM_CACHE_MS = 30 * 60 * 1000;

export type QrDisplay = { value: string; mode: 'image' | 'code' };

function getQrDisplay(value: string): QrDisplay {
  if (value.startsWith('data:image/')) return { value, mode: 'image' };
  if (/^[A-Za-z0-9+/=]{120,}$/.test(value)) return { value: `data:image/png;base64,${value}`, mode: 'image' };
  if (/^https?:\/\//i.test(value) && /\.(png|jpe?g|webp)(\?|$)/i.test(value)) return { value, mode: 'image' };
  return { value, mode: 'code' };
}

type AccountContextValue = {
  ready: boolean;
  apiKeyConfigured: boolean;
  loggedIn: boolean;
  loginProvider: Provider | null;
  loginBusy: boolean;
  authMessage: string;
  beginLogin: (provider: Provider) => Promise<void>;
  logout: () => Promise<void>;
  qrModalVisible: boolean;
  qrDisplay: QrDisplay | null;
  qrTitle: string;
  qrMessage: string;
  closeQrModal: () => void;
};

type HomeContextValue = {
  ready: boolean;
  uid: string;
  setUid: (value: string) => void;
  bindUid: (value: string) => Promise<boolean>;
  homeAllowed: boolean;
  setHomeAllowed: (value: boolean) => Promise<void>;
  homeResult: QueryResult | null;
  homeBusy: boolean;
  homeError: string;
  queryHomeData: () => Promise<boolean>;
  scene: HomeSceneSnapshot | null;
  sceneBusy: boolean;
  sceneError: string;
  refreshScene: (force?: boolean) => Promise<void>;
};

type DashboardContextValue = {
  apiKeyConfigured: boolean;
  merchant: MerchantSnapshot | null;
  merchantBusy: boolean;
  merchantError: string;
  refreshMerchant: (refresh?: boolean) => Promise<void>;
  eggBusy: boolean;
  eggError: string;
  eggProgress: string;
  queryEgg: (height: string, weight: string, pool?: EggPoolFilter) => Promise<boolean>;
  queryEggSizeGuide: (onProgress?: (completed: number, total: number) => void) => Promise<EggSizeGuideEntry[]>;
  breedBusy: boolean;
  breedError: string;
  breedProgress: string;
  queryBreed: (name: string, gender?: BreedGender) => Promise<boolean>;
};

type EggResultsContextValue = Pick<DashboardContextValue, 'eggBusy' | 'eggError'> & { eggResult: EggSizeResult | null };
type EggBreedResultsContextValue = Pick<DashboardContextValue, 'breedBusy' | 'breedError'> & { breedResult: EggBreedResult | null };
type EggHistoryContextValue = {
  eggHistory: EggHistoryEntry[];
  eggHistoryError: string;
  selectEggHistoryEntry: (entry: EggHistoryEntry) => void;
  deleteEggHistoryEntry: (id: string) => Promise<void>;
  clearEggHistory: () => Promise<void>;
};

type WorldContextValue = {
  ready: boolean;
  uid: string;
  world: WorldSnapshot | null;
  worldBusy: boolean;
  worldError: string;
  refreshWorld: (force?: boolean) => Promise<void>;
};

type ProfileContextValue = {
  profile: PlayerProfile | null;
  profileBusy: boolean;
  profileError: string;
  refreshProfile: (force?: boolean) => Promise<void>;
};

type CollectionContextValue = {
  collection: CollectionPet[];
  collectionKind: CollectionKind | null;
  collectionBusy: boolean;
  collectionError: string;
  loadCollection: (kind: CollectionKind, force?: boolean) => Promise<void>;
};

type GlassContextValue = {
  inventory: GlassInventory | null;
  glassBusy: boolean;
  glassError: string;
  glassProgress: string;
  zone: 0 | 1;
  zoneLabel: string;
  refreshGlass: (force?: boolean) => Promise<void>;
};

type NewsContextValue = {
  announcements: AnnouncementItem[];
  newsBusy: boolean;
  newsError: string;
  newsHasMore: boolean;
  refreshNews: (force?: boolean) => Promise<void>;
  loadMoreNews: () => Promise<void>;
  detail: AnnouncementDetail | null;
  detailBusy: boolean;
  detailError: string;
  openAnnouncement: (threadId: string) => Promise<void>;
  closeAnnouncement: () => void;
  activities: ActivityItem[];
  activitiesBusy: boolean;
  activitiesError: string;
  refreshActivities: (force?: boolean) => Promise<void>;
};

type RedeemContextValue = {
  /** 内置种子 + 公告扫描结果合并后的兑换码 */
  redeemCodes: RedeemCode[];
  redeemBusy: boolean;
  redeemError: string;
  /** 最近一次成功扫描公告的时间 */
  redeemScannedAt?: number;
  refreshRedeemCodes: (force?: boolean) => Promise<void>;
};

const GlassContext = createContext<GlassContextValue | null>(null);
const NewsContext = createContext<NewsContextValue | null>(null);
const RedeemContext = createContext<RedeemContextValue | null>(null);
const AccountContext = createContext<AccountContextValue | null>(null);
const HomeContext = createContext<HomeContextValue | null>(null);
const DashboardContext = createContext<DashboardContextValue | null>(null);
const EggResultsContext = createContext<EggResultsContextValue | null>(null);
const EggBreedResultsContext = createContext<EggBreedResultsContextValue | null>(null);
const EggHistoryContext = createContext<EggHistoryContextValue | null>(null);
const WorldContext = createContext<WorldContextValue | null>(null);
const ProfileContext = createContext<ProfileContextValue | null>(null);
const CollectionContext = createContext<CollectionContextValue | null>(null);
const AuthSessionContext = createContext(false);
const SettingsVisibilityContext = createContext(false);
const SettingsActionsContext = createContext<{ openSettings: () => void; closeSettings: () => void } | null>(null);

export function AppProvider({ children }: React.PropsWithChildren) {
  const apiKeyRef = useRef(privateConfig.apiKey.trim());
  const userIdentifierRef = useRef('');
  const frameworkTokenRef = useRef('');
  const pollInFlight = useRef(false);
  const [ready, setReady] = useState(false);
  const [apiKeyConfigured, setApiKeyConfigured] = useState(false);
  const [loggedIn, setLoggedIn] = useState(false);
  const [loginProvider, setLoginProvider] = useState<Provider | null>(null);
  const [loginBusy, setLoginBusy] = useState(false);
  const [loginTicket, setLoginTicket] = useState<(LoginTicket & { provider: Provider; expiresAt: number }) | null>(null);
  const [qrDisplay, setQrDisplay] = useState<QrDisplay | null>(null);
  const [qrModalVisible, setQrModalVisible] = useState(false);
  const [qrMessage, setQrMessage] = useState('');
  const [authMessage, setAuthMessage] = useState('');
  const [settingsVisible, setSettingsVisible] = useState(false);
  const openSettings = useCallback(() => setSettingsVisible(true), []);
  const closeSettings = useCallback(() => setSettingsVisible(false), []);
  const settingsActions = useMemo(() => ({ openSettings, closeSettings }), [openSettings, closeSettings]);
  const [uid, setUidState] = useState('');
  const [homeAllowed, setHomeAllowedState] = useState(false);
  const [homeResult, setHomeResult] = useState<QueryResult | null>(null);
  const [homeBusy, setHomeBusy] = useState(false);
  const [homeError, setHomeError] = useState('');
  const homeRequest = useRef(0);
  const [scene, setScene] = useState<HomeSceneSnapshot | null>(null);
  const [sceneBusy, setSceneBusy] = useState(false);
  const [sceneError, setSceneError] = useState('');
  const sceneRef = useRef<HomeSceneSnapshot | null>(null);
  const sceneRequest = useRef(0);
  const sceneInFlight = useRef<{ uid: string; promise: Promise<void> } | null>(null);
  const [profile, setProfile] = useState<PlayerProfile | null>(null);
  const [profileBusy, setProfileBusy] = useState(false);
  const [profileError, setProfileError] = useState('');
  const profileRequest = useRef(0);
  const profileRef = useRef<PlayerProfile | null>(null);
  const profileAttemptAt = useRef<{ uid: string; at: number } | null>(null);
  const profileInFlight = useRef<{ uid: string; promise: Promise<void> } | null>(null);
  const [collection, setCollection] = useState<CollectionPet[]>([]);
  const [collectionKind, setCollectionKind] = useState<CollectionKind | null>(null);
  const [collectionBusy, setCollectionBusy] = useState(false);
  const [collectionError, setCollectionError] = useState('');
  const collectionCache = useRef(new Map<string, { uid: string; kind: CollectionKind; at: number; pets: CollectionPet[] }>());
  const collectionInFlight = useRef(new Map<string, Promise<void>>());
  const collectionRequest = useRef(0);
  const [inventory, setInventory] = useState<GlassInventory | null>(null);
  const [glassBusy, setGlassBusy] = useState(false);
  const [glassError, setGlassError] = useState('');
  const [glassProgress, setGlassProgress] = useState('');
  const glassCache = useRef(new Map<number, GlassInventory>());
  const glassPending = useRef(new Map<number, Promise<void>>());
  const glassRequest = useRef(0);
  const glassSession = useRef(0);
  const resetGlass = useCallback(() => {
    glassSession.current += 1;
    glassRequest.current += 1;
    glassCache.current.clear();
    glassPending.current.clear();
    setInventory(null);
    setGlassBusy(false);
    setGlassError('');
    setGlassProgress('');
  }, []);
  const [world, setWorld] = useState<WorldSnapshot | null>(null);
  const [worldBusy, setWorldBusy] = useState(false);
  const [worldError, setWorldError] = useState('');
  const worldRef = useRef<WorldSnapshot | null>(null);
  const worldRequest = useRef(0);
  const worldInFlight = useRef<{ uid: string; promise: Promise<void> } | null>(null);
  const [eggResult, setEggResult] = useState<EggSizeResult | null>(null);
  const [eggBusy, setEggBusy] = useState(false);
  const [eggError, setEggError] = useState('');
  const [eggProgress, setEggProgress] = useState('');
  const [eggHistory, setEggHistory] = useState<EggHistoryEntry[]>([]);
  const [eggHistoryError, setEggHistoryError] = useState('');
  const eggHistoryRef = useRef<EggHistoryEntry[]>([]);
  const eggHistoryWrite = useRef<Promise<void>>(Promise.resolve());
  const [breedResult, setBreedResult] = useState<EggBreedResult | null>(null);
  const [breedBusy, setBreedBusy] = useState(false);
  const [breedError, setBreedError] = useState('');
  const [breedProgress, setBreedProgress] = useState('');

  const resetWorld = useCallback(() => {
    worldRequest.current += 1;
    worldInFlight.current = null;
    worldRef.current = null;
    setWorld(null);
    setWorldError('');
    setWorldBusy(false);
  }, []);


  const setUid = useCallback((value: string) => {
    resetWorld();
    sceneRequest.current += 1;
    sceneInFlight.current = null;
    sceneRef.current = null;
    setScene(null);
    setSceneError('');
    setSceneBusy(false);
    setUidState(value);
  }, [resetWorld]);

  const credentials = useCallback(async (withToken = true) => {
    const apiKey = apiKeyRef.current;
    const userIdentifier = userIdentifierRef.current || await SecureStore.getItemAsync(USER_ID_STORE) || '';
    if (!apiKey) throw new Error('此安装包未内置有效的 API Key，请重新构建。');
    if (!userIdentifier) throw new Error('设备标识尚未准备好，请稍后重试。');
    return { apiKey, userIdentifier, ...(withToken && frameworkTokenRef.current ? { frameworkToken: frameworkTokenRef.current } : {}) };
  }, []);

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        let userIdentifier = await SecureStore.getItemAsync(USER_ID_STORE);
        if (!userIdentifier) {
          userIdentifier = `mobile-${Crypto.randomUUID()}`;
          await SecureStore.setItemAsync(USER_ID_STORE, userIdentifier);
        }
        userIdentifierRef.current = userIdentifier;
        await SecureStore.setItemAsync(API_KEY_STORE, apiKeyRef.current);
        const [savedUid, savedPermission, savedFrameworkToken, savedProvider, savedHistory] = await Promise.all([
          SecureStore.getItemAsync(BOUND_UID_STORE),
          SecureStore.getItemAsync(HOME_PERMISSION_STORE),
          SecureStore.getItemAsync(LOGIN_TOKEN_STORE),
          SecureStore.getItemAsync(LOGIN_PROVIDER_STORE),
          loadEggHistory().catch(() => []),
        ]);
        if (savedFrameworkToken) frameworkTokenRef.current = savedFrameworkToken;
        const provider = savedProvider === 'wechat' || savedProvider === 'qq' ? savedProvider : null;
        if (mounted) {
          setUidState(savedUid || '');
          setHomeAllowedState(savedPermission === 'true');
          setApiKeyConfigured(Boolean(apiKeyRef.current));
          setLoggedIn(Boolean(savedFrameworkToken));
          setLoginProvider(provider);
          eggHistoryRef.current = savedHistory;
          setEggHistory(savedHistory);
          setReady(true);
        }
      } catch {
        if (mounted) {
          setAuthMessage('无法读取设备安全存储，请检查系统设置后重试。');
          setReady(true);
        }
      }
    })();
    return () => { mounted = false; };
  }, []);

  const { merchant, merchantBusy, merchantError, refreshMerchant } = useMerchant(ready && apiKeyConfigured, credentials);

  useEffect(() => {
    if (!loginTicket) return;
    let cancelled = false;
    const check = async () => {
      if (cancelled || pollInFlight.current) return;
      if (Date.now() >= loginTicket.expiresAt) {
        setQrMessage('二维码已过期，请关闭后重新发起登录。');
        setLoginTicket(null);
        setLoginBusy(false);
        return;
      }
      pollInFlight.current = true;
      try {
        const auth = await credentials(false);
        const state = await pollLogin(auth, loginTicket.provider, loginTicket.frameworkToken);
        if (cancelled) return;
        if (state === 'done') {
          setQrMessage('授权成功，正在保存登录…');
          await bindLoginSession(auth, loginTicket.frameworkToken);
          if (cancelled) return;
          await SecureStore.setItemAsync(LOGIN_TOKEN_STORE, loginTicket.frameworkToken);
          await SecureStore.setItemAsync(LOGIN_PROVIDER_STORE, loginTicket.provider);
          if (cancelled) return;
          resetGlass();
          frameworkTokenRef.current = loginTicket.frameworkToken;
          collectionCache.current.clear();
          collectionRequest.current += 1;
          setCollection([]);
          setCollectionKind(null);
          setLoggedIn(true);
          setLoginProvider(loginTicket.provider);
          setLoginTicket(null);
          setLoginBusy(false);
          setQrModalVisible(false);
          setQrMessage('登录成功。');
          setAuthMessage('已登录');
        } else if (['expired', 'failed', 'canceled', 'cancelled'].includes(state)) {
          setLoginTicket(null);
          setLoginBusy(false);
          setQrMessage('扫码未完成，请关闭后重新发起登录。');
        } else if (['scanned', 'scan', 'scanned_waiting', 'confirming', 'confirmed'].includes(state)) {
          setQrMessage('已扫码，等待授权…');
        } else setQrMessage('等待扫码确认…');
      } catch (error) {
        if (!cancelled) setQrMessage(error instanceof Error ? error.message : '登录状态暂时无法读取。');
      } finally {
        pollInFlight.current = false;
      }
    };
    const timer = setInterval(check, 3000);
    return () => { cancelled = true; clearInterval(timer); };
  }, [loginTicket, credentials, resetGlass]);

  const beginLogin = useCallback(async (provider: Provider) => {
    if (!apiKeyConfigured) {
      setAuthMessage('此安装包未配置有效的 API Key。');
      return;
    }
    setLoginBusy(true);
    setAuthMessage('');
    setQrMessage('正在获取二维码…');
    setQrDisplay(null);
    setQrModalVisible(true);
    try {
      const auth = await credentials(false);
      const ticket = await startLogin(auth, provider);
      setQrDisplay(getQrDisplay(ticket.qr));
      setLoginTicket({ ...ticket, provider, expiresAt: Date.now() + 120000 });
      setQrMessage('等待扫码确认…');
    } catch (error) {
      setLoginBusy(false);
      setQrMessage(error instanceof Error ? error.message : '获取登录二维码失败。');
    }
  }, [apiKeyConfigured, credentials]);

  const closeQrModal = useCallback(() => {
    setLoginTicket(null);
    setLoginBusy(false);
    setQrModalVisible(false);
    setQrDisplay(null);
  }, []);

  const logout = useCallback(async () => {
    try {
      await SecureStore.deleteItemAsync(LOGIN_TOKEN_STORE);
      await SecureStore.deleteItemAsync(LOGIN_PROVIDER_STORE);
    } catch {
      setAuthMessage('退出登录未完成，无法清除保存的凭证，请重试。');
      return;
    }
    resetGlass();
    frameworkTokenRef.current = '';
    setLoginTicket(null);
    setLoginBusy(false);
    setQrModalVisible(false);
    collectionCache.current.clear();
    collectionInFlight.current.clear();
    collectionRequest.current += 1;
    setCollection([]);
    setCollectionKind(null);
    setCollectionBusy(false);
    setCollectionError('');
    setLoggedIn(false);
    setLoginProvider(null);
    homeRequest.current += 1;
    setHomeBusy(false);
    setHomeResult(null);
    setAuthMessage('已退出登录。');
  }, [resetGlass]);

  const bindUid = useCallback(async (value: string) => {
    const cleanUid = value.trim();
    if (!/^\d{5,12}$/.test(cleanUid)) {
      setHomeError('请输入 5–12 位数字 UID。');
      return false;
    }
    if (!apiKeyConfigured) {
      setHomeError('此安装包未配置有效的 API Key。');
      setSettingsVisible(true);
      return false;
    }
    try {
      await bindGameUid(await credentials(false), cleanUid);
      await SecureStore.setItemAsync(BOUND_UID_STORE, cleanUid);
      if (cleanUid !== uid) {
        resetGlass();
        resetWorld();
        homeRequest.current += 1;
        setHomeResult(null);
        setHomeBusy(false);
        sceneRequest.current += 1;
        sceneInFlight.current = null;
        sceneRef.current = null;
        setScene(null);
        setSceneError('');
        setSceneBusy(false);
        profileRequest.current += 1;
        profileAttemptAt.current = null;
        profileInFlight.current = null;
        collectionCache.current.clear();
        collectionInFlight.current.clear();
        collectionRequest.current += 1;
        setCollection([]);
        setCollectionKind(null);
        setProfile(null);
        setProfileError('');
        setProfileBusy(false);
      }
      setUidState(cleanUid);
      setHomeError('');
      return true;
    } catch (error) {
      setHomeError(error instanceof Error ? error.message : 'UID 绑定失败，请检查 API Key 和网络后重试。');
      return false;
    }
  }, [apiKeyConfigured, credentials, resetGlass, resetWorld, uid]);

  const setHomeAllowed = useCallback(async (value: boolean) => {
    setHomeAllowedState(value);
    if (!value) {
      homeRequest.current += 1;
      setHomeResult(null);
      setHomeBusy(false);
      sceneRequest.current += 1;
      sceneInFlight.current = null;
      sceneRef.current = null;
      setScene(null);
      setSceneBusy(false);
      setSceneError('');
    }
    try {
      await SecureStore.setItemAsync(HOME_PERMISSION_STORE, String(value));
    } catch {
      setHomeError('权限设置保存失败，请重试。');
    }
  }, []);

  const queryHomeData = useCallback(async () => {
    if (!homeAllowed) {
      setHomeError('请先开启家园信息访问开关。');
      return false;
    }
    const cleanUid = uid.trim();
    if (!/^\d{5,12}$/.test(cleanUid)) {
      setHomeError('请先在“我的”页面绑定游戏 UID。');
      return false;
    }
    const requestId = ++homeRequest.current;
    setHomeBusy(true);
    setHomeError('');
    setHomeResult((previous) => previous?.uid === cleanUid ? previous : null);
    try {
      const result = await queryHome(await credentials(false), cleanUid);
      if (homeRequest.current !== requestId) return false;
      setHomeResult(result);
      return true;
    } catch (error) {
      if (homeRequest.current === requestId) setHomeError(error instanceof Error ? error.message : '家园查询失败，请稍后重试。');
      return false;
    } finally {
      if (homeRequest.current === requestId) setHomeBusy(false);
    }
  }, [credentials, homeAllowed, uid]);

  const refreshScene = useCallback(async (force = false) => {
    if (!ready || !homeAllowed || !uid) return;
    if (!/^\d{5,12}$/.test(uid.trim())) {
      setSceneError('请先在“我的”页面绑定有效的游戏 UID。');
      return;
    }
    const cleanUid = uid.trim();
    if (!force && sceneRef.current?.uid === cleanUid && Date.now() - sceneRef.current.fetchedAt < PROFILE_REFRESH_MS) return;
    if (sceneInFlight.current?.uid === cleanUid) return sceneInFlight.current.promise;
    const requestId = ++sceneRequest.current;
    let request!: Promise<void>;
    request = (async () => {
      setSceneBusy(true);
      setSceneError('');
      try {
        const result = await queryHomeScene(await credentials(false), cleanUid);
        if (sceneRequest.current === requestId) {
          sceneRef.current = result;
          setScene(result);
        }
      } catch (error) {
        if (sceneRequest.current === requestId) setSceneError(error instanceof Error ? error.message : '家园场景暂时不可用，请稍后重试。');
      } finally {
        if (sceneRequest.current === requestId) setSceneBusy(false);
        if (sceneInFlight.current?.promise === request) sceneInFlight.current = null;
      }
    })();
    sceneInFlight.current = { uid: cleanUid, promise: request };
    return request;
  }, [credentials, homeAllowed, ready, uid]);


  const refreshWorld = useCallback(async (force = false) => {
    if (!ready || !uid) return;
    if (!force && worldRef.current?.uid === uid && Date.now() - worldRef.current.fetchedAt < PROFILE_REFRESH_MS) return;
    if (worldInFlight.current?.uid === uid) return worldInFlight.current.promise;
    const requestId = ++worldRequest.current;
    let request!: Promise<void>;
    request = (async () => {
      setWorldBusy(true);
      setWorldError('');
      try {
        const result = await queryWorldInfo(await credentials(false), uid);
        if (worldRequest.current === requestId) {
          worldRef.current = result;
          setWorld(result);
        }
      } catch (error) {
        if (worldRequest.current === requestId) setWorldError(error instanceof Error ? error.message : '世界信息暂时不可用，请稍后重试。');
      } finally {
        if (worldRequest.current === requestId) setWorldBusy(false);
        if (worldInFlight.current?.promise === request) worldInFlight.current = null;
      }
    })();
    worldInFlight.current = { uid, promise: request };
    return request;
  }, [credentials, ready, uid]);

  const persistEggHistory = useCallback((entries: EggHistoryEntry[]) => {
    // 串行写入：连续删除或「查询后立刻清空」时，避免旧快照后落盘覆盖新快照。
    const write = eggHistoryWrite.current.catch(() => undefined).then(() => saveEggHistory(entries));
    eggHistoryWrite.current = write.catch(() => undefined);
    return write.then(
      () => setEggHistoryError(''),
      () => setEggHistoryError('历史记录保存失败，重启应用后可能丢失。'),
    );
  }, []);

  const selectEggHistoryEntry = useCallback((entry: EggHistoryEntry) => {
    setEggResult(entry.result);
    setEggError('');
    setEggProgress('');
  }, []);

  const deleteEggHistoryEntry = useCallback(async (id: string) => {
    const next = removeEggHistoryEntry(eggHistoryRef.current, id);
    eggHistoryRef.current = next;
    setEggHistory(next);
    await persistEggHistory(next);
  }, [persistEggHistory]);

  const clearEggHistory = useCallback(async () => {
    eggHistoryRef.current = [];
    setEggHistory([]);
    await persistEggHistory([]);
  }, [persistEggHistory]);

  const queryEgg = useCallback(async (height: string, weight: string, pool: EggPoolFilter = 'all') => {
    // 中文输入法可能输入全角小数点，查询前统一成 ASCII 句点。
    const cleanHeight = height.replace(/[。．]/g, '.').trim();
    const cleanWeight = weight.replace(/[。．]/g, '.').trim();
    const heightMeters = Number(cleanHeight);
    const weightKg = Number(cleanWeight);
    if (!cleanHeight || !cleanWeight || !Number.isFinite(heightMeters) || !Number.isFinite(weightKg) || heightMeters <= 0 || weightKg <= 0) {
      setEggError('请输入有效的身高（米）和体重（千克）。');
      return false;
    }
    if (heightMeters > 100 || weightKg > 100000) {
      setEggError('身高或体重超出可查询范围，请检查单位。');
      return false;
    }
    setEggBusy(true);
    setEggProgress('正在读取蛋图鉴…');
    setEggError('');
    setEggResult(null);
    try {
      const result = await searchEggBySize(await credentials(false), heightMeters, weightKg, pool, (completed, total) => setEggProgress(`正在读取图鉴 ${completed}/${total} 页`));
      setEggResult(result);
      const next = addEggHistoryEntry(eggHistoryRef.current, result);
      eggHistoryRef.current = next;
      setEggHistory(next);
      void persistEggHistory(next);
      return true;
    } catch (error) {
      setEggError(error instanceof Error ? error.message : '查蛋接口暂时不可用。');
      return false;
    } finally {
      setEggBusy(false);
      setEggProgress('');
    }
  }, [credentials, persistEggHistory]);

  const queryEggSizeGuide = useCallback(async (onProgress?: (completed: number, total: number) => void) => {
    return requestEggSizeGuide(await credentials(false), onProgress);
  }, [credentials]);

  const queryBreed = useCallback(async (name: string, gender?: BreedGender) => {
    if (!name.trim()) {
      setBreedError('请输入精灵名称。');
      return false;
    }
    if (!gender) {
      setBreedError('请选择查询精灵的性别。');
      return false;
    }
    setBreedBusy(true);
    setBreedProgress('正在读取蛋组图鉴…');
    setBreedError('');
    setBreedResult(null);
    try {
      setBreedResult(await searchEggPartners(await credentials(false), name, gender));
      return true;
    } catch (error) {
      setBreedError(error instanceof Error ? error.message : '繁殖查询暂时不可用。');
      return false;
    } finally {
      setBreedBusy(false);
      setBreedProgress('');
    }
  }, [credentials]);

  const refreshProfile = useCallback(async (force = false) => {
    if (!ready || !uid) return;
    const now = Date.now();
    const previousAttempt = profileAttemptAt.current;
    if (!force && previousAttempt?.uid === uid && now - previousAttempt.at < PROFILE_REFRESH_MS) return;
    if (!force && profileRef.current?.uid === uid && now - profileRef.current.fetchedAt < PROFILE_REFRESH_MS) return;
    if (profileInFlight.current?.uid === uid) return profileInFlight.current.promise;
    const requestId = ++profileRequest.current;
    profileAttemptAt.current = { uid, at: now };
    let request!: Promise<void>;
    request = (async () => {
      setProfileBusy(true);
      setProfileError('');
      setProfile((previous) => previous?.uid === uid ? previous : null);
      try {
        const result = await queryPlayerProfile(await credentials(true), uid);
        if (profileRequest.current === requestId) {
          setProfile(result);
          if (!loginProvider && result.loginChannel) {
            const provider: Provider = result.loginChannel === 2 ? 'wechat' : 'qq';
            setLoginProvider(provider);
            void SecureStore.setItemAsync(LOGIN_PROVIDER_STORE, provider);
          }
        }
      } catch (error) {
        if (profileRequest.current === requestId) setProfileError(error instanceof Error ? error.message : '档案查询失败，请重试。');
      } finally {
        if (profileRequest.current === requestId) setProfileBusy(false);
        if (profileInFlight.current?.promise === request) profileInFlight.current = null;
      }
    })();
    profileInFlight.current = { uid, promise: request };
    return request;
  }, [credentials, loginProvider, ready, uid]);

  const glassZone: 0 | 1 = loginProvider === 'wechat' ? 1 : 0;
  const glassZoneLabel = loginProvider === 'wechat' ? '微信区' : 'QQ区';
  const refreshGlass = useCallback(async (force = false) => {
    if (!ready || !loggedIn || !loginProvider) return;
    const zone: 0 | 1 = loginProvider === 'wechat' ? 1 : 0;
    const requestId = ++glassRequest.current;
    const session = glassSession.current;
    const token = frameworkTokenRef.current;
    const cached = glassCache.current.get(zone);
    setInventory(cached ?? null);
    setGlassError('');
    setGlassProgress('');
    if (!force && cached && Date.now() - cached.fetchedAt < PROFILE_REFRESH_MS) {
      setGlassBusy(false);
      return;
    }
    setGlassBusy(true);
    let pending = glassPending.current.get(zone);
    if (!pending) {
      let job!: Promise<void>;
      job = (async () => {
        try {
          const result = await queryGlassInventory(await credentials(true), zone, (page) => {
            if (glassSession.current === session) setGlassProgress(`正在读取第 ${page} 页…`);
          });
          if (glassSession.current === session && frameworkTokenRef.current === token) glassCache.current.set(zone, result);
        } finally {
          if (glassPending.current.get(zone) === job) glassPending.current.delete(zone);
        }
      })();
      glassPending.current.set(zone, job);
      pending = job;
    }
    try {
      await pending;
      if (glassRequest.current === requestId && glassSession.current === session) setInventory(glassCache.current.get(zone) ?? null);
    } catch (error) {
      if (glassRequest.current === requestId && glassSession.current === session) setGlassError(error instanceof Error ? error.message : '炫彩统计暂时不可用，请重试。');
    } finally {
      if (glassRequest.current === requestId && glassSession.current === session) {
        setGlassBusy(false);
        setGlassProgress('');
      }
    }
  }, [credentials, loggedIn, loginProvider, ready]);

  const loadCollection = useCallback(async (kind: CollectionKind, force = false) => {
    if (!ready || !uid || !loggedIn) {
      setCollectionError('请先在账号设置中完成游戏登录。');
      return;
    }
    const now = Date.now();
    const cacheKey = `${uid}:${kind}`;
    const cached = collectionCache.current.get(cacheKey);
    if (!force && cached && now - cached.at < PROFILE_REFRESH_MS) {
      setCollection(cached.pets);
      setCollectionKind(kind);
      setCollectionError('');
      return;
    }
    const pending = collectionInFlight.current.get(cacheKey);
    if (pending) return pending;
    const requestId = ++collectionRequest.current;
    let request!: Promise<void>;
    request = (async () => {
      setCollectionBusy(true);
      setCollectionError('');
      try {
        const result = await queryCollectionPets(await credentials(true), kind);
        collectionCache.current.set(cacheKey, { uid, kind, at: Date.now(), pets: result });
        if (collectionRequest.current === requestId) {
          setCollection(result);
          setCollectionKind(kind);
        }
      } catch (error) {
        if (collectionRequest.current === requestId) setCollectionError(error instanceof Error ? error.message : '精灵收集数据暂时不可用，请稍后重试。');
      } finally {
        if (collectionRequest.current === requestId) setCollectionBusy(false);
        if (collectionInFlight.current.get(cacheKey) === request) collectionInFlight.current.delete(cacheKey);
      }
    })();
    collectionInFlight.current.set(cacheKey, request);
    return request;
  }, [credentials, loggedIn, ready, uid]);

  // ---- 公告与活动（只需 API Key，登录与否都能看） ----
  const [announcements, setAnnouncements] = useState<AnnouncementItem[]>([]);
  const [newsBusy, setNewsBusy] = useState(false);
  const [newsError, setNewsError] = useState('');
  const [newsPage, setNewsPage] = useState(0);
  const [newsHasMore, setNewsHasMore] = useState(false);
  const [detail, setDetail] = useState<AnnouncementDetail | null>(null);
  const [detailBusy, setDetailBusy] = useState(false);
  const [detailError, setDetailError] = useState('');
  const [activities, setActivities] = useState<ActivityItem[]>([]);
  const [activitiesBusy, setActivitiesBusy] = useState(false);
  const [activitiesError, setActivitiesError] = useState('');
  const newsCache = useRef<{ at: number; items: AnnouncementItem[]; hasMore: boolean; page: number } | null>(null);
  const activitiesCache = useRef<{ at: number; items: ActivityItem[] } | null>(null);
  const newsInFlight = useRef<Promise<void> | null>(null);
  const activitiesInFlight = useRef<Promise<void> | null>(null);
  const newsRequest = useRef(0);
  const detailRequest = useRef(0);

  // ---- 兑换码：种子数据先上屏，再扫官方公告补充 ----
  const [redeemCodes, setRedeemCodes] = useState<RedeemCode[]>(bundledRedeemCodes);
  const [redeemBusy, setRedeemBusy] = useState(false);
  const [redeemError, setRedeemError] = useState('');
  const [redeemScannedAt, setRedeemScannedAt] = useState<number | undefined>();
  const redeemCache = useRef<{ at: number; codes: RedeemCode[] } | null>(null);
  const redeemInFlight = useRef<Promise<void> | null>(null);

  const refreshRedeemCodes = useCallback(async (force = false) => {
    if (!ready) return;
    if (!apiKeyConfigured) { setRedeemError('此安装包未内置有效的 API Key，请重新构建。'); return; }
    const cached = redeemCache.current;
    if (!force && cached && Date.now() - cached.at < REDEEM_CACHE_MS) {
      setRedeemCodes(cached.codes);
      setRedeemError('');
      return;
    }
    if (redeemInFlight.current) return redeemInFlight.current;
    setRedeemBusy(true);
    setRedeemError('');
    let request!: Promise<void>;
    request = (async () => {
      try {
        const scan = await queryRedeemCodes(await credentials(false));
        // 公告里可能只写「口令码」不写时间，合并时保留种子数据里更完整的有效期。
        const merged = mergeRedeemCodes(bundledRedeemCodes, scan.codes);
        redeemCache.current = { at: Date.now(), codes: merged };
        setRedeemCodes(merged);
        setRedeemScannedAt(scan.fetchedAt);
      } catch (error) {
        setRedeemError(error instanceof Error ? error.message : '兑换码暂时不可用，请稍后重试。');
      } finally {
        if (redeemInFlight.current === request) redeemInFlight.current = null;
        setRedeemBusy(false);
      }
    })();
    redeemInFlight.current = request;
    return request;
  }, [apiKeyConfigured, credentials, ready]);

  const refreshNews = useCallback(async (force = false) => {
    if (!ready) return;
    if (!apiKeyConfigured) { setNewsError('此安装包未内置有效的 API Key，请重新构建。'); return; }
    const cached = newsCache.current;
    if (!force && cached && Date.now() - cached.at < NEWS_CACHE_MS) {
      setAnnouncements(cached.items);
      setNewsPage(cached.page);
      setNewsHasMore(cached.hasMore);
      setNewsError('');
      return;
    }
    if (newsInFlight.current) return newsInFlight.current;
    const requestId = ++newsRequest.current;
    setNewsBusy(true);
    setNewsError('');
    let request!: Promise<void>;
    request = (async () => {
      try {
        const page = await queryAnnouncements(await credentials(false), 1, NEWS_PAGE_SIZE);
        newsCache.current = { at: Date.now(), items: page.items, hasMore: page.hasMore, page: 1 };
        if (newsRequest.current === requestId) {
          setAnnouncements(page.items);
          setNewsPage(1);
          setNewsHasMore(page.hasMore);
        }
      } catch (error) {
        if (newsRequest.current === requestId) setNewsError(error instanceof Error ? error.message : '公告暂时不可用，请稍后重试。');
      } finally {
        if (newsInFlight.current === request) newsInFlight.current = null;
        if (newsRequest.current === requestId) setNewsBusy(false);
      }
    })();
    newsInFlight.current = request;
    return request;
  }, [apiKeyConfigured, credentials, ready]);

  const loadMoreNews = useCallback(async () => {
    if (!ready || !newsHasMore || newsBusy) return;
    const next = newsPage + 1;
    const requestId = newsRequest.current;
    setNewsBusy(true);
    setNewsError('');
    try {
      const page = await queryAnnouncements(await credentials(false), next, NEWS_PAGE_SIZE);
      if (newsRequest.current !== requestId) return;
      setAnnouncements((previous) => {
        const seen = new Set(previous.map((item) => item.id));
        const merged = [...previous, ...page.items.filter((item) => !seen.has(item.id))];
        newsCache.current = { at: Date.now(), items: merged, hasMore: page.hasMore, page: next };
        return merged;
      });
      setNewsPage(next);
      setNewsHasMore(page.hasMore);
    } catch (error) {
      if (newsRequest.current === requestId) setNewsError(error instanceof Error ? error.message : '公告暂时不可用，请稍后重试。');
    } finally {
      if (newsRequest.current === requestId) setNewsBusy(false);
    }
  }, [credentials, newsBusy, newsHasMore, newsPage, ready]);

  const openAnnouncement = useCallback(async (threadId: string) => {
    const requestId = ++detailRequest.current;
    setDetail(null);
    setDetailBusy(true);
    setDetailError('');
    try {
      const result = await queryAnnouncementDetail(await credentials(false), threadId);
      if (detailRequest.current === requestId) setDetail(result);
    } catch (error) {
      if (detailRequest.current === requestId) setDetailError(error instanceof Error ? error.message : '公告详情暂时不可用，请稍后重试。');
    } finally {
      if (detailRequest.current === requestId) setDetailBusy(false);
    }
  }, [credentials]);

  const closeAnnouncement = useCallback(() => {
    detailRequest.current += 1;
    setDetail(null);
    setDetailBusy(false);
    setDetailError('');
  }, []);

  const refreshActivities = useCallback(async (force = false) => {
    if (!ready) return;
    if (!apiKeyConfigured) { setActivitiesError('此安装包未内置有效的 API Key，请重新构建。'); return; }
    const cached = activitiesCache.current;
    if (!force && cached && Date.now() - cached.at < NEWS_CACHE_MS) {
      setActivities(cached.items);
      setActivitiesError('');
      return;
    }
    if (activitiesInFlight.current) return activitiesInFlight.current;
    setActivitiesBusy(true);
    setActivitiesError('');
    let request!: Promise<void>;
    request = (async () => {
      try {
        const items = await queryActivities(await credentials(false), force);
        activitiesCache.current = { at: Date.now(), items };
        setActivities(items);
      } catch (error) {
        setActivitiesError(error instanceof Error ? error.message : '活动信息暂时不可用，请稍后重试。');
      } finally {
        if (activitiesInFlight.current === request) activitiesInFlight.current = null;
        setActivitiesBusy(false);
      }
    })();
    activitiesInFlight.current = request;
    return request;
  }, [apiKeyConfigured, credentials, ready]);

  useEffect(() => {
    profileRef.current = profile;
  }, [profile]);
  useEffect(() => {
    if (loggedIn && uid) void refreshProfile(true);
  }, [loggedIn, uid, refreshProfile]);

  const accountValue = useMemo<AccountContextValue>(() => ({
    ready,
    apiKeyConfigured,
    loggedIn,
    loginProvider,
    loginBusy,
    authMessage,
    beginLogin,
    logout,
    qrModalVisible,
    qrDisplay,
    qrTitle: loginTicket?.provider === 'wechat' ? '微信扫码登录' : 'QQ 扫码登录',
    qrMessage,
    closeQrModal,
  }), [
    ready, apiKeyConfigured, loggedIn, loginProvider, loginBusy, authMessage,
    beginLogin, logout, qrModalVisible, qrDisplay, loginTicket, qrMessage, closeQrModal,
  ]);

  const homeValue = useMemo<HomeContextValue>(() => ({
    ready,
    uid,
    setUid,
    bindUid,
    homeAllowed,
    setHomeAllowed,
    homeResult,
    homeBusy,
    homeError,
    queryHomeData,
    scene, sceneBusy, sceneError, refreshScene,
  }), [ready, uid, setUid, bindUid, homeAllowed, setHomeAllowed, homeResult, homeBusy, homeError, queryHomeData, scene, sceneBusy, sceneError, refreshScene]);

  const dashboardValue = useMemo<DashboardContextValue>(() => ({
    apiKeyConfigured,
    merchant,
    merchantBusy,
    merchantError,
    refreshMerchant,
    eggBusy,
    eggError,
    eggProgress,
    queryEgg,
    queryEggSizeGuide,
    breedBusy,
    breedError,
    breedProgress,
    queryBreed,
  }), [
    apiKeyConfigured, merchant, merchantBusy, merchantError, refreshMerchant, eggBusy, eggError, eggProgress, queryEgg, queryEggSizeGuide, breedBusy, breedError, breedProgress, queryBreed,
  ]);

  const eggResultsValue = useMemo<EggResultsContextValue>(() => ({ eggResult, eggBusy, eggError }), [eggResult, eggBusy, eggError]);
  const eggHistoryValue = useMemo<EggHistoryContextValue>(() => ({
    eggHistory,
    eggHistoryError,
    selectEggHistoryEntry,
    deleteEggHistoryEntry,
    clearEggHistory,
  }), [eggHistory, eggHistoryError, selectEggHistoryEntry, deleteEggHistoryEntry, clearEggHistory]);
  const eggBreedResultsValue = useMemo<EggBreedResultsContextValue>(() => ({ breedResult, breedBusy, breedError }), [breedResult, breedBusy, breedError]);
  const profileValue = useMemo<ProfileContextValue>(() => ({ profile, profileBusy, profileError, refreshProfile }), [profile, profileBusy, profileError, refreshProfile]);

  const worldValue = useMemo<WorldContextValue>(() => ({ ready, uid, world, worldBusy, worldError, refreshWorld }), [ready, uid, world, worldBusy, worldError, refreshWorld]);

  const newsValue = useMemo<NewsContextValue>(() => ({
    announcements,
    newsBusy,
    newsError,
    newsHasMore,
    refreshNews,
    loadMoreNews,
    detail,
    detailBusy,
    detailError,
    openAnnouncement,
    closeAnnouncement,
    activities,
    activitiesBusy,
    activitiesError,
    refreshActivities,
  }), [
    announcements, newsBusy, newsError, newsHasMore, refreshNews, loadMoreNews,
    detail, detailBusy, detailError, openAnnouncement, closeAnnouncement,
    activities, activitiesBusy, activitiesError, refreshActivities,
  ]);

  const redeemValue = useMemo<RedeemContextValue>(() => ({
    redeemCodes,
    redeemBusy,
    redeemError,
    redeemScannedAt,
    refreshRedeemCodes,
  }), [redeemCodes, redeemBusy, redeemError, redeemScannedAt, refreshRedeemCodes]);

  return (
    <GlassContext.Provider value={{ inventory, glassBusy, glassError, glassProgress, zone: glassZone, zoneLabel: glassZoneLabel, refreshGlass }}>
    <WorldContext.Provider value={worldValue}>
    <NewsContext.Provider value={newsValue}>
    <RedeemContext.Provider value={redeemValue}>
    <AccountContext.Provider value={accountValue}>
      <AuthSessionContext.Provider value={loggedIn}>
        <HomeContext.Provider value={homeValue}>
          <DashboardContext.Provider value={dashboardValue}>
            <MerchantAlertProvider merchant={merchant}>
            <EggResultsContext.Provider value={eggResultsValue}>
            <EggHistoryContext.Provider value={eggHistoryValue}>
            <EggBreedResultsContext.Provider value={eggBreedResultsValue}>
              <ProfileContext.Provider value={profileValue}>
                <CollectionContext.Provider value={{ collection, collectionKind, collectionBusy, collectionError, loadCollection }}>
                <SettingsActionsContext.Provider value={settingsActions}>
                  <SettingsVisibilityContext.Provider value={settingsVisible}>{children}</SettingsVisibilityContext.Provider>
                </SettingsActionsContext.Provider>
                </CollectionContext.Provider>
              </ProfileContext.Provider>
            </EggBreedResultsContext.Provider>
            </EggHistoryContext.Provider>
            </EggResultsContext.Provider>
            </MerchantAlertProvider>
          </DashboardContext.Provider>
        </HomeContext.Provider>
      </AuthSessionContext.Provider>
    </AccountContext.Provider>
    </RedeemContext.Provider>
    </NewsContext.Provider>
    </WorldContext.Provider>
    </GlassContext.Provider>
  );
}

export function useAccount() {
  const context = useContext(AccountContext);
  if (!context) throw new Error('useAccount must be used inside AppProvider.');
  return context;
}

export function useHomeData() {
  const context = useContext(HomeContext);
  if (!context) throw new Error('useHomeData must be used inside AppProvider.');
  return context;
}

export function useProfileData() {
  const context = useContext(ProfileContext);
  if (!context) throw new Error('useProfileData must be used inside AppProvider.');
  return context;
}

export function useCollectionData() {
  const context = useContext(CollectionContext);
  if (!context) throw new Error('useCollectionData must be used inside AppProvider.');
  return context;
}

export function useDashboardData() {
  const context = useContext(DashboardContext);
  if (!context) throw new Error('useDashboardData must be used inside AppProvider.');
  return context;
}

export function useEggResults() {
  const context = useContext(EggResultsContext);
  if (!context) throw new Error('useEggResults must be used inside AppProvider.');
  return context;
}

export function useEggHistory() {
  const context = useContext(EggHistoryContext);
  if (!context) throw new Error('useEggHistory must be used inside AppProvider.');
  return context;
}

export function useEggBreedResults() {
  const context = useContext(EggBreedResultsContext);
  if (!context) throw new Error('useEggBreedResults must be used inside AppProvider.');
  return context;
}

export function useAuthSession() {
  return useContext(AuthSessionContext);
}

export function useSettingsActions() {
  const context = useContext(SettingsActionsContext);
  if (!context) throw new Error('useSettingsActions must be used inside AppProvider.');
  return context;
}

export function useSettingsVisible() {
  return useContext(SettingsVisibilityContext);
}

export function useWorldData() {
  const context = useContext(WorldContext);
  if (!context) throw new Error('useWorldData must be used inside AppProvider.');
  return context;
}

export function useGlassData() {
  const context = useContext(GlassContext);
  if (!context) throw new Error('useGlassData must be used inside AppProvider.');
  return context;
}

export function useNewsData() {
  const context = useContext(NewsContext);
  if (!context) throw new Error('useNewsData must be used inside AppProvider.');
  return context;
}

export function useRedeemCodes() {
  const context = useContext(RedeemContext);
  if (!context) throw new Error('useRedeemCodes must be used inside AppProvider.');
  return context;
}
