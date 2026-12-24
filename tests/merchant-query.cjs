const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');

const source = ts.transpileModule(fs.readFileSync(`${__dirname}/../src/merchant.ts`, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
}).outputText;
const merchantModule = { exports: {} };
vm.runInNewContext(source, { module: merchantModule, exports: merchantModule.exports, Date, JSON, Number, String, Boolean, Math });
const { isCurrentMerchant, isCurrentMerchantCache, isMerchantClosed, merchantPeriod, readMerchantCache } = merchantModule.exports;

const at = (hour, minute = 0) => Date.UTC(2026, 9, 13, hour - 8, minute);
const snapshot = (round, startsAt, endsAt) => ({
  goods: [{ name: `轮次${round}`, startsAt, endsAt, round, image: undefined }],
  fetchedAt: new Date(startsAt).toISOString(),
  isOpen: true,
});

assert.equal(merchantPeriod(at(7)).round, 0);
assert.equal(isMerchantClosed(at(0)), true);
assert.equal(isMerchantClosed(at(7, 59)), true);
assert.equal(isMerchantClosed(at(8)), false);
assert.deepEqual({ ...merchantPeriod(at(8)) }, { start: at(8), end: at(12), round: 1 });
assert.deepEqual({ ...merchantPeriod(at(23)) }, { start: at(20), end: at(24), round: 4 });
assert.equal(isCurrentMerchant(snapshot(1, at(8), at(12)), at(9)), true);
assert.equal(isCurrentMerchant(snapshot(1, at(8), at(12)), at(13)), false);
assert.equal(isCurrentMerchant(snapshot(1, at(8), at(12)), at(9.5)), true);
assert.equal(isCurrentMerchantCache({ periodStart: at(8), snapshot: snapshot(1, at(8), at(12)) }, at(11, 59)), true);
assert.equal(isCurrentMerchantCache({ periodStart: at(8), snapshot: snapshot(1, at(8), at(12)) }, at(12)), false);
const saved = JSON.stringify({ periodStart: at(8), snapshot: snapshot(1, at(8), at(12)) });
assert.ok(readMerchantCache(saved));
assert.equal(readMerchantCache('{bad'), null);
assert.equal(readMerchantCache(JSON.stringify({ periodStart: at(8), snapshot: { goods: [], isOpen: 'yes' } })), null);

// 远行日历 current 快照：没有单件商品时间，用 roundStart 校验是否属于当前轮。
const lkSnapshot = {
  goods: [{ name: '神奇的蛋', category: '道具' }],
  roundStart: at(12),
  fetchedAt: new Date(at(12)).toISOString(),
  isOpen: true,
};
assert.equal(isCurrentMerchant(lkSnapshot, at(12, 30)), true);
assert.equal(isCurrentMerchant(lkSnapshot, at(16)), false, '跨轮后旧快照不再有效');
assert.equal(isCurrentMerchant({ ...lkSnapshot, roundStart: at(8) }, at(12, 30)), false, '不是本轮开始时间');
assert.equal(isCurrentMerchant({ ...lkSnapshot, isOpen: false }, at(12, 30)), false);
assert.equal(isCurrentMerchant({ ...lkSnapshot, goods: [] }, at(12, 30)), false);
const lkSaved = JSON.stringify({ periodStart: at(12), snapshot: lkSnapshot });
assert.ok(isCurrentMerchantCache(JSON.parse(lkSaved), at(12, 30)));
assert.ok(readMerchantCache(lkSaved));
assert.equal(readMerchantCache(JSON.stringify({ periodStart: at(12), snapshot: { ...lkSnapshot, roundStart: 'noon' } })), null);
console.log('PASS: merchant rounds, stale snapshots and cache validation are handled at fixed Beijing refresh boundaries.');
