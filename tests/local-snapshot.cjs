const assert = require('node:assert/strict');
const createLoader = require('./helpers/load-source.cjs');

let document = null;
let readFails = false;
let writeFails = false;
const doc = {
  readDocument: async () => { if (readFails) throw new Error('read failed'); return document; },
  writeDocument: async (_name, content) => { if (writeFails) throw new Error('write failed'); document = content; },
};
const load = createLoader({}, { './document-write': doc })('local-snapshot');

(async () => {
  assert.equal(await load.readLocalSnapshot('x.json', Array.isArray), null);
  await load.writeLocalSnapshot('x.json', [1, 2, 3]);
  const saved = await load.readLocalSnapshot('x.json', Array.isArray);
  assert.equal(typeof saved.savedAt, 'number');
  assert.deepEqual(JSON.parse(JSON.stringify(saved.data)), [1, 2, 3]);

  document = 'not json';
  assert.equal(await load.readLocalSnapshot('x.json', Array.isArray), null);
  document = JSON.stringify({ savedAt: '昨天', data: [] });
  assert.equal(await load.readLocalSnapshot('x.json', Array.isArray), null);
  document = JSON.stringify({ savedAt: 1, data: { wrong: true } });
  assert.equal(await load.readLocalSnapshot('x.json', Array.isArray), null);

  readFails = true;
  assert.equal(await load.readLocalSnapshot('x.json', Array.isArray), null);
  readFails = false;
  writeFails = true;
  await load.writeLocalSnapshot('x.json', [1]);
  assert.equal(document, JSON.stringify({ savedAt: 1, data: { wrong: true } }), '写入失败时保留旧内容，不抛错');
  writeFails = false;

  console.log('local-snapshot tests passed');
})().catch((error) => { console.error(error); process.exitCode = 1; });
