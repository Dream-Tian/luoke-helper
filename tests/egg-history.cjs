const assert = require('node:assert/strict');
const loadSource = require('./helpers/load-source.cjs');
const {
  EGG_HISTORY_LIMIT,
  addEggHistoryEntry,
  eggHistoryKey,
  formatEggHistoryTime,
  parseEggHistory,
  removeEggHistoryEntry,
  serializeEggHistory,
} = loadSource()('egg-history');

function match(id, overrides = {}) {
  return {
    id: String(id),
    eggConfId: String(3200000 + id),
    name: `精灵${id}`,
    formLabel: '本来的样子',
    image: `https://example.com/${id}.png`,
    typeLabel: '草',
    eggGroupLabel: '植物组',
    heightLabel: '0.23–0.32 m',
    weightLabel: '0.84–1.84 kg',
    bodyHeightLabel: '0.53–0.76 m',
    bodyWeightLabel: '4.2–5.8 kg',
    boundaryMatch: false,
    handbookNo: String(id),
    hasRideTalent: id % 2 === 0,
    sizeHint: '大块头',
    matchPercent: 88.5,
    matchLabel: '88.5%',
    ...overrides,
  };
}

function result(heightMeters, weightKg, poolFilter = 'all', ids = [1, 2]) {
  return {
    heightMeters,
    weightKg,
    poolFilter,
    matches: ids.map((id) => match(id)),
    sourceLabel: '不限 · 精灵蛋图鉴',
    notice: '百分比为接口模型匹配度，供参考。',
    catalogCount: 168,
  };
}

// —— 置顶、去重、筛选区分 ——
let entries = [];
entries = addEggHistoryEntry(entries, result(0.32, 1.824), 1000);
entries = addEggHistoryEntry(entries, result(0.23, 1.28, 'normal'), 2000);
assert.equal(entries.length, 2);
assert.equal(entries[0].createdAt, 2000, 'newest entry comes first');
assert.equal(entries[1].createdAt, 1000);
assert.equal(eggHistoryKey(entries[1].result), 'all:0.32:1.824');

entries = addEggHistoryEntry(entries, result(0.32, 1.824, 'all', [3]), 3000);
assert.equal(entries.length, 2, 'same size and pool replaces the old entry');
assert.equal(entries[0].createdAt, 3000);
assert.equal(entries[0].result.matches[0].name, '精灵3', 'replacement keeps the latest result');
assert.equal(entries[1].result.poolFilter, 'normal', 'different pool stays separate');

entries = addEggHistoryEntry(entries, result(0.32, 1.824, 'same_ride'), 3500);
assert.equal(entries.length, 3, 'pool is part of the identity');

// —— 数量上限 ——
for (let index = 0; index < EGG_HISTORY_LIMIT + 5; index += 1) {
  entries = addEggHistoryEntry(entries, result(0.1 + index / 100, 1 + index / 100), 10000 + index);
}
assert.equal(entries.length, EGG_HISTORY_LIMIT);
assert.equal(entries[0].createdAt, 10000 + EGG_HISTORY_LIMIT + 4, 'oldest entries are trimmed from the tail');

// —— 快照隔离 ——
const original = result(0.5, 2.5);
const entry = addEggHistoryEntry([], original, 5000)[0];
original.matches[0].name = '被外部改掉';
original.matches.push(match(99));
original.sourceLabel = '被改掉';
assert.equal(entry.result.matches.length, 2, 'history keeps its own copy of matches');
assert.equal(entry.result.matches[0].name, '精灵1');
assert.equal(entry.result.sourceLabel, '不限 · 精灵蛋图鉴');

// —— 序列化 / 反序列化 ——
const serialized = serializeEggHistory(entries);
assert.equal(JSON.parse(serialized).version, 1);
const restored = parseEggHistory(serialized);
const plain = (value) => JSON.parse(JSON.stringify(value));
assert.equal(restored.length, entries.length);
assert.deepEqual(plain(restored[0]), plain(entries[0]));
assert.deepEqual(plain(restored[0].result.matches[0]), plain(entries[0].result.matches[0]));

// —— 坏文件与脏数据 ——
assert.equal(parseEggHistory(null).length, 0);
assert.equal(parseEggHistory('').length, 0);
assert.equal(parseEggHistory('{not json').length, 0);
assert.equal(parseEggHistory('[]').length, 0);
assert.equal(parseEggHistory('{"version":1}').length, 0);

const dirty = {
  version: 1,
  entries: [
    entries[0],
    { id: '', createdAt: 1, result: entries[0].result },
    { id: 'bad-time', createdAt: 0, result: entries[0].result },
    { id: 'bad-result', createdAt: 2, result: { ...entries[0].result, poolFilter: 'unknown' } },
    { id: 'bad-match', createdAt: 3, result: { ...entries[0].result, matches: [{ name: '缺字段' }] } },
    { id: entries[0].id, createdAt: 4, result: entries[0].result },
  ],
};
const cleaned = parseEggHistory(JSON.stringify(dirty));
assert.equal(cleaned.length, 1, 'invalid or duplicate entries are skipped');
assert.equal(cleaned[0].id, entries[0].id);

// 未知的可选字段与越界匹配度不阻塞读取。
const loose = parseEggHistory(JSON.stringify({
  version: 1,
  entries: [{
    id: 'loose',
    createdAt: 10,
    result: {
      ...result(0.32, 1.824),
      matches: [match(1, { matchPercent: 300, matchLabel: undefined, extra: 'ignored', sizeHint: '巨大' })],
    },
  }],
}));
assert.equal(loose.length, 1);
assert.equal(loose[0].result.matches[0].matchPercent, undefined);
assert.equal(loose[0].result.matches[0].sizeHint, undefined);

// —— 删除 ——
const pruned = removeEggHistoryEntry(entries, entries[1].id);
assert.equal(pruned.length, entries.length - 1);
assert.ok(pruned.every((item) => item.id !== entries[1].id));

// —— 时间展示（本机时区） ——
const now = new Date(2026, 9, 18, 12, 0).getTime();
const at = (day, hour, minute) => new Date(2026, 9, day, hour, minute).getTime();
assert.equal(formatEggHistoryTime(at(18, 9, 5), now), '今天 09:05');
assert.equal(formatEggHistoryTime(at(17, 23, 59), now), '昨天 23:59');
assert.equal(formatEggHistoryTime(at(1, 8, 0), now), '10月1日 08:00');
assert.equal(formatEggHistoryTime(new Date(2025, 11, 31, 22, 30).getTime(), now), '2025年12月31日 22:30');
assert.equal(formatEggHistoryTime(NaN, now), '');

require('./persistence-recovery.cjs')().then(() => console.log('egg-history and persistence-recovery tests passed'), (error) => {
  console.error(error);
  process.exitCode = 1;
});
