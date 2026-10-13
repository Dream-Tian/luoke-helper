const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');

const source = ts.transpileModule(fs.readFileSync(`${__dirname}/../src/rocom.ts`, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
}).outputText;
const credentials = { apiKey: 'test-key', userIdentifier: 'test-device' };
// Match the fixture capture day so future/expired labels do not change with the clock.
class FixtureDate extends Date {
  static now() { return Date.parse('2026-10-10T12:00:00Z'); }
}
function client(handler) {
  const module = { exports: {} };
  const requests = [];
  vm.runInNewContext(source, {
    module, exports: module.exports,
    require: (name) => { if (name === './reference-cache') return require('./helpers/load-source.cjs')()('reference-cache'); if (name === './glass') { const glassSource = ts.transpileModule(fs.readFileSync(`${__dirname}/../src/glass.ts`, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true } }).outputText; const glassModule = { exports: {} }; vm.runInNewContext(glassSource, { module: glassModule, exports: glassModule.exports, require: () => JSON.parse(fs.readFileSync(`${__dirname}/../src/data/glass-catalog.json`, 'utf8')) }); return glassModule.exports; } return require('./helpers/load-source.cjs')()(name); }, URL, AbortController, Date: FixtureDate,
    setTimeout: (callback, delay) => delay === 5000 ? setTimeout(callback, 0) : setTimeout(callback, delay), clearTimeout,
    fetch: async (url, options) => {
      const request = { path: new URL(url).pathname, options };
      requests.push(request);
      const reply = await handler(request);
      return { ok: reply.status < 400, status: reply.status, text: async () => JSON.stringify(reply.body) };
    },
  });
  return { api: module.exports, requests };
}
const ok = (data) => ({ status: 200, body: { code: 0, data } });

(async () => {
  // Synthetic positive payloads exercise both structured and labelled-row compatibility.
  const structured = { world_info: {
    ret_info: { ret_code: 0 },
    flower_seed_npcs: [{ npc_id: 10, npc_name: '测试花种 NPC', seed_name: '测试花种', map_name: '测试地图', pos: { x: 0, y: 12, z: 3 } }],
    world_bosses: [{ boss_id: 20, name: '测试世界首领', level: 0, is_defeated: false, remaining_count: 0 }],
    legend_bosses: [],
  } };
  let { api, requests } = client(() => ok(structured));
  const result = await api.queryWorldInfo(credentials, '1234567');
  assert.equal(result.uid, '1234567');
  assert.equal(result.sections[0].entries[0].name, '测试花种 NPC');
  assert.equal(result.sections[0].entries[0].facts.find((fact) => fact.label === '坐标').value, 'X 0 · Y 12 · Z 3');
  assert.equal(result.sections[1].entries[0].facts.find((fact) => fact.label === '等级'), undefined, 'zero protocol level is unavailable, not a Lv.0 boss');
  assert.equal(result.sections[1].entries[0].facts.find((fact) => fact.label === '剩余次数').value, '0');
  assert.equal(result.sections[1].entries[0].status, '尚未击败');
  assert.equal(result.sections[2].entries.length, 0);
  assert.equal(requests[0].path, '/api/v1/games/rocom/ingame/player/world-info');
  assert.equal(JSON.parse(requests[0].options.body).uid, '1234567');
  assert.equal(requests[0].options.headers['X-Framework-Token'], undefined);

  const rows = { rows: [
    { field: 'ret_info.ret_code', label: '返回码', value: '0', level: 1 },
    { field: 'flower_seed_npc_list', label: '花种 NPC', value: '(32B)', level: 0 },
    { field: 'flower_seed_npc_list[0].name', label: '名称', value: '甲', level: 2 },
    { field: 'flower_seed_npc_list[0].seed_name', label: '花种', value: '种子甲', level: 2 },
    { field: 'flower_seed_npc_list[1].name', label: '名称', value: '乙', level: 2 },
    { field: 'flower_seed_npc_list[1].seed_name', label: '花种', value: '种子乙', level: 2 },
    { field: 'world_boss_list', label: '世界首领', value: '(24B)', level: 0 },
    { field: 'world_boss_list[0].name', label: '名称', value: '首领甲', level: 2 },
    { field: 'world_boss_list[0].remaining_count', label: '剩余次数', value: '0', level: 2 },
    { field: 'legend_boss_list', label: '传说 BOSS', value: '[]', level: 0 },
  ] };
  ({ api } = client(() => ok(rows)));
  const labelled = await api.queryWorldInfo(credentials, '1234567');
  assert.deepEqual(Array.from(labelled.sections[0].entries, (entry) => entry.name), ['甲', '乙']);
  assert.equal(labelled.sections[1].entries[0].facts[0].value, '0');
  assert.equal(labelled.sections[2].entries.length, 0);
  assert.equal(labelled.sections[0].entries[0].facts.some((fact) => fact.value === '(32B)'), false);

  ({ api } = client(({ path }) => path.endsWith('/profile')
    ? ok({ pet_id: 3182, name: '龙息帕尔', icon: 'https://example.com/3182.png' })
    : ok({ legendary_npcs: { boss_npcs: [{ npc_cfg_id: 58003 }, { npc_cfg_id: 99999 }] } })));
  const structuredLegend = await api.queryWorldInfo(credentials, '1234567');
  assert.equal(structuredLegend.sections[2].entries[0].name, '龙息帕尔');
  assert.equal(structuredLegend.sections[2].entries[1].nameKnown, false, 'unknown NPC configs must not inherit a legend by list order');
  assert.equal(structuredLegend.sections[2].entries[1].petId, undefined);

  ({ api } = client(() => ok({ world_bosses: [] })));
  const partial = await api.queryWorldInfo(credentials, '1234567');
  assert.equal(partial.sections[0].entries, undefined, 'missing is distinct from empty');
  assert.equal(partial.sections[1].entries.length, 0);
  assert.equal(partial.sections[2].entries, undefined);

  // Sanitized shape observed from the live world-info endpoint: outer success, inner game failure.
  ({ api } = client(() => ok({ rows: [
    { field: 'ret_info', label: '返回码', level: 0, value: '(3B)' },
    { field: 'ret_info.ret_code', label: '返回码', level: 1, value: '2004' },
  ] })));
  await assert.rejects(api.queryWorldInfo(credentials, '1234567'), /2004/);
  ({ api } = client(() => ok({ world_info: { ret_info: { ret_code: 2004 }, world_bosses: [] } })));
  await assert.rejects(api.queryWorldInfo(credentials, '1234567'), /2004/);
  ({ api } = client(() => ok({ rows: [] })));
  await assert.rejects(api.queryWorldInfo(credentials, '1234567'), /暂未返回/);
  ({ api } = client(() => ({ status: 403, body: { message: '世界信息暂不可访问' } })));
  await assert.rejects(api.queryWorldInfo(credentials, '1234567'), /世界信息暂不可访问/);

  ({ api, requests } = client(({ path }) => path.endsWith('/world-info')
    ? { status: 202, body: { code: 0, data: { status: 'queued', task_id: 'world-test' } } }
    : ok({ status: 'completed', result: structured })));
  const queued = await api.queryWorldInfo(credentials, '1234567');
  assert.equal(queued.sections[0].entries[0].name, '测试花种 NPC');
  assert.equal(requests[1].path, '/api/v1/games/rocom/ingame/tasks/world-test');
  const observed = JSON.parse(fs.readFileSync(`${__dirname}/fixtures/world-info-rows.json`, 'utf8'));
  const names = { '3035': '魔草巫灵', '3439': '梦悠悠', '4020': '千棘海针', '3182': '龙息帕尔', '3397': '圣羽翼王', '3763': '银月狼王' };
  ({ api, requests } = client(({ path }) => {
    const id = path.match(/pets\/(\d+)\/profile$/)?.[1];
    return ok(id ? { pet_id: Number(id), name: names[id] || `测试图鉴精灵 ${id}`, icon: `https://example.com/${id}.png` } : observed);
  }));
  const readable = await api.queryWorldInfo(credentials, '1234567');
  assert.deepEqual(Array.from(readable.sections, (section) => section.entries?.length), [23, 21, 3], 'repeated list descriptors must not create phantom cards');
  const mappingEvidence = JSON.parse(fs.readFileSync(`${__dirname}/fixtures/legendary-npc-mapping.json`, 'utf8'));
  for (const entry of readable.sections[2].entries) {
    assert.equal(entry.nameKnown, true);
    assert.equal(entry.image, `https://example.com/${entry.petId}.png`);
    assert.ok(mappingEvidence.entries.some((evidence) => evidence.pet_base_id === Number(entry.petId) && evidence.name === entry.name));
  }
  const flower = readable.sections[0].entries[0];
  assert.equal(flower.name, '魔草巫灵');
  assert.equal(flower.star, 5);
  assert.equal(flower.image, 'https://example.com/3035.png');
  assert.equal(flower.facts.find((fact) => fact.label === '到期时间').value, '10月11日 04:00');
  assert.equal(flower.facts.find((fact) => fact.label === '花种选择').value, '尚未选择');
  assert.equal(readable.sections[0].entries[1].name, '梦悠悠');
  const boss = readable.sections[1].entries[0];
  assert.equal(boss.name, '千棘海针');
  assert.equal(boss.status, '已击败', 'use the explicit defeat flag instead of guessing status enum 2');
  assert.equal(boss.facts.some((fact) => fact.label === '下次刷新'), false, 'past refresh timestamps must not claim a future refresh');
  assert.ok(boss.facts.some((fact) => fact.label === '刷新记录'));
  assert.equal(readable.sections[2].facts.find((fact) => fact.label === '可挑战次数').value, '3 次');
  assert.equal(readable.sections[2].facts.find((fact) => fact.label === '本期截止').value, '10月12日 04:00');
  assert.deepEqual(Array.from(readable.sections[2].entries, (entry) => entry.name), ['龙息帕尔', '圣羽翼王', '银月狼王']);
  assert.deepEqual(Array.from(readable.sections[2].entries, (entry) => entry.petId), ['3182', '3397', '3763']);
  assert.equal(readable.sections[2].entries[0].nameKnown, true, 'legendary NPC ids resolve through the game event configuration');
  const visible = JSON.stringify(readable.sections.map((section) => ({ facts: section.facts, entries: section.entries.map(({ name, facts, status }) => ({ name, facts, status })) })));
  assert.equal(/repeated|hex=|配置|逻辑|对象|归属ID|1791662400|fixture-/.test(visible), false, 'protocol values must not leak into the readable facts');
  assert.equal(/血量/.test(visible), false, 'blood has no verified unit and must not be presented as HP');
  const profilesBeforeRefresh = requests.filter((request) => request.path.endsWith('/profile')).length;
  assert.equal(profilesBeforeRefresh, new Set([...observed.rows.filter((row) => row.field.endsWith('.battle_petbase_id')).map((row) => row.value), '3182', '3397', '3763']).size, 'same-species references are fetched once');
  await api.queryWorldInfo(credentials, '1234567');
  assert.equal(requests.filter((request) => request.path.endsWith('/profile')).length, profilesBeforeRefresh, 'refresh reuses the public species cache');
  ({ api } = client(({ path }) => path.endsWith('/profile') ? { status: 503, body: { message: '图鉴暂时不可用' } } : ok(observed)));
  const missingNames = await api.queryWorldInfo(credentials, '1234567');
  assert.equal(missingNames.sections[0].entries.length, 23, 'name lookup failure retains world states');
  assert.equal(missingNames.sections[0].entries[0].nameKnown, false);
  console.log('PASS: observed world rows become named cards, accurate counts, stars, defeat states, readable times and section challenge counts without protocol fields.');
  console.log('PASS: world info uses the bound UID without a game token, parses structured and labelled responses, preserves missing/zero values and rejects inner game errors.');
})().catch((error) => { console.error(error); process.exitCode = 1; });
