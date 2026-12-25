const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const createLoader = require('./helpers/load-source.cjs');

const { parsePcapSnapshots, looksLikePcapFile, readPcapOwner } = createLoader({ TextDecoder })('pcap-snapshot');
const fixture = path.join(__dirname, 'fixtures/pcapdroid-5013243.pcap');


assert.equal(looksLikePcapFile(new Uint8Array(Buffer.from('{"kind":"x"}'))), false);
assert.throws(() => parsePcapSnapshots(new Uint8Array(Buffer.from('not a pcap'))), /pcap/);
assert.throws(() => parsePcapSnapshots(new Uint8Array([0x0a, 0x0d, 0x0d, 0x0a])), /pcapng|PCAP/);

// 原始抓包包含个人数据，仅在本机有样本时执行完整回归。
if (!fs.existsSync(fixture)) {
  console.log('SKIP: local pcap fixture unavailable');
  process.exit(0);
}
const bytes = new Uint8Array(fs.readFileSync(fixture));
assert.equal(looksLikePcapFile(bytes), true);
const result = parsePcapSnapshots(bytes);
assert.deepEqual(JSON.parse(JSON.stringify(result.account)), {
  uid: '5013243', name: '安然', capturedAt: 1798045770,
});
assert.deepEqual(JSON.parse(JSON.stringify(result.warnings)), []);

// 个人档案解析：等级、世界等级、头像、图鉴与异色/炫彩统计；图鉴明细以图鉴编号去重。
const profile = JSON.parse(JSON.stringify(result.profile));
assert.equal(profile.uid, '5013243');
assert.equal(profile.name, '安然');
assert.equal(profile.capturedAt, 1798045770);
assert.equal(profile.level, 70);
assert.equal(profile.worldLevel, 5);
assert.equal(profile.avatarId, '1001016');
assert.equal(profile.handbookCount, 496);
assert.equal(profile.petCount, 636);
assert.equal(profile.shiningCount, 317);
assert.equal(profile.glassCount, 299);
assert.equal(profile.handbookCapturedAt, 1798045770);
assert.equal(profile.petsCapturedAt, 1798045770);
assert.equal(profile.handbookNos.length, 496);
assert.equal(profile.handbookNos[0], 1);
assert.equal(profile.handbookNos.at(-1), 496);
assert.equal(profile.handbookNos.includes(497), false, '缺少的图鉴编号是 497');
assert.equal(profile.pets.length, 636);
assert.equal(profile.pets.filter((pet) => (pet.mutation & 1) !== 0).length, 317);
assert.equal(profile.pets.filter((pet) => (pet.mutation & 8) !== 0).length, 299);
const mutations = {};
for (const pet of profile.pets) mutations[pet.mutation] = (mutations[pet.mutation] || 0) + 1;
assert.deepEqual(mutations, { 0: 89, 1: 245, 8: 227, 9: 72, 32: 3 });
assert.ok(profile.pets.every((pet) => pet.id && pet.name && pet.handbookNo && pet.image));

// 背包页按页码去重后读取：分光水晶 25644（不是 51288）→ 可做 16 个棱镜球；普通棱镜球 0。
assert.deepEqual(profile.prismBag, {
  normal: 0, crystal: 25644,
  seasonal: { 织梦棱镜球: 2, 狂欢棱镜球: 3, 铅绘棱镜球: 3, 月涌棱镜球: 3, 宝匣棱镜球: 3 },
});
assert.equal(profile.prismBagCapturedAt, 1798045770);

// 与电脑端 Go 解析生成的已交付快照逐字节一致（对象键顺序也相同）。
const digest = (value) => crypto.createHash('sha256').update(JSON.stringify(value)).digest('hex');
assert.equal(result.eggs.eggs.length, 66);
assert.equal(result.eggs.eggs.reduce((sum, egg) => sum + egg.times.length, 0), 111);
assert.equal(digest(result.eggs), '5e3761b8c45f6256441fc0714faf9523b18cc53ed28f3bf1362730e9287c299b');
assert.deepEqual(JSON.parse(JSON.stringify(result.eggs.eggs[0])), {
  eggId: '3011', times: [1778164031, 1790057277, 1792113328, 1792219229, 1793494867],
});

assert.equal(result.glass.records.length, 185);
let common = 0;
let hidden = 0;
for (const record of result.glass.records) {
  for (const entry of record.cards) {
    if (entry.card.kind === 'hidden') hidden += entry.count;
    else common += entry.count;
  }
}
assert.deepEqual({ common, hidden }, { common: 255, hidden: 44 });
assert.equal(digest(result.glass), '5fbd1e0cd3582b748f88123ef92a785443587b26fe66ff053566802778c8e39d');
assert.equal(result.glass.records[0].name, '护主犬');
assert.equal(result.glass.records[0].cards[0].count, 2);

// 同一只恶魔狼同时拥有 S2 与黑白，不能按精灵整行归类。
const load = createLoader();
const { hiddenGlassGroup } = load('glass');
const { summarizeGlassRecords } = load('glass-snapshot');
const wolf = result.glass.records.find(record => record.name === '恶魔狼');
const special = wolf.cards.filter(entry => entry.card.kind === 'hidden');
assert.ok(special.some(({ card }) => card.hiddenId === 2 && hiddenGlassGroup(card.hiddenId) === 'season'));
assert.ok(special.some(({ card }) => card.hiddenId === 1000 && hiddenGlassGroup(card.hiddenId) === 'resident'));
const summary = summarizeGlassRecords(result.glass.records);
assert.equal(summary.seasonCount, 41);
assert.equal(summary.hiddenCount, 3);
assert.equal(summary.unknownCount, 0);
const blackWhite = result.glass.records.filter(record => record.cards.some(({ card }) =>
  card.kind === 'hidden' && hiddenGlassGroup(card.hiddenId) === 'resident'));
assert.deepEqual(Array.from(blackWhite, record => record.name), ['恶魔狼', '大耳帽兜', '棋棋（白子）']);

// 本地档案派生的图鉴 / 异色 / 炫彩明细与抓包统计一致（缺 497 涟漪白发路路）。
const localProfile = createLoader()('local-profile');
const missingRows = localProfile.localCollectionRows(result.profile, 'missing');
assert.equal(missingRows.length, 1);
assert.equal(missingRows[0].name, '涟漪白发路路');
assert.equal(localProfile.localCollectionRows(result.profile, 'shining').length, 317);
assert.equal(localProfile.localCollectionRows(result.profile, 'glass').length, 299);
assert.equal(localProfile.localCollectionRows(result.profile, 'handbook').length, 684);

const prismSummary = localProfile.prismBallSummary(result.profile);
assert.equal(prismSummary.owned, 0);
assert.equal(prismSummary.crystal, 25644);
assert.equal(prismSummary.craftable, 16);
assert.equal(prismSummary.total, 16);
assert.equal(prismSummary.seasonalTotal, 14);

(async () => {
  const owner = await readPcapOwner(bytes, () => true);
  assert.equal(owner.uid, profile.uid, '红点检测的归属必须与完整解析一致');
  assert.equal(owner.capturedAt, profile.capturedAt);
  assert.deepEqual(Object.keys(owner).sort(), ['capturedAt', 'uid']);
  assert.equal(await readPcapOwner(bytes, () => false), undefined, '取消检测不返回旧账号');
  await assert.rejects(readPcapOwner(new Uint8Array(24), () => true), /pcap/i);
  console.log('pcap-snapshot tests passed');
})().catch(error => { console.error(error); process.exitCode = 1; });
