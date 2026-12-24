const assert = require('node:assert/strict');
const { sortByHandbook } = require('./helpers/load-source.cjs')()('glass-order');
const records = [
  { name: '未收录' },
  { name: '十', handbookNo: '10' },
  { name: '喵喵' },
  { name: '别名', speciesId: '3001' },
  { name: '三', handbookNo: '3' },
  { name: '一', handbookNo: '001' },
];
const before = JSON.stringify(records);
assert.deepEqual(Array.from(sortByHandbook(records), r => r.name), ['一', '喵喵', '别名', '三', '十', '未收录']);
assert.equal(JSON.stringify(records), before);
console.log('PASS: handbook order, stable ties, catalog fallback and unchanged storage order');
