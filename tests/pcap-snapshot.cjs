const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const createLoader = require('./helpers/load-source.cjs');

const { parsePcapSnapshots, looksLikePcapFile } = createLoader({ TextDecoder })('pcap-snapshot');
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

console.log('pcap-snapshot tests passed');
