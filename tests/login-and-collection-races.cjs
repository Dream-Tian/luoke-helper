const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');

function deferred() {
  let resolve;
  const promise = new Promise((r) => { resolve = r; });
  return { resolve, promise };
}

function verifyScreens() {
  const state = { kind: 'handbook', profile: null, loading: true, error: '' };
  const routes = [];
  const react = {
    createElement: (type, props, ...children) => ({ type, props: props || {}, children: children.flat(Infinity) }),
    useEffect: cb => { cb(); }, useMemo: cb => cb(), useState: initial => [initial, () => {}],
  };
  const modules = new Proxy({}, { get: (_, prop) => String(prop) });
  const theme = { useTheme: () => ({ colors: { ink: '#FFFFFF' } }), useThemedStyles: () => ({}), radius: {}, font: {} };
  const context = {
    useHomeData: () => ({ ready: true, uid: '', bindUid: async () => true, homeError: '' }),
    useAccount: () => ({ loggedIn: true, qrDisplay: { mode: 'code', value: 'mock-login-url' } }),
  };
  const localProfile = {
    useLocalProfile: () => ({ profile: state.profile, uid: state.profile?.uid, loading: state.loading, error: state.error, reload: async () => {} }),
    formatProfileTime: () => '2026-12-24 15:30',
  };
  const localProfileData = require('./helpers/load-source.cjs')()('local-profile');
  function render(file, fn) {
    const src = fs.readFileSync(path.resolve(__dirname, '../src', file), 'utf8');
    const result = ts.transpileModule(src, { compilerOptions: {
      module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.React, esModuleInterop: true,
    } });
    const module = { exports: {} };
    vm.runInNewContext(result.outputText, { exports: module.exports, module, setInterval: () => 1, clearInterval: () => {},
      require: id => id === 'react' ? react : id === 'react-native-qrcode-svg' ? 'QRCode'
        : id === 'expo-router' ? { useLocalSearchParams: () => ({ kind: state.kind }), router: { push: x => routes.push(x) } }
        : id.endsWith('AppContext') ? context : id.endsWith('/theme') ? theme
        : id.endsWith('hooks/useLocalProfile') ? localProfile
        : id.endsWith('local-profile') ? localProfileData : modules,
    });
    return module.exports[fn]();
  }
  function flatten(tree) {
    if (tree == null || typeof tree === 'boolean') return [];
    if (typeof tree !== 'object') return [tree];
    return [tree, ...[...tree.children || [], tree.props?.ListEmptyComponent].flatMap(flatten)];
  }
  const output = () => flatten(render('app/collection.tsx', 'default'));
  assert.ok(output().includes('正在读取本地档案…'));
  state.loading = false;
  assert.ok(output().includes('还没有本地档案'));

  const pet = (id, name, mutation, handbookNo, level) => ({ id, name, mutation, handbookNo, level });
  state.profile = {
    uid: '5013243', name: '安然', capturedAt: 1798045770,
    handbookCount: 2, handbookNos: [1, 2], shiningCount: 1, glassCount: 1, petCount: 3,
    pets: [
      pet('3001', '喵喵', 1, '002', 60),
      pet('3004', '迪莫', 8, '001', 50),
      pet('3005', '水灵', 0, '010', 40),
    ],
  };
  const flat = () => output().find(x => x.type === 'FlatList');
  state.kind = 'handbook';
  assert.ok(flat().props.data.length >= 2, '手册按图鉴明细列出已收集编号');
  state.kind = 'missing';
  assert.ok(flat().props.data.length > 400, '未收集按本地图鉴总数补全（497 - 2 个编号）');
  state.kind = 'shining';
  assert.deepEqual(flat().props.data.map(x => x.name), ['喵喵']);
  state.kind = 'glass';
  assert.deepEqual(flat().props.data.map(x => x.name), ['迪莫']);

  state.kind = 'handbook';
  state.profile = { ...state.profile, handbookNos: undefined };
  assert.ok(output().includes('这份本地档案没有收集明细'), '缺少图鉴明细时给出说明而不是空列表');

  state.profile = { ...state.profile, handbookNos: [1, 2] };
  const mine = flatten(render('app/(tabs)/mine.tsx', 'default'));
  mine.find(e => e.props?.accessibilityLabel === 'UID 5013243，切换账号').props.onPress();
  assert.equal(routes.at(-1), '/accounts');
  assert.ok(!mine.includes('家园查询 UID'));
  assert.ok(!mine.some(e => e.props?.accessibilityLabel === '查看异色精灵'), '收集统计入口不再可点击');
  assert.ok(!mine.some(e => e.props?.accessibilityLabel === '查看已收集图鉴'), '图鉴统计入口不再可点击');
  assert.ok(!mine.some(e => typeof e === 'string' && e.includes('按持有数量统计')), '不再显示统计口径说明');
  assert.ok(!mine.some(e => typeof e === 'string' && e.includes('抓包时间')), '不再显示抓包时间');
  const qr = flatten(render('components/SettingsPanels.tsx', 'LoginQrModal')).find(x => x.type === 'QRCode');
  assert.equal(qr.props.backgroundColor, '#fff');
  assert.equal(qr.props.color, '#111111');
}

module.exports = async function verify(app) {
  const ticket = token => ({ qr: 'scheme:' + token, frameworkToken: token });
  const existing = () => new Map([['rocom.user-identifier', 'device'], ['rocom.framework-token', 'previous'], ['rocom.login-provider', 'qq']]);
  const phase = deferred(), storage = existing();
  const instance = app(storage, { startLogin: provider => provider === 'wechat' ? phase.promise : Promise.resolve(ticket('new-qq')) });
  await instance.flush();
  const old = instance.account().beginLogin('wechat');
  await instance.flush();
  assert.equal(instance.account().qrTitle, '微信扫码登录');
  instance.account().closeQrModal();
  await instance.account().beginLogin('qq');
  phase.resolve(ticket('old-wechat')); await old; await instance.flush();
  assert.equal(instance.account().qrDisplay.value, 'scheme:new-qq');
  await instance.poll();
  assert.deepEqual(instance.requests.filter(x => x.kind === 'bind').map(x => x.token), ['new-qq']);
  assert.equal(storage.get('rocom.framework-token'), 'new-qq');
  instance.stop();

  for (const hold of ['start', 'poll', 'bind', 'write']) {
    const store = existing(), entered = deferred(), release = deferred();
    const wait = () => { entered.resolve(); return release.promise; };
    const a = app(store, {
      startLogin: async () => { if (hold === 'start') await wait(); return ticket('abandoned'); },
      pollLogin: async () => { if (hold === 'poll') await wait(); return 'done'; },
      bind: async () => { if (hold === 'bind') await wait(); },
      beforeWrite: async (key, value) => {
        if (hold === 'write' && key === 'rocom.framework-token' && value === 'abandoned') await wait();
      },
    });
    await a.flush();
    const start = a.account().beginLogin('wechat');
    let pending = start;
    if (hold !== 'start') { await start; await a.flush(); pending = a.poll(); }
    await entered.promise;
    a.account().closeQrModal();
    release.resolve(); await pending; await a.flush(); await a.poll();
    assert.equal(a.account().qrModalVisible, false, hold);
    assert.equal(a.account().loggedIn, true, hold);
    assert.equal(a.account().loginProvider, 'qq', hold);
    assert.equal(store.get('rocom.framework-token'), 'previous', hold);
    assert.equal(store.get('rocom.login-provider'), 'qq', hold);
    if (hold === 'start' || hold === 'poll') assert.ok(!a.requests.some(x => x.kind === 'bind'), hold);
    a.stop();
  }
  verifyScreens();
  console.log('PASS: QR cancel/supersession, stored session rollback, dark QR contrast and collection routes/gates.');
};
