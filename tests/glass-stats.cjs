const assert = require('node:assert/strict');
const ts = require('typescript');
const fs = require('node:fs');
const vm = require('node:vm');

const source = ts.transpileModule(fs.readFileSync(`${__dirname}/../src/glass.ts`, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, resolveJsonModule: true, esModuleInterop: true },
}).outputText;
const glassModule = { exports: {} };
vm.runInNewContext(source, { module: glassModule, exports: glassModule.exports, require: (name) => JSON.parse(fs.readFileSync(`${__dirname}/../src/data/glass-catalog.json`, 'utf8')) });
const { decodeGlass, glassDescription, parseGlassPet, summarizeGlass } = glassModule.exports;

const ordinary = decodeGlass({ glass_type: 1, glass_value: (4 * 2 ** 20) + 33 });
assert.equal(ordinary.kind, 'common');
assert.equal(ordinary.colorId, 33);
assert.equal(ordinary.particleId, 4);
assert.equal(ordinary.colorName, '亮X暗 - 浅紫橙');
assert.equal(ordinary.particleName, '镂空五角星');
assert.match(glassDescription(ordinary), /浅紫橙.*镂空五角星/);

const hidden = decodeGlass({ glass_type: 2, glass_value: 1 });
assert.equal(hidden.kind, 'hidden');
assert.equal(hidden.hiddenName, '暗夜拾光');
assert.equal(decodeGlass({ glass_type: 2, glass_value: 999 }).known, false);

const pets = [
  parseGlassPet({ pet_gid: 1, pet_base_id: 11, pet_name: '测试精灵', glass_info: { glass_type: 1, glass_value: 4 * 2 ** 20 + 33 } }, 0),
  parseGlassPet({ pet_gid: 2, pet_base_id: 11, pet_name: '测试精灵', pet_count: 2, mutation_type: 1, glass_info: { glass_type: 2, glass_value: 1 } }, 1),
  parseGlassPet({ pet_gid: 3, pet_info: { base_conf_id: 11, name: '嵌套精灵', mutation_type: 8, display_info: { glass_info: { glass_type: 1, glass_value: 4 * 2 ** 20 + 33 } } } }, 2),
];
const summary = summarizeGlass(pets);
assert.equal(summary.quantity, 4);
assert.equal(summary.species.length, 1);
assert.equal(summary.duplicateQuantity, 3);
assert.equal(summary.colors.find((item) => item.id === 33).quantity, 2);
assert.equal(summary.particles.find((item) => item.id === 4).quantity, 2);
assert.equal(summary.hidden.find((item) => item.id === 1).quantity, 2);
console.log('PASS: glass catalog decoding, hidden/common variants and duplicate distribution statistics.');
