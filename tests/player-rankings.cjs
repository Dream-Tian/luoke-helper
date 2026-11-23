const assert = require('node:assert/strict');
const createLoader = require('./helpers/load-source.cjs');

const { normalizeRanking, normalizeRankingPlayer } = createLoader()('player-rankings');

const snapshot = normalizeRanking('glass', { data: {
  total: 44300,
  current: { player_name: '我', rank: 1234, collected_glass_pet_count: 56, collected_shining_pet_count: 78 },
  items: [
    { player_name: '狗蛋', rank: 1, collected_glass_pet_count: 13751, collected_shining_pet_count: 8515, card_signature: '签名' },
    { player_name: '', rank: 0 },
  ],
} });
assert.equal(snapshot.type, 'glass');
assert.equal(snapshot.total, 44300);
assert.equal(snapshot.items.length, 1);
assert.equal(snapshot.items[0].name, '狗蛋');
assert.equal(snapshot.items[0].glass, 13751);
assert.equal(snapshot.items[0].signature, '签名');
assert.equal(snapshot.current.name, '我');
assert.equal(snapshot.current.rank, 1234);

const empty = normalizeRanking('shining', { data: { items: [] } });
assert.equal(empty.current, null);
assert.equal(empty.items.length, 0);
assert.equal(normalizeRankingPlayer(null), null);
assert.equal(normalizeRankingPlayer({ player_name: 'x' }).name, 'x');

console.log('player-rankings tests passed');
