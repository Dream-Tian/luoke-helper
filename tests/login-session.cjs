const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');

const source = ts.transpileModule(fs.readFileSync(`${__dirname}/../src/context/AppContext.tsx`, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.React, esModuleInterop: true },
}).outputText;

function app(storage, options = {}) {
  const slots = [];
  const intervals = new Map();
  let position = 0;
  let dirty = false;
  let effects = [];
  const same = (left, right) => left && right && left.length === right.length && left.every((value, index) => Object.is(value, right[index]));
  const react = {
    createContext: (value) => ({ value, Provider: {} }),
    useContext: (context) => context.value,
    createElement: (type, props, ...children) => {
      for (const context of contexts) if (type === context.Provider) context.value = props.value;
      return { type, props, children };
    },
    useRef: (value) => slots[position++] ||= { current: value },
    useState: (initial) => {
      const index = position++;
      if (!slots[index]) slots[index] = { value: initial };
      return [slots[index].value, (value) => {
        const next = typeof value === 'function' ? value(slots[index].value) : value;
        if (!Object.is(next, slots[index].value)) { slots[index].value = next; dirty = true; }
      }];
    },
    useMemo: (factory, deps) => {
      const index = position++;
      if (!same(slots[index]?.deps, deps)) slots[index] = { deps, value: factory() };
      return slots[index].value;
    },
    useCallback: (callback, deps) => react.useMemo(() => callback, deps),
    useEffect: (effect, deps) => {
      const index = position++;
      if (!same(slots[index]?.deps, deps)) effects.push(() => {
        slots[index]?.cleanup?.();
        slots[index] = { deps, cleanup: effect() };
      });
    },
  };
  const contexts = [];
  const createContext = react.createContext;
  react.createContext = (value) => { const context = createContext(value); contexts.push(context); return context; };
  let currentUid = storage.get('rocom.bound-uid') || '';
  const requests = [];
  const secureStore = {
    getItemAsync: async (key) => storage.get(key) || null,
    setItemAsync: async (key, value) => { if (options.beforeWrite) await options.beforeWrite(key, value); storage.set(key, value); },
    deleteItemAsync: async (key) => { if (options.deleteFails) throw new Error('storage unavailable'); storage.delete(key); },
  };
  const api = new Proxy({
    bindGameUid: async (_, uid) => { requests.push({ kind: 'bindUid', uid }); },
    queryHome: async (auth, uid) => { requests.push({ kind: 'home', auth, uid }); return options.queryHome ? options.queryHome(uid) : { uid, home: { residentPets: [] }, pets: [] }; },
    startLogin: async (_auth, provider) => { if (options.startLogin) return options.startLogin(provider); if (options.loginFails) throw new Error('network unavailable'); return { qr: 'test-qr', frameworkToken: 'new-token' }; },
    pollLogin: async (_, provider, token) => { requests.push({ kind: 'poll', token }); return options.pollLogin ? options.pollLogin(token) : 'done'; },
    bindLoginSession: async (auth, token) => { requests.push({ kind: 'bind', auth, token }); if (options.bind) await options.bind(token); },
    queryPlayerProfile: async (auth, uid) => { requests.push({ kind: 'profile', auth }); return { uid, fetchedAt: Date.now() }; },
  }, { get: (target, key) => target[key] || (async () => ({})) });
  const module = { exports: {} };
  vm.runInNewContext(source, {
    module, exports: module.exports, Map, Date, Error,
    require: (name) => name === 'react' ? react : name === 'expo-secure-store' ? secureStore
      : name === 'expo-crypto' ? { randomUUID: () => 'test-uuid' }
        : name.endsWith('/hooks/useLocalProfile') ? { useLocalProfile: () => ({ uid: currentUid }) }
        : name.endsWith('/hooks/useMerchant') ? { useMerchant: () => ({ merchant: null, merchantBusy: false, merchantError: '', refreshMerchant: async () => {} }) }
        : name.endsWith('private-config.json') ? { apiKey: 'test-key' } : api,
    setTimeout: () => 1, clearTimeout: () => {},
    setInterval: (callback) => { const id = intervals.size + 1; intervals.set(id, callback); return id; },
    clearInterval: (id) => intervals.delete(id),
  });
  const flush = async () => {
    for (let iteration = 0; iteration < 15; iteration++) {
      await new Promise((resolve) => setImmediate(resolve));
      if (dirty) render();
    }
  };
  const render = () => {
    position = 0;
    dirty = false;
    effects = [];
    module.exports.AppProvider({ children: null });
    effects.forEach((effect) => effect());
  };
  render();
  return {
    flush, requests,
    select: uid => { currentUid = uid; render(); },
    account: () => module.exports.useAccount(),
    home: () => module.exports.useHomeData(),
    poll: async () => { for (const callback of [...intervals.values()]) await callback(); await flush(); },
    stop: () => slots.forEach((slot) => slot?.cleanup?.()),
  };
}

(async () => {
  const storage = new Map([['rocom.bound-uid', '5013243'], ['rocom.user-identifier', 'test-device']]);
  let instance = app(storage);
  await instance.flush();
  assert.equal(instance.account().loggedIn, false);
  await instance.account().beginLogin('qq');
  await instance.flush();
  await instance.poll();
  assert.equal(instance.account().loggedIn, true);
  assert.equal(instance.account().qrModalVisible, false);
  assert.equal(storage.get('rocom.framework-token'), 'new-token');
  assert.ok(instance.requests.some((request) => request.kind === 'bind' && request.token === 'new-token'));
  instance.stop();

  instance = app(storage, { loginFails: true });
  await instance.flush();
  assert.equal(instance.account().loggedIn, true, 'app restart must restore login');
  assert.ok(!instance.requests.some(request => request.kind === 'profile'), 'restoring login must not trigger a paid profile lookup');
  await instance.account().beginLogin('wechat');
  await instance.flush();
  instance.account().closeQrModal();
  await instance.flush();
  assert.equal(instance.account().loggedIn, true, 'failed or canceled login must preserve existing session');
  assert.equal(storage.get('rocom.framework-token'), 'new-token');
  await instance.account().logout();
  await instance.flush();
  assert.equal(instance.account().loggedIn, false);
  assert.equal(storage.has('rocom.framework-token'), false);
  instance.stop();

  instance = app(storage);
  await instance.flush();
  assert.equal(instance.account().loggedIn, false, 'explicit logout must survive app restart');
  instance.stop();

  storage.set('rocom.framework-token', 'existing-token');
  instance = app(storage, { deleteFails: true });
  await instance.flush();
  await instance.account().logout();
  await instance.flush();
  assert.equal(instance.account().loggedIn, true);
  assert.match(instance.account().authMessage, /退出登录未完成/);
  instance.stop();
  let finishHome;
  const homeStorage = new Map([['rocom.bound-uid', '5013243'], ['rocom.user-identifier', 'test-device']]);
  instance = app(homeStorage, { queryHome: (uid) => new Promise((resolve) => { finishHome = () => resolve({ uid, home: { residentPets: [] }, pets: [{ name: uid }] }); }) });
  await instance.flush();
  const pendingHome = instance.home().queryHomeData();
  await instance.flush();
  assert.equal(instance.requests.find((request) => request.kind === 'home').uid, '5013243', 'home uses the shared bound UID');
  instance.select('7654321');
  await instance.flush();
  finishHome();
  await pendingHome;
  await instance.flush();
  assert.equal(instance.home().uid, '7654321');
  assert.equal(instance.home().homeResult, null, 'old account result must not appear after rebinding');
  const nextHome = instance.home().queryHomeData();
  await instance.flush();
  assert.equal(instance.requests.filter((request) => request.kind === 'home').at(-1).uid, '7654321');
  assert.deepEqual(instance.requests.filter(r => r.kind === 'bindUid').map(r => r.uid), ['5013243', '7654321']);
  instance.select('');
  await instance.flush();
  finishHome();
  await nextHome;
  await instance.flush();
  assert.equal(instance.home().homeResult, null, 'removing the last account must discard pending results');
  assert.equal(instance.home().homeBusy, false);
  instance.stop();
  await require('./login-and-collection-races.cjs')(app);
  console.log('PASS: home queries use the bound UID and discard requests after account changes.');
  console.log('PASS: login is saved after binding, restored on restart, preserved after canceled login, and cleared by explicit logout.');
})().catch((error) => { console.error(error); process.exitCode = 1; });
