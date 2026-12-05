import assert from 'node:assert/strict';
import test from 'node:test';
import { normalizeCountryCode, normalizePhoneNumber } from './phone';

test('normalizeCountryCode formats valid country codes', () => {
  assert.equal(normalizeCountryCode('+1'), '+1');
  assert.equal(normalizeCountryCode('91'), '+91');
  assert.equal(normalizeCountryCode(' +44 '), '+44');
  assert.equal(normalizeCountryCode('abc'), null);
});

test('normalizePhoneNumber normalizes US and Indian numbers to E.164', () => {
  const us = normalizePhoneNumber('+1', '(415) 555-2671');
  if (!us) throw new Error('Expected US number to parse');
  assert.equal(us.e164, '+14155552671');
  assert.equal(us.countryCode, '+1');

  const india = normalizePhoneNumber('91', '098765 43210');
  if (!india) throw new Error('Expected Indian number to parse');
  assert.equal(india.e164, '+919876543210');
  assert.equal(india.countryCode, '+91');
});

test('normalizePhoneNumber rejects invalid phone numbers', () => {
  assert.equal(normalizePhoneNumber('+1', '123'), null);
  assert.equal(normalizePhoneNumber('+1', 'not-a-phone'), null);
});
