const assert = require('node:assert/strict');
const loadSource = require('./helpers/load-source.cjs');

function fakeDevice() {
  const docs = new Map(), secure = new Map();
  const state = { blockRead: '', blockMove: '', failSet: '', failDelete: '', racing: '', badRollback: false };
  class File {
    constructor(...parts) { this.uri = parts.join('/'); }
    get exists() { return docs.has(this.uri); }
    async text() {
      if (state.blockRead === this.uri || !this.exists) throw Error('read failed');
      return docs.get(this.uri);
    }
    write(value) { docs.set(this.uri, value); }
    async move(target, options = {}) {
      // Installed iOS implementation deletes an existing destination *before* a failed overwrite move.
      if (state.racing === target.uri && this.uri.endsWith('.tmp')) docs.set(target.uri, 'concurrent document');
      if (target.exists && options.overwrite) docs.delete(target.uri);
      if (target.exists) throw Error('destination exists');
      if (state.blockMove === target.uri && this.uri.endsWith('.tmp')) throw Error('disk full');
      docs.set(target.uri, docs.get(this.uri)); docs.delete(this.uri); this.uri = target.uri;
    }
    delete() { if (state.failDelete === this.uri) throw Error('busy'); docs.delete(this.uri); }
  }
  const storage = {
    getItemAsync: async (k) => secure.get(k) ?? null,
    setItemAsync: async (k, v) => {
      if (k === state.failSet || (state.badRollback && k.endsWith('.s1') && JSON.parse(v)['3011'] === 7)) throw Error('keychain full');
      secure.set(k, v);
    },
    deleteItemAsync: async (k) => { secure.delete(k); },
  };
  const fresh = () => loadSource({}, {
    'expo-file-system': { File, Paths: { document: 'doc' } }, 'expo-secure-store': storage,
  });
  return { docs, secure, state, fresh };
}

async function verify() {
  const { docs, secure, state, fresh } = fakeDevice();
  const glassPath = 'doc/glass-manual-records.json';
  const season = 'rocom.shiny-eggs.v1.s1';
  const original = [{ id: 'old', name: '旧收藏', cards: [{ kind: 'hidden', hiddenId: 3 }] }];
  const incoming = [{ id: 'new', name: '新收藏', cards: [{ kind: 'hidden', hiddenId: 2 }] }];
  docs.set(glassPath, JSON.stringify(original));
  secure.set(season, '{"3011":7}');
  secure.set('rocom.shiny-eggs.v1.s0', '{"3744":1}');
  const before = [...secure];
  const { importBackup, exportBackup } = fresh()('backup');
  const payload = { app: 'roco-home', version: 1, shinyEggs: { '3011': 2 }, glass: incoming };
  for (const bad of [
    { ...payload, glass: {} }, { ...payload, glass: [{ name: '缺少色卡' }] },
    { ...payload, glass: [{ name: 'x', cards: [{ card: { kind: 'hidden', hiddenId: 2 }, count: 0 }] }] },
    { ...payload, shinyEggs: { '3011': null } }, { ...payload, version: 9 }, {},
  ]) {
    await assert.rejects(importBackup(JSON.stringify(bad)));
    assert.deepEqual([...secure], before); assert.equal(docs.get(glassPath), JSON.stringify(original));
  }
  state.failSet = 'rocom.shiny-eggs.v1.s3';
  await assert.rejects(importBackup(JSON.stringify(payload)), /keychain full/);
  assert.deepEqual([...secure], before, 'restore exact original season blocks including absent keys');
  state.failSet = ''; state.blockMove = glassPath;
  await assert.rejects(importBackup(JSON.stringify(payload)), /disk full/);
  assert.deepEqual([...secure], before, 'roll back seasons + unconsumed legacy block');
  assert.equal(docs.get(glassPath), JSON.stringify(original), 'failed replace must preserve old glass file');
  state.blockMove = '';
  docs.set(glassPath + '.previous', JSON.stringify(original)); docs.set(glassPath, 'uncommitted');
  const recovered = await fresh()('glass-store').loadGlassRecords();
  assert.equal(recovered[0].id, 'old'); assert.ok(!docs.has(glassPath + '.previous'), 'recover last committed file after restart');
  state.blockRead = glassPath;
  await assert.rejects(exportBackup(), /read failed/, 'never export an unreadable collection as zero cards');
  state.blockRead = '';
  state.badRollback = true; state.blockMove = glassPath;
  await assert.rejects(importBackup(JSON.stringify(payload)), /未能还原/);
  state.badRollback = false; state.blockMove = '';
  state.racing = 'doc/example';
  await assert.rejects(fresh()('document-write').writeDocument('example', 'new'), /destination exists/);
  assert.equal(docs.get(state.racing), 'concurrent document'); state.racing = '';
  const imported = await importBackup(JSON.stringify(payload));
  assert.equal(imported.eggs, 2); assert.equal(imported.glass, 1);
  const exported = JSON.parse(await exportBackup());
  assert.equal(exported.shinyEggs['3011'], 2); assert.equal(exported.glass[0].cards[0].count, 1);
  await importBackup(JSON.stringify({ glass: [] }));
  assert.deepEqual(JSON.parse(docs.get(glassPath)), []); assert.equal(JSON.parse(secure.get(season))['3011'], 2);

  const hist = 'doc/egg-query-history-v1.json', pending = 'doc/egg-query-history-pending-v1.json';
  const load = fresh(), core = load('egg-history');
  const entry = (h, time) => core.createEggHistoryEntry({
    heightMeters: h, weightKg: 2, poolFilter: 'all', matches: [], sourceLabel: '', notice: '', catalogCount: 0,
  }, time);
  const old = entry(0.1, 5), first = entry(0.2, 6), second = entry(0.3, 7);
  const oldRaw = core.serializeEggHistory([old]);
  docs.set(hist, oldRaw); state.blockRead = hist;
  let history = load('egg-history-storage');
  await assert.rejects(history.loadEggHistory(), /read failed/);
  await assert.rejects(history.appendEggHistory(first), /已暂存/);
  await assert.rejects(history.appendEggHistory(second), /已暂存/);
  await assert.rejects(history.deleteSavedEggHistory(), /read failed/);
  assert.equal(docs.get(hist), oldRaw); assert.equal(JSON.parse(docs.get(pending)).entries.length, 2);
  history = fresh()('egg-history-storage'); // simulate an app restart: no previous JS state
  state.blockRead = ''; state.failDelete = pending;
  await assert.rejects(history.loadEggHistory(), /busy/); // primary committed, pending cleanup interrupted
  state.failDelete = '';
  const restored = await history.loadEggHistory();
  assert.deepEqual(Array.from(restored, (v) => v.id), [second.id, first.id, old.id]);
  assert.ok(!docs.has(pending));
  await Promise.all([history.appendEggHistory(entry(0.4, 8)), history.deleteSavedEggHistory(first.id)]);
  assert.equal((await history.loadEggHistory()).length, 3);
  const bad = '{"version":9,"entries":[]}';
  docs.set(hist, bad);
  await assert.rejects(history.appendEggHistory(entry(0.5, 9)), /已暂存/);
  assert.equal(docs.get(hist), bad, 'never replace unknown-format original history');
}
if (require.main === module) verify().then(() => console.log('PASS: backup rollback and history recovery'), (e) => { console.error(e); process.exitCode = 1; });
module.exports = verify;
