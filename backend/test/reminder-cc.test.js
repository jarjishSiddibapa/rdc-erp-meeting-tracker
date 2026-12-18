const test = require('node:test');
const assert = require('node:assert/strict');

const { REMINDER_CC, reminderCc } = require('../utils/reminderCc');

test('both fixed addresses are copied on a normal reminder', () => {
  assert.deepEqual(reminderCc('someone@rdc.in'), ['ksbhoon@rdc.in', 'suresh.kumar@rdc.in']);
  assert.deepEqual(REMINDER_CC, ['ksbhoon@rdc.in', 'suresh.kumar@rdc.in']);
});

test('a person already on the To line is not copied as well', () => {
  assert.deepEqual(reminderCc('KSBhoon@rdc.in'), ['suresh.kumar@rdc.in']);
  assert.deepEqual(reminderCc('"Suresh" <suresh.kumar@rdc.in>, a@rdc.in'), ['ksbhoon@rdc.in']);
  assert.deepEqual(reminderCc('ksbhoon@rdc.in, suresh.kumar@rdc.in'), []);
});

test('an empty To line still copies both', () => {
  assert.deepEqual(reminderCc(''), REMINDER_CC);
  assert.deepEqual(reminderCc(undefined), REMINDER_CC);
});
