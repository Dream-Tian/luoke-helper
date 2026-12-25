const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');

function screen(storage, options = {}) {
  const slots = [];
  const modules = new Map();
  const files = options.files ?? new Map();
  let position = 0;
  let dirty = false;
  let effects = [];
  let tree;
  let stopped = false;
  let focused = true;
  let focusEffect;
  let focusCleanup;
  const same = (a, b) => a && b && a.length === b.length && a.every((item, i) => Object.is(item, b[i]));
  const react = {
    // 主题上下文用：测试里没有 Provider，useContext 直接返回 createContext 的默认值。
    createContext: (defaultValue) => ({ _defaultValue: defaultValue }),
    useContext: (context) => context && context._defaultValue,
    createElement: (type, props, ...children) => type?.name === 'CollectionTabs' ? type(props) : ({ type, props: props || {}, children: children.flat(Infinity).filter((child) => child !== null && child !== undefined && child !== false) }),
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
  const fileSystem = {
    Paths: { document: 'file:///documents' },
    File: class {
      constructor(...parts) { this.uri = parts.map(String).join('/'); }
      get exists() { return files.has(this.uri); }
      async text() { return files.get(this.uri) ?? ''; }
      write(value) { files.set(this.uri, value); }
      async move(target) { files.set(target.uri, files.get(this.uri)); files.delete(this.uri); }
      delete() { files.delete(this.uri); }
    },
  };
  const router = {
    push: () => {}, replace: () => {}, canGoBack: () => false,
    useFocusEffect: (effect) => react.useEffect(() => {
      focusEffect = effect;
      if (focused) focusCleanup = effect();
      return () => { focusCleanup?.(); focusCleanup = undefined; focusEffect = undefined; };
    }, [effect]),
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
        : name === 'expo-file-system' ? fileSystem
        : name === 'react-native-safe-area-context' ? { useSafeAreaInsets: () => ({ bottom: 0 }) }
          : name === 'expo-router' ? router
          : name.endsWith('context/AppContext') ? { useEggBreedResults: () => ({ breedResult: options.breedResult, breedBusy: false }), useDashboardData: () => ({ breedProgress: '' }) }
          : name.endsWith('components/AccountScreen') ? { accountScreen: Screen => () => Screen({ uid: '', scope: '' }) }
          : name.endsWith('components/BreedQueryPanel') ? { BreedQueryPanel: 'BreedQueryPanel' }
          : name.endsWith('components/EggBreedViews') ? { EggBreedCard: 'EggBreedCard', EggBreedRow: 'EggBreedRow' }
          : (name.endsWith('components/icons') || name === './icons') ? { HistoryIcon: 'HistoryIcon' }
          : name.endsWith('components/ResultsList') ? { ResultsList: 'ResultsList' }
          : name.endsWith('components/ui') ? { ActionButton: 'ActionButton', Page: 'Page', PageHeader: 'PageHeader', Panel: 'Panel' }
            : load(path.resolve(path.dirname(resolved), name)),
    }, { filename: resolved });
    return module.exports;
  }
  const Component = load(path.resolve(__dirname, `../src/app/${options.screen === 'breed' ? 'breed-results' : 'shiny-eggs'}.tsx`)).default;
  const render = () => { position = 0; dirty = false; effects = []; tree = Component(); effects.forEach((effect) => effect()); };
  const flush = async () => {
    for (let i = 0; i < 15; i++) {
      await new Promise((resolve) => setTimeout(resolve, 1));
      if (dirty && !stopped) render();
    }
  };
  const nodes = (root = tree) => {
    if (!root || typeof root !== 'object' || root.type === 'Modal' && !root.props.visible) return [];
    const children = root.type === 'ResultsList'
      ? [...root.children, root.props.header, root.props.footer, ...(root.props.items.length ? [] : [root.props.empty])]
      : root.children;
    return [root, ...children.flatMap((child) => nodes(child))];
  };
  const label = (node) => node.props.accessibilityLabel || node.props.title;
  const find = (value) => nodes().find((node) => typeof label(node) === 'string' && label(node).startsWith(value));
  const text = () => nodes().filter((node) => node.type === 'Text').map((node) => node.children.join('')).join('\n');
  render();
  return { flush, find, text, nodes, tree: () => tree, files,
    blur: () => { focused = false; focusCleanup?.(); focusCleanup = undefined; },
    focus: () => { focused = true; focusCleanup = focusEffect?.(); },
    stop: () => { stopped = true; slots.forEach((slot) => slot?.cleanup?.()); } };
}

(async () => {
  const storage = new Map();
  const timelineFile = 'file:///documents/shiny-egg-timeline-v1.json';
  let instance = screen(storage);
  const timelineEntries = () => {
    const raw = instance.files.get(timelineFile);
    return raw ? JSON.parse(raw).entries : [];
  };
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
  assert.equal(timelineEntries().length, 0, 'opening or canceling must not write a timeline entry');

  instance.find('恶魔狼，未收集').props.onPress();
  await instance.flush();
  const confirm = instance.find('确认收集 +1');
  await Promise.all([confirm.props.onPress(), confirm.props.onPress()]);
  await instance.flush();
  assert.equal(JSON.parse(storage.get('rocom.shiny-eggs.v1.s1'))['3011'], 1, 'duplicate confirmation must save only once');
  assert.match(instance.text(), /x1/);
  assert.ok(instance.find('恶魔狼，已收集 1 枚'));
  assert.equal(timelineEntries().length, 1, 'one confirmation writes one timeline entry');
  assert.equal(timelineEntries()[0].eggId, '3011');
  assert.equal(timelineEntries()[0].eggName, '恶魔狼');
  assert.equal(timelineEntries()[0].season, 1);
  assert.equal(timelineEntries()[0].delta, 1);
  assert.equal(timelineEntries()[0].countAfter, 1);
  instance.find('恶魔狼，已收集 1 枚').props.onPress();
  await instance.flush();
  instance.find('确认收集 +1').props.onPress();
  await instance.flush();
  assert.match(instance.text(), /x2/);
  assert.equal(timelineEntries().length, 2);
  assert.equal(timelineEntries()[0].delta, 1);
  assert.equal(timelineEntries()[0].countAfter, 2);

  instance.find('恶魔叮，未收集').props.onPress();
  await instance.flush();
  instance.find('确认收集 +1').props.onPress();
  await instance.flush();
  assert.equal(JSON.parse(storage.get('rocom.shiny-eggs.v1.s2'))['3010'], 1);
  assert.equal(JSON.parse(storage.get('rocom.shiny-eggs.v1.s1'))['3011'], 2, 'saving another season must preserve S1');
  assert.equal(timelineEntries().length, 3);
  assert.equal(timelineEntries()[0].eggId, '3010');
  assert.equal(timelineEntries()[0].season, 2);
  const timelineFiles = instance.files;
  instance.stop();

  instance = screen(storage, { files: timelineFiles });
  await instance.flush();
  assert.ok(instance.find('恶魔狼，已收集 2 枚'), 'restart restores saved counts');
  assert.ok(instance.find('恶魔叮，已收集 1 枚'));
  const findTab = (label) => {
    const walk = (node) => node && typeof node === 'object' ? [node, ...node.children.flatMap(walk)] : [];
    return walk(instance.tree()).find((node) => node.type === 'Pressable' && node.children.some((child) => child.type === 'Text' && child.children.join('') === label));
  };
  findTab('S2').props.onPress();
  await instance.flush();
  assert.equal(instance.find('恶魔狼'), undefined, 'season filter hides S1');
  const search = () => instance.nodes().find(node => node.type?.name === 'CollectionSearch');
  search().props.onChange('恶魔狼');
  await instance.flush();
  assert.ok(instance.find('恶魔狼，已收集 2 枚'), 'search spans seasons');
  assert.doesNotMatch(instance.text(), /没有匹配的异色蛋/);
  search().props.onChange('不存在的精灵');
  await instance.flush();
  assert.equal(instance.text().split('没有匹配的异色蛋').length, 2, 'show one empty state');
  search().props.onChange('');
  await instance.flush();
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
  assert.equal(timelineEntries().length, 5, 'corrections are recorded on the timeline');
  assert.equal(timelineEntries()[0].delta, -1);
  assert.equal(timelineEntries()[0].countAfter, 0);
  assert.equal(timelineEntries()[1].delta, -1);
  assert.equal(timelineEntries()[1].countAfter, 1);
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
  const breedStorage = new Map([
    ['rocom.shiny-eggs.v1.s1', JSON.stringify({ '3011': 2, '3029': 0 })],
    ['rocom.shiny-eggs.v1.s3', JSON.stringify({ '3020': 1 })],
  ]);
  const breedOptions = { screen: 'breed', breedResult: {
    query: '恶魔狼', targetName: '恶魔狼', gender: '雄性', partnerGender: '雌性', targetGroups: ['动物组'], notice: '',
    matches: [
      { id: '3011', eggConfId: '3011001', name: '恶魔狼', hasShiningProbability: true },
      { id: '3011', eggConfId: '3011006', name: '恶魔狼', hasShiningProbability: true },
      { id: '3029', eggConfId: '3029007', name: '奇丽草', hasShiningProbability: true },
      { id: '3020', eggConfId: '3020004', name: '地鼠', formLabel: '枯水期的样子', hasShiningProbability: true },
      { id: '3454', eggConfId: '3454004', name: '地鼠', formLabel: '储水时的样子', hasShiningProbability: true },
      { id: '3072', eggConfId: '3072001', name: '普通精灵', hasShiningProbability: false },
      { id: '9999', eggConfId: '9999001', name: '尚未列入收集图鉴的精灵', hasShiningProbability: true },
    ],
  } };
  instance = screen(breedStorage, breedOptions);
  const shinySwitch = () => instance.find('筛选出有异色的精灵');
  const missingSwitch = () => instance.find('筛选没有对应异色蛋的精灵');
  const resultList = () => instance.nodes().find((node) => node.type === 'ResultsList');
  const resultIds = () => Array.from(resultList().props.items, (item) => item.id);
  assert.equal(missingSwitch().props.disabled, true, 'collection records must be read before missing-egg filtering is available');
  await instance.flush();
  assert.equal(missingSwitch().props.disabled, false);
  assert.equal(resultIds().length, 7);
  missingSwitch().props.onValueChange(true);
  await instance.flush();
  assert.equal(shinySwitch().props.value, true, 'enabling missing-egg filtering also enables the shiny filter');
  assert.equal(missingSwitch().props.value, true);
  assert.deepEqual(resultIds(), ['3029', '3454', '9999'], 'match saved counts by pet/form ID, combining egg configurations while separating same-name forms');
  assert.match(instance.text(), /共找到 3 个精灵形态/);
  shinySwitch().props.onValueChange(false);
  await instance.flush();
  assert.equal(missingSwitch().props.value, false, 'disabling the shiny filter also disables missing-egg filtering');
  assert.equal(resultIds().length, 7);
  shinySwitch().props.onValueChange(true);
  await instance.flush();
  assert.equal(missingSwitch().props.value, false, 'enabling the shiny filter alone must not enable missing-egg filtering');
  assert.equal(resultIds().length, 6);
  missingSwitch().props.onValueChange(true);
  await instance.flush();
  missingSwitch().props.onValueChange(false);
  await instance.flush();
  assert.equal(shinySwitch().props.value, true, 'disabling missing-egg filtering preserves the shiny filter');
  assert.equal(resultIds().length, 6);
  missingSwitch().props.onValueChange(true);
  await instance.flush();
  instance.nodes().find((node) => node.type === 'Pressable' && node.children.some((child) => child.type === 'Text' && child.children.join('') === '列表')).props.onPress();
  await instance.flush();
  assert.equal(resultList().props.columns, 1);
  assert.deepEqual(resultIds(), ['3029', '3454', '9999'], 'list and card modes share the same filtered results');
  assert.equal(resultList().props.renderItem(resultList().props.items[0]).type, 'EggBreedRow');
  instance.blur();
  breedStorage.set('rocom.shiny-eggs.v1.s1', JSON.stringify({ '3011': 2, '3029': 1 }));
  breedStorage.set('rocom.shiny-eggs.v1.s3', JSON.stringify({ '3020': 1, '3454': 1 }));
  instance.focus();
  await instance.flush();
  assert.deepEqual(resultIds(), ['9999'], 'returning from the collection page refreshes newly collected eggs');
  instance.blur();
  breedStorage.set('rocom.shiny-eggs.v1.s1', JSON.stringify({ '3011': 2 }));
  instance.focus();
  await instance.flush();
  assert.deepEqual(resultIds(), ['3029', '9999'], 'decrementing a collected egg to zero makes the species eligible again');
  instance.stop();
  breedOptions.readFails = true;
  instance = screen(breedStorage, breedOptions);
  await instance.flush();
  assert.equal(missingSwitch().props.disabled, true, 'a failed collection read must not classify saved eggs as missing');
  assert.match(instance.text(), /无法读取收集记录/);
  assert.equal(resultIds().length, 7);
  instance.blur();
  breedOptions.readFails = false;
  instance.focus();
  await instance.flush();
  assert.equal(missingSwitch().props.disabled, false, 're-entering the screen retries a failed read');
  instance.stop();

  // —— 赛季图鉴完整性：S1–S5 分组、云梦豚归属与图片资源 ——
  const catalog = JSON.parse(fs.readFileSync(path.join(__dirname, '../src/data/shiny-eggs.json'), 'utf8'));
  const seasonCounts = catalog.eggs.reduce((counts, egg) => {
    counts[egg.season] = (counts[egg.season] ?? 0) + 1;
    return counts;
  }, {});
  assert.deepEqual(seasonCounts, { 1: 20, 2: 19, 3: 19, 4: 20, 5: 19 }, 'S5 ships with 19 shiny eggs, 云梦豚 joins S4 and 钨丝贝贝 joins S2');
  assert.equal(new Set(catalog.eggs.map((egg) => egg.id)).size, catalog.eggs.length, 'pet ids stay unique across seasons');
  const cloudPig = catalog.eggs.find((egg) => egg.name === '云梦豚');
  assert.equal(cloudPig.season, 4);
  assert.equal(cloudPig.seasonSource, 'user-confirmed');
  const daidailing = catalog.eggs.find((egg) => egg.name === '呆呆铃');
  assert.equal(daidailing.season, 5, 'the 2026-11-19 co-created pet lands in S5');
  assert.equal(daidailing.seasonSource, 'user-confirmed');
  const premium = catalog.eggs.filter((egg) => egg.premium === true);
  assert.equal(premium.length, 10, 'each season ships two battle-pass eggs');
  assert.deepEqual(premium.map((egg) => egg.season).sort(), [1, 1, 2, 2, 3, 3, 4, 4, 5, 5]);
  const special = catalog.eggs.filter((egg) => egg.special === true).map((egg) => egg.name).sort();
  assert.deepEqual(special, ['云梦豚', '呆呆铃', '火红尾'].sort(), 'special group holds the manually assigned pets');
  assert.ok(catalog.eggs.filter((egg) => egg.special).every((egg) => egg.seasonSource === 'user-confirmed'));
  assert.ok(catalog.eggs.filter((egg) => egg.season === 5)
    .every((egg) => egg.seasonSource === 'wiki/pets.season_id' || egg.seasonSource === 'user-confirmed'));
  const { eggSeasons, shinyEggs } = require('./helpers/load-source.cjs')()('shiny-eggs');
  assert.deepEqual([...eggSeasons], [1, 2, 3, 4, 5], 'the collection renders every season that ships eggs');
  assert.equal(shinyEggs.length, catalog.eggs.length);
  const imageMap = fs.readFileSync(path.join(__dirname, '../src/data/shiny-egg-images.ts'), 'utf8');
  for (const egg of catalog.eggs) {
    for (const suffix of ['.png', '-gray.png']) {
      assert.ok(fs.existsSync(path.join(__dirname, '../assets/shiny-eggs', `${egg.id}${suffix}`)), `missing ${egg.id}${suffix}`);
    }
    assert.ok(imageMap.includes(`'${egg.id}': { color: require('../../assets/shiny-eggs/${egg.id}.png')`), `image map missing ${egg.id}`);
  }

  console.log('PASS: egg confirmation, cancellation, duplicate taps, x1/x2, season isolation, restart, filters, decrement, and storage failure/retry.');
  console.log('PASS: Firetail moves into S1, preserving saved counts without double counting or restoring cleared counts.');
  console.log('PASS: breeding switches enforce dependent shiny filters, distinguish forms, read saved egg counts, refresh on focus, and recover from storage failures.');
})().catch((error) => { console.error(error); process.exitCode = 1; });
