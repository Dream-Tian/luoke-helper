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
  const requests = [];
  const secureStore = {
    getItemAsync: async (key) => storage.get(key) || null,
    setItemAsync: async (key, value) => { storage.set(key, value); },
    deleteItemAsync: async (key) => { if (options.deleteFails) throw new Error('storage unavailable'); storage.delete(key); },
  };
  const api = new Proxy({
    bindGameUid: async () => ({}),
    queryHome: async (auth, uid) => { requests.push({ kind: 'home', auth, uid }); return options.queryHome ? options.queryHome(uid) : { uid, home: { residentPets: [] }, pets: [] }; },
    startLogin: async () => { if (options.loginFails) throw new Error('network unavailable'); return { qr: 'test-qr', frameworkToken: 'new-token' }; },
    pollLogin: async () => 'done',
    bindLoginSession: async (auth, token) => { requests.push({ kind: 'bind', auth, token }); },
    queryWorldInfo: async (auth, uid) => { requests.push({ kind: 'world', auth, uid }); return options.queryWorld ? options.queryWorld(uid) : { uid, fetchedAt: Date.now(), sections: [] }; },
    queryPlayerProfile: async (auth, uid) => { requests.push({ kind: 'profile', auth }); return { uid, fetchedAt: Date.now() }; },
  }, { get: (target, key) => target[key] || (async () => ({})) });
  const module = { exports: {} };
  vm.runInNewContext(source, {
    module, exports: module.exports, Map, Date, Error,
    require: (name) => name === 'react' ? react : name === 'expo-secure-store' ? secureStore
      : name === 'expo-crypto' ? { randomUUID: () => 'test-uuid' }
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
    account: () => module.exports.useAccount(),
    home: () => module.exports.useHomeData(),
    world: () => module.exports.useWorldData(),
    poll: async () => { for (const callback of intervals.values()) await callback(); await flush(); },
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
  assert.ok(instance.requests.some((request) => request.kind === 'profile' && request.auth.frameworkToken === 'new-token'));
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
  const homeStorage = new Map([['rocom.bound-uid', '5013243'], ['rocom.user-identifier', 'test-device'], ['rocom.allow-home-view', 'true']]);
  instance = app(homeStorage, { queryHome: (uid) => new Promise((resolve) => { finishHome = () => resolve({ uid, home: { residentPets: [] }, pets: [] }); }) });
  await instance.flush();
  const pendingHome = instance.home().queryHomeData();
  await instance.flush();
  assert.equal(instance.requests.find((request) => request.kind === 'home').uid, '5013243', 'home uses the shared bound UID');
  await instance.home().bindUid('7654321');
  await instance.flush();
  finishHome();
  await pendingHome;
  await instance.flush();
  assert.equal(instance.home().uid, '7654321');
  assert.equal(instance.home().homeResult, null, 'old account result must not appear after rebinding');
  const nextHome = instance.home().queryHomeData();
  await instance.flush();
  assert.equal(instance.requests.filter((request) => request.kind === 'home').at(-1).uid, '7654321');
  await instance.home().setHomeAllowed(false);
  await instance.flush();
  finishHome();
  await nextHome;
  await instance.flush();
  assert.equal(instance.home().homeResult, null, 'disabled home access must discard pending results');
  assert.equal(instance.home().homeBusy, false);
  instance.stop();
  let finishWorld;
  let worldFailure = false;
  instance = app(homeStorage, { queryWorld: (uid) => worldFailure
    ? Promise.reject(new Error('world refresh unavailable'))
    : new Promise((resolve) => { finishWorld = () => resolve({ uid, fetchedAt: Date.now(), sections: [] }); }) });
  await instance.flush();
  const pendingWorld = instance.world().refreshWorld();
  await instance.flush();
  const duplicateWorld = instance.world().refreshWorld(true);
  await instance.flush();
  assert.equal(instance.requests.filter((request) => request.kind === 'world').length, 1, 'world query deduplicates simultaneous refreshes');
  assert.equal(instance.requests.find((request) => request.kind === 'world').auth.frameworkToken, undefined);
  await instance.home().bindUid('8765432');
  await instance.flush();
  finishWorld();
  await Promise.all([pendingWorld, duplicateWorld]);
  await instance.flush();
  assert.equal(instance.world().world, null, 'old world result is discarded on account changes');
  const nextWorld = instance.world().refreshWorld();
  await instance.flush();
  finishWorld();
  await nextWorld;
  await instance.flush();
  assert.equal(instance.world().world.uid, '8765432');
  const cachedWorldCount = instance.requests.filter((request) => request.kind === 'world').length;
  await instance.world().refreshWorld();
  assert.equal(instance.requests.filter((request) => request.kind === 'world').length, cachedWorldCount, 'recent world data uses the local cache');
  worldFailure = true;
  await instance.world().refreshWorld(true);
  await instance.flush();
  assert.equal(instance.world().world.uid, '8765432', 'refresh failure retains the last result');
  assert.match(instance.world().worldError, /world refresh unavailable/);
  instance.stop();
  console.log('PASS: world queries share the bound UID, deduplicate, cache recent data and discard old account responses.');
  console.log('PASS: home queries use the bound UID and discard requests after account or permission changes.');
  console.log('PASS: login is saved after binding, restored on restart, preserved after canceled login, and cleared by explicit logout.');
})().catch((error) => { console.error(error); process.exitCode = 1; });
