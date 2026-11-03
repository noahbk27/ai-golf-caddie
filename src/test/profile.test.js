const { test } = require('node:test');
const assert = require('node:assert/strict');
const {
  CLUB_CATALOG,
  parseHandicap,
  formatHandicap,
  validateClubDistance,
  sortClubsByDistance,
} = require('../assets/profile-logic.js');

// The bag list reads longest to shortest, however Firestore returns the clubs.

test('US02: the bag list is ordered from highest yardage to lowest', () => {
  const bag = [
    { name: '7 Iron', distance: 155 },
    { name: 'Driver', distance: 250 },
    { name: 'Pitching Wedge', distance: 105 },
    { name: '5 Iron', distance: 180 },
  ];
  assert.deepEqual(
    sortClubsByDistance(bag).map((c) => c.name),
    ['Driver', '5 Iron', '7 Iron', 'Pitching Wedge'],
  );
});

test('US02: a club added or removed keeps the bag in yardage order', () => {
  const bag = [
    { name: 'Driver', distance: 250 },
    { name: 'Pitching Wedge', distance: 105 },
  ];
  const added = [...bag, { name: '7 Iron', distance: 155 }];
  assert.deepEqual(sortClubsByDistance(added).map((c) => c.name), ['Driver', '7 Iron', 'Pitching Wedge']);
  const removed = added.filter((c) => c.name !== 'Driver');
  assert.deepEqual(sortClubsByDistance(removed).map((c) => c.name), ['7 Iron', 'Pitching Wedge']);
});

test('US02: clubs with the same yardage keep catalog order, and the input is not changed', () => {
  const bag = [
    { name: '8 Iron', distance: 140 },
    { name: '7 Iron', distance: 140 },
  ];
  assert.deepEqual(sortClubsByDistance(bag).map((c) => c.name), ['7 Iron', '8 Iron']);
  assert.deepEqual(bag.map((c) => c.name), ['8 Iron', '7 Iron']);
});

// US02 AC3 (negative) and D08 correction #1 — validateClubDistance is pure:
// it never touches storage, so an invalid value can't reach Firestore.

test('US02 AC3: a blank distance is rejected with "Distance is required"', () => {
  const result = validateClubDistance('');
  assert.equal(result.ok, false);
  assert.equal(result.message, 'Distance is required');
});

test('US02 AC3: a whitespace-only distance is rejected with "Distance is required"', () => {
  const result = validateClubDistance('   ');
  assert.equal(result.ok, false);
  assert.equal(result.message, 'Distance is required');
});

test('validateClubDistance rejects non-numeric input', () => {
  const result = validateClubDistance('abc');
  assert.equal(result.ok, false);
  assert.equal(result.message, 'Enter a distance in yards');
});

test('validateClubDistance rejects zero', () => {
  const result = validateClubDistance('0');
  assert.equal(result.ok, false);
  assert.equal(result.message, 'Distance must be greater than 0 yards');
});

test('validateClubDistance rejects a negative distance', () => {
  const result = validateClubDistance('-50');
  assert.equal(result.ok, false);
  assert.equal(result.message, 'Distance must be greater than 0 yards');
});

test('US02 AC2: a normal distance is accepted as whole yards', () => {
  assert.deepEqual(validateClubDistance('150'), { ok: true, yards: 150 });
});

test('validateClubDistance rounds a decimal to the nearest whole yard', () => {
  assert.equal(validateClubDistance('150.5').yards, 151); // rounds half up
  assert.equal(validateClubDistance('172.4').yards, 172);
});

// Handicap: signed number, one decimal, negative = plus handicap.

test('parseHandicap reads a plain number to one decimal', () => {
  assert.equal(parseHandicap('12'), 12);
  assert.equal(parseHandicap('12.46'), 12.5);
});

test('parseHandicap treats +2.3 and -2.3 as the same plus handicap', () => {
  assert.equal(parseHandicap('+2.3'), -2.3);
  assert.equal(parseHandicap('-2.3'), -2.3);
});

test('parseHandicap caps at 54 and returns null for blank or junk', () => {
  assert.equal(parseHandicap('99'), 54);
  assert.equal(parseHandicap(''), null);
  assert.equal(parseHandicap('abc'), null);
});

test('formatHandicap shows plus handicaps with a "+" and one decimal', () => {
  assert.equal(formatHandicap(-2.3), '+2.3');
  assert.equal(formatHandicap(12), '12.0');
  assert.equal(formatHandicap(null), '');
});

test('US02 AC1: the club catalog offers clubs to add and has no putter', () => {
  assert.ok(CLUB_CATALOG.includes('7 Iron'));
  assert.ok(CLUB_CATALOG.includes('Driver'));
  assert.ok(!CLUB_CATALOG.some((c) => /putter/i.test(c)));
});
