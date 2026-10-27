const { test, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const { installLocalStorage } = require('./localStorage');

installLocalStorage();
const { saveClubDistance, getProfile } = require('../assets/profile.js');

const EMAIL = 'test-golfer@example.com';

beforeEach(() => {
  global.localStorage.clear();
});

// D08 correction #1 — saveClubDistance in profile.js.

test('saveClubDistance rejects zero', () => {
  const result = saveClubDistance(EMAIL, '7 Iron', '0');
  assert.equal(result.ok, false);
  assert.equal(result.message, 'Distance must be greater than 0 yards');
  assert.equal(getProfile(EMAIL).clubs.length, 0);
});

test('saveClubDistance rejects a negative distance', () => {
  const result = saveClubDistance(EMAIL, '7 Iron', '-50');
  assert.equal(result.ok, false);
  assert.equal(result.message, 'Distance must be greater than 0 yards');
  assert.equal(getProfile(EMAIL).clubs.length, 0);
});

test('saveClubDistance accepts a normal positive distance', () => {
  const result = saveClubDistance(EMAIL, '7 Iron', '155');
  assert.equal(result.ok, true);
  assert.equal(getProfile(EMAIL).clubs[0].distance, 155);
});

test('saveClubDistance rounds a decimal to the nearest whole yard', () => {
  saveClubDistance(EMAIL, '7 Iron', '150.5');
  assert.equal(getProfile(EMAIL).clubs[0].distance, 151); // rounds half up

  saveClubDistance(EMAIL, '6 Iron', '172.4');
  const sixIron = getProfile(EMAIL).clubs.find((c) => c.name === '6 Iron');
  assert.equal(sixIron.distance, 172);
});

// Still covering the two corrections that already existed, so this file
// is a complete regression suite for the function, not just the new bit.

test('saveClubDistance still rejects a blank distance', () => {
  const result = saveClubDistance(EMAIL, '7 Iron', '   ');
  assert.equal(result.ok, false);
  assert.equal(result.message, 'Distance is required');
});

test('saveClubDistance still rejects non-numeric input', () => {
  const result = saveClubDistance(EMAIL, '7 Iron', 'abc');
  assert.equal(result.ok, false);
  assert.equal(result.message, 'Enter a distance in yards');
});

test('an invalid update does not touch the club\'s last good distance', () => {
  saveClubDistance(EMAIL, '7 Iron', '155');
  saveClubDistance(EMAIL, '7 Iron', '-10');

  const sevenIron = getProfile(EMAIL).clubs.find((c) => c.name === '7 Iron');
  assert.equal(sevenIron.distance, 155);
});
