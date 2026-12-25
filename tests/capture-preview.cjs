const assert = require('node:assert/strict');
const createLoader = require('./helpers/load-source.cjs');

// 模拟同一页面多次渲染和系统选择器引起的前后台切换，不读取真实抓包。
const slots = [];
let pos = 0;
let focus, change;
const react = {
  useCallback: callback => callback,
  useRef: current => slots[pos++] ??= { current },
  useState: initial => {
    const state = slots[pos++] ??= { value: initial };
    return [state.value, next => { state.value = typeof next === 'function' ? next(state.value) : next; }];
  },
};
const appState = {
  currentState: 'active',
  addEventListener: (_, handler) => {
    change = handler;
    return { remove() { change = undefined; } };
  },
};

let file = { uri: 'A', size: 100, modifiedAt: 100 };
let picked = { canceled: true };
let preview, reads = 0, marked, hold;
const alerts = [];
const { useCapturePreview } = createLoader({ Error }, {
  react,
  'react-native': { AppState: appState, Alert: { alert: title => alerts.push(title) } },
  'expo-secure-store': {},
  'expo-router': { useFocusEffect: handler => { focus = handler; } },
  'expo-file-system': { File: { pickFileAsync: async () => {
    change('background');
    change('active');
    return picked;
  } } },
  '../capture-folder': {
    captureFolderAvailable: true,
    checkCaptureFolder: async (target, uid) => { assert.equal(uid, '5013243'); return { file, pending: true }; },
    sameCapture: (a, b) => a?.uri === b.uri,
    readStableCapture: async candidate => { reads++; await hold; return candidate.uri; },
    verifyCapture: async candidate => { if (candidate !== file) throw Error('changed'); },
    markCaptureImported: async (candidate, targets, uid) => { assert.equal(uid, '5013243'); marked = [candidate.uri, ...targets]; },
    forgetCaptureFolder: async () => {},
  },
  '../pcap-snapshot': { parsePcapSnapshots: id => ({ profile: { id, uid: id === 'wrong' ? '88888' : '5013243' }, warnings: [] }) },
})('hooks/useCaptureFolder');
function render() {
  pos = 0;
  return useCapturePreview('profile', result => { preview = result?.profile.id; }, false, '5013243');
}
const flush = () => new Promise(resolve => setImmediate(resolve));

(async () => {
  render();
  const blur = focus();
  await flush();
  assert.equal(preview, 'A');
  assert.equal(marked, undefined);
  const confirmA = render();
  assert.equal(await confirmA.pickFile(), null);
  change('active');
  await flush();
  assert.equal(reads, 1, '取消选择文件后不重复读取同一份预览');

  change('background');
  file = { ...file, uri: 'B' };
  change('active');
  await flush();
  assert.equal(preview, 'B', '取消选择文件后，后续回到前台仍能检测');
  assert.equal(await confirmA.verify(), false, '旧弹窗不能确认新预览');
  assert.equal(alerts.length, 1);
  assert.equal(marked, undefined);
  const current = render();
  assert.equal(await current.verify(), true);
  await current.imported(['profile', 'eggs']);
  assert.deepEqual(marked, ['B', 'profile', 'eggs']);

  file = { ...file, uri: 'wrong' };
  change('active');
  await flush();
  assert.equal(preview, undefined);
  assert.match(render().error, /88888.*5013243/);
  assert.deepEqual(marked, ['B', 'profile', 'eggs']);
  let release;
  hold = new Promise(resolve => { release = resolve; });
  change('active');
  await flush();
  change('background');
  release();
  await flush();
  assert.equal(preview, undefined, '后台完成的旧读取不展示');
  picked = { canceled: false, result: { uri: 'manual' } };
  assert.equal((await render().pickFile()).uri, 'manual');
  preview = '手动选择';
  change('active');
  await flush();
  assert.equal(preview, '手动选择');
  render().forget();
  await flush();
  assert.equal(preview, '手动选择', '解除授权不清除手动输入');
  blur();
  assert.equal(change, undefined);
  console.log('capture-preview tests passed');
})().catch(error => { console.error(error); process.exitCode = 1; });
