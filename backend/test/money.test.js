const test = require('node:test');
const assert = require('node:assert/strict');
const { rupeesToPaise } = require('../src/lib/money');

test('converts rupee strings to integer paise exactly', () => {
  assert.equal(rupeesToPaise('1299.00'), 129900);
  assert.equal(rupeesToPaise('1299.99'), 129999); // float maths would give 129998.99999999999
  assert.equal(rupeesToPaise('150.5'), 15050);
  assert.equal(rupeesToPaise('0.00'), 0);
  assert.equal(rupeesToPaise('0'), 0);
  assert.equal(rupeesToPaise('2500'), 250000);
  assert.equal(rupeesToPaise('1299.000'), 129900);
  assert.equal(rupeesToPaise(1499), 149900);
});

test('rejects invalid amounts', () => {
  for (const input of ['-5.00', 'abc', '', '12.345', '1,299.00', '1e3', null, undefined, {}]) {
    assert.equal(rupeesToPaise(input), null, `input: ${input}`);
  }
});
