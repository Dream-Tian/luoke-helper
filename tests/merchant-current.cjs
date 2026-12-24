const assert = require('node:assert/strict');
const createLoader = require('./helpers/load-source.cjs');

const { MERCHANT_CURRENT_URL, parseMerchantCurrent } = createLoader()('merchant-current');

const BJ = (text) => Date.parse(`${text}+08:00`);
const plain = (value) => JSON.parse(JSON.stringify(value));
const now = BJ('2026-12-23T13:20:00');

const payload = {
  data: {
    period: {
      date: '2026-12-23',
      no: 2,
      starts_at: '2026-12-23T12:00:00+08:00',
      ends_at: '2026-12-23T16:00:00+08:00',
    },
    status: 'success',
    items: [
      { name: '神奇的蛋', raw_name: '神奇的蛋', names: { en: 'Magic Egg' }, icon_url: 'https://lk-cdn.lkmerchant.online/game/items/bag/310049.png', is_unknown: false },
      { name: '魔力果', raw_name: '魔力果', icon_url: 'https://lk-cdn.lkmerchant.online/game/items/bag/1.png', is_unknown: false },
      { name: '神奇的蛋', raw_name: '神奇的蛋', icon_url: 'https://example.com/duplicate.png', is_unknown: false },
      { name: '', raw_name: '', icon_url: 'https://example.com/empty.png' },
      { name: '', raw_name: '  用原名兜底  ', icon_url: '' },
      null,
    ],
    is_sleeping: false,
    next_refresh_at: '2026-12-23T08:00:00+00:00',
  },
};
const cloned = (change) => {
  const copy = JSON.parse(JSON.stringify(payload));
  change(copy.data);
  return copy;
};

assert.equal(MERCHANT_CURRENT_URL, 'https://lkmerchant.online/api/merchant/current');
assert.equal(parseMerchantCurrent(payload, now).fetchedAt, new Date(now).toISOString());

const snapshot = parseMerchantCurrent(payload, now);
assert.equal(snapshot.isOpen, true);
assert.equal(snapshot.roundStart, BJ('2026-12-23T12:00:00'));
assert.equal(snapshot.nextRefreshAt, BJ('2026-12-23T16:00:00'));
assert.equal(snapshot.updatedAt, undefined, '第三方接口没有 updated_at，不编造');
assert.deepEqual(plain(snapshot.goods), [
  { name: '神奇的蛋', image: 'https://lk-cdn.lkmerchant.online/game/items/bag/310049.png', category: '道具' },
  { name: '魔力果', image: 'https://lk-cdn.lkmerchant.online/game/items/bag/1.png', category: '道具' },
  { name: '用原名兜底', category: '道具' },
]);
assert.ok(snapshot.goods.every((good) => good.startsAt === undefined && good.endsAt === undefined && good.price === undefined),
  '接口没有单件商品时间与价格，不拿轮次时间冒充售卖窗口');

// 还没收集到本轮商品（收集中的非 success 状态或空 items）：返回未营业快照，由调用方按节奏重试。
const pending = parseMerchantCurrent(cloned((data) => { data.status = 'collecting'; data.items = []; }), now);
assert.equal(pending.isOpen, false);
assert.deepEqual(plain(pending.goods), []);
assert.equal(pending.roundStart, BJ('2026-12-23T12:00:00'));

const empty = parseMerchantCurrent(cloned((data) => { data.items = []; }), now);
assert.equal(empty.isOpen, false);
assert.deepEqual(plain(empty.goods), []);

// 午夜到 08:00 非营业时段：period 可为 null。
const sleeping = parseMerchantCurrent(cloned((data) => {
  data.is_sleeping = true;
  data.status = 'success';
  data.period = null;
  data.items = [];
  data.next_refresh_at = '2026-12-24T00:00:00+00:00';
}), now);
assert.equal(sleeping.isOpen, false);
assert.equal(sleeping.roundStart, undefined);
assert.deepEqual(plain(sleeping.goods), []);
assert.equal(sleeping.nextRefreshAt, BJ('2026-12-24T08:00:00'));

// 线上 00:00–08:00 的实际返回：status 为 null、period 为 null；应识别为休息而不是格式异常。
const liveSleeping = parseMerchantCurrent({
  data: {
    period: null,
    status: null,
    items: [],
    is_sleeping: true,
    next_refresh_at: '2026-12-24T00:00:00+00:00',
  },
}, now);
assert.ok(liveSleeping, '休息时段不应被判为格式异常');
assert.equal(liveSleeping.isOpen, false);
assert.equal(liveSleeping.roundStart, undefined);
assert.deepEqual(plain(liveSleeping.goods), []);
assert.equal(liveSleeping.nextRefreshAt, BJ('2026-12-24T08:00:00'));

// next_refresh_at 缺失时回落到本轮结束时间。
const noNext = parseMerchantCurrent(cloned((data) => { delete data.next_refresh_at; }), now);
assert.equal(noNext.nextRefreshAt, BJ('2026-12-23T16:00:00'));

// 结构不完整 / 非法数据返回 null。
assert.equal(parseMerchantCurrent(null), null);
assert.equal(parseMerchantCurrent({}), null);
assert.equal(parseMerchantCurrent({ data: { items: 'nope' } }), null);
assert.equal(parseMerchantCurrent(cloned((data) => { data.period = null; }), now), null);
assert.equal(parseMerchantCurrent(cloned((data) => { data.period.no = 5; }), now), null);
assert.equal(parseMerchantCurrent(cloned((data) => { data.period.no = 0; }), now), null);
assert.equal(parseMerchantCurrent(cloned((data) => { data.period.starts_at = 'bad'; }), now), null);
assert.equal(parseMerchantCurrent(cloned((data) => { data.period.ends_at = data.period.starts_at; }), now), null);
assert.equal(parseMerchantCurrent(cloned((data) => { delete data.status; }), now), null);

async function checkFetch() {
  const calls = [];
  const { fetchCurrentMerchant } = createLoader({
    fetch: async (url, init) => {
      calls.push({ url, init });
      return { ok: true, status: 200, json: async () => payload };
    },
  })('merchant-current');
  const result = await fetchCurrentMerchant();
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, MERCHANT_CURRENT_URL);
  assert.equal(calls[0].init.headers.Accept, 'application/json');
  assert.equal(result.roundStart, snapshot.roundStart);

  const { fetchCurrentMerchant: failed } = createLoader({
    fetch: async () => ({ ok: false, status: 429, json: async () => ({}) }),
  })('merchant-current');
  let failure;
  try {
    await failed();
  } catch (error) {
    failure = error;
  }
  assert.match(String(failure?.message), /HTTP 429/);

  const { fetchCurrentMerchant: malformed } = createLoader({
    fetch: async () => ({ ok: true, status: 200, json: async () => ({}) }),
  })('merchant-current');
  let bad;
  try {
    await malformed();
  } catch (error) {
    bad = error;
  }
  assert.match(String(bad?.message), /格式异常/);
}

checkFetch().then(() => console.log('merchant-current tests passed')).catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
