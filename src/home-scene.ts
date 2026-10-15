export type HomeScenePoint = { x: number; y: number; z?: number };
export type HomeSceneItemKind = 'pet' | 'furniture' | 'egg';
export type HomeSceneItem = {
  id: string;
  kind: HomeSceneItemKind;
  name: string;
  nameKnown: boolean;
  roomId?: string;
  actorId?: string;
  petGid?: string;
  furnitureGuid?: string;
  configId?: string;
  position?: HomeScenePoint;
  image?: string;
  fallbackImage?: string;
  variant?: string;
  voiceDb?: number;
};
export type HomeSceneRoom = { id: string; name: string };
export type HomeScenePair = { id: string; femaleId: string; maleId: string };
export type HomeSceneSnapshot = {
  uid: string;
  fetchedAt: number;
  homeName?: string;
  rooms: HomeSceneRoom[];
  items: HomeSceneItem[];
  pairs: HomeScenePair[];
  knownKinds: HomeSceneItemKind[];
  pairsKnown: boolean;
  unpositionedCount: number;
  unresolvedPairCount: number;
  notices: string[];
};

type RecordValue = Record<string, any>;
const object = (value: unknown): RecordValue => value && typeof value === 'object' && !Array.isArray(value) ? value as RecordValue : {};
const records = (value: unknown): RecordValue[] => Array.isArray(value) ? value.filter((entry) => entry && typeof entry === 'object' && !Array.isArray(entry)) : [];

function text(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() ? value.trim() : undefined;
}

function number(value: unknown): number | undefined {
  if ((typeof value !== 'number' && typeof value !== 'string') || String(value).trim() === '') return undefined;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : undefined;
}

function identity(...values: unknown[]): string | undefined {
  for (const value of values) {
    // uint64 JSON numbers may already have lost precision. Use the API's exact string instead.
    if (typeof value === 'number' && Number.isSafeInteger(value) && value > 0) return String(value);
    if (typeof value === 'string' && value.trim() && value.trim() !== '0') return value.trim();
  }
  return undefined;
}

function point(value: unknown, scale = 1): HomeScenePoint | undefined {
  const root = object(value);
  const pos = Object.keys(object(root.pos)).length ? object(root.pos) : root;
  const x = number(pos.x);
  const y = number(pos.y);
  const z = number(pos.z);
  if (x === undefined || y === undefined) return undefined;
  // Scene actors use centimetres; room placement coordinates use hundredths of a centimetre.
  // X/Y form the ground plane; Z is elevation and must not collapse rows of furnishings.
  return { x: x / scale, y: y / scale, ...(z !== undefined ? { z: z / scale } : {}) };
}

function sceneRoot(payload: RecordValue): RecordValue {
  let current = payload;
  for (let depth = 0; depth < 6; depth += 1) {
    const code = number(object(current.ret_info).ret_code);
    if (code !== undefined && code !== 0) throw new Error(`游戏暂未返回家园场景（返回码 ${code}），请保持游戏在线后刷新。`);
    const scene = object(current.home_scene_info);
    if (Object.keys(scene).length) { current = scene; continue; }
    if (['home_pets', 'rooms', 'eggs', 'breeding_pairs'].some((key) => Array.isArray(current[key]))) return current;
    const nested = object(current.result ?? current.data);
    if (!Object.keys(nested).length) break;
    current = nested;
  }
  throw new Error('家园场景返回格式异常，请稍后刷新。');
}

function petImages(configId: string | undefined, variant: string | undefined, mutationType: unknown) {
  if (!configId || !/^\d+$/.test(configId)) return {};
  const numeric = Number(configId);
  const id = numeric < 3000 ? numeric + 3000 : numeric;
  const normal = `https://game.gtimg.cn/images/rocom/rocodata/jingling/${id}/icon.png`;
  const shiny = [1, 9].includes(number(mutationType) ?? -1) || Boolean(variant?.includes('异色'));
  return { image: shiny ? normal.replace('icon.png', 'icon_yise.png') : normal, fallbackImage: normal };
}

export function parseHomeScene(payload: RecordValue, uid: string): HomeSceneSnapshot {
  const root = sceneRoot(payload);
  if (['invalid', 'failed', 'error'].includes(String(root.snapshot_status))) throw new Error('家园场景快照未完整取得，请稍后刷新。');
  const notices: string[] = [];
  if (root.snapshot_status && root.snapshot_status !== 'valid') notices.push('场景快照尚不完整，部分对象可能未返回。');
  const items: HomeSceneItem[] = [];
  const rooms: HomeSceneRoom[] = [];
  const furnitureRooms = new Map<string, string>();
  const furnitureIds = new Set<string>();
  const roomSource = Array.isArray(root.rooms) ? root.rooms : object(object(root.home).room_layout).rooms;

  for (const [roomIndex, rawRoom] of records(roomSource).entries()) {
    const roomId = identity(rawRoom.room_id) ?? `room-${roomIndex + 1}`;
    rooms.push({ id: roomId, name: text(rawRoom.room_name) ?? `房间 ${roomIndex + 1}` });
    // Both flattened and per-plane furniture lists are present in live responses.
    const source = Array.isArray(rawRoom.furniture) ? rawRoom.furniture
      : records(rawRoom.planes ?? rawRoom.room_plane_list).flatMap((plane) => records(plane.furniture ?? plane.furniture_list));
    for (const [index, raw] of records(source).entries()) {
      const guid = identity(raw.furniture_guid_exact, raw.furniture_guid);
      const actorId = identity(raw.npc_id, raw.actor_id);
      const id = `furniture:${guid ?? actorId ?? `${roomId}:${index}`}`;
      if (furnitureIds.has(id)) continue;
      furnitureIds.add(id);
      if (guid) furnitureRooms.set(guid, roomId);
      const name = text(raw.furniture_name) ?? text(raw.name);
      items.push({
        id, kind: 'furniture', name: name ?? '名称暂未提供', nameKnown: Boolean(name), roomId,
        actorId, furnitureGuid: guid, configId: identity(raw.config_id, raw.furniture_config_id),
        position: point(raw.position ?? raw.furniture_position, 100),
      });
    }
  }

  const petsByActor = new Map<string, HomeSceneItem>();
  const petIds = new Set<string>();
  for (const [index, raw] of records(root.home_pets).entries()) {
    const actorId = identity(raw.actor_id);
    const petGid = identity(raw.pet_gid);
    const furniture = object(raw.furniture);
    const furnitureGuid = identity(raw.furniture_guid_exact, furniture.furniture_guid, raw.furniture_guid);
    const id = `pet:${actorId ?? petGid ?? index}`;
    if (petIds.has(id)) continue;
    petIds.add(id);
    const name = text(raw.name) ?? text(raw.pet_default_name);
    const configId = identity(raw.pet_cfg_id);
    const variant = text(raw.mutation_name);
    const voice = number(raw.voice);
    const item: HomeSceneItem = {
      id, kind: 'pet', name: name ?? '名称暂未提供', nameKnown: Boolean(name), actorId, petGid, furnitureGuid, configId,
      roomId: identity(furniture.room_id, raw.room_id) ?? (furnitureGuid ? furnitureRooms.get(furnitureGuid) : undefined),
      position: point(raw.pos), variant,
      voiceDb: voice !== undefined && voice >= -100 && voice <= 100 ? voice : undefined,
      ...petImages(configId, variant, raw.mutation_type),
    };
    items.push(item);
    if (actorId) petsByActor.set(actorId, item);
  }

  const eggIds = new Set<string>();
  for (const [index, raw] of records(root.eggs).entries()) {
    const actorId = identity(raw.actor_id, raw.egg_actor_id, raw.obj_id, raw.npc_id);
    const id = `egg:${actorId ?? index}`;
    if (eggIds.has(id)) continue;
    eggIds.add(id);
    const name = text(raw.egg_name) ?? text(raw.name);
    items.push({
      id, kind: 'egg', name: name ?? `场景蛋 ${index + 1}`, nameKnown: Boolean(name), actorId,
      roomId: identity(raw.room_id, object(raw.furniture).room_id),
      position: point(raw.pos ?? raw.position),
    });
  }

  const pairs: HomeScenePair[] = [];
  const seenPairs = new Set<string>();
  let unresolvedPairCount = 0;
  for (const raw of records(root.breeding_pairs)) {
    const femaleActorId = identity(raw.female_actor_id, object(raw.female).actor_id);
    for (const partner of records(raw.male_partners)) {
      const maleActorId = identity(partner.actor_id);
      const key = `${femaleActorId}:${maleActorId}`;
      if (seenPairs.has(key)) continue;
      seenPairs.add(key);
      const female = femaleActorId ? petsByActor.get(femaleActorId) : undefined;
      const male = maleActorId ? petsByActor.get(maleActorId) : undefined;
      if (!female || !male || female.id === male.id) { unresolvedPairCount += 1; continue; }
      pairs.push({ id: key, femaleId: female.id, maleId: male.id });
    }
  }

  const knownKinds: HomeSceneItemKind[] = [];
  if (Array.isArray(root.home_pets)) knownKinds.push('pet');
  if (Array.isArray(roomSource)) knownKinds.push('furniture');
  if (Array.isArray(root.eggs)) knownKinds.push('egg');
  for (const [key, actual] of [['home_pet_count', petIds.size], ['egg_count', eggIds.size]] as const) {
    const expected = number(root[key]);
    if (expected !== undefined && expected !== actual) notices.push(`${key === 'egg_count' ? '蛋' : '精灵'}数量与列表不一致，当前展示已返回对象。`);
  }
  return {
    uid, fetchedAt: Date.now(), homeName: text(object(root.home).home_name), rooms, items, pairs,
    knownKinds, pairsKnown: Array.isArray(root.breeding_pairs),
    unpositionedCount: items.filter((item) => !item.position).length, unresolvedPairCount, notices,
  };
}

export function projectHomeScene(items: HomeSceneItem[], width: number, height: number, padding = 36): Map<string, { left: number; top: number }> {
  const positioned = items.filter((item) => item.position);
  if (!positioned.length || width <= padding * 2 || height <= padding * 2) return new Map();
  const xs = positioned.map((item) => item.position!.x);
  const ys = positioned.map((item) => item.position!.y);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  const scale = Math.min((width - padding * 2) / Math.max(maxX - minX, 1), (height - padding * 2) / Math.max(maxY - minY, 1));
  return new Map(positioned.map((item) => [item.id, {
    left: width / 2 + (item.position!.x - (minX + maxX) / 2) * scale,
    top: height / 2 - (item.position!.y - (minY + maxY) / 2) * scale,
  }]));
}
