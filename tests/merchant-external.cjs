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
for (let day = 0; day < 300; day += 1) {
  for (const hour of [8, 12, 16, 20]) {
    many.push({ start: Date.UTC(2026, 6, 1 + day, hour - 8, 0), round: [8, 12, 16, 20].indexOf(hour) + 1, goods: [{ name: '网兜球' }] });
  }
}
const capped = mergeExternalRounds([], many, BJ('2028-01-01T00:00:00'));
assert.equal(capped.rounds.length, MERCHANT_HISTORY_LIMIT);
assert.ok(capped.rounds.every((round, index) => index === 0 || round.start < capped.rounds[index - 1].start));

async function checkAutomaticBackfill() {
  const document = 'test-documents';
  const iconFile = `${document}/merchant-good-icons-v1.json`;
  const historyFile = `${document}/merchant-history-v1.json`;
  const backgroundFile = `${document}/merchant-history-background-v1.json`;
  let clock = now;
  const files = new Map([
    [iconFile, JSON.stringify({ syncedAt: now, icons: {} })],
    [historyFile, JSON.stringify({ rounds: [...local, {
      start: BJ('2026-11-23T12:00:00'), round: 2,
      recordedAt: now, goods: [{ name: '旧日历商品' }],
    }] })],
  ]);
  class File {
    constructor(...parts) { this.uri = parts.join('/'); }
    get exists() { return files.has(this.uri); }
    async text() { return files.get(this.uri); }
    write(value) { files.set(this.uri, value); }
    async move(destination) {
      files.set(destination.uri, files.get(this.uri));
      files.delete(this.uri);
      this.uri = destination.uri;
    }
    delete() { files.delete(this.uri); }
  }
  class TestDate extends Date { static now() { return clock; } }
  const pages = [];
  let pageTwoUnavailable = true;
  let addNewRound = false;
  let writeDuringFetch;
  const record = (date, period, name) => ({ date, period, items: [name] });
  const fetch = async (url) => {
    const page = Number(new URL(url).searchParams.get('page'));
    if (!page) return { ok: true, json: async () => ({ data: { items: [] } }) };
    pages.push(page);
    if (page === 2 && pageTwoUnavailable) return { ok: false, status: 503 };
    await writeDuringFetch?.();
    const records = page === 2
      ? [record('2026-11-22', 1, '旧缺漏轮次')]
      : [record('2026-11-23', 3, '不覆盖本机'), record('2026-11-23', 1, '最近漏记')];
    if (addNewRound && page === 1) records.unshift(record('2026-11-23', 4, '新发布轮次'));
    return { ok: true, json: async () => ({ data: { current_page: page, last_page: 2, records } }) };
  };
  const { loadMerchantHistory, recordMerchantHistory, syncMerchantHistory } = createLoader({ Date: TestDate, fetch }, {
    'expo-file-system': { File, Paths: { document } },
    './private-config.json': { apiKey: '' },
  })('merchant-history-storage');

  await loadMerchantHistory();
  files.set(backgroundFile, JSON.stringify({ rounds: [{
    start: BJ('2026-11-23T12:00:00'), round: 2, recordedAt: BJ('2026-11-23T12:05:00'),
    goods: [{ name: '后台商品', category: '道具', price: 10, startsAt: BJ('2026-11-23T12:00:00'), endsAt: localStart }],
  }] }));
  const combined = await loadMerchantHistory();
  assert.equal(combined[1].goods[0].name, '后台商品', '本次打开读取到新写入的后台文件，实时商品优先于旧日历');
  assert.equal(combined[1].goods[0].endsAt, localStart);

  writeDuringFetch = async () => {
    writeDuringFetch = undefined;
    await recordMerchantHistory({ goods: [{ name: '前台新商品', category: '道具', price: 99 }] }, now);
  };
  const first = syncMerchantHistory();
  assert.equal(syncMerchantHistory(), first, '重复进入共用一次自动同步');
  const partial = await first;
  assert.deepEqual(pages, [1, 2], '升级后忽略旧版仅同步一次的标记');
  assert.equal(partial.rounds[0].goods[0].price, 99, '补录保留联网期间写入的实时记录');
  assert.equal(partial.rounds[2].goods[0].name, '最近漏记', '保留已成功取到的页');
  assert.equal(JSON.parse(files.get(iconFile)).fullSyncAt, 0, '分批失败不记为全量成功');

  pageTwoUnavailable = false;
  const full = await syncMerchantHistory();
  assert.equal(full.rounds.at(-1).goods[0].name, '旧缺漏轮次', '下次打开重试未拉取到的页');
  assert.deepEqual(pages, [1, 2, 1, 2]);
  await syncMerchantHistory();
  assert.equal(pages.length, 4, '短时间反复打开使用本机数据');

  clock = BJ('2026-11-23T19:58:00');
  await syncMerchantHistory();
  clock = BJ('2026-11-23T20:01:00');
  addNewRound = true;
  const recent = await syncMerchantHistory();
  assert.deepEqual(pages, [1, 2, 1, 2, 1, 1], '只查最新一页，跨轮次立即查新发布记录');
  assert.equal(recent.rounds[0].goods[0].name, '新发布轮次');
  await syncMerchantHistory(true);
  assert.deepEqual(pages, [1, 2, 1, 2, 1, 1, 1, 2], '手动刷新仍可立即检查往期');
}

checkAutomaticBackfill().then(() => console.log('merchant-external tests passed')).catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
