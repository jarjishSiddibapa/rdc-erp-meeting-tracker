const test = require('node:test');
const assert = require('node:assert/strict');

const { localDate } = require('../utils/localDate');

test('localDate is the calendar day on this machine, also just after midnight', () => {
  // Built from local parts, so in any time zone ahead of UTC toISOString() would give the day before.
  assert.equal(localDate(new Date(2026, 2, 1, 0, 5)), '2026-03-01');
  assert.equal(localDate(new Date(2026, 11, 31, 23, 59)), '2026-12-31');
});
