const assert = require('node:assert/strict');
const createLoader = require('./helpers/load-source.cjs');

const load = createLoader()('local-profile');

const pet = (id, name, mutation, handbookNo, level = 50) => ({ id, name, mutation, handbookNo, level });
const profile = {
  uid: '5013243',
  name: '安然',
  capturedAt: 1798045770,
  level: 70,
  worldLevel: 5,
  avatarId: '1001016',
  handbookCount: 2,
  handbookNos: [1, 2],
  shiningCount: 2,
  glassCount: 2,
  petCount: 4,
  pets: [
    pet('3001', '喵喵', 1, '002'),
    pet('3004', '迪莫', 8, '001'),
    pet('3005', '水灵', 9, '010'),
    pet('3006', '奇丽花', 0, '011'),
    pet('3007', '测试异色', 32, '012'),
  ],
};

assert.equal(load.PET_MUTATION_SHINING, 1);
assert.equal(load.PET_MUTATION_GLASS, 8);
assert.equal(load.isShiningPet(profile.pets[0]), true);
assert.equal(load.isShiningPet(profile.pets[1]), false);
assert.equal(load.isGlassPet(profile.pets[1]), true);
assert.equal(load.isGlassPet(profile.pets[0]), false);
assert.equal(load.isShiningPet(profile.pets[2]), true, '9 = 异色 + 炫彩');
assert.equal(load.isGlassPet(profile.pets[2]), true);
assert.equal(load.isShiningPet(profile.pets[3]), false);
assert.equal(load.isShiningPet(profile.pets[4]), false, '32 是其他标记，不算异色');

assert.equal(load.HANDBOOK_TOTAL, 497);
assert.equal(load.handbookKey(1), '001');
assert.equal(load.handbookKey('496'), '496');

const handbookRows = load.localCollectionRows(profile, 'handbook');
assert.equal(handbookRows.length, 7, '编号 1、2 在目录里共有 7 条形态记录');
assert.equal(handbookRows[0].handbookNo, '001');
assert.equal(handbookRows[1].handbookNo, '001');
assert.ok(handbookRows.some((row) => row.name === '喵喵'));
assert.ok(handbookRows.some((row) => row.name === '喵喵（陪伴阿布的样子）'));
assert.ok(handbookRows.every((row) => row.image));

const missingRows = load.localCollectionRows(profile, 'missing');
assert.equal(missingRows.length, 678, '497 个编号减去 1、2 后剩余的形态行数');
assert.ok(missingRows.some((row) => row.name === '涟漪白发路路'));
assert.ok(missingRows.every((row) => row.handbookNo !== '001' && row.handbookNo !== '002'));

const shiningRows = load.localCollectionRows(profile, 'shining');
assert.deepEqual(JSON.parse(JSON.stringify(shiningRows.map((row) => row.name))), ['喵喵', '水灵']);
assert.equal(shiningRows[1].level, 50);
const glassRows = load.localCollectionRows(profile, 'glass');
assert.deepEqual(JSON.parse(JSON.stringify(glassRows.map((row) => row.name))), ['迪莫', '水灵']);

const noDetail = { ...profile, handbookNos: undefined, pets: undefined };
assert.equal(load.localCollectionRows(noDetail, 'handbook').length, 0);
assert.equal(load.localCollectionRows(noDetail, 'missing').length, 0);
assert.equal(load.localCollectionRows(noDetail, 'shining').length, 0);
assert.equal(load.localCollectionRows(noDetail, 'glass').length, 0);

// 新抓包缺失的字段沿用上次数据，不被当成 0 清空。
const incoming = { uid: '5013243', capturedAt: 1799000000, level: 71, shiningCount: 3 };
const merged = load.mergeLocalProfile(profile, incoming);
assert.equal(merged.capturedAt, 1799000000);
assert.equal(merged.level, 71);
assert.equal(merged.shiningCount, 3);
assert.equal(merged.worldLevel, 5, '缺失字段沿用旧值');
assert.equal(merged.handbookCount, 2);
assert.deepEqual(JSON.parse(JSON.stringify(merged.handbookNos)), [1, 2], '未提供图鉴明细时保留旧的明细');
assert.equal(merged.pets.length, profile.pets.length, '未提供精灵明细时保留旧的明细');
assert.equal(merged.handbookCapturedAt, profile.handbookCapturedAt ?? undefined);
assert.equal(merged.name, '安然');

const withNewDetail = load.mergeLocalProfile(profile, { ...incoming, handbookNos: [1, 2, 3], pets: [] });
assert.deepEqual(JSON.parse(JSON.stringify(withNewDetail.handbookNos)), [1, 2, 3]);
assert.equal(withNewDetail.handbookCapturedAt, 1799000000);
assert.equal(withNewDetail.pets.length, 0);
assert.equal(withNewDetail.petsCapturedAt, 1799000000);

const prismBag = {
  normal: 2,
  crystal: 25644,
  seasonal: { 织梦棱镜球: 2, 狂欢棱镜球: 3, 铅绘棱镜球: 3, 月涌棱镜球: 3, 宝匣棱镜球: 3 },
};
const prismProfile = { ...profile, prismBag, prismBagCapturedAt: 1798045770 };
const prismSummary = load.prismBallSummary(prismProfile);
assert.equal(prismSummary.owned, 2);
assert.equal(prismSummary.craftable, 16);
assert.equal(prismSummary.total, 18);
assert.equal(prismSummary.seasonalTotal, 14);
assert.equal(prismSummary.seasonal[0].label, '织梦');
assert.equal(load.prismBallSummary(profile), null);
assert.equal(load.PRISM_CRYSTALS_PER_BALL, 1600);

const prismMerged = load.mergeLocalProfile(profile, { ...incoming, prismBag });
assert.equal(prismMerged.prismBag.crystal, 25644);
assert.equal(prismMerged.prismBagCapturedAt, 1799000000);
assert.equal(prismMerged.prismBag, prismBag);
assert.equal(load.mergeLocalProfile(prismProfile, incoming).prismBag.crystal, 25644, '未提供背包数据时保留旧数量');
assert.equal(load.mergeLocalProfile(prismProfile, incoming).prismBagCapturedAt, 1798045770);
const prismChanges = load.localProfileChanges(prismProfile, { ...incoming, prismBag: { ...prismBag, normal: 0, crystal: 16000, seasonal: { ...prismBag.seasonal, 织梦棱镜球: 4 } } });
assert.equal(prismChanges.find((change) => change.key === 'prismBall').after, 10);
assert.equal(prismChanges.find((change) => change.key === 'prismCrystal').after, 16000);
assert.equal(prismChanges.find((change) => change.key === 'prismSeasonal').after, 16);

const fresh = load.mergeLocalProfile(undefined, { uid: '5013243', capturedAt: 1798045770, handbookNos: [1], pets: [] });
assert.equal(fresh.handbookCapturedAt, 1798045770);
assert.equal(fresh.petsCapturedAt, 1798045770);

const changes = load.localProfileChanges(profile, incoming);
assert.equal(changes.find((change) => change.key === 'level').before, 70);
assert.equal(changes.find((change) => change.key === 'level').after, 71);
assert.equal(changes.find((change) => change.key === 'name'), undefined, '未变化的字段不出现在变化列表');
assert.ok(load.localProfileChanges(undefined, incoming).some((change) => change.key === 'level' && change.before === undefined));

// 存储：按 UID 分开存，只有明确切换才能改变 activeUid。
let document = null;
const doc = {
  readDocument: async (name) => { assert.equal(name, 'local-profile-v1.json'); return document; },
  writeDocument: async (name, content) => { assert.equal(name, 'local-profile-v1.json'); document = content; },
};
const store = createLoader({}, { './document-write': doc, 'expo-secure-store': { getItemAsync: async () => null } })('local-profile-store');
const save = profile => store.applyAccountSnapshot({ profile }, async () => {});
const current = () => {
  const { profiles, activeUid } = store.peekLocalProfileStore();
  return profiles[activeUid];
};

(async () => {
  assert.deepEqual(JSON.parse(JSON.stringify(await store.loadLocalProfileStore())), { version: 1, uids: [], profiles: {} });
  await assert.rejects(save(profile), /添加账号/);
  await store.selectAccount(profile.uid);
  assert.equal(current(), undefined);

  await save({ ...profile });
  assert.equal((current()).name, '安然');

  // 同一 UID 的第二次抓包：缺失字段沿用旧值。
  await save({ uid: '5013243', capturedAt: 1799000000, level: 71, shiningCount: 3 });
  const afterSecond = current();
  assert.equal(afterSecond.level, 71);
  assert.equal(afterSecond.worldLevel, 5);
  assert.equal(afterSecond.handbookCount, 2);

  // 不匹配的抓包不得建档或自动切换。
  await assert.rejects(save({ uid: '7000001', capturedAt: 1799100000 }), /7000001.*5013243/);
  assert.equal(current().uid, '5013243');
  await store.selectAccount('7000001');
  await save({ uid: '7000001', name: '另一个', capturedAt: 1799100000, level: 30 });
  const afterOther = current();
  assert.equal(afterOther.uid, '7000001');
  const all = await store.loadLocalProfileStore();
  assert.deepEqual(Object.keys(all.profiles).sort(), ['5013243', '7000001']);
  assert.equal(all.profiles['5013243'].level, 71);
  assert.equal(all.activeUid, '7000001');

  assert.throws(() => store.parseLocalProfileStore('not json'), /本地档案/);
  assert.throws(() => store.parseLocalProfileStore(JSON.stringify({ version: 2, profiles: {} })), /本地档案/);
  assert.throws(() => store.parseLocalProfileStore(JSON.stringify({ version: 1, profiles: [] })), /本地档案/);
  const restored = store.parseLocalProfileStore(document);
  assert.equal(restored.activeUid, '7000001');
  assert.equal(restored.profiles['5013243'].worldLevel, 5);

  const withPrism = store.parseLocalProfileStore(JSON.stringify({ version: 1, profiles: { '5013243': { ...profile, prismBag, prismBagCapturedAt: 1798045770 } } }));
  assert.equal(withPrism.profiles['5013243'].prismBag.crystal, 25644);
  const badPrism = store.parseLocalProfileStore(JSON.stringify({ version: 1, profiles: { '5013243': { ...profile, prismBag: { crystal: 'x' } } } }));
  assert.equal(badPrism.profiles['5013243'].prismBag, undefined);

  await assert.rejects(save({ uid: 'abc', capturedAt: 1 }), /UID/);

  console.log('local-profile tests passed');
})().catch((error) => { console.error(error); process.exitCode = 1; });
