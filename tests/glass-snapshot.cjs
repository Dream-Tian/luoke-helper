const assert = require('node:assert/strict');
const loadSource = require('./helpers/load-source.cjs');
const {
  GLASS_SNAPSHOT_KIND,
  GLASS_SNAPSHOT_VERSION,
  parseGlassSnapshot,
  summarizeGlassRecords,
} = loadSource()('glass-snapshot');

function snapshot(overrides = {}) {
  return {
    kind: GLASS_SNAPSHOT_KIND,
    version: GLASS_SNAPSHOT_VERSION,
    uid: '5013243',
    name: '安然',
    capturedAt: 1798045770,
    records: [
      {
        id: 'g3070',
        name: '护主犬',
        speciesId: '3070',
        cards: [
          { card: { kind: 'common', colorId: 18, particleId: 1 }, count: 3 },
          { card: { kind: 'common', colorId: 18, particleId: 1 }, count: 2 },
          { card: { kind: 'hidden', hiddenId: 5 }, count: 1 },
        ],
      },
      {
        id: 'g3121',
        name: '大耳帽兜',
        speciesId: 3121,
        cards: [{ card: { kind: 'hidden', hiddenId: 1000 }, count: 2 }],
      },
    ],
    ...overrides,
  };
}

const parsed = parseGlassSnapshot(JSON.stringify(snapshot()));
assert.equal(parsed.uid, '5013243');
assert.equal(parsed.name, '安然');
assert.equal(parsed.records.length, 2);
assert.equal(parsed.records[0].id, 'g3070');
assert.equal(parsed.records[0].cards.length, 2, '同款色卡合并');
assert.equal(parsed.records[0].cards[0].count, 5);
assert.equal(parsed.records[1].speciesId, '3121', '数字 speciesId 转成字符串');
assert.deepEqual(Object.fromEntries(Object.entries(summarizeGlassRecords(parsed.records))), {
  speciesCount: 2, cardCount: 8, commonCount: 5, seasonCount: 1, hiddenCount: 2, unknownCount: 0,
});

// 未知隐藏炫彩也接受（例如新赛季 id=5）；空记录也是合法快照。
const hidden5 = parsed.records[0].cards.find((entry) => entry.card.kind === 'hidden');
assert.equal(hidden5.card.hiddenId, 5);
assert.deepEqual(Object.fromEntries(Object.entries(parseGlassSnapshot(JSON.stringify(snapshot({ records: [] }))).records)), {});
assert.equal(summarizeGlassRecords([]).speciesCount, 0);

assert.throws(() => parseGlassSnapshot('not json'), /JSON/);
assert.throws(() => parseGlassSnapshot(JSON.stringify(snapshot({ kind: 'other' }))), /炫彩抓包快照/);
assert.throws(() => parseGlassSnapshot(JSON.stringify(snapshot({ version: 2 }))), /版本/);
assert.throws(() => parseGlassSnapshot(JSON.stringify(snapshot({ uid: 'abc' }))), /UID/);
assert.throws(() => parseGlassSnapshot(JSON.stringify(snapshot({ capturedAt: 0 }))), /抓包时间/);
assert.throws(() => parseGlassSnapshot(JSON.stringify(snapshot({ records: {} }))), /炫彩记录/);
assert.throws(() => parseGlassSnapshot(JSON.stringify(snapshot({
  records: [{ ...snapshot().records[0], id: undefined }],
}))), /id/);
assert.throws(() => parseGlassSnapshot(JSON.stringify(snapshot({
  records: [snapshot().records[0], snapshot().records[0]],
}))), /重复/);
assert.throws(() => parseGlassSnapshot(JSON.stringify(snapshot({
  records: [{ ...snapshot().records[0], name: ' ' }],
}))), /名称/);
assert.throws(() => parseGlassSnapshot(JSON.stringify(snapshot({
  records: [{ ...snapshot().records[0], cards: [] }],
}))), /色卡/);
assert.throws(() => parseGlassSnapshot(JSON.stringify(snapshot({
  records: [{ ...snapshot().records[0], cards: [{ card: { kind: 'common', colorId: 18 }, count: 1 }] }],
}))), /粒子/);
assert.throws(() => parseGlassSnapshot(JSON.stringify(snapshot({
  records: [{ ...snapshot().records[0], cards: [{ card: { kind: 'common', colorId: 18, particleId: 1 }, count: 0 }] }],
}))), /数量/);
assert.throws(() => parseGlassSnapshot(JSON.stringify(snapshot({
  records: [{ ...snapshot().records[0], cards: [{ card: { kind: 'hidden', hiddenId: 0 }, count: 1 }] }],
}))), /色卡/);

console.log('glass-snapshot tests passed');
