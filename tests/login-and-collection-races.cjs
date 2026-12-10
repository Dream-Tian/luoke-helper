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
  const state = { ready: true, loggedIn: true, uid: '', kind: 'missing', collectionKind: null };
  const calls = [], routes = [];
  const react = {
    createElement: (type, props, ...children) => ({ type, props: props || {}, children: children.flat(Infinity) }),
    useEffect: cb => { cb(); }, useMemo: cb => cb(), useState: initial => [initial, () => {}],
  };
  const modules = new Proxy({}, { get: (_, prop) => String(prop) });
  const theme = { useTheme: () => ({ colors: { ink: '#FFFFFF' } }), useThemedStyles: () => ({}), radius: {}, font: {} };
  const context = {
    useHomeData: () => state, useAccount: () => ({ ...state, qrDisplay: { mode: 'code', value: 'mock-login-url' } }),
    useProfileData: () => ({ refreshProfile() {} }),
    useCollectionData: () => ({ collection: [], collectionKind: state.collectionKind, loadCollection: kind => calls.push(kind) }),
  };
  function render(file, fn) {
    const src = fs.readFileSync(path.resolve(__dirname, '../src', file), 'utf8');
    const result = ts.transpileModule(src, { compilerOptions: {
      module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.React, esModuleInterop: true,
    } });
    const module = { exports: {} };
    vm.runInNewContext(result.outputText, { exports: module.exports, module, setInterval: () => 1, clearInterval: () => {},
      require: id => id === 'react' ? react : id === 'react-native-qrcode-svg' ? 'QRCode'
        : id === 'expo-router' ? { useLocalSearchParams: () => ({ kind: state.kind }), router: { push: x => routes.push(x) } }
        : id.endsWith('AppContext') ? context : id.endsWith('/theme') ? theme : modules,
    });
    return module.exports[fn]();
  }
  function flatten(tree) {
    if (tree == null || typeof tree === 'boolean') return [];
    if (typeof tree !== 'object') return [tree];
    return [tree, ...[...tree.children || [], tree.props?.ListEmptyComponent].flatMap(flatten)];
  }
  const output = () => flatten(render('app/collection.tsx', 'default'));
  assert.ok(output().includes('未收集明细暂不可用'));
  state.kind = 'shining';
  assert.ok(output().includes('请先绑定游戏 UID'));
  state.loggedIn = false;
  assert.ok(output().includes('登录后查看收集详情'));
  assert.deepEqual(calls, []);
  state.uid = '123456'; state.loggedIn = true;
  for (const kind of ['shining', 'glass']) {
    state.kind = kind;
    assert.ok(output().some(x => x.type === 'FlatList'));
    assert.equal(calls.at(-1), kind);
  }
  state.kind = 'missing';
  const unavailable = output();
  assert.ok(unavailable.includes('未收集明细暂不可用'));
  assert.ok(!unavailable.includes('当前图鉴已经全部收集。'));
  assert.deepEqual(calls, ['shining', 'glass']);

  const mine = flatten(render('app/(tabs)/mine.tsx', 'default'));
  for (const [label, kind] of [['异色', 'shining'], ['炫彩', 'glass']]) {
    const action = mine.find(e => e.props?.accessibilityLabel === '查看' + label + '精灵');
    action.props.onPress();
    assert.equal(routes.at(-1).pathname, '/collection');
    assert.equal(routes.at(-1).params.kind, kind);
  }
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
