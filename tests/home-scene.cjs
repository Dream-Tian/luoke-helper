const assert = require('node:assert/strict');
const createLoader = require('./helpers/load-source.cjs');

const requests = [];
const scenePayload = { code: 0, data: { home_scene_info: {
  snapshot_status: 'valid', home_pet_count: 2, egg_count: 1,
  home: { home_name: '星屿小屋', room_level: 3 },
  rooms: [
    { room_id: 1, furniture: [
      { furniture_guid: 'chair-f', config_id: 1000013, npc_id: '0', position: { pos: { x: 120000, y: 210000, z: 10000 }, dir: { x: 0, y: 0, z: 0 } } },
      { furniture_guid: 'chair-m', config_id: 1000013, npc_id: 'pet-m', position: { pos: { x: 160000, y: 210000, z: 10000 }, dir: { x: 0, y: 0, z: 0 } } },
    ], planes: [{ furniture: [{ furniture_guid: 'ignored-duplicate', config_id: 1000013, npc_id: '0', position: { pos: { x: 0, y: 0, z: 0 } } }] }] },
    { room_id: 2, furniture: [{ furniture_guid: 'chair-other', config_id: 1000013, npc_id: '0', position: { pos: { x: -30000, y: 10000, z: 0 } } }], planes: [] },
  ],
  home_pets: [
    { actor_id: 'pet-f', pet_gid: 101, pet_cfg_id: 1, name: '雌性精灵', mutation_type: 9, mutation_name: '异色炫彩', voice: -98, furniture_guid: 'chair-f', furniture: { room_id: 1, furniture_position: { pos: { x: 120000, y: 210000, z: 10000 } } }, pos: { x: 1200, y: 2100, z: 100 } },
    { actor_id: 'pet-m', pet_gid: 102, pet_cfg_id: 2, name: '雄性精灵', voice: 96, furniture_guid: 'chair-m', furniture: { room_id: 1, furniture_position: { pos: { x: 160000, y: 210000, z: 10000 } } }, pos: { x: 1600, y: 2100, z: 100 } },
  ],
  eggs: [{ actor_id: 'egg-1', egg_name: '星光蛋', room_id: 1, pos: { x: 1400, y: 2200, z: 100 } }],
  breeding_pairs: [{ female_actor_id: 'pet-f', male_partners: [{ actor_id: 'pet-m' }] }],
} } };

const load = createLoader({
  fetch: async (url, options) => {
    const requestUrl = new URL(url);
    requests.push({ path: requestUrl.pathname, page: requestUrl.searchParams.get('page_no'), body: options?.body ? JSON.parse(options.body) : undefined });
    const body = requestUrl.pathname.endsWith('/scene-info')
      ? scenePayload
      : { code: 0, data: { page_no: 1, page_size: 100, total: 1, total_pages: 1, items: [{ furniture_id: 1000013, name: '拾光赛季精灵', icon: 'https://example.test/furniture.png' }] } };
    return { ok: true, status: 200, text: async () => JSON.stringify(body) };
  },
});
const api = load('rocom');
const scenes = load('home-scene');

const parsed = scenes.parseHomeScene(scenePayload, '1234567');
assert.equal(parsed.homeName, '星屿小屋');
assert.equal(parsed.rooms.length, 2);
assert.equal(parsed.items.filter((item) => item.kind === 'pet').length, 2);
assert.equal(parsed.items.filter((item) => item.kind === 'furniture').length, 3);
assert.equal(parsed.items.filter((item) => item.kind === 'egg').length, 1);
assert.equal(parsed.items.find((item) => item.id === 'pet:pet-f').position.x, 1200);
assert.equal(parsed.items.find((item) => item.id === 'furniture:chair-f').position.x, 1200);
assert.equal(parsed.items.find((item) => item.id === 'furniture:chair-f').roomId, '1');
assert.equal(parsed.items.find((item) => item.id === 'pet:pet-f').image, 'https://game.gtimg.cn/images/rocom/rocodata/jingling/3001/icon_yise.png');
assert.deepEqual(Array.from(parsed.pairs, (pair) => ({ id: pair.id, femaleId: pair.femaleId, maleId: pair.maleId })), [
  { id: 'pet-f:pet-m', femaleId: 'pet:pet-f', maleId: 'pet:pet-m' },
]);
assert.equal(parsed.unpositionedCount, 0);

const layout = scenes.projectHomeScene(parsed.items.filter((item) => item.roomId === '1'), 320, 300);
assert.equal(layout.size, 5);
const femalePoint = layout.get('pet:pet-f');
const malePoint = layout.get('pet:pet-m');
assert.ok(femalePoint.left < malePoint.left);
assert.ok(Math.abs(femalePoint.top - malePoint.top) < 0.01, 'similar room coordinates must remain aligned');
assert.ok(Math.abs((femalePoint.left + malePoint.left) / 2 - 160) < 0.01, 'the room layout is centered');

(async () => {
  const result = await api.queryHomeScene({ apiKey: 'test-key', userIdentifier: 'device' }, '1234567');
  assert.equal(result.uid, '1234567');
  assert.equal(result.items.find((item) => item.id === 'furniture:chair-f').name, '拾光赛季精灵');
  assert.equal(result.items.find((item) => item.id === 'furniture:chair-f').image, 'https://example.test/furniture.png');
  assert.equal(requests[0].path, '/api/v1/games/rocom/ingame/home/scene-info');
  assert.equal(requests[0].body.uid, '1234567');
  assert.equal(requests[0].body.wait_ms, 15000);
  assert.ok(requests.some((request) => request.path.endsWith('/wiki/furniture')));
  assert.throws(() => scenes.parseHomeScene({ home_scene_info: {
    snapshot_status: 'failed', rooms: [], home_pets: [], eggs: [], breeding_pairs: [],
  } }, '1234567'), /快照/);
  console.log('PASS: live-shaped home scene parsing covers rooms, mixed coordinate scales, pets, furniture, eggs and official breeding-pair IDs.');
})().catch((error) => { console.error(error); process.exitCode = 1; });
