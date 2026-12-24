const assert = require('node:assert/strict');
const createLoader = require('./helpers/load-source.cjs');

const BJ = (text) => Date.parse(`${text}+08:00`);
const plain = (value) => JSON.parse(JSON.stringify(value));
const api = createLoader()('redeem-api');

// —— 解析实测返回结构：活动信息、奖励、未公布截止时间 ——
const payload = {
  ok: true,
  game: '洛克王国：世界',
  event: '魔方16周年 / S6前瞻直播',
  updated_at: '2026-12-12',
  source: 'https://www.233leyuan.com/game-detail/2740526',
  source_updated_at: '2026-12-10',
  redeem_method: '游戏内点击头像进入个人主页，右下角设置，左侧菜单找到「兑换码」，粘贴输入，奖励发至邮箱',
  count: 2,
  codes: [
    {
      code: '魔方16岁生日快乐',
      expires_at: null,
      expires_note: '官方未公布截止时间，建议尽快兑换',
      reward_text: '炫彩蛋×1',
      rewards: [{ item: '炫彩蛋', quantity: 1 }],
      status: 'unknown_expiry',
    },
    {
      code: '国王球福利',
      expires_at: '2026-12-31',
      expires_note: '',
      reward_text: '国王球×2、坠星遗石×2',
      rewards: [
        { item: '国王球', quantity: 2 },
        { item: '坠星遗石', quantity: '2' },
      ],
      status: 'active',
    },
  ],
};

const snapshot = api.parseRedeemApiPayload(payload, BJ('2026-12-15T10:00:00'));
assert.ok(snapshot);
assert.equal(snapshot.codes.length, 2);
assert.equal(snapshot.meta.event, '魔方16周年 / S6前瞻直播');
assert.equal(snapshot.meta.updatedAt, '2026-12-12');
assert.equal(snapshot.fetchedAt, BJ('2026-12-15T10:00:00'));

const first = snapshot.codes[0];
assert.equal(first.code, '魔方16岁生日快乐');
assert.deepEqual(plain(first.rewards), [{ name: '炫彩蛋', label: '炫彩蛋 ×1' }]);
assert.equal(first.startAt, undefined);
assert.equal(first.endAt, undefined);
assert.equal(first.publishedAt, BJ('2026-12-12T00:00:00'));
assert.equal('note' in first, false);
assert.equal('confidence' in first, false);
assert.equal('sourceTitle' in first, false);
assert.equal('sourceUrl' in first, false);

const second = snapshot.codes[1];
assert.deepEqual(plain(second.rewards), [
  { name: '国王球', label: '国王球 ×2' },
  { name: '坠星遗石', label: '坠星遗石 ×2' },
]);
// 只写日期的截止时间按北京时间当天 23:59:59.999 处理。
assert.equal(second.endAt, BJ('2026-12-31T23:59:59') + 999);

// —— 结构化 rewards 缺失时回退 reward_text ——
const fallback = api.parseRedeemApiPayload({
  ok: true,
  codes: [{ code: 'A', reward_text: '国王球×2、坠星遗石×2' }],
});
assert.deepEqual(plain(fallback.codes[0].rewards), [
  { name: '国王球', label: '国王球 ×2' },
  { name: '坠星遗石', label: '坠星遗石 ×2' },
]);
// 名称里带数量的名片也要拆出纯名称，查不到图标时只展示文案。
const cardReward = api.parseRedeemApiPayload({
  ok: true,
  codes: [{ code: 'C', reward_text: '2026魔方周年庆专属名片×1' }],
});
assert.deepEqual(plain(cardReward.codes[0].rewards), [
  { name: '2026魔方周年庆专属名片', label: '2026魔方周年庆专属名片 ×1' },
]);

// —— 跳过无码条目、大小写去重；没有奖励/有效期的码也保留（接口明确列出）——
const dirty = api.parseRedeemApiPayload({
  ok: true,
  codes: [null, {}, { code: '  ' }, { code: ' Same ' }, { code: 'same' }, { code: 'B' }],
});
assert.deepEqual(plain(dirty.codes.map((item) => item.code)), ['Same', 'B']);

// —— 坏结构 ——
assert.equal(api.parseRedeemApiPayload(null), null);
assert.equal(api.parseRedeemApiPayload({ ok: false, codes: [] }), null);
assert.equal(api.parseRedeemApiPayload({ ok: true, codes: 'nope' }), null);
assert.equal(api.parseRedeemApiPayload({ ok: true }), null);
assert.equal(api.parseRedeemApiPayload({ ok: true, codes: [] }).codes.length, 0);

// —— 时间解析 ——
assert.equal(api.parseRedeemApiTime('2026-12-31T23:59:59+08:00'), BJ('2026-12-31T23:59:59'));
assert.equal(api.parseRedeemApiTime('2026-12-31 20:00:30'), BJ('2026-12-31T20:00:30'));
assert.equal(api.parseRedeemApiTime('2026/12/31'), BJ('2026-12-31T00:00:00'));
assert.equal(api.parseRedeemApiTime('2026-12-31', true), BJ('2026-12-31T23:59:59') + 999);
assert.equal(api.parseRedeemApiTime(1767196800), 1767196800000);
assert.equal(api.parseRedeemApiTime(1767196800123), 1767196800123);
assert.equal(api.parseRedeemApiTime('2026-02-31'), undefined);
assert.equal(api.parseRedeemApiTime('not-a-date'), undefined);
assert.equal(api.parseRedeemApiTime(null), undefined);

// —— 网络请求：绕过缓存参数、请求头与错误转换 ——
(async () => {
  let requested;
  const success = createLoader({
    fetch: async (url, init) => {
      requested = { url, init };
      return { ok: true, status: 200, json: async () => payload };
    },
  })('redeem-api');
  const result = await success.fetchRedeemApi();
  assert.match(requested.url, /^https:\/\/lkwg\.tian14\.cloud\/\?_=\d+$/);
  assert.equal(requested.init.method, 'GET');
  assert.equal(requested.init.headers.Accept, 'application/json');
  assert.equal(result.codes.length, 2);
  assert.ok(result.fetchedAt > 0);

  // 主地址 TLS/连接失败时，回退到旧 IP 接口；仍然通过同一份响应校验。
  const attempts = [];
  const fallbackSuccess = createLoader({
    fetch: async (url) => {
      attempts.push(url);
      if (attempts.length === 1) throw new TypeError('fetch failed');
      return { ok: true, status: 200, json: async () => payload };
    },
  })('redeem-api');
  const rescued = await fallbackSuccess.fetchRedeemApi();
  assert.equal(attempts.length, 2);
  assert.match(attempts[0], /^https:\/\/lkwg\.tian14\.cloud\/\?_=\d+$/);
  assert.match(attempts[1], /^http:\/\/8\.133\.16\.98:20014\/\?_=\d+$/);
  assert.equal(api.REDEEM_API_FALLBACK_URL, 'http://8.133.16.98:20014/');
  assert.equal(rescued.codes.length, 2);

  const httpError = createLoader({
    fetch: async () => ({ ok: false, status: 500, json: async () => ({}) }),
  })('redeem-api');
  await assert.rejects(httpError.fetchRedeemApi(), /HTTP 500/);

  const jsonError = createLoader({
    fetch: async () => ({
      ok: true,
      status: 200,
      json: async () => { throw new SyntaxError('bad json'); },
    }),
  })('redeem-api');
  await assert.rejects(jsonError.fetchRedeemApi(), /非 JSON/);

  const badShape = createLoader({
    fetch: async () => ({ ok: true, status: 200, json: async () => ({ ok: true, codes: 'nope' }) }),
  })('redeem-api');
  await assert.rejects(badShape.fetchRedeemApi(), /格式异常/);

  const offline = createLoader({
    fetch: async () => { throw new TypeError('Network request failed'); },
  })('redeem-api');
  await assert.rejects(offline.fetchRedeemApi(), /连接兑换码接口失败/);

  const slow = createLoader({
    fetch: async (url, init) => new Promise((_, reject) => {
      init.signal.addEventListener('abort', () => {
        const error = new Error('Aborted');
        error.name = 'AbortError';
        reject(error);
      });
    }),
  })('redeem-api');
  await assert.rejects(slow.fetchRedeemApi({ timeoutMs: 5 }), /超时/);

  console.log('redeem-api ok');
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
