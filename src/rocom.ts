import natureOptions from './data/pet-natures.json';
import legendaryNpcOptions from './data/legendary-npcs.json';
import { GlassInventory, GlassPet, GlassTotals, parseGlassPet } from './glass';
import {
  ActivityItem, AnnouncementDetail, AnnouncementItem,
  normalizeActivities, normalizeAnnouncementDetail, normalizeAnnouncementList,
} from './news';
import { createReferenceCache } from './reference-cache';
import { HomeSceneSnapshot, parseHomeScene } from './home-scene';
import { parseRedeemText, RedeemCode } from './redeem-codes';
export { parseHomeScene } from './home-scene';
export type { HomeSceneItem, HomeSceneItemKind, HomeScenePoint, HomeScenePair, HomeSceneRoom, HomeSceneSnapshot } from './home-scene';

// 供页面直接 `from '../rocom'` 取用，避免到处记住这些类型出自哪个模块。
export type { ActivityItem, AnnouncementDetail, AnnouncementItem } from './news';

// RoCom wiki/options pet.natures snapshot; unknown IDs remain unknown.
const NATURES: Record<string, { name: string; summary: string }> = natureOptions;

export type Provider = 'wechat' | 'qq';
export type LoginTicket = { qr: string; frameworkToken: string };

export type HomeEggState = {
  eggStatus?: 'available' | 'laying' | 'none';
  haveEgg?: boolean;
  predictedEggAt?: number;
};

export type HomeSummary = {
  homeName?: string;
  roomLevel?: unknown;
  homeLevel?: unknown;
  experience?: unknown;
  comfort?: unknown;
  plantCount: number;
  residentPets: (HomeEggState & {
    id: string;
    name: string;
    level?: unknown;
    mutation?: string;
    position?: unknown;
    guard: boolean;
    petGid?: string;
    npcId?: string;
    gender?: string;
    image?: string;
    fallbackImage?: string;
  })[];
};

export type PetDetail = HomeEggState & {
  name: string;
  level?: unknown;
  heightCm?: number;
  weightKg?: number;
  voiceDb?: number;
  voiceKind?: string;
  heightPercent?: number;
  weightPercent?: number;
  voicePercent?: number;
  image?: string;
  fallbackImage?: string;
  isShiny?: boolean;
  gender?: string;
  natureName?: string;
  natureEffect?: string;
  variant?: string;
  baseId?: unknown;
  petGid?: unknown;
  npcId?: unknown;
  medals?: PetMedal[];
  sizeMedalKnown?: boolean;
  voiceMedalKnown?: boolean;
  eggGroups?: string[];
  attributePoints?: string[];
};

export type PetMedal = '大块头' | '小不点' | '粗嗓门' | '婉转声';

export type QueryResult = {
  uid: string;
  home: HomeSummary;
  pets: PetDetail[];
  online?: boolean | null;
  detailsError?: string;
  eggsError?: string;
  eggsSource?: 'eggs' | 'summary';
  eggCount?: number;
  eggsNotice?: string;
};

export type WorldFact = { label: string; value: string };
export type WorldEntry = {
  id: string;
  name: string;
  nameKnown?: boolean;
  petId?: string;
  image?: string;
  star?: number;
  status?: string;
  facts: WorldFact[];
};
export type WorldSection = {
  kind: 'flowers' | 'bosses' | 'legends';
  title: string;
  facts?: WorldFact[];
  entries?: WorldEntry[];
  notice?: string;
};
export type WorldSnapshot = { uid: string; fetchedAt: number; sections: WorldSection[] };

export type PlayerProfile = {
  uid: string;
  name?: string;
  avatarUrl?: string;
  level?: number;
  worldLevel?: number;
  online?: boolean;
  handbookCount?: number;
  handbookTotal?: number;
  shiningCount?: number;
  glassCount?: number;
  loginChannel?: 1 | 2;
  fetchedAt: number;
  notice?: string;
};

export type CollectionKind = 'missing' | 'shining' | 'glass';

export type CollectionPet = {
  id: string;
  name: string;
  image?: string;
  level?: number;
};

export type MerchantGood = {
  name: string;
  image?: string;
  category?: string;
  price?: string | number;
  limit?: string | number;
  startsAt?: number;
  endsAt?: number;
  round?: number;
};

export type MerchantSnapshot = {
  goods: MerchantGood[];
  updatedAt?: string;
  fetchedAt?: string;
  nextRefreshAt?: number;
  isOpen: boolean;
};

export type EggMatch = {
  id: string;
  eggConfId: string;
  name: string;
  formLabel?: string;
  image?: string;
  typeLabel?: string;
  eggGroupLabel?: string;
  heightLabel?: string;
  weightLabel?: string;
  bodyHeightLabel?: string;
  bodyWeightLabel?: string;
  boundaryMatch: boolean;
  handbookNo?: string;
  hasRideTalent: boolean;
  sizeHint?: '大块头' | '小不点';
  matchPercent?: number;
  matchLabel?: string;
};

export type EggPoolFilter = 'all' | 'normal' | 'same_ride' | 'magic';

export const eggPoolOptions: { key: EggPoolFilter; label: string }[] = [
  { key: 'all', label: '不限' },
  { key: 'same_ride', label: '同乘精灵' },
  { key: 'normal', label: '普通蛋' },
  { key: 'magic', label: '可出炫彩' },
];

export type EggSizeResult = {
  heightMeters: number;
  weightKg: number;
  poolFilter: EggPoolFilter;
  matches: EggMatch[];
  sourceLabel: string;
  notice: string;
  catalogCount: number;
};

/** 蛋体型的「大块头 / 小不点」参考线，按蛋身高/体重范围的前/后 2% 计算。 */
export type EggSizeGuideEntry = {
  eggConfId: string;
  id: string;
  name: string;
  formLabel?: string;
  handbookNo?: string;
  image?: string;
  poolLabel: '普通' | '同乘' | '炫彩' | '特殊';
  eggHeightLabel?: string;
  eggWeightLabel?: string;
  hugeHeightMin: number;
  hugeHeightMax: number;
  hugeWeightMin: number;
  hugeWeightMax: number;
  tinyHeightMin: number;
  tinyHeightMax: number;
  tinyWeightMin: number;
  tinyWeightMax: number;
};

export type EggPartner = {
  id: string;
  eggConfId: string;
  name: string;
  formLabel?: string;
  image?: string;
  typeLabel?: string;
  eggGroupLabel?: string;
  sharedGroups: string[];
  genderLabel?: string;
  hasShiningProbability: boolean;
  handbookNo?: string;
  isTarget: boolean;
};

export type BreedGender = '雄性' | '雌性';

export type EggBreedResult = {
  query: string;
  gender: BreedGender;
  partnerGender: BreedGender;
  targetName: string;
  targetGroups: string[];
  matches: EggPartner[];
  catalogCount: number;
  notice: string;
};

const BASE_URL = 'https://wegame.shallow.ink';
const CLIENT_TYPE = 'bot';
const CLIENT_ID = 'astrbot';

export type Credentials = {
  apiKey: string;
  userIdentifier: string;
  frameworkToken?: string;
};

function asObject(value: unknown): Record<string, any> {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, any>)
    : {};
}

function nestedData(payload: Record<string, any>): Record<string, any> {
  const data = asObject(payload.data);
  return Object.keys(data).length > 0 ? data : payload;
}

function makeUrl(path: string, params?: Record<string, string | undefined>): string {
  const url = new URL(path, BASE_URL);
  Object.entries(params || {}).forEach(([key, value]) => {
    if (value !== undefined) url.searchParams.set(key, value);
  });
  return url.toString();
}

async function requestUpstream<T = Record<string, any>>(
  credentials: Credentials,
  method: 'GET' | 'POST',
  path: string,
  options: {
    params?: Record<string, string | undefined>;
    body?: Record<string, unknown>;
    clientHeaders?: boolean;
    timeoutMs?: number;
  } = {},
): Promise<{ status: number; payload: T }> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), options.timeoutMs ?? 25000);
  const headers: Record<string, string> = {
    Accept: 'application/json',
    'X-API-Key': credentials.apiKey,
    'X-User-Identifier': credentials.userIdentifier,
  };
  if (options.clientHeaders) {
    headers['X-Client-Type'] = CLIENT_TYPE;
    headers['X-Client-ID'] = CLIENT_ID;
  }
  if (credentials.frameworkToken) headers['X-Framework-Token'] = credentials.frameworkToken;
  if (method === 'POST') headers['Content-Type'] = 'application/json';

  try {
    const response = await fetch(makeUrl(path, options.params), {
      method,
      headers,
      body: options.body ? JSON.stringify(options.body) : undefined,
      signal: controller.signal,
    });
    const text = await response.text();
    let payload: Record<string, any> = {};
    try {
      payload = text ? asObject(JSON.parse(text)) : {};
    } catch {
      throw new Error(
        `上游返回非 JSON 响应（HTTP ${response.status}）。请确认 RoCom 开放接口权限已生效，或稍后重试。`,
      );
    }
    const data = nestedData(payload);
    const message = String(data.message || payload.message || '').trim();
    if (!response.ok) {
      if (response.status === 401 || response.status === 403) {
        throw new Error(message || '上游拒绝了请求，请确认 API Key 和开放接口权限。');
      }
      if (response.status === 404 && path.startsWith('/api/v1/login/wegame/')) {
        throw new Error(message || '扫码登录接口返回 404；请确认权限已生效，或稍后重试。');
      }
      throw new Error(message || `上游接口暂时不可用（HTTP ${response.status}）。`);
    }
    if (payload.code !== undefined && ![0, '0', null].includes(payload.code)) {
      throw new Error(message || '上游接口拒绝了请求。');
    }
    return { status: response.status, payload: payload as T };
  } catch (error) {
    if (error instanceof Error && error.name === 'AbortError') {
      throw new Error('连接超时，请检查网络后重试。');
    }
    if (error instanceof TypeError) throw new Error('连接 RoCom 服务失败，请检查网络。');
    throw error;
  } finally {
    clearTimeout(timeout);
  }
}

function dataFrom(payload: Record<string, any>): Record<string, any> {
  return Object.keys(asObject(payload.data)).length > 0 ? asObject(payload.data) : payload;
}

export async function startLogin(credentials: Credentials, provider: Provider): Promise<LoginTicket> {
  const path = provider === 'wechat'
    ? '/api/v1/login/wegame/wechat/qr'
    : '/api/v1/login/wegame/qr';
  const { status, payload } = await requestUpstream<Record<string, any>>(credentials, 'GET', path, {
    clientHeaders: true,
    timeoutMs: 20000,
    params: {
      client_type: CLIENT_TYPE,
      client_id: CLIENT_ID,
      provider: 'rocom',
      user_identifier: credentials.userIdentifier,
    },
  });
  const data = dataFrom(payload);
  const token = data.frameworkToken || data.framework_token;
  const qr = data.qr_image || data.qr_url || data.url;
  if (![200, 201].includes(status) || !token || !qr) {
    throw new Error(data.message || '没有拿到登录二维码，请检查 API Key 和客户端配置。');
  }
  return { qr: String(qr), frameworkToken: String(token) };
}

export async function bindLoginSession(credentials: Credentials, frameworkToken: string): Promise<void> {
  const { payload } = await requestUpstream<Record<string, any>>(credentials, 'POST', '/api/v1/user/bindings', {
    clientHeaders: true,
    body: {
      framework_token: frameworkToken,
      user_identifier: credentials.userIdentifier,
      client_type: CLIENT_TYPE,
      client_id: CLIENT_ID,
    },
  });
  if (!Object.keys(asObject(dataFrom(payload).binding)).length) {
    throw new Error('账号授权绑定尚未完成，请稍后重试。');
  }
}

export async function pollLogin(
  credentials: Credentials,
  provider: Provider,
  frameworkToken: string,
): Promise<string> {
  const path = provider === 'wechat'
    ? '/api/v1/login/wegame/wechat/status'
    : '/api/v1/login/wegame/status';
  const { payload } = await requestUpstream<Record<string, any>>(
    { ...credentials, frameworkToken },
    'GET',
    path,
    { timeoutMs: 15000, params: { user_identifier: credentials.userIdentifier } },
  );
  const data = dataFrom(payload);
  return String(data.status || data.state || 'pending').toLowerCase();
}

export async function bindGameUid(credentials: Credentials, uid: string): Promise<void> {
  await requestUpstream<Record<string, any>>(credentials, 'POST', '/api/v1/games/rocom/uid/bind', {
    clientHeaders: true,
    timeoutMs: 20000,
    params: {
      client_type: CLIENT_TYPE,
      client_id: CLIENT_ID,
      user_identifier: credentials.userIdentifier,
    },
    body: { uid },
  });
}

function taskPayload(payload: Record<string, any>): { result?: Record<string, any>; error?: string } {
  const data = dataFrom(payload);
  const status = String(data.status || '').toLowerCase();
  if (['queued', 'pending', 'running', 'processing'].includes(status)) return {};
  if (['failed', 'error', 'cancelled', 'canceled'].includes(status)) {
    return { error: data.message || '查询任务失败。' };
  }
  for (const key of ['result', 'data']) {
    const value = asObject(data[key]);
    if (Object.keys(value).length > 0) {
      if (key === 'data' && ['queued', 'pending', 'running', 'processing'].includes(String(value.status))) return {};
      return { result: value };
    }
  }
  if (data.task_id && !['home_info', 'npc_pet', 'npc_pets', 'result', 'data'].some((key) => key in data)) return {};
  return { result: data };
}

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function queryInGame(
  credentials: Credentials,
  path: string,
  uid: string,
  petData: boolean,
  extraBody: Record<string, unknown> = {},
): Promise<Record<string, any>> {
  const body = petData ? { wait_ms: 5000, target_uin: uid } : { wait_ms: 5000, uid };
  const { status, payload } = await requestUpstream<Record<string, any>>(
    credentials,
    'POST',
    path,
    { body: { ...body, ...extraBody }, timeoutMs: 30000 },
  );
  const immediate = taskPayload(payload);
  if (immediate.error) throw new Error(immediate.error);
  if (immediate.result) return immediate.result;
  const taskId = dataFrom(payload).task_id;
  if (!taskId && status !== 202) throw new Error('上游没有返回查询结果。');
  if (!taskId) throw new Error('查询已排队，但上游没有返回任务编号。');

  for (let attempt = 0; attempt < 36; attempt += 1) {
    await pause(5000);
    const taskPath = `/api/v1/games/rocom/ingame/tasks/${encodeURIComponent(String(taskId))}`;
    const { payload: taskResponse } = await requestUpstream<Record<string, any>>(
      credentials,
      'GET',
      taskPath,
      { timeoutMs: 20000 },
    );
    const task = taskPayload(taskResponse);
    if (task.error) throw new Error(task.error);
    if (task.result) return task.result;
  }
  throw new Error('查询仍在上游队列中，请稍后重试。');
}

function findHomeInfo(payload: Record<string, any>): Record<string, any> {
  let current: Record<string, any> = payload;
  for (let i = 0; i < 3; i += 1) {
    const result = asObject(current.result);
    if (Object.keys(asObject(result.home_info)).length > 0) return asObject(result.home_info);
    if (Object.keys(asObject(current.home_info)).length > 0) return asObject(current.home_info);
    const nested = asObject(current.data);
    if (Object.keys(nested).length > 0) current = nested;
    else return current;
  }
  return current;
}

function eggTimestamp(value: unknown): number | undefined {
  const numeric = finiteNumber(value);
  if (numeric === undefined || numeric <= 0) return undefined;
  const milliseconds = numeric < 1e12 ? numeric * 1000 : numeric;
  return Number.isFinite(new Date(milliseconds).getTime()) ? milliseconds : undefined;
}

function homeEggState(raw: Record<string, any>, pet: Record<string, any>): HomeEggState {
  return {
    haveEgg: typeof raw.have_egg === 'boolean' ? raw.have_egg : typeof pet.have_egg === 'boolean' ? pet.have_egg : undefined,
    predictedEggAt: [raw.predicted_egg_time, pet.predicted_egg_time, raw.egg_time, pet.egg_time]
      .map(eggTimestamp).find((value) => value !== undefined),
  };
}

export function homeEggStatusText(state: HomeEggState, now = Date.now()): { label: string; note?: string; ready: boolean } {
  if (state.eggStatus === 'available' || state.haveEgg === true) return { label: '已有蛋', note: '可领取', ready: true };
  if (state.eggStatus === 'none') return { label: '没有蛋', ready: false };
  const at = state.predictedEggAt;
  if (at === undefined) return { label: state.eggStatus === 'laying' ? '正在生蛋' : state.haveEgg === false ? '没有蛋' : '生蛋状态未知', note: '预计时间未知', ready: false };
  if (at <= now) return { label: '正在生蛋', note: '预计时间已到，请刷新确认', ready: false };
  const date = new Date(at);
  const pad = (value: number) => String(value).padStart(2, '0');
  const dateLabel = `${date.getFullYear() !== new Date(now).getFullYear() ? `${date.getFullYear()}/` : ''}${pad(date.getMonth() + 1)}/${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
  const minutes = Math.ceil((at - now) / 60000);
  const days = Math.floor(minutes / 1440);
  const hours = Math.floor(minutes % 1440 / 60);
  const remaining = minutes % 60;
  const duration = [days ? `${days}天` : '', hours ? `${hours}小时` : '', remaining ? `${remaining}分钟` : ''].join('');
  return { label: '正在生蛋', note: `${dateLabel} · 约 ${duration}后`, ready: false };
}

function homeSummary(payload: Record<string, any>): HomeSummary {
  const home = findHomeInfo(payload);
  const brief = asObject(home.friend_home_brief_info || home.home_brief_info || home);
  const cell = asObject(home.friend_cell_home_brief_info || home.cell_home_brief_info);
  const sources: any[] = [];
  sources.push(...(Array.isArray(home.home_pets) ? home.home_pets : []));
  sources.push(...(Array.isArray(cell.home_pets) ? cell.home_pets : []));
  const petInfo = asObject(cell.home_pet_info);
  sources.push(...(Array.isArray(petInfo.home_pet_list) ? petInfo.home_pet_list : []));
  for (const key of ['guard_pets', 'home_guard_pets', 'guard_pet_list']) {
    sources.push(...(Array.isArray(home[key]) ? home[key] : []));
    sources.push(...(Array.isArray(cell[key]) ? cell[key] : []));
  }
  const residentPets = sources.flatMap((raw) => {
    if (!raw || typeof raw !== 'object') return [];
    const pet = asObject(raw.home_pet_info || raw);
    const display = asObject(raw.display_info);
    const id = pet.pet_cfg_id || pet.pet_id || pet.pet_base_id || raw.pet_cfg_id || raw.pet_id || raw.id;
    if (!id || String(id) === '0') return [];
    const mutation = display.mutation_name || raw.mutation_name || pet.mutation_name;
    const mutationType = finiteNumber(display.mutation_type ?? raw.mutation_type ?? pet.mutation_type);
    const isShiny = mutationType === 1 || mutationType === 9 || String(mutation || '').includes('异色');
    return [{
      id: String(id),
      name: String(display.pet_default_name || display.mutation_name || pet.name || pet.pet_name || raw.name || raw.pet_name || '未知精灵'),
      level: display.level || raw.level || pet.level,
      mutation,
      gender: ({ '1': '雄性', '2': '雌性', '0': '未知' } as Record<string, string>)[String(display.gender ?? pet.gender ?? raw.gender)] || display.gender || pet.gender || raw.gender,
      ...petAvatarImages(id, isShiny),
      position: raw.pos || raw.position,
      guard: Boolean(raw.is_guard || raw.guard || ['2', 'guard', '守卫'].includes(String(raw.status || '').toLowerCase())),
      petGid: pet.pet_gid == null ? undefined : String(pet.pet_gid),
      npcId: pet.furniture_guid == null ? undefined : String(pet.furniture_guid),
      ...homeEggState(raw, pet),
    }];
  });
  const plants: any[] = Array.isArray(home.home_plants) ? [...home.home_plants] : [];
  const plantInfo = asObject(cell.home_plant_info);
  for (const land of Array.isArray(plantInfo.home_plant_land_list) ? plantInfo.home_plant_land_list : []) {
    if (land && Array.isArray(land.home_plant_list)) plants.push(...land.home_plant_list);
  }
  return {
    homeName: brief.home_name || brief.name,
    roomLevel: brief.room_level,
    homeLevel: brief.home_level,
    experience: brief.home_experience,
    comfort: brief.home_comfort_level,
    plantCount: plants.length,
    residentPets,
  };
}

function detailItems(payload: Record<string, any>, fallbackHome: HomeSummary): { pets: PetDetail[]; online?: boolean | null } {
  const current = Object.keys(asObject(payload.result)).length > 0 ? asObject(payload.result) : payload;
  let playerInfo = asObject(current.player_info);
  if (!Object.keys(playerInfo).length && Object.keys(asObject(current.npc_pet)).length) {
    playerInfo = asObject(asObject(current.npc_pet).player_info);
  }
  let entries = Array.isArray(current.npc_pets) ? current.npc_pets : [];
  if (!entries.length && Object.keys(asObject(current.npc_pet)).length) {
    entries = [{ npc_pet: current.npc_pet, pet_gid: asObject(current.query).pet_gid }];
  }
  const pets: PetDetail[] = [];
  const homePets = [...homeSummary(current).residentPets, ...fallbackHome.residentPets];
  for (const item of entries) {
    const npcPet = asObject(item?.npc_pet);
    const pet = asObject(npcPet.pet);
    if (!Object.keys(pet).length) continue;
    const voiceDb = finiteNumber(pet.voice);
    const weightGrams = finiteNumber(pet.weight);
    const heightCm = finiteNumber(pet.height);
    const weightKg = weightGrams !== undefined && weightGrams > 0 ? weightGrams / 1000 : undefined;
    const petGid = pet.gid ?? item.pet_gid;
    const npcId = item.furniture_guid ?? asObject(pet.scene_info).npc_id;
    const residents = homePets.filter((resident) => (
      (petGid != null && resident.petGid === String(petGid))
      || (npcId != null && resident.npcId === String(npcId))
    ));
    const nature = NATURES[String(pet.nature)];
    const mutationType = finiteNumber(pet.mutation_type ?? item.mutation_type);
    const variant = pet.mutation_name || item.mutation_name || residents.find((resident) => resident.mutation)?.mutation
      || ({ 0: '普通', 1: '异色', 8: '炫彩', 9: '异色炫彩' } as Record<number, string>)[mutationType ?? -1];
    pets.push({
      name: pet.name || pet.pet_default_name || item.pet_default_name || '未知精灵',
      level: pet.level,
      heightCm: heightCm !== undefined && heightCm > 0 ? heightCm : undefined,
      weightKg,
      voiceDb,
      voiceKind: voiceDb !== undefined && voiceDb >= 96 && voiceDb <= 100
        ? '婉转声'
        : voiceDb !== undefined && voiceDb >= -100 && voiceDb <= -96
          ? '粗嗓门'
          : '',
      gender: ({ '1': '雄性', '2': '雌性', '0': '未知' } as Record<string, string>)[String(pet.gender)] || pet.gender,
      natureName: nature?.name,
      natureEffect: nature?.summary,
      haveEgg: residents.find((resident) => resident.haveEgg !== undefined)?.haveEgg,
      predictedEggAt: residents.find((resident) => resident.predictedEggAt !== undefined)?.predictedEggAt,
      variant,
      isShiny: mutationType === 1 || mutationType === 9 || String(variant || '').includes('异色'),
      // Use the current form rather than the species originally caught.
      baseId: pet.base_conf_id || item.pet_cfg_id || pet.conf_id,
      petGid,
      npcId,
      attributePoints: petAttributePoints(pet),
    });
  }
  return { pets, online: typeof playerInfo.online === 'boolean' ? playerInfo.online : null };
}

function petWikiId(value: unknown): string | undefined {
  const numeric = Number(value);
  if (!Number.isSafeInteger(numeric) || numeric <= 0) return undefined;
  return String(numeric < 3000 ? numeric + 3000 : numeric);
}

function petAvatarImages(baseId: unknown, isShiny: boolean, icon?: unknown): Pick<PetDetail, 'image' | 'fallbackImage'> {
  const id = petWikiId(baseId);
  const normal = typeof icon === 'string' && /^https?:\/\//i.test(icon) ? icon
    : id ? `https://game.gtimg.cn/images/rocom/rocodata/jingling/${id}/icon.png` : undefined;
  return {
    image: isShiny && id ? `https://game.gtimg.cn/images/rocom/rocodata/jingling/${id}/icon_yise.png` : normal,
    fallbackImage: normal,
  };
}

function finiteNumber(value: unknown): number | undefined {
  if ((typeof value !== 'number' && typeof value !== 'string') || String(value).trim() === '') return undefined;
  const numeric = Number(value);
  return Number.isFinite(numeric) ? numeric : undefined;
}

function sizePercent(value: unknown, range: Record<string, any>, unit: 'cm' | 'g'): number | undefined {
  const current = finiteNumber(value);
  if (current === undefined) return undefined;
  const otherUnit = unit === 'cm' ? 'm' : 'kg';
  const scale = unit === 'cm' ? 100 : 1000;
  const minOther = finiteNumber(range[`min_${otherUnit}`]);
  const maxOther = finiteNumber(range[`max_${otherUnit}`]);
  const min = finiteNumber(range[`min_${unit}`]) ?? (minOther === undefined ? undefined : minOther * scale);
  const max = finiteNumber(range[`max_${unit}`]) ?? (maxOther === undefined ? undefined : maxOther * scale);
  if (min === undefined || max === undefined || min < 0 || max <= min || current < min || current > max) return undefined;
  return (current - min) / (max - min) * 100;
}

function petAttributePoints(pet: Record<string, any>): string[] | undefined {
  const fields = [
    ['hp', '生命'], ['attack', '物攻'], ['special_attack', '魔攻'],
    ['defense', '物防'], ['special_defense', '魔防'], ['speed', '速度'],
  ];
  const info = asObject(pet.attribute_info);
  const result: string[] = [];
  let known = false;
  for (const [key, label] of fields) {
    // The individual talent bonus is distinct from base_value and total_race.
    const point = finiteNumber(asObject(info[key]).talent);
    if (point === undefined || !Number.isInteger(point) || point < 0) continue;
    known = true;
    if (point > 0) result.push(`${label}+${point}`);
  }
  return known ? result : undefined;
}

function petMedals(pet: PetDetail, profile: Record<string, any>): Pick<PetDetail, 'medals' | 'heightPercent' | 'weightPercent' | 'voicePercent' | 'sizeMedalKnown' | 'voiceMedalKnown'> {
  const medals: PetMedal[] = [];
  const body = asObject(profile.body_size);
  const height = asObject(body.height);
  const weight = asObject(body.weight);
  const heightPercent = sizePercent(pet.heightCm, height, 'cm');
  const weightPercent = sizePercent(pet.weightKg === undefined ? undefined : pet.weightKg * 1000, weight, 'g');
  if (heightPercent !== undefined && weightPercent !== undefined) {
    if (heightPercent >= 98 && weightPercent >= 98) medals.push('大块头');
    if (heightPercent <= 2 && weightPercent <= 2) medals.push('小不点');
  }
  const voiceMedalKnown = pet.voiceDb !== undefined && pet.voiceDb >= -100 && pet.voiceDb <= 100;
  if (voiceMedalKnown && pet.voiceDb! <= -96) medals.push('粗嗓门');
  if (voiceMedalKnown && pet.voiceDb! >= 96) medals.push('婉转声');
  return {
    medals, heightPercent, weightPercent,
    voicePercent: voiceMedalKnown ? (pet.voiceDb! + 100) / 2 : undefined,
    sizeMedalKnown: heightPercent !== undefined && weightPercent !== undefined,
    voiceMedalKnown,
  };
}

const REFERENCE_TTL_MS = 24 * 60 * 60 * 1000;
const speciesProfiles = createReferenceCache<Record<string, any>>('pet-profiles', REFERENCE_TTL_MS,
  (value, id): value is Record<string, any> => {
    const profile = asObject(value);
    return ['pet_id', 'name', 'icon', 'body_size', 'egg_groups', 'egg_group_names', 'gender_ratio'].some((key) => key in profile)
      && (profile.pet_id === undefined || petWikiId(profile.pet_id) === id);
  });
const speciesProfileFailures = new Map<string, number>();

async function petSpeciesProfile(credentials: Credentials, id: string): Promise<Record<string, any>> {
  if ((speciesProfileFailures.get(id) ?? 0) > Date.now()) return {};
  try {
    return await speciesProfiles.get(id, async () => {
      const { payload } = await requestUpstream<Record<string, any>>(credentials, 'GET', `/api/v1/games/rocom/wiki/pets/${encodeURIComponent(id)}/profile`, { timeoutMs: 15000 });
      const value = dataFrom(payload);
      if (value.pet_id !== undefined && petWikiId(value.pet_id) !== id) throw new Error('图鉴形态不匹配');
      speciesProfileFailures.delete(id);
      return value;
    });
  } catch {
    speciesProfileFailures.set(id, Date.now() + 60 * 1000);
    return {};
  }
}

async function enrichPetDetails(credentials: Credentials, pets: PetDetail[]): Promise<PetDetail[]> {
  const uniqueIds = [...new Set(pets.map((pet) => petWikiId(pet.baseId)).filter((id): id is string => Boolean(id)))];
  const profileMap = new Map<string, Record<string, any>>();
  let nextIndex = 0;
  await Promise.all(Array.from({ length: Math.min(3, uniqueIds.length) }, async () => {
    while (nextIndex < uniqueIds.length) {
      const id = uniqueIds[nextIndex++];
      profileMap.set(id, await petSpeciesProfile(credentials, id));
    }
  }));
  return pets.map((pet) => {
    const id = petWikiId(pet.baseId);
    const profile = profileMap.get(id || '') || {};
    const rawGroups = profile.egg_groups ?? profile.egg_group_names;
    const groups = Array.isArray(rawGroups) ? rawGroups.flatMap((group: unknown) => {
      const name = typeof group === 'string' ? group : asObject(group).name;
      return typeof name === 'string' && name.trim() ? [name.trim()] : [];
    }) : undefined;
    return {
      ...pet,
      ...petMedals(pet, profile),
      ...petAvatarImages(pet.baseId, pet.isShiny === true, profile.icon),
      eggGroups: groups === undefined ? undefined : [...new Set(groups)],
    };
  });
}

type HomeEggEntry = HomeEggState & { petGid?: string; npcId?: string };
type HomeEggSnapshot = { entries: HomeEggEntry[]; count?: number; complete: boolean; hasUnidentifiedEggs: boolean };

function ensureGameResult(root: Record<string, any>, subject: string): void {
  const rows = Array.isArray(root.rows) ? root.rows : [];
  const code = finiteNumber(asObject(root.ret_info).ret_code)
    ?? finiteNumber(rows.find((row: Record<string, any>) => String(row.field).endsWith('ret_info.ret_code'))?.value);
  if (code !== undefined && code !== 0) throw new Error(`游戏暂未返回${subject}（返回码 ${code}），请保持游戏在线后刷新。`);
}

function homeEggEntries(payload: Record<string, any>): HomeEggSnapshot {
  ensureGameResult(payload, '蛋状态');
  const containers = [payload, findHomeInfo(payload), asObject(payload.egg_info)];
  const keys = ['eggs', 'egg_list', 'home_eggs', 'home_egg_list', 'home_pets', 'pet_list'];
  const source = containers.flatMap((root) => keys.flatMap((key) => Array.isArray(root[key]) ? [{ root, key, list: root[key] as unknown[] }] : []))[0];
  if (!source) throw new Error('蛋状态返回格式异常，暂用家园摘要。');
  const { root, key, list } = source;
  const existingEggs = !['home_pets', 'pet_list'].includes(key);
  const entries = list.map((value: unknown): HomeEggEntry => {
    const raw = asObject(value);
    const pet = asObject(raw.home_pet_info || raw.pet || raw);
    const state = homeEggState(raw, pet);
    // The documented eggs list contains eggs currently present in the scene.
    // Resident-style responses may also include explicit laying or no-egg states.
    if (existingEggs && state.haveEgg === undefined) state.haveEgg = true;
    const laying = raw.is_laying ?? pet.is_laying;
    const eggStatus = state.haveEgg === true ? 'available'
      : laying === true || state.predictedEggAt !== undefined ? 'laying'
        : state.haveEgg === false ? 'none' : undefined;
    const petGid = pet.pet_gid ?? raw.pet_gid ?? raw.mother_pet_gid;
    const npcId = pet.furniture_guid ?? raw.furniture_guid ?? raw.npc_id ?? pet.npc_id;
    return {
      ...state, eggStatus,
      petGid: petGid == null ? undefined : String(petGid),
      npcId: npcId == null ? undefined : String(npcId),
    };
  });
  return {
    entries,
    count: profileCount(root.egg_count) ?? (existingEggs ? list.length : undefined),
    complete: root.scene_complete === true && existingEggs
      && (profileCount(root.egg_count) === undefined || profileCount(root.egg_count) === list.length),
    hasUnidentifiedEggs: entries.some((entry) => entry.haveEgg === true && !entry.petGid && !entry.npcId),
  };
}

function applyHomeEggs<T extends HomeEggState & { petGid?: unknown; npcId?: unknown }>(pet: T, snapshot: HomeEggSnapshot): T {
  // Prefer the individual ID; furniture is a fallback, never the species ID.
  const { entries } = snapshot;
  const entry = (pet.petGid == null ? undefined : entries.find((egg) => egg.petGid === String(pet.petGid)))
    ?? (pet.npcId == null ? undefined : entries.find((egg) => egg.npcId === String(pet.npcId)
      && (pet.petGid == null || egg.petGid === undefined || egg.petGid === String(pet.petGid))));
  if (entry) return { ...pet, haveEgg: entry.haveEgg, predictedEggAt: entry.predictedEggAt, eggStatus: entry.eggStatus };
  // Absence only proves no existing egg when the scene is complete and every egg can be identified.
  if (snapshot.complete && !snapshot.hasUnidentifiedEggs && (pet.petGid != null || pet.npcId != null)) {
    return { ...pet, haveEgg: false, eggStatus: pet.predictedEggAt !== undefined ? 'laying' : 'none' };
  }
  return pet;
}

export async function queryHome(credentials: Credentials, uid: string): Promise<QueryResult> {
  const homeRaw = await queryInGame(credentials, '/api/v1/games/rocom/ingame/home/info', uid, false);
  const home = homeSummary(homeRaw);
  const [eggResult, petResult] = await Promise.allSettled([
    queryInGame(credentials, '/api/v1/games/rocom/ingame/home/eggs', uid, false, { wait_ms: 15000 }).then(homeEggEntries),
    queryInGame(credentials, '/api/v1/games/rocom/ingame/pet/data', uid, true),
  ]);
  const eggs = eggResult.status === 'fulfilled' ? eggResult.value : undefined;
  if (eggs) home.residentPets = home.residentPets.map((pet) => applyHomeEggs(pet, eggs));
  let pets: PetDetail[] = [];
  let online: boolean | null | undefined = null;
  let detailsError = '';
  if (petResult.status === 'fulfilled') {
    const details = detailItems(petResult.value, home);
    pets = await enrichPetDetails(credentials, eggs ? details.pets.map((pet) => applyHomeEggs(pet, eggs)) : details.pets);
    online = details.online;
    if (home.residentPets.length && !pets.length) {
      detailsError = online === false
        ? '目标玩家当前离线，暂未取得完整个体资料。请上线后刷新。'
        : '暂未取得完整个体资料，请让目标玩家保持游戏在线后刷新。';
    }
  } else {
    detailsError = petResult.reason instanceof Error ? petResult.reason.message : '窝宠个体数据暂时不可用。';
  }
  return {
    uid, home, pets, online, detailsError,
    eggCount: eggs?.count,
    eggsNotice: eggs && (!eggs.complete || eggs.hasUnidentifiedEggs)
      ? '蛋列表未完整覆盖场景或部分蛋未关联到精灵，未确认的个体状态保留家园摘要。' : undefined,
    eggsSource: eggs ? 'eggs' : 'summary',
    eggsError: eggResult.status === 'rejected'
      ? `独立蛋状态暂时不可用，当前使用家园摘要：${eggResult.reason instanceof Error ? eggResult.reason.message : '请稍后刷新。'}` : undefined,
  };
}

const homeFurnitureCatalog = createReferenceCache<Record<string, any>[]>('home-furniture-catalog', REFERENCE_TTL_MS,
  (value): value is Record<string, any>[] => Array.isArray(value) && value.length > 0
    && value.every((item) => (profileCount(item?.furniture_id) ?? 0) > 0 && typeof item?.name === 'string'));

async function sceneFurnitureNames(credentials: Credentials, scene: HomeSceneSnapshot): Promise<HomeSceneSnapshot> {
  if (!scene.items.some((item) => item.kind === 'furniture')) return scene;
  try {
    const catalog = await homeFurnitureCatalog.get('all', async () => {
      const fetchPage = async (page: number) => {
        const { payload } = await requestUpstream(credentials, 'GET', '/api/v1/games/rocom/wiki/furniture', {
          params: { page_no: String(page), page_size: '100' }, timeoutMs: 15000,
        });
        const root = dataFrom(payload);
        if (!Array.isArray(root.items) || profileCount(root.page_no) !== page) throw new Error('家具图鉴分页异常');
        return root;
      };
      const first = await fetchPage(1);
      const total = profileCount(first.total);
      const pages = profileCount(first.total_pages);
      if (!total || !pages || pages > 50) throw new Error('家具图鉴页数异常');
      const entries = [...first.items];
      for (let page = 2; page <= pages; page += 1) {
        const next = await fetchPage(page);
        if (next.total !== first.total || next.total_pages !== first.total_pages) throw new Error('家具图鉴分页发生变化');
        entries.push(...next.items);
      }
      if (entries.length !== total || new Set(entries.map((entry) => String(entry.furniture_id))).size !== total) throw new Error('家具图鉴未完整取得');
      return entries;
    });
    const byId = new Map(catalog.map((item) => [String(item.furniture_id), item]));
    return {
      ...scene,
      items: scene.items.map((item) => {
        if (item.kind !== 'furniture' || !item.configId) return item;
        const reference = byId.get(item.configId);
        return reference ? {
          ...item, name: item.nameKnown ? item.name : reference.name, nameKnown: Boolean(item.nameKnown || reference.name),
          image: typeof reference.icon === 'string' && /^https?:\/\//i.test(reference.icon) ? reference.icon : undefined,
        } : item;
      }),
    };
  } catch {
    return { ...scene, notices: [...scene.notices, '家具名称暂时无法补全，布局和配对仍可查看。'] };
  }
}

export async function queryHomeScene(credentials: Credentials, uid: string): Promise<HomeSceneSnapshot> {
  if (!/^\d{5,12}$/.test(uid)) throw new Error('请先绑定有效的游戏 UID。');
  const root = await queryInGame(credentials, '/api/v1/games/rocom/ingame/home/scene-info', uid, false, { wait_ms: 15000 });
  return sceneFurnitureNames(credentials, parseHomeScene(root, uid));
}

const worldSectionDefinitions: { kind: WorldSection['kind']; title: string; keys: string[] }[] = [
  { kind: 'flowers', title: '花种 NPC', keys: ['flower_npcs', 'flower_seed_npcs', 'flower_seed_npc_list', 'flower_seed_npc_info', 'flower_seed_info'] },
  { kind: 'bosses', title: '世界首领', keys: ['world_leader_npcs', 'world_bosses', 'world_boss_list', 'world_boss_info'] },
  { kind: 'legends', title: '传说 BOSS', keys: ['legendary_npcs', 'legend_bosses', 'legend_boss_list', 'legend_boss_info', 'legendary_bosses', 'legendary_boss_list', 'legendary_boss_info'] },
];

function worldKind(field: string, label: string): WorldSection['kind'] | undefined {
  const value = `${field} ${label}`;
  if (/legend|传说/i.test(value)) return 'legends';
  if (/world_(?:boss|leader)|worldboss|世界首领|世界.?BOSS/i.test(value)) return 'bosses';
  if (/flower|花种/i.test(value)) return 'flowers';
  return undefined;
}

function worldValue(value: unknown): string | undefined {
  if (typeof value === 'string') return value.trim() || undefined;
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  return undefined;
}

function worldBoolean(value: unknown): boolean | undefined {
  if ([true, 'true', '是', 1, '1'].includes(value as any)) return true;
  if ([false, 'false', '否', 0, '0'].includes(value as any)) return false;
  return undefined;
}

function worldTimestamp(value: unknown): number | undefined {
  // Labelled rows include the numeric timestamp followed by an upstream date annotation.
  const numeric = typeof value === 'string' ? value.match(/^\s*(\d+)(?:\s|$)/)?.[1] : value;
  return eggTimestamp(numeric);
}

// world-info only supplies npc_cfg_id for these entities. The mapping follows
// NPC_REFRESH_CONTENT_CONF -> LEGENDARY_BATTLE_EVENT.pet_base_id in the installed game.
const legendaryNpcProfiles: Record<string, { petId: number; name: string }> = legendaryNpcOptions;

function worldTimeText(at: number): string {
  const date = new Date(at + 8 * 60 * 60 * 1000);
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${date.getUTCMonth() + 1}月${date.getUTCDate()}日 ${pad(date.getUTCHours())}:${pad(date.getUTCMinutes())}`;
}

function worldEntry(value: unknown, title: string, index: number, now: number): WorldEntry {
  const raw = asObject(value);
  const facts: WorldFact[] = [];
  const fields: [string, string][] = [
    ['map_name', '地图'], ['zone_name', '区域'], ['area_name', '区域'], ['location_name', '地点'],
    ['seed_name', '花种'], ['flower_seed_name', '花种'], ['description', '说明'],
    ['remain_times', '剩余次数'], ['remaining_count', '剩余次数'],
  ];
  for (const [key, label] of fields) {
    const text = worldValue(raw[key]);
    if (text !== undefined && !facts.some((fact) => fact.label === label)) facts.push({ label, value: text });
  }
  const position = asObject(raw.pos ?? raw.position);
  const coordinates = ['x', 'y', 'z'].flatMap((axis) => worldValue(position[axis]) === undefined ? [] : [`${axis.toUpperCase()} ${worldValue(position[axis])}`]);
  if (coordinates.length) facts.push({ label: '坐标', value: coordinates.join(' · ') });
  const level = profileCount(raw.level);
  if (level !== undefined && level > 0) facts.push({ label: '等级', value: `Lv.${level}` });
  const defeated = worldBoolean(raw.is_world_boss_defeated ?? raw.is_defeated);
  const unlocked = worldBoolean(raw.is_camp_unlock ?? raw.is_unlocked);
  const available = worldBoolean(raw.is_available);
  const status = defeated === true ? '已击败' : unlocked === false ? '未解锁'
    : available === true ? '可挑战' : defeated === false ? '尚未击败'
      : worldValue(raw.status_name ?? raw.state_name) ?? (typeof raw.status === 'string' && !/^\d+$/.test(raw.status) ? raw.status : undefined);
  if (unlocked !== undefined) facts.push({ label: '所在营地', value: unlocked ? '已解锁' : '尚未解锁' });
  if (available === false) facts.push({ label: '挑战状态', value: '暂不可挑战' });
  const star = profileCount(raw.star);
  // The protocol's blood and status numbers have no documented game-unit/enum mapping.
  // Do not present them as HP, percentages, or actionable state.
  const endAt = worldTimestamp(raw.end_timestamp ?? raw.end_time);
  if (endAt !== undefined) facts.push({ label: endAt > now ? '到期时间' : '已到期', value: worldTimeText(endAt) });
  const refreshAt = worldTimestamp(raw.next_refresh_time ?? raw.refresh_time);
  if (refreshAt !== undefined) facts.push({ label: refreshAt > now ? '下次刷新' : '刷新记录', value: worldTimeText(refreshAt) });
  const seedOwner = worldValue(raw.select_flower_owner_id);
  if (seedOwner === '0') facts.push({ label: '花种选择', value: '尚未选择' });
  const npcProfile = legendaryNpcProfiles[String(raw.npc_cfg_id ?? raw.npc_id ?? '')];
  const petId = petWikiId(raw.battle_petbase_id ?? raw.pet_id ?? raw.battle_pet_base_id ?? npcProfile?.petId);
  const name = worldValue(raw.name ?? raw.npc_name ?? raw.boss_name ?? raw.pet_name) ?? npcProfile?.name;
  return {
    id: String(raw.npc_obj_id ?? raw.npc_logic_id ?? raw.npc_id ?? raw.boss_id ?? raw.id ?? index),
    name: name ?? `${title} ${index + 1}`,
    nameKnown: Boolean(name), petId, star: star !== undefined && star > 0 ? star : undefined,
    status, facts,
  };
}

function worldSectionFacts(raw: Record<string, any>): WorldFact[] {
  const facts: WorldFact[] = [];
  const challenges = profileCount(raw.available_challenge_num_via_star ?? raw.available_challenge_num);
  if (challenges !== undefined) facts.push({ label: '可挑战次数', value: `${challenges} 次` });
  const remaining = finiteNumber(raw.remain_time);
  if (remaining !== undefined && remaining > 1e9) {
    const at = eggTimestamp(remaining);
    if (at !== undefined) facts.push({ label: '本期截止', value: worldTimeText(at) });
  } else if (remaining !== undefined && remaining >= 0) {
    facts.push({ label: '剩余时间', value: remaining === 0 ? '已结束' : `${Math.ceil(remaining / 60)} 分钟` });
  }
  return facts;
}

function worldSections(root: Record<string, any>, now: number): WorldSection[] {
  const world = Object.keys(asObject(root.world_info)).length ? asObject(root.world_info) : root;
  ensureGameResult(root, '世界信息');
  ensureGameResult(world, '世界信息');
  const sections: WorldSection[] = worldSectionDefinitions.map(({ kind, title, keys }) => {
    const key = keys.find((key) => key in world);
    const raw = key === undefined ? undefined : world[key];
    const items = Array.isArray(raw) ? raw : asObject(raw).boss_npcs ?? asObject(raw).items ?? asObject(raw).list;
    return {
      kind, title,
      entries: Array.isArray(items) ? items.map((value: unknown, index: number) => worldEntry(value, title, index, now)) : undefined,
      facts: worldSectionFacts(asObject(raw)),
    };
  });
  const rows: Record<string, any>[] = Array.isArray(root.rows) ? root.rows : [];
  const groups = new Map<string, { kind: WorldSection['kind']; raw: Record<string, unknown> }>();
  const sectionData = new Map<WorldSection['kind'], Record<string, unknown>>();
  const roots = new Map<WorldSection['kind'], string>();
  for (const row of rows) {
    const field = String(row.field ?? '');
    const kind = worldKind(field, String(row.label ?? ''))
      ?? [...roots].find(([, path]) => field.startsWith(`${path}.`) || field.startsWith(`${path}[`))?.[0];
    if (!kind) continue;
    const section = sections.find((section) => section.kind === kind)!;
    if (!roots.has(kind)) roots.set(kind, field.split(/[.[]/)[0]);
    const text = worldValue(row.value);
    if (text === undefined || /^\(\d+B\)$/.test(text) || /^<\d+B\s+hex=/i.test(text)) continue;
    // A repeated marker describes a list; it is never a separate NPC.
    if (/^repeated\s*[×x]\s*\d+$/i.test(text) || ['[]', '0'].includes(text) && !field.includes('[')) {
      if (!field.includes('[') && (/boss_npcs|_list$/.test(field) || field === roots.get(kind))
        && (/^repeated\s*[×x]\s*0$/i.test(text) || text === '[]' || text === '0')) section.entries ??= [];
      continue;
    }
    const match = field.match(/^(.*?\[\d+\])\.(\w+)$/);
    if (match) {
      const group = groups.get(match[1]) ?? { kind, raw: {} };
      group.raw[match[2]] = row.value;
      groups.set(match[1], group);
    } else if (!field.includes('[')) {
      const raw = sectionData.get(kind) ?? {};
      raw[field.split('.').at(-1)!] = row.value;
      sectionData.set(kind, raw);
    }
  }
  for (const [id, group] of groups) {
    const section = sections.find((section) => section.kind === group.kind)!;
    const definition = worldSectionDefinitions.find((definition) => definition.kind === group.kind)!;
    if (definition.keys.some((key) => key in world)) continue;
    section.entries ??= [];
    section.entries.push({ ...worldEntry(group.raw, section.title, section.entries.length, now), id });
  }
  for (const section of sections) {
    if (!section.facts?.length) section.facts = worldSectionFacts(sectionData.get(section.kind) ?? {});
  }
  return sections;
}

async function enrichWorldEntries(credentials: Credentials, sections: WorldSection[]): Promise<WorldSection[]> {
  const ids = [...new Set(sections.flatMap((section) => section.entries?.flatMap((entry) => entry.petId ? [entry.petId] : []) ?? []))];
  const profiles = new Map<string, Record<string, any>>();
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(3, ids.length) }, async () => {
    while (next < ids.length) {
      const id = ids[next++];
      profiles.set(id, await petSpeciesProfile(credentials, id));
    }
  }));
  return sections.map((section) => ({
    ...section,
    entries: section.entries?.map((entry) => {
      const profile = profiles.get(entry.petId ?? '') ?? {};
      const name = worldValue(profile.name);
      return { ...entry, name: entry.nameKnown ? entry.name : name ?? entry.name, nameKnown: entry.nameKnown || Boolean(name), image: worldValue(profile.icon) };
    }),
  }));
}

export async function queryWorldInfo(credentials: Credentials, uid: string): Promise<WorldSnapshot> {
  if (!/^\d{5,12}$/.test(uid)) throw new Error('请先绑定有效的游戏 UID。');
  const root = await queryInGame(credentials, '/api/v1/games/rocom/ingame/player/world-info', uid, false);
  const fetchedAt = Date.now();
  const sections = worldSections(root, fetchedAt);
  if (sections.every((section) => section.entries === undefined)) throw new Error('世界信息暂未返回花种 NPC、世界首领或传说 BOSS，请保持游戏在线后刷新。');
  return { uid, fetchedAt, sections: await enrichWorldEntries(credentials, sections) };
}

function profileCount(value: unknown): number | undefined {
  if ((typeof value !== 'number' && typeof value !== 'string') || String(value).trim() === '') return undefined;
  const count = Number(value);
  return Number.isSafeInteger(count) && count >= 0 ? count : undefined;
}

function profileAvatar(value: unknown): string | undefined {
  if (typeof value !== 'string' && typeof value !== 'number') return undefined;
  const text = String(value).trim();
  if (!text) return undefined;
  if (/^https?:\/\//i.test(text) || text.startsWith('data:image/')) return text;
  return `${BASE_URL}/api/v1/resources/wiki/assets/profile/avatar/${encodeURIComponent(text)}.png`;
}

function collectionCount(root: Record<string, any>, ...keys: string[]): number | undefined {
  for (const key of keys) {
    const value = profileCount(root[key]);
    if (value !== undefined) return value;
  }
  return undefined;
}

function collectionArray(value: unknown): Record<string, any>[] {
  if (Array.isArray(value)) return value.filter((item): item is Record<string, any> => Boolean(item && typeof item === 'object'));
  const root = asObject(value);
  for (const key of ['pets', 'pet_list', 'pet_summary', 'backpack', 'pet_info', 'list', 'items', 'records', 'data', 'results', 'result']) {
    if (Array.isArray(root[key])) return collectionArray(root[key]);
    if (root[key] && typeof root[key] === 'object') {
      const nested = collectionArray(root[key]);
      if (nested.length) return nested;
    }
  }
  return [];
}

function normalizedPetId(value: unknown): string | undefined {
  if (value === undefined || value === null || value === '') return undefined;
  const text = String(value).trim();
  if (!text) return undefined;
  const numeric = Number(text);
  return Number.isSafeInteger(numeric) && numeric > 0 && numeric < 3000 ? String(numeric + 3000) : text;
}

function collectionPet(raw: Record<string, any>): CollectionPet | null {
  const id = normalizedPetId(raw.pet_base_id ?? raw.base_id ?? raw.pet_cfg_id ?? raw.pet_id ?? raw.id ?? raw.conf_id);
  const name = raw.pet_name ?? raw.name ?? raw.pet_default_name ?? raw.nickname;
  if (id === undefined && (name === undefined || name === null || !String(name).trim())) return null;
  const imageValue = raw.pet_img_url ?? raw.image_url ?? raw.icon_url ?? raw.icon ?? raw.pet_icon_url;
  const image = typeof imageValue === 'string' && imageValue.trim()
    ? /^https?:\/\//i.test(imageValue) ? imageValue : `${BASE_URL}${imageValue.startsWith('/') ? '' : '/'}${imageValue}`
    : id !== undefined ? `${BASE_URL}/api/v1/resources/wiki/assets/pets/${encodeURIComponent(String(id))}/icon.png` : undefined;
  return {
    id: id ?? String(name),
    name: String(name ?? id),
    image,
    level: profileCount(raw.pet_level ?? raw.level),
  };
}

async function queryCollectionSubset(credentials: Credentials, subset: number): Promise<CollectionPet[]> {
  const result: CollectionPet[] = [];
  for (let page = 1; page <= 100; page += 1) {
    const { payload } = await requestUpstream<Record<string, any>>(credentials, 'GET', '/api/v1/games/rocom/battle/pets', {
      params: { pet_subset: String(subset), page_no: String(page), page_size: '100' }, timeoutMs: 30000,
    });
    const root = dataFrom(payload);
    const items = collectionArray(root).map(collectionPet).filter((item): item is CollectionPet => Boolean(item));
    result.push(...items);
    const total = profileCount(root.total ?? root.total_count ?? root.count);
    if (!items.length || items.length < 100 || (total !== undefined && result.length >= total)) break;
  }
  return result;
}

export async function queryCollectionPets(credentials: Credentials, kind: CollectionKind): Promise<CollectionPet[]> {
  if (!credentials.frameworkToken) throw new Error('请先登录游戏账号后查看收集详情。');
  if (kind === 'shining') return queryCollectionSubset(credentials, 2);
  if (kind === 'glass') return queryCollectionSubset(credentials, 3);
  // Inventory does not represent previously unlocked handbook entries.
  throw new Error('暂未接通已解锁图鉴名单，无法准确查询未收集精灵。');
}


/**
 * 读取账号炫彩背包。
 *
 * 上游 battle/pets?pet_subset=3 每行只返回 pet_base_id / pet_img_url /
 * pet_level / pet_mutation / pet_name / pet_talent_level / pet_types_info，
 * 不含配色与粒子；配色与粒子只在家园场景精灵数据中出现，故此处不做承诺。
 */
export async function queryGlassInventory(credentials: Credentials, zone: 0 | 1, onProgress?: (page: number) => void): Promise<GlassInventory> {
  if (!credentials.frameworkToken) throw new Error('请先在账号设置中扫码登录游戏账号。');
  const pets: GlassPet[] = [];
  let expectedTotal: number | undefined;
  let rowCount = 0;
  let totals: GlassTotals = {};
  for (let page = 1; page <= 100; page += 1) {
    onProgress?.(page);
    const { payload } = await requestUpstream<Record<string, any>>(credentials, 'GET', '/api/v1/games/rocom/battle/pets', {
      params: { zone: String(zone), pet_subset: '3', page_no: String(page), page_size: '100' }, timeoutMs: 30000,
    });
    const root = dataFrom(payload);
    // An absent list is a schema error, not an empty inventory.
    const rows = ['pets', 'pet_list', 'list', 'items', 'records'].map((key) => root[key]).find(Array.isArray);
    if (!rows) throw new Error('上游未返回可识别的炫彩列表，无法完整统计。');
    if (page === 1) {
      totals = {
        dazzling: profileCount(root.dazzling_pet_count),
        shiny: profileCount(root.shiny_pet_count),
        great: profileCount(root.great_pet_count),
        averageLevel: finiteNumber(root.average_pet_level),
        listTotal: profileCount(root.total) ?? profileCount(root.total_count),
      };
          }
    const total = profileCount(root.total ?? root.total_count);
    if (expectedTotal !== undefined && total !== undefined && total !== expectedTotal) throw new Error('查询期间精灵列表发生变化，请刷新重试。');
    expectedTotal ??= total;
    const pageNumber = profileCount(root.page_no);
    if (pageNumber !== undefined && pageNumber !== page) throw new Error('上游返回页码异常，请刷新重试。');
    for (const raw of rows) pets.push(parseGlassPet(raw, rowCount++));
        if (expectedTotal !== undefined && rowCount > expectedTotal) throw new Error('上游列表总数与明细不一致，请刷新重试。');
    const totalPages = profileCount(root.total_pages);
    const pageSize = profileCount(root.page_size) || 100;
    const more = typeof root.has_more === 'boolean' ? root.has_more
      : totalPages !== undefined ? page < totalPages
        : expectedTotal !== undefined ? rowCount < expectedTotal : rows.length >= pageSize;
    if (!more) {
      if (expectedTotal !== undefined && rowCount !== expectedTotal) throw new Error('炫彩分页尚未完整返回，请刷新重试。');
      return { pets, zone, fetchedAt: Date.now(), totals };
    }
    if (!rows.length) throw new Error('炫彩分页中断，无法展示不完整统计。');
  }
  throw new Error('炫彩列表超出单次读取范围，未展示不完整统计。');
}

export async function queryPlayerProfile(credentials: Credentials, uid: string): Promise<PlayerProfile> {
  const results = await Promise.allSettled([
    queryInGame(credentials, '/api/v1/games/rocom/ingame/player/card', uid, false, { source: 'friend' }),
    queryInGame(credentials, '/api/v1/games/rocom/ingame/player/search', uid, false),
    ...(credentials.frameworkToken ? [requestUpstream<Record<string, any>>(credentials, 'GET', '/api/v1/games/rocom/profile/collection', { timeoutMs: 30000 })] : []),
  ]);
  const cardRaw = results[0].status === 'fulfilled' ? results[0].value : {};
  const searchRaw = results[1].status === 'fulfilled' ? results[1].value : {};
  const collectionRaw = results[2]?.status === 'fulfilled' ? results[2].value.payload : {};
  const card = asObject(cardRaw.player_card_brief_info);
  const petStats = asObject(card.card_pet_info);
  const player = asObject(searchRaw.player_info);
  const collection = dataFrom(collectionRaw);
  if (!Object.keys(card).length && !Object.keys(player).length) {
    const failed = results.find((result) => result.status === 'rejected');
    throw new Error(failed?.status === 'rejected' && failed.reason instanceof Error
      ? failed.reason.message : '暂时无法读取玩家档案，请稍后重试。');
  }
  return {
    uid,
    name: typeof player.name === 'string' && player.name.trim() ? player.name : undefined,
    avatarUrl: profileAvatar(card.card_icon_selected ?? card.card_avatar_url ?? player.avatar_url ?? player.avatar),
    level: profileCount(player.level),
    worldLevel: profileCount(player.world_level),
    online: typeof player.online === 'boolean' ? player.online : typeof cardRaw.online === 'boolean' ? cardRaw.online : undefined,
    handbookCount: profileCount(card.card_handbook_collect_num ?? player.card_handbook_collect_num),
    handbookTotal: collectionCount(collection, 'total_collection_count', 'totalCollectionCount', 'collection_total_count'),
    shiningCount: profileCount(petStats.collected_shining_pet_count),
    glassCount: profileCount(petStats.collected_glass_pet_count),
    loginChannel: profileCount(player.cli_login_channel) === 1 || profileCount(player.cli_login_channel) === 2
      ? profileCount(player.cli_login_channel) as 1 | 2 : undefined,
    fetchedAt: Date.now(),
    notice: !Object.keys(card).length ? '部分收集统计暂时未返回，可刷新重试。'
      : !Object.keys(player).length ? '昵称和等级暂时未返回，收集统计仍可查看。' : undefined,
  };
}

function toTimestamp(value: unknown): number | undefined {
  if (value === undefined || value === null || value === '') return undefined;
  const numeric = Number(value);
  if (Number.isFinite(numeric)) return numeric < 100000000000 ? numeric * 1000 : numeric;
  const parsed = Date.parse(String(value));
  return Number.isNaN(parsed) ? undefined : parsed;
}

function firstValue(...values: unknown[]): unknown {
  return values.find((value) => value !== undefined && value !== null && value !== '');
}

function normalizeMerchantGood(raw: Record<string, any>, category: string, activity: Record<string, any>, now: number): MerchantGood | null {
  const start = toTimestamp(firstValue(raw.start_time, raw.startTime, activity.start_time, activity.startTime));
  const end = toTimestamp(firstValue(raw.end_time, raw.endTime, activity.end_time, activity.endTime));
  const rawRound = finiteNumber(raw.round);
  const round = rawRound !== undefined && Number.isInteger(rawRound) && rawRound >= 0 && rawRound <= 4 ? rawRound : undefined;
  const hour = new Date(now + 8 * 60 * 60 * 1000).getUTCHours();
  const currentRound = hour < 8 ? 0 : Math.floor((hour - 8) / 4) + 1;
  if (round !== undefined && round > 0 && round !== currentRound) return null;
  if (start !== undefined && now < start) return null;
  if (end !== undefined && now >= end) return null;
  return {
    name: String(firstValue(raw.name, raw.goods_name, raw.item_name, raw.title) || '未知商品'),
    image: firstValue(raw.icon_url, raw.iconUrl, raw.image_url, raw.image) as string | undefined,
    category,
    price: firstValue(raw.price, raw.cost) as string | number | undefined,
    limit: firstValue(raw.buy_limit_num, raw.buyLimitNum, raw.limit) as string | number | undefined,
    startsAt: start,
    endsAt: end,
    round,
  } satisfies MerchantGood;
}

export async function getMerchantInfo(credentials: Credentials, refresh = false): Promise<MerchantSnapshot> {
  const { payload } = await requestUpstream<Record<string, any>>(credentials, 'GET', '/api/v1/games/rocom/merchant/info', {
    timeoutMs: 20000,
    params: { refresh: refresh ? 'true' : 'false', random_goods: 'all' },
  });
  const root = dataFrom(payload);
  const activities = Array.isArray(root.merchantActivities)
    ? root.merchantActivities
    : Array.isArray(root.merchant_activities) ? root.merchant_activities : [];
  const now = Date.now();
  const activity = activities.find((item: Record<string, any>) => {
    const start = toTimestamp(item.start_time ?? item.startTime);
    const end = toTimestamp(item.end_time ?? item.endTime);
    return (start === undefined || start <= now) && (end === undefined || end > now);
  }) || activities[0] || {};
  const entries: [string, unknown[]][] = [
    ['道具', Array.isArray(activity.get_props) ? activity.get_props : []],
    ['额外道具', Array.isArray(activity.get_extra_props) ? activity.get_extra_props : []],
    ['精灵', Array.isArray(activity.get_pets) ? activity.get_pets : []],
    ['商品', Array.isArray(root.goods) ? root.goods : Array.isArray(root.products) ? root.products : []],
  ];
  let goods: MerchantGood[] = entries.flatMap(([category, items]) => items
    .filter((item): item is Record<string, any> => Boolean(item) && typeof item === 'object')
    .map((item) => normalizeMerchantGood(item, category, activity, now))
    .filter((item): item is MerchantGood => item !== null));

  // Legacy responses can omit all time bounds. Keep their display behavior, while
  // the round cache validator still refuses to treat unbounded data as a new round.
  const activityHasBounds = toTimestamp(activity.start_time ?? activity.startTime) !== undefined
    || toTimestamp(activity.end_time ?? activity.endTime) !== undefined;
  const itemHasBounds = entries.some(([, items]) => items.some((item) => {
    if (!item || typeof item !== 'object') return false;
    const raw = item as Record<string, any>;
    return toTimestamp(raw.start_time ?? raw.startTime) !== undefined
      || toTimestamp(raw.end_time ?? raw.endTime) !== undefined
      || finiteNumber(raw.round) !== undefined;
  }));
  if (!goods.length && activities.length && !activityHasBounds && !itemHasBounds) {
    goods = (['get_props', 'get_extra_props', 'get_pets'] as const).flatMap((key, index) => {
      const category = ['道具', '额外道具', '精灵'][index];
      const items = Array.isArray(activity[key]) ? activity[key] : [];
      return items
        .filter((item: unknown): item is Record<string, any> => Boolean(item) && typeof item === 'object')
        .map((item: Record<string, any>) => ({
          name: String(firstValue(item.name, item.goods_name, item.item_name, item.title) || '未知商品'),
          image: firstValue(item.icon_url, item.iconUrl, item.image_url, item.image) as string | undefined,
          category,
          price: firstValue(item.price, item.cost) as string | number | undefined,
          limit: firstValue(item.buy_limit_num, item.buyLimitNum, item.limit) as string | number | undefined,
        }));
    });
  }

  const unique = new Map<string, MerchantGood>();
  goods.forEach((item) => unique.set(`${item.category}:${item.name}`, item));
  const updatedAt = firstValue(root.updated_at, root.update_time, root.updatedAt, root.timestamp);
  const nextRefreshAt = entries.flatMap(([, items]) => items
    .filter((item): item is Record<string, any> => Boolean(item) && typeof item === 'object')
    .map((item) => toTimestamp(firstValue(item.end_time, item.endTime, activity.end_time, activity.endTime)))
    .filter((value): value is number => value !== undefined && value > now)
  ).concat(toTimestamp(activity.end_time ?? activity.endTime) ?? 0).filter((value) => value > now).sort((a, b) => a - b)[0];
  return {
    goods: [...unique.values()],
    updatedAt: updatedAt === undefined ? undefined : String(updatedAt),
    fetchedAt: new Date(now).toISOString(),
    nextRefreshAt,
    isOpen: [...unique.values()].length > 0,
  };
}

type SizeRange = { min: number; max: number };

function sizeRange(value: unknown, unit: 'height' | 'weight'): SizeRange | undefined {
  const raw = asObject(value);
  const scale = unit === 'height' ? 100 : 1000;
  const field = unit === 'height' ? 'm' : 'kg';
  const baseField = unit === 'height' ? 'cm' : 'g';
  const minBase = finiteNumber(raw[`min_${baseField}`]);
  const maxBase = finiteNumber(raw[`max_${baseField}`]);
  const min = finiteNumber(raw[`min_${field}`]) ?? (minBase === undefined ? undefined : minBase / scale);
  const max = finiteNumber(raw[`max_${field}`]) ?? (maxBase === undefined ? undefined : maxBase / scale);
  return min !== undefined && max !== undefined && min >= 0 && max >= min ? { min, max } : undefined;
}

function sizeRangeLabel(range: SizeRange | undefined, unit: 'm' | 'kg'): string | undefined {
  if (!range) return undefined;
  const digits = unit === 'm' ? 2 : 3;
  const format = (value: number) => String(Number(value.toFixed(digits)));
  return `${format(range.min)}–${format(range.max)} ${unit}`;
}

function normalizeEggMatch(raw: Record<string, any>, boundaryMatch: boolean, heightMeters: number, weightKg: number): EggMatch {
  const pet = asObject(raw.pet);
  const size = asObject(raw.egg_size);
  const body = asObject(pet.body_size);
  const typeNames = Array.isArray(pet.type_names) ? pet.type_names : [];
  const eggGroupNames = Array.isArray(pet.egg_group_names) ? pet.egg_group_names : [];
  const id = firstValue(pet.pet_id, raw.pet_id) || '-';
  const height = sizeRange(size.height, 'height');
  const weight = sizeRange(size.weight, 'weight');
  const position = (value: number, range?: SizeRange) => range && range.max > range.min && value >= range.min && value <= range.max
    ? (value - range.min) / (range.max - range.min) : undefined;
  const heightPos = position(heightMeters, height);
  const weightPos = position(weightKg, weight);
  const sizeHint = heightPos !== undefined && weightPos !== undefined
    ? heightPos >= 0.98 - 1e-9 && weightPos >= 0.98 - 1e-9 ? '大块头' : heightPos <= 0.02 + 1e-9 && weightPos <= 0.02 + 1e-9 ? '小不点' : undefined
    : undefined;
  return {
    id: String(id),
    eggConfId: String(raw.egg_conf_id),
    name: String(firstValue(pet.name, raw.name) || '未知精灵'),
    formLabel: pet.form && pet.form !== '本来的样子' ? String(pet.form) : undefined,
    image: firstValue(pet.icon, raw.icon, pet.small_icon, raw.small_icon, raw.pet_img_url, raw.pet_icon_url, raw.petImage) as string | undefined,
    typeLabel: typeNames.length ? typeNames.join(' / ') : undefined,
    eggGroupLabel: eggGroupNames.length ? eggGroupNames.join(' / ') : undefined,
    heightLabel: sizeRangeLabel(sizeRange(size.height, 'height'), 'm'),
    weightLabel: sizeRangeLabel(sizeRange(size.weight, 'weight'), 'kg'),
    bodyHeightLabel: sizeRangeLabel(sizeRange(body.height, 'height'), 'm'),
    bodyWeightLabel: sizeRangeLabel(sizeRange(body.weight, 'weight'), 'kg'),
    boundaryMatch,
    handbookNo: pet.handbook_no ? String(pet.handbook_no) : undefined,
    hasRideTalent: raw.has_ride_talent === true || pet.has_ride_talent === true,
    sizeHint,
  };
}

function validEggCatalog(value: unknown): value is Record<string, any>[] {
  return Array.isArray(value) && value.length > 0 && value.every((item) => {
    const confId = finiteNumber(item?.egg_conf_id);
    return confId !== undefined && Number.isSafeInteger(confId) && confId > 0
      && Boolean(sizeRange(item.egg_size?.height, 'height') && sizeRange(item.egg_size?.weight, 'weight'));
  });
}

const eggCatalog = createReferenceCache('egg-catalog', REFERENCE_TTL_MS, validEggCatalog, 2);

async function getEggCatalog(credentials: Credentials, onProgress?: (completed: number, total: number) => void): Promise<Record<string, any>[]> {
  return eggCatalog.get(credentials.apiKey, () => fetchEggCatalog(credentials, onProgress));
}

async function fetchEggCatalog(credentials: Credentials, onProgress?: (completed: number, total: number) => void): Promise<Record<string, any>[]> {
  const items = new Map<string, Record<string, any>>();
  let page = 1;
  while (true) {
    const { payload } = await requestUpstream(credentials, 'GET', '/api/v1/games/rocom/wiki/pet-eggs', {
      params: { page_no: String(page), page_size: '100' },
    });
    const root = dataFrom(payload);
    if (!Array.isArray(root.items)) throw new Error('精灵蛋图鉴返回格式异常。');
    for (const item of root.items) {
      const confId = finiteNumber(item?.egg_conf_id);
      if (confId === undefined || !Number.isSafeInteger(confId) || confId <= 0) throw new Error('精灵蛋图鉴缺少配置编号。');
      items.set(String(item.egg_conf_id), item);
    }
    if (typeof root.has_more !== 'boolean') throw new Error('精灵蛋图鉴分页格式异常。');
    onProgress?.(page, Math.max(page, finiteNumber(root.total_pages) ?? page));
    if (!root.has_more) break;
    if (!root.items.length) throw new Error('精灵蛋图鉴分页异常，请稍后重试。');
    page += 1;
    if (page > 100) throw new Error('精灵蛋图鉴分页异常，请稍后重试。');
  }
  if (!items.size) throw new Error('精灵蛋图鉴暂时为空，请稍后重试。');
  const catalog = [...items.values()];
  return catalog;
}

async function eggMatchEstimates(credentials: Credentials, heightMeters: number, weightKg: number, filter: EggPoolFilter): Promise<Map<string, { percent: number; label: string }>> {
  // Percentages are conditional model match scores for this pool, not hatch odds.
  const poolId = filter === 'same_ride' ? '3' : filter === 'magic' ? '1001' : '1';
  const estimates = new Map<string, { percent: number; label: string }>();
  let page = 1;
  while (true) {
    const { payload } = await requestUpstream(credentials, 'GET', '/api/v1/games/rocom/wiki/pet-size/query', {
      timeoutMs: 12000,
      params: { diameter: String(heightMeters), weight: String(weightKg), random_egg_id: poolId, include_display_only: 'true', page_no: String(page), page_size: '100' },
    });
    const root = dataFrom(payload);
    if (!Array.isArray(root.items) || typeof root.has_more !== 'boolean') throw new Error('匹配度数据格式异常。');
    for (const item of root.items) {
      const percent = finiteNumber(item.match?.percent);
      if (percent === undefined || percent < 0 || percent > 100 || !item.egg_conf_id) continue;
      const text = String(item.match?.match_percent_text || '');
      const label = /^<?\d+(?:\.\d+)?%$/.test(text) ? text : `${percent.toFixed(1)}%`;
      estimates.set(String(item.egg_conf_id), { percent, label });
    }
    if (!root.has_more) break;
    if (!root.items.length || ++page > 100) throw new Error('匹配度分页异常。');
  }
  return estimates;
}

export async function searchEggBySize(
  credentials: Credentials, heightMeters: number, weightKg: number, filter: EggPoolFilter = 'all',
  onProgress?: (completed: number, total: number) => void,
): Promise<EggSizeResult> {
  if (!Number.isFinite(heightMeters) || !Number.isFinite(weightKg) || heightMeters <= 0 || weightKg <= 0) throw new Error('请输入有效的蛋身高和体重。');
  const catalog = await getEggCatalog(credentials, onProgress);
  const matches: EggMatch[] = [];
  for (const item of catalog) {
    if (filter === 'normal' && finiteNumber(item.egg_type?.precious_egg_type) !== 0) continue;
    if (filter === 'same_ride' && item.has_ride_talent !== true) continue;
    if (filter === 'magic' && item.has_glass_probability !== true && finiteNumber(item.egg_type?.precious_egg_type) !== 6) continue;
    const height = sizeRange(item.egg_size?.height, 'height');
    const weight = sizeRange(item.egg_size?.weight, 'weight');
    if (!height || !weight) throw new Error('精灵蛋图鉴缺少有效尺寸范围，请稍后重试。');
    // Game displays round height to centimeters and weight to grams.
    const overlaps = (value: number, range: SizeRange, halfStep: number) => value + halfStep >= range.min - 1e-9 && value - halfStep < range.max + 1e-9;
    if (!overlaps(heightMeters, height, 0.005) || !overlaps(weightKg, weight, 0.0005)) continue;
    const inside = (value: number, range: SizeRange) => value >= range.min - 1e-9 && value <= range.max + 1e-9;
    matches.push(normalizeEggMatch(item, !inside(heightMeters, height) || !inside(weightKg, weight), heightMeters, weightKg));
  }
  let estimateFailed = false;
  if (matches.length) {
    try {
      const estimates = await eggMatchEstimates(credentials, heightMeters, weightKg, filter);
      for (const item of matches) {
        const estimate = estimates.get(item.eggConfId);
        if (estimate) {
          item.matchPercent = estimate.percent;
          item.matchLabel = estimate.label;
        }
      }
    } catch {
      estimateFailed = true;
    }
  }
  matches.sort((a, b) => (b.matchPercent ?? -1) - (a.matchPercent ?? -1) || Number(a.boundaryMatch) - Number(b.boundaryMatch) || Number(a.id) - Number(b.id) || a.eggConfId.localeCompare(b.eggConfId));
  return {
    heightMeters, weightKg, poolFilter: filter, matches, catalogCount: catalog.length,
    sourceLabel: `${eggPoolOptions.find((option) => option.key === filter)?.label || '不限'} · 精灵蛋图鉴`,
    notice: `${estimateFailed ? '匹配度暂时无法读取，候选已保留。' : ''}百分比为接口模型匹配度，供参考；仅范围匹配表示尺寸符合，但暂无接口百分比。体型由蛋尺寸推测，以孵化结果为准。`,
  };
}

/** 从精灵蛋图鉴汇总每个蛋配置的蛋尺寸范围，给出大块头/小不点区间。 */
export async function queryEggSizeGuide(
  credentials: Credentials,
  onProgress?: (completed: number, total: number) => void,
): Promise<EggSizeGuideEntry[]> {
  const catalog = await getEggCatalog(credentials, onProgress);
  const entries = new Map<string, EggSizeGuideEntry>();
  for (const item of catalog) {
    const pet = asObject(item.pet);
    const size = asObject(item.egg_size);
    const height = sizeRange(size.height, 'height');
    const weight = sizeRange(size.weight, 'weight');
    if (!height || !weight || height.max <= height.min || weight.max <= weight.min) continue;
    const eggConfId = String(item.egg_conf_id ?? '');
    const id = String(firstValue(pet.pet_id, item.pet_id) || '');
    if (!eggConfId || !id || id === '-') continue;
    const formLabel = pet.form && pet.form !== '本来的样子' ? String(pet.form) : undefined;
    const preciousType = finiteNumber(asObject(item.egg_type).precious_egg_type);
    const poolLabel = item.has_ride_talent === true ? '同乘'
      : item.has_glass_probability === true || preciousType === 6 ? '炫彩'
        : preciousType === undefined || preciousType === 0 ? '普通' : '特殊';
    entries.set(eggConfId, {
      eggConfId,
      id,
      name: String(firstValue(pet.name, item.name) || '未知精灵'),
      formLabel,
      handbookNo: pet.handbook_no ? String(pet.handbook_no) : undefined,
      image: firstValue(pet.icon, item.icon, pet.small_icon, item.small_icon, item.pet_img_url, item.pet_icon_url) as string | undefined,
      poolLabel,
      eggHeightLabel: sizeRangeLabel(height, 'm'),
      eggWeightLabel: sizeRangeLabel(weight, 'kg'),
      hugeHeightMin: height.min + (height.max - height.min) * 0.98,
      hugeHeightMax: height.max,
      hugeWeightMin: weight.min + (weight.max - weight.min) * 0.98,
      hugeWeightMax: weight.max,
      tinyHeightMin: height.min,
      tinyHeightMax: height.min + (height.max - height.min) * 0.02,
      tinyWeightMin: weight.min,
      tinyWeightMax: weight.min + (weight.max - weight.min) * 0.02,
    });
  }
  const handbookNo = (value?: string): number | undefined => {
    if (!value) return undefined;
    const numeric = Number(value);
    return Number.isFinite(numeric) ? numeric : undefined;
  };
  return [...entries.values()].sort((a, b) => {
    const left = handbookNo(a.handbookNo);
    const right = handbookNo(b.handbookNo);
    if (left !== undefined && right !== undefined && left !== right) return left - right;
    if (left !== undefined && right === undefined) return -1;
    if (left === undefined && right !== undefined) return 1;
    if (a.name !== b.name) return a.name < b.name ? -1 : 1;
    const leftForm = a.formLabel ?? '';
    const rightForm = b.formLabel ?? '';
    if (leftForm !== rightForm) return leftForm < rightForm ? -1 : 1;
    const leftEgg = Number(a.eggConfId);
    const rightEgg = Number(b.eggConfId);
    if (Number.isFinite(leftEgg) && Number.isFinite(rightEgg) && leftEgg !== rightEgg) return leftEgg - rightEgg;
    return a.eggConfId < b.eggConfId ? -1 : a.eggConfId > b.eggConfId ? 1 : 0;
  });
}

function eggGroupNames(raw: Record<string, any>): string[] {  const pet = asObject(raw.pet);
  const value = pet.egg_group_names ?? pet.egg_groups ?? raw.egg_group_names ?? raw.egg_groups;
  if (!Array.isArray(value)) return [];
  return [...new Set(value.flatMap((group: unknown) => {
    const name = typeof group === 'string' ? group : asObject(group).name;
    return typeof name === 'string' && name.trim() ? [name.trim()] : [];
  }))];
}

type GenderRatio = { male: number; female: number };

function genderRatio(value: unknown): GenderRatio | undefined {
  const raw = asObject(value);
  const male = finiteNumber(raw.male_percent ?? raw.male ?? raw.male_rate);
  const female = finiteNumber(raw.female_percent ?? raw.female ?? raw.female_rate);
  if (male === undefined || female === undefined || male < 0 || female < 0 || male + female <= 0) return undefined;
  return { male, female };
}

function genderLabel(ratio: GenderRatio | undefined): string | undefined {
  if (!ratio) return undefined;
  if (ratio.male > 0 && ratio.female > 0) return '雄性 / 雌性';
  if (ratio.male > 0) return '仅雄性';
  if (ratio.female > 0) return '仅雌性';
  return '无性别';
}

function normalizeEggPartner(raw: Record<string, any>, sharedGroups: string[], isTarget: boolean, ratio?: GenderRatio): EggPartner {
  const pet = asObject(raw.pet);
  const typeNames = Array.isArray(pet.type_names) ? pet.type_names : [];
  const id = firstValue(pet.pet_id, raw.pet_id) || '-';
  const groups = eggGroupNames(raw);
  return {
    id: String(id),
    eggConfId: String(raw.egg_conf_id),
    name: String(firstValue(pet.name, raw.name) || '未知精灵'),
    formLabel: pet.form && pet.form !== '本来的样子' ? String(pet.form) : undefined,
    image: firstValue(pet.icon, raw.icon, pet.small_icon, raw.small_icon, raw.pet_img_url, raw.pet_icon_url, raw.petImage) as string | undefined,
    typeLabel: typeNames.length ? typeNames.join(' / ') : undefined,
    eggGroupLabel: groups.length ? groups.join(' / ') : undefined,
    sharedGroups,
    genderLabel: genderLabel(ratio),
    hasShiningProbability: raw.has_shining_probability === true || pet.has_shiny === true,
    handbookNo: pet.handbook_no ? String(pet.handbook_no) : undefined,
    isTarget,
  };
}

export async function searchEggPartners(credentials: Credentials, name: string, gender: BreedGender): Promise<EggBreedResult> {
  const query = name.trim();
  if (!query) throw new Error('请输入精灵名称。');
  if (gender !== '雄性' && gender !== '雌性') throw new Error('请选择查询精灵的性别。');
  const catalog = await getEggCatalog(credentials);
  const normalized = query.toLocaleLowerCase();
  const entries = catalog.map((item) => ({ item, name: String(firstValue(asObject(item.pet).name, item.name) || '').trim(), groups: eggGroupNames(item) }));
  const exactTargets = entries.filter((entry) => entry.name.toLocaleLowerCase() === normalized);
  const targets = exactTargets.length ? exactTargets : entries.filter((entry) => entry.name.toLocaleLowerCase().includes(normalized));
  if (!targets.length) throw new Error(`没有找到名为“${query}”的精灵，请检查名称。`);
  const preliminaryGroups = [...new Set(targets.flatMap((entry) => entry.groups))];
  const candidateEntries = entries.filter((entry) => entry.groups.some((group) => preliminaryGroups.includes(group)));
  const allIds = [...new Set([...targets, ...candidateEntries].map((entry) => String(firstValue(asObject(entry.item.pet).pet_id, entry.item.pet_id) || '')).filter(Boolean))];
  const ratioMap = new Map<string, GenderRatio | undefined>();
  let nextIndex = 0;
  await Promise.all(Array.from({ length: Math.min(3, allIds.length) }, async () => {
    while (nextIndex < allIds.length) {
      const id = allIds[nextIndex++];
      const profile = await petSpeciesProfile(credentials, id);
      ratioMap.set(id, genderRatio(profile.gender_ratio));
    }
  }));
  const canBe = (ratio: GenderRatio | undefined, value: BreedGender) => {
    if (!ratio) return true;
    return value === '雄性' ? ratio.male > 0 : ratio.female > 0;
  };
  const validTargets = targets.filter((entry) => canBe(ratioMap.get(String(firstValue(asObject(entry.item.pet).pet_id, entry.item.pet_id) || '')), gender));
  if (!validTargets.length) throw new Error(`“${targets[0].name}”没有${gender}形态，无法按此性别查询。`);
  const partnerGender: BreedGender = gender === '雄性' ? '雌性' : '雄性';
  const targetGroups = [...new Set(validTargets.flatMap((entry) => entry.groups))];
  if (!targetGroups.length) throw new Error(`“${targets[0].name}”暂无可用蛋组资料。`);
  const targetNames = [...new Set(validTargets.map((entry) => entry.name))];
  const matches = candidateEntries
    .map((entry) => {
      const sharedGroups = entry.groups.filter((group) => targetGroups.includes(group));
      if (!sharedGroups.length) return undefined;
      const isTarget = targetNames.includes(entry.name);
      const id = String(firstValue(asObject(entry.item.pet).pet_id, entry.item.pet_id) || '');
      const ratio = ratioMap.get(id);
      if (!canBe(ratio, partnerGender)) return undefined;
      return normalizeEggPartner(entry.item, sharedGroups, isTarget, ratio);
    })
    .filter((item): item is EggPartner => Boolean(item))
    .sort((a, b) => Number(b.isTarget) - Number(a.isTarget) || a.name.localeCompare(b.name, 'zh-Hans') || a.formLabel?.localeCompare(b.formLabel || '', 'zh-Hans') || a.id.localeCompare(b.id));
  return {
    query,
    gender,
    partnerGender,
    targetName: targetNames.join(' / '),
    targetGroups,
    matches,
    catalogCount: catalog.length,
    notice: '结果按共享蛋组筛选；性别、无性别精灵和特殊繁殖规则需以游戏内实际规则为准。',
  };
}

// ---------------------------------------------------------------------------
// 公告与活动（只需要 API Key，不要求登录或绑定 UID）
// ---------------------------------------------------------------------------

export type AnnouncementPage = { items: AnnouncementItem[]; hasMore: boolean; page: number };

export async function queryAnnouncements(credentials: Credentials, page = 1, limit = 20): Promise<AnnouncementPage> {
  const size = Math.min(50, Math.max(1, Math.round(limit)));
  const { payload } = await requestUpstream<Record<string, any>>(credentials, 'GET', '/api/v1/games/rocom/announcement/list', {
    timeoutMs: 15000,
    params: { page: String(Math.max(1, Math.round(page))), limit: String(size) },
  });
  return normalizeAnnouncementList(dataFrom(payload));
}

export async function queryAnnouncementDetail(credentials: Credentials, threadId: string): Promise<AnnouncementDetail> {
  const id = threadId.trim();
  if (!id) throw new Error('缺少公告编号。');
  const { payload } = await requestUpstream<Record<string, any>>(credentials, 'GET', '/api/v1/games/rocom/announcement/detail', {
    timeoutMs: 15000,
    params: { thread_id: id },
  });
  const detail = normalizeAnnouncementDetail(dataFrom(payload));
  if (!detail) throw new Error('公告详情返回格式异常。');
  return detail;
}

export async function queryActivities(credentials: Credentials, refresh = false): Promise<ActivityItem[]> {
  const { payload } = await requestUpstream<Record<string, any>>(credentials, 'GET', '/api/v1/games/rocom/activities/info', {
    timeoutMs: 15000,
    params: refresh ? { refresh: 'true' } : undefined,
  });
  return normalizeActivities(dataFrom(payload));
}

// ---------------------------------------------------------------------------
// 兑换码：官方没有独立的兑换码接口，只能扫公告。公告正文里「口令码：」这类
// 结构是官方固定写法（见 S3「远哥」系列、S5「圣龙宝藏」魔法快报），因此按
// 标题优先级挑最近的公告，再逐条读详情解析，解析失败的单条直接跳过。
// ---------------------------------------------------------------------------

export type RedeemScanResult = {
  codes: RedeemCode[];
  /** 实际读取过正文的公告数 */
  scanned: number;
  /** 候选公告数（标题命中或最近若干条） */
  candidates: number;
  fetchedAt: number;
};

const REDEEM_TITLE_HINT = /兑换码|口令|礼包|福利|魔法快报|前瞻|庆典|嘉年华/;

export async function queryRedeemCodes(
  credentials: Credentials,
  options: { pages?: number; maxDetails?: number } = {},
): Promise<RedeemScanResult> {
  const pages = Math.min(3, Math.max(1, options.pages ?? 2));
  const maxDetails = Math.min(10, Math.max(1, options.maxDetails ?? 6));
  const listed: AnnouncementItem[] = [];
  for (let page = 1; page <= pages; page += 1) {
    try {
      const result = await queryAnnouncements(credentials, page, 20);
      listed.push(...result.items);
      if (!result.hasMore) break;
    } catch (error) {
      // 首页失败才算整体失败；后续页失败就用已拿到的部分继续扫。
      if (page === 1) throw error;
      break;
    }
  }
  if (!listed.length) return { codes: [], scanned: 0, candidates: 0, fetchedAt: Date.now() };

  // 标题带兑换码线索的优先，其次是最新的几条（官方有时把码写进「魔法快报」这类标题）。
  const scored = listed.map((item, index) => ({
    item,
    score: REDEEM_TITLE_HINT.test(item.title) ? 0 : index < 6 ? 1 : 2,
    index,
  }));
  const candidates = scored
    .filter((entry) => entry.score < 2)
    .sort((a, b) => a.score - b.score || a.index - b.index)
    .slice(0, maxDetails);

  const codes: RedeemCode[] = [];
  let scanned = 0;
  for (const entry of candidates) {
    try {
      const detail = await queryAnnouncementDetail(credentials, entry.item.threadId || entry.item.id);
      scanned += 1;
      codes.push(...parseRedeemText(detail.paragraphs, {
        publishedAt: detail.publishedAtMs ?? entry.item.publishedAtMs,
        title: detail.title || entry.item.title,
        announcementId: entry.item.threadId || entry.item.id,
      }));
    } catch {
      // 单条公告读不到不影响整次扫描。
    }
  }
  return { codes, scanned, candidates: candidates.length, fetchedAt: Date.now() };
}
