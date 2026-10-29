const { test } = require('node:test');
const assert = require('node:assert/strict');
const { filterCourses, currentHole } = require('../assets/round-logic.js');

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
