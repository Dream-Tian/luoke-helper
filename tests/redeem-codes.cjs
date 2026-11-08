const assert = require('node:assert/strict');
const createLoader = require('./helpers/load-source.cjs');

const {
  parseRedeemText, parseRedeemWindow, redeemStatus, redeemStatusLabel,
  mergeRedeemCodes, sortRedeemCodes, filterRedeemCodes, formatRedeemWindow,
  redeemCountdown, normalizeBundledCodes, bundledRedeemCodes,
} = createLoader()('redeem-codes');

const BJ = (text) => Date.parse(`${text}+08:00`);
// 被测模块跑在 vm 里，数组/对象的原型与主域不同，先转成普通值再比较。
const plain = (value) => JSON.parse(JSON.stringify(value));

// —— 官方公告写法 1：结构化「口令码 / 奖励内容 / 领取时间」——
const structured = parseRedeemText(
  ['旧印封缄，浮光往昔', '口令码： 恶龙的奢望', '奖励内容：分光水晶x300', '领取时间：10月23日12:00-11月4日24:00'],
  { publishedAt: BJ('2026-10-23T12:00:00'), title: 'S5赛季 | 「圣龙宝藏」魔法快报', announcementId: '76014' },
);
assert.equal(structured.length, 1);
assert.equal(structured[0].code, '恶龙的奢望');
assert.deepEqual(plain(structured[0].rewards), ['分光水晶x300']);
assert.equal(structured[0].startAt, BJ('2026-10-23T12:00:00'));
// 官方写「11月4日24:00」，按次日 00:00 处理。
assert.equal(structured[0].endAt, BJ('2026-11-05T00:00:00'));
assert.equal(structured[0].confidence, 'official');
assert.equal(structured[0].announcementId, '76014');

// —— 写法 2：行内「输入兑换口令码：xxx」+ 下一行「即可获得…奖励」——
const inline = parseRedeemText(
  ['登录《洛克王国：世界》，并在游戏内【设置】-【用户】-【兑换码】界面输入兑换口令码：还得是远哥', '即可获得炫彩精灵蛋奖励~'],
  { publishedAt: BJ('2026-07-16T10:00:00') },
);
assert.equal(inline.length, 1);
assert.equal(inline[0].code, '还得是远哥');
assert.deepEqual(plain(inline[0].rewards), ['炫彩精灵蛋']);
assert.equal(inline[0].endAt, undefined);

// —— 写法 3：多码清单「「码」→ 奖励」——
const listed = parseRedeemText(
  ['省流！划重点！口令兑换码如下：', '「还得是远哥」→ 炫彩精灵蛋', '「远哥的心意」→ 祝福项坠', '「远哥严选」→ 棱镜球'],
  { publishedAt: BJ('2026-07-18T10:00:00') },
);
assert.deepEqual(plain(listed.map((item) => item.code)), ['还得是远哥', '远哥的心意', '远哥严选']);
assert.deepEqual(plain(listed[2].rewards), ['棱镜球']);

// —— 同一公告里重复出现只保留一条 ——
const duplicated = parseRedeemText(
  ['「远哥严选」→ 棱镜球', '口令码：远哥严选', '奖励内容：棱镜球'],
  { publishedAt: BJ('2026-07-18T10:00:00') },
);
assert.equal(duplicated.length, 1);

// —— 不该误判的公告：活动名、「口令码准时放送」这类说明 ——
assert.equal(parseRedeemText(['「可可丰收节」即将开启，福利抢先看！'], { publishedAt: BJ('2026-09-22T10:00:00') }).length, 0);
assert.equal(parseRedeemText(
  ['7月16日至18日期间，每天早上10点，《洛克王国：世界》官号口令码准时放送~领取口令码后可在游戏内兑换。'],
  { publishedAt: BJ('2026-07-16T09:45:00') },
).length, 0);
assert.equal(parseRedeemText(['在【设置】-【用户】-【兑换码】界面输入即可。'], { publishedAt: BJ('2026-07-16T09:45:00') }).length, 0);

// —— 有效期写法 ——
assert.deepEqual(plain(parseRedeemWindow('10月23日12:00-11月4日24:00', BJ('2026-10-23T12:00:00'))), {
  startAt: BJ('2026-10-23T12:00:00'),
  endAt: BJ('2026-11-05T00:00:00'),
});
assert.deepEqual(plain(parseRedeemWindow('2026年8月28日 - 9月10日', BJ('2026-09-01T17:58:00'))), {
  startAt: BJ('2026-08-28T00:00:00'),
  // 只写日期时，截止按当天 23:59:59.999 处理。
  endAt: BJ('2026-09-10T23:59:59') + 999,
});
assert.deepEqual(plain(parseRedeemWindow('截止至2026年9月9日', BJ('2026-09-01T17:58:00'))), {
  endAt: BJ('2026-09-09T23:59:59') + 999,
});
assert.deepEqual(plain(parseRedeemWindow('10.23 12:00—11.4 24:00', BJ('2026-10-23T12:00:00'))), {
  startAt: BJ('2026-10-23T12:00:00'),
  endAt: BJ('2026-11-05T00:00:00'),
});
// 跨年：12 月发的公告写「1月5日」，算到下一年。
assert.deepEqual(plain(parseRedeemWindow('截止至1月5日', BJ('2026-12-28T10:00:00'))), {
  endAt: BJ('2027-01-05T23:59:59') + 999,
});
assert.deepEqual(plain(parseRedeemWindow('敬请期待', BJ('2026-10-23T12:00:00'))), {});

// —— 状态判定（边界：截止当刻即过期）——
const now = BJ('2026-10-29T20:00:00');
const base = { code: 'X', rewards: [], confidence: 'official' };
assert.equal(redeemStatus({ ...base, startAt: now - 1000, endAt: now + 10 * 3600 * 1000 }, now), 'expiring');
assert.equal(redeemStatus({ ...base, startAt: now - 1000, endAt: now + 10 * 24 * 3600 * 1000 }, now), 'active');
assert.equal(redeemStatus({ ...base, startAt: now + 3600 * 1000 }, now), 'upcoming');
assert.equal(redeemStatus({ ...base, endAt: now }, now), 'expired');
assert.equal(redeemStatus({ ...base, endAt: now - 1 }, now), 'expired');
assert.equal(redeemStatus(base, now), 'unknown');
assert.equal(redeemStatusLabel('active'), '可兑换');
assert.equal(redeemStatusLabel('expiring'), '即将截止');
assert.equal(redeemStatusLabel('expired'), '已过期');
assert.equal(redeemStatusLabel('unknown'), '未标注截止');

// —— 合并：同码只留一条，官方 + 带时间优先，空字段补齐 ——
const merged = mergeRedeemCodes(
  [{ code: '恶龙的奢望', rewards: ['分光水晶 ×300'], confidence: 'media' }],
  [{ code: '恶龙的奢望', rewards: [], startAt: BJ('2026-10-23T12:00:00'), endAt: BJ('2026-11-05T00:00:00'), confidence: 'official', announcementId: '76014' }],
  [{ code: '远哥严选', rewards: ['棱镜球'], confidence: 'official' }],
);
assert.equal(merged.length, 2);
const dragon = merged.find((item) => item.code === '恶龙的奢望');
assert.equal(dragon.confidence, 'official');
assert.deepEqual(plain(dragon.rewards), ['分光水晶 ×300']);
assert.equal(dragon.endAt, BJ('2026-11-05T00:00:00'));
assert.equal(dragon.announcementId, '76014');

// —— 排序与筛选 ——
const sorted = sortRedeemCodes([
  { ...base, code: 'old', endAt: now - 1000 },
  { ...base, code: 'live', endAt: now + 5 * 24 * 3600 * 1000 },
  { ...base, code: 'no-date' },
], now);
assert.deepEqual(plain(sorted.map((item) => item.code)), ['live', 'no-date', 'old']);
assert.deepEqual(plain(filterRedeemCodes(sorted, 'available', '', now).map((item) => item.code)), ['live', 'no-date']);
assert.deepEqual(plain(filterRedeemCodes(sorted, 'expired', '', now).map((item) => item.code)), ['old']);
assert.deepEqual(plain(filterRedeemCodes(sorted, 'all', 'LI', now).map((item) => item.code)), ['live']);

// —— 展示文案 ——
assert.equal(
  formatRedeemWindow({ ...base, startAt: BJ('2026-10-23T12:00:00'), endAt: BJ('2026-11-05T00:00:00') }),
  '2026-10-23 12:00 ~ 2026-11-04 24:00',
);
assert.equal(formatRedeemWindow({ ...base, endAt: BJ('2026-09-09T23:59:59') }), '截止 2026-09-09 23:59');
assert.equal(formatRedeemWindow(base), '官方未标注截止时间');
assert.equal(redeemCountdown({ ...base, endAt: now + 3 * 3600 * 1000 + 62 * 1000 }, now), '03:01:02');
assert.equal(redeemCountdown({ ...base, endAt: now - 1000 }, now), '');

// —— 内置种子数据可用且时间解析正确 ——
assert.ok(bundledRedeemCodes.length >= 5);
const seedDragon = bundledRedeemCodes.find((item) => item.code === '恶龙的奢望');
assert.ok(seedDragon);
assert.equal(seedDragon.startAt, BJ('2026-10-23T12:00:00'));
assert.equal(seedDragon.endAt, BJ('2026-11-05T00:00:00'));
assert.equal(seedDragon.confidence, 'official');
assert.ok(bundledRedeemCodes.every((item) => item.code.trim() && item.confidence));
assert.equal(normalizeBundledCodes([{ code: 'X', startAt: 'not-a-date' }])[0].startAt, undefined);
assert.equal(normalizeBundledCodes([{ rewards: ['x'] }]).length, 0);

console.log('redeem-codes ok');
