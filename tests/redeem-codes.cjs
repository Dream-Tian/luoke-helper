const assert = require('node:assert/strict');
const createLoader = require('./helpers/load-source.cjs');

const {
  redeemStatus, redeemStatusLabel, sortRedeemCodes, filterRedeemCodes,
  formatRedeemWindow, redeemCountdown,
} = createLoader()('redeem-codes');

const BJ = (text) => Date.parse(`${text}+08:00`);
// 被测模块跑在 vm 里，数组/对象的原型与主域不同，先转成普通值再比较。
const plain = (value) => JSON.parse(JSON.stringify(value));

// —— 状态判定（边界：截止当刻即过期）——
const now = BJ('2026-10-29T20:00:00');
const base = { code: 'X', rewards: [] };
assert.equal(redeemStatus({ ...base, startAt: now - 1000, endAt: now + 10 * 3600 * 1000 }, now), 'expiring');
assert.equal(redeemStatus({ ...base, startAt: now - 1000, endAt: now + 10 * 24 * 3600 * 1000 }, now), 'active');
assert.equal(redeemStatus({ ...base, startAt: now + 3600 * 1000 }, now), 'upcoming');
assert.equal(redeemStatus({ ...base, endAt: now }, now), 'expired');
assert.equal(redeemStatus({ ...base, endAt: now - 1 }, now), 'expired');
assert.equal(redeemStatus(base, now), 'unknown');
assert.equal(redeemStatusLabel('active'), '可兑换');
assert.equal(redeemStatusLabel('expiring'), '即将截止');
assert.equal(redeemStatusLabel('upcoming'), '未开始');
assert.equal(redeemStatusLabel('expired'), '已过期');
assert.equal(redeemStatusLabel('unknown'), '未标注截止');

// —— 排序与筛选：可用在前、无截止时间次之、已过期沉底 ——
const sorted = sortRedeemCodes([
  { ...base, code: 'old', endAt: now - 1000 },
  { ...base, code: 'live', endAt: now + 5 * 24 * 3600 * 1000 },
  { ...base, code: 'no-date' },
  { ...base, code: 'crystal', rewards: [{ name: '棱镜球', label: '棱镜球' }], endAt: now + 7 * 24 * 3600 * 1000 },
], now);
assert.deepEqual(plain(sorted.map((item) => item.code)), ['live', 'crystal', 'no-date', 'old']);
assert.deepEqual(plain(filterRedeemCodes(sorted, 'available', '', now).map((item) => item.code)), ['live', 'crystal', 'no-date']);
assert.deepEqual(plain(filterRedeemCodes(sorted, 'expired', '', now).map((item) => item.code)), ['old']);
assert.deepEqual(plain(filterRedeemCodes(sorted, 'all', 'LI', now).map((item) => item.code)), ['live']);
assert.deepEqual(plain(filterRedeemCodes(sorted, 'all', '棱镜', now).map((item) => item.code)), ['crystal']);

// —— 展示文案 ——
assert.equal(
  formatRedeemWindow({ ...base, startAt: BJ('2026-10-23T12:00:00'), endAt: BJ('2026-11-05T00:00:00') }),
  '2026-10-23 12:00 ~ 2026-11-04 24:00',
);
assert.equal(formatRedeemWindow({ ...base, endAt: BJ('2026-09-09T23:59:59') }), '截止 2026-09-09 23:59');
assert.equal(formatRedeemWindow({ ...base, startAt: BJ('2026-10-23T12:00:00') }), '2026-10-23 12:00 起');
assert.equal(formatRedeemWindow(base), '接口未标注截止时间');
assert.equal(redeemCountdown({ ...base, endAt: now + 3 * 3600 * 1000 + 62 * 1000 }, now), '03:01:02');
assert.equal(redeemCountdown({ ...base, endAt: now - 1000 }, now), '');
assert.equal(redeemCountdown(base, now), '');

console.log('redeem-codes ok');
