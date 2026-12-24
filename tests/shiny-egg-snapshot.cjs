const assert = require('node:assert/strict');
const loadSource = require('./helpers/load-source.cjs');
const load = loadSource();
const {
  SHINY_EGG_SNAPSHOT_KIND,
  SHINY_EGG_SNAPSHOT_VERSION,
  parseShinyEggSnapshot,
  planShinyEggSnapshot,
  snapshotEggCounts,
} = load('shiny-egg-snapshot');
const {
  createShinyEggTimelineEntry,
  SHINY_EGG_TIMELINE_LIMIT,
} = load('shiny-egg-timeline');

const seconds = (date) => Math.floor(date.getTime() / 1000);
const at = (day, hour = 12, minute = 0) => new Date(2026, 9, day, hour, minute).getTime();
const sec = (day, hour = 12) => seconds(new Date(2026, 9, day, hour));

function snapshot(overrides = {}) {
  return {
    kind: SHINY_EGG_SNAPSHOT_KIND,
    version: SHINY_EGG_SNAPSHOT_VERSION,
    uid: '302834178',
    name: '安然',
    capturedAt: sec(24, 0),
    eggs: [
      { eggId: '3010', times: [sec(20), sec(19)] },
      { eggId: '3487', times: [sec(21)] },
    ],
    ...overrides,
  };
}

function entry(overrides = {}) {
  return createShinyEggTimelineEntry({
    eggId: '3591', eggName: '十字蝌蚪', season: 3, delta: 1, countAfter: 1, ...overrides,
  }, overrides.at ?? at(1));
}

// —— 解析：时间排序、重复 eggId 合并 ——
const parsed = parseShinyEggSnapshot(JSON.stringify(snapshot({
  eggs: [
    { eggId: '3010', times: [sec(20), sec(19)] },
    { eggId: 3010, times: [sec(18)] },
    { eggId: '3487', times: [sec(21)] },
  ],
  uid: 302834178,
})));
assert.equal(parsed.kind, SHINY_EGG_SNAPSHOT_KIND);
assert.equal(parsed.uid, '302834178');
assert.equal(parsed.name, '安然');
assert.equal(parsed.eggs.length, 2);
assert.deepEqual(Array.from(parsed.eggs[0].times), [sec(18), sec(19), sec(20)]);
assert.deepEqual(Object.fromEntries(Object.entries(snapshotEggCounts(parsed))), { 3010: 3, 3487: 1 });

// —— 解析：错误输入给出可展示的错误 ——
assert.throws(() => parseShinyEggSnapshot('not json'), /JSON/);
assert.throws(() => parseShinyEggSnapshot(JSON.stringify(snapshot({ kind: 'other' }))), /不是异色蛋/);
assert.throws(() => parseShinyEggSnapshot(JSON.stringify(snapshot({ version: 2 }))), /版本/);
assert.throws(() => parseShinyEggSnapshot(JSON.stringify(snapshot({ uid: 'abc' }))), /UID/);
assert.throws(() => parseShinyEggSnapshot(JSON.stringify(snapshot({ capturedAt: 0 }))), /抓包时间/);
assert.throws(() => parseShinyEggSnapshot(JSON.stringify(snapshot({ eggs: [{ eggId: '9999', times: [sec(1)] }] }))), /不认识/);
assert.throws(() => parseShinyEggSnapshot(JSON.stringify(snapshot({ eggs: [{ eggId: '3010', times: [] }] }))), /获得时间/);
assert.throws(() => parseShinyEggSnapshot(JSON.stringify(snapshot({ eggs: [{ eggId: '3010', times: [0] }] }))), /获得时间/);

// —— 覆盖：按快照重建数量与时间线，旧记录全被丢掉 ——
const oldTimeline = [entry({ at: at(2), eggName: '旧记录' })];
const replacePlan = planShinyEggSnapshot(
  parsed,
  { 3487: 9, 3010: 0 },
  oldTimeline,
  'replace',
  at(24),
);
assert.deepEqual(Object.fromEntries(Object.entries(replacePlan.counts)), { 3010: 3, 3487: 1 });
assert.equal(replacePlan.timeline.length, 4);
assert.ok(replacePlan.timeline.every((item) => item.delta === 1));
assert.ok(replacePlan.timeline.every((item) => item.eggName !== '旧记录'), '覆盖会清掉旧时间线');
assert.equal(replacePlan.added, 3, '差异摘要仍按当前数量 -> 快照数量计算');
assert.equal(replacePlan.removed, 8);
const replacing3010 = replacePlan.timeline.filter((item) => item.eggId === '3010').reverse();
assert.deepEqual(Array.from(replacing3010, (item) => item.countAfter), [1, 2, 3]);
assert.deepEqual(Array.from(replacing3010, (item) => item.at), [sec(18) * 1000, sec(19) * 1000, sec(20) * 1000]);
assert.equal(replacePlan.timeline[0].at, sec(21) * 1000, '时间线按时间倒序');
for (let index = 1; index < replacePlan.timeline.length; index += 1) {
  assert.ok(replacePlan.timeline[index - 1].at >= replacePlan.timeline[index].at);
}
assert.equal(replacePlan.newEntries.length, 4);

// —— 更新：增加用获得日期，减少用更新日期，未变化的保持原样 ——
const existing = [
  entry({ at: at(5), eggId: '3382', eggName: '双灯鱼', season: 1, countAfter: 2 }),
  entry({ at: at(4), eggId: '3487', eggName: '小丑豆豆', season: 2, delta: -1, countAfter: 0 }),
];
const before = { 3010: 1, 3487: 2, 3382: 2 };
const updatePlan = planShinyEggSnapshot(parsed, before, existing, 'update', at(24));
assert.deepEqual(Object.fromEntries(Object.entries(updatePlan.counts)), { 3010: 3, 3487: 1 });
assert.equal(updatePlan.added, 2);
assert.equal(updatePlan.removed, 3, '3487 多 1 枚 + 3382 不在快照里 2 枚');
const plus3010 = updatePlan.newEntries.filter((item) => item.eggId === '3010');
assert.deepEqual(Array.from(plus3010, (item) => item.at).sort((a, b) => a - b), [sec(19) * 1000, sec(20) * 1000], '新增取最新的获得时间');
assert.deepEqual(Array.from(plus3010, (item) => item.countAfter).sort((a, b) => a - b), [2, 3]);
const minus3487 = updatePlan.newEntries.filter((item) => item.eggId === '3487');
assert.equal(minus3487.length, 1);
assert.equal(minus3487[0].at, at(24), '减少日期使用更新日期');
assert.equal(minus3487[0].delta, -1);
assert.equal(minus3487[0].countAfter, 1);
const removed3001 = updatePlan.newEntries.filter((item) => item.eggId === '3382');
assert.equal(removed3001.length, 2, '快照里没有的蛋按数量减少');
assert.ok(removed3001.every((item) => item.delta === -1));
assert.deepEqual(Array.from(removed3001, (item) => item.countAfter).sort((a, b) => a - b), [0, 1]);
assert.ok(updatePlan.timeline.some((item) => item.eggId === '3382' && item.at === at(5)), '旧时间线保留');
assert.ok(updatePlan.timeline.some((item) => item.eggId === '3487' && item.at === at(4)), '旧记录保留');
assert.equal(updatePlan.timeline.length, existing.length + updatePlan.newEntries.length);
for (let index = 1; index < updatePlan.timeline.length; index += 1) {
  assert.ok(updatePlan.timeline[index - 1].at >= updatePlan.timeline[index].at);
}

// 同一份快照再更新一次：不再新增。
const again = planShinyEggSnapshot(parsed, updatePlan.counts, updatePlan.timeline, 'update', at(25));
assert.equal(again.newEntries.length, 0);
assert.equal(again.added, 0);
assert.equal(again.removed, 0);
assert.equal(again.timeline.length, updatePlan.timeline.length);

// 单个蛋减少多枚：按时间线语义逐条 -1，减少日期都是更新当天。
const beforeTwo = planShinyEggSnapshot(
  snapshot({ eggs: [] }),
  { 3010: 2 },
  [],
  'update',
  at(24, 9, 30),
);
assert.equal(beforeTwo.newEntries.length, 2);
assert.deepEqual(Array.from(beforeTwo.newEntries, (item) => item.countAfter).sort((a, b) => a - b), [0, 1]);
assert.ok(beforeTwo.newEntries.every((item) => item.delta === -1));
assert.ok(beforeTwo.newEntries.every((item) => new Date(item.at).getDate() === 24));

// —— 时间线上限 ——
const fullTimeline = Array.from({ length: SHINY_EGG_TIMELINE_LIMIT }, (_, index) =>
  entry({ at: at(1) + index * 1000, eggId: '3487', eggName: '小丑豆豆', season: 2, countAfter: 1 }));
const capped = planShinyEggSnapshot(parsed, { 3010: 0, 3487: 1 }, fullTimeline, 'update', at(24));
assert.equal(capped.timeline.length, SHINY_EGG_TIMELINE_LIMIT);
assert.equal(capped.newEntries.length, 3);

// —— 兜底：快照里的同种多枚，覆盖时 countAfter 逐一递增 ——
const multi = planShinyEggSnapshot(
  snapshot({ eggs: [{ eggId: '3010', times: [sec(10), sec(11)] }] }),
  {},
  [],
  'replace',
  at(24),
);
assert.equal(multi.counts['3010'], 2);
assert.deepEqual(Array.from(multi.timeline, (item) => item.countAfter).sort((a, b) => a - b), [1, 2]);

console.log('shiny-egg-snapshot tests passed');
