const assert = require('node:assert/strict');
const ts = require('typescript');
const fs = require('node:fs');
const vm = require('node:vm');

const catalog = JSON.parse(fs.readFileSync(`${__dirname}/../src/data/glass-catalog.json`, 'utf8'));
const source = ts.transpileModule(fs.readFileSync(`${__dirname}/../src/glass.ts`, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, resolveJsonModule: true, esModuleInterop: true },
}).outputText;
const glassModule = { exports: {} };
vm.runInNewContext(source, { module: glassModule, exports: glassModule.exports, require: () => catalog });
const { decodeGlass, glassDescription, hiddenGlassGroup, parseGlassPet, summarizeGlass } = glassModule.exports;

// —— glass_info 模型（家园场景精灵数据）——
const ordinary = decodeGlass({ glass_type: 1, glass_value: (4 * 2 ** 20) + 33 });
assert.equal(ordinary.kind, 'common');
assert.equal(ordinary.colorId, 33);
assert.equal(ordinary.particleId, 4);
assert.equal(ordinary.colorName, catalog.colors.find((entry) => entry.id === 33).name);
assert.equal(ordinary.particleName, '镂空五角星');

const hidden = decodeGlass({ glass_type: 2, glass_value: 1 });
assert.equal(hidden.kind, 'hidden');
assert.equal(hidden.hiddenName, '暗夜拾光');
assert.equal(decodeGlass({ glass_type: 2, glass_value: 999 }).known, false);
const s5Hidden = decodeGlass({ glass_type: 2, glass_value: 5 });
assert.equal(s5Hidden.kind, 'hidden');
assert.equal(s5Hidden.hiddenName, '圣龙宝藏');
assert.equal(s5Hidden.known, true);
assert.equal(catalog.hidden.find((entry) => entry.id === 4).name, '月涌狂想', 'S4 隐藏炫彩是月涌狂想');

// 无炫彩不再被当作“未返回”。
const none = decodeGlass({ glass_type: 0, glass_value: 0 });
assert.equal(none.kind, 'none');
assert.equal(none.known, true);

// 账号背包行没有 glass_info，此时只能是“变异已知、配色未知”。
assert.equal(decodeGlass(undefined).kind, 'unknown');

// —— 真实 battle/pets?pet_subset=3 行结构 ——
const accountRow = parseGlassPet({
  pet_base_id: '3216', pet_img_url: 'https://example.com/3216.png', pet_level: 60, pet_mutation: 8,
  pet_name: '海豹船长&海豹船长', pet_talent_level: 4,
  pet_types_info: [{ icon: 'a.png', id: 14, name: '武系' }, { icon: 'b.png', id: 5, name: '水系' }],
}, 0);
assert.equal(accountRow.name, '海豹船长');
assert.equal(accountRow.nameNote, undefined);
assert.equal(accountRow.speciesId, '3216');
assert.equal(accountRow.variant, '炫彩');
assert.equal(accountRow.mutation, 8);
assert.equal(accountRow.level, 60);
assert.equal(accountRow.talentLevel, 4);
assert.deepEqual(accountRow.types, ['武系', '水系']);
assert.equal(accountRow.quantity, 1);
assert.equal(accountRow.appearance.kind, 'unknown');
assert.equal(glassDescription(accountRow), '炫彩');

// —— 家园场景深层嵌套 { npc_pet: { pet: { glass_info } } } ——
const homeRow = parseGlassPet({
  furniture_guid: '1481126734964122945', name: '陨星虫',
  npc_pet: { pet: { base_conf_id: 3400, pet_default_name: '陨星虫', level: 25, mutation_type: 9, glass_info: { glass_type: 1, glass_value: 1048591 } } },
}, 1);
assert.equal(homeRow.name, '陨星虫');
assert.equal(homeRow.variant, '异色炫彩');
assert.equal(homeRow.appearance.kind, 'common');
assert.equal(homeRow.appearance.colorId, 15);
assert.equal(homeRow.appearance.particleId, 1);
assert.equal(homeRow.appearance.known, true);
assert.match(glassDescription(homeRow), /^异色炫彩 · .* · 四角星$/);

// 名字带副名时保留可读提示。
assert.equal(parseGlassPet({ pet_base_id: 11, pet_name: '小甜甜&海豹船长' }, 0).nameNote, '海豹船长');

// —— 汇总统计 ——
const duplicated = parseGlassPet({ pet_base_id: '3216', pet_name: '海豹船长&海豹船长', pet_level: 60, pet_talent_level: 4, pet_mutation: 9, pet_count: 2, pet_types_info: [{ name: '武系' }, { name: '水系' }] }, 1);
const summary = summarizeGlass([accountRow, duplicated, homeRow]);
assert.equal(summary.quantity, 4);
assert.equal(summary.speciesCount, 2);
assert.equal(summary.duplicateSpecies, 1);
assert.equal(summary.duplicateQuantity, 2);
assert.equal(summary.commonQuantity, 1);
assert.deepEqual(Object.fromEntries(summary.variants.map((entry) => [entry.name, entry.quantity])), { 炫彩: 1, 异色炫彩: 3 });
assert.deepEqual(Object.fromEntries(summary.types.map((entry) => [entry.name, entry.quantity])), { 武系: 3, 水系: 3 });
// vm 沙箱里构造的对象原型与测试侧不同，先做一次 JSON 归一化再比较。
const plain = (value) => JSON.parse(JSON.stringify(value));
assert.deepEqual(plain(summary.levels.map((entry) => [entry.name, entry.quantity])), [['20-29', 1], ['60-69', 3]]);
assert.deepEqual(plain(summary.talents.map((entry) => [entry.name, entry.quantity])), [['4 级', 3]]);
assert.equal(summary.colors.find((entry) => entry.id === 15).quantity, 1);
assert.equal(summary.particles.find((entry) => entry.id === 1).quantity, 1);
assert.equal(summary.unknown, 3);
assert.equal(summary.hasAppearance, true);

// 全账号行都没有 glass_info 时不得声称有配色数据。
assert.equal(summarizeGlass([accountRow, duplicated]).hasAppearance, false);

// —— 赛季炫彩 S1–S5 与常驻黑白各自有本地色卡，不能退回通用隐藏占位 ——
for (const season of [1, 2, 3, 4, 5]) {
  const entry = catalog.hidden.find((item) => item.season === season && !item.resident);
  assert.ok(entry, `S${season} 赛季炫彩在目录中`);
  assert.ok(fs.existsSync(`${__dirname}/../assets/glass-cards/s-${entry.id}.webp`), `S${season} 色卡文件存在`);
}
assert.equal(catalog.hidden.find((entry) => entry.id === 4).name, '月涌狂想');
assert.equal(catalog.hidden.find((entry) => entry.id === 5).name, '圣龙宝藏');
assert.equal(catalog.hidden.find((entry) => entry.id === 1000).resident, true);
assert.deepEqual([1, 2, 3, 4, 5].map(hiddenGlassGroup), ['season', 'season', 'season', 'season', 'season']);
assert.equal(hiddenGlassGroup(1000), 'resident');
assert.equal(hiddenGlassGroup(999), 'unknown');
const cardMap = fs.readFileSync(`${__dirname}/../src/data/glass-card-images.ts`, 'utf8');
for (const id of [1, 2, 3, 4, 5, 1000]) {
  assert.match(cardMap, new RegExp(`"${id}": require\\("\\.\\./\\.\\./assets/glass-cards/s-${id}\\.webp"\\)`));
}

console.log('PASS: glass decoding (glass_info / pet_mutation), account row parsing, nested home pets and distribution statistics.');
