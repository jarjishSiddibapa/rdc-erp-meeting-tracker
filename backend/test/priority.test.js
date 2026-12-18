const test = require('node:test');
const assert = require('node:assert/strict');

const { normalizePriority } = require('../utils/priority');

test('priority accepts 1, 2 and 3 as numbers or text', () => {
  assert.deepEqual(normalizePriority(1), { valid: true, value: 1 });
  assert.deepEqual(normalizePriority('2'), { valid: true, value: 2 });
  assert.deepEqual(normalizePriority(' 3 '), { valid: true, value: 3 });
});

test('a blank priority clears it, a missing one is left alone', () => {
  assert.deepEqual(normalizePriority(null), { valid: true, value: null });
  assert.deepEqual(normalizePriority(''), { valid: true, value: null });
  assert.deepEqual(normalizePriority(undefined), { valid: true, value: undefined });
});

test('anything else is rejected', () => {
  for (const bad of [0, 4, '1.5', 'high', -1, 'P1']) {
    assert.equal(normalizePriority(bad).valid, false, String(bad));
  }
});
