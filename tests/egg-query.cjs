const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
const fixture = require('./fixtures/egg-catalog.json');
const credentials = { apiKey: 'test-key', userIdentifier: 'test-device' };
function client(handler, estimateHandler = () => ({ code: 0, data: { items: [
  { egg_conf_id: 3227001, match: { percent: 100, match_percent_text: '100.0%' } },
  { egg_conf_id: 3430001, match: { percent: 0, match_percent_text: '<0.1%' } },
], has_more: false } })) {
  const module = { exports: {} };
  const requests = [];
  const context = { module, exports: module.exports, require: (name) => { if (name === './reference-cache') return require('./helpers/load-source.cjs')()('reference-cache'); if (name === './glass') { const glassSource = ts.transpileModule(fs.readFileSync(`${__dirname}/../src/glass.ts`, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true } }).outputText; const glassModule = { exports: {} }; vm.runInNewContext(glassSource, { module: glassModule, exports: glassModule.exports, require: () => JSON.parse(fs.readFileSync(`${__dirname}/../src/data/glass-catalog.json`, 'utf8')) }); return glassModule.exports; } return require('./helpers/load-source.cjs')()(name); }, URL, AbortController, setTimeout, clearTimeout, fetch: async (url, options) => {
    const request = { url: new URL(url), options }; requests.push(request);
    const reply = await (request.url.pathname.endsWith('/pet-size/query') ? estimateHandler(request) : handler(request));
    return { ok: (reply.status || 200) < 400, status: reply.status || 200, text: async () => JSON.stringify(reply.body || reply) };
  }};
  const source = ts.transpileModule(fs.readFileSync(`${__dirname}/../src/rocom.ts`, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true } }).outputText;
  vm.runInNewContext(source, context);
  return { api: module.exports, requests };
}
const ok = (items, extra = {}) => ({ code: 0, data: { items, has_more: false, total_pages: 1, ...extra } });
const copy = () => JSON.parse(JSON.stringify(fixture));
(async () => {
  let { api, requests } = client(() => ok(fixture));
  let result = await api.searchEggBySize(credentials, .32, 1.824);
  assert.equal(result.matches.length, 4, 'overlapping sizes must retain every form');
  const bruce = result.matches.find((pet) => pet.name === '布鲁斯');
  const pear = result.matches.find((pet) => pet.name === '菊花梨');
  assert.ok(bruce, 'regression: the known 布鲁斯 egg must remain a candidate');
  assert.equal(bruce.heightLabel, '0.23–0.32 m');
  assert.equal(bruce.weightLabel, '0.84–1.84 kg');
  assert.equal(bruce.bodyHeightLabel, '0.53–0.76 m');
  assert.equal(pear.heightLabel, '0.27–0.37 m');
  assert.equal(pear.weightLabel, '1.47–2.32 kg');
  assert.equal(pear.bodyHeightLabel, '0.63–0.9 m');
  assert.equal(pear.bodyWeightLabel, '4.2–5.8 kg', 'use upstream values without inventing a 4.21 correction');
  assert.equal(pear.matchPercent, 100);
  assert.equal(pear.matchLabel, '100.0%');
  assert.equal(result.matches.find((pet) => pet.id === '3430').matchLabel, '<0.1%');
  assert.equal(bruce.matchPercent, undefined, 'missing model score must not become a fabricated probability');
  assert.equal(pear.probability, undefined);
  assert.equal(bruce.hasRideTalent, true);
  assert.equal(pear.hasRideTalent, false);
  assert.equal(bruce.sizeHint, '大块头');
  assert.equal(pear.sizeHint, undefined);
  assert.equal(result.matches.filter((pet) => pet.name === '海枝枝').length, 2);
  assert.equal(result.matches.find((pet) => pet.id === '3431').formLabel, '杏黄百合');
  assert.ok(requests[0].url.pathname.endsWith('/wiki/pet-eggs'));
  assert.equal((await api.searchEggBySize(credentials, .32, 1.824, 'same_ride')).matches.length, 1);
  assert.equal((await api.searchEggBySize(credentials, .32, 1.824, 'normal')).matches.length, 4);
  assert.equal((await api.searchEggBySize(credentials, .32, 1.824, 'magic')).matches.length, 4);
  assert.equal(requests.filter((request) => request.url.pathname.endsWith('/pet-eggs')).length, 1, 'complete catalog can be reused for filter changes');
  assert.equal(requests.find((request) => request.url.searchParams.get('random_egg_id') === '3').url.searchParams.get('weight'), '1.824');
  assert.equal((await api.searchEggBySize(credentials, .32, 3)).matches.length, 0, 'both dimensions must overlap');
  await assert.rejects(api.searchEggBySize(credentials, NaN, 1.824), /有效/);
  await api.searchEggBySize({ ...credentials, apiKey: 'other-key' }, .32, 1.824);
  assert.equal(requests.filter((request) => request.url.pathname.endsWith('/pet-eggs')).length, 2, 'credentials changes must reload catalog');

  const pagination = [];
  ({ api, requests } = client(({ url }) => url.searchParams.get('page_no') === '1'
    ? ok(fixture.slice(0, 2), { has_more: true, total_pages: 2 })
    : ok([fixture[1], ...fixture.slice(2)], { total_pages: 2 })));
  result = await api.searchEggBySize(credentials, .32, 1.824, 'all', (done, total) => pagination.push([done, total]));
  assert.equal(result.matches.length, 4, 'pagination de-duplicates configurations, not names');
  assert.equal(requests.filter((request) => request.url.pathname.endsWith('/pet-eggs')).length, 2);
  assert.deepEqual(pagination, [[1, 2], [2, 2]]);

  const baseUnits = copy();
  for (const item of baseUnits) {
    delete item.egg_size.height.min_m; delete item.egg_size.height.max_m;
    delete item.egg_size.weight.min_kg; delete item.egg_size.weight.max_kg;
  }
  ({ api } = client(() => ok(baseUnits)));
  result = await api.searchEggBySize(credentials, .32, 1.824);
  assert.equal(result.matches.length, 4, 'cm and grams must convert correctly');
  assert.equal(result.matches.find((pet) => pet.name === '布鲁斯').weightLabel, '0.84–1.84 kg');

  const boundary = copy().slice(0, 1);
  boundary[0].egg_size = { height: { min_m: .316, max_m: .316 }, weight: { min_kg: 1.8236, max_kg: 1.8236 } };
  ({ api } = client(() => ok(boundary)));
  result = await api.searchEggBySize(credentials, .32, 1.824);
  assert.equal(result.matches.length, 1, 'display rounding can overlap a single-point range');
  assert.equal(result.matches[0].boundaryMatch, true);
  assert.equal((await api.searchEggBySize(credentials, .33, 1.824)).matches.length, 0);
  assert.equal((await api.searchEggBySize(credentials, .32, 1.825)).matches.length, 0);

  const special = copy();
  special[0].egg_type.precious_egg_type = 5;
  special[0].has_glass_probability = false;
  special[1].egg_type.precious_egg_type = 6;
  special[1].has_glass_probability = false;
  ({ api } = client(() => ok(special)));
  assert.equal((await api.searchEggBySize(credentials, .32, 1.824, 'normal')).matches.length, 2);
  assert.equal((await api.searchEggBySize(credentials, .32, 1.824, 'magic')).matches.length, 3);

  let fail = true;
  ({ api, requests } = client(({ url }) => {
    if (url.searchParams.get('page_no') === '1') return ok(fixture.slice(0, 2), { has_more: true, total_pages: 2 });
    return fail ? { status: 503, body: { message: '接口维护' } } : ok(fixture.slice(2), { total_pages: 2 });
  }));
  await assert.rejects(api.searchEggBySize(credentials, .32, 1.824), /接口维护/);
  fail = false;
  result = await api.searchEggBySize(credentials, .32, 1.824);
  assert.equal(result.matches.length, 4);
  assert.equal(requests.filter((request) => request.url.pathname.endsWith('/pet-eggs')).length, 4, 'failed pagination must not populate a partial cache');

  ({ api } = client(() => ok(fixture), () => ({ status: 503, body: { message: '估算维护' } })));
  result = await api.searchEggBySize(credentials, .32, 1.824);
  assert.equal(result.matches.length, 4, 'estimate failures must retain the full catalog candidates');
  assert.equal(result.matches[0].matchPercent, undefined);
  assert.match(result.notice, /暂时无法读取/);

  const breedingFixture = copy();
  breedingFixture[0].pet.egg_group_names = ['植物组', '海洋组'];
  ({ api } = client(() => ok(breedingFixture)));
  result = await api.searchEggPartners(credentials, '布鲁斯', '雄性');
  assert.deepEqual(Array.from(result.targetGroups), ['软体组', '海洋组']);
  assert.deepEqual(Array.from(result.matches, (pet) => pet.name), ['布鲁斯', '菊花梨']);
  assert.deepEqual(Array.from(result.matches.find((pet) => pet.name === '菊花梨').sharedGroups), ['海洋组']);
  assert.equal(result.matches.find((pet) => pet.name === '布鲁斯').isTarget, true);
  assert.equal((await api.searchEggPartners(credentials, '布鲁', '雌性')).targetName, '布鲁斯');
  await assert.rejects(api.searchEggPartners(credentials, '不存在的精灵', '雄性'), /没有找到/);
  await assert.rejects(api.searchEggPartners(credentials, '', '雄性'), /请输入精灵名称/);

  ({ api } = client(() => ok(fixture)));
  assert.equal((await api.searchEggBySize(credentials, .23, .84)).matches.find((pet) => pet.name === '布鲁斯').sizeHint, '小不点');
  assert.equal((await api.searchEggBySize(credentials, .32, 1.5)).matches.find((pet) => pet.name === '布鲁斯').sizeHint, undefined, 'both dimensions must reach a medal threshold');

  ({ api } = client(() => ok(fixture)));
  const sizeGuide = await api.queryEggSizeGuide(credentials);
  assert.equal(sizeGuide.length, 4, 'one guide row per egg config');
  const pearGuide = sizeGuide.find((pet) => pet.name === '菊花梨');
  assert.ok(pearGuide);
  assert.equal(pearGuide.eggHeightLabel, '0.27–0.37 m');
  assert.equal(pearGuide.eggWeightLabel, '1.47–2.32 kg');
  assert.ok(Math.abs(pearGuide.hugeHeightMin - (0.27 + (0.37 - 0.27) * 0.98)) < 1e-9);
  assert.ok(Math.abs(pearGuide.hugeWeightMin - (1.47 + (2.32 - 1.47) * 0.98)) < 1e-9);
  assert.equal(pearGuide.hugeHeightMax, 0.37);
  assert.equal(pearGuide.hugeWeightMax, 2.32);
  assert.equal(pearGuide.tinyHeightMin, 0.27);
  assert.equal(pearGuide.tinyWeightMin, 1.47);
  assert.ok(Math.abs(pearGuide.tinyHeightMax - (0.27 + (0.37 - 0.27) * 0.02)) < 1e-9);
  assert.ok(Math.abs(pearGuide.tinyWeightMax - (1.47 + (2.32 - 1.47) * 0.02)) < 1e-9);
  assert.equal(pearGuide.poolLabel, '炫彩');
  assert.equal(sizeGuide.find((pet) => pet.name === '布鲁斯').poolLabel, '同乘');
  assert.equal(sizeGuide.filter((pet) => pet.name === '海枝枝').length, 2, 'same species with different forms stays separate');
  assert.deepEqual(Array.from(sizeGuide.filter((pet) => pet.name === '海枝枝'), (pet) => pet.formLabel).sort(), ['杏黄百合', '碧蓝珊瑚']);

  for (const reply of [
    { code: 0, data: { unexpected: true } },
    ok([{ egg_conf_id: null }]),
    ok([{ egg_conf_id: 1, egg_size: { height: { min_m: null, max_m: 1 }, weight: { min_kg: 1, max_kg: 2 } } }]),
    ok([]),
    { code: 0, data: { items: fixture } },
  ]) {
    ({ api } = client(() => reply));
    await assert.rejects(api.searchEggBySize(credentials, .32, 1.824), /图鉴/);
  }
  console.log('PASS: 布鲁斯 regression, egg/body ranges, overlapping forms, unit conversion, rounding, filters, pagination, cache and failed-page retry.');
})().catch((error) => { console.error(error); process.exitCode = 1; });
