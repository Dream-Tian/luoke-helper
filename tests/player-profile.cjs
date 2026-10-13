const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
const credentials = { apiKey: 'test-key', userIdentifier: 'test-device' };
const card = { online: true, player_card_brief_info: {
  card_handbook_collect_num: 100,
  card_pet_info: { collected_shining_pet_count: 25, collected_glass_pet_count: 10 },
} };
const search = { player_info: { name: '测试玩家', level: 30, world_level: 4, online: true } };
const ok = (data) => ({ status: 200, body: { code: 0, data } });

function client(handler) {
  const module = { exports: {} };
  const requests = [];
  const source = ts.transpileModule(fs.readFileSync(`${__dirname}/../src/rocom.ts`, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
  }).outputText;
  vm.runInNewContext(source, {
    module, exports: module.exports, require: (name) => { if (name === './reference-cache') return require('./helpers/load-source.cjs')()('reference-cache'); if (name === './glass') { const glassSource = ts.transpileModule(fs.readFileSync(`${__dirname}/../src/glass.ts`, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true } }).outputText; const glassModule = { exports: {} }; vm.runInNewContext(glassSource, { module: glassModule, exports: glassModule.exports, require: () => JSON.parse(fs.readFileSync(`${__dirname}/../src/data/glass-catalog.json`, 'utf8')) }); return glassModule.exports; } return require('./helpers/load-source.cjs')()(name); }, URL, AbortController,
    setTimeout: (callback, ms) => setTimeout(callback, ms === 5000 ? 0 : ms), clearTimeout,
    fetch: async (url, options) => {
      const request = { path: new URL(url).pathname, options };
      requests.push(request);
      const reply = handler(request);
      return { ok: reply.status < 400, status: reply.status, text: async () => JSON.stringify(reply.body) };
    },
  });
  return { api: module.exports, requests };
}

(async () => {
  let { api, requests } = client(({ path }) => ok(path.endsWith('/card') ? card : search));
  let result = await api.queryPlayerProfile(credentials, '1234567');
  assert.equal(result.name, '测试玩家');
  assert.equal(result.level, 30);
  assert.equal(result.worldLevel, 4);
  assert.equal(result.online, true);
  assert.equal(result.handbookCount, 100);
  assert.equal(result.shiningCount, 25);
  assert.equal(result.glassCount, 10);
  assert.equal(result.petTotal, undefined, 'collection counters must not be presented as total pet inventory');
  assert.equal(requests.length, 2);
  for (const request of requests) {
    assert.equal(JSON.parse(request.options.body).uid, '1234567');
    assert.equal(request.options.headers['X-Framework-Token'], undefined);
  }
  assert.equal(JSON.parse(requests.find((r) => r.path.endsWith('/card')).options.body).source, 'friend');

  ({ api } = client(({ path }) => ok(path.endsWith('/card') ? { player_card_brief_info: {
    card_handbook_collect_num: null,
    card_pet_info: { collected_shining_pet_count: 0, collected_glass_pet_count: -1 },
  } } : { player_info: { name: '零统计', card_handbook_collect_num: '0' } })));
  result = await api.queryPlayerProfile(credentials, '1234567');
  assert.equal(result.handbookCount, 0);
  assert.equal(result.shiningCount, 0);
  assert.equal(result.glassCount, undefined, 'invalid or absent stats must stay unknown');

  ({ api } = client(({ path }) => path.endsWith('/card')
    ? { status: 503, body: { message: '名片暂时不可用' } }
    : ok({ player_info: { ...search.player_info, card_handbook_collect_num: 80 } })));
  result = await api.queryPlayerProfile(credentials, '1234567');
  assert.equal(result.name, '测试玩家');
  assert.equal(result.handbookCount, 80);
  assert.equal(result.shiningCount, undefined);
  assert.match(result.notice, /部分收集统计/);

  ({ api } = client(({ path }) => path.endsWith('/search')
    ? { status: 503, body: { message: '玩家信息暂时不可用' } } : ok(card)));
  result = await api.queryPlayerProfile(credentials, '1234567');
  assert.equal(result.shiningCount, 25);
  assert.equal(result.online, true);
  assert.match(result.notice, /昵称和等级/);

  ({ api } = client(() => ({ status: 403, body: { message: '没有权限' } })));
  await assert.rejects(api.queryPlayerProfile(credentials, '1234567'), /没有权限/);

  ({ api, requests } = client(({ path }) => path.endsWith('/card')
    ? { status: 202, body: { code: 0, data: { task_id: 'test-task', status: 'queued' } } }
    : path.endsWith('/test-task') ? ok({ status: 'completed', result: card }) : ok(search)));
  result = await api.queryPlayerProfile(credentials, '1234567');
  assert.equal(result.shiningCount, 25);
  assert.ok(requests.some((r) => r.options.method === 'GET' && r.path.endsWith('/test-task')));

  ({ api, requests } = client(() => ok({ binding: { id: 'test-binding' } })));
  await api.bindLoginSession(credentials, 'test-token');
  assert.equal(requests[0].path, '/api/v1/user/bindings');
  assert.equal(requests[0].options.headers['X-API-Key'], credentials.apiKey);
  assert.equal(requests[0].options.headers['X-User-Identifier'], credentials.userIdentifier);
  assert.equal(JSON.parse(requests[0].options.body).framework_token, 'test-token');
  ({ api } = client(() => ok({})));
  await assert.rejects(api.bindLoginSession(credentials, 'test-token'), /绑定尚未完成/);

  ({ api, requests } = client(() => ok({ pets: [{ pet_base_id: 1, pet_name: '背包精灵' }] })));
  await assert.rejects(api.queryCollectionPets({ ...credentials, frameworkToken: 'test-token' }, 'missing'), /无法准确查询未收集/);
  assert.equal(requests.length, 0, 'inventory must not be used as the unlocked handbook list');
  console.log('PASS: UID profile statistics preserve zero and missing values, support queued and partial responses, and require no game login token.');
})().catch((error) => { console.error(error); process.exitCode = 1; });
