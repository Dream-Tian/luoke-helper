const assert = require('node:assert/strict');
const createLoader = require('./helpers/load-source.cjs');

const { externalRoundStart, parseExternalHistory, toExternalRounds } = createLoader()('merchant-external');
const { MERCHANT_HISTORY_LIMIT, mergeExternalRounds } = createLoader()('merchant-history');

const BJ = (text) => Date.parse(`${text}+08:00`);
const plain = (value) => JSON.parse(JSON.stringify(value));

// —— 日期 + 期数换算成轮次开始时间 ——
assert.equal(externalRoundStart('2026-11-23', 1), BJ('2026-11-23T08:00:00'));
assert.equal(externalRoundStart('2026-11-23', 2), BJ('2026-11-23T12:00:00'));
assert.equal(externalRoundStart('2026-11-23', 3), BJ('2026-11-23T16:00:00'));
assert.equal(externalRoundStart('2026-11-23', 4), BJ('2026-11-23T20:00:00'));
assert.equal(externalRoundStart('2026-11-23', 5), undefined);
assert.equal(externalRoundStart('2026-11-23', 0), undefined);
assert.equal(externalRoundStart('2026-11-23x', 1), undefined);

// —— 解析第三方返回；脏行跳过，坏结构返回 null ——
const payload = {
  data: {
    current_page: 1,
    last_page: 5,
    per_page: 200,
    total: 835,
    records: [
      { date: '2026-11-23', period: 3, time: '16:00', items: ['奇异血脉秘药', '魔力果'] },
      { date: '2026-11-23', period: 2, time: '12:00', items: ['炫彩精灵蛋', '炫彩精灵蛋'] },
      { date: 'bad-date', period: 1, time: '8:00', items: ['国王球'] },
      { date: '2026-11-22', period: 9, time: '8:00', items: ['国王球'] },
      { date: '2026-11-22', period: 1, time: '8:00', items: [] },
      { date: '2026-11-22', period: 1, time: '8:00', items: ['   ', 42] },
      null,
    ],
  },
};
const parsed = parseExternalHistory(payload);
assert.equal(parsed.records.length, 2);
assert.equal(parsed.total, 835);
assert.equal(parsed.lastPage, 5);
assert.equal(parsed.records[0].items.length, 2);
assert.equal(parseExternalHistory(null), null);
assert.equal(parseExternalHistory({}), null);
assert.equal(parseExternalHistory({ data: { records: 'nope' } }), null);

// —— 转成轮次：按开始时间去重、排序 ——
const rounds = toExternalRounds([
  { date: '2026-11-23', period: 2, time: '12:00', items: ['炫彩精灵蛋', '魔力果', '炫彩精灵蛋'] },
  { date: '2026-11-23', period: 3, time: '16:00', items: ['神奇的蛋'] },
  { date: '2026-11-23', period: 2, time: '12:00', items: ['重复轮次'] },
  { date: '2026-11-23', period: 4, time: '20:00', items: [] },
]);
assert.equal(rounds.length, 2);
assert.equal(rounds[0].start, BJ('2026-11-23T16:00:00'));
assert.equal(rounds[1].start, BJ('2026-11-23T12:00:00'));
assert.deepEqual(plain(rounds[1].goods.map((good) => good.name)), ['炫彩精灵蛋', '魔力果']);

// —— 合并：本机优先，只补缺的；未来/非法轮次忽略 ——
const localStart = BJ('2026-11-23T16:00:00');
const local = [{
  start: localStart,
  round: 3,
  goods: [{ name: '神奇的蛋', image: 'https://img/1.png', price: '100' }],
  recordedAt: BJ('2026-11-23T16:05:00'),
}];
const now = BJ('2026-11-23T18:00:00');
const merged = mergeExternalRounds(local, [
  { start: localStart, round: 3, goods: [{ name: '外部版本' }] },
  { start: BJ('2026-11-21T08:00:00'), round: 1, goods: [{ name: '国王球' }, { name: '网兜球' }] },
  { start: BJ('2026-11-24T08:00:00'), round: 1, goods: [{ name: '未来轮次' }] },
  { start: BJ('2026-11-20T08:00:00'), round: 0, goods: [{ name: '非法期数' }] },
  { start: BJ('2026-11-20T12:00:00'), round: 2, goods: [{ name: '   ' }] },
], now);
assert.equal(merged.added, 1);
assert.equal(merged.rounds.length, 2);
assert.equal(merged.rounds[0].start, localStart);
assert.equal(merged.rounds[0].goods[0].name, '神奇的蛋', '本机数据优先，不被第三方覆盖');
assert.equal(merged.rounds[0].goods[0].image, 'https://img/1.png');
assert.equal(merged.rounds[1].start, BJ('2026-11-21T08:00:00'));

const unchanged = mergeExternalRounds(local, [{ start: localStart, round: 3, goods: [{ name: 'x' }] }], now);
assert.equal(unchanged.added, 0);
assert.equal(unchanged.rounds, local, '没有新轮次时保持原数组引用');

// —— 上限：只保留最近 MERCHANT_HISTORY_LIMIT 轮 ——
let many = [];
for (let day = 0; day < 130; day += 1) {
  for (const hour of [8, 12, 16, 20]) {
    many.push({ start: Date.UTC(2026, 6, 1 + day, hour - 8, 0), round: [8, 12, 16, 20].indexOf(hour) + 1, goods: [{ name: '网兜球' }] });
  }
}
const capped = mergeExternalRounds([], many, BJ('2026-11-23T18:00:00'));
assert.equal(capped.rounds.length, MERCHANT_HISTORY_LIMIT);
assert.ok(capped.rounds.every((round, index) => index === 0 || round.start < capped.rounds[index - 1].start));

console.log('merchant-external tests passed');