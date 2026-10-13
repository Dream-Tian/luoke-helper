const assert = require('node:assert/strict');
const createLoader = require('./helpers/load-source.cjs');

const {
  parseServerTime, formatRelativeTime, formatDateTime, formatCountdown,
  activityState, activityStateLabel, htmlToParagraphs,
  normalizeAnnouncement, normalizeAnnouncementList, normalizeAnnouncementDetail, normalizeActivities,
} = createLoader()('news');

// —— 时间解析：字符串按东八区解释，数字按秒 ——
assert.equal(parseServerTime('2026-10-08 19:00:00'), Date.UTC(2026, 9, 8, 19 - 8, 0, 0));
assert.equal(parseServerTime('2026-10-08'), Date.UTC(2026, 9, 8, -8, 0, 0));
assert.equal(parseServerTime(1791457200), 1791457200000);
assert.equal(parseServerTime(1791457200000), 1791457200000);
assert.equal(parseServerTime('1791457200'), 1791457200000);
assert.equal(parseServerTime(''), undefined);
assert.equal(parseServerTime(0), undefined);
assert.equal(parseServerTime('not a date'), undefined);

assert.equal(formatDateTime(1791457200000, true), '2026-10-08 19:00');
assert.equal(formatDateTime(undefined), '');
assert.equal(formatDateTime(Date.UTC(2026, 9, 8, 11, 0, 0)), '10-08 19:00');

// —— 相对时间 ——
const now = Date.UTC(2026, 9, 13, 4, 0, 0); // 2026-10-13 12:00 北京
assert.equal(formatRelativeTime(now - 30 * 1000, now), '刚刚');
assert.equal(formatRelativeTime(now - 9 * 60 * 1000, now), '9 分钟前');
assert.equal(formatRelativeTime(now - 5 * 60 * 60 * 1000, now), '5 小时前');
assert.equal(formatRelativeTime(now - 3 * 24 * 60 * 60 * 1000, now), '3 天前');
assert.equal(formatRelativeTime(now - 30 * 24 * 60 * 60 * 1000, now), '2026-09-13');
assert.equal(formatRelativeTime(undefined, now), '');

// —— 倒计时 ——
assert.equal(formatCountdown(3 * 3600 * 1000 + 62 * 1000), '03:01:02');
assert.equal(formatCountdown(2 * 86400 * 1000 + 3 * 3600 * 1000), '2 天 3 小时');
assert.equal(formatCountdown(5 * 86400 * 1000), '5 天');
assert.equal(formatCountdown(-1000), '00:00:00');

// —— 活动状态（边界：开始当刻算进行中，结束当刻算已结束）——
assert.equal(activityState(undefined, undefined, now), 'unknown');
assert.equal(activityState(now + 1000, undefined, now), 'upcoming');
assert.equal(activityState(now, now + 1000, now), 'active');
assert.equal(activityState(undefined, now, now), 'ended');
assert.equal(activityStateLabel('active'), '进行中');
assert.equal(activityStateLabel('upcoming'), '未开始');
assert.equal(activityStateLabel('ended'), '已结束');
assert.equal(activityStateLabel('unknown'), '时间待定');

// —— HTML 转段落：分离 <br>/<p>、去标签、解实体 ——
assert.deepEqual([...htmlToParagraphs('<p style="line-height: 2;">第一行<br>第二行</p><p>&gt;&gt;&gt;时间：&nbsp;10月9日</p>')], ['第一行', '第二行', '>>>时间： 10月9日']);
assert.deepEqual([...htmlToParagraphs('<ul><li>甲</li><li>乙</li></ul>')], ['• 甲', '• 乙']);
assert.deepEqual([...htmlToParagraphs('')], []);
assert.deepEqual([...htmlToParagraphs(undefined)], []);

// —— 公告列表 ——
const listPayload = {
  category_id: 99,
  count: 2,
  has_more: true,
  page: 1,
  limit: 20,
  list: [
    {
      id: 69842, thread_id: 69842, title: '活动预告 | 瑰眼仔大量出没', summary: '家族在世界中大量出现',
      cover: 'https://example.test/a.jpg', publishAt: '2026-10-08 19:00:00', published_at_ts: 1791457200,
      viewCount: 1, collectCount: 4, isStick: 0, categoryID: 1,
      author: { nickname: '洛克王国：世界', avatar: 'https://example.test/av.png' },
    },
    { id: 55415, thread_id: 55415, title: 'S4赛季 | 赛季奇遇精灵图鉴', publishAt: '2026-09-02 16:45:00', isStick: 1, viewCount: 18000 },
  ],
};
const page = normalizeAnnouncementList(listPayload);
assert.equal(page.hasMore, true);
assert.equal(page.page, 1);
assert.equal(page.items.length, 2);
assert.equal(page.items[0].threadId, '69842');
assert.equal(page.items[0].publishedAtMs, 1791457200000);
assert.equal(page.items[0].authorName, '洛克王国：世界');
assert.equal(page.items[0].sticky, false);
assert.equal(page.items[0].categoryId, 1);
assert.equal(page.items[1].sticky, true);
assert.equal(page.items[1].publishedAtMs, Date.UTC(2026, 8, 2, 16 - 8, 45, 0));
assert.equal(normalizeAnnouncementList({}).items.length, 0);
assert.equal(normalizeAnnouncementList({ list: [{ title: '' }, null] }).items.length, 0);
assert.equal(normalizeAnnouncement({}), null);
assert.equal(normalizeAnnouncement({ title: '无编号公告' }).title, '无编号公告');
assert.equal(normalizeAnnouncement({ id: 7 }).title, '未命名公告');

// —— 公告详情：正文 + 视频索引 ——
const detail = normalizeAnnouncementDetail({
  id: 69842, thread_id: 69842, title: '活动预告 | 瑰眼仔大量出没',
  content: {
    text: '<p>✦周末活动预告</p><p><strong>时间：</strong>2026年10月09日 04:00 - 2026年10月12日 04:00</p>',
    indexes: [{ type: 102, videoUrl: ['https://example.test/v.mp4'], videoCover: ['https://example.test/c.jpg'] }],
  },
});
assert.equal(detail.paragraphs.length, 2);
assert.equal(detail.paragraphs[0], '✦周末活动预告');
assert.equal(detail.paragraphs[1], '时间：2026年10月09日 04:00 - 2026年10月12日 04:00');
assert.equal(detail.media.length, 1);
assert.deepEqual({ ...detail.media[0] }, { kind: 'video', url: 'https://example.test/v.mp4', cover: 'https://example.test/c.jpg' });
assert.equal(normalizeAnnouncementDetail(null), null);

// —— 活动：排序、奖励分组、无边界时间 ——
const activities = normalizeActivities({
  otherActivities: [
    { _id: 'b', name: '星光对决', start_time: 1791748800000, end_time: 1792353600000, get_props: [{ name: '月涌代币', icon_url: 'u1' }], get_extra_props: [{ name: '挂饰' }], is_unlimited: false },
    {
      _id: 'a', name: '小黑猫大量出没', start_time: 1792094400000, end_time: 1792353600000,
      get_pets: [{ name: '小黑猫', main_url: 'p1' }, { name: '黑猫巫师', main_url: 'p2' }],
      get_props: [{ name: '球', icon_url: 'u2' }], get_extra_props: [{ name: '前缀' }],
    },
    { _id: 'c', name: '长期活动', is_unlimited: true },
  ],
});
assert.deepEqual([...activities.map((item) => item.name)], ['星光对决', '小黑猫大量出没', '长期活动']);
assert.deepEqual([...activities[0].rewards.map((reward) => `${reward.kind}:${reward.name}`)], ['道具:月涌代币', '额外奖励:挂饰']);
assert.deepEqual([...activities[1].rewards.map((reward) => `${reward.kind}:${reward.name}`)], ['精灵:小黑猫', '精灵:黑猫巫师', '道具:球', '额外奖励:前缀']);
assert.equal(activities[1].rewards[0].image, 'p1');
assert.equal(activities[2].unlimited, true);
assert.equal(activities[2].startAt, undefined);
assert.equal(normalizeActivities({ otherActivities: [{}] }).length, 0);
assert.equal(normalizeActivities({}).length, 0);

console.log('PASS: news parsing, Beijing-time handling, activity windows and announcement detail are normalised.');

// —— 端到端：公告/活动的请求参数与返回归一化 ——
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');

function client(reply) {
  const module = { exports: {} };
  const requests = [];
  const load = createLoader();
  const source = ts.transpileModule(fs.readFileSync(`${__dirname}/../src/rocom.ts`, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, resolveJsonModule: true, esModuleInterop: true },
  }).outputText;
  vm.runInNewContext(source, {
    module, exports: module.exports, console,
    require: (name) => load(name),
    URL, AbortController, Date, setTimeout, clearTimeout,
    fetch: async (url) => {
      const target = new URL(url);
      requests.push(target);
      const body = reply(target);
      return { ok: (body.status || 200) < 400, status: body.status || 200, text: async () => JSON.stringify(body) };
    },
  });
  return { api: module.exports, requests };
}

(async () => {
  const credentials = { apiKey: 'test-key', userIdentifier: 'test-device' };
  const { api, requests } = client((target) => {
    if (target.pathname.endsWith('/announcement/list')) return listPayload;
    if (target.pathname.endsWith('/announcement/detail')) {
      return { code: 0, data: target.searchParams.get('thread_id') === '69842'
        ? { id: 69842, title: '活动预告 | 瑰眼仔大量出没', content: { text: '<p>正文</p>', indexes: [] } }
        : {} };
    }
    if (target.pathname.endsWith('/activities/info')) return { code: 0, data: { otherActivities: [] } };
    return { status: 404, code: 404, message: 'not found' };
  });

  // 列表分页参数用 page / limit（不是 page_no / page_size）。
  const first = await api.queryAnnouncements(credentials, 2, 200);
  assert.equal(requests[0].searchParams.get('page'), '2');
  assert.equal(requests[0].searchParams.get('limit'), '50', 'limit is capped at 50');
  assert.equal(first.items.length, 2);

  await api.queryAnnouncements(credentials, 0, 0);
  assert.equal(requests[1].searchParams.get('page'), '1');
  assert.equal(requests[1].searchParams.get('limit'), '1');

  const detail = await api.queryAnnouncementDetail(credentials, ' 69842 ');
  assert.equal(detail.title, '活动预告 | 瑰眼仔大量出没');
  assert.deepEqual([...detail.paragraphs], ['正文']);
  assert.equal(requests[2].searchParams.get('thread_id'), '69842');

  // thread_id 缺失 / 详情体为空时不返回半成品。
  assert.equal(await api.queryAnnouncementDetail(credentials, '  ').catch((error) => error.message), '缺少公告编号。');
  assert.equal(await api.queryAnnouncementDetail(credentials, '1').catch((error) => error.message), '公告详情返回格式异常。');

  const activities = await api.queryActivities(credentials, true);
  assert.deepEqual([...activities], []);
  assert.equal(requests[requests.length - 1].searchParams.get('refresh'), 'true');
  await api.queryActivities(credentials, false);
  assert.equal(requests[requests.length - 1].searchParams.get('refresh'), null);

  console.log('PASS: announcement, detail and activity requests use the documented parameters and reject empty payloads.');
})().catch((error) => { console.error(error); process.exitCode = 1; });
