const assert = require('node:assert/strict');
const createLoader = require('./helpers/load-source.cjs');
const eggFixture = require('./fixtures/egg-catalog.json');

const DAY = 24 * 60 * 60 * 1000;
let now = Date.parse('2026-10-13T01:00:00Z');
class ClockDate extends Date {
  static now() { return now; }
}
const storage = new Map();
const persisted = {
  read: async (key) => storage.get(key) ?? null,
  write: async (key, value) => { storage.set(key, value); },
};
function references() {
  const api = createLoader({ Date: ClockDate })('reference-cache');
  api.configureReferenceStorage(persisted);
  return api;
}

function client(options = {}) {
  const requests = [];
  const load = createLoader({
    Date: ClockDate,
    fetch: async (url) => {
      const path = new URL(url).pathname;
      requests.push(path);
      if (options.failNetwork) throw new Error('offline');
      let data;
      if (path.endsWith('/pet-eggs')) {
        const page = new URL(url).searchParams.get('page_no');
        if (options.partial && page === '2') throw new Error('missing page');
        data = { items: options.partial ? eggFixture.slice(0, 2) : eggFixture, has_more: Boolean(options.partial), total_pages: options.partial ? 2 : 1 };
      } else if (path.endsWith('/pet-size/query')) {
        data = { items: [], has_more: false };
      } else if (path.endsWith('/home/info')) {
        data = { home_info: { home_pets: [] } };
      } else if (path.endsWith('/home/eggs')) {
        data = { eggs: [] };
      } else if (path.endsWith('/pet/data')) {
        data = { npc_pets: [{ pet_gid: 'test-pet', npc_pet: { pet: { base_conf_id: 1, height: 123, weight: 1280, gender: 2 } } }] };
      } else if (path.endsWith('/profile')) {
        data = options.emptyProfile ? {} : { pet_id: '3001', name: '测试精灵', egg_groups: ['植物组'], body_size: { height: { min_cm: 100, max_cm: 200 }, weight: { min_g: 1000, max_g: 2000 } } };
      } else throw new Error(`unexpected request: ${path}`);
      return { ok: true, status: 200, text: async () => JSON.stringify({ code: 0, data }) };
    },
  });
  load('reference-cache').configureReferenceStorage(persisted);
  return { api: load('rocom'), requests };
}

(async () => {
  let calls = 0;
  const valid = (value) => value && typeof value === 'object' && typeof value.name === 'string';
  let cache = references().createReferenceCache('test', DAY, valid);
  await Promise.all(Array.from({ length: 5 }, () => cache.get('same', async () => { calls += 1; return { name: '完整资料' }; })));
  assert.equal(calls, 1, 'simultaneous readers share one API request');
  assert.equal(storage.size, 1);
  cache = references().createReferenceCache('test', DAY, valid);
  const restored = await cache.get('same', async () => { throw new Error('must not fetch after restart'); });
  assert.equal(restored.name, '完整资料');
  now += DAY;
  assert.equal((await cache.get('same', async () => ({ name: '新资料' }))).name, '新资料', 'expires at 24 hours');
  storage.set('test:broken', '{broken');
  assert.equal((await cache.get('broken', async () => ({ name: '重取' }))).name, '重取', 'corrupted disk data falls back to API');
  const beforeFailure = storage.size;
  await assert.rejects(cache.get('failed', async () => { throw new Error('missing page'); }), /missing page/);
  await assert.rejects(cache.get('invalid', async () => ({})), /图鉴/);
  assert.equal(storage.size, beforeFailure, 'failed or invalid responses must not be persisted');
  const isolated = references().createReferenceCache('other', DAY, valid);
  assert.equal((await isolated.get('same', async () => ({ name: '不同资料' }))).name, '不同资料');
  const writeFailureApi = references();
  writeFailureApi.configureReferenceStorage({ read: async () => { throw new Error('read failure'); }, write: async () => { throw new Error('write failure'); } });
  const writeFailureCache = writeFailureApi.createReferenceCache('storage-fail', DAY, valid);
  await writeFailureCache.get('one', async () => ({ name: '依然可用' }));
  assert.equal((await writeFailureCache.get('one', async () => { throw new Error('memory cache should be usable'); })).name, '依然可用');

  storage.clear();
  const credentials = { apiKey: 'test-key', userIdentifier: 'test-device' };
  let instance = client();
  const first = await instance.api.searchEggBySize(credentials, .32, 1.824);
  assert.equal(first.matches.length, 4);
  assert.equal(instance.requests.filter((path) => path.endsWith('/pet-eggs')).length, 1);
  instance = client();
  assert.equal((await instance.api.searchEggBySize(credentials, .32, 1.824)).matches.length, 4);
  assert.equal(instance.requests.filter((path) => path.endsWith('/pet-eggs')).length, 0, 'complete egg catalog persists across cold starts');
  assert.equal(instance.requests.filter((path) => path.endsWith('/pet-size/query')).length, 1, 'model scores still query the current API');
  await instance.api.searchEggBySize({ ...credentials, apiKey: 'different-key' }, .32, 1.824);
  assert.equal(instance.requests.filter((path) => path.endsWith('/pet-eggs')).length, 1, 'egg catalogs stay isolated between API keys');
  now += DAY;
  instance = client();
  await instance.api.searchEggBySize(credentials, .32, 1.824);
  assert.equal(instance.requests.filter((path) => path.endsWith('/pet-eggs')).length, 1, 'expired catalogs fetch a complete replacement');
  storage.clear();
  instance = client({ partial: true });
  await assert.rejects(instance.api.searchEggBySize(credentials, .32, 1.824), /missing page/);
  assert.equal(storage.size, 0, 'partial pagination never creates a durable cache');
  instance = client();
  await instance.api.searchEggBySize(credentials, .32, 1.824);
  assert.equal(instance.requests.filter((path) => path.endsWith('/pet-eggs')).length, 1);

  storage.clear();
  instance = client();
  let home = await instance.api.queryHome(credentials, '1234567');
  assert.equal(home.pets[0].eggGroups[0], '植物组');
  assert.equal(instance.requests.filter((path) => path.endsWith('/profile')).length, 1);
  instance = client();
  home = await instance.api.queryHome(credentials, '1234567');
  assert.equal(home.pets[0].eggGroups[0], '植物组');
  assert.equal(instance.requests.filter((path) => path.endsWith('/profile')).length, 0, 'form-specific profiles and size ranges persist across cold starts');
  assert.equal(instance.requests.filter((path) => path.endsWith('/home/info')).length, 1, 'home data still queries the live API');
  now += DAY;
  instance = client();
  await instance.api.queryHome(credentials, '1234567');
  assert.equal(instance.requests.filter((path) => path.endsWith('/profile')).length, 1);
  storage.clear();
  instance = client({ emptyProfile: true });
  await instance.api.queryHome(credentials, '1234567');
  assert.equal(storage.size, 0, 'empty profiles must not be saved as successful reference data');
  console.log('PASS: cold-start reference caches, 24-hour expiry, request deduplication, key isolation, corrupt/storage failure fallback and complete-page-only persistence; live home and model queries stay live.');
})().catch((error) => { console.error(error); process.exitCode = 1; });
