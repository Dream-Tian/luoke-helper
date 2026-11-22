const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');

const source = ts.transpileModule(fs.readFileSync(`${__dirname}/../src/merchant-alert.ts`, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
}).outputText;
const alertModule = { exports: {} };
vm.runInNewContext(source, { module: alertModule, exports: alertModule.exports, Date, JSON, Number, String, Boolean, Math });
const {
  WATCHED_MERCHANT_GOODS, ALERT_DURATIONS, DEFAULT_ALERT_SETTINGS,
  alertContent, alertDurationMs, alertSignature, clampAlertDuration,
  matchWatchedGoods, normalizeAlertSettings, summarizeGoods,
} = alertModule.exports;

// —— 商品匹配 ——
assert.deepEqual([...WATCHED_MERCHANT_GOODS], ['棱镜球', '国王球', '祝福项坠', '炫彩蛋']);

const hit = matchWatchedGoods([
  { name: '棱镜球' },
  { name: '木柴' },
  { name: '国王球' },
  { name: '棱镜球' },
]);
assert.deepEqual([...hit.keywords], ['棱镜球', '国王球']);
assert.deepEqual([...hit.names], ['棱镜球', '国王球']);

// 商人商品名可能带后缀，仍然命中；不相关商品不误报。
assert.deepEqual([...matchWatchedGoods([{ name: '炫彩蛋 ×3' }]).keywords], ['炫彩蛋']);
assert.deepEqual([...matchWatchedGoods([{ name: '普通蛋' }, { name: '炫彩' }]).keywords], []);
// 炫彩蛋带后缀也算命中，但单独的「炫彩」不算。
assert.deepEqual([...matchWatchedGoods([{ name: '炫彩精灵蛋' }]).keywords], ['炫彩蛋']);
// 关键词顺序固定，不随商品排列变化。
assert.deepEqual([...matchWatchedGoods([{ name: '祝福项坠' }, { name: '棱镜球' }]).keywords], ['棱镜球', '祝福项坠']);
assert.deepEqual([...matchWatchedGoods(null).keywords], []);
assert.deepEqual([...matchWatchedGoods([{ name: '   ' }, {}]).keywords], []);

// —— 同一轮只提醒一次 ——
const periodStart = Date.UTC(2026, 10, 19, 0);
const first = alertSignature(periodStart, hit.keywords);
assert.equal(first, alertSignature(periodStart, ['国王球', '棱镜球']));
assert.notEqual(first, alertSignature(periodStart + 4 * 60 * 60 * 1000, hit.keywords));
assert.notEqual(first, alertSignature(periodStart, ['棱镜球']));
assert.equal(alertSignature(periodStart, []), '');

// —— 文案 ——
assert.equal(summarizeGoods(['棱镜球', '国王球']), '棱镜球、国王球');
assert.equal(summarizeGoods(['棱镜球', '棱镜球']), '棱镜球');
assert.equal(summarizeGoods(['a', 'b', 'c', 'd']), 'a、b、c 等 4 件');
assert.equal(summarizeGoods([]), '');

const period = { round: 4, start: Date.parse('2026-11-22T20:00:00+08:00'), end: Date.parse('2026-11-23T00:00:00+08:00') };
const content = alertContent([
  { name: '棱镜球', price: '1200', image: 'https://img.example/1.png' },
  { name: '国王球' },
], 5, period);
assert.equal(content.title, '远行商人 · 第 4 轮');
assert.equal(content.text, '棱镜球、国王球 · 20:00–00:00');
assert.equal(content.subText, '棱镜球 · 1200 · 国王球');
assert.equal(content.bigText, '棱镜球 · 1200\n国王球');
assert.equal(content.chip, '棱镜球');
assert.equal(content.largeIconUrl, 'https://img.example/1.png');
assert.equal(content.accent, '#3B82F6');
// 没有轮次信息时的兜底文案
const plainContent = alertContent([{ name: '棱镜球' }], 5);
assert.equal(plainContent.title, '远行商人 · 稀有商品');
assert.equal(plainContent.text, '棱镜球 · 5 分钟后自动收起');
assert.equal(alertContent([], 5).text, '稀有商品 · 5 分钟后自动收起');

// —— 时间设置 ——
assert.deepEqual([...ALERT_DURATIONS], [3, 5, 10, 30]);
assert.equal(clampAlertDuration(5), 5);
assert.equal(clampAlertDuration(0), 1);
assert.equal(clampAlertDuration(999), 60);
assert.equal(clampAlertDuration('10'), 10);
assert.equal(clampAlertDuration('abc'), 5);
assert.equal(clampAlertDuration(undefined), 5);
assert.equal(alertDurationMs(5), 300000);

// —— 设置持久化规范化 ——
assert.deepEqual({ ...normalizeAlertSettings(null) }, { ...DEFAULT_ALERT_SETTINGS });
assert.deepEqual({ ...normalizeAlertSettings('{bad') }, { ...DEFAULT_ALERT_SETTINGS });
assert.deepEqual({ ...normalizeAlertSettings({ enabled: false, durationMinutes: 30, asked: true, lastSignature: 'x' }) },
  { enabled: false, durationMinutes: 30, asked: true, lastSignature: 'x' });
assert.deepEqual({ ...normalizeAlertSettings(JSON.stringify({ enabled: 'yes', durationMinutes: 0 })) },
  { enabled: true, durationMinutes: 1, asked: false, lastSignature: '' });

console.log('PASS: merchant alert matching, dedupe signatures, copy and settings clamping are covered.');