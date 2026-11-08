const assert = require('node:assert/strict');
const loadSource = require('./helpers/load-source.cjs');
const {
  SHINY_EGG_TIMELINE_LIMIT,
  addShinyEggTimelineEntry,
  createShinyEggTimelineEntry,
  formatShinyEggTimelineDay,
  formatShinyEggTimelineTime,
  groupShinyEggTimelineByDay,
  parseShinyEggTimeline,
  serializeShinyEggTimeline,
  shinyEggTimelineSide,
} = loadSource()('shiny-egg-timeline');

function input(overrides = {}) {
  return { eggId: '3011', eggName: '恶魔狼', form: '本来的样子', season: 1, delta: 1, countAfter: 1, ...overrides };
}

const plain = (value) => JSON.parse(JSON.stringify(value));
const at = (day, hour, minute) => new Date(2026, 9, day, hour, minute).getTime();

// —— 单条记录 ——
const entry = createShinyEggTimelineEntry(input(), at(18, 9, 5));
assert.equal(entry.at, at(18, 9, 5));
assert.equal(entry.eggId, '3011');
assert.equal(entry.eggName, '恶魔狼');
assert.equal(entry.form, '本来的样子');
assert.equal(entry.season, 1);
assert.equal(entry.delta, 1);
assert.equal(entry.countAfter, 1);
assert.ok(entry.id);
assert.notEqual(createShinyEggTimelineEntry(input(), at(18, 9, 5)).id, entry.id, 'ids stay unique within the same millisecond');
assert.equal(createShinyEggTimelineEntry(input({ form: undefined }), at(18, 9, 5)).form, undefined);

// —— 置顶与上限 ——
let entries = [];
for (let index = 0; index < SHINY_EGG_TIMELINE_LIMIT + 3; index += 1) {
  entries = addShinyEggTimelineEntry(entries, input({ at: 1000 + index, countAfter: index + 1 }));
}
assert.equal(entries.length, SHINY_EGG_TIMELINE_LIMIT);
assert.equal(entries[0].at, 1000 + SHINY_EGG_TIMELINE_LIMIT + 2, 'newest entry comes first');
assert.equal(entries[0].countAfter, SHINY_EGG_TIMELINE_LIMIT + 3);
assert.equal(entries[entries.length - 1].at, 1000 + 3, 'oldest entries are trimmed from the tail');

// 时间相同时仍保持新记录在前。
const sameTime = addShinyEggTimelineEntry(addShinyEggTimelineEntry([], input({ at: 42 })), input({ at: 42, countAfter: 2 }));
assert.equal(sameTime[0].countAfter, 2);
assert.equal(sameTime[1].countAfter, 1);

// —— 序列化 / 反序列化 ——
const serialized = serializeShinyEggTimeline(entries);
assert.equal(JSON.parse(serialized).version, 1);
const restored = parseShinyEggTimeline(serialized);
assert.equal(restored.length, entries.length);
assert.deepEqual(plain(restored[0]), plain(entries[0]));
assert.deepEqual(plain(restored[restored.length - 1]), plain(entries[entries.length - 1]));

// 文件顺序即使被打乱也按时间倒序恢复。
const shuffled = JSON.stringify({ version: 1, entries: [entries[2], entries[0], entries[1]] });
assert.deepEqual(Array.from(parseShinyEggTimeline(shuffled), (item) => item.at), [entries[0].at, entries[1].at, entries[2].at]);

// —— 脏数据 ——
assert.equal(parseShinyEggTimeline(null).length, 0);
assert.equal(parseShinyEggTimeline('').length, 0);
assert.equal(parseShinyEggTimeline('{bad json').length, 0);
assert.equal(parseShinyEggTimeline('[]').length, 0);
assert.equal(parseShinyEggTimeline('{"version":1}').length, 0);

const base = plain(entry);
const dirty = {
  version: 1,
  entries: [
    base,
    { ...base, id: 'dup' },
    { ...base, id: 'dup' },
    { ...base, id: 'bad-at', at: 0 },
    { ...base, id: 'bad-season', season: 6 },
    { ...base, id: 'bad-delta', delta: 0 },
    { ...base, id: 'bad-count', countAfter: -1 },
    { ...base, id: 'no-name', eggName: '' },
    { ...base, id: 'bad-form', form: 42 },
  ],
};
const cleaned = parseShinyEggTimeline(JSON.stringify(dirty));
assert.equal(cleaned.length, 3, 'invalid and empty-name entries are skipped, duplicates collapse');
assert.equal(cleaned.filter((item) => item.id === 'dup').length, 1);
assert.equal(cleaned.find((item) => item.id === 'bad-form').form, undefined, 'non-string form is dropped');

// —— 新赛季不能被旧上限吞掉：S5 记录必须能落盘再读回 ——
const season5 = parseShinyEggTimeline(serializeShinyEggTimeline([
  createShinyEggTimelineEntry(input({ at: at(8, 10, 0), eggId: '3820', eggName: '滴溜豚', season: 5 }), at(8, 10, 0)),
]));
assert.equal(season5.length, 1, 'S5 entries survive a save and reload');
assert.equal(season5[0].season, 5);
assert.equal(season5[0].eggName, '滴溜豚');

// —— 按天分组 ——
const dayEntries = [
  createShinyEggTimelineEntry(input({ at: at(18, 9, 5), eggName: '恶魔狼' }), at(18, 9, 5)),
  createShinyEggTimelineEntry(input({ at: at(18, 8, 0), eggName: '奇丽草', delta: -1, countAfter: 0 }), at(18, 8, 0)),
  createShinyEggTimelineEntry(input({ at: at(17, 22, 30), eggName: '恶魔叮', season: 2 }), at(17, 22, 30)),
  createShinyEggTimelineEntry(input({ at: at(1, 10, 0), eggName: '火红尾' }), at(1, 10, 0)),
];
const now = at(18, 12, 0);
const groups = groupShinyEggTimelineByDay(dayEntries, now);
assert.equal(groups.length, 3);
assert.equal(groups[0].key, '2026-10-18');
assert.equal(groups[0].label, '今天 · 10月18日');
assert.equal(groups[0].entries.length, 2, 'same-day entries stay newest first');
assert.equal(groups[0].entries[0].eggName, '恶魔狼');
assert.equal(groups[1].label, '昨天 · 10月17日');
assert.equal(groups[2].label, '10月1日 · 周四');

// —— 时间展示 ——
assert.equal(formatShinyEggTimelineTime(at(18, 9, 5)), '09:05');
assert.equal(formatShinyEggTimelineDay(at(18, 9, 5), now), '今天 · 10月18日');
assert.equal(formatShinyEggTimelineDay(at(17, 23, 59), now), '昨天 · 10月17日');
assert.equal(formatShinyEggTimelineDay(at(1, 0, 0), now), '10月1日 · 周四');
assert.equal(formatShinyEggTimelineDay(new Date(2025, 11, 31, 22, 0).getTime(), now), '2025年12月31日 · 周三');
assert.equal(formatShinyEggTimelineTime(NaN), '');
assert.equal(formatShinyEggTimelineDay(NaN, now), '');

// —— 左右随机分布 ——
assert.equal(shinyEggTimelineSide({ id: 'stable-id' }), shinyEggTimelineSide({ id: 'stable-id' }), 'the same entry must not switch sides between renders');
let left = 0;
let right = 0;
for (let index = 0; index < 1000; index += 1) {
  if (shinyEggTimelineSide({ id: `entry-${index}` }) === 'left') left += 1;
  else right += 1;
}
assert.ok(left > 300 && right > 300, 'random sides stay roughly balanced across many entries');
const sample = Array.from({ length: 20 }, (_, index) => shinyEggTimelineSide({ id: `sample-${index}` }));
assert.ok(sample.includes('left') && sample.includes('right'));
assert.ok(sample.some((side, index) => index > 0 && side === sample[index - 1]), 'sides are random rather than a strict left/right alternation');

console.log('shiny-egg-timeline tests passed');
