const assert = require('node:assert/strict');
const createLoader = require('./helpers/load-source.cjs');

const { normalizeWikiSearch, wikiSearchPath } = createLoader()('wiki-search');

const pets = normalizeWikiSearch('pets', { data: { items: [{
  pet_id: 3744, name: '火红尾', icon: 'https://img/3744.png', handbook_no: '340',
  type_names: ['火'], egg_group_names: ['动物组'], quality: 2,
  body_size: { height: { min_m: 0.72, max_m: 0.98 }, weight: { min_kg: 17.5, max_kg: 30.5 } },
}, { pet_id: null, name: '' }] } });
assert.equal(pets.length, 1);
assert.equal(pets[0].kind, 'pets');
assert.equal(pets[0].id, '3744');
assert.equal(pets[0].subtitle, '火 · 图鉴 #340');
assert.equal(pets[0].details.find((item) => item.label === '体型').value, '0.72–0.98 m · 17.50–30.50 kg');

const skills = normalizeWikiSearch('skills', { data: { items: [{
  skill_id: 7040150, name: '火焰冲锋', icon: 'https://img/skill.png', power: '60', cost: '1',
  description: '对敌方精灵造成物理伤害。', pet_count: 185,
  element_type: { name: '火' }, skill_type: { name: '物攻' },
}] } });
assert.equal(skills[0].subtitle, '火 · 物攻 · 威力 60');
assert.equal(skills[0].description, '对敌方精灵造成物理伤害。');
assert.equal(skills[0].details.find((item) => item.label === '可学精灵').value, '185 只');

const items = normalizeWikiSearch('items', { data: { items: [{
  item_id: 100255, item_kind: 'bag', name: '国王球', icon: 'https://img/item.png', quality: 5,
  type: { name: '咕噜球' }, label_type: { name: '重要' },
}] } });
assert.equal(items[0].id, 'bag-100255');
assert.equal(items[0].subtitle, '咕噜球 · 重要 · 品质 5');

const eggs = normalizeWikiSearch('eggs', { data: { items: [{
  egg_conf_id: 3744001, name: '', icon: '', hatch_label: '16小时', egg_type: { name: '普通' },
  egg_size: { height: { min_m: 0.4, max_m: 0.61 }, weight: { min_kg: 8.016, max_kg: 15.92 } },
  badges: [{ label: '普通' }, { label: '炫彩' }, { label: '异色' }], pet: { name: '火红尾', handbook_no: '340' },
}] } });
assert.equal(eggs[0].name, '火红尾');
assert.equal(eggs[0].subtitle, '普通 · 孵化 16小时');
assert.equal(eggs[0].details.find((item) => item.label === '标签').value, '普通 / 炫彩 / 异色');

assert.equal(normalizeWikiSearch('pets', {}).length, 0);

const path = wikiSearchPath('eggs', '火红尾', 2, 5);
assert.ok(path.startsWith('https://wegame.shallow.ink/api/v1/games/rocom/wiki/pet-eggs?'));
assert.ok(path.includes('q=%E7%81%AB%E7%BA%A2%E5%B0%BE'));
assert.ok(path.includes('page_no=2') && path.includes('page_size=5'));
console.log('wiki-search tests passed');
