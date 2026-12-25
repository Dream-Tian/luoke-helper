const assert = require('node:assert/strict');
const createLoader = require('./helpers/load-source.cjs');

const uid = '5013243', secondUid = '302834178';
const tree = 'content://com.android.externalstorage.documents/tree/primary%3ADownload%2F';
const folder = { uri: tree + 'PCAPdroid', name: 'PCAPdroid' };
const other = { uri: tree + 'Other', name: 'Other' };
const capture = (name, modifiedAt) => ({
  uri: `${folder.uri}/document/primary%3ADownload%2FPCAPdroid%2F${name}`, name, size: 128, modifiedAt,
});
const latest = capture('A.PCAP', 1700000123000);
const older = capture('Z.pcap', latest.modifiedAt - 60000);
const storage = new Map();
const released = [];
const reads = [];
let picked = folder;
let files = [];
let revoked = false;
let writeFails = false;
let duringRead = () => {};
const fileOwners = new Map();

const native = {
  pickFolder: async () => picked,
  scanFolder: async uri => {
    if (revoked) throw new Error('permission denied');
    return uri === folder.uri ? files : [];
  },
  releaseFolder: async uri => { released.push(uri); },
};
const load = () => createLoader({ Error, setTimeout: callback => callback() }, {
  '../modules/capture-folder': { __esModule: true, default: native },
  './pcap-snapshot': {
    readPcapOwner: async bytes => {
      if (bytes.owner === null) throw Error('混合账号');
      return { uid: bytes.owner || uid, capturedAt: 100 };
    },
  },
  './document-write': {
    readDocument: async name => storage.get(name) ?? null,
    writeDocument: async (name, text) => {
      if (writeFails) throw new Error('no space');
      storage.set(name, text);
    },
    removeDocument: async name => { storage.delete(name); },
  },
  'expo-file-system': {
    File: class {
      constructor(uri) { this.uri = uri; }
      async bytes() {
        reads.push(this.uri);
        duringRead();
        const file = files.find(item => item.uri === this.uri);
        const bytes = new Uint8Array(file?.size ?? latest.size);
        bytes.owner = fileOwners.get(this.uri);
        return bytes;
      }
    },
  },
})('capture-folder');

(async () => {
  let service = load();
  assert.ok(!(await service.checkCaptureFolder('profile', uid)).folder);
  assert.equal(await service.chooseCaptureFolder(), true);
  assert.ok(!(await service.checkCaptureFolder('profile', uid)).file);
  files = [latest, older];
  const status = await service.checkCaptureFolder('profile', uid);
  assert.equal(status.file.uri, latest.uri, '按修改时间找最新文件');
  assert.equal(status.pending, true);
  assert.deepEqual(reads, [latest.uri], '首次核对归属，只读取到第一份匹配的抓包');
  assert.ok((await service.checkCaptureFolder('profile', uid)).pending);
  assert.deepEqual(reads, [latest.uri], '未变化时复用归属，不重复读取');
  assert.equal((await service.checkCaptureFolder('profile', uid, () => true, 100)).pending, false, '已经手动更新过同一时间的档案');
  assert.ok(!(await service.checkCaptureFolder('profile', '')).pending);
  assert.ok(!(await service.checkCaptureFolder('profile', uid, () => false)).pending);
  assert.equal((await load().checkCaptureFolder('profile', uid)).pending, true, '未确认更新前保持红点');
  reads.length = 0;
  await assert.rejects(service.readStableCapture(latest, () => false));

  for (const size of [-1, 0, 32 * 1024 * 1024 + 1]) {
    files = [{ ...latest, size }];
    await assert.rejects(service.readStableCapture(files[0]));
  }
  files = [{ ...latest, size: latest.size + 10 }];
  await assert.rejects(service.readStableCapture(latest));
  assert.deepEqual(reads, [], '大小异常或文件仍在变化时不读取内容');
  files = [latest];
  duringRead = () => { files = [{ ...latest, modifiedAt: latest.modifiedAt + 1000 }]; };
  await assert.rejects(service.readStableCapture(latest));
  duringRead = () => {};
  files = [latest];
  assert.equal((await service.readStableCapture(latest)).byteLength, latest.size);
  assert.deepEqual(reads, [latest.uri, latest.uri]);
  assert.equal((await service.checkCaptureFolder('profile', uid)).pending, true, '预览未确认仍可再次导入');

  await service.markCaptureImported(latest, ['profile', 'eggs'], uid);
  service = load();
  assert.ok(!(await service.checkCaptureFolder('profile', uid)).pending, '重启后仍记得已经导入的抓包');
  assert.ok(!(await service.checkCaptureFolder('eggs', uid)).pending);
  assert.equal((await service.checkCaptureFolder('glass', uid)).pending, true);
  files = [older];
  assert.ok(!(await service.checkCaptureFolder('profile', uid)).pending, '删除最新文件后不自动回退旧抓包');
  for (const change of [{ size: 256 }, { modifiedAt: latest.modifiedAt + 1000 }]) {
    files = [{ ...latest, ...change }];
    const changed = await service.checkCaptureFolder('profile', uid);
    assert.equal(changed.pending, true, '识别同名覆盖');
    await assert.rejects(service.verifyCapture(latest, 'profile', uid), '不允许提交已变化的抓包');
  }

  const b = capture('B.pcap', latest.modifiedAt + 5000);
  fileOwners.set(b.uri, secondUid);
  files = [latest, b];
  assert.equal((await service.checkCaptureFolder('profile', uid)).pending, false, '其他账号新包不触发已更新账号的红点');
  assert.equal((await service.checkCaptureFolder('profile', secondUid)).pending, true);
  await service.verifyCapture(latest, 'profile', uid);
  await service.markCaptureImported(b, ['profile'], secondUid);
  service = load();
  assert.equal((await service.checkCaptureFolder('profile', uid)).pending, false);
  assert.equal((await service.checkCaptureFolder('profile', secondUid)).pending, false);
  const a2 = capture('A2.pcap', latest.modifiedAt + 3000);
  files = [latest, b, a2];
  const behind = await service.checkCaptureFolder('profile', uid);
  assert.equal(behind.file.uri, a2.uri, '另一个账号的最新抓包不会遮住当前账号的新抓包');
  assert.equal(behind.pending, true);
  await service.verifyCapture(a2, 'profile', uid);
  await assert.rejects(service.verifyCapture(latest, 'profile', uid));
  await assert.rejects(service.verifyCapture(a2, 'profile', secondUid));
  assert.equal((await service.checkCaptureFolder('profile', secondUid)).pending, false);
  assert.equal((await service.checkCaptureFolder('eggs', secondUid)).pending, true);
  files = [b];
  assert.equal((await service.checkCaptureFolder('profile', uid)).pending, false);
  const mixed = capture('mixed.pcap', b.modifiedAt + 1000);
  fileOwners.set(mixed.uri, null);
  files = [mixed, b];
  assert.equal((await service.checkCaptureFolder('profile', uid)).pending, false);
  assert.equal((await service.checkCaptureFolder('profile', secondUid)).pending, false);
  fileOwners.set(mixed.uri, uid);
  files = [{ ...mixed, size: 188 }, b];
  assert.equal((await service.checkCaptureFolder('profile', uid)).pending, true, '文件大小变化后重新识别归属');
  files = [{ ...mixed, size: 32 * 1024 * 1024 + 1 }, b];
  assert.equal((await service.checkCaptureFolder('profile', uid)).pending, false);
  files = [a2];
  duringRead = () => { files = [{ ...a2, size: 155 }]; };
  assert.equal((await service.checkCaptureFolder('profile', uid)).pending, false, '读取时抓包发生变化不亮红点');
  duringRead = () => {};
  const saved = storage.get('capture-folder-v1.json');
  storage.set('capture-folder-v1.json', JSON.stringify({ folder, imported: { profile: b } }));
  files = [latest, b];
  service = load();
  assert.equal((await service.checkCaptureFolder('profile', secondUid)).pending, false, '兼容旧版已导入标记');
  assert.equal((await service.checkCaptureFolder('profile', uid)).pending, true, '旧标记不遮住另一个账号');
  storage.set('capture-folder-v1.json', saved);

  revoked = true;
  const denied = await service.checkCaptureFolder('profile', uid);
  assert.equal(denied.folder.uri, folder.uri);
  assert.ok(denied.error);
  revoked = false;
  picked = null;
  assert.equal(await service.chooseCaptureFolder(), false);
  assert.equal((await service.checkCaptureFolder('profile', uid)).folder.uri, folder.uri);
  assert.deepEqual(released, []);
  picked = other;
  writeFails = true;
  await assert.rejects(service.chooseCaptureFolder());
  writeFails = false;
  assert.equal((await service.checkCaptureFolder('profile', uid)).folder.uri, folder.uri);
  assert.deepEqual(released.splice(0), [other.uri], '保存新目录失败只释放新授权');
  assert.equal(await service.chooseCaptureFolder(), true);
  assert.equal((await service.checkCaptureFolder('profile', uid)).folder.uri, other.uri);
  assert.deepEqual(released, [folder.uri]);
  await service.forgetCaptureFolder();
  assert.ok(!(await load().checkCaptureFolder('profile', uid)).folder);
  assert.deepEqual(released, [folder.uri, other.uri]);
  console.log('capture-folder tests passed');
})().catch(error => { console.error(error); process.exitCode = 1; });
