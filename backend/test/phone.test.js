const test = require('node:test');
const assert = require('node:assert/strict');
const { normalizeIndianMobile } = require('../src/lib/phone');

test('accepts the formats listed in the contract', () => {
  for (const input of [
    '+919876543210',
    '+91 98765 43210',
    '919876543210',
    '09876543210',
    '98765-43210',
    '9876543210',
    '(98765) 43210',
    '0091 98765 43210',
    9876543210,
  ]) {
    assert.equal(normalizeIndianMobile(input), '+919876543210', `input: ${input}`);
  }
});

test('accepts every valid first digit 6-9', () => {
  assert.equal(normalizeIndianMobile('6123456789'), '+916123456789');
  assert.equal(normalizeIndianMobile('7123456789'), '+917123456789');
  assert.equal(normalizeIndianMobile('8123456789'), '+918123456789');
});

test('rejects invalid numbers', () => {
  for (const input of [
    '5876543210', // starts with 5
    '987654321', // 9 digits
    '98765432101', // 11 digits, no leading 0
    '+1 9876543210', // not India
    '98765abc10', // letters
    '9876+543210', // plus in the middle
    '',
    null,
    undefined,
    {},
  ]) {
    assert.equal(normalizeIndianMobile(input), null, `input: ${input}`);
  }
});
