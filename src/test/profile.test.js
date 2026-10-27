const { test, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const { installLocalStorage } = require('./localStorage');

installLocalStorage();
const { saveClubDistance, saveHandicap, getProfile } = require('../assets/profile.js');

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

// D08 correction #9 — account separation was never actually verified.
// profileKey() lowercases the email, so these confirm that normalization
// both keeps different golfers apart and keeps one golfer's own data
// together regardless of how they capitalize their email on a given visit.

test('two different golfers have completely separate bags', () => {
  const golferA = 'alice@example.com';
  const golferB = 'bob@example.com';

  saveClubDistance(golferA, 'Driver', '260');
  saveClubDistance(golferB, 'Driver', '230');

  assert.equal(getProfile(golferA).clubs[0].distance, 260);
  assert.equal(getProfile(golferB).clubs[0].distance, 230);
  assert.equal(getProfile(golferA).clubs.length, 1);
  assert.equal(getProfile(golferB).clubs.length, 1);
});

test('a golfer\'s bag is unaffected by another golfer\'s edits', () => {
  const golferA = 'alice@example.com';
  const golferB = 'bob@example.com';

  saveClubDistance(golferA, '7 Iron', '155');
  saveClubDistance(golferB, '7 Iron', '150');
  saveClubDistance(golferB, '7 Iron', '148'); // bob edits his own twice

  assert.equal(getProfile(golferA).clubs[0].distance, 155);
  assert.equal(getProfile(golferB).clubs[0].distance, 148);
});

test('the same email, typed with different casing, is the same account', () => {
  saveClubDistance('Casey@Example.com', '7 Iron', '155');
  saveHandicap('CASEY@EXAMPLE.COM', 12.4);

  const profile = getProfile('casey@example.com');
  assert.equal(profile.clubs[0].distance, 155);
  assert.equal(profile.handicap, 12.4);
});
