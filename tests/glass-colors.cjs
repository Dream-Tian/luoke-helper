const assert = require('node:assert/strict');
const createLoader = require('./helpers/load-source.cjs');

const load = createLoader();
const glassColors = load('glass-colors');
const { glassCatalog } = load('glass');

const familyOf = glassColors.glassColorFamilyOfCard;

// 按主色（color1）归类：颜色 ID 1 是「亮X亮 - 蓝绿」，归蓝。
assert.equal(familyOf({ kind: 'common', colorId: 1, particleId: 1 }), 'blue');
assert.equal(familyOf({ kind: 'common', colorId: 6, particleId: 1 }), 'green');
assert.equal(familyOf({ kind: 'common', colorId: 10, particleId: 1 }), 'cyan');
assert.equal(familyOf({ kind: 'common', colorId: 13, particleId: 1 }), 'purple');
assert.equal(familyOf({ kind: 'common', colorId: 15, particleId: 1 }), 'red');
assert.equal(familyOf({ kind: 'common', colorId: 16, particleId: 1 }), 'blue', '浅蓝也归蓝');
assert.equal(familyOf({ kind: 'common', colorId: 37, particleId: 1 }), 'orange', '浅橙归橙');
assert.equal(familyOf({ kind: 'common', colorId: 22, particleId: 1 }), 'green');
assert.equal(familyOf({ kind: 'hidden', hiddenId: 1 }), 'season');
assert.equal(familyOf({ kind: 'hidden', hiddenId: 5 }), 'season');
assert.equal(familyOf({ kind: 'hidden', hiddenId: 1000 }), 'mono');
assert.equal(familyOf({ kind: 'hidden', hiddenId: 999 }), 'other', '未知隐藏编号不硬算进赛季或黑白');
assert.equal(familyOf({ kind: 'hidden', hiddenId: 999 }) !== 'mono', true);

// 39 款常规配色的归属：蓝 11、绿 8、青 7、紫 6、红 4、橙 3。
const distribution = {};
for (const color of glassCatalog.colors) {
  const key = familyOf({ kind: 'common', colorId: color.id, particleId: 1 });
  distribution[key] = (distribution[key] || 0) + 1;
}
assert.deepEqual(distribution, { blue: 11, green: 8, cyan: 7, purple: 6, red: 4, orange: 3 });
for (const color of glassCatalog.colors) {
  assert.notEqual(familyOf({ kind: 'common', colorId: color.id, particleId: 1 }), 'other', `${color.name} 应归类`);
}

const families = glassColors.glassColorFamilies.map((family) => family.key);
assert.deepEqual(JSON.parse(JSON.stringify(families)), ['mono', 'green', 'blue', 'cyan', 'season', 'purple', 'orange', 'red', 'other']);
assert.equal(glassColors.glassColorFamily('blue').label, '蓝');
assert.equal(glassColors.glassColorFamily('nope').label, '其他');

const records = [
  {
    id: 'g1', speciesId: '9999', name: '测试精灵', handbookNo: '001', icon: 'https://example.com/1.png',
    cards: [
      { card: { kind: 'common', colorId: 1, particleId: 1 }, count: 2 },
      { card: { kind: 'common', colorId: 16, particleId: 2 }, count: 1 },
      { card: { kind: 'hidden', hiddenId: 1 }, count: 1 },
      { card: { kind: 'common', colorId: 4, particleId: 1 }, count: 0 },
    ],
  },
  {
    id: 'g2', name: '另一只', handbookNo: '002',
    cards: [
      { card: { kind: 'common', colorId: 6, particleId: 1 }, count: 1 },
      { card: { kind: 'hidden', hiddenId: 1000 }, count: 1 },
    ],
  },
];
const buckets = glassColors.buildGlassColorBuckets(records);
assert.deepEqual(JSON.parse(JSON.stringify(buckets.map((bucket) => [bucket.family.key, bucket.cardCount, bucket.speciesCount, bucket.items.length]))), [
  ['mono', 1, 1, 1],
  ['green', 1, 1, 1],
  ['blue', 3, 1, 2],
  ['season', 1, 1, 1],
]);
const blue = buckets.find((bucket) => bucket.family.key === 'blue');
assert.equal(blue.items[0].recordId, 'g1');
assert.equal(blue.items[0].count, 2);
assert.equal(blue.items[0].icon, 'https://example.com/1.png');
assert.equal(blue.items[0].speciesId, '9999', '保留 speciesId 用于匹配异色头像');
assert.equal(blue.items[1].card.colorId, 16);
assert.equal(new Set(buckets.flatMap((bucket) => bucket.items.map((item) => item.key))).size, 5, '每个色卡条目的 key 唯一');

assert.deepEqual(JSON.parse(JSON.stringify(glassColors.glassColorTotals(records))), { cardCount: 6, speciesCount: 2 });
assert.deepEqual(JSON.parse(JSON.stringify(glassColors.glassColorTotals([]))), { cardCount: 0, speciesCount: 0 });

console.log('glass-colors tests passed');
