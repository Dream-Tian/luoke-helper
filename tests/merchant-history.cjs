const assert = require('node:assert/strict');
const loadSource = require('./helpers/load-source.cjs');

const {
  MERCHANT_HISTORY_LIMIT,
  applyGoodIcons,
  collectGoodIcons,
  monthStart,
  merchantSalePeriods,
  merchantStats,
  parseMerchantHistory,
  recordMerchantRound,
  serializeMerchantHistory,
  weekStart,
} = loadSource()('merchant-history');

const BJ = (text) => Date.parse(`${text}+08:00`);
const plain = (value) => JSON.parse(JSON.stringify(value));
const goods = (...names) => names.map((name) => ({ name, image: `https://img.example/${encodeURIComponent(name)}.png`, category: '道具' }));
const namesOf = (round) => round.goods.map((good) => good.name);

// —— 轮次写入：每天 08/12/16/20 点四轮，同一轮去重 ——
const first = recordMerchantRound([], { goods: goods('棱镜球', '网兜球') }, BJ('2026-11-22T09:00:00'));
assert.equal(first.length, 1);
assert.equal(first[0].start, BJ('2026-11-22T08:00:00'));
assert.equal(first[0].round, 1);
assert.deepEqual(plain(namesOf(first[0])), ['棱镜球', '网兜球']);
// 只保留展示字段，时间字段不会重复存进商品里。
assert.deepEqual(plain(first[0].goods[0]), { name: '棱镜球', image: 'https://img.example/%E6%A3%B1%E9%95%9C%E7%90%83.png', category: '道具' });

// 同一轮内容不变时不产生写入（返回同一个数组引用）。
assert.equal(recordMerchantRound(first, { goods: goods('棱镜球', '网兜球') }, BJ('2026-11-22T09:30:00')), first);

const changed = recordMerchantRound(first, { goods: goods('国王球') }, BJ('2026-11-22T10:00:00'));
assert.equal(changed.length, 1);
assert.deepEqual(plain(namesOf(changed[0])), ['国王球']);
assert.equal(changed[0].recordedAt, BJ('2026-11-22T10:00:00'));

// 08:00 之前没有本轮商品；空商品也不记录。
assert.equal(recordMerchantRound([], { goods: goods('棱镜球') }, BJ('2026-11-22T07:59:00')).length, 0);
assert.equal(recordMerchantRound([], { goods: [] }, BJ('2026-11-22T09:00:00')).length, 0);
assert.equal(recordMerchantRound([], { goods: [{ name: '   ' }] }, BJ('2026-11-22T09:00:00')).length, 0);

// 多轮按时间倒序；第 2 轮在 12:00。
let rounds = recordMerchantRound(changed, { goods: goods('祝福项坠') }, BJ('2026-11-22T12:10:00'));
assert.deepEqual(plain(rounds.map((round) => round.start)), [BJ('2026-11-22T12:00:00'), BJ('2026-11-22T08:00:00')]);
assert.equal(rounds[0].round, 2);

// 上限：只保留最近 MERCHANT_HISTORY_LIMIT 轮。
let many = [];
for (let day = 0; day < 300; day += 1) {
  for (const hour of [8, 12, 16, 20]) {
    const at = Date.UTC(2026, 8, 1 + day, hour - 8, 10);
    many = recordMerchantRound(many, { goods: goods('网兜球') }, at);
  }
}
assert.equal(many.length, MERCHANT_HISTORY_LIMIT);
assert.equal(many[0].start, Date.UTC(2026, 8, 300, 20 - 8, 0), '保留最新一轮');
assert.ok(many.every((round, index) => index === 0 || round.start < many[index - 1].start), '按时间倒序');

// —— 图标收集与回填 ——
const ICON_ROUNDS = [
  { start: BJ('2026-11-22T12:00:00'), round: 2, goods: [{ name: '国王球' }, { name: '网兜球', image: 'https://img/net.png' }], recordedAt: BJ('2026-11-22T12:05:00') },
  { start: BJ('2026-11-22T08:00:00'), round: 1, goods: [{ name: '国王球', image: 'https://img/king.png' }], recordedAt: BJ('2026-11-22T08:05:00') },
];
const collected = collectGoodIcons(ICON_ROUNDS);
assert.deepEqual(plain(collected), { '网兜球': 'https://img/net.png', '国王球': 'https://img/king.png' });
const iconApplied = applyGoodIcons(ICON_ROUNDS, { '国王球': 'https://img/other.png', '网兜球': 'https://img/net2.png' });
assert.equal(iconApplied.changed, true);
assert.equal(iconApplied.rounds[0].goods[0].image, 'https://img/other.png', '缺图标的商品补上');
assert.equal(iconApplied.rounds[0].goods[1].image, 'https://img/net.png', '已有图标不覆盖');
assert.equal(applyGoodIcons(iconApplied.rounds, {}).rounds, iconApplied.rounds, '没变化时返回原数组');

// —— 周 / 月起点（北京时间）——
const sunday = BJ('2026-11-22T20:30:00');
assert.equal(weekStart(sunday), BJ('2026-11-16T00:00:00'), '周一为一周开始');
assert.equal(monthStart(sunday), BJ('2026-11-01T00:00:00'));
assert.equal(weekStart(BJ('2026-11-16T00:00:00')), BJ('2026-11-16T00:00:00'), '周一零点归入本周');
assert.equal(weekStart(BJ('2026-12-01T10:00:00')), BJ('2026-11-30T00:00:00'), '跨月周从 11-30 开始');
assert.equal(monthStart(BJ('2027-01-05T09:00:00')), BJ('2027-01-01T00:00:00'), '跨年月份从 1 月 1 日开始');

// —— 统计：本周 / 本月 / 总共；连续售卖区间按一次统计 ——
let history = [];
history = recordMerchantRound(history, { goods: goods('国王球') }, BJ('2026-11-15T08:10:00')); // 上周日
history = recordMerchantRound(history, { goods: goods('棱镜球') }, BJ('2026-11-16T08:10:00')); // 本周一
history = recordMerchantRound(history, { goods: goods('国王球', '炫彩精灵蛋') }, BJ('2026-11-17T12:10:00'));
history = recordMerchantRound(history, { goods: goods('国王球', '祝福项坠') }, BJ('2026-11-22T20:10:00'));
history = recordMerchantRound(history, { goods: goods('棱镜球') }, BJ('2026-10-31T08:10:00')); // 上个月

const now = BJ('2026-11-22T21:00:00');
const week = merchantStats(history, 'week', now);
assert.equal(week.rounds, 3, '本周从 11-16 起算');
assert.deepEqual(
  plain(week.items.map((item) => [item.keyword, item.label, item.count])),
  [['棱镜球', '棱镜球', 1], ['国王球', '国王球', 2], ['祝福项坠', '祝福项坠', 1], ['炫彩蛋', '炫彩精灵蛋', 1]],
);
assert.equal(week.items.find((item) => item.keyword === '国王球').lastAt, BJ('2026-11-22T20:00:00'));

const month = merchantStats(history, 'month', now);
assert.equal(month.rounds, 4, '本月包含 11-15，不包含 10-31');
assert.equal(month.items.find((item) => item.keyword === '国王球').count, 3);
assert.equal(month.items.find((item) => item.keyword === '棱镜球').count, 1);
assert.equal(month.items.find((item) => item.keyword === '祝福项坠').count, 1);
assert.equal(month.items.find((item) => item.keyword === '炫彩蛋').count, 1);

const all = merchantStats(history, 'all', now);
assert.equal(all.rounds, 5, '总共包含当前保存的所有历史轮次');
assert.equal(all.items.find((item) => item.keyword === '棱镜球').count, 2);
assert.equal(all.items.find((item) => item.keyword === '国王球').count, 3);

// 11 月 11 日第二、三轮分别上架炫彩蛋，应计为两次。
let eggRounds = [];
for (const hour of [12, 16]) {
  eggRounds = recordMerchantRound(eggRounds, { goods: goods('炫彩精灵蛋') }, BJ(`2026-11-11T${hour}:10:00`));
}
assert.equal(merchantStats(eggRounds, 'month', BJ('2026-11-11T21:00:00')).items.find((item) => item.keyword === '炫彩蛋').count, 2);
assert.deepEqual(
  plain(merchantSalePeriods(eggRounds, '炫彩蛋', 'month', BJ('2026-11-11T21:00:00'))),
  [
    { start: BJ('2026-11-11T12:00:00'), end: BJ('2026-11-11T16:00:00'), estimated: true },
    { start: BJ('2026-11-11T16:00:00'), end: BJ('2026-11-11T20:00:00'), estimated: true },
  ],
);

// 起止时间相接的两个独立区间也分别计数，不能合并成 12:00–20:00。
let timedEggRounds = [];
for (const hour of [12, 16]) {
  timedEggRounds = recordMerchantRound(timedEggRounds, {
    goods: [{
      name: '炫彩精灵蛋',
      startsAt: BJ(`2026-11-11T${hour}:00:00`),
      endsAt: BJ(`2026-11-11T${hour + 4}:00:00`),
    }],
  }, BJ(`2026-11-11T${hour}:10:00`));
}
assert.equal(merchantStats(timedEggRounds, 'month', BJ('2026-11-11T21:00:00')).items.find((item) => item.keyword === '炫彩蛋').count, 2);

// 往期数据没有时间范围时，棱镜球按自然日估算全天售卖次数。
let legacyPrism = [];
for (const hour of [8, 12, 16, 20, 8, 12]) {
  const date = legacyPrism.length < 4 ? '2026-11-20' : '2026-11-21';
  legacyPrism = recordMerchantRound(legacyPrism, { goods: goods('棱镜球') }, BJ(`${date}T${String(hour).padStart(2, '0')}:10:00`));
}
assert.equal(merchantStats(legacyPrism, 'all', BJ('2026-11-21T14:00:00')).items.find((item) => item.keyword === '棱镜球').count, 2);

// 实时记录保留 startsAt / endsAt。跨周末的同一段售卖只统计一次。
const weekendStart = BJ('2026-11-20T08:00:00');
const weekendEnd = BJ('2026-11-23T00:00:00');
let weekendPrism = [];
for (const date of ['2026-11-20', '2026-11-21', '2026-11-22']) {
  for (const hour of [8, 12, 16, 20]) {
    weekendPrism = recordMerchantRound(weekendPrism, {
      goods: [{ name: '棱镜球', startsAt: weekendStart, endsAt: weekendEnd }],
    }, BJ(`${date}T${String(hour).padStart(2, '0')}:10:00`));
  }
}
assert.equal(weekendPrism[0].goods[0].startsAt, weekendStart);
assert.equal(weekendPrism[0].goods[0].endsAt, weekendEnd);
assert.equal(merchantStats(weekendPrism, 'all', BJ('2026-11-22T21:00:00')).items.find((item) => item.keyword === '棱镜球').count, 1);

// 时间接口标出每天独立的 08:00–24:00 售卖段时，各天分别统计。
let dailyPrism = [];
for (const date of ['2026-11-20', '2026-11-21']) {
  const startsAt = BJ(`${date}T08:00:00`);
  const endsAt = BJ(`${date}T00:00:00`) + 24 * 60 * 60 * 1000;
  for (const hour of [8, 12, 16, 20]) {
    dailyPrism = recordMerchantRound(dailyPrism, {
      goods: [{ name: '棱镜球', startsAt, endsAt }],
    }, BJ(`${date}T${String(hour).padStart(2, '0')}:10:00`));
  }
}
assert.equal(merchantStats(dailyPrism, 'all', BJ('2026-11-21T21:00:00')).items.find((item) => item.keyword === '棱镜球').count, 2);

const empty = merchantStats([], 'week', now);
assert.equal(empty.rounds, 0);
assert.ok(empty.items.every((item) => item.count === 0 && item.lastAt === undefined));

// —— 落盘往返与脏数据 ——
const serialized = serializeMerchantHistory(history);
const parsed = parseMerchantHistory(serialized);
assert.deepEqual(plain(parsed), plain(history));
assert.deepEqual(plain(parseMerchantHistory(null)), []);
assert.deepEqual(plain(parseMerchantHistory('')), []);
assert.deepEqual(plain(parseMerchantHistory('{bad')), []);

const dirty = {
  version: 1,
  rounds: [
    { ...plain(history[0]), recordedAt: BJ('2026-11-22T21:30:00') },
    { ...plain(history[0]), recordedAt: BJ('2026-11-22T19:00:00') }, // 同轮更旧，丢弃
    { ...plain(history[1]), round: 0 }, // 轮次越界
    { ...plain(history[1]), round: 5 },
    { ...plain(history[1]), goods: [] },
    { ...plain(history[1]), start: 0 },
    { ...plain(history[1]), recordedAt: 'yesterday' },
    { ...plain(history[1]), goods: [{ name: 42 }] },
  ],
};
const cleaned = parseMerchantHistory(JSON.stringify(dirty));
assert.equal(cleaned.length, 1, '坏行被跳过，同一轮只保留最新写入');
assert.equal(cleaned[0].recordedAt, BJ('2026-11-22T21:30:00'));
assert.equal(parseMerchantHistory(JSON.stringify({ rounds: [] })).length, 0);

console.log('merchant-history tests passed');
