const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');

// Synthetic data with the nested schema observed in the upstream response.
const home = { home_info: {
  friend_home_brief_info: { home_name: '测试家园', room_level: 3 },
  home_pets: [{ have_egg: false, home_pet_info: { pet_cfg_id: 1, pet_gid: 'test-pet' }, display_info: { pet_default_name: '测试精灵', level: 20 } }],
} };
const pets = { player_info: { online: true }, npc_pets: [{
  pet_gid: 'test-pet', furniture_guid: 'test-furniture',
  npc_pet: { pet: { name: '测试精灵', base_conf_id: 1, level: 20, height: 123, weight: 1280, voice: -98, gender: 2, nature: 15 } },
}] };
const petProfile = { body_size: {
  height: { min_cm: 100, max_cm: 200 },
  weight: { min_g: 1000, max_g: 2000 },
}, egg_groups: [{ name: '动物组' }, { name: '拟人组' }] };
const credentials = { apiKey: 'test-key', userIdentifier: 'fresh-test-device' };

function client(handler) {
  const module = { exports: {} };
  const requests = [];
  const source = ts.transpileModule(fs.readFileSync(`${__dirname}/../src/rocom.ts`, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
  }).outputText;
  vm.runInNewContext(source, {
    module, exports: module.exports, require: (name) => { if (name === './reference-cache') return require('./helpers/load-source.cjs')()('reference-cache'); if (name === './glass') { const glassSource = ts.transpileModule(fs.readFileSync(`${__dirname}/../src/glass.ts`, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true } }).outputText; const glassModule = { exports: {} }; vm.runInNewContext(glassSource, { module: glassModule, exports: glassModule.exports, require: () => JSON.parse(fs.readFileSync(`${__dirname}/../src/data/glass-catalog.json`, 'utf8')) }); return glassModule.exports; } return require('./helpers/load-source.cjs')()(name); }, URL, AbortController, setTimeout, clearTimeout,
    fetch: async (url, options) => {
      const request = { path: new URL(url).pathname, options };
      requests.push(request);
      const reply = await handler(request);
      return { ok: reply.status < 400, status: reply.status, text: async () => JSON.stringify(reply.body) };
    },
  });
  return { api: module.exports, requests };
}

(async () => {
  let { api, requests } = client(({ path }) => ({ status: 200, body: { code: 0, data: path.endsWith('/home/info') ? home : path.endsWith('/profile') ? petProfile : pets } }));
  const result = await api.queryHome(credentials, '1234567');
  assert.equal(result.home.homeName, '测试家园');
  assert.equal(result.home.residentPets.length, 1);
  assert.equal(result.pets.length, 1);
  assert.equal(result.pets[0].weightKg, 1.28);
  assert.equal(result.pets[0].heightCm, 123);
  assert.equal(result.pets[0].voiceDb, -98);
  assert.equal(result.pets[0].voiceKind, '粗嗓门');
  assert.equal(result.pets[0].gender, '雌性');
  assert.equal(result.pets[0].natureName, '理性');
  assert.equal(result.pets[0].natureEffect, '魔攻提升，生命降低');
  assert.equal(result.pets[0].haveEgg, false);
  assert.equal(result.pets[0].gender, '雌性');
  assert.equal(result.online, true);
  assert.equal(result.detailsError, '');
  assert.deepEqual(Array.from(result.pets[0].medals), ['粗嗓门']);
  assert.deepEqual(Array.from(result.pets[0].eggGroups), ['动物组', '拟人组']);
  assert.equal(result.pets[0].attributePoints, undefined);
  assert.equal(requests.length, 4);
  assert.equal(requests[0].path, '/api/v1/games/rocom/ingame/home/info');
  assert.equal(requests[1].path, '/api/v1/games/rocom/ingame/home/eggs');
  assert.equal(requests[2].path, '/api/v1/games/rocom/ingame/pet/data');
  assert.equal(requests[3].path, '/api/v1/games/rocom/wiki/pets/3001/profile');
  assert.equal(JSON.parse(requests[0].options.body).uid, '1234567');
  assert.equal(JSON.parse(requests[2].options.body).target_uin, '1234567');
  for (const { options } of requests) {
    assert.equal(options.headers['X-API-Key'], 'test-key');
    assert.equal(options.headers['X-User-Identifier'], 'fresh-test-device');
    assert.equal(options.headers['X-Framework-Token'], undefined);
    assert.equal(options.headers.Cookie, undefined);
    assert.equal(options.headers.Authorization, undefined);
  }

  ({ api } = client(({ path }) => path.endsWith('/home/info')
    ? { status: 200, body: { code: 0, data: home } }
    : path.endsWith('/profile') ? { status: 200, body: { code: 0, data: petProfile } }
    : { status: 403, body: { message: '窝宠暂时不可访问' } }));
  const partial = await api.queryHome(credentials, '1234567');
  assert.equal(partial.home.homeName, '测试家园');
  assert.equal(partial.pets.length, 0);
  assert.match(partial.detailsError, /窝宠暂时不可访问/);

  const homeWithEggs = { home_info: { friend_cell_home_brief_info: { home_pets: [
    { have_egg: true, home_pet_info: { pet_cfg_id: 1, pet_gid: 'a' } },
    { have_egg: false, home_pet_info: { pet_cfg_id: 1, pet_gid: 'b' } },
    { home_pet_info: { pet_cfg_id: 1, pet_gid: 'c' } },
    { have_egg: true, home_pet_info: { pet_cfg_id: 1, furniture_guid: 'furniture-d' } },
  ] } } };
  const petVariants = { ...homeWithEggs, npc_pets: ['b', 'c', 'a', 'd'].map((gid) => ({
    pet_gid: gid, furniture_guid: `furniture-${gid}`,
    npc_pet: { pet: { name: '同种精灵', base_conf_id: 1, nature: gid === 'c' ? 999 : 30 } },
  })) };
  ({ api } = client(({ path }) => ({ status: 200, body: { code: 0, data: path.endsWith('/home/info') ? home : path.endsWith('/profile') ? petProfile : petVariants } })));
  const variants = await api.queryHome(credentials, '1234567');
  assert.deepEqual(Array.from(variants.pets, (p) => p.haveEgg), [false, undefined, true, true], 'egg states must be joined by individual identity, including furniture fallback, never by species');
  assert.equal(variants.pets[0].natureName, '踏实');
  assert.equal(variants.pets[1].natureName, undefined, 'unrecognized nature IDs must remain unknown');

  const eggAt = Date.UTC(2026, 9, 10, 12, 30);
  const timedHome = { home_info: { home_pets: [
    { have_egg: false, predicted_egg_time: String(eggAt / 1000), home_pet_info: { pet_cfg_id: 1, pet_gid: 'a' } },
    { have_egg: true, egg_time: eggAt, home_pet_info: { pet_cfg_id: 1, pet_gid: 'b' } },
    { home_pet_info: { pet_cfg_id: 1, pet_gid: 'c', predicted_egg_time: eggAt / 1000 } },
    { home_pet_info: { pet_cfg_id: 1, furniture_guid: 'furniture-d', egg_time: String(eggAt) } },
    { predicted_egg_time: 0, home_pet_info: { pet_cfg_id: 1, pet_gid: 'invalid', egg_time: 'bad' } },
    { predicted_egg_time: null, egg_time: -10, home_pet_info: { pet_cfg_id: 1, pet_gid: 'empty' } },
    { predicted_egg_time: 1e20, home_pet_info: { pet_cfg_id: 1, pet_gid: 'overflow' } },
  ] } };
  const timedPets = { npc_pets: ['d', 'c', 'b', 'a', 'invalid', 'empty', 'overflow'].map((gid) => ({
    pet_gid: gid, furniture_guid: `furniture-${gid}`,
    npc_pet: { pet: { name: '同种精灵', base_conf_id: 1 } },
  })) };
  ({ api } = client(({ path }) => ({ status: 200, body: { code: 0, data: path.endsWith('/home/info') ? timedHome : path.endsWith('/profile') ? petProfile : timedPets } })));
  const timed = await api.queryHome(credentials, '1234567');
  assert.deepEqual(Array.from(timed.home.residentPets, (pet) => pet.predictedEggAt), [eggAt, eggAt, eggAt, eggAt, undefined, undefined, undefined]);
  assert.deepEqual(Array.from(timed.pets, (pet) => pet.predictedEggAt), [eggAt, eggAt, eggAt, eggAt, undefined, undefined, undefined], 'join times by individual or furniture even without have_egg');
  assert.deepEqual(Array.from(timed.pets, (pet) => pet.haveEgg), [undefined, undefined, true, false, undefined, undefined, undefined]);
  assert.equal(api.homeEggStatusText(timed.pets[2], eggAt - 60000).label, '已有蛋', 'confirmed egg takes precedence over the timer');
  assert.equal(api.homeEggStatusText(timed.pets[3], eggAt - 60000).note.endsWith('约 1分钟后'), true);
  assert.equal(api.homeEggStatusText(timed.pets[3], eggAt - 90060000).note.endsWith('约 1天1小时1分钟后'), true);
  assert.equal(api.homeEggStatusText(timed.pets[3], eggAt).ready, false, 'elapsed predictions must not claim an egg is ready');
  assert.match(api.homeEggStatusText(timed.pets[3], eggAt).note, /刷新确认/);
  assert.equal(api.homeEggStatusText({ haveEgg: false }).note, '预计时间未知');
  assert.equal(api.homeEggStatusText({}).label, '生蛋状态未知');
  ({ api } = client(({ path }) => path.endsWith('/home/info')
    ? { status: 200, body: { code: 0, data: timedHome } }
    : { status: 403, body: { message: '个体暂时不可访问' } }));
  const timedPartial = await api.queryHome(credentials, '1234567');
  assert.equal(timedPartial.home.residentPets[0].predictedEggAt, eggAt, 'overview retains egg times when details are denied');

  const eggOverview = { home_info: { home_pets: ['a', 'b', 'c', 'd', 'e', 'f'].map((gid) => ({
    have_egg: true, predicted_egg_time: eggAt / 1000,
    home_pet_info: { pet_cfg_id: 1, pet_gid: gid, furniture_guid: `furniture-${gid}` },
  })) } };
  const eggDetails = { npc_pets: ['f', 'e', 'd', 'c', 'b', 'a'].map((gid) => ({
    pet_gid: gid, furniture_guid: `furniture-${gid}`,
    npc_pet: { pet: { name: '同种精灵', base_conf_id: 1 } },
  })) };
  const eggResponse = { eggs: [
    { pet_gid: 'b', have_egg: false, predicted_egg_time: eggAt / 1000 },
    { pet_gid: 'a', have_egg: true, predicted_egg_time: 0 },
    { furniture_guid: 'furniture-c', have_egg: false, predicted_egg_time: 0 },
    { pet_gid: 'd', have_egg: false },
    { pet_cfg_id: 1, have_egg: false, predicted_egg_time: 0 },
    { pet_gid: 'wrong-pet', furniture_guid: 'furniture-f', have_egg: false, predicted_egg_time: 0 },
  ] };
  ({ api, requests } = client(({ path }) => okEgg(path.endsWith('/home/info') ? eggOverview
    : path.endsWith('/home/eggs') ? eggResponse : path.endsWith('/profile') ? petProfile : eggDetails)));
  function okEgg(data) { return { status: 200, body: { code: 0, data } }; }
  const independentEggs = await api.queryHome(credentials, '1234567');
  assert.equal(independentEggs.eggsSource, 'eggs');
  assert.equal(independentEggs.eggsError, undefined);
  assert.deepEqual(Array.from(independentEggs.home.residentPets, (pet) => pet.eggStatus), ['available', 'laying', 'none', 'none', undefined, undefined]);
  assert.deepEqual(Array.from(independentEggs.pets, (pet) => pet.haveEgg), [true, true, false, false, false, true], 'authoritative egg records override summaries without a species join or conflicting furniture match');
  assert.equal(independentEggs.pets[3].predictedEggAt, undefined, 'no-egg state must clear stale summary time');
  assert.equal(api.homeEggStatusText(independentEggs.pets[3]).label, '没有蛋');
  assert.equal(api.homeEggStatusText(independentEggs.pets[4], eggAt - 60000).label, '正在生蛋');
  assert.equal(JSON.parse(requests[1].options.body).uid, '1234567');
  ({ api } = client(({ path }) => path.endsWith('/home/eggs')
    ? { status: 503, body: { message: '蛋状态暂时不可用' } }
    : okEgg(path.endsWith('/home/info') ? eggOverview : path.endsWith('/profile') ? petProfile : eggDetails)));
  const eggsFallback = await api.queryHome(credentials, '1234567');
  assert.equal(eggsFallback.eggsSource, 'summary');
  assert.match(eggsFallback.eggsError, /蛋状态暂时不可用/);
  assert.equal(eggsFallback.pets[0].haveEgg, true);
  ({ api } = client(({ path }) => path.endsWith('/pet/data')
    ? { status: 403, body: { message: '个体暂时不可访问' } }
    : okEgg(path.endsWith('/home/info') ? eggOverview : eggResponse)));
  const eggsOnly = await api.queryHome(credentials, '1234567');
  assert.equal(eggsOnly.pets.length, 0);
  assert.equal(eggsOnly.home.residentPets[2].eggStatus, 'none', 'egg states remain visible when individual details fail');
  ({ api } = client(({ path }) => okEgg(path.endsWith('/home/info') ? eggOverview
    : path.endsWith('/home/eggs') ? { eggs: [] } : path.endsWith('/profile') ? petProfile : eggDetails)));
  const emptyEggs = await api.queryHome(credentials, '1234567');
  assert.equal(emptyEggs.home.residentPets[0].haveEgg, true, 'an empty egg list alone cannot prove all residents have no eggs');

  const completeHome = { home_info: { home_pets: [
    { have_egg: true, home_pet_info: { pet_cfg_id: 1, pet_gid: 'a' } },
    { have_egg: true, predicted_egg_time: eggAt / 1000, home_pet_info: { pet_cfg_id: 1, pet_gid: 'b' } },
  ] } };
  const withSnapshot = (snapshot) => client(({ path }) => okEgg(path.endsWith('/home/info') ? completeHome
    : path.endsWith('/home/eggs') ? snapshot : path.endsWith('/profile') ? petProfile : eggDetails));
  ({ api } = withSnapshot({ egg_count: 0, eggs: [], scene_complete: true, scope: 'initial_home_scene' }));
  const completeEmpty = await api.queryHome(credentials, '1234567');
  assert.equal(completeEmpty.eggCount, 0);
  assert.deepEqual(Array.from(completeEmpty.home.residentPets, (pet) => pet.eggStatus), ['none', 'laying'], 'a verified complete scene clears stale ready flags but keeps laying predictions');
  assert.equal(completeEmpty.eggsNotice, undefined);
  ({ api } = withSnapshot({ egg_count: 1, eggs: [{ pet_gid: 'a' }], scene_complete: true }));
  const existingSceneEgg = await api.queryHome(credentials, '1234567');
  assert.equal(existingSceneEgg.home.residentPets[0].eggStatus, 'available', 'a scene egg confirms availability without have_egg');
  assert.equal(existingSceneEgg.home.residentPets[1].eggStatus, 'laying');
  ({ api } = withSnapshot({ egg_count: 1, eggs: [{ egg_id: 'unidentified' }], scene_complete: true }));
  const unassociatedSceneEgg = await api.queryHome(credentials, '1234567');
  assert.equal(unassociatedSceneEgg.home.residentPets[0].haveEgg, true, 'unassociated eggs must not wrongly clear resident ready flags');
  assert.match(unassociatedSceneEgg.eggsNotice, /未关联/);

  const entry = (gid, fields) => ({ pet_gid: gid, npc_pet: { pet: { name: '测试精灵', base_conf_id: 1, ...fields } } });
  const imageVariants = { npc_pets: [
    entry('shiny-type', { mutation_type: 1 }),
    entry('shiny-glass', { mutation_type: 9 }),
    entry('shiny-label', { mutation_name: '异色' }),
    entry('glass', { mutation_type: 8 }),
    entry('normal', { mutation_type: 0 }),
  ] };
  const normalIcon = 'https://wegame.shallow.ink/api/v1/resources/wiki/assets/pets/3001/icon.png';
  ({ api } = client(({ path }) => ({ status: 200, body: { code: 0, data: path.endsWith('/home/info') ? home
    : path.endsWith('/profile') ? { ...petProfile, icon: normalIcon, has_shiny: true } : imageVariants } })));
  const imageResult = await api.queryHome(credentials, '1234567');
  assert.deepEqual(Array.from(imageResult.pets, (pet) => pet.isShiny), [true, true, true, false, false], 'individual mutation, not species eligibility, selects the shiny icon');
  for (const pet of imageResult.pets.slice(0, 3)) {
    assert.equal(pet.image, 'https://game.gtimg.cn/images/rocom/rocodata/jingling/3001/icon_yise.png');
    assert.equal(pet.fallbackImage, normalIcon, 'shiny avatars keep a normal icon fallback');
  }
  assert.equal(imageResult.pets[1].variant, '异色炫彩');
  assert.equal(imageResult.pets[3].image, normalIcon, 'glass-only mutation uses the normal appearance');
  assert.equal(imageResult.pets[4].image, normalIcon);
  const overviewIcons = { home_info: { home_pets: [
    { home_pet_info: { pet_cfg_id: 1 }, display_info: { mutation_type: 1 } },
    { home_pet_info: { pet_cfg_id: 2 }, display_info: { mutation_name: '异色炫彩' } },
    { home_pet_info: { pet_cfg_id: 3 }, display_info: { mutation_type: 8 } },
  ] } };
  ({ api } = client(({ path }) => path.endsWith('/home/info') ? { status: 200, body: { code: 0, data: overviewIcons } }
    : { status: 403, body: { message: '个体暂时不可访问' } }));
  const overviewResult = await api.queryHome(credentials, '1234567');
  assert.equal(overviewResult.home.residentPets[0].image, 'https://game.gtimg.cn/images/rocom/rocodata/jingling/3001/icon_yise.png');
  assert.equal(overviewResult.home.residentPets[1].image, 'https://game.gtimg.cn/images/rocom/rocodata/jingling/3002/icon_yise.png');
  assert.equal(overviewResult.home.residentPets[2].image, 'https://game.gtimg.cn/images/rocom/rocodata/jingling/3003/icon.png', 'overview icons work when individual data is unavailable');

  const ok = (data) => ({ status: 200, body: { code: 0, data } });
  const boundaryPets = { npc_pets: [
    entry('large', { height: 198, weight: 1980, voice: 96, attribute_info: {
      hp: { talent: 0, base_value: 170, total_race: 65 },
      attack: { talent: 9, base_value: 128 },
      special_attack: { talent: '8' }, defense: { talent: 10 },
    } }),
    entry('small', { height: 102, weight: 1020, voice: -96 }),
    entry('one-high', { height: 198, weight: 1970, voice: 95 }),
    entry('below-line', { height: 198, weight: 1979.99, voice: -95 }),
    entry('missing-height', { weight: 1020, voice: 0 }),
    entry('missing-weight', { height: 102, voice: 101 }),
    entry('all-missing', { height: null, weight: '', voice: ' ', attribute_info: { hp: { base_value: 200, total_race: 100 } } }),
  ] };
  ({ api, requests } = client(({ path }) => ok(path.endsWith('/home/info') ? home : path.endsWith('/profile') ? petProfile : boundaryPets)));
  const boundaries = await api.queryHome(credentials, '1234567');
  const [large, small, oneHigh, belowLine, missingHeight, missingWeight, missingAll] = boundaries.pets;
  assert.deepEqual(Array.from(large.medals), ['大块头', '婉转声']);
  assert.equal(large.heightPercent, 98);
  assert.equal(large.weightPercent, 98);
  assert.equal(large.voicePercent, 98);
  assert.deepEqual(Array.from(large.attributePoints), ['物攻+9', '魔攻+8', '物防+10']);
  assert.deepEqual(Array.from(small.medals), ['小不点', '粗嗓门']);
  assert.equal(small.voicePercent, 2);
  assert.equal(small.heightPercent, 2);
  assert.deepEqual(Array.from(oneHigh.medals), [], 'both height and weight must meet the threshold');
  assert.deepEqual(Array.from(belowLine.medals), [], 'rounding a displayed percentage must not award a medal');
  assert.ok(belowLine.weightPercent < 98);
  assert.equal(missingHeight.sizeMedalKnown, false);
  assert.equal(missingHeight.voicePercent, 50, 'zero voice is a known value');
  assert.equal(missingWeight.sizeMedalKnown, false);
  assert.equal(missingWeight.voiceMedalKnown, false, 'out-of-range voice cannot produce a medal');
  assert.equal(missingAll.heightCm, undefined);
  assert.equal(missingAll.weightKg, undefined);
  assert.equal(missingAll.voiceDb, undefined);
  assert.equal(missingAll.attributePoints, undefined, 'panel stats and race values are not individual bonuses');
  assert.equal(requests.filter((r) => r.path.endsWith('/profile')).length, 1, 'copies of a species share only the public reference request');
  await api.queryHome(credentials, '1234567');
  assert.equal(requests.filter((r) => r.path.endsWith('/profile')).length, 1, 'refreshing individuals should reuse the species reference');

  ({ api } = client(({ path }) => path.endsWith('/profile') ? { status: 502, body: { message: '图鉴暂时不可用' } }
    : ok(path.endsWith('/home/info') ? home : { npc_pets: [entry('no-wiki', { height: 198, weight: 1980, voice: -100, attribute_info: { speed: { talent: 7 } } })] })));
  const unavailableWiki = await api.queryHome(credentials, '1234567');
  assert.deepEqual(Array.from(unavailableWiki.pets[0].medals), ['粗嗓门']);
  assert.equal(unavailableWiki.pets[0].sizeMedalKnown, false);
  assert.equal(unavailableWiki.pets[0].eggGroups, undefined);
  assert.deepEqual(Array.from(unavailableWiki.pets[0].attributePoints), ['速度+7']);
  assert.equal(unavailableWiki.detailsError, '', 'reference failure must preserve individual data');

  ({ api, requests } = client(({ path }) => ok(path.endsWith('/home/info') ? home
    : path.endsWith('/profile') ? { ...petProfile, pet_id: 3010 }
      : { npc_pets: [entry('evolved', { base_conf_id: 10, catch_base_id: 1, height: 198, weight: 1980, voice: 100 })] })));
  const evolved = await api.queryHome(credentials, '1234567');
  assert.ok(requests.some((r) => r.path.endsWith('/3010/profile')), 'use current form, not the originally caught form');
  assert.deepEqual(Array.from(evolved.pets[0].medals), ['大块头', '婉转声']);

  ({ api } = client(({ path }) => ok(path.endsWith('/home/info') ? home
    : path.endsWith('/profile') ? { ...petProfile, pet_id: 3002 }
      : { npc_pets: [entry('wrong-form', { height: 198, weight: 1980, voice: 99 })] })));
  const wrongForm = await api.queryHome(credentials, '1234567');
  assert.equal(wrongForm.pets[0].sizeMedalKnown, false, 'a mismatched form must not determine a size medal');
  assert.deepEqual(Array.from(wrongForm.pets[0].medals), ['婉转声']);

  ({ api } = client(({ path }) => ok(path.endsWith('/home/info') ? home
    : path.endsWith('/profile') ? { body_size: { height: { min_m: 1, max_m: 2 }, weight: { min_kg: 1, max_kg: 2 } } }
      : { npc_pets: [entry('meter-kilogram', { height: 198, weight: 1980 })] })));
  const alternateUnits = await api.queryHome(credentials, '1234567');
  assert.deepEqual(Array.from(alternateUnits.pets[0].medals), ['大块头']);

  ({ api } = client(({ path }) => ok(path.endsWith('/home/info') ? home : { player_info: { online: false }, npc_pets: [] })));
  const offline = await api.queryHome(credentials, '1234567');
  assert.match(offline.detailsError, /离线.*上线后刷新/);
  console.log('PASS: UID queries work without a game token, parse nested pet details and retain the home overview when details are denied.');
  console.log('PASS: home medals use both dimensions and current form, preserve raw thresholds, cache reference data and show unknown for missing data; talent bonuses remain individual.');
})().catch((error) => { console.error(error); process.exitCode = 1; });
