const assert = require('node:assert/strict');
const createLoader = require('./helpers/load-source.cjs');

const a = '5013243', b = '7000001', c = '8000002';
const profile = { uid: a, name: '旧档案', capturedAt: 1798045770 };
const file = 'local-profile-v1.json';
const documents = new Map([[file, JSON.stringify({ version: 1, activeUid: a, profiles: { [a]: profile } })]]);
const keys = new Map([['rocom.bound-uid', b], ['rocom.shiny-eggs.v1.s1', '{"3011":3}']]);
const storage = {
  getItemAsync: async key => keys.get(key) ?? null,
  setItemAsync: async (key, value) => { keys.set(key, value); },
  deleteItemAsync: async key => { keys.delete(key); },
};
let writeFailure = false;
function start() {
  return createLoader({ Error }, {
    'expo-secure-store': storage,
    './document-write': {
      readDocument: async name => documents.get(name) ?? null,
      removeDocument: async name => { documents.delete(name); },
      writeDocument: async (name, value) => {
        if (writeFailure) throw Error('disk full');
        documents.set(name, value);
      },
    },
  });
}

(async () => {
  const load = start();
  const accounts = load('local-profile-store');
  const { createEggCollectionStore } = load('shiny-eggs');
  const { saveGlassRecords, loadGlassRecords } = load('glass-store');
  const { appendShinyEggTimelineEntry, loadShinyEggTimeline } = load('shiny-egg-timeline-storage');
  const { importBackup, exportBackup } = load('backup');
  const { removeLocalAccount } = load('account-data');
  const current = accounts.peekLocalProfileStore;
  const scope = () => accounts.collectionScope(current());
  const count = async () => (await createEggCollectionStore(storage, scope()).load())['3011'];
  const oldGlass = [{ id: 'one', name: '旧收藏', cards: [{ kind: 'hidden', hiddenId: 3 }] }];
  await saveGlassRecords('', oldGlass);
  await appendShinyEggTimelineEntry('', { eggId: '3011', eggName: '测试', season: 1, delta: 1, countAfter: 3 });

  const initial = await accounts.loadLocalProfileStore();
  assert.equal(keys.has('rocom.bound-uid'), false);
  assert.equal(initial.activeUid, a, '优先保留原名片账号');
  assert.deepEqual([...initial.uids], [a, b], '旧家园绑定仍可选择');
  assert.equal(await count(), 3);
  const backup = await exportBackup(a, scope());
  assert.equal(JSON.parse(backup).uid, a);
  await assert.rejects(accounts.selectAccount('bad'), /UID/);
  await accounts.selectAccount(b);
  await accounts.selectAccount(b);
  assert.equal(current().uids.length, 2);
  assert.equal((await start()('local-profile-store').loadLocalProfileStore()).activeUid, b);
  assert.equal(await count(), undefined);
  assert.equal((await loadGlassRecords(scope())).length, 0);
  assert.equal((await loadShinyEggTimeline(scope())).length, 0);
  await assert.rejects(importBackup(backup, b, scope()), /UID/);
  let writes = 0;
  for (const part of ['account', 'profile', 'eggs', 'glass']) {
    await assert.rejects(accounts.applyAccountSnapshot({ profile: { ...profile, uid: b }, [part]: { uid: a } },
      async () => { writes++; }), /5013243.*7000001/);
  }
  assert.equal(writes, 0);
  assert.equal(current().profiles[b], undefined);
  assert.throws(() => accounts.assertSnapshotAccount(b, { glass: {} }), /UID/);
  assert.throws(() => accounts.assertSnapshotAccount(undefined, { profile }), /添加账号/);

  // 同一份快照的所有写入期间，后来的切换必须等待。
  let finish;
  const hold = new Promise(resolve => { finish = resolve; });
  const applying = accounts.applyAccountSnapshot({ profile: { ...profile, uid: b } }, async target => {
    await hold;
    assert.equal(target, b);
    await createEggCollectionStore(storage, target).replaceAll({ '3011': 7 });
    await saveGlassRecords(target, [{ ...oldGlass[0], name: '新收藏' }]);
  });
  const switching = accounts.selectAccount(a);
  const stale = accounts.applyAccountSnapshot({ eggs: { uid: b } }, async () => { writes++; });
  finish();
  await Promise.all([applying, switching, assert.rejects(stale, /UID/)]);
  assert.equal(writes, 0, '确认前已切换的预览必须作废');
  assert.equal(current().activeUid, a);
  assert.equal(await count(), 3);
  assert.equal((await loadGlassRecords(scope()))[0].name, '旧收藏');
  assert.equal((await loadShinyEggTimeline(scope())).length, 1);
  writeFailure = true;
  await assert.rejects(accounts.selectAccount(c), /disk full/);
  assert.equal(current().activeUid, a);
  writeFailure = false;

  await removeLocalAccount(a);
  assert.equal(current().activeUid, b);
  assert.equal(await count(), 7);
  assert.equal((await loadGlassRecords(scope()))[0].name, '新收藏');
  assert.equal(current().profiles[a], undefined);
  await accounts.selectAccount(c);
  assert.equal(await count(), undefined);
  await accounts.selectAccount(b);
  assert.equal(await count(), 7);
  await removeLocalAccount(c);
  assert.equal(current().activeUid, b);
  keys.set('rocom.bound-uid', b); // 模拟升级时清理旧键失败
  await removeLocalAccount(b);
  assert.equal((await start()('local-profile-store').loadLocalProfileStore()).activeUid, undefined, '删除后重启不恢复旧绑定');
  await accounts.selectAccount(b);
  assert.equal(await count(), undefined);
  assert.equal((await loadGlassRecords(scope())).length, 0);
  assert.equal((await loadShinyEggTimeline(scope())).length, 0);

  documents.clear();
  const boundOnly = await start()('local-profile-store').loadLocalProfileStore();
  assert.equal(boundOnly.activeUid, b);
  assert.equal(boundOnly.profiles[b], undefined);
  console.log('accounts tests passed');
})().catch(error => { console.error(error); process.exitCode = 1; });
