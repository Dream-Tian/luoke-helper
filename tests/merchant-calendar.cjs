const assert = require('node:assert/strict');
const createLoader = require('./helpers/load-source.cjs');

const { beijingDayKey, buildMonthGrid, monthLabel, shiftMonth } = createLoader()('merchant-calendar');
const plain = (value) => JSON.parse(JSON.stringify(value));

// —— 北京时间日期键 ——
assert.equal(beijingDayKey(Date.parse('2026-11-22T20:00:00+08:00')), '2026-11-22');
assert.equal(beijingDayKey(Date.parse('2026-11-23T00:00:00+08:00')), '2026-11-23');
assert.equal(beijingDayKey(Date.parse('2026-11-23T07:59:00+08:00')), '2026-11-23');

// —— 月份标签 / 平移 ——
assert.equal(monthLabel('2026-11'), '2026年11月');
assert.equal(monthLabel('2027-01'), '2027年1月');
assert.equal(shiftMonth('2026-12', 1), '2027-01');
assert.equal(shiftMonth('2026-01', -1), '2025-12');
assert.equal(shiftMonth('2026-11', 0), '2026-11');
assert.equal(shiftMonth('2026-11', -14), '2025-09');

// —— 月历格子：周一起始、前后对齐 7 列 ——
const november = buildMonthGrid('2026-11');
assert.equal(november.length, 42);
assert.deepEqual(plain(november.slice(0, 6)), Array.from({ length: 6 }, () => ({ key: null, day: null })), '2026-11-01 是周日，前面空 6 格');
assert.equal(november[6].key, '2026-11-01');
assert.equal(november[6].day, 1);
assert.equal(november[35].key, '2026-11-30');
assert.ok(november.slice(36).every((cell) => cell.key === null));

const february = buildMonthGrid('2026-02');
assert.equal(february.length, 35, '28 天且周日开头 → 6 个空格 + 28 天 + 1 个空格');
assert.equal(february[6].key, '2026-02-01');
assert.equal(february[33].key, '2026-02-28');

const june = buildMonthGrid('2026-06');
assert.equal(june.length, 35, '周一开头的 30 天月份 → 正好 5 周');
assert.equal(june[0].key, '2026-06-01');
assert.equal(june[29].key, '2026-06-30');
assert.ok(june.slice(30).every((cell) => cell.key === null));

console.log('merchant-calendar tests passed');
