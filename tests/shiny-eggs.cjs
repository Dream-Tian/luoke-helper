const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');

function screen(storage, options = {}) {
  const slots = [];
  const modules = new Map();
  let position = 0;
  let dirty = false;
  let effects = [];
  let tree;
  let stopped = false;
  const same = (a, b) => a && b && a.length === b.length && a.every((item, i) => Object.is(item, b[i]));
  const react = {
    createElement: (type, props, ...children) => ({ type, props: props || {}, children: children.flat(Infinity).filter((child) => child !== null && child !== undefined && child !== false) }),
    useState: (initial) => {
      const index = position++;
      slots[index] ||= { value: typeof initial === 'function' ? initial() : initial };
      return [slots[index].value, (value) => {
        const next = typeof value === 'function' ? value(slots[index].value) : value;
        if (!Object.is(next, slots[index].value)) { slots[index].value = next; dirty = true; }
      }];
    },
    useRef: (initial) => slots[position++] ||= { current: initial },
    useMemo: (factory, deps) => {
      const index = position++;
      if (!same(slots[index]?.deps, deps)) slots[index] = { value: factory(), deps };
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
  const rn = new Proxy({ StyleSheet: { create: (styles) => styles, absoluteFill: {} } }, { get: (target, key) => target[key] || key });
  const secureStore = {
    getItemAsync: async (key) => { if (options.readFails) throw new Error('read failed'); return storage.get(key) ?? null; },
    setItemAsync: async (key, value) => { if (options.writeFails) throw new Error('write failed'); storage.set(key, value); },
  };
  function load(file) {
    if (file.endsWith('.png')) return file;
    if (file.endsWith('.json')) return JSON.parse(fs.readFileSync(file, 'utf8'));
    const resolved = [file, `${file}.ts`, `${file}.tsx`].find((candidate) => fs.existsSync(candidate) && fs.statSync(candidate).isFile());
    if (modules.has(resolved)) return modules.get(resolved).exports;
    const module = { exports: {} };
    modules.set(resolved, module);
    const source = ts.transpileModule(fs.readFileSync(resolved, 'utf8'), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.React, esModuleInterop: true },
    }).outputText;
    vm.runInNewContext(source, { module, exports: module.exports, setTimeout, clearTimeout,
      require: (name) => name === 'react' ? react : name === 'react-native' ? rn : name === 'expo-secure-store' ? secureStore
        : name === 'react-native-safe-area-context' ? { useSafeAreaInsets: () => ({ bottom: 0 }) }
          : name.endsWith('components/ui') ? { ActionButton: 'ActionButton', Page: 'Page', PageHeader: 'PageHeader', Panel: 'Panel' }
            : load(path.resolve(path.dirname(resolved), name)),
    }, { filename: resolved });
    return module.exports;
  }
  const Component = load(path.resolve(__dirname, '../src/app/shiny-eggs.tsx')).default;
  const render = () => { position = 0; dirty = false; effects = []; tree = Component(); effects.forEach((effect) => effect()); };
  const flush = async () => {
    for (let i = 0; i < 15; i++) {
      await new Promise((resolve) => setTimeout(resolve, 1));
      if (dirty && !stopped) render();
    }
  };
  const nodes = (root = tree) => {
    if (!root || typeof root !== 'object' || root.type === 'Modal' && !root.props.visible) return [];
    return [root, ...root.children.flatMap((child) => nodes(child))];
  };
  const label = (node) => node.props.accessibilityLabel || node.props.title;
  const find = (value) => nodes().find((node) => typeof label(node) === 'string' && label(node).startsWith(value));
  const text = () => nodes().filter((node) => node.type === 'Text').map((node) => node.children.join('')).join('\n');
  render();
  return { flush, find, text, tree: () => tree, stop: () => { stopped = true; slots.forEach((slot) => slot?.cleanup?.()); } };
}

(async () => {
  const storage = new Map();
  let instance = screen(storage);
  await instance.flush();
  assert.ok(instance.find('恶魔狼，未收集'));
  const before = new Map(storage);
  instance.find('恶魔狼，未收集').props.onPress();
  await instance.flush();
  assert.match(instance.text(), /当前 0 枚，确认后为 1 枚/);
  assert.deepEqual(storage, before, 'opening a dialog must not increase the count');
  instance.find('取消').props.onPress();
  await instance.flush();
  assert.deepEqual(storage, before, 'cancel must not save');

  instance.find('恶魔狼，未收集').props.onPress();
  await instance.flush();
  const confirm = instance.find('确认收集 +1');
  await Promise.all([confirm.props.onPress(), confirm.props.onPress()]);
  await instance.flush();
  assert.equal(JSON.parse(storage.get('rocom.shiny-eggs.v1.s1'))['3011'], 1, 'duplicate confirmation must save only once');
  assert.match(instance.text(), /x1/);
  assert.ok(instance.find('恶魔狼，已收集 1 枚'));
  instance.find('恶魔狼，已收集 1 枚').props.onPress();
  await instance.flush();
  instance.find('确认收集 +1').props.onPress();
  await instance.flush();
  assert.match(instance.text(), /x2/);

  instance.find('恶魔叮，未收集').props.onPress();
  await instance.flush();
  instance.find('确认收集 +1').props.onPress();
  await instance.flush();
  assert.equal(JSON.parse(storage.get('rocom.shiny-eggs.v1.s2'))['3010'], 1);
  assert.equal(JSON.parse(storage.get('rocom.shiny-eggs.v1.s1'))['3011'], 2, 'saving another season must preserve S1');
  instance.stop();

  instance = screen(storage);
  await instance.flush();
  assert.ok(instance.find('恶魔狼，已收集 2 枚'), 'restart restores saved counts');
  assert.ok(instance.find('恶魔叮，已收集 1 枚'));
  const findTab = (label) => {
    const walk = (node) => node && typeof node === 'object' ? [node, ...node.children.flatMap(walk)] : [];
    return walk(instance.tree()).find((node) => node.type === 'Pressable' && node.children.some((child) => child.type === 'Text' && child.children.join('') === label));
  };
  findTab('未收集').props.onPress();
  await instance.flush();
  assert.equal(instance.find('恶魔狼'), undefined);
  assert.ok(instance.find('奇丽草，未收集'));
  findTab('已收集').props.onPress();
  await instance.flush();
  assert.ok(instance.find('恶魔狼，已收集 2 枚'));
  assert.equal(instance.find('奇丽草'), undefined);
  instance.find('恶魔狼').props.onPress();
  await instance.flush();
  instance.find('减少一枚恶魔狼').props.onPress();
  await instance.flush();
  instance.find('恶魔狼').props.onPress();
  await instance.flush();
  instance.find('减少一枚恶魔狼').props.onPress();
  await instance.flush();
  assert.equal(JSON.parse(storage.get('rocom.shiny-eggs.v1.s1'))['3011'], undefined);
  findTab('未收集').props.onPress();
  await instance.flush();
  assert.ok(instance.find('恶魔狼，未收集'), 'reducing to zero restores missing status');
  instance.stop();

  const failedOptions = { writeFails: true };
  instance = screen(storage, failedOptions);
  await instance.flush();
  instance.find('恶魔狼，未收集').props.onPress();
  await instance.flush();
  instance.find('确认收集 +1').props.onPress();
  await instance.flush();
  assert.match(instance.text(), /保存失败，数量未更改/);
  assert.ok(instance.find('确认收集 +1'), 'save failure keeps the dialog open for retry');
  assert.equal(JSON.parse(storage.get('rocom.shiny-eggs.v1.s1'))['3011'], undefined);
  failedOptions.writeFails = false;
  instance.find('确认收集 +1').props.onPress();
  await instance.flush();
  assert.ok(instance.find('恶魔狼，已收集 1 枚'));
  instance.stop();

  instance = screen(storage, { readFails: true });
  await instance.flush();
  assert.ok(instance.find('重新读取'));
  assert.equal(instance.find('恶魔狼'), undefined, 'unreadable records cannot be overwritten through the UI');
  instance.stop();
  const corruptStorage = new Map([['rocom.shiny-eggs.v1.s1', '{bad json']]);
  instance = screen(corruptStorage);
  await instance.flush();
  assert.ok(instance.find('重新读取'));
  assert.equal(corruptStorage.get('rocom.shiny-eggs.v1.s1'), '{bad json');
  instance.stop();
  const legacyStorage = new Map([
    ['rocom.shiny-eggs.v1.s0', JSON.stringify({ '3744': 2 })],
    ['rocom.shiny-eggs.v1.s1', JSON.stringify({ '3011': 3 })],
  ]);
  instance = screen(legacyStorage);
  await instance.flush();
  assert.ok(instance.find('火红尾，已收集 2 枚'), 'moving Firetail to S1 preserves previous counts');
  assert.ok(instance.find('恶魔狼，已收集 3 枚'));
  assert.deepEqual(JSON.parse(legacyStorage.get('rocom.shiny-eggs.v1.s1')), { '3011': 3, '3744': 2 });
  assert.deepEqual(JSON.parse(legacyStorage.get('rocom.shiny-eggs.v1.s0')), {});
  assert.doesNotMatch(instance.text(), /待确认赛季/);
  for (let i = 0; i < 2; i++) {
    instance.find('火红尾，已收集').props.onPress();
    await instance.flush();
    instance.find('减少一枚火红尾').props.onPress();
    await instance.flush();
  }
  instance.stop();
  instance = screen(legacyStorage);
  await instance.flush();
  assert.ok(instance.find('火红尾，未收集'), 'old pending count must not return after decrementing to zero');
  instance.stop();
  const interruptedMigration = new Map([
    ['rocom.shiny-eggs.v1.s0', JSON.stringify({ '3744': 2 })],
    ['rocom.shiny-eggs.v1.s1', JSON.stringify({ '3744': 2 })],
  ]);
  instance = screen(interruptedMigration);
  await instance.flush();
  assert.ok(instance.find('火红尾，已收集 2 枚'), 'retrying migration must not add the count twice');
  instance.stop();
  console.log('PASS: egg confirmation, cancellation, duplicate taps, x1/x2, season isolation, restart, filters, decrement, and storage failure/retry.');
  console.log('PASS: Firetail moves into S1, preserving saved counts without double counting or restoring cleared counts.');
})().catch((error) => { console.error(error); process.exitCode = 1; });
