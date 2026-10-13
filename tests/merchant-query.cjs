const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');

const source = ts.transpileModule(fs.readFileSync(`${__dirname}/../src/merchant.ts`, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
}).outputText;
const merchantModule = { exports: {} };
vm.runInNewContext(source, { module: merchantModule, exports: merchantModule.exports, Date, JSON, Number, String, Boolean, Math });
const { isCurrentMerchant, isCurrentMerchantCache, merchantPeriod, readMerchantCache } = merchantModule.exports;

const at = (hour, minute = 0) => Date.UTC(2026, 9, 13, hour - 8, minute);
const snapshot = (round, startsAt, endsAt) => ({
  goods: [{ name: `轮次${round}`, startsAt, endsAt, round, image: undefined }],
  fetchedAt: new Date(startsAt).toISOString(),
  isOpen: true,
});

assert.equal(merchantPeriod(at(7)).round, 0);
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
console.log('PASS: merchant rounds, stale snapshots and cache validation are handled at fixed Beijing refresh boundaries.');
