const { test } = require('node:test');
const assert = require('node:assert/strict');
const { filterCourses, currentHole, holeYardage } = require('../assets/round-logic.js');

// Synthetic sample courses, same shape as the courses/ documents.
const COURSES = [
  { id: 'pine-hollow', name: 'Pine Hollow Golf Club', holes: 18, par: 72, slope: 128 },
  { id: 'creekside-muni', name: 'Creekside Municipal Golf Course', holes: 18, par: 71, slope: 119 },
  { id: 'stonebridge', name: 'Stonebridge Golf Club', holes: 9, par: 35, slope: 115 },
];

test('US03 AC1: searching by part of a name finds the course, ignoring case', () => {
  assert.deepEqual(filterCourses(COURSES, 'pine').map((c) => c.id), ['pine-hollow']);
  assert.deepEqual(filterCourses(COURSES, '  CREEKSIDE ').map((c) => c.id), ['creekside-muni']);
});

test('US03 AC1: a shared word finds every matching course', () => {
  assert.equal(filterCourses(COURSES, 'golf').length, 3);
});

test('US03 AC4 (negative): an unknown course matches nothing, so the page shows "Course not found"', () => {
  assert.deepEqual(filterCourses(COURSES, 'Augusta'), []);
});

test('a blank search matches nothing', () => {
  assert.deepEqual(filterCourses(COURSES, '   '), []);
});

test('US03 AC2: with nothing scored, the round is on the hole it started at (default 1)', () => {
  assert.equal(currentHole(1, 0, 18), 1);
  assert.equal(currentHole(7, 0, 18), 7);
});

test('US03 AC3: started at hole 7, after scoring hole 7 the round is on hole 8 with no confirmation step', () => {
  assert.equal(currentHole(7, 1, 18), 8);
});

test('the round never advances past the last hole', () => {
  assert.equal(currentHole(1, 18, 18), 18);
  assert.equal(currentHole(9, 5, 9), 9);
});

// Issue #26: scorecard yardage for the tee shot. Synthetic course, same shape as courses/ documents.
const YARDS_COURSE = { id: 'x', name: 'Test', holes: 3, par: 12, slope: 100, holeYards: [400, 150, 520] };

test('#26 AC1: holeYardage gives the yardage for that hole number (1-based)', () => {
  assert.equal(holeYardage(YARDS_COURSE, 1), 400);
  assert.equal(holeYardage(YARDS_COURSE, 3), 520);
});

test('#26 AC4: holeYardage is null with no hole data, no course, or a hole out of range', () => {
  assert.equal(holeYardage(COURSES[0], 1), null);
  assert.equal(holeYardage(null, 1), null);
  assert.equal(holeYardage(YARDS_COURSE, 4), null);
  assert.equal(holeYardage(YARDS_COURSE, 0), null);
});
